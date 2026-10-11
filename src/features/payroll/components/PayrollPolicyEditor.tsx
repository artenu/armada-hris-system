"use client";
import { useEffect, useState, type FormEvent } from "react";
import { payrollApi } from "../api/payroll.ts";

export function PayrollPolicyEditor({ policy, onSaved }: { policy: Record<string, unknown> | null; onSaved: () => void }) {
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (policy) setDraft(Object.fromEntries(Object.entries(policy).map(([k, v]) => [k, String(v ?? "")]))); }, [policy]);
  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true); setMessage("");
    const payload = Object.fromEntries(["cutoff_start_day","cutoff_end_day","standard_work_days","probation_months","contract_max_years"].map(k => [k, Number(draft[k])])) as Record<string, unknown>;
    payload.full_month_when_inactive_on_period_end = draft.full_month_when_inactive_on_period_end === "true";
    payload.proration_basis = draft.proration_basis;
    const result = await payrollApi.updatePolicy({ p_payload: payload });
    setBusy(false); setMessage(result.error?.message || "Kebijakan payroll tersimpan.");
    if (!result.error) onSaved();
  }
  if (!policy) return null;
  const numberField = (key: string, label: string, min = 0, max?: number) => <label key={key}>{label}<input required type="number" min={min} max={max} value={draft[key] || ""} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} /></label>;
  return <section className="standalone-v17-panel"><h2>Pengaturan payroll</h2><form className="payroll-compensation-grid" onSubmit={(e) => void save(e)}>{numberField("cutoff_start_day","Tanggal awal cut off",1,31)}{numberField("cutoff_end_day","Tanggal akhir cut off",1,31)}{numberField("standard_work_days","Hari kerja standar",1)}{numberField("probation_months","Masa percobaan (bulan)",1,12)}{numberField("contract_max_years","Batas kontrak (tahun)",1,10)}<label>Prorata<select value={draft.proration_basis || ""} onChange={(e) => setDraft({ ...draft, proration_basis: e.target.value })}><option value="attendance_present_excluding_off">Kehadiran tanpa OFF</option><option value="calendar_days">Hari kalender</option><option value="work_days">Hari kerja</option></select></label><label>Gaji penuh pada akhir periode nonaktif<select value={draft.full_month_when_inactive_on_period_end || "true"} onChange={(e) => setDraft({ ...draft, full_month_when_inactive_on_period_end: e.target.value })}><option value="true">Ya</option><option value="false">Tidak</option></select></label><button disabled={busy}>Simpan pengaturan</button></form>{message && <div className="request-feedback" role="status">{message}</div>}</section>;
}
