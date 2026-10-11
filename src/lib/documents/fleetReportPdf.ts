import { loadJsPDF } from "../pdfLoader";

export type FleetReportRow = {
  no: number;
  plate: string;
  unitNo: string;
  sasis: string;
  kirHeadNo: string;
  kirHeadExpiry: string;
  kirChassisNo: string;
  kirChassisExpiry: string;
  stidNo: string;
  stidExpiry: string;
  stnk5: string;
  pajakTahunan: string;
  driver: string;
  status: "OVERDUE" | "DUE_SOON" | "OK" | "DATA_KOSONG";
  statusLabel: string;
};

type Col = { key: keyof FleetReportRow; label: string; w: number; align: "left" | "center" };

const COLS: Col[] = [
  { key: "no", label: "No", w: 7, align: "center" },
  { key: "plate", label: "Unit", w: 24, align: "left" },
  { key: "sasis", label: "Sasis", w: 14, align: "left" },
  { key: "kirHeadNo", label: "No. KIR Head", w: 20, align: "left" },
  { key: "kirHeadExpiry", label: "Berlaku", w: 17, align: "center" },
  { key: "kirChassisNo", label: "No. KIR Chassis", w: 20, align: "left" },
  { key: "kirChassisExpiry", label: "Berlaku", w: 17, align: "center" },
  { key: "stidNo", label: "No. STID", w: 15, align: "left" },
  { key: "stidExpiry", label: "Berlaku", w: 17, align: "center" },
  { key: "stnk5", label: "STNK 5th", w: 17, align: "center" },
  { key: "pajakTahunan", label: "Pajak Thn.", w: 17, align: "center" },
  { key: "driver", label: "Supir", w: 32, align: "left" },
  { key: "statusLabel", label: "Kepatuhan", w: 20, align: "center" },
];
const TABLE_WIDTH = COLS.reduce((s, c) => s + c.w, 0);

function statusColor(status: FleetReportRow["status"]): [number, number, number] {
  if (status === "OVERDUE") return [211, 47, 47];
  if (status === "DUE_SOON") return [176, 128, 0];
  if (status === "OK") return [8, 123, 88];
  return [110, 120, 135];
}

export async function buildFleetComplianceReportPdf(rows: FleetReportRow[]): Promise<Blob> {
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
    doc.text("LAPORAN KEPATUHAN DOKUMEN ARMADA", marginX, y);
    y += 5.5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(90);
    doc.text(`Dicetak ${new Date().toLocaleString("id-ID")} · KIR, STID & STNK per unit truk`, marginX, y);
    y += 7;
  }

  function drawSummary() {
    const counts = {
      total: rows.length,
      overdue: rows.filter((r) => r.status === "OVERDUE").length,
      dueSoon: rows.filter((r) => r.status === "DUE_SOON").length,
      ok: rows.filter((r) => r.status === "OK").length,
      kosong: rows.filter((r) => r.status === "DATA_KOSONG").length,
    };
    const boxes: { label: string; value: string; primary?: boolean; color?: [number, number, number] }[] = [
      { label: "TOTAL UNIT", value: String(counts.total), primary: true },
      { label: "LEWAT JATUH TEMPO", value: String(counts.overdue), color: [211, 47, 47] },
      { label: "SEGERA JATUH TEMPO", value: String(counts.dueSoon), color: [176, 128, 0] },
      { label: "AMAN", value: String(counts.ok), color: [8, 123, 88] },
      { label: "DATA BELUM LENGKAP", value: String(counts.kosong), color: [110, 120, 135] },
    ];
    const gap = 4;
    const boxW = (TABLE_WIDTH - gap * (boxes.length - 1)) / boxes.length;
    let x = marginX;
    for (const box of boxes) {
      if (box.primary) {
        doc.setFillColor(19, 43, 71);
        doc.rect(x, y, boxW, 14, "F");
        doc.setTextColor(220, 228, 238);
      } else {
        doc.setFillColor(243, 246, 250);
        doc.rect(x, y, boxW, 14, "F");
        doc.setTextColor(100, 116, 139);
      }
      doc.setFont("helvetica", "normal");
      doc.setFontSize(6.6);
      doc.text(box.label, x + 3, y + 5);
      if (box.primary) {
        doc.setTextColor(255, 255, 255);
      } else if (box.color) {
        doc.setTextColor(box.color[0], box.color[1], box.color[2]);
      }
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.text(box.value, x + 3, y + 11);
      x += boxW + gap;
    }
    y += 14 + 8;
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
  drawSummary();
  drawTableHeader();

  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.8);
  let stripe = false;
  const rowH = 6.5;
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
      if (c.key === "statusLabel") {
        const col = statusColor(r.status);
        doc.setTextColor(col[0], col[1], col[2]);
        doc.setFont("helvetica", "bold");
      } else {
        doc.setTextColor(30, 38, 50);
        doc.setFont("helvetica", "normal");
      }
      const lines = doc.splitTextToSize(val, c.w - 2.5) as string[];
      doc.text(lines[0] || "", x + (c.align === "center" ? c.w / 2 : 1.5), y + 4.4, {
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
