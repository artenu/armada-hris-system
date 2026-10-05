-- Fitur baru: Tanda Terima Barang/Dokumen (serah-terima berantai Pengirim -> Penerima 1 -> Penerima 2)
-- Dipakai oleh SEMUA karyawan lewat ESS (menu "Tanda Terima"); data terkumpul di HCGA lewat
-- sub-modul baru "Tanda Terima" di dalam HCGA Command Center (mengikuti pola Instruksi Kerja/Rekrutmen).
-- Nomor tanda terima (TT-000123) digenerate atomik hanya saat diterbitkan (final), berurutan tanpa
-- reset, mengikuti pola employee_inventory_asset_sequences yang sudah ada untuk Nomor Aset.

create table public.handover_notes (
  id uuid primary key default gen_random_uuid(),
  note_number text unique,
  kind text not null check (kind in ('barang','dokumen')),
  status text not null default 'draft' check (status in ('draft','final','dibatalkan')),
  note_date date not null default current_date,
  sender_employee_id uuid not null references public.employees(id),
  receiver1_employee_id uuid references public.employees(id),
  receiver1_name text,
  receiver1_role_or_org text,
  receiver2_employee_id uuid references public.employees(id),
  receiver2_name text,
  receiver2_role_or_org text,
  finalized_at timestamptz,
  finalized_by uuid,
  cancelled_at timestamptz,
  cancelled_by uuid,
  cancel_reason text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.handover_note_items (
  id uuid primary key default gen_random_uuid(),
  note_id uuid not null references public.handover_notes(id) on delete cascade,
  sort_order integer not null default 0,
  item_name text not null,
  quantity numeric not null default 0,
  unit text not null default '',
  document_owner_name text,
  note text,
  created_at timestamptz not null default now()
);

create table public.handover_note_sequence (
  sequence_key text primary key,
  last_value bigint not null default 0
);

create index handover_notes_sender_idx on public.handover_notes(sender_employee_id);
create index handover_note_items_note_idx on public.handover_note_items(note_id);

alter table public.handover_notes enable row level security;
alter table public.handover_note_items enable row level security;
alter table public.handover_note_sequence enable row level security;

-- Semua akses baca/tulis lewat RPC SECURITY DEFINER di bawah (RPC yang menyaring milik
-- sendiri vs semua data). Policy tabel langsung hanya untuk admin/direktur, sama seperti
-- pola hcga_work_instructions.
create policy handover_notes_admin_write on public.handover_notes for all
  using (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA'))
  with check (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA'));
create policy handover_notes_read on public.handover_notes for select
  using (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA') or public.is_director());

create policy handover_note_items_admin_write on public.handover_note_items for all
  using (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA'))
  with check (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA'));
create policy handover_note_items_read on public.handover_note_items for select
  using (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA') or public.is_director());

create policy handover_note_sequence_admin on public.handover_note_sequence for all
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- Generator nomor atomik (aman dari tabrakan lintas karyawan yang menerbitkan bersamaan)
create or replace function public.generate_handover_note_number()
returns text
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_seq bigint;
begin
  insert into public.handover_note_sequence(sequence_key, last_value)
  values ('TT', 1)
  on conflict (sequence_key) do update set last_value = public.handover_note_sequence.last_value + 1
  returning last_value into v_seq;
  return 'TT-' || lpad(v_seq::text, 6, '0');
end;
$function$;

-- Workspace milik sendiri (ESS, semua karyawan): profil sendiri, daftar karyawan aktif
-- (untuk dropdown Penerima 1/2), dan riwayat tanda terima yang dibuat sendiri.
create or replace function public.get_my_handover_notes_workspace()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_me uuid;
begin
  select employee_id into v_me from public.app_users where user_id = auth.uid() and status = 'active';
  if v_me is null then raise exception 'Akun tidak terhubung ke data karyawan aktif'; end if;

  return jsonb_build_object(
    'me', (select to_jsonb(x) from (select e.id, e.employee_no, e.full_name from public.employees e where e.id = v_me) x),
    'employees', coalesce((select jsonb_agg(to_jsonb(x) order by x.full_name) from (
      select e.id, e.employee_no, e.full_name, coalesce(p.name,'-') as position
      from public.employees e left join public.positions p on p.id = e.position_id
      where e.status = 'active'
    ) x), '[]'::jsonb),
    'notes', coalesce((select jsonb_agg(to_jsonb(n) order by n.created_at desc) from (
      select
        hn.id, hn.note_number, hn.kind, hn.status, hn.note_date,
        hn.receiver1_employee_id, r1.full_name as receiver1_employee_name, hn.receiver1_name, hn.receiver1_role_or_org,
        hn.receiver2_employee_id, r2.full_name as receiver2_employee_name, hn.receiver2_name, hn.receiver2_role_or_org,
        hn.finalized_at, hn.cancelled_at, hn.cancel_reason, hn.created_at,
        (select coalesce(jsonb_agg(jsonb_build_object(
            'id', i.id, 'item_name', i.item_name, 'quantity', i.quantity, 'unit', i.unit,
            'document_owner_name', i.document_owner_name, 'note', i.note
          ) order by i.sort_order asc), '[]'::jsonb)
         from public.handover_note_items i where i.note_id = hn.id) as items
      from public.handover_notes hn
      left join public.employees r1 on r1.id = hn.receiver1_employee_id
      left join public.employees r2 on r2.id = hn.receiver2_employee_id
      where hn.sender_employee_id = v_me
    ) n), '[]'::jsonb)
  );
end;
$function$;

-- Workspace HCGA/Direktur: SEMUA tanda terima lintas karyawan (dashboard di HCGA Command Center).
create or replace function public.get_hcga_handover_notes_workspace()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA') or public.is_director()) then
    raise exception 'Akses Riwayat Tanda Terima HCGA ditolak';
  end if;

  return jsonb_build_object('notes', coalesce((select jsonb_agg(to_jsonb(n) order by n.created_at desc) from (
    select
      hn.id, hn.note_number, hn.kind, hn.status, hn.note_date,
      hn.sender_employee_id, se.full_name as sender_name, se.employee_no as sender_employee_no,
      hn.receiver1_employee_id, r1.full_name as receiver1_employee_name, hn.receiver1_name, hn.receiver1_role_or_org,
      hn.receiver2_employee_id, r2.full_name as receiver2_employee_name, hn.receiver2_name, hn.receiver2_role_or_org,
      hn.finalized_at, hn.cancelled_at, hn.cancel_reason, hn.created_at,
      (select coalesce(jsonb_agg(jsonb_build_object(
          'id', i.id, 'item_name', i.item_name, 'quantity', i.quantity, 'unit', i.unit,
          'document_owner_name', i.document_owner_name, 'note', i.note
        ) order by i.sort_order asc), '[]'::jsonb)
       from public.handover_note_items i where i.note_id = hn.id) as items
    from public.handover_notes hn
    left join public.employees se on se.id = hn.sender_employee_id
    left join public.employees r1 on r1.id = hn.receiver1_employee_id
    left join public.employees r2 on r2.id = hn.receiver2_employee_id
  ) n), '[]'::jsonb));
end;
$function$;

-- Simpan/perbarui draft milik sendiri (baris item ditulis ulang setiap simpan).
create or replace function public.save_handover_note_draft(
  p_id uuid,
  p_kind text,
  p_note_date date,
  p_receiver1_employee_id uuid,
  p_receiver1_name text,
  p_receiver1_role_or_org text,
  p_receiver2_employee_id uuid,
  p_receiver2_name text,
  p_receiver2_role_or_org text,
  p_items jsonb
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_me uuid;
  v_id uuid;
  v_status text;
  v_owner uuid;
  v_item jsonb;
  v_sort integer := 0;
begin
  select employee_id into v_me from public.app_users where user_id = auth.uid() and status = 'active';
  if v_me is null then raise exception 'Akun tidak terhubung ke data karyawan aktif'; end if;

  if p_kind not in ('barang','dokumen') then raise exception 'Jenis tanda terima tidak valid'; end if;
  if p_note_date is null then raise exception 'Tanggal wajib diisi'; end if;
  if p_receiver1_employee_id is null and (p_receiver1_name is null or trim(p_receiver1_name) = '') then
    raise exception 'Penerima 1 wajib diisi (pilih karyawan atau isi manual)';
  end if;
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'Minimal 1 baris item wajib diisi';
  end if;

  if p_id is null then
    insert into public.handover_notes(kind, note_date, sender_employee_id, receiver1_employee_id, receiver1_name, receiver1_role_or_org, receiver2_employee_id, receiver2_name, receiver2_role_or_org, created_by)
    values (p_kind, p_note_date, v_me, p_receiver1_employee_id, nullif(trim(coalesce(p_receiver1_name,'')),''), nullif(trim(coalesce(p_receiver1_role_or_org,'')),''), p_receiver2_employee_id, nullif(trim(coalesce(p_receiver2_name,'')),''), nullif(trim(coalesce(p_receiver2_role_or_org,'')),''), auth.uid())
    returning id into v_id;
  else
    select sender_employee_id, status into v_owner, v_status from public.handover_notes where id = p_id;
    if v_owner is null then raise exception 'Tanda terima tidak ditemukan'; end if;
    if v_owner <> v_me then raise exception 'Tanda terima ini bukan milik Anda'; end if;
    if v_status <> 'draft' then raise exception 'Tanda terima yang sudah diterbitkan tidak bisa diedit lagi'; end if;
    update public.handover_notes set
      kind = p_kind, note_date = p_note_date,
      receiver1_employee_id = p_receiver1_employee_id, receiver1_name = nullif(trim(coalesce(p_receiver1_name,'')),''), receiver1_role_or_org = nullif(trim(coalesce(p_receiver1_role_or_org,'')),''),
      receiver2_employee_id = p_receiver2_employee_id, receiver2_name = nullif(trim(coalesce(p_receiver2_name,'')),''), receiver2_role_or_org = nullif(trim(coalesce(p_receiver2_role_or_org,'')),''),
      updated_at = now()
    where id = p_id
    returning id into v_id;
    delete from public.handover_note_items where note_id = v_id;
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    insert into public.handover_note_items(note_id, sort_order, item_name, quantity, unit, document_owner_name, note)
    values (
      v_id, v_sort,
      trim(v_item->>'item_name'),
      coalesce((v_item->>'quantity')::numeric, 0),
      trim(coalesce(v_item->>'unit','')),
      nullif(trim(coalesce(v_item->>'document_owner_name','')),''),
      nullif(trim(coalesce(v_item->>'note','')),'')
    );
    v_sort := v_sort + 1;
  end loop;

  return v_id;
end;
$function$;

-- Terbitkan (final): generate nomor resmi atomik, kunci dari edit lebih lanjut.
create or replace function public.finalize_handover_note(p_id uuid)
returns text
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_me uuid; v_owner uuid; v_status text; v_number text; v_item_count integer;
begin
  select employee_id into v_me from public.app_users where user_id = auth.uid() and status = 'active';
  if v_me is null then raise exception 'Akun tidak terhubung ke data karyawan aktif'; end if;

  select sender_employee_id, status into v_owner, v_status from public.handover_notes where id = p_id;
  if v_owner is null then raise exception 'Tanda terima tidak ditemukan'; end if;
  if v_owner <> v_me then raise exception 'Tanda terima ini bukan milik Anda'; end if;
  if v_status <> 'draft' then raise exception 'Tanda terima ini sudah diterbitkan atau dibatalkan'; end if;

  select count(*) into v_item_count from public.handover_note_items where note_id = p_id;
  if v_item_count = 0 then raise exception 'Tidak bisa menerbitkan tanda terima tanpa item'; end if;

  v_number := public.generate_handover_note_number();
  update public.handover_notes set status = 'final', note_number = v_number, finalized_at = now(), finalized_by = auth.uid()
  where id = p_id;

  return v_number;
end;
$function$;

-- Batalkan: pemilik boleh batalkan miliknya sendiri (draft/final), HCGA boleh batalkan siapa saja.
create or replace function public.cancel_handover_note(p_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_me uuid; v_owner uuid; v_status text; v_is_admin boolean;
begin
  select employee_id into v_me from public.app_users where user_id = auth.uid() and status = 'active';
  v_is_admin := public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA');
  select sender_employee_id, status into v_owner, v_status from public.handover_notes where id = p_id;
  if v_owner is null then raise exception 'Tanda terima tidak ditemukan'; end if;
  if not (v_is_admin or v_owner = v_me) then raise exception 'Anda tidak berhak membatalkan tanda terima ini'; end if;
  if v_status = 'dibatalkan' then raise exception 'Tanda terima ini sudah dibatalkan'; end if;
  if p_reason is null or trim(p_reason) = '' then raise exception 'Alasan pembatalan wajib diisi'; end if;

  update public.handover_notes set status = 'dibatalkan', cancelled_at = now(), cancelled_by = auth.uid(), cancel_reason = trim(p_reason)
  where id = p_id;
end;
$function$;

-- Hapus permanen: HCGA-only.
create or replace function public.delete_handover_note(p_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA')) then
    raise exception 'Hanya HCGA yang dapat menghapus tanda terima secara permanen';
  end if;
  delete from public.handover_notes where id = p_id;
end;
$function$;

grant execute on function public.generate_handover_note_number() to authenticated;
grant execute on function public.get_my_handover_notes_workspace() to authenticated;
grant execute on function public.get_hcga_handover_notes_workspace() to authenticated;
grant execute on function public.save_handover_note_draft(uuid,text,date,uuid,text,text,uuid,text,text,jsonb) to authenticated;
grant execute on function public.finalize_handover_note(uuid) to authenticated;
grant execute on function public.cancel_handover_note(uuid,text) to authenticated;
grant execute on function public.delete_handover_note(uuid) to authenticated;
