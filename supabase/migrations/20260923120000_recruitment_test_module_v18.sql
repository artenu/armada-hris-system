-- ============================================================
-- Modul Test Rekrutmen (V18) - backend nyata untuk 4 modul test yang sudah
-- diverifikasi lewat preview HTML interaktif (lihat project doc
-- claude/modul-test-rekrutmen-audit-desain.md untuk audit & desain lengkap):
--   EQ (Kecerdasan Emosional, konten dipakai ulang dari HR_Test_Suite.html),
--   Tes Kemampuan Umum (Armada)          -- pengganti WPT/Wonderlic
--   Inventori Preferensi Kerja (Armada)  -- pengganti PAPI Kostik
--   Tes Struktur Kemampuan Berpikir (Armada) -- pengganti IST/Amthauer
-- Arsitektur mengikuti pola self-fill biodata yang sudah ada (token acak,
-- tanpa login, RPC SECURITY DEFINER) -- BUKAN pola HR_Test_Suite.html yang
-- client-side murni dengan kredensial terbuka.
--
-- PENTING (perbaikan dari temuan audit): skor test online DIHITUNG SERVER-
-- SIDE oleh score_hcga_recruitment_test() di bawah, BUKAN oleh JS kandidat --
-- audit HR_Test_Suite.html menemukan seluruh skor 9 modulnya dihitung di
-- sisi klien, yang berarti kandidat bisa memanipulasi skornya sendiri lewat
-- console browser. Konten & kunci jawaban di sini SAMA PERSIS dengan yang
-- sudah diverifikasi & diuji otomatis (100% skor untuk jawaban benar) di
-- preview https://claude.ai/artifact/99gzazwTDhFwpvHqsqFg7M sebelum modul
-- ini dibangun -- lihat /tmp/verify_answers.js pada sesi pembuatan preview.
--
-- Rekomendasi kelulusan TETAP manual oleh HCGA (test_conclusion_status di
-- hcga_recruitment_candidates) -- skor modul sekadar data objektif, TIDAK
-- ada formula otomatis yang menentukan lulus/tidak, sesuai keputusan desain
-- yang sudah dikonfirmasi user sebelum modul ini dibangun.
-- ============================================================

-- ============================================================
-- 1. Tabel penugasan test (satu kandidat bisa punya banyak assignment,
--    campur online & offline)
-- ============================================================
create table public.hcga_recruitment_test_assignments (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null references public.hcga_recruitment_candidates(id) on delete cascade,
  mode text not null check (mode in ('online','offline')),
  module_key text check (module_key in ('eq','gca','wpi','sta')),
  test_type text not null,
  status text not null default 'menunggu' check (status in ('menunggu','selesai')),
  self_fill_token text unique,
  self_fill_expires_at timestamptz,
  raw_answers jsonb,
  result jsonb,
  manual_score text,
  manual_date date,
  manual_note text,
  completed_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) default auth.uid(),
  constraint hcga_recruitment_test_assignments_online_module check (mode <> 'online' or module_key is not null)
);
create index hcga_recruitment_test_assignments_candidate_idx on public.hcga_recruitment_test_assignments(candidate_id);

alter table public.hcga_recruitment_candidates
  add column test_conclusion_status text check (test_conclusion_status in ('lulus','tidak_lulus','perlu_ditinjau')),
  add column test_conclusion_note text,
  add column test_concluded_at timestamptz,
  add column test_concluded_by uuid references public.employees(id);

-- ============================================================
-- 2. RLS - pola admin ALL + direktur SELECT-only (konsisten modul lain)
-- ============================================================
alter table public.hcga_recruitment_test_assignments enable row level security;

create policy hcga_recruitment_test_assignments_admin_write on public.hcga_recruitment_test_assignments for all
  using (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA'))
  with check (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA'));
create policy hcga_recruitment_test_assignments_read on public.hcga_recruitment_test_assignments for select
  using (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA') or public.is_director());

-- ============================================================
-- 3. Fungsi skor murni (bukan SECURITY DEFINER -- tidak menyentuh tabel,
--    cuma menghitung dari jsonb jawaban yang diberikan). Konten & kunci
--    jawaban SAMA PERSIS dengan preview yang sudah diverifikasi.
-- ============================================================
create or replace function public.score_hcga_recruitment_test(p_module_key text, p_answers jsonb)
returns jsonb
language plpgsql
as $function$
declare
  v_eq jsonb := '[
    {"id":1,"domain":"SA","reverse":false},{"id":2,"domain":"SM","reverse":true},{"id":3,"domain":"SM","reverse":false},
    {"id":4,"domain":"EM","reverse":true},{"id":5,"domain":"MOT","reverse":false},{"id":6,"domain":"EM","reverse":true},
    {"id":7,"domain":"EM","reverse":false},{"id":8,"domain":"EM","reverse":true},{"id":9,"domain":"SA","reverse":false},
    {"id":10,"domain":"SM","reverse":true},{"id":11,"domain":"EM","reverse":false},{"id":12,"domain":"SA","reverse":true},
    {"id":13,"domain":"EM","reverse":false},{"id":14,"domain":"SA","reverse":true},{"id":15,"domain":"SS","reverse":false},
    {"id":16,"domain":"SA","reverse":true},{"id":17,"domain":"SS","reverse":false},{"id":18,"domain":"SS","reverse":true},
    {"id":19,"domain":"SS","reverse":false},{"id":20,"domain":"SA","reverse":true},{"id":21,"domain":"SM","reverse":false},
    {"id":22,"domain":"SM","reverse":true},{"id":23,"domain":"SS","reverse":false},{"id":24,"domain":"MOT","reverse":true},
    {"id":25,"domain":"SA","reverse":false},{"id":26,"domain":"MOT","reverse":true},{"id":27,"domain":"SS","reverse":false},
    {"id":28,"domain":"SS","reverse":true},{"id":29,"domain":"EM","reverse":false},{"id":30,"domain":"MOT","reverse":true},
    {"id":31,"domain":"MOT","reverse":false},{"id":32,"domain":"MOT","reverse":true},{"id":33,"domain":"SM","reverse":false},
    {"id":34,"domain":"EM","reverse":true},{"id":35,"domain":"SS","reverse":false},{"id":36,"domain":"SM","reverse":true},
    {"id":37,"domain":"MOT","reverse":false},{"id":38,"domain":"SA","reverse":true},{"id":39,"domain":"SM","reverse":false},
    {"id":40,"domain":"MOT","reverse":true}
  ]'::jsonb;
  v_eq_domain_label jsonb := '{"SA":"Kesadaran Diri","SM":"Manajemen Diri","MOT":"Motivasi Diri","EM":"Empati","SS":"Keterampilan Sosial"}'::jsonb;
  v_eq_domain_order text[] := array['SA','SM','MOT','EM','SS'];

  v_gca jsonb := '[
    {"id":1,"cat":"V","ans":1},{"id":2,"cat":"V","ans":1},{"id":3,"cat":"V","ans":0},{"id":4,"cat":"V","ans":1},
    {"id":5,"cat":"V","ans":2},{"id":6,"cat":"V","ans":0},{"id":7,"cat":"V","ans":0},{"id":8,"cat":"N","ans":1},
    {"id":9,"cat":"N","ans":1},{"id":10,"cat":"N","ans":1},{"id":11,"cat":"N","ans":2},{"id":12,"cat":"N","ans":2},
    {"id":13,"cat":"N","ans":2},{"id":14,"cat":"N","ans":2},{"id":15,"cat":"L","ans":1},{"id":16,"cat":"L","ans":2},
    {"id":17,"cat":"L","ans":2},{"id":18,"cat":"L","ans":1},{"id":19,"cat":"L","ans":2},{"id":20,"cat":"L","ans":1},
    {"id":21,"cat":"L","ans":2}
  ]'::jsonb;
  v_gca_cat_label jsonb := '{"V":"Verbal","N":"Numerik","L":"Logika"}'::jsonb;
  v_gca_cat_order text[] := array['V','N','L'];

  v_wpi jsonb := '[
    {"id":1,"a":"ORD","b":"KEC"},{"id":2,"a":"INI","b":"TIM"},{"id":3,"a":"SOS","b":"STB"},{"id":4,"a":"PAT","b":"HSL"},
    {"id":5,"a":"ORD","b":"SOS"},{"id":6,"a":"TIM","b":"INI"},{"id":7,"a":"KEC","b":"PAT"},{"id":8,"a":"STB","b":"HSL"},
    {"id":9,"a":"SOS","b":"ORD"},{"id":10,"a":"INI","b":"STB"},{"id":11,"a":"HSL","b":"TIM"},{"id":12,"a":"PAT","b":"KEC"},
    {"id":13,"a":"ORD","b":"INI"},{"id":14,"a":"STB","b":"SOS"},{"id":15,"a":"HSL","b":"PAT"},{"id":16,"a":"TIM","b":"KEC"}
  ]'::jsonb;
  v_wpi_dim_label jsonb := '{"ORD":"Orientasi Detail","INI":"Inisiatif/Memimpin","TIM":"Kerja Sama Tim","KEC":"Kecepatan Kerja","STB":"Stabilitas di Bawah Tekanan","SOS":"Sosialisasi","PAT":"Kepatuhan Prosedur","HSL":"Orientasi Hasil"}'::jsonb;
  v_wpi_dim_order text[] := array['ORD','INI','TIM','KEC','STB','SOS','PAT','HSL'];

  v_sta jsonb := '[
    {"key":"ANL","label":"Analogi Verbal","items":[{"id":1,"ans":1},{"id":2,"ans":0},{"id":3,"ans":1},{"id":4,"ans":1},{"id":5,"ans":1},{"id":6,"ans":1}]},
    {"key":"NUM","label":"Deret Angka","items":[{"id":1,"ans":2},{"id":2,"ans":2},{"id":3,"ans":2},{"id":4,"ans":2},{"id":5,"ans":1},{"id":6,"ans":1}]},
    {"key":"KLS","label":"Klasifikasi Kata","items":[{"id":1,"ans":2},{"id":2,"ans":3},{"id":3,"ans":2},{"id":4,"ans":3},{"id":5,"ans":2},{"id":6,"ans":2}]}
  ]'::jsonb;

  r jsonb; sub jsonb; item jsonb;
  d text; v_key text; v_val text;
  v_total numeric; v_count int; v_scored numeric;
  v_dom_sum jsonb; v_dom_count jsonb; v_avg numeric; v_dscore int;
  v_domains jsonb := '[]'::jsonb;
  v_overall int;
  v_correct int; v_total_count int;
  v_cat_correct jsonb; v_cat_total jsonb;
  v_chosen jsonb; v_appear jsonb;
  v_sub_correct int; v_sub_total int;
  v_dominant jsonb; v_best_score int;
begin
  if p_module_key = 'eq' then
    v_total := 0; v_count := 0; v_dom_sum := '{}'::jsonb; v_dom_count := '{}'::jsonb;
    foreach d in array v_eq_domain_order loop
      v_dom_sum := jsonb_set(v_dom_sum, array[d], '0'::jsonb);
      v_dom_count := jsonb_set(v_dom_count, array[d], '0'::jsonb);
    end loop;
    for r in select * from jsonb_array_elements(v_eq) loop
      v_key := 'eq-' || (r->>'id');
      v_val := p_answers ->> v_key;
      if v_val is null then continue; end if;
      if (r->>'reverse')::boolean then v_scored := 6 - v_val::numeric; else v_scored := v_val::numeric; end if;
      v_total := v_total + v_scored; v_count := v_count + 1;
      d := r->>'domain';
      v_dom_sum := jsonb_set(v_dom_sum, array[d], to_jsonb((v_dom_sum->>d)::numeric + v_scored));
      v_dom_count := jsonb_set(v_dom_count, array[d], to_jsonb((v_dom_count->>d)::int + 1));
    end loop;
    v_overall := case when v_count > 0 then round((v_total / v_count / 5) * 100) else 0 end;
    foreach d in array v_eq_domain_order loop
      v_avg := case when (v_dom_count->>d)::int > 0 then (v_dom_sum->>d)::numeric / (v_dom_count->>d)::int else 0 end;
      v_dscore := round((v_avg / 5) * 100);
      v_domains := v_domains || jsonb_build_object('key', d, 'label', v_eq_domain_label->>d, 'score', v_dscore);
    end loop;
    return jsonb_build_object('overall', v_overall, 'domains', v_domains);

  elsif p_module_key = 'gca' then
    v_correct := 0; v_total_count := 0; v_cat_correct := '{}'::jsonb; v_cat_total := '{}'::jsonb;
    foreach d in array v_gca_cat_order loop
      v_cat_correct := jsonb_set(v_cat_correct, array[d], '0'::jsonb);
      v_cat_total := jsonb_set(v_cat_total, array[d], '0'::jsonb);
    end loop;
    for r in select * from jsonb_array_elements(v_gca) loop
      v_total_count := v_total_count + 1;
      d := r->>'cat';
      v_cat_total := jsonb_set(v_cat_total, array[d], to_jsonb((v_cat_total->>d)::int + 1));
      v_val := p_answers ->> ('gca-' || (r->>'id'));
      if v_val is not null and v_val::int = (r->>'ans')::int then
        v_correct := v_correct + 1;
        v_cat_correct := jsonb_set(v_cat_correct, array[d], to_jsonb((v_cat_correct->>d)::int + 1));
      end if;
    end loop;
    v_overall := case when v_total_count > 0 then round((v_correct::numeric / v_total_count) * 100) else 0 end;
    foreach d in array v_gca_cat_order loop
      v_dscore := case when (v_cat_total->>d)::int > 0 then round(((v_cat_correct->>d)::numeric / (v_cat_total->>d)::int) * 100) else 0 end;
      v_domains := v_domains || jsonb_build_object('key', d, 'label', v_gca_cat_label->>d, 'score', v_dscore);
    end loop;
    return jsonb_build_object('overall', v_overall, 'domains', v_domains);

  elsif p_module_key = 'wpi' then
    v_chosen := '{}'::jsonb; v_appear := '{}'::jsonb;
    foreach d in array v_wpi_dim_order loop
      v_chosen := jsonb_set(v_chosen, array[d], '0'::jsonb);
      v_appear := jsonb_set(v_appear, array[d], '0'::jsonb);
    end loop;
    for r in select * from jsonb_array_elements(v_wpi) loop
      v_appear := jsonb_set(v_appear, array[r->>'a'], to_jsonb((v_appear->>(r->>'a'))::int + 1));
      v_appear := jsonb_set(v_appear, array[r->>'b'], to_jsonb((v_appear->>(r->>'b'))::int + 1));
      v_val := p_answers ->> ('wpi-' || (r->>'id'));
      if v_val = 'a' then
        v_chosen := jsonb_set(v_chosen, array[r->>'a'], to_jsonb((v_chosen->>(r->>'a'))::int + 1));
      elsif v_val = 'b' then
        v_chosen := jsonb_set(v_chosen, array[r->>'b'], to_jsonb((v_chosen->>(r->>'b'))::int + 1));
      end if;
    end loop;
    v_best_score := -1;
    foreach d in array v_wpi_dim_order loop
      v_dscore := case when (v_appear->>d)::int > 0 then round(((v_chosen->>d)::numeric / (v_appear->>d)::int) * 100) else 0 end;
      v_domains := v_domains || jsonb_build_object('key', d, 'label', v_wpi_dim_label->>d, 'score', v_dscore);
      if v_dscore > v_best_score then
        v_best_score := v_dscore;
        v_dominant := jsonb_build_object('key', d, 'label', v_wpi_dim_label->>d, 'score', v_dscore);
      end if;
    end loop;
    return jsonb_build_object('ipsative', true, 'dominant', v_dominant, 'domains', v_domains);

  elsif p_module_key = 'sta' then
    v_correct := 0; v_total_count := 0;
    for sub in select * from jsonb_array_elements(v_sta) loop
      v_sub_correct := 0; v_sub_total := 0;
      for item in select * from jsonb_array_elements(sub->'items') loop
        v_sub_total := v_sub_total + 1; v_total_count := v_total_count + 1;
        v_val := p_answers ->> ('sta-' || (sub->>'key') || '-' || (item->>'id'));
        if v_val is not null and v_val::int = (item->>'ans')::int then
          v_sub_correct := v_sub_correct + 1; v_correct := v_correct + 1;
        end if;
      end loop;
      v_domains := v_domains || jsonb_build_object(
        'key', sub->>'key', 'label', sub->>'label',
        'score', case when v_sub_total > 0 then round((v_sub_correct::numeric / v_sub_total) * 100) else 0 end
      );
    end loop;
    v_overall := case when v_total_count > 0 then round((v_correct::numeric / v_total_count) * 100) else 0 end;
    return jsonb_build_object('overall', v_overall, 'domains', v_domains);

  else
    raise exception 'Modul test tidak dikenali: %', p_module_key;
  end if;
end;
$function$;

-- ============================================================
-- 4. RPC - HCGA: tambah/hapus penugasan test, kesimpulan
-- ============================================================
create or replace function public.add_hcga_recruitment_test_offline(
  p_candidate_id uuid, p_test_type text, p_manual_score text, p_manual_date date, p_manual_note text
) returns uuid
language plpgsql security definer set search_path to 'public'
as $function$
declare v_id uuid;
begin
  if not (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA')) then raise exception 'Akses ditolak'; end if;
  if p_test_type is null or trim(p_test_type) = '' then raise exception 'Jenis test wajib diisi'; end if;
  if not exists(select 1 from public.hcga_recruitment_candidates where id = p_candidate_id) then raise exception 'Kandidat tidak ditemukan'; end if;

  insert into public.hcga_recruitment_test_assignments(candidate_id, mode, test_type, status, manual_score, manual_date, manual_note, completed_at)
  values (p_candidate_id, 'offline', trim(p_test_type), 'selesai', p_manual_score, coalesce(p_manual_date, current_date), p_manual_note, coalesce(p_manual_date, current_date))
  returning id into v_id;
  return v_id;
end;
$function$;

create or replace function public.add_hcga_recruitment_test_online(p_candidate_id uuid, p_module_key text)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare v_id uuid; v_token text; v_expires timestamptz; v_label text;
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

  v_token := encode(gen_random_bytes(20), 'hex');
  v_expires := now() + interval '14 days';
  insert into public.hcga_recruitment_test_assignments(candidate_id, mode, module_key, test_type, status, self_fill_token, self_fill_expires_at)
  values (p_candidate_id, 'online', p_module_key, v_label, 'menunggu', v_token, v_expires)
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'token', v_token, 'expires_at', v_expires, 'test_type', v_label);
end;
$function$;

create or replace function public.delete_hcga_recruitment_test_assignment(p_id uuid)
returns void
language plpgsql security definer set search_path to 'public'
as $function$
begin
  if not (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA')) then raise exception 'Akses ditolak'; end if;
  delete from public.hcga_recruitment_test_assignments where id = p_id;
end;
$function$;

create or replace function public.set_hcga_recruitment_test_conclusion(p_candidate_id uuid, p_status text, p_note text)
returns void
language plpgsql security definer set search_path to 'public'
as $function$
declare v_emp uuid;
begin
  if not (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA')) then raise exception 'Akses ditolak'; end if;
  if p_status is not null and p_status not in ('lulus','tidak_lulus','perlu_ditinjau') then raise exception 'Status kesimpulan tidak valid'; end if;
  select employee_id into v_emp from public.app_users where user_id = auth.uid();
  update public.hcga_recruitment_candidates
    set test_conclusion_status = p_status, test_conclusion_note = p_note, test_concluded_at = now(), test_concluded_by = v_emp
  where id = p_candidate_id;
end;
$function$;

-- ============================================================
-- 5. RPC publik (anon, tanpa login) - form test online kandidat
-- ============================================================
create or replace function public.get_candidate_test_form(p_token text)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare v_a public.hcga_recruitment_test_assignments%rowtype; v_c public.hcga_recruitment_candidates%rowtype;
begin
  select * into v_a from public.hcga_recruitment_test_assignments where self_fill_token = p_token;
  if v_a.id is null then raise exception 'Tautan tidak valid'; end if;
  if v_a.self_fill_expires_at < now() then raise exception 'Tautan sudah kedaluwarsa. Hubungi HCGA untuk tautan baru.'; end if;
  if v_a.status = 'selesai' then raise exception 'Test ini sudah dikerjakan sebelumnya. Hubungi HCGA jika ada kendala.'; end if;

  select * into v_c from public.hcga_recruitment_candidates where id = v_a.candidate_id;
  return jsonb_build_object(
    'candidate_name', v_c.candidate_name,
    'module_key', v_a.module_key,
    'test_type', v_a.test_type
  );
end;
$function$;

create or replace function public.submit_candidate_test_assignment(p_token text, p_answers jsonb)
returns void
language plpgsql security definer set search_path to 'public'
as $function$
declare v_a public.hcga_recruitment_test_assignments%rowtype; v_result jsonb;
begin
  select * into v_a from public.hcga_recruitment_test_assignments where self_fill_token = p_token;
  if v_a.id is null then raise exception 'Tautan tidak valid'; end if;
  if v_a.self_fill_expires_at < now() then raise exception 'Tautan sudah kedaluwarsa'; end if;
  if v_a.status = 'selesai' then raise exception 'Test ini sudah dikerjakan sebelumnya'; end if;

  v_result := public.score_hcga_recruitment_test(v_a.module_key, coalesce(p_answers, '{}'::jsonb));
  update public.hcga_recruitment_test_assignments
    set raw_answers = coalesce(p_answers, '{}'::jsonb), result = v_result, status = 'selesai', completed_at = current_date, updated_at = now()
  where id = v_a.id;
end;
$function$;

-- ============================================================
-- 6. Perluas get_hcga_recruitment_workspace() - sertakan test_assignments
--    & kesimpulan test per kandidat (menimpa fungsi v17 sebelumnya)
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
      recruited.employee_no as recruited_employee_no,
      rc.test_conclusion_status, rc.test_conclusion_note, rc.test_concluded_at, tce.full_name as test_concluded_by_name,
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
        ) order by ta.created_at asc), '[]'::jsonb)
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
