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

Frontend memerlukan Node.js 22.13 atau lebih baru. Jika Node yang aktif sudah sesuai,
jalankan:

```bash
npm install
VITE_STANDALONE_AUTH=true VITE_API_BASE_URL=http://localhost:3005 npm run dev -- --port 3006
```

Pada mesin Windows migrasi ini, `node` bawaan masih versi 20. Gunakan Node 22
lokal dari direktori frontend untuk menjalankan mode standalone:

```powershell
$node22 = '..\armada-single-system-be\database\private\tools\node-v22.23.3-win-x64\node.exe'
$env:VITE_STANDALONE_AUTH = 'true'
$env:VITE_API_BASE_URL = 'http://localhost:3005'
& $node22 '.\node_modules\vinext\dist\cli.js' dev --port 3006
```

Backend standalone harus berjalan di port 3005. Untuk instalasi baru, gunakan
Node.js 22.13+ saat menjalankan `npm install`.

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
