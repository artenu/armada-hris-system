"use client";
import { useEffect, useRef, useState } from "react";
import { recruitment, type CareerPosting } from "./api/recruitment.ts";
import type { RequisitionRow } from "./types";

const SITES = [
  { key: "armada", label: "Armada" },
  { key: "artenu", label: "Artenu" },
  { key: "artha", label: "Artha" },
];
const COMPANIES = ["PT Armada Logistik Indonesia", "PT Artha Teknologi Nusantara", "PT Artha Lintas Samudera"];

// The API checks these limits and names the exact problem; the form only shows them.
const MAX_REQUIREMENTS = 50;
const MAX_REQUIREMENT_LENGTH = 1000;
const toLines = (text: string) => text.split(/\r?\n/).map((value) => value.trim()).filter(Boolean);

// Starting text only: HCGA reviews it before anything is public.
function draftFrom(row: RequisitionRow): CareerPosting {
  return {
    title: row.position_title, company_name: "", location: "", description: "",
    requirements: [row.qual_education, row.qual_experience, row.qual_skill, row.qual_competency]
      .flatMap((value) => (value || "").split(/\r?\n/)).map((value) => value.trim()).filter(Boolean),
    apply_email: "", closes_on: null, sites: SITES.map((site) => site.key), is_published: false,
  };
}

export function CareerPostingDialog({ requisition, onClose, onSaved }: {
  requisition: RequisitionRow; onClose: () => void; onSaved: (message: string) => void;
}) {
  const [draft, setDraft] = useState<CareerPosting | null>(null);
  const [requirements, setRequirements] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const errorRef = useRef<HTMLParagraphElement>(null);
  const canPublish = requisition.posting_status === "tayang";

  useEffect(() => {
    let active = true;
    void recruitment.careerPosting(requisition.id).then(({ data, error: failure }) => {
      if (!active) return;
      if (failure) { setError(failure.message); return; }
      const posting = data?.posting ?? draftFrom(requisition);
      setDraft(posting);
      setRequirements(posting.requirements.join("\n"));
    });
    return () => { active = false; };
    // The parent mounts a new dialog for each requisition.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The error sits above a long form, out of sight of the save button.
  useEffect(() => { if (error) errorRef.current?.scrollIntoView({ block: "center" }); }, [error]);

  async function save() {
    if (!draft) return;
    if (!draft.sites.length) { setError("Pilih minimal satu website."); return; }
    setBusy(true); setError("");
    const { error: failure } = await recruitment.saveCareerPosting(requisition.id, {
      title: draft.title, company_name: draft.company_name, location: draft.location, description: draft.description,
      requirements: toLines(requirements),
      apply_email: draft.apply_email.trim(), closes_on: draft.closes_on || null, sites: draft.sites, is_published: draft.is_published,
    });
    setBusy(false);
    if (failure) { setError(failure.message); return; }
    onSaved(draft.is_published ? "Lowongan tampil di website yang dipilih." : "Draf lowongan website tersimpan dan tidak tampil di website.");
  }

  const set = (change: Partial<CareerPosting>) => setDraft((current) => current && { ...current, ...change });
  return (
    <div className="modal-backdrop">
      <form className="employee-modal" role="dialog" aria-modal="true" aria-labelledby="career-posting-title" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <button type="button" className="modal-close" onClick={onClose} aria-label="Tutup">×</button>
        <p className="eyebrow">LOWONGAN DI WEBSITE</p>
        <h2 id="career-posting-title">{requisition.position_title}</h2>
        <p className="recruit-note">Hanya isian di bawah ini yang tampil untuk publik. Gaji, anggaran, dan data karyawan tidak ikut dikirim.</p>
        {error && <p ref={errorRef} className="recruit-note" role="alert" style={{ whiteSpace: "pre-line" }}><b>{error}</b></p>}
        {!draft ? !error && <p>Memuat…</p> : <>
          <div className="form-grid">
            <label className="wide">Judul lowongan<input required maxLength={200} value={draft.title} onChange={(e) => set({ title: e.target.value })} /></label>
            <label>Perusahaan<input required maxLength={200} list="career-companies" value={draft.company_name} onChange={(e) => set({ company_name: e.target.value })} />
              <datalist id="career-companies">{COMPANIES.map((name) => <option key={name} value={name} />)}</datalist></label>
            <label>Lokasi<input required maxLength={200} value={draft.location} onChange={(e) => set({ location: e.target.value })} placeholder="Contoh: Jakarta Barat" /></label>
            <label>Email lamaran<input required type="email" maxLength={254} value={draft.apply_email} onChange={(e) => set({ apply_email: e.target.value })} /></label>
            <label>Batas lamaran (opsional)<input type="date" value={draft.closes_on || ""} onChange={(e) => set({ closes_on: e.target.value || null })} /></label>
            <label className="wide">Deskripsi pekerjaan<textarea required rows={5} maxLength={5000} value={draft.description} onChange={(e) => set({ description: e.target.value })} /></label>
            <label className="wide">Persyaratan (satu per baris)<textarea rows={5} value={requirements} onChange={(e) => setRequirements(e.target.value)} />
              <small>{toLines(requirements).length} dari maksimal {MAX_REQUIREMENTS} baris, {MAX_REQUIREMENT_LENGTH} karakter per baris</small></label>
          </div>
          <fieldset style={{ border: 0, padding: 0, margin: "14px 0", display: "flex", flexWrap: "wrap", gap: 16 }}>
            <legend style={{ fontWeight: 700, marginBottom: 6 }}>Tampil di website</legend>
            {SITES.map((site) => (
              <label key={site.key} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <input type="checkbox" checked={draft.sites.includes(site.key)}
                  onChange={(e) => set({ sites: e.target.checked ? [...draft.sites, site.key] : draft.sites.filter((key) => key !== site.key) })} />
                {site.label}
              </label>
            ))}
          </fieldset>
          <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <input type="checkbox" checked={draft.is_published} disabled={!canPublish && !draft.is_published} onChange={(e) => set({ is_published: e.target.checked })} />
            <b>Tayangkan ke website</b>
          </label>
          {!canPublish && <p className="recruit-note">Lowongan hanya bisa tayang setelah permintaan diverifikasi dan selama belum ditutup.</p>}
          <div className="modal-actions">
            <button type="button" className="outline-action" disabled={busy} onClick={onClose}>Batal</button>
            <button type="submit" className="primary-action" disabled={busy}>{busy ? "Menyimpan…" : "Simpan"}</button>
          </div>
        </>}
      </form>
    </div>
  );
}
