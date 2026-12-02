"use client";
import { useEffect, useState, type FormEvent } from "react";
import type { AuthUser, StandaloneProfile } from "../../lib/api/apiClient";
import type { DashboardSummary } from "./api/dashboard";
import { APP_VERSION_LABEL } from "../../lib/version";
import { peopleRadarApi, type EmploymentReminder, type PeopleRadar } from "./api/peopleRadar";
import { DashboardShortcuts } from "./DashboardShortcuts.tsx";
import { DirectorDashboard } from "./DirectorDashboard.tsx";
import { HcgaAttendanceChart, attendancePercent } from "./AttendanceWidgets.tsx";
import { standaloneAuthClient } from "../../lib/api/apiClient";
import { attendanceLocation, attendanceMessage } from "../attendance/StandaloneAttendance";
import { attendanceStatusLabel, requestStatusLabel } from "../../lib/operations.ts";
import { whatsappQrDataUrl, whatsappUrl } from "../../lib/whatsappQr.ts";
import { useProfileSubmitState } from "../profile/useProfileSubmitState.ts";
import { profileSubmitBannerVisible } from "../profile/profileCompletion.ts";

// V17 summarizeAttendanceRows(): official status, not raw late minutes.
function summarizeAttendance(rows: Array<{ attendance_date: string; status: string }>) {
  const unique = Array.from(new Map(rows.map(row => [row.attendance_date, row])).values());
  const present = unique.filter(row => row.status === "present").length, late = unique.filter(row => row.status === "late").length;
  const duty = unique.filter(row => row.status === "duty_outside").length;
  return { present, late, duty, total: present + late + duty };
}

export function StandaloneDashboard({ user, profile, reviewer, director, items, summary, loading, error, onRetry, onNavigate, onReload, onBirthdayWish }: {
  user: AuthUser; profile: StandaloneProfile | null; reviewer: boolean; director: boolean; items: Array<[string, string]>;
  summary: DashboardSummary; loading: boolean; error: string; onRetry: () => void; onNavigate: (screen: string) => void;
  onReload?: () => void; onBirthdayWish?: () => void;
}) {
  const [punchMessage, setPunchMessage] = useState("");
  const [punchBusy, setPunchBusy] = useState(false);
  // V17 ID card WhatsApp QR, generated locally (no third-party QR service).
  const waUrl = whatsappUrl(profile?.employee?.phone);
  const [waQr, setWaQr] = useState("");
  useEffect(() => {
    let active = true; setWaQr("");
    if (waUrl) void whatsappQrDataUrl(waUrl).then(url => { if (active) setWaQr(url); }).catch(() => {});
    return () => { active = false; };
  }, [waUrl]);
  const theme = summary.portal?.preferences?.theme || "armada";
  const compact = Boolean(summary.portal?.preferences?.compact_mode);
  const greetingName = summary.portal?.preferred_name || user.full_name.split(" ")[0];
  const today = summary.today?.first_in || summary.today?.last_out ? summary.today : null;
  const monthSummary = summarizeAttendance(summary.attendanceItems ?? []);
  async function punch(action: "check-in" | "check-out") {
    setPunchBusy(true); setPunchMessage("Memeriksa lokasi kerja");
    try {
      const device = window.matchMedia("(min-width: 901px) and (pointer: fine)").matches ? "desktop" : "mobile";
      const result = await standaloneAuthClient.punchAttendance(action, await attendanceLocation(navigator.geolocation, device));
      setPunchMessage(`Jam ${action === "check-in" ? "masuk" : "pulang"} berhasil dicatat pukul ${new Date(result.time).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}.`);
      onReload?.();
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : "";
      setPunchMessage(code === "LOCATION_DENIED" ? `Izin lokasi ditolak. Aktifkan lokasi browser/HP untuk absen ${action === "check-in" ? "masuk" : "pulang"}.`
        : code === "LOCATION_UNAVAILABLE" ? "Lokasi belum dapat diperoleh. Coba lagi di area dengan sinyal lokasi lebih baik."
        // Same server-code mapping as "Absensi Saya" (outside geofence, GPS accuracy, period locked, ...);
        // previously every rejection here read "Absensi belum dapat dicatat".
        : (cause as { detail?: string })?.detail || attendanceMessage(cause));
    } finally { setPunchBusy(false); }
  }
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
  // V17 ESS dashboard profile submit banner (LegacyHome.tsx:2524-2529).
  const profileSubmit = useProfileSubmitState(Boolean(!reviewer && !director && profile?.employee));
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
  // V17: Directors always see the executive workspace (isEmployeePortal is false).
  if (director) return <DirectorDashboard onNavigate={onNavigate} photoUrl={summary.photoUrl} attendanceDetail={summary.attendanceDetail} />;
  return <section className={reviewer || director ? "standalone-admin-home ui2" : `ess-home ui2 theme-${theme} ${compact ? "compact" : ""}`}>
    {reviewer || director ? <div className={`exec-hero ${director ? "theme-director" : "theme-admin"}`}><div className="exec-hero-photo">{summary.photoUrl ? <img src={summary.photoUrl} alt="Foto profil" /> : initials}</div>
      <div className="exec-hero-copy"><small>{director ? "Executive workspace" : new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long" })}</small>
        <h2>{director ? user.full_name : `Selamat datang, ${greetingName}.`}</h2>
        <p>{director ? "Direktur" : "Pusat kendali HCGA"} · {APP_VERSION_LABEL}</p></div>
      {!director && <div className="exec-hero-actions"><button type="button" onClick={() => onNavigate("requests")}>+ Pengajuan</button></div>}</div>
      : <div className={`dashboard-id-card id-card-slim id-theme-${theme}`}><div className="id-card-photo">{summary.photoUrl ? <img src={summary.photoUrl} alt="Foto karyawan" /> : <span>{initials}</span>}</div>
        <div className="id-card-copy"><small>ARMADA GROUP · DIGITAL EMPLOYEE ID</small>
          <h2>{profile?.employee?.full_name || user.full_name}</h2>
          <p>{[profile?.employee?.employee_no, profile?.employee?.position, profile?.employee?.department].filter(Boolean).join(" · ") || user.email}</p></div>
        {profile?.employee && <div className="id-card-attendance">
          <button type="button" className={`att-btn att-in ${today?.first_in ? "done" : ""}`} onClick={() => void punch("check-in")} disabled={punchBusy || Boolean(today?.first_in)} aria-label="Absen masuk" title={today?.first_in ? "Sudah absen masuk hari ini" : "Absen masuk"}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" /><polyline points="10 17 15 12 10 7" /><line x1="15" y1="12" x2="3" y2="12" /></svg>
            <span>{today?.first_in ? new Date(today.first_in).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) : "Masuk"}</span></button>
          <button type="button" className={`att-btn att-out ${today?.last_out ? "done" : ""}`} onClick={() => void punch("check-out")} disabled={punchBusy || !today?.first_in || Boolean(today?.last_out)} aria-label="Absen pulang" title={!today?.first_in ? "Absen masuk dahulu" : today?.last_out ? "Sudah absen pulang hari ini" : "Absen pulang"}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></svg>
            <span>{today?.last_out ? new Date(today.last_out).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) : "Pulang"}</span></button></div>}
        {profile?.employee && <div className="id-card-qr">{waQr ? <img src={waQr} alt="QR WhatsApp" title="Hubungi via WA" data-wa-url={waUrl} /> : <small>WA belum ada</small>}</div>}
      </div>}
    {punchMessage && <div className="request-feedback" role="status">{punchMessage}</div>}
    {!reviewer && !director && summary.birthdays.length > 0 && <section className={`birthday-employee-banner ${summary.birthdays.some(person => person.is_me) ? "mine" : ""}`}>
      <div><span>HBD</span><div><small>{summary.birthdays.some(person => person.is_me) ? "HARI SPESIAL ANDA" : "ULANG TAHUN HARI INI"}</small>
        <h2>{summary.birthdays.some(person => person.is_me) ? `Selamat ulang tahun, ${profile?.employee?.full_name || user.full_name}!` : `Selamat ulang tahun, ${summary.birthdays.map(person => person.full_name).join(", ")}!`}</h2>
        <p>{summary.birthdays.some(person => person.is_me) ? "Semoga selalu sehat, bahagia, dan sukses bersama Armada Group." : "Mari berikan ucapan terbaik untuk rekan kita."}</p></div></div>
      {!summary.birthdays.some(person => person.is_me) && onBirthdayWish && <button onClick={onBirthdayWish}>Ucapkan Selamat</button>}</section>}
    {loading && <p>Memuat dashboard pribadi…</p>}
    {error && <div role="alert" className="request-feedback">{error} <button type="button" onClick={onRetry}>Coba lagi</button></div>}
    <DashboardShortcuts userId={user.id} portal={reviewer ? "admin" : "employee"} items={items} onNavigate={onNavigate} pendingCount={(summary.pending ?? 0) + summary.submittedProfiles} />
    {summary.newTaskCount > 0 && <button className="new-task-alert" onClick={() => onNavigate("tasks")}><span>{summary.newTaskCount}</span>
      <div><b>Anda memiliki {summary.newTaskCount} tugas baru</b><small>Buka Penugasan untuk membaca instruksi dari atasan.</small></div><strong>Lihat tugas →</strong></button>}
    {!reviewer && !director && <><div className="ess-summary-grid" aria-label="Ringkasan saya">
      <button type="button" onClick={() => onNavigate("attendance")}><span>Kehadiran bulan ini</span><strong>{summary.attendanceItems === null ? "—" : `${monthSummary.total} hari`}</strong><small>{summary.attendanceItems === null ? "Status hari ini belum tersedia" : `${monthSummary.present} hadir · ${monthSummary.late} terlambat · ${monthSummary.duty} dinas`}</small></button>
      {items.some(([screen]) => screen === "payslip") && <article className="salary-summary"><span>Slip gaji terbaru</span><strong>{summary.latestPayroll ? (showSalary ? `Rp ${Number(summary.latestPayroll.net_pay).toLocaleString("id-ID")}` : "Rp x.xxx.xxx") : "Belum tersedia"}</strong><small>{summary.latestPayroll ? `Periode s.d. ${new Date(summary.latestPayroll.period_end).toLocaleDateString("id-ID")}` : "Muncul setelah payroll disetujui"}</small>{summary.latestPayroll && <button type="button" className="salary-visibility" onClick={() => setShowSalary((value) => !value)}>{showSalary ? "Sembunyikan" : "Lihat nominal"}</button>}</article>}
      {hasKpi && <button type="button" onClick={() => onNavigate(items.some(([screen]) => screen === "kpiSelf") ? "kpiSelf" : "kpi")}><span>KPI &amp; performa</span><strong>Lihat hasil</strong><small>Buka workspace KPI</small></button>}
      <button type="button" onClick={() => onNavigate("requests")}><span>Pengajuan saya</span><strong>{pendingOwn === undefined ? "—" : `${pendingOwn} diproses`}</strong><small>Layanan yang menunggu tindak lanjut</small></button>
    </div><div className="ess-main-grid">
      <article className="ess-today-card"><p className="eyebrow">AKTIVITAS TERAKHIR</p><h2>Absensi Saya</h2>{summary.lastAttendance ? <div className="ess-attendance-line"><strong>{new Date(`${summary.lastAttendance.attendance_date}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "long" })}</strong><span>Masuk {summary.lastAttendance.first_in ? new Date(summary.lastAttendance.first_in).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) : "—"}</span><span>Pulang {summary.lastAttendance.last_out ? new Date(summary.lastAttendance.last_out).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) : "—"}</span><em>{attendanceStatusLabel(summary.lastAttendance.status)}</em></div> : <p>Belum ada data absensi bulan ini.</p>}<button type="button" className="outline-action" onClick={() => onNavigate("attendance")}>Lihat Rekap Absensi</button></article>
      <article className="ess-request-card"><p className="eyebrow">PENGAJUAN TERBARU</p><h2>Status layanan</h2>{latestRequest.length ? latestRequest.map((request) => <div key={request.id}><span>{request.type_name}</span><b>{request.title}</b><em className={`request-status ${request.status}`}>{requestStatusLabel(request.status)}</em></div>) : <p>{summary.myRequests ? "Belum ada pengajuan." : "Status pengajuan belum tersedia."}</p>}<button type="button" className="outline-action" onClick={() => onNavigate("requests")}>Buat Pengajuan</button></article>
    </div>
    {profileSubmitBannerVisible(profileSubmit.state?.status) && <div className="ess-submit-banner">
      <div><b>Data sudah siap diperiksa?</b><span>Kolom BPJS, NPWP, dan rekening boleh tetap kosong dan dapat dilengkapi HCGA.</span></div>
      <button type="button" className="primary-action" disabled={profileSubmit.busy || profileSubmit.state!.completion < 100} onClick={() => void profileSubmit.submit()}>
        {profileSubmit.state!.completion < 100 ? `Lengkapi Profil (${profileSubmit.state!.completion}%)` : "Kirim untuk Verifikasi"}</button>
    </div>}
    {profileSubmit.message && <div className="request-feedback" role="status">{profileSubmit.message}</div>}</>}
    {reviewer && <div className="stats" aria-label="Ringkasan utama">
      <article><span>Total Karyawan</span><strong>{summary.employees ?? "—"}</strong>
        <small>{summary.employees === null || summary.inactiveEmployees === null ? "Karyawan terdaftar" : `${summary.employees - summary.inactiveEmployees} aktif · ${summary.inactiveEmployees} nonaktif`}</small></article>
      <article><span>Menunggu Persetujuan</span><strong>{summary.pending === null ? "—" : summary.pending + summary.submittedProfiles}</strong><small className="warning">Data langsung dari workflow</small></article>
      <article><span>Kehadiran Hari Ini</span><strong>{summary.attendanceDetail ? `${attendancePercent(summary.attendanceDetail.rows)}%` : "—"}</strong><small>Periode operasional aktif</small></article>
    </div>}
    {reviewer && <div className="dashboard-intelligence-grid"><section className="panel people-radar"><div className="section-heading compact"><div>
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
      </div></section>
      <HcgaAttendanceChart detail={summary.attendanceDetail} /></div>}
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
  </section>;
}
