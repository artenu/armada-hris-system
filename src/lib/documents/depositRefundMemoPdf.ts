// V17.33: pembuat Nota Dinas (Memo Internal) Pengajuan Pembayaran Deposit
// untuk karyawan berstatus Nonaktif. Tidak ada contoh file resmi terpisah
// untuk jenis nota ini -- gaya, tata letak, dan nada bahasanya sengaja
// dibuat SAMA PERSIS dengan pola Nota Dinas Pembayaran Upah (yang formatnya
// berasal dari file asli user), hanya perihal & rincian isinya yang
// berbeda (satu karyawan per nota, bukan rekap payroll banyak karyawan).
import { loadJsPDF } from "../pdfLoader";
import { terbilangRupiah } from "../terbilang";

export type DepositRefundMemoData = {
  employee_no: string;
  full_name: string;
  company_name: string | null;
  inactive_date: string | null;
  bank_name: string | null;
  bank_account_no: string | null;
  bank_account_name: string | null;
  balance: number;
  issued_date: string;
  prepared_by_name: string;
  approved_by_name: string;
};

function fmtDate(value?: string | null): string {
  if (!value) return "-";
  const d = new Date(`${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" });
}
function fmtMoney(value: number): string {
  return `Rp${Math.round(value || 0).toLocaleString("id-ID")}`;
}

export async function buildDepositRefundMemoPdf(data: DepositRefundMemoData): Promise<Blob> {
  const JsPDF = await loadJsPDF();
  const doc = new JsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 25;
  const contentWidth = pageWidth - marginX * 2;
  const companyName = data.company_name || "Armada Group";
  let y = 25;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("MEMO INTERNAL", pageWidth / 2, y, { align: "center" });
  y += 11;

  function labelRows(rows: [string, string][]) {
    const labelW = 42;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10.5);
    rows.forEach(([label, value]) => {
      doc.text(label, marginX, y);
      doc.text(":", marginX + labelW, y);
      const lines = doc.splitTextToSize(value || "-", contentWidth - labelW - 4);
      doc.text(lines, marginX + labelW + 4, y);
      y += Math.max(6, lines.length * 5);
    });
  }

  labelRows([
    ["Kepada", `Bagian Finance, Accounting & Tax (FAT) ${companyName}`],
    ["Tembusan", `Direktur ${companyName}`],
    ["Dari", "Supervisor HCGA"],
    ["Tanggal", fmtDate(data.issued_date)],
    ["Perihal", `Pengajuan Pembayaran Deposit Karyawan Nonaktif a.n. ${data.full_name}`],
  ]);
  y += 4;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  doc.text("Dengan hormat,", marginX, y);
  y += 6;
  const intro = `Sehubungan dengan berakhirnya hubungan kerja karyawan yang bersangkutan di ${companyName}, bersama ini kami sampaikan pengajuan pembayaran (pencairan) saldo deposit karyawan sebagai berikut:`;
  const introLines = doc.splitTextToSize(intro, contentWidth);
  doc.text(introLines, marginX, y);
  y += introLines.length * 5 + 5;

  labelRows([
    ["Nama karyawan", data.full_name],
    ["No. Induk Karyawan", data.employee_no],
    ["Perusahaan", companyName],
    ["Tanggal nonaktif", fmtDate(data.inactive_date)],
    ["Saldo deposit", `${fmtMoney(data.balance)} (${terbilangRupiah(data.balance)})`],
    ["Metode pembayaran", "Transfer bank ke rekening karyawan yang bersangkutan"],
    ["Nama Bank", data.bank_name || "-"],
    ["No. Rekening", data.bank_account_no || "-"],
    ["Atas Nama Rekening", data.bank_account_name || "-"],
  ]);
  y += 4;

  const closing = [
    "Sehubungan dengan hal tersebut, kami mohon persetujuan Direktur dan bantuan Bagian Finance, Accounting & Tax untuk memproses pencairan dan transfer saldo deposit dimaksud kepada karyawan yang bersangkutan.",
    "Demikian nota dinas ini disampaikan. Atas perhatian dan kerja samanya, kami ucapkan terima kasih.",
  ];
  closing.forEach((paragraph) => {
    const lines = doc.splitTextToSize(paragraph, contentWidth);
    doc.text(lines, marginX, y);
    y += lines.length * 5 + 4;
  });
  y += 12;

  const col2X = marginX + contentWidth / 2;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  doc.text("Dibuat oleh,", marginX, y);
  doc.text("Disetujui oleh,", col2X, y);
  y += 22;
  doc.setFont("helvetica", "bold");
  doc.text(data.prepared_by_name, marginX, y);
  doc.text(data.approved_by_name, col2X, y);
  y += 5;
  doc.setFont("helvetica", "normal");
  doc.text("Supervisor HCGA", marginX, y);
  doc.text("Direktur", col2X, y);

  return doc.output("blob");
}
