-- ============================================================
-- Modul Test Rekrutmen -- auto-assign SEMUA modul online saat generate
-- tautan sesi (V20, 25 Sep 2026 lanjutan dari unified_session_v19)
--
-- Permintaan user: HCGA TIDAK PERLU LAGI memilih/menambah modul test online
-- satu per satu sebelum membuat tautan. Klik "Buat Tautan Test" sekarang
-- otomatis menugaskan SELURUH modul dalam katalog test online (yang belum
-- pernah ditugaskan ke kandidat itu -- idempotent, aman diklik berkali-kali)
-- lalu langsung generate/perbarui tautan sesinya.
--
-- Katalog modul online dipusatkan di hcga_recruitment_test_online_catalog()
-- supaya jadi satu sumber kebenaran. Saat modul baru (DISC/Pauli/Raven/Big
-- Five/SJT) selesai dibangun, cukup tambahkan barisnya di sini -- otomatis
-- ikut ditugaskan ke kandidat berikutnya tanpa perlu ubah UI/RPC lain.
--
-- add_hcga_recruitment_test_online TETAP DIPERTAHANKAN apa adanya (tidak
-- diubah) -- masih berguna untuk kasus manual/khusus di masa depan, tapi UI
-- utama (RecruitmentModule.tsx) tidak lagi memakainya untuk alur normal.
--
-- Diverifikasi (rollback-wrapped, data kandidat dummy 25 Sep 2026): loop
-- auto-assign idempotent -- dijalankan dua kali (dengan salah satu modul
-- disimulasikan 'selesai' di antaranya) tidak menduplikasi baris ataupun
-- mereset status modul yang sudah selesai.
-- ============================================================

create or replace function public.hcga_recruitment_test_online_catalog()
returns table(module_key text, label text)
language sql
immutable
as $function$
  values
    ('eq', 'EQ (Kecerdasan Emosional)'),
    ('gca', 'Tes Kemampuan Umum (Armada)'),
    ('wpi', 'Inventori Preferensi Kerja (Armada)'),
    ('sta', 'Tes Struktur Kemampuan Berpikir (Armada)')
$function$;

create or replace function public.generate_hcga_recruitment_test_session_link(p_candidate_id uuid)
returns jsonb
language plpgsql security definer set search_path to 'public, extensions'
as $function$
declare v_token text; v_expires timestamptz; v_pending int; v_cat record;
begin
  if not (public.is_super_admin() or public.has_role('function_admin'::public.app_role,'HCGA')) then raise exception 'Akses ditolak'; end if;
  if not exists(select 1 from public.hcga_recruitment_candidates where id = p_candidate_id) then raise exception 'Kandidat tidak ditemukan'; end if;

  -- Auto-assign seluruh modul katalog yang belum pernah ditugaskan (online)
  -- ke kandidat ini -- inilah yang menghilangkan kebutuhan HCGA memilih modul
  -- manual satu per satu sebelum bisa membuat tautan.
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
