// Extracted unchanged from RecruitmentModule.tsx (frontend finalization).
import type { CandidateRow } from "../types";
import { useState, useEffect } from "react";
import { todayIso, waMessageTestSession, waUrl, positionLabel, fmtDateTime, fmtDate, TEST_CONCLUSION_OPTIONS } from "../utils";
import { recruitment } from "../api/recruitment.ts";
import { type TestReportModuleResult, buildTestReportPdfBlob } from "../../../lib/documents/testReportPdf";
import PdfBiodataViewer from "../../../components/PdfBiodataViewer";

export function TestModulePanel({ candidate, readOnly, onMessage, onChanged }: { candidate: CandidateRow; readOnly: boolean; onMessage: (m: string) => void; onChanged: () => void }) {
  // V20 (25 Sep 2026): modul test ONLINE tidak lagi dipilih manual satu per
  // satu -- "Buat Tautan Test" di bawah otomatis menugaskan SELURUH modul
  // katalog (lihat hcga_recruitment_test_online_catalog() di migration
  // ...auto_assign_all_online_v20.sql). Form "+ Tambah Test" di sini sekarang
  // HANYA untuk input hasil test OFFLINE/manual (test tertulis di atas kertas
  // dsb.) -- bukan lagi untuk menambah modul online.
  const [showAddForm, setShowAddForm] = useState(false);
  const [offlineType, setOfflineType] = useState("");
  const [offlineScore, setOfflineScore] = useState("");
  const [offlineDate, setOfflineDate] = useState(todayIso());
  const [offlineNote, setOfflineNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  // V19 (25 Sep 2026): SATU token sesi per kandidat (bukan lagi per-assignment) --
  // lihat waMessageTestSession & migration ...recruitment_test_unified_session_v19.sql.
  const [sessionLinkInfo, setSessionLinkInfo] = useState<{ token: string; expires_at: string } | null>(null);
  const [sessionLinkBusy, setSessionLinkBusy] = useState(false);
  const [sessionCopied, setSessionCopied] = useState(false);
  useEffect(() => { setSessionLinkInfo(null); setSessionCopied(false); }, [candidate.id]);

  const [conclusionStatus, setConclusionStatus] = useState<"" | "lulus" | "tidak_lulus" | "perlu_ditinjau">(candidate.test_conclusion_status || "");
  const [conclusionNote, setConclusionNote] = useState(candidate.test_conclusion_note || "");
  const [savingConclusion, setSavingConclusion] = useState(false);
  const [savedFlag, setSavedFlag] = useState("");
  useEffect(() => {
    setConclusionStatus(candidate.test_conclusion_status || "");
    setConclusionNote(candidate.test_conclusion_note || "");
  }, [candidate.id, candidate.test_conclusion_status, candidate.test_conclusion_note]);

  const [pdfViewer, setPdfViewer] = useState<{ title: string; blobUrl: string; fileName: string } | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  function closePdfViewer() {
    if (pdfViewer) URL.revokeObjectURL(pdfViewer.blobUrl);
    setPdfViewer(null);
  }

  const appOrigin = typeof window !== "undefined" ? window.location.origin : "";
  const assignments = candidate.test_assignments || [];
  const pendingOnlineAssignments = assignments.filter((a) => a.mode === "online" && a.status === "menunggu");
  // V17.25 (25 Sep 2026, laporan user): sebelumnya Kesimpulan & Rekomendasi
  // selalu tampil aktif walau BELUM ADA hasil test sama sekali (termasuk
  // menampilkan kesimpulan lama yang jadi tidak nyambung begitu assignment
  // lama dihapus/diganti) -- membingungkan karena tampak seperti keputusan
  // sudah diambil padahal kandidat belum mengerjakan apa pun. Sekarang
  // digerbang: baru aktif setelah minimal 1 hasil test tersedia (online yang
  // sudah dikerjakan kandidat ATAU offline yang diinput manual -- keduanya
  // ditandai status 'selesai' di database).
  const hasAnyResult = assignments.some((a) => a.status === "selesai");
  const [refreshing, setRefreshing] = useState(false);
  function refreshResults() {
    setRefreshing(true);
    onChanged();
    window.setTimeout(() => setRefreshing(false), 900);
  }
  const effectiveSessionToken = sessionLinkInfo?.token || candidate.test_session_token;
  const effectiveSessionExpires = sessionLinkInfo?.expires_at || candidate.test_session_expires_at;
  const sessionExpired = !effectiveSessionExpires || new Date(effectiveSessionExpires) < new Date();

  function resetAddForm() {
    setOfflineType(""); setOfflineScore(""); setOfflineDate(todayIso()); setOfflineNote("");
  }

  async function submitAddForm() {
    if (!offlineType.trim()) { onMessage("Jenis test wajib diisi."); return; }
    setSaving(true);
    const { error } = await recruitment.addOfflineTest(candidate.id, {
      test_type: offlineType.trim(),
      manual_score: offlineScore || null, manual_date: offlineDate || null, manual_note: offlineNote || null,
    });
    setSaving(false);
    if (error) { onMessage(error.message); return; }
    onMessage("Hasil test offline tersimpan.");
    setShowAddForm(false);
    resetAddForm();
    onChanged();
  }

  async function deleteAssignment(id: string) {
    if (!window.confirm("Hapus test ini? Tindakan ini tidak bisa dibatalkan.")) return;
    setDeletingId(id);
    const { error } = await recruitment.deleteTestAssignment(id);
    setDeletingId(null);
    if (error) { onMessage(error.message); return; }
    onChanged();
  }

  // V19: generate/perbarui SATU tautan sesi test untuk seluruh modul online
  // milik kandidat ini yang masih berstatus menunggu (mencakup modul yang
  // ditambahkan belakangan juga, tanpa perlu generate ulang, selama tautan
  // belum kedaluwarsa -- lihat get_candidate_test_session di migration).
  async function generateSessionLink() {
    setSessionLinkBusy(true);
    const { data, error } = await recruitment.testSessionLink(candidate.id);
    setSessionLinkBusy(false);
    if (error) { onMessage(error.message); return; }
    const payload = data as { token: string; expires_at: string; pending_count: number } | null;
    if (payload?.token) {
      setSessionLinkInfo({ token: payload.token, expires_at: payload.expires_at });
      onMessage(`Tautan test berhasil dibuat/diperbarui, mencakup ${payload.pending_count} modul online.`);
      onChanged();
    }
  }

  async function copySessionLink() {
    if (!effectiveSessionToken) return;
    const link = `${appOrigin}/rekrutmen/test/${effectiveSessionToken}`;
    try {
      await navigator.clipboard.writeText(link);
      setSessionCopied(true);
      window.setTimeout(() => setSessionCopied(false), 2000);
    } catch {
      onMessage("Gagal menyalin tautan — salin manual dari kolom teks.");
    }
  }

  function sendSessionWa() {
    if (!effectiveSessionToken) return;
    const text = waMessageTestSession(candidate, effectiveSessionToken, appOrigin, pendingOnlineAssignments.map((a) => a.test_type));
    const url = waUrl(candidate.phone_no, text);
    if (!url) { onMessage(`${candidate.candidate_name} belum punya nomor HP yang valid untuk dikirimi WhatsApp.`); return; }
    window.open(url, "_blank", "noopener,noreferrer");
  }

  async function saveConclusion() {
    setSavingConclusion(true);
    const { error } = await recruitment.testConclusion(candidate.id, {
      status: conclusionStatus || null, note: conclusionNote || null,
    });
    setSavingConclusion(false);
    if (error) { onMessage(error.message); return; }
    setSavedFlag(`Tersimpan ${new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}`);
    window.setTimeout(() => setSavedFlag(""), 2500);
    onChanged();
  }

  async function viewTestReportPdf() {
    setPdfBusy(true);
    try {
      const modules: TestReportModuleResult[] = assignments.map((a) => {
        const modeLabel = a.mode === "online" ? (a.status === "selesai" ? "Online · Selesai" : "Online · Menunggu Kandidat") : "Offline";
        // Fix (audit 25 Sep 2026): online + belum ada a.result berarti kandidat belum
        // mengerjakan sama sekali -- ini BUKAN "manual" (dulu keduanya sama-sama masuk
        // cabang manual sehingga laporan PDF salah menulis "diinput manual oleh HCGA"
        // untuk test yang justru belum diisi siapa pun).
        if (a.mode === "online" && !a.result) {
          return { kind: "pending", label: a.test_type, modeLabel, expiresAt: a.self_fill_expires_at };
        }
        if (a.mode === "offline" || !a.result) {
          return { kind: "manual", label: a.test_type, modeLabel, manualScore: a.manual_score, manualNote: a.manual_note, completedAt: a.completed_at };
        }
        if (a.result.ipsative) {
          return { kind: "ipsative", label: a.test_type, modeLabel, dominant: a.result.dominant, domains: a.result.domains, completedAt: a.completed_at };
        }
        if (a.result.disc) {
          return { kind: "profile", label: a.test_type, modeLabel, domains: a.result.domains, completedAt: a.completed_at };
        }
        return { kind: "objective", label: a.test_type, modeLabel, overall: a.result.overall, domains: a.result.domains, completedAt: a.completed_at };
      });
      const blob = await buildTestReportPdfBlob({
        candidateName: candidate.candidate_name,
        positionLabel: positionLabel(candidate),
        modules,
        conclusionStatus: candidate.test_conclusion_status,
        conclusionNote: candidate.test_conclusion_note,
        concludedByName: candidate.test_concluded_by_name,
        concludedAt: candidate.test_concluded_at,
      });
      const url = URL.createObjectURL(blob);
      setPdfViewer({ title: `Laporan Hasil Test — ${candidate.candidate_name}`, blobUrl: url, fileName: `Laporan_Test_${candidate.candidate_name.replace(/\s+/g, "_")}.pdf` });
    } catch (e) {
      onMessage(e instanceof Error ? e.message : "Gagal menyiapkan laporan PDF.");
    } finally {
      setPdfBusy(false);
    }
  }

  return (
    <div className="recruit-detail-panel">
      {/* V19 (25 Sep 2026): SATU tautan sesi untuk seluruh modul online kandidat
          ini -- kandidat mengerjakannya berurutan (Modul 1 -> 2 -> ... -> selesai)
          dalam satu sesi, menggantikan tautan per-modul yang lama. */}
      <div className="testmod-session-card">
        <div className="testmod-session-head">
          <b>Tautan Test Kandidat</b>
          <span className="testmod-muted" style={{ fontSize: 11 }}>1 tautan mencakup semua modul online berstatus menunggu</span>
        </div>
        {effectiveSessionToken && !sessionExpired ? (
          <>
            <div className="testmod-token-box">
              <code>{appOrigin}/rekrutmen/test/{effectiveSessionToken}</code>
              {!readOnly && <button type="button" className="testmod-btn-sm" onClick={() => void copySessionLink()}>{sessionCopied ? "Tersalin ✓" : "Salin Tautan"}</button>}
            </div>
            <div className="testmod-muted" style={{ fontSize: 10.5, marginTop: 4 }}>Berlaku s.d. {fmtDateTime(effectiveSessionExpires)} · mencakup {pendingOnlineAssignments.length} modul menunggu.</div>
          </>
        ) : (
          <p className="testmod-muted" style={{ margin: "4px 0" }}>Belum ada tautan aktif — klik &quot;Buat Tautan Test&quot; untuk membuat tautan yang otomatis mencakup seluruh modul test online (EQ, Tes Kemampuan Umum, Inventori Preferensi Kerja, Tes Struktur Kemampuan Berpikir).</p>
        )}
        {!readOnly && (
          <div style={{ marginTop: 8, display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="testmod-btn-sm primary" disabled={sessionLinkBusy} onClick={() => void generateSessionLink()}>
              {sessionLinkBusy ? "Membuat…" : effectiveSessionToken && !sessionExpired ? "Perbarui Tautan Test" : "Buat Tautan Test"}
            </button>
            {effectiveSessionToken && !sessionExpired && pendingOnlineAssignments.length > 0 && (
              <button type="button" className="testmod-btn-sm" onClick={sendSessionWa}>Kirim via WhatsApp</button>
            )}
          </div>
        )}
      </div>

      <div className="testmod-session-head" style={{ marginTop: 16 }}>
        <b>Daftar Test &amp; Hasil</b>
        <button type="button" className="testmod-btn-sm" disabled={refreshing} onClick={refreshResults}>
          {refreshing ? "Menyegarkan…" : "↻ Refresh Hasil"}
        </button>
      </div>
      <p className="testmod-muted" style={{ margin: "0 0 10px", fontSize: 11 }}>Hasil test online muncul otomatis begitu kandidat submit — klik &quot;Refresh Hasil&quot; untuk memeriksa tanpa memuat ulang halaman.</p>
      <div className="testmod-list">
        {assignments.map((a) => (
          <div className="testmod-card" key={a.id}>
            <div className="testmod-card-top">
              <span className="testmod-type">{a.test_type}</span>
              <span className={`testmod-badge ${a.mode}`}>{a.mode === "online" ? "Online" : "Offline"}</span>
              <span className={`testmod-pill ${a.status === "selesai" ? "done" : "wait"}`}>{a.status === "selesai" ? "Selesai" : "Menunggu Kandidat"}</span>
              {!readOnly && <button type="button" className="testmod-delete" title="Hapus test ini" onClick={() => void deleteAssignment(a.id)} disabled={deletingId === a.id}>×</button>}
            </div>
            <div className="testmod-card-body">
              {a.mode === "offline" ? (
                <>
                  <div><b>Skor/Nilai:</b> {a.manual_score || "-"}</div>
                  <div className="testmod-muted" style={{ marginTop: 4 }}>{a.manual_note || "Tidak ada catatan."}</div>
                  <div className="testmod-muted" style={{ marginTop: 6, fontSize: 11 }}>Dilaksanakan {fmtDate(a.completed_at)} · diinput manual oleh HCGA</div>
                </>
              ) : a.status === "menunggu" ? (
                <div className="testmod-muted">Bagian dari tautan test gabungan di atas — menunggu kandidat mengerjakan modul ini.</div>
              ) : a.result && a.result.ipsative ? (
                <>
                  <div className="testmod-overall"><span className="testmod-muted" style={{ fontSize: 12 }}>Trait dominan:</span> <b style={{ fontSize: 17 }}>{a.result.dominant.label}</b></div>
                  <div className="testmod-muted" style={{ fontSize: 11, margin: "2px 0 8px" }}>Hasil bersifat ipsatif (preferensi relatif antar dimensi kerja) — dibaca sebagai profil kecenderungan, bukan nilai baik/buruk.</div>
                  {a.result.domains.slice().sort((x, y) => y.score - x.score).map((d) => (
                    <div className="testmod-domain-row" key={d.key}><span>{d.label}</span><span className="testmod-domain-bar"><span style={{ width: `${d.score}%` }} /></span><span>{d.score}</span></div>
                  ))}
                  <div className="testmod-muted" style={{ marginTop: 8, fontSize: 11 }}>Diselesaikan kandidat {fmtDate(a.completed_at)} · profil ini catatan objektif dari sistem, bukan keputusan lulus/tidak — keputusan tetap manual di bagian Kesimpulan &amp; Rekomendasi di bawah.</div>
                </>
              ) : a.result && a.result.disc ? (
                <>
                  <div className="testmod-overall">Profil DISC</div>
                  {a.result.domains.map((d) => (
                    <div className="testmod-domain-row" key={d.key}><span>{d.label}</span><span className="testmod-domain-bar"><span style={{ width: `${d.score}%` }} /></span><span>{d.score}</span></div>
                  ))}
                  <div className="testmod-muted" style={{ marginTop: 8, fontSize: 11 }}>Diselesaikan kandidat {fmtDate(a.completed_at)} · profil ini bukan keputusan lulus/tidak.</div>
                </>
              ) : a.result ? (
                <>
                  <div className="testmod-overall">Skor keseluruhan <b>{a.result.overall}</b><span className="testmod-muted">/100</span></div>
                  {a.result.domains.map((d) => (
                    <div className="testmod-domain-row" key={d.key}><span>{d.label}</span><span className="testmod-domain-bar"><span style={{ width: `${d.score}%` }} /></span><span>{d.score}</span></div>
                  ))}
                  <div className="testmod-muted" style={{ marginTop: 8, fontSize: 11 }}>Diselesaikan kandidat {fmtDate(a.completed_at)} · skor ini catatan objektif dari sistem, bukan keputusan lulus/tidak — keputusan tetap manual di bagian Kesimpulan &amp; Rekomendasi di bawah.</div>
                </>
              ) : null}
            </div>
          </div>
        ))}
        {!assignments.length && <p className="testmod-muted">Belum ada test yang ditugaskan untuk kandidat ini.</p>}
      </div>

      {!readOnly && (showAddForm ? (
        <div className="testmod-add-form">
          <p className="testmod-muted" style={{ margin: "0 0 8px" }}>Untuk hasil test yang dikerjakan secara offline/tertulis di atas kertas (bukan lewat tautan online di atas) — nilainya diinput manual di sini.</p>
          <div className="recruit-field-grid">
            <label>Jenis Test<input value={offlineType} onChange={(e) => setOfflineType(e.target.value)} placeholder="Contoh: Tes Tertulis Kompetensi HCGA" /></label>
            <label>Skor/Nilai<input value={offlineScore} onChange={(e) => setOfflineScore(e.target.value)} placeholder="Contoh: 82" /></label>
            <label>Tanggal Pelaksanaan<input type="date" value={offlineDate} onChange={(e) => setOfflineDate(e.target.value)} /></label>
            <label className="wide">Catatan<textarea rows={2} value={offlineNote} onChange={(e) => setOfflineNote(e.target.value)} /></label>
          </div>
          <div style={{ marginTop: 12, display: "flex", gap: 8 }}>
            <button type="button" className="approve-button" disabled={saving} onClick={() => void submitAddForm()}>{saving ? "Menyimpan…" : "Simpan Test"}</button>
            <button type="button" className="outline-action" onClick={() => { setShowAddForm(false); resetAddForm(); }}>Batal</button>
          </div>
        </div>
      ) : (
        <div style={{ marginTop: 14 }}>
          <button type="button" className="outline-action" onClick={() => setShowAddForm(true)}>+ Tambah Hasil Test Offline/Manual</button>
        </div>
      ))}

      <div className="testmod-conclusion-block">
        <h4>Kesimpulan &amp; Rekomendasi HCGA</h4>
        {hasAnyResult ? (
          <>
            <p className="testmod-muted" style={{ marginTop: -4 }}>Diisi manual oleh HCGA berdasarkan seluruh hasil test di atas — sistem tidak menghitung kelulusan otomatis.</p>
            <div className="recruit-field-grid">
              <label>Kesimpulan
                <select value={conclusionStatus} disabled={readOnly} onChange={(e) => setConclusionStatus(e.target.value as typeof conclusionStatus)}>
                  {TEST_CONCLUSION_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </label>
              <label className="wide">Catatan<textarea rows={3} disabled={readOnly} value={conclusionNote} placeholder="Ringkasan pertimbangan HCGA terhadap seluruh hasil test kandidat ini…" onChange={(e) => setConclusionNote(e.target.value)} /></label>
            </div>
            {candidate.test_concluded_by_name && (
              <p className="testmod-muted" style={{ fontSize: 10.5, marginTop: 6 }}>Terakhir disimpulkan oleh {candidate.test_concluded_by_name} · {fmtDateTime(candidate.test_concluded_at)}</p>
            )}
            {!readOnly && (
              <div style={{ marginTop: 10, display: "flex", alignItems: "center", gap: 10 }}>
                <button type="button" className="approve-button" disabled={savingConclusion} onClick={() => void saveConclusion()}>{savingConclusion ? "Menyimpan…" : "Simpan Kesimpulan"}</button>
                {savedFlag && <span className="testmod-muted">{savedFlag}</span>}
              </div>
            )}
          </>
        ) : (
          <p className="testmod-muted" style={{ marginTop: -4 }}>
            Belum ada hasil test yang bisa disimpulkan — kesimpulan baru bisa diisi setelah minimal satu test selesai (online yang sudah dikerjakan kandidat, atau offline yang diinput manual di atas). Klik &quot;↻ Refresh Hasil&quot; di atas kalau kandidat baru saja menyelesaikan test.
          </p>
        )}
        {!!assignments.length && (
          <div style={{ marginTop: 14 }}>
            <button type="button" className="outline-action" disabled={pdfBusy} onClick={() => void viewTestReportPdf()}>🖨️ Lihat / Cetak Laporan PDF</button>
          </div>
        )}
      </div>

      {pdfViewer && <PdfBiodataViewer title={pdfViewer.title} blobUrl={pdfViewer.blobUrl} fileName={pdfViewer.fileName} onClose={closePdfViewer} />}
    </div>
  );
}
