# Armada Single System

HRIS enterprise all-in-one untuk PT. Armada Logistik Indonesia (Armada Group) — menyatukan rekrutmen & hiring, database karyawan, absensi, payroll & pajak, KPI/performance review, inventaris kantor & kendaraan, training, travel, dan dokumen perusahaan dalam satu sistem.

## Stack

- **Framework**: Next.js 16 (React 19)
- **Backend**: Supabase (Postgres + Auth + Storage)
- **Styling**: Tailwind CSS 4
- **PDF generation**: jsPDF
- **Deploy target**: cPanel shared hosting (lihat `vite.cpanel.config.ts`)

## Struktur

```
app/                  Modul-modul aplikasi (Assessment, Fleet, KPI, Office Vehicle,
                       Org Assessment, Training, Travel, generator PDF, dsb.)
public/                Aset statis (logo, favicon, manifest PWA)
scripts/               Script utilitas (generator data KPI)
supabase/migrations/   Riwayat migrasi skema database (SQL, berurutan)
supabase/region-data/  Data referensi wilayah Indonesia (provinsi/kota/kecamatan/desa)
```

## Menjalankan secara lokal

```bash
npm install
npm run dev
```

Butuh koneksi ke project Supabase (lihat `app/supabase.ts` untuk URL & publishable key yang sudah dipakai).

## Build & deploy

```bash
npm run build
```

Konfigurasi build untuk cPanel ada di `vite.cpanel.config.ts`. Riwayat script deploy versi-versi sebelumnya (PowerShell/cmd) disimpan lokal di komputer kerja dan sengaja tidak diikutkan ke repo ini — lihat `.gitignore`.

## Versi

Repo ini di-push dari source lokal versi **V15.202** (deploy terakhir, akhir Agustus 2026).

## Catatan

- Jangan commit file `.env` atau kredensial deploy (FTP/cPanel) ke repo ini — sudah dikecualikan lewat `.gitignore`.
- Migrasi SQL Supabase di `supabase/migrations/` sudah diterapkan ke project Supabase yang berjalan; jalankan migrasi baru lewat Supabase CLI atau dashboard saat menambah fitur.
