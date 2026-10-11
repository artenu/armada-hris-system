"use client";
import { useEffect, useState } from "react";
import { payrollApi } from "../api/payroll.ts";
import type { Payslip } from "../types.ts";
import { useFocusPolling } from "../../../hooks/useFocusPolling.ts";
import { standaloneAuthClient, type StandaloneProfile } from "../../../lib/api/apiClient.ts";
import { PayslipDocument } from "./PayslipDocument.tsx";
import { downloadPayslipPng } from "./payslipPng.ts";


export function PayslipWorkspace() {
  const [rows, setRows] = useState<Payslip[]>([]);
  const [selected, setSelected] = useState("");
  const [showSalary, setShowSalary] = useState(false);
  const [employee, setEmployee] = useState<StandaloneProfile["employee"]>(null);
  const [message, setMessage] = useState("");
  async function reload() {
    const { data, error } = await payrollApi.slips();
    if (error) { setMessage(error.message); return; }
    const next = data || [];
    setRows(next);
    setSelected((current) => next.some((row) => row.result_id === current) ? current : next[0]?.result_id || "");
  }
  useEffect(() => { void reload(); void standaloneAuthClient.getProfile().then(profile => setEmployee(profile.employee)).catch(() => {}); }, []);
  useFocusPolling(reload);
  const slip = rows.find((r) => r.result_id === selected);
  return <div className="payroll-page payslip-page">
    <div className="employee-titlebar"><div><p className="eyebrow">SLIP GAJI</p><h1>Penghasilan saya</h1><p>Proforma tersedia setelah payroll disetujui. Slip final diterbitkan setelah transfer.</p></div>
      {slip && <div className="payslip-export-actions no-print"><button type="button" className="outline-action" onClick={() => downloadPayslipPng(slip, employee)}>Unduh PNG</button><button type="button" className="outline-action" onClick={() => { setShowSalary(true); requestAnimationFrame(() => requestAnimationFrame(() => window.print())); }}>Cetak / Simpan PDF</button></div>}</div>
    {message && <div className="request-feedback" role="status">{message}</div>}
    {!slip ? <div className="ess-empty">Slip gaji belum tersedia. Slip akan muncul setelah payroll disetujui.</div> : <div className="payslip-layout">
      <aside className="payslip-history no-print"><h2>Riwayat penghasilan</h2>{rows.map(row => <button type="button" key={row.result_id} className={row.result_id === selected ? "active" : ""} onClick={() => { setSelected(row.result_id); setShowSalary(false); }}><span>{new Date(row.period_end + "T00:00:00").toLocaleDateString("id-ID", { month: "long", year: "numeric" })}</span><small>{row.status === "paid" ? "Slip gaji terbit" : "Proforma tersedia"}</small></button>)}</aside>
      <PayslipDocument slip={slip} employee={employee} revealed={showSalary} onReveal={() => setShowSalary(value => !value)} />
    </div>}
  </div>;
}
