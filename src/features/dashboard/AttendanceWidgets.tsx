"use client";
// V17.37 dashboard attendance widgets: HCGA "Diagram periode aktif", Director
// "Kehadiran perusahaan" bars, and the shared "Kehadiran per kategori" report
// with its all-category PDF. Rows come from the active operational period.
import { useState } from "react";
import { groupAttendanceByCategory, summarizeAttendanceRows } from "./attendanceSummary.ts";
import { buildAttendanceCategoryReportPdf } from "../../lib/documents/attendanceCategoryReportPdf";
import PdfBiodataViewer from "../../components/PdfBiodataViewer.tsx";
import { formatPeriodLabel } from "../../lib/legacyPrint.ts";

export type DashboardAttendanceRow = { employee_id: string; employee_no: string; full_name: string; position_name: string;
  attendance_date: string; status: string; late_minutes: number; early_leave_minutes: number };
export type DashboardAttendanceDetail = { period: { start_date: string; end_date: string } | null; rows: DashboardAttendanceRow[] };

export function attendanceChart(rows: DashboardAttendanceRow[]) {
  const summary = summarizeAttendanceRows(rows);
  return [
    { key: "present", label: "Hadir tepat waktu", tone: "green", value: summary.present },
    { key: "late", label: "Terlambat", tone: "amber", value: summary.late },
    { key: "duty", label: "Dinas luar", tone: "blue", value: summary.duty },
    { key: "early", label: "Pulang awal", tone: "orange", value: rows.filter(row => row.early_leave_minutes > 0).length },
    { key: "leave", label: "Izin/Cuti/Sakit", tone: "blue", value: summary.leave },
    { key: "absent", label: "Absen", tone: "red", value: summary.absent },
  ];
}
// V17 "Kehadiran Hari Ini" card: attended share of the active period records.
export const attendancePercent = (rows: DashboardAttendanceRow[]) =>
  rows.length ? Math.round((rows.filter(row => ["present", "late", "duty_outside", "dispensation"].includes(row.status)).length / rows.length) * 100) : 0;

export function AttendanceCategoryReport({ detail, initialCategory, onClose }: { detail: DashboardAttendanceDetail; initialCategory: string; onClose: () => void }) {
  const [category, setCategory] = useState(initialCategory);
  const [pdf, setPdf] = useState<{ blobUrl: string; fileName: string } | null>(null);
  const chart = attendanceChart(detail.rows);
  const byCategory = groupAttendanceByCategory(detail.rows);
  const periodLabel = detail.period ? formatPeriodLabel(detail.period.start_date, detail.period.end_date) : "Periode aktif";
  async function download() {
    const blob = await buildAttendanceCategoryReportPdf(chart.map(item => ({ key: item.key, label: item.label, rows: byCategory[item.key] || [] })), periodLabel);
    setPdf({ blobUrl: URL.createObjectURL(blob), fileName: "Laporan_Kehadiran_Kategori.pdf" });
  }
  return <div className="modal-backdrop" onMouseDown={onClose}>
    <div className="employee-modal attendance-report-modal" onMouseDown={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Kehadiran per kategori">
      <button type="button" className="modal-close" onClick={onClose} aria-label="Tutup">×</button>
      <p className="eyebrow">LAPORAN KEHADIRAN</p><h2>Kehadiran per kategori</h2><p>{periodLabel} · {detail.rows.length} catatan dianalisis</p>
      <div className="training-category-filter">{chart.map(item => <button type="button" key={item.key} className={category === item.key ? "active" : ""} onClick={() => setCategory(item.key)}>{item.label} ({item.value})</button>)}</div>
      <div className="employee-table-wrap"><table className="employee-table"><thead><tr><th>Nama Karyawan</th><th>Jabatan</th><th>Jumlah Hari</th><th>Total Menit</th></tr></thead>
        <tbody>{(byCategory[category] || []).map(row => <tr key={row.employee_id}><td><b>{row.full_name}</b><br /><small>{row.employee_no}</small></td><td>{row.position_name}</td><td>{row.count}</td><td>{row.total_minutes > 0 ? `${row.total_minutes} menit` : "-"}</td></tr>)}
          {!(byCategory[category] || []).length && <tr><td colSpan={4} className="table-empty">Tidak ada karyawan pada kategori ini.</td></tr>}</tbody></table></div>
      <div className="modal-actions"><button type="button" className="reject-button" onClick={onClose}>Tutup</button><button type="button" className="approve-button" onClick={() => void download()}>Unduh PDF (semua kategori)</button></div>
    </div>
    {pdf && <PdfBiodataViewer title="Laporan Kehadiran per Kategori" blobUrl={pdf.blobUrl} fileName={pdf.fileName} onClose={() => { URL.revokeObjectURL(pdf.blobUrl); setPdf(null); }} />}
  </div>;
}

export function HcgaAttendanceChart({ detail }: { detail: DashboardAttendanceDetail | null }) {
  const [open, setOpen] = useState(false);
  const chart = attendanceChart(detail?.rows ?? []);
  const maximum = Math.max(1, ...chart.map(item => item.value));
  return <section className="panel attendance-chart-card"><div className="section-heading compact"><div><p className="eyebrow">KEHADIRAN</p><h2>Diagram periode aktif</h2></div>
    <button onClick={() => setOpen(true)} disabled={!detail}>Lihat laporan</button></div>
    <div className="attendance-bar-chart">{chart.map(item => <article key={item.key}><span>{item.label}</span><div><i className={item.tone} style={{ width: `${Math.max(item.value ? 8 : 0, (item.value / maximum) * 100)}%` }} /></div><b>{item.value}</b></article>)}</div>
    <footer><span>{detail?.rows.length ?? 0} catatan dianalisis</span><small>Terlambat dan pulang awal ditampilkan terpisah.</small></footer>
    {open && detail && <AttendanceCategoryReport detail={detail} initialCategory="late" onClose={() => setOpen(false)} />}
  </section>;
}
