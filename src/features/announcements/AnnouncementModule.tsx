"use client";
// V17.37 "Pengumuman" (LegacyHome activeTab "Pengumuman"). Ported onto fixed
// Node routes. The composer is shown to the roles create_announcement_v3()
// accepts (HCGA/Super Admin); V17 also showed it to Directors, whose publish
// always failed in SQL. Historical attachments are served only once their
// binaries exist in standalone storage (Phase 5).
import { useEffect, useState, type FormEvent } from "react";
import { announcementsApi, type AnnouncementRow } from "./api/announcements.ts";
import { tasksApi, type OrgRow } from "../../lib/api/tasks.ts";

const api = announcementsApi();
const typeLabel: Record<string, string> = { internal_memo: "INTERNAL MEMO", circular: "SURAT EDARAN", policy: "KEBIJAKAN", invitation: "UNDANGAN", announcement: "PENGUMUMAN" };
const emptyDraft = () => ({ title: "", content: "", announcement_type: "announcement", document_no: "", target_type: "all" as "all" | "company" | "department", target_id: "", important: false, published_at: "", expires_at: "" });

// Read receipts are stored per employee (mark_announcement_read needs a linked employee),
// so accounts without an employee link do not send them.
export function AnnouncementModule({ canPublish, canMarkRead = true, onChanged }: { canPublish: boolean; canMarkRead?: boolean; onChanged?: () => void }) {
  const [announcements, setAnnouncements] = useState<AnnouncementRow[]>([]);
  const [announcementMessage, setAnnouncementMessage] = useState("");
  const [announcementModal, setAnnouncementModal] = useState(false);
  const [announcementDraft, setAnnouncementDraft] = useState(emptyDraft);
  const [announcementFile, setAnnouncementFile] = useState<File | null>(null);
  const [announcementUseExistingNo, setAnnouncementUseExistingNo] = useState(false);
  const [announcementPreview, setAnnouncementPreview] = useState<AnnouncementRow | null>(null);
  const [announcementAttachmentUrl, setAnnouncementAttachmentUrl] = useState("");
  const [attachmentError, setAttachmentError] = useState("");
  const [companies, setCompanies] = useState<OrgRow[]>([]);
  const [departments, setDepartments] = useState<OrgRow[]>([]);
  const [submitting, setSubmitting] = useState(false);

  async function loadAnnouncements() {
    const { data, error } = await api.list();
    setAnnouncements(error ? [] : data ?? []);
    if (error) setAnnouncementMessage(`Pengumuman belum dapat dimuat: ${error.message}`);
  }
  useEffect(() => {
    void loadAnnouncements();
    if (canPublish) void tasksApi().organization().then(({ data }) => { if (data) { setCompanies(data.companies); setDepartments(data.departments); } });
  }, [canPublish]);

  async function createAnnouncement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSubmitting(true); setAnnouncementMessage("Menerbitkan pengumuman");
    let attachmentToken: string | null = null;
    if (announcementFile) {
      if (announcementFile.size > 10 * 1024 * 1024) { setAnnouncementMessage("Lampiran gagal diunggah: ukuran maksimal 10 MB."); setSubmitting(false); return; }
      const upload = await api.uploadAttachment(announcementFile);
      if (upload.error || !upload.data) { setAnnouncementMessage(`Lampiran gagal diunggah: ${upload.error?.message ?? ""}`); setSubmitting(false); return; }
      attachmentToken = upload.data.attachment_token;
    }
    const { data, error } = await api.create({ title: announcementDraft.title, content: announcementDraft.content, type: announcementDraft.announcement_type,
      target_type: announcementDraft.target_type, target_id: announcementDraft.target_type === "all" ? null : announcementDraft.target_id || null,
      important: announcementDraft.important, published_at: announcementDraft.published_at ? new Date(announcementDraft.published_at).toISOString() : null,
      expires_at: announcementDraft.expires_at ? new Date(announcementDraft.expires_at).toISOString() : null,
      document_no: announcementUseExistingNo ? announcementDraft.document_no : null, attachment_token: attachmentToken });
    if (error) setAnnouncementMessage(`Pengumuman belum diterbitkan: ${error.message}`);
    else {
      setAnnouncementMessage(`Pengumuman ${data?.document_no || ""} berhasil diterbitkan.`);
      setAnnouncementModal(false); setAnnouncementFile(null); setAnnouncementUseExistingNo(false); setAnnouncementDraft(emptyDraft());
      await loadAnnouncements(); onChanged?.();
    }
    setSubmitting(false);
  }
  async function openAnnouncementComposer() {
    const { data, error } = await api.nextNumber({ p_type: "announcement" });
    setAnnouncementUseExistingNo(false);
    setAnnouncementDraft(current => ({ ...current, announcement_type: "announcement", document_no: error ? "Nomor dibuat saat terbit" : String(data || "") }));
    setAnnouncementModal(true);
  }
  async function changeAnnouncementType(value: string) {
    const { data } = await api.nextNumber({ p_type: value });
    setAnnouncementDraft(current => ({ ...current, announcement_type: value, document_no: String(data || "Nomor dibuat saat terbit") }));
  }
  async function openAnnouncementPreview(item: AnnouncementRow) {
    setAnnouncementPreview(item); setAnnouncementAttachmentUrl(""); setAttachmentError("");
    if (item.attachment_path) {
      const { data, error } = await api.attachmentLink(item.id);
      if (data) setAnnouncementAttachmentUrl(data.url); else setAttachmentError(error?.message || "Lampiran belum tersedia.");
    }
    if (!item.is_read && canMarkRead) await readAnnouncement(item.id);
  }
  async function readAnnouncement(id: string) { const { error } = await api.markRead({ p_id: id }); if (!error) { await loadAnnouncements(); onChanged?.(); } }
  const unreadAnnouncements = announcements.filter(item => !item.is_read && item.status === "published");

  return <section className="announcement-page">
    <div className="employee-titlebar"><div><p className="eyebrow">INFORMASI PERUSAHAAN</p><h1>Pengumuman</h1><p>{canPublish ? "Terbitkan informasi terarah dan pantau status pembacaan." : "Informasi resmi dan pembaruan terbaru untuk Anda."}</p></div>
      {canPublish && <button className="primary-action" onClick={() => void openAnnouncementComposer()}>+ Buat Pengumuman</button>}</div>
    {announcementMessage && <div className="request-feedback">{announcementMessage}</div>}
    <div className="announcement-summary"><article><span>Total tayang</span><strong>{announcements.filter(item => item.status === "published").length}</strong></article>
      <article><span>Belum dibaca</span><strong>{unreadAnnouncements.length}</strong></article><article><span>Penting</span><strong>{announcements.filter(item => item.is_important).length}</strong></article></div>
    <div className="announcement-list">{announcements.length === 0 ? <div className="empty-state"><b>Belum ada pengumuman</b><span>Pengumuman yang diterbitkan akan tampil di sini.</span></div>
      : announcements.map(item => <article role="button" tabIndex={0} onClick={() => void openAnnouncementPreview(item)} onKeyDown={event => { if (event.key === "Enter") void openAnnouncementPreview(item); }}
        className={`${item.is_important ? "important" : ""} ${!item.is_read ? "unread" : ""}`} key={item.id}>
        <div className="announcement-meta"><span>{typeLabel[item.announcement_type || "announcement"]}</span><small>{item.document_no || "Tanpa nomor"} · {new Date(item.published_at).toLocaleString("id-ID")}</small>{!item.is_read && <em>Baru</em>}</div>
        <h2>{item.title}</h2><p>{item.content || "Buka untuk melihat lampiran dokumen."}</p>
        <footer><small>Oleh {item.author_name} · Target {item.target_type === "all" ? "seluruh karyawan" : item.target_type}</small>
          <button className="outline-action" onClick={event => { event.stopPropagation(); void openAnnouncementPreview(item); }}>Buka</button></footer></article>)}</div>
    {announcementModal && <div className="modal-backdrop" onMouseDown={() => setAnnouncementModal(false)}>
      <form className="employee-modal announcement-modal" onSubmit={createAnnouncement} onMouseDown={event => event.stopPropagation()} role="dialog" aria-modal="true" aria-label="Terbitkan Informasi">
        <div className="modal-heading"><div><p className="eyebrow">DOKUMEN INFORMASI BARU</p><h2>Terbitkan Informasi</h2></div><button type="button" onClick={() => setAnnouncementModal(false)} aria-label="Tutup">×</button></div>
        <div className="announcement-number"><small>{announcementUseExistingNo ? "Nomor dokumen asli" : "Nomor usulan berikutnya"}</small>
          {announcementUseExistingNo ? <input required maxLength={100} value={announcementDraft.document_no} onChange={event => setAnnouncementDraft({ ...announcementDraft, document_no: event.target.value.toUpperCase() })} placeholder="Contoh: 015/MEMO/HCGA/VII/2026" /> : <strong>{announcementDraft.document_no || "Memuat nomor"}</strong>}
          <span>{announcementUseExistingNo ? "Gunakan hanya jika file sudah memiliki nomor resmi." : "Nomor final dikunci saat diterbitkan dan nomor batal tidak dipakai ulang."}</span>
          <label className="setting-check"><input type="checkbox" checked={announcementUseExistingNo} onChange={event => setAnnouncementUseExistingNo(event.target.checked)} /><span><b>Gunakan nomor yang sudah ada</b><small>Untuk dokumen lama atau file resmi yang telah bernomor.</small></span></label></div>
        <div className="form-grid"><label>Jenis<select value={announcementDraft.announcement_type} onChange={event => void changeAnnouncementType(event.target.value)}>
          <option value="announcement">Pengumuman</option><option value="internal_memo">Internal Memo</option><option value="circular">Surat Edaran</option><option value="policy">Kebijakan</option><option value="invitation">Undangan</option></select></label>
          <label>Judul<input required maxLength={300} value={announcementDraft.title} onChange={event => setAnnouncementDraft({ ...announcementDraft, title: event.target.value })} /></label></div>
        <label>Isi langsung (opsional jika ada file)<textarea rows={7} value={announcementDraft.content} onChange={event => setAnnouncementDraft({ ...announcementDraft, content: event.target.value })} placeholder="Ketik isi pengumuman di sini" /></label>
        <label className="announcement-upload">Lampiran PDF/gambar<input type="file" accept="application/pdf,image/png,image/jpeg,image/webp" onChange={event => setAnnouncementFile(event.target.files?.[0] || null)} />
          <small>{announcementFile ? `${announcementFile.name} · ${(announcementFile.size / 1024 / 1024).toFixed(2)} MB` : "Maksimal 10 MB. File ditampilkan dalam popup kepada karyawan."}</small></label>
        <div className="form-grid"><label>Target<select value={announcementDraft.target_type} onChange={event => setAnnouncementDraft({ ...announcementDraft, target_type: event.target.value as "all" | "company" | "department", target_id: "" })}>
          <option value="all">Seluruh karyawan</option><option value="company">Perusahaan tertentu</option><option value="department">Departemen tertentu</option></select></label>
          {announcementDraft.target_type !== "all" && <label>Pilih target<select required value={announcementDraft.target_id} onChange={event => setAnnouncementDraft({ ...announcementDraft, target_id: event.target.value })}><option value="">Pilih target</option>
            {(announcementDraft.target_type === "company" ? companies : departments).map(target => <option key={target.id} value={target.id}>{target.code} · {target.name}</option>)}</select></label>}
          <label>Mulai tayang<input type="datetime-local" value={announcementDraft.published_at} onChange={event => setAnnouncementDraft({ ...announcementDraft, published_at: event.target.value })} /></label>
          <label>Berakhir (opsional)<input type="datetime-local" value={announcementDraft.expires_at} onChange={event => setAnnouncementDraft({ ...announcementDraft, expires_at: event.target.value })} /></label></div>
        <label className="setting-check"><input type="checkbox" checked={announcementDraft.important} onChange={event => setAnnouncementDraft({ ...announcementDraft, important: event.target.checked })} /><span><b>Tandai sebagai penting</b><small>Ditampilkan paling atas untuk penerima.</small></span></label>
        <div className="modal-actions"><button type="button" className="reject-button" onClick={() => setAnnouncementModal(false)}>Batal</button><button className="approve-button" disabled={submitting || (!announcementDraft.content.trim() && !announcementFile)}>{submitting ? "Menerbitkan" : "Terbitkan"}</button></div>
      </form></div>}
    {announcementPreview && <div className="modal-backdrop announcement-reader-backdrop" onMouseDown={() => setAnnouncementPreview(null)}>
      <section className="announcement-reader" onMouseDown={event => event.stopPropagation()} role="dialog" aria-modal="true" aria-label={announcementPreview.title}>
        <header><div><p>{announcementPreview.document_no || "INFORMASI RESMI"}</p><h2>{announcementPreview.title}</h2><span>{new Date(announcementPreview.published_at).toLocaleString("id-ID")} · {announcementPreview.author_name}</span></div>
          <button onClick={() => setAnnouncementPreview(null)} aria-label="Tutup">×</button></header>
        {announcementPreview.content && <div className="announcement-reader-content">{announcementPreview.content}</div>}
        {announcementPreview.attachment_path && (announcementAttachmentUrl ? <div className="announcement-attachment-view">
          {announcementPreview.attachment_mime === "application/pdf" ? <iframe src={announcementAttachmentUrl} title={announcementPreview.attachment_name || "Lampiran"} /> : <img src={announcementAttachmentUrl} alt={announcementPreview.attachment_name || "Lampiran"} />}
          <a href={announcementAttachmentUrl} target="_blank" rel="noreferrer">Buka / unduh {announcementPreview.attachment_name}</a></div>
          : <div className="request-feedback">{attachmentError || "Menyiapkan lampiran"}</div>)}
      </section></div>}
  </section>;
}
