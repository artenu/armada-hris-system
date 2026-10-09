"use client";
import { useState } from "react";
import { recruitment } from "../api/recruitment.ts";

type Interview = { id: string; interview_date: string | null; hcga_interviewer_id: string | null; user_interviewer_id: string | null; status: string };
type Employee = { id: string; full_name: string; position_name?: string | null };

export function InterviewEditDialog({ interview, employees, onClose, onSaved, onMessage }: {
  interview: Interview; employees: Employee[]; onClose: () => void; onSaved: () => void; onMessage: (text: string) => void;
}) {
  const [date, setDate] = useState(interview.interview_date?.slice(0, 10) || "");
  const [hcgaId, setHcgaId] = useState(interview.hcga_interviewer_id || "");
  const [userId, setUserId] = useState(interview.user_interviewer_id || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    if (busy || !hcgaId || !userId || interview.status === "completed") return;
    setBusy(true); setError("");
    try {
      const result = await recruitment.updateInterview(interview.id, {
        interview_date: date || null, hcga_interviewer_id: hcgaId, user_interviewer_id: userId,
      });
      if (result.error) { setError(result.error.message); return; }
      onMessage("Jadwal dan pewawancara interview diperbarui."); onSaved(); onClose();
    } finally { setBusy(false); }
  }
  return <div className="modal-backdrop" onMouseDown={() => { if (!busy) onClose(); }}><div className="employee-modal recruit-interview-edit" role="dialog" aria-modal="true" aria-label="Ubah sesi interview" onMouseDown={(event) => event.stopPropagation()}>
    <div className="modal-heading"><div><p className="eyebrow">INTERVIEW KANDIDAT</p><h2>Ubah sesi interview</h2></div><button type="button" disabled={busy} onClick={onClose} aria-label="Tutup">×</button></div>
    <div className="recruit-field-grid"><label>Tanggal interview<input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label><label>Pewawancara HCGA<select value={hcgaId} onChange={(event) => setHcgaId(event.target.value)}><option value="">Pilih karyawan</option>{employees.filter((item) => (item.position_name || "").toLowerCase().includes("hcga") || item.id === hcgaId).map((item) => <option key={item.id} value={item.id}>{item.full_name}</option>)}</select></label><label>Pewawancara User / Teknis<select value={userId} onChange={(event) => setUserId(event.target.value)}><option value="">Pilih karyawan</option>{employees.map((item) => <option key={item.id} value={item.id}>{item.full_name}</option>)}</select></label></div>
    {error && <div className="request-feedback" role="alert">{error}</div>}
    <div className="modal-actions"><button type="button" disabled={busy} onClick={onClose}>Batal</button><button type="button" className="approve-button" disabled={busy || !hcgaId || !userId} onClick={() => void save()}>{busy ? "Menyimpan…" : "Simpan perubahan"}</button></div>
  </div></div>;
}
