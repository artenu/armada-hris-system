# Finalisasi parity UI V17.37 standalone — 7 Oktober 2026

## Status

**PARTIAL.** Shell asli tetap utuh dan layar Employee, Attendance, Leave, serta Service Requests telah memakai kembali struktur visual V17.37. Kesetaraan penuh belum aman dinyatakan karena API standalone belum menyediakan biodata/edit karyawan, laporan dinamis, sebagian widget dashboard, serta reset kata sandi mandiri. Referensi layar legacy terautentikasi tidak tersedia tanpa mengakses Supabase production.

## Perubahan visual dan modul

| Area | Sebelum | Sesudah |
| --- | --- | --- |
| Employee | Tabel dan filter generik dalam kartu standalone | `employee-master`, ringkasan, toolbar, tabel, pagination, filter bertingkat, dan dialog detail dari data direktori yang diizinkan |
| Attendance | Fakta harian dan tabel baris | Ringkasan enam kartu, status harian, kalender horizontal, jadwal/kalender kerja, form koreksi, riwayat, inbox HCGA |
| Leave | Form generik dan ringkasan teks | Kartu saldo, form tanggal tiga kolom, preview hari kerja, riwayat dan inbox dengan detail dalam dialog |
| Service Requests | Pilihan layanan berupa select | Katalog dan tiga kolom V17.37, form pengajuan, riwayat, inbox, dialog detail/keputusan |
| Shell/dashboard | Topbar V17 sudah ada, tetapi state direktori dan markup dashboard/topbar masih di auth shell | Topbar, dashboard, dan workspace direktori menjadi komponen terpisah; satu navigasi tetap digunakan |

Komponen aktif yang dipisah: `app/shell/StandaloneTopbar.tsx`, `app/dashboard/StandaloneDashboard.tsx`, `app/employee/EmployeeDirectoryWorkspace.tsx`. `app/auth/StandaloneAuthShell.tsx` mempertahankan autentikasi dan routing layar. `app/shared/RequestList.ts` dipakai Attendance, Leave, dan Requests. API tetap di `app/api/` dan `app/auth/apiClient.ts`; tidak ada endpoint backend atau migrasi database baru.

## Perbandingan visual

- Login V17.37 dan standalone pada 1365×768 serta 390×844 menggunakan [referensi sebelumnya](README.md). [Legacy setelah modularisasi](legacy-v17-login-after-modularization-isolated.png) masih menampilkan form asli pada 1365×768 dengan akses host luar diblokir.
- Layar standalone desktop: [dashboard HCGA](standalone-admin-dashboard-final.png), [dashboard Direktur](standalone-director-dashboard-final.png), [Employee](standalone-employee-desktop-final.png), [Attendance](standalone-attendance-desktop-final.png), [Leave](standalone-leave-desktop-final.png), [Service Requests](standalone-requests-desktop-final.png).
- Layar standalone mobile 390×844: [dashboard karyawan](standalone-employee-dashboard-mobile-final.png), [Employee](standalone-employee-mobile-final.png), [Attendance](standalone-attendance-mobile-final.png), [Leave](standalone-leave-mobile-final.png), dan [dialog Employee](standalone-employee-modal-mobile-final.png).
- Shell memakai topbar desktop dan navigasi bawah mobile sebagaimana V17.37. Seluruh halaman yang diuji tidak memiliki overflow horizontal pada dokumen; tabel Employee dan kalender Attendance menggulir di dalam kontainernya. Aturan tombol mobile V17 lama sempat memendekkan teks aksi menjadi satu huruf; override terbatas pada modul standalone memperbaikinya.

Perbandingan layar terautentikasi memakai struktur `LegacyHome.tsx` dan CSS V17.37 lokal. Tidak ada screenshot terautentikasi legacy yang setara karena pengambilannya memerlukan Supabase production. Karena itu parity visual belum dapat dinyatakan piksel demi piksel.

## Validasi fungsional dan keamanan

- Koneksi backend diverifikasi lewat `/health`: database `armada_ass_dev`, role `armada_app_dev`, sebelum pengujian yang menulis data.
- Akun sintetis DEV karyawan: login, navigasi Attendance/Leave, preview cuti, pengajuan dan pembatalan cuti, pengajuan Service Request, pengajuan koreksi absensi, logout.
- Akun sintetis DEV HCGA: direktori, filter dan dialog karyawan, inbox Service Request dan dialog persetujuan, inbox koreksi absensi dan dialog penolakan; navigasi Recruitment, Inventory, Training, Fleet, KPI, Assessment.
- Percobaan koreksi untuk tanggal tanpa catatan hadir menerima respons `NOT_FOUND` yang benar; koreksi pada tanggal dengan catatan hadir berhasil diajukan dan ditolak dalam DEV.
- Browser standalone pada layar login, dashboard, dan modul-modul di atas tidak mencatat request ke host luar atau error JavaScript. Bundle utama cPanel tidak mengandung penanda host/client Supabase; `LegacyHome` tetap chunk dinamis terpisah. Login mode legacy lokal juga dirender dengan request host luar diblokir.
- Tidak ada akses ke production, deploy, atau push.

## Hasil pemeriksaan akhir

- Tes frontend standalone: **42/42 lulus**.
- Tes backend: **236/236 lulus** dalam 23 berkas.
- Build cPanel Vite dan Vinext: **lulus** menggunakan Node 22.
- TypeScript strict: empat error lama tetap ada pada `driverDocsPdf.ts`, `FleetModule.tsx` (dua), dan `LegacyHome.tsx`; tidak ada error baru di berkas yang diubah.

## Celah yang tersisa

- Employee: API direktori hanya memberi daftar dan referensi yang diizinkan. Dialog menampilkan DTO daftar; biodata lengkap, tambah/edit karyawan, ekspor, PTKP, pengingat data wajib, dan laporan dinamis V17 belum dapat dipulihkan tanpa endpoint berotorisasi dan DTO yang dibatasi. Tidak ada akses sensitif yang diperluas.
- Dashboard: hero Direktur mengikuti V17 dan ringkasan jumlah karyawan, inbox layanan, serta kehadiran pribadi memakai API yang ada. Period picker/insight Direktur, people radar, grafik kehadiran organisasi, serta widget legacy lain belum punya sumber PostgreSQL standalone yang setara. Tidak ada angka produksi buatan.
- Attendance: kalender tampil dari riwayat Node dan rentang tanggal yang dipilih; beberapa anotasi perhitungan serta navigasi periode HCGA asli belum lengkap. Geofence, kalkulasi, dan approval tetap di backend.
- Leave/Service Requests: struktur visual dan dialog utama sudah dekat, tetapi ikon dan beberapa detail kartu asli belum identik. Persetujuan bergantung pada kapabilitas dan status yang diberikan Node API.
- Reset kata sandi mandiri: V17 menggunakan pengiriman email Supabase; standalone tetap memberi petunjuk menghubungi HCGA. Implementasi aman memerlukan verifikasi identitas, token sekali pakai dengan masa berlaku, penyimpanan aman, rate limit, pengiriman email andal, dan invalidasi sesi.
- `LegacyHome.tsx` masih besar sebagai referensi/mode legacy terpisah. Tidak ada pemindahan massal modul Phase 2–3 karena modul tersebut sudah berfungsi dan tidak termasuk kebutuhan perubahan aktif.

Tahap berikutnya memerlukan kontrak API dan otorisasi khusus untuk data Employee/dashboard yang hilang, lalu pembanding visual legacy terautentikasi yang tersedia secara aman tanpa production.
