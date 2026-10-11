import { loadJsPDF } from "../pdfLoader";

// FR.HCGA.11.01 - Laporan Kehadiran per Kategori (dashboard "Lihat laporan")
// CATATAN: nomor dokumen di bawah mengikuti pola HCGA yang sudah ada, HCGA perlu
// mengonfirmasi nomor resmi bila sudah ditentukan (cukup ubah DOC_CODE di bawah).
const DOC_CODE = "FR.HCGA.11.01";

export type AttendanceCategoryReportRow = {
  employee_id: string;
  employee_no: string;
  full_name: string;
  position_name: string;
  count: number;
  total_minutes: number;
};

export type AttendanceCategoryReportGroup = {
  key: string;
  label: string;
  rows: AttendanceCategoryReportRow[];
};

export async function buildAttendanceCategoryReportPdf(groups: AttendanceCategoryReportGroup[], periodLabel: string): Promise<Blob> {
  const JsPdfCtor = await loadJsPDF();
  const doc = new JsPdfCtor({ unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  let y = 16;

  function ensureSpace(need: number) {
    if (y + need > pageHeight - 14) {
      doc.addPage();
      y = 16;
    }
  }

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
  y += 7;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14.5);
  doc.setTextColor(20);
  doc.text("LAPORAN KEHADIRAN PER KATEGORI", marginX, y);
  y += 5.5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(90);
  doc.text(`Periode: ${periodLabel} · Dicetak ${new Date().toLocaleString("id-ID")}`, marginX, y);
  y += 9;

  const cols = [
    { key: "no", label: "No", w: 10, align: "center" as const },
    { key: "name", label: "Nama Karyawan", w: 60, align: "left" as const },
    { key: "position", label: "Jabatan", w: 45, align: "left" as const },
    { key: "count", label: "Jumlah Hari", w: 30, align: "center" as const },
    { key: "minutes", label: "Total Menit", w: contentWidth - 10 - 60 - 45 - 30, align: "center" as const },
  ];

  function drawGroupHeader(label: string, total: number) {
    ensureSpace(12);
    doc.setFillColor(19, 43, 71);
    doc.rect(marginX, y, contentWidth, 8.5, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(255, 255, 255);
    doc.text(`${label.toUpperCase()} (${total} karyawan)`, marginX + 3, y + 5.8);
    y += 8.5;
  }

  function drawTableHeader() {
    ensureSpace(8);
    doc.setFillColor(238, 241, 245);
    doc.rect(marginX, y, contentWidth, 7, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(60, 70, 85);
    let x = marginX;
    for (const c of cols) {
      doc.text(c.label, x + (c.align === "center" ? c.w / 2 : 2), y + 4.8, { align: c.align === "center" ? "center" : "left" });
      x += c.w;
    }
    y += 7;
  }

  for (const group of groups) {
    drawGroupHeader(group.label, group.rows.length);
    if (!group.rows.length) {
      doc.setFont("helvetica", "italic");
      doc.setFontSize(9);
      doc.setTextColor(140);
      doc.text("Tidak ada karyawan pada kategori ini.", marginX + 3, y + 5.5);
      y += 10;
      continue;
    }
    drawTableHeader();
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    let stripe = false;
    group.rows.forEach((row, idx) => {
      if (y + 7 > pageHeight - 14) {
        doc.addPage();
        y = 16;
        drawTableHeader();
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.5);
        stripe = false;
      }
      if (stripe) { doc.setFillColor(248, 250, 252); doc.rect(marginX, y, contentWidth, 6.8, "F"); }
      stripe = !stripe;
      doc.setTextColor(30, 38, 50);
      let x = marginX;
      doc.text(String(idx + 1), x + cols[0].w / 2, y + 4.6, { align: "center" }); x += cols[0].w;
      doc.text(`${row.full_name} (${row.employee_no})`, x + 2, y + 4.6); x += cols[1].w;
      doc.text(row.position_name || "-", x + 2, y + 4.6); x += cols[2].w;
      doc.text(String(row.count), x + cols[3].w / 2, y + 4.6, { align: "center" }); x += cols[3].w;
      doc.text(row.total_minutes > 0 ? `${row.total_minutes} menit` : "-", x + cols[4].w / 2, y + 4.6, { align: "center" });
      y += 6.8;
    });
    y += 6;
  }

  const pageCount = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(160);
    doc.text(`Dicetak dari Armada Single System · Hal ${i}/${pageCount}`, marginX, pageHeight - 8);
  }

  return doc.output("blob") as Blob;
}
