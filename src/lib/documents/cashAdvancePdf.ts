import { loadJsPDF } from "../pdfLoader";

// FR.HCGA.05.03 - Form Cash Advance (lampiran Surat Tugas FR.HCGA.05.02)
const DOC_CODE = "FR.HCGA.05.03";

// V17.6/V17.7: lampiran baru untuk Surat Tugas Perjalanan Dinas -- user
// eksplisit minta ditambahkan formulir yang menyatakan nilai Cash Advance
// yang diajukan sebelum berangkat dinas, ditandatangani basah oleh Direktur
// (bukan alur approval digital baru -- keputusan digital Cash Advance tetap
// lewat decide_cash_advance/RPC yang sudah ada; PDF ini murni dokumen cetak
// untuk arsip & tanda tangan fisik, pola sama seperti buildSuratTugasPdf).
// Kode dokumen FR.HCGA.05.03 dikonfirmasi dari file resmi yang dikirim user
// (FR.HCGA.05.03 - Form Cash Advance.docx). Formulir resmi punya breakdown
// 5 kategori biaya (Transportasi/Akomodasi/Uang Makan/Uang Saku/Lain-lain)
// dan 4 kolom tanda tangan (Karyawan/Atasan Langsung/Direktur/Finance) --
// disederhanakan atas permintaan user (V17.7) jadi 1 baris nominal total +
// 3 kolom tanda tangan (Pemohon/HCGA/Direktur), karena aplikasi ini hanya
// menyimpan satu angka estimasi total per perjalanan (bukan breakdown per
// kategori) dan struktur approval-nya memang cuma HCGA & Direktur.
//
// V17.7: awalnya PDF menampilkan 2 baris nominal berdampingan (estimasi
// awal saat pengajuan dinas vs. nominal Cash Advance yang benar-benar
// diajukan) -- user menilai ini membingungkan karena kedua angka bisa
// berbeda. Disederhanakan jadi HANYA 1 baris nominal: pakai nominal Cash
// Advance yang sudah diajukan (paling akurat) kalau sudah ada, kalau belum
// pernah mengajukan Cash Advance sama sekali maka jatuh kembali (fallback)
// ke angka estimasi awal -- labelnya menyesuaikan (`amountIsEstimate`)
// supaya tidak menyesatkan (tidak menyebut "Cash Advance" untuk angka yang
// sebenarnya baru estimasi).

export type CashAdvanceFormData = {
  surat_tugas_number: string | null;
  employee_name: string;
  employee_no: string;
  position_name: string | null;
  destination_city: string | null;
  purpose: string | null;
  start_date: string | null;
  end_date: string | null;
  amount: number;
  amountIsEstimate: boolean;
  payment_method: "TRANSFER" | "TUNAI" | null;
  bank_name: string | null;
  bank_account_no: string | null;
  bank_account_name: string | null;
  requested_at: string | null;
  estimated_entertain_amount: number | null;
};

function fmtDate(value?: string | null): string {
  if (!value) return "-";
  const d = new Date(`${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" });
}
function fmtDateTime(value?: string | null): string {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("id-ID", { day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
function fmtMoney(value: number): string {
  return `Rp ${Number(value || 0).toLocaleString("id-ID")}`;
}

export async function buildCashAdvanceFormPdf(data: CashAdvanceFormData): Promise<Blob> {
  const JsPDF = await loadJsPDF();
  const doc = new JsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 16;
  let y = 14;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(120);
  doc.text("ARMADA GROUP", marginX, y);
  doc.text(DOC_CODE, pageWidth - marginX, y, { align: "right" });
  y += 5;
  doc.setDrawColor(237, 28, 36);
  doc.setLineWidth(0.8);
  doc.line(marginX, y, pageWidth - marginX, y);
  doc.setLineWidth(0.2);
  y += 9;

  doc.setTextColor(20);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("FORM CASH ADVANCE", pageWidth / 2, y, { align: "center" });
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  doc.text("Perjalanan Dinas", pageWidth / 2, y, { align: "center" });
  y += 5.5;
  if (data.surat_tugas_number) {
    doc.setFontSize(9.5);
    doc.setTextColor(90);
    doc.text(`Lampiran Surat Tugas No. ${data.surat_tugas_number}`, pageWidth / 2, y, { align: "center" });
    doc.setTextColor(20);
    y += 8;
  } else {
    y += 4;
  }

  function fieldRows(rows: [string, string][]) {
    const labelW = 58;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    rows.forEach(([label, value]) => {
      doc.setFont("helvetica", "bold");
      doc.text(label, marginX, y);
      doc.setFont("helvetica", "normal");
      doc.text(":", marginX + labelW - 4, y);
      const lines = doc.splitTextToSize(value || "-", pageWidth - marginX - (marginX + labelW));
      doc.text(lines, marginX + labelW, y);
      y += Math.max(5.5, lines.length * 4.6);
    });
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.text("A. DATA PEMOHON", marginX, y);
  y += 6;
  fieldRows([
    ["Nama", data.employee_name],
    ["No. Induk Karyawan", data.employee_no],
    ["Jabatan", data.position_name || "-"],
  ]);
  y += 3;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.text("B. REFERENSI PENUGASAN", marginX, y);
  y += 6;
  fieldRows([
    ["Tujuan / Kota Lokasi", data.destination_city || "-"],
    ["Tanggal Perjalanan", `${fmtDate(data.start_date)} s/d ${fmtDate(data.end_date)}`],
    ["Maksud Penugasan", data.purpose || "-"],
  ]);
  y += 3;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.text("C. RINCIAN KEBUTUHAN DANA", marginX, y);
  y += 6;
  const amountRows: [string, string][] = [
    [data.amountIsEstimate ? "Estimasi Biaya Akomodasi (Total)" : "Nominal Cash Advance Diajukan", fmtMoney(data.amount)],
  ];
  if (!data.amountIsEstimate) {
    amountRows.push(["Metode Pembayaran", data.payment_method === "TUNAI" ? "Tunai" : "Transfer Bank"]);
    if (data.payment_method !== "TUNAI") {
      amountRows.push(["Nama Bank", data.bank_name || "-"]);
      amountRows.push(["No. Rekening", data.bank_account_no || "-"]);
      amountRows.push(["Nama Pemilik Rekening", data.bank_account_name || "-"]);
    }
    amountRows.push(["Tanggal Pengajuan", fmtDateTime(data.requested_at)]);
  }
  fieldRows(amountRows);
  if (data.estimated_entertain_amount) {
    y += 1;
    doc.setFont("helvetica", "italic");
    doc.setFontSize(8.5);
    doc.setTextColor(90);
    const entertainLabel = data.amountIsEstimate ? "estimasi biaya akomodasi" : "nominal Cash Advance";
    const noteEntertain = `*Estimasi biaya entertain klien yang diisi karyawan (${fmtMoney(data.estimated_entertain_amount)}) sudah termasuk dalam ${entertainLabel} di atas, bukan nilai tambahan terpisah.`;
    const noteEntertainLines = doc.splitTextToSize(noteEntertain, pageWidth - marginX * 2);
    doc.text(noteEntertainLines, marginX, y);
    y += noteEntertainLines.length * 4.2 + 3;
    doc.setTextColor(20);
  }
  y += 1;
  doc.setFont("helvetica", "italic");
  doc.setFontSize(9);
  const note = "Nilai di atas wajib dipertanggungjawabkan melalui Laporan Perjalanan Dinas (LPJ) setelah kegiatan selesai, sesuai SOP P.HCGA.05.";
  const noteLines = doc.splitTextToSize(note, pageWidth - marginX * 2);
  doc.text(noteLines, marginX, y);
  y += noteLines.length * 4.4 + 8;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.text("D. PENGESAHAN", marginX, y);
  y += 8;

  const colW = (pageWidth - marginX * 2) / 3;
  const col1X = marginX;
  const col2X = marginX + colW;
  const col3X = marginX + colW * 2;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text("Diajukan oleh (Pemohon)", col1X, y);
  doc.text("Mengetahui (HCGA)", col2X, y);
  doc.text("Menyetujui (Direktur)", col3X, y);
  y += 22;
  doc.line(col1X, y, col1X + 50, y);
  doc.line(col2X, y, col2X + 50, y);
  doc.line(col3X, y, col3X + 50, y);
  y += 5;
  doc.setFont("helvetica", "bold");
  doc.text(data.employee_name, col1X, y);
  doc.text("(...........................)", col2X, y);
  doc.text("(...........................)", col3X, y);

  return doc.output("blob");
}
