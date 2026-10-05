-- 1) Unifikasi rule approval Perjalanan Dinas: Luar Kota & Lokal sama-sama
--    utamanya ke Direktur, HCGA bisa mengambil alih (takeover) jika Direktur berhalangan.
create or replace function public.decide_business_trip(p_trip_id uuid, p_decision text, p_note text, p_takeover_reason text default null::text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare t record; v_is_admin boolean; v_is_director boolean; v_takeover boolean := false; v_st text;
begin
  if p_decision not in ('approved','rejected') then raise exception 'Keputusan tidak valid'; end if;
  select * into t from public.dinas_trips where id=p_trip_id for update;
  if not found then raise exception 'Pengajuan tidak ditemukan'; end if;
  if t.status <> 'submitted' then raise exception 'Pengajuan ini sudah diputuskan'; end if;

  v_is_admin := public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA');
  v_is_director := public.is_director();

  if not (v_is_director or v_is_admin) then
    raise exception 'Hanya Direktur atau HCGA yang dapat memutuskan perjalanan dinas';
  end if;
  if v_is_admin and not v_is_director then
    v_takeover := true;
    if coalesce(trim(p_takeover_reason),'')='' then raise exception 'Alasan ambil alih wajib diisi'; end if;
  end if;

  update public.dinas_trips set
    status = p_decision,
    decided_by = auth.uid(), decided_at = now(), decision_note = p_note,
    is_takeover = v_takeover, takeover_reason = case when v_takeover then p_takeover_reason else null end,
    updated_at = now()
  where id = p_trip_id;

  if p_decision='approved' and (t.trip_type='LUAR_KOTA' or (t.trip_type='LOKAL' and t.needs_surat_tugas)) then
    v_st := 'ST/'||to_char(now(),'YYYYMM')||'/'||upper(substr(replace(p_trip_id::text,'-',''),1,6));
    update public.dinas_trips set surat_tugas_number=v_st, surat_tugas_issued_at=now() where id=p_trip_id;
  end if;
end;
$function$;

-- 2) Modul Pelatihan & Pengembangan: Direktur boleh melihat workspace penuh (read-only,
--    kontrol mutasi lain tetap dikunci HCGA/super admin saja -- lihat save/delete/dst).
create or replace function public.get_training_workspace()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_categories jsonb; v_sessions jsonb;
begin
  if not (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA') or public.is_director()) then
    raise exception 'Akses modul Pelatihan & Pengembangan ditolak';
  end if;

  select coalesce(jsonb_agg(to_jsonb(c) order by c.sort_order),'[]'::jsonb) into v_categories
  from (select id, code, name, description, sort_order, is_active from public.training_categories order by sort_order) c;

  select coalesce(jsonb_agg(to_jsonb(s) order by s.session_date, s.start_time nulls last),'[]'::jsonb) into v_sessions
  from (
    select
      ts.id, ts.category_id, tc.name as category_name, ts.topic, ts.description, ts.target_audience,
      ts.session_date, ts.start_time, ts.end_time, ts.location, ts.trainer_name, ts.status, ts.notes,
      (select count(*) from public.training_materials tm where tm.session_id = ts.id) as material_count,
      (select count(*) from public.training_participants tp where tp.session_id = ts.id) as participant_count,
      (select count(*) from public.training_participants tp where tp.session_id = ts.id and tp.attendance_status = 'attended') as attended_count,
      (select coalesce(jsonb_agg(jsonb_build_object('id',tm.id,'file_name',tm.file_name,'file_path',tm.file_path,'file_type',tm.file_type) order by tm.uploaded_at),'[]'::jsonb)
       from public.training_materials tm where tm.session_id = ts.id) as materials
    from public.training_sessions ts
    join public.training_categories tc on tc.id = ts.category_id
  ) s;

  return jsonb_build_object('categories', v_categories, 'sessions', v_sessions);
end;
$function$;

-- 3) RPC baru untuk popup "Lihat laporan" Kehadiran (HCGA & Direktur): detail per
--    karyawan supaya bisa dikelompokkan per kategori (Terlambat, Absen, dst) dan diunduh.
create or replace function public.get_attendance_dashboard_detail(p_start date, p_end date)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_rows jsonb;
begin
  if not (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA') or public.is_director()) then
    raise exception 'Akses ditolak.';
  end if;

  select coalesce(jsonb_agg(to_jsonb(t) order by t.full_name, t.attendance_date),'[]'::jsonb) into v_rows
  from (
    select a.employee_id, e.employee_no, e.full_name, coalesce(pos.name,'-') as position_name,
           a.attendance_date, a.status, coalesce(a.late_minutes,0) as late_minutes, coalesce(a.early_leave_minutes,0) as early_leave_minutes
    from public.attendance_daily a
    join public.employees e on e.id = a.employee_id
    left join public.positions pos on pos.id = e.position_id
    where a.attendance_date between p_start and p_end and e.status = 'active'
  ) t;

  return v_rows;
end;
$function$;
