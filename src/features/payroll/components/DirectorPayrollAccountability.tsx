"use client";
import { useState } from "react";
import { payrollApi } from "../api/payroll.ts";

type FinalRun = { payroll_run_id?: string; id?: string; period_start?: string; period_end?: string; status?: string };
type Row = { employee_no: string; full_name: string; company: string; net_pay: number };
const money = (value: number) => `Rp ${Number(value || 0).toLocaleString("id-ID")}`;

export function DirectorPayrollAccountability({ runs }: { runs: FinalRun[] }) {
  const [selected, setSelected] = useState<FinalRun | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function open(run: FinalRun) {
    const id = run.payroll_run_id || run.id;
    if (!id || busy) return;
    setBusy(true); setMessage("");
    try {
      const result = await payrollApi.directorAccountability({ p_payroll_run_id: id });
      if (result.error) { setMessage(result.error.message); return; }
      setRows(result.data || []); setSelected(run);
    } finally { setBusy(false); }
  }
  return <>
    {message && <div className="request-feedback" role="status">{message}</div>}
    <section className="standalone-v17-panel"><h2>Pertanggungjawaban payroll</h2><p>Rincian yang diizinkan untuk Direktur, tanpa rekening dan PPh per orang.</p>
      <div className="payroll-table-scroll"><table><thead><tr><th>Periode</th><th>Status</th><th>Aksi</th></tr></thead><tbody>{runs.map((run, index) => <tr key={run.payroll_run_id || run.id || index}><td>{run.period_start} – {run.period_end}</td><td>{run.status}</td><td><button className="outline-action" disabled={busy || !(run.payroll_run_id || run.id)} onClick={() => void open(run)}>Lihat pertanggungjawaban</button></td></tr>)}</tbody></table></div>
      {!runs.length && <p>Belum ada periode final.</p>}
    </section>
    {selected && <div className="modal-backdrop" onMouseDown={() => setSelected(null)}><div className="employee-modal payroll-director-accountability" role="dialog" aria-modal="true" aria-label="Pertanggungjawaban payroll Direktur" onMouseDown={(e) => e.stopPropagation()}><div className="modal-heading"><div><p className="eyebrow">LAPORAN DIREKTUR</p><h2>Pertanggungjawaban payroll</h2><small>{selected.period_start} – {selected.period_end} · {selected.status}</small></div><button onClick={() => setSelected(null)} aria-label="Tutup">×</button></div><div className="payroll-table-scroll"><table><thead><tr><th>No. karyawan</th><th>Nama</th><th>Perusahaan</th><th>Netto</th></tr></thead><tbody>{rows.map((row, index) => <tr key={`${row.employee_no}-${index}`}><td>{row.employee_no}</td><td>{row.full_name}</td><td>{row.company}</td><td>{money(row.net_pay)}</td></tr>)}</tbody></table></div>{!rows.length && <p>Belum ada rincian untuk periode ini.</p>}</div></div>}
  </>;
}
