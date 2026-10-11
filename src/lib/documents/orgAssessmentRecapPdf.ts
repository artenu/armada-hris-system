import { loadJsPDF } from "../pdfLoader";

export type OrgAssessmentRecommendation = {
  id: string;
  kebutuhan: string | null;
  rekomendasi: string;
  pic_name: string | null;
  pic_employee_id: string | null;
  target_date: string | null;
  status: string;
};

export type OrgAssessmentFinding = {
  id: string;
  division_name: string | null;
  category: string;
  finding_text: string;
  root_cause: string | null;
  priority: string;
  created_at: string;
  response_employee_name: string | null;
  recommendations: OrgAssessmentRecommendation[];
};

export type OrgAssessmentRecapMeta = {
  cycleCode: string;
  periodStart: string;
  periodEnd: string;
};

const OUTPUT_GROUPS: { label: string; categories: string[] }[] = [
  { label: "1. Organizational Gap", categories: ["SDM", "Koordinasi", "Leadership", "Kebijakan", "Risiko", "Fasilitas"] },
  { label: "2. Training Need Analysis (TNA)", categories: ["Kompetensi", "Training"] },
  { label: "3. System & Digitalization Need", categories: ["Sistem"] },
  { label: "4. SOP & Process Improvement", categories: ["SOP"] },
  { label: "5. Individual Development Plan (IDP)", categories: ["Development"] },
];
const PRIORITY_ORDER: Record<string, number> = { Tinggi: 0, Sedang: 1, Rendah: 2 };

function priorityColor(priority: string): [number, number, number] {
  switch (priority) {
    case "Tinggi":
      return [211, 47, 47];
    case "Sedang":
      return [176, 128, 0];
    case "Rendah":
      return [110, 120, 135];
    default:
      return [110, 120, 135];
  }
}

export async function buildOrgAssessmentRecapPdf(findings: OrgAssessmentFinding[], meta: OrgAssessmentRecapMeta): Promise<Blob> {
  const JsPdfCtor = await loadJsPDF();
  const pdf = new JsPdfCtor({ unit: "mm", format: "a4", orientation: "portrait" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const marginX = 14;
  const contentW = pageWidth - marginX * 2;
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
    pdf.setFontSize(13.5);
    pdf.setTextColor(20);
    pdf.text("REKAP ASSESSMENT KEBUTUHAN & PENGEMBANGAN ORGANISASI", marginX, y, { maxWidth: contentW });
    y += 6.5;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.5);
    pdf.setTextColor(90);
    pdf.text(
      `Cycle ${meta.cycleCode} (${meta.periodStart} - ${meta.periodEnd}) . Dicetak ${new Date().toLocaleString("id-ID")}`,
      marginX,
      y
    );
    y += 8;
  }

  function drawSummary() {
    const total = findings.length;
    const tinggi = findings.filter((f) => f.priority === "Tinggi").length;
    const sedang = findings.filter((f) => f.priority === "Sedang").length;
    const rendah = findings.filter((f) => f.priority === "Rendah").length;
    const totalRek = findings.reduce((s, f) => s + f.recommendations.length, 0);
    const boxes: { label: string; value: string; primary?: boolean; color?: [number, number, number] }[] = [
      { label: "TOTAL TEMUAN", value: String(total), primary: true },
      { label: "PRIORITAS TINGGI", value: String(tinggi), color: [211, 47, 47] },
      { label: "PRIORITAS SEDANG", value: String(sedang), color: [176, 128, 0] },
      { label: "PRIORITAS RENDAH", value: String(rendah), color: [110, 120, 135] },
      { label: "TOTAL REKOMENDASI", value: String(totalRek), color: [23, 110, 78] },
    ];
    const gap = 4;
    const boxW = (contentW - gap * (boxes.length - 1)) / boxes.length;
    let x = marginX;
    for (const box of boxes) {
      if (box.primary) {
        pdf.setFillColor(19, 43, 71);
        pdf.rect(x, y, boxW, 15, "F");
        pdf.setTextColor(220, 228, 238);
      } else {
        pdf.setFillColor(243, 246, 250);
        pdf.rect(x, y, boxW, 15, "F");
        pdf.setTextColor(100, 116, 139);
      }
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(6.4);
      pdf.text(box.label, x + 3, y + 5.5, { maxWidth: boxW - 5 });
      if (box.primary) {
        pdf.setTextColor(255, 255, 255);
      } else if (box.color) {
        pdf.setTextColor(box.color[0], box.color[1], box.color[2]);
      }
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(13);
      pdf.text(box.value, x + 3, y + 12.5);
      x += boxW + gap;
    }
    y += 15 + 8;
  }

  function ensureSpace(h: number) {
    if (y + h > pageHeight - 16) {
      pdf.addPage();
      y = 15;
      drawDocHeader();
    }
  }

  drawDocHeader();
  drawSummary();

  for (const group of OUTPUT_GROUPS) {
    const items = findings
      .filter((f) => group.categories.includes(f.category))
      .sort((a, b) => (PRIORITY_ORDER[a.priority] ?? 9) - (PRIORITY_ORDER[b.priority] ?? 9));
    if (!items.length) continue;

    const computeFindingLayout = (f: OrgAssessmentFinding) => {
      const findingLines = pdf.splitTextToSize(f.finding_text, contentW - 8) as string[];
      const rootLines = f.root_cause ? (pdf.splitTextToSize(`Root cause: ${f.root_cause}`, contentW - 8) as string[]) : [];
      const recBlocks = f.recommendations.map((r) => {
        const parts: string[] = [];
        if (r.kebutuhan) parts.push(`Kebutuhan: ${r.kebutuhan}`);
        parts.push(`Rekomendasi: ${r.rekomendasi}`);
        if (r.pic_name) parts.push(`PIC: ${r.pic_name}`);
        if (r.target_date) parts.push(`Target: ${r.target_date}`);
        return pdf.splitTextToSize(parts.join("  .  "), contentW - 12) as string[];
      });
      const headerH = 7;
      const bodyH = findingLines.length * 4.2 + rootLines.length * 4.2 + (f.response_employee_name ? 4.2 : 0) + 4;
      const recH = recBlocks.reduce((s, lines) => s + lines.length * 3.8 + 3, 0);
      const blockH = headerH + bodyH + recH + 6;
      return { findingLines, rootLines, recBlocks, blockH };
    };

    const firstLayout = computeFindingLayout(items[0]);
    ensureSpace(8 + 5 + firstLayout.blockH);
    pdf.setFillColor(19, 43, 71);
    pdf.rect(marginX, y, contentW, 8, "F");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9.5);
    pdf.setTextColor(255, 255, 255);
    pdf.text(group.label, marginX + 3, y + 5.6);
    y += 8 + 5;

    for (let idx = 0; idx < items.length; idx++) {
      const f = items[idx];
      const col = priorityColor(f.priority);
      const { findingLines, rootLines, recBlocks, blockH } = idx === 0 ? firstLayout : computeFindingLayout(f);

      ensureSpace(blockH);
      const blockTop = y;
      pdf.setFillColor(250, 251, 252);
      pdf.setDrawColor(col[0], col[1], col[2]);
      pdf.setLineWidth(1);
      pdf.line(marginX, blockTop, marginX, blockTop + blockH - 3);
      pdf.setLineWidth(0.2);
      pdf.setDrawColor(230);
      pdf.rect(marginX, blockTop, contentW, blockH - 3, "S");

      let cy = blockTop + 5.5;
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7.6);
      pdf.setTextColor(col[0], col[1], col[2]);
      pdf.text(f.priority.toUpperCase(), marginX + 4, cy);
      pdf.setTextColor(40, 48, 60);
      pdf.text(f.category, marginX + 30, cy);
      if (f.division_name) {
        pdf.setFont("helvetica", "normal");
        pdf.setTextColor(120);
        pdf.text(f.division_name, marginX + contentW - 4, cy, { align: "right" });
      }
      cy += 5;

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.setTextColor(26, 32, 44);
      pdf.text(findingLines, marginX + 4, cy);
      cy += findingLines.length * 4.2 + 1;

      if (rootLines.length) {
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(7.6);
        pdf.setTextColor(90, 98, 110);
        pdf.text(rootLines, marginX + 4, cy);
        cy += rootLines.length * 4.2 + 1;
      }
      if (f.response_employee_name) {
        pdf.setFont("helvetica", "italic");
        pdf.setFontSize(7.2);
        pdf.setTextColor(140);
        pdf.text(`Sumber: ${f.response_employee_name}`, marginX + 4, cy);
        cy += 4.2;
      }

      for (const lines of recBlocks) {
        pdf.setFillColor(246, 247, 249);
        pdf.rect(marginX + 4, cy - 3, contentW - 8, lines.length * 3.8 + 2.5, "F");
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(7.2);
        pdf.setTextColor(45, 90, 160);
        pdf.text(lines, marginX + 6, cy + 1);
        cy += lines.length * 3.8 + 3;
      }

      y = blockTop + blockH;
    }
    y += 3;
  }

  if (!findings.length) {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    pdf.setTextColor(120);
    pdf.text("Belum ada temuan dicatat untuk cycle ini.", marginX, y + 6);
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
