"use client";
import { useEffect, useState, type FormEvent } from "react";
import { attendanceAdminApi, type ApprovedLeaveRow } from "./api/attendanceAdmin.ts";

const api = attendanceAdminApi();
const LEAVE_TYPE: Record<string, string> = { annual: "Cuti Tahunan", permit: "Izin", sick: "Sakit", unpaid: "Cuti di luar tanggungan", special: "Cuti Khusus" };
const day = (value: string) => new Date(`${value}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

// HCGA cancellation of an approved leave (migration 053). The approval inbox only lists
// pending requests, so the approved leave of the year is listed here, next to the
// balances it affects. The server restores the annual balance, recalculates past leave
// days from recorded punches, clears future leave days and refuses locked periods or an
// approved payroll.
export function ApprovedLeavePanel({ year, onChanged }: { year: number; onChanged: () => void }) {
  const [rows, setRows] = useState<ApprovedLeaveRow[] | null>(null);
  const [search, setSearch] = useState("");
  const [target, setTarget] = useState<ApprovedLeaveRow | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    setRows(null);
    const { data, error: loadError } = await api.approvedLeaves(year);
    if (loadError) { setError(loadError.message); setRows([]); return; }
    setRows(data ?? []);
  }
  useEffect(() => { setMessage(""); setError(""); void load(); }, [year]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!target || reason.trim().length < 5) { setError("Alasan pembatalan minimal 5 karakter."); return; }
    setBusy(true); setError("");
    const { data, error: cancelError } = await api.cancelApprovedLeave(target.id, reason.trim());
    setBusy(false);
    if (cancelError || !data) { setError(cancelError?.message || "Pembatalan belum berhasil."); return; }
    const parts = [`${data.request_no} dibatalkan.`];
    if (data.balance_released) parts.push(`Saldo cuti tahunan kembali ${data.balance_released} hari.`);
    if (data.attendance_days_recalculated) parts.push(`${data.attendance_days_recalculated} hari absensi dihitung ulang dari absen tercatat.`);
    if (data.future_days_cleared) parts.push(`${data.future_days_cleared} hari cuti yang belum berjalan dihapus.`);
    if (data.payroll_recalc_needed) parts.push("Payroll periode ini masih terbuka: hitung ulang payroll agar potongan sesuai.");
    setMessage(parts.join(" "));
    setTarget(null); setReason("");
    onChanged();
    await load();
  }

  const q = search.trim().toLowerCase();
  const visible = (rows ?? []).filter(row => !q || row.full_name.toLowerCase().includes(q) || row.employee_no.toLowerCase().includes(q) || row.request_no.toLowerCase().includes(q));
  return <section className="approved-leave-panel">
    <div className="settings-head"><div><h2>Cuti yang sudah disetujui · {year}</h2>
      <p>Batalkan cuti yang sudah disetujui, misalnya karena karyawan tetap masuk kerja atau atasan salah menyetujui.</p></div>
      <input placeholder="Cari nama, NIK, atau nomor pengajuan..." value={search} onChange={event => setSearch(event.target.value)} /></div>
    {message && <div className="request-feedback" role="status">{message}</div>}
    {error && !target && <div className="request-feedback" role="alert">{error}</div>}
    <div className="approved-leave-table"><table>
      <thead><tr><th>Pengajuan</th><th>Karyawan</th><th>Jenis</th><th>Tanggal</th><th>Hari kerja</th><th>Aksi</th></tr></thead>
      <tbody>{visible.map(row => <tr key={row.id}><td>{row.request_no}</td><td><b>{row.full_name}</b><small>{row.employee_no}</small></td>
        <td>{LEAVE_TYPE[row.leave_type] ?? row.leave_type}</td><td>{day(row.start_date)}{row.end_date !== row.start_date ? ` – ${day(row.end_date)}` : ""}</td>
        <td>{row.days} hari</td>
        <td><button type="button" className="outline-action approved-leave-cancel" disabled={busy}
          onClick={() => { setError(""); setMessage(""); setReason(""); setTarget(row); }}>Batalkan</button></td></tr>)}</tbody>
    </table>
      {rows === null && <p className="ledger-empty-note">Memuat cuti yang sudah disetujui...</p>}
      {rows !== null && !visible.length && <p className="ledger-empty-note">Tidak ada cuti yang sudah disetujui untuk tahun ini.</p>}</div>

    {target && <div className="modal-backdrop" onMouseDown={() => { if (!busy) setTarget(null); }}>
      <form className="employee-modal approved-leave-modal" role="dialog" aria-modal="true" aria-label="Batalkan cuti" onSubmit={submit} onMouseDown={event => event.stopPropagation()}>
        <div className="modal-heading"><div><p className="eyebrow">PEMBATALAN CUTI</p><h2>{target.request_no}</h2></div>
          <button type="button" aria-label="Tutup" disabled={busy} onClick={() => setTarget(null)}>×</button></div>
        <p><b>{target.full_name}</b> · {LEAVE_TYPE[target.leave_type] ?? target.leave_type} · {day(target.start_date)}{target.end_date !== target.start_date ? ` – ${day(target.end_date)}` : ""} · {target.days} hari kerja</p>
        <ul className="approved-leave-effects">
          {target.leave_type === "annual" && <li>Saldo cuti tahunan dikembalikan {target.days} hari.</li>}
          <li>Hari cuti yang sudah lewat dihitung ulang dari absen tercatat: Hadir/Terlambat bila karyawan absen masuk, Absen bila tidak.</li>
          <li>Hari cuti yang belum berjalan dihapus dari absensi.</li>
          <li>Karyawan menerima notifikasi pembatalan. Tindakan ini tidak dapat diurungkan.</li>
        </ul>
        {error && <div className="request-feedback" role="alert">{error}</div>}
        <label>Alasan pembatalan<textarea required minLength={5} maxLength={2000} value={reason} onChange={event => setReason(event.target.value)}
          placeholder="Contoh: Karyawan tetap masuk kerja pada tanggal tersebut" /></label>
        <div className="modal-actions"><button type="button" className="outline-action" disabled={busy} onClick={() => setTarget(null)}>Batal</button>
          <button type="submit" className="reject-button" disabled={busy || reason.trim().length < 5}>{busy ? "Membatalkan..." : "Batalkan cuti"}</button></div>
      </form>
    </div>}
  </section>;
}
