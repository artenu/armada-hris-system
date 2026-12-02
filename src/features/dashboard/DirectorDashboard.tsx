"use client";
// V17.37 Director dashboard (LegacyHome "Beranda" for Directors): KPI period,
// headcount and KPI average, pending decisions, company attendance with the
// per-category report, HCGA Command Center and recruitment summaries, and the
// interactive KPI recap. Data from narrow Node projections of the V17 functions.
import { useEffect, useState } from "react";
import { standaloneAuthClient } from "../../lib/api/apiClient.ts";
import { AttendanceCategoryReport, type DashboardAttendanceDetail } from "./AttendanceWidgets.tsx";
import { APP_VERSION_LABEL } from "../../lib/version";

type Score = { name: string; target: number | null; actual: number | null; achievement: number | null; contribution: number | null };
type KpiReview = { id: string; employee_no: string; employee_name: string; position: string; department: string; kpi_score: number; discipline_score: number;
  behavior_score: number; total_score: number; status: string; scores: Score[] };
export type DirectorWorkspace = { profile: { full_name: string; position: string; employee_no: string } | null; periods: Array<{ id: string; code: string }>;
  selected_period_id: string | null; headcount: { active: number; inactive: number; direct_reports: number } | null;
  attendance: { present: number; late: number; absent: number; leave: number } | null;
  pending_requests: Array<{ id: string; request_no: string; title: string; submitted_at: string; requester_name: string; requester_position: string }>; kpi_reviews: KpiReview[] };
type CommandSummary = { work: { berjalan: number; terkendala: number; selesai_bulan_ini: number; overdue_terkendala: Array<{ instruction_text: string }> };
  recruitment: { dalam_proses: number; gagal: number; diterima?: number } };

export function DirectorDashboard({ onNavigate, photoUrl, attendanceDetail }: { onNavigate: (screen: string) => void; photoUrl: string | null; attendanceDetail: DashboardAttendanceDetail | null }) {
  const [workspace, setWorkspace] = useState<DirectorWorkspace | null>(null);
  const [period, setPeriod] = useState("");
  const [summary, setSummary] = useState<CommandSummary | null>(null);
  const [message, setMessage] = useState("");
  const [kpiFilter, setKpiFilter] = useState("all");
  const [stageTip, setStageTip] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  useEffect(() => {
    let active = true;
    void standaloneAuthClient.requestOperation<DirectorWorkspace>(`/api/dashboard/director${period ? `?period_id=${encodeURIComponent(period)}` : ""}`)
      .then(data => { if (!active) return; setWorkspace(data); setMessage(""); if (!period && data.selected_period_id) setPeriod(data.selected_period_id); })
      .catch(() => { if (active) setMessage("Dashboard Direktur belum dapat dimuat."); });
    return () => { active = false; };
  }, [period]);
  useEffect(() => { void standaloneAuthClient.requestOperation<CommandSummary>("/api/dashboard/hcga-command-summary").then(setSummary).catch(() => setSummary(null)); }, []);
  const reviews = (workspace?.kpi_reviews || []).filter(row => kpiFilter === "all" || row.department === kpiFilter);
  const departments = Array.from(new Set((workspace?.kpi_reviews || []).map(row => row.department))).sort();
  // Average only final (published/acknowledged) scores: drafts have no score yet and
  // cancelled documents left the period. Counting them as 0 showed 92 / 16 docs = 5.8.
  const scored = reviews.filter(row => (row.status === "published" || row.status === "acknowledged") && row.total_score !== null);
  const average = scored.length ? scored.reduce((sum, row) => sum + Number(row.total_score), 0) / scored.length : 0;
  const stage = (() => { const rows = reviews.filter(row => row.status !== "cancelled");
    return { total: rows.length, hcga: rows.filter(row => row.status === "employee_draft").length, manager: rows.filter(row => row.status === "waiting_manager").length,
      final: rows.filter(row => row.status === "manager_reviewed" || row.status === "hcga_validation").length, published: rows.filter(row => row.status === "published" || row.status === "acknowledged").length }; })();
  const name = workspace?.profile?.full_name || "Direktur";
  const attendance = workspace?.attendance;

  return <section className="director-dashboard ui2">
    <div className="exec-hero theme-director"><div className="exec-hero-photo">{photoUrl ? <img src={photoUrl} alt="Foto profil" /> : name.split(" ").slice(0, 2).map(x => x[0]).join("")}</div>
      <div className="exec-hero-copy"><small>Executive workspace</small><h2>{name}</h2><p>Direktur · {APP_VERSION_LABEL}</p></div>
      <div className="exec-hero-actions"><select aria-label="Periode KPI" value={period} onChange={e => setPeriod(e.target.value)}>{(workspace?.periods || []).map(item => <option key={item.id} value={item.id}>{item.code}</option>)}</select></div></div>
    {message && <div className="request-feedback">{message}</div>}
    <div className="director-stats"><article><span>Karyawan aktif</span><strong>{workspace?.headcount?.active || 0}</strong><small>{workspace?.headcount?.inactive || 0} nonaktif</small></article>
      <article><span>Bawahan langsung</span><strong>{workspace?.headcount?.direct_reports || 0}</strong><small>SPV/pimpinan dalam hierarki</small></article>
      <article><span>Menunggu keputusan</span><strong>{workspace?.pending_requests.length || 0}</strong><small>Cuti, izin, dan layanan</small></article>
      <article><span>Rata-rata KPI</span><strong>{scored.length ? average.toFixed(1) : "—"}</strong><small>{scored.length} dari {stage.total} penilaian terbit</small></article></div>
    <div className="director-grid">
      <section className="panel director-approval"><div className="section-heading compact"><div><p className="eyebrow">PERLU KEPUTUSAN</p><h2>Persetujuan bawahan</h2></div><button onClick={() => onNavigate("requests")}>Lihat semua</button></div>
        {!workspace?.pending_requests.length ? <p className="empty-dashboard-note">Tidak ada pengajuan yang menunggu keputusan.</p> : workspace.pending_requests.slice(0, 5).map(request =>
          <article key={request.id}><div><b>{request.requester_name}</b><span>{request.requester_position} · {request.request_no}</span><small>{request.title} · {new Date(request.submitted_at).toLocaleDateString("id-ID")}</small></div>
            <button onClick={() => onNavigate("requests")}>Periksa →</button></article>)}</section>
      <section className="panel director-attendance"><div className="section-heading compact"><div><p className="eyebrow">PEOPLE HEALTH</p><h2>Kehadiran perusahaan</h2></div><button onClick={() => setReportOpen(true)} disabled={!attendanceDetail}>Lihat laporan</button></div>
        <div className="executive-bars">{([["Hadir", attendance?.present || 0, "green"], ["Terlambat", attendance?.late || 0, "amber"], ["Cuti/Izin", attendance?.leave || 0, "blue"], ["Mangkir", attendance?.absent || 0, "red"]] as const).map(([label, value, tone]) =>
          <article key={label}><span>{label}</span><div><i className={tone} style={{ width: `${Math.max(5, Number(value) / Math.max(1, attendance?.present || 1) * 100)}%` }} /></div><b>{value}</b></article>)}</div></section>
      <section className="panel director-hcga-command"><div className="section-heading compact"><div><p className="eyebrow">HCGA COMMAND CENTER</p><h2>Instruksi kerja</h2></div><button onClick={() => onNavigate("hcga")}>Lihat semua</button></div>
        <div className="exec-grid"><article><span>Instruksi berjalan</span><b>{summary?.work.berjalan ?? 0}</b></article>
          <article className={summary && summary.work.terkendala > 0 ? "warn" : ""}><span>Instruksi terkendala</span><b>{summary?.work.terkendala ?? 0}</b></article>
          <article><span>Selesai bulan ini</span><b>{summary?.work.selesai_bulan_ini ?? 0}</b></article></div>
        {!!summary?.work.overdue_terkendala.length && <div className="exec-alert"><b>Perlu perhatian:</b> {summary.work.overdue_terkendala.length} instruksi berstatus Terkendala sudah lewat tanggal target — {summary.work.overdue_terkendala.slice(0, 2).map(i => i.instruction_text).join(", ")}{summary.work.overdue_terkendala.length > 2 ? ", dll." : "."}</div>}
        {!summary && <p className="empty-dashboard-note">Ringkasan belum dapat dimuat.</p>}</section>
      <section className="panel director-hcga-command"><div className="section-heading compact"><div><p className="eyebrow">REKRUTMEN</p><h2>Pipeline kandidat</h2></div><button onClick={() => onNavigate("recruitment")}>Lihat semua</button></div>
        <div className="exec-grid"><article><span>Kandidat proses</span><b>{summary?.recruitment.dalam_proses ?? 0}</b></article>
          <article className={summary && summary.recruitment.gagal > 0 ? "warn" : ""}><span>Kandidat gagal</span><b>{summary?.recruitment.gagal ?? 0}</b></article></div>
        {!summary && <p className="empty-dashboard-note">Ringkasan belum dapat dimuat.</p>}</section>
    </div>
    <section className="panel director-kpi"><div className="section-heading"><div><p className="eyebrow">KPI INTERAKTIF</p><h2>Rekap kinerja pimpinan & tim</h2><p>Nilai atasan langsung tampil segera; hasil final tetap diterbitkan oleh HCGA.</p></div>
      <div className="director-kpi-controls"><select aria-label="Departemen" value={kpiFilter} onChange={e => setKpiFilter(e.target.value)}><option value="all">Semua departemen</option>{departments.map(item => <option key={item}>{item}</option>)}</select>
        <button onClick={() => onNavigate("kpi")}>Buka Penilaian</button></div></div>
      {stage.total > 0 && <div className="kpi-stage-chart"><div className="kpi-stage-chart-head"><span>Progres dokumen KPI</span><b>{stage.total} total dokumen</b></div>
        <div className="kpi-stage-bar"><i className="s-hcga" style={{ width: `${stage.hcga / stage.total * 100}%` }} /><i className="s-manager" style={{ width: `${stage.manager / stage.total * 100}%` }} /><i className="s-final" style={{ width: `${stage.final / stage.total * 100}%` }} /><i className="s-published" style={{ width: `${stage.published / stage.total * 100}%` }} /></div>
        <div className="kpi-stage-legend"><span className="s-hcga"><i />Menunggu HCGA<b>{stage.hcga}</b></span><span className="s-manager"><i />Menunggu atasan<b>{stage.manager}</b></span><span className="s-final"><i />Siap final<b>{stage.final}</b></span><span className="s-published"><i />Terbit<b>{stage.published}</b></span></div></div>}
      <div className="director-kpi-table"><div className="director-kpi-head"><span>Karyawan</span><span>Bagian</span><span>Kinerja</span><span>Disiplin</span><span>Perilaku</span><span>Total</span><span>Status</span></div>
        {reviews.length === 0 ? <div className="empty-dashboard-note">Belum ada aktivitas KPI pada periode ini.</div> : reviews.map(review => {
          const passedManager = review.status !== "employee_draft", passedFinal = ["manager_reviewed", "hcga_validation", "published", "acknowledged"].includes(review.status), passedPublished = ["published", "acknowledged"].includes(review.status);
          const step = !passedManager ? 1 : !passedFinal ? 2 : !passedPublished ? 3 : 4;
          const names = ["HCGA", "Atasan", "Final"];
          const dots = [{ n: 1, done: passedManager, sub: "Realisasi terisi" }, { n: 2, done: passedFinal, sub: "Dinilai atasan" }, { n: 3, done: passedPublished, sub: passedPublished ? Number(review.total_score || 0).toFixed(1) : "Menunggu HCGA" }];
          const caption = step === 1 ? "Menunggu HCGA" : step === 2 ? "Menunggu atasan" : step === 3 ? "Siap final" : `Terbit · ${Number(review.total_score || 0).toFixed(1)}`;
          return <details key={review.id}><summary><span><b>{review.employee_name}</b><small>{review.employee_no} · {review.position}</small></span><span>{review.department}</span>
            <span>{Number(review.kpi_score || 0).toFixed(1)}</span><span>{Number(review.discipline_score || 0).toFixed(1)}</span><span>{Number(review.behavior_score || 0).toFixed(1)}</span><strong>{Number(review.total_score || 0).toFixed(1)}</strong>
            {review.status === "cancelled" ? <em className="kpi-stage-cancelled">Dibatalkan</em> : <div className="kpi-stage-wrap" onClick={e => { e.preventDefault(); e.stopPropagation(); }}><div className="kpi-stage-stepper">{dots.map((d, i) => {
              const tipKey = `${review.id}-${d.n}`;
              return <div key={d.n} className={`stage-dot ${d.done ? "done" : step === d.n ? "current" : ""} ${i > 0 && dots[i - 1].done ? "line-done" : ""}`}>
                <button type="button" className="stage-circle" onClick={e => { e.preventDefault(); e.stopPropagation(); setStageTip(cur => cur === tipKey ? null : tipKey); }}>{d.done ? "✓" : d.n}</button>
                {stageTip === tipKey && <div className="stage-tip" role="tooltip">{names[i]}<small>{d.done ? d.sub : step === d.n ? "Menunggu" : "Belum"}</small></div>}</div>; })}</div>
              <small className="kpi-stage-caption">{caption}</small></div>}</summary>
            <div className="director-score-detail">{(review.scores || []).map((score, index) => <article key={`${review.id}-${index}`}><div><b>{score.name}</b><small>Target {score.target} · Realisasi {score.actual ?? "Belum diisi"}</small></div>
              <span>Capaian {Number(score.achievement || 0).toFixed(1)}%</span><strong>Nilai {Number(score.contribution || 0).toFixed(1)}</strong></article>)}</div></details>;
        })}</div></section>
    {reportOpen && attendanceDetail && <AttendanceCategoryReport detail={attendanceDetail} initialCategory="late" onClose={() => setReportOpen(false)} />}
  </section>;
}
