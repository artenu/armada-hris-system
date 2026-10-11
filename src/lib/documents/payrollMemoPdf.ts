// V17.33: pembuat Nota Dinas (Memo Internal) Pengajuan Pembayaran Upah,
// dibuat berdasarkan format ASLI yang dikirim user
// (Nota_Dinas_Pembayaran_Upah_September_2026.docx) -- tidak ada kop/logo
// pada file asli tsb (murni judul "MEMO INTERNAL" + daftar
// Kepada/Tembusan/Dari/Tanggal/Perihal), jadi layout di sini sengaja
// dibuat polos meniru persis, TIDAK memakai header "ARMADA GROUP" ala
// dokumen lain (Surat Tugas/Cash Advance) supaya sama persis dengan
// contoh yang disetujui.
//
// Payroll di sistem ini mencakup beberapa entitas Armada Group sekaligus
// dalam satu payroll run (lihat Breakdown per Entitas) -- karena aturan
// penomoran/redaksi dokumen resmi Armada Group mewajibkan surat yang
// mewakili satu badan hukum memakai nama badan hukum tsb (bukan nama
// grup), nota dinas ini DIBUAT SATU HALAMAN PER ENTITAS (bukan satu nota
// gabungan lintas entitas), masing-masing dengan jumlah karyawan & total
// bruto milik entitas tsb saja (dari get_payroll_entity_breakdown).
import { loadJsPDF } from "../pdfLoader";
import { terbilangRupiah } from "../terbilang";

export type PayrollMemoEntity = { company_name: string; employee_count: number; gross_total: number };
export type PayrollMemoData = {
  period_start: string;
  period_end: string;
  proposed_payment_date: string;
  issued_date: string;
  entities: PayrollMemoEntity[];
  prepared_by_name: string;
  approved_by_name: string;
};

function fmtDate(value?: string | null): string {
  if (!value) return "-";
  const d = new Date(`${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" });
}
function monthYearLabel(value: string): string {
  const d = new Date(`${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("id-ID", { month: "long", year: "numeric" });
}
function fmtMoney(value: number): string {
  return `Rp${Math.round(value || 0).toLocaleString("id-ID")}`;
}

export async function buildPayrollMemoPdf(data: PayrollMemoData): Promise<Blob> {
  const JsPDF = await loadJsPDF();
  const doc = new JsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 25;
  const contentWidth = pageWidth - marginX * 2;
  const periodLabel = monthYearLabel(data.period_end);

  data.entities.forEach((entity, index) => {
    if (index > 0) doc.addPage();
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
      ["Kepada", `Bagian Finance, Accounting & Tax (FAT) ${entity.company_name}`],
      ["Tembusan", `Direktur ${entity.company_name}`],
      ["Dari", "Supervisor HCGA"],
      ["Tanggal", fmtDate(data.issued_date)],
      ["Perihal", `Pengajuan Pembayaran Upah Karyawan Periode ${periodLabel}`],
    ]);
    y += 4;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10.5);
    doc.text("Dengan hormat,", marginX, y);
    y += 6;
    const intro = `Sehubungan dengan berakhirnya periode payroll bulan berjalan, bersama ini kami sampaikan pengajuan pembayaran upah karyawan ${entity.company_name} sebagai berikut:`;
    const introLines = doc.splitTextToSize(intro, contentWidth);
    doc.text(introLines, marginX, y);
    y += introLines.length * 5 + 5;

    labelRows([
      ["Periode payroll", `${fmtDate(data.period_start)} s.d. ${fmtDate(data.period_end)}`],
      ["Jumlah karyawan", String(entity.employee_count)],
      ["Total upah bruto", `${fmtMoney(entity.gross_total)} (${terbilangRupiah(entity.gross_total)})`],
      ["Rincian pembayaran", `Terlampir pada rekap Proforma Siap Transfer Payroll periode ${periodLabel}`],
      ["Tanggal pembayaran diusulkan", fmtDate(data.proposed_payment_date)],
      ["Metode pembayaran", "Transfer bank sesuai rekening masing-masing karyawan pada data payroll"],
    ]);
    y += 4;

    const closing = [
      "Sehubungan dengan hal tersebut, kami mohon persetujuan Direktur dan bantuan Bagian Finance, Accounting & Tax untuk memproses pencairan dan transfer upah dimaksud sesuai jadwal pembayaran yang berlaku.",
      `Rincian nominal per karyawan mengacu pada data payroll periode ${periodLabel} yang telah disiapkan oleh HCGA dan dilampirkan bersama nota dinas ini.`,
      "Demikian nota dinas ini disampaikan. Atas perhatian dan kerja samanya, kami ucapkan terima kasih.",
    ];
    closing.forEach((paragraph) => {
      const lines = doc.splitTextToSize(paragraph, contentWidth);
      doc.text(lines, marginX, y);
      y += lines.length * 5 + 4;
    });
    y += 2;
    doc.text(`Lampiran: Rekap Proforma Gaji Periode ${periodLabel} (1 berkas)`, marginX, y);
    y += 16;

    const col2X = marginX + contentWidth / 2;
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
  });

  return doc.output("blob");
}
