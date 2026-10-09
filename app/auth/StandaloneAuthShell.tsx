"use client";

import { FormEvent, useEffect, useState } from "react";
import { AuthApiError, AuthConfigurationError, AuthNetworkError, standaloneAuthClient, type AuthUser, type StandaloneProfile } from "./apiClient";
import { addressSummary, profileFacts } from "./profileFacts";
import { StandaloneProfileView } from "./StandaloneProfileView";
import { EmployeeDirectoryWorkspace } from "../employee/EmployeeDirectoryWorkspace";
import { canViewDirectory } from "./StandaloneNavigation";
import { StandaloneTopbar } from "../shell/StandaloneTopbar";
import { StandaloneDashboard, type DashboardSummary } from "../dashboard/StandaloneDashboard";
import { AttendanceWorkflow } from "../attendance/AttendanceWorkflow";
import { LeaveWorkflow } from "../leave/LeaveWorkflow";
import { RequestWorkflow } from "../requests/RequestWorkflow";
import { StandaloneAttendance } from "./StandaloneAttendance";
import { Phase2Workspace, phase2Screens, type Phase2Screen } from "../shared/Phase2Workspace";
import { hcga, type Capabilities } from "../api/hcga.ts";
import { getRequests } from "../api/requests.ts";
import { payrollApi } from "../modules/payroll/api/payroll.ts";
import { PayrollWorkspace } from "../modules/payroll/components/PayrollWorkspace.tsx";
import { PayslipWorkspace } from "../modules/payroll/components/PayslipWorkspace.tsx";
import { PayrollReportWorkspace } from "../modules/payroll/components/PayrollReportWorkspace.tsx";
import { DepositsWorkspace } from "../modules/deposits/components/DepositsWorkspace.tsx";
import { phase4Screens, type Phase4Screen } from "../modules/payroll/navigation.ts";
import { APP_VERSION_LABEL } from "../version";
import "./standalone-auth.css";
import "../modules/payroll/payroll.css";

type Screen = "loading" | "login" | "landing" | "profile" | "directory" | "attendance" | "leave" | "requests" | "password" | "mfa" | "invited" | Phase4Screen | Phase2Screen;
const noCapabilities: Capabilities = { hcga: false, director: false, employee_linked: false };

function errorScreen(error: unknown): Screen | null {
  if (error instanceof AuthApiError && error.code === "MFA_REQUIRED") return "mfa";
  if (error instanceof AuthApiError && error.code === "INVITED_LOGIN_PENDING_REVIEW") return "invited";
  return null;
}

function errorMessage(error: unknown): string {
  if (error instanceof AuthConfigurationError) return "Alamat API belum dikonfigurasi dengan benar.";
  if (error instanceof AuthNetworkError) return "Tidak dapat menghubungi API. Periksa koneksi atau alamat API.";
  if (error instanceof AuthApiError) {
    if (error.code === "INVALID_CREDENTIALS") return "Nama pengguna/email atau kata sandi belum sesuai.";
    if (error.code === "INVALID_REQUEST") return "Periksa kembali data yang dimasukkan.";
    if (error.code === "UNAUTHORIZED") return "Sesi berakhir. Silakan masuk kembali.";
    return `Layanan autentikasi mengembalikan HTTP ${error.status}.`;
  }
  return "Permintaan belum berhasil. Silakan coba lagi.";
}

export default function StandaloneAuthShell() {
  const [screen, setScreen] = useState<Screen>("loading");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<StandaloneProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [caps, setCaps] = useState<Capabilities | null>(null);
  const [payrollReportGrants, setPayrollReportGrants] = useState<string[]>([]);
  const [dashboardSummary, setDashboardSummary] = useState<DashboardSummary>({ employees: null, pending: null, attendance: null, latestPayroll: null });

  useEffect(() => {
    let mounted = true;
    standaloneAuthClient.restore()
      .then((profile) => {
        if (!mounted) return;
        setUser(profile);
        setScreen(profile.must_change_password ? "password" : "landing");
        if (!profile.must_change_password) void loadProfile();
      })
      .catch(() => { if (mounted) setScreen("login"); });
    return () => { mounted = false; };
  }, []);

  // Phase 2 menus (Recruitment, HCGA, Inventory, Training, Travel) follow the
  // server-resolved capabilities; access is enforced again by every API route.
  useEffect(() => {
    if (!user || user.must_change_password) { setCaps(null); return; }
    let active = true;
    hcga.capabilities().then((value) => { if (active) setCaps(value); })
      .catch(() => { if (active) setCaps(noCapabilities); });
    return () => { active = false; };
  }, [user?.id, user?.must_change_password]);

  useEffect(() => {
    if (!user || user.must_change_password) { setPayrollReportGrants([]); return; }
    let active = true;
    void payrollApi.reportAccess().then(({ data }) => { if (active) setPayrollReportGrants(data || []); });
    return () => { active = false; };
  }, [user?.id, user?.must_change_password]);

  useEffect(() => {
    if (!user || user.must_change_password) return;
    let active = true;
    const reviewer = canViewDirectory(user);
    Promise.allSettled([
      reviewer ? standaloneAuthClient.getDirectory({ page: 1, page_size: 20 }) : Promise.resolve(null),
      reviewer ? getRequests(true) : Promise.resolve(null),
      standaloneAuthClient.getAttendanceToday(),
      payrollApi.slips(),
    ]).then(([employees, requests, attendance, slips]) => {
      if (!active) return;
      setDashboardSummary({
        employees: employees.status === "fulfilled" ? employees.value?.total ?? null : null,
        pending: requests.status === "fulfilled" ? requests.value?.items.filter((item) => ["submitted", "in_review"].includes(item.status)).length ?? null : null,
        attendance: attendance.status === "fulfilled" ? attendance.value.status || "Belum absen" : null,
        latestPayroll: slips.status === "fulfilled" && !slips.value.error ? (slips.value.data?.[0] || null) : null,
      });
    });
    return () => { active = false; };
  }, [user?.id, user?.must_change_password]);

  async function loadProfile() {
    setProfileLoading(true); setProfileError("");
    try {
      setProfile(await standaloneAuthClient.getProfile());
    } catch (error) {
      if (error instanceof AuthApiError && error.code === "PASSWORD_CHANGE_REQUIRED") {
        setScreen("password");
        return;
      }
      if (error instanceof AuthApiError && error.status === 401) {
        standaloneAuthClient.clearAccessToken();
        setUser(null); setProfile(null); setScreen("login");
        setMessage("Sesi berakhir. Silakan masuk kembali.");
      } else {
        setProfileError(errorMessage(error));
      }
    } finally { setProfileLoading(false); }
  }

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      await standaloneAuthClient.login(identifier.trim(), password);
      const profile = await standaloneAuthClient.getMe();
      setUser(profile);
      setPassword("");
      setScreen(profile.must_change_password ? "password" : "landing");
      if (!profile.must_change_password) void loadProfile();
    } catch (error) {
      standaloneAuthClient.clearAccessToken();
      const blocked = errorScreen(error);
      if (blocked) setScreen(blocked);
      else setMessage(errorMessage(error));
    } finally { setBusy(false); }
  }

  async function logout() {
    setBusy(true);
    try { await standaloneAuthClient.logout(); }
    catch { /* Local session still ends when the server is unavailable. */ }
    setUser(null); setProfile(null); setProfileError("");
    setPassword(""); setConfirmation(""); setMessage("");
    setScreen("login"); setBusy(false);
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage("");
    if (password.length < 12 || !/[a-z]/.test(password) || !/[A-Z]/.test(password)
        || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
      setMessage("Gunakan minimal 12 karakter dengan huruf besar, huruf kecil, angka, dan simbol.");
      return;
    }
    if (password !== confirmation) { setMessage("Konfirmasi kata sandi belum sama."); return; }
    setBusy(true);
    try {
      await standaloneAuthClient.changeRequiredPassword(password);
      setUser(null); setPassword(""); setConfirmation("");
      setMessage("Kata sandi berhasil diganti. Silakan masuk kembali.");
      setScreen("login");
    } catch (error) {
      setMessage(errorMessage(error));
    } finally { setBusy(false); }
  }

  function handleOperationAuthError(error: AuthApiError) {
    if (error.code === "PASSWORD_CHANGE_REQUIRED") { setScreen("password"); return; }
    standaloneAuthClient.clearAccessToken(); setUser(null); setProfile(null);
    setScreen("login"); setMessage("Sesi berakhir. Silakan masuk kembali.");
  }

  const extraScreens = phase2Screens(caps);
  const reviewer = canViewDirectory(user);
  const primaryItems: Array<[Screen, string]> = user ? [
    ["landing", "Beranda"],
    ["profile", "Profil Saya"],
    ...(reviewer ? [["directory", "Karyawan"] as [Screen, string]] : []),
    ["attendance", reviewer ? "Absensi" : "Absensi Saya"],
    ["leave", "Cuti / Izin"],
    ["requests", "Layanan Saya"],
    ...phase4Screens(caps, payrollReportGrants),
    ...extraScreens,
  ] : [];
  const navigate = (item: Screen) => setScreen(item);

  if (!user || ["loading", "login", "password", "mfa", "invited"].includes(screen)) return <main className="auth-shell standalone-v17-login">
    <section className="auth-brand-panel">
      <div className="auth-brand"><img src="/armada-logo.png" alt="Logo Armada Group" /><div><strong>ARMADA</strong><span>SINGLE SYSTEM</span></div></div>
      <div className="auth-statement"><p className="eyebrow">SATU DATA · SATU ALUR · SATU KENDALI</p><h1>Sistem kerja terpadu untuk seluruh Armada Group.</h1><p>Kelola layanan karyawan, persetujuan, dan data HCGA melalui akses yang aman dan terukur.</p></div>
      <small>PT Armada Logistik Indonesia</small>
    </section>
    <section className="auth-form-panel"><div className="login-card">
      <span className="login-version">ARMADA Single System · {APP_VERSION_LABEL}</span> <span className="security-mark">AKSES AMAN</span>
      {screen === "loading" && <><h2>Memeriksa akses aman</h2><p>Memulihkan sesi…</p></>}
      {screen === "login" && <form onSubmit={login}><h2>Masuk ke sistem</h2><p>Gunakan akun kerja yang telah didaftarkan oleh HCGA.</p>
        <label>Nama pengguna Direktur atau email kerja<div className="input-field"><span>ID</span><input required autoComplete="username" value={identifier} onChange={(event) => setIdentifier(event.target.value)} placeholder="Nama pengguna atau email kerja" /></div></label>
        <label>Kata sandi<div className="input-field"><span>••</span><input required type={showPassword ? "text" : "password"} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Masukkan kata sandi" /><button type="button" aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"} onClick={() => setShowPassword((value) => !value)}>{showPassword ? "Sembunyikan" : "Lihat"}</button></div></label>
        <button className="login-button" disabled={busy}>{busy ? "Memproses…" : "Masuk"}</button>
        <button className="forgot-button" type="button" onClick={() => setMessage("Hubungi HCGA untuk pemulihan kata sandi pada sistem standalone.")}>Lupa kata sandi?</button>
        <p className="standalone-activation-note">Belum punya akun? Aktivasi melalui HCGA</p>
        <div className="auth-note"><b>Perlindungan akun</b><span>Hak akses mengikuti peran dan unit kerja. Aktivitas sensitif tercatat otomatis.</span></div>
      </form>}
      {screen === "password" && <form onSubmit={changePassword}><h2>Buat password pribadi</h2><p>Minimal 12 karakter, berisi huruf besar, huruf kecil, angka, dan simbol.</p>
        <label>Password baru<div className="input-field"><span>••</span><input required type={showPassword ? "text" : "password"} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} /><button type="button" onClick={() => setShowPassword((value) => !value)}>{showPassword ? "Sembunyikan" : "Lihat"}</button></div></label>
        <label>Ulangi password baru<div className="input-field"><span>••</span><input required type={showPassword ? "text" : "password"} autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></div></label>
        <button className="login-button" disabled={busy}>{busy ? "Memproses…" : "Ganti Password & Masuk Kembali"}</button><button type="button" className="forgot-button" onClick={() => void logout()}>Keluar</button>
      </form>}
      {screen === "mfa" && <><h2>MFA diperlukan</h2><p>Migrasi MFA belum tersedia. Akun ini belum dapat masuk melalui jalur baru.</p><button className="login-button" onClick={() => setScreen("login")}>Kembali</button></>}
      {screen === "invited" && <><h2>Akun menunggu aktivasi</h2><p>Hubungi HCGA untuk meninjau status akun.</p><button className="login-button" onClick={() => setScreen("login")}>Kembali</button></>}
      {message && <div className="auth-message" role="alert">{message}{import.meta.env?.DEV && standaloneAuthClient.apiOrigin && (message.startsWith("Alamat API") || message.startsWith("Tidak dapat menghubungi")) ? ` API: ${standaloneAuthClient.apiOrigin}` : ""}</div>}
    </div></section>
  </main>;

  return <main className="app-shell standalone-v17-app">
    <div className="brand-line" />
    <StandaloneTopbar user={user} items={primaryItems} active={screen} busy={busy} onNavigate={(item) => navigate(item as Screen)} onLogout={() => void logout()} />
    <section className="content standalone-v17-content">
      {screen !== "landing" && <div className="context-backbar"><span className="icon-btn-wrap"><button type="button" className="icon-only-btn" aria-label="Kembali ke Beranda" onClick={() => navigate("landing")}>←</button></span></div>}
      {screen === "landing" && <StandaloneDashboard user={user} profile={profile} reviewer={reviewer} director={Boolean(caps?.director)} items={primaryItems} summary={dashboardSummary} loading={profileLoading} error={profileError} onRetry={() => void loadProfile()} onNavigate={(item) => navigate(item as Screen)} />}
      {screen === "profile" && <section className="standalone-v17-panel"><div className="employee-titlebar"><div><p className="eyebrow">EMPLOYEE SELF-SERVICE</p><h1>Profil Saya</h1></div></div>{profile && <StandaloneProfileView linked={Boolean(profile.employee)} facts={profileFacts(profile)} addresses={profile.addresses.map((address) => ({ label: address.address_type === "ktp" ? "KTP" : "Domisili", summary: addressSummary(address) }))} account={profile.account} />}</section>}
      {screen === "directory" && <EmployeeDirectoryWorkspace onAuthError={handleOperationAuthError} />}
      {screen === "attendance" && <><StandaloneAttendance onAuthError={handleOperationAuthError} /><AttendanceWorkflow reviewer={reviewer} onAuthError={handleOperationAuthError} /></>}
      {screen === "leave" && <LeaveWorkflow onAuthError={handleOperationAuthError} />}
      {screen === "requests" && <RequestWorkflow reviewer={reviewer} onAuthError={handleOperationAuthError} />}
      {screen === "payroll" && caps?.hcga && <PayrollWorkspace />}
      {screen === "deposits" && caps?.hcga && <DepositsWorkspace />}
      {screen === "payslip" && caps?.employee_linked && <PayslipWorkspace />}
      {screen === "payrollReport" && (caps?.hcga || caps?.director || payrollReportGrants.length > 0) && <PayrollReportWorkspace director={Boolean(caps?.director)} privileged={Boolean(caps?.hcga || caps?.director)} grants={payrollReportGrants} />}
      {caps && extraScreens.some(([item]) => item === screen) && <Phase2Workspace screen={screen as Phase2Screen} caps={caps} />}
    </section>
  </main>;
}
