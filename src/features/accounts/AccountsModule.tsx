"use client";
// V17.37 "Akun" (LegacyHome activeTab "Akun", Super Admin only). Markup and
// actions are ported from LegacyHome.tsx onto fixed Node routes. Account
// creation no longer uses Supabase signUp/email activation: the account is
// created confirmed with the chosen temporary password and must be changed at
// first login (standalone auth contract).
import { useEffect, useState, type FormEvent } from "react";
import { accountsApi, type AccountEmployee, type AccountRole, type AccountRow, type TemporaryCredential } from "./api/accounts.ts";

const api = accountsApi();

export function AccountsModule({ onGreeting }: { onGreeting?: () => void }) {
  const [accounts, setAccounts] = useState<AccountRow[]>([]);
  const [employees, setEmployees] = useState<AccountEmployee[]>([]);
  const [requestMessage, setRequestMessage] = useState("");
  const [accountSearch, setAccountSearch] = useState("");
  const [accountLinkFilter, setAccountLinkFilter] = useState<"all" | "linked" | "unlinked">("all");
  const [accountEmployeeLinks, setAccountEmployeeLinks] = useState<Record<string, string>>({});
  const [fingerprintDrafts, setFingerprintDrafts] = useState<Record<string, string>>({});
  const [emailEditDrafts, setEmailEditDrafts] = useState<Record<string, string>>({});
  const [accountActionMessage, setAccountActionMessage] = useState<Record<string, string>>({});
  const [savingAccountEmail, setSavingAccountEmail] = useState<string | null>(null);
  const [resettingPassword, setResettingPassword] = useState<string | null>(null);
  const [revealedCredential, setRevealedCredential] = useState<TemporaryCredential | null>(null);
  const [accountModal, setAccountModal] = useState(false);
  const [accountEmployeeId, setAccountEmployeeId] = useState("");
  const [accountRole, setAccountRole] = useState<AccountRole>("employee");
  const [accountPassword, setAccountPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function reload() {
    const { data, error } = await api.directory();
    if (error || !data) { setRequestMessage(error?.message || "Daftar akun belum dapat dimuat."); return; }
    setAccounts(data.accounts); setEmployees(data.employees);
  }
  useEffect(() => { void reload(); }, []);

  async function changeAccountStatus(id: string, status: AccountRow["status"]) {
    const { error } = await api.setStatus({ p_id: id, status });
    setRequestMessage(error ? (error.code === "BUSINESS_RULE" || error.code === "FORBIDDEN" ? error.message : "Status akun belum dapat diubah.") : "Status akses berhasil diperbarui.");
    if (!error) await reload();
  }
  async function changeAccountRole(id: string, role: AccountRole) {
    const { error } = await api.setRole({ p_id: id, role });
    setRequestMessage(error ? (error.code === "BUSINESS_RULE" || error.code === "FORBIDDEN" ? error.message : "Peran belum dapat diubah.") : "Peran akses berhasil diperbarui.");
    if (!error) await reload();
  }
  async function createEmployeeAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const employee = employees.find(item => item.id === accountEmployeeId);
    if (!employee?.work_email) { setRequestMessage("Karyawan harus memiliki email kerja sebelum akun dibuat."); return; }
    if (accountPassword.length < 8) { setRequestMessage("Kata sandi sementara minimal 8 karakter."); return; }
    setSubmitting(true);
    const { data, error } = await api.create({ employee_id: employee.id, role: accountRole, password: accountPassword });
    setSubmitting(false);
    if (error || !data) { setRequestMessage(error?.message || "Akun belum dapat dibuat."); return; }
    setRequestMessage(`Akun ${employee.full_name} berhasil dibuat dengan login ${data.login_email}. Karyawan wajib mengganti kata sandi sementara saat login pertama.${data.warning ? ` ${data.warning}` : ""}`);
    setAccountModal(false); setAccountEmployeeId(""); setAccountPassword(""); setAccountRole("employee");
    await reload();
  }
  // Explicit link only (login never links accounts). Identities are compared
  // and a differing login/work email must be confirmed by the Super Admin.
  async function linkExistingAccount(userId: string) {
    const employeeId = accountEmployeeLinks[userId];
    if (!employeeId) { setRequestMessage("Pilih karyawan yang akan dihubungkan."); return; }
    const account = accounts.find(row => row.user_id === userId);
    const employee = employees.find(row => row.id === employeeId);
    const matched = Boolean(account && employee?.work_email && account.email.toLowerCase() === employee.work_email.toLowerCase());
    const prompt = matched
      ? `Hubungkan akun ${account?.email} ke ${employee?.employee_no} · ${employee?.full_name}?`
      : `Email login akun (${account?.email}) berbeda dengan email kerja karyawan (${employee?.work_email || "belum diisi"}).

Pastikan akun ini benar milik ${employee?.employee_no} · ${employee?.full_name} sebelum menghubungkan.`;
    if (!window.confirm(prompt)) return;
    const { error } = await api.linkEmployee({ p_id: userId, employee_id: employeeId, confirm_identity: !matched });
    setRequestMessage(error ? `Akun belum terhubung: ${error.message}` : "Akun berhasil dihubungkan ke master karyawan.");
    if (!error) await reload();
  }
  async function saveFingerprint(account: AccountRow) {
    if (!account.employee_id) return;
    const value = fingerprintDrafts[account.user_id] ?? account.fingerprint_no ?? "";
    const { error } = await api.setFingerprint({ p_id: account.employee_id, fingerprint_no: value });
    setRequestMessage(error ? `Fingerprint belum disimpan: ${error.message}` : "Nomor fingerprint berhasil dihubungkan.");
    if (!error) await reload();
  }
  async function saveAccountEmail(account: AccountRow) {
    const value = (emailEditDrafts[account.user_id] ?? account.email).trim();
    if (!value || value.toLowerCase() === account.email.toLowerCase()) return;
    if (!window.confirm(`Ubah email login ${account.email} menjadi ${value}? Email biodata karyawan tidak berubah, dan sesi aktif akun ini akan diakhiri.`)) return;
    setSavingAccountEmail(account.user_id); setAccountActionMessage(current => ({ ...current, [account.user_id]: "" }));
    const { data, error } = await api.setEmail({ p_id: account.user_id, new_email: value }) as { data: { sessions_revoked?: number } | null; error: { message: string } | null };
    setSavingAccountEmail(null);
    if (error) { setAccountActionMessage(current => ({ ...current, [account.user_id]: error.message })); return; }
    setAccountActionMessage(current => ({ ...current, [account.user_id]: `Email login berhasil diperbarui. ${data?.sessions_revoked ?? 0} sesi aktif diakhiri; gunakan email baru untuk masuk.` }));
    await reload();
  }
  async function resetAccountPassword(account: AccountRow) {
    if (!account.employee_id) return;
    setResettingPassword(account.user_id); setAccountActionMessage(current => ({ ...current, [account.user_id]: "" }));
    const { data, error } = await api.temporaryPassword({ p_id: account.employee_id });
    setResettingPassword(null);
    if (error || !data) { setAccountActionMessage(current => ({ ...current, [account.user_id]: error?.message || "Password belum dapat direset." })); return; }
    setRevealedCredential(data);
    await reload();
  }
  const visibleAccounts = accounts.filter(account => {
    const query = accountSearch.trim().toLowerCase();
    const matchesSearch = !query || [account.employee_name, account.full_name, account.employee_no, account.email, account.fingerprint_no].some(value => (value || "").toLowerCase().includes(query));
    const matchesLink = accountLinkFilter === "all" || (accountLinkFilter === "linked" ? Boolean(account.employee_id) : !account.employee_id);
    return matchesSearch && matchesLink;
  });

  return <section className="accounts-page">
    <div className="employee-titlebar"><div><p className="eyebrow">AKSES & KEAMANAN</p><h1>Manajemen Akun</h1><p>Kontrol status akun, peran, dan keterhubungan profil karyawan.</p></div>
      <div className="title-actions">{onGreeting && <button className="outline-action" onClick={onGreeting}>Preferensi sapaan</button>}
        <button className="primary-action" onClick={() => { setRequestMessage(""); setAccountModal(true); }}>+ Tambah Akun</button></div></div>
    {requestMessage && <div className="request-feedback" role="status">{requestMessage}</div>}
    <div className="account-toolbar">
      <input aria-label="Cari akun" value={accountSearch} onChange={event => setAccountSearch(event.target.value)} placeholder="Cari nama, email, Employee ID, atau fingerprint" />
      <select aria-label="Filter keterhubungan" value={accountLinkFilter} onChange={event => setAccountLinkFilter(event.target.value as "all" | "linked" | "unlinked")}><option value="all">Semua keterhubungan</option><option value="linked">Sudah terhubung</option><option value="unlinked">Belum terhubung</option></select>
    </div>
    <div className="account-panel">
      <div className="account-head"><b>{visibleAccounts.length} dari {accounts.length} akun</b><span>Keterhubungan akun menggunakan Employee ID master</span></div>
      {visibleAccounts.map(account => <article key={account.user_id} className={`account-row ${account.employee_id ? "linked" : "unlinked"}`}>
        <span className="account-avatar">{(account.employee_name || account.full_name).slice(0, 2).toUpperCase()}</span>
        <div className="account-identity"><b>{account.employee_name || account.full_name}</b><small>{account.employee_no || "Belum terhubung"} · {account.email}</small>
          {account.employee_no && <small>Fingerprint: {account.fingerprint_no || "Belum terhubung"}</small>}
          <em>{account.roles}</em>
          {account.employee_id && account.biodata_work_email && account.email.toLowerCase() !== account.biodata_work_email.toLowerCase() && <small className="account-email-mismatch">Tidak sama dengan email biodata ({account.biodata_work_email})</small>}</div>
        {!account.employee_id ? <div className="identity-link-controls">
          <small className="account-field-label">Keterhubungan karyawan</small><div className="account-control-row"><select aria-label="Karyawan untuk dihubungkan" value={accountEmployeeLinks[account.user_id] || ""} onChange={e => setAccountEmployeeLinks(current => ({ ...current, [account.user_id]: e.target.value }))}>
            <option value="">Pilih karyawan</option>{employees.filter(employee => employee.status !== "inactive" && !accounts.some(row => row.employee_id === employee.id)).map(employee => <option key={employee.id} value={employee.id}>{employee.employee_no} · {employee.full_name}</option>)}</select>
          <button className="outline-action" onClick={() => void linkExistingAccount(account.user_id)}>Hubungkan</button></div></div>
          : <div className="identity-link-controls"><small className="account-field-label">Fingerprint mesin absensi</small><div className="account-control-row"><input aria-label="Nomor fingerprint" value={fingerprintDrafts[account.user_id] ?? account.fingerprint_no ?? ""} onChange={e => setFingerprintDrafts(current => ({ ...current, [account.user_id]: e.target.value }))} placeholder="No. fingerprint" />
            <button className="outline-action" onClick={() => void saveFingerprint(account)}>Simpan</button></div></div>}
        {account.employee_id && <div className="account-credential-controls">
          <small className="account-field-label">Email login akun</small><div className="account-email-edit"><input type="email" aria-label="Email login" value={emailEditDrafts[account.user_id] ?? account.email} onChange={e => setEmailEditDrafts(current => ({ ...current, [account.user_id]: e.target.value }))} placeholder="Email login" />
            <button type="button" className="outline-action" disabled={savingAccountEmail === account.user_id} onClick={() => void saveAccountEmail(account)}>{savingAccountEmail === account.user_id ? "Menyimpan" : "Ubah Email Login"}</button></div>
          <button type="button" className="outline-action account-reset-password" disabled={resettingPassword === account.user_id} onClick={() => void resetAccountPassword(account)}>{resettingPassword === account.user_id ? "Memproses" : "Reset Password Sementara"}</button>
          {accountActionMessage[account.user_id] && <small className="account-action-feedback">{accountActionMessage[account.user_id]}</small>}</div>}
        <div className="account-controls"><small className="account-field-label">Hak akses &amp; status</small><div className="account-access-selects">
          <select aria-label="Peran akses" value={account.roles.includes("super_admin") ? "super_admin" : account.roles.includes("DIRECTOR") ? "director" : account.roles.includes("function_admin") ? "function_admin" : "employee"}
            onChange={e => e.target.value !== "super_admin" && void changeAccountRole(account.user_id, e.target.value as AccountRole)} disabled={account.roles.includes("super_admin")}>
            <option value="employee">Employee</option><option value="function_admin">Admin HCGA</option><option value="director">Direktur</option>
            {account.roles.includes("super_admin") && <option value="super_admin">Super Admin</option>}</select>
          <select aria-label="Status akun" value={account.status} onChange={e => void changeAccountStatus(account.user_id, e.target.value as AccountRow["status"])}>
            <option value="active">Aktif</option><option value="invited">Diundang</option><option value="suspended">Ditangguhkan</option><option value="disabled">Nonaktif</option></select>
        </div></div>
      </article>)}
    </div>
    {accountModal && <div className="modal-backdrop" onMouseDown={() => setAccountModal(false)}>
      <form className="employee-modal account-create-modal" onSubmit={createEmployeeAccount} onMouseDown={event => event.stopPropagation()} role="dialog" aria-modal="true" aria-label="Tambah Akun">
        <div className="modal-heading"><div><p className="eyebrow">AKTIVASI KARYAWAN</p><h2>Tambah Akun</h2></div><button type="button" onClick={() => setAccountModal(false)} aria-label="Tutup">×</button></div>
        <p>Pilih karyawan dari master. Akun akan otomatis terhubung melalui email kerja.</p>
        <label>Karyawan<select required value={accountEmployeeId} onChange={event => setAccountEmployeeId(event.target.value)}><option value="">Pilih karyawan</option>
          {employees.filter(employee => employee.status === "active" && employee.work_email && !accounts.some(account => account.employee_no === employee.employee_no)).map(employee => <option key={employee.id} value={employee.id}>{employee.employee_no} · {employee.full_name} · {employee.work_email}</option>)}</select></label>
        <label>Peran akses<select value={accountRole} onChange={event => setAccountRole(event.target.value as AccountRole)}><option value="employee">Employee</option><option value="function_admin">Admin HCGA</option><option value="director">Direktur</option></select></label>
        <label>Kata sandi sementara<input required minLength={8} maxLength={72} type="password" autoComplete="new-password" value={accountPassword} onChange={event => setAccountPassword(event.target.value)} placeholder="Minimal 8 karakter" /></label>
        <small>Sampaikan kata sandi sementara melalui jalur aman. Karyawan wajib menggantinya saat login pertama.</small>
        {/* The page-level feedback sits under the backdrop; repeat it here so a
            failed create is visible while the modal stays open. */}
        {requestMessage && <div className="request-feedback" role="alert">{requestMessage}</div>}
        <div className="modal-actions"><button type="button" className="reject-button" onClick={() => setAccountModal(false)}>Batal</button><button className="approve-button" disabled={submitting}>{submitting ? "Membuat" : "Buat Akun"}</button></div>
      </form></div>}
    {revealedCredential && <div className="modal-backdrop" onMouseDown={() => setRevealedCredential(null)}>
      <div className="employee-modal credential-reveal-modal" onMouseDown={event => event.stopPropagation()} role="dialog" aria-modal="true" aria-label="Password sementara">
        <div className="modal-heading"><div><p className="eyebrow">PASSWORD SEMENTARA</p><h2>{revealedCredential.full_name}</h2></div><button type="button" onClick={() => setRevealedCredential(null)} aria-label="Tutup">×</button></div>
        <p>Sampaikan kredensial ini langsung kepada karyawan melalui jalur aman (tatap muka atau chat internal). Password ini hanya ditampilkan sekali dan wajib diganti oleh karyawan saat login pertama.</p>
        <div className="credential-reveal-row"><span>Email login</span><b>{revealedCredential.login_email}</b></div>
        <div className="credential-reveal-row"><span>Password sementara</span><b className="credential-reveal-password">{revealedCredential.temporary_password}</b></div>
        {revealedCredential.warning && <div className="request-feedback">{revealedCredential.warning}</div>}
        <div className="modal-actions"><button type="button" className="approve-button" onClick={() => setRevealedCredential(null)}>Selesai, Sudah Disampaikan</button></div>
      </div></div>}
  </section>;
}
