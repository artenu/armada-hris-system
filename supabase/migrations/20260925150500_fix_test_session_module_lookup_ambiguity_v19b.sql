-- Perbaikan (ditemukan langsung saat verifikasi V19, sebelum sempat dipakai
-- user): data live kandidat dummy ternyata punya 2 assignment 'eq' untuk
-- kandidat yang sama (1 selesai, 1 menunggu -- sisa dari pengujian audit
-- sebelumnya). Lookup lama "where candidate_id=... and mode='online' and
-- module_key=..." tanpa filter status bisa mengambil baris yang SALAH kalau
-- ada duplikat begitu (urutan tidak dijamin plpgsql SELECT INTO tanpa ORDER
-- BY) -- diperbaiki sebelum sempat jadi bug produksi: filter eksplisit ke
-- status='menunggu' dulu, baru cek existensi baris 'selesai' terpisah untuk
-- pesan error yang tepat.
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
  where candidate_id = v_c.id and mode = 'online' and module_key = p_module_key and status = 'menunggu'
  order by created_at asc limit 1;

  if v_a.id is null then
    if exists(select 1 from public.hcga_recruitment_test_assignments where candidate_id = v_c.id and mode = 'online' and module_key = p_module_key and status = 'selesai') then
      raise exception 'Modul ini sudah dikerjakan sebelumnya.';
    end if;
    raise exception 'Modul test ini tidak ditugaskan untuk kandidat.';
  end if;

  return jsonb_build_object(
    'candidate_name', v_c.candidate_name,
    'module_key', v_a.module_key,
    'test_type', v_a.test_type
  );
end;
$function$;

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
  where candidate_id = v_c.id and mode = 'online' and module_key = p_module_key and status = 'menunggu'
  order by created_at asc limit 1;

  if v_a.id is null then
    if exists(select 1 from public.hcga_recruitment_test_assignments where candidate_id = v_c.id and mode = 'online' and module_key = p_module_key and status = 'selesai') then
      raise exception 'Modul ini sudah dikerjakan sebelumnya.';
    end if;
    raise exception 'Modul test ini tidak ditugaskan untuk kandidat.';
  end if;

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
