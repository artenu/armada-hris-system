-- Tambah field ukuran seragam & ukuran sepatu pada Biodata Pengemudi (FR.HCGA.09.10),
-- diminta user 25 Sep 2026 lewat form "Ubah Data Supir" (FleetModule.tsx).
-- Disimpan sebagai text (bukan enum) supaya fleksibel kalau suatu saat perlu nilai
-- di luar dropdown standar S/M/L/XL/XXL/XXXL & 38-45, tapi UI tetap dropdown standar.

alter table public.fleet_drivers
  add column if not exists uniform_size text,
  add column if not exists shoe_size text;

-- get_fleet_workspace() memakai `fd.*` (to_jsonb) untuk serialisasi driver, jadi
-- kolom baru otomatis ikut ter-expose ke frontend tanpa perlu ubah fungsi itu.

create or replace function public.save_fleet_driver(p_id uuid, p_driver jsonb, p_guarantor jsonb DEFAULT NULL::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_id uuid;
begin
  if not public.fleet_is_editor() then
    raise exception 'Akses ditolak';
  end if;
  if p_id is null then
    insert into public.fleet_drivers(
      full_name, nickname, birth_place, birth_date, domicile_address, phone_primary, phone_secondary,
      nik, sim_b2_number, sim_b2_expiry, education_level, driving_experience, previous_work_history,
      training_certification, health_notes, reference_name, reference_phone, status, join_date, email,
      doc_photo, doc_ktp, doc_sim, doc_kk, doc_guarantor_statement, doc_guarantor_ktp, doc_certification,
      notes, roster_group, roster_role, bank_name, bank_account_number, bank_account_holder,
      uniform_size, shoe_size,
      created_by, updated_by
    ) values (
      p_driver->>'full_name', p_driver->>'nickname', p_driver->>'birth_place', nullif(p_driver->>'birth_date','')::date,
      p_driver->>'domicile_address', p_driver->>'phone_primary', p_driver->>'phone_secondary',
      p_driver->>'nik', p_driver->>'sim_b2_number', nullif(p_driver->>'sim_b2_expiry','')::date,
      p_driver->>'education_level', p_driver->>'driving_experience', p_driver->>'previous_work_history',
      p_driver->>'training_certification', p_driver->>'health_notes', p_driver->>'reference_name', p_driver->>'reference_phone',
      coalesce(p_driver->>'status','PROSES'), coalesce(nullif(p_driver->>'join_date','')::date, current_date), p_driver->>'email',
      coalesce((p_driver->>'doc_photo')::boolean,false), coalesce((p_driver->>'doc_ktp')::boolean,false),
      coalesce((p_driver->>'doc_sim')::boolean,false), coalesce((p_driver->>'doc_kk')::boolean,false),
      coalesce((p_driver->>'doc_guarantor_statement')::boolean,false), coalesce((p_driver->>'doc_guarantor_ktp')::boolean,false),
      coalesce((p_driver->>'doc_certification')::boolean,false),
      p_driver->>'notes', p_driver->>'roster_group', coalesce(p_driver->>'roster_role','UNIT_TETAP'),
      p_driver->>'bank_name', p_driver->>'bank_account_number', p_driver->>'bank_account_holder',
      nullif(p_driver->>'uniform_size',''), nullif(p_driver->>'shoe_size',''),
      auth.uid(), auth.uid()
    ) returning id into v_id;
  else
    update public.fleet_drivers set
      full_name=p_driver->>'full_name', nickname=p_driver->>'nickname', birth_place=p_driver->>'birth_place',
      birth_date=nullif(p_driver->>'birth_date','')::date, domicile_address=p_driver->>'domicile_address',
      phone_primary=p_driver->>'phone_primary', phone_secondary=p_driver->>'phone_secondary',
      nik=p_driver->>'nik', sim_b2_number=p_driver->>'sim_b2_number',
      sim_b2_expiry=nullif(p_driver->>'sim_b2_expiry','')::date, education_level=p_driver->>'education_level',
      driving_experience=p_driver->>'driving_experience', previous_work_history=p_driver->>'previous_work_history',
      training_certification=p_driver->>'training_certification', health_notes=p_driver->>'health_notes',
      reference_name=p_driver->>'reference_name', reference_phone=p_driver->>'reference_phone',
      status=coalesce(p_driver->>'status',status), join_date=coalesce(nullif(p_driver->>'join_date','')::date,join_date),
      email=p_driver->>'email',
      doc_photo=coalesce((p_driver->>'doc_photo')::boolean,doc_photo), doc_ktp=coalesce((p_driver->>'doc_ktp')::boolean,doc_ktp),
      doc_sim=coalesce((p_driver->>'doc_sim')::boolean,doc_sim), doc_kk=coalesce((p_driver->>'doc_kk')::boolean,doc_kk),
      doc_guarantor_statement=coalesce((p_driver->>'doc_guarantor_statement')::boolean,doc_guarantor_statement),
      doc_guarantor_ktp=coalesce((p_driver->>'doc_guarantor_ktp')::boolean,doc_guarantor_ktp),
      doc_certification=coalesce((p_driver->>'doc_certification')::boolean,doc_certification),
      notes=p_driver->>'notes', roster_group=p_driver->>'roster_group',
      roster_role=coalesce(p_driver->>'roster_role',roster_role),
      bank_name=p_driver->>'bank_name', bank_account_number=p_driver->>'bank_account_number',
      bank_account_holder=p_driver->>'bank_account_holder',
      uniform_size=nullif(p_driver->>'uniform_size',''), shoe_size=nullif(p_driver->>'shoe_size',''),
      updated_by=auth.uid(), updated_at=now()
    where id=p_id
    returning id into v_id;
  end if;
  if p_guarantor is not null and (p_guarantor->>'full_name') is not null and length(trim(p_guarantor->>'full_name'))>0 then
    insert into public.driver_guarantors(driver_id, full_name, birth_place, birth_date, nik, address, phone, relationship)
    values (
      v_id, p_guarantor->>'full_name', p_guarantor->>'birth_place', nullif(p_guarantor->>'birth_date','')::date,
      p_guarantor->>'nik', p_guarantor->>'address', p_guarantor->>'phone', nullif(p_guarantor->>'relationship','')
    )
    on conflict (driver_id) do update set
      full_name=excluded.full_name, birth_place=excluded.birth_place, birth_date=excluded.birth_date,
      nik=excluded.nik, address=excluded.address, phone=excluded.phone, relationship=excluded.relationship,
      updated_at=now();
  end if;
  return v_id;
end;
$function$;
