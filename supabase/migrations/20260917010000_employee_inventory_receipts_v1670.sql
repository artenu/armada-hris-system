-- Perbaikan & fitur baru Inventaris Karyawan (V16.7):
-- 1) Upload dxdiag juga bisa dilakukan HCGA saat Serahkan ke Karyawan / Edit aset laptop
--    (sebelumnya hanya bisa lewat Verifikasi Terima Barang oleh karyawan sendiri).
-- 2) Aset yang sudah diserahkan bisa diterbitkan Berita Acara Serah Terima Inventaris
--    (kode resmi FR.HCGA.08.03, sesuai referensi di FR.HCGA.08.11 - Checklist Serah
--    Terima Aset Karyawan Baru yang diberikan user) dalam bentuk PDF asli (bukan
--    screenshot), tersimpan sebagai riwayat.
-- 3) Tombol "Update Tanda Terima" merekap SEMUA barang yang sedang dipegang karyawan
--    (bukan cuma yang baru) jadi 1 BA baru; BA lama otomatis ditandai "digantikan"
--    tapi tetap tersimpan sebagai riwayat (tidak dihapus).
-- 4) Jaring pengaman koreksi data: hcga_update_inventory_asset diperluas agar aset
--    berstatus 'verified' juga bisa dikoreksi HCGA (sebelumnya terkunci total begitu
--    diverifikasi karyawan) -- hanya status 'written_off' yang tetap terkunci karena
--    sudah berhubungan dengan proses potong gaji. Data BA lama tidak berubah retroaktif
--    (disimpan sebagai snapshot saat diterbitkan) -- koreksi data perlu diikuti klik
--    "Update Tanda Terima" supaya BA terbaru mencerminkan data yang sudah benar.

create table public.employee_inventory_receipts (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id),
  receipt_number text not null unique,
  status text not null default 'aktif' check (status in ('aktif','digantikan')),
  issued_at timestamptz not null default now(),
  issued_by uuid default auth.uid(),
  superseded_at timestamptz,
  superseded_by_receipt_id uuid references public.employee_inventory_receipts(id),
  items_snapshot jsonb not null,
  created_at timestamptz not null default now()
);
create index employee_inventory_receipts_employee_idx on public.employee_inventory_receipts(employee_id);

create table public.employee_inventory_receipt_sequence (
  sequence_key text primary key,
  last_value bigint not null default 0
);

alter table public.employee_inventory_receipts enable row level security;
alter table public.employee_inventory_receipt_sequence enable row level security;

create policy employee_inventory_receipts_admin_write on public.employee_inventory_receipts for all
  using (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA'))
  with check (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA'));
create policy employee_inventory_receipts_read on public.employee_inventory_receipts for select
  using (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA') or public.is_director());

create policy employee_inventory_receipt_sequence_admin on public.employee_inventory_receipt_sequence for all
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- Bulan dalam angka Romawi untuk format nomor BA gaya surat resmi Indonesia.
create or replace function public.roman_month(p_month int)
returns text
language sql
immutable
as $function$
  select (array['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'])[p_month];
$function$;

-- Nomor BA berurutan tanpa reset: 08.03/000045/IX/2026
create or replace function public.generate_employee_inventory_receipt_number()
returns text
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_seq bigint;
begin
  insert into public.employee_inventory_receipt_sequence(sequence_key,last_value)
  values ('BA_INV',1)
  on conflict (sequence_key) do update set last_value = public.employee_inventory_receipt_sequence.last_value + 1
  returning last_value into v_seq;
  return '08.03/' || lpad(v_seq::text,6,'0') || '/' || public.roman_month(extract(month from now())::int) || '/' || extract(year from now())::int;
end;
$function$;

-- Helper parsing dxdiag (dipakai HCGA-side; alur karyawan verify_my_inventory_item
-- tetap memakai logiknya sendiri yang sudah berjalan, tidak disentuh supaya tidak
-- berisiko terhadap alur yang sudah berfungsi).
create or replace function public.parse_dxdiag_text(p_dxdiag_text text)
returns jsonb
language plpgsql
immutable
as $function$
declare v_processor text; v_memory text; v_system_model text; v_gpu text; v_os text;
begin
  if coalesce(trim(p_dxdiag_text),'') = '' then return '{}'::jsonb; end if;
  v_processor := substring(p_dxdiag_text from 'Processor:\s*([^\r\n]+)');
  v_memory := substring(p_dxdiag_text from 'Memory:\s*([^\r\n]+)');
  v_system_model := substring(p_dxdiag_text from 'System Model:\s*([^\r\n]+)');
  v_gpu := substring(p_dxdiag_text from 'Card name:\s*([^\r\n]+)');
  v_os := substring(p_dxdiag_text from 'Operating System:\s*([^\r\n]+)');
  return jsonb_strip_nulls(jsonb_build_object(
    'processor', nullif(trim(v_processor),''), 'memory', nullif(trim(v_memory),''),
    'system_model', nullif(trim(v_system_model),''), 'gpu', nullif(trim(v_gpu),''), 'os', nullif(trim(v_os),'')
  ));
end;
$function$;

-- hcga_update_inventory_asset: sekarang juga bisa dipakai untuk aset berstatus
-- 'verified' (jaring pengaman koreksi data), dan menerima dxdiag opsional.
create or replace function public.hcga_update_inventory_asset(
  p_asset_id uuid, p_item_type text, p_item_type_other text, p_item_name text,
  p_brand text, p_model text, p_serial_number text, p_specification text, p_condition text,
  p_dxdiag_text text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_status text; v_parsed jsonb; v_spec text; v_append text;
begin
  if not (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA')) then
    raise exception 'Tidak memiliki akses inventaris karyawan';
  end if;
  select current_status into v_status from public.employee_inventory_assets where id=p_asset_id for update;
  if v_status is null then raise exception 'Data aset tidak ditemukan'; end if;
  if v_status = 'written_off' then raise exception 'Aset yang sudah ditandai hilang/rusak tidak dapat diubah'; end if;
  perform public.hcga_validate_inventory_fields(p_item_type,p_item_type_other,p_item_name);

  v_spec := nullif(trim(p_specification),'');
  if p_item_type = 'laptop' and coalesce(trim(p_dxdiag_text),'') <> '' then
    v_parsed := public.parse_dxdiag_text(p_dxdiag_text);
    v_append := trim(both E'\n' from concat_ws(E'\n',
      case when v_parsed ? 'processor' then 'Processor: '||(v_parsed->>'processor') end,
      case when v_parsed ? 'memory' then 'Memory: '||(v_parsed->>'memory') end,
      case when v_parsed ? 'system_model' then 'System Model: '||(v_parsed->>'system_model') end,
      case when v_parsed ? 'gpu' then 'GPU: '||(v_parsed->>'gpu') end,
      case when v_parsed ? 'os' then 'OS: '||(v_parsed->>'os') end
    ));
    if length(coalesce(v_append,'')) > 0 then
      v_spec := trim(both E'\n' from coalesce(v_spec||E'\n','') || v_append);
    end if;
  end if;

  update public.employee_inventory_assets set
    item_type=p_item_type, item_type_other=nullif(trim(p_item_type_other),''),
    item_name=trim(p_item_name),
    brand=nullif(trim(p_brand),''), model=nullif(trim(p_model),''),
    serial_number=nullif(trim(p_serial_number),''),
    specification=v_spec,
    condition_current=coalesce(p_condition,condition_current),
    detected_processor=coalesce(v_parsed->>'processor', detected_processor),
    detected_memory=coalesce(v_parsed->>'memory', detected_memory),
    detected_system_model=coalesce(v_parsed->>'system_model', detected_system_model),
    detected_gpu=coalesce(v_parsed->>'gpu', detected_gpu),
    detected_os=coalesce(v_parsed->>'os', detected_os)
  where id=p_asset_id;

  return (select to_jsonb(a) from public.employee_inventory_assets a where a.id=p_asset_id);
end;
$function$;

-- hcga_create_and_assign_inventory_asset: tambah dukungan dxdiag opsional saat
-- membuat unit baru langsung di titik penyerahan.
create or replace function public.hcga_create_and_assign_inventory_asset(
  p_employee_id uuid, p_item_type text, p_item_type_other text, p_item_name text,
  p_brand text, p_model text, p_serial_number text, p_specification text, p_condition text default 'baik',
  p_dxdiag_text text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_id uuid; v_handover_id uuid; v_loc_id uuid; v_tag text; v_parsed jsonb; v_spec text; v_append text;
begin
  if not (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA')) then
    raise exception 'Tidak memiliki akses inventaris karyawan';
  end if;
  perform public.hcga_validate_inventory_fields(p_item_type,p_item_type_other,p_item_name);

  select work_location_id into v_loc_id from public.employees where id=p_employee_id;
  if v_loc_id is null then
    raise exception 'Karyawan ini belum memiliki lokasi kerja di data master — set lokasi kerja karyawan dulu sebelum menyerahkan aset baru';
  end if;

  v_tag := public.generate_inventory_asset_tag(p_item_type,p_item_type_other,v_loc_id);

  v_spec := nullif(trim(p_specification),'');
  if p_item_type = 'laptop' and coalesce(trim(p_dxdiag_text),'') <> '' then
    v_parsed := public.parse_dxdiag_text(p_dxdiag_text);
    v_append := trim(both E'\n' from concat_ws(E'\n',
      case when v_parsed ? 'processor' then 'Processor: '||(v_parsed->>'processor') end,
      case when v_parsed ? 'memory' then 'Memory: '||(v_parsed->>'memory') end,
      case when v_parsed ? 'system_model' then 'System Model: '||(v_parsed->>'system_model') end,
      case when v_parsed ? 'gpu' then 'GPU: '||(v_parsed->>'gpu') end,
      case when v_parsed ? 'os' then 'OS: '||(v_parsed->>'os') end
    ));
    if length(coalesce(v_append,'')) > 0 then
      v_spec := trim(both E'\n' from coalesce(v_spec||E'\n','') || v_append);
    end if;
  end if;

  insert into public.employee_inventory_assets(
    asset_tag,item_type,item_type_other,item_name,brand,model,serial_number,specification,
    condition_current,current_status,current_employee_id,registered_by,
    detected_processor,detected_memory,detected_system_model,detected_gpu,detected_os
  ) values (
    v_tag,p_item_type,nullif(trim(p_item_type_other),''),trim(p_item_name),
    nullif(trim(p_brand),''),nullif(trim(p_model),''),nullif(trim(p_serial_number),''),
    v_spec,coalesce(p_condition,'baik'),'assigned',p_employee_id,auth.uid(),
    v_parsed->>'processor', v_parsed->>'memory', v_parsed->>'system_model', v_parsed->>'gpu', v_parsed->>'os'
  ) returning id into v_id;

  insert into public.employee_inventory_handovers(asset_id,employee_id,status,assigned_by)
  values (v_id,p_employee_id,'assigned',auth.uid())
  returning id into v_handover_id;

  insert into public.user_notifications(user_id,category,title,body,target_tab,entity_id)
  select au.user_id,'inventory','Inventaris baru untuk Anda',
    trim(p_item_name)||' telah didaftarkan sebagai inventaris Anda. Segera buka Inventaris Saya untuk memverifikasi penerimaan.',
    'Inventaris Saya', v_handover_id::text
  from public.app_users au where au.employee_id=p_employee_id;

  return (select to_jsonb(a) from public.employee_inventory_assets a where a.id=v_id);
end;
$function$;

-- Terbitkan / perbarui Berita Acara Serah Terima Inventaris (rekap kumulatif semua
-- barang yang sedang dipegang karyawan). BA lama yang masih 'aktif' otomatis ditandai
-- 'digantikan' (tetap tersimpan sebagai riwayat, tidak dihapus).
create or replace function public.issue_employee_inventory_receipt(p_employee_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_new_id uuid := gen_random_uuid();
  v_number text;
  v_items jsonb;
begin
  if not (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA')) then
    raise exception 'Tidak memiliki akses inventaris karyawan';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'asset_id', a.id, 'asset_tag', a.asset_tag, 'item_type', a.item_type, 'item_type_other', a.item_type_other,
    'item_name', a.item_name, 'brand', a.brand, 'model', a.model, 'serial_number', a.serial_number,
    'specification', a.specification, 'condition_current', a.condition_current,
    'detected_processor', a.detected_processor, 'detected_memory', a.detected_memory,
    'detected_system_model', a.detected_system_model, 'detected_gpu', a.detected_gpu, 'detected_os', a.detected_os,
    'assigned_at', h.assigned_at, 'handover_status', h.status
  ) order by h.assigned_at asc), '[]'::jsonb)
  into v_items
  from public.employee_inventory_handovers h
  join public.employee_inventory_assets a on a.id = h.asset_id
  where h.employee_id = p_employee_id and h.status in ('assigned','verified');

  if v_items is null or jsonb_array_length(v_items) = 0 then
    raise exception 'Karyawan ini belum memegang inventaris aktif untuk diterbitkan Berita Acara';
  end if;

  v_number := public.generate_employee_inventory_receipt_number();

  update public.employee_inventory_receipts
  set status = 'digantikan', superseded_at = now(), superseded_by_receipt_id = v_new_id
  where employee_id = p_employee_id and status = 'aktif';

  insert into public.employee_inventory_receipts(id, employee_id, receipt_number, status, issued_by, items_snapshot)
  values (v_new_id, p_employee_id, v_number, 'aktif', auth.uid(), v_items);

  return (select to_jsonb(r) from public.employee_inventory_receipts r where r.id = v_new_id);
end;
$function$;

-- get_my_inventory_workspace: tambah field "receipts" (BA Serah Terima Inventaris) --
-- admin lihat semua, karyawan hanya lihat miliknya sendiri.
create or replace function public.get_my_inventory_workspace()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_me uuid; v_admin boolean;
begin
  select employee_id into v_me from public.app_users where user_id=auth.uid() and status='active';
  v_admin := public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA');
  return jsonb_build_object(
    'admin', v_admin,
    'me', (select to_jsonb(x) from (
      select e.id, e.employee_no, e.full_name, coalesce(p.name,'-') position, e.status
      from public.employees e left join public.positions p on p.id=e.position_id
      where e.id=v_me
    ) x),
    'employees', case when v_admin then coalesce((select jsonb_agg(to_jsonb(x) order by x.full_name) from (
      select e.id, e.employee_no, e.full_name, coalesce(p.name,'-') position, e.status
      from public.employees e left join public.positions p on p.id=e.position_id
    ) x),'[]'::jsonb) else '[]'::jsonb end,
    'work_locations', case when v_admin then coalesce((select jsonb_agg(to_jsonb(x) order by x.name) from (
      select id, code, name from public.work_locations
    ) x),'[]'::jsonb) else '[]'::jsonb end,
    'assets', case when v_admin then coalesce((select jsonb_agg(to_jsonb(x) order by x.registered_at desc) from (
      select a.*, e.employee_no as current_employee_no, e.full_name as current_employee_name,
        wl.code as work_location_code, wl.name as work_location_name
      from public.employee_inventory_assets a
      left join public.employees e on e.id = a.current_employee_id
      left join public.work_locations wl on wl.id = a.work_location_id
    ) x),'[]'::jsonb) else '[]'::jsonb end,
    'handovers', case when v_admin then coalesce((select jsonb_agg(to_jsonb(x) order by x.assigned_at desc) from (
      select h.id as handover_id, h.status, h.assigned_at, h.verified_at, h.verified_condition_note,
        h.returned_at, h.return_condition, h.return_note,
        h.written_off_at, h.written_off_reason, h.estimated_loss_value, h.payroll_deduction_status,
        h.employee_id, e.employee_no, e.full_name as employee_name,
        a.id as asset_id, a.asset_tag, a.item_type, a.item_type_other, a.item_name, a.brand, a.model,
        a.serial_number, a.specification, a.condition_current
      from public.employee_inventory_handovers h
      join public.employee_inventory_assets a on a.id = h.asset_id
      join public.employees e on e.id = h.employee_id
    ) x),'[]'::jsonb) else '[]'::jsonb end,
    'my_items', coalesce((select jsonb_agg(to_jsonb(x) order by x.assigned_at desc) from (
      select h.id as handover_id, h.status, h.assigned_at, h.verified_at, h.verified_condition_note,
        h.returned_at, h.return_condition, h.return_note,
        h.written_off_at, h.written_off_reason, h.estimated_loss_value, h.payroll_deduction_status,
        a.id as asset_id, a.asset_tag, a.item_type, a.item_type_other, a.item_name, a.brand, a.model,
        a.serial_number, a.specification, a.condition_current,
        a.detected_processor, a.detected_memory, a.detected_system_model, a.detected_gpu, a.detected_os
      from public.employee_inventory_handovers h
      join public.employee_inventory_assets a on a.id = h.asset_id
      where h.employee_id = v_me
    ) x), '[]'::jsonb),
    'receipts', case when v_admin then coalesce((select jsonb_agg(to_jsonb(x) order by x.issued_at desc) from (
      select r.id, r.receipt_number, r.status, r.issued_at, r.superseded_at, r.superseded_by_receipt_id, r.items_snapshot,
        r.employee_id, e.employee_no, e.full_name as employee_name
      from public.employee_inventory_receipts r
      join public.employees e on e.id = r.employee_id
    ) x),'[]'::jsonb) else coalesce((select jsonb_agg(to_jsonb(x) order by x.issued_at desc) from (
      select r.id, r.receipt_number, r.status, r.issued_at, r.superseded_at, r.superseded_by_receipt_id, r.items_snapshot
      from public.employee_inventory_receipts r
      where r.employee_id = v_me
    ) x),'[]'::jsonb) end
  );
end;
$function$;

grant execute on function public.roman_month(int) to authenticated;
grant execute on function public.generate_employee_inventory_receipt_number() to authenticated;
grant execute on function public.parse_dxdiag_text(text) to authenticated;
grant execute on function public.issue_employee_inventory_receipt(uuid) to authenticated;

-- Advisory fix (applied same session): set explicit search_path on roman_month
-- and parse_dxdiag_text so they aren't flagged as role-mutable-search-path.
create or replace function public.roman_month(p_month int)
returns text
language sql
immutable
set search_path to 'public'
as $function$
  select (array['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'])[p_month];
$function$;

create or replace function public.parse_dxdiag_text(p_dxdiag_text text)
returns jsonb
language plpgsql
immutable
set search_path to 'public'
as $function$
declare v_processor text; v_memory text; v_system_model text; v_gpu text; v_os text;
begin
  if coalesce(trim(p_dxdiag_text),'') = '' then return '{}'::jsonb; end if;
  v_processor := substring(p_dxdiag_text from 'Processor:\s*([^\r\n]+)');
  v_memory := substring(p_dxdiag_text from 'Memory:\s*([^\r\n]+)');
  v_system_model := substring(p_dxdiag_text from 'System Model:\s*([^\r\n]+)');
  v_gpu := substring(p_dxdiag_text from 'Card name:\s*([^\r\n]+)');
  v_os := substring(p_dxdiag_text from 'Operating System:\s*([^\r\n]+)');
  return jsonb_strip_nulls(jsonb_build_object(
    'processor', nullif(trim(v_processor),''), 'memory', nullif(trim(v_memory),''),
    'system_model', nullif(trim(v_system_model),''), 'gpu', nullif(trim(v_gpu),''), 'os', nullif(trim(v_os),'')
  ));
end;
$function$;
