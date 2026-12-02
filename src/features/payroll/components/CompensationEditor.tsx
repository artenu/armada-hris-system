"use client";
import { useEffect, useState } from "react";
import { hcga } from "../../../lib/api/hcga.ts";
import { payrollApi } from "../api/payroll.ts";

const fields = [
  ["base_salary", "Gaji pokok"], ["attendance_allowance", "Tunjangan kehadiran"],
  ["fixed_allowance", "Tunjangan tetap"], ["meal_allowance", "Tunjangan makan"],
  ["variable_allowance", "Tunjangan variabel"], ["recurring_deduction", "Potongan tetap"],
  ["bpjs_health_base", "Dasar BPJS Kesehatan"], ["bpjs_employment_base", "Dasar BPJS Ketenagakerjaan"],
  ["monthly_deposit", "Deposit bulanan"], ["meal_daily", "Uang makan harian"]
] as const;

const dayLabel = (value: string) => new Date(`${value}T00:00:00`).toLocaleDateString("id-ID");
// Auto-generated baseline rows keep effective_to empty, and payroll always uses
// the newest row, so an older open row really ended the day before the next one.
function historyEnd(history: Array<Record<string, unknown>>, index: number) {
  const row = history[index];
  if (row.effective_to) return `s.d. ${dayLabel(String(row.effective_to).slice(0, 10))}`;
  if (index === 0) return "Aktif";
  const next = new Date(`${String(history[index - 1].effective_from).slice(0, 10)}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() - 1);
  return `s.d. ${dayLabel(next.toISOString().slice(0, 10))}`;
}

// Used in Payroll (employee picker) and, as in V17, inside the HCGA employee
// profile editor with a fixed employee.
export function CompensationEditor({ employeeId: fixedEmployeeId }: { employeeId?: string } = {}) {
  const [employees, setEmployees] = useState<Array<{ id: string; employee_no: string; full_name: string }>>([]);
  const [employeeId, setEmployeeId] = useState(fixedEmployeeId ?? "");
  const [history, setHistory] = useState<Array<Record<string, unknown>>>([]);
  const [pin, setPin] = useState("");
  const [open, setOpen] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [effective, setEffective] = useState(new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!fixedEmployeeId) void hcga.employeeOptions().then(({ data }) => setEmployees((data?.items || []) as typeof employees)); }, [fixedEmployeeId]);
  useEffect(() => { if (fixedEmployeeId) { setEmployeeId(fixedEmployeeId); setUnlocked(false); setPin(""); setHistory([]); } }, [fixedEmployeeId]);
  async function unlock() {
    if (!employeeId || !/^[0-9]{6}$/.test(pin)) return;
    setBusy(true); setMessage("");
    const result = await payrollApi.compensationRead({ p_employee_id: employeeId, p_pin: pin });
    setBusy(false);
    if (result.error) { setMessage(result.error.message); return; }
    const row = result.data?.[0] || {};
    setHistory(result.data || []);
    setValues(Object.fromEntries(fields.map(([key]) => [key, String(row[key] ?? 0)])));
    setEffective(String(row.effective_from || effective).slice(0, 10));
    setNote(String(row.note || "")); setUnlocked(true); setOpen(false);
    if (!result.data?.length) setMessage("Karyawan ini belum punya master kompensasi. Isi nominal lalu simpan untuk membuatnya.");
  }
  async function save() {
    if (!employeeId || !unlocked) return;
    setBusy(true); setMessage("");
    const payload = { ...Object.fromEntries(fields.map(([key]) => [key, Number(values[key] || 0)])), effective_from: effective, note };
    const result = await payrollApi.compensationSave({ p_employee_id: employeeId, p_payload: payload, p_pin: pin });
    setBusy(false);
    if (result.error) { setMessage(result.error.message); return; }
    setMessage("Master kompensasi berhasil disimpan dan riwayat tanggal efektif diperbarui."); setPin(""); setUnlocked(false); setHistory([]);
  }
  return <section className="standalone-v17-panel"><h2>Kompensasi karyawan</h2><p>Rincian gaji dilindungi PIN Payroll 6 angka.</p>
    {!fixedEmployeeId && <select aria-label="Karyawan kompensasi" value={employeeId} onChange={(e) => { setEmployeeId(e.target.value); setUnlocked(false); setPin(""); setHistory([]); }}><option value="">Pilih karyawan</option>{employees.map((x) => <option key={x.id} value={x.id}>{x.employee_no} · {x.full_name}</option>)}</select>}
    <button type="button" disabled={!employeeId} onClick={() => setOpen(true)}>Buka rincian gaji</button>
    {message && <div className="request-feedback" role="status">{message}</div>}
    {unlocked && <div className="payroll-compensation-grid">{fields.map(([key, label]) => <label key={key}>{label}<input type="number" min="0" value={values[key] || ""} onChange={(e) => setValues({ ...values, [key]: e.target.value })} /></label>)}<label>Berlaku sejak<input type="date" value={effective} onChange={(e) => setEffective(e.target.value)} /></label><label>Catatan<input value={note} onChange={(e) => setNote(e.target.value)} /></label><button type="button" disabled={busy} onClick={() => void save()}>Simpan kompensasi</button></div>}
    {unlocked && history.length > 0 && <div className="compensation-history"><h3>Riwayat kompensasi</h3>{history.map((row, index) => <article key={String(row.id ?? index)}>
      <div><b>{new Date(`${String(row.effective_from).slice(0, 10)}T00:00:00`).toLocaleDateString("id-ID")}</b><span>{historyEnd(history, index)}</span></div>
      <strong>{new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(row.base_gross ?? 0))}</strong>
      <small>{`Pokok ${new Intl.NumberFormat("id-ID").format(Number(row.base_salary ?? 0))} · Kerajinan ${new Intl.NumberFormat("id-ID").format(Number(row.attendance_allowance ?? 0))} · Pulsa/transport/jabatan ${new Intl.NumberFormat("id-ID").format(Number(row.fixed_allowance ?? 0))} · Makan ${new Intl.NumberFormat("id-ID").format(Number(row.meal_allowance ?? 0))} · ${row.note || "Tanpa catatan"}`}</small></article>)}</div>}
    {open && <div className="modal-backdrop" onMouseDown={() => setOpen(false)}><div className="employee-modal compensation-pin-modal" role="dialog" aria-modal="true" aria-label="Verifikasi PIN Payroll" onMouseDown={(e) => e.stopPropagation()}><div className="modal-heading"><div><p className="eyebrow">AKSES KOMPENSASI</p><h2>Verifikasi PIN Payroll</h2></div><button type="button" aria-label="Tutup" onClick={() => setOpen(false)}>×</button></div><label>PIN Payroll<input type="password" inputMode="numeric" autoComplete="off" maxLength={6} autoFocus value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} onKeyDown={(e) => { if (e.key === "Enter" && !busy && pin.length === 6) void unlock(); }} /></label><div className="modal-actions"><button type="button" className="reject-button" onClick={() => setOpen(false)}>Batal</button><button type="button" className="primary-action" disabled={busy || pin.length !== 6} onClick={() => void unlock()}>Buka rincian</button></div></div></div>}
  </section>;
}
