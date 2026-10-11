"use client";
// V17.37 "Pengaturan" (LegacyHome activeTab "Pengaturan"; employee portal and
// Director). Photo, theme/compact, greeting, password and sign-out are ported
// onto Node routes. V17's email card is not rendered: it called
// update_my_contact_email()/sync_my_verified_email(), which do not exist in the
// V17 production schema, and Supabase email verification. By decision there is
// no employee self-service email change; the Super Admin changes the login
// email in Akun (PUT /api/accounts/:id/email).
import { useEffect, useState, type FormEvent } from "react";
import { essApi, type PortalPreferences } from "../../lib/api/ess.ts";

const api = essApi();

export function promptPreferredName(current: string, onSaved: (value: string) => void, onMessage: (value: string) => void) {
  const requested = window.prompt("Nama sapaan yang tampil di dashboard:", current);
  if (requested === null) return;
  const preferredName = requested.trim().replace(/\s+/g, " ").slice(0, 40);
  if (!preferredName) { onMessage("Nama sapaan tidak boleh kosong."); return; }
  void api.setPreferredName({ preferred_name: preferredName }).then(({ data, error }) => {
    if (error) onMessage(error.message);
    else { onSaved(String(data || preferredName)); onMessage("Nama sapaan dashboard berhasil diperbarui."); }
  });
}

export function SettingsModule({ director, displayName, greetingFallback, onChanged, onSignOut }: {
  director: boolean; displayName: string; greetingFallback: string; onChanged: () => void; onSignOut: () => void;
}) {
  const [preferences, setPreferences] = useState<PortalPreferences | null>(null);
  const [preferredName, setPreferredName] = useState<string | null>(null);
  const [settingsMessage, setSettingsMessage] = useState("");
  const [settingsPassword, setSettingsPassword] = useState({ password: "", confirm: "" });
  const [busy, setBusy] = useState(false);
  async function load() {
    const { data } = await api.portalSettings();
    setPreferences(data?.preferences ?? null); setPreferredName(data?.preferred_name ?? null);
  }
  useEffect(() => { void load(); }, []);
  async function saveEssPreferences(theme: PortalPreferences["theme"], compactMode: boolean) {
    const { error } = await api.savePreferences({ theme, compact_mode: compactMode });
    setSettingsMessage(error ? error.message : "Tampilan portal berhasil disimpan.");
    if (!error) { await load(); onChanged(); }
  }
  async function uploadEssAvatar(file: File) {
    if (file.size > 2 * 1024 * 1024) { setSettingsMessage("Ukuran foto maksimal 2 MB."); return; }
    setBusy(true);
    const { error } = await api.uploadProfilePhoto(file);
    setBusy(false);
    setSettingsMessage(error ? `Foto belum tersimpan: ${error.message}` : "Foto profil tersimpan dan tersinkron ke master karyawan.");
    if (!error) onChanged();
  }
  async function changeEssPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { password, confirm } = settingsPassword;
    if (password.length < 12 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password) || !/[\W_]/.test(password)) { setSettingsMessage("Gunakan minimal 12 karakter berisi huruf besar, kecil, angka, dan simbol."); return; }
    if (password !== confirm) { setSettingsMessage("Konfirmasi kata sandi tidak sama."); return; }
    setBusy(true);
    const { error } = await api.changePassword(password);
    setBusy(false);
    setSettingsMessage(error ? error.message : "Kata sandi berhasil diganti. Silakan gunakan kata sandi baru pada login berikutnya.");
    if (!error) setSettingsPassword({ password: "", confirm: "" });
  }
  return <section className="ess-settings">
    <div className="employee-titlebar"><div><p className="eyebrow">{director ? "AKUN DIREKTUR" : "PENGATURAN PRIBADI"}</p><h1>{director ? "Profil & keamanan eksekutif" : "Pengaturan portal"}</h1>
      <p>{director ? "Kelola identitas opsional dan keamanan akun tanpa mengubah kewenangan Direktur." : "Kelola foto, tampilan, dan keamanan akun Anda."}</p></div></div>
    {settingsMessage && <div className="request-feedback" role="status">{settingsMessage}</div>}
    <div className="settings-grid">
      <article><h2>Foto profil</h2><p>JPG/PNG/WebP, maksimal 2 MB. Foto hanya dapat diubah oleh pemilik akun.</p>
        <label className="photo-upload"><input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e => { const f = e.target.files?.[0]; if (f) void uploadEssAvatar(f); e.currentTarget.value = ""; }} /><span>{busy ? "Memproses…" : "Pilih foto baru"}</span></label></article>
      {!director && <article><h2>Tampilan dashboard</h2><p>Pilih nuansa halaman pribadi dan nama sapaan dashboard.</p>
        <div className="theme-options">{([["armada", "Armada"], ["ocean", "Ocean"], ["forest", "Forest"], ["graphite", "Graphite"]] as const).map(([value, label]) =>
          <button type="button" key={value} className={`${value} ${preferences?.theme === value ? "active" : ""}`} onClick={() => void saveEssPreferences(value, Boolean(preferences?.compact_mode))}><i /><span>{label}</span></button>)}</div>
        <label className="setting-check"><input type="checkbox" checked={Boolean(preferences?.compact_mode)} onChange={e => void saveEssPreferences(preferences?.theme || "armada", e.target.checked)} /><span><b>Mode compact</b><small>Memadatkan kartu dan jarak antarkonten.</small></span></label>
        <button type="button" className="outline-action" onClick={() => promptPreferredName(preferredName || greetingFallback, value => { setPreferredName(value); onChanged(); }, setSettingsMessage)}>Atur nama sapaan</button></article>}
      <form onSubmit={changeEssPassword}><h2>Ganti kata sandi</h2><p>Perubahan hanya berlaku untuk akun <b>{displayName}</b>. Minimal 12 karakter dengan huruf besar, kecil, angka, dan simbol.</p>
        <label>Kata sandi baru<input type="password" autoComplete="new-password" value={settingsPassword.password} onChange={e => setSettingsPassword({ ...settingsPassword, password: e.target.value })} /></label>
        <label>Ulangi kata sandi<input type="password" autoComplete="new-password" value={settingsPassword.confirm} onChange={e => setSettingsPassword({ ...settingsPassword, confirm: e.target.value })} /></label>
        <button className="primary-action" disabled={busy}>Perbarui kata sandi</button></form>
      <article><h2>Privasi & sesi</h2><p>Keluar dari perangkat bersama setelah selesai. Aktivitas sensitif dicatat dan akses mengikuti peran akun.</p>
        <button className="outline-action" onClick={onSignOut}>Keluar dari sesi ini</button></article>
    </div>
  </section>;
}
