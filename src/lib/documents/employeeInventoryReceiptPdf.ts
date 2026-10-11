import { loadJsPDF } from "../pdfLoader";

// FR.HCGA.08.03 - Berita Acara Serah Terima Inventaris
//
// Kode dokumen INI ADALAH RESMI (bukan placeholder) -- diekstrak langsung dari
// referensi FR.HCGA.08.11 "Checklist Serah Terima Aset Karyawan Baru" yang
// diunggah user, yang menyebutkan: "Untuk aset bernilai tinggi (laptop,
// kendaraan, dan sejenisnya), serah terima turut disertai Berita Acara Serah
// Terima Inventaris (FR.HCGA.08.03) ... sesuai Bagian 16 SOP P.HCGA.08."
// Nomor lengkap per dokumen (format 08.03/000045/IX/2026) dibuat oleh
// generate_employee_inventory_receipt_number() di database, bukan di sini.
const DOC_CODE = "FR.HCGA.08.03";

const ITEM_TYPE_LABEL: Record<string, string> = { laptop: "Laptop", handphone: "Handphone", tas_kerja: "Tas Kerja", seragam: "Seragam", kartu_akses: "Kartu Akses", lainnya: "Lainnya" };
const CONDITION_LABEL: Record<string, string> = { baik: "Baik", cukup: "Cukup", rusak_ringan: "Rusak Ringan" };

// Redaksi disetujui user (2026-09-17) -- lihat percakapan build V16.7. Larangan
// penyalahgunaan aset (jual/gadai/pindah tangan) sengaja TIDAK menyebut nomor
// pasal KUHP secara spesifik karena KUHP baru (UU 1/2023) baru berlaku sejak
// awal 2026 dan penomoran pasalnya berbeda dari KUHP lama -- frasa umum dipakai
// supaya tidak berisiko salah kutip pasal.
const PERNYATAAN_PENERIMA = [
  "Aset yang tercantum di atas telah saya terima dalam kondisi baik dan berfungsi sebagaimana mestinya, kecuali dinyatakan lain pada kolom Kondisi.",
  "Aset tersebut adalah milik Perusahaan yang dipinjamkan kepada saya untuk menunjang pelaksanaan pekerjaan selama saya bekerja di Perusahaan, dan bukan merupakan hak milik pribadi saya.",
  "Saya bertanggung jawab penuh atas pemeliharaan, keamanan, dan penggunaan aset tersebut sesuai peruntukannya.",
  "Saya wajib mengembalikan aset ini dalam kondisi baik (dengan memperhitungkan penyusutan wajar akibat pemakaian normal) pada saat berakhirnya hubungan kerja saya dengan Perusahaan, atau sewaktu-waktu apabila diminta oleh Perusahaan.",
  "Saya memahami dan menyetujui bahwa setiap bentuk penyalahgunaan aset Perusahaan — termasuk namun tidak terbatas pada menjual, memindahtangankan, menggadaikan, menyewakan, atau menjaminkan aset tersebut kepada pihak lain tanpa izin tertulis dari Perusahaan — merupakan pelanggaran disiplin kerja yang dapat dikenakan sanksi sesuai Peraturan Perusahaan, dan dapat pula diproses secara hukum pidana sesuai ketentuan perundang-undangan yang berlaku.",
  "Kehilangan atau kerusakan aset akibat kelalaian saya menjadi tanggung jawab saya, dan dapat dikenakan penggantian sesuai kebijakan Perusahaan yang berlaku.",
];
const PERNYATAAN_CLOSING = "Saya menandatangani pernyataan ini dengan penuh kesadaran dan tanpa paksaan dari pihak manapun.";

export type EmployeeInventoryReceiptPdfItem = {
  item_name: string;
  asset_tag: string;
  item_type: string;
  item_type_other: string | null;
  brand: string | null;
  model: string | null;
  serial_number: string | null;
  specification: string | null;
  condition_current: string;
};

export type EmployeeInventoryReceiptPdfData = {
  receipt_number: string;
  issued_at: string;
  status: "aktif" | "digantikan" | "selesai";
  superseded_at?: string | null;
  employee_no: string;
  employee_name: string;
  position?: string | null;
  hcga_name?: string | null;
  hcga_position?: string | null;
  items: EmployeeInventoryReceiptPdfItem[];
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

function specText(item: EmployeeInventoryReceiptPdfItem): string {
  const lines: string[] = [];
  if (item.brand || item.model) lines.push(`${item.brand || ""} ${item.model || ""}`.trim());
  if (item.serial_number) lines.push(`SN: ${item.serial_number}`);
  if (item.specification) lines.push(item.specification);
  return lines.join(" · ") || "-";
}

export async function buildEmployeeInventoryReceiptPdf(data: EmployeeInventoryReceiptPdfData): Promise<Blob> {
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
    doc.text("BERITA ACARA SERAH TERIMA INVENTARIS", pageWidth / 2, y, { align: "center" });
    y += 1.5;
    doc.setDrawColor(20);
    doc.setLineWidth(0.3);
    const titleWidth = doc.getTextWidth("BERITA ACARA SERAH TERIMA INVENTARIS");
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

  drawHeader("Berita Acara Serah Terima Aset (Bagian 16 SOP P.HCGA.08)");

  // Info baris: No BA & Tanggal
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(40);
  doc.text("No. BA: ", marginX, y);
  doc.setFont("helvetica", "bold");
  doc.text(data.receipt_number, marginX + doc.getTextWidth("No. BA: "), y);
  doc.setFont("helvetica", "normal");
  doc.text(`Tanggal Diterbitkan: ${fmtDate(data.issued_at)}`, pageWidth - marginX, y, { align: "right" });
  y += 7;

  if (data.status === "digantikan" || data.status === "selesai") {
    doc.setFillColor(255, 244, 230);
    doc.setDrawColor(230, 160, 60);
    doc.rect(marginX, y, contentWidth, 8, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.2);
    doc.setTextColor(160, 100, 20);
    doc.text(
      data.status === "selesai"
        ? `STATUS: SELESAI pada ${fmtDate(data.superseded_at)} — seluruh aset pada BA ini telah dikembalikan, dokumen ini adalah riwayat.`
        : `STATUS: DIGANTIKAN pada ${fmtDate(data.superseded_at)} — dokumen ini adalah riwayat, gunakan BA terbaru sebagai acuan aktif.`,
      marginX + 3,
      y + 5.3,
    );
    y += 12;
  } else {
    y += 2;
  }

  // Section A: Data Karyawan
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(20);
  doc.text("A. DATA KARYAWAN", marginX, y);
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
    ["Jumlah Aset Diterima", `${data.items.length} unit`],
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

  // Section B: Daftar Aset
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(20);
  doc.text("B. DAFTAR ASET YANG DISERAHKAN", marginX, y);
  y += 4.5;

  const headers = ["No", "Nama Barang", "Nomor Aset", "Kategori", "Kondisi", "Spesifikasi"];
  const colWeights = [0.05, 0.22, 0.15, 0.13, 0.1, 0.35];
  const colWidths = colWeights.map((w) => w * contentWidth);
  const colX: number[] = [];
  colWidths.reduce((acc, w) => { colX.push(acc); return acc + w; }, marginX);
  const headerRowH = 8;
  const pageLabel2 = "Berita Acara Serah Terima Aset (lanjutan)";

  function drawTableHeader() {
    doc.setFillColor(20, 37, 59);
    doc.rect(marginX, y, contentWidth, headerRowH, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.8);
    doc.setTextColor(255);
    headers.forEach((h, i) => doc.text(h, colX[i] + 3, y + headerRowH - 2.6));
    y += headerRowH;
  }

  ensureSpace(headerRowH + 10, pageLabel2);
  drawTableHeader();

  const items = data.items.length ? data.items : [];
  if (items.length === 0) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(8.5);
    doc.setTextColor(120);
    doc.text("Tidak ada aset tercatat.", marginX + 3, y + 6);
    y += 10;
  }

  doc.setFont("helvetica", "normal");
  items.forEach((item, idx) => {
    const spec = specText(item);
    const specLines = doc.splitTextToSize(spec, colWidths[5] - 4);
    const nameLines = doc.splitTextToSize(item.item_name, colWidths[1] - 4);
    const lineCount = Math.max(1, specLines.length, nameLines.length);
    const rowH = Math.max(7, 4 + lineCount * 3.6);

    const brokePage = ensureSpace(rowH + headerRowH, pageLabel2);
    if (brokePage) drawTableHeader();

    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(marginX, y, contentWidth, rowH, "F");
    }
    doc.setFontSize(8);
    doc.setTextColor(30);
    doc.text(String(idx + 1), colX[0] + 3, y + 4.6);
    doc.text(nameLines.slice(0, 3), colX[1] + 3, y + 4.6);
    doc.text(item.asset_tag || "-", colX[2] + 3, y + 4.6);
    doc.text(typeLabel(item.item_type, item.item_type_other), colX[3] + 3, y + 4.6);
    doc.text(CONDITION_LABEL[item.condition_current] || item.condition_current, colX[4] + 3, y + 4.6);
    doc.text(specLines.slice(0, 4), colX[5] + 3, y + 4.6);
    y += rowH;
  });

  y += 8;

  // Halaman baru khusus Pernyataan Penerima + tanda tangan, supaya selalu rapi
  // terpisah dari tabel aset (tidak digabung paksa di sisa ruang tabel).
  drawFooter();
  doc.addPage();
  y = 14;
  drawHeader("Pernyataan Penerima & Pengesahan");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(20);
  doc.text("C. PERNYATAAN PENERIMA", marginX, y);
  y += 6;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.6);
  doc.setTextColor(35);
  doc.text("Saya yang bertanda tangan di bawah ini menyatakan bahwa:", marginX, y);
  y += 5.5;

  PERNYATAAN_PENERIMA.forEach((point, idx) => {
    const numberLabel = `${idx + 1}.`;
    const textLines = doc.splitTextToSize(point, contentWidth - 8);
    ensureSpace(textLines.length * 4.3 + 2, "Pernyataan Penerima & Pengesahan (lanjutan)");
    doc.text(numberLabel, marginX, y);
    doc.text(textLines, marginX + 6, y);
    y += textLines.length * 4.3 + 2;
  });

  y += 1;
  const closingLines = doc.splitTextToSize(PERNYATAAN_CLOSING, contentWidth - 8);
  ensureSpace(closingLines.length * 4.3 + 6, "Pernyataan Penerima & Pengesahan (lanjutan)");
  doc.setFont("helvetica", "italic");
  doc.text(closingLines, marginX, y);
  y += closingLines.length * 4.3 + 8;

  // Section D: Pengesahan
  ensureSpace(46, "Pernyataan Penerima & Pengesahan (lanjutan)");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(20);
  doc.text("D. PENGESAHAN", marginX, y);
  y += 5;

  const sigColW = contentWidth / 2;
  const sigBoxH = 38;
  doc.setDrawColor(210);
  doc.rect(marginX, y, contentWidth, sigBoxH);
  doc.line(marginX + sigColW, y, marginX + sigColW, y + sigBoxH);
  const sigLabels = ["Diserahkan oleh (HCGA)", "Diterima oleh (Karyawan)"];
  // Nama & Jabatan diisi otomatis dari data yang sudah tercatat di sistem (HCGA yang
  // menerbitkan BA di kolom kiri, karyawan penerima di kolom kanan) -- hanya Tanda
  // Tangan & Tanggal yang tetap dikosongkan untuk ditandatangani basah.
  const sigNames = [data.hcga_name || null, data.employee_name || null];
  const sigPositions = [data.hcga_position || null, data.position || null];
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

  // Penanda "Halaman X dari Y" di semua halaman -- ditambahkan di akhir (bukan di
  // drawFooter/ensureSpace) karena total halaman baru pasti diketahui setelah
  // seluruh konten selesai digambar (jumlah aset menentukan berapa halaman tabel
  // terpakai sebelum halaman Pernyataan & Pengesahan). Diminta user supaya kedua
  // halaman BA ini (rincian aset + pernyataan/tanda tangan) tetap jelas satu
  // kesatuan dokumen kalau dicetak terpisah.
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
