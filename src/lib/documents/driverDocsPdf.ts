import { loadJsPDF } from "../pdfLoader";

// ===== Generator PDF untuk 4 dokumen serah-terima & kemitraan supir =====
// FR.HCGA.09.07 - Form Serah Terima Unit Kendaraan
// FR.HCGA.09.09 - Surat Pernyataan Mitra Kerja Pengemudi Truk
// FR.HCGA.09.10 - Data Mitra Kerja Pengemudi Truk
// FR.HCGA.09.11 - Surat Pernyataan Penanggung Jawab Mitra Kerja Pengemudi
//
// Field yang datanya sudah ada di sistem otomatis terisi. Field yang datanya
// belum ada di sistem dibiarkan sebagai garis kosong (untuk diisi tangan atau
// dilengkapi dulu di form Ubah Data Supir lalu dicetak ulang).

export type DriverDocDriver = {
  full_name: string;
  nickname?: string | null;
  birth_place?: string | null;
  birth_date?: string | null;
  domicile_address?: string | null;
  phone_primary?: string | null;
  phone_secondary?: string | null;
  nik?: string | null;
  sim_b2_number?: string | null;
  sim_b2_expiry?: string | null;
  education_level?: string | null;
  driving_experience?: string | null;
  previous_work_history?: string | null;
  training_certification?: string | null;
  health_notes?: string | null;
  reference_name?: string | null;
  reference_phone?: string | null;
  doc_photo?: boolean | null;
  doc_ktp?: boolean | null;
  doc_sim?: boolean | null;
  doc_kk?: boolean | null;
  doc_guarantor_statement?: boolean | null;
  doc_guarantor_ktp?: boolean | null;
  doc_certification?: boolean | null;
};

export type DriverDocGuarantor = {
  full_name?: string | null;
  birth_place?: string | null;
  birth_date?: string | null;
  nik?: string | null;
  address?: string | null;
  phone?: string | null;
  relationship?: "ORANG_TUA" | "SAUDARA_KANDUNG" | "ISTRI" | "LAINNYA" | null;
} | null;

export type DriverDocUnit = { plate_number: string; unit_type?: string | null; assigned_start?: string | null } | null;

const RELATIONSHIP_LABEL: Record<string, string> = {
  ORANG_TUA: "Orang Tua",
  SAUDARA_KANDUNG: "Saudara Kandung",
  ISTRI: "Istri",
  LAINNYA: "Lainnya",
};

function fmtDate(value?: string | null): string {
  if (!value) return "";
  const d = new Date(`${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" });
}

function birthPlaceDate(place?: string | null, date?: string | null): string {
  const p = (place || "").trim();
  const d = fmtDate(date);
  if (p && d) return `${p}, ${d}`;
  return p || d || "";
}

function ageFromBirthDate(value?: string | null): string {
  if (!value) return "";
  const d = new Date(`${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const monthDiff = now.getMonth() - d.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < d.getDate())) age--;
  return `${age} tahun`;
}

async function newDoc() {
  const JsPdfCtor = await loadJsPDF();
  return new JsPdfCtor({ unit: "mm", format: "a4" });
}

function drawHeader(doc: any, marginX: number, pageWidth: number, code: string, title: string, subtitle?: string) {
  let y = 16;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(120);
  doc.text("ARMADA GROUP", marginX, y);
  doc.text(code, pageWidth - marginX, y, { align: "right" });
  y += 6;
  doc.setDrawColor(220);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 8;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13.5);
  doc.setTextColor(20);
  const titleLines = doc.splitTextToSize(title, pageWidth - marginX * 2) as string[];
  doc.text(titleLines, pageWidth / 2, y, { align: "center" });
  y += titleLines.length * 5.5 + 1;
  if (subtitle) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(100);
    const subLines = doc.splitTextToSize(subtitle, pageWidth - marginX * 2) as string[];
    doc.text(subLines, pageWidth / 2, y, { align: "center" });
    y += subLines.length * 4.5;
  }
  y += 4;
  return y;
}

function drawFooters(doc: any, marginX: number, pageWidth: number, pageHeight: number) {
  const pageCount = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(160);
    doc.text(
      `Dicetak dari Armada Single System · ${new Date().toLocaleString("id-ID")} · Hal ${i}/${pageCount}`,
      marginX,
      pageHeight - 8,
    );
  }
}

// Baris "Label :" + garis isian; nilai (kalau ada) dicetak menempel di atas garis.
// Nilai panjang (mis. alamat lengkap) dibungkus otomatis ke beberapa baris bergaris
// supaya tidak keluar dari tepi halaman.
function labeledLine(doc: any, x: number, y: number, width: number, label: string, value?: string | null): number {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(50);
  doc.text(`${label} :`, x, y);
  y += 5.5;

  const trimmed = value && String(value).trim() ? String(value).trim() : "";
  let valueLines: string[] = [];
  if (trimmed) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    valueLines = doc.splitTextToSize(trimmed, width - 3) as string[];
  }
  const lineCount = Math.max(valueLines.length, 1);

  doc.setDrawColor(130);
  for (let i = 0; i < lineCount; i++) {
    doc.line(x, y, x + width, y);
    if (valueLines[i]) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(15);
      doc.text(valueLines[i], x + 1.5, y - 1.4);
    }
    y += 6.5;
  }
  return y;
}

function checkboxLine(doc: any, x: number, y: number, width: number, label: string, checked = false): number {
  doc.setDrawColor(70);
  doc.setLineWidth(0.35);
  doc.rect(x, y - 3.1, 3.4, 3.4);
  if (checked) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text("X", x + 0.6, y - 0.4);
  }
  doc.setLineWidth(0.2);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.3);
  doc.setTextColor(30);
  const lines = doc.splitTextToSize(label, width - 7) as string[];
  doc.text(lines, x + 6, y);
  return y + lines.length * 4.4 + 2.5;
}

function numberedParagraph(doc: any, x: number, y: number, width: number, no: number, text: string): number {
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.3);
  doc.setTextColor(25);
  const prefix = `${no}. `;
  const prefixWidth = doc.getTextWidth(prefix);
  const lines = doc.splitTextToSize(text, width - prefixWidth) as string[];
  doc.text(prefix, x, y);
  doc.text(lines, x + prefixWidth, y);
  return y + lines.length * 4.6 + 2.4;
}

function signatureBlock(
  doc: any,
  marginX: number,
  pageWidth: number,
  y: number,
  left: { top?: string; caption: string; role?: string; name?: string; materai?: boolean },
  right: { top?: string; caption: string; role?: string; name?: string; materai?: boolean },
): number {
  const colWidth = (pageWidth - marginX * 2 - 10) / 2;
  const xL = marginX;
  const xR = marginX + colWidth + 10;
  let yy = y;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(25);
  if (left.top) doc.text(left.top, xL, yy);
  if (right.top) doc.text(right.top, xR, yy);
  yy += 5.5;
  doc.setFont("helvetica", "normal");
  doc.text(left.caption, xL, yy);
  doc.text(right.caption, xR, yy);
  yy += 4.6;
  if (left.role) {
    doc.setFont("helvetica", "italic");
    doc.text(left.role, xL, yy);
  }
  if (right.role) {
    doc.setFont("helvetica", "italic");
    doc.text(right.role, xR, yy);
  }
  yy += 5;
  if (left.materai) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(8.3);
    doc.setTextColor(90);
    doc.text("(Materai Rp10.000)", xL, yy);
  }
  if (right.materai) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(8.3);
    doc.setTextColor(90);
    doc.text("(Materai Rp10.000)", xR, yy);
  }
  yy += 16; // ruang tanda tangan basah
  doc.setDrawColor(90);
  doc.line(xL, yy, xL + 55, yy);
  doc.line(xR, yy, xR + 55, yy);
  yy += 4.5;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(15);
  doc.text(`( ${left.name && left.name.trim() ? left.name : "......................................"} )`, xL, yy);
  doc.text(`( ${right.name && right.name.trim() ? right.name : "......................................"} )`, xR, yy);
  return yy + 6;
}

// ===== FR.HCGA.09.07 — Form Serah Terima Unit Kendaraan =====
export async function buildDriverHandoverPdf(input: { driver: DriverDocDriver; currentUnit: DriverDocUnit }): Promise<Blob> {
  const doc = await newDoc();
  const marginX = 18;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const width = pageWidth - marginX * 2;

  let y = drawHeader(doc, marginX, pageWidth, "FR.HCGA.09.07", "FORM SERAH TERIMA UNIT KENDARAAN", "Digunakan untuk mencatat penempatan unit kendaraan kepada supir yang ditetapkan.");
  y += 2;

  const rows: [string, string][] = [
    ["Nama Supir", input.driver.full_name || ""],
    ["Nomor Polisi", input.currentUnit?.plate_number || ""],
    ["Jenis Unit", input.currentUnit?.unit_type || ""],
    ["Tanggal Mulai", fmtDate(input.currentUnit?.assigned_start)],
    ["Lokasi Penempatan", ""],
  ];
  const labelW = 46;
  const rowH = 8.5;
  doc.setDrawColor(180);
  doc.setLineWidth(0.25);
  for (const [label, value] of rows) {
    doc.rect(marginX, y, labelW, rowH);
    doc.rect(marginX + labelW, y, width - labelW, rowH);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(40);
    doc.text(label, marginX + 2, y + 5.6);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(15);
    if (value) doc.text(value, marginX + labelW + 2.5, y + 5.6);
    y += rowH;
  }
  y += 9;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(20);
  doc.text("Kondisi Kendaraan Saat Serah Terima", marginX, y);
  y += 7;
  y = checkboxLine(doc, marginX, y, width, "Kondisi fisik kendaraan baik");
  y = checkboxLine(doc, marginX, y, width, "Kelengkapan dokumen kendaraan (STNK, KIR, dll.) lengkap");
  y = checkboxLine(doc, marginX, y, width, "Kelengkapan alat keselamatan (APAR, segitiga pengaman, dongkrak, dll.) lengkap");
  y = checkboxLine(doc, marginX, y, width, "BBM/kondisi awal telah dicatat");
  y += 3;

  doc.setFont("helvetica", "italic");
  doc.setFontSize(9.5);
  doc.setTextColor(60);
  doc.text("Catatan kondisi kendaraan:", marginX, y);
  y += 7;
  doc.setDrawColor(190);
  for (let i = 0; i < 3; i++) {
    doc.line(marginX, y, marginX + width, y);
    y += 7;
  }
  y += 6;

  signatureBlock(
    doc, marginX, pageWidth, y,
    { top: "", caption: "Pihak Penyerah", role: "SPV Operasional", name: "" },
    { top: "", caption: "Pihak Penerima", role: "Supir", name: input.driver.full_name },
  );

  drawFooters(doc, marginX, pageWidth, pageHeight);
  return doc.output("blob") as Blob;
}

// ===== FR.HCGA.09.09 — Surat Pernyataan Mitra Kerja Pengemudi Truk =====
export async function buildDriverPartnerStatementPdf(input: { driver: DriverDocDriver }): Promise<Blob> {
  const doc = await newDoc();
  const marginX = 18;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const width = pageWidth - marginX * 2;
  const d = input.driver;

  let y = drawHeader(doc, marginX, pageWidth, "FR.HCGA.09.09", "SURAT PERNYATAAN MITRA KERJA PENGEMUDI TRUK");
  y += 2;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(20);
  doc.text("Saya yang bertanda tangan di bawah ini:", marginX, y);
  y += 8;

  y = labeledLine(doc, marginX, y, width, "Nama", d.full_name);
  y = labeledLine(doc, marginX, y, width, "Tempat/Tanggal Lahir", birthPlaceDate(d.birth_place, d.birth_date));
  y = labeledLine(doc, marginX, y, width, "NIK", d.nik);
  y = labeledLine(doc, marginX, y, width, "No. SIM B2", d.sim_b2_number);
  y = labeledLine(doc, marginX, y, width, "Alamat Tinggal", d.domicile_address);
  y = labeledLine(doc, marginX, y, width, "No. Handphone", d.phone_primary);
  y += 2;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.6);
  doc.setTextColor(20);
  const intro = 'Dengan ini menyatakan bahwa saya bergabung menjadi Mitra Kerja Pengemudi Truk ("Pengemudi") PT Armada Lintas Nusantara dan bersedia untuk:';
  const introLines = doc.splitTextToSize(intro, width) as string[];
  doc.text(introLines, marginX, y);
  y += introLines.length * 4.6 + 3;

  const points = [
    "Mengikuti seluruh peraturan, tata tertib, dan kebijakan perusahaan yang berlaku bagi Pengemudi, termasuk SOP Operasional dan Matriks Pelanggaran & Sanksi Mitra Kerja Pengemudi Truk yang menjadi lampiran tidak terpisahkan dari surat pernyataan ini.",
    "Menjalankan tugas dengan penuh tanggung jawab, menjaga nama baik perusahaan, serta mengutamakan keselamatan kerja.",
    "Berperan aktif untuk keberhasilan ritase di setiap DO (Delivery Order) yang diberikan serta mengikuti arahan dari tim operasional (Control Tower, Pengurus Unit & Mitra Kerja, dan Pengurus Trucking).",
    "Menjaga, merawat, dan menggunakan unit truk yang dipercayakan kepada saya dengan sebaik-baiknya sesuai standar operasional perusahaan.",
    "Siap menerima sanksi sesuai ketentuan perusahaan — mulai dari teguran lisan, Surat Peringatan, penahanan ritase, penggantian kerugian, hingga pemutusan kemitraan kerja — apabila saya melanggar peraturan atau lalai dalam menjalankan tugas.",
    "Memahami bahwa hubungan kerja ini merupakan hubungan kemitraan (Mitra Kerja), bukan hubungan kerja sebagai karyawan tetap/PKWT/PKWTT, sebagaimana diatur dalam ketentuan kemitraan yang berlaku di PT Armada Lintas Nusantara.",
  ];
  points.forEach((p, i) => { y = numberedParagraph(doc, marginX, y, width, i + 1, p); });
  y += 1;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.6);
  const closing = "Demikian surat pernyataan ini saya buat dengan penuh kesadaran dan tanpa paksaan dari pihak manapun, untuk digunakan sebagaimana mestinya.";
  const closingLines = doc.splitTextToSize(closing, width) as string[];
  doc.text(closingLines, marginX, y);
  y += closingLines.length * 4.6 + 8;

  if (y > pageHeight - 55) { doc.addPage(); y = 20; }
  signatureBlock(
    doc, marginX, pageWidth, y,
    { top: "Jakarta, ........................... 2026", caption: "Yang membuat pernyataan,", role: "Pengemudi", name: d.full_name, materai: true },
    { top: "Mengetahui,", caption: "Pengurus Unit & Mitra Kerja", role: "PT Armada Lintas Nusantara", name: "Feri Nurhidayat" },
  );

  drawFooters(doc, marginX, pageWidth, pageHeight);
  return doc.output("blob") as Blob;
}

// ===== FR.HCGA.09.10 — Data Mitra Kerja Pengemudi Truk =====
export async function buildDriverPartnerDataPdf(input: { driver: DriverDocDriver; guarantor: DriverDocGuarantor }): Promise<Blob> {
  const doc = await newDoc();
  const marginX = 16;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const width = pageWidth - marginX * 2;
  const d = input.driver;
  const g = input.guarantor;

  let y = drawHeader(doc, marginX, pageWidth, "FR.HCGA.09.10", "DATA MITRA KERJA PENGEMUDI TRUK");
  y += 1;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.7);
  doc.setTextColor(30);
  const intro = "Sebagai syarat bergabung menjadi Mitra Kerja Pengemudi Truk PT Armada Lintas Nusantara, calon Pengemudi wajib melengkapi dokumen berikut sebelum formulir ini diserahkan kepada petugas:";
  const introLines = doc.splitTextToSize(intro, width) as string[];
  doc.text(introLines, marginX, y);
  y += introLines.length * 4 + 2.5;

  const docChecklist: [string, boolean][] = [
    ["Pas foto 4x6 — 2 lembar", !!d.doc_photo],
    ["Fotokopi KTP — 2 lembar", !!d.doc_ktp],
    ["Fotokopi SIM B2 — 2 lembar", !!d.doc_sim],
    ["Fotokopi Kartu Keluarga (KK) — 2 lembar", !!d.doc_kk],
    ["Surat Pernyataan Penanggung Jawab bertanda tangan (FR.HCGA.09.11)", !!d.doc_guarantor_statement],
    ["Fotokopi KTP Penanggung Jawab — 2 lembar", !!d.doc_guarantor_ktp],
    ["Fotokopi sertifikasi pelatihan mengemudi — 2 lembar (jika ada)", !!d.doc_certification],
  ];
  const halfW = (width - 6) / 2;
  docChecklist.forEach((item, i) => {
    const col = i % 2;
    const x = marginX + col * (halfW + 6);
    const rowY = y + Math.floor(i / 2) * 8.5;
    checkboxLine(doc, x, rowY, halfW, item[0], item[1]);
  });
  y += Math.ceil(docChecklist.length / 2) * 8.5 + 3;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(20);
  doc.text("Formulir Biodata (diisi lengkap oleh calon Pengemudi, diverifikasi oleh petugas)", marginX, y);
  y += 5;
  doc.setDrawColor(210);
  doc.line(marginX, y, marginX + width, y);
  y += 6;

  const bioRows: [string, string][] = [
    ["1. Nama lengkap", d.full_name || ""],
    ["2. Tempat / tanggal lahir", birthPlaceDate(d.birth_place, d.birth_date)],
    ["3. Usia saat ini", ageFromBirthDate(d.birth_date)],
    ["4. Domisili saat ini (lengkap)", d.domicile_address || ""],
    ["5. No. HP aktif (wajib ada WhatsApp)", d.phone_primary || ""],
    ["6. No. HP kedua", d.phone_secondary || ""],
    ["7. NIK", d.nik || ""],
    ["8. No. SIM B2", d.sim_b2_number || ""],
    ["9. Masa berlaku SIM B2", fmtDate(d.sim_b2_expiry)],
    ["10. Pendidikan akhir", d.education_level || ""],
    ["11. Lama pengalaman mengemudi truk trailer", d.driving_experience || ""],
    ["12. Riwayat pekerjaan driver truk trailer sebelumnya", d.previous_work_history || ""],
    ["13. Sertifikasi pelatihan mengemudi (jika ada)", d.training_certification || ""],
    ["14. Riwayat sakit / kondisi kesehatan yang perlu diketahui", d.health_notes || ""],
    ["15. Referensi (jika ada)", d.reference_name || ""],
    ["16. No. telepon referensi", d.reference_phone || ""],
    ["17. Nama penanggung jawab (wajib keluarga dekat)", g?.full_name || ""],
    ["18. Hubungan dengan penanggung jawab", g?.relationship ? RELATIONSHIP_LABEL[g.relationship] || g.relationship : ""],
    ["19. No. telepon penanggung jawab (wajib dapat dihubungi)", g?.phone || ""],
    ["20. Alamat lengkap penanggung jawab", g?.address || ""],
  ];

  const labelColW = width * 0.52;
  const valueColW = width - labelColW;
  doc.setLineWidth(0.2);
  for (const [label, value] of bioRows) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.6);
    const labelLines = doc.splitTextToSize(label, labelColW - 3) as string[];
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    const valueLines = doc.splitTextToSize(value || "-", valueColW - 3) as string[];
    const rowH = Math.max(labelLines.length, valueLines.length) * 4.2 + 3.2;
    if (y + rowH > pageHeight - 20) { doc.addPage(); y = 18; }
    doc.setDrawColor(215);
    doc.rect(marginX, y, labelColW, rowH);
    doc.rect(marginX + labelColW, y, valueColW, rowH);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.6);
    doc.setTextColor(60);
    doc.text(labelLines, marginX + 2, y + 4.4);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(15);
    doc.text(valueLines, marginX + labelColW + 2, y + 4.4);
    y += rowH;
  }
  y += 7;

  if (y > pageHeight - 60) { doc.addPage(); y = 18; }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.7);
  doc.setTextColor(20);
  doc.text("Pernyataan Mitra Kerja Pengemudi:", marginX, y);
  y += 6;
  y = numberedParagraph(doc, marginX, y, width, 1, "Data yang saya berikan di atas adalah data yang benar dan dapat dipertanggungjawabkan.");
  y = numberedParagraph(doc, marginX, y, width, 2, "Dibuat dengan penuh kesadaran dan tanpa paksaan dari pihak manapun, untuk digunakan sebagaimana mestinya.");
  y += 6;

  if (y > pageHeight - 55) { doc.addPage(); y = 20; }
  // Kolom kiri: tanda tangan pengemudi. Kolom kanan: kotak foto.
  const colWidth = (pageWidth - marginX * 2 - 10) / 2;
  const xR = marginX + colWidth + 10;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(25);
  doc.text("Jakarta, .................. 20......", marginX, y);
  doc.setFont("helvetica", "bold");
  doc.text("FOTO MITRA KERJA", xR, y);
  let yy = y + 5.5;
  doc.setFont("helvetica", "normal");
  doc.text("PENGEMUDI TRUK", marginX, yy);
  doc.setDrawColor(150);
  doc.rect(xR, yy - 3, colWidth, 30);
  doc.setFont("helvetica", "italic");
  doc.setFontSize(8);
  doc.setTextColor(140);
  doc.text("(Tempelkan pas foto 4x6)", xR + colWidth / 2, yy + 14, { align: "center" });
  yy += 5.5;
  doc.setFont("helvetica", "italic");
  doc.setFontSize(8.3);
  doc.setTextColor(90);
  doc.text("(Materai Rp10.000, tanda tangan dan nama jelas)", marginX, yy);
  yy += 18;
  doc.setDrawColor(90);
  doc.line(marginX, yy, marginX + colWidth, yy);
  yy += 4.5;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(15);
  doc.text(`( ${d.full_name || "......................................"} )`, marginX, yy);

  drawFooters(doc, marginX, pageWidth, pageHeight);
  return doc.output("blob") as Blob;
}

// ===== FR.HCGA.09.11 — Surat Pernyataan Penanggung Jawab Mitra Kerja Pengemudi =====
export async function buildDriverGuarantorStatementPdf(input: { driver: DriverDocDriver; guarantor: DriverDocGuarantor }): Promise<Blob> {
  const doc = await newDoc();
  const marginX = 18;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const width = pageWidth - marginX * 2;
  const d = input.driver;
  const g = input.guarantor;

  let y = drawHeader(doc, marginX, pageWidth, "FR.HCGA.09.11", "SURAT PERNYATAAN PENANGGUNG JAWAB MITRA KERJA PENGEMUDI");
  y += 2;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(20);
  doc.text("Saya yang bertanda tangan di bawah ini:", marginX, y);
  y += 8;

  y = labeledLine(doc, marginX, y, width, "Nama", g?.full_name);
  y = labeledLine(doc, marginX, y, width, "Tempat/Tanggal Lahir", birthPlaceDate(g?.birth_place, g?.birth_date));
  y = labeledLine(doc, marginX, y, width, "NIK", g?.nik);
  y = labeledLine(doc, marginX, y, width, "Alamat Tinggal", g?.address);
  y = labeledLine(doc, marginX, y, width, "No. Handphone Aktif", g?.phone);

  // Hubungan dengan Pengemudi — lingkari salah satu
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(50);
  const relLabel = "Hubungan dengan Pengemudi : ";
  doc.text(relLabel, marginX, y);
  let rx = marginX + doc.getTextWidth(relLabel);
  const relOptions: [string, string][] = [["ORANG_TUA", "Orang Tua"], ["SAUDARA_KANDUNG", "Saudara Kandung"], ["ISTRI", "Istri"]];
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  relOptions.forEach(([code, label], i) => {
    const tw = doc.getTextWidth(label);
    if (g?.relationship === code) {
      doc.setDrawColor(200, 30, 30);
      doc.setLineWidth(0.4);
      doc.ellipse(rx + tw / 2, y - 1.3, tw / 2 + 2.4, 3.4);
      doc.setLineWidth(0.2);
    }
    doc.setTextColor(15);
    doc.text(label, rx, y);
    rx += tw + 3;
    if (i < relOptions.length - 1) {
      doc.setTextColor(80);
      doc.text("/", rx, y);
      rx += 4;
    }
  });
  y += 5;
  doc.setFont("helvetica", "italic");
  doc.setFontSize(8);
  doc.setTextColor(120);
  doc.text("(*lingkari salah satu)", marginX, y);
  y += 8;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(20);
  const sbgLines = doc.splitTextToSize("Sebagai Penanggung Jawab dari Mitra Kerja Pengemudi Truk PT Armada Lintas Nusantara dengan data berikut:", width) as string[];
  doc.text(sbgLines, marginX, y);
  y += sbgLines.length * 4.8 + 3;

  y = labeledLine(doc, marginX, y, width, "Nama Pengemudi", d.full_name);
  y = labeledLine(doc, marginX, y, width, "Tempat/Tanggal Lahir", birthPlaceDate(d.birth_place, d.birth_date));
  y = labeledLine(doc, marginX, y, width, "NIK", d.nik);
  y = labeledLine(doc, marginX, y, width, "Alamat Tinggal", d.domicile_address);
  y = labeledLine(doc, marginX, y, width, "No. Handphone", d.phone_primary);
  y += 1;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.6);
  doc.setTextColor(20);
  const intro = "Dengan ini menyatakan bahwa saya bersedia menjadi Penanggung Jawab dari Pengemudi tersebut, dengan ketentuan sebagai berikut:";
  const introLines = doc.splitTextToSize(intro, width) as string[];
  doc.text(introLines, marginX, y);
  y += introLines.length * 4.6 + 3;

  if (y > pageHeight - 90) { doc.addPage(); y = 20; }
  const points = [
    "Bersedia memberikan data diri yang benar dan dapat dihubungi oleh pihak PT Armada Lintas Nusantara apabila terjadi hal-hal yang terkait dengan kelalaian maupun kecelakaan kerja yang dialami oleh Pengemudi tersebut.",
    "Memahami dan menerima bahwa sebagai Penanggung Jawab, saya ikut serta membantu penyelesaian hingga tuntas apabila terjadi hal-hal yang merugikan perusahaan yang disebabkan oleh kelalaian Pengemudi, termasuk mengganti kerugian perusahaan sesuai ketentuan yang berlaku.",
    "Bersedia hadir apabila dipanggil oleh pihak perusahaan terkait permasalahan yang melibatkan Pengemudi yang saya tanggung.",
    "Menyatakan bahwa data yang saya isikan pada surat pernyataan ini konsisten dengan data yang disampaikan oleh Pengemudi pada Formulir Data Mitra Kerja Pengemudi Truk (FR.HCGA.09.10).",
    "Surat pernyataan ini dibuat dengan penuh kesadaran dan tanpa paksaan dari pihak manapun.",
  ];
  points.forEach((p, i) => {
    if (y > pageHeight - 30) { doc.addPage(); y = 20; }
    y = numberedParagraph(doc, marginX, y, width, i + 1, p);
  });
  y += 1;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.6);
  const closing = "Demikian surat pernyataan ini saya buat dengan sebenar-benarnya untuk digunakan sebagaimana mestinya.";
  const closingLines = doc.splitTextToSize(closing, width) as string[];
  if (y > pageHeight - 60) { doc.addPage(); y = 20; }
  doc.text(closingLines, marginX, y);
  y += closingLines.length * 4.6 + 8;

  if (y > pageHeight - 55) { doc.addPage(); y = 20; }
  signatureBlock(
    doc, marginX, pageWidth, y,
    { top: "........................, ........................... 20......", caption: "Yang membuat pernyataan,", name: g?.full_name ?? undefined },
    { top: "", caption: "Penanggung Jawab Pengemudi", name: g?.full_name ?? undefined, materai: true },
  );

  drawFooters(doc, marginX, pageWidth, pageHeight);
  return doc.output("blob") as Blob;
}
