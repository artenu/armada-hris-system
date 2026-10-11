// Extracted unchanged from RecruitmentModule.tsx (frontend finalization).
import type { CandidateRow, CandidateProfile } from "../types";
import { useState, useEffect } from "react";
import { emptyProfile, fmtDateTime, fmtDate, profileAddress } from "../utils";
import { recruitment } from "../api/recruitment.ts";
import { type CandidateDomicileAddress, PTKP_OPTIONS, CandidateDomicileAddressFields, YesNoQuestion } from "../candidateAddressFields";
import { formatThousands, unformatThousands } from "../../../lib/formatNumber";

export function BiodataPanel({ candidate, readOnly, onMessage, onChanged }: { candidate: CandidateRow; readOnly: boolean; onMessage: (m: string) => void; onChanged: () => void }) {
  const [draft, setDraft] = useState<NonNullable<CandidateProfile>>(candidate.profile || emptyProfile());
  const [saving, setSaving] = useState(false);
  const [linking, setLinking] = useState(false);
  const [linkInfo, setLinkInfo] = useState<{ token: string; expires_at: string } | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  // V17.15: biodata yang sudah DIISI MANDIRI oleh kandidat (submitted_at
  // terisi) dikunci secara default saat dibuka admin -- mencegah perubahan
  // tidak sengaja menimpa data yang sudah dikonfirmasi kandidat sendiri.
  // Admin masih bisa membuka kunci secara eksplisit ("Buka Kunci untuk
  // Edit") kalau memang perlu koreksi; kunci otomatis aktif lagi begitu
  // biodata disimpan atau saat berpindah ke kandidat lain.
  const [unlocked, setUnlocked] = useState(false);
  useEffect(() => { setDraft(candidate.profile || emptyProfile()); setLinkInfo(null); setUnlocked(false); }, [candidate.id, candidate.profile]);
  const isLockedBySubmission = !readOnly && !!draft.submitted_at && !unlocked;
  const viewOnly = readOnly || isLockedBySubmission;

  async function save() {
    setSaving(true);
    const { error } = await recruitment.saveProfile(candidate.id, {
      birth_place: draft.birth_place || null, birth_date: draft.birth_date || null, id_number: draft.id_number || null,
      domicile_address: null, marital_status_admin: draft.marital_status_admin || null, email: draft.email || null,
      family_members: draft.family_members, education_history: draft.education_history, work_experience: draft.work_experience,
      courses_certifications: draft.courses_certifications, personality_traits: draft.personality_traits, skills_text: draft.skills_text || null,
      ref_work_name: draft.ref_work_name || null, ref_work_phone: draft.ref_work_phone || null, ref_work_institution: draft.ref_work_institution || null, ref_work_relation: draft.ref_work_relation || null,
      ref_prof_name: draft.ref_prof_name || null, ref_prof_phone: draft.ref_prof_phone || null, ref_prof_institution: draft.ref_prof_institution || null, ref_prof_relation: draft.ref_prof_relation || null,
      salary_expectation: draft.salary_expectation, source_of_info: draft.source_of_info || null,
      work_readiness: draft.work_readiness || null, current_status: draft.current_status || null,
      domicile_street_address: draft.domicile_street_address || null, domicile_province_code: draft.domicile_province_code || null,
      domicile_city_code: draft.domicile_city_code || null, domicile_district_code: draft.domicile_district_code || null,
      domicile_village_code: draft.domicile_village_code || null, domicile_postal_code: draft.domicile_postal_code || null,
      bank_name: draft.bank_name || null, bank_account_no: draft.bank_account_no || null, bank_account_name: draft.bank_account_name || null,
      screen_willing_mon_sat: draft.screen_willing_mon_sat, screen_domicile_jakbar: draft.screen_domicile_jakbar,
      screen_willing_relocate: draft.screen_domicile_jakbar === false ? draft.screen_willing_relocate : null,
      screen_bound_other_contract: draft.screen_bound_other_contract,
      gender: draft.gender || null, npwp_number: draft.npwp_number || null, ptkp_status: draft.ptkp_status || null,
    });
    setSaving(false);
    if (error) { onMessage(error.message); return; }
    onMessage("Biodata kandidat tersimpan.");
    setUnlocked(false);
    onChanged();
  }
  function updateAddress(patch: Partial<CandidateDomicileAddress>) {
    setDraft((d) => ({
      ...d,
      domicile_street_address: patch.street_address !== undefined ? patch.street_address : d.domicile_street_address,
      domicile_province_code: patch.province_code !== undefined ? patch.province_code : d.domicile_province_code,
      domicile_city_code: patch.city_code !== undefined ? patch.city_code : d.domicile_city_code,
      domicile_district_code: patch.district_code !== undefined ? patch.district_code : d.domicile_district_code,
      domicile_village_code: patch.village_code !== undefined ? patch.village_code : d.domicile_village_code,
      domicile_postal_code: patch.postal_code !== undefined ? patch.postal_code : d.domicile_postal_code,
    }));
  }
  async function generateLink() {
    setLinking(true);
    const { data, error } = await recruitment.selfFillLink(candidate.id);
    setLinking(false);
    if (error) { onMessage(error.message); return; }
    setLinkInfo(data as { token: string; expires_at: string });
    setLinkCopied(false);
    onMessage("Tautan isi mandiri berhasil dibuat.");
    onChanged();
  }

  async function copySelfFillLink(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      onMessage("Gagal menyalin tautan — salin manual dari kolom teks.");
    }
  }

  function addRow<K extends keyof NonNullable<CandidateProfile>>(key: K, row: unknown) {
    setDraft((d) => ({ ...d, [key]: [...(d[key] as unknown[]), row] }) as NonNullable<CandidateProfile>);
  }
  function removeRow<K extends keyof NonNullable<CandidateProfile>>(key: K, idx: number) {
    setDraft((d) => ({ ...d, [key]: (d[key] as unknown[]).filter((_, i) => i !== idx) }) as NonNullable<CandidateProfile>);
  }
  function updateRow<K extends keyof NonNullable<CandidateProfile>>(key: K, idx: number, field: string, value: string) {
    setDraft((d) => ({ ...d, [key]: (d[key] as Record<string, string>[]).map((r, i) => (i === idx ? { ...r, [field]: value } : r)) }) as NonNullable<CandidateProfile>);
  }

  // PENTING (V17.3): base URL tautan isi mandiri SEBELUMNYA hardcoded ke
  // "https://ass.armadagroup.co.id" -- domain itu ternyata tidak resolve
  // sama sekali (DNS_PROBE_FINISHED_NXDOMAIN) sehingga tautan yang dibuat
  // selalu gagal dibuka oleh kandidat walau proses generate-nya sendiri
  // sukses. Diganti pakai window.location.origin supaya tautan SELALU
  // ikut domain sebenarnya tempat HCGA sedang membuka aplikasi ini --
  // otomatis benar di domain manapun aplikasi ini di-deploy, tidak perlu
  // hardcode lagi.
  const appOrigin = typeof window !== "undefined" ? window.location.origin : "";
  const selfFillUrl = linkInfo ? `${appOrigin}/rekrutmen/biodata/${linkInfo.token}` : draft.self_fill_token ? `${appOrigin}/rekrutmen/biodata/${draft.self_fill_token}` : null;

  return (
    <div className="recruit-detail-panel">
      {!readOnly && (
        <div className="recruit-selffill-banner">
          <span>
            {draft.submitted_at ? <>Diisi mandiri oleh kandidat — dikirim {fmtDateTime(draft.submitted_at)}</> : selfFillUrl ? <>Tautan isi mandiri: <code>{selfFillUrl}</code> (berlaku s.d. {fmtDateTime(linkInfo?.expires_at || draft.self_fill_expires_at)}) <button type="button" className="recruit-copy-link-btn" onClick={() => void copySelfFillLink(selfFillUrl)}>{linkCopied ? "Tersalin ✓" : "Salin Tautan"}</button></> : <>Belum ada tautan isi mandiri untuk kandidat ini.</>}
          </span>
          {!draft.submitted_at && <button type="button" className="outline-action" disabled={linking} onClick={() => void generateLink()}>{linking ? "Membuat…" : "Buat / Perbarui Tautan"}</button>}
        </div>
      )}

      {isLockedBySubmission && (
        <div className="recruit-locked-banner">
          <span>🔒 Biodata ini diisi &amp; dikirim mandiri oleh kandidat pada {fmtDateTime(draft.submitted_at)} — dikunci otomatis supaya tidak berubah tanpa sengaja.</span>
          <button type="button" className="outline-action" onClick={() => { if (window.confirm("Buka kunci biodata ini untuk diedit? Pastikan perubahan sudah dikonfirmasi ke kandidat.")) setUnlocked(true); }}>Buka Kunci untuk Edit</button>
        </div>
      )}
      {!readOnly && unlocked && draft.submitted_at && (
        <div className="recruit-locked-banner unlocked">
          <span>🔓 Mode edit aktif — biodata ini akan terkunci lagi otomatis setelah disimpan atau saat berpindah kandidat.</span>
        </div>
      )}

      <div className="recruit-section">
        <h4>A. Data Pribadi</h4>
        <div className="recruit-field-grid">
          <div className="recruit-field-row"><label>Nama Lengkap</label><div className="recruit-value">{candidate.candidate_name}</div></div>
          <div className="recruit-field-row"><label>No. HP</label><div className="recruit-value">{candidate.phone_no || "-"}</div></div>
          {viewOnly ? (
            <>
              <div className="recruit-field-row"><label>Tempat, Tanggal Lahir</label><div className="recruit-value">{draft.birth_place || "-"}, {fmtDate(draft.birth_date)}</div></div>
              <div className="recruit-field-row"><label>Jenis Kelamin</label><div className="recruit-value">{draft.gender === "male" ? "Laki-laki" : draft.gender === "female" ? "Perempuan" : "-"}</div></div>
              <div className="recruit-field-row"><label>No. KTP</label><div className="recruit-value">{draft.id_number || "-"}</div></div>
              <div className="recruit-field-row"><label>No. NPWP</label><div className="recruit-value">{draft.npwp_number || "-"}</div></div>
              <div className="recruit-field-row"><label>Email</label><div className="recruit-value">{draft.email || "-"}</div></div>
              <div className="recruit-field-row"><label>Status PTKP</label><div className="recruit-value">{draft.ptkp_status || "-"}</div></div>
              <div className="recruit-field-row"><label>Alamat Domisili</label><div className="recruit-value">{draft.domicile_address || "-"}</div></div>
              <div className="recruit-field-row"><label>Rekening Bank</label><div className="recruit-value">{draft.bank_name ? `${draft.bank_name} — ${draft.bank_account_no || "-"} a.n. ${draft.bank_account_name || "-"}` : "-"}</div></div>
            </>
          ) : (
            <>
              <label>Tempat Lahir<input value={draft.birth_place || ""} onChange={(e) => setDraft({ ...draft, birth_place: e.target.value })} /></label>
              <label>Tanggal Lahir<input type="date" value={draft.birth_date || ""} onChange={(e) => setDraft({ ...draft, birth_date: e.target.value })} /></label>
              <label>Jenis Kelamin<select value={draft.gender || ""} onChange={(e) => setDraft({ ...draft, gender: e.target.value })}>
                <option value="">Pilih</option><option value="male">Laki-laki</option><option value="female">Perempuan</option>
              </select></label>
              <label>No. KTP<input value={draft.id_number || ""} onChange={(e) => setDraft({ ...draft, id_number: e.target.value })} /></label>
              <label>No. NPWP<input value={draft.npwp_number || ""} onChange={(e) => setDraft({ ...draft, npwp_number: e.target.value })} placeholder="Kosongkan jika belum punya" /></label>
              <label>Email<input type="email" value={draft.email || ""} onChange={(e) => setDraft({ ...draft, email: e.target.value })} /></label>
              <label>Status PTKP<select value={draft.ptkp_status || ""} onChange={(e) => setDraft({ ...draft, ptkp_status: e.target.value })}>
                <option value="">Pilih</option>{PTKP_OPTIONS.map((p) => <option key={p} value={p}>{p}</option>)}
              </select></label>
            </>
          )}
        </div>
        {!viewOnly && (
          <>
            <p className="recruit-subhead">Alamat Domisili</p>
            <div className="recruit-field-grid">
              <CandidateDomicileAddressFields value={profileAddress(draft)} loadRegions={recruitment.regions} onChange={updateAddress} wideClassName="wide" />
            </div>
            <p className="recruit-subhead">Data Rekening Bank</p>
            <div className="recruit-field-grid">
              <label>Nama Bank<input value={draft.bank_name || ""} onChange={(e) => setDraft({ ...draft, bank_name: e.target.value })} placeholder="Contoh: BCA / Mandiri / BRI" /></label>
              <label>No. Rekening<input value={draft.bank_account_no || ""} onChange={(e) => setDraft({ ...draft, bank_account_no: e.target.value })} /></label>
              <label className="wide">Nama Pemilik Rekening<input value={draft.bank_account_name || ""} onChange={(e) => setDraft({ ...draft, bank_account_name: e.target.value })} /></label>
            </div>
            <p className="recruit-subhead">Pertanyaan Skrining</p>
            <div className="recruit-field-grid">
              <YesNoQuestion label="Bersedia bekerja dengan sistem hari kerja Senin–Sabtu?" value={draft.screen_willing_mon_sat} onChange={(v) => setDraft({ ...draft, screen_willing_mon_sat: v })} />
              <YesNoQuestion label="Apakah berdomisili di Jakarta Barat?" value={draft.screen_domicile_jakbar} onChange={(v) => setDraft({ ...draft, screen_domicile_jakbar: v, screen_willing_relocate: v === true ? null : draft.screen_willing_relocate })} />
              {draft.screen_domicile_jakbar === false && (
                <YesNoQuestion label="Karena tidak berdomisili di Jakarta Barat, bersedia relokasi tempat tinggal?" value={draft.screen_willing_relocate} onChange={(v) => setDraft({ ...draft, screen_willing_relocate: v })} />
              )}
              <YesNoQuestion label="Masih terikat kontrak/bekerja di tempat lain saat ini?" value={draft.screen_bound_other_contract} onChange={(v) => setDraft({ ...draft, screen_bound_other_contract: v })} />
            </div>
          </>
        )}
        {viewOnly && (draft.screen_willing_mon_sat !== null || draft.screen_domicile_jakbar !== null || draft.screen_bound_other_contract !== null) && (
          <>
            <p className="recruit-subhead">Pertanyaan Skrining</p>
            <div className="recruit-field-grid">
              <div className="recruit-field-row"><label>Kerja Senin–Sabtu</label><div className="recruit-value">{draft.screen_willing_mon_sat === null ? "-" : draft.screen_willing_mon_sat ? "Ya" : "Tidak"}</div></div>
              <div className="recruit-field-row"><label>Domisili Jakarta Barat</label><div className="recruit-value">{draft.screen_domicile_jakbar === null ? "-" : draft.screen_domicile_jakbar ? "Ya" : "Tidak"}</div></div>
              {draft.screen_domicile_jakbar === false && <div className="recruit-field-row"><label>Bersedia Relokasi</label><div className="recruit-value">{draft.screen_willing_relocate === null ? "-" : draft.screen_willing_relocate ? "Ya" : "Tidak"}</div></div>}
              <div className="recruit-field-row"><label>Masih Terikat Kontrak Lain</label><div className="recruit-value">{draft.screen_bound_other_contract === null ? "-" : draft.screen_bound_other_contract ? "Ya" : "Tidak"}</div></div>
            </div>
          </>
        )}
      </div>

      <div className="recruit-section">
        <h4>B. Susunan Keluarga</h4>
        <table className="recruit-mini-table">
          <thead><tr><th>Hubungan</th><th>Nama</th><th>Usia</th><th>Pendidikan</th><th>Pekerjaan</th>{!viewOnly && <th></th>}</tr></thead>
          <tbody>
            {draft.family_members.map((r, i) => (
              <tr key={i}>
                {viewOnly ? (<><td>{r.hubungan}</td><td>{r.nama}</td><td>{r.usia}</td><td>{r.pendidikan}</td><td>{r.pekerjaan}</td></>) : (<>
                  <td><input value={r.hubungan} onChange={(e) => updateRow("family_members", i, "hubungan", e.target.value)} placeholder="Ayah/Ibu/Saudara/dll" /></td>
                  <td><input value={r.nama} onChange={(e) => updateRow("family_members", i, "nama", e.target.value)} /></td>
                  <td><input value={r.usia} onChange={(e) => updateRow("family_members", i, "usia", e.target.value)} /></td>
                  <td><input value={r.pendidikan} onChange={(e) => updateRow("family_members", i, "pendidikan", e.target.value)} /></td>
                  <td><input value={r.pekerjaan} onChange={(e) => updateRow("family_members", i, "pekerjaan", e.target.value)} /></td>
                  <td><button type="button" className="recruit-row-remove" onClick={() => removeRow("family_members", i)}>×</button></td>
                </>)}
              </tr>
            ))}
            {!draft.family_members.length && <tr><td colSpan={6} className="table-empty">Belum ada data.</td></tr>}
          </tbody>
        </table>
        {!viewOnly && <button type="button" className="recruit-row-add" onClick={() => addRow("family_members", { hubungan: "", nama: "", usia: "", pendidikan: "", pekerjaan: "" })}>+ Tambah Anggota Keluarga</button>}
      </div>

      <div className="recruit-section">
        <h4>C. Riwayat Pendidikan</h4>
        <table className="recruit-mini-table">
          <thead><tr><th>Jenjang</th><th>Institusi</th><th>Jurusan</th><th>Tahun Lulus</th><th>Nilai/IPK</th>{!viewOnly && <th></th>}</tr></thead>
          <tbody>
            {draft.education_history.map((r, i) => (
              <tr key={i}>
                {viewOnly ? (<><td>{r.jenjang}</td><td>{r.institusi}</td><td>{r.jurusan}</td><td>{r.tahun_lulus}</td><td>{r.nilai}</td></>) : (<>
                  <td><input value={r.jenjang} onChange={(e) => updateRow("education_history", i, "jenjang", e.target.value)} placeholder="SMA/D3/S1" /></td>
                  <td><input value={r.institusi} onChange={(e) => updateRow("education_history", i, "institusi", e.target.value)} /></td>
                  <td><input value={r.jurusan} onChange={(e) => updateRow("education_history", i, "jurusan", e.target.value)} /></td>
                  <td><input value={r.tahun_lulus} onChange={(e) => updateRow("education_history", i, "tahun_lulus", e.target.value)} /></td>
                  <td><input value={r.nilai} onChange={(e) => updateRow("education_history", i, "nilai", e.target.value)} /></td>
                  <td><button type="button" className="recruit-row-remove" onClick={() => removeRow("education_history", i)}>×</button></td>
                </>)}
              </tr>
            ))}
            {!draft.education_history.length && <tr><td colSpan={6} className="table-empty">Belum ada data.</td></tr>}
          </tbody>
        </table>
        {!viewOnly && <button type="button" className="recruit-row-add" onClick={() => addRow("education_history", { jenjang: "", institusi: "", jurusan: "", tahun_lulus: "", nilai: "" })}>+ Tambah Pendidikan</button>}
      </div>

      <div className="recruit-section">
        <h4>D. Riwayat Pengalaman Kerja</h4>
        <table className="recruit-mini-table">
          <thead><tr><th>Perusahaan</th><th>Jabatan</th><th>Periode</th><th>Alasan Keluar</th>{!viewOnly && <th></th>}</tr></thead>
          <tbody>
            {draft.work_experience.map((r, i) => (
              <tr key={i}>
                {viewOnly ? (<><td>{r.perusahaan}</td><td>{r.jabatan}</td><td>{r.periode}</td><td>{r.alasan_keluar}</td></>) : (<>
                  <td><input value={r.perusahaan} onChange={(e) => updateRow("work_experience", i, "perusahaan", e.target.value)} /></td>
                  <td><input value={r.jabatan} onChange={(e) => updateRow("work_experience", i, "jabatan", e.target.value)} /></td>
                  <td><input value={r.periode} onChange={(e) => updateRow("work_experience", i, "periode", e.target.value)} placeholder="2022-2026" /></td>
                  <td><input value={r.alasan_keluar} onChange={(e) => updateRow("work_experience", i, "alasan_keluar", e.target.value)} /></td>
                  <td><button type="button" className="recruit-row-remove" onClick={() => removeRow("work_experience", i)}>×</button></td>
                </>)}
              </tr>
            ))}
            {!draft.work_experience.length && <tr><td colSpan={5} className="table-empty">Belum ada data.</td></tr>}
          </tbody>
        </table>
        {!viewOnly && <button type="button" className="recruit-row-add" onClick={() => addRow("work_experience", { perusahaan: "", jabatan: "", periode: "", alasan_keluar: "" })}>+ Tambah Pengalaman Kerja</button>}
      </div>

      <div className="recruit-section">
        <h4>E. Kursus / Training / Sertifikasi</h4>
        <table className="recruit-mini-table">
          <thead><tr><th>Bidang</th><th>Penyelenggara</th><th>Sertifikasi</th><th>Tahun</th>{!viewOnly && <th></th>}</tr></thead>
          <tbody>
            {draft.courses_certifications.map((r, i) => (
              <tr key={i}>
                {viewOnly ? (<><td>{r.bidang}</td><td>{r.penyelenggara}</td><td>{r.sertifikasi}</td><td>{r.tahun}</td></>) : (<>
                  <td><input value={r.bidang} onChange={(e) => updateRow("courses_certifications", i, "bidang", e.target.value)} /></td>
                  <td><input value={r.penyelenggara} onChange={(e) => updateRow("courses_certifications", i, "penyelenggara", e.target.value)} /></td>
                  <td><input value={r.sertifikasi} onChange={(e) => updateRow("courses_certifications", i, "sertifikasi", e.target.value)} /></td>
                  <td><input value={r.tahun} onChange={(e) => updateRow("courses_certifications", i, "tahun", e.target.value)} /></td>
                  <td><button type="button" className="recruit-row-remove" onClick={() => removeRow("courses_certifications", i)}>×</button></td>
                </>)}
              </tr>
            ))}
            {!draft.courses_certifications.length && <tr><td colSpan={5} className="table-empty">Belum ada data.</td></tr>}
          </tbody>
        </table>
        {!viewOnly && <button type="button" className="recruit-row-add" onClick={() => addRow("courses_certifications", { bidang: "", penyelenggara: "", sertifikasi: "", tahun: "" })}>+ Tambah Kursus/Sertifikasi</button>}
      </div>

      <div className="recruit-section">
        <h4>F. Keterampilan</h4>
        {viewOnly ? (
          <p style={{ fontSize: 12, color: "var(--ink)", whiteSpace: "pre-wrap" }}>{draft.skills_text || "-"}</p>
        ) : (
          <label className="recruit-textarea-label">Keterampilan dan contoh penerapannya dalam pekerjaan
            <textarea rows={3} value={draft.skills_text || ""} onChange={(e) => setDraft({ ...draft, skills_text: e.target.value })} />
          </label>
        )}
      </div>

      <div className="recruit-section">
        <h4>G. Sifat Kepribadian</h4>
        <table className="recruit-mini-table">
          <thead><tr><th>Kekuatan</th><th>Area Pengembangan</th>{!viewOnly && <th></th>}</tr></thead>
          <tbody>
            {draft.personality_traits.map((r, i) => (
              <tr key={i}>
                {viewOnly ? (<><td>{r.kekuatan}</td><td>{r.area_pengembangan}</td></>) : (<>
                  <td><input value={r.kekuatan} onChange={(e) => updateRow("personality_traits", i, "kekuatan", e.target.value)} /></td>
                  <td><input value={r.area_pengembangan} onChange={(e) => updateRow("personality_traits", i, "area_pengembangan", e.target.value)} /></td>
                  <td><button type="button" className="recruit-row-remove" onClick={() => removeRow("personality_traits", i)}>×</button></td>
                </>)}
              </tr>
            ))}
            {!draft.personality_traits.length && <tr><td colSpan={3} className="table-empty">Belum ada data.</td></tr>}
          </tbody>
        </table>
        {!viewOnly && <button type="button" className="recruit-row-add" onClick={() => addRow("personality_traits", { kekuatan: "", area_pengembangan: "" })}>+ Tambah Sifat</button>}
      </div>

      <div className="recruit-section">
        <h4>H. Referensi</h4>
        <div className="recruit-field-grid">
          <label>Referensi Kerja - Nama<input disabled={viewOnly} value={draft.ref_work_name || ""} onChange={(e) => setDraft({ ...draft, ref_work_name: e.target.value })} /></label>
          <label>Referensi Kerja - No. Telepon<input disabled={viewOnly} value={draft.ref_work_phone || ""} onChange={(e) => setDraft({ ...draft, ref_work_phone: e.target.value })} /></label>
          <label>Referensi Kerja - Instansi/Jabatan<input disabled={viewOnly} value={draft.ref_work_institution || ""} onChange={(e) => setDraft({ ...draft, ref_work_institution: e.target.value })} /></label>
          <label>Referensi Kerja - Hubungan<input disabled={viewOnly} value={draft.ref_work_relation || ""} onChange={(e) => setDraft({ ...draft, ref_work_relation: e.target.value })} /></label>
          <label>Referensi Profesional - Nama<input disabled={viewOnly} value={draft.ref_prof_name || ""} onChange={(e) => setDraft({ ...draft, ref_prof_name: e.target.value })} /></label>
          <label>Referensi Profesional - No. Telepon<input disabled={viewOnly} value={draft.ref_prof_phone || ""} onChange={(e) => setDraft({ ...draft, ref_prof_phone: e.target.value })} /></label>
          <label>Referensi Profesional - Instansi/Jabatan<input disabled={viewOnly} value={draft.ref_prof_institution || ""} onChange={(e) => setDraft({ ...draft, ref_prof_institution: e.target.value })} /></label>
          <label>Referensi Profesional - Hubungan<input disabled={viewOnly} value={draft.ref_prof_relation || ""} onChange={(e) => setDraft({ ...draft, ref_prof_relation: e.target.value })} /></label>
        </div>
      </div>

      <div className="recruit-section">
        <h4>I. Informasi Tambahan</h4>
        <div className="recruit-field-grid">
          <label>Ekspektasi Gaji (Rp/bulan)<input disabled={viewOnly} inputMode="numeric" value={draft.salary_expectation !== null && draft.salary_expectation !== undefined ? formatThousands(String(draft.salary_expectation)) : ""} onChange={(e) => { const digits = unformatThousands(e.target.value); setDraft({ ...draft, salary_expectation: digits ? Number(digits) : null }); }} placeholder="Contoh: 5.000.000" /></label>
          <label>Sumber Informasi Lowongan<input disabled={viewOnly} value={draft.source_of_info || ""} onChange={(e) => setDraft({ ...draft, source_of_info: e.target.value })} placeholder="Referensi karyawan / Job portal / dll" /></label>
          <label>Kesiapan Kerja <span className="recruit-new-tag">BARU</span><input disabled={viewOnly} value={draft.work_readiness || ""} onChange={(e) => setDraft({ ...draft, work_readiness: e.target.value })} placeholder="Contoh: siap mulai 2 minggu setelah offering" /></label>
          <label>Status Saat Ini <span className="recruit-new-tag">BARU</span><input disabled={viewOnly} value={draft.current_status || ""} onChange={(e) => setDraft({ ...draft, current_status: e.target.value })} placeholder="Contoh: masih bekerja, perlu notice period" /></label>
        </div>
      </div>

      {!viewOnly && (
        <div className="modal-actions" style={{ padding: 0, marginTop: 16 }}>
          <button type="button" className="approve-button" disabled={saving} onClick={() => void save()}>{saving ? "Menyimpan…" : "Simpan Biodata"}</button>
        </div>
      )}
      <p style={{ fontSize: 11, color: "var(--muted)", marginTop: 10 }}>Struktur field ini selaras dengan modul Data Karyawan sehingga saat kandidat direkrut, data ini otomatis dipetakan ke data karyawan baru.</p>
    </div>
  );
}
