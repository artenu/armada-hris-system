"use client";

import { FormEvent, useEffect, useState } from "react";
import { AuthApiError, AuthConfigurationError, AuthNetworkError, standaloneAuthClient, type AuthUser, type StandaloneProfile, type DirectoryPage, type DirectoryQuery, type ReferenceKind } from "./apiClient";
import { addressSummary, profileFacts } from "./profileFacts";
import { StandaloneProfileView } from "./StandaloneProfileView";
import { StandaloneEmployeeDirectory, type DirectoryReferences } from "./StandaloneEmployeeDirectory";
import { StandaloneNavigation, canViewDirectory } from "./StandaloneNavigation";
import { AttendanceWorkflow } from "../attendance/AttendanceWorkflow";
import { LeaveWorkflow } from "../leave/LeaveWorkflow";
import { RequestWorkflow } from "../requests/RequestWorkflow";
import { StandaloneAttendance } from "./StandaloneAttendance";
import { Phase2Workspace, phase2Screens, type Phase2Screen } from "../shared/Phase2Workspace";
import { hcga, type Capabilities } from "../api/hcga.ts";
import "./standalone-auth.css";

type Screen = "loading" | "login" | "landing" | "directory" | "attendance" | "leave" | "requests" | "password" | "mfa" | "invited" | Phase2Screen;
const phase1Screens = ["landing", "directory", "attendance", "leave", "requests"];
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
  const [caps, setCaps] = useState<Capabilities | null>(null);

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
  const navigation = user && <StandaloneNavigation user={user} current={screen} onNavigate={setScreen} extra={extraScreens} />;
  if (user && caps && extraScreens.some(([item]) => item === screen)) {
    // Migrated V17.37 modules keep their own styling, outside the shell form styles.
    return <div className="standalone-legacy-shell">
      <header className="standalone-auth standalone-legacy-header">
        <p className="standalone-auth-eyebrow">ARMADA SINGLE SYSTEM</p>
        {navigation}
        <button className="secondary" disabled={busy} onClick={() => void logout()}>Keluar</button>
      </header>
      <div className="standalone-legacy-module"><Phase2Workspace screen={screen as Phase2Screen} caps={caps} /></div>
    </div>;
  }

  return <main className="standalone-auth">
    <section className={`standalone-auth-card ${screen === "landing" ? "profile" : ["directory","attendance","leave","requests"].includes(screen) ? "directory" : ""}`}>
      <p className="standalone-auth-eyebrow">ARMADA SINGLE SYSTEM</p>
      {phase1Screens.includes(screen) && navigation}
      {screen === "loading" && <p>Memulihkan sesi…</p>}
      {screen === "login" && <>
        <h1>Masuk</h1>
        <form onSubmit={login}>
          <label>Email kerja atau nama pengguna<input required autoComplete="username" value={identifier} onChange={(event) => setIdentifier(event.target.value)} /></label>
          <label>Kata sandi<input required type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
          <button disabled={busy}>{busy ? "Memproses…" : "Masuk"}</button>
        </form>
      </>}
      {screen === "landing" && user && <>
        <h1>Profil Saya</h1>
        {profileLoading && <p>Memuat profil…</p>}
        {profileError && <div role="alert"><p>{profileError}</p><button className="secondary" onClick={() => void loadProfile()}>Coba lagi</button></div>}
        {profile && <StandaloneProfileView
          linked={Boolean(profile.employee)}
          facts={profileFacts(profile)}
          addresses={profile.addresses.map((address) => ({
            label: address.address_type === "ktp" ? "KTP" : "Domisili",
            summary: addressSummary(address),
          }))}
          account={profile.account}
        />}
        <button disabled={busy} onClick={() => void logout()}>Keluar</button>
      </>}
      {screen === "directory" && user && <>
        <StandaloneEmployeeDirectory query={directoryQuery} data={directoryData} references={references}
          loading={directoryLoading} error={directoryError || referenceError} denied={directoryDenied}
          onChange={changeDirectoryQuery} onPage={(page) => setDirectoryQuery((current) => ({ ...current, page }))}
          onRetry={() => setDirectoryReload((value) => value + 1)} />
        <button className="secondary" disabled={busy} onClick={() => void logout()}>Keluar</button>
      </>}
      {screen === "attendance" && user && <>
        <StandaloneAttendance onAuthError={handleOperationAuthError} />
        <AttendanceWorkflow reviewer={canViewDirectory(user)} onAuthError={handleOperationAuthError} />
        <button className="secondary" disabled={busy} onClick={() => void logout()}>Keluar</button>
      </>}
      {screen === "leave" && user && <>
        <LeaveWorkflow onAuthError={handleOperationAuthError} />
        <button className="secondary" onClick={() => void logout()}>Keluar</button>
      </>}
      {screen === "requests" && user && <>
        <RequestWorkflow reviewer={canViewDirectory(user)} onAuthError={handleOperationAuthError} />
        <button className="secondary" onClick={() => void logout()}>Keluar</button>
      </>}
      {screen === "password" && <>
        <h1>Ganti kata sandi wajib</h1>
        <p>Gunakan minimal 12 karakter dengan huruf besar, huruf kecil, angka, dan simbol.</p>
        <form onSubmit={changePassword}>
          <label>Kata sandi baru<input required type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
          <label>Konfirmasi<input required type="password" autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></label>
          <button disabled={busy}>{busy ? "Memproses…" : "Simpan kata sandi"}</button>
        </form>
        <button className="secondary" disabled={busy} onClick={() => void logout()}>Keluar</button>
      </>}
      {screen === "mfa" && <><h1>MFA diperlukan</h1><p>Migrasi MFA belum tersedia. Akun ini belum dapat masuk melalui jalur baru.</p><button onClick={() => setScreen("login")}>Kembali</button></>}
      {screen === "invited" && <><h1>Akun menunggu aktivasi</h1><p>Hubungi HCGA untuk meninjau status akun.</p><button onClick={() => setScreen("login")}>Kembali</button></>}
      {message && <p role="alert">{message}{import.meta.env?.DEV && standaloneAuthClient.apiOrigin &&
        (message.startsWith("Alamat API") || message.startsWith("Tidak dapat menghubungi"))
        ? ` API: ${standaloneAuthClient.apiOrigin}` : ""}</p>}
    </section>
  </main>;
}
