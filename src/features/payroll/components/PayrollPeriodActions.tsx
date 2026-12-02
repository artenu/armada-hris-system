"use client";
import { useState } from "react";
import { payrollApi } from "../api/payroll.ts";
import type { PayrollRun } from "../types.ts";
import { payrollStatusLabel, periodActions } from "./periodActionRules.ts";

function nextMonth(value: string) {
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  const next = new Date(Date.UTC(year, month, day));
  return next.toISOString().slice(0, 10);
}

export function PayrollPeriodActions({ run, step, busy, mutate, reload, setMessage }: {
  run: PayrollRun; step?: string; busy: boolean;
  mutate: (action: () => ReturnType<typeof payrollApi.calculate>, success: string) => Promise<boolean>;
  reload: (preferred?: string) => Promise<void>; setMessage: (message: string) => void;
}) {
  const [dialog, setDialog] = useState<"unvalidate" | "delete" | "clone" | "revision" | null>(null);
  const [reason, setReason] = useState("");
  const [working, setWorking] = useState(false);
  const available = periodActions(run.status, step);
  const revisionTargets: Record<string, { value: string; label: string }> = {
    reviewing: { value: "roster_checked", label: "Kembali ke Hitung Ulang" },
    roster_checked: { value: "policy_set", label: "Kembali ke Roster" },
    policy_set: { value: "copied", label: "Kembali ke PPh" },
  };
  const target = revisionTargets[step || ""];
  async function confirm() {
    if (!dialog || working || busy) return;
    if (dialog === "revision" && (!target || reason.trim().length < 5)) return;
    setWorking(true);
    try {
      if (dialog === "clone") {
        const result = await payrollApi.clone({ p_source_run_id: run.payroll_run_id,
          p_target_start: nextMonth(run.period_start), p_target_end: nextMonth(run.period_end) });
        if (result.error) { setMessage(result.error.message); return; }
        const data = result.data as { target_run_id?: string; employee_count?: number } | null;
        await reload(data?.target_run_id);
        setMessage(`Draft payroll hasil salinan dibuat untuk ${data?.employee_count ?? 0} karyawan.`);
      } else {
        const action = dialog === "unvalidate"
          ? () => payrollApi.unvalidate({ p_run_id: run.payroll_run_id, p_reason: "Batalkan validasi oleh HCGA" })
          : dialog === "delete"
            ? () => payrollApi.deleteDraft({ p_run_id: run.payroll_run_id })
            : () => payrollApi.revisionStep({ p_run_id: run.payroll_run_id, p_step: target.value, p_reason: reason.trim() });
        const ok = await mutate(action, dialog === "delete" ? "Draft payroll dihapus." : dialog === "revision" ? "Tahap koreksi payroll diperbarui." : "Validasi payroll dibatalkan.");
        if (!ok) return;
      }
      setDialog(null); setReason("");
    } finally { setWorking(false); }
  }
  return <>
    <div className="payroll-actions" aria-label="Aksi periode payroll">
      {available.cancelValidation && <button disabled={busy} onClick={() => setDialog("unvalidate")}>Batalkan validasi</button>}
      {available.revise && target && <button disabled={busy} onClick={() => setDialog("revision")}>{target.label}</button>}
      {available.clone && <button disabled={busy} onClick={() => setDialog("clone")}>Salin periode berikutnya</button>}
      {available.deleteDraft && <button className="reject-button" disabled={busy} onClick={() => setDialog("delete")}>Hapus Draft &amp; Buat Ulang</button>}
    </div>
    {dialog && <div className="modal-backdrop" onMouseDown={() => { if (!working) setDialog(null); }}>
      <div className="employee-modal payroll-action-dialog" role="dialog" aria-modal="true" aria-label="Konfirmasi aksi payroll" onMouseDown={(event) => event.stopPropagation()}>
        <div className="modal-heading"><div><p className="eyebrow">AKSI PERIODE</p><h2>{dialog === "delete" ? "Hapus draft payroll" : dialog === "clone" ? "Salin periode payroll" : dialog === "revision" ? "Koreksi tahap payroll" : "Batalkan validasi"}</h2></div><button type="button" disabled={working} onClick={() => setDialog(null)} aria-label="Tutup">×</button></div>
        <p>Periode {run.period_start} s.d. {run.period_end} · Status {payrollStatusLabel(run.status)}.</p>
        {dialog === "delete" && <p>Seluruh rincian draft periode ini akan dihapus dan perlu dibuat ulang.</p>}
        {dialog === "clone" && <p>Draft periode {nextMonth(run.period_start)} s.d. {nextMonth(run.period_end)} akan dibuat dari periode ini. Server menentukan periode final sesuai siklus 26–25.</p>}
        {dialog === "revision" && <label>Alasan koreksi<input required minLength={5} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Alasan perubahan tahap" /></label>}
        <div className="modal-actions"><button type="button" disabled={working} onClick={() => setDialog(null)}>Batal</button><button type="button" className={dialog === "delete" ? "reject-button" : "approve-button"} disabled={busy || working || (dialog === "revision" && reason.trim().length < 5)} onClick={() => void confirm()}>{working ? "Memproses…" : "Konfirmasi"}</button></div>
      </div>
    </div>}
  </>;
}
