import { useState } from "react";
import { createRoot } from "react-dom/client";
import { ConfirmDialog, EmptyState, Modal, PageHeader, StatusPill } from "../src/components/ui";

declare global { interface Window { uiEvents: string[] } }
window.uiEvents = [];

function Harness() {
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [escape, setEscape] = useState(false);
  const [backdrop, setBackdrop] = useState(false);
  const [pending, setPending] = useState(false);

  return <>
    <PageHeader title="Judul Halaman" subtitle="Ringkasan halaman" eyebrow="Modul" actions={<button type="button">Aksi halaman</button>} />
    <EmptyState title="Belum ada data" description="Mulai dengan menambah item" icon={<span>★</span>} action={<button type="button">Tambah</button>} />
    <StatusPill tone="success">Aktif</StatusPill>
    <button id="open-modal" type="button" onClick={() => { setDirty(false); setModalOpen(true); }}>Buka modal</button>
    <button id="open-confirm" type="button" onClick={() => setConfirmOpen(true)}>Buka konfirmasi</button>
    <button id="toggle-pending" type="button" onClick={() => setPending((value) => !value)}>Pending</button>
    <label><input id="escape-enabled" type="checkbox" checked={escape} onChange={(event) => setEscape(event.target.checked)} />Escape</label>
    <label><input id="backdrop-enabled" type="checkbox" checked={backdrop} onChange={(event) => setBackdrop(event.target.checked)} />Backdrop</label>
    <Modal open={modalOpen} title="Ubah data" description="Isi formulir" dirty={dirty}
      closeOnEscape={escape} closeOnBackdrop={backdrop}
      onCloseBlocked={(reason) => window.uiEvents.push(`blocked:${reason}`)}
      onClose={(reason) => { window.uiEvents.push(`closed:${reason}`); setModalOpen(false); }}
      actions={<><button id="save-draft" type="button" onClick={() => setDirty(false)}>Simpan draft</button><button id="last-modal-button" type="button">Aksi terakhir</button></>}>
      <label>Nama <input id="draft-name" onChange={() => setDirty(true)} /></label>
      <button id="nested-confirm" type="button" onClick={() => setConfirmOpen(true)}>Konfirmasi di atas modal</button>
    </Modal>
    <ConfirmDialog open={confirmOpen} title="Hapus data?" message="Tindakan ini perlu konfirmasi."
      confirmLabel="Hapus" destructive pending={pending}
      onCancel={() => { window.uiEvents.push("cancel"); setConfirmOpen(false); }}
      onConfirm={() => { window.uiEvents.push("confirm"); setConfirmOpen(false); }} />
  </>;
}

createRoot(document.getElementById("root")!).render(<Harness />);
