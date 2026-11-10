import { loadJsPDF } from "../pdfLoader";

// ============================================================
// Laporan Hasil Test Rekrutmen (PDF resmi per kandidat) -- dibangun terpisah
// dari biodataPdf.ts (buildBiodataPdfBlob) karena laporan ini perlu
// menggambar grafik bar skor per domain untuk tiap modul test, sesuatu yang
// tidak didukung builder label/value grid generik di biodataPdf.ts.
// Letterhead & footer sengaja meniru gaya biodataPdf.ts supaya semua PDF
// yang diterbitkan Armada Single System konsisten.
// ============================================================

export type TestReportDomainScore = { key: string; label: string; score: number };

export type TestReportModuleResult =
  | { kind: "objective"; label: string; modeLabel: string; overall: number; domains: TestReportDomainScore[]; completedAt: string | null }
  | { kind: "profile"; label: string; modeLabel: string; domains: TestReportDomainScore[]; completedAt: string | null }
  | { kind: "ipsative"; label: string; modeLabel: string; dominant: { label: string; score: number }; domains: TestReportDomainScore[]; completedAt: string | null }
  | { kind: "manual"; label: string; modeLabel: string; manualScore: string | null; manualNote: string | null; completedAt: string | null; fileName?: string | null }
  // Fix (audit 25 Sep 2026): assignment Online yang masih "Menunggu Kandidat" (belum
  // ada a.result sama sekali) SEBELUMNYA dipetakan ke kind "manual" karena sama-sama
  // tidak punya skor -- akibatnya laporan PDF menampilkan "diinput manual oleh HCGA"
  // untuk test yang justru belum diisi siapa pun. "pending" dipisah supaya captionnya benar.
  | { kind: "pending"; label: string; modeLabel: string; expiresAt: string | null };

export type TestReportOptions = {
  candidateName: string;
  positionLabel: string;
  modules: TestReportModuleResult[];
  conclusionStatus?: string | null;
  conclusionNote?: string | null;
  concludedByName?: string | null;
  concludedAt?: string | null;
};

function fmtDateTimeId(value?: string | null): string {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("id-ID", { day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function conclusionLabel(status?: string | null): string {
  if (status === "lulus") return "LULUS";
  if (status === "tidak_lulus") return "TIDAK LULUS";
  if (status === "perlu_ditinjau") return "PERLU DITINJAU";
  return "BELUM DITENTUKAN";
}

// ============================================================
// Mesin interpretasi (V19, 25 Sep 2026) -- permintaan user: laporan harus
// memberikan interpretasi per kandidat, bukan cuma angka skor mentah.
// Aturan berbasis pita skor sederhana (rule-based), BUKAN kesimpulan
// kelulusan -- selalu ditutup dengan pengingat bahwa ini data pendukung,
// keputusan tetap manual HCGA (konsisten desain sejak V17/Bagian 3 project
// doc: tidak ada formula otomatis yang menentukan lulus/tidak).
// ============================================================
function scoreBand(score: number): string {
  if (score >= 85) return "sangat baik";
  if (score >= 70) return "baik";
  if (score >= 55) return "cukup";
  if (score >= 40) return "kurang";
  return "rendah";
}

const WPI_DIM_DESC: Record<string, string> = {
  "Orientasi Detail": "cenderung teliti dan memperhatikan detail dalam menyelesaikan pekerjaan",
  "Inisiatif/Memimpin": "cenderung proaktif mengambil inisiatif dan nyaman mengarahkan orang lain",
  "Kerja Sama Tim": "cenderung kolaboratif dan nyaman bekerja bersama orang lain dalam tim",
  "Kecepatan Kerja": "cenderung menyukai ritme kerja yang cepat dan segera menyelesaikan tugas",
  "Stabilitas di Bawah Tekanan": "cenderung tetap tenang dan stabil saat menghadapi tekanan pekerjaan",
  "Sosialisasi": "cenderung terbuka, mudah membangun relasi, dan senang berinteraksi dengan orang lain",
  "Kepatuhan Prosedur": "cenderung disiplin mengikuti aturan, prosedur, dan instruksi kerja yang berlaku",
  "Orientasi Hasil": "cenderung fokus pada pencapaian target dan hasil akhir pekerjaan",
};

function domainCompareNote(domains: TestReportDomainScore[]): string {
  if (domains.length < 2) return "";
  const sorted = [...domains].sort((a, b) => b.score - a.score);
  const strongest = sorted[0];
  const weakest = sorted[sorted.length - 1];
  if (strongest.key === weakest.key) return "";
  return ` Aspek dengan skor tertinggi adalah ${strongest.label} (${strongest.score}), sedangkan yang mendapat skor terendah adalah ${weakest.label} (${weakest.score}).`;
}

const OBJECTIVE_MODULE_INTERPRETATION: { match: (label: string) => boolean; topic: string }[] = [
  { match: (l) => l.startsWith("EQ"), topic: "tingkat kecerdasan emosional" },
  { match: (l) => l.startsWith("Tes Kemampuan Umum"), topic: "kemampuan kognitif umum (verbal, numerik, dan logika)" },
  { match: (l) => l.startsWith("Tes Struktur Kemampuan Berpikir"), topic: "struktur kemampuan berpikir logis-analitis" },
];

function interpretModule(mod: TestReportModuleResult): string | null {
  if (mod.kind === "objective") {
    const band = scoreBand(mod.overall);
    const entry = OBJECTIVE_MODULE_INTERPRETATION.find((e) => e.match(mod.label));
    const topic = entry ? entry.topic : "skor keseluruhan modul ini";
    return `Secara keseluruhan, ${topic} kandidat berada pada kategori ${band} (skor ${mod.overall}/100).${domainCompareNote(mod.domains)} Interpretasi ini bersifat indikatif sebagai data pendukung, bukan penentu tunggal kelulusan.`;
  }
  if (mod.kind === "ipsative") {
    const desc = WPI_DIM_DESC[mod.dominant.label];
    return `Kandidat menunjukkan kecenderungan dominan pada dimensi ${mod.dominant.label}${desc ? ` — ${desc}` : ""}. Karena bersifat ipsatif, hasil ini menunjukkan preferensi relatif kandidat dibanding dimensi lain pada dirinya sendiri, bukan perbandingan dengan kandidat lain atau norma populasi.`;
  }
  return null;
}

async function renderTestReportDoc(opts: TestReportOptions) {
  const JsPdfCtor = await loadJsPDF();
  const doc = new JsPdfCtor({ unit: "mm", format: "a4" });
  const marginX = 16;
  let y = 18;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  function ensureSpace(needed: number) {
    if (y > pageHeight - needed) {
      doc.addPage();
      y = 18;
    }
  }

  function drawLetterhead() {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(120);
    doc.text("ARMADA GROUP", marginX, y);
    doc.text("ARMADA SINGLE SYSTEM", pageWidth - marginX, y, { align: "right" });
    y += 6;
    doc.setDrawColor(220);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 9;
  }

  drawLetterhead();

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(20);
  doc.text("LAPORAN HASIL TEST REKRUTMEN", marginX, y);
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(90);
  doc.text(`${opts.candidateName} · ${opts.positionLabel}`, marginX, y);
  y += 10;

  const barLabelWidth = 46;
  const barScoreWidth = 12;
  const barGap = 4;
  const barWidth = pageWidth - marginX * 2 - barLabelWidth - barScoreWidth - barGap * 2;
  const barHeight = 3.2;

  function drawDomainBar(label: string, score: number) {
    ensureSpace(20);
    const clamped = Math.max(0, Math.min(100, Math.round(score)));
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(60);
    const labelLines = doc.splitTextToSize(label, barLabelWidth) as string[];
    doc.text(labelLines.slice(0, 2), marginX, y + barHeight);

    const barX = marginX + barLabelWidth + barGap;
    doc.setFillColor(236, 238, 241);
    doc.roundedRect(barX, y, barWidth, barHeight, 1, 1, "F");
    if (clamped > 0) {
      doc.setFillColor(237, 28, 36);
      doc.roundedRect(barX, y, (barWidth * clamped) / 100, barHeight, 1, 1, "F");
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(25);
    doc.text(String(clamped), barX + barWidth + barGap, y + barHeight, { align: "left" });
    y += 8;
  }

  function drawInterpretation(text: string | null) {
    if (!text) return;
    const lines = doc.splitTextToSize(`Interpretasi: ${text}`, pageWidth - marginX * 2) as string[];
    ensureSpace(6 + lines.length * 3.9);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.3);
    doc.setTextColor(70);
    doc.text(lines, marginX, y);
    y += lines.length * 3.9 + 3;
  }

  for (const mod of opts.modules) {
    ensureSpace(40);
    doc.setFillColor(237, 28, 36);
    doc.rect(marginX, y - 4, 3, 6, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11.5);
    doc.setTextColor(20);
    doc.text(mod.label, marginX + 6, y);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(130);
    doc.text(mod.modeLabel, pageWidth - marginX, y, { align: "right" });
    y += 5;
    doc.setDrawColor(230);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 8;

    if (mod.kind === "objective") {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(25);
      doc.text(`Skor Keseluruhan: ${mod.overall}/100`, marginX, y);
      y += 7;
      mod.domains.forEach((d) => drawDomainBar(d.label, d.score));
      y += 2;
      drawInterpretation(interpretModule(mod));
      doc.setFont("helvetica", "italic");
      doc.setFontSize(7.5);
      doc.setTextColor(140);
      doc.text(`Diselesaikan ${fmtDateTimeId(mod.completedAt)} · skor dihitung otomatis oleh sistem, bukan keputusan lulus/tidak.`, marginX, y);
      y += 8;
    } else if (mod.kind === "profile") {
      mod.domains.forEach((d) => drawDomainBar(d.label, d.score));
      y += 2;
      doc.setFont("helvetica", "italic");
      doc.setFontSize(7.5);
      doc.setTextColor(140);
      doc.text(`Diselesaikan ${fmtDateTimeId(mod.completedAt)} · profil ini bukan keputusan lulus/tidak.`, marginX, y);
      y += 8;
    } else if (mod.kind === "ipsative") {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(25);
      doc.text(`Trait Dominan: ${mod.dominant.label}`, marginX, y);
      y += 4;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.8);
      doc.setTextColor(120);
      const note = "Hasil bersifat ipsatif (preferensi relatif antar dimensi kerja) — dibaca sebagai profil kecenderungan, bukan nilai baik/buruk.";
      const noteLines = doc.splitTextToSize(note, pageWidth - marginX * 2) as string[];
      doc.text(noteLines, marginX, y + 3);
      y += 3 + noteLines.length * 3.6 + 4;
      mod.domains
        .slice()
        .sort((a, b) => b.score - a.score)
        .forEach((d) => drawDomainBar(d.label, d.score));
      y += 2;
      drawInterpretation(interpretModule(mod));
      doc.setFont("helvetica", "italic");
      doc.setFontSize(7.5);
      doc.setTextColor(140);
      doc.text(`Diselesaikan ${fmtDateTimeId(mod.completedAt)}.`, marginX, y);
      y += 8;
    } else if (mod.kind === "manual") {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(130);
      doc.text("SKOR/NILAI", marginX, y);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(25);
      doc.text(mod.manualScore && mod.manualScore.trim() ? mod.manualScore : "-", marginX, y + 5);
      y += 10;
      if (mod.manualNote) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.setTextColor(60);
        const lines = doc.splitTextToSize(mod.manualNote, pageWidth - marginX * 2) as string[];
        doc.text(lines, marginX, y);
        y += lines.length * 4.2 + 2;
      }
      doc.setFont("helvetica", "italic");
      doc.setFontSize(7.5);
      doc.setTextColor(140);
      doc.text(`Dilaksanakan ${fmtDateTimeId(mod.completedAt)} · diinput manual oleh HCGA.`, marginX, y);
      y += 8;
    } else {
      // kind === "pending": tautan online sudah dibuat tapi kandidat belum
      // menyelesaikan test -- belum ada skor maupun input manual apa pun.
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(120);
      doc.text("Belum ada hasil — tautan test online sudah dibuat, menunggu kandidat menyelesaikan test.", marginX, y);
      y += 6;
      doc.setFont("helvetica", "italic");
      doc.setFontSize(7.5);
      doc.setTextColor(140);
      doc.text(`Tautan berlaku s.d. ${fmtDateTimeId(mod.expiresAt)}.`, marginX, y);
      y += 8;
    }
    y += 2;
  }

  // ---- Ringkasan Interpretasi (V19, 25 Sep 2026) -- interpretasi gabungan
  // seluruh modul objektif kandidat ini, sebagai pelengkap interpretasi per
  // modul di atas. Hanya ditampilkan kalau ada minimal 1 modul objektif
  // dengan skor (kalau semuanya manual/pending/ipsatif saja, seksi ini
  // dilewati supaya tidak menampilkan rata-rata yang tidak bermakna). ----
  const objectiveMods = opts.modules.filter((m): m is Extract<TestReportModuleResult, { kind: "objective" }> => m.kind === "objective");
  const ipsativeMods = opts.modules.filter((m): m is Extract<TestReportModuleResult, { kind: "ipsative" }> => m.kind === "ipsative");
  if (objectiveMods.length || ipsativeMods.length) {
    ensureSpace(30);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(20);
    doc.text("RINGKASAN INTERPRETASI", marginX, y);
    y += 6;
    doc.setDrawColor(230);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 7;

    if (objectiveMods.length) {
      const avg = Math.round(objectiveMods.reduce((s, m) => s + m.overall, 0) / objectiveMods.length);
      const band = scoreBand(avg);
      const names = objectiveMods.map((m) => m.label).join(", ");
      const text = `Rata-rata skor dari ${objectiveMods.length} modul objektif (${names}) adalah ${avg}/100, berada pada kategori ${band}.`;
      const lines = doc.splitTextToSize(text, pageWidth - marginX * 2) as string[];
      ensureSpace(lines.length * 4.4 + 4);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.3);
      doc.setTextColor(50);
      doc.text(lines, marginX, y);
      y += lines.length * 4.4 + 4;
    }
    if (ipsativeMods.length) {
      const traits = ipsativeMods.map((m) => `${m.label.replace(/\s*\(Armada\)\s*$/, "")}: ${m.dominant.label}`).join("; ");
      const text = `Dari sisi profil preferensi kerja — ${traits}.`;
      const lines = doc.splitTextToSize(text, pageWidth - marginX * 2) as string[];
      ensureSpace(lines.length * 4.4 + 4);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.3);
      doc.setTextColor(50);
      doc.text(lines, marginX, y);
      y += lines.length * 4.4 + 4;
    }
    doc.setFont("helvetica", "italic");
    doc.setFontSize(7.8);
    doc.setTextColor(140);
    const disclaimer = "Ringkasan ini bersifat indikatif, dihasilkan dari aturan pita skor sederhana sebagai bahan pertimbangan tambahan bagi HCGA — bukan formula kelulusan otomatis dan belum melalui validasi psikometrik penuh.";
    const dLines = doc.splitTextToSize(disclaimer, pageWidth - marginX * 2) as string[];
    ensureSpace(dLines.length * 3.6 + 6);
    doc.text(dLines, marginX, y);
    y += dLines.length * 3.6 + 8;
  }

  // ---- Kesimpulan & Rekomendasi HCGA ----
  ensureSpace(50);
  doc.setFillColor(20, 24, 33);
  doc.rect(marginX, y - 5, pageWidth - marginX * 2, 24, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(255, 255, 255);
  doc.text("KESIMPULAN & REKOMENDASI HCGA", marginX + 4, y + 1);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  const status = conclusionLabel(opts.conclusionStatus);
  const statusColor: [number, number, number] = opts.conclusionStatus === "lulus" ? [120, 220, 150] : opts.conclusionStatus === "tidak_lulus" ? [255, 140, 140] : [255, 210, 120];
  doc.setTextColor(...statusColor);
  doc.text(status, marginX + 4, y + 9);
  y += 20;

  if (opts.conclusionNote) {
    ensureSpace(30);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(50);
    const lines = doc.splitTextToSize(opts.conclusionNote, pageWidth - marginX * 2) as string[];
    doc.text(lines, marginX, y);
    y += lines.length * 4.4 + 4;
  } else {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(9);
    doc.setTextColor(140);
    doc.text("Belum ada catatan kesimpulan dari HCGA.", marginX, y);
    y += 8;
  }

  if (opts.concludedByName) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(8);
    doc.setTextColor(140);
    doc.text(`Disimpulkan oleh ${opts.concludedByName}${opts.concludedAt ? ` · ${fmtDateTimeId(opts.concludedAt)}` : ""}.`, marginX, y);
    y += 6;
  }

  ensureSpace(24);
  doc.setFont("helvetica", "italic");
  doc.setFontSize(7.8);
  doc.setTextColor(150);
  const footerNote = "Skor test ini adalah catatan objektif dari sistem sebagai salah satu bahan pertimbangan; keputusan kelulusan tetap sepenuhnya berada di tangan HCGA berdasarkan penilaian menyeluruh, bukan hasil perhitungan otomatis.";
  const footerLines = doc.splitTextToSize(footerNote, pageWidth - marginX * 2) as string[];
  doc.text(footerLines, marginX, y);

  const pageCount = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(160);
    doc.text(
      `Dicetak dari Armada Single System · ${new Date().toLocaleString("id-ID")} · Hal ${i}/${pageCount}`,
      marginX,
      pageHeight - 10,
    );
  }

  return doc.output("blob") as Blob;
}

export async function buildTestReportPdfBlob(opts: TestReportOptions): Promise<Blob> {
  return renderTestReportDoc(opts);
}
