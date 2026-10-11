"use client";
import { useEffect, useState } from "react";
import { supabase } from "./supabase";

type StatusEntry = { id: string; status: string; status_date: string; note: string | null; created_at: string };
type WorkInstructionRow = {
  id: string;
  instruction_date: string;
  instruction_text: string;
  priority: "penting" | "sedang" | "normal";
  target_date: string | null;
  created_at: string;
  pic_employee_id: string | null;
  pic_name: string | null;
  instructed_by_employee_id: string | null;
  instructed_by_name: string | null;
  history: StatusEntry[];
};
type EmployeeOption = { id: string; full_name: string; employee_no: string | null; department: string | null };

const STATUS_LABEL: Record<string, string> = { pending: "Pending", berjalan: "Berjalan", terkendala: "Terkendala", finalisasi: "Finalisasi", selesai: "Selesai" };
const STATUS_ORDER = ["pending", "berjalan", "terkendala", "finalisasi", "selesai"];
const STATUS_REASONS: Record<string, string[]> = {
  pending: ["Menunggu jadwal / prioritas", "Menunggu data atau dokumen pendukung", "Menunggu arahan lebih lanjut"],
  berjalan: ["Dikerjakan sesuai rencana", "Dikerjakan, menunggu review internal"],
  terkendala: ["Menunggu approval / keputusan Direktur", "Menunggu pihak eksternal / vendor", "Kendala sistem / teknis", "Kendala SDM / beban kerja", "Lainnya (isi catatan manual)"],
  finalisasi: ["Selesai dikerjakan, menunggu pengecekan akhir", "Menunggu tanda tangan / approval dokumen"],
  selesai: ["Selesai sesuai target", "Selesai dengan catatan tambahan"],
};
const PRIORITY_LABEL: Record<string, string> = { penting: "Penting", sedang: "Sedang", normal: "Normal" };

function fmtDate(d: string | null) {
  if (!d) return "-";
  return new Date(`${d}T00:00:00`).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
}
function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function activeEntry(history: StatusEntry[]): StatusEntry {
  return history.length ? history[history.length - 1] : { id: "", status: "pending", status_date: todayIso(), note: null, created_at: "" };
}

const emptyDraft = {
  id: "" as string | "",
  instruction_date: todayIso(),
  instruction_text: "",
  priority: "sedang" as WorkInstructionRow["priority"],
  pic_employee_id: "",
  target_date: "",
  instructed_by_employee_id: "",
};

export default function HcgaWorkInstructionModule({ admin, director = false }: { admin: boolean; director?: boolean }) {
  const readOnly = director || !admin;
  const [rows, setRows] = useState<WorkInstructionRow[]>([]);
  const [employeeOptions, setEmployeeOptions] = useState<EmployeeOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [draft, setDraft] = useState(emptyDraft);
  const [saving, setSaving] = useState(false);
  const [openHistory, setOpenHistory] = useState<Record<string, boolean>>({});
  const [statusEditor, setStatusEditor] = useState<{ row: WorkInstructionRow; status: string; date: string; note: string } | null>(null);
  const [statusSaving, setStatusSaving] = useState(false);

  async function load() {
    setLoading(true);
    const { data, error } = await supabase.rpc("get_hcga_work_workspace");
    if (!error) setRows(((data as { instructions: WorkInstructionRow[] } | null)?.instructions) ?? []);
    setLoading(false);
  }
  useEffect(() => { void load(); }, []);
  useEffect(() => {
    if (readOnly) return;
    supabase.rpc("list_hcga_employee_options").then(({ data, error }) => {
      if (!error) setEmployeeOptions((data || []) as EmployeeOption[]);
    });
  }, [readOnly]);

  function openCreate() {
    setDraft(emptyDraft);
    setModalOpen(true);
  }
  function openEdit(row: WorkInstructionRow) {
    setDraft({
      id: row.id,
      instruction_date: row.instruction_date,
      instruction_text: row.instruction_text,
      priority: row.priority,
      pic_employee_id: row.pic_employee_id || "",
      target_date: row.target_date || "",
      instructed_by_employee_id: row.instructed_by_employee_id || "",
    });
    setModalOpen(true);
  }

  async function saveDraft() {
    if (!draft.instruction_text.trim() || !draft.instruction_date) { setMessage("Instruksi kerja dan tanggal wajib diisi."); return; }
    setSaving(true);
    const { error } = await supabase.rpc("save_hcga_work_instruction", {
      p_id: draft.id || null,
      p_instruction_date: draft.instruction_date,
      p_instruction_text: draft.instruction_text,
      p_priority: draft.priority,
      p_pic_employee_id: draft.pic_employee_id || null,
      p_target_date: draft.target_date || null,
      p_instructed_by_employee_id: draft.instructed_by_employee_id || null,
    });
    setSaving(false);
    if (error) { setMessage(error.message); return; }
    setModalOpen(false);
    setMessage(draft.id ? "Instruksi kerja diperbarui." : "Instruksi kerja baru tersimpan.");
    void load();
  }

  async function deleteRow(id: string) {
    if (!window.confirm("Hapus instruksi kerja ini beserta seluruh riwayat statusnya?")) return;
    const { error } = await supabase.rpc("delete_hcga_work_instruction", { p_id: id });
    if (error) { setMessage(error.message); return; }
    setMessage("Instruksi kerja dihapus.");
    void load();
  }

  function openStatusEditor(row: WorkInstructionRow, status: string, isUpdate = false) {
    setStatusEditor({ row, status, date: todayIso(), note: isUpdate ? "" : (STATUS_REASONS[status]?.[0] || "") });
  }

  async function submitStatusEditor() {
    if (!statusEditor) return;
    setStatusSaving(true);
    const { error } = await supabase.rpc("add_hcga_work_status", {
      p_instruction_id: statusEditor.row.id, p_status: statusEditor.status, p_status_date: statusEditor.date, p_note: statusEditor.note.trim() || null,
    });
    setStatusSaving(false);
    if (error) { setMessage(error.message); return; }
    setStatusEditor(null);
    void load();
  }

  const statusEditorActiveStatus = statusEditor ? activeEntry(statusEditor.row.history).status : "";
  const statusEditorIsUpdate = !!statusEditor && statusEditor.status === statusEditorActiveStatus;
  const berjalanCount = rows.filter((r) => activeEntry(r.history).status === "berjalan").length;
  const terkendalaCount = rows.filter((r) => activeEntry(r.history).status === "terkendala").length;
  const selesaiBulanIni = rows.filter((r) => {
    const a = activeEntry(r.history);
    return a.status === "selesai" && a.status_date.slice(0, 7) === todayIso().slice(0, 7);
  }).length;

  if (loading) return <section className="fleet-module hcga-module"><p>Memuat Dashboard Instruksi Kerja HCGA…</p></section>;

  return (
    <section className="fleet-module hcga-module">
      <div className="employee-titlebar">
        <div>
          <p className="eyebrow">HCGA · INSTRUKSI KERJA</p>
          <h1>Dashboard Instruksi Kerja HCGA</h1>
          <p>{readOnly ? "Ringkasan seluruh instruksi kerja HCGA beserta riwayat status (baca-saja)." : "Kelola instruksi kerja, status, dan catatan proses untuk tim HCGA."}</p>
        </div>
        {!readOnly && <button className="primary-action" onClick={openCreate}>+ Instruksi Baru</button>}
      </div>

      <div className="employee-summary">
        <article><span>Berjalan</span><strong>{berjalanCount}</strong><small>Sedang dikerjakan</small></article>
        <article><span>Terkendala</span><strong>{terkendalaCount}</strong><small>Perlu perhatian</small></article>
        <article><span>Selesai bulan ini</span><strong>{selesaiBulanIni}</strong><small>Status Selesai</small></article>
        <article><span>Total instruksi</span><strong>{rows.length}</strong><small>Semua status</small></article>
      </div>

      {message && <div className="fleet-message"><span>{message}</span><button type="button" onClick={() => setMessage("")} aria-label="Tutup">×</button></div>}

      <div className="employee-table-wrap">
        <table className="employee-table hcga-work-table">
          <thead>
            <tr>
              <th>Tgl. Instruksi</th><th>Instruksi Kerja</th><th>Prioritas</th><th>Status &amp; Catatan</th><th>PIC</th><th>Target</th><th>Pemberi Instruksi</th>
              {!readOnly && <th>Aksi</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const active = activeEntry(row.history);
              const hid = `work-${row.id}`;
              return (
                <tr key={row.id}>
                  <td>{fmtDate(row.instruction_date)}</td>
                  <td><b>{row.instruction_text}</b></td>
                  <td><em className={`status-pill ${row.priority}`}>{PRIORITY_LABEL[row.priority]}</em></td>
                  <td>
                    <div className="hcga-status-row">
                      {readOnly ? (
                        <em className={`status-pill ${active.status}`}>{STATUS_LABEL[active.status]}</em>
                      ) : (
                        <select className={`hcga-status-select hcga-status-${active.status}`} value={active.status} onChange={(e) => openStatusEditor(row, e.target.value)}>
                          {STATUS_ORDER.map((k) => <option key={k} value={k}>{STATUS_LABEL[k]}</option>)}
                        </select>
                      )}
                      <span className="hcga-status-date">{fmtDate(active.status_date)}</span>
                      <span className="hcga-status-note">{active.note || "-"}</span>
                    </div>
                    <div className="hcga-status-actions">
                      {!readOnly && (
                        <button type="button" className="hcga-add-update-btn" onClick={() => openStatusEditor(row, active.status, true)}>
                          + Update
                        </button>
                      )}
                      <button type="button" className="hcga-history-toggle" onClick={() => setOpenHistory((c) => ({ ...c, [hid]: !c[hid] }))}>
                        Riwayat ({row.history.length}) {openHistory[hid] ? "▲" : "▼"}
                      </button>
                    </div>
                    {openHistory[hid] && (
                      <ol className="hcga-timeline">
                        {row.history.slice().reverse().map((h) => (
                          <li key={h.id} className={`hcga-timeline-${h.status}`}>
                            <div className="hcga-timeline-head"><span>{fmtDate(h.status_date)}</span><em className={`status-pill ${h.status}`}>{STATUS_LABEL[h.status]}</em></div>
                            {h.note && <small>{h.note}</small>}
                          </li>
                        ))}
                      </ol>
                    )}
                  </td>
                  <td>{row.pic_name || "-"}</td>
                  <td>{fmtDate(row.target_date)}</td>
                  <td><small>{row.instructed_by_name || "-"}</small></td>
                  {!readOnly && (
                    <td>
                      <div className="employee-row-actions">
                        <button className="table-edit" onClick={() => openEdit(row)}>Edit</button>
                        <button className="reject-button" onClick={() => void deleteRow(row.id)}>Hapus</button>
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
            {!rows.length && <tr><td colSpan={readOnly ? 7 : 8} className="table-empty">Belum ada instruksi kerja tercatat.</td></tr>}
          </tbody>
        </table>
      </div>

      {modalOpen && !readOnly && (
        <div className="modal-backdrop">
          <form className="employee-modal" onSubmit={(e) => { e.preventDefault(); void saveDraft(); }}>
            <button type="button" className="modal-close" onClick={() => setModalOpen(false)}>×</button>
            <p className="eyebrow">{draft.id ? "EDIT INSTRUKSI" : "INSTRUKSI BARU"}</p>
            <h2>{draft.id ? "Ubah instruksi kerja" : "Tambah instruksi kerja"}</h2>
            <div className="form-grid">
              <label>Tanggal instruksi<input required type="date" value={draft.instruction_date} onChange={(e) => setDraft({ ...draft, instruction_date: e.target.value })} /></label>
              <label>Prioritas<select value={draft.priority} onChange={(e) => setDraft({ ...draft, priority: e.target.value as WorkInstructionRow["priority"] })}>
                {Object.entries(PRIORITY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select></label>
              <label className="wide">Instruksi kerja<textarea required rows={2} value={draft.instruction_text} onChange={(e) => setDraft({ ...draft, instruction_text: e.target.value })} placeholder="Contoh: Susun draft SOP lembur baru" /></label>
              <label>PIC<select value={draft.pic_employee_id} onChange={(e) => setDraft({ ...draft, pic_employee_id: e.target.value })}>
                <option value="">Pilih karyawan</option>
                {employeeOptions.map((e) => <option key={e.id} value={e.id}>{e.full_name}{e.department ? ` · ${e.department}` : ""}</option>)}
              </select></label>
              <label>Tanggal target<input type="date" value={draft.target_date} onChange={(e) => setDraft({ ...draft, target_date: e.target.value })} /></label>
              <label>Pemberi instruksi<select value={draft.instructed_by_employee_id} onChange={(e) => setDraft({ ...draft, instructed_by_employee_id: e.target.value })}>
                <option value="">Pilih karyawan</option>
                {employeeOptions.map((e) => <option key={e.id} value={e.id}>{e.full_name}{e.department ? ` · ${e.department}` : ""}</option>)}
              </select></label>
            </div>
            <div className="modal-actions">
              <button type="button" className="reject-button" onClick={() => setModalOpen(false)}>Batal</button>
              <button type="submit" className="approve-button" disabled={saving}>{saving ? "Menyimpan…" : "Simpan"}</button>
            </div>
          </form>
        </div>
      )}

      {statusEditor && (
        <div className="modal-backdrop">
          <form className="employee-modal hcga-status-modal" onSubmit={(e) => { e.preventDefault(); void submitStatusEditor(); }}>
            <button type="button" className="modal-close" onClick={() => setStatusEditor(null)}>×</button>
            <p className="eyebrow">{statusEditorIsUpdate ? "TAMBAH UPDATE PROGRES" : "UBAH STATUS"}</p>
            <h2>{statusEditor.row.instruction_text}</h2>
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
