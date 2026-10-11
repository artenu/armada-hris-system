import { loadJsPDF } from "../pdfLoader";

export type BiodataField = [label: string, value: string | null | undefined];
export type BiodataSection = { heading: string; fields: BiodataField[] };
export type BiodataDocOptions = {
  docTitle: string;
  subtitle: string;
  sections: BiodataSection[];
  footerNote?: string;
};

function fmtDate(value?: string | null): string {
  if (!value) return "-";
  const d = new Date(`${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" });
}

export function fieldDate(label: string, value?: string | null): BiodataField {
  return [label, fmtDate(value)];
}

async function renderBiodataDoc(opts: BiodataDocOptions) {
  const JsPdfCtor = await loadJsPDF();
  const doc = new JsPdfCtor({ unit: "mm", format: "a4" });
  const marginX = 16;
  let y = 18;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(120);
  doc.text("ARMADA GROUP", marginX, y);
  doc.text("ARMADA SINGLE SYSTEM", pageWidth - marginX, y, { align: "right" });
  y += 6;
  doc.setDrawColor(220);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 9;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(20);
  doc.text(opts.docTitle, marginX, y);
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(90);
  doc.text(opts.subtitle, marginX, y);
  y += 10;

  const gap = 8;
  const colWidth = (pageWidth - marginX * 2 - gap) / 2;
  const rowHeight = 13;

  for (const section of opts.sections) {
    if (y > pageHeight - 30) {
      doc.addPage();
      y = 18;
    }
    doc.setFillColor(237, 28, 36);
    doc.rect(marginX, y - 4, 3, 6, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(20);
    doc.text(section.heading, marginX + 6, y);
    y += 5;
    doc.setDrawColor(230);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 7;

    let col = 0;
    for (const [label, rawValue] of section.fields) {
      if (col === 0 && y > pageHeight - 24) {
        doc.addPage();
        y = 18;
      }
      const x = marginX + col * (colWidth + gap);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(130);
      doc.text(label.toUpperCase(), x, y);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(25);
      const value = rawValue && String(rawValue).trim().length > 0 ? String(rawValue) : "-";
      const valueLines = doc.splitTextToSize(value, colWidth) as string[];
      doc.text(valueLines.slice(0, 3), x, y + 5);
      if (col === 0) {
        col = 1;
      } else {
        y += rowHeight;
        col = 0;
      }
    }
    if (col === 1) y += rowHeight;
    y += 4;
  }

  if (opts.footerNote) {
    if (y > pageHeight - 30) {
      doc.addPage();
      y = 18;
    }
    doc.setFont("helvetica", "italic");
    doc.setFontSize(8);
    doc.setTextColor(150);
    const lines = doc.splitTextToSize(opts.footerNote, pageWidth - marginX * 2) as string[];
    doc.text(lines, marginX, y);
  }

  const pageCount = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(160);
    doc.text(
      `Dicetak dari Armada Single System · ${new Date().toLocaleString("id-ID")} · Hal ${i}/${pageCount}`,
      marginX,
      pageHeight - 10,
    );
  }

  return doc.output("blob") as Blob;
}

export async function buildBiodataPdfBlob(opts: BiodataDocOptions): Promise<Blob> {
  return renderBiodataDoc(opts);
}
