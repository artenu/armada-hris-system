import { useState } from "react";
import type { CandidateRow } from "../types";
import { recruitment } from "../api/recruitment.ts";

export function InterviewSchedulePanel({ candidate, readOnly, onMessage, onChanged }: {
  candidate: CandidateRow; readOnly: boolean; onMessage: (message: string) => void; onChanged: () => void;
}) {
  const [jenis, setJenis] = useState<"test" | "wawancara">(candidate.interview_schedule_jenis ?? "wawancara");
  const [date, setDate] = useState(candidate.interview_schedule_date ?? "");
  const [time, setTime] = useState(candidate.interview_schedule_time?.slice(0, 5) ?? "");
  const [mode, setMode] = useState<"online" | "offline">(candidate.interview_schedule_mode ?? "offline");
  const [saving, setSaving] = useState(false);
  const scheduled = !!candidate.interview_schedule_date;

  async function save() {
    if (!date || !time) { onMessage("Isi tanggal dan jam jadwal terlebih dahulu."); return; }
    setSaving(true);
    const { error } = await recruitment.setInterviewSchedule(candidate.id, { jenis, date, time, mode });
    setSaving(false);
    if (error) { onMessage(error.message); return; }
    onMessage("Jadwal kandidat disimpan.");
    onChanged();
  }

  async function setOutcome(outcome: "selesai" | "tidak_hadir") {
    setSaving(true);
    const { error } = await recruitment.setInterviewOutcome(candidate.id, outcome);
    setSaving(false);
    if (error) { onMessage(error.message); return; }
    onMessage(outcome === "selesai" ? "Kehadiran selesai dicatat." : "Ketidakhadiran dicatat.");
    onChanged();
  }

  return <div className="recruit-detail-panel">
    <h4>Jadwal Test / Wawancara</h4>
    {scheduled && <p className="recruit-note">Jadwal tersimpan: <b>{candidate.interview_schedule_jenis === "test" ? "Test" : "Wawancara"}</b> pada {candidate.interview_schedule_date} {candidate.interview_schedule_time?.slice(0, 5) ?? ""} ({candidate.interview_schedule_mode === "online" ? "Online" : "Offline"}). Hasil: <b>{candidate.interview_schedule_outcome === "selesai" ? "Selesai" : candidate.interview_schedule_outcome === "tidak_hadir" ? "Tidak hadir" : "Menunggu"}</b>.</p>}
    {!readOnly && <>
      <div className="recruit-field-grid">
        <label>Jenis<select value={jenis} onChange={(event) => setJenis(event.target.value as typeof jenis)}><option value="test">Test</option><option value="wawancara">Wawancara</option></select></label>
        <label>Tanggal<input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
        <label>Jam<input type="time" value={time} onChange={(event) => setTime(event.target.value)} /></label>
        <label>Mode<select value={mode} onChange={(event) => setMode(event.target.value as typeof mode)}><option value="offline">Offline</option><option value="online">Online</option></select></label>
      </div>
      <button type="button" className="approve-button" disabled={saving} onClick={() => void save()}>Simpan Jadwal</button>
      {scheduled && <div className="employee-row-actions" style={{ marginTop: 12 }}>
        <button type="button" className="outline-action" disabled={saving} onClick={() => void setOutcome("selesai")}>Tandai Selesai</button>
        <button type="button" className="outline-action" disabled={saving} onClick={() => void setOutcome("tidak_hadir")}>Tandai Tidak Hadir</button>
      </div>}
    </>}
  </div>;
}
