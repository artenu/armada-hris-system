"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AuthApiError, standaloneAuthClient, type StandaloneProfile } from "../../lib/api/apiClient";
import { StandaloneProfileView } from "./StandaloneProfileView";
import { normalizeAddress, type ProfileAddress } from "./profileAddress";

type Address = ProfileAddress;
type EditData = { status: string; missing_fields: string[]; verification_note: string | null;
  employee: Record<string, string | null>; addresses: Array<Address & { address_type: string }> };
type Option = { code: string; name: string; postal_code?: string | null };
const fields = [
  ["personal_email", "Email pribadi", "email"], ["mobile_phone", "Nomor handphone", "tel"],
  ["birth_place", "Tempat lahir", "text"], ["birth_date", "Tanggal lahir", "date"],
  ["id_number", "NIK KTP (16 digit)", "text"], ["npwp_number", "NPWP (opsional)", "text"],
  ["bpjs_health", "BPJS Kesehatan (opsional)", "text"], ["bpjs_employment", "BPJS Ketenagakerjaan (opsional)", "text"],
  ["bank_name", "Nama bank (opsional)", "text"], ["bank_account_no", "Nomor rekening (opsional)", "text"],
  ["bank_account_name", "Nama pemilik rekening (opsional)", "text"],
  ["emergency_contact_name", "Nama kontak darurat", "text"], ["emergency_contact_phone", "Telepon kontak darurat", "tel"],
] as const;
const emptyAddress = (): Address => ({ street_address: "", province_code: "", city_code: "",
  district_code: "", village_code: "", postal_code: "", same_as_ktp: false });
const region = (level: string, parent?: string) => standaloneAuthClient.requestOperation<{ items: Option[] }>(
  `/api/me/profile/regions?${new URLSearchParams({ level, ...(parent ? { parent } : {}) })}`);
const errorText = (error: unknown, fallback: string) => error instanceof AuthApiError
  ? error.detail || error.code : error instanceof Error ? error.message : fallback;

export function AddressFields({ label, value, onChange, loadRegion = region }: { label: string; value: Address; onChange: (value: Address) => void;
  loadRegion?: (level: string, parent?: string) => Promise<{ items: Option[] }> }) {
  const [provinces, setProvinces] = useState<Option[]>([]);
  const [cities, setCities] = useState<Option[]>([]);
  const [districts, setDistricts] = useState<Option[]>([]);
  const [villages, setVillages] = useState<Option[]>([]);
  useEffect(() => { void loadRegion("provinces").then(x => setProvinces(x.items)); }, []);
  useEffect(() => { if (value.province_code) void loadRegion("cities", value.province_code).then(x => setCities(x.items)); }, [value.province_code]);
  useEffect(() => { if (value.city_code) void loadRegion("districts", value.city_code).then(x => setDistricts(x.items)); }, [value.city_code]);
  useEffect(() => { if (value.district_code) void loadRegion("villages", value.district_code).then(x => setVillages(x.items)); }, [value.district_code]);
  function select(key: "province_code" | "city_code" | "district_code" | "village_code", choices: Option[]) {
    const next = { province_code: ["city_code", "district_code", "village_code"], city_code: ["district_code", "village_code"],
      district_code: ["village_code"], village_code: [] }[key];
    return <label>{key === "province_code" ? "Provinsi" : key === "city_code" ? "Kota/Kabupaten" : key === "district_code" ? "Kecamatan" : "Kelurahan"}
      <select value={value[key] || ""} onChange={event => {
        const patch = { ...value, [key]: event.target.value || null };
        next.forEach(field => { (patch as Record<string, string | boolean | null>)[field] = null; });
        if (key === "village_code") patch.postal_code = choices.find(option => option.code === event.target.value)?.postal_code || null;
        onChange(patch);
      }}><option value="">Pilih</option>{choices.map(option => <option key={option.code} value={option.code}>{option.name}</option>)}</select></label>;
  }
  return <fieldset className="profile-address-editor"><legend>{label}</legend>
    {provinces.length === 0 && <p className="request-feedback">Referensi wilayah belum tersedia di database pengembangan.</p>}
    <label>Alamat jalan<textarea value={value.street_address || ""} onChange={event => onChange({ ...value, street_address: event.target.value })} /></label>
    {select("province_code", provinces)}{select("city_code", cities)}{select("district_code", districts)}{select("village_code", villages)}
    <label>Kode pos<input value={value.postal_code || ""} onChange={event => onChange({ ...value, postal_code: event.target.value })} /></label>
  </fieldset>;
}

export function ProfileWorkflow({ profile, onReload }: { profile: StandaloneProfile; onReload: () => Promise<void> }) {
  const [data, setData] = useState<EditData | null>(null);
  const [employee, setEmployee] = useState<Record<string, string | null>>({});
  const [ktp, setKtp] = useState<Address>(emptyAddress);
  const [domicile, setDomicile] = useState<Address>(emptyAddress);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function reload() {
    const response = await standaloneAuthClient.requestOperation<{ data: EditData }>("/api/me/profile/edit");
    setData(response.data); setEmployee(response.data.employee);
    setKtp(normalizeAddress(response.data.addresses.find(row => row.address_type === "ktp")));
    setDomicile(normalizeAddress(response.data.addresses.find(row => row.address_type === "domicile")));
    await onReload();
  }
  useEffect(() => { void reload().catch(() => setMessage("Data edit profil belum dapat dimuat.")); }, []);
  async function save(event?: FormEvent) {
    event?.preventDefault(); setBusy(true); setMessage("");
    try {
      await standaloneAuthClient.requestOperation("/api/me/profile/draft", "PUT", { employee, ktp, domicile: domicile.same_as_ktp ? { ...ktp, same_as_ktp: true } : domicile });
      await reload(); setMessage("Draft profil dan alamat berhasil disimpan.");
    } catch (error) { setMessage(errorText(error, "Draft belum tersimpan.")); }
    finally { setBusy(false); }
  }
  async function submit() {
    setBusy(true); setMessage("");
    try {
      await standaloneAuthClient.requestOperation("/api/me/profile/draft", "PUT", { employee, ktp, domicile: domicile.same_as_ktp ? { ...ktp, same_as_ktp: true } : domicile });
      await standaloneAuthClient.requestOperation("/api/me/profile/submit", "POST");
      await reload(); setMessage("Profil berhasil dikirim dan terkunci sampai diperiksa HCGA.");
    } catch (error) { setMessage(errorText(error, "Profil belum dapat dikirim.")); }
    finally { setBusy(false); }
  }
  if (!data) return <div className="ess-empty">{message || "Memuat data profil…"}</div>;
  const locked = data.status === "submitted" || data.status.startsWith("verified");
  const verified = data.status.startsWith("verified");
  const extraDetails: Array<[string, string]> = [
    ["NIK KTP", data.employee.id_number || "Belum tersedia"], ["NPWP", data.employee.npwp_number || "Belum dilengkapi"],
    ["BPJS Kesehatan", data.employee.bpjs_health || "Belum dilengkapi"],
    ["BPJS Ketenagakerjaan", data.employee.bpjs_employment || "Belum dilengkapi"],
    ["Rekening", [data.employee.bank_name, data.employee.bank_account_no, data.employee.bank_account_name].filter(Boolean).join(" · ") || "Belum dilengkapi"],
  ];
  return <><StandaloneProfileView profile={profile} summaryOnly={!verified} verified={verified} extraDetails={verified ? extraDetails : []} />
    <section className="ess-detail-page profile-workflow">
      <div className="employee-titlebar"><div><p className="eyebrow">VERIFIKASI PROFIL</p><h2>{data.status === "draft" ? "Lengkapi data pribadi" : `Status: ${data.status.replaceAll("_", " ")}`}</h2>
        {data.verification_note && <p>Catatan HCGA: {data.verification_note}</p>}</div></div>
      {!locked && <form className="ess-profile-form" onSubmit={save}>
        {fields.map(([key, label, type]) => <label key={key}>{label}<input type={type} value={employee[key] || ""} maxLength={key === "id_number" ? 16 : undefined}
          onChange={event => setEmployee(current => ({ ...current, [key]: event.target.value }))} /></label>)}
        <label>Jenis kelamin<select value={employee.gender || ""} onChange={event => setEmployee(current => ({ ...current, gender: event.target.value }))}>
          <option value="">Pilih</option><option value="male">Laki-laki</option><option value="female">Perempuan</option></select></label>
        <label>Status perkawinan<select value={employee.marital_status || ""} onChange={event => setEmployee(current => ({ ...current, marital_status: event.target.value }))}>
          <option value="">Pilih</option><option value="single">Belum menikah</option><option value="married">Menikah</option><option value="divorced">Cerai</option><option value="widowed">Duda/Janda</option></select></label>
        <AddressFields label="Alamat KTP" value={ktp} onChange={setKtp} />
        <label className="full-field"><input type="checkbox" checked={domicile.same_as_ktp} onChange={event => setDomicile(event.target.checked ? { ...ktp, same_as_ktp: true } : { ...domicile, same_as_ktp: false })} /> Domisili sama dengan KTP</label>
        {!domicile.same_as_ktp && <AddressFields label="Alamat domisili" value={domicile} onChange={setDomicile} />}
        <div className="profile-workflow-actions"><button className="primary-action" disabled={busy}>Simpan Draft</button>
          <button className="outline-action" type="button" disabled={busy} onClick={() => void submit()}>Kirim untuk verifikasi</button></div>
      </form>}
      {data.status === "submitted" && <p>Profil sedang menunggu pemeriksaan HCGA.</p>}
      {message && <div className="request-feedback" role="status">{message}</div>}
    </section></>;
}

type Review = { employee_id: string; employee_no: string; full_name: string; company: string; position: string;
  status: string; employee_submitted_at: string | null; missing_fields: string[]; verification_note: string | null;
  personal_email: string | null; mobile_phone: string | null; id_number: string | null;
  npwp_number: string | null; bpjs_health: string | null; bpjs_employment: string | null };
// `embedded`: shown as a section of Persetujuan (heading level 2) instead of a page.
export function ProfileReviewWorkspace({ embedded = false }: { embedded?: boolean } = {}) {
  const [items, setItems] = useState<Review[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [missing, setMissing] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function reload() {
    const result = await standaloneAuthClient.requestOperation<{ items: Review[] }>("/api/profile-reviews");
    setItems(result.items.filter(row => row.status === "submitted"));
  }
  useEffect(() => { void reload().catch(() => setMessage("Antrean verifikasi belum dapat dimuat.")); }, []);
  async function decide(id: string, result: "verified_complete" | "verified_incomplete" | "revision_requested") {
    setBusy(true); setMessage("");
    try {
      await standaloneAuthClient.requestOperation(`/api/profile-reviews/${id}/decision`, "POST", {
        result, missing_fields: (missing[id] || "").split(",").map(value => value.trim()).filter(Boolean), note: notes[id] || null });
      await reload(); setMessage("Hasil verifikasi profil berhasil disimpan.");
    } catch (error) { setMessage(errorText(error, "Verifikasi belum tersimpan.")); }
    finally { setBusy(false); }
  }
  return <section className={embedded ? "persetujuan-section persetujuan-profile-reviews profile-workflow" : "ess-detail-page profile-workflow"}>{embedded
    ? <header className="persetujuan-section-header"><div><p className="eyebrow">HCGA</p><h2>Verifikasi Profil Karyawan</h2><p>Periksa data yang dikirim karyawan.</p></div></header>
    : <div className="employee-titlebar"><div>
    <p className="eyebrow">HCGA</p><h1>Verifikasi Profil Karyawan</h1><p>Periksa data yang dikirim karyawan.</p></div></div>}
    {message && <div className="request-feedback" role="status">{message}</div>}
    <div className="approval-list">{items.length === 0 ? <div className="ess-empty">Belum ada profil menunggu verifikasi.</div> : items.map(row =>
      <article className="approval-card" key={row.employee_id}><div className="approval-main"><b>{row.employee_no} · {row.full_name}</b>
        <p>{row.position} · {row.company}</p>
        <div className="profile-review-data">{([
          ["Email pribadi", row.personal_email], ["Telepon", row.mobile_phone], ["NIK", row.id_number],
          ["NPWP", row.npwp_number], ["BPJS Kesehatan", row.bpjs_health], ["BPJS TK", row.bpjs_employment]
        ] as const).map(([label, value]) => <span key={label}>{label}<strong>{value || "Belum diisi"}</strong></span>)}</div>
        <label>Field belum lengkap<input value={missing[row.employee_id] || ""} onChange={event => setMissing(current => ({ ...current, [row.employee_id]: event.target.value }))} placeholder="Pisahkan dengan koma" /></label>
        <label>Catatan HCGA<textarea value={notes[row.employee_id] || ""} onChange={event => setNotes(current => ({ ...current, [row.employee_id]: event.target.value }))} /></label>
      </div><div className="profile-review-actions"><button className="approve-button" disabled={busy} onClick={() => void decide(row.employee_id, "verified_complete")}>Verifikasi Lengkap</button>
        <button className="outline-action" disabled={busy} onClick={() => void decide(row.employee_id, "verified_incomplete")}>Verifikasi dengan Data Kosong</button>
        <button className="reject-button" disabled={busy} onClick={() => void decide(row.employee_id, "revision_requested")}>Minta Revisi</button></div></article>)}</div>
  </section>;
}
