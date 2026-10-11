"use client";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase";

type TrainingCategory = { id: string; code: string; name: string; description: string | null };

type TrainingSessionRow = {
  id: string;
  category_id: string;
  category_name: string;
  topic: string;
  description: string | null;
  target_audience: string | null;
  session_date: string;
  start_time: string | null;
  end_time: string | null;
  location: string | null;
  trainer_name: string | null;
  status: "planned" | "ongoing" | "completed" | "cancelled";
  notes: string | null;
  material_count: number;
  participant_count: number;
  attended_count: number;
  materials: { id: string; file_name: string; file_path: string; file_type: string | null }[];
};

type TrainingMaterial = {
  id: string;
  file_name: string;
  file_path: string;
  file_type: string | null;
  file_size_bytes: number | null;
  is_visible_to_employees: boolean;
  uploaded_at: string;
};

type TrainingParticipant = {
  id: string;
  employee_id: string | null;
  full_name_snapshot: string;
  employee_no_snapshot: string | null;
  division_snapshot: string | null;
  attendance_status: "registered" | "attended" | "absent" | "excused";
  certificate_issued: boolean;
  notes: string | null;
};

type SessionDetail = { session: TrainingSessionRow; materials: TrainingMaterial[]; participants: TrainingParticipant[] };

type EmployeeOption = { id: string; full_name: string; employee_no: string | null; department: string | null };

type EssMaterial = { id: string; file_name: string; file_path: string | null; file_type: string | null; is_locked: boolean; unlock_date: string };
type EssSession = {
  id: string;
  category_id: string;
  category_name: string;
  topic: string;
  description: string | null;
  target_audience: string | null;
  session_date: string;
  start_time: string | null;
  end_time: string | null;
  location: string | null;
  trainer_name: string | null;
  status: string;
  materials: EssMaterial[];
};
type EssHistory = { session_id: string; topic: string; category_name: string; session_date: string; attendance_status: string; certificate_issued: boolean };

const STATUS_LABEL: Record<string, string> = { planned: "Rencana", ongoing: "Berjalan", completed: "Selesai", cancelled: "Dibatalkan" };
const ATTENDANCE_LABEL: Record<string, string> = { registered: "Terdaftar", attended: "Hadir", absent: "Tidak hadir", excused: "Izin" };

function fmtDate(d: string | null) {
  if (!d) return "-";
  return new Date(`${d}T00:00:00`).toLocaleDateString("id-ID", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });
}
function fmtTime(t: string | null) {
  if (!t) return "";
  return t.slice(0, 5);
}
function fmtSize(bytes: number | null) {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function buildMaterialViewerUrl(fileName: string, signedUrl: string) {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".pdf")) return signedUrl;
  if (/\.(ppt|pptx|doc|docx|xls|xlsx)$/.test(lower)) {
    return `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(signedUrl)}`;
  }
  return signedUrl;
}

async function openMaterialInNewTab(
  filePath: string,
  fileName: string,
  setMessage: (msg: string) => void,
) {
  const { data, error } = await supabase.storage.from("training-materials").createSignedUrl(filePath, 3600);
  if (error || !data) { setMessage("Gagal membuka materi. Coba lagi."); return; }
  const viewerUrl = buildMaterialViewerUrl(fileName, data.signedUrl);
  const win = window.open(viewerUrl, "_blank", "noopener,noreferrer");
  if (!win) setMessage("Popup diblokir browser. Izinkan popup untuk membuka materi.");
}

const emptyDraft = {
  id: "" as string | "",
  category_id: "",
  topic: "",
  description: "",
  target_audience: "Semua Karyawan",
  session_date: "",
  start_time: "",
  end_time: "",
  location: "",
  trainer_name: "",
  status: "planned" as TrainingSessionRow["status"],
  notes: "",
};

export default function TrainingModule({ admin, director = false }: { admin: boolean; director?: boolean }) {
  if (admin) return <TrainingAdmin />;
  if (director) return <TrainingAdmin readOnly />;
  return <TrainingEss />;
}

function TrainingAdmin({ readOnly = false }: { readOnly?: boolean }) {
  const [workspace, setWorkspace] = useState<{ categories: TrainingCategory[]; sessions: TrainingSessionRow[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [sessionModal, setSessionModal] = useState(false);
  const [draft, setDraft] = useState(emptyDraft);
  const [saving, setSaving] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detail, setDetail] = useState<SessionDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [employeeOptions, setEmployeeOptions] = useState<EmployeeOption[]>([]);
  const [participantPicker, setParticipantPicker] = useState(false);
  const [pickedEmployees, setPickedEmployees] = useState<string[]>([]);
  const [employeeSearch, setEmployeeSearch] = useState("");

  async function load() {
    setLoading(true);
    const { data, error } = await supabase.rpc("get_training_workspace");
    if (!error) setWorkspace(data as { categories: TrainingCategory[]; sessions: TrainingSessionRow[] });
    setLoading(false);
  }
  useEffect(() => { void load(); }, []);

  async function loadDetail(id: string) {
    setDetailId(id);
    setDetailLoading(true);
    const { data, error } = await supabase.rpc("get_training_session_detail", { p_session_id: id });
    if (!error) setDetail(data as SessionDetail);
    setDetailLoading(false);
  }

  function openCreate() {
    setDraft({ ...emptyDraft, category_id: workspace?.categories[0]?.id || "" });
    setSessionModal(true);
  }
  function openEdit(row: TrainingSessionRow) {
    setDraft({
      id: row.id, category_id: row.category_id, topic: row.topic, description: row.description || "",
      target_audience: row.target_audience || "", session_date: row.session_date, start_time: fmtTime(row.start_time),
      end_time: fmtTime(row.end_time), location: row.location || "", trainer_name: row.trainer_name || "",
      status: row.status, notes: row.notes || "",
    });
    setSessionModal(true);
  }

  async function saveSession() {
    if (!draft.topic.trim() || !draft.session_date || !draft.category_id) { setMessage("Topik, kategori, dan tanggal wajib diisi."); return; }
    setSaving(true);
    const { error } = await supabase.rpc("save_training_session", {
      p_id: draft.id || null,
      p_category_id: draft.category_id,
      p_topic: draft.topic,
      p_description: draft.description || null,
      p_target_audience: draft.target_audience || null,
      p_session_date: draft.session_date,
      p_start_time: draft.start_time || null,
      p_end_time: draft.end_time || null,
      p_location: draft.location || null,
      p_trainer_name: draft.trainer_name || null,
      p_status: draft.status,
      p_notes: draft.notes || null,
    });
    setSaving(false);
    if (error) { setMessage(error.message); return; }
    setSessionModal(false);
    setMessage("Sesi training tersimpan.");
    void load();
  }

  async function deleteSession(id: string) {
    if (!window.confirm("Hapus sesi training ini? Materi terkait juga akan terhapus.")) return;
    const { error } = await supabase.rpc("delete_training_session", { p_id: id });
    if (error) { setMessage(error.message); return; }
    setMessage("Sesi training dihapus.");
    void load();
  }

  async function handleUpload(sessionId: string, file: File) {
    setUploading(true);
    const path = `${sessionId}/${Date.now()}_${file.name.replace(/[^\w.\-]+/g, "_")}`;
    const { error: upErr } = await supabase.storage.from("training-materials").upload(path, file);
    if (upErr) { setMessage(upErr.message); setUploading(false); return; }
    const { error } = await supabase.rpc("record_training_material", {
      p_session_id: sessionId, p_file_name: file.name, p_file_path: path, p_file_type: file.type || null, p_file_size_bytes: file.size,
    });
    setUploading(false);
    if (error) { setMessage(error.message); return; }
    void loadDetail(sessionId);
    void load();
  }

  async function deleteMaterial(material: TrainingMaterial) {
    if (!window.confirm(`Hapus materi "${material.file_name}"?`)) return;
    await supabase.storage.from("training-materials").remove([material.file_path]);
    const { error } = await supabase.rpc("delete_training_material", { p_material_id: material.id });
    if (error) { setMessage(error.message); return; }
    if (detailId) void loadDetail(detailId);
    void load();
  }

  async function toggleVisibility(material: TrainingMaterial) {
    const { error } = await supabase.rpc("toggle_training_material_visibility", { p_material_id: material.id, p_visible: !material.is_visible_to_employees });
    if (error) { setMessage(error.message); return; }
    if (detailId) void loadDetail(detailId);
  }

  async function viewMaterial(material: { file_path: string; file_name: string }) {
    void openMaterialInNewTab(material.file_path, material.file_name, setMessage);
  }

  async function openParticipantPicker() {
    if (!employeeOptions.length) {
      const { data, error } = await supabase.rpc("list_training_employee_options");
      if (!error) setEmployeeOptions((data || []) as EmployeeOption[]);
    }
    setPickedEmployees([]);
    setParticipantPicker(true);
  }
  async function addPicked() {
    if (!detailId || !pickedEmployees.length) { setParticipantPicker(false); return; }
    const { error } = await supabase.rpc("add_training_participants", { p_session_id: detailId, p_employee_ids: pickedEmployees });
    setParticipantPicker(false);
    if (error) { setMessage(error.message); return; }
    void loadDetail(detailId);
    void load();
  }
  async function updateAttendance(participantId: string, status: string) {
    const { error } = await supabase.rpc("update_training_attendance", { p_participant_id: participantId, p_status: status });
    if (error) { setMessage(error.message); return; }
    if (detailId) { void loadDetail(detailId); void load(); }
  }
  async function removeParticipant(participantId: string) {
    if (!window.confirm("Hapus peserta ini dari sesi?")) return;
    const { error } = await supabase.rpc("remove_training_participant", { p_participant_id: participantId });
    if (error) { setMessage(error.message); return; }
    if (detailId) { void loadDetail(detailId); void load(); }
  }

  const filteredSessions = useMemo(() => {
    const rows = workspace?.sessions || [];
    return categoryFilter === "all" ? rows : rows.filter((r) => r.category_id === categoryFilter);
  }, [workspace, categoryFilter]);

  const monthCount = (workspace?.sessions || []).filter((s) => s.session_date.slice(0, 7) === new Date().toISOString().slice(0, 7)).length;
  const ongoingCount = (workspace?.sessions || []).filter((s) => s.status === "ongoing").length;
  const completedCount = (workspace?.sessions || []).filter((s) => s.status === "completed").length;
  const materialTotal = (workspace?.sessions || []).reduce((s, r) => s + r.material_count, 0);

  const filteredEmployeeOptions = employeeOptions.filter((e) =>
    !employeeSearch.trim() ||
    e.full_name.toLowerCase().includes(employeeSearch.toLowerCase()) ||
    (e.employee_no || "").toLowerCase().includes(employeeSearch.toLowerCase()),
  );

  if (loading) return <section className="fleet-module"><p>Memuat modul Pelatihan &amp; Pengembangan…</p></section>;

  return (
    <section className="fleet-module training-module">
      <div className="employee-titlebar">
        <div>
          <p className="eyebrow">PELATIHAN &amp; PENGEMBANGAN</p>
          <h1>Kalender &amp; Materi Training</h1>
          <p>{readOnly ? "Ringkasan seluruh jadwal, materi, dan kehadiran training internal (tampilan Direktur)." : "Kelola jadwal sesi, materi, serta peserta dan kehadiran training internal."}</p>
        </div>
        {!readOnly && <button className="primary-action" onClick={openCreate}>+ Tambah Sesi</button>}
      </div>

      <div className="employee-summary">
        <article><span>Sesi bulan ini</span><strong>{monthCount}</strong><small>Termasuk semua kategori</small></article>
        <article><span>Sedang berjalan</span><strong>{ongoingCount}</strong><small>Status "Berjalan"</small></article>
        <article><span>Selesai</span><strong>{completedCount}</strong><small>Sudah tercatat kehadiran</small></article>
        <article><span>Total materi</span><strong>{materialTotal}</strong><small>File PPT/PDF ter-upload</small></article>
      </div>

      {message && <div className="fleet-message"><span>{message}</span><button type="button" onClick={() => setMessage("")} aria-label="Tutup">×</button></div>}

      <div className="training-category-filter">
        <button type="button" className={categoryFilter === "all" ? "active" : ""} onClick={() => setCategoryFilter("all")}>Semua</button>
        {workspace?.categories.map((c) => (
          <button type="button" key={c.id} className={categoryFilter === c.id ? "active" : ""} onClick={() => setCategoryFilter(c.id)}>{c.name}</button>
        ))}
      </div>

      <div className="employee-table-wrap">
        <table className="employee-table">
          <thead><tr><th>Topik</th><th>Kategori</th><th>Tanggal</th><th>Target</th><th>Trainer</th><th>Status</th><th>Materi</th><th>Peserta</th><th>Aksi</th></tr></thead>
          <tbody>
            {filteredSessions.map((row) => (
              <tr key={row.id}>
                <td>{row.topic}</td>
                <td>{row.category_name}</td>
                <td>{fmtDate(row.session_date)}{row.start_time ? ` · ${fmtTime(row.start_time)}${row.end_time ? `-${fmtTime(row.end_time)}` : ""}` : ""}</td>
                <td>{row.target_audience || "-"}</td>
                <td>{row.trainer_name || "-"}</td>
                <td><em className={`status-pill ${row.status}`}>{STATUS_LABEL[row.status]}</em></td>
                <td>
                  {row.materials.length ? (
                    <div className="training-material-chips">
                      {row.materials.map((m) => (
                        <button type="button" key={m.id} className="training-material-chip" onClick={() => void viewMaterial(m)}>
                          📄 {m.file_name}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <span className="muted">Belum ada</span>
                  )}
                </td>
                <td>{row.attended_count}/{row.participant_count}</td>
                <td>
                  <div className="employee-row-actions">
                    {!readOnly && <button className="table-edit" onClick={() => openEdit(row)}>Edit</button>}
                    <button className="outline-action" onClick={() => void loadDetail(row.id)}>{readOnly ? "Lihat" : "Kelola"}</button>
                  </div>
                </td>
              </tr>
            ))}
            {!filteredSessions.length && <tr><td colSpan={9} className="table-empty">Belum ada sesi training pada kategori ini.</td></tr>}
          </tbody>
        </table>
      </div>

      {sessionModal && (
        <div className="modal-backdrop">
          <form className="employee-modal" onSubmit={(e) => { e.preventDefault(); void saveSession(); }}>
            <button type="button" className="modal-close" onClick={() => setSessionModal(false)}>×</button>
            <p className="eyebrow">{draft.id ? "EDIT SESI" : "SESI BARU"}</p>
            <h2>{draft.id ? "Ubah sesi training" : "Tambah sesi training"}</h2>
            <div className="form-grid">
              <label>Kategori<select required value={draft.category_id} onChange={(e) => setDraft({ ...draft, category_id: e.target.value })}>
                <option value="">Pilih kategori</option>
                {workspace?.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select></label>
              <label>Status<select value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as TrainingSessionRow["status"] })}>
                {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select></label>
              <label className="wide">Topik<input required value={draft.topic} onChange={(e) => setDraft({ ...draft, topic: e.target.value })} placeholder="Contoh: Komunikasi Efektif" /></label>
              <label className="wide">Deskripsi/silabus singkat<textarea rows={2} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></label>
              <label>Tanggal sesi<input required type="date" value={draft.session_date} onChange={(e) => setDraft({ ...draft, session_date: e.target.value })} /></label>
              <label>Target peserta<input value={draft.target_audience} onChange={(e) => setDraft({ ...draft, target_audience: e.target.value })} placeholder="Semua Karyawan" /></label>
              <label>Jam mulai<input type="time" value={draft.start_time} onChange={(e) => setDraft({ ...draft, start_time: e.target.value })} /></label>
              <label>Jam selesai<input type="time" value={draft.end_time} onChange={(e) => setDraft({ ...draft, end_time: e.target.value })} /></label>
              <label>Lokasi<input value={draft.location} onChange={(e) => setDraft({ ...draft, location: e.target.value })} placeholder="Ruang training / link online" /></label>
              <label>Trainer/pemateri<input value={draft.trainer_name} onChange={(e) => setDraft({ ...draft, trainer_name: e.target.value })} /></label>
              <label className="wide">Catatan<textarea rows={2} value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} /></label>
            </div>
            <div className="modal-actions">
              <button type="button" className="reject-button" onClick={() => setSessionModal(false)}>Batal</button>
              <button type="submit" className="approve-button" disabled={saving}>{saving ? "Menyimpan…" : "Simpan"}</button>
            </div>
          </form>
        </div>
      )}

      {detailId && (
        <div className="modal-backdrop">
          <div className="employee-modal training-detail-modal">
            <button type="button" className="modal-close" onClick={() => { setDetailId(null); setDetail(null); }}>×</button>
            {detailLoading || !detail ? <p>Memuat detail sesi…</p> : (
              <>
                <p className="eyebrow">KELOLA SESI</p>
                <h2>{detail.session.topic}</h2>
                <p>{fmtDate(detail.session.session_date)}{detail.session.start_time ? ` · ${fmtTime(detail.session.start_time)}-${fmtTime(detail.session.end_time)}` : ""} · {detail.session.category_name}</p>

                <h3>Materi</h3>
                <div className="training-material-list">
                  {detail.materials.map((m) => (
                    <div className="training-material-row" key={m.id}>
                      <div><b>{m.file_name}</b><small>{fmtSize(m.file_size_bytes)}</small></div>
                      <div className="training-material-actions">
                        <button type="button" className="outline-action" onClick={() => void viewMaterial(m)}>Lihat</button>
                        {readOnly ? (
                          <span className="training-visibility-toggle">{m.is_visible_to_employees ? "Tampil ke karyawan" : "Belum tampil ke karyawan"}</span>
                        ) : (
                          <>
                            <label className="training-visibility-toggle">
                              <input type="checkbox" checked={m.is_visible_to_employees} onChange={() => void toggleVisibility(m)} />
                              Tampil ke karyawan
                            </label>
                            <button type="button" className="reject-button" onClick={() => void deleteMaterial(m)}>Hapus</button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                  {!detail.materials.length && <p className="empty-setting">Belum ada materi diunggah.</p>}
                </div>
                {!readOnly && (
                  <label className="training-upload-field">
                    Unggah materi (PPT/PDF)
                    <input type="file" accept=".pdf,.ppt,.pptx" disabled={uploading} onChange={(e) => { const f = e.target.files?.[0]; if (f && detailId) void handleUpload(detailId, f); e.target.value = ""; }} />
                  </label>
                )}

                <h3>Peserta &amp; Kehadiran</h3>
                <div className="training-material-list">
                  {detail.participants.map((p) => (
                    <div className="training-participant-row" key={p.id}>
                      <div><b>{p.full_name_snapshot}</b><small>{p.employee_no_snapshot || "-"} · {p.division_snapshot || "-"}</small></div>
                      {readOnly ? (
                        <span className={`status-pill ${p.attendance_status}`}>{ATTENDANCE_LABEL[p.attendance_status]}</span>
                      ) : (
                        <>
                          <select value={p.attendance_status} onChange={(e) => void updateAttendance(p.id, e.target.value)}>
                            {Object.entries(ATTENDANCE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                          </select>
                          <button type="button" className="reject-button" onClick={() => void removeParticipant(p.id)}>Hapus</button>
                        </>
                      )}
                    </div>
                  ))}
                  {!detail.participants.length && <p className="empty-setting">Belum ada peserta ditambahkan.</p>}
                </div>
                {!readOnly && <button type="button" className="outline-action" onClick={openParticipantPicker}>+ Tambah peserta</button>}

                <div className="modal-actions">
                  {!readOnly && <button type="button" className="reject-button" onClick={() => void deleteSession(detail.session.id)}>Hapus Sesi</button>}
                  <button type="button" className="approve-button" onClick={() => { setDetailId(null); setDetail(null); }}>Selesai</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {participantPicker && (
        <div className="modal-backdrop">
          <div className="employee-modal">
            <button type="button" className="modal-close" onClick={() => setParticipantPicker(false)}>×</button>
            <p className="eyebrow">TAMBAH PESERTA</p>
            <h2>Pilih karyawan</h2>
            <input className="training-employee-search" placeholder="Cari nama atau NIK…" value={employeeSearch} onChange={(e) => setEmployeeSearch(e.target.value)} />
            <div className="training-employee-picker">
              {filteredEmployeeOptions.map((e) => (
                <label key={e.id}>
                  <input type="checkbox" checked={pickedEmployees.includes(e.id)} onChange={(ev) => setPickedEmployees((cur) => ev.target.checked ? [...cur, e.id] : cur.filter((x) => x !== e.id))} />
                  {e.full_name} <small>{e.employee_no} · {e.department || "-"}</small>
                </label>
              ))}
              {!filteredEmployeeOptions.length && <p className="empty-setting">Tidak ada karyawan cocok.</p>}
            </div>
            <div className="modal-actions">
              <button type="button" className="reject-button" onClick={() => setParticipantPicker(false)}>Batal</button>
              <button type="button" className="approve-button" onClick={() => void addPicked()}>Tambahkan ({pickedEmployees.length})</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function TrainingEss() {
  const [workspace, setWorkspace] = useState<{ categories: TrainingCategory[]; sessions: EssSession[]; history: EssHistory[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [tab, setTab] = useState<"kalender" | "riwayat">("kalender");

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.rpc("get_my_training_workspace");
      if (!error) setWorkspace(data as { categories: TrainingCategory[]; sessions: EssSession[]; history: EssHistory[] });
      setLoading(false);
    })();
  }, []);

  async function openMaterial(m: EssMaterial) {
    if (!m.file_path) { setMessage("Materi ini masih terkunci."); return; }
    void openMaterialInNewTab(m.file_path, m.file_name, setMessage);
  }

  if (loading) return <section className="fleet-module"><p>Memuat Pelatihan &amp; Pengembangan…</p></section>;

  return (
    <section className="fleet-module ovm-module">
      <div className="employee-titlebar">
        <div>
          <p className="eyebrow">PELATIHAN &amp; PENGEMBANGAN</p>
          <h1>Training &amp; Materi</h1>
          <p>Lihat jadwal training dan unduh materi yang tersedia untuk Anda.</p>
        </div>
      </div>

      {message && <div className="fleet-message"><span>{message}</span><button type="button" onClick={() => setMessage("")} aria-label="Tutup">×</button></div>}

      <nav className="icon-tabs" aria-label="Bagian Pelatihan & Pengembangan">
        <button type="button" aria-label="Kalender" className={`icon-tab${tab === "kalender" ? " active" : ""}`} onClick={() => setTab("kalender")}>
          <span className="icon-tab-circle amber" aria-hidden="true">📅</span>
          <span className="icon-tab-tooltip">Kalender · {workspace?.sessions.length || 0}</span>
        </button>
        <button type="button" aria-label="Riwayat Saya" className={`icon-tab${tab === "riwayat" ? " active" : ""}`} onClick={() => setTab("riwayat")}>
          <span className="icon-tab-circle green" aria-hidden="true">🗂️</span>
          <span className="icon-tab-tooltip">Riwayat Saya · {workspace?.history.length || 0}</span>
        </button>
      </nav>

      {tab === "kalender" ? (
        <div className="training-session-list">
          {(workspace?.sessions || []).map((s) => (
            <article className="training-session-card" key={s.id}>
              <header>
                <div><b>{s.topic}</b><span>{s.category_name}</span></div>
                <em className={`status-pill ${s.status}`}>{STATUS_LABEL[s.status]}</em>
              </header>
              <p>{fmtDate(s.session_date)}{s.start_time ? ` · ${fmtTime(s.start_time)}-${fmtTime(s.end_time)}` : ""} {s.location ? `· ${s.location}` : ""}</p>
              {s.description && <p className="training-session-desc">{s.description}</p>}
              <small>Target: {s.target_audience || "Semua Karyawan"} {s.trainer_name ? `· Trainer: ${s.trainer_name}` : ""}</small>
              {!!s.materials.length && (
                <div className="training-material-list">
                  {s.materials.map((m) => (
                    m.is_locked ? (
                      <button type="button" key={m.id} className="training-material-link locked" disabled title={`Terbuka pada ${fmtDate(m.unlock_date)}`}>
                        🔒 {m.file_name} <small>· Terbuka {fmtDate(m.unlock_date)}</small>
                      </button>
                    ) : (
                      <button type="button" key={m.id} className="training-material-link" onClick={() => void openMaterial(m)}>
                        📄 {m.file_name}
                      </button>
                    )
                  ))}
                </div>
              )}
            </article>
          ))}
          {!workspace?.sessions.length && <p className="empty-setting">Belum ada sesi training terjadwal.</p>}
        </div>
      ) : (
        <div className="employee-table-wrap">
          <table className="employee-table">
            <thead><tr><th>Topik</th><th>Kategori</th><th>Tanggal</th><th>Kehadiran</th><th>Sertifikat</th></tr></thead>
            <tbody>
              {(workspace?.history || []).map((h) => (
                <tr key={`${h.session_id}`}>
                  <td>{h.topic}</td>
                  <td>{h.category_name}</td>
                  <td>{fmtDate(h.session_date)}</td>
                  <td><em className={`status-pill ${h.attendance_status}`}>{ATTENDANCE_LABEL[h.attendance_status]}</em></td>
                  <td>{h.certificate_issued ? "Ada" : "-"}</td>
                </tr>
              ))}
              {!workspace?.history.length && <tr><td colSpan={5} className="table-empty">Anda belum tercatat mengikuti training apapun.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
