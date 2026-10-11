"use client";
import { useEffect, useState, type FormEvent } from "react";
import type { AuthUser, StandaloneProfile } from "../auth/apiClient";
import type { DashboardSummary } from "./api/dashboard";
import { APP_VERSION_LABEL } from "../version";
import { peopleRadarApi, type EmploymentReminder, type PeopleRadar } from "./api/peopleRadar";

export function StandaloneDashboard({ user, profile, reviewer, director, items, summary, loading, error, onRetry, onNavigate }: {
  user: AuthUser; profile: StandaloneProfile | null; reviewer: boolean; director: boolean; items: Array<[string, string]>;
  summary: DashboardSummary; loading: boolean; error: string; onRetry: () => void; onNavigate: (screen: string) => void;
}) {
  const initials = user.full_name.split(" ").slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  const [showSalary, setShowSalary] = useState(false);
  const [radar, setRadar] = useState<PeopleRadar | null>(summary.peopleRadar);
  const [followup, setFollowup] = useState<EmploymentReminder | null>(null);
  const [followupAction, setFollowupAction] = useState<"EXTENDED" | "PROMOTED_PERMANENT" | "NOT_RENEWED">("EXTENDED");
  const [followupNote, setFollowupNote] = useState("");
  const [followupDate, setFollowupDate] = useState("");
  const [radarBusy, setRadarBusy] = useState(false);
  const [radarError, setRadarError] = useState("");
  useEffect(() => setRadar(summary.peopleRadar), [summary.peopleRadar]);
  async function refreshRadar() {
    setRadar(await peopleRadarApi.load());
  }
  async function submitFollowup(event: FormEvent) {
    event.preventDefault(); if (!followup?.contract_id) return;
    setRadarBusy(true); setRadarError("");
    try {
      await peopleRadarApi.followup(followup.contract_id, { action: followupAction,
        note: followupNote.trim(), new_end_date: followupAction === "EXTENDED" ? followupDate : null });
      await refreshRadar(); setFollowup(null); setFollowupNote(""); setFollowupDate("");
    } catch (error) { setRadarError(error instanceof Error ? error.message : "Tindak lanjut belum tersimpan."); }
    finally { setRadarBusy(false); }
  }
  async function confirmPermanent(item: EmploymentReminder) {
    if (!item.pending_assessment_id || !window.confirm(`Konfirmasi ${item.full_name} menjadi karyawan tetap berdasarkan Assessment yang sudah disetujui?`)) return;
    setRadarBusy(true); setRadarError("");
    try { await peopleRadarApi.confirmPermanent(item.employee_id, item.pending_assessment_id); await refreshRadar(); }
    catch (error) { setRadarError(error instanceof Error ? error.message : "Konfirmasi belum tersimpan."); }
    finally { setRadarBusy(false); }
  }
  const latestRequest = summary.myRequests?.slice(0, 3) || [];
  const pendingOwn = summary.myRequests?.filter((request) => ["submitted", "in_review"].includes(request.status)).length;
  const hasKpi = items.some(([screen]) => screen === "kpiSelf" || screen === "kpi");
  return <section className={reviewer || director ? "standalone-admin-home" : "ess-home"}>
    {reviewer || director ? <div className={`exec-hero ${director ? "theme-director" : "theme-admin"}`}><div className="exec-hero-photo">{initials}</div>
      <div className="exec-hero-copy"><small>{director ? "Executive workspace" : new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long" })}</small>
        <h2>{director ? user.full_name : `Selamat datang, ${user.full_name.split(" ")[0]}.`}</h2>
        <p>{director ? "Direktur" : "Pusat kendali HCGA"} · {APP_VERSION_LABEL}</p></div>
      {!director && <div className="exec-hero-actions"><button type="button" onClick={() => onNavigate("requests")}>+ Pengajuan</button></div>}</div>
      : <div className="dashboard-id-card id-card-slim id-theme-armada"><div className="id-card-photo"><span>{initials}</span></div>
        <div className="id-card-copy"><small>ARMADA GROUP · DIGITAL EMPLOYEE ID</small>
          <h2>{profile?.employee?.full_name || user.full_name}</h2>
          <p>{[profile?.employee?.employee_no, profile?.employee?.position, profile?.employee?.department].filter(Boolean).join(" · ") || user.email}</p></div></div>}
    {loading && <p>Memuat dashboard pribadi…</p>}
    {error && <div role="alert" className="request-feedback">{error} <button type="button" onClick={onRetry}>Coba lagi</button></div>}
    <section className={`dashboard-shortcuts ${reviewer || director ? "admin" : "employee"}`}><div className="shortcut-heading"><div>
      <p className="eyebrow">{reviewer || director ? "AKSES PALING SERING" : "SHORTCUT SAYA"}</p>
      <h2>{reviewer || director ? "Shortcut saya" : "Akses sekali klik"}</h2></div></div>
      <div className="shortcut-grid">{items.filter(([screen]) => screen !== "landing").slice(0, 8).map(([screen, label]) =>
        <article className="shortcut-card" key={screen}><button className="shortcut-open" onClick={() => onNavigate(screen)}>
          <i>{label.slice(0, 1)}</i><span>{label}<small>Buka modul</small></span><b>→</b></button></article>)}</div></section>
    {!reviewer && !director && <><div className="ess-summary-grid" aria-label="Ringkasan saya">
      <button type="button" onClick={() => onNavigate("attendance")}><span>Kehadiran bulan ini</span><strong>{summary.attendanceCount === null ? "—" : `${summary.attendanceCount} catatan`}</strong><small>{summary.attendance ?? "Status hari ini belum tersedia"}</small></button>
      {items.some(([screen]) => screen === "payslip") && <article className="salary-summary"><span>Slip gaji terbaru</span><strong>{summary.latestPayroll ? (showSalary ? `Rp ${Number(summary.latestPayroll.net_pay).toLocaleString("id-ID")}` : "Rp x.xxx.xxx") : "Belum tersedia"}</strong><small>{summary.latestPayroll ? `Periode s.d. ${new Date(summary.latestPayroll.period_end).toLocaleDateString("id-ID")}` : "Muncul setelah payroll disetujui"}</small>{summary.latestPayroll && <button type="button" className="salary-visibility" onClick={() => setShowSalary((value) => !value)}>{showSalary ? "Sembunyikan" : "Lihat nominal"}</button>}</article>}
      {hasKpi && <button type="button" onClick={() => onNavigate(items.some(([screen]) => screen === "kpiSelf") ? "kpiSelf" : "kpi")}><span>KPI &amp; performa</span><strong>Lihat hasil</strong><small>Buka workspace KPI</small></button>}
      <button type="button" onClick={() => onNavigate("requests")}><span>Pengajuan saya</span><strong>{pendingOwn === undefined ? "—" : `${pendingOwn} diproses`}</strong><small>Layanan yang menunggu tindak lanjut</small></button>
    </div><div className="ess-main-grid">
      <article className="ess-today-card"><p className="eyebrow">AKTIVITAS TERAKHIR</p><h2>Absensi Saya</h2>{summary.lastAttendance ? <div className="ess-attendance-line"><strong>{new Date(`${summary.lastAttendance.attendance_date}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "long" })}</strong><span>Masuk {summary.lastAttendance.first_in ? new Date(summary.lastAttendance.first_in).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) : "—"}</span><span>Pulang {summary.lastAttendance.last_out ? new Date(summary.lastAttendance.last_out).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) : "—"}</span><em>{summary.lastAttendance.status}</em></div> : <p>Belum ada data absensi bulan ini.</p>}<button type="button" className="outline-action" onClick={() => onNavigate("attendance")}>Lihat Rekap Absensi</button></article>
      <article className="ess-request-card"><p className="eyebrow">PENGAJUAN TERBARU</p><h2>Status layanan</h2>{latestRequest.length ? latestRequest.map((request) => <div key={request.id}><span>{request.type_name}</span><b>{request.title}</b><em className={`request-status ${request.status}`}>{request.status}</em></div>) : <p>{summary.myRequests ? "Belum ada pengajuan." : "Status pengajuan belum tersedia."}</p>}<button type="button" className="outline-action" onClick={() => onNavigate("requests")}>Buat Pengajuan</button></article>
    </div></>}
    {reviewer && <div className="stats" aria-label="Ringkasan utama">
      <article><span>Total Karyawan</span><strong>{summary.employees ?? "—"}</strong><small>Karyawan terdaftar</small></article>
      <article><span>Menunggu Persetujuan</span><strong>{summary.pending ?? "—"}</strong><small>Inbox layanan HCGA</small></article>
      <article><span>Kehadiran Saya Hari Ini</span><strong className="standalone-status-value">{summary.attendance ?? "—"}</strong><small>Status absensi pribadi</small></article>
      {summary.hcgaAttendance && <article><span>Kehadiran organisasi bulan ini</span><strong>{summary.hcgaAttendance.present}</strong><small>{summary.hcgaAttendance.late} terlambat · {summary.hcgaAttendance.absent} absen · {summary.hcgaAttendance.leave} cuti/izin</small></article>}
    </div>}
    {reviewer && <section className="panel people-radar"><div className="section-heading compact"><div>
      <p className="eyebrow">PEOPLE RADAR · 30 HARI</p><h2>Momen penting karyawan</h2></div>
      <button type="button" onClick={() => onNavigate("directory")}>Buka karyawan</button></div>
      {radarError && <p role="alert" className="request-feedback">{radarError}</p>}
      {!radar && <p>Pengingat belum dapat dimuat. <button type="button" onClick={() => void refreshRadar().catch(() => setRadarError("Pengingat belum dapat dimuat."))}>Coba lagi</button></p>}
      <div className="people-event-list">
        {radar?.birthdays.map(item => <article key={`birthday-${item.employee_id}`}><i className="birthday">HBD</i><div><b>{item.full_name}</b>
          <small>Ulang tahun · {item.due_date}</small></div><em>{item.days_remaining === 0 ? "Hari ini" : `H-${item.days_remaining}`}</em></article>)}
        {radar?.employment_reminders.map(item => <article key={`${item.reminder_type}-${item.employee_id}`}><i className={item.reminder_type} />
          <div><b>{item.full_name}</b><small>{item.reminder_type === "probation" ? "Probation berakhir" : "Kontrak berakhir"} · {item.due_date}</small></div>
          <em>{item.days_remaining < 0 ? `Terlambat ${Math.abs(item.days_remaining)} hari` : `H-${item.days_remaining}`}</em>
          {item.contract_id ? <button type="button" className="radar-followup-btn" disabled={radarBusy} onClick={() => { setFollowup(item); setRadarError(""); }}>Kelola</button>
            : item.pending_assessment_id ? <button type="button" className="radar-followup-btn confirm" disabled={radarBusy} onClick={() => void confirmPermanent(item)}>Konfirmasi Tetap</button>
            : <button type="button" className="radar-followup-btn" onClick={() => onNavigate("assessment")}>Nilai</button>}</article>)}
        {radar && !radar.birthdays.length && !radar.employment_reminders.length && <p className="empty-dashboard-note">Tidak ada ulang tahun, probation, atau kontrak berakhir dalam 30 hari.</p>}
      </div></section>}
    {followup && <div className="modal-backdrop" onMouseDown={() => setFollowup(null)}><form className="employee-modal" role="dialog" aria-modal="true" aria-label="Tindak lanjut kontrak"
      onMouseDown={event => event.stopPropagation()} onSubmit={event => void submitFollowup(event)}>
      <div className="modal-heading"><div><p className="eyebrow">PEOPLE RADAR</p><h2>Tindak lanjut kontrak</h2><small>{followup.employee_no} · {followup.full_name}</small></div>
        <button type="button" aria-label="Tutup" onClick={() => setFollowup(null)}>×</button></div>
      <label>Aksi<select value={followupAction} onChange={event => setFollowupAction(event.target.value as typeof followupAction)}>
        <option value="EXTENDED">Perpanjang kontrak</option><option value="PROMOTED_PERMANENT">Jadikan tetap</option><option value="NOT_RENEWED">Tidak diperpanjang</option></select></label>
      {followupAction === "EXTENDED" && <label>Tanggal akhir kontrak baru<input type="date" required value={followupDate} onChange={event => setFollowupDate(event.target.value)} /></label>}
      <label>Catatan tindak lanjut<textarea required minLength={3} value={followupNote} onChange={event => setFollowupNote(event.target.value)} /></label>
      {radarError && <p role="alert" className="request-feedback">{radarError}</p>}
      <div className="modal-actions"><button type="button" onClick={() => setFollowup(null)}>Batal</button><button className="primary-action" disabled={radarBusy}>Simpan</button></div>
    </form></div>}
    {director && summary.director && <div className="stats" aria-label="Ringkasan Direktur">
      <article><span>Karyawan aktif</span><strong>{summary.director.headcount.active}</strong><small>{summary.director.headcount.direct_reports} bawahan langsung</small></article>
      <article><span>Kehadiran periode KPI</span><strong>{summary.director.attendance.present}</strong><small>{summary.director.attendance.late} terlambat · {summary.director.attendance.absent} absen</small></article>
      <article><span>Menunggu persetujuan</span><strong>{summary.director.pending_requests}</strong><small>Pengajuan yang ditugaskan kepada Direktur</small></article>
    </div>}
  </section>;
}
