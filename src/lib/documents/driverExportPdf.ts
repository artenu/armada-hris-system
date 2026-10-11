import { loadJsPDF } from "../pdfLoader";

// Generator PDF untuk tombol "Download Data" di daftar Supir (FleetModule.tsx).
// Kolomnya dinamis sesuai centang yang dipilih pengguna di modal — kolom "Nama"
// selalu ikut, sisanya (Status, Unit, NIK, dst.) opsional lewat checkbox.

export type DriverExportRow = { full_name: string; values: string[] };

export async function buildDriverExportPdf(rows: DriverExportRow[], colLabels: string[]): Promise<Blob> {
  const JsPdfCtor = await loadJsPDF();
  const doc = new JsPdfCtor({ unit: "mm", format: "a4", orientation: "landscape" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 10;
  let y = 14;

  const headers = ["Nama", ...colLabels];
  const tableWidth = pageWidth - marginX * 2;
  // Kolom "Nama" mendapat porsi lebih lebar; sisanya dibagi rata di antara kolom lain.
  const nameW = Math.min(55, tableWidth * (colLabels.length === 0 ? 1 : 0.22));
  const restW = tableWidth - nameW;
  const otherW = colLabels.length > 0 ? restW / colLabels.length : 0;
  const colWidths = [nameW, ...colLabels.map(() => otherW)];

  function drawDocHeader() {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(120);
    doc.text("ARMADA GROUP", marginX, y);
    doc.text("ARMADA SINGLE SYSTEM", pageWidth - marginX, y, { align: "right" });
    y += 5;
    doc.setDrawColor(237, 28, 36);
    doc.setLineWidth(0.8);
    doc.line(marginX, y, pageWidth - marginX, y);
    doc.setLineWidth(0.2);
    y += 7;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.setTextColor(20);
    doc.text("DATA SUPIR", marginX, y);
    y += 5.5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(90);
    doc.text(`Dicetak ${new Date().toLocaleString("id-ID")} · ${rows.length} supir`, marginX, y);
    y += 7;
  }

  function drawTableHeader() {
    doc.setFillColor(19, 43, 71);
    doc.rect(marginX, y, tableWidth, 8, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(255, 255, 255);
    let x = marginX;
    headers.forEach((label, i) => {
      const w = colWidths[i];
      const lines = doc.splitTextToSize(label, w - 2) as string[];
      doc.text(lines, x + 1.5, y + (lines.length > 1 ? 3.2 : 5));
      x += w;
    });
    y += 8;
  }

  drawDocHeader();
  drawTableHeader();

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.2);
  let stripe = false;
  const rowH = 6.2;
  for (const r of rows) {
    const cells = [r.full_name, ...r.values];
    if (y + rowH > pageHeight - 14) {
      doc.addPage();
      y = 14;
      drawDocHeader();
      drawTableHeader();
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.2);
      stripe = false;
    }
    if (stripe) {
      doc.setFillColor(246, 247, 249);
      doc.rect(marginX, y, tableWidth, rowH, "F");
    }
    stripe = !stripe;
    let x = marginX;
    doc.setTextColor(30, 38, 50);
    cells.forEach((val, i) => {
      const w = colWidths[i];
      const text = val === "" || val === null || val === undefined ? "-" : String(val);
      const lines = doc.splitTextToSize(text, w - 2.5) as string[];
      doc.text(lines[0] || "", x + 1.5, y + 4.2);
      x += w;
    });
    y += rowH;
    doc.setDrawColor(230);
    doc.line(marginX, y, marginX + tableWidth, y);
  }

  const pageCount = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(150);
    doc.text(`Dicetak dari Armada Single System · Hal ${i}/${pageCount}`, marginX, pageHeight - 8);
  }

  return doc.output("blob") as Blob;
}
