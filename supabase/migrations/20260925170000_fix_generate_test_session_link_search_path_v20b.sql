-- ============================================================
-- Perbaikan bug kritis: generate_hcga_recruitment_test_session_link SELALU
-- gagal 404 ("function gen_random_bytes(integer) does not exist") sejak
-- pertama dibuat di V19 (Bagian 10) -- tidak pernah bisa dites lewat
-- execute_sql (butuh auth.uid(), selalu "Akses ditolak" lewat jalur itu),
-- baru ketahuan saat user mencoba tombol "Buat Tautan Test" sungguhan di
-- V17.24.
--
-- ROOT CAUSE: `SET search_path TO 'public, extensions'` (SATU string berisi
-- koma) BUKAN sintaks yang sama dengan `SET search_path TO 'public',
-- 'extensions'` (DUA literal terpisah dikoma). Yang pertama disimpan
-- Postgres sebagai search_path = SATU nama schema literal "public,
-- extensions" (termasuk koma & spasinya sebagai bagian nama) -- schema itu
-- tidak pernah ada, jadi 'extensions' TIDAK PERNAH benar-benar masuk
-- search_path, dan gen_random_bytes() (pgcrypto, schema extensions) gagal
-- di-resolve. Dikonfirmasi via pg_proc.proconfig: fungsi ini tersimpan
-- sebagai search_path=`"public, extensions"` (bertanda kutip, SATU
-- identifier) -- beda dari generate_hcga_candidate_self_fill_link yang
-- tersimpan benar sebagai search_path=public, extensions (tanpa kutip
-- ganda di sekeliling seluruh value, DUA schema terpisah).
--
-- Diverifikasi ulang: `set search_path to 'public, extensions'; select
-- gen_random_bytes(4);` GAGAL 42883; `set search_path to 'public',
-- 'extensions'; select gen_random_bytes(4);` BERHASIL -- pola yang
-- terakhir inilah yang dipakai di sini, identik generate_hcga_candidate_self_fill_link
-- (tautan Biodata mandiri) yang sudah lama terbukti bekerja di produksi.
--
-- Diverifikasi ULANG langsung lewat klik tombol "Buat Tautan Test" di
-- browser produksi (bukan cuma SQL) setelah migration ini diterapkan --
-- RPC mengembalikan HTTP 200 dengan token, dan 4 modul online otomatis
-- muncul di tab Modul Test kandidat dummy.
-- ============================================================

create or replace function public.generate_hcga_recruitment_test_session_link(p_candidate_id uuid)
returns jsonb
language plpgsql security definer set search_path to 'public', 'extensions'
as $function$
declare v_token text; v_expires timestamptz; v_pending int; v_cat record;
begin
  if not (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA')) then raise exception 'Akses ditolak'; end if;
  if not exists(select 1 from public.hcga_recruitment_candidates where id = p_candidate_id) then raise exception 'Kandidat tidak ditemukan'; end if;

  for v_cat in select * from public.hcga_recruitment_test_online_catalog() loop
    if not exists(
      select 1 from public.hcga_recruitment_test_assignments
      where candidate_id = p_candidate_id and mode = 'online' and module_key = v_cat.module_key
    ) then
      insert into public.hcga_recruitment_test_assignments(candidate_id, mode, module_key, test_type, status)
      values (p_candidate_id, 'online', v_cat.module_key, v_cat.label, 'menunggu');
    end if;
  end loop;

  select count(*) into v_pending from public.hcga_recruitment_test_assignments
  where candidate_id = p_candidate_id and mode = 'online' and status = 'menunggu';
  if v_pending = 0 then
    raise exception 'Semua modul test online untuk kandidat ini sudah selesai dikerjakan. Hapus salah satu penugasan di atas dulu kalau ingin membuat kandidat mengulang (retake) modul tertentu.';
  end if;

  v_token := encode(gen_random_bytes(20), 'hex');
  v_expires := now() + interval '14 days';
  update public.hcga_recruitment_candidates
    set test_session_token = v_token, test_session_expires_at = v_expires
  where id = p_candidate_id;

  return jsonb_build_object('token', v_token, 'expires_at', v_expires, 'pending_count', v_pending);
end;
$function$;
