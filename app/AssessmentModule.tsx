"use client";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "./supabase";
type Kind = "THREE_MONTH" | "SIX_MONTH" | "SALARY_REVIEW" | "STATUS_CHANGE";
type Employee = {
    id: string;
    employee_no: string;
    full_name: string;
    position: string;
    department: string;
    join_date: string;
    manager_id: string | null;
};
type Row = {
    id: string;
    assessment_no: string;
    employee_id: string;
    employee_no: string;
    employee_name: string;
    position: string;
    evaluation_start: string;
    evaluation_end: string;
    proposed_effective_date: string | null;
    status: string;
    final_score: number | null;
    assessment_kind: Kind;
    decision_route: string;
    revision_no: number;
    pending_tasks: number;
    manager_name: string | null;
    locked_at: string | null;
    created_at: string;
};
type Task = {
    id: string;
    assessment_id: string;
    evaluator_step: string;
    status: string;
    due_date: string;
};
type Workspace = {
    can_admin: boolean;
    is_director: boolean;
    me: string | null;
    employees: Employee[];
    assessments: Row[];
    tasks: Task[];
    policies: unknown[];
};
type Score = {
    id: string;
    component: string;
    indicator_code: string;
    indicator_name: string;
    definition: string;
    weight_percent: number;
    rating: number | null;
    comment: string | null;
    evidence: {
        url?: string;
    }[];
    source: string;
};
type Interview = {
    summary: string;
    recommendation: string;
    status: string;
    completed_at: string | null;
    interviewer_name: string | null;
};
type Detail = {
    assessment: Row & {
        component_scores: Record<string, number>;
        system_recommendation: string | null;
        hcga_recommendation: string | null;
        final_decision: string | null;
    };
    can_hcga: boolean;
    can_director: boolean;
    can_manager: boolean;
    is_employee: boolean;
    scores: Score[];
    tasks: (Task & {
        evaluator_name: string;
    })[];
    approvals: Record<string, unknown>[];
    audit: {
        id: string;
        action: string;
        old_status: string | null;
        new_status: string | null;
        payload: Record<string, unknown>;
        created_at: string;
    }[];
    documents: Record<string, unknown>[];
    interview: Interview | null;
};
type EligibilityRow = {
    employee_id: string;
    employee_no: string;
    full_name: string;
    position: string;
    join_date: string | null;
    due_30d: string | null;
    due_60d: string | null;
    due_90d: string | null;
    due_3m: string | null;
    due_6m: string | null;
    status_3_bulan: "MEMENUHI" | "BELUM_MEMENUHI" | "DIKECUALIKAN" | "DATA_KOSONG";
    status_6_bulan: "MEMENUHI" | "BELUM_MEMENUHI" | "DIKECUALIKAN" | "DATA_KOSONG";
    excluded_reason: string | null;
    sudah_ada_asesmen_3bln: boolean;
    sudah_ada_asesmen_6bln: boolean;
};
const ELIGIBILITY_LABEL: Record<string, string> = { MEMENUHI: "Memenuhi", BELUM_MEMENUHI: "Belum memenuhi", DIKECUALIKAN: "Dikecualikan", DATA_KOSONG: "Data belum lengkap" };
const EMPTY: Workspace = { can_admin: false, is_director: false, me: null, employees: [], assessments: [], tasks: [], policies: [] };
const STATUS: Record<string, string> = { DRAFT: "Draft", WAITING_SUPERVISOR: "Menunggu atasan", WAITING_HCGA: "Menunggu HCGA", HCGA_REVIEW: "Review HCGA", SUBMITTED_TO_DIRECTOR: "Menunggu Direktur", RETURNED: "Dikembalikan", COMPLETED: "Final", REJECTED: "Ditolak", CANCELLED: "Dibatalkan" };
const KINDS: Record<Kind, {
    label: string;
    months: number;
    route: string;
}> = { THREE_MONTH: { label: "Evaluasi 3 bulan", months: 3, route: "Laporan final HCGA" }, SIX_MONTH: { label: "Evaluasi 6 bulan", months: 6, route: "Laporan final HCGA" }, SALARY_REVIEW: { label: "Evaluasi kenaikan gaji", months: 6, route: "Keputusan Direktur" }, STATUS_CHANGE: { label: "Evaluasi perubahan status", months: 6, route: "Keputusan Direktur" } };
const GROUPS = [
    { key: "kpi", label: "Kinerja & KPI", weight: 40, owner: "Sistem", tone: "blue" },
    { key: "discipline", label: "Disiplin & kehadiran", weight: 15, owner: "Sistem", tone: "green" },
    { key: "competency", label: "Kompetensi jabatan", weight: 15, owner: "Atasan langsung", tone: "amber" },
    { key: "quality", label: "Kualitas hasil kerja", weight: 10, owner: "Atasan langsung", tone: "amber" },
    { key: "behaviour", label: "Perilaku kerja", weight: 10, owner: "Atasan langsung", tone: "amber" },
    { key: "administration", label: "Administrasi & interview", weight: 10, owner: "HCGA", tone: "red" }
] as const;
const SCALE = ["Belum dinilai", "Sangat kurang", "Kurang", "Sesuai", "Baik", "Istimewa"];
const FINAL = ["COMPLETED", "REJECTED", "CANCELLED"];
function err(value: unknown) { if (value instanceof Error)
    return value.message; if (value && typeof value === "object") {
    const x = value as Record<string, unknown>;
    return [x.message, x.details, x.hint].filter(Boolean).join(" · ") || JSON.stringify(value);
} return String(value || "Terjadi kesalahan"); }
function iso(date: Date) { return date.toISOString().slice(0, 10); }
function addMonths(value: string, months: number) { const d = new Date(`${value}T12:00:00`); d.setMonth(d.getMonth() + months); d.setDate(d.getDate() - 1); return iso(d); }
function fmt(value: number | null | undefined) { return value == null ? "—" : Number(value).toFixed(1); }
function csvCell(value: unknown) { return `"${String(value ?? "").replaceAll('"', '""')}"`; }
export default function AssessmentModule({ admin = false, director = false }: {
    admin?: boolean;
    director?: boolean;
}) {
    const employeeMode = !admin && !director;
    const [workspace, setWorkspace] = useState<Workspace>(EMPTY), [busy, setBusy] = useState(false), [message, setMessage] = useState("");
    const [tab, setTab] = useState<"active" | "final" | "cancelled" | "eligibility">("active"), [createOpen, setCreateOpen] = useState(false), [createStep, setCreateStep] = useState(1);
    const [eligibility, setEligibility] = useState<EligibilityRow[]>([]), [eligibilityMessage, setEligibilityMessage] = useState("");
    const [draft, setDraft] = useState({ employee_id: "", kind: "THREE_MONTH" as Kind, start: "", end: "", effective: "" });
    const createFormRef = useRef<HTMLFormElement | null>(null);
    const [detail, setDetail] = useState<Detail | null>(null), [openGroup, setOpenGroup] = useState<string>("kpi"), [note, setNote] = useState("");
    const [action, setAction] = useState<{
        code: string;
        label: string;
    } | null>(null), [editDates, setEditDates] = useState(false);
    const [periodDraft, setPeriodDraft] = useState({ start: "", end: "", effective: "" });
    const [dirtyGroups, setDirtyGroups] = useState<string[]>([]);
    const [interviewSummary, setInterviewSummary] = useState(""), [interviewRecommendation, setInterviewRecommendation] = useState("");
    async function load() { const { data, error } = await supabase.rpc("get_assessment_workspace_v2"); if (error)
        setMessage(`Assessment belum dapat dimuat: ${error.message}`);
    else {
        setWorkspace((data || EMPTY) as Workspace);
        setMessage("");
    } }
    async function loadEligibility() { const { data, error } = await supabase.rpc("get_assessment_eligibility"); if (error)
        setEligibilityMessage(error.message);
    else {
        setEligibility((data || []) as EligibilityRow[]);
        setEligibilityMessage("");
    } }
    function startFromEligibility(row: EligibilityRow, kind: Kind) {
        const start = row.join_date || "";
        const end = kind === "THREE_MONTH" ? (row.due_3m || "") : (row.due_6m || "");
        const effective = end ? iso(new Date(new Date(`${end}T12:00:00`).getTime() + 7 * 86400000)) : "";
        setDraft({ employee_id: row.employee_id, kind, start, end, effective });
        setCreateOpen(true);
        setCreateStep(1);
    }
    async function open(id: string) { setBusy(true); const { data, error } = await supabase.rpc("get_assessment_detail_v2", { p_assessment_id: id }); setBusy(false); if (error)
        setMessage(error.message);
    else {
        const next = data as Detail, row = workspace.assessments.find(x => x.id === id);
        if (row)
            next.assessment = { ...row, ...next.assessment, employee_name: next.assessment.employee_name || row.employee_name, employee_no: next.assessment.employee_no || row.employee_no, position: next.assessment.position || row.position };
        setDetail(next);
        setInterviewSummary(next.interview?.summary || "");
        setInterviewRecommendation(next.interview?.recommendation || "");
        setDirtyGroups([]);
        setPeriodDraft({ start: next.assessment.evaluation_start, end: next.assessment.evaluation_end, effective: next.assessment.proposed_effective_date || "" });
        setEditDates(false);
        setOpenGroup("kpi");
    } }
    useEffect(() => { void load(); if (admin) void loadEligibility(); }, []);
    useEffect(() => {
        if (!createOpen)
            return;
        const form = createFormRef.current;
        if (!form)
            return;
        const syncDates = () => { const data = new FormData(form); setDraft(current => ({ ...current, start: String(data.get("start") || ""), end: String(data.get("end") || ""), effective: String(data.get("effective") || "") })); };
        form.addEventListener("input", syncDates, true);
        return () => form.removeEventListener("input", syncDates, true);
    }, [createOpen]);
    const scopedRows = useMemo(() => employeeMode ? workspace.assessments.filter(x => x.employee_id === workspace.me) : workspace.assessments, [employeeMode, workspace.assessments, workspace.me]);
    const active = useMemo(() => scopedRows.filter(x => !FINAL.includes(x.status)), [scopedRows]);
    const final = useMemo(() => scopedRows.filter(x => ["COMPLETED", "REJECTED"].includes(x.status)), [scopedRows]);
    const cancelled = useMemo(() => scopedRows.filter(x => x.status === "CANCELLED"), [scopedRows]);
    const visible = tab === "active" ? active : tab === "final" ? final : cancelled;
    const stats = { total: scopedRows.length, process: active.length, director: active.filter(x => x.status === "SUBMITTED_TO_DIRECTOR").length, final: final.length };
    const kind = KINDS[draft.kind], employee = workspace.employees.find(x => x.id === draft.employee_id);
    const periodConflict = useMemo(() => {
        if (!draft.employee_id || !draft.start || !draft.end)
            return null;
        return workspace.assessments.find(row => row.employee_id === draft.employee_id && !FINAL.includes(row.status) && row.evaluation_start <= draft.end && row.evaluation_end >= draft.start) || null;
    }, [draft.employee_id, draft.start, draft.end, workspace.assessments]);
    function resetCreate() { setCreateOpen(false); setCreateStep(1); setDraft({ employee_id: "", kind: "THREE_MONTH", start: "", end: "", effective: "" }); setMessage(""); }
    function readCreateDraft() {
        const form = createFormRef.current;
        if (!form || createStep !== 1)
            return draft;
        const data = new FormData(form);
        return { employee_id: String(data.get("employee_id") || draft.employee_id), kind: String(data.get("kind") || draft.kind) as Kind, start: String(data.get("start") || ""), end: String(data.get("end") || ""), effective: String(data.get("effective") || "") };
    }
    function validate(value = draft) { if (!value.employee_id)
        return "Pilih karyawan."; if (!value.start || !value.end)
        return "Periode evaluasi wajib diisi."; if (value.end < value.start)
        return "Akhir evaluasi tidak valid."; if (!value.effective)
        return "Tanggal usulan efektif wajib diisi."; if (value.effective <= value.end)
        return "Tanggal efektif harus setelah akhir evaluasi."; const conflict = workspace.assessments.find(row => row.employee_id === value.employee_id && !FINAL.includes(row.status) && row.evaluation_start <= value.end && row.evaluation_end >= value.start); if (conflict)
        return `${conflict.employee_name} masih memiliki assessment aktif ${conflict.evaluation_start} - ${conflict.evaluation_end} (${STATUS[conflict.status] || conflict.status}). Buka assessment tersebut atau gunakan periode yang tidak bertabrakan.`; return ""; }
    async function create(e: FormEvent) { e.preventDefault(); const value = readCreateDraft(), v = validate(value); setDraft(value); if (v) {
        setMessage(v);
        return;
    } setBusy(true); const { data, error } = await supabase.rpc("create_assessment_v2", { p_employee_id: value.employee_id, p_kind: value.kind, p_start: value.start, p_end: value.end, p_effective_date: value.effective }); setBusy(false); if (error)
        setMessage(err(error));
    else {
        resetCreate();
        await load();
        setMessage("Assessment berhasil dibuat beserta snapshot KPI dan kehadiran.");
        if (data)
            void open(String(data));
    } }
    function componentEditable(group: string) { if (!detail || employeeMode)
        return false; if (["COMPLETED", "REJECTED", "CANCELLED"].includes(detail.assessment.status))
        return false; if (["competency", "quality", "behaviour"].includes(group))
        return detail.can_manager && detail.assessment.status === "WAITING_SUPERVISOR"; if (group === "administration")
        return detail.can_hcga && ["WAITING_HCGA", "HCGA_REVIEW", "RETURNED"].includes(detail.assessment.status); return false; }
    async function saveGroup(group: string) { if (!detail)
        return; const entries = detail.scores.filter(x => x.component === group).map(x => ({ indicator_code: x.indicator_code, rating: x.rating, comment: x.comment || "", evidence: x.evidence?.[0]?.url || "" })); if (group === "administration") {
        const interviewScores = detail.scores.filter(x => x.component === "administration" && x.indicator_code !== "DOCUMENT_COMPLETENESS");
        if (interviewScores.some(x => x.rating == null)) {
            setMessage("Lengkapi seluruh nilai wawancara skala 1–5.");
            return;
        }
        if (interviewSummary.trim().length < 10) {
            setMessage("Catatan penting hasil wawancara minimal 10 karakter.");
            return;
        }
        if (!interviewRecommendation) {
            setMessage("Pilih rekomendasi HCGA.");
            return;
        }
    } setBusy(true); const saved = await supabase.rpc("save_assessment_scores_v2", { p_assessment_id: detail.assessment.id, p_component: group, p_entries: entries }); if (saved.error) {
        setBusy(false);
        setMessage(err(saved.error));
        return;
    } if (group === "administration") {
        const interview = await supabase.rpc("save_assessment_interview_v1568", { p_assessment_id: detail.assessment.id, p_summary: interviewSummary.trim(), p_recommendation: interviewRecommendation });
        if (interview.error) {
            setBusy(false);
            setMessage(err(interview.error));
            return;
        }
    } setBusy(false); setDirtyGroups(x => x.filter(y => y !== group)); setMessage(`${GROUPS.find(x => x.key === group)?.label} tersimpan.`); await load(); await open(detail.assessment.id); }
    function patchScore(id: string, field: "rating" | "comment" | "evidence", value: string) { if (!detail)
        return; const score = detail.scores.find(x => x.id === id); if (score && !dirtyGroups.includes(score.component))
        setDirtyGroups([...dirtyGroups, score.component]); setDetail({ ...detail, scores: detail.scores.map(x => x.id === id ? { ...x, [field]: field === "rating" ? (value ? Number(value) * 20 : null) : field === "evidence" ? (value ? [{ url: value }] : []) : value } : x) }); }
    function closeDetail() { if (dirtyGroups.length && !window.confirm("Ada perubahan yang belum disimpan. Tutup dan abaikan perubahan?"))
        return; setDirtyGroups([]); setInterviewSummary(""); setInterviewRecommendation(""); setMessage(""); setDetail(null); setAction(null); setEditDates(false); }
    function prepareAction(next: {
        code: string;
        label: string;
    }) { if (!detail)
        return; const required = next.code === "supervisor_submit" ? ["competency", "quality", "behaviour"] : next.code === "hcga_finalize" ? ["administration"] : []; const dirty = dirtyGroups.find(x => required.includes(x)); const missing = detail.scores.filter(x => required.includes(x.component) && x.rating == null); if (dirty) {
        setOpenGroup(dirty);
        setMessage(`Simpan ${GROUPS.find(x => x.key === dirty)?.label} terlebih dahulu.`);
        return;
    } if (missing.length) {
        setOpenGroup(missing[0].component);
        setMessage(`${missing.length} indikator belum dinilai. Lengkapi bagian ${GROUPS.find(x => x.key === missing[0].component)?.label}.`);
        return;
    } setAction(next); setNote(""); }
    async function runAction() { if (!detail || !action)
        return; setBusy(true); const { error } = await supabase.rpc("assessment_action_v2", { p_assessment_id: detail.assessment.id, p_action: action.code, p_note: note || null }); setBusy(false); if (error)
        setMessage(err(error));
    else {
        setAction(null);
        setNote("");
        await load();
        await open(detail.assessment.id);
        setMessage(`${action.label} berhasil.`);
    } }
    async function mutate(code: string, payload: Record<string, unknown> = {}) { if (!detail)
        return; setBusy(true); const { data, error } = await supabase.rpc("assessment_admin_mutation_v2", { p_assessment_id: detail.assessment.id, p_action: code, p_payload: payload }); setBusy(false); if (error)
        setMessage(err(error));
    else {
        setDetail(null);
        await load();
        setMessage(code === "soft_delete" ? "Draft dihapus dari daftar aktif." : code === "update" ? "Periode assessment berhasil diperbarui." : "Versi assessment baru berhasil dibuat.");
        if (data && code !== "soft_delete")
            void open(String(data));
    } }
    function savePeriod() { if (!periodDraft.start || !periodDraft.end || !periodDraft.effective) {
        setMessage("Periode dan tanggal efektif wajib diisi.");
        return;
    } if (periodDraft.end < periodDraft.start) {
        setMessage("Akhir evaluasi tidak valid.");
        return;
    } if (periodDraft.effective <= periodDraft.end) {
        setMessage("Tanggal efektif harus setelah akhir evaluasi.");
        return;
    } void mutate("update", periodDraft); }
    function download() { const rows = workspace.assessments.map(x => [x.assessment_no, x.employee_no, x.employee_name, KINDS[x.assessment_kind]?.label || x.assessment_kind, x.evaluation_start, x.evaluation_end, STATUS[x.status] || x.status, x.final_score ?? ""]); const csv = [["Nomor", "NIK", "Karyawan", "Jenis", "Mulai", "Selesai", "Status", "Nilai"], ...rows].map(r => r.map(csvCell).join(",")).join("\r\n"); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" })); a.download = `ARMADA-ASSESSMENT-${iso(new Date())}.csv`; a.click(); URL.revokeObjectURL(a.href); }
    const actionButtons = detail && !employeeMode ? (detail.assessment.status === "DRAFT" && detail.can_hcga ? [{ code: "submit_setup", label: "Kirim ke atasan" }] :
        detail.assessment.status === "RETURNED" && detail.can_hcga ? [{ code: "submit_setup", label: "Kirim ulang" }] :
            detail.assessment.status === "WAITING_SUPERVISOR" && detail.can_manager ? [{ code: "supervisor_submit", label: "Kirim penilaian" }] :
                detail.assessment.status === "WAITING_HCGA" && detail.can_hcga ? [{ code: "hcga_finalize", label: detail.assessment.decision_route === "DIRECTOR" ? "Ajukan keputusan" : "Finalisasi laporan" }] :
                    detail.assessment.status === "SUBMITTED_TO_DIRECTOR" && detail.can_director ? [{ code: "director_reject", label: "Tolak" }, { code: "director_approve", label: "Setujui" }] : []) : [];
    return <section className={`assessment-v2-page${employeeMode ? " employee-mode" : ""}`}>
  {/* V16.2 fix: split merged hero into a plain titlebar + separate colored hero card, matching the KPI page pattern (title-header/hero-card layering) for cross-module consistency */}
  <div className="employee-titlebar"><div><p className="eyebrow">ASSESSMENT & PEOPLE REVIEW</p><h1>{director ? "Keputusan dan laporan evaluasi" : admin ? "Assessment & evaluasi karyawan" : "Riwayat assessment saya"}</h1></div></div>
  <header className="assessment-v2-hero"><div><p>RINGKASAN PROSES</p><h2>{stats.process} Proses Berjalan</h2><span>{employeeMode ? "Pantau proses dan hasil evaluasi Anda dalam satu tempat." : "Kinerja, disiplin, kompetensi, perilaku, dan keputusan dalam satu alur yang dapat diaudit."}</span></div>{admin && workspace.can_admin && <button className="primary-action" onClick={() => setCreateOpen(true)}>+ Buat Assessment</button>}</header>
  {message && <div className="request-feedback assessment-message">{message}</div>}
  <div className="assessment-v2-stats"><article><span>Total</span><b>{stats.total}</b></article><article><span>Dalam proses</span><b>{stats.process}</b></article><article><span>Menunggu Direktur</span><b>{stats.director}</b></article><article><span>Laporan final</span><b>{stats.final}</b></article></div>
  <div className="assessment-v2-toolbar"><nav><button className={tab === "active" ? "active" : ""} onClick={() => setTab("active")}>Proses aktif <i>{active.length}</i></button><button className={tab === "final" ? "active" : ""} onClick={() => setTab("final")}>Hasil final <i>{final.length}</i></button>{!employeeMode && <button className={tab === "cancelled" ? "active" : ""} onClick={() => setTab("cancelled")}>Dibatalkan <i>{cancelled.length}</i></button>}{admin && workspace.can_admin && <button className={tab === "eligibility" ? "active" : ""} onClick={() => { setTab("eligibility"); void loadEligibility(); }}>Seleksi kelayakan <i>{eligibility.filter(r => r.status_3_bulan === "MEMENUHI" && !r.sudah_ada_asesmen_3bln).length + eligibility.filter(r => r.status_6_bulan === "MEMENUHI" && !r.sudah_ada_asesmen_6bln).length}</i></button>}</nav>{!employeeMode && tab !== "eligibility" && <button onClick={download}>Unduh rekap CSV</button>}</div>
  {tab === "eligibility" ? <div className="assessment-eligibility-list">
    {eligibilityMessage && <div className="request-feedback">{eligibilityMessage}</div>}
    <p className="assessment-eligibility-note">Menampilkan seluruh karyawan aktif dengan status kelayakan evaluasi 3 dan 6 bulan berdasarkan tanggal masuk. Direktur, Komisaris, dan karyawan yang ditandai dikecualikan tidak masuk seleksi.</p>
    <div className="assessment-eligibility-head"><span>Karyawan</span><span>Tanggal masuk</span><span>Status 3 bulan</span><span>Status 6 bulan</span><span></span></div>
    {!eligibility.length ? <div className="ess-empty">Belum ada data.</div> : eligibility.map(row => <article key={row.employee_id} className="assessment-eligibility-row">
      <div><strong>{row.full_name}</strong><small>{row.employee_no} · {row.position}</small></div>
      <div>{row.join_date ? <b>{row.join_date}</b> : <em className="assessment-pill data_kosong">Tanggal masuk kosong</em>}</div>
      <div><em className={`assessment-pill elig-${row.status_3_bulan.toLowerCase()}`}>{ELIGIBILITY_LABEL[row.status_3_bulan]}</em>{row.status_3_bulan === "DIKECUALIKAN" && <small>{row.excluded_reason}</small>}{row.status_3_bulan === "MEMENUHI" && row.sudah_ada_asesmen_3bln && <small>Sudah pernah dievaluasi</small>}</div>
      <div><em className={`assessment-pill elig-${row.status_6_bulan.toLowerCase()}`}>{ELIGIBILITY_LABEL[row.status_6_bulan]}</em>{row.status_6_bulan === "DIKECUALIKAN" && <small>{row.excluded_reason}</small>}{row.status_6_bulan === "MEMENUHI" && row.sudah_ada_asesmen_6bln && <small>Sudah pernah dievaluasi</small>}</div>
      <div className="assessment-eligibility-actions">
        {row.status_3_bulan === "MEMENUHI" && !row.sudah_ada_asesmen_3bln && <button type="button" onClick={() => startFromEligibility(row, "THREE_MONTH")}>Buat 3 bulan</button>}
        {row.status_6_bulan === "MEMENUHI" && !row.sudah_ada_asesmen_6bln && <button type="button" onClick={() => startFromEligibility(row, "SIX_MONTH")}>Buat 6 bulan</button>}
      </div>
    </article>)}
  </div> : <div className="assessment-v2-list"><div className="assessment-v2-list-head"><span>Karyawan</span><span>Evaluasi</span><span>Penilai</span><span>Status</span><span>Nilai</span><span></span></div>{!visible.length ? <div className="ess-empty">Belum ada data pada kelompok ini.</div> : visible.map(row => <article key={row.id}><div><strong>{row.employee_name}</strong><small>{row.employee_no} · {row.position}</small></div><div><b>{KINDS[row.assessment_kind]?.label || row.assessment_kind}</b><small>{row.evaluation_start} – {row.evaluation_end}{row.revision_no ? ` · Revisi ${row.revision_no}` : ""}</small></div><div><b>{row.manager_name || "Belum ditetapkan"}</b><small>Atasan langsung</small></div><div><em className={`assessment-pill ${row.status.toLowerCase()}`}>{STATUS[row.status] || row.status}</em><small>{FINAL.includes(row.status) ? "Proses ditutup" : `${row.pending_tasks} tugas terbuka`}</small></div><div className="assessment-row-score"><b>{fmt(row.final_score)}</b><small>/ 100</small></div><button type="button" onClick={() => void open(row.id)}>Buka rincian</button></article>)}</div>}

  {createOpen && <div className="modal-backdrop"><form ref={createFormRef} className="assessment-v2-modal create" onSubmit={create}><header><div><p>ASSESSMENT BARU</p><h2>{createStep === 1 ? "Tentukan evaluasi" : "Konfirmasi snapshot"}</h2></div><button type="button" onClick={resetCreate}>×</button></header><div className="assessment-v2-steps"><span className={createStep === 1 ? "active" : "done"}>1. Data evaluasi</span><span className={createStep === 2 ? "active" : ""}>2. Konfirmasi</span></div>{createStep === 1 ? <main><label>Jenis evaluasi<select name="kind" value={draft.kind} onChange={e => { const k = e.target.value as Kind; setDraft(current => ({ ...current, kind: k, end: current.start ? addMonths(current.start, KINDS[k].months) : "" })); }}>{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select><small>{kind.route}</small></label><label>Karyawan<select name="employee_id" value={draft.employee_id} onChange={e => { const value = e.target.value; setDraft(current => ({ ...current, employee_id: value })); }}><option value="">Pilih karyawan aktif</option>{workspace.employees.map(x => <option key={x.id} value={x.id}>{x.employee_no} · {x.full_name} · {x.position}</option>)}</select></label><div className="form-grid"><label>Awal evaluasi<input name="start" type="date" value={draft.start} onChange={e => { const value = e.target.value; setDraft(current => ({ ...current, start: value, end: addMonths(value, KINDS[current.kind].months) })); }}/></label><label>Akhir evaluasi<input name="end" type="date" value={draft.end} onChange={e => { const value = e.target.value; setDraft(current => ({ ...current, end: value })); }}/></label></div><label className="effective">Usulan tanggal efektif<input name="effective" type="date" value={draft.effective} onChange={e => { const value = e.target.value; setDraft(current => ({ ...current, effective: value })); }}/><small>Wajib setelah akhir evaluasi.</small></label>{periodConflict && <div className="assessment-create-conflict"><b>Assessment aktif ditemukan</b><span>{periodConflict.assessment_no} · {periodConflict.evaluation_start} - {periodConflict.evaluation_end} · {STATUS[periodConflict.status] || periodConflict.status}</span><small>Periode baru tidak boleh bertabrakan. Tutup formulir dan buka assessment aktif, atau ubah periode.</small></div>}</main> : <main><div className="assessment-v2-confirm"><p><span>Karyawan</span><b>{employee?.employee_no} · {employee?.full_name}</b></p><p><span>Jenis</span><b>{kind.label}</b></p><p><span>Periode</span><b>{draft.start} – {draft.end}</b></p><p><span>Rute keputusan</span><b>{kind.route}</b></p></div><div className="assessment-v2-snapshot"><b>Snapshot sistem</b><span>Kehadiran dan struktur atasan dikunci saat dibuat. KPI boleh menyusul, tetapi wajib final sebelum HCGA memfinalisasi assessment.</span></div></main>}<footer><button type="button" onClick={createStep === 1 ? resetCreate : () => setCreateStep(1)}>Kembali</button>{createStep === 1 ? <button type="button" className="primary-action" disabled={Boolean(periodConflict)} onClick={() => { const value = readCreateDraft(), v = validate(value); setDraft(value); v ? setMessage(v) : setCreateStep(2); }}>Lanjutkan</button> : <button className="primary-action" disabled={busy}>{busy ? "Menyimpan…" : "Buat & tarik snapshot"}</button>}</footer></form></div>}

  {detail && <div className="modal-backdrop"><div className="assessment-v2-modal detail"><header><div><p>{detail.assessment.assessment_no} · {KINDS[detail.assessment.assessment_kind]?.label}</p><h2>{detail.assessment.employee_name || "Karyawan"}</h2><span>{detail.assessment.employee_no || "—"} · {detail.assessment.position || "—"} · {detail.assessment.evaluation_start} – {detail.assessment.evaluation_end}</span></div><button type="button" aria-label="Tutup rincian" onClick={closeDetail}>×</button></header><div className="assessment-v2-summary"><article><span>Status</span><b>{STATUS[detail.assessment.status]}</b></article><article><span>Nilai akhir</span><b>{fmt(detail.assessment.final_score)}</b></article><article><span>Rute keputusan</span><b>{detail.assessment.decision_route === "DIRECTOR" ? "Direktur" : "HCGA"}</b></article><article><span>Revisi</span><b>{detail.assessment.revision_no}</b></article></div><div className="assessment-v2-owner"><span className="system">Sistem · data terkunci</span><span className="manager">Atasan · kompetensi & perilaku</span><span className="hcga">HCGA · administrasi & finalisasi</span></div><main className="assessment-v2-groups">{GROUPS.map(group => { const scores = detail.scores.filter(x => x.component === group.key), score = detail.assessment.component_scores?.[group.key]; const editable = componentEditable(group.key); return <section key={group.key} className={`assessment-v2-group ${group.tone}`}><button type="button" className="assessment-v2-group-head" onClick={() => setOpenGroup(openGroup === group.key ? "" : group.key)}><span><b>{group.label}</b><small>Bobot {group.weight}% · {group.owner}</small></span><strong>{fmt(score)}</strong><i>{openGroup === group.key ? "−" : "+"}</i></button>{openGroup === group.key && <div className="assessment-v2-group-body">{!scores.length ? (score == null ? <div className="ess-empty">Belum ada nilai pada komponen ini.</div> : <article className="assessment-system-summary"><div><b>Hasil final {group.label}</b><small>Nilai snapshot final yang ditarik saat assessment dibuat.</small><small>Sumber: sistem · terkunci</small></div><label>Nilai<input disabled value={fmt(score)}/></label><label>Catatan<input disabled value="Nilai detail mengikuti laporan sumber"/></label><label>Bukti / tautan<input disabled value="Tersimpan pada audit snapshot"/></label></article>) : scores.map(s => <article key={s.id}><div><b>{s.indicator_name}</b><small>{s.definition}</small><small>Sumber: {s.source.replaceAll("_", " ")}</small></div><label>Nilai<select disabled={!editable} value={s.rating == null ? "" : String(Math.round(s.rating / 20))} onChange={e => patchScore(s.id, "rating", e.target.value)}><option value="">Belum dinilai</option>{[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n} · {SCALE[n]}</option>)}</select></label><label>Catatan<input disabled={!editable} value={s.comment || ""} onChange={e => patchScore(s.id, "comment", e.target.value)} placeholder={editable ? "Catatan dan contoh perilaku" : s.comment || "Terkunci"}/></label><label>Bukti / tautan<input disabled={!editable} value={s.evidence?.[0]?.url || ""} onChange={e => patchScore(s.id, "evidence", e.target.value)} placeholder={editable ? "Google Drive atau dokumen" : "Terkunci"}/></label></article>)}{group.key === "administration" && <section className="assessment-interview-form"><header><div><b>Hasil wawancara HCGA</b><small>Empat aspek dinilai skala 1–5. Sistem mengonversi rata-rata menjadi nilai 20–100.</small></div><strong>{(() => { const rows = scores.filter(x => x.indicator_code !== "DOCUMENT_COMPLETENESS" && x.rating != null); return rows.length ? fmt(rows.reduce((sum, row) => sum + Number(row.rating || 0), 0) / rows.length) : "—"; })()}</strong></header><div className="assessment-interview-fields"><label>Catatan penting hasil wawancara<textarea disabled={!editable} value={interviewSummary} onChange={e => { setInterviewSummary(e.target.value); if (!dirtyGroups.includes("administration")) setDirtyGroups([...dirtyGroups, "administration"]); }} placeholder="Ringkas kekuatan, area perhatian, dan fakta penting hasil wawancara."/></label><label>Rekomendasi HCGA<select disabled={!editable} value={interviewRecommendation} onChange={e => { setInterviewRecommendation(e.target.value); if (!dirtyGroups.includes("administration")) setDirtyGroups([...dirtyGroups, "administration"]); }}><option value="">Pilih rekomendasi</option><option value="RECOMMENDED">Direkomendasikan</option><option value="CONDITIONAL">Direkomendasikan dengan catatan</option><option value="NOT_RECOMMENDED">Belum direkomendasikan</option></select><small>{detail.interview?.completed_at ? `Terakhir disimpan ${new Date(detail.interview.completed_at).toLocaleString("id-ID")} oleh ${detail.interview.interviewer_name || "HCGA"}` : "Belum disimpan"}</small></label></div></section>}{editable && <button type="button" className="assessment-save-group" disabled={busy} onClick={() => void saveGroup(group.key)}>Simpan {group.label}</button>}</div>}</section>; })}{detail.assessment.status === "WAITING_SUPERVISOR" && detail.can_hcga && <div className="request-feedback">Menunggu atasan langsung menyelesaikan penilaian kompetensi dan perilaku.</div>}{detail.assessment.status === "WAITING_HCGA" && detail.can_hcga && <div className="request-feedback">Penilaian atasan selesai. Lengkapi administrasi HCGA untuk finalisasi.</div>}<details className="assessment-v2-audit"><summary>Riwayat dan audit ({detail.audit.length})</summary>{detail.audit.map(x => <p key={x.id}><b>{x.action.replaceAll("_", " ")}</b><span>{new Date(x.created_at).toLocaleString("id-ID")}</span><small>{x.old_status || "—"} → {x.new_status || "—"}</small></p>)}</details></main><footer><div>{detail.can_hcga && detail.assessment.status === "DRAFT" && <><button type="button" onClick={() => setEditDates(!editDates)}>Edit periode</button><button type="button" onClick={() => void mutate("soft_delete")}>Hapus draft</button></>}{detail.can_hcga && detail.assessment.status === "COMPLETED" && <button type="button" onClick={() => prepareAction({ code: "reopen_revision", label: "Buka revisi terkendali" })}>Buka revisi</button>}</div><div><button type="button" onClick={() => window.print()}>Cetak</button>{actionButtons.map(a => <button type="button" key={a.code} className="primary-action" onClick={() => prepareAction(a)}>{a.label}</button>)}</div></footer></div></div>}
  {action && <div className="modal-backdrop top"><div className="assessment-note-modal"><h3>{action.label}</h3><p>Catatan tersimpan dalam audit trail.</p><textarea autoFocus value={note} onChange={e => setNote(e.target.value)} placeholder="Tulis catatan keputusan atau alasan…"/><div><button onClick={() => setAction(null)}>Batal</button><button className="primary-action" disabled={busy} onClick={() => action.code === "reopen_revision" ? void mutate("reopen_revision", { note }) : void runAction()}>{busy ? "Memproses…" : "Konfirmasi"}</button></div></div></div>}
   {detail && editDates && <div className="modal-backdrop top"><div className="assessment-note-modal assessment-period-editor"><h3>Edit periode assessment</h3><p>Perubahan hanya berlaku pada draft dan tercatat di audit.</p><label>Mulai<input type="date" value={periodDraft.start} onChange={e => setPeriodDraft({ ...periodDraft, start: e.target.value })}/></label><label>Selesai<input type="date" value={periodDraft.end} onChange={e => setPeriodDraft({ ...periodDraft, end: e.target.value })}/></label><label>Tanggal efektif<input type="date" value={periodDraft.effective} onChange={e => setPeriodDraft({ ...periodDraft, effective: e.target.value })}/></label><div><button onClick={() => setEditDates(false)}>Batal</button><button className="primary-action" disabled={busy} onClick={savePeriod}>{busy ? "Menyimpan..." : "Simpan periode"}</button></div></div></div>}
  </section>;
}
