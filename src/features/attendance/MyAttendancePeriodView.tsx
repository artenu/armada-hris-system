"use client";
// V17.37 "Absensi Saya" (employee portal): HCGA-opened period picker, six
// summary cards and the horizontal day grid with V17 status codes and markers.
import { useEffect, useState } from "react";
import { standaloneAuthClient, type AttendanceItem } from "../../lib/api/apiClient.ts";
import { summarizeAttendanceRows } from "../dashboard/attendanceSummary.ts";
import { formatPeriodLabel, localDateKey } from "../../lib/legacyPrint.ts";

type MyPeriod = { id: string; code: string; start_date: string; end_date: string; status: string; company_name: string };
const codes: Record<string, string> = { present: "H", late: "T", leave: "C", permit: "I", sick: "S", duty_outside: "DL", maternity_leave: "CM", dispensation: "DS", paid_off: "OFF", absent: "A", off: "L", holiday: "L" };
const time = (value: string | null) => value ? new Date(value).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) : "";

export function MyAttendancePeriodView({ onCorrection }: { onCorrection?: () => void }) {
  const [periods, setPeriods] = useState<MyPeriod[]>([]);
  const [start, setStart] = useState("");
  const [rows, setRows] = useState<AttendanceItem[]>([]);
  const [message, setMessage] = useState("");
  useEffect(() => {
    void standaloneAuthClient.requestOperation<{ result: MyPeriod[] }>("/api/me/attendance/periods").then(({ result }) => {
      setPeriods(result ?? []); setStart(current => (result ?? []).some(row => row.start_date === current) ? current : result?.[0]?.start_date ?? "");
    }).catch(() => setMessage("Periode absensi belum dapat dimuat."));
  }, []);
  const selected = periods.find(row => row.start_date === start) || null;
  useEffect(() => {
    if (!selected) { setRows([]); return; }
    void standaloneAuthClient.getAttendanceHistory(selected.start_date, selected.end_date).then(result => setRows(result.items))
      .catch(() => { setRows([]); setMessage("Riwayat absensi belum dapat dimuat."); });
  }, [selected?.start_date, selected?.end_date]);
  const summary = summarizeAttendanceRows(rows);
  const days = selected ? Array.from({ length: Math.min(31, Math.floor((new Date(`${selected.end_date}T00:00:00`).getTime() - new Date(`${selected.start_date}T00:00:00`).getTime()) / 86400000) + 1) }, (_, i) => {
    const d = new Date(`${selected.start_date}T00:00:00`); d.setDate(d.getDate() + i); return d; }) : [];
  const rowFor = (d: Date) => rows.find(x => x.attendance_date === localDateKey(d));

  return <section className="ess-detail-page">
    <div className="employee-titlebar"><div><p className="eyebrow">ABSENSI SAYA</p><h1>Ringkasan kehadiran</h1><p>Periode berasal langsung dari periode absensi yang dibuka Super Admin.</p></div>
      {periods.length > 0 && <label className="admin-period-select"><span>Periode HCGA</span><select value={start} onChange={event => setStart(event.target.value)}>
        {periods.map(period => <option key={period.id} value={period.start_date}>{period.code} · {new Date(`${period.start_date}T00:00:00`).toLocaleDateString("id-ID", { day: "2-digit", month: "short" })}–{new Date(`${period.end_date}T00:00:00`).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" })} · {period.status}</option>)}</select></label>}</div>
    {message && <div className="request-feedback">{message}</div>}
    <div className="ess-summary-grid attendance-summary-detailed">
      <article className="attendance-total-card"><span>Total kehadiran</span><strong>{summary.total} hari</strong></article>
      <article><span>Hadir tepat waktu</span><strong>{summary.present} hari</strong></article><article><span>Terlambat</span><strong>{summary.late} hari</strong></article>
      <article><span>Dinas luar</span><strong>{summary.duty} hari</strong></article><article><span>Izin/cuti/sakit</span><strong>{summary.leave} hari</strong></article>
      <article><span>Absen</span><strong>{summary.absent} hari</strong></article></div>
    {selected ? <><div className="period-source-banner"><b>{selected.code}</b><span>{selected.company_name} · Status {selected.status} · {formatPeriodLabel(selected.start_date, selected.end_date)}</span></div>
      <div className="attendance-horizontal employee-attendance-detail"><table><thead><tr><th>CATATAN</th>{days.map(d => <th key={localDateKey(d)} className={d.getDay() === 0 ? "sunday" : ""}><span>{d.toLocaleDateString("id-ID", { weekday: "short" })}</span><b>{d.getDate()}</b></th>)}</tr></thead>
        <tbody><tr><th>Status</th>{days.map(d => { const row = rowFor(d);
          const notes = row ? [row.late_minutes > 0 ? `T ${row.late_minutes}m` : "", row.early_leave_minutes > 0 ? `PA ${row.early_leave_minutes}m` : "", !row.first_in && row.status !== "off" && row.status !== "holiday" ? "TM" : "",
            !row.last_out && row.first_in ? "TP" : "", row.calculation_note?.includes("DINAS MASUK") ? "DM" : "", row.calculation_note?.includes("DINAS PULANG") ? "DP" : ""].filter(Boolean) : [];
          return <td key={localDateKey(d)} className={`${row?.status || "empty"} ${row?.is_corrected ? "corrected" : ""}`} title={row?.calculation_note || (!row ? "Belum ada data" : row.status)}>
            <b>{row ? codes[row.status] || "" : ""}</b>{notes.map(note => <small key={note}>{note}</small>)}{row?.is_corrected && <small className="corrected-mark">KOREKSI</small>}</td>; })}</tr>
          <tr><th>Jam masuk</th>{days.map(d => { const row = rowFor(d); return <td key={localDateKey(d)} className={row?.is_corrected ? "corrected-time" : ""}>{time(row?.first_in ?? null)}</td>; })}</tr>
          <tr><th>Jam pulang</th>{days.map(d => { const row = rowFor(d); return <td key={localDateKey(d)} className={row?.is_corrected ? "corrected-time" : ""}>{time(row?.last_out ?? null)}</td>; })}</tr></tbody></table></div>
      <div className="attendance-legend"><span><i className="present" />Hadir</span><span><i className="duty_outside" />DL · Dinas Luar</span><span><i className="late" />Terlambat</span><span><b className="legend-mini">PA</b>Pulang awal</span>
        <span><b className="legend-mini">TM/TP</b>Tidak absen masuk/pulang</span><span><b className="legend-mini">DM/DP</b>Dinas masuk/pulang</span><span><i className="corrected" />Hasil koreksi disetujui</span><span><i className="leave" />Cuti/Izin/Sakit</span><span><i className="absent" />Absen</span></div></>
      : <div className="period-empty"><b>Belum ada periode absensi dibuka</b><span>Periode akan muncul otomatis setelah Super Admin membuka periode absensi untuk perusahaan Anda.</span></div>}
    {onCorrection && <button className="primary-action" onClick={onCorrection}>Ajukan Koreksi Absensi</button>}
  </section>;
}
