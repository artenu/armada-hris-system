"use client";
import { useEffect, useState } from "react";
import { hcga } from "../../../lib/api/hcga.ts";
import { payrollApi } from "../api/payroll.ts";

type Grant = { id: string; employee_id: string; employee_name: string; employee_no: string; view_type: "PPH21" | "ENTITY_BREAKDOWN" };
type Employee = { id: string; full_name: string; employee_no?: string };

export function PayrollReportGrants() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Grant[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [employeeId, setEmployeeId] = useState("");
  const [kind, setKind] = useState<Grant["view_type"]>("PPH21");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function load() {
    const result = await payrollApi.reportGrants();
    if (result.error) setMessage(result.error.message);
    else setItems(result.data?.items || []);
  }
  useEffect(() => { if (!open) return; void load(); void hcga.employeeOptions().then((result) => {
    if (result.error) setMessage(result.error.message);
    else setEmployees((result.data?.items || []) as Employee[]);
  }); }, [open]);
  async function save(grant: boolean, id = employeeId, viewType = kind) {
    if (busy || !id) return;
    setBusy(true); setMessage("");
    try {
      const result = await payrollApi.setReportGrant({ p_employee_id: id, p_view_type: viewType, p_grant: grant });
      if (result.error) { setMessage(result.error.message); return; }
      await load();
      setMessage(grant ? "Akses laporan diberikan." : "Akses laporan dicabut.");
    } finally { setBusy(false); }
  }
  return <section className="standalone-v17-panel payroll-grants">
    <div className="payroll-table-heading"><div><h2>Akses laporan payroll</h2><p>Hak PPh21 dan rincian entitas dikelola oleh HCGA.</p></div><button className="outline-action" onClick={() => setOpen((value) => !value)}>{open ? "Tutup" : "Kelola akses"}</button></div>
    {open && <>
      {message && <div className="request-feedback" role="status">{message}</div>}
      <div className="payroll-grant-form"><label>Karyawan<select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}><option value="">Pilih karyawan</option>{employees.map((item) => <option key={item.id} value={item.id}>{item.employee_no} · {item.full_name}</option>)}</select></label><label>Jenis laporan<select value={kind} onChange={(e) => setKind(e.target.value as Grant["view_type"])}><option value="PPH21">PPh21</option><option value="ENTITY_BREAKDOWN">Rincian entitas</option></select></label><button className="primary-action" disabled={busy || !employeeId} onClick={() => { const name = employees.find((item) => item.id === employeeId)?.full_name || "karyawan ini"; if (window.confirm(`Berikan akses ${kind} kepada ${name}?`)) void save(true); }}>Berikan akses</button></div>
      <div className="payroll-table-scroll"><table><thead><tr><th>Karyawan</th><th>Jenis laporan</th><th>Aksi</th></tr></thead><tbody>{items.map((item) => <tr key={item.id}><td>{item.employee_no} · {item.employee_name}</td><td>{item.view_type === "PPH21" ? "PPh21" : "Rincian entitas"}</td><td><button className="reject-button" disabled={busy} onClick={() => { if (window.confirm(`Cabut akses ${item.view_type} untuk ${item.employee_name}?`)) void save(false, item.employee_id, item.view_type); }}>Cabut akses</button></td></tr>)}</tbody></table></div>
      {!items.length && <p>Belum ada akses laporan khusus.</p>}
    </>}
  </section>;
}
