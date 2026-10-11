"use client";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase";
import { buildOrgAssessmentRecapPdf } from "../../lib/documents/orgAssessmentRecapPdf";

type Cycle = { id: string; code: string; start_date: string; end_date: string; status: string };
type Question = { id: string; section: string; sort_order: number; question_text: string; help_text: string | null };
type MyResponse = {
    id: string; status: string; role_snapshot: "spv" | "staff";
    submitted_at: string | null; interview_at: string | null;
    questions: Question[]; answers: Record<string, string>;
};
type TeamRow = {
    id: string; status: string; role_snapshot: "spv" | "staff";
    submitted_at: string | null; interview_at: string | null;
    employee_no: string; employee_name: string;
    position_name_snapshot: string; division_name_snapshot: string; manager_name: string | null;
};
type Workspace = {
    role: "hcga" | "director" | "spv" | "staff"; me: string | null;
    active_cycle: Cycle | null; draft_cycles: Cycle[]; closed_cycles: Cycle[];
    my_response: MyResponse | null; team_overview: TeamRow[];
};
type DetailAnswer = { question_id: string; section: string; sort_order: number; question_text: string; tier: string; answer_text: string | null; answered_by: string | null };
type KpiRef = { scope: "individu" | "divisi"; final_score?: number; final_rating?: string; average_score?: number; employee_count?: number; period_code?: string } | null;
type GapItem = { topic_label: string; spv_answer: string | null; staff_answers: string[] };
type ResponseDetail = {
    response: { id: string; status: string; role_snapshot: "spv" | "staff"; position_name_snapshot: string; division_name_snapshot: string; submitted_at: string | null; interview_at: string | null; reviewed_at: string | null; employee_no: string; employee_name: string; manager_name: string | null };
    answers: DetailAnswer[]; kpi_reference: KpiRef; gap: GapItem[];
};
type Recommendation = { id: string; kebutuhan: string | null; rekomendasi: string; pic_name: string | null; pic_employee_id: string | null; target_date: string | null; status: string };
type Finding = { id: string; division_name: string | null; category: string; finding_text: string; root_cause: string | null; priority: string; created_at: string; response_employee_name: string | null; recommendations: Recommendation[] };
type Recap = { cycle: Cycle; findings: Finding[] };

const STATUS_LABEL: Record<string, string> = { draft: "Draft", submitted: "Sudah disubmit", interview_done: "Wawancara selesai", reviewed: "Sudah direview" };
const CATEGORIES = ["SDM", "Kompetensi", "Training", "SOP", "Sistem", "Fasilitas", "Koordinasi", "Leadership", "Kebijakan", "Risiko", "Development"];
const OUTPUT_GROUPS: { label: string; categories: string[] }[] = [
    { label: "1. Organizational Gap", categories: ["SDM", "Koordinasi", "Leadership", "Kebijakan", "Risiko", "Fasilitas"] },
    { label: "2. Training Need Analysis (TNA)", categories: ["Kompetensi", "Training"] },
    { label: "3. System & Digitalization Need", categories: ["Sistem"] },
    { label: "4. SOP & Process Improvement", categories: ["SOP"] },
    { label: "5. Individual Development Plan (IDP)", categories: ["Development"] },
];
const PRIORITY_ORDER: Record<string, number> = { Tinggi: 0, Sedang: 1, Rendah: 2 };

export default function OrgAssessmentModule(_props: { admin?: boolean; director?: boolean } = {}) {
    const [data, setData] = useState<Workspace | null>(null);
    const [loading, setLoading] = useState(true);
    const [message, setMessage] = useState("");
    const [busy, setBusy] = useState(false);
    const [answers, setAnswers] = useState<Record<string, string>>({});
    const [cycleForm, setCycleForm] = useState({ code: "", start_date: "", end_date: "" });
    const [detailId, setDetailId] = useState<string | null>(null);
    const [detail, setDetail] = useState<ResponseDetail | null>(null);
    const [interviewAnswers, setInterviewAnswers] = useState<Record<string, string>>({});
    const [findingForm, setFindingForm] = useState({ division_name: "", category: "SDM", finding_text: "", root_cause: "", priority: "Sedang" });
    const [recCycleId, setRecCycleId] = useState<string>("");
    const [recap, setRecap] = useState<Recap | null>(null);
    const [pdfBusy, setPdfBusy] = useState(false);
    const [recForm, setRecForm] = useState<Record<string, { kebutuhan: string; rekomendasi: string; target_date: string }>>({});

    const load = async () => {
        setLoading(true);
        const { data: payload, error } = await supabase.rpc("get_assessment_workspace");
        if (error) { setMessage(error.message); setLoading(false); return; }
        const ws = payload as Workspace;
        setData(ws);
        if (ws.my_response) setAnswers(ws.my_response.answers || {});
        setLoading(false);
    };
    useEffect(() => { void load(); }, []);

    const sections = useMemo(() => {
        if (!data?.my_response) return [] as { section: string; items: Question[] }[];
        const map = new Map<string, Question[]>();
        for (const q of data.my_response.questions) { if (!map.has(q.section)) map.set(q.section, []); map.get(q.section)!.push(q); }
        return Array.from(map.entries()).map(([section, items]) => ({ section, items: items.sort((a, b) => a.sort_order - b.sort_order) }));
    }, [data]);

    const saveDraft = async (submit: boolean) => {
        if (!data?.my_response) return;
        setBusy(true); setMessage("");
        const payload = data.my_response.questions.map(q => ({ question_id: q.id, answer_text: answers[q.id] || "" }));
        const { error } = await supabase.rpc("save_assessment_answers", { p_response_id: data.my_response.id, p_answers: payload });
        if (error) { setMessage(error.message); setBusy(false); return; }
        if (submit) {
            const { error: subErr } = await supabase.rpc("submit_assessment_response", { p_response_id: data.my_response.id });
            if (subErr) { setMessage(subErr.message); setBusy(false); return; }
            setMessage("Jawaban berhasil disubmit. Terima kasih.");
        } else {
            setMessage("Draft tersimpan.");
        }
        setBusy(false);
        void load();
    };

    const createCycle = async () => {
        if (!cycleForm.code || !cycleForm.start_date || !cycleForm.end_date) { setMessage("Lengkapi kode dan tanggal cycle."); return; }
        setBusy(true); setMessage("");
        const { error } = await supabase.rpc("create_assessment_cycle", { p_code: cycleForm.code, p_start_date: cycleForm.start_date, p_end_date: cycleForm.end_date });
        setBusy(false);
        if (error) { setMessage(error.message); return; }
        setCycleForm({ code: "", start_date: "", end_date: "" });
        setMessage("Cycle assessment berhasil dibuat sebagai draft.");
        void load();
    };
    const openCycle = async (id: string) => {
        setBusy(true); setMessage("");
        const { data: res, error } = await supabase.rpc("open_assessment_cycle", { p_cycle_id: id });
        setBusy(false);
        if (error) { setMessage(error.message); return; }
        const r = res as { responses_created: number };
        setMessage(`Cycle dibuka. ${r.responses_created} dokumen assessment dibuat untuk SPV & Staff.`);
        void load();
    };
    const closeCycle = async (id: string) => {
        if (!confirm("Tutup cycle assessment ini? Karyawan tidak dapat lagi mengisi/mengubah jawaban.")) return;
        setBusy(true); setMessage("");
        const { error } = await supabase.rpc("close_assessment_cycle", { p_cycle_id: id });
        setBusy(false);
        if (error) { setMessage(error.message); return; }
        setMessage("Cycle assessment ditutup.");
        void load();
    };

    const openDetail = async (id: string) => {
        setDetailId(id); setDetail(null);
        const { data: payload, error } = await supabase.rpc("get_assessment_response_detail", { p_response_id: id });
        if (error) { setMessage(error.message); return; }
        const d = payload as ResponseDetail;
        setDetail(d);
        const seed: Record<string, string> = {};
        d.answers.filter(a => a.tier === "deepdive").forEach(a => { seed[a.question_id] = a.answer_text || ""; });
        setInterviewAnswers(seed);
    };
    const closeDetail = () => { setDetailId(null); setDetail(null); };

    const saveInterview = async () => {
        if (!detail) return;
        setBusy(true); setMessage("");
        const payload = Object.entries(interviewAnswers).map(([question_id, answer_text]) => ({ question_id, answer_text }));
        const { error } = await supabase.rpc("record_assessment_interview", { p_response_id: detail.response.id, p_answers: payload });
        setBusy(false);
        if (error) { setMessage(error.message); return; }
        setMessage("Catatan wawancara pendalaman tersimpan.");
        void openDetail(detail.response.id);
        void load();
    };
    const markReviewed = async () => {
        if (!detail) return;
        setBusy(true);
        const { error } = await supabase.rpc("mark_assessment_response_reviewed", { p_response_id: detail.response.id });
        setBusy(false);
        if (error) { setMessage(error.message); return; }
        void openDetail(detail.response.id);
        void load();
    };
    const reopenResponse = async (id: string) => {
        if (!confirm("Buka kembali assessment ini agar bisa diisi ulang? Jawaban yang sudah ada tidak akan hilang.")) return;
        setBusy(true); setMessage("");
        const { error } = await supabase.rpc("reopen_assessment_response", { p_response_id: id });
        setBusy(false);
        if (error) { setMessage(error.message); return; }
        setMessage("Assessment dibuka kembali. Karyawan dapat melanjutkan mengisi kotak yang masih kosong tanpa jawaban lama terhapus.");
        if (detailId === id) void openDetail(id);
        void load();
    };

    const addFinding = async () => {
        if (!detail || !data?.active_cycle || !findingForm.finding_text.trim()) { setMessage("Isi uraian temuan terlebih dahulu."); return; }
        setBusy(true); setMessage("");
        const { error } = await supabase.rpc("save_assessment_finding", {
            p_id: null, p_cycle_id: data.active_cycle.id, p_response_id: detail.response.id,
            p_division_name: findingForm.division_name || detail.response.division_name_snapshot,
            p_category: findingForm.category, p_finding_text: findingForm.finding_text,
            p_root_cause: findingForm.root_cause || null, p_priority: findingForm.priority,
        });
        setBusy(false);
        if (error) { setMessage(error.message); return; }
        setFindingForm({ division_name: "", category: "SDM", finding_text: "", root_cause: "", priority: "Sedang" });
        setMessage("Temuan tersimpan.");
        if (recCycleId) void loadRecap(recCycleId);
    };
    const deleteFinding = async (id: string) => {
        if (!confirm("Hapus temuan ini beserta rekomendasinya?")) return;
        const { error } = await supabase.rpc("delete_assessment_finding", { p_id: id });
        if (error) { setMessage(error.message); return; }
        if (recCycleId) void loadRecap(recCycleId);
    };
    const addRecommendation = async (findingId: string) => {
        const form = recForm[findingId];
        if (!form?.rekomendasi?.trim()) { setMessage("Isi rekomendasi terlebih dahulu."); return; }
        const { error } = await supabase.rpc("save_assessment_recommendation", {
            p_id: null, p_finding_id: findingId, p_kebutuhan: form.kebutuhan || null,
            p_rekomendasi: form.rekomendasi, p_pic_employee_id: null,
            p_target_date: form.target_date || null, p_status: "open",
        });
        if (error) { setMessage(error.message); return; }
        setRecForm(prev => ({ ...prev, [findingId]: { kebutuhan: "", rekomendasi: "", target_date: "" } }));
        if (recCycleId) void loadRecap(recCycleId);
    };
    const deleteRecommendation = async (id: string) => {
        const { error } = await supabase.rpc("delete_assessment_recommendation", { p_id: id });
        if (error) { setMessage(error.message); return; }
        if (recCycleId) void loadRecap(recCycleId);
    };

    const loadRecap = async (cycleId: string) => {
        setRecCycleId(cycleId); setRecap(null);
        const { data: payload, error } = await supabase.rpc("get_assessment_recap", { p_cycle_id: cycleId });
        if (error) { setMessage(error.message); return; }
        setRecap(payload as Recap);
    };

    const downloadRecapPdf = async () => {
        if (!recap) return;
        setPdfBusy(true); setMessage("");
        try {
            const blob = await buildOrgAssessmentRecapPdf(recap.findings, {
                cycleCode: recap.cycle.code, periodStart: recap.cycle.start_date, periodEnd: recap.cycle.end_date,
            });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url; a.download = `Rekap_Assessment_${recap.cycle.code}.pdf`;
            document.body.appendChild(a); a.click(); document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 4000);
        } catch (e) {
            setMessage(e instanceof Error ? e.message : "Gagal membuat PDF.");
        }
        setPdfBusy(false);
    };

    if (loading) return <div className="ess-empty">Memuat data assessment...</div>;
    if (!data) return <div className="ess-empty">{message || "Gagal memuat data assessment."}</div>;

    const recapCycles = [...(data.active_cycle ? [data.active_cycle] : []), ...data.closed_cycles];

    return <section className="orgassess">
        {/* V16.2 fix: split merged hero into a plain titlebar + separate colored hero card, matching the KPI/Assessment page pattern for cross-module consistency */}
        <div className="employee-titlebar"><div><p className="eyebrow">ASSESSMENT KEBUTUHAN &amp; PENGEMBANGAN ORGANISASI</p>
            <h1>{data.role === "director" ? "Rekap kebutuhan & pengembangan organisasi" : data.role === "hcga" ? "Kelola cycle assessment organisasi" : "Assessment kebutuhan saya"}</h1>
        </div></div>
        <header className="orgassess-hero">
            <div><p className="eyebrow">{data.active_cycle ? "CYCLE AKTIF" : "STATUS CYCLE"}</p>
                <h2>{data.active_cycle ? data.active_cycle.code : "Belum ada cycle aktif"}</h2>
                <p>{data.active_cycle ? `${data.active_cycle.start_date} s.d. ${data.active_cycle.end_date}` : "Assessment ini menggali kondisi pekerjaan, hambatan, kompetensi, dan kebutuhan pengembangan setiap individu/divisi. Bukan ujian benar-salah — jawaban diharapkan objektif berdasarkan kondisi aktual."}</p>
            </div>
        </header>
        {message && <div className="request-feedback">{message}</div>}

        {data.role === "hcga" && <div className="orgassess-admin-panel">
            {!!data.draft_cycles.length && <div className="orgassess-cycle-list">
                <b>Cycle draft menunggu dibuka:</b>
                {data.draft_cycles.map(c => <div key={c.id} className="orgassess-cycle-row"><span>{c.code} ({c.start_date} - {c.end_date})</span><button className="primary-action" disabled={busy} onClick={() => void openCycle(c.id)}>Buka Cycle</button></div>)}
            </div>}
            {!data.active_cycle && <div className="orgassess-cycle-form">
                <b>Buat cycle assessment baru</b>
                <div className="form-grid">
                    <label>Kode Cycle<input value={cycleForm.code} onChange={e => setCycleForm(f => ({ ...f, code: e.target.value }))} placeholder="Contoh: ASSESSMENT-2026-Q3" /></label>
                    <label>Mulai<input type="date" value={cycleForm.start_date} onChange={e => setCycleForm(f => ({ ...f, start_date: e.target.value }))} /></label>
                    <label>Selesai<input type="date" value={cycleForm.end_date} onChange={e => setCycleForm(f => ({ ...f, end_date: e.target.value }))} /></label>
                </div>
                <button className="primary-action" disabled={busy} onClick={() => void createCycle()}>Buat Cycle</button>
            </div>}
            {!!data.active_cycle && <div className="orgassess-team-panel">
                <div className="orgassess-team-head"><b>{data.team_overview.length} responden</b><button className="outline-action" disabled={busy} onClick={() => void closeCycle(data.active_cycle!.id)}>Tutup Cycle</button></div>
                <div className="orgassess-team-list">{data.team_overview.map(row => <article key={row.id} className="orgassess-team-row" onClick={() => void openDetail(row.id)}>
                    <div><b>{row.employee_no} - {row.employee_name}</b><small>{row.position_name_snapshot} - {row.division_name_snapshot}</small></div>
                    <span className={`orgassess-role-pill role-${row.role_snapshot}`}>{row.role_snapshot === "spv" ? "SPV/Kepala" : "Staff"}</span>
                    <em className={`orgassess-status status-${row.status}`}>{STATUS_LABEL[row.status] || row.status}</em>
                    {row.status !== "draft" && <button type="button" className="orgassess-reopen-btn" disabled={busy} onClick={e => { e.stopPropagation(); void reopenResponse(row.id); }}>Buka Kembali</button>}
                </article>)}</div>
            </div>}
        </div>}

        {(data.role === "hcga" || data.role === "director") && !!recapCycles.length && <section className="orgassess-recap">
            <header><p className="eyebrow">REKAP MANAGEMENT</p><h3>Temuan, Root Cause &amp; Rekomendasi</h3></header>
            <select value={recCycleId} onChange={e => e.target.value && void loadRecap(e.target.value)}>
                <option value="">Pilih cycle...</option>
                {recapCycles.map(c => <option key={c.id} value={c.id}>{c.code}</option>)}
            </select>
            {recap && <button className="outline-action orgassess-pdf-btn" disabled={pdfBusy} onClick={() => void downloadRecapPdf()}>{pdfBusy ? "Menyiapkan PDF..." : "Unduh PDF Rekap"}</button>}
            {recap && <div className="orgassess-recap-body">
                {OUTPUT_GROUPS.map(group => {
                    const items = recap.findings.filter(f => group.categories.includes(f.category)).sort((a, b) => (PRIORITY_ORDER[a.priority] ?? 9) - (PRIORITY_ORDER[b.priority] ?? 9));
                    if (!items.length) return null;
                    return <div key={group.label} className="orgassess-output-group">
                        <h4>{group.label}</h4>
                        {items.map(f => <div key={f.id} className={`orgassess-finding priority-${f.priority}`}>
                            <div className="orgassess-finding-head"><span className={`orgassess-priority-pill priority-${f.priority}`}>{f.priority}</span><b>{f.category}</b>{f.division_name && <small>{f.division_name}</small>}{data.role === "hcga" && <button className="orgassess-mini-danger" onClick={() => void deleteFinding(f.id)}>Hapus</button>}</div>
                            <p><b>Temuan:</b> {f.finding_text}</p>
                            {f.root_cause && <p><b>Root cause:</b> {f.root_cause}</p>}
                            {f.response_employee_name && <p className="orgassess-finding-source">Sumber: {f.response_employee_name}</p>}
                            {f.recommendations.map(r => <div key={r.id} className="orgassess-recommendation">
                                {r.kebutuhan && <span><b>Kebutuhan:</b> {r.kebutuhan}</span>}
                                <span><b>Rekomendasi:</b> {r.rekomendasi}</span>
                                {r.pic_name && <span><b>PIC:</b> {r.pic_name}</span>}
                                {r.target_date && <span><b>Target:</b> {r.target_date}</span>}
                                {data.role === "hcga" && <button className="orgassess-mini-danger" onClick={() => void deleteRecommendation(r.id)}>Hapus</button>}
                            </div>)}
                            {data.role === "hcga" && <div className="orgassess-rec-form">
                                <input placeholder="Kebutuhan" value={recForm[f.id]?.kebutuhan || ""} onChange={e => setRecForm(prev => ({ ...prev, [f.id]: { ...(prev[f.id] || { kebutuhan: "", rekomendasi: "", target_date: "" }), kebutuhan: e.target.value } }))} />
                                <input placeholder="Rekomendasi" value={recForm[f.id]?.rekomendasi || ""} onChange={e => setRecForm(prev => ({ ...prev, [f.id]: { ...(prev[f.id] || { kebutuhan: "", rekomendasi: "", target_date: "" }), rekomendasi: e.target.value } }))} />
                                <input type="date" value={recForm[f.id]?.target_date || ""} onChange={e => setRecForm(prev => ({ ...prev, [f.id]: { ...(prev[f.id] || { kebutuhan: "", rekomendasi: "", target_date: "" }), target_date: e.target.value } }))} />
                                <button className="outline-action" onClick={() => void addRecommendation(f.id)}>+ Tambah Rekomendasi</button>
                            </div>}
                        </div>)}
                    </div>;
                })}
                {!recap.findings.length && <div className="ess-empty">Belum ada temuan dicatat untuk cycle ini.</div>}
            </div>}
        </section>}

        {(data.role === "spv" || data.role === "staff") && (!data.active_cycle || !data.my_response
            ? <div className="ess-empty">Belum ada assessment yang perlu Anda isi saat ini.</div>
            : <div className="orgassess-form">
                <div className="orgassess-form-status">Status: <b>{STATUS_LABEL[data.my_response.status] || data.my_response.status}</b>{data.my_response.role_snapshot === "spv" && <small> - Anda mengisi sebagai Kepala/SPV Divisi</small>}</div>
                {sections.map(sec => <div key={sec.section} className="orgassess-section">
                    <h4>{sec.section}</h4>
                    {sec.items.map(q => <label key={q.id} className="orgassess-question">
                        <span>{q.question_text}</span>
                        {q.help_text && <small>{q.help_text}</small>}
                        <textarea disabled={data.my_response!.status !== "draft"} rows={3} value={answers[q.id] || ""} onChange={e => setAnswers(prev => ({ ...prev, [q.id]: e.target.value }))} />
                    </label>)}
                </div>)}
                {data.my_response.status === "draft" && <div className="orgassess-form-actions">
                    <button className="outline-action" disabled={busy} onClick={() => void saveDraft(false)}>Simpan Draft</button>
                    <button className="primary-action" disabled={busy} onClick={() => void saveDraft(true)}>Submit Jawaban</button>
                </div>}
            </div>)}

        {detailId && <div className="modal-backdrop"><section className="employee-modal orgassess-detail-modal">
            <button type="button" className="modal-close" aria-label="Tutup" onClick={closeDetail}>×</button>
            {!detail ? <div className="ess-empty">Memuat detail...</div> : <>
                <p className="eyebrow">DETAIL ASSESSMENT</p>
                <h2>{detail.response.employee_no} - {detail.response.employee_name}</h2>
                <p>{detail.response.position_name_snapshot} - {detail.response.division_name_snapshot}{detail.response.manager_name && ` - Atasan: ${detail.response.manager_name}`}</p>
                {detail.kpi_reference && <div className="orgassess-kpi-ref">
                    <b>Referensi KPI ({detail.kpi_reference.scope === "individu" ? "individu" : "rata-rata divisi"}{detail.kpi_reference.period_code ? `, ${detail.kpi_reference.period_code}` : ""}):</b>
                    {detail.kpi_reference.scope === "individu" ? <span> {detail.kpi_reference.final_score ?? "-"} ({detail.kpi_reference.final_rating || "belum final"})</span>
                        : <span> rata-rata {detail.kpi_reference.average_score ?? "-"} dari {detail.kpi_reference.employee_count ?? 0} karyawan</span>}
                </div>}
                <div className="orgassess-detail-answers">
                    {detail.answers.map(a => <div key={a.question_id} className={`orgassess-detail-item tier-${a.tier}`}>
                        <b>{a.question_text}</b>
                        {a.tier === "deepdive" ? <textarea rows={2} placeholder="Catatan wawancara pendalaman HCGA..." value={interviewAnswers[a.question_id] ?? a.answer_text ?? ""} onChange={e => setInterviewAnswers(prev => ({ ...prev, [a.question_id]: e.target.value }))} />
                            : <p>{a.answer_text || <em>(belum diisi)</em>}</p>}
                    </div>)}
                </div>
                <div className="modal-actions">
                    <button className="primary-action" disabled={busy} onClick={() => void saveInterview()}>Simpan Catatan Pendalaman</button>
                    {detail.response.status === "interview_done" && <button className="outline-action" disabled={busy} onClick={() => void markReviewed()}>Tandai Sudah Direview</button>}
                    {detail.response.status !== "draft" && <button className="orgassess-reopen-btn" disabled={busy} onClick={() => void reopenResponse(detail.response.id)}>Buka Kembali untuk Diisi</button>}
                </div>
                {!!detail.gap.length && <div className="orgassess-gap"><b>Perbandingan Jawaban SPV vs Staff:</b>
                    {detail.gap.map(g => <div key={g.topic_label} className="orgassess-gap-row"><b>{g.topic_label}</b>
                        <div><span className="orgassess-gap-spv">SPV: {g.spv_answer || "-"}</span>{g.staff_answers.map((a, i) => <span key={i} className="orgassess-gap-staff">Staff: {a}</span>)}</div>
                    </div>)}
                </div>}
                <div className="orgassess-finding-form">
                    <b>Tambah Temuan</b>
                    <div className="form-grid">
                        <label>Kategori<select value={findingForm.category} onChange={e => setFindingForm(f => ({ ...f, category: e.target.value }))}>{CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}</select></label>
                        <label>Prioritas<select value={findingForm.priority} onChange={e => setFindingForm(f => ({ ...f, priority: e.target.value }))}><option value="Tinggi">Tinggi</option><option value="Sedang">Sedang</option><option value="Rendah">Rendah</option></select></label>
                    </div>
                    <textarea rows={2} placeholder="Uraian temuan" value={findingForm.finding_text} onChange={e => setFindingForm(f => ({ ...f, finding_text: e.target.value }))} />
                    <textarea rows={2} placeholder="Root cause (opsional)" value={findingForm.root_cause} onChange={e => setFindingForm(f => ({ ...f, root_cause: e.target.value }))} />
                    <button className="primary-action" disabled={busy} onClick={() => void addFinding()}>Simpan Temuan</button>
                </div>
            </>}
        </section></div>}
    </section>;
}
