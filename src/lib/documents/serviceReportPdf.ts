import { loadJsPDF } from "../pdfLoader";

export type ServiceReportRow = {
  no: number;
  serviceNo: string;
  plate: string;
  tanggal: string;
  jenis: string;
  kategori: string;
  kerusakan: string;
  part: string;
  kmAwal: string;
  mekanik: string;
  downtime: string;
  biaya: string;
  status: string;
};

type Col = { key: keyof ServiceReportRow; label: string; w: number; align: "left" | "center" };

const COLS: Col[] = [
  { key: "no", label: "No", w: 7, align: "center" },
  { key: "serviceNo", label: "No. Kartu", w: 22, align: "left" },
  { key: "plate", label: "Unit", w: 20, align: "left" },
  { key: "tanggal", label: "Tanggal", w: 18, align: "center" },
  { key: "jenis", label: "Jenis", w: 18, align: "left" },
  { key: "kategori", label: "Kategori", w: 16, align: "left" },
  { key: "kerusakan", label: "Kerusakan", w: 28, align: "left" },
  { key: "part", label: "Part Diganti", w: 28, align: "left" },
  { key: "kmAwal", label: "KM Awal", w: 16, align: "center" },
  { key: "mekanik", label: "Mekanik", w: 22, align: "left" },
  { key: "downtime", label: "Downtime", w: 16, align: "center" },
  { key: "biaya", label: "Biaya", w: 20, align: "center" },
  { key: "status", label: "Status", w: 16, align: "center" },
];
const TABLE_WIDTH = COLS.reduce((s, c) => s + c.w, 0);

function statusColor(status: string): [number, number, number] {
  if (status === "CRITICAL") return [211, 47, 47];
  if (status === "REPAIR" || status === "MONITOR") return [176, 128, 0];
  return [8, 123, 88];
}

export async function buildServiceOrdersReportPdf(rows: ServiceReportRow[], reportTitle: string, periodLabel: string): Promise<Blob> {
  const JsPdfCtor = await loadJsPDF();
  const doc = new JsPdfCtor({ unit: "mm", format: "a4", orientation: "landscape" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 10;
  let y = 14;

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
    doc.text(reportTitle, marginX, y);
    y += 5.5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(90);
    doc.text(`Dicetak ${new Date().toLocaleString("id-ID")} · Periode: ${periodLabel} · ${rows.length} kartu service`, marginX, y);
    y += 7;
  }

  function drawTableHeader() {
    doc.setFillColor(19, 43, 71);
    doc.rect(marginX, y, TABLE_WIDTH, 8, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.6);
    doc.setTextColor(255, 255, 255);
    let x = marginX;
    for (const c of COLS) {
      const lines = doc.splitTextToSize(c.label, c.w - 2) as string[];
      doc.text(lines, x + (c.align === "center" ? c.w / 2 : 1.5), y + (lines.length > 1 ? 3.2 : 5), {
        align: c.align === "center" ? "center" : "left",
      });
      x += c.w;
    }
    y += 8;
  }

  drawDocHeader();
  drawTableHeader();

  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.8);
  let stripe = false;
  const rowH = 7;
  for (const r of rows) {
    if (y + rowH > pageHeight - 14) {
      doc.addPage();
      y = 14;
      drawDocHeader();
      drawTableHeader();
      doc.setFont("helvetica", "normal");
      doc.setFontSize(6.8);
      stripe = false;
    }
    if (stripe) {
      doc.setFillColor(246, 247, 249);
      doc.rect(marginX, y, TABLE_WIDTH, rowH, "F");
    }
    stripe = !stripe;
    let x = marginX;
    for (const c of COLS) {
      const raw = r[c.key];
      const val = raw === "" || raw === null || raw === undefined ? "-" : String(raw);
      if (c.key === "status") {
        const col = statusColor(r.status);
        doc.setTextColor(col[0], col[1], col[2]);
        doc.setFont("helvetica", "bold");
      } else {
        doc.setTextColor(30, 38, 50);
        doc.setFont("helvetica", "normal");
      }
      const lines = doc.splitTextToSize(val, c.w - 2.5) as string[];
      doc.text(lines[0] || "", x + (c.align === "center" ? c.w / 2 : 1.5), y + 4.6, {
        align: c.align === "center" ? "center" : "left",
      });
      x += c.w;
    }
    y += rowH;
    doc.setDrawColor(230);
    doc.line(marginX, y, marginX + TABLE_WIDTH, y);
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
