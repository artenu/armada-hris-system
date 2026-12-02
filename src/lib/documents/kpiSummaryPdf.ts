import { loadJsPDF } from "../pdfLoader";

export type KpiSummaryRow = {
  no: number;
  employeeNo: string;
  fullName: string;
  positionName: string;
  managerName: string;
  finalScore: number | null;
  finalRating: string | null;
  status: string;
  notes: string; // gabungan catatan pimpinan (manager_note) yang tidak kosong, dipisah " · "
};

export type KpiSummaryMeta = {
  periodCode: string;
  periodStart: string; // sudah diformat, mis. "26 Jun 2026"
  periodEnd: string;
};

type Col = { key: keyof KpiSummaryRow; label: string; w: number; align: "left" | "center" };

const COLS: Col[] = [
  { key: "no", label: "No", w: 7, align: "center" },
  // 16 mm cut "DEV-CL-MV3YEWFN-A" and 13-digit NIKs to their first 9 characters.
  { key: "employeeNo", label: "No. Induk", w: 30, align: "left" },
  { key: "fullName", label: "Nama Karyawan", w: 38, align: "left" },
  { key: "positionName", label: "Jabatan", w: 34, align: "left" },
  { key: "managerName", label: "Atasan Penilai", w: 34, align: "left" },
  { key: "finalScore", label: "Skor", w: 14, align: "center" },
  { key: "finalRating", label: "Rating", w: 24, align: "center" },
  { key: "notes", label: "Catatan Pimpinan", w: 96, align: "left" },
];
const TABLE_WIDTH = COLS.reduce((s, c) => s + c.w, 0);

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

export async function buildKpiSummaryReportPdf(rows: KpiSummaryRow[], meta: KpiSummaryMeta): Promise<Blob> {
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
    doc.text("RINGKASAN LAPORAN KPI", marginX, y);
    y += 5.5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(90);
    doc.text(
      `Periode ${meta.periodCode} (${meta.periodStart} - ${meta.periodEnd}) · Dicetak ${new Date().toLocaleString("id-ID")}`,
      marginX,
      y
    );
    y += 7;
  }

  function drawSummary() {
    const done = rows.filter((r) => r.finalScore !== null);
    const avg = done.length ? done.reduce((s, r) => s + (r.finalScore || 0), 0) / done.length : 0;
    const tinggi = done.filter((r) => r.finalRating === "Istimewa" || r.finalRating === "Sangat Baik").length;
    const perluPerhatian = done.filter(
      (r) => r.finalRating === "Perlu Perbaikan" || r.finalRating === "Tidak Memenuhi"
    ).length;
    const belumSelesai = rows.length - done.length;
    const boxes: { label: string; value: string; primary?: boolean; color?: [number, number, number] }[] = [
      { label: "TOTAL KARYAWAN", value: String(rows.length), primary: true },
      { label: "SUDAH DIKUNCI", value: String(done.length), color: [8, 123, 88] },
      { label: "SKOR RATA-RATA", value: avg ? avg.toFixed(1) : "-", color: [45, 90, 160] },
      { label: "KINERJA TINGGI", value: String(tinggi), color: [23, 110, 78] },
      { label: "PERLU PERHATIAN", value: String(perluPerhatian), color: [211, 47, 47] },
      { label: "BELUM SELESAI", value: String(belumSelesai), color: [110, 120, 135] },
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

  for (const r of rows) {
    const noteLines = r.notes ? (doc.splitTextToSize(r.notes, COLS[7].w - 2.5) as string[]).slice(0, 3) : ["-"];
    const rowH = Math.max(6.5, noteLines.length * 3.1 + 2.4);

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
      if (c.key === "notes") {
        doc.setTextColor(70, 78, 90);
        doc.setFont("helvetica", "normal");
        doc.text(noteLines, x + 1.5, y + 4.2);
        x += c.w;
        continue;
      }
      if (c.key === "finalRating") {
        const col = ratingColor(r.finalRating);
        doc.setTextColor(col[0], col[1], col[2]);
        doc.setFont("helvetica", "bold");
      } else {
        doc.setTextColor(30, 38, 50);
        doc.setFont("helvetica", "normal");
      }
      const raw = c.key === "finalScore" ? (r.finalScore !== null ? r.finalScore.toFixed(1) : "-") : r[c.key];
      const val = raw === "" || raw === null || raw === undefined ? "-" : String(raw);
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
