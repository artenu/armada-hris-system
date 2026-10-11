"use client";
// V17.37 "Penugasan" (LegacyHome activeTab "Penugasan"). V17 rendered an
// employee "Dashboard Penugasan" in the employee portal and a "Monitor
// Penugasan Karyawan" in the admin portal; the standalone shell has no portal
// switch, so users who qualify for both get the same two views as tabs.
import { useEffect, useState, type FormEvent } from "react";
import { tasksApi, type EmployeeTaskRow, type ReportingLineRow } from "../../lib/api/tasks.ts";

const api = tasksApi();

export function TaskModule({ myEmployeeId, adminView, employeeView, canCreateAsAdmin, canSetManager }: {
  myEmployeeId: string | null; adminView: boolean; employeeView: boolean; canCreateAsAdmin: boolean; canSetManager: boolean;
}) {
  // V17 isEmployeePortal: Directors always admin; HCGA defaults to admin and may switch.
  const [mode, setMode] = useState<"employee" | "admin">(adminView ? "admin" : "employee");
  const isEmployeePortal = mode === "employee";
  const [reportingLines, setReportingLines] = useState<ReportingLineRow[]>([]);
  const [tasks, setTasks] = useState<EmployeeTaskRow[]>([]);
  const [taskMessage, setTaskMessage] = useState("");
  const [taskModal, setTaskModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [taskDraft, setTaskDraft] = useState({ assignee_id: "", title: "", description: "", priority: "normal", due_at: "" });
  const [taskProgress, setTaskProgress] = useState<Record<string, number>>({});
  const [taskNotes, setTaskNotes] = useState<Record<string, string>>({});

  async function loadTaskWorkspace() {
    const { data, error } = await api.workspace();
    setReportingLines(error ? [] : (data?.reporting_lines ?? []).filter(row => row.status === "active"));
    setTasks(error ? [] : (data?.tasks ?? []));
    if (error) setTaskMessage(`Inbox tugas belum dapat dimuat: ${error.message}`);
  }
  useEffect(() => { void loadTaskWorkspace(); }, []);
  async function createTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSubmitting(true); setTaskMessage("Membuat tugas...");
    const { error } = await api.create({ assignee_id: taskDraft.assignee_id, title: taskDraft.title, description: taskDraft.description,
      priority: taskDraft.priority, due_at: taskDraft.due_at ? new Date(taskDraft.due_at).toISOString() : null });
    setTaskMessage(error ? `Tugas belum dibuat: ${error.message}` : "Tugas berhasil dibuat.");
    if (!error) { setTaskModal(false); setTaskDraft({ assignee_id: "", title: "", description: "", priority: "normal", due_at: "" }); await loadTaskWorkspace(); }
    setSubmitting(false);
  }
  async function updateTask(taskId: string, status: "read" | "in_progress" | "review" | "blocked") {
    const { error } = await api.progress({ p_task_id: taskId, status, progress: taskProgress[taskId] ?? (status === "read" ? 0 : 10), note: taskNotes[taskId]?.trim() || null });
    setTaskMessage(error ? `Progres belum tersimpan: ${error.message}` : "Progres tugas berhasil diperbarui."); if (!error) await loadTaskWorkspace();
  }
  async function reviewTask(taskId: string, accept: boolean) {
    const { error } = await api.review({ p_task_id: taskId, accept, note: taskNotes[taskId]?.trim() || null });
    setTaskMessage(error ? `Review belum tersimpan: ${error.message}` : accept ? "Tugas diselesaikan." : "Tugas dikembalikan untuk revisi."); if (!error) await loadTaskWorkspace();
  }
  async function approveCrossTask(taskId: string, approve: boolean) {
    const { error } = await api.crossApproval({ p_task_id: taskId, approve, note: taskNotes[taskId]?.trim() || null });
    setTaskMessage(error ? `Persetujuan belum tersimpan: ${error.message}` : "Keputusan tugas lintas divisi tersimpan."); if (!error) await loadTaskWorkspace();
  }
  async function setManager(employeeId: string, managerId: string) {
    const { error } = await api.setManager({ p_employee_id: employeeId, manager_id: managerId || null });
    setTaskMessage(error ? `Atasan belum tersimpan: ${error.message}` : "Atasan langsung berhasil diperbarui."); if (!error) await loadTaskWorkspace();
  }
  const myTeam = reportingLines.filter(row => row.manager_id === myEmployeeId);
  const receivedTasks = tasks.filter(task => task.assignee_id === myEmployeeId);
  const assignedTasks = tasks.filter(task => task.assigner_id === myEmployeeId);
  const approvalTasks = tasks.filter(task => task.recipient_manager_id === myEmployeeId && task.status === "pending_approval");
  const visible = isEmployeePortal ? receivedTasks : tasks;
  const canCreate = isEmployeePortal ? myTeam.length > 0 : canCreateAsAdmin && Boolean(myEmployeeId);

  return <section className="task-page">
    <div className="employee-titlebar"><div><p className="eyebrow">PENUGASAN TERINTEGRASI</p><h1>{isEmployeePortal ? "Dashboard Penugasan" : "Monitor Penugasan Karyawan"}</h1>
      <p>{isEmployeePortal ? "Terima tugas, perbarui progres, dan periksa pekerjaan tim Anda." : "Pantau seluruh tugas dan kelola struktur atasan langsung."}</p></div>
      {canCreate && <button className="primary-action" onClick={() => setTaskModal(true)}>+ Buat Tugas</button>}</div>
    {adminView && employeeView && <div className="segmented" role="tablist" aria-label="Tampilan penugasan">
      <button type="button" role="tab" aria-selected={isEmployeePortal} className={isEmployeePortal ? "active" : ""} onClick={() => setMode("employee")}>Dashboard Penugasan</button>
      <button type="button" role="tab" aria-selected={!isEmployeePortal} className={!isEmployeePortal ? "active" : ""} onClick={() => setMode("admin")}>Monitor Penugasan</button></div>}
    {taskMessage && <div className="request-feedback">{taskMessage}</div>}
    <div className="task-summary"><article><span>Tugas diterima</span><strong>{visible.length}</strong></article>
      <article><span>Sedang berjalan</span><strong>{visible.filter(t => ["assigned", "read", "in_progress", "revision", "blocked"].includes(t.status)).length}</strong></article>
      <article><span>Menunggu review</span><strong>{(isEmployeePortal ? [...receivedTasks, ...assignedTasks] : tasks).filter(t => t.status === "review").length}</strong></article>
      <article><span>Terlambat</span><strong>{visible.filter(t => t.overdue).length}</strong></article></div>
    {!isEmployeePortal && canSetManager && <div className="manager-panel"><div className="account-head"><b>Struktur Atasan Langsung</b><span>{reportingLines.filter(row => !row.manager_id).length} karyawan belum memiliki atasan</span></div>
      {reportingLines.map(row => <article key={row.employee_id}><div><b>{row.employee_no} · {row.full_name}</b><small>{row.position} · {row.department}</small></div>
        <select aria-label={`Atasan ${row.full_name}`} value={row.manager_id || ""} onChange={event => void setManager(row.employee_id, event.target.value)}><option value="">Pimpinan tertinggi / belum ditentukan</option>
          {reportingLines.filter(manager => manager.employee_id !== row.employee_id).map(manager => <option key={manager.employee_id} value={manager.employee_id}>{manager.employee_no} · {manager.full_name}</option>)}</select></article>)}</div>}
    {isEmployeePortal && approvalTasks.length > 0 && <div className="task-section"><h2>Persetujuan Tugas Lintas Divisi</h2>
      {approvalTasks.map(task => <article className="task-card" key={task.id}><div><b>{task.title}</b><span>Dari {task.assigner_name} untuk {task.assignee_name}</span></div>
        <div className="task-actions"><button className="approve-button" onClick={() => void approveCrossTask(task.id, true)}>Setujui</button><button className="reject-button" onClick={() => void approveCrossTask(task.id, false)}>Tolak</button></div></article>)}</div>}
    <div className="task-section"><h2>{isEmployeePortal ? "Tugas Saya" : "Seluruh Progres Tugas"}</h2>
      {visible.length === 0 ? <div className="empty-state"><b>Belum ada tugas</b><span>Tugas baru akan tampil di sini.</span></div> : visible.map(task =>
        <article className={`task-card ${task.overdue ? "overdue" : ""}`} key={task.id}><div className="task-card-main"><div className="task-meta"><b>{task.task_no}</b><em className={`request-status ${task.status}`}>{task.status.replaceAll("_", " ")}</em>{task.cross_division && <em className="cross-badge">Lintas divisi</em>}</div>
          <h3>{task.title}</h3><p>{task.description || "Tanpa deskripsi"}</p><small>{task.assigner_name} → {task.assignee_name} · Tenggat {task.due_at ? new Date(task.due_at).toLocaleString("id-ID") : "tidak ditentukan"}</small>
          <div className="task-progress"><span><i style={{ width: `${task.progress}%` }} /></span><b>{task.progress}%</b></div></div>
          {isEmployeePortal && task.assignee_id === myEmployeeId && !["completed", "cancelled", "pending_approval", "review"].includes(task.status) && <div className="task-controls">
            <input type="range" min="0" max="100" aria-label="Progres" value={taskProgress[task.id] ?? task.progress} onChange={event => setTaskProgress(current => ({ ...current, [task.id]: Number(event.target.value) }))} />
            <textarea rows={2} value={taskNotes[task.id] || ""} onChange={event => setTaskNotes(current => ({ ...current, [task.id]: event.target.value }))} placeholder="Catatan hasil atau kendala" />
            <div className="task-actions">{task.status === "assigned" && <button className="outline-action" onClick={() => void updateTask(task.id, "read")}>Sudah Dibaca</button>}
              <button className="outline-action" onClick={() => void updateTask(task.id, "in_progress")}>Simpan Progres</button><button className="reject-button" onClick={() => void updateTask(task.id, "blocked")}>Laporkan Kendala</button>
              <button className="approve-button" onClick={() => void updateTask(task.id, "review")}>Kirim Hasil</button></div></div>}
          {isEmployeePortal && task.assigner_id === myEmployeeId && task.status === "review" && <div className="task-controls">
            <textarea rows={2} value={taskNotes[task.id] || ""} onChange={event => setTaskNotes(current => ({ ...current, [task.id]: event.target.value }))} placeholder="Catatan review" />
            <div className="task-actions"><button className="approve-button" onClick={() => void reviewTask(task.id, true)}>Terima & Selesai</button><button className="reject-button" onClick={() => void reviewTask(task.id, false)}>Minta Revisi</button></div></div>}
        </article>)}</div>
    {isEmployeePortal && assignedTasks.length > 0 && <div className="task-section"><h2>Tugas yang Saya Berikan</h2>
      {assignedTasks.map(task => <article className="task-card compact" key={task.id}><div><b>{task.title}</b><span>{task.assignee_name} · {task.progress}% · {task.status.replaceAll("_", " ")}</span></div></article>)}</div>}
    {taskModal && <div className="modal-backdrop" onMouseDown={() => setTaskModal(false)}><form className="employee-modal" onSubmit={createTask} onMouseDown={event => event.stopPropagation()} role="dialog" aria-modal="true" aria-label="Berikan Penugasan">
      <div className="modal-heading"><div><p className="eyebrow">TUGAS BARU</p><h2>Berikan Penugasan</h2></div><button type="button" onClick={() => setTaskModal(false)} aria-label="Tutup">×</button></div>
      <label>Penerima tugas<select required value={taskDraft.assignee_id} onChange={event => setTaskDraft({ ...taskDraft, assignee_id: event.target.value })}><option value="">Pilih karyawan</option>
        {reportingLines.filter(row => row.employee_id !== myEmployeeId).map(row => <option key={row.employee_id} value={row.employee_id}>{row.employee_no} · {row.full_name}{row.manager_id === myEmployeeId ? " · Anak buah" : " · Lintas divisi"}</option>)}</select></label>
      <label>Judul tugas<input required maxLength={300} value={taskDraft.title} onChange={event => setTaskDraft({ ...taskDraft, title: event.target.value })} /></label>
      <label>Instruksi<textarea required rows={4} maxLength={5000} value={taskDraft.description} onChange={event => setTaskDraft({ ...taskDraft, description: event.target.value })} /></label>
      <div className="form-grid"><label>Prioritas<select value={taskDraft.priority} onChange={event => setTaskDraft({ ...taskDraft, priority: event.target.value })}><option value="low">Rendah</option><option value="normal">Normal</option><option value="high">Tinggi</option><option value="urgent">Mendesak</option></select></label>
        <label>Tenggat<input type="datetime-local" value={taskDraft.due_at} onChange={event => setTaskDraft({ ...taskDraft, due_at: event.target.value })} /></label></div>
      <small>Penugasan di luar anak buah langsung akan menunggu persetujuan atasan penerima.</small>
      <div className="modal-actions"><button type="button" className="reject-button" onClick={() => setTaskModal(false)}>Batal</button><button className="approve-button" disabled={submitting}>{submitting ? "Menyimpan..." : "Berikan Tugas"}</button></div>
    </form></div>}
  </section>;
}
