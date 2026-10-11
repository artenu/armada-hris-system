import { loadJsPDF } from "../pdfLoader";

export type InspectionSummaryRow = {
  no: number;
  tanggal: string;
  waktu: string;
  unit: string;
  km: string;
  lokasi: string;
  pengemudi: string;
  mekanik: string;
  surveyor: string;
  banKepala: string;
  banChassis: string;
  tekanan: string;
  temuan: string;
  tindakLanjut: string;
  status: string;
};

type ColDef = { key: keyof InspectionSummaryRow; label: string; weight: number; align: "left" | "center" };
type Col = ColDef & { w: number };

// Relative weights only — actual mm widths are computed against the real
// usable page width at render time so the table always fills the page
// edge-to-edge, regardless of page format/margins.
const RAW_COLS: ColDef[] = [
  { key: "no", label: "No", weight: 7, align: "center" },
  { key: "tanggal", label: "Tanggal", weight: 18, align: "center" },
  { key: "waktu", label: "Waktu", weight: 12, align: "center" },
  { key: "unit", label: "Unit", weight: 19, align: "left" },
  { key: "km", label: "KM", weight: 15, align: "center" },
  { key: "lokasi", label: "Lokasi", weight: 22, align: "left" },
  { key: "pengemudi", label: "Pengemudi", weight: 24, align: "left" },
  { key: "mekanik", label: "Mekanik", weight: 20, align: "left" },
  { key: "surveyor", label: "Surveyor", weight: 20, align: "left" },
  { key: "banKepala", label: "Ban Kepala", weight: 15, align: "center" },
  { key: "banChassis", label: "Ban Chassis", weight: 15, align: "center" },
  { key: "tekanan", label: "Tekanan Ban", weight: 16, align: "center" },
  { key: "temuan", label: "Temuan Kerusakan", weight: 33, align: "left" },
  { key: "tindakLanjut", label: "Tindak Lanjut", weight: 22, align: "left" },
  { key: "status", label: "Status", weight: 15, align: "center" },
];

function statusColor(status: string): [number, number, number] {
  if (status === "Draft") return [176, 128, 0];
  return [8, 123, 88];
}

export async function buildFleetInspectionSummaryPdf(rows: InspectionSummaryRow[], periodLabel: string): Promise<Blob> {
  const JsPdfCtor = await loadJsPDF();
  const doc = new JsPdfCtor({ unit: "mm", format: "a4", orientation: "landscape" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 8;
  const usableWidth = pageWidth - marginX * 2;
  const totalWeight = RAW_COLS.reduce((s, c) => s + c.weight, 0);
  const COLS: Col[] = RAW_COLS.map(c => ({ ...c, w: (c.weight / totalWeight) * usableWidth }));
  const TABLE_WIDTH = COLS.reduce((s, c) => s + c.w, 0);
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
    doc.text("RINGKASAN PENGISIAN PENGECEKAN RUTIN UNIT", marginX, y);
    y += 5.5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(90);
    doc.text(`Dicetak ${new Date().toLocaleString("id-ID")} · Periode: ${periodLabel} · ${rows.length} pengecekan`, marginX, y);
    y += 7;
  }

  function drawTableHeader() {
    doc.setFillColor(19, 43, 71);
    doc.rect(marginX, y, TABLE_WIDTH, 9, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.4);
    doc.setTextColor(255, 255, 255);
    let x = marginX;
    for (const c of COLS) {
      const lines = doc.splitTextToSize(c.label, c.w - 2) as string[];
      doc.text(lines, x + (c.align === "center" ? c.w / 2 : 1.5), y + (lines.length > 1 ? 3.4 : 5.6), {
        align: c.align === "center" ? "center" : "left",
      });
      x += c.w;
    }
    y += 9;
  }

  drawDocHeader();
  drawTableHeader();

  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.6);
  let stripe = false;
  for (const r of rows) {
    const temuanCol = COLS.find(c => c.key === "temuan")!;
    const tindakCol = COLS.find(c => c.key === "tindakLanjut")!;
    const temuanLines = doc.splitTextToSize(r.temuan || "-", temuanCol.w - 2.5) as string[];
    const tindakLines = doc.splitTextToSize(r.tindakLanjut || "-", tindakCol.w - 2.5) as string[];
    const wrapLines = Math.max(temuanLines.length, tindakLines.length);
    const rowH = Math.max(6.5, wrapLines * 3.2 + 3);
    if (y + rowH > pageHeight - 14) {
      doc.addPage();
      y = 14;
      drawDocHeader();
      drawTableHeader();
      doc.setFont("helvetica", "normal");
      doc.setFontSize(6.6);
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
        doc.text(val, x + c.w / 2, y + 4.4, { align: "center" });
      } else if (c.key === "tekanan") {
        const isWarn = val !== "-" && val !== "Normal";
        doc.setTextColor(isWarn ? 211 : 8, isWarn ? 47 : 123, isWarn ? 47 : 88);
        doc.setFont("helvetica", isWarn ? "bold" : "normal");
        const lines = doc.splitTextToSize(val, c.w - 2) as string[];
        doc.text(lines[0] || "", x + c.w / 2, y + 4.4, { align: "center" });
      } else if (c.key === "temuan") {
        doc.setTextColor(30, 38, 50);
        doc.setFont("helvetica", "normal");
        doc.text(temuanLines, x + 1.5, y + 4.4);
      } else if (c.key === "tindakLanjut") {
        const hasFollowUp = val !== "-" && val.toLowerCase() !== "belum ditindak";
        doc.setTextColor(hasFollowUp ? 8 : 150, hasFollowUp ? 123 : 150, hasFollowUp ? 88 : 150);
        doc.setFont("helvetica", hasFollowUp ? "bold" : "normal");
        doc.text(tindakLines, x + 1.5, y + 4.4);
      } else {
        doc.setTextColor(30, 38, 50);
        doc.setFont("helvetica", "normal");
        const lines = doc.splitTextToSize(val, c.w - 2.5) as string[];
        doc.text(lines[0] || "", x + (c.align === "center" ? c.w / 2 : 1.5), y + 4.4, {
          align: c.align === "center" ? "center" : "left",
        });
      }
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
