import { loadJsPDF } from "../pdfLoader";

// FR.HCGA.10.01 - Bukti Pemakaian Kendaraan Kantor (per transaksi)
// FR.HCGA.10.02 - Rekap Bulanan Pemakaian Kendaraan Kantor
//
// CATATAN: Nomor dokumen "FR.HCGA.10.xx" di bawah ini adalah placeholder yang
// mengikuti pola penomoran formulir HCGA yang sudah ada (mis. FR.HCGA.09.07).
// Nomor resmi sesuai SOP fisik belum diberikan — HCGA perlu mengonfirmasi dan
// menggantinya (cukup ubah konstanta DOC_CODE_USAGE / DOC_CODE_RECAP di bawah)
// begitu nomor resmi tersedia.
const DOC_CODE_USAGE = "FR.HCGA.10.01";
const DOC_CODE_RECAP = "FR.HCGA.10.02";

export type UsagePdfChecklistItem = { key: string; label: string; status: "baik" | "catatan"; note: string; photoUrls: string[] };
export type UsagePdfBodySide = { side: string; label: string; condition: "baik" | "temuan"; note: string; photoUrl: string | null };

export type UsagePdfData = {
  plate_number: string;
  brand_model: string | null;
  color: string | null;
  employee_name: string;
  employee_no: string;
  purpose: string;
  status: "dipakai" | "selesai";
  started_at: string;
  ended_at: string | null;
  km_start: number;
  km_end: number | null;
  fuel_start: number;
  fuel_end: number | null;
  tire_psi_start: Record<string, number>;
  tire_psi_end: Record<string, number> | null;
  checklist_start: UsagePdfChecklistItem[];
  checklist_end: UsagePdfChecklistItem[];
  body_photos_start?: UsagePdfBodySide[];
  body_photos_end?: UsagePdfBodySide[];
  fuel_purchased?: boolean;
  fuel_purchase_amount?: number | null;
  fuel_purchase_photo_url?: string | null;
};

const TIRE_LABEL: Record<string, string> = {
  depan_kiri: "Depan kiri",
  depan_kanan: "Depan kanan",
  belakang_kiri: "Belakang kiri",
  belakang_kanan: "Belakang kanan",
};

function fmtDateTime(value?: string | null): string {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("id-ID", { day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
function fuelLabel(value: number | null | undefined): string {
  if (value == null) return "-";
  return `${value}/5`;
}

async function urlToDataUrl(url: string): Promise<{ dataUrl: string; format: "JPEG" | "PNG" } | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const format: "JPEG" | "PNG" = blob.type.includes("png") ? "PNG" : "JPEG";
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("read error"));
      reader.readAsDataURL(blob);
    });
    return { dataUrl, format };
  } catch {
    return null;
  }
}

function drawDocHeader(doc: any, marginX: number, pageWidth: number, y: number, subtitle: string): number {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(120);
  doc.text("ARMADA GROUP", marginX, y);
  doc.text(DOC_CODE_USAGE, pageWidth - marginX, y, { align: "right" });
  y += 5;
  doc.setDrawColor(237, 28, 36);
  doc.setLineWidth(0.8);
  doc.line(marginX, y, pageWidth - marginX, y);
  doc.setLineWidth(0.2);
  y += 7;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14.5);
  doc.setTextColor(20);
  doc.text("BUKTI PEMAKAIAN KENDARAAN KANTOR", marginX, y);
  y += 5.5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(90);
  doc.text(subtitle, marginX, y);
  y += 7;
  return y;
}

function drawFooters(doc: any, marginX: number, pageWidth: number, pageHeight: number) {
  const pageCount = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(160);
    doc.text(`Dicetak dari Armada Single System · ${new Date().toLocaleString("id-ID")} · Hal ${i}/${pageCount}`, marginX, pageHeight - 8);
  }
}

async function drawUsageReportInto(doc: any, data: UsagePdfData): Promise<void> {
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

  y = drawDocHeader(doc, marginX, pageWidth, y, `${data.plate_number} · ${data.brand_model || "-"} · ${data.status === "dipakai" ? "Sedang dipakai" : "Selesai"}`);

  // Info grid
  const rows: [string, string][][] = [
    [["No. Plat", data.plate_number], ["Kendaraan", `${data.brand_model || "-"}${data.color ? ` · ${data.color}` : ""}`], ["Karyawan", `${data.employee_name} (${data.employee_no})`]],
    [["Keperluan", data.purpose], ["Mulai", fmtDateTime(data.started_at)], ["Selesai", data.ended_at ? fmtDateTime(data.ended_at) : "-"]],
    [["KM awal", `${data.km_start.toLocaleString("id-ID")} km`], ["KM akhir", data.km_end != null ? `${data.km_end.toLocaleString("id-ID")} km` : "-"], ["Total KM terpakai", data.km_end != null ? `${(data.km_end - data.km_start).toLocaleString("id-ID")} km` : "-"]],
    [["BBM awal", fuelLabel(data.fuel_start)], ["BBM akhir", fuelLabel(data.fuel_end)], ["", ""]],
  ];
  const colW = contentWidth / 3;
  ensureSpace(rows.length * 13 + 4);
  doc.setFillColor(248, 250, 252);
  doc.rect(marginX, y, contentWidth, rows.length * 13, "F");
  for (const row of rows) {
    let x = marginX;
    for (const [label, value] of row) {
      if (label) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.2);
        doc.setTextColor(130);
        doc.text(label.toUpperCase(), x + 3, y + 5);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9.5);
        doc.setTextColor(25);
        const lines = doc.splitTextToSize(value || "-", colW - 6) as string[];
        doc.text(lines.slice(0, 1), x + 3, y + 10);
      }
      x += colW;
    }
    y += 13;
  }
  y += 4;

  // Body photos comparison (4 sisi: depan/belakang/kiri/kanan)
  const bodyStart = data.body_photos_start || [];
  const bodyEnd = data.body_photos_end || [];
  if (bodyStart.length || bodyEnd.length) {
    ensureSpace(10);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(20);
    doc.text("Foto kondisi body (4 sisi)", marginX, y);
    y += 6;

    const bodyByLabel: Record<string, { label: string; start?: UsagePdfBodySide; end?: UsagePdfBodySide }> = {};
    for (const it of bodyStart) bodyByLabel[it.side] = { label: it.label, start: it };
    for (const it of bodyEnd) { bodyByLabel[it.side] = bodyByLabel[it.side] || { label: it.label }; bodyByLabel[it.side].end = it; }

    for (const key of Object.keys(bodyByLabel)) {
      const row = bodyByLabel[key];
      ensureSpace(14);
      doc.setFillColor(248, 250, 252);
      doc.rect(marginX, y, contentWidth, 8, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(25);
      doc.text(row.label, marginX + 3, y + 5.5);
      const startOk = !row.start || row.start.condition === "baik";
      const endOk = !row.end || row.end.condition === "baik";
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(startOk ? 8 : 179, startOk ? 123 : 38, startOk ? 88 : 30);
      doc.text(`Awal: ${row.start ? (startOk ? "Baik" : "Ada temuan") : "-"}`, marginX + contentWidth * 0.55, y + 5.5);
      doc.setTextColor(endOk ? 8 : 179, endOk ? 123 : 38, endOk ? 88 : 30);
      doc.text(`Akhir: ${row.end ? (endOk ? "Baik" : "Ada temuan") : "-"}`, marginX + contentWidth * 0.78, y + 5.5);
      y += 8;

      for (const [phase, item] of [["Awal", row.start], ["Akhir", row.end]] as const) {
        if (!item) continue;
        if (item.condition === "temuan") {
          ensureSpace(10);
          doc.setFont("helvetica", "italic");
          doc.setFontSize(8);
          doc.setTextColor(90);
          const noteLines = doc.splitTextToSize(`Catatan ${phase}: ${item.note || "-"}`, contentWidth - 6) as string[];
          doc.text(noteLines, marginX + 3, y + 4);
          y += noteLines.length * 4 + 2;
        }
        if (item.photoUrl) {
          const thumbW = 38;
          const thumbH = 26;
          ensureSpace(thumbH + 4);
          const img = await urlToDataUrl(item.photoUrl);
          if (img) {
            try {
              doc.addImage(img.dataUrl, img.format, marginX + 3, y, thumbW, thumbH);
              doc.setDrawColor(210);
              doc.rect(marginX + 3, y, thumbW, thumbH);
            } catch {
              doc.setDrawColor(210);
              doc.rect(marginX + 3, y, thumbW, thumbH);
            }
          } else {
            doc.setDrawColor(210);
            doc.rect(marginX + 3, y, thumbW, thumbH);
            doc.setFontSize(7);
            doc.text("Foto tidak dapat dimuat", marginX + 5, y + thumbH / 2);
          }
          y += thumbH + 5;
        }
      }
      y += 2;
    }
    y += 2;
  }

  // Tire PSI comparison
  ensureSpace(10 + 4 * 7);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(20);
  doc.text("Tekanan angin ban (PSI)", marginX, y);
  y += 6;
  const tireCols = [{ label: "Posisi", w: contentWidth * 0.5 }, { label: "Awal", w: contentWidth * 0.25 }, { label: "Akhir", w: contentWidth * 0.25 }];
  doc.setFillColor(19, 43, 71);
  doc.rect(marginX, y, contentWidth, 7, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(255, 255, 255);
  let tx = marginX;
  for (const c of tireCols) {
    doc.text(c.label, tx + (c.label === "Posisi" ? 3 : c.w / 2), y + 4.8, { align: c.label === "Posisi" ? "left" : "center" });
    tx += c.w;
  }
  y += 7;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  let stripe = false;
  for (const posKey of Object.keys(TIRE_LABEL)) {
    if (stripe) { doc.setFillColor(246, 247, 249); doc.rect(marginX, y, contentWidth, 6.5, "F"); }
    stripe = !stripe;
    doc.setTextColor(30, 38, 50);
    doc.text(TIRE_LABEL[posKey], marginX + 3, y + 4.5);
    doc.text(data.tire_psi_start?.[posKey] != null ? `${data.tire_psi_start[posKey]} PSI` : "-", marginX + tireCols[0].w + tireCols[1].w / 2, y + 4.5, { align: "center" });
    doc.text(data.tire_psi_end?.[posKey] != null ? `${data.tire_psi_end[posKey]} PSI` : "-", marginX + tireCols[0].w + tireCols[1].w + tireCols[2].w / 2, y + 4.5, { align: "center" });
    y += 6.5;
  }
  y += 6;

  // Checklist comparison
  ensureSpace(10);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(20);
  doc.text("Checklist kondisi kendaraan", marginX, y);
  y += 6;

  const byKey: Record<string, { label: string; start?: UsagePdfChecklistItem; end?: UsagePdfChecklistItem }> = {};
  for (const it of data.checklist_start) byKey[it.key] = { label: it.label, start: it };
  for (const it of data.checklist_end) { byKey[it.key] = byKey[it.key] || { label: it.label }; byKey[it.key].end = it; }

  for (const key of Object.keys(byKey)) {
    const row = byKey[key];
    ensureSpace(14);
    doc.setFillColor(248, 250, 252);
    doc.rect(marginX, y, contentWidth, 8, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(25);
    doc.text(row.label, marginX + 3, y + 5.5);
    const startOk = !row.start || row.start.status === "baik";
    const endOk = !row.end || row.end.status === "baik";
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(startOk ? 8 : 179, startOk ? 123 : 38, startOk ? 88 : 30);
    doc.text(`Awal: ${row.start ? (startOk ? "Baik" : "Ada catatan") : "-"}`, marginX + contentWidth * 0.55, y + 5.5);
    doc.setTextColor(endOk ? 8 : 179, endOk ? 123 : 38, endOk ? 88 : 30);
    doc.text(`Akhir: ${row.end ? (endOk ? "Baik" : "Ada catatan") : "-"}`, marginX + contentWidth * 0.78, y + 5.5);
    y += 8;

    for (const [phase, item] of [["Awal", row.start], ["Akhir", row.end]] as const) {
      if (!item || item.status !== "catatan") continue;
      ensureSpace(10);
      doc.setFont("helvetica", "italic");
      doc.setFontSize(8);
      doc.setTextColor(90);
      const noteLines = doc.splitTextToSize(`Catatan ${phase}: ${item.note || "-"}`, contentWidth - 6) as string[];
      doc.text(noteLines, marginX + 3, y + 4);
      y += noteLines.length * 4 + 2;

      if (item.photoUrls.length) {
        const thumbW = 38;
        const thumbH = 26;
        let px = marginX + 3;
        for (const photo of item.photoUrls.slice(0, 4)) {
          ensureSpace(thumbH + 4);
          const img = await urlToDataUrl(photo);
          if (img) {
            try {
              doc.addImage(img.dataUrl, img.format, px, y, thumbW, thumbH);
              doc.setDrawColor(210);
              doc.rect(px, y, thumbW, thumbH);
            } catch {
              doc.setDrawColor(210);
              doc.rect(px, y, thumbW, thumbH);
              doc.setFontSize(7);
              doc.text("Foto tidak dapat ditampilkan", px + 2, y + thumbH / 2);
            }
          } else {
            doc.setDrawColor(210);
            doc.rect(px, y, thumbW, thumbH);
            doc.setFontSize(7);
            doc.text("Foto tidak dapat dimuat", px + 2, y + thumbH / 2);
          }
          px += thumbW + 4;
          if (px + thumbW > marginX + contentWidth) break;
        }
        y += thumbH + 5;
      }
    }
    y += 2;
  }

  // Pembelian BBM
  if (data.fuel_purchased) {
    ensureSpace(18);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(20);
    doc.text("Pembelian BBM", marginX, y);
    y += 6;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(30, 38, 50);
    const amountText = data.fuel_purchase_amount != null ? `Rp ${Number(data.fuel_purchase_amount).toLocaleString("id-ID")}` : "-";
    doc.text(`Ada pembelian bahan bakar selama pemakaian · Nominal: ${amountText}`, marginX, y);
    y += 6;
    if (data.fuel_purchase_photo_url) {
      const thumbW = 46;
      const thumbH = 32;
      ensureSpace(thumbH + 4);
      const img = await urlToDataUrl(data.fuel_purchase_photo_url);
      if (img) {
        try {
          doc.addImage(img.dataUrl, img.format, marginX, y, thumbW, thumbH);
          doc.setDrawColor(210);
          doc.rect(marginX, y, thumbW, thumbH);
        } catch {
          doc.setDrawColor(210);
          doc.rect(marginX, y, thumbW, thumbH);
        }
      } else {
        doc.setDrawColor(210);
        doc.rect(marginX, y, thumbW, thumbH);
        doc.setFontSize(7);
        doc.text("Bukti tidak dapat dimuat", marginX + 2, y + thumbH / 2);
      }
      y += thumbH + 5;
    }
    y += 2;
  }

  // Signatures
  ensureSpace(42);
  y += 6;
  const sigW = contentWidth / 2 - 6;
  doc.setFont("helvetica", "italic");
  doc.setFontSize(8);
  doc.setTextColor(120);
  const sigNoteLines = doc.splitTextToSize(
    "Formulir ini tidak memerlukan tanda tangan basah. Terbitnya laporan ini menjadi bukti bahwa pemakai kendaraan dan pihak HCGA telah mengetahui dan menyetujui data yang tercantum di atas.",
    contentWidth
  );
  doc.text(sigNoteLines, marginX, y);
  y += sigNoteLines.length * 3.6 + 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(30);
  doc.text("Pemakai kendaraan,", marginX, y);
  doc.text("Mengetahui, HCGA", marginX + sigW + 12, y);
  y += 22;
  doc.setDrawColor(90);
  doc.line(marginX, y, marginX + sigW, y);
  doc.line(marginX + sigW + 12, y, marginX + sigW + 12 + sigW, y);
  y += 5;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.text(`${data.employee_name} (${data.employee_no})`, marginX, y);
  doc.text("Supervisor HCGA", marginX + sigW + 12, y);
}

export async function buildOfficeVehicleUsagePdf(data: UsagePdfData): Promise<Blob> {
  const JsPdfCtor = await loadJsPDF();
  const doc = new JsPdfCtor({ unit: "mm", format: "a4" });
  await drawUsageReportInto(doc, data);
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  drawFooters(doc, 14, pageWidth, pageHeight);
  return doc.output("blob") as Blob;
}

// Gabungan seluruh Bukti Pemakaian dalam 1 periode menjadi 1 file PDF, berurutan dari
// pemakai pertama hingga terakhir pada bulan tersebut (dengan halaman sampul ringkas).
export async function buildOfficeVehicleUsageBatchPdf(dataList: UsagePdfData[], periodLabel: string): Promise<Blob> {
  const JsPdfCtor = await loadJsPDF();
  const doc = new JsPdfCtor({ unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  let y = 16;

  // Halaman sampul: daftar urutan pemakai pertama s.d. terakhir pada periode ini.
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(120);
  doc.text("ARMADA GROUP", marginX, y);
  doc.text(DOC_CODE_USAGE, pageWidth - marginX, y, { align: "right" });
  y += 5;
  doc.setDrawColor(237, 28, 36);
  doc.setLineWidth(0.8);
  doc.line(marginX, y, pageWidth - marginX, y);
  doc.setLineWidth(0.2);
  y += 7;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14.5);
  doc.setTextColor(20);
  doc.text("DETAIL SEMUA PEMAKAIAN KENDARAAN KANTOR", marginX, y);
  y += 5.5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(90);
  doc.text(`Periode: ${periodLabel} · ${dataList.length} pemakaian, diurutkan dari pemakai pertama ke terakhir`, marginX, y);
  y += 9;

  doc.setFillColor(19, 43, 71);
  doc.rect(marginX, y, contentWidth, 7, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(255, 255, 255);
  doc.text("No", marginX + 3, y + 4.8);
  doc.text("Karyawan", marginX + 16, y + 4.8);
  doc.text("Kendaraan", marginX + contentWidth * 0.5, y + 4.8);
  doc.text("Mulai", marginX + contentWidth * 0.75, y + 4.8);
  y += 7;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  let stripe = false;
  dataList.forEach((d, idx) => {
    if (y > pageHeight - 18) { doc.addPage(); y = 16; }
    if (stripe) { doc.setFillColor(246, 247, 249); doc.rect(marginX, y, contentWidth, 6.5, "F"); }
    stripe = !stripe;
    doc.setTextColor(30, 38, 50);
    doc.text(String(idx + 1), marginX + 3, y + 4.5);
    doc.text(`${d.employee_name} (${d.employee_no})`, marginX + 16, y + 4.5);
    doc.text(`${d.plate_number}`, marginX + contentWidth * 0.5, y + 4.5);
    doc.text(fmtDateTime(d.started_at), marginX + contentWidth * 0.75, y + 4.5);
    y += 6.5;
  });

  for (const data of dataList) {
    doc.addPage();
    await drawUsageReportInto(doc, data);
  }

  drawFooters(doc, marginX, pageWidth, pageHeight);
  return doc.output("blob") as Blob;
}

export type RecapPdfRow = { plate_number: string; brand_model: string | null; total_pemakaian: number; total_km: number; pemakai: string[] };

export async function buildOfficeVehicleMonthlyRecapPdf(rows: RecapPdfRow[], periodLabel: string): Promise<Blob> {
  const JsPdfCtor = await loadJsPDF();
  const doc = new JsPdfCtor({ unit: "mm", format: "a4", orientation: "landscape" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 10;
  let y = 14;

  const cols = [
    { key: "no", label: "No", w: 10, align: "center" as const },
    { key: "plate", label: "Plat Nomor", w: 30, align: "left" as const },
    { key: "model", label: "Model", w: 40, align: "left" as const },
    { key: "total", label: "Total Pemakaian", w: 32, align: "center" as const },
    { key: "km", label: "Total KM", w: 32, align: "center" as const },
    { key: "pemakai", label: "Pemakai", w: 130, align: "left" as const },
  ];
  const tableWidth = cols.reduce((s, c) => s + c.w, 0);

  function drawDocHeader() {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(120);
    doc.text("ARMADA GROUP", marginX, y);
    doc.text(DOC_CODE_RECAP, pageWidth - marginX, y, { align: "right" });
    y += 5;
    doc.setDrawColor(237, 28, 36);
    doc.setLineWidth(0.8);
    doc.line(marginX, y, pageWidth - marginX, y);
    doc.setLineWidth(0.2);
    y += 7;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.setTextColor(20);
    doc.text("REKAP BULANAN PEMAKAIAN KENDARAAN KANTOR", marginX, y);
    y += 5.5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(90);
    doc.text(`Periode: ${periodLabel} · Dicetak ${new Date().toLocaleString("id-ID")} · ${rows.length} kendaraan`, marginX, y);
    y += 7;
  }

  function drawTableHeader() {
    doc.setFillColor(19, 43, 71);
    doc.rect(marginX, y, tableWidth, 8, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);
    let x = marginX;
    for (const c of cols) {
      doc.text(c.label, x + (c.align === "center" ? c.w / 2 : 2), y + 5.2, { align: c.align === "center" ? "center" : "left" });
      x += c.w;
    }
    y += 8;
  }

  drawDocHeader();
  drawTableHeader();

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  let stripe = false;
  let no = 1;
  let grandTotalPemakaian = 0;
  let grandTotalKm = 0;
  for (const r of rows) {
    const pemakaiText = r.pemakai.length ? r.pemakai.join(", ") : "-";
    const pemakaiLines = doc.splitTextToSize(pemakaiText, cols[5].w - 4) as string[];
    const rowH = Math.max(7, pemakaiLines.length * 4 + 3);
    if (y + rowH > pageHeight - 18) {
      doc.addPage();
      y = 14;
      drawDocHeader();
      drawTableHeader();
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      stripe = false;
    }
    if (stripe) { doc.setFillColor(246, 247, 249); doc.rect(marginX, y, tableWidth, rowH, "F"); }
    stripe = !stripe;
    doc.setTextColor(30, 38, 50);
    let x = marginX;
    doc.text(String(no), x + cols[0].w / 2, y + 5, { align: "center" }); x += cols[0].w;
    doc.text(r.plate_number, x + 2, y + 5); x += cols[1].w;
    doc.text(r.brand_model || "-", x + 2, y + 5); x += cols[2].w;
    doc.text(String(r.total_pemakaian), x + cols[3].w / 2, y + 5, { align: "center" }); x += cols[3].w;
    doc.text(r.total_km.toLocaleString("id-ID"), x + cols[4].w / 2, y + 5, { align: "center" }); x += cols[4].w;
    doc.text(pemakaiLines, x + 2, y + 5);
    y += rowH;
    doc.setDrawColor(230);
    doc.line(marginX, y, marginX + tableWidth, y);
    no += 1;
    grandTotalPemakaian += r.total_pemakaian;
    grandTotalKm += r.total_km;
  }

  if (y + 8 > pageHeight - 18) { doc.addPage(); y = 14; drawDocHeader(); drawTableHeader(); }
  doc.setFillColor(238, 241, 245);
  doc.rect(marginX, y, tableWidth, 8, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(20);
  doc.text("TOTAL", marginX + cols[0].w + cols[1].w + cols[2].w - 4, y + 5.2, { align: "right" });
  doc.text(String(grandTotalPemakaian), marginX + cols[0].w + cols[1].w + cols[2].w + cols[3].w / 2, y + 5.2, { align: "center" });
  doc.text(grandTotalKm.toLocaleString("id-ID"), marginX + cols[0].w + cols[1].w + cols[2].w + cols[3].w + cols[4].w / 2, y + 5.2, { align: "center" });
  y += 8;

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
