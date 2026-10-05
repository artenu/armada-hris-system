-- FIX BUG KRITIS: "+ Tambah Test" mode Online di Modul Test Rekrutmen selalu gagal
-- (ditemukan saat audit langsung 25 Sep 2026 atas permintaan user).
--
-- Root cause: add_hcga_recruitment_test_online() memanggil gen_random_bytes()
-- (dari extension pgcrypto, terpasang di schema `extensions`) tapi fungsi ini
-- di-set SEARCH_PATH TO 'public' saja (tanpa 'extensions') sejak migration awal
-- 20260923120000_recruitment_test_module_v18.sql — beda dari pola yang benar
-- di generate_hcga_candidate_self_fill_link() yang sudah menyertakan 'extensions'.
-- Akibatnya: setiap klik "Simpan Test" utk mode Online gagal 100% dgn error
-- 404 dari PostgREST, pesan asli "function gen_random_bytes(integer) does not exist".
--
-- Fix: tambahkan 'extensions' ke search_path, identik pola yang sudah benar.

create or replace function public.add_hcga_recruitment_test_online(p_candidate_id uuid, p_module_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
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
