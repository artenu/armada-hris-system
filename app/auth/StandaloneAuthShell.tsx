"use client";

import { FormEvent, useEffect, useState } from "react";
import { AuthApiError, AuthConfigurationError, AuthNetworkError, standaloneAuthClient, type AuthUser, type StandaloneProfile, type DirectoryPage, type DirectoryQuery, type ReferenceKind } from "./apiClient";
import { addressSummary, profileFacts } from "./profileFacts";
import { StandaloneProfileView } from "./StandaloneProfileView";
import { StandaloneEmployeeDirectory, type DirectoryReferences } from "./StandaloneEmployeeDirectory";
import { canViewDirectory } from "./StandaloneNavigation";
import { groupNavigation } from "../shared/legacyNavigation";
import { createPortal } from "react-dom";
import { AttendanceWorkflow } from "../attendance/AttendanceWorkflow";
import { LeaveWorkflow } from "../leave/LeaveWorkflow";
import { RequestWorkflow } from "../requests/RequestWorkflow";
import { StandaloneAttendance } from "./StandaloneAttendance";
import { Phase2Workspace, phase2Screens, type Phase2Screen } from "../shared/Phase2Workspace";
import { hcga, type Capabilities } from "../api/hcga.ts";
import { getRequests } from "../api/requests.ts";
import { APP_VERSION_LABEL } from "../version";
import "./standalone-auth.css";

type Screen = "loading" | "login" | "landing" | "profile" | "directory" | "attendance" | "leave" | "requests" | "password" | "mfa" | "invited" | Phase2Screen;
const noCapabilities: Capabilities = { hcga: false, director: false, employee_linked: false };

const referenceKinds: ReferenceKind[] = ["companies", "departments", "divisions", "positions", "work-locations", "employment-types"];
const emptyReferences = (): DirectoryReferences => ({ companies: [], departments: [], divisions: [],
  positions: [], "work-locations": [], "employment-types": [] });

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
  const [directoryQuery, setDirectoryQuery] = useState<DirectoryQuery>({ page: 1, page_size: 20 });
  const [directoryData, setDirectoryData] = useState<DirectoryPage | null>(null);
  const [references, setReferences] = useState<DirectoryReferences>(emptyReferences);
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [directoryError, setDirectoryError] = useState("");
  const [referenceError, setReferenceError] = useState("");
  const [directoryDenied, setDirectoryDenied] = useState(false);
  const [directoryReload, setDirectoryReload] = useState(0);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [caps, setCaps] = useState<Capabilities | null>(null);
  const [openNavGroup, setOpenNavGroup] = useState<string | null>(null);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [dashboardSummary, setDashboardSummary] = useState<{ employees: number | null; pending: number | null; attendance: string | null }>({ employees: null, pending: null, attendance: null });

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
    if (!user || user.must_change_password) return;
    let active = true;
    const reviewer = canViewDirectory(user);
    Promise.allSettled([
      reviewer ? standaloneAuthClient.getDirectory({ page: 1, page_size: 20 }) : Promise.resolve(null),
      reviewer ? getRequests(true) : Promise.resolve(null),
      standaloneAuthClient.getAttendanceToday(),
    ]).then(([employees, requests, attendance]) => {
      if (!active) return;
      setDashboardSummary({
        employees: employees.status === "fulfilled" ? employees.value?.total ?? null : null,
        pending: requests.status === "fulfilled" ? requests.value?.items.filter((item) => ["submitted", "in_review"].includes(item.status)).length ?? null : null,
        attendance: attendance.status === "fulfilled" ? attendance.value.status || "Belum absen" : null,
      });
    });
    return () => { active = false; };
  }, [user?.id, user?.must_change_password]);

  useEffect(() => {
    if (screen !== "directory" || !user) return;
    let active = true;
    Promise.all(referenceKinds.map(async (kind) => [kind, await standaloneAuthClient.getReference(kind)] as const))
      .then((entries) => { if (active) { setReferences(Object.fromEntries(entries) as DirectoryReferences); setReferenceError(""); } })
      .catch((error) => { if (active) handleDirectoryError(error, setReferenceError); });
    return () => { active = false; };
  }, [screen, user?.id, directoryReload]);

  useEffect(() => {
    if (screen !== "directory" || !user) return;
    let active = true;
    setDirectoryLoading(true); setDirectoryError("");
    standaloneAuthClient.getDirectory(directoryQuery)
      .then((data) => { if (active) { setDirectoryData(data); setDirectoryDenied(false); } })
      .catch((error) => { if (active) handleDirectoryError(error, setDirectoryError); })
      .finally(() => { if (active) setDirectoryLoading(false); });
    return () => { active = false; };
  }, [screen, user?.id, directoryQuery, directoryReload]);

  function handleDirectoryError(error: unknown, setError: (message: string) => void) {
    if (error instanceof AuthApiError && error.status === 401) {
      standaloneAuthClient.clearAccessToken();
      setUser(null); setProfile(null); setDirectoryData(null); setScreen("login");
      setMessage("Sesi berakhir. Silakan masuk kembali.");
    } else if (error instanceof AuthApiError && error.status === 403) {
      setDirectoryDenied(true);
      setDirectoryData(null);
    } else if (error instanceof AuthApiError) {
      setError(`Direktori gagal dimuat (HTTP ${error.status}). Silakan coba lagi.`);
    } else setError(errorMessage(error));
  }

  function changeDirectoryQuery(patch: Partial<DirectoryQuery>) {
    setDirectoryQuery((current) => {
      const next = { ...current, ...patch, page: 1 };
      if ("company_id" in patch) { delete next.department_id; delete next.division_id; delete next.position_id; }
      else if ("department_id" in patch) { delete next.division_id; delete next.position_id; }
      else if ("division_id" in patch) delete next.position_id;
      return next;
    });
  }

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
    setUser(null); setProfile(null); setProfileError(""); setDirectoryData(null);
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
    standaloneAuthClient.clearAccessToken(); setUser(null); setProfile(null); setDirectoryData(null);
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
    ...extraScreens,
  ] : [];
  const screenByLabel = new Map(primaryItems.map(([item, label]) => [label, item]));
  const { solo, groups } = groupNavigation(primaryItems.map(([, label]) => label), true);
  const activeLabel = primaryItems.find(([item]) => item === screen)?.[1];
  const navigate = (item: Screen) => { setScreen(item); setOpenNavGroup(null); setProfileMenuOpen(false); };
  const navButton = (label: string) => <button type="button" key={label} className={activeLabel === label ? "active" : ""} onClick={() => navigate(screenByLabel.get(label)!)}><span className="nav-label">{label}</span></button>;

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
    <header className="topbar">
      <div className="brand"><img src="/armada-logo.png" alt="Logo Armada Group" /><div><strong>ARMADA</strong><span>SINGLE SYSTEM</span></div></div>
      <nav aria-label="Navigasi utama">
        {solo.map(navButton)}
        {groups.map((group) => <div className="nav-group" key={group.key}>
          <button type="button" className={group.items.includes(activeLabel || "") ? "active" : ""} aria-haspopup="true" aria-expanded={openNavGroup === group.key} onClick={() => setOpenNavGroup((current) => current === group.key ? null : group.key)}><span className="nav-label">{group.label}<i className="nav-group-caret" aria-hidden="true" /></span></button>
          {openNavGroup === group.key && (() => { const panel = <div className="nav-group-panel">{group.items.map(navButton)}</div>; return typeof document !== "undefined" && window.innerWidth <= 720 ? createPortal(panel, document.body) : panel; })()}
        </div>)}
      </nav>
      <div className="user-area">
        <div className="profile-menu-shell"><button type="button" className="profile-menu-trigger" aria-label="Buka menu profil" aria-expanded={profileMenuOpen} onClick={() => setProfileMenuOpen((current) => !current)}><span className="avatar">{user.full_name.split(" ").slice(0, 2).map((part) => part[0]).join("").toUpperCase()}<i className="online-dot" aria-label="Online" /></span><span className="profile-chevron" aria-hidden="true">⌄</span></button>
          {profileMenuOpen && <div className="profile-dropdown"><header><strong>{user.full_name}</strong><span><i>✓</i> Akun terverifikasi</span></header><button type="button" onClick={() => navigate("landing")}>Beranda</button><button type="button" onClick={() => navigate("profile")}>Profil Saya</button><button type="button" className="logout-menu" disabled={busy} onClick={() => void logout()}>Keluar</button></div>}
        </div>
      </div>
    </header>
    <section className="content standalone-v17-content">
      {screen !== "landing" && <div className="context-backbar"><span className="icon-btn-wrap"><button type="button" className="icon-only-btn" aria-label="Kembali ke Beranda" onClick={() => navigate("landing")}>←</button></span></div>}
      {screen === "landing" && <section className={reviewer ? "standalone-admin-home" : "ess-home"}>{reviewer ? <div className="exec-hero theme-admin"><div className="exec-hero-photo">{user.full_name.split(" ").slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</div><div className="exec-hero-copy"><small>{new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long" })}</small><h2>Selamat datang, {user.full_name.split(" ")[0]}.</h2><p>Pusat kendali HCGA · {APP_VERSION_LABEL}</p></div><div className="exec-hero-actions"><button type="button" onClick={() => navigate("requests")}>+ Pengajuan</button></div></div> : <div className="dashboard-id-card id-card-slim id-theme-armada"><div className="id-card-photo"><span>{user.full_name.split(" ").slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</span></div><div className="id-card-copy"><small>ARMADA GROUP · DIGITAL EMPLOYEE ID</small><h2>{profile?.employee?.full_name || user.full_name}</h2><p>{[profile?.employee?.employee_no, profile?.employee?.position, profile?.employee?.department].filter(Boolean).join(" · ") || user.email}</p></div></div>}
        {profileLoading && <p>Memuat dashboard pribadi…</p>}{profileError && <div role="alert" className="request-feedback">{profileError} <button type="button" onClick={() => void loadProfile()}>Coba lagi</button></div>}
        <section className={`dashboard-shortcuts ${reviewer ? "admin" : "employee"}`}><div className="shortcut-heading"><div><p className="eyebrow">{reviewer ? "AKSES PALING SERING" : "SHORTCUT SAYA"}</p><h2>{reviewer ? "Shortcut saya" : "Akses sekali klik"}</h2></div></div><div className="shortcut-grid">{primaryItems.filter(([item]) => item !== "landing").slice(0, 8).map(([item, label]) => <article className="shortcut-card" key={item}><button className="shortcut-open" onClick={() => navigate(item)}><i>{label.slice(0, 1)}</i><span>{label}<small>Buka modul</small></span><b>→</b></button></article>)}</div></section>
        {reviewer && <div className="stats" aria-label="Ringkasan utama"><article><span>Total Karyawan</span><strong>{dashboardSummary.employees ?? "—"}</strong><small>Data direktori Node API</small></article><article><span>Menunggu Persetujuan</span><strong>{dashboardSummary.pending ?? "—"}</strong><small>Inbox layanan HCGA</small></article><article><span>Kehadiran Saya Hari Ini</span><strong className="standalone-status-value">{dashboardSummary.attendance ?? "—"}</strong><small>Data absensi Node API</small></article></div>}
      </section>}
      {screen === "profile" && <section className="standalone-v17-panel"><div className="employee-titlebar"><div><p className="eyebrow">EMPLOYEE SELF-SERVICE</p><h1>Profil Saya</h1></div></div>{profile && <StandaloneProfileView linked={Boolean(profile.employee)} facts={profileFacts(profile)} addresses={profile.addresses.map((address) => ({ label: address.address_type === "ktp" ? "KTP" : "Domisili", summary: addressSummary(address) }))} account={profile.account} />}</section>}
      {screen === "directory" && <section className="standalone-v17-panel"><StandaloneEmployeeDirectory query={directoryQuery} data={directoryData} references={references} loading={directoryLoading} error={directoryError || referenceError} denied={directoryDenied} onChange={changeDirectoryQuery} onPage={(page) => setDirectoryQuery((current) => ({ ...current, page }))} onRetry={() => setDirectoryReload((value) => value + 1)} /></section>}
      {screen === "attendance" && <section className="standalone-v17-panel"><StandaloneAttendance onAuthError={handleOperationAuthError} /><AttendanceWorkflow reviewer={reviewer} onAuthError={handleOperationAuthError} /></section>}
      {screen === "leave" && <section className="standalone-v17-panel"><LeaveWorkflow onAuthError={handleOperationAuthError} /></section>}
      {screen === "requests" && <section className="standalone-v17-panel"><RequestWorkflow reviewer={reviewer} onAuthError={handleOperationAuthError} /></section>}
      {caps && extraScreens.some(([item]) => item === screen) && <Phase2Workspace screen={screen as Phase2Screen} caps={caps} />}
    </section>
  </main>;
}
