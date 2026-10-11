// V17.31: pembuat file Offering Letter + Pakta Integritas dan Kerahasiaan
// (SATU dokumen .docx gabungan, urutan Offering Letter lalu Pakta Integritas
// sebagai lampiran) berdasarkan template ASLI yang dikirim user
// (FR.HCGA.01.06 "Surat Penawaran Kerja (Offering Letter)" milik ELFA NUR
// MAYDINA + FR.HCGA.01.07 "Pakta Integritas dan Kerahasiaan"), BUKAN PDF
// generik seperti sebelumnya (buildBiodataPdfBlob). Template hasil gabungan
// disiapkan sekali secara offline (docxcompose) dan disimpan di
// public/templates/offering_letter_pakta_template.docx -- lihat catatan
// lengkap proses pembuatannya di project doc bugfix-2026-09-10.md. Di
// runtime browser HANYA docxtemplater yang mengisi placeholder {tag} pada
// template tsb, TIDAK ada logic penggabungan dokumen di sini.
//
// PENTING (dikonfirmasi via rendering & inspeksi XML manual saat menyiapkan
// template): {nilai}/{total} pada tabel remunerasi TIDAK punya literal "Rp."
// di template -- nilainya harus disertakan sendiri di sini (fungsi rp()).
// Sebaliknya {tabungan} diapit literal "Rp. ... /bulan" di template, jadi
// nilainya harus berupa angka berpemisah SAJA tanpa "Rp." atau "/bulan".
import PizZip from "pizzip";
import Docxtemplater from "docxtemplater";

export type RemunerationItem = { label: string; amount: string; note: string };

// Default baris remunerasi & nominalnya SAMA PERSIS strukturnya dengan
// template asli (FR.HCGA.01.06 contoh ELFA NUR MAYDINA): Gaji Pokok
// (bervariasi per kandidat, sengaja dikosongkan supaya wajib diisi HCGA),
// Uang Makan (pola hari kerja x tarif harian, sesuai catatan template),
// Uang Kerajinan & Tunjangan Komunikasi (tunjangan tetap, nilainya disalin
// dari contoh di file). Semua baris tetap bisa diedit/ditambah/dihapus HCGA
// (permintaan user: "kolom isian kamu lengkapi bisa dicustom tetapi
// defaultnya adalah seperti di file").
export const DEFAULT_REMUNERATION_ITEMS: RemunerationItem[] = [
  { label: "Gaji Pokok", amount: "", note: "" },
  { label: "Uang Makan", amount: "2600000", note: "26 Hari x Rp. 100.000" },
  { label: "Uang Kerajinan", amount: "500000", note: "" },
  { label: "Tunjangan Komunikasi", amount: "100000", note: "" },
];
// Tabungan perusahaan per bulan -- default Rp 200.000 sesuai catatan kaki
// tabel remunerasi di template asli (dipotong dari gaji, dikembalikan penuh
// saat serah terima selesai).
export const DEFAULT_SAVINGS_DEDUCTION = "200000";

function rp(n: number): string {
  return `Rp. ${Math.round(n).toLocaleString("id-ID")}`;
}

const SATUAN = ["", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "delapan", "sembilan", "sepuluh", "sebelas"];
// Terbilang sederhana -- cukup untuk rentang durasi PKWT yang wajar (bulan,
// pada praktiknya 1-24). Dipakai untuk field {masa_evaluasi} format
// "3 (tiga) bulan" persis seperti template asli.
function terbilang(n: number): string {
  if (n < 0) return String(n);
  if (n < 12) return SATUAN[n];
  if (n < 20) return `${terbilang(n - 10)} belas`;
  if (n < 100) {
    const puluh = Math.floor(n / 10);
    const sisa = n % 10;
    const depan = puluh === 1 ? "sepuluh" : `${terbilang(puluh)} puluh`;
    return sisa ? `${depan} ${terbilang(sisa)}` : depan;
  }
  return String(n);
}

function formatMasaEvaluasi(pkwtDuration: string | null): string {
  if (!pkwtDuration || !pkwtDuration.trim()) return "-";
  const m = pkwtDuration.match(/\d+/);
  if (!m) return pkwtDuration;
  const n = parseInt(m[0], 10);
  return `${n} (${terbilang(n)}) bulan`;
}

function formatLongDateId(iso: string | null): string {
  if (!iso) return "-";
  const d = iso.length <= 10 ? new Date(`${iso}T00:00:00`) : new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
}

export type OfferingLetterDocxData = {
  nomor_surat: string;
  nama_kandidat: string;
  posisi: string;
  departemen: string;
  atasan_langsung: string;
  employment_relationship: "pkwt" | "pkwtt";
  pkwt_duration: string | null;
  tanggal_mulai_kerja: string | null;
  lokasi_kerja: string;
  items: RemunerationItem[];
  savings_deduction: string;
  tanggal_surat: string | null;
  nama_pt: string;
  penandatangan_nama: string;
  no_identitas: string;
  jabatan_divisi: string;
};

export async function buildOfferingLetterPaktaDocx(data: OfferingLetterDocxData): Promise<Blob> {
  const res = await fetch("/templates/offering_letter_pakta_template.docx");
  if (!res.ok) throw new Error("Template Offering Letter (docx) tidak ditemukan di server -- pastikan file public/templates/offering_letter_pakta_template.docx sudah ter-deploy.");
  const buf = await res.arrayBuffer();
  const zip = new PizZip(buf);
  const doc = new Docxtemplater(zip, { paragraphLoop: true, linebreaks: true });

  const itemRows = data.items
    .filter((it) => it.label.trim())
    .map((it) => ({ label: it.label, nilai: rp(Number(it.amount) || 0), note: it.note || "" }));
  const total = data.items.reduce((sum, it) => sum + (Number(it.amount) || 0), 0);

  doc.render({
    nomor_surat: data.nomor_surat,
    nama_kandidat: data.nama_kandidat,
    posisi: data.posisi,
    departemen: data.departemen,
    atasan_langsung: data.atasan_langsung?.trim() || "-",
    masa_evaluasi: data.employment_relationship === "pkwt" ? formatMasaEvaluasi(data.pkwt_duration) : "PKWTT",
    tanggal_mulai_kerja: formatLongDateId(data.tanggal_mulai_kerja),
    lokasi_kerja: data.lokasi_kerja,
    items: itemRows,
    total: rp(total),
    tabungan: Number(data.savings_deduction || 0).toLocaleString("id-ID"),
    tanggal_surat: formatLongDateId(data.tanggal_surat),
    nama_pt: data.nama_pt,
    penandatangan_nama: data.penandatangan_nama,
    no_identitas: data.no_identitas?.trim() || "-",
    jabatan_divisi: data.jabatan_divisi,
  });

  return doc.getZip().generate({
    type: "blob",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}
