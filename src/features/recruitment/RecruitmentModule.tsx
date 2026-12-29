"use client";
import { useState, useRef, useEffect } from "react";
import { recruitment, type InterviewScheduleRow } from "./api/recruitment.ts";
import { formatThousands, unformatThousands } from "../../lib/formatNumber";
import type { RequisitionRow, CandidateRow, DepartmentOption, EmployeeOption } from "./types";
import { waMessageScreening, waMessageTestLink, waMessagePenawaran, waMessageGeneric, waUrl, waMessageInterviewInvite, emptyRequisitionDraft, emptyCandidateDraft, todayIso, STATUS_REASONS, activeEntry, PIPELINE_STAGES, fmtDate, POSITION_TYPE_LABEL, STATUS_LABEL, normalizedPhone, daysSince, LEVEL_LABEL, fmtDateTime, testStageBadge, STATUS_ORDER } from "./utils";
import { CandidateDetailBlock } from "./components/CandidateDetailBlock";
import { CareerPostingDialog } from "./CareerPostingDialog";

export default function RecruitmentModule({ admin, director = false }: { admin: boolean; director?: boolean }) {
  const readOnly = director || !admin;
  const [tab, setTab] = useState<"req" | "pipeline" | "jadwal" | "riwayat">("req");
  const [interviewSchedule, setInterviewSchedule] = useState<InterviewScheduleRow[]>([]);
  const [requisitions, setRequisitions] = useState<RequisitionRow[]>([]);
  const [candidates, setCandidates] = useState<CandidateRow[]>([]);
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [employeeOptions, setEmployeeOptions] = useState<EmployeeOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const detailPanelRef = useRef<HTMLDivElement | null>(null);
  // Fix (audit 25 Sep 2026): klik "Lihat Detail" hanya set state, panel detail
  // ter-render jauh di bawah papan kanban tanpa auto-scroll -- terlihat seperti
  // klik tidak berefek apa-apa. Scroll ke panel begitu kandidat terpilih berubah.
  useEffect(() => {
    if (selectedCandidateId) {
      detailPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [selectedCandidateId, tab]);

  // V17.4: `load()` dulu SELALU setLoading(true), dan render-nya di bawah
  // (`if (loading) return <p>Memuat…</p>`) mengganti SELURUH pohon komponen
  // dengan teks loading -- termasuk CandidateDetailBlock beserta state lokal
  // `detailTab`-nya. Karena onChanged={load} diteruskan sampai ke dalam
  // ScoringPanel/BiodataPanel/dst, tiap kali sebuah field di-blur (misalnya
  // isi skor/bukti wawancara), seluruh dashboard sempat unmount lalu remount
  // dari nol -- detailTab kembali ke default "biodata", persis bug yang
  // dilaporkan user ("setiap isi kolom manapun, selalu kembali ke menu
  // biodata"). Fix: parameter `silent` -- refresh yang dipicu dari dalam
  // panel detail (lewat onChanged) tidak lagi menampilkan/mentrigger layar
  // loading penuh, cuma memperbarui data candidates/requisitions di tempat.
  // Loading penuh tetap dipakai untuk fetch AWAL saat modul pertama dibuka.
  async function load(silent = false) {
    if (!silent) setLoading(true);
    const { data, error } = await recruitment.workspace();
    if (!error) {
      const payload = data as { requisitions: RequisitionRow[]; candidates: CandidateRow[] } | null;
      setRequisitions(payload?.requisitions ?? []);
      setCandidates(payload?.candidates ?? []);
    } else setMessage(error.message);
    if (!silent) setLoading(false);
  }
  useEffect(() => { void load(); }, []);
  useEffect(() => {
    if (tab !== "jadwal") return;
    void recruitment.interviewSchedule().then(({ data, error }) => {
      if (error) setMessage(error.message);
      else setInterviewSchedule(data ?? []);
    });
  }, [tab]);
  useEffect(() => {
    recruitment.reference("departments").then(({ data, error }) => {
      if (!error) setDepartments((data?.items || []) as DepartmentOption[]);
    });
    if (!readOnly) {
      recruitment.employeeOptions().then(({ data, error }) => {
        if (!error) setEmployeeOptions((data?.items || []) as EmployeeOption[]);
      });
    }
  }, [readOnly]);

  const selectedCandidate = candidates.find((c) => c.id === selectedCandidateId) || null;
  const appOrigin = typeof window !== "undefined" ? window.location.origin : "";

  // ---------------- Tombol WA di kartu pipeline (V17.16) ----------------
  // Tahap "wawancara" perlu tanggal & jam undangan yang belum tentu ada
  // (surat panggilan mungkin belum diterbitkan), jadi dibuka lewat modal kecil
  // supaya HCGA bisa isi/pilih tanggal-jam dulu sebelum WhatsApp terbuka.
  // Tahap lain langsung buka WA dengan redaksi masing-masing.
  const [waScheduleModal, setWaScheduleModal] = useState<{ row: CandidateRow; jenis: "test" | "wawancara"; date: string; time: string } | null>(null);
  function handleWaClick(row: CandidateRow, stage: string) {
    if (stage === "wawancara") {
      const letter = row.interview_letter;
      const defaultJenis: "test" | "wawancara" = letter?.test_type && !/wawancara/i.test(letter.test_type) ? "test" : "wawancara";
      let date = "", time = "";
      if (letter?.schedule_at) {
        const dt = new Date(letter.schedule_at);
        if (!isNaN(dt.getTime())) {
          date = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
          time = `${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}`;
        }
      }
      setWaScheduleModal({ row, jenis: defaultJenis, date, time });
      return;
    }
    let text: string;
    if (stage === "screening") text = waMessageScreening(row);
    else if (stage === "test") {
      const t = waMessageTestLink(row, appOrigin);
      if (!t) { setMessage(`Biodata ${row.candidate_name} belum punya tautan isi mandiri. Buka Detail kandidat → panel Biodata → buat tautan terlebih dahulu, baru kirim WA.`); return; }
      text = t;
    } else if (stage === "penawaran") text = waMessagePenawaran(row);
    else text = waMessageGeneric(row);
    const url = waUrl(row.phone_no, text);
    if (url) window.open(url, "_blank", "noopener,noreferrer");
  }
  function openWaScheduleMessage() {
    if (!waScheduleModal) return;
    const { row, jenis, date, time } = waScheduleModal;
    const url = waUrl(row.phone_no, waMessageInterviewInvite(row, jenis, date, time));
    setWaScheduleModal(null);
    if (url) window.open(url, "_blank", "noopener,noreferrer");
  }

  // ---------------- Requisition modal ----------------
  const [reqModalOpen, setReqModalOpen] = useState(false);
  const [reqDraft, setReqDraft] = useState(emptyRequisitionDraft);
  const [reqSaving, setReqSaving] = useState(false);

  function openCreateRequisition() {
    setReqDraft(emptyRequisitionDraft);
    setReqModalOpen(true);
  }
  function openEditRequisition(row: RequisitionRow) {
    setReqDraft({
      id: row.id, requester_employee_id: row.requester_employee_id || "", position_title: row.position_title,
      department_id: row.department_id || "", headcount: row.headcount, target_start_date: row.target_start_date || "",
      employment_relationship: row.employment_relationship, pkwt_duration: row.pkwt_duration || "",
      reason_type: row.reason_type, replacing_employee_id: row.replacing_employee_id || "",
      workload_basis: row.workload_basis || "", salary_range_min: row.salary_range_min?.toString() || "",
      salary_range_max: row.salary_range_max?.toString() || "", budget_note: row.budget_note || "",
      qual_age: row.qual_age || "", qual_education: row.qual_education || "", qual_skill: row.qual_skill || "",
      qual_experience: row.qual_experience || "", qual_competency: row.qual_competency || "",
    });
    setReqModalOpen(true);
  }
  async function saveRequisition() {
    if (!reqDraft.position_title.trim()) { setMessage("Posisi yang dibutuhkan wajib diisi."); return; }
    if (!reqDraft.requester_employee_id) { setMessage("Nama pemohon wajib dipilih."); return; }
    setReqSaving(true);
    const { error } = await recruitment.saveRequisition(reqDraft.id || null, {
      requester_employee_id: reqDraft.requester_employee_id,
      position_title: reqDraft.position_title,
      department_id: reqDraft.department_id || null,
      headcount: Number(reqDraft.headcount) || 1,
      target_start_date: reqDraft.target_start_date || null,
      employment_relationship: reqDraft.employment_relationship,
      pkwt_duration: reqDraft.employment_relationship === "pkwt" ? reqDraft.pkwt_duration || null : null,
      reason_type: reqDraft.reason_type,
      replacing_employee_id: reqDraft.reason_type === "menggantikan" ? reqDraft.replacing_employee_id || null : null,
      workload_basis: reqDraft.workload_basis || null,
      salary_range_min: reqDraft.salary_range_min ? Number(reqDraft.salary_range_min) : null,
      salary_range_max: reqDraft.salary_range_max ? Number(reqDraft.salary_range_max) : null,
      budget_note: reqDraft.budget_note || null,
      qual_age: reqDraft.qual_age || null,
      qual_education: reqDraft.qual_education || null,
      qual_skill: reqDraft.qual_skill || null,
      qual_experience: reqDraft.qual_experience || null,
      qual_competency: reqDraft.qual_competency || null,
    });
    setReqSaving(false);
    if (error) { setMessage(error.message); return; }
    setReqModalOpen(false);
    setMessage(reqDraft.id ? "Permintaan diperbarui." : "Permintaan tenaga kerja baru tersimpan.");
    void load();
  }
  async function verifyRequisition(row: RequisitionRow) {
    const { error } = await recruitment.verifyRequisition(row.id);
    if (error) { setMessage(error.message); return; }
    setMessage("Permintaan diverifikasi HCGA dan lowongan dibuka. Lengkapi teksnya untuk menampilkannya di website perusahaan.");
    // Silent: a full reload would unmount the website dialog opened here.
    void load(true);
    setCareerRow({ ...row, status: "diverifikasi", posting_status: "tayang" });
  }
  async function closeRequisition(id: string) {
    const note = window.prompt("Catatan penutupan lowongan (opsional):") || null;
    const { error } = await recruitment.closeRequisition(id, note);
    if (error) { setMessage(error.message); return; }
    setMessage("Lowongan ditutup.");
    void load();
  }

  const [careerRow, setCareerRow] = useState<RequisitionRow | null>(null);

  // ---------------- Candidate modal ----------------
  const [candModalOpen, setCandModalOpen] = useState(false);
  const [candDraft, setCandDraft] = useState(emptyCandidateDraft);
  const [candSaving, setCandSaving] = useState(false);

  function openCreateCandidate(requisitionId?: string) {
    setCandDraft({ ...emptyCandidateDraft, requisition_id: requisitionId || "" });
    setCandModalOpen(true);
  }
  function openEditCandidate(row: CandidateRow) {
    setCandDraft({
      id: row.id, candidate_name: row.candidate_name, position_level: row.position_level,
      department_id: row.department_id || "", position_type: row.position_type,
      screening_date: row.screening_date || todayIso(), short_address: row.short_address || "",
      phone_no: row.phone_no || "", requisition_id: row.requisition_id || "",
    });
    setCandModalOpen(true);
  }
  async function saveCandidate() {
    if (!candDraft.candidate_name.trim()) { setMessage("Nama kandidat wajib diisi."); return; }
    setCandSaving(true);
    const { error } = await recruitment.saveCandidate(candDraft.id || null, {
      candidate_name: candDraft.candidate_name,
      position_level: candDraft.position_level,
      department_id: candDraft.department_id || null,
      position_type: candDraft.position_type,
      screening_date: candDraft.screening_date || null,
      short_address: candDraft.short_address || null,
      phone_no: candDraft.phone_no || null,
      requisition_id: candDraft.requisition_id || null,
    });
    setCandSaving(false);
    if (error) { setMessage(error.message); return; }
    setCandModalOpen(false);
    setMessage(candDraft.id ? "Data kandidat diperbarui." : "Kandidat baru tersimpan.");
    void load();
  }
  async function deleteCandidate(id: string) {
    if (!window.confirm("Hapus kandidat ini beserta seluruh riwayat, biodata, dan penilaiannya?")) return;
    const { error } = await recruitment.deleteCandidate(id);
    if (error) { setMessage(error.message); return; }
    setMessage("Kandidat dihapus.");
    if (selectedCandidateId === id) setSelectedCandidateId(null);
    void load();
  }

  // ---------------- Status editor ----------------
  const [statusEditor, setStatusEditor] = useState<{ row: CandidateRow; status: string; date: string; note: string } | null>(null);
  const [statusSaving, setStatusSaving] = useState(false);
  function openStatusEditor(row: CandidateRow, status: string, isUpdate = false) {
    setStatusEditor({ row, status, date: todayIso(), note: isUpdate ? "" : (STATUS_REASONS[status]?.[0] || "") });
  }
  async function submitStatusEditor() {
    if (!statusEditor) return;
    setStatusSaving(true);
    const { error } = await recruitment.addStatus(statusEditor.row.id, {
      status: statusEditor.status, status_date: statusEditor.date, note: statusEditor.note.trim() || null,
    });
    setStatusSaving(false);
    if (error) { setMessage(error.message); return; }
    setStatusEditor(null);
    void load();
  }
  const statusEditorActiveStatus = statusEditor ? activeEntry(statusEditor.row.history).status : "";
  const statusEditorIsUpdate = !!statusEditor && statusEditor.status === statusEditorActiveStatus;

  // ---------------- Summary ----------------
  const dalamProsesCount = candidates.filter((r) => PIPELINE_STAGES.includes(activeEntry(r.history).status)).length;
  const diterimaCount = candidates.filter((r) => activeEntry(r.history).status === "diterima").length;
  const gagalCount = candidates.filter((r) => activeEntry(r.history).status === "gagal").length;
  const openRequisitionCount = requisitions.filter((r) => r.status === "menunggu_verifikasi").length;
  const activePostingCount = requisitions.filter((r) => r.posting_status === "tayang").length;
  const recruitedThisMonth = candidates.filter((r) => {
    if (!r.recruited_employee_no) return false;
    const diterimaEntry = r.history.find((h) => h.status === "diterima");
    if (!diterimaEntry) return false;
    const d = new Date(diterimaEntry.status_date);
    const now = new Date();
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  }).length;

  if (loading) return <section className="fleet-module hcga-module"><p>Memuat Dashboard Rekrutmen…</p></section>;

  return (
    <section className="fleet-module hcga-module">
      <div className="employee-titlebar">
        <div>
          <p className="eyebrow">HCGA · REKRUTMEN</p>
          <h1>Dashboard Rekrutmen</h1>
          <p>{readOnly ? "Ringkasan seluruh proses rekrutmen (baca-saja)." : "Permintaan tambah karyawan → lowongan → pipeline kandidat → rekrut jadi karyawan → riwayat."}</p>
        </div>
        {!readOnly && <button className="primary-action" onClick={openCreateRequisition}>+ Permintaan Karyawan Baru</button>}
      </div>

      <div className="recruit-subtabs">
        <button className={tab === "req" ? "active" : ""} onClick={() => setTab("req")}>Permintaan &amp; Lowongan <span className="badge">{requisitions.length}</span></button>
        <button className={tab === "pipeline" ? "active" : ""} onClick={() => setTab("pipeline")}>Pipeline Kandidat <span className="badge">{dalamProsesCount}</span></button>
        <button className={tab === "jadwal" ? "active" : ""} onClick={() => setTab("jadwal")}>Jadwal Wawancara</button>
        <button className={tab === "riwayat" ? "active" : ""} onClick={() => setTab("riwayat")}>Riwayat</button>
      </div>

      <div className="employee-summary recruit-summary-compact">
        <article><span>Permintaan Terbuka</span><strong>{openRequisitionCount}</strong><small>Diverifikasi HCGA, tanpa approval Direktur</small></article>
        <article><span>Lowongan Tayang</span><strong>{activePostingCount}</strong><small>Sedang buka lamaran</small></article>
        <article><span>Kandidat Aktif</span><strong>{dalamProsesCount}</strong><small>Semua tahap proses</small></article>
        <article><span>Diterima (bulan ini)</span><strong>{diterimaCount}</strong><small>{recruitedThisMonth} sudah direkrut jadi karyawan</small></article>
        <article><span>Gagal</span><strong>{gagalCount}</strong><small>Semua tahap</small></article>
        <article><span>Total Kandidat</span><strong>{candidates.length}</strong><small>Sepanjang waktu</small></article>
      </div>

      {message && <div className="fleet-message"><span>{message}</span><button type="button" onClick={() => setMessage("")} aria-label="Tutup">×</button></div>}

      {tab === "req" && (
        <div>
          {!readOnly && <p className="recruit-note ok"><b>Sudah disesuaikan:</b> permintaan tambah karyawan cukup diverifikasi HCGA — tidak ada gerbang approval Direktur. Direktur tetap dapat melihat seluruh data ini (mode baca-saja).</p>}
          <div className="employee-table-wrap">
            <table className="employee-table">
              <thead><tr><th>Posisi Diminta</th><th>Bagian</th><th>Jenis</th><th>Diminta oleh</th><th>Status</th><th>Lowongan</th>{!readOnly && <th>Aksi</th>}</tr></thead>
              <tbody>
                {requisitions.map((row) => (
                  <tr key={row.id}>
                    <td><b>{row.position_title}</b><small>{row.headcount} orang · target {fmtDate(row.target_start_date)}</small></td>
                    <td>{row.department_name || "-"}</td>
                    <td>
                      {POSITION_TYPE_LABEL[row.reason_type === "menggantikan" ? "menggantikan" : "baru"]}
                      {row.reason_type === "menggantikan" && row.replacing_employee_name && <><br /><small>Gantikan: {row.replacing_employee_name}</small></>}
                    </td>
                    <td>{row.requester_name || "-"}<br /><small>diajukan {fmtDate(row.created_at.slice(0, 10))}</small></td>
                    <td>
                      <em className={`status-pill ${row.status === "diverifikasi" ? "diterima" : row.status === "dibatalkan" ? "gagal" : "lamaran"}`}>
                        {row.status === "menunggu_verifikasi" ? "Menunggu Verifikasi HCGA" : row.status === "diverifikasi" ? "Diverifikasi HCGA" : "Dibatalkan"}
                      </em>
                    </td>
                    <td>
                      {row.posting_status === "draft" ? <small>-</small> : (
                        <em className={`status-pill ${row.posting_status === "tayang" ? "diterima" : "gagal"}`}>{row.posting_status === "tayang" ? "Dibuka" : "Ditutup"}</em>
                      )}
                      {row.applicant_count > 0 && <div className="req-approve-note">{row.applicant_count} kandidat</div>}
                    </td>
                    {!readOnly && (
                      <td>
                        <div className="employee-row-actions">
                          {row.status === "menunggu_verifikasi" && <button className="table-edit" onClick={() => void verifyRequisition(row)}>Verifikasi &amp; Buka</button>}
                          {row.posting_status === "tayang" && <button className="table-edit" onClick={() => openCreateCandidate(row.id)}>+ Kandidat</button>}
                          {row.posting_status === "tayang" && <button className="reject-button" onClick={() => void closeRequisition(row.id)}>Tutup</button>}
                          <button className="table-edit" onClick={() => setCareerRow(row)}>Website</button>
                          <button className="table-edit" onClick={() => openEditRequisition(row)}>Edit</button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
                {!requisitions.length && <tr><td colSpan={readOnly ? 6 : 7} className="table-empty">Belum ada permintaan tenaga kerja.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "pipeline" && (
        <div>
          <p className="recruit-note"><b>Urutan tahap:</b> Lamaran Masuk → Screening → Test → Wawancara → Penawaran → Onboarding, dengan &quot;Diterima&quot; dan &quot;Gagal&quot; bisa dicapai dari tahap mana pun.</p>
          {!readOnly && <button className="outline-action" style={{ marginBottom: 12 }} onClick={() => openCreateCandidate()}>+ Kandidat Baru (tanpa lowongan)</button>}
          <div className="recruit-pipeline-board">
            {PIPELINE_STAGES.map((stage) => {
              const rowsInStage = candidates.filter((c) => activeEntry(c.history).status === stage);
              return (
                <div key={stage} className="recruit-pipeline-col" data-stage={stage}>
                  <div className="recruit-pipeline-col-head"><b>{STATUS_LABEL[stage]}</b><span>{rowsInStage.length}</span></div>
                  {rowsInStage.map((row) => {
                    const active = activeEntry(row.history);
                    const hasWa = !!normalizedPhone(row.phone_no);
                    const days = active.created_at ? daysSince(active.created_at) : null;
                    return (
                      <div key={row.id} className={`recruit-cand-card ${selectedCandidateId === row.id ? "selected" : ""}`} onClick={() => setSelectedCandidateId(row.id)}>
                        <div className="recruit-cand-name-row">
                          <b>{row.candidate_name}</b>
                          {hasWa && (
                            <button type="button" className="recruit-cand-wa" onClick={(e) => { e.stopPropagation(); handleWaClick(row, stage); }} aria-label={`WhatsApp ${row.candidate_name}`} title={`Hubungi ${row.candidate_name} via WhatsApp`}>
                              <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true"><path d="M12.01 2C6.48 2 2 6.48 2 12c0 1.85.5 3.58 1.36 5.07L2 22l5.06-1.33A9.94 9.94 0 0 0 12.01 22C17.53 22 22 17.52 22 12S17.53 2 12.01 2Zm0 18.13c-1.7 0-3.28-.5-4.6-1.36l-.33-.2-3 .79.8-2.93-.21-.3A8.1 8.1 0 0 1 3.9 12c0-4.47 3.64-8.1 8.11-8.1 4.47 0 8.1 3.63 8.1 8.1s-3.63 8.13-8.1 8.13Zm4.47-6.07c-.24-.12-1.44-.71-1.66-.79-.22-.08-.39-.12-.55.12-.16.24-.63.79-.78.95-.14.16-.28.18-.53.06-.24-.12-1.03-.38-1.96-1.21-.72-.65-1.21-1.44-1.35-1.68-.14-.24-.02-.37.11-.49.11-.11.24-.28.36-.42.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.55-1.33-.76-1.82-.2-.48-.4-.42-.55-.42h-.47c-.16 0-.42.06-.64.3-.22.24-.85.83-.85 2.03s.87 2.36 1 2.52c.12.16 1.71 2.62 4.15 3.67.58.25 1.03.4 1.38.51.58.18 1.11.16 1.53.1.47-.07 1.44-.59 1.64-1.16.2-.57.2-1.05.14-1.16-.06-.1-.22-.16-.46-.28Z"/></svg>
                            </button>
                          )}
                        </div>
                        <div className="recruit-cand-meta">{LEVEL_LABEL[row.position_level]}{row.department_name ? ` · ${row.department_name}` : ""}</div>
                        {days !== null && <span className={`recruit-cand-days ${days > 7 ? "slow" : ""}`}>Hari ke-{days}</span>}
                        {row.profile?.submitted_at && <div className="recruit-cand-biodata-badge" title={`Biodata dikirim ${fmtDateTime(row.profile.submitted_at)}`}>✓ Biodata terkirim</div>}
                        {(() => {
                          const tb = testStageBadge(row);
                          if (!tb) return null;
                          const title = row.test_concluded_at
                            ? `Disimpulkan ${fmtDateTime(row.test_concluded_at)}${row.test_concluded_by_name ? ` oleh ${row.test_concluded_by_name}` : ""}${row.test_conclusion_note ? ` -- ${row.test_conclusion_note}` : ""}`
                            : undefined;
                          return <div className={`recruit-cand-test-badge ${tb.variant}`} title={title}>{tb.text}</div>;
                        })()}
                        {row.recruited_employee_no && <div className="req-approve-note">✓ Karyawan NIK {row.recruited_employee_no}</div>}
                        <button type="button" className="recruit-detail-link" onClick={(e) => { e.stopPropagation(); setSelectedCandidateId(row.id); }}>Lihat Detail →</button>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>

          {selectedCandidate && (
            <div ref={detailPanelRef}>
              <CandidateDetailBlock
                candidate={selectedCandidate}
                readOnly={readOnly}
                departments={departments}
                employeeOptions={employeeOptions}
                onMessage={setMessage}
                onChanged={() => load(true)}
                onOpenStatusEditor={openStatusEditor}
                onOpenEdit={openEditCandidate}
                onDelete={deleteCandidate}
              />
            </div>
          )}
        </div>
      )}

      {tab === "jadwal" && (
        <div className="employee-table-wrap">
          <table className="employee-table">
            <thead><tr><th>Tanggal</th><th>Jam</th><th>Kandidat</th><th>Posisi</th><th>Mode</th><th>Aksi</th></tr></thead>
            <tbody>
              {interviewSchedule.map((row) => <tr key={row.candidate_id}>
                <td>{fmtDate(row.interview_date)}</td><td>{row.interview_time?.slice(0, 5) || "-"}</td>
                <td>{row.candidate_name}</td><td>{row.position_label}</td><td>{row.mode === "online" ? "Online" : row.mode === "offline" ? "Offline" : "-"}</td>
                <td><button type="button" className="table-edit" onClick={() => { setSelectedCandidateId(row.candidate_id); setTab("pipeline"); }}>Lihat Kandidat</button></td>
              </tr>)}
              {!interviewSchedule.length && <tr><td colSpan={6} className="table-empty">Belum ada wawancara aktif yang terjadwal.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {tab === "riwayat" && (
        <div className="employee-table-wrap">
          <table className="employee-table">
            <thead><tr><th>Kandidat</th><th>Posisi</th><th>Hasil Akhir</th><th>Tanggal</th><th>Catatan</th></tr></thead>
            <tbody>
              {candidates.filter((r) => ["diterima", "gagal"].includes(activeEntry(r.history).status)).map((row) => {
                const active = activeEntry(row.history);
                return (
                  <tr key={row.id}>
                    <td><b>{row.candidate_name}</b></td>
                    <td>{row.requisition_title || `${LEVEL_LABEL[row.position_level]} · ${row.department_name || "-"}`}</td>
                    <td className={active.status === "diterima" ? "outcome-diterima" : "outcome-gagal"}>
                      {STATUS_LABEL[active.status]}{row.recruited_employee_no ? ` (NIK ${row.recruited_employee_no})` : ""}
                    </td>
                    <td>{fmtDate(active.status_date)}</td>
                    <td>{active.note || "-"}</td>
                  </tr>
                );
              })}
              {!candidates.filter((r) => ["diterima", "gagal"].includes(activeEntry(r.history).status)).length && (
                <tr><td colSpan={5} className="table-empty">Belum ada kandidat dengan hasil akhir.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ---------------- Modal: Jadwal Undangan Test/Wawancara via WA (V17.16) ---------------- */}
      {waScheduleModal && (
        <div className="modal-backdrop" onClick={() => setWaScheduleModal(null)}>
          <div className="employee-modal wa-schedule-modal" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="modal-close" onClick={() => setWaScheduleModal(null)}>×</button>
            <p className="eyebrow">KIRIM UNDANGAN VIA WHATSAPP</p>
            <h2>{waScheduleModal.row.candidate_name}</h2>
            <p className="recruit-note">Isi jenis undangan, tanggal &amp; jam terlebih dahulu — redaksi pesan &amp; alamat kantor akan otomatis terisi sebelum WhatsApp dibuka.</p>
            <div className="form-grid">
              <label>Jenis Undangan
                <select value={waScheduleModal.jenis} onChange={(e) => setWaScheduleModal({ ...waScheduleModal, jenis: e.target.value as "test" | "wawancara" })}>
                  <option value="test">Test / Psikotes</option>
                  <option value="wawancara">Wawancara</option>
                </select>
              </label>
              <label>Tanggal
                <input type="date" value={waScheduleModal.date} onChange={(e) => setWaScheduleModal({ ...waScheduleModal, date: e.target.value })} />
              </label>
              <label>Jam
                <input type="time" value={waScheduleModal.time} onChange={(e) => setWaScheduleModal({ ...waScheduleModal, time: e.target.value })} />
              </label>
            </div>
            <p className="recruit-note">Lokasi terkirim otomatis: Head Office PT Armada Logistik Indonesia, Jalan Raya Perjuangan No. 11F, Kebon Jeruk, Jakarta Barat.</p>
            <div className="modal-actions">
              <button type="button" className="outline-action" onClick={() => setWaScheduleModal(null)}>Batal</button>
              <button type="button" className="primary-action" onClick={openWaScheduleMessage} disabled={!waScheduleModal.date || !waScheduleModal.time}>Buka WhatsApp</button>
            </div>
          </div>
        </div>
      )}

      {careerRow && !readOnly && (
        <CareerPostingDialog key={careerRow.id} requisition={careerRow} onClose={() => setCareerRow(null)}
          onSaved={(text) => { setCareerRow(null); setMessage(text); }} />
      )}

      {/* ---------------- Modal: Permintaan Tenaga Kerja (FR.HCGA.01.01) ---------------- */}
      {reqModalOpen && !readOnly && (
        <div className="modal-backdrop">
          <form className="employee-modal" onSubmit={(e) => { e.preventDefault(); void saveRequisition(); }}>
            <button type="button" className="modal-close" onClick={() => setReqModalOpen(false)}>×</button>
            <p className="eyebrow">FR.HCGA.01.01 · FORM PERMINTAAN TENAGA KERJA</p>
            <h2>{reqDraft.id ? "Ubah permintaan" : "Permintaan tambah karyawan"}</h2>
            <div className="form-grid">
              <label>Nama Pemohon<select required value={reqDraft.requester_employee_id} onChange={(e) => setReqDraft({ ...reqDraft, requester_employee_id: e.target.value })}>
                <option value="">Pilih karyawan</option>
                {employeeOptions.map((o) => <option key={o.id} value={o.id}>{o.full_name} ({o.employee_no})</option>)}
              </select></label>
              <label>Departemen / Divisi<select value={reqDraft.department_id} onChange={(e) => setReqDraft({ ...reqDraft, department_id: e.target.value })}>
                <option value="">Pilih bagian</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select></label>
              <label className="wide">Posisi yang Dibutuhkan<input required value={reqDraft.position_title} onChange={(e) => setReqDraft({ ...reqDraft, position_title: e.target.value })} placeholder="Contoh: Staff Admin Operasional" /></label>
              <label>Jumlah (orang)<input type="number" min={1} value={reqDraft.headcount} onChange={(e) => setReqDraft({ ...reqDraft, headcount: Number(e.target.value) })} /></label>
              <label>Target Tanggal Mulai Kerja<input type="date" value={reqDraft.target_start_date} onChange={(e) => setReqDraft({ ...reqDraft, target_start_date: e.target.value })} /></label>
              <label>Jenis Hubungan Kerja<select value={reqDraft.employment_relationship} onChange={(e) => setReqDraft({ ...reqDraft, employment_relationship: e.target.value as "pkwt" | "pkwtt" })}>
                <option value="pkwt">PKWT</option><option value="pkwtt">PKWTT</option>
              </select></label>
              {reqDraft.employment_relationship === "pkwt" && <label>Durasi PKWT<input value={reqDraft.pkwt_duration} onChange={(e) => setReqDraft({ ...reqDraft, pkwt_duration: e.target.value })} placeholder="Contoh: 6 bulan" /></label>}
              <label>Alasan Kebutuhan<select value={reqDraft.reason_type} onChange={(e) => setReqDraft({ ...reqDraft, reason_type: e.target.value as "penambahan" | "menggantikan" })}>
                <option value="penambahan">Penambahan</option><option value="menggantikan">Menggantikan</option>
              </select></label>
              {reqDraft.reason_type === "menggantikan" && <label>Menggantikan Karyawan<select value={reqDraft.replacing_employee_id} onChange={(e) => setReqDraft({ ...reqDraft, replacing_employee_id: e.target.value })}>
                <option value="">Pilih karyawan</option>
                {employeeOptions.map((o) => <option key={o.id} value={o.id}>{o.full_name} ({o.employee_no})</option>)}
              </select></label>}
              <label className="wide">Dasar Kebutuhan / Beban Kerja<input value={reqDraft.workload_basis} onChange={(e) => setReqDraft({ ...reqDraft, workload_basis: e.target.value })} /></label>
              <label>Usulan Gaji Min (Rp)<input inputMode="numeric" value={formatThousands(reqDraft.salary_range_min)} onChange={(e) => setReqDraft({ ...reqDraft, salary_range_min: unformatThousands(e.target.value) })} placeholder="Contoh: 5.000.000" /></label>
              <label>Usulan Gaji Maks (Rp)<input inputMode="numeric" value={formatThousands(reqDraft.salary_range_max)} onChange={(e) => setReqDraft({ ...reqDraft, salary_range_max: unformatThousands(e.target.value) })} placeholder="Contoh: 8.000.000" /></label>
              <label className="wide">Anggaran<input value={reqDraft.budget_note} onChange={(e) => setReqDraft({ ...reqDraft, budget_note: e.target.value })} /></label>
              <label>Kualifikasi: Usia<input value={reqDraft.qual_age} onChange={(e) => setReqDraft({ ...reqDraft, qual_age: e.target.value })} /></label>
              <label>Kualifikasi: Pendidikan<input value={reqDraft.qual_education} onChange={(e) => setReqDraft({ ...reqDraft, qual_education: e.target.value })} /></label>
              <label>Kualifikasi: Keterampilan<input value={reqDraft.qual_skill} onChange={(e) => setReqDraft({ ...reqDraft, qual_skill: e.target.value })} /></label>
              <label>Kualifikasi: Pengalaman<input value={reqDraft.qual_experience} onChange={(e) => setReqDraft({ ...reqDraft, qual_experience: e.target.value })} /></label>
              <label className="wide">Kualifikasi: Kompetensi / Lisensi<input value={reqDraft.qual_competency} onChange={(e) => setReqDraft({ ...reqDraft, qual_competency: e.target.value })} /></label>
            </div>
            <p style={{ fontSize: 11, color: "var(--muted)" }}>Kolom persetujuan Direktur pada dokumen cetak FR.HCGA.01.01 tetap ada sebagai bagian dokumen resmi (ditandatangani manual), bukan syarat lanjut proses di sistem.</p>
            <div className="modal-actions">
              <button type="button" className="reject-button" onClick={() => setReqModalOpen(false)}>Batal</button>
              <button type="submit" className="approve-button" disabled={reqSaving}>{reqSaving ? "Menyimpan…" : "Simpan"}</button>
            </div>
          </form>
        </div>
      )}

      {/* ---------------- Modal: Kandidat ---------------- */}
      {candModalOpen && !readOnly && (
        <div className="modal-backdrop">
          <form className="employee-modal" onSubmit={(e) => { e.preventDefault(); void saveCandidate(); }}>
            <button type="button" className="modal-close" onClick={() => setCandModalOpen(false)}>×</button>
            <p className="eyebrow">{candDraft.id ? "EDIT KANDIDAT" : "KANDIDAT BARU"}</p>
            <h2>{candDraft.id ? "Ubah data kandidat" : "Tambah kandidat"}</h2>
            <div className="form-grid">
              <label className="wide">Nama kandidat<input required value={candDraft.candidate_name} onChange={(e) => setCandDraft({ ...candDraft, candidate_name: e.target.value })} /></label>
              <label>Lowongan Terkait<select value={candDraft.requisition_id} onChange={(e) => setCandDraft({ ...candDraft, requisition_id: e.target.value })}>
                <option value="">(Tanpa lowongan / walk-in)</option>
                {requisitions.filter((r) => r.posting_status === "tayang").map((r) => <option key={r.id} value={r.id}>{r.position_title}</option>)}
              </select></label>
              <label>Posisi (level)<select value={candDraft.position_level} onChange={(e) => setCandDraft({ ...candDraft, position_level: e.target.value as CandidateRow["position_level"] })}>
                {Object.entries(LEVEL_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select></label>
              <label>Bagian<select value={candDraft.department_id} onChange={(e) => setCandDraft({ ...candDraft, department_id: e.target.value })}>
                <option value="">Pilih bagian</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select></label>
              <label>Jenis posisi<select value={candDraft.position_type} onChange={(e) => setCandDraft({ ...candDraft, position_type: e.target.value as CandidateRow["position_type"] })}>
                {Object.entries(POSITION_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select></label>
              <label>Tanggal screening<input type="date" value={candDraft.screening_date} onChange={(e) => setCandDraft({ ...candDraft, screening_date: e.target.value })} /></label>
              <label>No. telepon (WA)<input value={candDraft.phone_no} onChange={(e) => setCandDraft({ ...candDraft, phone_no: e.target.value })} placeholder="08xx-xxxx-xxxx" /></label>
              <label className="wide">Alamat singkat<input value={candDraft.short_address} onChange={(e) => setCandDraft({ ...candDraft, short_address: e.target.value })} placeholder="Contoh: Jakarta Barat" /></label>
            </div>
            <div className="modal-actions">
              <button type="button" className="reject-button" onClick={() => setCandModalOpen(false)}>Batal</button>
              <button type="submit" className="approve-button" disabled={candSaving}>{candSaving ? "Menyimpan…" : "Simpan"}</button>
            </div>
          </form>
        </div>
      )}

      {/* ---------------- Modal: Status editor ---------------- */}
      {statusEditor && (
        <div className="modal-backdrop">
          <form className="employee-modal hcga-status-modal" onSubmit={(e) => { e.preventDefault(); void submitStatusEditor(); }}>
            <button type="button" className="modal-close" onClick={() => setStatusEditor(null)}>×</button>
            <p className="eyebrow">{statusEditorIsUpdate ? "TAMBAH UPDATE PROGRES" : "UBAH STATUS"}</p>
            <h2>{statusEditor.row.candidate_name}</h2>
            <p className="hcga-status-modal-change">
              {statusEditorIsUpdate ? (
                <em className={`status-pill ${statusEditor.status}`}>{STATUS_LABEL[statusEditor.status]} (status tidak berubah)</em>
              ) : (
                <>
                  <em className={`status-pill ${activeEntry(statusEditor.row.history).status}`}>{STATUS_LABEL[activeEntry(statusEditor.row.history).status]}</em>
                  <span> → </span>
                  <em className={`status-pill ${statusEditor.status}`}>{STATUS_LABEL[statusEditor.status]}</em>
                </>
              )}
            </p>
            <div className="form-grid">
              <label className="wide">Pindahkan ke Tahap
                <select value={statusEditor.status} onChange={(e) => setStatusEditor((s) => s && { ...s, status: e.target.value })}>
                  {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                </select>
              </label>
              <label>Tanggal<input required type="date" value={statusEditor.date} onChange={(e) => setStatusEditor((s) => s && { ...s, date: e.target.value })} /></label>
              <label>Template catatan (opsional)<select value="" onChange={(e) => { const v = e.target.value; if (v) setStatusEditor((s) => s && { ...s, note: v }); }}>
                <option value="">-- pilih template catatan --</option>
                {(STATUS_REASONS[statusEditor.status] || []).map((r) => <option key={r} value={r}>{r}</option>)}
              </select></label>
              <label className="wide">Catatan<textarea rows={3} value={statusEditor.note} onChange={(e) => setStatusEditor((s) => s && { ...s, note: e.target.value })} placeholder="Tulis catatan proses secara manual di sini" /></label>
            </div>
            <div className="modal-actions">
              <button type="button" className="reject-button" onClick={() => setStatusEditor(null)}>Batal</button>
              <button type="submit" className="approve-button" disabled={statusSaving}>{statusSaving ? "Menyimpan…" : statusEditorIsUpdate ? "Simpan Update" : "Simpan Status"}</button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
