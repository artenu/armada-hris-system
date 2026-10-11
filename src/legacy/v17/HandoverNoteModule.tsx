"use client";
import { Fragment, useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase";
import { buildHandoverNotePdf, HandoverNotePdfData } from "../../lib/documents/handoverNotePdf";

type EmployeeOption = { id: string; employee_no: string | null; full_name: string; position?: string | null };
type NoteItemRow = { id: string; item_name: string; quantity: number; unit: string; document_owner_name: string | null; note: string | null };
type NoteRow = {
  id: string;
  note_number: string | null;
  kind: "barang" | "dokumen";
  status: "draft" | "final" | "dibatalkan";
  note_date: string;
  sender_employee_id?: string | null;
  sender_name?: string | null;
  sender_employee_no?: string | null;
  receiver1_employee_id: string | null;
  receiver1_employee_name: string | null;
  receiver1_name: string | null;
  receiver1_role_or_org: string | null;
  receiver2_employee_id: string | null;
  receiver2_employee_name: string | null;
  receiver2_name: string | null;
  receiver2_role_or_org: string | null;
  finalized_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  created_at: string;
  items: NoteItemRow[];
};

const KIND_LABEL: Record<string, string> = { barang: "Barang", dokumen: "Dokumen" };
const STATUS_LABEL: Record<string, string> = { draft: "Draft", final: "Final", dibatalkan: "Dibatalkan" };

function fmtDate(d: string | null) {
  if (!d) return "-";
  return new Date(`${d}T00:00:00`).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
}
function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function receiverLabel(employeeName: string | null, manualName: string | null, roleOrOrg: string | null): string {
  if (employeeName) return employeeName;
  if (manualName) return `${manualName}${roleOrOrg ? ` · ${roleOrOrg}` : ""}`;
  return "-";
}

type ReceiverDraft = { mode: "karyawan" | "manual"; employee_id: string; name: string; role_or_org: string };
const emptyReceiver = (): ReceiverDraft => ({ mode: "karyawan", employee_id: "", name: "", role_or_org: "" });
type ItemDraft = { item_name: string; quantity: string; unit: string; document_owner_name: string; note: string };
const emptyItem = (): ItemDraft => ({ item_name: "", quantity: "1", unit: "", document_owner_name: "", note: "" });
type NoteDraft = {
  id: string;
  kind: "barang" | "dokumen";
  note_date: string;
  receiver1: ReceiverDraft;
  receiver2: ReceiverDraft;
  receiver2Skip: boolean;
  items: ItemDraft[];
};
const emptyDraft = (): NoteDraft => ({
  id: "",
  kind: "barang",
  note_date: todayIso(),
  receiver1: emptyReceiver(),
  receiver2: emptyReceiver(),
  receiver2Skip: false,
  items: [emptyItem()],
});

// Komponen dual-mode (mengikuti pola EmployeeInventoryModule): tanpa prop = ESS milik sendiri
// (semua karyawan bisa buat/kelola tanda terima miliknya), admin/director = dashboard HCGA
// Command Center yang melihat SEMUA tanda terima lintas karyawan.
export default function HandoverNoteModule({ admin = false, director = false }: { admin?: boolean; director?: boolean }) {
  const isHcgaView = admin || director;
  const [rows, setRows] = useState<NoteRow[]>([]);
  const [employeeOptions, setEmployeeOptions] = useState<EmployeeOption[]>([]);
  const [meName, setMeName] = useState("");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [draft, setDraft] = useState<NoteDraft>(emptyDraft());
  const [saving, setSaving] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<NoteRow | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelSaving, setCancelSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [openItems, setOpenItems] = useState<Record<string, boolean>>({});

  async function load() {
    setLoading(true);
    if (isHcgaView) {
      const { data, error } = await supabase.rpc("get_hcga_handover_notes_workspace");
      if (!error) setRows(((data as { notes: NoteRow[] } | null)?.notes) ?? []);
    } else {
      const { data, error } = await supabase.rpc("get_my_handover_notes_workspace");
      if (!error) {
        const payload = data as { me?: { full_name: string } | null; employees: EmployeeOption[]; notes: NoteRow[] } | null;
        setRows(payload?.notes ?? []);
        setEmployeeOptions(payload?.employees ?? []);
        setMeName(payload?.me?.full_name || "");
      }
    }
    setLoading(false);
  }
  useEffect(() => { void load(); }, [isHcgaView]);

  function openCreate() {
    setDraft(emptyDraft());
    setModalOpen(true);
  }
  function openEdit(row: NoteRow) {
    setDraft({
      id: row.id,
      kind: row.kind,
      note_date: row.note_date,
      receiver1: row.receiver1_employee_id
        ? { mode: "karyawan", employee_id: row.receiver1_employee_id, name: "", role_or_org: "" }
        : { mode: "manual", employee_id: "", name: row.receiver1_name || "", role_or_org: row.receiver1_role_or_org || "" },
      receiver2: row.receiver2_employee_id
        ? { mode: "karyawan", employee_id: row.receiver2_employee_id, name: "", role_or_org: "" }
        : { mode: "manual", employee_id: "", name: row.receiver2_name || "", role_or_org: row.receiver2_role_or_org || "" },
      receiver2Skip: !row.receiver2_employee_id && !row.receiver2_name,
      items: row.items.length
        ? row.items.map((i) => ({ item_name: i.item_name, quantity: String(i.quantity), unit: i.unit, document_owner_name: i.document_owner_name || "", note: i.note || "" }))
        : [emptyItem()],
    });
    setModalOpen(true);
  }

  function updateItem(idx: number, patch: Partial<ItemDraft>) {
    setDraft((d) => ({ ...d, items: d.items.map((it, i) => (i === idx ? { ...it, ...patch } : it)) }));
  }
  function addItemRow() {
    setDraft((d) => ({ ...d, items: [...d.items, emptyItem()] }));
  }
  function removeItemRow(idx: number) {
    setDraft((d) => ({ ...d, items: d.items.length > 1 ? d.items.filter((_, i) => i !== idx) : d.items }));
  }

  function buildItemsPayload() {
    return draft.items
      .filter((it) => it.item_name.trim())
      .map((it) => ({
        item_name: it.item_name.trim(),
        quantity: Number(it.quantity) || 0,
        unit: it.unit.trim(),
        document_owner_name: draft.kind === "dokumen" ? it.document_owner_name.trim() || null : null,
        note: it.note.trim() || null,
      }));
  }

  async function saveDraft(): Promise<string | null> {
    const items = buildItemsPayload();
    if (!items.length) { setMessage("Minimal 1 baris item wajib diisi."); return null; }
    if (draft.receiver1.mode === "karyawan" && !draft.receiver1.employee_id) { setMessage("Penerima 1 wajib dipilih."); return null; }
    if (draft.receiver1.mode === "manual" && !draft.receiver1.name.trim()) { setMessage("Nama Penerima 1 wajib diisi."); return null; }
    setSaving(true);
    const { data, error } = await supabase.rpc("save_handover_note_draft", {
      p_id: draft.id || null,
      p_kind: draft.kind,
      p_note_date: draft.note_date,
      p_receiver1_employee_id: draft.receiver1.mode === "karyawan" ? draft.receiver1.employee_id || null : null,
      p_receiver1_name: draft.receiver1.mode === "manual" ? draft.receiver1.name.trim() : null,
      p_receiver1_role_or_org: draft.receiver1.mode === "manual" ? draft.receiver1.role_or_org.trim() || null : null,
      p_receiver2_employee_id: !draft.receiver2Skip && draft.receiver2.mode === "karyawan" ? draft.receiver2.employee_id || null : null,
      p_receiver2_name: !draft.receiver2Skip && draft.receiver2.mode === "manual" ? draft.receiver2.name.trim() || null : null,
      p_receiver2_role_or_org: !draft.receiver2Skip && draft.receiver2.mode === "manual" ? draft.receiver2.role_or_org.trim() || null : null,
      p_items: items,
    });
    setSaving(false);
    if (error) { setMessage(error.message); return null; }
    return data as string;
  }

  async function handleSaveDraftClick() {
    const id = await saveDraft();
    if (!id) return;
    setModalOpen(false);
    setMessage("Draft tanda terima tersimpan.");
    void load();
  }

  async function handleFinalizeClick() {
    if (!window.confirm("Terbitkan tanda terima ini? Setelah diterbitkan, isi tidak bisa diedit lagi (hanya bisa dibatalkan).")) return;
    setFinalizing(true);
    const id = await saveDraft();
    if (!id) { setFinalizing(false); return; }
    const { data, error } = await supabase.rpc("finalize_handover_note", { p_id: id });
    setFinalizing(false);
    if (error) { setMessage(error.message); return; }
    setModalOpen(false);
    setMessage(`Tanda terima diterbitkan dengan nomor ${data as string}.`);
    void load();
  }

  async function finalizeExisting(row: NoteRow) {
    if (!window.confirm("Terbitkan tanda terima ini? Setelah diterbitkan, isi tidak bisa diedit lagi (hanya bisa dibatalkan).")) return;
    setFinalizing(true);
    const { data, error } = await supabase.rpc("finalize_handover_note", { p_id: row.id });
    setFinalizing(false);
    if (error) { setMessage(error.message); return; }
    setMessage(`Tanda terima diterbitkan dengan nomor ${data as string}.`);
    void load();
  }

  function openCancel(row: NoteRow) {
    setCancelTarget(row);
    setCancelReason("");
  }
  async function submitCancel() {
    if (!cancelTarget) return;
    if (!cancelReason.trim()) { setMessage("Alasan pembatalan wajib diisi."); return; }
    setCancelSaving(true);
    const { error } = await supabase.rpc("cancel_handover_note", { p_id: cancelTarget.id, p_reason: cancelReason.trim() });
    setCancelSaving(false);
    if (error) { setMessage(error.message); return; }
    setCancelTarget(null);
    setMessage("Tanda terima dibatalkan.");
    void load();
  }

  async function deleteRow(row: NoteRow) {
    if (!window.confirm(`Hapus permanen tanda terima ${row.note_number || "(draft)"}? Tindakan ini tidak bisa dibatalkan.`)) return;
    const { error } = await supabase.rpc("delete_handover_note", { p_id: row.id });
    if (error) { setMessage(error.message); return; }
    setMessage("Tanda terima dihapus permanen.");
    void load();
  }

  async function downloadPdf(row: NoteRow) {
    const pdfData: HandoverNotePdfData = {
      note_number: row.note_number || "-",
      note_date: row.note_date,
      kind: row.kind,
      sender_name: isHcgaView ? (row.sender_name || "-") : meName,
      receiver1_label: receiverLabel(row.receiver1_employee_name, row.receiver1_name, row.receiver1_role_or_org),
      receiver2_label: row.receiver2_employee_name || row.receiver2_name ? receiverLabel(row.receiver2_employee_name, row.receiver2_name, row.receiver2_role_or_org) : null,
      items: row.items.map((i) => ({ item_name: i.item_name, quantity: i.quantity, unit: i.unit, document_owner_name: i.document_owner_name, note: i.note })),
    };
    const blob = await buildHandoverNotePdf(pdfData);
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank");
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  const filteredRows = useMemo(() => {
    if (!isHcgaView || !search.trim()) return rows;
    const q = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (r.note_number || "").toLowerCase().includes(q) ||
        (r.sender_name || "").toLowerCase().includes(q) ||
        (r.receiver1_employee_name || r.receiver1_name || "").toLowerCase().includes(q),
    );
  }, [rows, search, isHcgaView]);

  const draftCount = rows.filter((r) => r.status === "draft").length;
  const finalCount = rows.filter((r) => r.status === "final").length;
  const cancelledCount = rows.filter((r) => r.status === "dibatalkan").length;

  if (loading) return <section className="fleet-module hcga-module"><p>Memuat data Tanda Terima…</p></section>;

  return (
    <section className="fleet-module hcga-module handover-module">
      <div className="employee-titlebar">
        <div>
          <p className="eyebrow">{isHcgaView ? "HCGA · TANDA TERIMA" : "TANDA TERIMA"}</p>
          <h1>{isHcgaView ? "Riwayat Tanda Terima (Semua Karyawan)" : "Tanda Terima Barang/Dokumen"}</h1>
          <p>{isHcgaView ? "Rekap seluruh tanda terima yang diterbitkan oleh seluruh karyawan." : "Buat tanda terima serah-terima barang atau dokumen dan cetak PDF siap tanda tangan."}</p>
        </div>
        {!isHcgaView && <button className="primary-action" onClick={openCreate}>+ Buat Tanda Terima</button>}
      </div>

      <div className="employee-summary">
        <article><span>Draft</span><strong>{draftCount}</strong><small>Belum diterbitkan</small></article>
        <article><span>Final</span><strong>{finalCount}</strong><small>Sudah bernomor</small></article>
        <article><span>Dibatalkan</span><strong>{cancelledCount}</strong><small>Riwayat tetap tersimpan</small></article>
        <article><span>Total</span><strong>{rows.length}</strong><small>Semua status</small></article>
      </div>

      {message && <div className="fleet-message"><span>{message}</span><button type="button" onClick={() => setMessage("")} aria-label="Tutup">×</button></div>}

      {isHcgaView && (
        <div className="handover-search-bar">
          <input type="search" placeholder="Cari No. Tanda Terima / pembuat / penerima…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      )}

      <div className="employee-table-wrap">
        <table className="employee-table handover-table">
          <thead>
            <tr>
              <th>No. Tanda Terima</th>
              <th>Tanggal</th>
              {isHcgaView && <th>Dibuat oleh</th>}
              <th>Jenis</th>
              <th>Penerima 1</th>
              <th>Penerima 2</th>
              <th>Status</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {filteredRows.map((row) => {
              const itemsOpen = !!openItems[row.id];
              return (
                <Fragment key={row.id}>
                  <tr>
                    <td><b>{row.note_number || "(draft)"}</b></td>
                    <td>{fmtDate(row.note_date)}</td>
                    {isHcgaView && <td><small>{row.sender_name || "-"}{row.sender_employee_no ? ` (${row.sender_employee_no})` : ""}</small></td>}
                    <td>{KIND_LABEL[row.kind]}</td>
                    <td>{receiverLabel(row.receiver1_employee_name, row.receiver1_name, row.receiver1_role_or_org)}</td>
                    <td>{receiverLabel(row.receiver2_employee_name, row.receiver2_name, row.receiver2_role_or_org)}</td>
                    <td>
                      <em className={`status-pill handover-${row.status}`}>{STATUS_LABEL[row.status]}</em>
                    </td>
                    <td>
                      <div className="employee-row-actions">
                        <button className="hcga-history-toggle" type="button" onClick={() => setOpenItems((c) => ({ ...c, [row.id]: !c[row.id] }))}>
                          Rincian {itemsOpen ? "▲" : "▼"}
                        </button>
                        {row.status === "final" && <button className="table-edit" onClick={() => void downloadPdf(row)}>Unduh PDF</button>}
                        {!isHcgaView && row.status === "draft" && <button className="table-edit" onClick={() => openEdit(row)}>Lanjutkan Edit</button>}
                        {!isHcgaView && row.status === "draft" && <button className="approve-button" disabled={finalizing} onClick={() => void finalizeExisting(row)}>Terbitkan</button>}
                        {!isHcgaView && row.status !== "dibatalkan" && <button className="reject-button" onClick={() => openCancel(row)}>Batal</button>}
                        {isHcgaView && admin && row.status !== "dibatalkan" && <button className="reject-button" onClick={() => openCancel(row)}>Batal</button>}
                        {isHcgaView && admin && <button className="reject-button" onClick={() => void deleteRow(row)}>Hapus</button>}
                      </div>
                    </td>
                  </tr>
                  {itemsOpen && (
                    <tr className="handover-items-row">
                      <td colSpan={isHcgaView ? 8 : 7}>
                        <ol className="handover-items-detail">
                          {row.items.map((i) => (
                            <li key={i.id}>
                              <b>{i.item_name}</b> — {i.quantity} {i.unit}
                              {i.document_owner_name ? ` · Customer: ${i.document_owner_name}` : ""}
                              {i.note ? ` · ${i.note}` : ""}
                            </li>
                          ))}
                        </ol>
                        {row.status === "dibatalkan" && row.cancel_reason && (
                          <p className="handover-cancel-reason">Alasan pembatalan: {row.cancel_reason}</p>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            {!filteredRows.length && <tr><td colSpan={isHcgaView ? 8 : 7} className="table-empty">Belum ada tanda terima tercatat.</td></tr>}
          </tbody>
        </table>
      </div>

      {modalOpen && !isHcgaView && (
        <div className="modal-backdrop">
          <form className="employee-modal handover-form-modal" onSubmit={(e) => { e.preventDefault(); void handleSaveDraftClick(); }}>
            <button type="button" className="modal-close" onClick={() => setModalOpen(false)}>×</button>
            <p className="eyebrow">{draft.id ? "EDIT TANDA TERIMA" : "TANDA TERIMA BARU"}</p>
            <h2>{draft.id ? "Ubah draft tanda terima" : "Buat tanda terima"}</h2>
            <div className="form-grid">
              <label>Tanggal<input required type="date" value={draft.note_date} onChange={(e) => setDraft((d) => ({ ...d, note_date: e.target.value }))} /></label>
              <label>
                Jenis
                <select value={draft.kind} onChange={(e) => setDraft((d) => ({ ...d, kind: e.target.value as "barang" | "dokumen" }))}>
                  <option value="barang">Barang</option>
                  <option value="dokumen">Dokumen</option>
                </select>
              </label>
            </div>

            <div className="handover-item-rows">
              <p className="handover-section-label">{draft.kind === "dokumen" ? "Daftar Dokumen" : "Daftar Barang"}</p>
              {draft.items.map((item, idx) => (
                <div className="handover-item-row" key={idx}>
                  <input required placeholder={draft.kind === "dokumen" ? "Nama dokumen (mis. Surat Jalan)" : "Nama barang"} value={item.item_name} onChange={(e) => updateItem(idx, { item_name: e.target.value })} />
                  <input required type="number" min="0" step="any" placeholder="Jumlah" value={item.quantity} onChange={(e) => updateItem(idx, { quantity: e.target.value })} />
                  <input required placeholder="Satuan" value={item.unit} onChange={(e) => updateItem(idx, { unit: e.target.value })} />
                  {draft.kind === "dokumen" && <input placeholder="Customer pemilik dokumen (opsional)" value={item.document_owner_name} onChange={(e) => updateItem(idx, { document_owner_name: e.target.value })} />}
                  <input placeholder="Keterangan" value={item.note} onChange={(e) => updateItem(idx, { note: e.target.value })} />
                  <button type="button" className="handover-item-remove" onClick={() => removeItemRow(idx)} aria-label="Hapus baris">×</button>
                </div>
              ))}
              <button type="button" className="handover-add-row-btn" onClick={addItemRow}>+ Tambah Baris</button>
            </div>

            <div className="handover-receiver-grid">
              <fieldset className="handover-receiver-fieldset">
                <legend>Penerima 1 (wajib)</legend>
                <div className="handover-receiver-toggle">
                  <label><input type="radio" checked={draft.receiver1.mode === "karyawan"} onChange={() => setDraft((d) => ({ ...d, receiver1: { ...d.receiver1, mode: "karyawan" } }))} /> Karyawan</label>
                  <label><input type="radio" checked={draft.receiver1.mode === "manual"} onChange={() => setDraft((d) => ({ ...d, receiver1: { ...d.receiver1, mode: "manual" } }))} /> Isi manual</label>
                </div>
                {draft.receiver1.mode === "karyawan" ? (
                  <select value={draft.receiver1.employee_id} onChange={(e) => setDraft((d) => ({ ...d, receiver1: { ...d.receiver1, employee_id: e.target.value } }))}>
                    <option value="">Pilih karyawan</option>
                    {employeeOptions.map((emp) => <option key={emp.id} value={emp.id}>{emp.full_name}{emp.position ? ` · ${emp.position}` : ""}</option>)}
                  </select>
                ) : (
                  <>
                    <input placeholder="Nama" value={draft.receiver1.name} onChange={(e) => setDraft((d) => ({ ...d, receiver1: { ...d.receiver1, name: e.target.value } }))} />
                    <input placeholder="Jabatan / instansi" value={draft.receiver1.role_or_org} onChange={(e) => setDraft((d) => ({ ...d, receiver1: { ...d.receiver1, role_or_org: e.target.value } }))} />
                  </>
                )}
              </fieldset>

              <fieldset className="handover-receiver-fieldset">
                <legend>Penerima 2 (opsional)</legend>
                <label className="handover-skip-check"><input type="checkbox" checked={draft.receiver2Skip} onChange={(e) => setDraft((d) => ({ ...d, receiver2Skip: e.target.checked }))} /> Tidak ada penerima lanjutan</label>
                {!draft.receiver2Skip && (
                  <>
                    <div className="handover-receiver-toggle">
                      <label><input type="radio" checked={draft.receiver2.mode === "karyawan"} onChange={() => setDraft((d) => ({ ...d, receiver2: { ...d.receiver2, mode: "karyawan" } }))} /> Karyawan</label>
                      <label><input type="radio" checked={draft.receiver2.mode === "manual"} onChange={() => setDraft((d) => ({ ...d, receiver2: { ...d.receiver2, mode: "manual" } }))} /> Isi manual</label>
                    </div>
                    {draft.receiver2.mode === "karyawan" ? (
                      <select value={draft.receiver2.employee_id} onChange={(e) => setDraft((d) => ({ ...d, receiver2: { ...d.receiver2, employee_id: e.target.value } }))}>
                        <option value="">Pilih karyawan</option>
                        {employeeOptions.map((emp) => <option key={emp.id} value={emp.id}>{emp.full_name}{emp.position ? ` · ${emp.position}` : ""}</option>)}
                      </select>
                    ) : (
                      <>
                        <input placeholder="Nama" value={draft.receiver2.name} onChange={(e) => setDraft((d) => ({ ...d, receiver2: { ...d.receiver2, name: e.target.value } }))} />
                        <input placeholder="Jabatan / instansi" value={draft.receiver2.role_or_org} onChange={(e) => setDraft((d) => ({ ...d, receiver2: { ...d.receiver2, role_or_org: e.target.value } }))} />
                      </>
                    )}
                  </>
                )}
              </fieldset>
            </div>

            <div className="modal-actions">
              <button type="button" className="reject-button" onClick={() => setModalOpen(false)}>Batal</button>
              <button type="submit" className="outline-action" disabled={saving || finalizing}>{saving ? "Menyimpan…" : "Simpan Draft"}</button>
              <button type="button" className="approve-button" disabled={finalizing || saving} onClick={() => void handleFinalizeClick()}>{finalizing ? "Menerbitkan…" : "Terbitkan"}</button>
            </div>
          </form>
        </div>
      )}

      {cancelTarget && (
        <div className="modal-backdrop">
          <form className="employee-modal" onSubmit={(e) => { e.preventDefault(); void submitCancel(); }}>
            <button type="button" className="modal-close" onClick={() => setCancelTarget(null)}>×</button>
            <p className="eyebrow">BATALKAN TANDA TERIMA</p>
            <h2>{cancelTarget.note_number || "Tanda terima (draft)"}</h2>
            <div className="form-grid">
              <label className="full-field">
                Alasan pembatalan
                <textarea required rows={3} value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="Contoh: Salah input, dibuat ulang dengan data yang benar" />
              </label>
            </div>
            <div className="modal-actions">
              <button type="button" className="reject-button" onClick={() => setCancelTarget(null)}>Tutup</button>
              <button type="submit" className="approve-button" disabled={cancelSaving}>{cancelSaving ? "Menyimpan…" : "Batalkan"}</button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
