import { loadJsPDF } from "../pdfLoader";

// Struktur PDF ini sengaja dibuat mengikuti persis template
// "Kartu_Kendali_Izin_Cuti_Karyawan.docx" yang diberikan HCGA:
// kop dokumen SOP (nama entitas + No. Dokumen/Revisi), data karyawan
// (Nama/Jabatan/NIK/Departemen/Status/Mulai Kerja/Hak Cuti/Periode/Sisa
// Cuti Awal), tabel riwayat 10 kolom (No, Tgl Pengajuan, Jenis Permohonan,
// Mulai, Selesai, Lama, Sisa Cuti, Keterangan, Paraf Atasan, Paraf HCGA),
// legenda jenis permohonan, dan 3 kolom tanda tangan (Karyawan / Atasan
// Langsung / HCGA). Dicetak landscape supaya tabel 10 kolom lebih lega,
// dan kolom Paraf diisi otomatis simbol centang/silang sesuai status
// persetujuan yang tercatat di sistem (bukan kolom tanda tangan kosong).

// Nomor kendali dokumen SOP — sesuai kop resmi pada template HCGA.
// Update nilai ini bila HCGA menerbitkan revisi baru.
const NO_DOKUMEN = "FR.HCGA.03.03";
const REVISI_DOKUMEN = "Revisi 01";
const TANGGAL_DOKUMEN = "Juni 2026";
const NAMA_ENTITAS = "PT. Armada Logistik Nusantara";

export type KartuKendaliEntry = {
  no: number;
  tglPengajuan: string | null;
  jenisPermohonan: string;
  mulai: string | null;
  selesai: string | null;
  lamaHari: number | string;
  sisaCuti: number | string | null;
  keterangan: string;
  /** Status keputusan untuk menentukan simbol di kolom Paraf: centang jika
   *  disetujui, silang jika ditolak, kosong (masih perlu paraf manual)
   *  untuk status lain (menunggu/kadaluarsa/dibatalkan). */
  statusCode?: "approved" | "rejected" | "other";
};

export type KartuKendaliOptions = {
  namaKaryawan: string;
  jabatan: string;
  nik: string;
  departemen: string;
  statusPegawai: string;
  mulaiKerja: string | null;
  tahunBerjalan: number;
  hakCutiTahun: number | string;
  sisaCutiAwal: number | string;
  entries: KartuKendaliEntry[];
};

function fmtTanggal(value?: string | null): string {
  if (!value) return "-";
  const d = new Date(`${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
}

// Gambar simbol centang (hijau, disetujui) atau silang (merah, ditolak)
// secara vektor supaya tidak bergantung pada dukungan font emoji/unicode
// jsPDF, yang tidak konsisten antar-browser.
function drawStatusGlyph(doc: any, cx: number, cy: number, kind: "approved" | "rejected") {
  const prevDraw = doc.getDrawColor ? doc.getDrawColor() : undefined;
  const prevWidth = 0.2;
  doc.setLineWidth(0.7);
  if (kind === "approved") {
    doc.setDrawColor(34, 139, 60);
    doc.line(cx - 2.6, cy - 0.2, cx - 0.6, cy + 1.8);
    doc.line(cx - 0.6, cy + 1.8, cx + 2.8, cy - 2.4);
  } else {
    doc.setDrawColor(205, 35, 35);
    doc.line(cx - 2.2, cy - 2.2, cx + 2.2, cy + 2.2);
    doc.line(cx - 2.2, cy + 2.2, cx + 2.2, cy - 2.2);
  }
  doc.setLineWidth(prevWidth);
  doc.setDrawColor(225);
  void prevDraw;
}

const COLS: { key: keyof KartuKendaliEntry | "sisaCutiText" | "parafAtasan" | "parafHcga"; label: string; w: number; align: "left" | "center" }[] = [
  { key: "no", label: "No", w: 9 },
  { key: "tglPengajuan", label: "Tgl Pengajuan", w: 24 },
  { key: "jenisPermohonan", label: "Jenis Permohonan", w: 32 },
  { key: "mulai", label: "Mulai", w: 22 },
  { key: "selesai", label: "Selesai", w: 22 },
  { key: "lamaHari", label: "Lama (Hr)", w: 17 },
  { key: "sisaCutiText", label: "Sisa Cuti", w: 18 },
  { key: "keterangan", label: "Keterangan / Alasan", w: 0, align: "left" }, // sisa lebar di runtime
  { key: "parafAtasan", label: "Paraf Atasan", w: 18 },
  { key: "parafHcga", label: "Paraf HCGA", w: 18 },
].map((c) => ({ ...c, align: (c as { align?: "left" | "center" }).align || "center" })) as {
  key: keyof KartuKendaliEntry | "sisaCutiText" | "parafAtasan" | "parafHcga";
  label: string;
  w: number;
  align: "left" | "center";
}[];

const LEGENDA: [string, string][] = [
  ["Izin", "keperluan pribadi/mendadak, tidak mengurangi hak cuti tahunan, sesuai kebijakan atasan."],
  ["Cuti Tahunan", "hak cuti tahunan sesuai UU Ketenagakerjaan, mengurangi saldo “Sisa Cuti”."],
  ["Sakit", "wajib disertai surat keterangan dokter."],
  ["Cuti Melahirkan", "sesuai ketentuan perundang-undangan yang berlaku."],
  ["Dispensasi", "pernikahan, kedukaan, atau keperluan penting lain sesuai Peraturan Perusahaan."],
  ["Lainnya", "dinas luar, izin khusus, atau kondisi di luar kategori di atas."],
];

export async function buildKartuKendaliPdfBlob(opts: KartuKendaliOptions): Promise<Blob> {
  const JsPdfCtor = await loadJsPDF();
  const doc = new JsPdfCtor({ unit: "mm", format: "a4", orientation: "landscape" });
  const marginX = 14;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const tableWidth = pageWidth - marginX * 2;

  // Kop dokumen SOP: nama entitas di kiri, nomor dokumen/revisi di kanan —
  // wajib ada di dokumen SOP untuk keperluan pengendalian dokumen/audit.
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(120);
  doc.text(NAMA_ENTITAS, marginX, 10);
  doc.text(`No. Dokumen: ${NO_DOKUMEN}  ·  ${REVISI_DOKUMEN}  ·  ${TANGGAL_DOKUMEN}`, pageWidth - marginX, 10, { align: "right" });
  doc.setDrawColor(210);
  doc.setLineWidth(0.2);
  doc.line(marginX, 12.5, pageWidth - marginX, 12.5);
  let y = 19;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(14.5);
  doc.setTextColor(20);
  doc.text("KARTU KENDALI IZIN / CUTI KARYAWAN", pageWidth / 2, y, { align: "center" });
  y += 5;
  doc.setFont("helvetica", "italic");
  doc.setFontSize(9);
  doc.setTextColor(110);
  doc.text("Employee Leave & Permission Control Card", pageWidth / 2, y, { align: "center" });
  y += 4;
  doc.setDrawColor(237, 28, 36);
  doc.setLineWidth(0.8);
  doc.line(marginX, y, pageWidth - marginX, y);
  doc.setLineWidth(0.2);
  y += 8;

  // Data karyawan: grid 3 kolom label kecil di atas nilai tebal
  const fields: [string, string][] = [
    ["Nama Karyawan", opts.namaKaryawan || "-"],
    ["Jabatan", opts.jabatan || "-"],
    ["NIK", opts.nik || "-"],
    ["Departemen", opts.departemen || "-"],
    ["Status Pegawai", opts.statusPegawai || "-"],
    ["Mulai Kerja", fmtTanggal(opts.mulaiKerja)],
    ["Hak Cuti / Th", `${opts.hakCutiTahun} hari/tahun`],
    ["Periode Kartu", `Tahun ${opts.tahunBerjalan}`],
    ["Sisa Cuti Awal", `${opts.sisaCutiAwal} hari`],
  ];
  const gap = 6;
  const colWidth = (tableWidth - gap * 2) / 3;
  const rowHeight = 12;
  fields.forEach(([label, value], i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = marginX + col * (colWidth + gap);
    const fy = y + row * rowHeight;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.3);
    doc.setTextColor(130);
    doc.text(label.toUpperCase(), x, fy);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.8);
    doc.setTextColor(25);
    const val = doc.splitTextToSize(value, colWidth);
    doc.text(val, x, fy + 5);
  });
  y += Math.ceil(fields.length / 3) * rowHeight + 4;

  // Tabel riwayat
  if (y > pageHeight - 46) {
    doc.addPage();
    y = 16;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(20);
  doc.text("RIWAYAT PENGAJUAN IZIN / CUTI", marginX, y);
  y += 5;

  const fixedW = COLS.filter((c) => c.label !== "Keterangan / Alasan").reduce((s, c) => s + c.w, 0);
  const cols = COLS.map((c) => (c.label === "Keterangan / Alasan" ? { ...c, w: tableWidth - fixedW } : c));

  function drawTableHeader() {
    doc.setFillColor(19, 43, 71);
    doc.rect(marginX, y, tableWidth, 9, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(255, 255, 255);
    let x = marginX;
    for (const c of cols) {
      const lines = doc.splitTextToSize(c.label, c.w - 2);
      doc.text(lines, x + c.w / 2, y + (lines.length > 1 ? 3.6 : 5.6), { align: "center" });
      x += c.w;
    }
    y += 9;
  }

  drawTableHeader();
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.6);
  const rowMinH = 9;
  const lineStep = 3.3;
  let stripe = false;

  if (opts.entries.length === 0) {
    doc.setDrawColor(220);
    doc.rect(marginX, y, tableWidth, rowMinH, "S");
    doc.setFont("helvetica", "italic");
    doc.setTextColor(140);
    doc.text("Belum ada pengajuan izin/cuti pada periode ini.", marginX + 3, y + 5.5);
    y += rowMinH;
  }

  for (const row of opts.entries) {
    const values: Record<string, string> = {
      no: String(row.no),
      tglPengajuan: fmtTanggal(row.tglPengajuan),
      jenisPermohonan: row.jenisPermohonan,
      mulai: fmtTanggal(row.mulai),
      selesai: fmtTanggal(row.selesai),
      lamaHari: `${row.lamaHari} hr`,
      sisaCutiText: row.sisaCuti === null || row.sisaCuti === undefined ? "-" : `${row.sisaCuti} hr`,
      keterangan: row.keterangan || "-",
    };
    // Bungkus teks tiap kolom (termasuk kolom rata-tengah) supaya jenis
    // permohonan atau keterangan yang panjang tidak tumpang tindih ke kolom
    // sebelahnya; tinggi baris menyesuaikan kolom dengan baris terbanyak.
    // Kolom Paraf tidak dibungkus teks — diisi simbol centang/silang.
    const wrapped = cols.map((c) => {
      if (c.key === "parafAtasan" || c.key === "parafHcga") return [];
      const raw = values[c.key as string] || "-";
      const maxLines = c.label === "Keterangan / Alasan" ? 3 : 2;
      return doc.splitTextToSize(raw, c.w - 3).slice(0, maxLines);
    });
    const maxLines = Math.max(1, ...wrapped.map((l) => l.length));
    const rowH = Math.max(rowMinH, maxLines * lineStep + 4.5);

    if (y + rowH > pageHeight - 50) {
      doc.addPage();
      y = 16;
      drawTableHeader();
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.6);
      stripe = false;
    }
    if (stripe) {
      doc.setFillColor(246, 247, 249);
      doc.rect(marginX, y, tableWidth, rowH, "F");
    }
    stripe = !stripe;
    doc.setDrawColor(225);
    doc.rect(marginX, y, tableWidth, rowH, "S");
    doc.setTextColor(30, 38, 50);
    let x = marginX;
    const textY = y + (rowH - (maxLines - 1) * lineStep) / 2 + 1.6;
    const glyphKind = row.statusCode === "approved" || row.statusCode === "rejected" ? row.statusCode : null;
    cols.forEach((c, i) => {
      if (c.key === "parafAtasan" || c.key === "parafHcga") {
        if (glyphKind) {
          drawStatusGlyph(doc, x + c.w / 2, y + rowH / 2, glyphKind);
        }
        x += c.w;
        return;
      }
      const lines = wrapped[i];
      if (lines.length) {
        if (c.align === "left") {
          doc.text(lines, x + 1.5, textY, { lineHeightFactor: lineStep / 3.3 });
        } else {
          doc.text(lines, x + c.w / 2, textY, { align: "center", lineHeightFactor: lineStep / 3.3 });
        }
      }
      x += c.w;
    });
    y += rowH;
  }

  // Keterangan simbol paraf, langsung di bawah tabel
  y += 4;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(120);
  const legendGlyphY = y;
  drawStatusGlyph(doc, marginX + 1.5, legendGlyphY, "approved");
  doc.text("Disetujui", marginX + 6, legendGlyphY + 1);
  drawStatusGlyph(doc, marginX + 32, legendGlyphY, "rejected");
  doc.text("Ditolak", marginX + 36.5, legendGlyphY + 1);
  doc.text("(kolom kosong = menunggu/kadaluarsa/dibatalkan, perlu paraf manual)", marginX + 62, legendGlyphY + 1);
  y += 8;

  if (y > pageHeight - 62) {
    doc.addPage();
    y = 16;
  }

  // Legenda jenis permohonan
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(20);
  doc.text("KETERANGAN JENIS PERMOHONAN", marginX, y);
  y += 5;
  doc.setFontSize(7.6);
  for (const [term, desc] of LEGENDA) {
    doc.setFont("helvetica", "bold");
    doc.setTextColor(30);
    const label = `${term} — `;
    doc.text(label, marginX, y);
    const labelW = doc.getTextWidth(label);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(90);
    const lines = doc.splitTextToSize(desc, tableWidth - labelW);
    doc.text(lines, marginX + labelW, y);
    y += 4.2 * Math.max(1, lines.length);
  }

  y += 8;
  if (y > pageHeight - 30) {
    doc.addPage();
    y = 16;
  }

  // Tanda tangan 3 kolom: Karyawan / Atasan Langsung / HCGA
  const sigColWidth = (tableWidth - gap * 2) / 3;
  const sigLabels = ["Karyawan", "Atasan Langsung", "HCGA"];
  const sigY = y + 18;
  sigLabels.forEach((label, i) => {
    const x = marginX + i * (sigColWidth + gap);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(110);
    doc.text(label, x + sigColWidth / 2, y, { align: "center" });
    doc.setDrawColor(150);
    doc.line(x + 6, sigY, x + sigColWidth - 6, sigY);
    doc.setFontSize(7.5);
    doc.setTextColor(140);
    doc.text("( ......................................... )", x + sigColWidth / 2, sigY + 4, { align: "center" });
  });

  const pageCount = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.8);
    doc.setTextColor(150);
    doc.text("Kartu ini disimpan di personal file karyawan dan diperbarui setiap kali ada pengajuan izin/cuti baru.", marginX, pageHeight - 11);
    doc.setFontSize(7.2);
    doc.text(
      `${NO_DOKUMEN} · Dicetak dari Armada Single System · ${new Date().toLocaleString("id-ID")} · Hal ${i}/${pageCount}`,
      marginX,
      pageHeight - 7,
    );
  }

  return doc.output("blob") as Blob;
}
