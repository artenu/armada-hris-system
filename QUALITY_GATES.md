# ARMADA Release Quality Gates

Checklist ini wajib dijalankan sebelum setiap paket produksi.

## Encoding dan simbol

- Semua source disimpan UTF-8 tanpa konversi melalui Windows ANSI.
- Build gagal bila source mengandung `�`, `â`, `ðŸ`, atau pola mojibake lain.
- Ikon antarmuka harus memakai SVG/CSS atau karakter ASCII yang telah diuji, bukan emoji mentah.

## Cetak dan PDF

- Cetak memakai iframe internal, bukan pop-up atau tab baru.
- Dokumen cetak hanya berisi laporan; header aplikasi, tombol, modal, dan shortcut tidak ikut.
- Attendance dan payroll diuji pada A4 landscape; slip diuji portrait.

## Payroll

- PIN diuji dengan schema fungsi database yang eksplisit.
- Nilai payroll dihitung ulang dari master, bukan membawa hasil periode lama.
- Kasbon harus cocok dengan employee dan payroll run yang sama.
- Rapel hanya boleh dihitung satu kali.
- Draft, revision, validated, locked, paid, reopen, dan relock diuji berurutan.

## Pemeriksaan rilis

- Production build harus berhasil.
- Pencarian mojibake harus menghasilkan nol temuan.
- Tombol utama diuji di browser produksi atau staging.
- Nomor versi source, HTML, aset, SQL, ZIP, dan layar harus sama.
