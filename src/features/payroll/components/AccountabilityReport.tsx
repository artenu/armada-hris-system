"use client";
import { useEffect, useState, type FormEvent } from "react";
import { payrollApi } from "../api/payroll.ts";

const fields = [["uraian", "Uraian"], ["prepared_by_name", "Disiapkan oleh"], ["prepared_by_title", "Jabatan penyiap"], ["approved_by_name", "Disetujui oleh"], ["approved_by_title", "Jabatan penyetuju"]] as const;
const REQUIRED_FIELDS = new Set<string>(["uraian", "prepared_by_name"]);

export function AccountabilityReport({ runId, readOnly = false }: { runId: string; readOnly?: boolean }) {
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [attachments, setAttachments] = useState<Array<Record<string, unknown>>>([]);
  const [superseded, setSuperseded] = useState(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function reload(active = true) { const { data, error } = await payrollApi.accountability({ p_run_id: runId });
    if (!active) return;
    if (error) { setMessage(error.message); return; }
    setDraft(Object.fromEntries(fields.map(([key]) => [key, String(data?.report?.[key] ?? "")])));
    setAttachments(data?.attachments || []); setSuperseded(data?.superseded_count || 0);
  }
  useEffect(() => { let active = true; void reload(active); return () => { active = false; }; }, [runId]);
  async function save(e: FormEvent) {
    e.preventDefault();
    // An all-empty report was accepted and stored as a revision.
    const missing = fields.filter(([key]) => REQUIRED_FIELDS.has(key) && !(draft[key] || "").trim()).map(([, label]) => label);
    if (missing.length) { setMessage(`Lengkapi ${missing.join(" dan ")} sebelum menyimpan laporan.`); return; }
    setBusy(true); setMessage("");
    const result = await payrollApi.saveAccountability({ p_run_id: runId, p_payload: draft });
    setBusy(false); setMessage(result.error?.message || "Laporan pertanggungjawaban tersimpan.");
    if (!result.error) await reload();
  }
  async function upload(file: File) {
    setBusy(true); setMessage("");
    try { const result = await payrollApi.uploadAttachment(runId, file); setMessage(result.error?.message || "Lampiran tersimpan."); if (!result.error) await reload(); }
    finally { setBusy(false); }
  }
  async function open(id: string) {
    const result = await payrollApi.attachmentLink({ p_run_id: runId, p_attachment_id: id, download: false });
    if (result.error) setMessage(result.error.message);
    else if (result.data?.url) window.open(result.data.url, "_blank", "noopener,noreferrer");
  }
  async function remove(id: string) {
    setBusy(true); setMessage("");
    try { const result = await payrollApi.deleteAttachment({ p_run_id: runId, p_attachment_id: id }); setMessage(result.error?.message || "Lampiran dihapus."); if (!result.error) await reload(); }
    finally { setBusy(false); }
  }
  return <section className="standalone-v17-panel"><h2>Laporan pertanggungjawaban</h2><p>Revisi terdahulu: {superseded}.</p>
    <form className="payroll-compensation-grid" onSubmit={(e) => void save(e)}>{fields.map(([key, label]) => <label key={key}>{label}{key === "uraian" ? <textarea readOnly={readOnly} value={draft[key] || ""} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} /> : <input readOnly={readOnly} value={draft[key] || ""} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} />}</label>)}{!readOnly && <button disabled={busy}>Simpan laporan</button>}</form>
    {!readOnly && <label>Lampiran (PDF, gambar, atau DOCX; maksimal 10 MB)<input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.docx" disabled={busy} onChange={(e) => { const file = e.target.files?.[0]; if (file) void upload(file); e.target.value = ""; }} /></label>}
    {attachments.length > 0 && <ul>{attachments.map((a, i) => <li key={String(a.id || i)}>{String(a.file_name || "Lampiran")} <button type="button" onClick={() => void open(String(a.id))}>Buka</button>{!readOnly && <button type="button" disabled={busy} onClick={() => void remove(String(a.id))}>Hapus</button>}</li>)}</ul>}
    {message && <div className="request-feedback" role="status">{message}</div>}
  </section>;
}
