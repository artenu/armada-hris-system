import { loadJsPDF } from "../pdfLoader";

export type KpiDetailEntry = {
  name: string;
  category: string;
  weight: number;
  target: number;
  unit: string;
  input_role: "employee" | "system" | "manager";
  employee_actual: number | null;
  employee_note: string | null;
  system_actual: number | null;
  manager_score: number | null;
  manager_note: string | null;
  hcga_override_actual: number | null;
  hcga_override_reason: string | null;
  achievement: number | null;
  contribution: number | null;
};

export type KpiDetailDocument = {
  employee_no: string;
  employee_name: string;
  position_name: string;
  manager_name: string | null;
  status: string;
  final_score: number | null;
  final_rating: string | null;
  published_at: string | null;
  entries: KpiDetailEntry[];
};

export type KpiDetailMeta = {
  periodCode: string;
  periodStart: string;
  periodEnd: string;
};

function ratingColor(rating: string | null): [number, number, number] {
  switch (rating) {
    case "Istimewa":
      return [8, 123, 88];
    case "Sangat Baik":
      return [23, 110, 78];
    case "Baik":
      return [45, 90, 160];
    case "Perlu Perbaikan":
      return [176, 128, 0];
    case "Tidak Memenuhi":
      return [211, 47, 47];
    default:
      return [110, 120, 135];
  }
}

function fmtNum(v: number | null): string {
  if (v === null || v === undefined) return "-";
  return Number(v).toLocaleString("id-ID", { maximumFractionDigits: 2 });
}

const COLS = [
  { key: "no", label: "No", w: 8, align: "center" as const },
  { key: "name", label: "Indikator", w: 46, align: "left" as const },
  { key: "category", label: "Kategori", w: 30, align: "left" as const },
  { key: "weight", label: "Bobot", w: 14, align: "center" as const },
  { key: "actual", label: "Realisasi", w: 22, align: "center" as const },
  { key: "achievement", label: "Capaian", w: 18, align: "center" as const },
  { key: "contribution", label: "Kontribusi", w: 22, align: "center" as const },
];
const TABLE_WIDTH = COLS.reduce((s, c) => s + c.w, 0);

export async function buildKpiEmployeeDetailPdf(doc: KpiDetailDocument, meta: KpiDetailMeta): Promise<Blob> {
  const JsPdfCtor = await loadJsPDF();
  const pdf = new JsPdfCtor({ unit: "mm", format: "a4", orientation: "portrait" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const marginX = 12;
  let y = 15;

  function drawDocHeader() {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    pdf.setTextColor(120);
    pdf.text("ARMADA GROUP", marginX, y);
    pdf.text("ARMADA SINGLE SYSTEM", pageWidth - marginX, y, { align: "right" });
    y += 5;
    pdf.setDrawColor(237, 28, 36);
    pdf.setLineWidth(0.8);
    pdf.line(marginX, y, pageWidth - marginX, y);
    pdf.setLineWidth(0.2);
    y += 7;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(14);
    pdf.setTextColor(20);
    pdf.text("DETAIL LAPORAN KPI KARYAWAN", marginX, y);
    y += 5.5;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.5);
    pdf.setTextColor(90);
    pdf.text(
      `Periode ${meta.periodCode} (${meta.periodStart} - ${meta.periodEnd}) . Dicetak ${new Date().toLocaleString("id-ID")}`,
      marginX,
      y
    );
    y += 7;
  }

  function drawEmployeeCard() {
    const boxH = 26;
    pdf.setFillColor(19, 43, 71);
    pdf.rect(marginX, y, TABLE_WIDTH, boxH, "F");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(12);
    pdf.setTextColor(255, 255, 255);
    pdf.text(`${doc.employee_no} - ${doc.employee_name}`, marginX + 5, y + 8);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.5);
    pdf.setTextColor(200, 210, 224);
    pdf.text(`${doc.position_name} . Atasan penilai: ${doc.manager_name || "-"}`, marginX + 5, y + 14.5);

    const col = ratingColor(doc.final_rating);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(18);
    pdf.setTextColor(255, 255, 255);
    const scoreText = doc.final_score !== null ? Number(doc.final_score).toFixed(1) : "-";
    pdf.text(scoreText, marginX + TABLE_WIDTH - 5, y + 12, { align: "right" });
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9);
    pdf.setTextColor(col[0] + 90 > 255 ? 255 : col[0] + 90, col[1] + 90 > 255 ? 255 : col[1] + 90, col[2] + 90 > 255 ? 255 : col[2] + 90);
    pdf.text(doc.final_rating || "Belum final", marginX + TABLE_WIDTH - 5, y + 18, { align: "right" });
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7.5);
    pdf.setTextColor(190, 200, 214);
    pdf.text(
      doc.published_at ? `Dikunci ${new Date(doc.published_at).toLocaleDateString("id-ID")}` : "Belum dikunci",
      marginX + TABLE_WIDTH - 5,
      y + 22.5,
      { align: "right" }
    );
    y += boxH + 7;
  }

  function drawTableHeader() {
    pdf.setFillColor(19, 43, 71);
    pdf.rect(marginX, y, TABLE_WIDTH, 8, "F");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(6.8);
    pdf.setTextColor(255, 255, 255);
    let x = marginX;
    for (const c of COLS) {
      pdf.text(c.label, x + (c.align === "center" ? c.w / 2 : 1.5), y + 5, { align: c.align === "center" ? "center" : "left" });
      x += c.w;
    }
    y += 8;
  }

  drawDocHeader();
  drawEmployeeCard();
  drawTableHeader();

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7);
  let stripe = false;
  const rowH = 7;
  const notesAppendix: { no: number; name: string; lines: string[] }[] = [];

  doc.entries.forEach((e, idx) => {
    if (y + rowH > pageHeight - 16) {
      pdf.addPage();
      y = 15;
      drawDocHeader();
      drawTableHeader();
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7);
      stripe = false;
    }
    if (stripe) {
      pdf.setFillColor(246, 247, 249);
      pdf.rect(marginX, y, TABLE_WIDTH, rowH, "F");
    }
    stripe = !stripe;

    const actualVal = e.hcga_override_actual ?? e.employee_actual ?? e.system_actual ?? (e.manager_score !== null ? `${e.manager_score}/5` : null);
    const cells: Record<string, string> = {
      no: String(idx + 1),
      name: e.name,
      category: e.category,
      weight: `${fmtNum(e.weight)}%`,
      actual: actualVal === null ? "-" : typeof actualVal === "string" ? actualVal : `${fmtNum(actualVal)} ${e.unit || ""}`.trim(),
      achievement: e.achievement !== null ? `${fmtNum(e.achievement)}%` : "-",
      contribution: e.contribution !== null ? fmtNum(e.contribution) : "-",
    };
    let x = marginX;
    for (const c of COLS) {
      pdf.setTextColor(30, 38, 50);
      pdf.setFont("helvetica", c.key === "contribution" ? "bold" : "normal");
      const val = cells[c.key];
      const lines = pdf.splitTextToSize(val, c.w - 2.5) as string[];
      pdf.text(lines[0] || "", x + (c.align === "center" ? c.w / 2 : 1.5), y + 4.6, { align: c.align === "center" ? "center" : "left" });
      x += c.w;
    }
    y += rowH;
    pdf.setDrawColor(230);
    pdf.line(marginX, y, marginX + TABLE_WIDTH, y);

    const noteLines: string[] = [];
    if (e.employee_note) noteLines.push(`Catatan karyawan: ${e.employee_note}`);
    if (e.manager_note) noteLines.push(`Catatan atasan: ${e.manager_note}`);
    if (e.hcga_override_reason) noteLines.push(`Koreksi HCGA: ${e.hcga_override_reason}`);
    if (noteLines.length) notesAppendix.push({ no: idx + 1, name: e.name, lines: noteLines });
  });

  // Leave room for the 10pt heading's ascent below the table rule.
  y += 8;
  if (notesAppendix.length) {
    if (y + 14 > pageHeight - 16) {
      pdf.addPage();
      y = 15;
      drawDocHeader();
    }
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10);
    pdf.setTextColor(20);
    pdf.text("Catatan Per Indikator", marginX, y);
    y += 6;
    pdf.setFontSize(7.8);
    for (const item of notesAppendix) {
      const bodyLines = item.lines.flatMap((l) => pdf.splitTextToSize(l, TABLE_WIDTH - 6) as string[]);
      const blockH = 7.5 + bodyLines.length * 3.6 + 3;
      if (y + blockH > pageHeight - 16) {
        pdf.addPage();
        y = 15;
        drawDocHeader();
      }
      pdf.setFont("helvetica", "bold");
      pdf.setTextColor(40, 48, 60);
      pdf.text(`${item.no}. ${item.name}`, marginX, y + 3.6);
      // Body baseline one full line (~3.9 mm) below the title baseline; 5.5 overlapped.
      y += 7.5;
      pdf.setFont("helvetica", "normal");
      pdf.setTextColor(70, 78, 90);
      pdf.text(bodyLines, marginX + 3, y);
      y += bodyLines.length * 3.6 + 3;
    }
  }

  const pageCount = pdf.internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    pdf.setPage(i);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7.2);
    pdf.setTextColor(150);
    pdf.text(`Dicetak dari Armada Single System . Hal ${i}/${pageCount}`, marginX, pageHeight - 8);
  }

  return pdf.output("blob") as Blob;
}
