-- Ekspansi besar modul Rekrutmen menjadi menu tersendiri (bukan lagi sub-tab
-- di dalam HCGA Command Center), mengikuti field resmi FR.HCGA.01.01-01.06:
--   01.01 Permintaan Tenaga Kerja  -> hcga_recruitment_requisitions (tanpa approval Direktur)
--   01.02 Aplikasi Calon Karyawan  -> hcga_recruitment_candidate_profiles (+ field baru: kesiapan kerja, status saat ini)
--   01.03 Hasil Interview          -> hcga_recruitment_interviews + hcga_recruitment_interview_scores
--   01.04 Checklist Dokumen        -> hcga_recruitment_document_checklist
--   01.05 Surat Panggilan Tes      -> hcga_recruitment_interview_letters (nomor surat kode UND)
--   01.06 Offering Letter          -> hcga_recruitment_offering_letters (nomor surat kode PK)
-- Ditambah: employees.recruitment_candidate_id (tombol "Rekrut sebagai Karyawan"),
-- perbaikan urutan status pipeline (lamaran -> screening -> test -> wawancara -> penawaran -> onboarding),
-- dan tautan isi biodata mandiri oleh kandidat (token, tanpa login, berlaku 7 hari).

-- ============================================================
-- 1. Perbaikan urutan status kandidat (V16.1 -> V17.0)
-- ============================================================
alter table public.hcga_recruitment_status_history
  drop constraint hcga_recruitment_status_history_status_check;
alter table public.hcga_recruitment_status_history
  add constraint hcga_recruitment_status_history_status_check
  check (status = any (array['lamaran','screening','test','wawancara','penawaran','onboarding','diterima','gagal']));

-- ============================================================
-- 2. Permintaan Tenaga Kerja (FR.HCGA.01.01) - tanpa gerbang Direktur
-- ============================================================
create table public.hcga_recruitment_requisitions (
  id uuid primary key default gen_random_uuid(),
  requester_employee_id uuid references public.employees(id),
  position_title text not null,
  department_id uuid references public.departments(id),
  headcount integer not null default 1,
  target_start_date date,
  employment_relationship text not null check (employment_relationship in ('pkwt','pkwtt')),
  pkwt_duration text,
  reason_type text not null check (reason_type in ('penambahan','menggantikan')),
  replacing_employee_id uuid references public.employees(id),
  workload_basis text,
  salary_range_min numeric,
  salary_range_max numeric,
  budget_note text,
  qual_age text,
  qual_education text,
  qual_skill text,
  qual_experience text,
  qual_competency text,
  status text not null default 'menunggu_verifikasi' check (status in ('menunggu_verifikasi','diverifikasi','dibatalkan')),
  posting_status text not null default 'draft' check (posting_status in ('draft','tayang','tutup')),
  posting_closed_note text,
  verified_by_employee_id uuid references public.employees(id),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);
create index hcga_recruitment_requisitions_dept_idx on public.hcga_recruitment_requisitions(department_id);
create index hcga_recruitment_requisitions_status_idx on public.hcga_recruitment_requisitions(status, posting_status);

alter table public.hcga_recruitment_candidates
  add column requisition_id uuid references public.hcga_recruitment_requisitions(id);
create index hcga_recruitment_candidates_requisition_idx on public.hcga_recruitment_candidates(requisition_id);

-- ============================================================
-- 3. Biodata Kandidat (FR.HCGA.01.02) - pola field selaras Data Karyawan
-- ============================================================
create table public.hcga_recruitment_candidate_profiles (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null unique references public.hcga_recruitment_candidates(id) on delete cascade,
  birth_place text,
  birth_date date,
  id_number text,
  domicile_address text,
  marital_status_admin text,
  email text,
  family_members jsonb not null default '[]'::jsonb,
  education_history jsonb not null default '[]'::jsonb,
  work_experience jsonb not null default '[]'::jsonb,
  courses_certifications jsonb not null default '[]'::jsonb,
  personality_traits jsonb not null default '[]'::jsonb,
  skills_text text,
  ref_work_name text,
  ref_work_phone text,
  ref_work_institution text,
  ref_work_relation text,
  ref_prof_name text,
  ref_prof_phone text,
  ref_prof_institution text,
  ref_prof_relation text,
  salary_expectation numeric,
  source_of_info text,
  work_readiness text,
  current_status text,
  consent_data_true boolean not null default false,
  filled_by text not null default 'hcga' check (filled_by in ('hcga','candidate_self')),
  self_fill_token text unique,
  self_fill_expires_at timestamptz,
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============================================================
-- 4. Checklist Dokumen (FR.HCGA.01.04)
-- ============================================================
create table public.hcga_recruitment_document_checklist (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null references public.hcga_recruitment_candidates(id) on delete cascade,
  document_name text not null,
  sort_order integer not null default 0,
  status text not null default 'belum' check (status in ('lengkap','belum','na')),
  note text,
  checked_by uuid references public.employees(id),
  checked_at timestamptz,
  created_at timestamptz not null default now()
);
create index hcga_recruitment_document_checklist_candidate_idx on public.hcga_recruitment_document_checklist(candidate_id);

-- ============================================================
-- 5. Hasil Interview (FR.HCGA.01.03) - dual rater, skor otomatis
-- ============================================================
create table public.hcga_recruitment_interviews (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null references public.hcga_recruitment_candidates(id) on delete cascade,
  interview_date date,
  hcga_interviewer_id uuid references public.employees(id),
  user_interviewer_id uuid references public.employees(id),
  status text not null default 'in_progress' check (status in ('in_progress','completed')),
  recommendation text check (recommendation in ('direkomendasikan','dipertimbangkan_ulang','tidak_direkomendasikan')),
  followup_note text,
  h_score numeric(5,2),
  t_score numeric(5,2),
  na_score numeric(5,2),
  grade text check (grade in ('A','B','C','D','E')),
  mandatory_met boolean,
  finalized_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);
create index hcga_recruitment_interviews_candidate_idx on public.hcga_recruitment_interviews(candidate_id);

create table public.hcga_recruitment_interview_scores (
  id uuid primary key default gen_random_uuid(),
  interview_id uuid not null references public.hcga_recruitment_interviews(id) on delete cascade,
  rater_type text not null check (rater_type in ('hcga','user')),
  aspect_key text not null,
  aspect_label text not null,
  score integer check (score between 1 and 5),
  evidence_text text,
  sort_order integer not null default 0,
  unique(interview_id, aspect_key)
);

-- ============================================================
-- 6. Penomoran surat korespondensi rekrutmen (belum tercakup skema
--    SK/SE/ND/SR/IK/SS/SPK grup) - kode baru UND & PK, reset tahunan.
-- ============================================================
create table public.hcga_letter_number_counters (
  kode_jenis text not null,
  entity_code text not null,
  year integer not null,
  last_seq integer not null default 0,
  primary key (kode_jenis, entity_code, year)
);

create or replace function public.next_hcga_letter_number(p_kode_jenis text, p_entity_code text)
returns text
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_year int := extract(year from current_date)::int;
  v_seq int;
  v_month_roman text;
begin
  insert into public.hcga_letter_number_counters(kode_jenis, entity_code, year, last_seq)
  values (p_kode_jenis, p_entity_code, v_year, 1)
  on conflict (kode_jenis, entity_code, year)
  do update set last_seq = public.hcga_letter_number_counters.last_seq + 1
  returning last_seq into v_seq;

  v_month_roman := (array['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'])[extract(month from current_date)::int];
  return format('%s/%s/%s/%s/%s', p_kode_jenis, lpad(v_seq::text,3,'0'), p_entity_code, v_month_roman, v_year);
end;
$function$;

-- ============================================================
-- 7. Surat Panggilan Tes/Interview (FR.HCGA.01.05)
-- ============================================================
create table public.hcga_recruitment_interview_letters (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null references public.hcga_recruitment_candidates(id) on delete cascade,
  letter_no text not null unique,
  letter_date date not null default current_date,
  test_type text,
  schedule_at timestamptz,
  timezone_label text,
  location_or_link text,
  hcga_contact text,
  required_documents jsonb not null default '[]'::jsonb,
  issued_by_employee_id uuid references public.employees(id),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);
create index hcga_recruitment_interview_letters_candidate_idx on public.hcga_recruitment_interview_letters(candidate_id);

-- ============================================================
-- 8. Surat Penawaran Kerja / Offering Letter (FR.HCGA.01.06)
-- ============================================================
create table public.hcga_recruitment_offering_letters (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null references public.hcga_recruitment_candidates(id) on delete cascade,
  letter_no text not null unique,
  letter_date date not null default current_date,
  position_title text,
  department_id uuid references public.departments(id),
  employment_relationship text check (employment_relationship in ('pkwt','pkwtt')),
  pkwt_duration text,
  base_salary numeric,
  allowance_note text,
  join_date date,
  work_location text,
  confirmation_deadline timestamptz,
  hcga_contact text,
  issued_by_employee_id uuid references public.employees(id),
  candidate_response text check (candidate_response in ('menerima','menolak')),
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);
create index hcga_recruitment_offering_letters_candidate_idx on public.hcga_recruitment_offering_letters(candidate_id);

-- ============================================================
-- 9. Tombol "Rekrut sebagai Karyawan" - jejak audit di employees
-- ============================================================
alter table public.employees
  add column recruitment_candidate_id uuid references public.hcga_recruitment_candidates(id);
create unique index employees_recruitment_candidate_id_uidx
  on public.employees(recruitment_candidate_id) where recruitment_candidate_id is not null;

-- ============================================================
-- 10. RLS - pola admin ALL + direktur SELECT-only (konsisten modul HCGA lain)
-- ============================================================
alter table public.hcga_recruitment_requisitions enable row level security;
alter table public.hcga_recruitment_candidate_profiles enable row level security;
alter table public.hcga_recruitment_document_checklist enable row level security;
alter table public.hcga_recruitment_interviews enable row level security;
alter table public.hcga_recruitment_interview_scores enable row level security;
alter table public.hcga_recruitment_interview_letters enable row level security;
alter table public.hcga_recruitment_offering_letters enable row level security;
alter table public.hcga_letter_number_counters enable row level security;

create policy hcga_recruitment_requisitions_admin_write on public.hcga_recruitment_requisitions for all
  using (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA'))
  with check (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA'));
create policy hcga_recruitment_requisitions_read on public.hcga_recruitment_requisitions for select
  using (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA') or public.is_director());

create policy hcga_recruitment_candidate_profiles_admin_write on public.hcga_recruitment_candidate_profiles for all
  using (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA'))
  with check (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA'));
create policy hcga_recruitment_candidate_profiles_read on public.hcga_recruitment_candidate_profiles for select
  using (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA') or public.is_director());

create policy hcga_recruitment_document_checklist_admin_write on public.hcga_recruitment_document_checklist for all
  using (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA'))
  with check (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA'));
create policy hcga_recruitment_document_checklist_read on public.hcga_recruitment_document_checklist for select
  using (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA') or public.is_director());

create policy hcga_recruitment_interviews_admin_write on public.hcga_recruitment_interviews for all
  using (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA'))
  with check (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA'));
create policy hcga_recruitment_interviews_read on public.hcga_recruitment_interviews for select
  using (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA') or public.is_director());

create policy hcga_recruitment_interview_scores_admin_write on public.hcga_recruitment_interview_scores for all
  using (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA'))
  with check (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA'));
create policy hcga_recruitment_interview_scores_read on public.hcga_recruitment_interview_scores for select
  using (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA') or public.is_director());

create policy hcga_recruitment_interview_letters_admin_write on public.hcga_recruitment_interview_letters for all
  using (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA'))
  with check (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA'));
create policy hcga_recruitment_interview_letters_read on public.hcga_recruitment_interview_letters for select
  using (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA') or public.is_director());

create policy hcga_recruitment_offering_letters_admin_write on public.hcga_recruitment_offering_letters for all
  using (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA'))
  with check (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA'));
create policy hcga_recruitment_offering_letters_read on public.hcga_recruitment_offering_letters for select
  using (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA') or public.is_director());

create policy hcga_letter_number_counters_admin_all on public.hcga_letter_number_counters for all
  using (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA'))
  with check (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA'));

-- ============================================================
-- 11. RPC - Permintaan Tenaga Kerja (FR.HCGA.01.01), tanpa approval Direktur
-- ============================================================
create or replace function public.save_hcga_recruitment_requisition(
  p_id uuid, p_requester_employee_id uuid, p_position_title text, p_department_id uuid, p_headcount integer,
  p_target_start_date date, p_employment_relationship text, p_pkwt_duration text, p_reason_type text,
  p_replacing_employee_id uuid, p_workload_basis text, p_salary_range_min numeric, p_salary_range_max numeric,
  p_budget_note text, p_qual_age text, p_qual_education text, p_qual_skill text, p_qual_experience text, p_qual_competency text
) returns uuid
language plpgsql security definer set search_path to 'public'
as $function$
declare v_id uuid;
begin
  if not (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA')) then
    raise exception 'Akses Rekrutmen HCGA ditolak';
  end if;
  if p_position_title is null or trim(p_position_title) = '' then raise exception 'Posisi yang dibutuhkan wajib diisi'; end if;
  if p_employment_relationship not in ('pkwt','pkwtt') then raise exception 'Jenis hubungan kerja tidak valid'; end if;
  if p_reason_type not in ('penambahan','menggantikan') then raise exception 'Alasan kebutuhan tidak valid'; end if;
  if coalesce(p_headcount,0) < 1 then raise exception 'Jumlah dibutuhkan minimal 1 orang'; end if;

  if p_id is null then
    insert into public.hcga_recruitment_requisitions(
      requester_employee_id, position_title, department_id, headcount, target_start_date,
      employment_relationship, pkwt_duration, reason_type, replacing_employee_id, workload_basis,
      salary_range_min, salary_range_max, budget_note, qual_age, qual_education, qual_skill, qual_experience, qual_competency, created_by
    ) values (
      p_requester_employee_id, trim(p_position_title), p_department_id, p_headcount, p_target_start_date,
      p_employment_relationship, p_pkwt_duration, p_reason_type, p_replacing_employee_id, p_workload_basis,
      p_salary_range_min, p_salary_range_max, p_budget_note, p_qual_age, p_qual_education, p_qual_skill, p_qual_experience, p_qual_competency, auth.uid()
    ) returning id into v_id;
  else
    update public.hcga_recruitment_requisitions set
      requester_employee_id=p_requester_employee_id, position_title=trim(p_position_title), department_id=p_department_id,
      headcount=p_headcount, target_start_date=p_target_start_date, employment_relationship=p_employment_relationship,
      pkwt_duration=p_pkwt_duration, reason_type=p_reason_type, replacing_employee_id=p_replacing_employee_id,
      workload_basis=p_workload_basis, salary_range_min=p_salary_range_min, salary_range_max=p_salary_range_max,
      budget_note=p_budget_note, qual_age=p_qual_age, qual_education=p_qual_education, qual_skill=p_qual_skill,
      qual_experience=p_qual_experience, qual_competency=p_qual_competency, updated_at=now()
    where id=p_id
    returning id into v_id;
    if v_id is null then raise exception 'Permintaan tidak ditemukan'; end if;
  end if;
  return v_id;
end;
$function$;

create or replace function public.verify_hcga_recruitment_requisition(p_id uuid)
returns void language plpgsql security definer set search_path to 'public'
as $function$
declare v_emp uuid;
begin
  if not (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA')) then raise exception 'Akses ditolak'; end if;
  select employee_id into v_emp from public.app_users where user_id=auth.uid();
  update public.hcga_recruitment_requisitions
    set status='diverifikasi', posting_status='tayang', verified_by_employee_id=v_emp, verified_at=now()
  where id=p_id;
end;
$function$;

create or replace function public.close_hcga_recruitment_requisition(p_id uuid, p_note text)
returns void language plpgsql security definer set search_path to 'public'
as $function$
begin
  if not (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA')) then raise exception 'Akses ditolak'; end if;
  update public.hcga_recruitment_requisitions set posting_status='tutup', posting_closed_note=p_note where id=p_id;
end;
$function$;

-- ============================================================
-- 12. RPC - Kandidat (V17: requisition_id + seed checklist + status awal "lamaran")
-- ============================================================
create or replace function public.save_hcga_recruitment_candidate(
  p_id uuid, p_candidate_name text, p_position_level text, p_department_id uuid, p_position_type text,
  p_screening_date date, p_short_address text, p_phone_no text,
  p_requisition_id uuid default null,
  p_initial_status text default null, p_initial_status_date date default null, p_initial_note text default null
) returns uuid
language plpgsql security definer set search_path to 'public'
as $function$
declare v_id uuid;
begin
  if not (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA')) then
    raise exception 'Akses Dashboard Rekrutmen HCGA ditolak';
  end if;
  if p_candidate_name is null or trim(p_candidate_name) = '' then raise exception 'Nama kandidat wajib diisi'; end if;
  if p_position_level not in ('staf','spv','ops') then raise exception 'Posisi (Staf/SPV/Ops) tidak valid'; end if;
  if p_position_type not in ('baru','menggantikan') then raise exception 'Jenis posisi tidak valid'; end if;

  if p_id is null then
    insert into public.hcga_recruitment_candidates(candidate_name, position_level, department_id, position_type, screening_date, short_address, phone_no, requisition_id, created_by)
    values (trim(p_candidate_name), p_position_level, p_department_id, p_position_type, p_screening_date, p_short_address, p_phone_no, p_requisition_id, auth.uid())
    returning id into v_id;

    insert into public.hcga_recruitment_status_history(candidate_id, status, status_date, note, created_by)
    values (v_id, coalesce(p_initial_status,'lamaran'), coalesce(p_initial_status_date, current_date), p_initial_note, auth.uid());

    insert into public.hcga_recruitment_document_checklist(candidate_id, document_name, sort_order) values
      (v_id, 'KTP (tahap administrasi)', 1),
      (v_id, 'Curriculum Vitae (CV) / Daftar Riwayat Hidup', 2),
      (v_id, 'Ijazah dan Transkrip Nilai Pendidikan Terakhir', 3),
      (v_id, 'Pas Foto', 4),
      (v_id, 'SKCK', 5),
      (v_id, 'Surat Pengalaman Kerja / Referensi Kerja', 6),
      (v_id, 'Sertifikat Pendukung', 7),
      (v_id, 'Surat Lamaran Kerja', 8);
  else
    update public.hcga_recruitment_candidates set
      candidate_name = trim(p_candidate_name), position_level = p_position_level, department_id = p_department_id,
      position_type = p_position_type, screening_date = p_screening_date, short_address = p_short_address, phone_no = p_phone_no,
      requisition_id = p_requisition_id
    where id = p_id
    returning id into v_id;
    if v_id is null then raise exception 'Kandidat tidak ditemukan'; end if;
  end if;
  return v_id;
end;
$function$;

create or replace function public.add_hcga_recruitment_status(p_candidate_id uuid, p_status text, p_status_date date, p_note text)
returns uuid language plpgsql security definer set search_path to 'public'
as $function$
declare v_id uuid;
begin
  if not (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA')) then
    raise exception 'Akses Dashboard Rekrutmen HCGA ditolak';
  end if;
  if p_status not in ('lamaran','screening','test','wawancara','penawaran','onboarding','diterima','gagal') then raise exception 'Status tidak valid'; end if;
  if p_status_date is null then raise exception 'Tanggal status wajib diisi'; end if;
  if not exists (select 1 from public.hcga_recruitment_candidates where id = p_candidate_id) then
    raise exception 'Kandidat tidak ditemukan';
  end if;

  insert into public.hcga_recruitment_status_history(candidate_id, status, status_date, note, created_by)
  values (p_candidate_id, p_status, p_status_date, p_note, auth.uid())
  returning id into v_id;
  return v_id;
end;
$function$;

-- ============================================================
-- 13. RPC - Biodata Kandidat (FR.HCGA.01.02) + tautan isi mandiri
-- ============================================================
create or replace function public.save_hcga_recruitment_candidate_profile(
  p_candidate_id uuid,
  p_birth_place text, p_birth_date date, p_id_number text, p_domicile_address text,
  p_marital_status_admin text, p_email text,
  p_family_members jsonb, p_education_history jsonb, p_work_experience jsonb,
  p_courses_certifications jsonb, p_personality_traits jsonb, p_skills_text text,
  p_ref_work_name text, p_ref_work_phone text, p_ref_work_institution text, p_ref_work_relation text,
  p_ref_prof_name text, p_ref_prof_phone text, p_ref_prof_institution text, p_ref_prof_relation text,
  p_salary_expectation numeric, p_source_of_info text, p_work_readiness text, p_current_status text
) returns uuid
language plpgsql security definer set search_path to 'public'
as $function$
declare v_id uuid;
begin
  if not (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA')) then
    raise exception 'Akses Rekrutmen HCGA ditolak';
  end if;
  if not exists(select 1 from public.hcga_recruitment_candidates where id=p_candidate_id) then
    raise exception 'Kandidat tidak ditemukan';
  end if;

  insert into public.hcga_recruitment_candidate_profiles(
    candidate_id, birth_place, birth_date, id_number, domicile_address, marital_status_admin, email,
    family_members, education_history, work_experience, courses_certifications, personality_traits, skills_text,
    ref_work_name, ref_work_phone, ref_work_institution, ref_work_relation,
    ref_prof_name, ref_prof_phone, ref_prof_institution, ref_prof_relation,
    salary_expectation, source_of_info, work_readiness, current_status, filled_by
  ) values (
    p_candidate_id, p_birth_place, p_birth_date, p_id_number, p_domicile_address, p_marital_status_admin, nullif(lower(trim(p_email)),''),
    coalesce(p_family_members,'[]'::jsonb), coalesce(p_education_history,'[]'::jsonb), coalesce(p_work_experience,'[]'::jsonb),
    coalesce(p_courses_certifications,'[]'::jsonb), coalesce(p_personality_traits,'[]'::jsonb), p_skills_text,
    p_ref_work_name, p_ref_work_phone, p_ref_work_institution, p_ref_work_relation,
    p_ref_prof_name, p_ref_prof_phone, p_ref_prof_institution, p_ref_prof_relation,
    p_salary_expectation, p_source_of_info, p_work_readiness, p_current_status, 'hcga'
  )
  on conflict (candidate_id) do update set
    birth_place=excluded.birth_place, birth_date=excluded.birth_date, id_number=excluded.id_number,
    domicile_address=excluded.domicile_address, marital_status_admin=excluded.marital_status_admin, email=excluded.email,
    family_members=excluded.family_members, education_history=excluded.education_history, work_experience=excluded.work_experience,
    courses_certifications=excluded.courses_certifications, personality_traits=excluded.personality_traits, skills_text=excluded.skills_text,
    ref_work_name=excluded.ref_work_name, ref_work_phone=excluded.ref_work_phone, ref_work_institution=excluded.ref_work_institution, ref_work_relation=excluded.ref_work_relation,
    ref_prof_name=excluded.ref_prof_name, ref_prof_phone=excluded.ref_prof_phone, ref_prof_institution=excluded.ref_prof_institution, ref_prof_relation=excluded.ref_prof_relation,
    salary_expectation=excluded.salary_expectation, source_of_info=excluded.source_of_info, work_readiness=excluded.work_readiness, current_status=excluded.current_status,
    updated_at=now()
  returning id into v_id;
  return v_id;
end;
$function$;

create or replace function public.generate_hcga_candidate_self_fill_link(p_candidate_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare v_token text; v_expires timestamptz;
begin
  if not (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA')) then raise exception 'Akses ditolak'; end if;
  if not exists(select 1 from public.hcga_recruitment_candidates where id=p_candidate_id) then raise exception 'Kandidat tidak ditemukan'; end if;
  v_token := encode(gen_random_bytes(20), 'hex');
  v_expires := now() + interval '7 days';

  insert into public.hcga_recruitment_candidate_profiles(candidate_id, self_fill_token, self_fill_expires_at, filled_by)
  values (p_candidate_id, v_token, v_expires, 'hcga')
  on conflict (candidate_id) do update set self_fill_token=v_token, self_fill_expires_at=v_expires, submitted_at=null;

  return jsonb_build_object('token', v_token, 'expires_at', v_expires);
end;
$function$;

create or replace function public.get_candidate_self_fill_form(p_token text)
returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare v_profile public.hcga_recruitment_candidate_profiles%rowtype; v_candidate public.hcga_recruitment_candidates%rowtype;
begin
  select * into v_profile from public.hcga_recruitment_candidate_profiles where self_fill_token=p_token;
  if v_profile.id is null then raise exception 'Tautan tidak valid'; end if;
  if v_profile.self_fill_expires_at < now() then raise exception 'Tautan sudah kedaluwarsa. Hubungi HCGA untuk tautan baru.'; end if;
  if v_profile.submitted_at is not null then raise exception 'Biodata sudah dikirim sebelumnya. Hubungi HCGA jika perlu perubahan.'; end if;

  select * into v_candidate from public.hcga_recruitment_candidates where id=v_profile.candidate_id;
  return jsonb_build_object(
    'candidate_name', v_candidate.candidate_name,
    'phone_no', v_candidate.phone_no,
    'draft', (to_jsonb(v_profile) - 'self_fill_token')
  );
end;
$function$;

create or replace function public.submit_candidate_self_fill(
  p_token text,
  p_birth_place text, p_birth_date date, p_id_number text, p_domicile_address text,
  p_marital_status_admin text, p_email text,
  p_family_members jsonb, p_education_history jsonb, p_work_experience jsonb,
  p_courses_certifications jsonb, p_personality_traits jsonb, p_skills_text text,
  p_ref_work_name text, p_ref_work_phone text, p_ref_work_institution text, p_ref_work_relation text,
  p_ref_prof_name text, p_ref_prof_phone text, p_ref_prof_institution text, p_ref_prof_relation text,
  p_salary_expectation numeric, p_source_of_info text, p_work_readiness text, p_current_status text,
  p_consent boolean
) returns void
language plpgsql security definer set search_path to 'public'
as $function$
declare v_id uuid; v_expires timestamptz; v_submitted timestamptz;
begin
  select id, self_fill_expires_at, submitted_at into v_id, v_expires, v_submitted
  from public.hcga_recruitment_candidate_profiles where self_fill_token=p_token;
  if v_id is null then raise exception 'Tautan tidak valid'; end if;
  if v_expires < now() then raise exception 'Tautan sudah kedaluwarsa'; end if;
  if v_submitted is not null then raise exception 'Biodata sudah dikirim sebelumnya'; end if;
  if not coalesce(p_consent,false) then raise exception 'Persetujuan data wajib dicentang'; end if;

  update public.hcga_recruitment_candidate_profiles set
    birth_place=p_birth_place, birth_date=p_birth_date, id_number=p_id_number, domicile_address=p_domicile_address,
    marital_status_admin=p_marital_status_admin, email=nullif(lower(trim(p_email)),''),
    family_members=coalesce(p_family_members,'[]'::jsonb), education_history=coalesce(p_education_history,'[]'::jsonb),
    work_experience=coalesce(p_work_experience,'[]'::jsonb), courses_certifications=coalesce(p_courses_certifications,'[]'::jsonb),
    personality_traits=coalesce(p_personality_traits,'[]'::jsonb), skills_text=p_skills_text,
    ref_work_name=p_ref_work_name, ref_work_phone=p_ref_work_phone, ref_work_institution=p_ref_work_institution, ref_work_relation=p_ref_work_relation,
    ref_prof_name=p_ref_prof_name, ref_prof_phone=p_ref_prof_phone, ref_prof_institution=p_ref_prof_institution, ref_prof_relation=p_ref_prof_relation,
    salary_expectation=p_salary_expectation, source_of_info=p_source_of_info, work_readiness=p_work_readiness, current_status=p_current_status,
    consent_data_true=true, filled_by='candidate_self', submitted_at=now(), updated_at=now()
  where id=v_id;
end;
$function$;

-- ============================================================
-- 14. RPC - Checklist Dokumen (FR.HCGA.01.04)
-- ============================================================
create or replace function public.set_hcga_recruitment_document_status(p_checklist_id uuid, p_status text, p_note text)
returns void language plpgsql security definer set search_path to 'public'
as $function$
declare v_emp uuid;
begin
  if not (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA')) then raise exception 'Akses ditolak'; end if;
  if p_status not in ('lengkap','belum','na') then raise exception 'Status dokumen tidak valid'; end if;
  select employee_id into v_emp from public.app_users where user_id=auth.uid();
  update public.hcga_recruitment_document_checklist
    set status=p_status, note=p_note, checked_by=v_emp, checked_at=now()
  where id=p_checklist_id;
end;
$function$;

-- ============================================================
-- 15. RPC - Interview & Penilaian (FR.HCGA.01.03)
-- ============================================================
create or replace function public.save_hcga_recruitment_interview(p_id uuid, p_candidate_id uuid, p_interview_date date, p_hcga_interviewer_id uuid, p_user_interviewer_id uuid)
returns uuid language plpgsql security definer set search_path to 'public'
as $function$
declare v_id uuid;
begin
  if not (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA')) then raise exception 'Akses ditolak'; end if;

  if p_id is null then
    insert into public.hcga_recruitment_interviews(candidate_id, interview_date, hcga_interviewer_id, user_interviewer_id, created_by)
    values (p_candidate_id, p_interview_date, p_hcga_interviewer_id, p_user_interviewer_id, auth.uid())
    returning id into v_id;

    insert into public.hcga_recruitment_interview_scores(interview_id, rater_type, aspect_key, aspect_label, sort_order) values
      (v_id,'hcga','integritas','Integritas dan tanggung jawab',1),
      (v_id,'hcga','motivasi','Motivasi kerja',2),
      (v_id,'hcga','komunikasi','Komunikasi',3),
      (v_id,'hcga','kerja_sama','Kerja sama',4),
      (v_id,'hcga','adaptasi_disiplin','Adaptasi dan disiplin',5),
      (v_id,'user','pengetahuan_jabatan','Pengetahuan jabatan',6),
      (v_id,'user','keterampilan_praktis','Keterampilan praktis',7),
      (v_id,'user','pemecahan_masalah','Pemecahan masalah',8),
      (v_id,'user','mutu_ketelitian','Mutu dan ketelitian',9),
      (v_id,'user','sop_k3','SOP dan keselamatan kerja',10);
  else
    update public.hcga_recruitment_interviews set
      interview_date=p_interview_date, hcga_interviewer_id=p_hcga_interviewer_id, user_interviewer_id=p_user_interviewer_id, updated_at=now()
    where id=p_id
    returning id into v_id;
    if v_id is null then raise exception 'Sesi interview tidak ditemukan'; end if;
  end if;
  return v_id;
end;
$function$;

create or replace function public.save_hcga_recruitment_interview_score(p_score_id uuid, p_score integer, p_evidence_text text)
returns void language plpgsql security definer set search_path to 'public'
as $function$
begin
  if not (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA')) then raise exception 'Akses ditolak'; end if;
  if p_score is not null and (p_score < 1 or p_score > 5) then raise exception 'Skor harus 1-5'; end if;
  update public.hcga_recruitment_interview_scores set score=p_score, evidence_text=p_evidence_text where id=p_score_id;
end;
$function$;

create or replace function public.finalize_hcga_recruitment_interview(p_interview_id uuid, p_recommendation text, p_followup_note text)
returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_h numeric; v_t numeric; v_na numeric; v_grade text; v_mandatory_met boolean;
  v_incomplete int; v_missing_evidence int;
begin
  if not (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA')) then raise exception 'Akses ditolak'; end if;
  if p_recommendation not in ('direkomendasikan','dipertimbangkan_ulang','tidak_direkomendasikan') then
    raise exception 'Rekomendasi tidak valid';
  end if;

  select count(*) filter (where score is null) into v_incomplete from public.hcga_recruitment_interview_scores where interview_id=p_interview_id;
  if v_incomplete > 0 then raise exception 'Semua 10 aspek wajib dinilai sebelum finalisasi (% belum diisi: %)', v_incomplete, v_incomplete; end if;

  select count(*) filter (where nullif(trim(evidence_text),'') is null) into v_missing_evidence from public.hcga_recruitment_interview_scores where interview_id=p_interview_id;
  if v_missing_evidence > 0 then raise exception 'Bukti wawancara wajib diisi untuk semua aspek (% belum ada bukti: %)', v_missing_evidence, v_missing_evidence; end if;

  select round(sum(score) filter (where rater_type='hcga')::numeric/25*100, 2) into v_h from public.hcga_recruitment_interview_scores where interview_id=p_interview_id;
  select round(sum(score) filter (where rater_type='user')::numeric/25*100, 2) into v_t from public.hcga_recruitment_interview_scores where interview_id=p_interview_id;
  v_na := round(v_h*0.4 + v_t*0.6, 2);
  v_grade := case
    when v_na >= 85 then 'A' when v_na >= 70 then 'B' when v_na >= 60 then 'C' when v_na >= 40 then 'D' else 'E' end;
  select bool_and(score >= 3) into v_mandatory_met from public.hcga_recruitment_interview_scores where interview_id=p_interview_id;

  update public.hcga_recruitment_interviews set
    status='completed', recommendation=p_recommendation, followup_note=p_followup_note,
    h_score=v_h, t_score=v_t, na_score=v_na, grade=v_grade, mandatory_met=coalesce(v_mandatory_met,false), finalized_at=now(), updated_at=now()
  where id=p_interview_id;

  return jsonb_build_object('h_score',v_h,'t_score',v_t,'na_score',v_na,'grade',v_grade,'mandatory_met',coalesce(v_mandatory_met,false));
end;
$function$;

-- ============================================================
-- 16. RPC - Surat Panggilan Tes/Interview (FR.HCGA.01.05) & Offering Letter (FR.HCGA.01.06)
-- ============================================================
create or replace function public.issue_hcga_recruitment_interview_letter(
  p_candidate_id uuid, p_test_type text, p_schedule_at timestamptz, p_timezone_label text,
  p_location_or_link text, p_hcga_contact text, p_required_documents jsonb, p_issued_by_employee_id uuid
) returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare v_entity text; v_no text; v_row public.hcga_recruitment_interview_letters%rowtype;
begin
  if not (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA')) then raise exception 'Akses ditolak'; end if;
  select c.code into v_entity
  from public.hcga_recruitment_candidates rc
  left join public.departments d on d.id = rc.department_id
  left join public.companies c on c.id = d.company_id
  where rc.id = p_candidate_id;

  v_no := public.next_hcga_letter_number('UND', coalesce(v_entity,'ALI'));
  insert into public.hcga_recruitment_interview_letters(candidate_id, letter_no, test_type, schedule_at, timezone_label, location_or_link, hcga_contact, required_documents, issued_by_employee_id, created_by)
  values (p_candidate_id, v_no, p_test_type, p_schedule_at, p_timezone_label, p_location_or_link, p_hcga_contact, coalesce(p_required_documents,'[]'::jsonb), p_issued_by_employee_id, auth.uid())
  returning * into v_row;
  return to_jsonb(v_row);
end;
$function$;

create or replace function public.issue_hcga_recruitment_offering_letter(
  p_candidate_id uuid, p_position_title text, p_department_id uuid, p_employment_relationship text, p_pkwt_duration text,
  p_base_salary numeric, p_allowance_note text, p_join_date date, p_work_location text,
  p_confirmation_deadline timestamptz, p_hcga_contact text, p_issued_by_employee_id uuid
) returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare v_entity text; v_no text; v_row public.hcga_recruitment_offering_letters%rowtype;
begin
  if not (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA')) then raise exception 'Akses ditolak'; end if;
  select c.code into v_entity from public.departments d left join public.companies c on c.id=d.company_id where d.id=p_department_id;

  v_no := public.next_hcga_letter_number('PK', coalesce(v_entity,'ALI'));
  insert into public.hcga_recruitment_offering_letters(
    candidate_id, letter_no, position_title, department_id, employment_relationship, pkwt_duration,
    base_salary, allowance_note, join_date, work_location, confirmation_deadline, hcga_contact, issued_by_employee_id, created_by
  ) values (
    p_candidate_id, v_no, p_position_title, p_department_id, p_employment_relationship, p_pkwt_duration,
    p_base_salary, p_allowance_note, p_join_date, p_work_location, p_confirmation_deadline, p_hcga_contact, p_issued_by_employee_id, auth.uid()
  ) returning * into v_row;
  return to_jsonb(v_row);
end;
$function$;

create or replace function public.respond_hcga_recruitment_offering_letter(p_letter_id uuid, p_response text)
returns void language plpgsql security definer set search_path to 'public'
as $function$
begin
  if not (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA')) then raise exception 'Akses ditolak'; end if;
  if p_response not in ('menerima','menolak') then raise exception 'Respons tidak valid'; end if;
  update public.hcga_recruitment_offering_letters set candidate_response=p_response, responded_at=now() where id=p_letter_id;
end;
$function$;

-- ============================================================
-- 17. RPC - Tombol "Rekrut sebagai Karyawan"
-- ============================================================
create or replace function public.recruit_hcga_candidate_as_employee(
  p_candidate_id uuid, p_employee_no text, p_position_id uuid, p_work_location_id uuid,
  p_employment_type_id uuid, p_ptkp_code text, p_join_date date, p_work_email text
) returns uuid
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_company uuid; v_employee uuid; v_candidate public.hcga_recruitment_candidates%rowtype;
  v_profile public.hcga_recruitment_candidate_profiles%rowtype; v_education text;
begin
  if not (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA')) then
    raise exception 'Akses ditolak';
  end if;
  if nullif(trim(p_employee_no),'') is null then raise exception 'NIK wajib diisi'; end if;
  if exists(select 1 from public.employees where recruitment_candidate_id=p_candidate_id) then
    raise exception 'Kandidat ini sudah pernah direkrut sebagai karyawan';
  end if;

  select * into v_candidate from public.hcga_recruitment_candidates where id=p_candidate_id;
  if v_candidate.id is null then raise exception 'Kandidat tidak ditemukan'; end if;
  select * into v_profile from public.hcga_recruitment_candidate_profiles where candidate_id=p_candidate_id;

  select id into v_company from public.companies where code='ALI' and is_active;
  v_education := v_profile.education_history -> 0 ->> 'jenjang';

  insert into public.employees(
    employee_no, full_name, company_id, position_id, employment_type_id, work_location_id, ptkp_code,
    join_date, work_email, status, source_ref,
    birth_place, birth_date, id_number, address, mobile_phone, personal_email, marital_status, education_level,
    recruitment_candidate_id
  ) values (
    upper(trim(p_employee_no)), upper(trim(v_candidate.candidate_name)), v_company, p_position_id, p_employment_type_id, p_work_location_id, p_ptkp_code,
    p_join_date, nullif(lower(trim(p_work_email)),''), 'active', 'Rekrutmen ASS',
    v_profile.birth_place, v_profile.birth_date, v_profile.id_number, v_profile.domicile_address, v_candidate.phone_no, v_profile.email, v_profile.marital_status_admin, v_education,
    p_candidate_id
  )
  returning id into v_employee;

  insert into public.hcga_recruitment_status_history(candidate_id, status, status_date, note, created_by)
  values (p_candidate_id, 'diterima', current_date, 'Direkrut sebagai karyawan (NIK ' || upper(trim(p_employee_no)) || ')', auth.uid());

  return v_employee;
end;
$function$;

-- ============================================================
-- 18. Workspace tunggal - dipakai layar Rekrutmen (menu tersendiri)
-- ============================================================
create or replace function public.get_hcga_recruitment_workspace()
returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare v_requisitions jsonb; v_candidates jsonb;
begin
  if not (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA') or public.is_director()) then
    raise exception 'Akses Dashboard Rekrutmen HCGA ditolak';
  end if;

  select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc), '[]'::jsonb) into v_requisitions
  from (
    select
      rq.*, d.name as department_name,
      req.full_name as requester_name, rep.full_name as replacing_employee_name, ver.full_name as verified_by_name,
      (select count(*) from public.hcga_recruitment_candidates rc where rc.requisition_id = rq.id) as applicant_count
    from public.hcga_recruitment_requisitions rq
    left join public.departments d on d.id = rq.department_id
    left join public.employees req on req.id = rq.requester_employee_id
    left join public.employees rep on rep.id = rq.replacing_employee_id
    left join public.employees ver on ver.id = rq.verified_by_employee_id
  ) r;

  select coalesce(jsonb_agg(to_jsonb(c) order by c.created_at desc), '[]'::jsonb) into v_candidates
  from (
    select
      rc.id, rc.candidate_name, rc.position_level, rc.position_type, rc.screening_date, rc.short_address, rc.phone_no, rc.created_at,
      rc.department_id, d.name as department_name, rc.requisition_id, rq.position_title as requisition_title,
      (
        select coalesce(jsonb_agg(jsonb_build_object('id',h.id,'status',h.status,'status_date',h.status_date,'note',h.note,'created_at',h.created_at) order by h.created_at asc),'[]'::jsonb)
        from public.hcga_recruitment_status_history h where h.candidate_id = rc.id
      ) as history,
      (select to_jsonb(p) from public.hcga_recruitment_candidate_profiles p where p.candidate_id = rc.id) as profile,
      (
        select coalesce(jsonb_agg(jsonb_build_object('id',ck.id,'document_name',ck.document_name,'status',ck.status,'note',ck.note,'checked_at',ck.checked_at,'checked_by',ck.checked_by) order by ck.sort_order),'[]'::jsonb)
        from public.hcga_recruitment_document_checklist ck where ck.candidate_id = rc.id
      ) as checklist,
      (
        select jsonb_build_object(
          'id', iv.id, 'interview_date', iv.interview_date, 'status', iv.status,
          'hcga_interviewer_id', iv.hcga_interviewer_id, 'hcga_interviewer_name', hi.full_name,
          'user_interviewer_id', iv.user_interviewer_id, 'user_interviewer_name', ui.full_name,
          'recommendation', iv.recommendation, 'followup_note', iv.followup_note,
          'h_score', iv.h_score, 't_score', iv.t_score, 'na_score', iv.na_score, 'grade', iv.grade, 'mandatory_met', iv.mandatory_met,
          'finalized_at', iv.finalized_at,
          'scores', (select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'rater_type',s.rater_type,'aspect_key',s.aspect_key,'aspect_label',s.aspect_label,'score',s.score,'evidence_text',s.evidence_text) order by s.sort_order),'[]'::jsonb) from public.hcga_recruitment_interview_scores s where s.interview_id = iv.id)
        )
        from public.hcga_recruitment_interviews iv
        left join public.employees hi on hi.id = iv.hcga_interviewer_id
        left join public.employees ui on ui.id = iv.user_interviewer_id
        where iv.candidate_id = rc.id
        order by iv.created_at desc limit 1
      ) as interview,
      (select to_jsonb(l) from public.hcga_recruitment_interview_letters l where l.candidate_id = rc.id order by l.created_at desc limit 1) as interview_letter,
      (select to_jsonb(o) from public.hcga_recruitment_offering_letters o where o.candidate_id = rc.id order by o.created_at desc limit 1) as offering_letter
    from public.hcga_recruitment_candidates rc
    left join public.departments d on d.id = rc.department_id
    left join public.hcga_recruitment_requisitions rq on rq.id = rc.requisition_id
  ) c;

  return jsonb_build_object('requisitions', v_requisitions, 'candidates', v_candidates);
end;
$function$;

-- ============================================================
-- 19. Ringkasan HCGA Command Center - perbarui daftar status "dalam proses"
-- ============================================================
create or replace function public.get_hcga_command_summary()
returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_work_active jsonb;
  v_recruit_active jsonb;
  v_result jsonb;
begin
  if not (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA') or public.is_director()) then
    raise exception 'Akses ringkasan HCGA Command Center ditolak';
  end if;

  with active_work as (
    select distinct on (h.instruction_id) h.instruction_id, h.status, h.status_date, wi.instruction_text, wi.target_date
    from public.hcga_work_instruction_status_history h
    join public.hcga_work_instructions wi on wi.id = h.instruction_id
    order by h.instruction_id, h.created_at desc
  )
  select jsonb_build_object(
    'berjalan', count(*) filter (where status = 'berjalan'),
    'terkendala', count(*) filter (where status = 'terkendala'),
    'selesai_bulan_ini', count(*) filter (where status = 'selesai' and date_trunc('month', status_date) = date_trunc('month', current_date)),
    'overdue_terkendala', coalesce((
      select jsonb_agg(jsonb_build_object('instruction_text', instruction_text, 'target_date', target_date) order by target_date)
      from active_work
      where status = 'terkendala' and target_date is not null and target_date < current_date
    ), '[]'::jsonb)
  ) into v_work_active
  from active_work;

  with active_recruit as (
    select distinct on (h.candidate_id) h.candidate_id, h.status
    from public.hcga_recruitment_status_history h
    order by h.candidate_id, h.created_at desc
  )
  select jsonb_build_object(
    'dalam_proses', count(*) filter (where status in ('lamaran','screening','test','wawancara','penawaran','onboarding')),
    'diterima', count(*) filter (where status = 'diterima'),
    'gagal', count(*) filter (where status = 'gagal')
  ) into v_recruit_active
  from active_recruit;

  v_result := jsonb_build_object('work', coalesce(v_work_active, '{}'::jsonb), 'recruitment', coalesce(v_recruit_active, '{}'::jsonb));
  return v_result;
end;
$function$;
