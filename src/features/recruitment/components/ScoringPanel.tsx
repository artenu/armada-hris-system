// Extracted unchanged from RecruitmentModule.tsx (frontend finalization).
import type { CandidateRow, EmployeeOption, ScoreEntry } from "../types";
import { useState, useMemo, useEffect } from "react";
import { todayIso, computeInterviewAssessment, ASPECT_ORDER, fmtDateTime, RECOMMENDATION_LABEL } from "../utils";
import { recruitment } from "../api/recruitment.ts";
import { InterviewEditDialog } from "../InterviewEditDialog.tsx";

export function ScoringPanel({ candidate, readOnly, employeeOptions, onMessage, onChanged }: { candidate: CandidateRow; readOnly: boolean; employeeOptions: EmployeeOption[]; onMessage: (m: string) => void; onChanged: () => void }) {
  const [starting, setStarting] = useState(false);
  const [editingInterview, setEditingInterview] = useState(false);
  const [hcgaInterviewer, setHcgaInterviewer] = useState("");
  const [userInterviewer, setUserInterviewer] = useState("");
  const [interviewDate, setInterviewDate] = useState(todayIso());
  const [recommendation, setRecommendation] = useState<"direkomendasikan" | "dipertimbangkan_ulang" | "tidak_direkomendasikan">("direkomendasikan");
  const [recommendationTouched, setRecommendationTouched] = useState(false);
  const [followupNote, setFollowupNote] = useState("");
  const [finalizing, setFinalizing] = useState(false);
  const interview = candidate.interview;
  const [hrNotes, setHrNotes] = useState(interview?.hr_notes ?? "");
  const [savingHrNotes, setSavingHrNotes] = useState(false);
  useEffect(() => { setHrNotes(interview?.hr_notes ?? ""); }, [interview?.id]);
  // "Pewawancara HCGA" hanya menampilkan karyawan yang jabatannya HCGA (mis.
  // "STAFF HCGA", "SPV HCGA") - bukan berdasarkan departemen, supaya karyawan
  // lain yang kebetulan berada di departemen HCGA (mis. office boy) tidak ikut
  // muncul. "Pewawancara User / Teknis" tetap menampilkan seluruh karyawan.
  const hcgaEmployeeOptions = useMemo(() => employeeOptions.filter((o) => (o.position_name || "").toLowerCase().includes("hcga")), [employeeOptions]);
  const assessment = useMemo(() => computeInterviewAssessment(interview?.scores ?? []), [interview?.scores]);

  // Begitu semua 10 aspek terisi lengkap, dropdown rekomendasi otomatis
  // mengikuti hasil grid (assessment.suggestedRecommendation) -- KECUALI
  // pewawancara sudah pernah mengubahnya sendiri secara manual
  // (recommendationTouched), supaya override manual tidak tertimpa diam-diam.
  useEffect(() => {
    if (assessment.complete && assessment.suggestedRecommendation && !recommendationTouched) {
      setRecommendation(assessment.suggestedRecommendation);
    }
  }, [assessment.complete, assessment.suggestedRecommendation, recommendationTouched]);

  async function startInterview() {
    if (!hcgaInterviewer || !userInterviewer) { onMessage("Pilih pewawancara HCGA dan User/Teknis terlebih dahulu."); return; }
    setStarting(true);
    const { error } = await recruitment.startInterview(candidate.id, {
      interview_date: interviewDate || null, hcga_interviewer_id: hcgaInterviewer, user_interviewer_id: userInterviewer,
    });
    setStarting(false);
    if (error) { onMessage(error.message); return; }
    onMessage("Sesi interview dimulai.");
    onChanged();
  }
  async function saveScore(scoreId: string, score: number | null, evidence: string) {
    const { error } = await recruitment.saveScore(scoreId, { score, evidence_text: evidence || null });
    if (error) onMessage(error.message);
    else onChanged();
  }
  async function finalize() {
    if (!interview) return;
    setFinalizing(true);
    const { error } = await recruitment.finalizeInterview(interview.id, { recommendation, followup_note: followupNote || null });
    setFinalizing(false);
    if (error) { onMessage(error.message); return; }
    onMessage("Penilaian interview difinalisasi.");
    onChanged();
  }
  async function saveHrNotes() {
    if (!interview) return;
    setSavingHrNotes(true);
    const { error } = await recruitment.saveInterviewHrNotes(interview.id, hrNotes.trim() || null);
    setSavingHrNotes(false);
    if (error) { onMessage(error.message); return; }
    onMessage("Catatan HR disimpan.");
    onChanged();
  }

  if (!interview) {
    return (
      <div className="recruit-detail-panel">
        <p className="recruit-note"><b>Belum ada sesi interview.</b> Menu ini hanya tersedia di HCGA, ditampilkan terpisah dari tabel kandidat biasa, dan setiap skor terhubung ke akun pewawancara sungguhan.</p>
        {!readOnly && (
          <div className="recruit-field-grid">
            <label>Pewawancara HCGA<select value={hcgaInterviewer} onChange={(e) => setHcgaInterviewer(e.target.value)}>
              <option value="">Pilih karyawan</option>{hcgaEmployeeOptions.map((o) => <option key={o.id} value={o.id}>{o.full_name}</option>)}
            </select></label>
            <label>Pewawancara User / Teknis<select value={userInterviewer} onChange={(e) => setUserInterviewer(e.target.value)}>
              <option value="">Pilih karyawan</option>{employeeOptions.map((o) => <option key={o.id} value={o.id}>{o.full_name}</option>)}
            </select></label>
            <label>Tanggal Interview<input type="date" value={interviewDate} onChange={(e) => setInterviewDate(e.target.value)} /></label>
          </div>
        )}
        {!readOnly && <button type="button" className="approve-button" style={{ marginTop: 14 }} disabled={starting} onClick={() => void startInterview()}>{starting ? "Memulai…" : "Mulai Sesi Interview"}</button>}
      </div>
    );
  }

  const sorted = [...interview.scores].sort((a, b) => ASPECT_ORDER.indexOf(a.aspect_key) - ASPECT_ORDER.indexOf(b.aspect_key));
  const hcgaScores = sorted.filter((s) => s.rater_type === "hcga");
  const userScores = sorted.filter((s) => s.rater_type === "user");
  const gradeClass = interview.grade ? `grade-${interview.grade.toLowerCase()}` : "";

  return (
    <div className="recruit-detail-panel">
      {!readOnly && interview.status === "in_progress" && <button type="button" className="outline-action" onClick={() => setEditingInterview(true)}>Ubah jadwal &amp; pewawancara</button>}
      {editingInterview && interview.status === "in_progress" && <InterviewEditDialog interview={interview} employees={employeeOptions} onClose={() => setEditingInterview(false)} onSaved={onChanged} onMessage={onMessage} />}
      <div className="recruit-field-grid">
        <div className="recruit-field-row"><label>Pewawancara HCGA</label><div className="recruit-value">{interview.hcga_interviewer_name || "-"}</div></div>
        <div className="recruit-field-row"><label>Pewawancara User / Teknis</label><div className="recruit-value">{interview.user_interviewer_name || "-"}</div></div>
      </div>
      <div className="recruit-section">
        <h4>Catatan HR</h4>
        {readOnly ? <p className="recruit-note">{interview.hr_notes || "Belum ada catatan."}</p> : <>
          <textarea value={hrNotes} maxLength={5000} rows={3} onChange={(event) => setHrNotes(event.target.value)} aria-label="Catatan HR" />
          <button type="button" className="outline-action" disabled={savingHrNotes} onClick={() => void saveHrNotes()}>Simpan Catatan HR</button>
        </>}
      </div>

      <ScoreSection title="B. Penilaian HCGA (Kepribadian, Motivasi, Kesesuaian Budaya)" rows={hcgaScores} readOnly={readOnly || interview.status === "completed"} onSave={saveScore} />
      <ScoreSection title="C. Penilaian User / Teknis (Atasan Terkait)" rows={userScores} readOnly={readOnly || interview.status === "completed"} onSave={saveScore} />

      {interview.status === "completed" ? (
        <>
          <div className="recruit-score-summary">
            <article><span>HCGA (H)</span><strong>{interview.h_score ?? "-"}</strong></article>
            <article><span>Teknis (T)</span><strong>{interview.t_score ?? "-"}</strong></article>
            <article><span>Nilai Akhir (NA)</span><strong>{interview.na_score ?? "-"}</strong></article>
            <article><span>Grade</span><strong className={gradeClass}>{interview.grade ?? "-"}</strong></article>
          </div>
          {interview.mandatory_met === false && <p className="recruit-note"><b>Catatan:</b> ada aspek dengan skor &lt; 3 — grade A/B tidak dapat direkomendasikan meski nilai akhir memenuhi ambang, sesuai pedoman FR.HCGA.01.03.</p>}
          <div className="recruit-field-grid" style={{ marginTop: 16 }}>
            <div className="recruit-field-row"><label>Rekomendasi Pewawancara</label><div className="recruit-value">{interview.recommendation === "direkomendasikan" ? "☑ Direkomendasikan" : interview.recommendation === "dipertimbangkan_ulang" ? "☑ Dipertimbangkan Ulang" : "☑ Tidak Direkomendasikan"}</div></div>
            <div className="recruit-field-row"><label>Tindak Lanjut / PIC / Target</label><div className="recruit-value">{interview.followup_note || "-"}</div></div>
          </div>
          <div className="recruit-sig-grid">
            <div className="recruit-sig-box"><b>Pewawancara HCGA — {interview.hcga_interviewer_name}</b><small>Difinalisasi {fmtDateTime(interview.finalized_at)}</small></div>
            <div className="recruit-sig-box"><b>Pewawancara User — {interview.user_interviewer_name}</b><small>Difinalisasi {fmtDateTime(interview.finalized_at)}</small></div>
          </div>
        </>
      ) : !readOnly && (
        <>
          <div className="recruit-score-summary">
            <article><span>HCGA (H)</span><strong>{assessment.h !== null ? assessment.h.toFixed(2) : "-"}</strong></article>
            <article><span>Teknis (T)</span><strong>{assessment.t !== null ? assessment.t.toFixed(2) : "-"}</strong></article>
            <article><span>Nilai Akhir (NA)</span><strong>{assessment.na !== null ? assessment.na.toFixed(2) : "-"}</strong></article>
            <article><span>Grade</span><strong className={assessment.grade ? `grade-${assessment.grade.toLowerCase()}` : ""}>{assessment.grade ?? "-"}</strong></article>
          </div>
          {!assessment.complete ? (
            <p className="recruit-note">Pratinjau nilai &amp; rekomendasi akan muncul otomatis setelah 10 aspek terisi lengkap (skor 1-5 + bukti wawancara).</p>
          ) : (
            <>
              {assessment.mandatoryMet === false && <p className="recruit-note"><b>Catatan:</b> ada aspek dengan skor &lt; 3 — grade A/B tidak dapat direkomendasikan meski nilai akhir memenuhi ambang, sesuai pedoman FR.HCGA.01.03.</p>}
              <p className="recruit-note">Saran sistem berdasarkan grid FR.HCGA.01.03: <b>{assessment.suggestedRecommendation ? RECOMMENDATION_LABEL[assessment.suggestedRecommendation] : "-"}</b>. Pewawancara tetap dapat mengubah pilihan di bawah, dengan mencatat alasannya pada kolom Tindak Lanjut.</p>
            </>
          )}
          <div className="recruit-field-grid" style={{ marginTop: 16 }}>
            <label>Rekomendasi Pewawancara<select value={recommendation} onChange={(e) => { setRecommendation(e.target.value as typeof recommendation); setRecommendationTouched(true); }}>
              <option value="direkomendasikan">Direkomendasikan</option>
              <option value="dipertimbangkan_ulang">Dipertimbangkan Ulang</option>
              <option value="tidak_direkomendasikan">Tidak Direkomendasikan</option>
            </select></label>
            <label className="wide">Tindak Lanjut / PIC / Target<input value={followupNote} onChange={(e) => setFollowupNote(e.target.value)} /></label>
          </div>
          <button type="button" className="approve-button" style={{ marginTop: 14 }} disabled={finalizing} onClick={() => void finalize()}>{finalizing ? "Memfinalisasi…" : "Finalisasi Penilaian"}</button>
          <p style={{ fontSize: 11, color: "var(--muted)", marginTop: 8 }}>Semua 10 aspek wajib diisi skor (1-5) beserta bukti wawancara sebelum finalisasi bisa dilakukan.</p>
        </>
      )}
    </div>
  );
}
export function ScoreSection({ title, rows, readOnly, onSave }: { title: string; rows: ScoreEntry[]; readOnly: boolean; onSave: (id: string, score: number | null, evidence: string) => void }) {
  const [local, setLocal] = useState<Record<string, { score: string; evidence: string }>>({});
  return (
    <div className="recruit-section">
      <h4>{title}</h4>
      <div className="recruit-score-grid">
        <div className="h">Aspek</div><div className="h">Skor</div><div className="h">Bukti Wawancara</div>
        {rows.map((s) => {
          const draft = local[s.id] ?? { score: s.score?.toString() ?? "", evidence: s.evidence_text ?? "" };
          return (
            <div key={s.id} style={{ display: "contents" }}>
              <div>{s.aspect_label}</div>
              <div>
                {readOnly ? <b>{s.score ?? "-"}</b> : (
                  <input className="recruit-score-input" type="number" min={1} max={5} value={draft.score}
                    onChange={(e) => setLocal((l) => ({ ...l, [s.id]: { ...draft, score: e.target.value } }))}
                    onBlur={() => onSave(s.id, draft.score ? Number(draft.score) : null, draft.evidence)} />
                )}
              </div>
              <div>
                {readOnly ? (s.evidence_text || "-") : (
                  <input className="recruit-score-evidence" value={draft.evidence} placeholder="Bukti / indikator perilaku"
                    onChange={(e) => setLocal((l) => ({ ...l, [s.id]: { ...draft, evidence: e.target.value } }))}
                    onBlur={() => onSave(s.id, draft.score ? Number(draft.score) : null, draft.evidence)} />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
