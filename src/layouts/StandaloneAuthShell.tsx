"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { AuthApiError, AuthConfigurationError, AuthNetworkError, standaloneAuthClient, type AuthUser, type StandaloneProfile } from "../lib/api/apiClient";
import { ProfileWorkflow, ProfileReviewWorkspace } from "../features/profile/ProfileWorkflow";
import { EmployeeDirectoryWorkspace } from "../features/employee/EmployeeDirectoryWorkspace";
import { canViewDirectory } from "./navigation/StandaloneNavigation";
import { StandaloneTopbar } from "./StandaloneTopbar";
import { StandaloneDashboard } from "../features/dashboard/StandaloneDashboard";
import { emptyDashboardSummary, loadDashboardSummary } from "../features/dashboard/api/dashboard";
import { AttendanceWorkflow } from "../features/attendance/AttendanceWorkflow";
import { LeaveWorkflow } from "../features/leave/LeaveWorkflow";
import { RequestWorkflow } from "../features/requests/RequestWorkflow";
import { StandaloneAttendance } from "../features/attendance/StandaloneAttendance";
import { Phase2Workspace, phase2Screens, type Phase2Screen } from "./Phase2Workspace";
import { hcga, type Capabilities } from "../lib/api/hcga.ts";
import { payrollApi } from "../features/payroll/api/payroll.ts";
import { PayrollWorkspace } from "../features/payroll/components/PayrollWorkspace.tsx";
import { PayslipWorkspace } from "../features/payroll/components/PayslipWorkspace.tsx";
import { PayrollReportWorkspace } from "../features/payroll/components/PayrollReportWorkspace.tsx";
import { DepositsWorkspace } from "../features/deposits/components/DepositsWorkspace.tsx";
import { phase4Screens, type Phase4Screen } from "../features/payroll/navigation.ts";
import { isSuperAdmin, v17Screens, type V17Screen } from "./navigation/v17Screens.ts";
import { AttendanceAdminModule } from "../features/attendance/AttendanceAdminModule.tsx";
import { MyAttendancePeriodView } from "../features/attendance/MyAttendancePeriodView.tsx";
import { AccountsModule } from "../features/accounts/AccountsModule.tsx";
import { OrganizationModule } from "../features/organization/OrganizationModule.tsx";
import { TaskModule } from "../features/tasks/TaskModule.tsx";
import { AnnouncementModule } from "../features/announcements/AnnouncementModule.tsx";
import { SettingsModule, promptPreferredName } from "../features/settings/SettingsModule.tsx";
import { EmployeeChat, type EmployeeChatHandle } from "../features/chat/EmployeeChat.tsx";
import { ApprovalQueue } from "../features/approvals/ApprovalQueue.tsx";
import { getLeaveSummary } from "../lib/api/leave.ts";
import { canSwitchPortal, portalItems, portalSwitchLabel, type PortalMode } from "./navigation/portalMode.ts";
import { documentTitle } from "./navigation/screenTitle.ts";
import { useNotificationCenter } from "../hooks/useNotificationCenter.ts";
import { usePresenceHeartbeat } from "../hooks/usePresenceHeartbeat.ts";
import { APP_VERSION_LABEL } from "../lib/version";
import "../styles/standalone-auth.css";
import "../features/payroll/payroll.css";
import "../features/requests/services.css";
import "../styles/ui2.css";

type Screen = "loading" | "login" | "landing" | "profile" | "profileReviews" | "approvals" | "directory" | "attendance" | "leave" | "requests" | "password" | "mfa" | "invited" | Phase4Screen | Phase2Screen | V17Screen;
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
    if (error.code === "RATE_LIMITED") return "Terlalu banyak percobaan masuk. Tunggu satu menit lalu coba lagi.";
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
  const [dashboardSummary, setDashboardSummary] = useState(emptyDashboardSummary);
  const [dashboardVersion, setDashboardVersion] = useState(0);
  // V17 portalMode: HCGA admins start in the admin portal on every sign-in.
  const [portalMode, setPortalMode] = useState<PortalMode>("admin");
  // V17 shows Persetujuan to employees who approve leave for direct reports.
  const [canApproveLeave, setCanApproveLeave] = useState(false);
  const reloadDashboard = () => setDashboardVersion((value) => value + 1);
  const chatRef = useRef<EmployeeChatHandle | null>(null);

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
    if (!user || !caps?.employee_linked) { setCanApproveLeave(false); return; }
    let active = true;
    getLeaveSummary(new Date().getFullYear()).then((summary) => { if (active) setCanApproveLeave(Boolean(summary.can_approve)); })
      .catch(() => { if (active) setCanApproveLeave(false); });
    return () => { active = false; };
  }, [caps?.employee_linked, user?.id]);

  useEffect(() => {
    if (!user || user.must_change_password) { setPayrollReportGrants([]); return; }
    let active = true;
    void payrollApi.reportAccess().then(({ data }) => { if (active) setPayrollReportGrants(data || []); });
    return () => { active = false; };
  }, [user?.id, user?.must_change_password]);

  useEffect(() => {
    if (!user || user.must_change_password) return;
    let active = true;
    const adminHome = canViewDirectory(user) && !(canSwitchPortal(caps) && portalMode === "employee");
    void loadDashboardSummary(adminHome, Boolean(caps?.director), user.employee_id).then((summary) => { if (active) setDashboardSummary(summary); });
    return () => { active = false; };
  }, [user?.id, user?.must_change_password, caps?.director, caps?.hcga, caps?.employee_linked, portalMode, dashboardVersion]);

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
    setScreen("login"); setPortalMode("admin"); setBusy(false);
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
  const switchable = canSwitchPortal(caps);
  const adminPortal = reviewer && !(switchable && portalMode === "employee");
  const approvals = adminPortal || Boolean(caps?.director) || canApproveLeave;
  const primaryItems: Array<[Screen, string]> = user ? [
    ["landing", "Beranda"],
    ["profile", "Profil Saya"],
    ...(reviewer ? [["directory", "Karyawan"] as [Screen, string]] : []),
    ...v17Screens(caps, user).filter(([item]) => item === "attendanceAdmin"),
    ["attendance", "Absensi Saya"],
    ["requests", "Layanan Saya"],
    // V17 "Persetujuan" (admin portal and Director); profile verification is part of it.
    ...(approvals ? [["approvals", "Persetujuan"] as [Screen, string]] : []),
    ...phase4Screens(caps, payrollReportGrants),
    ...extraScreens,
    ...v17Screens(caps, user).filter(([item]) => item !== "attendanceAdmin"),
  ] : [];
  const navigate = (item: Screen) => setScreen(item);
  // V17 isEmployeePortal: Directors always use the admin portal; HCGA admins
  // with an employee record can switch; the employee chat and employee bell
  // belong to the employee portal.
  const visibleItems = portalItems(primaryItems, portalMode, caps, payrollReportGrants.length);
  const switchPortal = () => { setPortalMode(mode => mode === "admin" ? "employee" : "admin"); setScreen("landing"); };
  const employeePortal = Boolean(caps?.employee_linked && !caps?.director && !adminPortal);
  usePresenceHeartbeat(Boolean(user && caps && !user.must_change_password));
  const notificationCenter = useNotificationCenter({ enabled: Boolean(user && caps && !user.must_change_password), admin: Boolean(caps?.director || adminPortal),
    hcga: Boolean(caps?.hcga), myEmployeeId: user?.employee_id ?? null, onNavigate: (item) => navigate(item as Screen) });
  // The browser tab names the active screen: its menu label, or the sign-in step.
  const screenLabel = user ? visibleItems.find(([item]) => item === screen)?.[1] : undefined;
  useEffect(() => { document.title = documentTitle(screen, screenLabel); }, [screen, screenLabel]);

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
    <StandaloneTopbar user={user} items={visibleItems} active={screen} busy={busy} onNavigate={(item) => navigate(item as Screen)} onLogout={() => void logout()}
      notificationCount={notificationCenter.count} onNotifications={notificationCenter.open} avatarUrl={dashboardSummary.photoUrl}
      settingsScreen={visibleItems.some(([item]) => item === "settings") ? "settings" : visibleItems.some(([item]) => item === "accounts") ? "accounts" : caps?.employee_linked ? "settings" : null}
      badges={notificationCenter.badges} portalSwitch={switchable ? { label: portalSwitchLabel(portalMode), onSwitch: switchPortal } : null} />
    <section className="content standalone-v17-content ui2">
      {screen !== "landing" && <div className="context-backbar"><span className="icon-btn-wrap"><button type="button" className="icon-only-btn" aria-label="Kembali ke Beranda" onClick={() => navigate("landing")}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5m6-6-6 6 6 6" /></svg><span>Kembali</span>
      </button></span></div>}
      {screen === "landing" && <StandaloneDashboard user={user} profile={profile} reviewer={adminPortal} director={Boolean(caps?.director)} items={visibleItems} summary={dashboardSummary} loading={profileLoading} error={profileError} onRetry={() => void loadProfile()} onNavigate={(item) => navigate(item as Screen)}
        onReload={reloadDashboard} onBirthdayWish={employeePortal && user.employee_id ? () => chatRef.current?.open() : undefined} />}
      {screen === "profile" && (profile ? <ProfileWorkflow profile={profile} onReload={loadProfile} /> : <div className="ess-loading">{profileLoading ? "Memuat profil…" : profileError || "Profil belum tersedia."}</div>)}
      {screen === "profileReviews" && caps?.hcga && <ProfileReviewWorkspace />}
      {screen === "approvals" && approvals && <ApprovalQueue employeeLinked={Boolean(caps?.employee_linked)} reviewer={adminPortal} hcga={Boolean(caps?.hcga && adminPortal)} onAuthError={handleOperationAuthError} />}
      {screen === "directory" && <EmployeeDirectoryWorkspace onAuthError={handleOperationAuthError} />}
      {screen === "attendance" && <>{caps?.employee_linked && <MyAttendancePeriodView onCorrection={() => document.querySelector(".standalone-correction-form")?.scrollIntoView({ behavior: "smooth", block: "start" })} />}
        <StandaloneAttendance todayOnly={Boolean(caps?.employee_linked)} onAuthError={handleOperationAuthError} /><AttendanceWorkflow reviewer={adminPortal} onAuthError={handleOperationAuthError} /></>}
      {screen === "attendanceAdmin" && caps?.hcga && <AttendanceAdminModule onOpenApprovals={() => navigate("approvals")} />}
      {screen === "accounts" && isSuperAdmin(user) && <AccountsModule onGreeting={() => promptPreferredName(dashboardSummary.portal?.preferred_name || user.full_name.split(" ")[0], reloadDashboard, (text) => window.alert(text))} />}
      {screen === "organization" && caps && (isSuperAdmin(user) || caps.director) && <OrganizationModule canEditMaster={isSuperAdmin(user)} canEditManagers={isSuperAdmin(user)} />}
      {screen === "announcements" && caps && <AnnouncementModule canPublish={caps.hcga && adminPortal} canMarkRead={Boolean(caps.employee_linked)} />}
      {screen === "settings" && caps && (caps.employee_linked || caps.director) && <SettingsModule director={caps.director} displayName={profile?.employee?.full_name || user.full_name}
        greetingFallback={user.full_name.split(" ")[0]} onChanged={reloadDashboard} onSignOut={() => void logout()} />}
      {screen === "tasks" && caps && <TaskModule myEmployeeId={user.employee_id} adminView={(caps.hcga && adminPortal) || caps.director} employeeView={caps.employee_linked && !caps.director && !adminPortal} canCreateAsAdmin={isSuperAdmin(user)} canSetManager={caps.hcga} />}
      {screen === "leave" && <LeaveWorkflow onAuthError={handleOperationAuthError} />}
      {screen === "requests" && <RequestWorkflow reviewer={adminPortal} onAuthError={handleOperationAuthError} />}
      {screen === "payroll" && caps?.hcga && <PayrollWorkspace />}
      {screen === "deposits" && caps?.hcga && <DepositsWorkspace />}
      {screen === "payslip" && caps?.employee_linked && <PayslipWorkspace />}
      {screen === "payrollReport" && (caps?.hcga || caps?.director || payrollReportGrants.length > 0) && <PayrollReportWorkspace director={Boolean(caps?.director)} privileged={Boolean(caps?.hcga || caps?.director)} grants={payrollReportGrants} />}
      {caps && extraScreens.some(([item]) => item === screen) && <Phase2Workspace screen={screen as Phase2Screen} caps={caps} portal={portalMode} />}
    </section>
    {employeePortal && user.employee_id && <EmployeeChat ref={chatRef} myEmployeeId={user.employee_id} />}
  </main>;
}
