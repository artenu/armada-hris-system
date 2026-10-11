"use client";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase";
import { buildKpiSummaryReportPdf, type KpiSummaryRow } from "../../lib/documents/kpiSummaryPdf";
import { buildKpiEmployeeDetailPdf, type KpiDetailDocument } from "../../lib/documents/kpiEmployeeDetailPdf";
type TargetItem = {
    id?: string;
    item_key: string;
    item_name: string;
    frequency: "monthly" | "milestone" | "cumulative";
    target_value: number;
    description: string | null;
    target_weight: number;
    unit: string;
    direction: "higher_better" | "lower_better";
    source_document: string | null;
    evidence_description: string | null;
    actual: number | null;
    evidence: string | null;
    note: string | null;
};
type Entry = {
    parameter_id: string;
    name: string;
    category: string;
    weight: number;
    target: number;
    unit: string;
    source: string;
    input_role: "employee" | "system" | "manager";
    employee_actual: number | null;
    employee_evidence: string | null;
    employee_note: string | null;
    system_actual: number | null;
    manager_score: number | null;
    manager_note: string | null;
    achievement: number | null;
    contribution: number | null;
    target_items: TargetItem[];
};
type Document = {
    id: string;
    employee_id: string;
    employee_no: string;
    employee_name: string;
    manager_id_snapshot: string | null;
    manager_name: string | null;
    position_name_snapshot: string;
    status: string;
    employee_submitted_at: string | null;
    system_pulled_at: string | null;
    manager_submitted_at: string | null;
    published_at: string | null;
    final_score: number | null;
    final_rating: string | null;
    lifecycle_marker?: "KB" | "KR" | null;
    effective_start?: string | null;
    effective_end?: string | null;
    entries: Entry[];
};
type EvidenceEntry = { id: string; entry_date: string; description: string; status: "Ya" | "Tidak"; note: string | null; created_at: string };
type EvidenceState = { loading: boolean; entries: EvidenceEntry[]; total: number; yes: number; achievement_pct: number | null };
const EVIDENCE_PILOT_INDICATORS = ["Pemenuhan Kebutuhan Tenaga Kerja"];
type FinalAction = "reopen_hcga" | "reassess_manager" | "cancel";
type DetailEntry = Entry & { hcga_override_actual: number | null; hcga_override_reason: string | null };
type DetailDoc = {
    id: string;
    status: string;
    final_score: number | null;
    final_rating: string | null;
    employee_submitted_at: string | null;
    manager_submitted_at: string | null;
    system_pulled_at: string | null;
    hcga_finalized_at: string | null;
    published_at: string | null;
    acknowledged_at: string | null;
    employee_id: string;
    employee_no: string;
    employee_name: string;
    position_name: string | null;
    manager_name: string | null;
    entries: DetailEntry[];
};
type DetailState = { loading: boolean; periodLabel: string; doc: DetailDoc | null; error: string };
type Period = {
    id: string;
    code: string;
    start_date: string;
    end_date: string;
    status: string;
};
type Workspace = {
    role: "hcga" | "director" | "manager" | "employee";
    me: string;
    active_period: Period | null;
    available_periods: Period[];
    documents: Document[];
    published_periods: {
        id: string;
        code: string;
        start_date: string;
        end_date: string;
        employee_count: number;
        average_score: number;
    }[];
};
type DraftValue = {
    actual: string;
    evidence: string;
    note: string;
    score: string;
};
type TargetDraft = {
    actual: string;
    evidence: string;
    note: string;
};
const EMPTY: Workspace = { role: "employee", me: "", active_period: null, available_periods: [], documents: [], published_periods: [] };
const STAGES = ["Realisasi oleh HCGA", "Data otomatis sistem", "Penilaian atasan", "Finalisasi HCGA", "Laporan terbit"];
const RUBRIC = ["1 - Sangat kurang: hasil tidak memenuhi, pasif, dan koordinasi lemah", "2 - Kurang: hasil sering terlambat dan memerlukan banyak koreksi", "3 - Sesuai: target serta tanggung jawab dasar terpenuhi", "4 - Baik: konsisten, proaktif, komunikatif, dan minim koreksi", "5 - Istimewa: melampaui target dan memberi dampak nyata"];
const fmt = (value: string | null) => value ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" }).format(new Date(value)) : "Belum";
const statusLabel = (row: Document) => row.status === "cancelled" ? "DIBATALKAN" : row.published_at ? "TERBIT" : !row.employee_submitted_at ? "MENUNGGU HCGA" : !row.system_pulled_at ? "DATA SISTEM" : !row.manager_submitted_at ? "MENUNGGU ATASAN" : "SIAP FINAL";
const scoreLabel = (value: number) => value >= 90 ? "Istimewa" : value >= 80 ? "Sangat baik" : value >= 70 ? "Baik" : value >= 60 ? "Cukup" : "Perlu perbaikan";
export default function KpiOperationalFlow() {
    const [data, setData] = useState<Workspace>(EMPTY);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState("");
    const [modalMessage, setModalMessage] = useState("");
    const [selected, setSelected] = useState<Document | null>(null);
    const [mode, setMode] = useState<"hcga" | "manager" | null>(null);
    const [draft, setDraft] = useState<Record<string, DraftValue>>({});
    const [targetDraft, setTargetDraft] = useState<Record<string, TargetDraft>>({});
    const [finalAction, setFinalAction] = useState<{ row: Document; action: FinalAction; reason: string } | null>(null);
    const [evidence, setEvidence] = useState<Record<string, EvidenceState>>({});
    const [evidenceForm, setEvidenceForm] = useState<Record<string, { date: string; description: string; status: "Ya" | "Tidak" }>>({});
    const [stageTip, setStageTip] = useState<string | null>(null);
    const [detail, setDetail] = useState<DetailState | null>(null);
    const [pdfBusy, setPdfBusy] = useState<string | null>(null);
    const openDetail = async (periodId: string, employeeId: string, periodLabel: string) => {
        setDetail({ loading: true, periodLabel, doc: null, error: "" });
        const { data: payload, error } = await supabase.rpc("get_kpi_period_detail", { p_period_id: periodId, p_employee_id: employeeId });
        if (error) { setDetail({ loading: false, periodLabel, doc: null, error: error.message }); return; }
        const docs = ((payload as { documents?: DetailDoc[] } | null)?.documents) || [];
        if (!docs.length) { setDetail({ loading: false, periodLabel, doc: null, error: "Dokumen KPI tidak ditemukan atau Anda tidak punya akses melihatnya." }); return; }
        setDetail({ loading: false, periodLabel, doc: docs[0], error: "" });
    };
    const closeDetail = () => setDetail(null);
    const downloadBlob = (blob: Blob, filename: string) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
    };
    const downloadPeriodSummaryPdf = async (period: { id: string; code: string; start_date: string; end_date: string }) => {
        setPdfBusy(period.id);
        setMessage("");
        const { data: payload, error } = await supabase.rpc("get_kpi_period_detail", { p_period_id: period.id });
        if (error) { setPdfBusy(null); setMessage(error.message); return; }
        const docs = ((payload as { documents?: DetailDoc[] } | null)?.documents) || [];
        const rows: KpiSummaryRow[] = docs.map((d, i) => ({
            no: i + 1,
            employeeNo: d.employee_no,
            fullName: d.employee_name,
            positionName: d.position_name || "-",
            managerName: d.manager_name || "-",
            finalScore: d.final_score,
            finalRating: d.final_rating,
            status: d.status,
            notes: Array.from(new Set(d.entries.map(e => e.manager_note).filter((n): n is string => !!n && !!n.trim()))).join(" · "),
        }));
        try {
            const blob = await buildKpiSummaryReportPdf(rows, { periodCode: period.code, periodStart: fmt(period.start_date), periodEnd: fmt(period.end_date) });
            downloadBlob(blob, `Ringkasan_KPI_${period.code.replace(/\s+/g, "_")}.pdf`);
        } catch (e) { setMessage(e instanceof Error ? e.message : "Gagal membuat PDF."); }
        setPdfBusy(null);
    };
    const downloadMyDetailPdf = async (periodId: string, employeeId: string, period: { code: string; start_date: string; end_date: string }) => {
        setPdfBusy(`${periodId}:${employeeId}`);
        setMessage("");
        const { data: payload, error } = await supabase.rpc("get_kpi_period_detail", { p_period_id: periodId, p_employee_id: employeeId });
        if (error) { setPdfBusy(null); setMessage(error.message); return; }
        const docs = ((payload as { documents?: DetailDoc[] } | null)?.documents) || [];
        if (!docs.length) { setPdfBusy(null); setMessage("Dokumen KPI tidak ditemukan."); return; }
        const d = docs[0];
        const detailDoc: KpiDetailDocument = {
            employee_no: d.employee_no, employee_name: d.employee_name, position_name: d.position_name || "-",
            manager_name: d.manager_name, status: d.status, final_score: d.final_score, final_rating: d.final_rating,
            published_at: d.published_at,
            entries: d.entries.map(e => ({
                name: e.name, category: e.category, weight: e.weight, target: e.target, unit: e.unit, input_role: e.input_role,
                employee_actual: e.employee_actual, employee_note: e.employee_note, system_actual: e.system_actual,
                manager_score: e.manager_score, manager_note: e.manager_note,
                hcga_override_actual: e.hcga_override_actual, hcga_override_reason: e.hcga_override_reason,
                achievement: e.achievement, contribution: e.contribution,
            })),
        };
        try {
            const blob = await buildKpiEmployeeDetailPdf(detailDoc, { periodCode: period.code, periodStart: fmt(period.start_date), periodEnd: fmt(period.end_date) });
            downloadBlob(blob, `KPI_${d.employee_no}_${period.code.replace(/\s+/g, "_")}.pdf`);
        } catch (e) { setMessage(e instanceof Error ? e.message : "Gagal membuat PDF."); }
        setPdfBusy(null);
    };
    const lockPeriod = async (periodId: string, code: string) => {
        setBusy(true); setMessage("");
        const { data: payload, error } = await supabase.rpc("finalize_kpi_period", { p_period_id: periodId });
        setBusy(false);
        if (error) { setMessage(error.message); return; }
        const result = payload as { finalized: number; already_done: number; skipped: { full_name: string; reason: string }[]; period_locked: boolean };
        const skippedNote = result.skipped?.length ? ` ${result.skipped.length} belum lengkap (${result.skipped.map(s => s.full_name).join(", ")}).` : "";
        setMessage(`Periode ${code}: ${result.finalized} dokumen difinalisasi, ${result.already_done} sudah final sebelumnya.${result.period_locked ? " Periode terkunci penuh, siap buka periode berikutnya." : skippedNote}`);
        await load();
    };
    const loadEvidence = async (targetItemId: string) => {
        setEvidence(prev => ({ ...prev, [targetItemId]: { ...(prev[targetItemId] || { entries: [], total: 0, yes: 0, achievement_pct: null }), loading: true } }));
        const { data: payload, error } = await supabase.rpc("get_kpi_evidence_entries", { p_target_item_id: targetItemId });
        if (error) { setEvidence(prev => ({ ...prev, [targetItemId]: { loading: false, entries: [], total: 0, yes: 0, achievement_pct: null } })); return; }
        const result = payload as { entries: EvidenceEntry[]; total: number; yes: number; achievement_pct: number | null };
        setEvidence(prev => ({ ...prev, [targetItemId]: { loading: false, entries: result.entries || [], total: result.total || 0, yes: result.yes || 0, achievement_pct: result.achievement_pct ?? null } }));
    };
    const addEvidence = async (targetItemId: string) => {
        const form = evidenceForm[targetItemId] || { date: new Date().toISOString().slice(0, 10), description: "", status: "Ya" as const };
        if (!form.description.trim()) { setModalMessage("Isi deskripsi data pendukung dulu."); return; }
        const { error } = await supabase.rpc("add_kpi_evidence_entry", { p_target_item_id: targetItemId, p_entry_date: form.date, p_description: form.description.trim(), p_status: form.status, p_note: null });
        if (error) { setModalMessage(error.message); return; }
        setEvidenceForm(prev => ({ ...prev, [targetItemId]: { date: new Date().toISOString().slice(0, 10), description: "", status: "Ya" } }));
        await loadEvidence(targetItemId);
    };
    const deleteEvidence = async (targetItemId: string, entryId: string) => {
        const { error } = await supabase.rpc("delete_kpi_evidence_entry", { p_id: entryId });
        if (error) { setModalMessage(error.message); return; }
        await loadEvidence(targetItemId);
    };
    const load = async () => { const { data: payload, error } = await supabase.rpc("get_kpi_operational_workspace"); if (error)
        setMessage(error.message);
    else
        setData((payload || EMPTY) as Workspace); };
    useEffect(() => { void load(); }, []);
    const stats = useMemo(() => ({ total: data.documents.length, hcga: data.documents.filter(x => !x.employee_submitted_at).length, manager: data.documents.filter(x => x.employee_submitted_at && !x.manager_submitted_at).length, final: data.documents.filter(x => x.employee_submitted_at && x.manager_submitted_at && !x.published_at).length, published: data.documents.filter(x => x.published_at).length }), [data.documents]);
    const run = async (action: () => PromiseLike<{
        error: unknown;
    }>, success: string) => { setBusy(true); const result = await action(); setBusy(false); if (result.error) {
        setMessage((result.error as {
            message?: string;
        }).message || "Proses KPI gagal.");
        return;
    } setMessage(success); setSelected(null); setMode(null); await load(); };
    const closeEditor = () => { setSelected(null); setMode(null); setModalMessage(""); };
    const edit = (row: Document, nextMode: "hcga" | "manager") => { const values: Record<string, DraftValue> = {}, targets: Record<string, TargetDraft> = {}; row.entries.forEach(e => { values[e.parameter_id] = { actual: e.employee_actual?.toString() || "", evidence: e.employee_evidence || "", note: e.manager_note || e.employee_note || "", score: e.manager_score?.toString() || "" }; (e.target_items || []).forEach(item => targets[`${e.parameter_id}:${item.item_key}`] = { actual: item.actual?.toString() || "", evidence: item.evidence || "", note: item.note || "" }); }); setDraft(values); setTargetDraft(targets); setModalMessage(""); setSelected(row); setMode(nextMode);
        row.entries.forEach(e => (e.target_items || []).forEach(item => { if (item.id && EVIDENCE_PILOT_INDICATORS.includes(item.item_name)) void loadEvidence(item.id); })); };
    const saveHcga = async (submit: boolean) => { if (!selected)
        return; if (submit) {
        const incompleteTargets = selected.entries.filter(e => e.input_role === "employee" && (e.target_items || []).length).flatMap(e => e.target_items.filter(item => !targetDraft[`${e.parameter_id}:${item.item_key}`]?.actual));
        const incompleteEntries = selected.entries.filter(e => e.input_role === "employee" && !(e.target_items || []).length && (!draft[e.parameter_id]?.actual || !draft[e.parameter_id]?.evidence));
        if (incompleteTargets.length || incompleteEntries.length) {
            setModalMessage(`Belum dapat dikirim: lengkapi ${incompleteTargets.length + incompleteEntries.length} realisasi${incompleteEntries.length ? " beserta bukti" : ""}. Draft tetap aman.`);
            return;
        }
    } setModalMessage(""); setBusy(true); for (const entry of selected.entries.filter(e => e.input_role === "employee" && (e.target_items || []).length)) {
        const items = entry.target_items.map(item => ({ item_key: item.item_key, actual: targetDraft[`${entry.parameter_id}:${item.item_key}`]?.actual || null, evidence: targetDraft[`${entry.parameter_id}:${item.item_key}`]?.evidence || null, note: targetDraft[`${entry.parameter_id}:${item.item_key}`]?.note || null }));
        const { error } = await supabase.rpc("save_kpi_target_items", { p_review_id: selected.id, p_parameter_id: entry.parameter_id, p_items: items });
        if (error) {
            setBusy(false);
            setModalMessage(error.message);
            return;
        }
    } const entries = selected.entries.filter(e => e.input_role === "employee" && !(e.target_items || []).length).map(e => ({ parameter_id: e.parameter_id, actual: draft[e.parameter_id]?.actual || null, evidence: draft[e.parameter_id]?.evidence || null, note: draft[e.parameter_id]?.note || null })); const { error } = await supabase.rpc("save_kpi_employee_realization", { p_review_id: selected.id, p_entries: entries, p_submit: submit, p_takeover_reason: "Diisi HCGA sebagai sumber resmi realisasi target" }); setBusy(false); if (error) {
        setModalMessage(error.message);
        return;
    } setMessage(submit ? "Realisasi HCGA dikunci dan diteruskan ke atasan." : "Draft realisasi HCGA tersimpan."); closeEditor(); await load(); };
    const saveManager = async (submit: boolean) => {
        if (!selected || busy)
            return;
        const managerEntries = selected.entries.filter(e => e.input_role === "manager");
        if (!managerEntries.length) {
            setModalMessage("Dokumen ini tidak memiliki indikator yang menjadi kewenangan atasan. Hubungi HCGA untuk memeriksa template KPI.");
            return;
        }
        const incomplete = managerEntries.filter(e => !draft[e.parameter_id]?.score);
        if (submit && incomplete.length) {
            setModalMessage(`Belum dapat dikirim: pilih nilai skala 1-5 pada ${incomplete.length} indikator atasan. Draft tetap aman.`);
            return;
        }
        setModalMessage("");
        const scores = managerEntries.map(e => {
            const rawScore = draft[e.parameter_id]?.score || "";
            const numericScore = rawScore === "" ? null : Number(rawScore);
            const typedNote = draft[e.parameter_id]?.note?.trim() || "";
            return {
                parameter_id: e.parameter_id,
                score: numericScore,
                note: typedNote || (numericScore ? RUBRIC[numericScore - 1] : null)
            };
        });
        setBusy(true);
        try {
            const { error } = await supabase.rpc("save_kpi_manager_scores", { p_review_id: selected.id, p_scores: scores, p_submit: submit });
            if (error) {
                setModalMessage(`Gagal ${submit ? "mengirim" : "menyimpan draft"}: ${error.message}`);
                return;
            }
            closeEditor();
            await load();
            setMessage(submit ? `Penilaian ${selected.employee_name} berhasil dikirim. Dashboard KPI periode ${data.active_period?.code || "aktif"} telah diperbarui.` : `Draft nilai ${selected.employee_name} berhasil disimpan.`);
            window.dispatchEvent(new CustomEvent("armada:kpi-updated", { detail: { periodId: data.active_period?.id || null, reviewId: selected.id, submitted: submit } }));
        }
        catch (error) {
            setModalMessage(`Proses KPI gagal: ${error instanceof Error ? error.message : "respons server tidak dikenali"}`);
        }
        finally {
            setBusy(false);
        }
    };
    const applyFinalAction = async () => {
        if (!finalAction || busy)
            return;
        const reason = finalAction.reason.trim();
        if (reason.length < 10) {
            setModalMessage("Alasan wajib diisi minimal 10 karakter agar jejak audit dapat dipertanggungjawabkan.");
            return;
        }
        setBusy(true);
        setModalMessage("");
        const current = finalAction;
        const { error } = await supabase.rpc("manage_final_kpi_review", { p_review_id: current.row.id, p_action: current.action, p_reason: reason });
        setBusy(false);
        if (error) {
            setModalMessage(error.message);
            return;
        }
        const label = current.action === "reopen_hcga" ? "dibuka untuk koreksi HCGA" : current.action === "reassess_manager" ? "dikembalikan untuk penilaian ulang atasan" : "dibatalkan";
        setMessage(`KPI ${current.row.employee_name} ${label}. Nilai sebelumnya tetap tersimpan dalam audit.`);
        setFinalAction(null);
        await load();
        window.dispatchEvent(new CustomEvent("armada:kpi-updated", { detail: { periodId: data.active_period?.id || null, reviewId: current.row.id } }));
    };
    const setValue = (id: string, key: keyof DraftValue, value: string) => setDraft(current => ({ ...current, [id]: { ...current[id], actual: current[id]?.actual || "", evidence: current[id]?.evidence || "", note: current[id]?.note || "", score: current[id]?.score || "", [key]: value } }));
    const setTargetValue = (key: string, field: keyof TargetDraft, value: string) => setTargetDraft(current => ({ ...current, [key]: { actual: current[key]?.actual || "", evidence: current[key]?.evidence || "", note: current[key]?.note || "", [field]: value } }));
    const targetProgress = (entry: Entry) => { const rows = entry.target_items.map(item => { const value = targetDraft[`${entry.parameter_id}:${item.item_key}`]; const target = Number(item.target_value ?? 100); const weight = Number(item.target_weight || entry.weight / Math.max(1, entry.target_items.length)); const actual = value?.actual ?? (item.actual?.toString() || ""); let achievement: number | null = null; if (actual !== "") { const n = Number(actual); achievement = item.direction === "lower_better" ? (n <= target ? 100 : target <= 0 ? Math.max(0, 100 - n * 25) : Math.max(0, Math.min(100, target / n * 100))) : (target <= 0 ? (n <= 0 ? 100 : 120) : Math.min(120, n / target * 100)); } return { weight, achievement }; }); const filled = rows.filter(row => row.achievement !== null).length; const totalWeight = rows.reduce((sum, row) => sum + row.weight, 0); const average = filled ? rows.reduce((sum, row) => sum + (row.achievement || 0) * row.weight, 0) / Math.max(1, totalWeight) : null; return { filled, total: rows.length, average, complete: filled === rows.length, contribution: average === null ? null : average * entry.weight / 100 }; };
    const entryContribution = (entry: Entry) => {
        if ((entry.target_items || []).length)
            return targetProgress(entry).contribution;
        if (entry.input_role === "manager") {
            const raw = draft[entry.parameter_id]?.score || entry.manager_score?.toString() || "";
            return raw === "" ? null : Number(raw) / 5 * Number(entry.weight || 0);
        }
        if (entry.contribution !== null && entry.contribution !== undefined)
            return Number(entry.contribution);
        const raw = entry.input_role === "system" ? entry.system_actual : Number(draft[entry.parameter_id]?.actual || entry.employee_actual);
        if (raw === null || raw === undefined || Number.isNaN(Number(raw)))
            return null;
        const achievement = entry.target > 0 ? Math.min(120, Number(raw) / Number(entry.target) * 100) : Number(raw) <= 0 ? 100 : 0;
        return achievement * Number(entry.weight || 0) / 100;
    };
    const scoreSummary = selected ? (() => {
        const values = selected.entries.map(entryContribution);
        const completed = values.filter(value => value !== null).length;
        const score = values.reduce<number>((sum, value) => sum + (value ?? 0), 0);
        const availableWeight = selected.entries.reduce((sum, entry, index) => sum + (values[index] === null ? 0 : Number(entry.weight || 0)), 0);
        return { score, completed, total: values.length, completion: values.length ? completed / values.length * 100 : 0, projected: availableWeight ? score / availableWeight * 100 : 0 };
    })() : null;
    const publishedDocuments = data.documents.filter(row => !!row.published_at && row.status !== "cancelled");
    const reportBreakdown = (row: Document) => {
        const sum = (role: Entry["input_role"]) => row.entries
            .filter(entry => entry.input_role === role)
            .reduce((total, entry) => total + Number(entry.contribution || 0), 0);
        return { performance: sum("employee"), discipline: sum("system"), behavior: sum("manager") };
    };
    const latestPublished = data.published_periods[0] || null;
    const archiveEmployees = data.published_periods.reduce((total, period) => total + Number(period.employee_count || 0), 0);
    const activeInProgress = data.active_period && !data.published_periods.some(p => p.id === data.active_period!.id) ? data.active_period : null;
    const archivePeriods: { id: string; code: string; start_date: string; end_date: string; employee_count: number; average_score: number | null; inProgress: boolean }[] = activeInProgress
        ? [{ id: activeInProgress.id, code: activeInProgress.code, start_date: activeInProgress.start_date, end_date: activeInProgress.end_date, employee_count: stats.total, average_score: null, inProgress: true }, ...data.published_periods.map(p => ({ ...p, inProgress: false }))]
        : data.published_periods.map(p => ({ ...p, inProgress: false }));
    const progressNote = stats.total === 0 ? { title: "Belum ada dokumen KPI", body: "Dokumen KPI untuk periode ini belum disiapkan." } : stats.hcga > 0 ? { title: "Sedang tahap realisasi HCGA", body: `${stats.hcga} karyawan menunggu realisasi target diisi HCGA.` } : stats.manager > 0 ? { title: "Sedang tahap penilaian atasan", body: `${stats.manager} karyawan menunggu penilaian kompetensi & perilaku dari atasan.` } : stats.final > 0 ? { title: "Siap difinalisasi HCGA", body: `${stats.final} karyawan sudah lengkap dan siap dikunci sebagai laporan final.` } : { title: "Semua dokumen sudah final", body: "Menunggu periode ini dikunci untuk terbit sebagai laporan." };
    return <section className="kpi-ops">
  <header className="kpi-ops-hero"><div><p className="eyebrow">NEW KPI - PERIODE TERKENDALI</p><h2>{data.active_period?.code || "Belum ada periode aktif"}</h2><p>{data.active_period ? `${data.active_period.start_date} s.d. ${data.active_period.end_date} - periode berikutnya terkunci sampai periode ini final` : "HCGA membuka periode paling awal sebelum periode berikutnya dapat digunakan."}</p></div>{data.role === "hcga" && !data.documents.length && data.available_periods[0] && <button className="primary-action" disabled={busy} onClick={() => void run(() => supabase.rpc("open_kpi_operational_period", { p_period_id: data.available_periods[0].id }), "Periode KPI dibuka dan struktur penilai dibekukan.")}>Buka {data.available_periods[0].code}</button>}{data.role === "hcga" && !!data.active_period && !!data.documents.length && stats.published < stats.total && <button className="primary-action" disabled={busy} title="Finalisasi semua dokumen yang sudah lengkap (realisasi + sistem + atasan) sekaligus, lalu kunci periode ini." onClick={() => void lockPeriod(data.active_period!.id, data.active_period!.code)}>Kunci Periode ({stats.published}/{stats.total} siap)</button>}</header>
  {message && <div className="request-feedback">{message}</div>}
  <div className="kpi-ops-steps">{STAGES.map((label, index) => <span key={label}><i>{index + 1}</i><b>{label}</b></span>)}</div>
  <div className="kpi-stage-chart"><div className="kpi-stage-chart-head"><span>Progres dokumen KPI</span><b>{stats.total} total dokumen</b></div><div className="kpi-stage-bar">{stats.total > 0 && <><i className="s-hcga" style={{ width: `${stats.hcga / stats.total * 100}%` }} /><i className="s-manager" style={{ width: `${stats.manager / stats.total * 100}%` }} /><i className="s-final" style={{ width: `${stats.final / stats.total * 100}%` }} /><i className="s-published" style={{ width: `${stats.published / stats.total * 100}%` }} /></>}</div><div className="kpi-stage-legend"><span className="s-hcga"><i />Menunggu HCGA<b>{stats.hcga}</b></span><span className="s-manager"><i />Menunggu atasan<b>{stats.manager}</b></span><span className="s-final"><i />Siap final<b>{stats.final}</b></span><span className="s-published"><i />Terbit<b>{stats.published}</b></span></div></div>
  {!data.documents.length ? <div className="ess-empty">{data.role === "hcga" ? "Buka periode untuk menyiapkan dokumen KPI." : "Belum ada dokumen KPI yang menjadi tanggung jawab Anda."}</div> : <div className="kpi-ops-list">{data.documents.map(row => <article key={row.id}><div className="kpi-ops-person"><b>{row.employee_no} - {row.employee_name}</b><span>{row.position_name_snapshot} - Atasan: {row.manager_name || "belum ditetapkan"}</span></div>{row.status === "cancelled" ? <em className="kpi-stage-cancelled">Dibatalkan</em> : (() => { const step = !row.employee_submitted_at ? 1 : !row.system_pulled_at ? 2 : !row.manager_submitted_at ? 3 : !row.published_at ? 4 : 5; const names = ["HCGA", "Sistem", "Atasan", "Final"]; const dots = [{ n: 1, done: !!row.employee_submitted_at, sub: fmt(row.employee_submitted_at) }, { n: 2, done: !!row.system_pulled_at, sub: fmt(row.system_pulled_at) }, { n: 3, done: !!row.manager_submitted_at, sub: fmt(row.manager_submitted_at) }, { n: 4, done: !!row.published_at, sub: row.published_at ? Number(row.final_score || 0).toFixed(1) : "Belum" }]; const caption = step === 1 ? "Menunggu HCGA" : step === 2 ? "Menunggu sistem" : step === 3 ? "Menunggu atasan" : step === 4 ? "Siap final" : `Terbit · ${Number(row.final_score || 0).toFixed(1)}`; return <div className="kpi-stage-wrap"><div className="kpi-stage-stepper">{dots.map((d, i) => { const tipKey = `${row.id}-${d.n}`; return <div key={d.n} className={`stage-dot ${d.done ? "done" : step === d.n ? "current" : ""} ${i > 0 && dots[i - 1].done ? "line-done" : ""}`}><button type="button" className="stage-circle" onClick={() => setStageTip(cur => cur === tipKey ? null : tipKey)}>{d.done ? "✓" : d.n}</button>{stageTip === tipKey && <div className="stage-tip" role="tooltip">{names[i]}<small>{d.done ? d.sub : step === d.n ? "Menunggu" : "Belum"}</small></div>}</div>; })}</div><small className="kpi-stage-caption">{caption}</small></div>; })()}<div className="kpi-ops-actions"><button className="outline-action" onClick={() => void openDetail(data.active_period!.id, row.employee_id, data.active_period!.code)}>Lihat Detail</button>{data.role === "employee" && !!row.published_at && <button className="outline-action" disabled={pdfBusy === `${data.active_period!.id}:${row.employee_id}`} onClick={() => void downloadMyDetailPdf(data.active_period!.id, row.employee_id, data.active_period!)}>{pdfBusy === `${data.active_period!.id}:${row.employee_id}` ? "Menyiapkan..." : "Unduh PDF Saya"}</button>}{data.role === "hcga" && row.status !== "cancelled" && !row.employee_submitted_at && <button onClick={() => edit(row, "hcga")}>Isi realisasi target</button>}{row.status !== "cancelled" && row.manager_id_snapshot === data.me && !!row.employee_submitted_at && !!row.system_pulled_at && !row.manager_submitted_at && <button onClick={() => edit(row, "manager")}>Nilai bawahan</button>}{row.status !== "cancelled" && row.manager_id_snapshot === data.me && !row.employee_submitted_at && <span className="kpi-action-waiting">Menunggu HCGA</span>}{data.role === "hcga" && row.status !== "cancelled" && !!row.employee_submitted_at && !row.system_pulled_at && <button onClick={() => void run(() => supabase.rpc("pull_kpi_system_values", { p_review_id: row.id }), `Data sistem ${row.employee_name} dibekukan.`)}>Tarik data sistem</button>}{data.role === "hcga" && row.status !== "cancelled" && row.employee_submitted_at && row.system_pulled_at && row.manager_submitted_at && !row.published_at && <button className="primary-action" onClick={() => void run(() => supabase.rpc("finalize_kpi_cycle_review", { p_review_id: row.id }), `KPI ${row.employee_name} diterbitkan dan dikunci.`)}>Finalisasi</button>}{data.role === "hcga" && !!row.published_at && <details className="kpi-final-controls"><summary>Kelola hasil final</summary><button className="neutral" onClick={e => { const panel = (e.currentTarget as HTMLElement).closest("details"); if (panel) panel.open = false; }}>Batal</button><button onClick={() => { setModalMessage(""); setFinalAction({ row, action: "reopen_hcga", reason: "" }); }}>Buka koreksi</button><button onClick={() => { setModalMessage(""); setFinalAction({ row, action: "reassess_manager", reason: "" }); }}>Nilai ulang</button><button className="danger" onClick={() => { setModalMessage(""); setFinalAction({ row, action: "cancel", reason: "" }); }}>Batalkan</button></details>}</div></article>)}</div>}
  {!!archivePeriods.length && <section className="kpi-report-archive">
    <header className="kpi-report-heading"><div><p className="eyebrow">RIWAYAT &amp; LAPORAN KPI</p><h2>Arsip kinerja per bulan</h2><p>Hasil final per periode yang sudah dikunci, disatukan dengan periode yang masih berjalan.</p></div><span className="kpi-report-badge">{archivePeriods.length} periode</span></header>
    <div className="kpi-report-overview"><article><span>Periode terbit</span><strong>{data.published_periods.length}</strong><small>Arsip final</small></article><article><span>Karyawan dinilai</span><strong>{archiveEmployees}</strong><small>Akumulasi dokumen</small></article><article><span>Rata-rata terbaru</span><strong>{Number(latestPublished?.average_score || 0).toFixed(1)}</strong><small>{scoreLabel(Number(latestPublished?.average_score || 0))}</small></article></div>
    <div className="kpi-report-periods">{archivePeriods.map((period, periodIndex) => {
      const periodRows = !period.inProgress && data.active_period?.id === period.id ? publishedDocuments : [];
      const ratingLabel = period.inProgress ? "Berjalan" : scoreLabel(Number(period.average_score || 0));
      const ratingClass = period.inProgress ? "rating-progress" : `rating-${scoreLabel(Number(period.average_score || 0)).toLowerCase().replace(/\s+/g,"-")}`;
      return <details key={period.id} className={`kpi-report-period${period.inProgress ? " in-progress" : ""}`} open={periodIndex === 0}>
        <summary><div><b>{period.code}</b><small>{fmt(period.start_date)} - {fmt(period.end_date)}</small></div><span><b>{period.employee_count}</b><small>Karyawan</small></span><span><b>{period.inProgress ? "—" : Number(period.average_score || 0).toFixed(1)}</b><small>Rata-rata</small></span>
          <div className="kpi-report-rating-group">
            <em className={`kpi-report-rating ${ratingClass}`}>{ratingLabel}</em>
            {(data.role === "hcga" || data.role === "director") && (period.inProgress
              ? <button type="button" className="kpi-report-pdf-icon" disabled aria-label="PDF belum tersedia" onClick={e => { e.preventDefault(); e.stopPropagation(); }}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 3v12m0 0l-4-4m4 4l4-4M4 19h16"/></svg><span className="tip">PDF tersedia setelah periode final</span></button>
              : <button type="button" className="kpi-report-pdf-icon" disabled={pdfBusy === period.id} aria-label="Unduh PDF ringkasan periode" onClick={e => { e.preventDefault(); e.stopPropagation(); void downloadPeriodSummaryPdf(period); }}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 3v12m0 0l-4-4m4 4l4-4M4 19h16"/></svg><span className="tip">{pdfBusy === period.id ? "Menyiapkan PDF..." : "Unduh PDF ringkasan periode"}</span></button>)}
          </div>
        <i aria-hidden="true">⌄</i></summary>
        <div className="kpi-report-detail">
          {period.inProgress ? <div className="kpi-report-progress-note"><b>{progressNote.title}</b><span>{progressNote.body}</span></div> :
          periodRows.length ? <div className="kpi-report-table"><div className="kpi-report-table-head"><span>Karyawan</span><span>Jabatan</span><span>Hasil kerja</span><span>Disiplin</span><span>Perilaku</span><span>Nilai akhir</span><span>Predikat</span></div>{periodRows.map(row => { const breakdown = reportBreakdown(row); return <article key={row.id}><span><b>{row.employee_name}</b><small>{row.employee_no}</small></span><span>{row.position_name_snapshot}</span><span>{breakdown.performance.toFixed(1)}</span><span>{breakdown.discipline.toFixed(1)}</span><span>{breakdown.behavior.toFixed(1)}</span><strong>{Number(row.final_score || 0).toFixed(1)}</strong><em>{row.final_rating || scoreLabel(Number(row.final_score || 0))}</em></article>; })}</div> : <div className="kpi-report-compact-note"><b>Ringkasan periode tersimpan</b><span>{period.employee_count} karyawan dengan rata-rata {Number(period.average_score || 0).toFixed(1)}. Pilih periode ini sebagai periode kerja untuk membuka rincian individual.</span></div>}
        </div>
      </details>;
    })}</div>
  </section>}
  {finalAction && <div className="modal-backdrop"><section className="employee-modal kpi-final-modal"><button type="button" className="modal-close" aria-label="Tutup" onClick={() => { setFinalAction(null); setModalMessage(""); }}>×</button><p className="eyebrow">KONTROL HASIL FINAL</p><h2>{finalAction.action === "reopen_hcga" ? "Buka koreksi HCGA" : finalAction.action === "reassess_manager" ? "Nilai ulang oleh atasan" : "Batalkan penilaian"}</h2><p><b>{finalAction.row.employee_no} - {finalAction.row.employee_name}</b></p><p>{finalAction.action === "reopen_hcga" ? "Nilai lama tetap tersimpan dalam audit. Alur dibuka kembali mulai dari realisasi HCGA." : finalAction.action === "reassess_manager" ? "Realisasi HCGA dan nilai sistem tetap terkunci. Hanya penilaian atasan yang dibuka kembali." : "Dokumen dikeluarkan dari hasil final tanpa menghapus nilai dan bukti historis."}</p>{modalMessage && <div className="request-feedback kpi-modal-feedback" role="alert">{modalMessage}</div>}<label>Alasan perubahan<textarea autoFocus value={finalAction.reason} onChange={event => setFinalAction(current => current ? { ...current, reason: event.target.value } : current)} placeholder="Jelaskan alasan minimal 10 karakter"/></label><div className="modal-actions"><button onClick={() => { setFinalAction(null); setModalMessage(""); }}>Batal</button><button className={finalAction.action === "cancel" ? "danger" : "primary-action"} disabled={busy} onClick={() => void applyFinalAction()}>{busy ? "Memproses..." : "Konfirmasi"}</button></div></section></div>}
  {selected && mode && <div className="modal-backdrop"><section className="employee-modal kpi-ops-modal"><button type="button" className="modal-close" aria-label="Tutup" onClick={closeEditor}>×</button><p className="eyebrow">{mode === "manager" ? "PENILAIAN ATASAN" : "REALISASI RESMI OLEH HCGA"}</p><h2>{selected.employee_name}</h2><p>Matriks ditampilkan utuh. Hanya kolom yang menjadi kewenangan Anda yang dapat diubah; nilai lain tetap terlihat dan terkunci.</p>{modalMessage && <div className="request-feedback kpi-modal-feedback" role="alert">{modalMessage}</div>}<div className="kpi-authority-legend"><span className="employee">HCGA - realisasi target</span><span className="system">Sistem - disiplin dan kehadiran</span><span className="manager">Atasan - kualitas dan perilaku</span></div><div className="kpi-ops-entry-list">{selected.entries.map(e => { const editable = mode === "manager" ? e.input_role === "manager" : e.input_role === "employee"; const hasTargets = (e.target_items || []).length > 0; return <article key={e.parameter_id} className={!editable ? "is-locked" : ""}><div><b>{e.name}</b><small>{e.category} - Bobot {e.weight}% - Target {e.target} {e.unit}</small><em>{e.input_role === "employee" ? "Diisi HCGA" : e.input_role === "system" ? "Otomatis dari sistem" : "Dinilai atasan langsung"}</em></div>
{hasTargets ? (() => { const progress = targetProgress(e); return <details className="kpi-target-items"><summary><span className="kpi-target-summary-copy"><b>{e.target_items.length} target utama</b><small>{progress.filled} sudah diisi · {progress.total - progress.filled} belum diisi</small></span><strong>{progress.average === null ? "Total belum diisi" : `${progress.complete ? "Total" : "Total sementara"} ${progress.average.toFixed(1)}% · Kontribusi ${progress.contribution?.toFixed(1)}/${e.weight}`}</strong><span className="kpi-target-toggle" aria-hidden="true"><span className="when-closed">Buka rincian</span><span className="when-open">Tutup rincian</span><i>⌄</i></span></summary>{e.target_items.map((item, index) => { const key = `${e.parameter_id}:${item.item_key}`; return <div className="kpi-target-item" key={item.item_key}><i>{index + 1}</i><div><b>Target utama {index + 1}: {item.item_name}</b><small>{item.frequency === "monthly" ? "Dinilai bulan ini" : item.frequency === "milestone" ? "Berdasarkan tahapan" : "Progres berlanjut"}</small></div><label>Target (%)<span className="kpi-locked-target" title="Target terkunci. Perubahan hanya melalui KPI Builder."><b>{Number(item.target_value || 100).toLocaleString("id-ID")}</b><i aria-label="Target terkunci">🔒</i></span></label><label>Realisasi (%)<input disabled={!editable} type="number" min="0" max="100" step="0.01" value={targetDraft[key]?.actual || ""} onChange={x => setTargetValue(key, "actual", x.target.value)}/></label><label>Bukti / tautan<input disabled={!editable} value={targetDraft[key]?.evidence || ""} onChange={x => setTargetValue(key, "evidence", x.target.value)} placeholder="Dokumen atau Google Drive"/></label>
{item.id && EVIDENCE_PILOT_INDICATORS.includes(item.item_name) && (() => { const ev = evidence[item.id!] || { loading: false, entries: [], total: 0, yes: 0, achievement_pct: null }; const form = evidenceForm[item.id!] || { date: new Date().toISOString().slice(0, 10), description: "", status: "Ya" as const }; return <details className="kpi-evidence-panel" key={`${item.id}-evidence`}>
    <summary><span className="kpi-target-summary-copy"><b>Data pendukung</b><small>{ev.loading ? "Memuat..." : `${ev.yes}/${ev.total} Ya`}</small></span><strong>{ev.achievement_pct === null ? "Belum ada data" : `${ev.achievement_pct}% otomatis`}</strong><span className="kpi-target-toggle" aria-hidden="true"><span className="when-closed">Buka</span><span className="when-open">Tutup</span><i>⌄</i></span></summary>
    <div className="kpi-evidence-list">{ev.entries.length === 0 && !ev.loading && <p className="kpi-evidence-empty">Belum ada data pendukung dicatat.</p>}
    {ev.entries.map(entry => <div className="kpi-evidence-row" key={entry.id}><span>{fmt(entry.entry_date)}</span><span>{entry.description}</span><span className={`kpi-evidence-status ${entry.status === "Ya" ? "yes" : "no"}`}>{entry.status}</span>{editable && <button type="button" onClick={() => void deleteEvidence(item.id!, entry.id)} aria-label="Hapus data pendukung">×</button>}</div>)}</div>
    {editable && <div className="kpi-evidence-form"><input type="date" value={form.date} onChange={x => setEvidenceForm(prev => ({ ...prev, [item.id!]: { ...form, date: x.target.value } }))}/><input value={form.description} onChange={x => setEvidenceForm(prev => ({ ...prev, [item.id!]: { ...form, description: x.target.value } }))} placeholder="Deskripsi item / transaksi"/><select value={form.status} onChange={x => setEvidenceForm(prev => ({ ...prev, [item.id!]: { ...form, status: x.target.value as "Ya" | "Tidak" } }))}><option value="Ya">Ya</option><option value="Tidak">Tidak</option></select><button type="button" onClick={() => void addEvidence(item.id!)}>+ Tambah</button></div>}
    {ev.achievement_pct !== null && editable && <button type="button" className="kpi-evidence-apply" onClick={() => setTargetValue(key, "actual", String(ev.achievement_pct))}>Pakai {ev.achievement_pct}% sebagai realisasi</button>}
</details>; })()}
</div>; })}<footer className="kpi-target-total"><span>Total target utama</span><b>{progress.average === null ? "Belum diisi" : `${progress.average.toFixed(1)}%`}</b><span>Kontribusi KPI</span><b>{progress.contribution === null ? "—" : `${progress.contribution.toFixed(1)} dari ${e.weight}`}</b></footer></details>; })()
: e.input_role === "manager" ? <><label>Skala 1-5<select disabled={!editable} value={draft[e.parameter_id]?.score || ""} onChange={x => setValue(e.parameter_id, "score", x.target.value)}><option value="">Belum dinilai</option>{RUBRIC.map((text, index) => <option key={text} value={index + 1}>{text}</option>)}</select></label><label>Catatan atasan<input disabled={!editable} value={draft[e.parameter_id]?.note || ""} onChange={x => setValue(e.parameter_id, "note", x.target.value)} placeholder="Alasan dan contoh perilaku"/></label></> : e.input_role === "system" ? <><label>Nilai sistem<input disabled value={e.system_actual ?? "Belum ditarik"}/></label><label>Sumber<input disabled value={e.source || "Sistem"}/></label></> : <><label>Realisasi HCGA<input disabled={!editable} type="number" step="0.01" value={draft[e.parameter_id]?.actual || ""} onChange={x => setValue(e.parameter_id, "actual", x.target.value)}/></label><label>Bukti / tautan<input disabled={!editable} value={draft[e.parameter_id]?.evidence || ""} onChange={x => setValue(e.parameter_id, "evidence", x.target.value)} placeholder="Tautan Google Drive atau dokumen bukti"/></label></>}</article>; })}</div>{mode === "manager" && <div className="kpi-rubric"><b>Petunjuk skala</b>{RUBRIC.map(text => <span key={text}>{text}</span>)}</div>}<div className="modal-actions"><button className="reject-button" onClick={closeEditor}>Batal</button><button disabled={busy} onClick={() => void (mode === "manager" ? saveManager(false) : saveHcga(false))}>Simpan draft</button><button className="primary-action" disabled={busy} onClick={() => void (mode === "manager" ? saveManager(true) : saveHcga(true))}>Kirim</button></div></section></div>}
  {detail && <div className="modal-backdrop"><section className="employee-modal kpi-detail-modal"><button type="button" className="modal-close" aria-label="Tutup" onClick={closeDetail}>×</button><p className="eyebrow">DETAIL KPI · {detail.periodLabel}</p>
  {detail.loading ? <p>Memuat detail...</p> : detail.error ? <div className="request-feedback" role="alert">{detail.error}</div> : detail.doc && <>
    <h2>{detail.doc.employee_no} · {detail.doc.employee_name}</h2>
    <p>{detail.doc.position_name || "-"} · Atasan: {detail.doc.manager_name || "-"}</p>
    <div className="kpi-detail-summary"><span>Status<b>{statusLabel(detail.doc as unknown as Document)}</b></span><span>Skor akhir<b>{detail.doc.final_score !== null ? Number(detail.doc.final_score).toFixed(1) : "-"}</b></span><span>Rating<b>{detail.doc.final_rating || "-"}</b></span><span>Dikunci<b>{fmt(detail.doc.published_at)}</b></span></div>
    <div className="kpi-detail-entries">{detail.doc.entries.map(e => <article key={e.parameter_id} className="kpi-detail-entry">
      <header><b>{e.name}</b><small>{e.category} · Bobot {e.weight}% · Target {e.target} {e.unit}</small></header>
      <div className="kpi-detail-values">
        <span>Realisasi karyawan<b>{e.employee_actual !== null && e.employee_actual !== undefined ? e.employee_actual : "-"}</b></span>
        <span>Data sistem<b>{e.system_actual !== null && e.system_actual !== undefined ? e.system_actual : "-"}</b></span>
        <span>Nilai atasan<b>{e.manager_score !== null && e.manager_score !== undefined ? `${e.manager_score}/5` : "-"}</b></span>
        {(e.hcga_override_actual !== null && e.hcga_override_actual !== undefined) && <span>Koreksi HCGA<b>{e.hcga_override_actual}</b></span>}
        <span>Capaian<b>{e.achievement !== null && e.achievement !== undefined ? `${Number(e.achievement).toFixed(1)}%` : "-"}</b></span>
        <span>Kontribusi<b>{e.contribution !== null && e.contribution !== undefined ? Number(e.contribution).toFixed(1) : "-"}</b></span>
      </div>
      {(e.employee_note || e.manager_note || e.hcga_override_reason) && <div className="kpi-detail-notes">
        {e.employee_note && <p><b>Catatan karyawan:</b> {e.employee_note}</p>}
        {e.manager_note && <p><b>Catatan atasan:</b> {e.manager_note}</p>}
        {e.hcga_override_reason && <p><b>Alasan koreksi HCGA:</b> {e.hcga_override_reason}</p>}
      </div>}
    </article>)}</div>
  </>}
  <div className="modal-actions"><button onClick={closeDetail}>Tutup</button></div>
  </section></div>}
 </section>;
}
