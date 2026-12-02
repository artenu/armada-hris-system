"use client";
// V17.37 HCGA EmployeeProfileEditor ("Profil Karyawan") with the HR-program
// exclusion panel and biodata PDF from the Karyawan detail. Ported onto the
// HCGA-only full-profile contract; compensation reuses the PIN-protected
// Payroll editor, as V17 embedded it here.
import { useEffect, useState, type FormEvent } from "react";
import { employeeProfileApi, fullProfileFields, type FullProfile } from "./api/employeeProfile.ts";
import { employeeApi } from "./api/employeeApi.ts";
import { AddressFields } from "../profile/ProfileWorkflow.tsx";
import { normalizeAddress, type ProfileAddress } from "../profile/profileAddress.ts";
import type { DirectoryReferences } from "./StandaloneEmployeeDirectory.ts";
import { CompensationEditor } from "../payroll/components/CompensationEditor.tsx";
import { buildBiodataPdfBlob, fieldDate } from "../../lib/documents/biodataPdf";
import PdfBiodataViewer from "../../components/PdfBiodataViewer.tsx";
import { localDateKey } from "../../lib/legacyPrint.ts";

const api = employeeProfileApi();
const str = (value: unknown) => (value === null || value === undefined ? "" : String(value));
function cutoffMonthFromDate(value: string | null | undefined) { if (!value) return ""; const date = new Date(`${value}T00:00:00`); if (date.getDate() >= 26) date.setMonth(date.getMonth() + 1); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`; }
function cutoffRangeFromMonth(value: string) { const match = value.match(/^(\d{4})-(\d{2})$/); if (!match) return null; const year = Number(match[1]), month = Number(match[2]) - 1; return { start: localDateKey(new Date(year, month - 1, 26)), end: localDateKey(new Date(year, month, 25)) }; }
function ageInYears(value: string | null | undefined) {
  if (!value) return null; const birth = new Date(`${value}T00:00:00`); const today = new Date();
  let age = today.getFullYear() - birth.getFullYear(); if (today < new Date(today.getFullYear(), birth.getMonth(), birth.getDate())) age -= 1; return age;
}
const addressComplete = (value: ProfileAddress) => Boolean(value.street_address?.trim() && value.province_code && value.city_code && value.district_code && value.village_code && value.postal_code);

type NamedAddress = { address_type: string; street_address: string | null; village: string | null; district: string | null;
  city: string | null; province: string | null; postal_code: string | null };
const MARITAL_LABEL: Record<string, string> = { single: "Belum menikah", married: "Menikah", divorced: "Cerai" };
// The full-profile API stores addresses as region codes only and the legacy `address`
// column is empty, so the PDF printed "Alamat: -". Named addresses come from the
// employee detail API (the same source as the Detail dialog).
function addressLine(addresses: NamedAddress[] | undefined) {
  const text = (a: NamedAddress) => [a.street_address, a.village, a.district, a.city, a.province, a.postal_code].filter(Boolean).join(", ");
  const ktp = addresses?.find(a => a.address_type === "ktp"), dom = addresses?.find(a => a.address_type === "domicile");
  if (!ktp && !dom) return null;
  const parts = [ktp && `KTP: ${text(ktp)}`, dom && (ktp && text(dom) === text(ktp) ? "Domisili: sama dengan KTP" : `Domisili: ${text(dom)}`)];
  return parts.filter(Boolean).join(" · ");
}
export async function loadNamedAddresses(employeeId: string): Promise<NamedAddress[]> {
  try { return (await employeeApi.detail(employeeId)).employee.addresses; } catch { return []; }
}

export async function buildEmployeeBiodata(employee: FullProfile, addresses?: NamedAddress[]) {
  const e = (key: string) => (employee[key] ?? null) as string | null;
  return buildBiodataPdfBlob({ docTitle: "BIODATA KARYAWAN", subtitle: `${employee.full_name} · ${employee.employee_no}`, sections: [
    { heading: "Data Diri", fields: [["Nama Lengkap", employee.full_name], ["No. Induk Karyawan", employee.employee_no], ["NIK", e("id_number")], ["NPWP", e("npwp_number")],
      ["Tempat Lahir", e("birth_place")], fieldDate("Tanggal Lahir", e("birth_date")), ["Jenis Kelamin", e("gender") === "male" ? "Laki-laki" : e("gender") === "female" ? "Perempuan" : e("gender")],
      ["Status Pernikahan", MARITAL_LABEL[e("marital_status") ?? ""] ?? e("marital_status")], ["Pendidikan Akhir", e("education_level")],
      ["Alamat", addressLine(addresses) ?? e("address")]] },
    { heading: "Kontak", fields: [["No. HP", e("mobile_phone")], ["Email Kantor", e("work_email")], ["Email Pribadi", e("personal_email")], ["Kontak Darurat", e("emergency_contact_name")], ["No. Telepon Darurat", e("emergency_contact_phone")]] },
    { heading: "Kepegawaian", fields: [["Perusahaan", e("company")], ["Jabatan", e("position")], ["Departemen", e("department")], ["Divisi", e("division")], ["Lokasi Kerja", e("work_location")],
      ["Jenis Kepegawaian", e("employment_type")], ["Hubungan Kerja", e("employment_relationship") === "pkwtt" ? "PKWTT" : e("employment_relationship") === "pkwt" ? "PKWT" : e("employment_relationship")],
      ["Status", employee.status === "active" ? "Aktif" : employee.status === "inactive" ? "Nonaktif" : "Cuti"], fieldDate("Tanggal Bergabung", e("join_date")), fieldDate("Tanggal Nonaktif", e("inactive_date")),
      fieldDate("Mulai Kontrak", e("contract_start")), fieldDate("Akhir Kontrak", e("contract_end")), ["Kode PTKP", e("ptkp_code")], ["Golongan/Grade", e("grade")]] },
    { heading: "Rekening & BPJS", fields: [["Nama Bank", e("bank_name")], ["No. Rekening", e("bank_account_no")], ["Atas Nama", e("bank_account_name")], ["BPJS Kesehatan", e("bpjs_health")], ["BPJS Ketenagakerjaan", e("bpjs_employment")]] },
  ], footerNote: "Dokumen ini dihasilkan otomatis dari data yang tersimpan di menu Karyawan. Perubahan data harus dilakukan melalui menu tersebut." });
}

export function EmployeeProfileEditor({ employeeId, references, onBack, onSaved }: {
  employeeId: string; references: DirectoryReferences; onBack: () => void; onSaved: () => void;
}) {
  const [data, setData] = useState<FullProfile | null>(null);
  const [ktp, setKtp] = useState<ProfileAddress>(normalizeAddress());
  const [domicile, setDomicile] = useState<ProfileAddress>(normalizeAddress());
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [programExclusionReason, setProgramExclusionReason] = useState("");
  const [programExclusionMessage, setProgramExclusionMessage] = useState("");
  const [savingProgramExclusion, setSavingProgramExclusion] = useState(false);
  const [pdfViewer, setPdfViewer] = useState<{ title: string; blobUrl: string; fileName: string } | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);

  async function load() {
    const { data: result, error } = await api.load(employeeId);
    if (error || !result) { setMessage(error?.message || "Profil lengkap belum dapat dimuat."); return; }
    setData(result.profile); setProgramExclusionReason(str(result.profile.hr_program_exclusion_reason));
    setKtp(normalizeAddress(result.addresses.find(a => a.address_type === "ktp")));
    setDomicile(normalizeAddress(result.addresses.find(a => a.address_type === "domicile")));
    const link = await api.photoLink(employeeId); setPhotoUrl(link.data?.url ?? null);
  }
  useEffect(() => { void load(); }, [employeeId]);
  if (!data) return <section className="profile-editor-page"><button className="outline-action" onClick={onBack}>← Kembali</button>
    <div className="request-feedback">{message || "Memuat profil lengkap…"}</div></section>;
  const field = (key: string, value: string | null) => setData(current => current ? { ...current, [key]: value } : current);
  const numericField = (key: string, value: string) => field(key, value.replace(/\D/g, ""));
  const input = (label: string, key: string, type = "text", extra: Record<string, unknown> = {}) =>
    <label>{label}<input type={type} value={str(data[key])} onChange={e => field(key, e.target.value || null)} {...extra} /></label>;
  const digits = (label: string, key: string, maxLength?: number) =>
    <label>{label}<input inputMode="numeric" pattern="[0-9]*" maxLength={maxLength} value={str(data[key])} onChange={e => numericField(key, e.target.value)} /></label>;

  async function uploadProfilePhoto(file?: File) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 3 * 1024 * 1024) { setMessage("Gunakan file gambar JPG/PNG/WebP dengan ukuran maksimal 3 MB."); return; }
    setUploadingPhoto(true);
    const { error } = await api.uploadPhoto(employeeId, file);
    setUploadingPhoto(false);
    if (error) { setMessage(`Foto belum berhasil diunggah: ${error.message}`); return; }
    setMessage("Foto profil berhasil diperbarui."); await load(); onSaved();
  }
  async function saveProgramExclusion(enabled: boolean) {
    if (enabled && programExclusionReason.trim().length < 3) { setProgramExclusionMessage("Alasan wajib diisi minimal 3 karakter."); return; }
    setSavingProgramExclusion(true); setProgramExclusionMessage("");
    const { error } = await api.setProgramExclusion(employeeId, enabled, enabled ? programExclusionReason.trim() : null);
    setSavingProgramExclusion(false);
    if (error) { setProgramExclusionMessage(error.message); return; }
    setData(current => current ? { ...current, hr_program_excluded: enabled, hr_program_exclusion_reason: enabled ? programExclusionReason.trim() : null } : current);
    setProgramExclusionMessage(enabled ? "Karyawan dikecualikan dari program HR." : "Pengecualian dibatalkan.");
  }
  async function viewBiodata() {
    if (!data) return; setPdfBusy(true);
    try { const blob = await buildEmployeeBiodata(data, await loadNamedAddresses(employeeId)); setPdfViewer({ title: `Biodata — ${data.full_name}`, blobUrl: URL.createObjectURL(blob), fileName: `Biodata_${data.full_name.replace(/\s+/g, "_")}.pdf` }); }
    catch (e) { window.alert(e instanceof Error ? e.message : "Gagal menyiapkan PDF biodata."); }
    finally { setPdfBusy(false); }
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!data) return; setSaving(true);
    const payload: Record<string, unknown> = Object.fromEntries(fullProfileFields.map(key => [key, data[key] === "" || data[key] === undefined ? null : data[key]]));
    payload.full_name = String(data.full_name).toUpperCase();
    payload.inactive_date = data.status === "inactive" ? data.inactive_date || localDateKey(new Date()) : null;
    const isDeactivation = data.status === "inactive";
    const effectiveDomicile = domicile.same_as_ktp || !addressComplete(domicile) ? { ...ktp, same_as_ktp: true } : domicile;
    if (!isDeactivation && !addressComplete(ktp)) { setMessage("Belum disimpan: lengkapi alamat KTP sampai kode pos. Domisili kosong akan otomatis disamakan dengan KTP."); setSaving(false); return; }
    const { data: saved, error } = await api.save(employeeId, { payload, ktp: isDeactivation ? null : ktp, domicile: isDeactivation ? null : effectiveDomicile });
    if (error) { setMessage(`${isDeactivation ? "Status nonaktif" : "Profil lengkap"} belum dapat disimpan: ${error.message}`); setSaving(false); return; }
    const profile = (isDeactivation ? saved : saved?.profile) as FullProfile | undefined;
    if (!profile || (!isDeactivation && (!Array.isArray(saved?.addresses) || saved.addresses.length !== 2))) {
      setMessage(isDeactivation ? "Database tidak mengembalikan hasil penonaktifan karyawan." : "Database tidak mengembalikan paket profil dan dua alamat yang lengkap."); setSaving(false); return;
    }
    const persisted = Object.entries(payload).every(([key, value]) => str(profile[key]) === str(value));
    if (!persisted) { setMessage("Database belum mengembalikan seluruh perubahan. Data tidak ditandai berhasil; silakan periksa hak akses atau migrasi profil."); setSaving(false); return; }
    await load(); onSaved();
    setMessage(isDeactivation ? "Karyawan berhasil dinonaktifkan. Kelengkapan biodata dilewati khusus proses terminasi." : "Profil dan dua alamat berhasil disimpan dalam satu transaksi dan diverifikasi.");
    setSaving(false);
  }
  const options = (rows: Array<{ id: string; name: string; code?: string }>) => rows.map(x => <option key={x.id} value={x.id}>{x.code ? `${x.code} · ` : ""}{x.name}</option>);
  const age = ageInYears(str(data.birth_date) || null);

  return <section className="profile-editor-page">
    <div className="employee-titlebar"><div><p className="eyebrow">MASTER KARYAWAN · {data.employee_no}</p><h1>{data.full_name}</h1>
      <p>{age === null ? "Usia belum diisi" : `${age} tahun`} · {str(data.position)}</p>
      <div className="title-actions">{photoUrl && <img className="profile-editor-photo" src={photoUrl} alt="Foto karyawan" />}
        <label className="photo-upload-button">{uploadingPhoto ? "Mengunggah" : "Ubah foto"}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploadingPhoto} onChange={event => { void uploadProfilePhoto(event.target.files?.[0]); event.currentTarget.value = ""; }} /></label>
        <button type="button" className="outline-action" disabled={pdfBusy} onClick={() => void viewBiodata()}>{pdfBusy ? "Menyiapkan PDF…" : "Biodata PDF"}</button></div></div>
      <button className="outline-action" onClick={onBack}>← Kembali</button></div>
    <div className="program-exclusion-panel"><div className="program-exclusion-head"><div><b>Status program HR</b><small>Mengecualikan karyawan dari seleksi Assessment (30/60/90 hari, 3/6 bulan) dan program HR sejenis. Tidak memengaruhi Payroll.</small></div>
      <label className="program-exclusion-switch"><input type="checkbox" checked={Boolean(data.hr_program_excluded)} disabled={savingProgramExclusion}
        onChange={e => { if (!e.target.checked) void saveProgramExclusion(false); else setData({ ...data, hr_program_excluded: true }); }} /><span>{data.hr_program_excluded ? "Dikecualikan" : "Ikut program"}</span></label></div>
      {data.hr_program_excluded && <div className="program-exclusion-reason"><label>Alasan pengecualian<input type="text" value={programExclusionReason} onChange={e => setProgramExclusionReason(e.target.value)} placeholder="Contoh: Non-operasional, hanya ditempel untuk kategori penggajian" disabled={savingProgramExclusion} /></label>
        <button type="button" className="outline-action" disabled={savingProgramExclusion} onClick={() => void saveProgramExclusion(true)}>{savingProgramExclusion ? "Menyimpan" : "Simpan Alasan"}</button></div>}
      {programExclusionMessage && <div className="request-feedback">{programExclusionMessage}</div>}
      {data.hr_program_excluded && data.hr_program_exclusion_set_at && <small className="program-exclusion-meta">Diatur {new Date(String(data.hr_program_exclusion_set_at)).toLocaleString("id-ID")}</small>}</div>
    <form className="profile-editor" onSubmit={save}>
      <section><h2>Identitas Pribadi</h2><div className="form-grid">
        <label>Employee ID / Nomor Karyawan<input value={data.employee_no} readOnly aria-readonly="true" /><small>Dibuat saat pendaftaran dan tidak dapat diubah.</small></label>
        <label>Nama lengkap<input required value={data.full_name} onChange={e => field("full_name", e.target.value)} /></label>
        {digits("NIK KTP", "id_number", 16)}{input("Tempat lahir", "birth_place")}{input("Tanggal lahir", "birth_date", "date")}
        <label>Jenis kelamin<select value={str(data.gender)} onChange={e => field("gender", e.target.value || null)}><option value="">Pilih</option><option value="male">Laki-laki</option><option value="female">Perempuan</option></select></label>
        <label>Status perkawinan<select value={str(data.marital_status)} onChange={e => field("marital_status", e.target.value || null)}><option value="">Pilih</option><option value="single">Belum menikah</option><option value="married">Menikah</option><option value="divorced">Cerai</option></select></label>
      </div>
        <AddressFields label="Alamat KTP" value={ktp} onChange={setKtp} loadRegion={api.regions} />
        <label className="setting-check"><input type="checkbox" checked={domicile.same_as_ktp} onChange={e => setDomicile({ ...domicile, same_as_ktp: e.target.checked })} /><span><b>Domisili sama dengan KTP</b><small>Domisili kosong otomatis disamakan dengan KTP.</small></span></label>
        {!domicile.same_as_ktp && <AddressFields label="Alamat Domisili" value={domicile} onChange={setDomicile} loadRegion={api.regions} />}
      </section>
      <section><h2>Pekerjaan & Kontrak</h2><div className="form-grid">
        <label>Perusahaan / entitas pajak<select required value={str(data.company_id)} onChange={e => field("company_id", e.target.value)}>{options(references.companies)}</select></label>
        <label>Jabatan<select value={str(data.position_id)} onChange={e => field("position_id", e.target.value)}>{options(references.positions)}</select></label>
        <label>Lokasi kerja<select value={str(data.work_location_id)} onChange={e => field("work_location_id", e.target.value)}>{options(references["work-locations"])}</select></label>
        <label>Hubungan kerja<select value={str(data.employment_type_id)} onChange={e => field("employment_type_id", e.target.value)}>{options(references["employment-types"])}</select></label>
        <label>Status<select value={data.status} onChange={e => { const status = e.target.value as FullProfile["status"]; setData({ ...data, status, inactive_date: status === "inactive" ? (str(data.inactive_date) || localDateKey(new Date())) : null }); }}>
          <option value="active">Aktif</option><option value="on_leave">Cuti</option><option value="inactive">Nonaktif</option></select></label>
        <label className={`termination-field ${data.status !== "inactive" ? "inactive-control" : ""}`}>Periode nonaktif (cut-off 26–25)
          <input type="month" value={cutoffMonthFromDate(str(data.inactive_date))} disabled={data.status !== "inactive"} onChange={e => { const range = cutoffRangeFromMonth(e.target.value); const current = str(data.inactive_date); if (range) setData({ ...data, inactive_date: current && current >= range.start && current <= range.end ? current : range.end }); }} />
          <small>Pilih periode untuk mengisi tanggal 25 sebagai default; tanggal masih dapat disesuaikan.</small></label>
        <label className={`termination-field ${data.status !== "inactive" ? "inactive-control" : ""}`}>Tanggal kerja terakhir {data.status === "inactive" ? "(wajib)" : ""}
          <input type="date" value={str(data.inactive_date)} min={str(data.join_date) || undefined} disabled={data.status !== "inactive"} required={data.status === "inactive"} onChange={e => field("inactive_date", e.target.value || null)} />
          <small>{data.status === "inactive" ? "Tanggal ini tetap dihitung sebagai hari kerja terakhir dan menjadi acuan KR serta payroll prorata." : "Pilih Status Nonaktif untuk membuka tanggal kerja terakhir."}</small></label>
        {input("Tanggal masuk", "join_date", "date")}{input("Mulai kontrak", "contract_start", "date")}{input("Berakhir kontrak", "contract_end", "date")}
      </div></section>
      <section><h2>Kontak & Darurat</h2><div className="form-grid">
        {input("Email kerja", "work_email", "email")}{input("Email pribadi", "personal_email", "email")}{input("Nomor HP", "mobile_phone")}{input("Kontak darurat", "emergency_contact_name")}{input("HP kontak darurat", "emergency_contact_phone")}
      </div></section>
      <section><h2>Pajak, BPJS & Rekening</h2><div className="form-grid">
        <label>PTKP<select value={str(data.ptkp_code) || "TK/0"} onChange={e => field("ptkp_code", e.target.value)}>{["TK/0", "K/0", "K/1", "K/2", "K/3"].map(v => <option key={v}>{v}</option>)}</select></label>
        {digits("NPWP", "npwp_number")}{digits("BPJS Kesehatan", "bpjs_health")}{digits("BPJS Ketenagakerjaan", "bpjs_employment")}{input("Bank", "bank_name")}{digits("Nomor rekening", "bank_account_no")}{input("Nama pemilik rekening", "bank_account_name")}
      </div></section>
      {message && <div className="request-feedback" role="status">{message}</div>}
      <div className="profile-save"><button className="login-button" disabled={saving}>{saving ? "Menyimpan" : "Simpan Profil Lengkap"}</button></div>
    </form>
    {/* Outside the profile form so its PIN dialog and buttons never submit it. */}
    <section className="compensation-master"><div className="section-heading"><div><p className="eyebrow">AKSES TERBATAS · PAYROLL</p><h2>Kompensasi & Payroll</h2><p>Nominal tersembunyi secara default. Edit menggunakan PIN yang sama dengan menu Payroll.</p></div></div>
      <CompensationEditor employeeId={employeeId} /></section>
    {pdfViewer && <PdfBiodataViewer title={pdfViewer.title} blobUrl={pdfViewer.blobUrl} fileName={pdfViewer.fileName} onClose={() => { URL.revokeObjectURL(pdfViewer.blobUrl); setPdfViewer(null); }} />}
  </section>;
}
