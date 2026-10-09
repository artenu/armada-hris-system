"use client";
import { useEffect, useState } from "react";
import { payrollApi } from "../api/payroll.ts";
import type { Payslip } from "../types.ts";
import { useFocusPolling } from "../../../shared/useFocusPolling.ts";

const money = (value: unknown) => `Rp ${Number(value || 0).toLocaleString("id-ID")}`;

export function PayslipWorkspace() {
  const [rows, setRows] = useState<Payslip[]>([]);
  const [selected, setSelected] = useState("");
  const [showSalary, setShowSalary] = useState(false);
  const [message, setMessage] = useState("");
  async function reload() {
    const { data, error } = await payrollApi.slips();
    if (error) { setMessage(error.message); return; }
    const next = data || [];
    setRows(next);
    setSelected((current) => next.some((row) => row.result_id === current) ? current : next[0]?.result_id || "");
  }
  useEffect(() => { void reload(); }, []);
  useFocusPolling(reload);
  const slip = rows.find((r) => r.result_id === selected);
  return <div className="payroll-page"><div className="employee-titlebar"><div><p className="eyebrow">EMPLOYEE SELF-SERVICE</p><h1>Slip Gaji</h1><p>Slip yang telah disetujui untuk akun Anda</p></div></div>
    {message && <div className="request-feedback" role="status">{message}</div>}
    <section className="standalone-v17-panel"><label>Periode <select value={selected} onChange={(e) => { setSelected(e.target.value); setShowSalary(false); }}><option value="">Pilih periode</option>{rows.map((r) => <option key={r.result_id} value={r.result_id}>{r.period_start} – {r.period_end} · {r.status}</option>)}</select></label>
      {!rows.length && <p>Slip gaji yang disetujui belum tersedia.</p>}
      {slip && <><button type="button" className="outline-action" onClick={() => setShowSalary(!showSalary)}>{showSalary ? "Sembunyikan nominal" : "Lihat nominal"}</button><div className="payroll-slip-grid">{[["Penghasilan bruto", slip.gross_income], ["PPh21", slip.pph21_amount], ["BPJS Kesehatan", slip.bpjs_health_amount], ["BPJS Ketenagakerjaan", slip.bpjs_employment_amount], ["Deposit", slip.deposit_amount], ["Kasbon", slip.cash_advance], ["Total potongan", slip.total_deduction], ["Gaji bersih", slip.net_pay]].map(([label, value]) => <div key={String(label)}><span>{label}</span><strong>{showSalary ? money(value) : "Rp x.xxx.xxx"}</strong></div>)}</div><p>Transfer: {slip.bank_name || "—"} · {slip.bank_account_masked || "—"}</p></>}
    </section></div>;
}
