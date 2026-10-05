-- ============================================================
-- Modul Test Rekrutmen -- arsitektur tautan tunggal per kandidat (V19)
-- Permintaan user (25 Sep 2026): HCGA cukup generate SATU tautan/token per
-- kandidat; kandidat mengerjakan seluruh modul online yang ditugaskan secara
-- BERURUTAN dalam satu sesi (Modul 1 -> Modul 2 -> ... -> selesai), bukan
-- lagi satu tautan terpisah per modul (desain V18/Bagian 8 project doc).
--
-- Desain: token sesi disimpan di hcga_recruitment_candidates (satu per
-- kandidat, dipakai ulang/diperbarui setiap kali HCGA klik "Buat/Perbarui
-- Tautan Test"), BUKAN per assignment. RPC publik menghitung modul mana yang
-- masih tertunda untuk kandidat itu secara dinamis dari
-- hcga_recruitment_test_assignments (mode='online', status='menunggu'),
-- diurutkan memakai hcga_test_module_sort_key() -- supaya kalau HCGA
-- menambah modul online baru belakangan, otomatis ikut masuk ke urutan tanpa
-- perlu generate ulang tautan (tautan tetap sama selama belum kedaluwarsa).
--
-- Kolom & RPC lama (self_fill_token per assignment, get_candidate_test_form,
-- submit_candidate_test_assignment) SENGAJA TIDAK DIHAPUS -- dibiarkan idle
-- untuk kompatibilitas mundur/riwayat, tidak lagi dipakai UI baru.
--
-- PENTING (pelajaran dari insiden 25 Sep 2026 pagi -- lihat Bagian 9 project
-- doc): search_path fungsi yang memanggil gen_random_bytes() WAJIB
-- menyertakan 'extensions' selain 'public', karena Supabase memasang
-- pgcrypto di schema extensions, bukan public.
-- ============================================================

alter table public.hcga_recruitment_candidates
  add column if not exists test_session_token text unique,
  add column if not exists test_session_expires_at timestamptz;

-- ------------------------------------------------------------
-- Urutan modul kanonik (dipakai untuk mengurutkan modul dalam satu sesi).
-- Sengaja pakai fungsi (bukan kolom) supaya urutan mudah diperluas saat
-- modul baru (DISC/Pauli/Raven/Big Five/SJT) ditambahkan menyusul, tanpa
-- migrasi data -- lihat Bagian 7 project doc untuk urutan prioritas modul.
-- ------------------------------------------------------------
create or replace function public.hcga_test_module_sort_key(p_module_key text)
returns int
language sql
immutable
as $function$
  select case p_module_key
    when 'eq' then 1
    when 'gca' then 2
    when 'wpi' then 3
    when 'sta' then 4
    when 'disc' then 5
    when 'pauli' then 6
    when 'raven' then 7
    when 'bigfive' then 8
    when 'sjt' then 9
    else 99
  end;
$function$;

-- ------------------------------------------------------------
-- RPC admin: generate/perbarui SATU tautan sesi test untuk kandidat.
-- ------------------------------------------------------------
create or replace function public.generate_hcga_recruitment_test_session_link(p_candidate_id uuid)
returns jsonb
language plpgsql security definer set search_path to 'public, extensions'
as $function$
declare v_token text; v_expires timestamptz; v_pending int;
begin
  if not (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA')) then raise exception 'Akses ditolak'; end if;
  if not exists(select 1 from public.hcga_recruitment_candidates where id = p_candidate_id) then raise exception 'Kandidat tidak ditemukan'; end if;

  select count(*) into v_pending from public.hcga_recruitment_test_assignments
  where candidate_id = p_candidate_id and mode = 'online' and status = 'menunggu';
  if v_pending = 0 then raise exception 'Belum ada test online berstatus menunggu untuk kandidat ini. Tambahkan minimal satu test online terlebih dahulu.'; end if;

  v_token := encode(gen_random_bytes(20), 'hex');
  v_expires := now() + interval '14 days';
  update public.hcga_recruitment_candidates
    set test_session_token = v_token, test_session_expires_at = v_expires
  where id = p_candidate_id;

  return jsonb_build_object('token', v_token, 'expires_at', v_expires, 'pending_count', v_pending);
end;
$function$;

-- ------------------------------------------------------------
-- RPC publik (anon, tanpa login): ringkasan sesi -- daftar modul online
-- (selesai+menunggu) milik kandidat pemilik token, terurut, + modul aktif
-- berikutnya.
-- ------------------------------------------------------------
create or replace function public.get_candidate_test_session(p_token text)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare v_c public.hcga_recruitment_candidates%rowtype; v_modules jsonb; v_next text;
begin
  select * into v_c from public.hcga_recruitment_candidates where test_session_token = p_token;
  if v_c.id is null then raise exception 'Tautan tidak valid'; end if;
  if v_c.test_session_expires_at < now() then raise exception 'Tautan sudah kedaluwarsa. Hubungi HCGA untuk tautan baru.'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
      'module_key', ta.module_key, 'test_type', ta.test_type, 'status', ta.status
    ) order by public.hcga_test_module_sort_key(ta.module_key)), '[]'::jsonb)
  into v_modules
  from public.hcga_recruitment_test_assignments ta
  where ta.candidate_id = v_c.id and ta.mode = 'online';

  select ta.module_key into v_next
  from public.hcga_recruitment_test_assignments ta
  where ta.candidate_id = v_c.id and ta.mode = 'online' and ta.status = 'menunggu'
  order by public.hcga_test_module_sort_key(ta.module_key) limit 1;

  return jsonb_build_object(
    'candidate_name', v_c.candidate_name,
    'modules', v_modules,
    'next_module_key', v_next
  );
end;
$function$;

-- ------------------------------------------------------------
-- RPC publik: ambil konten satu modul aktif dalam sesi (validasi token +
-- modul memang milik & menunggu untuk kandidat itu).
-- ------------------------------------------------------------
create or replace function public.get_candidate_test_session_module(p_token text, p_module_key text)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare v_c public.hcga_recruitment_candidates%rowtype; v_a public.hcga_recruitment_test_assignments%rowtype;
begin
  select * into v_c from public.hcga_recruitment_candidates where test_session_token = p_token;
  if v_c.id is null then raise exception 'Tautan tidak valid'; end if;
  if v_c.test_session_expires_at < now() then raise exception 'Tautan sudah kedaluwarsa. Hubungi HCGA untuk tautan baru.'; end if;

  select * into v_a from public.hcga_recruitment_test_assignments
  where candidate_id = v_c.id and mode = 'online' and module_key = p_module_key;
  if v_a.id is null then raise exception 'Modul test ini tidak ditugaskan untuk kandidat.'; end if;
  if v_a.status = 'selesai' then raise exception 'Modul ini sudah dikerjakan sebelumnya.'; end if;

  return jsonb_build_object(
    'candidate_name', v_c.candidate_name,
    'module_key', v_a.module_key,
    'test_type', v_a.test_type
  );
end;
$function$;

-- ------------------------------------------------------------
-- RPC publik: submit jawaban 1 modul dalam sesi -- skor server-side seperti
-- semula, lalu kembalikan modul berikutnya (kalau ada) supaya frontend bisa
-- lanjut otomatis tanpa reload/tautan baru.
-- ------------------------------------------------------------
create or replace function public.submit_candidate_test_session_module(p_token text, p_module_key text, p_answers jsonb)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare v_c public.hcga_recruitment_candidates%rowtype; v_a public.hcga_recruitment_test_assignments%rowtype; v_result jsonb; v_next text;
begin
  select * into v_c from public.hcga_recruitment_candidates where test_session_token = p_token;
  if v_c.id is null then raise exception 'Tautan tidak valid'; end if;
  if v_c.test_session_expires_at < now() then raise exception 'Tautan sudah kedaluwarsa'; end if;

  select * into v_a from public.hcga_recruitment_test_assignments
  where candidate_id = v_c.id and mode = 'online' and module_key = p_module_key;
  if v_a.id is null then raise exception 'Modul test ini tidak ditugaskan untuk kandidat.'; end if;
  if v_a.status = 'selesai' then raise exception 'Modul ini sudah dikerjakan sebelumnya.'; end if;

  v_result := public.score_hcga_recruitment_test(v_a.module_key, coalesce(p_answers, '{}'::jsonb));
  update public.hcga_recruitment_test_assignments
    set raw_answers = coalesce(p_answers, '{}'::jsonb), result = v_result, status = 'selesai', completed_at = current_date, updated_at = now()
  where id = v_a.id;

  select ta.module_key into v_next
  from public.hcga_recruitment_test_assignments ta
  where ta.candidate_id = v_c.id and ta.mode = 'online' and ta.status = 'menunggu'
  order by public.hcga_test_module_sort_key(ta.module_key) limit 1;

  return jsonb_build_object('done', v_next is null, 'next_module_key', v_next, 'candidate_name', v_c.candidate_name);
end;
$function$;

-- ------------------------------------------------------------
-- add_hcga_recruitment_test_online: STOP generate token per-assignment --
-- tautan sekarang murni per kandidat (lihat generate_hcga_recruitment_test_session_link
-- di atas). Kolom self_fill_token/self_fill_expires_at pada assignment baru
-- dibiarkan NULL (kolomnya sendiri tidak dihapus, demi kompatibilitas data
-- lama). Ditambah juga jaring pengaman: tidak boleh menugaskan modul yang
-- sama dua kali untuk kandidat yang sama (hapus dulu yang lama kalau perlu
-- retake, supaya urutan sesi tidak ambigu).
-- ------------------------------------------------------------
create or replace function public.add_hcga_recruitment_test_online(p_candidate_id uuid, p_module_key text)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare v_id uuid; v_label text;
begin
  if not (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA')) then raise exception 'Akses ditolak'; end if;
  if not exists(select 1 from public.hcga_recruitment_candidates where id = p_candidate_id) then raise exception 'Kandidat tidak ditemukan'; end if;
  v_label := case p_module_key
    when 'eq' then 'EQ (Kecerdasan Emosional)'
    when 'gca' then 'Tes Kemampuan Umum (Armada)'
    when 'wpi' then 'Inventori Preferensi Kerja (Armada)'
    when 'sta' then 'Tes Struktur Kemampuan Berpikir (Armada)'
    else null
  end;
  if v_label is null then raise exception 'Modul test online tidak dikenali'; end if;
  if exists(select 1 from public.hcga_recruitment_test_assignments where candidate_id = p_candidate_id and mode='online' and module_key = p_module_key) then
    raise exception 'Modul ini sudah pernah ditugaskan untuk kandidat. Hapus penugasan lama dulu kalau ingin mengulang (retake).';
  end if;

  insert into public.hcga_recruitment_test_assignments(candidate_id, mode, module_key, test_type, status)
  values (p_candidate_id, 'online', p_module_key, v_label, 'menunggu')
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'test_type', v_label);
end;
$function$;

-- ------------------------------------------------------------
-- Perluas get_hcga_recruitment_workspace(): sertakan test_session_token/
-- test_session_expires_at per kandidat + urutkan test_assignments memakai
-- urutan modul kanonik (supaya kartu di UI tampil dalam urutan yang sama
-- dengan urutan pengerjaan kandidat).
-- ------------------------------------------------------------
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
      recruited.employee_no as recruited_employee_no,
      rc.test_conclusion_status, rc.test_conclusion_note, rc.test_concluded_at, tce.full_name as test_concluded_by_name,
      rc.test_session_token, rc.test_session_expires_at,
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
      (select to_jsonb(o) from public.hcga_recruitment_offering_letters o where o.candidate_id = rc.id order by o.created_at desc limit 1) as offering_letter,
      (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', ta.id, 'mode', ta.mode, 'module_key', ta.module_key, 'test_type', ta.test_type, 'status', ta.status,
          'self_fill_token', ta.self_fill_token, 'self_fill_expires_at', ta.self_fill_expires_at,
          'result', ta.result, 'manual_score', ta.manual_score, 'manual_date', ta.manual_date, 'manual_note', ta.manual_note,
          'completed_at', ta.completed_at, 'created_at', ta.created_at
        ) order by public.hcga_test_module_sort_key(ta.module_key), ta.created_at asc), '[]'::jsonb)
        from public.hcga_recruitment_test_assignments ta where ta.candidate_id = rc.id
      ) as test_assignments
    from public.hcga_recruitment_candidates rc
    left join public.departments d on d.id = rc.department_id
    left join public.hcga_recruitment_requisitions rq on rq.id = rc.requisition_id
    left join public.employees recruited on recruited.recruitment_candidate_id = rc.id
    left join public.employees tce on tce.id = rc.test_concluded_by
  ) c;

  return jsonb_build_object('requisitions', v_requisitions, 'candidates', v_candidates);
end;
$function$;
