"use client";
import { useState } from "react";
import { payrollApi } from "../api/payroll.ts";
import type { PayrollDetail } from "../types.ts";

type Override = { payroll_result_id?: string; pph_mode?: string; pph_manual_amount?: number; lateness_mode?: string; lateness_occurrences?: number; lateness_manual_amount?: number; reason?: string };

export function PayrollEmployeeActions({ row, runId, editable, busy, override, mutate }: {
  row: PayrollDetail; runId: string; editable: boolean; busy: boolean; override?: Override;
  mutate: (action: () => ReturnType<typeof payrollApi.calculate>, success: string) => Promise<boolean>;
}) {
  const [dialog, setDialog] = useState<"remove" | "override" | null>(null);
  const [reason, setReason] = useState("");
  const [pphMode, setPphMode] = useState("employee");
  const [pphAmount, setPphAmount] = useState("");
  const [lateMode, setLateMode] = useState("system");
  const [lateCount, setLateCount] = useState("");
  const [lateAmount, setLateAmount] = useState("");
  function openOverride() {
    setPphMode(override?.pph_mode || "employee"); setPphAmount(String(override?.pph_manual_amount ?? ""));
    setLateMode(override?.lateness_mode || "system"); setLateCount(String(override?.lateness_occurrences ?? ""));
    setLateAmount(String(override?.lateness_manual_amount ?? "")); setReason(""); setDialog("override");
  }
  async function submit() {
    if (!dialog || busy || reason.trim().length < 5) return;
    const action = dialog === "remove"
      ? () => payrollApi.removeEmployee({ p_run_id: runId, p_employee_id: row.employee_id, p_reason: reason.trim() })
      : () => payrollApi.override({ p_result_id: row.id, p_pph_mode: pphMode,
          p_pph_manual_amount: pphMode === "manual" ? Number(pphAmount) : null,
          p_lateness_mode: lateMode, p_lateness_occurrences: lateMode === "occurrences" ? Number(lateCount) : null,
          p_lateness_manual_amount: lateMode === "manual" ? Number(lateAmount) : null, p_reason: reason.trim() });
    if (await mutate(action, dialog === "remove" ? `${row.full_name} dikeluarkan dari roster.` : `Override ${row.full_name} disimpan.`)) { setDialog(null); setReason(""); }
  }
  if (!editable) return null;
  return <>
    <button type="button" className="outline-action" disabled={busy} onClick={openOverride}>Override</button>
    <button type="button" className="reject-button" disabled={busy} onClick={() => { setReason(""); setDialog("remove"); }}>Keluarkan</button>
    {dialog && <div className="modal-backdrop" onMouseDown={() => { if (!busy) setDialog(null); }}><div className="employee-modal payroll-action-dialog" role="dialog" aria-modal="true" aria-label={dialog === "remove" ? "Keluarkan karyawan dari payroll" : "Override payroll"} onMouseDown={(e) => e.stopPropagation()}>
      <div className="modal-heading"><div><p className="eyebrow">{dialog === "remove" ? "ROSTER PAYROLL" : "OVERRIDE TERKONTROL"}</p><h2>{row.full_name}</h2><small>{row.employee_no}</small></div><button disabled={busy} onClick={() => setDialog(null)} aria-label="Tutup">×</button></div>
      {dialog === "remove" ? <p>Karyawan ini akan dikeluarkan dari draft payroll periode yang dipilih. Perubahan dicatat dalam histori.</p> : <div className="override-grid"><label>PPh21<select value={pphMode} onChange={(e) => setPphMode(e.target.value)}><option value="employee">Dibebankan ke karyawan</option><option value="company">Ditanggung perusahaan</option><option value="manual">Nominal manual</option></select></label>{pphMode === "manual" && <label>Nominal PPh manual<input type="number" min="0" value={pphAmount} onChange={(e) => setPphAmount(e.target.value)} /></label>}<label>Denda keterlambatan<select value={lateMode} onChange={(e) => setLateMode(e.target.value)}><option value="system">Ikuti sistem</option><option value="waived">Bebaskan denda</option><option value="occurrences">Jumlah kejadian</option><option value="manual">Nominal manual</option></select></label>{lateMode === "occurrences" && <label>Jumlah kejadian<input type="number" min="0" max={row.chargeable_late_occurrences ?? undefined} value={lateCount} onChange={(e) => setLateCount(e.target.value)} /></label>}{lateMode === "manual" && <label>Nominal denda<input type="number" min="0" value={lateAmount} onChange={(e) => setLateAmount(e.target.value)} /></label>}</div>}
      <label>Alasan perubahan<textarea required minLength={5} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Wajib diisi untuk audit payroll" /></label>
      <div className="modal-actions"><button disabled={busy} onClick={() => setDialog(null)}>Batal</button><button className={dialog === "remove" ? "reject-button" : "approve-button"} disabled={busy || reason.trim().length < 5 || (dialog === "override" && ((pphMode === "manual" && pphAmount === "") || (lateMode === "manual" && lateAmount === "") || (lateMode === "occurrences" && lateCount === "")))} onClick={() => void submit()}>{busy ? "Memproses…" : dialog === "remove" ? "Keluarkan karyawan" : "Simpan & Hitung Ulang"}</button></div>
    </div></div>}
  </>;
}
