import { loadJsPDF } from "../pdfLoader";

// FR.HCGA.08.03-R - Berita Acara Pengembalian Aset
//
// CATATAN KODE DOKUMEN: "FR.HCGA.08.03" (tanpa akhiran) dikonfirmasi resmi dari
// referensi FR.HCGA.08.11 yang diunggah user (lihat employeeInventoryReceiptPdf.ts).
// Dokumen INI adalah formulir BARU (BA Pengembalian) yang belum ada di referensi
// resmi manapun -- kode "FR.HCGA.08.03-R" di bawah ini adalah PENAMAAN SEMENTARA
// yang dibuat mengikuti pola form Serah Terima (akhiran "-R" untuk "Retur/
// Pengembalian) supaya tetap terlihat satu keluarga formulir. Mohon dikonfirmasi/
// disesuaikan user dengan nomor form resmi HCGA kalau sudah ada penomoran baku
// untuk formulir pengembalian aset.
const DOC_CODE = "FR.HCGA.08.03-R";

const ITEM_TYPE_LABEL: Record<string, string> = { laptop: "Laptop", handphone: "Handphone", tas_kerja: "Tas Kerja", seragam: "Seragam", kartu_akses: "Kartu Akses", lainnya: "Lainnya" };
const CONDITION_LABEL: Record<string, string> = { baik: "Baik", cukup: "Cukup", rusak_ringan: "Rusak Ringan" };

const PERNYATAAN_PENGEMBALIAN = [
  "Aset yang tercantum di atas telah saya kembalikan kepada Perusahaan melalui HCGA dalam kondisi sebagaimana tercantum pada kolom Kondisi Saat Dikembalikan.",
  "Sejak tanggal pengembalian ini, tanggung jawab saya atas pemeliharaan, keamanan, dan penggunaan aset tersebut berakhir, dan aset kembali sepenuhnya menjadi tanggung jawab Perusahaan.",
  "Apabila di kemudian hari ditemukan kerusakan, kehilangan kelengkapan, atau ketidaksesuaian pada aset ini yang terbukti terjadi sebelum tanggal pengembalian, hal tersebut tetap dapat menjadi bahan evaluasi sesuai Peraturan Perusahaan yang berlaku.",
  "Dokumen ini merupakan bukti sah bahwa aset di atas telah diterima kembali oleh Perusahaan, dan membebaskan saya dari kewajiban pengembalian aset ini sebagaimana diatur pada Berita Acara Serah Terima terkait.",
];
const PERNYATAAN_CLOSING = "Berita Acara ini dibuat dengan penuh kesadaran dan tanpa paksaan dari pihak manapun.";

export type EmployeeInventoryReturnReceiptPdfData = {
  receipt_number: string;
  returned_at: string;
  employee_no: string;
  employee_name: string;
  position?: string | null;
  hcga_name?: string | null;
  hcga_position?: string | null;
  item_name: string;
  asset_tag: string;
  item_type: string;
  item_type_other: string | null;
  brand: string | null;
  model: string | null;
  serial_number: string | null;
  specification: string | null;
  assigned_at: string;
  condition_at_handover: string | null;
  return_condition: string;
  return_note?: string | null;
  closed_previous_receipt_number?: string | null;
  resulting_receipt_number?: string | null;
};

function fmtDate(value: string | null | undefined): string {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" });
}

function typeLabel(type: string, other: string | null): string {
  return type === "lainnya" ? other || "Lainnya" : ITEM_TYPE_LABEL[type] || type;
}

function conditionLabel(value: string | null | undefined): string {
  if (!value) return "-";
  return CONDITION_LABEL[value] || value;
}

export async function buildEmployeeInventoryReturnReceiptPdf(data: EmployeeInventoryReturnReceiptPdfData): Promise<Blob> {
  const JsPdfCtor = await loadJsPDF();
  const doc = new JsPdfCtor({ unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const footerMargin = 16;
  let y = 14;

  function drawHeader(pageLabel: string) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(120);
    doc.text("ARMADA GROUP", marginX, y);
    doc.text(DOC_CODE, pageWidth - marginX, y, { align: "right" });
    y += 5;
    doc.setDrawColor(237, 28, 36);
    doc.setLineWidth(0.8);
    doc.line(marginX, y, pageWidth - marginX, y);
    doc.setLineWidth(0.2);
    y += 7;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14.5);
    doc.setTextColor(20);
    doc.text("BERITA ACARA PENGEMBALIAN ASET", pageWidth / 2, y, { align: "center" });
    y += 1.5;
    doc.setDrawColor(20);
    doc.setLineWidth(0.3);
    const titleWidth = doc.getTextWidth("BERITA ACARA PENGEMBALIAN ASET");
    doc.line(pageWidth / 2 - titleWidth / 2, y, pageWidth / 2 + titleWidth / 2, y);
    y += 5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(140);
    doc.text(pageLabel, pageWidth / 2, y, { align: "center" });
    y += 6;
  }

  function ensureSpace(needed: number, pageLabel: string): boolean {
    if (y + needed > pageHeight - footerMargin) {
      drawFooter();
      doc.addPage();
      y = 14;
      drawHeader(pageLabel);
      return true;
    }
    return false;
  }

  function drawFooter() {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.2);
    doc.setTextColor(140);
    doc.text(
      "Dokumen ini dihasilkan otomatis oleh Armada Single System dan sah tanpa cap basah selama nomor BA di atas dapat diverifikasi di dalam sistem.",
      marginX,
      pageHeight - 11,
    );
    doc.text(`Dicetak dari Armada Single System · ${new Date().toLocaleString("id-ID")}`, marginX, pageHeight - 6);
  }

  drawHeader("Bukti Resmi Pengembalian Aset Perusahaan");

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(40);
  doc.text("No. BA Pengembalian: ", marginX, y);
  doc.setFont("helvetica", "bold");
  doc.text(data.receipt_number, marginX + doc.getTextWidth("No. BA Pengembalian: "), y);
  doc.setFont("helvetica", "normal");
  doc.text(`Tanggal Dikembalikan: ${fmtDate(data.returned_at)}`, pageWidth - marginX, y, { align: "right" });
  y += 9;

  // Section A: Data Karyawan
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(20);
  doc.text("A. DATA KARYAWAN YANG MENGEMBALIKAN", marginX, y);
  y += 4.5;
  const infoBoxH = 18;
  doc.setDrawColor(210);
  doc.rect(marginX, y, contentWidth, infoBoxH);
  const halfW = contentWidth / 2;
  doc.line(marginX + halfW, y, marginX + halfW, y + infoBoxH);
  const infoRows: [string, string][] = [
    ["Nama Karyawan", data.employee_name],
    ["No. Induk Karyawan", data.employee_no],
    ["Jabatan", data.position || "-"],
    ["Tanggal Diserahkan (Awal)", fmtDate(data.assigned_at)],
  ];
  infoRows.forEach(([label, value], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = marginX + col * halfW + 4;
    const rowY = y + 7 + row * 9;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(120);
    doc.text(label.toUpperCase(), x, rowY - 3.2);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(25);
    doc.text(String(value), x, rowY + 1.3);
  });
  y += infoBoxH + 7;

  // Section B: Detail Aset yang Dikembalikan
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(20);
  doc.text("B. DETAIL ASET YANG DIKEMBALIKAN", marginX, y);
  y += 4.5;

  const specParts: string[] = [];
  if (data.brand || data.model) specParts.push(`${data.brand || ""} ${data.model || ""}`.trim());
  if (data.serial_number) specParts.push(`SN: ${data.serial_number}`);
  if (data.specification) specParts.push(data.specification);
  const specText = specParts.join(" · ") || "-";
  const specLines = doc.splitTextToSize(specText, halfW - 8);

  const assetBoxH = 30 + specLines.length * 4;
  doc.setDrawColor(210);
  doc.rect(marginX, y, contentWidth, assetBoxH);
  doc.line(marginX + halfW, y, marginX + halfW, y + 24);
  const assetRows: [string, string][] = [
    ["Nama Barang", data.item_name],
    ["Nomor Aset", data.asset_tag || "-"],
    ["Kategori", typeLabel(data.item_type, data.item_type_other)],
    ["Kondisi Saat Diserahkan", conditionLabel(data.condition_at_handover)],
  ];
  assetRows.forEach(([label, value], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = marginX + col * halfW + 4;
    const rowY = y + 7 + row * 9;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(120);
    doc.text(label.toUpperCase(), x, rowY - 3.2);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(25);
    doc.text(String(value), x, rowY + 1.3);
  });
  let assetY = y + 24 + 5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(120);
  doc.text("KONDISI SAAT DIKEMBALIKAN", marginX + 4, assetY);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(190, 60, 20);
  doc.text(conditionLabel(data.return_condition), marginX + 4, assetY + 4.6);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(120);
  doc.text("SPESIFIKASI", marginX + halfW + 4, assetY);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(40);
  doc.text(specLines, marginX + halfW + 4, assetY + 4.6);
  y += assetBoxH + 6;

  if (data.return_note) {
    const noteLines = doc.splitTextToSize(`Catatan pengembalian: ${data.return_note}`, contentWidth - 8);
    ensureSpace(noteLines.length * 4.2 + 4, "Bukti Resmi Pengembalian Aset Perusahaan (lanjutan)");
    doc.setFont("helvetica", "italic");
    doc.setFontSize(8.3);
    doc.setTextColor(80);
    doc.text(noteLines, marginX, y);
    y += noteLines.length * 4.2 + 4;
  }

  // Section C: Status BA Serah Terima terkait
  ensureSpace(20, "Bukti Resmi Pengembalian Aset Perusahaan (lanjutan)");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(20);
  doc.text("C. STATUS BERITA ACARA SERAH TERIMA TERKAIT", marginX, y);
  y += 5;
  doc.setFillColor(240, 247, 255);
  doc.setDrawColor(180, 205, 230);
  const statusLines: string[] = [];
  if (data.closed_previous_receipt_number) {
    statusLines.push(
      data.resulting_receipt_number
        ? `BA Serah Terima No. ${data.closed_previous_receipt_number} diperbarui menjadi BA No. ${data.resulting_receipt_number} (hanya memuat aset yang masih dipegang karyawan ini).`
        : `Seluruh aset pada BA Serah Terima No. ${data.closed_previous_receipt_number} telah dikembalikan. BA tersebut dinyatakan SELESAI per tanggal ${fmtDate(data.returned_at)}.`,
    );
  } else {
    statusLines.push("Tidak ada BA Serah Terima aktif yang tertaut pada aset ini sebelum pengembalian.");
  }
  const statusTextLines = doc.splitTextToSize(statusLines[0], contentWidth - 8);
  const statusBoxH = statusTextLines.length * 4.3 + 6;
  doc.rect(marginX, y, contentWidth, statusBoxH, "FD");
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.3);
  doc.setTextColor(30, 60, 100);
  doc.text(statusTextLines, marginX + 4, y + 5.2);
  y += statusBoxH + 8;

  // Section D: Pernyataan
  ensureSpace(30, "Bukti Resmi Pengembalian Aset Perusahaan (lanjutan)");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(20);
  doc.text("D. PERNYATAAN PENGEMBALIAN", marginX, y);
  y += 6;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.6);
  doc.setTextColor(35);
  doc.text("Karyawan yang bertanda tangan di bawah ini menyatakan bahwa:", marginX, y);
  y += 5.5;

  PERNYATAAN_PENGEMBALIAN.forEach((point, idx) => {
    const numberLabel = `${idx + 1}.`;
    const textLines = doc.splitTextToSize(point, contentWidth - 8);
    ensureSpace(textLines.length * 4.3 + 2, "Bukti Resmi Pengembalian Aset Perusahaan (lanjutan)");
    doc.text(numberLabel, marginX, y);
    doc.text(textLines, marginX + 6, y);
    y += textLines.length * 4.3 + 2;
  });

  y += 1;
  const closingLines = doc.splitTextToSize(PERNYATAAN_CLOSING, contentWidth - 8);
  ensureSpace(closingLines.length * 4.3 + 6, "Bukti Resmi Pengembalian Aset Perusahaan (lanjutan)");
  doc.setFont("helvetica", "italic");
  doc.text(closingLines, marginX, y);
  y += closingLines.length * 4.3 + 8;

  // Section E: Pengesahan -- peran DIBALIK dari BA Serah Terima: karyawan
  // menyerahkan (mengembalikan), HCGA menerima.
  ensureSpace(46, "Bukti Resmi Pengembalian Aset Perusahaan (lanjutan)");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(20);
  doc.text("E. PENGESAHAN", marginX, y);
  y += 5;

  const sigColW = contentWidth / 2;
  const sigBoxH = 38;
  doc.setDrawColor(210);
  doc.rect(marginX, y, contentWidth, sigBoxH);
  doc.line(marginX + sigColW, y, marginX + sigColW, y + sigBoxH);
  const sigLabels = ["Diserahkan oleh (Karyawan)", "Diterima oleh (HCGA)"];
  const sigNames = [data.employee_name || null, data.hcga_name || null];
  const sigPositions = [data.position || null, data.hcga_position || null];
  sigLabels.forEach((label, i) => {
    const x = marginX + sigColW * i;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(120);
    doc.text(label, x + 4, y + 6);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(150);
    doc.text("Nama", x + 4, y + 14);
    doc.line(x + 16, y + 14.5, x + sigColW - 4, y + 14.5);
    if (sigNames[i]) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(30);
      doc.text(sigNames[i] as string, x + 19, y + 13.6);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(150);
    }
    doc.text("Jabatan", x + 4, y + 21);
    doc.line(x + 18, y + 21.5, x + sigColW - 4, y + 21.5);
    if (sigPositions[i]) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.8);
      doc.setTextColor(60);
      doc.text(sigPositions[i] as string, x + 21, y + 20.6);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(150);
    }
    doc.text("Tanda Tangan", x + 4, y + 31);
    doc.text("Tanggal", x + 4, y + sigBoxH - 3);
    doc.line(x + 17, y + sigBoxH - 3.5, x + sigColW - 4, y + sigBoxH - 3.5);
  });
  y += sigBoxH + 4;

  drawFooter();

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.2);
    doc.setTextColor(140);
    doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - marginX, pageHeight - 6, { align: "right" });
  }

  return doc.output("blob") as Blob;
}
