# Audit dan pemulihan UI V17.37 pada mode standalone

Pembaruan parity dan modularisasi 7 Oktober 2026: [laporan finalisasi](final-parity-2026-10-07.md).

Pembaruan frontend-only Phase 4.5 pada 9 Oktober 2026: [audit dan validasi browser](phase45-audit-2026-10-09.md) serta [gap UI yang tersisa](phase45-gaps-2026-10-09.md).

Penutupan kontrak API yang terarah: [klasifikasi A/B/C/D/E dan hasilnya](targeted-api-gap-closure-2026-10-09.md).

## Sumber pembanding

Sumber tampilan adalah `LegacyHome` di `app/LegacyHome.tsx`, `app/globals.css`, `app/v1466.css`, dan modul V17.37 yang sudah dipisah per domain. Referensi login diambil dari mode legacy lokal pada viewport 1365×768 dan 390×844. Semua request browser ke host selain localhost diblokir saat mengambil referensi; Supabase production tidak diakses.

| Area | Sebelum | Sesudah |
| --- | --- | --- |
| Login | Kartu biru terpusat | Panel merek dan form dua kolom V17.37, termasuk tampilan mobile |
| Navigasi | Baris tombol terpisah untuk Phase 0–1 dan Phase 2–3 | Satu topbar V17.37 dengan menu berkelompok, menu profil, dan navigasi bawah pada mobile |
| Dashboard | Profil saja dalam kartu | Hero admin atau ID karyawan, shortcut asli, dan ringkasan admin dari Node API |
| Modul | Phase 0–1 di dalam kartu, Phase 2–3 di shell lain | Semua modul dalam satu application shell; modul domain Phase 2–3 tetap memakai komponen V17.37 |
| Tabel dan form | Gaya generik standalone | Container, warna, spacing, dan kontrol mengikuti CSS V17.37; operasi tetap ke Node API |

UI asli memakai **topbar dan navigasi bawah pada mobile**, bukan sidebar permanen. Karena itu pemulihan mengikuti struktur asli tersebut. `groupNavigation` dipakai bersama oleh mode legacy dan standalone. Label tambahan standalone dikelompokkan hanya pada mode standalone agar pengelompokan legacy tidak berubah.

`app/page.tsx` hanya memuat `LegacyHome` secara dinamis ketika mode legacy dipilih. Dengan demikian import Supabase di berkas legacy tidak dievaluasi pada mode standalone. Pemeriksaan browser pada layar login standalone mencatat nol request ke host luar.

## Hasil visual

- Login desktop: [V17.37](legacy-v17-login-desktop-isolated.png) dan [standalone](standalone-v17-login-desktop-final.png). Panel, logo, palet, ukuran form, dan posisi tombol sudah dekat. Teks aktivasi standalone adalah petunjuk HCGA, karena API reset/aktivasi mandiri belum ada.
- Login mobile: [V17.37](legacy-v17-login-mobile-isolated.png) dan [standalone](standalone-v17-login-mobile-final.png). Kedua tampilan satu kolom tanpa overflow horizontal.
- Dashboard standalone: [admin desktop](standalone-dashboard-desktop.png), [admin mobile](standalone-dashboard-mobile.png), dan [karyawan](standalone-employee-dashboard.png).
- Tabel dan modal: [direktori karyawan](standalone-directory-desktop.png) dan [modal rekrutmen](standalone-recruitment-modal.png).

Dashboard legacy yang terautentikasi tidak difoto karena memerlukan Supabase production. Perbandingan dashboard didasarkan pada komponen dan CSS V17.37 di snapshot lokal. Ringkasan standalone hanya menampilkan data yang tersedia dari Node API; beberapa widget V17.37, seperti people radar dan grafik kehadiran organisasi, belum dapat dipulihkan tanpa endpoint standalone tambahan. Payroll dan Deposit/Kasbon kini tampil di mode standalone melalui Node API; Pengumuman masih berada di kode legacy.

## Validasi lokal

- Login menggunakan akun sintetis `dev.hcga` dan `dev.employee` pada `armada_ass_dev`. Dashboard admin dan karyawan tampil; Karyawan tersembunyi untuk role employee.
- Navigasi browser membuka Karyawan, Absensi, Cuti/Izin, Rekrutmen, Inventaris Karyawan, Pelatihan, Aset Management, KPI, Assessment, Assessment Organisasi, Inventaris Kantor, Perjalanan Dinas, dan Tanda Terima. Navigasi berkelompok pada viewport mobile juga dapat membuka Karyawan.
- Direktori memuat empat baris sintetis; modal permintaan karyawan baru terbuka. Tidak ada submit data bisnis dalam validasi visual.
- Build `vinext` berhasil dengan Node 22.23.3. Empat puluh dua tes frontend Phase 0–3 lulus. Seluruh 236 tes backend lulus dengan batas waktu 15 detik; pada percobaan paralel pertama, satu tes seed melewati batas standar 5 detik saat build berjalan bersamaan.
- `tsc --noEmit --allowImportingTsExtensions` masih melaporkan empat error lama pada `driverDocsPdf.ts`, `FleetModule.tsx` (dua), dan `LegacyHome.tsx` (sebelumnya `page.tsx`). Tidak ada error baru dari perubahan ini.

Build lokal sebelumnya gagal karena checkout tidak berisi `.openai/hosting.json`; `vite.config.ts` kini menganggap metadata hosting opsional pada checkout lokal. Jika file itu ada, nilainya tetap digunakan.
