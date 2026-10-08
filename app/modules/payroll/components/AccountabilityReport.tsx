"use client";
import { useEffect, useState, type FormEvent } from "react";
import { payrollApi } from "../api/payroll.ts";

const fields = [["uraian", "Uraian"], ["prepared_by_name", "Disiapkan oleh"], ["prepared_by_title", "Jabatan penyiap"], ["approved_by_name", "Disetujui oleh"], ["approved_by_title", "Jabatan penyetuju"]] as const;

export function AccountabilityReport({ runId, readOnly = false }: { runId: string; readOnly?: boolean }) {
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [attachments, setAttachments] = useState<Array<Record<string, unknown>>>([]);
  const [superseded, setSuperseded] = useState(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { let active = true; void payrollApi.accountability({ p_run_id: runId }).then(({ data, error }) => {
    if (!active) return;
    if (error) { setMessage(error.message); return; }
    setDraft(Object.fromEntries(fields.map(([key]) => [key, String(data?.report?.[key] ?? "")])));
    setAttachments(data?.attachments || []); setSuperseded(data?.superseded_count || 0);
  }); return () => { active = false; }; }, [runId]);
  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true); setMessage("");
    const result = await payrollApi.saveAccountability({ p_run_id: runId, p_payload: draft });
    setBusy(false); setMessage(result.error?.message || "Laporan pertanggungjawaban tersimpan.");
  }
  return <section className="standalone-v17-panel"><h2>Laporan pertanggungjawaban</h2><p>Revisi terdahulu: {superseded}. Lampiran lama ditampilkan sebagai metadata; operasi berkas mengikuti migrasi storage berikutnya.</p>
    <form className="payroll-compensation-grid" onSubmit={(e) => void save(e)}>{fields.map(([key, label]) => <label key={key}>{label}{key === "uraian" ? <textarea readOnly={readOnly} value={draft[key] || ""} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} /> : <input readOnly={readOnly} value={draft[key] || ""} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} />}</label>)}{!readOnly && <button disabled={busy}>Simpan laporan</button>}</form>
    {attachments.length > 0 && <ul>{attachments.map((a, i) => <li key={String(a.id || i)}>{String(a.file_name || "Lampiran")}</li>)}</ul>}
    {message && <div className="request-feedback" role="status">{message}</div>}
  </section>;
}
