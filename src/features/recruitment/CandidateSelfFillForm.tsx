"use client";
import { useEffect, useMemo, useState } from "react";
import { candidatePublicApi } from "./api/recruitment.ts";
import { formatThousands, unformatThousands } from "../../lib/formatNumber";
import { CandidateDomicileAddressFields, YesNoQuestion, blankCandidateAddress, PTKP_OPTIONS, type CandidateDomicileAddress } from "./candidateAddressFields";

// ============================================================
// Form isi biodata mandiri kandidat (FR.HCGA.01.02), tanpa login - diakses
// lewat token acak (RPC get_candidate_self_fill_form / submit_candidate_self_fill,
// keduanya SECURITY DEFINER dan bisa dieksekusi oleh role anon).
//
// Komponen ini murni menerima `token` sebagai prop supaya bisa dipakai dari
// DUA jalur build yang berbeda:
//   1. app/rekrutmen/biodata/[token]/page.tsx - rute Next.js (dev server /
//      vinext), token didapat lewat useParams().
//   2. cpanel/rekrutmen/biodata/main.tsx - entry statis untuk deploy cPanel
//      (lihat vite.cpanel.config.ts), yang TIDAK punya router Next.js sama
//      sekali (cpanel/main.tsx cuma me-mount app/page.tsx sebagai SPA polos).
//      Token di jalur ini dibaca langsung dari window.location.pathname.
// Jangan taruh logika khusus Next.js (useParams, next/navigation, dst.) di
// sini - taruh di wrapper page.tsx saja - supaya komponen ini tetap bisa
// di-mount oleh entry cPanel yang statis.
// ============================================================

type FamilyRow = { hubungan: string; nama: string; usia: string; pendidikan: string; pekerjaan: string };
type EducationRow = { jenjang: string; institusi: string; jurusan: string; tahun_lulus: string; nilai: string };
type WorkRow = { perusahaan: string; jabatan: string; periode: string; alasan_keluar: string };
type CourseRow = { bidang: string; penyelenggara: string; sertifikasi: string; tahun: string };
type TraitRow = { kekuatan: string; area_pengembangan: string };

type Draft = {
  birth_place: string; birth_date: string; id_number: string; address: CandidateDomicileAddress;
  marital_status_admin: string; email: string; gender: string; npwp_number: string; ptkp_status: string;
  bank_name: string; bank_account_no: string; bank_account_name: string;
  screen_willing_mon_sat: boolean | null; screen_domicile_jakbar: boolean | null;
  screen_willing_relocate: boolean | null; screen_bound_other_contract: boolean | null;
  family_members: FamilyRow[]; education_history: EducationRow[]; work_experience: WorkRow[];
  courses_certifications: CourseRow[]; personality_traits: TraitRow[];
  skills_text: string;
  ref_work_name: string; ref_work_phone: string; ref_work_institution: string; ref_work_relation: string;
  ref_prof_name: string; ref_prof_phone: string; ref_prof_institution: string; ref_prof_relation: string;
  salary_expectation: string; source_of_info: string; work_readiness: string; current_status: string;
};

function emptyDraft(): Draft {
  return {
    birth_place: "", birth_date: "", id_number: "", address: blankCandidateAddress(), marital_status_admin: "", email: "",
    gender: "", npwp_number: "", ptkp_status: "",
    bank_name: "", bank_account_no: "", bank_account_name: "",
    screen_willing_mon_sat: null, screen_domicile_jakbar: null, screen_willing_relocate: null, screen_bound_other_contract: null,
    family_members: [], education_history: [], work_experience: [], courses_certifications: [], personality_traits: [],
    skills_text: "",
    ref_work_name: "", ref_work_phone: "", ref_work_institution: "", ref_work_relation: "",
    ref_prof_name: "", ref_prof_phone: "", ref_prof_institution: "", ref_prof_relation: "",
    salary_expectation: "", source_of_info: "", work_readiness: "", current_status: "",
  };
}

type RawDraft = Record<string, unknown>;

function toStr(v: unknown): string {
  return v === null || v === undefined ? "" : String(v);
}
function toBoolOrNull(v: unknown): boolean | null {
  return typeof v === "boolean" ? v : null;
}
function mapDraft(raw: RawDraft | null | undefined): Draft {
  const base = emptyDraft();
  if (!raw) return base;
  return {
    birth_place: toStr(raw.birth_place), birth_date: toStr(raw.birth_date), id_number: toStr(raw.id_number),
    address: {
      street_address: toStr(raw.domicile_street_address), province_code: toStr(raw.domicile_province_code),
      city_code: toStr(raw.domicile_city_code), district_code: toStr(raw.domicile_district_code),
      village_code: toStr(raw.domicile_village_code), postal_code: toStr(raw.domicile_postal_code),
    },
    marital_status_admin: toStr(raw.marital_status_admin), email: toStr(raw.email),
    gender: toStr(raw.gender), npwp_number: toStr(raw.npwp_number), ptkp_status: toStr(raw.ptkp_status),
    bank_name: toStr(raw.bank_name), bank_account_no: toStr(raw.bank_account_no), bank_account_name: toStr(raw.bank_account_name),
    screen_willing_mon_sat: toBoolOrNull(raw.screen_willing_mon_sat), screen_domicile_jakbar: toBoolOrNull(raw.screen_domicile_jakbar),
    screen_willing_relocate: toBoolOrNull(raw.screen_willing_relocate), screen_bound_other_contract: toBoolOrNull(raw.screen_bound_other_contract),
    family_members: Array.isArray(raw.family_members) ? (raw.family_members as FamilyRow[]) : [],
    education_history: Array.isArray(raw.education_history) ? (raw.education_history as EducationRow[]) : [],
    work_experience: Array.isArray(raw.work_experience) ? (raw.work_experience as WorkRow[]) : [],
    courses_certifications: Array.isArray(raw.courses_certifications) ? (raw.courses_certifications as CourseRow[]) : [],
    personality_traits: Array.isArray(raw.personality_traits) ? (raw.personality_traits as TraitRow[]) : [],
    skills_text: toStr(raw.skills_text),
    ref_work_name: toStr(raw.ref_work_name), ref_work_phone: toStr(raw.ref_work_phone),
    ref_work_institution: toStr(raw.ref_work_institution), ref_work_relation: toStr(raw.ref_work_relation),
    ref_prof_name: toStr(raw.ref_prof_name), ref_prof_phone: toStr(raw.ref_prof_phone),
    ref_prof_institution: toStr(raw.ref_prof_institution), ref_prof_relation: toStr(raw.ref_prof_relation),
    salary_expectation: raw.salary_expectation === null || raw.salary_expectation === undefined ? "" : String(raw.salary_expectation),
    source_of_info: toStr(raw.source_of_info), work_readiness: toStr(raw.work_readiness), current_status: toStr(raw.current_status),
  };
}

export default function CandidateSelfFillForm({ token }: { token: string }) {
  // Anonymous, token-scoped Node API (no session; only this candidate's draft).
  const api = useMemo(() => candidatePublicApi(token), [token]);
  const [phase, setPhase] = useState<"loading" | "form" | "invalid" | "success">("loading");
  const [errorMsg, setErrorMsg] = useState("");
  const [candidateName, setCandidateName] = useState("");
  const [phoneNo, setPhoneNo] = useState("");
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  useEffect(() => {
    if (!token) { setPhase("invalid"); setErrorMsg("Tautan tidak lengkap."); return; }
    let active = true;
    (async () => {
      const { data, error } = await api.selfFillForm();
      if (!active) return;
      if (error) {
        setPhase("invalid");
        setErrorMsg(error.message || "Tautan tidak valid atau sudah kedaluwarsa.");
        return;
      }
      const payload = data as { candidate_name?: string; phone_no?: string; draft?: RawDraft } | null;
      setCandidateName(payload?.candidate_name || "");
      setPhoneNo(payload?.phone_no || "");
      setDraft(mapDraft(payload?.draft));
      setPhase("form");
    })();
    return () => { active = false; };
  }, [token]);

  function addRow<K extends "family_members" | "education_history" | "work_experience" | "courses_certifications" | "personality_traits">(key: K, row: Draft[K][number]) {
    setDraft((d) => ({ ...d, [key]: [...d[key], row] }));
  }
  function removeRow<K extends "family_members" | "education_history" | "work_experience" | "courses_certifications" | "personality_traits">(key: K, idx: number) {
    setDraft((d) => ({ ...d, [key]: d[key].filter((_, i) => i !== idx) }));
  }
  function updateRow<K extends "family_members" | "education_history" | "work_experience" | "courses_certifications" | "personality_traits">(key: K, idx: number, field: string, value: string) {
    setDraft((d) => ({
      ...d,
      [key]: d[key].map((r, i) => (i === idx ? { ...r, [field]: value } : r)) as Draft[K],
    }));
  }

  async function submit() {
    if (!consent) { setSubmitError("Centang persetujuan data terlebih dahulu sebelum mengirim."); return; }
    setSubmitting(true);
    setSubmitError("");
    const { error } = await api.submitSelfFill({
      birth_place: draft.birth_place || null, birth_date: draft.birth_date || null, id_number: draft.id_number || null,
      domicile_address: null, marital_status_admin: draft.marital_status_admin || null, email: draft.email || null,
      family_members: draft.family_members, education_history: draft.education_history, work_experience: draft.work_experience,
      courses_certifications: draft.courses_certifications, personality_traits: draft.personality_traits, skills_text: draft.skills_text || null,
      ref_work_name: draft.ref_work_name || null, ref_work_phone: draft.ref_work_phone || null, ref_work_institution: draft.ref_work_institution || null, ref_work_relation: draft.ref_work_relation || null,
      ref_prof_name: draft.ref_prof_name || null, ref_prof_phone: draft.ref_prof_phone || null, ref_prof_institution: draft.ref_prof_institution || null, ref_prof_relation: draft.ref_prof_relation || null,
      salary_expectation: draft.salary_expectation ? Number(draft.salary_expectation) : null,
      source_of_info: draft.source_of_info || null, work_readiness: draft.work_readiness || null, current_status: draft.current_status || null,
      consent,
      domicile_street_address: draft.address.street_address || null, domicile_province_code: draft.address.province_code || null,
      domicile_city_code: draft.address.city_code || null, domicile_district_code: draft.address.district_code || null,
      domicile_village_code: draft.address.village_code || null, domicile_postal_code: draft.address.postal_code || null,
      bank_name: draft.bank_name || null, bank_account_no: draft.bank_account_no || null, bank_account_name: draft.bank_account_name || null,
      screen_willing_mon_sat: draft.screen_willing_mon_sat, screen_domicile_jakbar: draft.screen_domicile_jakbar,
      screen_willing_relocate: draft.screen_domicile_jakbar === false ? draft.screen_willing_relocate : null,
      screen_bound_other_contract: draft.screen_bound_other_contract,
      gender: draft.gender || null, npwp_number: draft.npwp_number || null, ptkp_status: draft.ptkp_status || null,
    });
    setSubmitting(false);
    if (error) { setSubmitError(error.message || "Gagal mengirim biodata. Coba lagi."); return; }
    setPhase("success");
  }

  if (phase === "loading") {
    return (
      <div className="selffill-shell">
        <div className="selffill-center"><div className="selffill-spinner" aria-hidden="true" /><p>Memuat formulir…</p></div>
      </div>
    );
  }

  if (phase === "invalid") {
    return (
      <div className="selffill-shell">
        <div className="selffill-center">
          <img src="/armada-logo.png" alt="Armada Group" className="selffill-logo" />
          <h1>Tautan Tidak Dapat Dibuka</h1>
          <p className="selffill-error-text">{errorMsg}</p>
          <p className="selffill-muted">Hubungi tim HCGA Armada Group untuk mendapatkan tautan baru.</p>
        </div>
      </div>
    );
  }

  if (phase === "success") {
    return (
      <div className="selffill-shell">
        <div className="selffill-center">
          <img src="/armada-logo.png" alt="Armada Group" className="selffill-logo" />
          <div className="selffill-success-badge">✓</div>
          <h1>Biodata Terkirim</h1>
          <p>Terima kasih, {candidateName || "Kandidat"}. Data Anda sudah kami terima dan akan diproses oleh tim HCGA Armada Group.</p>
          <p className="selffill-muted">Anda dapat menutup halaman ini.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="selffill-shell">
      <header className="selffill-topbar">
        <img src="/armada-logo.png" alt="Armada Group" className="selffill-logo-sm" />
        <div>
          <p className="selffill-eyebrow">FR.HCGA.01.02 · FORM APLIKASI CALON KARYAWAN</p>
          <h1>Biodata Calon Karyawan</h1>
        </div>
      </header>

      <main className="selffill-main">
        <div className="selffill-intro">
          <p><b>{candidateName || "Kandidat"}</b>{phoneNo ? ` · ${phoneNo}` : ""}</p>
          <p className="selffill-muted">Mohon lengkapi biodata di bawah ini dengan data yang benar. Isi &quot;-&quot; atau kosongkan bagian yang tidak berlaku.</p>
        </div>

        <section className="selffill-card">
          <h2>A. Data Pribadi</h2>
          <div className="selffill-grid">
            <label>Tempat Lahir<input value={draft.birth_place} onChange={(e) => setDraft({ ...draft, birth_place: e.target.value })} /></label>
            <label>Tanggal Lahir<input type="date" value={draft.birth_date} onChange={(e) => setDraft({ ...draft, birth_date: e.target.value })} /></label>
            <label>Jenis Kelamin<select value={draft.gender} onChange={(e) => setDraft({ ...draft, gender: e.target.value })}>
              <option value="">Pilih</option><option value="male">Laki-laki</option><option value="female">Perempuan</option>
            </select></label>
            <label>No. KTP<input value={draft.id_number} onChange={(e) => setDraft({ ...draft, id_number: e.target.value })} /></label>
            <label>No. NPWP<input value={draft.npwp_number} onChange={(e) => setDraft({ ...draft, npwp_number: e.target.value })} placeholder="Kosongkan jika belum punya" /></label>
            <label>Email<input type="email" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} /></label>
            <label>Status PTKP<select value={draft.ptkp_status} onChange={(e) => setDraft({ ...draft, ptkp_status: e.target.value })}>
              <option value="">Pilih</option>{PTKP_OPTIONS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select></label>
          </div>
          <p className="selffill-muted" style={{ marginTop: 14, marginBottom: 8, fontWeight: 700 }}>Alamat Domisili</p>
          <div className="selffill-grid">
            <CandidateDomicileAddressFields value={draft.address} loadRegions={api.regions} onChange={(patch) => setDraft((d) => ({ ...d, address: { ...d.address, ...patch } }))} />
          </div>
        </section>

        <section className="selffill-card">
          <h2>A2. Data Rekening Bank</h2>
          <p className="selffill-muted" style={{ marginTop: -6, marginBottom: 12 }}>Digunakan HCGA untuk melanjutkan proses jika Anda diterima sebagai karyawan.</p>
          <div className="selffill-grid">
            <label>Nama Bank<input value={draft.bank_name} onChange={(e) => setDraft({ ...draft, bank_name: e.target.value })} placeholder="Contoh: BCA / Mandiri / BRI" /></label>
            <label>No. Rekening<input value={draft.bank_account_no} onChange={(e) => setDraft({ ...draft, bank_account_no: e.target.value })} /></label>
            <label className="wide">Nama Pemilik Rekening<input value={draft.bank_account_name} onChange={(e) => setDraft({ ...draft, bank_account_name: e.target.value })} placeholder="Sesuai buku tabungan / kartu ATM" /></label>
          </div>
        </section>

        <section className="selffill-card">
          <h2>A3. Pertanyaan Skrining</h2>
          <div className="selffill-yesno-list">
            <YesNoQuestion label="Bersedia bekerja dengan sistem hari kerja Senin–Sabtu?" value={draft.screen_willing_mon_sat} onChange={(v) => setDraft({ ...draft, screen_willing_mon_sat: v })} />
            <YesNoQuestion label="Apakah Anda berdomisili di Jakarta Barat?" value={draft.screen_domicile_jakbar} onChange={(v) => setDraft({ ...draft, screen_domicile_jakbar: v, screen_willing_relocate: v === true ? null : draft.screen_willing_relocate })} />
            {draft.screen_domicile_jakbar === false && (
              <YesNoQuestion label="Karena tidak berdomisili di Jakarta Barat, apakah bersedia relokasi tempat tinggal?" value={draft.screen_willing_relocate} onChange={(v) => setDraft({ ...draft, screen_willing_relocate: v })} />
            )}
            <YesNoQuestion label="Apakah Anda masih terikat kontrak/bekerja di tempat lain saat ini?" value={draft.screen_bound_other_contract} onChange={(v) => setDraft({ ...draft, screen_bound_other_contract: v })} />
          </div>
        </section>

        <section className="selffill-card">
          <h2>B. Susunan Keluarga</h2>
          <table className="selffill-table">
            <thead><tr><th>Hubungan</th><th>Nama</th><th>Usia</th><th>Pendidikan</th><th>Pekerjaan</th><th /></tr></thead>
            <tbody>
              {draft.family_members.map((r, i) => (
                <tr key={i}>
                  <td><input value={r.hubungan} onChange={(e) => updateRow("family_members", i, "hubungan", e.target.value)} placeholder="Ayah/Ibu/Saudara/dll" /></td>
                  <td><input value={r.nama} onChange={(e) => updateRow("family_members", i, "nama", e.target.value)} /></td>
                  <td><input value={r.usia} onChange={(e) => updateRow("family_members", i, "usia", e.target.value)} /></td>
                  <td><input value={r.pendidikan} onChange={(e) => updateRow("family_members", i, "pendidikan", e.target.value)} /></td>
                  <td><input value={r.pekerjaan} onChange={(e) => updateRow("family_members", i, "pekerjaan", e.target.value)} /></td>
                  <td><button type="button" className="selffill-row-remove" onClick={() => removeRow("family_members", i)}>×</button></td>
                </tr>
              ))}
              {!draft.family_members.length && <tr><td colSpan={6} className="selffill-empty">Belum ada data.</td></tr>}
            </tbody>
          </table>
          <button type="button" className="selffill-row-add" onClick={() => addRow("family_members", { hubungan: "", nama: "", usia: "", pendidikan: "", pekerjaan: "" })}>+ Tambah Anggota Keluarga</button>
        </section>

        <section className="selffill-card">
          <h2>C. Riwayat Pendidikan</h2>
          <table className="selffill-table">
            <thead><tr><th>Jenjang</th><th>Institusi</th><th>Jurusan</th><th>Tahun Lulus</th><th>Nilai/IPK</th><th /></tr></thead>
            <tbody>
              {draft.education_history.map((r, i) => (
                <tr key={i}>
                  <td><input value={r.jenjang} onChange={(e) => updateRow("education_history", i, "jenjang", e.target.value)} placeholder="SMA/D3/S1" /></td>
                  <td><input value={r.institusi} onChange={(e) => updateRow("education_history", i, "institusi", e.target.value)} /></td>
                  <td><input value={r.jurusan} onChange={(e) => updateRow("education_history", i, "jurusan", e.target.value)} /></td>
                  <td><input value={r.tahun_lulus} onChange={(e) => updateRow("education_history", i, "tahun_lulus", e.target.value)} /></td>
                  <td><input value={r.nilai} onChange={(e) => updateRow("education_history", i, "nilai", e.target.value)} /></td>
                  <td><button type="button" className="selffill-row-remove" onClick={() => removeRow("education_history", i)}>×</button></td>
                </tr>
              ))}
              {!draft.education_history.length && <tr><td colSpan={6} className="selffill-empty">Belum ada data.</td></tr>}
            </tbody>
          </table>
          <button type="button" className="selffill-row-add" onClick={() => addRow("education_history", { jenjang: "", institusi: "", jurusan: "", tahun_lulus: "", nilai: "" })}>+ Tambah Pendidikan</button>
        </section>

        <section className="selffill-card">
          <h2>D. Riwayat Pengalaman Kerja</h2>
          <table className="selffill-table">
            <thead><tr><th>Perusahaan</th><th>Jabatan</th><th>Periode</th><th>Alasan Keluar</th><th /></tr></thead>
            <tbody>
              {draft.work_experience.map((r, i) => (
                <tr key={i}>
                  <td><input value={r.perusahaan} onChange={(e) => updateRow("work_experience", i, "perusahaan", e.target.value)} /></td>
                  <td><input value={r.jabatan} onChange={(e) => updateRow("work_experience", i, "jabatan", e.target.value)} /></td>
                  <td><input value={r.periode} onChange={(e) => updateRow("work_experience", i, "periode", e.target.value)} placeholder="2022-2026" /></td>
                  <td><input value={r.alasan_keluar} onChange={(e) => updateRow("work_experience", i, "alasan_keluar", e.target.value)} /></td>
                  <td><button type="button" className="selffill-row-remove" onClick={() => removeRow("work_experience", i)}>×</button></td>
                </tr>
              ))}
              {!draft.work_experience.length && <tr><td colSpan={5} className="selffill-empty">Belum ada data.</td></tr>}
            </tbody>
          </table>
          <button type="button" className="selffill-row-add" onClick={() => addRow("work_experience", { perusahaan: "", jabatan: "", periode: "", alasan_keluar: "" })}>+ Tambah Pengalaman Kerja</button>
        </section>

        <section className="selffill-card">
          <h2>E. Kursus / Training / Sertifikasi</h2>
          <table className="selffill-table">
            <thead><tr><th>Bidang</th><th>Penyelenggara</th><th>Sertifikasi</th><th>Tahun</th><th /></tr></thead>
            <tbody>
              {draft.courses_certifications.map((r, i) => (
                <tr key={i}>
                  <td><input value={r.bidang} onChange={(e) => updateRow("courses_certifications", i, "bidang", e.target.value)} /></td>
                  <td><input value={r.penyelenggara} onChange={(e) => updateRow("courses_certifications", i, "penyelenggara", e.target.value)} /></td>
                  <td><input value={r.sertifikasi} onChange={(e) => updateRow("courses_certifications", i, "sertifikasi", e.target.value)} /></td>
                  <td><input value={r.tahun} onChange={(e) => updateRow("courses_certifications", i, "tahun", e.target.value)} /></td>
                  <td><button type="button" className="selffill-row-remove" onClick={() => removeRow("courses_certifications", i)}>×</button></td>
                </tr>
              ))}
              {!draft.courses_certifications.length && <tr><td colSpan={5} className="selffill-empty">Belum ada data.</td></tr>}
            </tbody>
          </table>
          <button type="button" className="selffill-row-add" onClick={() => addRow("courses_certifications", { bidang: "", penyelenggara: "", sertifikasi: "", tahun: "" })}>+ Tambah Kursus/Sertifikasi</button>
        </section>

        <section className="selffill-card">
          <h2>F. Keterampilan</h2>
          <label className="selffill-textarea-label">Keterampilan dan contoh penerapannya dalam pekerjaan
            <textarea rows={3} value={draft.skills_text} onChange={(e) => setDraft({ ...draft, skills_text: e.target.value })} />
          </label>
        </section>

        <section className="selffill-card">
          <h2>G. Sifat Kepribadian</h2>
          <table className="selffill-table">
            <thead><tr><th>Kekuatan</th><th>Area Pengembangan</th><th /></tr></thead>
            <tbody>
              {draft.personality_traits.map((r, i) => (
                <tr key={i}>
                  <td><input value={r.kekuatan} onChange={(e) => updateRow("personality_traits", i, "kekuatan", e.target.value)} /></td>
                  <td><input value={r.area_pengembangan} onChange={(e) => updateRow("personality_traits", i, "area_pengembangan", e.target.value)} /></td>
                  <td><button type="button" className="selffill-row-remove" onClick={() => removeRow("personality_traits", i)}>×</button></td>
                </tr>
              ))}
              {!draft.personality_traits.length && <tr><td colSpan={3} className="selffill-empty">Belum ada data.</td></tr>}
            </tbody>
          </table>
          <button type="button" className="selffill-row-add" onClick={() => addRow("personality_traits", { kekuatan: "", area_pengembangan: "" })}>+ Tambah Sifat</button>
        </section>

        <section className="selffill-card">
          <h2>H. Referensi</h2>
          <div className="selffill-grid">
            <label>Referensi Kerja — Nama<input value={draft.ref_work_name} onChange={(e) => setDraft({ ...draft, ref_work_name: e.target.value })} /></label>
            <label>Referensi Kerja — No. Telepon<input value={draft.ref_work_phone} onChange={(e) => setDraft({ ...draft, ref_work_phone: e.target.value })} /></label>
            <label>Referensi Kerja — Instansi/Jabatan<input value={draft.ref_work_institution} onChange={(e) => setDraft({ ...draft, ref_work_institution: e.target.value })} /></label>
            <label>Referensi Kerja — Hubungan<input value={draft.ref_work_relation} onChange={(e) => setDraft({ ...draft, ref_work_relation: e.target.value })} /></label>
            <label>Referensi Profesional — Nama<input value={draft.ref_prof_name} onChange={(e) => setDraft({ ...draft, ref_prof_name: e.target.value })} /></label>
            <label>Referensi Profesional — No. Telepon<input value={draft.ref_prof_phone} onChange={(e) => setDraft({ ...draft, ref_prof_phone: e.target.value })} /></label>
            <label>Referensi Profesional — Instansi/Jabatan<input value={draft.ref_prof_institution} onChange={(e) => setDraft({ ...draft, ref_prof_institution: e.target.value })} /></label>
            <label>Referensi Profesional — Hubungan<input value={draft.ref_prof_relation} onChange={(e) => setDraft({ ...draft, ref_prof_relation: e.target.value })} /></label>
          </div>
          <p className="selffill-muted" style={{ marginTop: 10 }}>Kontak referensi dicantumkan seizin pemiliknya; HCGA akan mengonfirmasi kepada Anda sebelum menghubungi referensi.</p>
        </section>

        <section className="selffill-card">
          <h2>I. Informasi Tambahan</h2>
          <div className="selffill-grid">
            <label>Ekspektasi Gaji (Rp/bulan)<input inputMode="numeric" value={formatThousands(draft.salary_expectation)} onChange={(e) => setDraft({ ...draft, salary_expectation: unformatThousands(e.target.value) })} placeholder="Contoh: 5.000.000" /></label>
            <label>Sumber Informasi Lowongan<input value={draft.source_of_info} onChange={(e) => setDraft({ ...draft, source_of_info: e.target.value })} placeholder="Referensi karyawan / Job portal / dll" /></label>
            <label>Kesiapan Kerja<input value={draft.work_readiness} onChange={(e) => setDraft({ ...draft, work_readiness: e.target.value })} placeholder="Contoh: siap mulai 2 minggu setelah offering" /></label>
            <label>Status Saat Ini<input value={draft.current_status} onChange={(e) => setDraft({ ...draft, current_status: e.target.value })} placeholder="Contoh: masih bekerja, perlu notice period" /></label>
          </div>
        </section>

        <section className="selffill-card selffill-consent">
          <label className="selffill-checkbox">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>Saya menyatakan data yang saya berikan di atas benar. Kontak referensi saya cantumkan seizin pemiliknya, dan saya memahami HCGA Armada Group akan mengonfirmasi kepada saya sebelum menghubungi referensi tersebut.</span>
          </label>
          {submitError && <p className="selffill-error-text">{submitError}</p>}
          <button type="button" className="selffill-submit" disabled={submitting} onClick={() => void submit()}>{submitting ? "Mengirim…" : "Kirim Biodata"}</button>
        </section>

        <footer className="selffill-footer">
          <p>Tujuan: seleksi dan administrasi penerimaan karyawan PT. Armada Logistik Indonesia. Data hanya diakses petugas HCGA yang berwenang dan disimpan sesuai kebijakan retensi internal perusahaan.</p>
        </footer>
      </main>
    </div>
  );
}
