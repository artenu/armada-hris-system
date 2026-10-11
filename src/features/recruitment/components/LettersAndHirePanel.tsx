// Extracted unchanged from RecruitmentModule.tsx (frontend finalization).
import type { CandidateRow, DepartmentOption, EmployeeOption, RefOption } from "../types";
import { activeEntry, todayIso, fmtDate, money } from "../utils";
import { useState } from "react";
import { DEFAULT_REMUNERATION_ITEMS, type RemunerationItem, DEFAULT_SAVINGS_DEDUCTION, buildOfferingLetterPaktaDocx } from "../../../lib/documents/offeringLetterDocx";
import { buildBiodataPdfBlob, fieldDate } from "../../../lib/documents/biodataPdf";
import { recruitment } from "../api/recruitment.ts";
import { formatThousands, unformatThousands } from "../../../lib/formatNumber";
import { PTKP_OPTIONS } from "../candidateAddressFields";
import PdfBiodataViewer from "../../../components/PdfBiodataViewer";

export function LettersAndHirePanel({
  candidate, readOnly, departments, employeeOptions, onMessage, onChanged,
}: { candidate: CandidateRow; readOnly: boolean; departments: DepartmentOption[]; employeeOptions: EmployeeOption[]; onMessage: (m: string) => void; onChanged: () => void }) {
  const active = activeEntry(candidate.history);
  const [showInterviewLetterForm, setShowInterviewLetterForm] = useState(false);
  const [showOfferForm, setShowOfferForm] = useState(false);
  const [showHireForm, setShowHireForm] = useState(false);
  const [issuing, setIssuing] = useState(false);

  const [ilForm, setIlForm] = useState({ test_type: "", schedule_at: "", timezone_label: "WIB", location_or_link: "", hcga_contact: "", issued_by_employee_id: "" });
  // V17.31: base_salary/allowance_note (satu gaji pokok + catatan bebas) diganti
  // remuneration_items (baris remunerasi bisa ditambah/dihapus/dikustom),
  // defaultnya mengikuti struktur template asli FR.HCGA.01.06 -- lihat
  // offeringLetterDocx.ts. Ditambahkan juga direct_supervisor_name (Atasan
  // Langsung, field baru di docx) & savings_deduction (Tabungan Perusahaan).
  const [ofForm, setOfForm] = useState({
    position_title: candidate.requisition_title || "", department_id: candidate.department_id || "",
    employment_relationship: "pkwt" as "pkwt" | "pkwtt", pkwt_duration: "", direct_supervisor_name: "",
    remuneration_items: DEFAULT_REMUNERATION_ITEMS.map((it) => ({ ...it })) as RemunerationItem[],
    savings_deduction: DEFAULT_SAVINGS_DEDUCTION,
    join_date: "", work_location: "", confirmation_deadline: "", hcga_contact: "", issued_by_employee_id: "",
  });
  function updateRemItem(idx: number, patch: Partial<RemunerationItem>) {
    setOfForm((f) => ({ ...f, remuneration_items: f.remuneration_items.map((it, i) => (i === idx ? { ...it, ...patch } : it)) }));
  }
  function addRemItem() {
    setOfForm((f) => ({ ...f, remuneration_items: [...f.remuneration_items, { label: "", amount: "", note: "" }] }));
  }
  function removeRemItem(idx: number) {
    setOfForm((f) => ({ ...f, remuneration_items: f.remuneration_items.filter((_, i) => i !== idx) }));
  }
  const ofTotal = ofForm.remuneration_items.reduce((s, it) => s + (Number(it.amount) || 0), 0);

  const [positions, setPositions] = useState<RefOption[]>([]);
  const [workLocations, setWorkLocations] = useState<RefOption[]>([]);
  const [employmentTypes, setEmploymentTypes] = useState<RefOption[]>([]);
  const [hireForm, setHireForm] = useState({ employee_no: "", position_id: "", work_location_id: "", employment_type_id: "", ptkp_code: "TK/0", join_date: todayIso(), work_email: "" });
  const [hiring, setHiring] = useState(false);
  const [pdfViewer, setPdfViewer] = useState<{ title: string; blobUrl: string; fileName: string } | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);

  function closePdfViewer() {
    if (pdfViewer) URL.revokeObjectURL(pdfViewer.blobUrl);
    setPdfViewer(null);
  }
  function employeeName(id: string | null) {
    if (!id) return "-";
    return employeeOptions.find((o) => o.id === id)?.full_name || "-";
  }
  async function viewInterviewLetterPdf() {
    const letter = candidate.interview_letter;
    if (!letter) return;
    setPdfBusy(true);
    try {
      const blob = await buildBiodataPdfBlob({
        docTitle: "SURAT PANGGILAN TES / INTERVIEW",
        subtitle: `${candidate.candidate_name} · No. ${letter.letter_no}`,
        sections: [
          {
            heading: "Detail Panggilan (FR.HCGA.01.05)",
            fields: [
              ["Nomor Surat", letter.letter_no],
              fieldDate("Tanggal Surat", letter.letter_date),
              ["Jenis Tes/Interview", letter.test_type],
              ["Jadwal", letter.schedule_at ? new Date(letter.schedule_at).toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short" }) : null],
              ["Zona Waktu", letter.timezone_label],
              ["Lokasi / Tautan Daring", letter.location_or_link],
              ["Narahubung HCGA", letter.hcga_contact],
              ["Dokumen yang Perlu Dibawa", (letter.required_documents || []).join(", ") || null],
            ],
          },
          {
            heading: "Penerima",
            fields: [
              ["Nama Kandidat", candidate.candidate_name],
              ["No. HP", candidate.phone_no],
              ["Posisi Dilamar", candidate.requisition_title],
            ],
          },
        ],
        footerNote: `Surat ini diterbitkan oleh ${employeeName(letter.issued_by_employee_id)} melalui Armada Single System dan tercatat resmi dengan nomor surat di atas (kode UND, mengikuti pola penomoran surat HCGA).`,
      });
      const url = URL.createObjectURL(blob);
      setPdfViewer({ title: `Surat Panggilan — ${candidate.candidate_name}`, blobUrl: url, fileName: `Surat_Panggilan_${candidate.candidate_name.replace(/\s+/g, "_")}_${letter.letter_no.replace(/\//g, "-")}.pdf` });
    } catch (e) {
      onMessage(e instanceof Error ? e.message : "Gagal menyiapkan PDF surat panggilan.");
    } finally {
      setPdfBusy(false);
    }
  }
  // V17.31: offering letter TIDAK LAGI dirender sebagai PDF generik
  // (buildBiodataPdfBlob) -- diganti file .docx hasil isi template ASLI user
  // (FR.HCGA.01.06 + FR.HCGA.01.07 sebagai satu dokumen gabungan, urutan
  // Offering Letter lalu Pakta Integritas). Lihat offeringLetterDocx.ts untuk
  // detail pemetaan field & alasan format nomor/tanggal.
  async function downloadOfferingLetterDocx() {
    const letter = candidate.offering_letter;
    if (!letter) return;
    setPdfBusy(true);
    try {
      const deptName = departments.find((d) => d.id === letter.department_id)?.name || "-";
      const items: RemunerationItem[] = letter.remuneration_items && letter.remuneration_items.length ? letter.remuneration_items : DEFAULT_REMUNERATION_ITEMS;
      const blob = await buildOfferingLetterPaktaDocx({
        nomor_surat: letter.letter_no,
        nama_kandidat: candidate.candidate_name,
        posisi: letter.position_title || "-",
        departemen: deptName,
        atasan_langsung: letter.direct_supervisor_name || "-",
        employment_relationship: letter.employment_relationship || "pkwt",
        pkwt_duration: letter.pkwt_duration,
        tanggal_mulai_kerja: letter.join_date,
        lokasi_kerja: letter.work_location || "-",
        items,
        savings_deduction: String(letter.savings_deduction ?? DEFAULT_SAVINGS_DEDUCTION),
        tanggal_surat: letter.letter_date,
        nama_pt: letter.entity_name || "PT. Armada Logistik Indonesia",
        penandatangan_nama: employeeName(letter.issued_by_employee_id),
        no_identitas: candidate.profile?.id_number || "-",
        jabatan_divisi: `${letter.position_title || "-"} / ${deptName}`,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Offering_Letter_${candidate.candidate_name.replace(/\s+/g, "_")}_${letter.letter_no.replace(/\//g, "-")}.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      onMessage("Offering Letter + Pakta Integritas (.docx) berhasil diunduh.");
    } catch (e) {
      onMessage(e instanceof Error ? e.message : "Gagal membuat file Offering Letter.");
    } finally {
      setPdfBusy(false);
    }
  }

  function openHireForm() {
    // V17.15: prefill PTKP dari status PTKP yang sudah diisi kandidat sendiri
    // (biodata) -- admin tinggal konfirmasi/lanjut, bukan input ulang dari
    // nol. Tetap bisa diubah manual kalau ternyata perlu dikoreksi saat hire.
    if (candidate.profile?.ptkp_status) setHireForm((f) => ({ ...f, ptkp_code: candidate.profile!.ptkp_status! }));
    if (!positions.length) {
      void Promise.all([
        recruitment.reference("positions"),
        recruitment.reference("work-locations"),
        recruitment.reference("employment-types"),
      ]).then(([p, w, t]) => {
        setPositions((p.data?.items || []) as RefOption[]);
        setWorkLocations((w.data?.items || []) as RefOption[]);
        setEmploymentTypes((t.data?.items || []) as RefOption[]);
      });
    }
    setShowHireForm(true);
  }

  async function issueInterviewLetter() {
    setIssuing(true);
    const { error } = await recruitment.interviewLetter(candidate.id, {
      test_type: ilForm.test_type || null,
      schedule_at: ilForm.schedule_at ? new Date(ilForm.schedule_at).toISOString() : null,
      timezone_label: ilForm.timezone_label || null, location_or_link: ilForm.location_or_link || null,
      hcga_contact: ilForm.hcga_contact || null, required_documents: ["KTP Asli", "Ijazah Asli", "CV Terbaru", "Pas Foto"],
      issued_by_employee_id: ilForm.issued_by_employee_id || null,
    });
    setIssuing(false);
    if (error) { onMessage(error.message); return; }
    onMessage("Surat panggilan tes/interview (FR.HCGA.01.05) berhasil diterbitkan.");
    setShowInterviewLetterForm(false);
    onChanged();
  }
  async function issueOfferingLetter() {
    const cleanItems = ofForm.remuneration_items.filter((it) => it.label.trim());
    if (!cleanItems.some((it) => Number(it.amount) > 0)) {
      onMessage("Isi minimal satu baris remunerasi dengan nominal lebih dari 0 (mis. Gaji Pokok).");
      return;
    }
    // base_salary/allowance_note (kolom lama) tetap diisi supaya kompatibel
    // dengan bagian lain yang mungkin membacanya -- diturunkan dari baris
    // "Gaji Pokok" (atau baris pertama) + ringkasan baris lain. Sumber
    // kebenaran untuk docx tetap remuneration_items (jsonb).
    const baseSalaryItem = cleanItems.find((it) => it.label.trim().toLowerCase() === "gaji pokok") || cleanItems[0];
    const otherItems = cleanItems.filter((it) => it !== baseSalaryItem);
    setIssuing(true);
    const { error } = await recruitment.offeringLetter(candidate.id, {
      position_title: ofForm.position_title || null, department_id: ofForm.department_id || null,
      employment_relationship: ofForm.employment_relationship, pkwt_duration: ofForm.employment_relationship === "pkwt" ? ofForm.pkwt_duration || null : null,
      base_salary: baseSalaryItem ? Number(baseSalaryItem.amount) || null : null,
      allowance_note: otherItems.length ? otherItems.map((it) => `${it.label}: Rp${formatThousands(it.amount)}${it.note ? ` (${it.note})` : ""}`).join("; ") : null,
      join_date: ofForm.join_date || null, work_location: ofForm.work_location || null,
      confirmation_deadline: ofForm.confirmation_deadline ? new Date(ofForm.confirmation_deadline).toISOString() : null,
      hcga_contact: ofForm.hcga_contact || null, issued_by_employee_id: ofForm.issued_by_employee_id || null,
      remuneration_items: cleanItems, savings_deduction: Number(ofForm.savings_deduction) || 0,
      direct_supervisor_name: ofForm.direct_supervisor_name || null,
    });
    setIssuing(false);
    if (error) { onMessage(error.message); return; }
    onMessage("Surat penawaran kerja (FR.HCGA.01.06) berhasil diterbitkan.");
    setShowOfferForm(false);
    onChanged();
  }
  async function respondOffer(response: "menerima" | "menolak") {
    if (!candidate.offering_letter) return;
    const { error } = await recruitment.respondOffer(candidate.offering_letter.id, response);
    if (error) { onMessage(error.message); return; }
    onMessage(`Respons kandidat dicatat: ${response}.`);
    onChanged();
  }
  async function hireAsEmployee() {
    if (!hireForm.employee_no.trim()) { onMessage("NIK wajib diisi."); return; }
    if (!hireForm.position_id) { onMessage("Posisi wajib dipilih."); return; }
    if (!hireForm.work_location_id) { onMessage("Lokasi Kerja wajib dipilih."); return; }
    if (!hireForm.employment_type_id) { onMessage("Jenis Pegawai wajib dipilih."); return; }
    setHiring(true);
    const { error } = await recruitment.recruit(candidate.id, {
      employee_no: hireForm.employee_no, position_id: hireForm.position_id,
      work_location_id: hireForm.work_location_id, employment_type_id: hireForm.employment_type_id,
      ptkp_code: hireForm.ptkp_code || null, join_date: hireForm.join_date || null, work_email: hireForm.work_email || null,
    });
    setHiring(false);
    if (error) { onMessage(error.message); return; }
    onMessage("Kandidat berhasil direkrut sebagai karyawan. Lengkapi data lanjutan (gaji, kontrak) di menu Karyawan.");
    setShowHireForm(false);
    onChanged();
  }

  return (
    <div>
      <h4 style={{ margin: "0 0 8px", fontSize: 11.5, color: "var(--red)", textTransform: "uppercase", letterSpacing: ".4px" }}>Surat &amp; Rekrutmen</h4>

      {candidate.interview_letter && (
        <p className="req-approve-note">
          Surat Panggilan: <b>{candidate.interview_letter.letter_no}</b> · {fmtDate(candidate.interview_letter.letter_date)} · {candidate.interview_letter.test_type || "-"}{" "}
          <button type="button" className="outline-action" disabled={pdfBusy} onClick={() => void viewInterviewLetterPdf()}>🖨️ Lihat / Cetak PDF</button>
        </p>
      )}
      {candidate.offering_letter && (
        <p className="req-approve-note">
          Offering Letter: <b>{candidate.offering_letter.letter_no}</b> · {fmtDate(candidate.offering_letter.letter_date)} ·{" "}
          {candidate.offering_letter.candidate_response ? `Respons: ${candidate.offering_letter.candidate_response}` : "Menunggu respons kandidat"}{" "}
          <button type="button" className="outline-action" disabled={pdfBusy} onClick={() => void downloadOfferingLetterDocx()}>⬇️ Unduh Offering Letter + Pakta (.docx)</button>
        </p>
      )}

      {!readOnly && (
        <div className="employee-row-actions" style={{ marginBottom: 12 }}>
          {["test", "wawancara"].includes(active.status) && <button className="outline-action" onClick={() => setShowInterviewLetterForm((v) => !v)}>{candidate.interview_letter ? "Terbitkan Ulang Surat Panggilan" : "Terbitkan Surat Panggilan (FR.HCGA.01.05)"}</button>}
          {["wawancara", "penawaran"].includes(active.status) && <button className="outline-action" onClick={() => setShowOfferForm((v) => !v)}>{candidate.offering_letter ? "Terbitkan Ulang Offering Letter" : "Terbitkan Offering Letter (FR.HCGA.01.06)"}</button>}
          {candidate.offering_letter && !candidate.offering_letter.candidate_response && (
            <>
              <button className="mini-btn approve" onClick={() => void respondOffer("menerima")}>Kandidat Menerima</button>
              <button className="mini-btn reject" onClick={() => void respondOffer("menolak")}>Kandidat Menolak</button>
            </>
          )}
          {!candidate.recruited_employee_no ? (
            <button className="recruit-action" onClick={() => openHireForm()}>✓ Rekrut sebagai Karyawan</button>
          ) : (
            <span className="req-approve-note">✓ Sudah menjadi karyawan (NIK {candidate.recruited_employee_no})</span>
          )}
        </div>
      )}

      {showInterviewLetterForm && (
        <div className="form-doc" style={{ border: "1px dashed #c7cdd6", borderRadius: 10, padding: 16, marginBottom: 14 }}>
          <p className="eyebrow">FR.HCGA.01.05 · SURAT PANGGILAN TES/INTERVIEW</p>
          <div className="recruit-field-grid">
            <label>Jenis Tes/Interview<input value={ilForm.test_type} onChange={(e) => setIlForm({ ...ilForm, test_type: e.target.value })} /></label>
            <label>Jadwal<input type="datetime-local" value={ilForm.schedule_at} onChange={(e) => setIlForm({ ...ilForm, schedule_at: e.target.value })} /></label>
            <label>Zona Waktu<input value={ilForm.timezone_label} onChange={(e) => setIlForm({ ...ilForm, timezone_label: e.target.value })} /></label>
            <label>Lokasi / Tautan Daring<input value={ilForm.location_or_link} onChange={(e) => setIlForm({ ...ilForm, location_or_link: e.target.value })} /></label>
            <label>Narahubung HCGA<input value={ilForm.hcga_contact} onChange={(e) => setIlForm({ ...ilForm, hcga_contact: e.target.value })} /></label>
            <label>Ditandatangani oleh<select value={ilForm.issued_by_employee_id} onChange={(e) => setIlForm({ ...ilForm, issued_by_employee_id: e.target.value })}>
              <option value="">Pilih karyawan</option>{employeeOptions.map((o) => <option key={o.id} value={o.id}>{o.full_name}</option>)}
            </select></label>
          </div>
          <div className="modal-actions" style={{ padding: 0, marginTop: 12 }}>
            <button type="button" className="reject-button" onClick={() => setShowInterviewLetterForm(false)}>Batal</button>
            <button type="button" className="approve-button" disabled={issuing} onClick={() => void issueInterviewLetter()}>{issuing ? "Menerbitkan…" : "Terbitkan Surat"}</button>
          </div>
        </div>
      )}

      {showOfferForm && (
        <div className="form-doc" style={{ border: "1px dashed #c7cdd6", borderRadius: 10, padding: 16, marginBottom: 14 }}>
          <p className="eyebrow">FR.HCGA.01.06 · SURAT PENAWARAN KERJA (OFFERING LETTER)</p>
          <div className="recruit-field-grid">
            <label>Posisi / Jabatan<input value={ofForm.position_title} onChange={(e) => setOfForm({ ...ofForm, position_title: e.target.value })} /></label>
            <label>Departemen / Divisi<select value={ofForm.department_id} onChange={(e) => setOfForm({ ...ofForm, department_id: e.target.value })}>
              <option value="">Pilih bagian</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select></label>
            <label>Jenis Hubungan Kerja<select value={ofForm.employment_relationship} onChange={(e) => setOfForm({ ...ofForm, employment_relationship: e.target.value as "pkwt" | "pkwtt" })}>
              <option value="pkwt">PKWT</option><option value="pkwtt">PKWTT</option>
            </select></label>
            {ofForm.employment_relationship === "pkwt" && <label>Durasi PKWT (mis. &quot;3 bulan&quot;)<input value={ofForm.pkwt_duration} onChange={(e) => setOfForm({ ...ofForm, pkwt_duration: e.target.value })} placeholder="Contoh: 3 bulan" /></label>}
            <label>Atasan Langsung<input value={ofForm.direct_supervisor_name} onChange={(e) => setOfForm({ ...ofForm, direct_supervisor_name: e.target.value })} placeholder="Nama atasan langsung" /></label>
            <label>Tanggal Mulai Kerja<input type="date" value={ofForm.join_date} onChange={(e) => setOfForm({ ...ofForm, join_date: e.target.value })} /></label>
            <label>Lokasi Kerja<input value={ofForm.work_location} onChange={(e) => setOfForm({ ...ofForm, work_location: e.target.value })} /></label>
            <label>Batas Konfirmasi<input type="datetime-local" value={ofForm.confirmation_deadline} onChange={(e) => setOfForm({ ...ofForm, confirmation_deadline: e.target.value })} /></label>
            <label>Narahubung HCGA<input value={ofForm.hcga_contact} onChange={(e) => setOfForm({ ...ofForm, hcga_contact: e.target.value })} /></label>
            <label>Ditandatangani oleh<select value={ofForm.issued_by_employee_id} onChange={(e) => setOfForm({ ...ofForm, issued_by_employee_id: e.target.value })}>
              <option value="">Pilih karyawan</option>{employeeOptions.map((o) => <option key={o.id} value={o.id}>{o.full_name}</option>)}
            </select></label>
          </div>

          {/* V17.31: tabel remunerasi kustom -- default mengikuti struktur
              template asli, baris bisa ditambah/dihapus/diedit bebas. Semua
              nominal ditampilkan berpemisah ribuan (formatThousands). */}
          <p className="recruit-subhead" style={{ marginTop: 16 }}>B. Remunerasi dan Fasilitas</p>
          <div className="offer-remuneration-table">
            <div className="offer-remuneration-row offer-remuneration-head">
              <span>Komponen</span><span>Nilai / Dasar Perhitungan (Rp)</span><span>Keterangan</span><span></span>
            </div>
            {ofForm.remuneration_items.map((item, idx) => (
              <div className="offer-remuneration-row" key={idx}>
                <input value={item.label} onChange={(e) => updateRemItem(idx, { label: e.target.value })} placeholder="Nama komponen" />
                <input inputMode="numeric" value={formatThousands(item.amount)} onChange={(e) => updateRemItem(idx, { amount: unformatThousands(e.target.value) })} placeholder="0" />
                <input value={item.note} onChange={(e) => updateRemItem(idx, { note: e.target.value })} placeholder="Catatan (opsional)" />
                <button type="button" className="mini-btn reject" onClick={() => removeRemItem(idx)} title="Hapus baris" aria-label="Hapus baris">✕</button>
              </div>
            ))}
            <div className="offer-remuneration-row offer-remuneration-total">
              <span>Total Penawaran*</span><span>{money(ofTotal)}</span><span /><span />
            </div>
          </div>
          <button type="button" className="outline-action" style={{ marginTop: 8 }} onClick={addRemItem}>+ Tambah Baris Remunerasi</button>
          <div className="recruit-field-grid" style={{ marginTop: 12 }}>
            <label>* Tabungan Perusahaan (Rp/bulan)<input inputMode="numeric" value={formatThousands(ofForm.savings_deduction)} onChange={(e) => setOfForm({ ...ofForm, savings_deduction: unformatThousands(e.target.value) })} /></label>
          </div>
          <p style={{ fontSize: 11, color: "var(--muted)", marginTop: 4 }}>Dipotong dari gaji tiap bulan, dikembalikan penuh saat karyawan resign/berhenti dan sudah menyelesaikan serah terima (sesuai catatan kaki template FR.HCGA.01.06).</p>

          <div className="modal-actions" style={{ padding: 0, marginTop: 12 }}>
            <button type="button" className="reject-button" onClick={() => setShowOfferForm(false)}>Batal</button>
            <button type="button" className="approve-button" disabled={issuing} onClick={() => void issueOfferingLetter()}>{issuing ? "Menerbitkan…" : "Terbitkan Surat"}</button>
          </div>
        </div>
      )}

      {showHireForm && (
        <div className="form-doc" style={{ border: "1px dashed #c7cdd6", borderRadius: 10, padding: 16, marginBottom: 14 }}>
          <p className="eyebrow">REKRUT SEBAGAI KARYAWAN</p>
          <div className="recruit-field-grid">
            <label>NIK*<input required value={hireForm.employee_no} onChange={(e) => setHireForm({ ...hireForm, employee_no: e.target.value })} placeholder="Contoh: AG-0231" /></label>
            <label>Posisi*<select required value={hireForm.position_id} onChange={(e) => setHireForm({ ...hireForm, position_id: e.target.value })}>
              <option value="">Pilih posisi</option>{positions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select></label>
            <label>Lokasi Kerja*<select required value={hireForm.work_location_id} onChange={(e) => setHireForm({ ...hireForm, work_location_id: e.target.value })}>
              <option value="">Pilih lokasi</option>{workLocations.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select></label>
            <label>Jenis Pegawai*<select required value={hireForm.employment_type_id} onChange={(e) => setHireForm({ ...hireForm, employment_type_id: e.target.value })}>
              <option value="">Pilih jenis</option>{employmentTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select></label>
            <label>PTKP<select value={hireForm.ptkp_code} onChange={(e) => setHireForm({ ...hireForm, ptkp_code: e.target.value })}>
              {PTKP_OPTIONS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select></label>
            <label>Tanggal Bergabung<input type="date" value={hireForm.join_date} onChange={(e) => setHireForm({ ...hireForm, join_date: e.target.value })} /></label>
            <label>Email Kerja<input type="email" value={hireForm.work_email} onChange={(e) => setHireForm({ ...hireForm, work_email: e.target.value })} /></label>
          </div>
          <p style={{ fontSize: 11, color: "var(--muted)", marginTop: 8 }}>Data pribadi (TTL, KTP, alamat domisili, no. HP, email, pendidikan, rekening bank) otomatis dipetakan dari biodata kandidat. Lengkapi gaji, kontrak, alamat KTP, dan detail lain di menu Karyawan setelah ini.</p>
          <p style={{ fontSize: 11, color: "#946200", marginTop: 4 }}>* wajib diisi sebelum bisa disimpan. Atasan Langsung tidak diisi di sini — lengkapi di menu Struktur Organisasi setelah karyawan dibuat; sistem akan mengingatkan bila belum lengkap.</p>
          <div className="modal-actions" style={{ padding: 0, marginTop: 12 }}>
            <button type="button" className="reject-button" onClick={() => setShowHireForm(false)}>Batal</button>
            <button type="button" className="approve-button" disabled={hiring} onClick={() => void hireAsEmployee()}>{hiring ? "Memproses…" : "Rekrut sebagai Karyawan"}</button>
          </div>
        </div>
      )}
      {pdfViewer && <PdfBiodataViewer title={pdfViewer.title} blobUrl={pdfViewer.blobUrl} fileName={pdfViewer.fileName} onClose={closePdfViewer} />}
    </div>
  );
}
