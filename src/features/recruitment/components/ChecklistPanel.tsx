// Extracted unchanged from RecruitmentModule.tsx (frontend finalization).
import type { CandidateRow, ChecklistEntry } from "../types";
import { useState } from "react";
import { recruitment } from "../api/recruitment.ts";

export function ChecklistPanel({ candidate, readOnly, onMessage, onChanged }: { candidate: CandidateRow; readOnly: boolean; onMessage: (m: string) => void; onChanged: () => void }) {
  const [savingId, setSavingId] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  async function setStatus(row: ChecklistEntry, status: "lengkap" | "belum" | "na") {
    setSavingId(row.id);
    const { error } = await recruitment.documentStatus(row.id, { status, note: notes[row.id] ?? row.note });
    setSavingId(null);
    if (error) { onMessage(error.message); return; }
    onChanged();
  }
  return (
    <div className="recruit-detail-panel">
      <table className="recruit-mini-table">
        <thead><tr><th>No.</th><th>Dokumen</th><th>Status</th><th>Keterangan</th></tr></thead>
        <tbody>
          {candidate.checklist.map((row, i) => (
            <tr key={row.id}>
              <td>{i + 1}</td>
              <td>{row.document_name}</td>
              <td>
                {readOnly ? (
                  <span className={`recruit-checklist-status ${row.status}`}>{row.status === "lengkap" ? "Lengkap" : row.status === "belum" ? "Belum" : "N/A"}</span>
                ) : (
                  <select className={`recruit-checklist-status ${row.status}`} value={row.status} disabled={savingId === row.id} onChange={(e) => void setStatus(row, e.target.value as "lengkap" | "belum" | "na")}>
                    <option value="lengkap">Lengkap</option><option value="belum">Belum</option><option value="na">N/A</option>
                  </select>
                )}
              </td>
              <td>
                {readOnly ? (row.note || "-") : (
                  <input defaultValue={row.note || ""} placeholder="Keterangan (opsional)" onChange={(e) => setNotes((n) => ({ ...n, [row.id]: e.target.value }))} onBlur={() => void setStatus(row, row.status)} />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
