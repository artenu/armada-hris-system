"use client";
// V17.37 OrganizationMaster (LegacyHome activeTab "Organisasi"; Super Admin and
// Director). Ported from LegacyHome.tsx onto fixed Node routes. V17 showed the
// add-master form and structure editor to Directors too, although RLS and
// set_employee_manager() always rejected them; here they are shown only to the
// roles whose writes can succeed.
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { tasksApi, type OrgRow, type ReportingLineRow } from "../../lib/api/tasks.ts";

const api = tasksApi();

export function OrganizationModule({ canEditMaster, canEditManagers }: { canEditMaster: boolean; canEditManagers: boolean }) {
  const [companies, setCompanies] = useState<OrgRow[]>([]);
  const [departments, setDepartments] = useState<OrgRow[]>([]);
  const [divisions, setDivisions] = useState<OrgRow[]>([]);
  const [positions, setOrgPositions] = useState<OrgRow[]>([]);
  const [grades, setGrades] = useState<OrgRow[]>([]);
  const [reportingLines, setReportingLines] = useState<ReportingLineRow[]>([]);
  const [kind, setKind] = useState<"department" | "division" | "position">("department");
  const [form, setForm] = useState({ code: "", name: "", parent_id: "", grade_id: "" });
  const [feedback, setFeedback] = useState("");
  const [saving, setSaving] = useState(false);
  const [editingManagers, setEditingManagers] = useState(false);
  const [managerDraft, setManagerDraft] = useState<Record<string, string>>({});
  const [managerSaving, setManagerSaving] = useState(false);

  async function load() {
    const { data, error } = await api.organization();
    if (error || !data) { setFeedback(error?.message || "Master organisasi belum dapat dimuat."); return; }
    setCompanies(data.companies); setDepartments(data.departments); setDivisions(data.divisions); setOrgPositions(data.positions); setGrades(data.grades);
  }
  async function loadReportingLines() {
    const { data, error } = await api.workspace();
    setReportingLines(error ? [] : (data?.reporting_lines ?? []).filter(row => row.status === "active"));
  }
  useEffect(() => { void load(); void loadReportingLines(); }, []);
  useEffect(() => {
    if (!editingManagers) setManagerDraft(Object.fromEntries(reportingLines.map(row => [row.employee_id, row.manager_id || ""])));
  }, [reportingLines, editingManagers]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setFeedback("");
    const { error } = await api.createOrganizationUnit({ kind, parent_id: form.parent_id, code: form.code.trim().toUpperCase(), name: form.name.trim(),
      grade_id: kind === "position" ? form.grade_id || null : null });
    setFeedback(error ? (error.code === "DUPLICATE" ? "Kode tersebut sudah digunakan." : error.message) : "Data master berhasil ditambahkan.");
    if (!error) { setForm({ code: "", name: "", parent_id: "", grade_id: "" }); await load(); }
    setSaving(false);
  }
  const parentOptions = kind === "department" ? companies : kind === "division" ? departments : divisions;
  const changedManagers = reportingLines.filter(row => (managerDraft[row.employee_id] ?? row.manager_id ?? "") !== (row.manager_id ?? ""));
  async function saveManagerStructure() {
    if (!changedManagers.length) { setEditingManagers(false); return; }
    if (!window.confirm(`Simpan ${changedManagers.length} perubahan struktur atasan? Perubahan ini memengaruhi penugasan dan alur persetujuan.`)) return;
    setManagerSaving(true);
    const failures: string[] = [];
    for (const row of changedManagers) {
      const { error } = await api.setManager({ p_employee_id: row.employee_id, manager_id: managerDraft[row.employee_id] || null });
      if (error) failures.push(`${row.full_name}: ${error.message}`);
    }
    setManagerSaving(false);
    await loadReportingLines();
    if (failures.length) { setFeedback(`${failures.length} dari ${changedManagers.length} perubahan gagal tersimpan — ${failures.join("; ")}`); return; }
    setEditingManagers(false); setFeedback("Struktur atasan berhasil disimpan.");
  }
  const renderOrgNode = (row: ReportingLineRow, path: string[] = []): ReactNode => {
    if (path.includes(row.employee_id) || path.length > 12) return null;
    const children = reportingLines.filter(child => child.manager_id === row.employee_id);
    return <li key={row.employee_id}><div className="org-person"><b>{row.full_name}</b><span>{row.position}</span><small>{row.employee_no} · {row.department}</small></div>
      {children.length > 0 && <ul>{children.map(child => renderOrgNode(child, [...path, row.employee_id]))}</ul>}</li>;
  };

  return <section className="organization-page">
    <div className="employee-titlebar profile-titlebar"><span className="organization-brand"><img src="/armada-logo.png" alt="Armada" /></span>
      <div><p className="eyebrow">MASTER DATA · ORGANISASI</p><h1>Struktur Perusahaan</h1><p>Kelola pilihan dinamis yang digunakan pada profil karyawan dan modul lainnya.</p></div></div>
    <div className="org-summary"><article><span>Perusahaan</span><strong>{companies.length}</strong></article><article><span>Departemen</span><strong>{departments.length}</strong></article>
      <article><span>Divisi / Bagian</span><strong>{divisions.length}</strong></article><article><span>Jabatan</span><strong>{positions.length}</strong></article></div>
    {feedback && !canEditMaster && <div className="request-feedback">{feedback}</div>}
    <section className="reporting-structure">
      <div className="reporting-head"><div><p className="eyebrow">BAGAN ORGANISASI</p><h2>Direktur dan Garis Pelaporan</h2><span>Struktur terkunci untuk mencegah perubahan tidak sengaja.</span></div>
        {canEditManagers && <div>{editingManagers ? <><button className="reject-button" onClick={() => { setEditingManagers(false); setManagerDraft(Object.fromEntries(reportingLines.map(row => [row.employee_id, row.manager_id || ""]))); }}>Batal</button>
          <button className="approve-button" disabled={managerSaving} onClick={() => void saveManagerStructure()}>{managerSaving ? "Menyimpan" : `Simpan Perubahan${changedManagers.length ? ` (${changedManagers.length})` : ""}`}</button></>
          : <button className="outline-action" onClick={() => setEditingManagers(true)}>Edit Struktur</button>}</div>}</div>
      <div className="org-chart-scroll"><div className="org-chart"><div className="director-node"><span>PIMPINAN TERTINGGI</span><b>DIREKTUR</b><small>Armada Group</small></div>
        <ul className="org-root-list">{reportingLines.filter(row => !row.manager_id).map(row => renderOrgNode(row))}</ul></div></div>
      <div className={`manager-editor ${editingManagers ? "editing" : "locked"}`}><div className="account-head"><b>Atasan Langsung</b><span>{editingManagers ? "Pilih atasan, kemudian simpan seluruh perubahan" : "Terkunci · klik Edit Struktur untuk mengubah"}</span></div>
        {reportingLines.map(row => <article key={row.employee_id}><div><b>{row.employee_no} · {row.full_name}</b><small>{row.position} · {row.department}</small></div>
          <select aria-label={`Atasan ${row.full_name}`} disabled={!editingManagers || managerSaving} value={managerDraft[row.employee_id] ?? row.manager_id ?? ""} onChange={event => setManagerDraft(current => ({ ...current, [row.employee_id]: event.target.value }))}>
            <option value="">Direktur / pimpinan tertinggi</option>{reportingLines.filter(manager => manager.employee_id !== row.employee_id).map(manager => <option key={manager.employee_id} value={manager.employee_id}>{manager.employee_no} · {manager.full_name}</option>)}</select></article>)}</div>
    </section>
    <div className="org-layout">
      <section className="org-tree"><div className="settings-head"><div><h2>Struktur Aktif</h2><p>Perusahaan → Departemen → Divisi → Jabatan</p></div></div>
        {companies.map(company => <div className="org-company" key={company.id}><b>{company.name}</b>
          {departments.filter(d => d.company_id === company.id).map(dept => <div className="org-dept" key={dept.id}><strong>{dept.code} · {dept.name}</strong>
            {divisions.filter(v => v.department_id === dept.id).map(division => <div className="org-division" key={division.id}><span>{division.name}</span>
              <small>{positions.filter(p => p.division_id === division.id).map(p => p.name).join(" · ") || "Belum ada jabatan"}</small></div>)}</div>)}</div>)}</section>
      {canEditMaster && <form className="org-form" onSubmit={save}><p className="eyebrow">TAMBAH MASTER</p><h2>Data Organisasi Baru</h2>
        <div className="segmented org-kind">{([["department", "Departemen"], ["division", "Divisi"], ["position", "Jabatan"]] as const).map(([value, label]) =>
          <button key={value} type="button" className={kind === value ? "active" : ""} onClick={() => { setKind(value); setForm({ ...form, parent_id: "" }); }}>{label}</button>)}</div>
        <label>Induk<select required value={form.parent_id} onChange={e => setForm({ ...form, parent_id: e.target.value })}><option value="">Pilih {kind === "department" ? "perusahaan" : kind === "division" ? "departemen" : "divisi"}</option>
          {parentOptions.map(row => <option key={row.id} value={row.id}>{row.code} · {row.name}</option>)}</select></label>
        <label>Kode<input required value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} placeholder={kind === "position" ? "SPV-HCGA" : "HCGA"} /></label>
        <label>Nama<input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Nama resmi" /></label>
        {kind === "position" && <label>Grade<select value={form.grade_id} onChange={e => setForm({ ...form, grade_id: e.target.value })}><option value="">Tanpa grade</option>{grades.map(row => <option key={row.id} value={row.id}>{row.code} · {row.name}</option>)}</select></label>}
        {feedback && <div className="request-feedback">{feedback}</div>}
        <button className="login-button" disabled={saving}>{saving ? "Menyimpan" : "+ Tambah ke Database"}</button></form>}
    </div>
  </section>;
}
