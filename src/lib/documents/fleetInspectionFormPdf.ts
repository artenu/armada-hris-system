import { loadJsPDF } from "../pdfLoader";

export type InspectionPdfResult = { item_id: string; result_status: string; notes: string | null };
export type InspectionPdfTire = { position_code: string; mechanic_condition_pct: number | null; pressure_psi_before: number | null; notes: string | null; brand?: string | null; serial_number?: string | null; manufacture_year?: number | null; jenis_ban?: string | null };
const MAX_TIRE_PSI = 120;
export type InspectionPdfBattery = { position_label: string; condition_status: string; notes: string | null; brand?: string | null; serial_number?: string | null };
export type InspectionPdfFinding = { description: string; severity: string; planned_repair_date: string | null; tindakan?: string | null; linked_service_no?: string | null };
export type InspectionPdfChecklistItem = { id: string; category: string; section_code: string; section_label: string; item_name: string };

export type InspectionPdfData = {
  plate_number: string;
  chassis_length: string | null;
  inspection_date: string;
  check_time: string | null;
  odometer_km: number | null;
  location: string | null;
  driver_name: string | null;
  mechanic_name: string | null;
  surveyor_name: string | null;
  status: string;
  results: InspectionPdfResult[];
  tire_readings: InspectionPdfTire[];
  battery_readings: InspectionPdfBattery[];
  findings: InspectionPdfFinding[];
  checklist_items: InspectionPdfChecklistItem[];
};

const BATTERY_LABEL: Record<string, string> = { BAIK: "Baik", PERLU_GANTI: "Perlu Ganti", RUSAK: "Rusak" };

function statusColor(code: string): [number, number, number] {
  if (code === "RB" || code === "RUSAK") return [211, 47, 47];
  if (code === "RM") return [176, 128, 0];
  if (code === "HILANG") return [140, 60, 200];
  if (code === "BAIK") return [8, 123, 88];
  return [140, 148, 160];
}

function fmtDate(value?: string | null): string {
  if (!value) return "-";
  const d = new Date(`${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" });
}
function fmtTime(value?: string | null): string {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value.slice(11, 16) || "-";
  return d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}

export async function buildFleetInspectionFormPdf(
  data: InspectionPdfData,
  tirePositions: { code: string; label: string; group?: string; axle?: number }[],
  resultLabel: Record<string, string>,
): Promise<Blob> {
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
    doc.setFontSize(14.5);
    doc.setTextColor(20);
    doc.text("FORM PENGECEKAN UNIT TRUK & TRAILER", marginX, y);
    y += 5.5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(90);
    doc.text(`${data.plate_number} · Chassis ${data.chassis_length || "-"} · Status: ${data.status === "SUBMITTED" ? "Sudah disubmit" : "Draft"}`, marginX, y);
    y += 7;
  }

  function drawInfoGrid() {
    const rows: [string, string][][] = [
      [["No. Plat", data.plate_number], ["Chassis", data.chassis_length || "-"], ["Tanggal", fmtDate(data.inspection_date)]],
      [["Waktu", fmtTime(data.check_time)], ["KM Pengecekan", data.odometer_km != null ? `${data.odometer_km} km` : "-"], ["Lokasi", data.location || "-"]],
      [["Pengemudi", data.driver_name || "-"], ["Mekanik", data.mechanic_name || "-"], ["Surveyor", data.surveyor_name || "-"]],
    ];
    const colW = contentWidth / 3;
    ensureSpace(rows.length * 13 + 4);
    doc.setFillColor(248, 250, 252);
    doc.rect(marginX, y, contentWidth, rows.length * 13, "F");
    for (const row of rows) {
      let x = marginX;
      for (const [label, value] of row) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.2);
        doc.setTextColor(130);
        doc.text(label.toUpperCase(), x + 3, y + 5);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9.5);
        doc.setTextColor(25);
        const lines = doc.splitTextToSize(value || "-", colW - 6) as string[];
        doc.text(lines.slice(0, 1), x + 3, y + 10);
        x += colW;
      }
      y += 13;
    }
    y += 6;
  }

  function drawSectionTitle(title: string) {
    ensureSpace(10);
    doc.setFillColor(19, 43, 71);
    doc.rect(marginX, y, contentWidth, 6.5, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(255, 255, 255);
    doc.text(title, marginX + 3, y + 4.6);
    y += 6.5;
  }

  function drawChecklistTable(items: InspectionPdfChecklistItem[], resultsByItem: Map<string, InspectionPdfResult>) {
    const colName = contentWidth * 0.5;
    const colStatus = contentWidth * 0.16;
    const colNotes = contentWidth - colName - colStatus;
    const rowH = 6.4;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(100);
    ensureSpace(rowH + 2);
    doc.text("ITEM", marginX + 1.5, y + 4.4);
    doc.text("HASIL", marginX + colName + colStatus / 2, y + 4.4, { align: "center" });
    doc.text("CATATAN", marginX + colName + colStatus + 1.5, y + 4.4);
    y += rowH;
    doc.setDrawColor(225);
    doc.line(marginX, y, marginX + contentWidth, y);
    let stripe = false;
    for (const item of items) {
      const r = resultsByItem.get(item.id);
      const notesLines = doc.splitTextToSize(r?.notes || "-", colNotes - 3) as string[];
      const rh = Math.max(rowH, notesLines.length * 3.6 + 2.8);
      ensureSpace(rh);
      if (stripe) {
        doc.setFillColor(248, 249, 251);
        doc.rect(marginX, y, contentWidth, rh, "F");
      }
      stripe = !stripe;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.6);
      doc.setTextColor(30, 38, 50);
      const nameLines = doc.splitTextToSize(item.item_name || "-", colName - 3) as string[];
      doc.text(nameLines.slice(0, 2), marginX + 1.5, y + 4.2);
      const code = r?.result_status || "-";
      const col = statusColor(code);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(col[0], col[1], col[2]);
      doc.text(r ? (resultLabel[code] || code) : "-", marginX + colName + colStatus / 2, y + 4.2, { align: "center" });
      doc.setFont("helvetica", "normal");
      doc.setTextColor(80, 90, 105);
      doc.setFontSize(7.2);
      doc.text(notesLines, marginX + colName + colStatus + 1.5, y + 4.2);
      y += rh;
      doc.setDrawColor(235);
      doc.line(marginX, y, marginX + contentWidth, y);
    }
    y += 5;
  }

  // Chassis Panjang = 3 sumbu (As 1-3, 12 posisi); Chassis Pendek = 2 sumbu (As 1-2, 8 posisi).
  const visibleTirePositions = tirePositions.filter(p => p.group !== "CHASSIS" || data.chassis_length !== "PENDEK" || (p.axle ?? 0) <= 2);
  function drawTireTable() {
    const byPos = new Map(data.tire_readings.map(t => [t.position_code, t]));
    const visiblePositions = visibleTirePositions;
    const colName = contentWidth * 0.38;
    const colCond = contentWidth * 0.14;
    const colPsi = contentWidth * 0.16;
    const colNotes = contentWidth - colName - colCond - colPsi;
    const rowH = 6.2;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(100);
    ensureSpace(rowH + 2);
    doc.text("POSISI BAN", marginX + 1.5, y + 4.4);
    doc.text("KONDISI", marginX + colName + colCond / 2, y + 4.4, { align: "center" });
    doc.text("TEKANAN", marginX + colName + colCond + colPsi / 2, y + 4.4, { align: "center" });
    doc.text("CATATAN", marginX + colName + colCond + colPsi + 1.5, y + 4.4);
    y += rowH;
    doc.setDrawColor(225);
    doc.line(marginX, y, marginX + contentWidth, y);
    let stripe = false;
    let overPressureCount = 0;
    for (const pos of visiblePositions) {
      const t = byPos.get(pos.code);
      const psi = t?.pressure_psi_before ?? null;
      const isOver = psi != null && psi > MAX_TIRE_PSI;
      if (isOver) overPressureCount += 1;
      const assetBits: string[] = [];
      if (t?.jenis_ban) assetBits.push(t.jenis_ban);
      if (t?.brand) assetBits.push(t.brand);
      if (t?.serial_number) assetBits.push(`No.Seri ${t.serial_number}`);
      if (t?.manufacture_year) assetBits.push(`Thn ${t.manufacture_year}`);
      const assetLine = assetBits.join(" · ");
      const pct = t?.mechanic_condition_pct;
      const autoNotes: string[] = [];
      if (t?.notes) autoNotes.push(t.notes);
      if (pct != null && pct < 40) autoNotes.push("Ban harus diganti (kondisi kritis)");
      else if (pct != null && pct < 70) autoNotes.push("Perlu dipantau, kondisi menipis");
      if (isOver) autoNotes.push(`Tekanan melebihi batas aman ${MAX_TIRE_PSI} psi`);
      const notesLines = doc.splitTextToSize(autoNotes.length ? autoNotes.join(" · ") : "-", colNotes - 3) as string[];
      const rh = Math.max(rowH + (assetLine ? 3 : 0), notesLines.length * 3.6 + 2.8);
      ensureSpace(rh);
      if (isOver) {
        doc.setFillColor(253, 236, 234);
        doc.rect(marginX, y, contentWidth, rh, "F");
      } else if (stripe) {
        doc.setFillColor(248, 249, 251);
        doc.rect(marginX, y, contentWidth, rh, "F");
      }
      stripe = !stripe;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.6);
      doc.setTextColor(30, 38, 50);
      const nameLines = doc.splitTextToSize(pos.label, colName - 3) as string[];
      doc.text(nameLines.slice(0, 2), marginX + 1.5, y + 4.2);
      if (assetLine) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(6.2);
        doc.setTextColor(130, 138, 150);
        const assetLines = doc.splitTextToSize(assetLine, colName - 3) as string[];
        doc.text(assetLines.slice(0, 1), marginX + 1.5, y + 4.2 + nameLines.slice(0, 2).length * 3.3);
      }
      const col: [number, number, number] = pct == null ? [140, 148, 160] : pct < 40 ? [211, 47, 47] : pct < 70 ? [176, 128, 0] : [8, 123, 88];
      doc.setFont("helvetica", "bold");
      doc.setTextColor(col[0], col[1], col[2]);
      doc.text(pct != null ? `${pct}%` : "-", marginX + colName + colCond / 2, y + 4.2, { align: "center" });
      doc.setFont("helvetica", isOver ? "bold" : "normal");
      doc.setTextColor(isOver ? 211 : 80, isOver ? 47 : 90, isOver ? 47 : 105);
      doc.text(psi != null ? `${psi} psi${isOver ? " ⚠" : ""}` : "-", marginX + colName + colCond + colPsi / 2, y + 4.2, { align: "center" });
      doc.setFont("helvetica", "normal");
      doc.setTextColor(80, 90, 105);
      doc.setFontSize(7.2);
      doc.text(notesLines, marginX + colName + colCond + colPsi + 1.5, y + 4.2);
      y += rh;
      doc.setDrawColor(235);
      doc.line(marginX, y, marginX + contentWidth, y);
    }
    if (overPressureCount > 0) {
      ensureSpace(6);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.6);
      doc.setTextColor(211, 47, 47);
      doc.text(`⚠ ${overPressureCount} posisi ban melebihi tekanan aman (>${MAX_TIRE_PSI} psi). Segera periksa.`, marginX + 1.5, y + 4);
      y += 6;
    }
    y += 5;
  }

  function drawBatteryTable() {
    const rowH = 6.2;
    const colName = contentWidth * 0.4;
    const colCond = contentWidth * 0.2;
    const colNotes = contentWidth - colName - colCond;
    ensureSpace(rowH + 2);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(100);
    doc.text("AKI", marginX + 1.5, y + 4.4);
    doc.text("KONDISI", marginX + colName + colCond / 2, y + 4.4, { align: "center" });
    doc.text("CATATAN", marginX + colName + colCond + 1.5, y + 4.4);
    y += rowH;
    doc.setDrawColor(225);
    doc.line(marginX, y, marginX + contentWidth, y);
    let stripe = false;
    for (const b of data.battery_readings) {
      const battAsset = [b.brand, b.serial_number ? `No.Seri ${b.serial_number}` : ""].filter(Boolean).join(" · ");
      const battAutoNotes: string[] = [];
      if (b.notes) battAutoNotes.push(b.notes);
      if (b.condition_status === "RUSAK") battAutoNotes.push("Aki rusak, perlu diganti segera");
      else if (b.condition_status === "PERLU_GANTI") battAutoNotes.push("Aki perlu diganti");
      const notesLines = doc.splitTextToSize(battAutoNotes.length ? battAutoNotes.join(" · ") : "-", colNotes - 3) as string[];
      const rh = Math.max(rowH + (battAsset ? 3 : 0), notesLines.length * 3.6 + 2.8);
      ensureSpace(rh);
      if (stripe) { doc.setFillColor(248, 249, 251); doc.rect(marginX, y, contentWidth, rh, "F"); }
      stripe = !stripe;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.6);
      doc.setTextColor(30, 38, 50);
      doc.text(b.position_label || "Aki", marginX + 1.5, y + 4.2);
      if (battAsset) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(6.2);
        doc.setTextColor(130, 138, 150);
        doc.text(doc.splitTextToSize(battAsset, colName - 3).slice(0, 1), marginX + 1.5, y + 7.6);
        doc.setFontSize(7.6);
      }
      const col = b.condition_status === "RUSAK" ? [211, 47, 47] : b.condition_status === "PERLU_GANTI" ? [176, 128, 0] : [8, 123, 88];
      doc.setFont("helvetica", "bold");
      doc.setTextColor(col[0], col[1], col[2]);
      doc.text(BATTERY_LABEL[b.condition_status] || b.condition_status, marginX + colName + colCond / 2, y + 4.2, { align: "center" });
      doc.setFont("helvetica", "normal");
      doc.setTextColor(80, 90, 105);
      doc.setFontSize(7.2);
      doc.text(notesLines, marginX + colName + colCond + 1.5, y + 4.2);
      y += rh;
      doc.setDrawColor(235);
      doc.line(marginX, y, marginX + contentWidth, y);
    }
    if (data.battery_readings.length === 0) {
      ensureSpace(6);
      doc.setFont("helvetica", "italic");
      doc.setFontSize(7.6);
      doc.setTextColor(150);
      doc.text("Belum ada data aki.", marginX + 1.5, y + 4);
      y += 6;
    }
    y += 5;
  }

  function drawFindings() {
    if (data.findings.length === 0) {
      ensureSpace(6);
      doc.setFont("helvetica", "italic");
      doc.setFontSize(7.6);
      doc.setTextColor(150);
      doc.text("Tidak ada temuan kerusakan.", marginX + 1.5, y + 4);
      y += 8;
      return;
    }
    let i = 1;
    for (const f of data.findings) {
      const line = `${i}. ${f.description} (${f.severity})${f.planned_repair_date ? ` · Rencana perbaikan: ${fmtDate(f.planned_repair_date)}` : ""}`;
      const lines = doc.splitTextToSize(line, contentWidth - 3) as string[];
      const extraLines: string[] = [];
      if (f.tindakan) extraLines.push(...(doc.splitTextToSize(`Tindakan: ${f.tindakan}`, contentWidth - 6) as string[]));
      if (f.linked_service_no) extraLines.push(`Terhubung Kartu Service: ${f.linked_service_no}`);
      ensureSpace(lines.length * 4.2 + extraLines.length * 3.6 + 1.5);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.8);
      doc.setTextColor(40, 48, 60);
      doc.text(lines, marginX + 1.5, y + 4);
      y += lines.length * 4.2;
      if (extraLines.length) {
        doc.setFontSize(7.2);
        doc.setTextColor(90, 98, 112);
        doc.text(extraLines, marginX + 4.5, y + 3.4);
        y += extraLines.length * 3.6;
      }
      y += 1.5;
      i += 1;
    }
    y += 4;
  }

  function drawSignatures() {
    ensureSpace(28);
    const cols = [
      ["Pengemudi", data.driver_name],
      ["Mekanik", data.mechanic_name],
      ["Surveyor", data.surveyor_name],
      ["Admin HCGA", null],
    ];
    const colW = contentWidth / cols.length;
    y += 6;
    let x = marginX;
    for (const [label, name] of cols) {
      doc.setDrawColor(180);
      doc.line(x + 4, y + 16, x + colW - 4, y + 16);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(60);
      doc.text(String(label), x + colW / 2, y + 21, { align: "center" });
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(20);
      doc.text(name || "-", x + colW / 2, y + 12, { align: "center" });
      x += colW;
    }
    y += 26;
  }

  drawDocHeader();
  drawInfoGrid();

  const bySection = new Map<string, InspectionPdfChecklistItem[]>();
  const sectionOrder: string[] = [];
  for (const item of data.checklist_items) {
    if (!bySection.has(item.section_label)) { bySection.set(item.section_label, []); sectionOrder.push(item.section_label); }
    bySection.get(item.section_label)!.push(item);
  }
  const resultsByItem = new Map(data.results.map(r => [r.item_id, r]));
  for (const label of sectionOrder) {
    drawSectionTitle(label.toUpperCase());
    drawChecklistTable(bySection.get(label)!, resultsByItem);
  }

  drawSectionTitle(`BAN & VELG (${data.tire_readings.length}/${visibleTirePositions.length} POSISI TERISI)`);
  drawTireTable();

  drawSectionTitle("AKI");
  drawBatteryTable();

  drawSectionTitle(`TEMUAN KERUSAKAN & RENCANA PERBAIKAN (${data.findings.length})`);
  drawFindings();

  drawSignatures();

  const pageCount = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(150);
    doc.text(`Dicetak dari Armada Single System · ${new Date().toLocaleString("id-ID")} · Hal ${i}/${pageCount}`, marginX, pageHeight - 8);
  }

  return doc.output("blob") as Blob;
}
