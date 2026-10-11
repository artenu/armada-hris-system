import { loadJsPDF } from "../pdfLoader";

// FR.HCGA.11.01 - Tanda Terima Barang/Dokumen
//
// CATATAN: Nomor dokumen "FR.HCGA.11.01" di bawah ini adalah placeholder yang
// mengikuti pola penomoran formulir HCGA yang sudah ada (mis. FR.HCGA.10.01).
// Nomor resmi sesuai SOP fisik belum diberikan -- HCGA perlu mengonfirmasi dan
// menggantinya (cukup ubah konstanta DOC_CODE di bawah) begitu nomor resmi tersedia.
const DOC_CODE = "FR.HCGA.11.01";

export type HandoverNotePdfItem = {
  item_name: string;
  quantity: number;
  unit: string;
  document_owner_name: string | null;
  note: string | null;
};

export type HandoverNotePdfData = {
  note_number: string;
  note_date: string;
  kind: "barang" | "dokumen";
  sender_name: string;
  receiver1_label: string;
  receiver2_label: string | null;
  items: HandoverNotePdfItem[];
};

function fmtDate(value: string): string {
  const d = new Date(`${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" });
}

// Membangun 1 halaman A4 tanda terima. Tinggi baris item dan ukuran font
// menyesuaikan otomatis dengan jumlah baris supaya SELALU muat dalam 1 halaman
// (tidak pernah menambah halaman ke-2), sesuai permintaan supaya hemat kertas
// saat dicetak.
export async function buildHandoverNotePdf(data: HandoverNotePdfData): Promise<Blob> {
  const JsPdfCtor = await loadJsPDF();
  const doc = new JsPdfCtor({ unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  let y = 14;

  // Header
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
  doc.setFontSize(15);
  doc.setTextColor(20);
  doc.text(`TANDA TERIMA ${data.kind === "dokumen" ? "DOKUMEN" : "BARANG"}`, pageWidth / 2, y, { align: "center" });
  y += 1.5;
  doc.setDrawColor(20);
  doc.setLineWidth(0.3);
  const titleWidth = doc.getTextWidth(`TANDA TERIMA ${data.kind === "dokumen" ? "DOKUMEN" : "BARANG"}`);
  doc.line(pageWidth / 2 - titleWidth / 2, y, pageWidth / 2 + titleWidth / 2, y);
  y += 6.5;

  // Info baris: No. Tanda Terima & Tanggal
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(40);
  doc.text(`No. Tanda Terima: `, marginX, y);
  doc.setFont("helvetica", "bold");
  doc.text(data.note_number, marginX + doc.getTextWidth("No. Tanda Terima: "), y);
  doc.setFont("helvetica", "normal");
  doc.text(`Tanggal: ${fmtDate(data.note_date)}`, pageWidth - marginX, y, { align: "right" });
  y += 8;

  // Tabel 3 pihak: Pengirim/Pemberi, Penerima 1, Penerima 2
  const partyColW = contentWidth / 3;
  const partyLabels = ["PENGIRIM / PEMBERI", "PENERIMA 1", "PENERIMA 2"];
  const partyNames = [data.sender_name, data.receiver1_label, data.receiver2_label || "(Tidak ada penerima lanjutan)"];
  const partyBoxH = 30;
  doc.setDrawColor(210);
  doc.rect(marginX, y, contentWidth, partyBoxH);
  doc.line(marginX + partyColW, y, marginX + partyColW, y + partyBoxH);
  doc.line(marginX + partyColW * 2, y, marginX + partyColW * 2, y + partyBoxH);
  for (let i = 0; i < 3; i++) {
    const x = marginX + partyColW * i;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(120);
    doc.text(partyLabels[i], x + 4, y + 6);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(25);
    const nameLines = doc.splitTextToSize(partyNames[i], partyColW - 8);
    doc.text(nameLines.slice(0, 2), x + 4, y + 12);
  }
  y += partyBoxH + 4;

  // Kolom tanda tangan
  const sigH = 22;
  doc.setDrawColor(210);
  doc.rect(marginX, y, contentWidth, sigH);
  doc.line(marginX + partyColW, y, marginX + partyColW, y + sigH);
  doc.line(marginX + partyColW * 2, y, marginX + partyColW * 2, y + sigH);
  for (let i = 0; i < 3; i++) {
    const x = marginX + partyColW * i;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(150);
    doc.text("Tanda tangan & nama jelas", x + partyColW / 2, y + sigH - 3, { align: "center" });
  }
  y += sigH + 8;

  // Tabel item
  const isDokumen = data.kind === "dokumen";
  const headers = isDokumen
    ? ["No", "Nama Dokumen", "Jumlah", "Satuan", "Customer", "Keterangan"]
    : ["No", "Nama Barang", "Jumlah", "Satuan", "Keterangan"];
  const colWeights = isDokumen ? [0.06, 0.28, 0.1, 0.1, 0.2, 0.26] : [0.07, 0.35, 0.12, 0.12, 0.34];
  const colWidths = colWeights.map((w) => w * contentWidth);
  const colX: number[] = [];
  colWidths.reduce((acc, w) => { colX.push(acc); return acc + w; }, marginX);

  const items = data.items.length ? data.items : [{ item_name: "-", quantity: 0, unit: "-", document_owner_name: null, note: null }];
  const footerY = pageHeight - 16;
  const availableForItems = footerY - y - 8; // sisakan ruang untuk header tabel + footer catatan
  const headerRowH = 8;
  const rawRowH = (availableForItems - headerRowH) / items.length;
  const rowH = Math.max(5.5, Math.min(9, rawRowH));
  const fontSize = rowH < 6.5 ? 7 : rowH < 8 ? 7.8 : 8.5;

  // Header tabel
  doc.setFillColor(20, 37, 59);
  doc.rect(marginX, y, contentWidth, headerRowH, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.8);
  doc.setTextColor(255);
  headers.forEach((h, i) => doc.text(h, colX[i] + 3, y + headerRowH - 2.6));
  y += headerRowH;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(fontSize);
  items.forEach((item, idx) => {
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(marginX, y, contentWidth, rowH, "F");
    }
    doc.setTextColor(30);
    const cells = isDokumen
      ? [String(idx + 1), item.item_name, `${item.quantity}`, item.unit, item.document_owner_name || "-", item.note || "-"]
      : [String(idx + 1), item.item_name, `${item.quantity}`, item.unit, item.note || "-"];
    cells.forEach((c, i) => {
      const lines = doc.splitTextToSize(String(c), colWidths[i] - 4);
      doc.text(lines.slice(0, Math.max(1, Math.floor(rowH / 3.4))), colX[i] + 3, y + rowH / 2 + fontSize / 3.2 - (lines.length > 1 ? (lines.length - 1) * 1.6 : 0));
    });
    y += rowH;
  });
  doc.setDrawColor(210);
  doc.rect(marginX, y - items.length * rowH - headerRowH, contentWidth, items.length * rowH + headerRowH);
  colX.slice(1).forEach((x) => doc.line(x, y - items.length * rowH - headerRowH, x, y));

  // Footer
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.2);
  doc.setTextColor(140);
  doc.text(
    "Dokumen ini dihasilkan otomatis oleh Armada Single System dan sah tanpa cap basah selama nomor tanda terima di atas dapat diverifikasi di dalam sistem.",
    marginX,
    footerY,
  );
  doc.text(`Dicetak dari Armada Single System · ${new Date().toLocaleString("id-ID")}`, marginX, pageHeight - 8);

  return doc.output("blob") as Blob;
}
