// Konversi angka ke kalimat terbilang bahasa Indonesia -- dipakai untuk
// menuliskan nominal rupiah dalam kurung pada dokumen resmi (Nota Dinas
// Pembayaran Upah, Nota Dinas Pengajuan Pembayaran Deposit), persis pola
// "Rp127.056.331 (Seratus Dua Puluh Tujuh Juta Lima Puluh Enam Ribu Tiga
// Ratus Tiga Puluh Satu Rupiah)" pada contoh nota dinas yang dikirim user.
// Catatan: sudah ada `terbilang()` sendiri di app/offeringLetterDocx.ts,
// tapi versi itu hanya menangani 0-99 (dipakai untuk "3 (tiga) bulan") --
// tidak dipakai ulang di sini karena field nominal payroll/deposit bisa
// mencapai ratusan juta/miliar.

const SATUAN = ["", "Satu", "Dua", "Tiga", "Empat", "Lima", "Enam", "Tujuh", "Delapan", "Sembilan"];

function kelompok(n: number): string {
  // n: 0-999
  if (n <= 0) return "";
  if (n < 10) return SATUAN[n];
  if (n < 20) return n === 10 ? "Sepuluh" : n === 11 ? "Sebelas" : `${SATUAN[n - 10]} Belas`;
  if (n < 100) {
    const puluh = Math.floor(n / 10);
    const sisa = n % 10;
    return sisa ? `${SATUAN[puluh]} Puluh ${SATUAN[sisa]}` : `${SATUAN[puluh]} Puluh`;
  }
  const ratus = Math.floor(n / 100);
  const sisa = n % 100;
  const depan = ratus === 1 ? "Seratus" : `${SATUAN[ratus]} Ratus`;
  return sisa ? `${depan} ${kelompok(sisa)}` : depan;
}

export function terbilangAngka(value: number): string {
  let n = Math.round(Math.abs(value || 0));
  if (n === 0) return "Nol";

  const triliun = Math.floor(n / 1_000_000_000_000); n %= 1_000_000_000_000;
  const miliar = Math.floor(n / 1_000_000_000); n %= 1_000_000_000;
  const juta = Math.floor(n / 1_000_000); n %= 1_000_000;
  const ribu = Math.floor(n / 1_000); n %= 1_000;
  const sisa = n;

  const parts: string[] = [];
  if (triliun) parts.push(`${kelompok(triliun)} Triliun`);
  if (miliar) parts.push(`${kelompok(miliar)} Miliar`);
  if (juta) parts.push(`${kelompok(juta)} Juta`);
  if (ribu) parts.push(ribu === 1 ? "Seribu" : `${kelompok(ribu)} Ribu`);
  if (sisa) parts.push(kelompok(sisa));
  return parts.join(" ").trim() || "Nol";
}

export function terbilangRupiah(value: number): string {
  return `${terbilangAngka(value)} Rupiah`;
}
