import { loadJsPDF } from "../pdfLoader";

// FR.HCGA.05.02 - Surat Tugas (Perjalanan Dinas)
const DOC_CODE = "FR.HCGA.05.02";

export type SuratTugasData = {
  surat_tugas_number: string;
  surat_tugas_issued_at: string | null;
  employee_name: string;
  employee_no: string;
  position_name: string | null;
  trip_type: "LUAR_KOTA" | "LOKAL";
  destination_city: string | null;
  destination_local: string | null;
  purpose: string | null;
  start_date: string | null;
  end_date: string | null;
  trip_date: string | null;
  transport_mode: string | null;
  decided_by_name: string | null;
  decision_note: string | null;
  is_takeover: boolean;
};

function fmtDate(value?: string | null): string {
  if (!value) return "-";
  const d = new Date(`${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" });
}
function fmtDateTime(value?: string | null): string {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("id-ID", { day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export async function buildSuratTugasPdf(data: SuratTugasData): Promise<Blob> {
  const JsPDF = await loadJsPDF();
  const doc = new JsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 16;
  let y = 14;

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
  y += 9;

  doc.setTextColor(20);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("SURAT TUGAS", pageWidth / 2, y, { align: "center" });
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  doc.text(`Nomor: ${data.surat_tugas_number}`, pageWidth / 2, y, { align: "center" });
  y += 10;

  const isLuarKota = data.trip_type === "LUAR_KOTA";

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.text("A. DASAR PENUGASAN", marginX, y);
  y += 5.5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  const dasarText = `Sehubungan dengan pengajuan perjalanan dinas ${isLuarKota ? "luar kota" : "lokal"} yang telah disetujui pada ${fmtDateTime(data.surat_tugas_issued_at)}, sesuai SOP P.HCGA.05 tentang Perjalanan Dinas.`;
  const dasarLines = doc.splitTextToSize(dasarText, pageWidth - marginX * 2);
  doc.text(dasarLines, marginX, y);
  y += dasarLines.length * 4.6 + 5;

  function fieldRows(rows: [string, string][]) {
    const labelW = 52;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    rows.forEach(([label, value]) => {
      doc.setFont("helvetica", "bold");
      doc.text(label, marginX, y);
      doc.setFont("helvetica", "normal");
      doc.text(":", marginX + labelW - 4, y);
      const lines = doc.splitTextToSize(value || "-", pageWidth - marginX - (marginX + labelW));
      doc.text(lines, marginX + labelW, y);
      y += Math.max(5.5, lines.length * 4.6);
    });
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.text("B. DATA YANG DITUGASKAN", marginX, y);
  y += 6;
  fieldRows([
    ["Nama", data.employee_name],
    ["No. Induk Karyawan", data.employee_no],
    ["Jabatan", data.position_name || "-"],
  ]);
  y += 3;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.text("C. DETAIL PENUGASAN", marginX, y);
  y += 6;
  if (isLuarKota) {
    fieldRows([
      ["Tujuan / Kota Lokasi", data.destination_city || "-"],
      ["Tanggal Pelaksanaan", `${fmtDate(data.start_date)} s/d ${fmtDate(data.end_date)}`],
      ["Moda Transportasi", data.transport_mode || "-"],
      ["Maksud Penugasan", data.purpose || "-"],
    ]);
  } else {
    fieldRows([
      ["Tujuan Lokasi", data.destination_local || "-"],
      ["Tanggal Pelaksanaan", fmtDate(data.trip_date)],
      ["Maksud Penugasan", data.purpose || "-"],
    ]);
  }
  y += 2;
  doc.setFont("helvetica", "italic");
  doc.setFontSize(9);
  const note = "Dengan ini menugaskan karyawan tersebut di atas untuk melaksanakan perjalanan dinas sesuai rincian di atas. Segala biaya yang timbul dibebankan kepada anggaran perusahaan sesuai Standar Biaya Perjalanan Dinas (SOP P.HCGA.05) dan wajib dipertanggungjawabkan sesuai ketentuan yang berlaku.";
  const noteLines = doc.splitTextToSize(note, pageWidth - marginX * 2);
  doc.text(noteLines, marginX, y);
  y += noteLines.length * 4.4 + 8;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.text("D. PENGESAHAN", marginX, y);
  y += 8;

  const colW = (pageWidth - marginX * 2) / 2;
  const col1X = marginX;
  const col2X = marginX + colW;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text("Diterbitkan oleh (HCGA)", col1X, y);
  doc.text("Disetujui oleh (Direktur)", col2X, y);
  y += 22;
  doc.line(col1X, y, col1X + 60, y);
  doc.line(col2X, y, col2X + 60, y);
  y += 5;
  doc.setFont("helvetica", "bold");
  doc.text("HCGA", col1X, y);
  doc.text(data.decided_by_name || "-", col2X, y);
  y += 5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(fmtDate(data.surat_tugas_issued_at?.slice(0, 10) || null), col1X, y);
  doc.text(fmtDate(data.surat_tugas_issued_at?.slice(0, 10) || null), col2X, y);

  if (data.decision_note) {
    y += 10;
    doc.setFont("helvetica", "italic");
    doc.setFontSize(8.5);
    doc.setTextColor(90);
    const dn = doc.splitTextToSize(`Catatan persetujuan: ${data.decision_note}`, pageWidth - marginX * 2);
    doc.text(dn, marginX, y);
  }

  return doc.output("blob");
}
