"use client";
import { useState } from "react";
import type { AuthUser, StandaloneProfile } from "../auth/apiClient";
import { APP_VERSION_LABEL } from "../version";

export type DashboardSummary = { employees: number | null; pending: number | null; attendance: string | null; latestPayroll: { net_pay: number; period_end: string } | null };

export function StandaloneDashboard({ user, profile, reviewer, director, items, summary, loading, error, onRetry, onNavigate }: {
  user: AuthUser; profile: StandaloneProfile | null; reviewer: boolean; director: boolean; items: Array<[string, string]>;
  summary: DashboardSummary; loading: boolean; error: string; onRetry: () => void; onNavigate: (screen: string) => void;
}) {
  const initials = user.full_name.split(" ").slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  const [showSalary, setShowSalary] = useState(false);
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
    {!reviewer && !director && <div className="ess-summary-grid" aria-label="Ringkasan saya">
      <button type="button" onClick={() => onNavigate("attendance")}><span>Kehadiran hari ini</span><strong>{summary.attendance ?? "—"}</strong><small>Buka riwayat absensi</small></button>
      {items.some(([screen]) => screen === "payslip") && <article className="salary-summary"><span>Gaji bersih terakhir</span><strong>{summary.latestPayroll ? (showSalary ? `Rp ${Number(summary.latestPayroll.net_pay).toLocaleString("id-ID")}` : "Rp x.xxx.xxx") : "Belum tersedia"}</strong><small>{summary.latestPayroll ? `Periode s.d. ${new Date(summary.latestPayroll.period_end).toLocaleDateString("id-ID")}` : "Muncul setelah payroll disetujui"}</small>{summary.latestPayroll && <button type="button" className="salary-visibility" onClick={() => setShowSalary((value) => !value)}>{showSalary ? "Sembunyikan" : "Lihat nominal"}</button>}</article>}
    </div>}
    <section className={`dashboard-shortcuts ${reviewer || director ? "admin" : "employee"}`}><div className="shortcut-heading"><div>
      <p className="eyebrow">{reviewer || director ? "AKSES PALING SERING" : "SHORTCUT SAYA"}</p>
      <h2>{reviewer || director ? "Shortcut saya" : "Akses sekali klik"}</h2></div></div>
      <div className="shortcut-grid">{items.filter(([screen]) => screen !== "landing").slice(0, 8).map(([screen, label]) =>
        <article className="shortcut-card" key={screen}><button className="shortcut-open" onClick={() => onNavigate(screen)}>
          <i>{label.slice(0, 1)}</i><span>{label}<small>Buka modul</small></span><b>→</b></button></article>)}</div></section>
    {reviewer && <div className="stats" aria-label="Ringkasan utama">
      <article><span>Total Karyawan</span><strong>{summary.employees ?? "—"}</strong><small>Karyawan terdaftar</small></article>
      <article><span>Menunggu Persetujuan</span><strong>{summary.pending ?? "—"}</strong><small>Inbox layanan HCGA</small></article>
      <article><span>Kehadiran Saya Hari Ini</span><strong className="standalone-status-value">{summary.attendance ?? "—"}</strong><small>Status absensi pribadi</small></article>
    </div>}
  </section>;
}
