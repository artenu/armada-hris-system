"use client";
import { useId, useRef, useState, type FormEvent } from "react";
import type { Decision, OperationRequest } from "../../lib/api/client.ts";
import { attendanceStatusLabel, clockTime, formValues, timelineLine } from "../../lib/operations.ts";
import { ConfirmDialog, Modal, StatusPill } from "../../components/ui";
import { approvalStatus } from "./approvalStatus.ts";

type Action = "approve" | "reject";

// Persetujuan's request cards. Same fields, buttons, callbacks and decision
// payload as the shared RequestList (which Absensi, Cuti / Izin and Layanan Saya
// keep using); only the presentation and the dialogs differ.
export function ApprovalRequestList({ label, items, busy, error, onDetail, onDecide }: {
  label: string; items: OperationRequest[]; busy: boolean; error?: string;
  onDetail: (id: string) => void;
  onDecide: (id: string, action: Action, body: Decision) => Promise<boolean>;
}) {
  const [decision, setDecision] = useState<{ request: OperationRequest; action: Action } | null>(null);
  return <>
    <div className="persetujuan-list" role="list" aria-label={label}>
      {!items.length && <p className="persetujuan-list-empty">Belum ada pengajuan.</p>}
      {items.map((request) => <ApprovalRequestCard key={request.id} request={request} busy={busy} onDetail={onDetail}
        onDecide={request.can_decide ? (action) => setDecision({ request, action }) : undefined} />)}
    </div>
    {decision && <DecisionDialog request={decision.request} action={decision.action} busy={busy} error={error}
      onDecide={onDecide} onClose={() => setDecision(null)} />}
  </>;
}

export function ApprovalRequestCard({ request, busy, onDetail, onDecide, detail = false }: {
  request: OperationRequest; busy: boolean; detail?: boolean;
  onDetail?: (id: string) => void; onDecide?: (action: Action) => void;
}) {
  const status = approvalStatus(request.status);
  return <article className="persetujuan-card" role={detail ? undefined : "listitem"}>
    <div className="persetujuan-card-status" data-status={request.status}><StatusPill tone={status.tone}>{status.label}</StatusPill></div>
    <div className="persetujuan-card-body">
      <strong>{request.title}</strong>
      <span className="persetujuan-card-meta">{`${request.request_no} · ${request.requester_name}`}</span>
      <span className="persetujuan-card-meta">{`Pemroses: ${request.current_approver || "—"}`}</span>
      <p>{request.details}</p>
      {Boolean(request.payload.start_date) && <p>{`${request.payload.start_date} — ${request.payload.end_date} · ${request.payload.days} hari kerja`}</p>}
      {Boolean(request.payload.attendance_date) && <p>{`Koreksi ${request.payload.attendance_date} · ${attendanceStatusLabel(String(request.payload.requested_status ?? ""))}`}</p>}
      {request.attendance && <p>{`Tercatat: ${request.attendance.date} · ${attendanceStatusLabel(request.attendance.status)} · Masuk ${clockTime(request.attendance.first_in)} · Keluar ${clockTime(request.attendance.last_out)}`}</p>}
      {request.timeline?.length > 0 && <details open={detail}><summary>Jejak pengajuan</summary>
        {request.timeline.map((item, index) => <p key={index}>{timelineLine(item)}</p>)}</details>}
    </div>
    {!detail && <div className="persetujuan-actions">
      <button type="button" className="ass-ui-button ass-ui-button-secondary" disabled={busy} onClick={() => onDetail?.(request.id)}>Detail / Riwayat</button>
      {onDecide && <>
        <button type="button" className="ass-ui-button persetujuan-reject" disabled={busy} onClick={() => onDecide("reject")}>Tolak</button>
        <button type="button" className="ass-ui-button ass-ui-button-primary" disabled={busy} onClick={() => onDecide("approve")}>Setujui</button>
      </>}
    </div>}
  </article>;
}

// Decision dialog. A typed note is never discarded silently: Batal, Escape, the
// backdrop and the close button all ask first. Submitting sends exactly what
// the shared RequestList sends: { note, takeover_reason } from the form fields.
function DecisionDialog({ request, action, busy, error, onDecide, onClose }: {
  request: OperationRequest; action: Action; busy: boolean; error?: string;
  onDecide: (id: string, action: Action, body: Decision) => Promise<boolean>; onClose: () => void;
}) {
  const formId = useId();
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const [dirty, setDirty] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const approve = action === "approve";
  const requestClose = () => { if (dirty) setConfirmDiscard(true); else onClose(); };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    const values = formValues(event);
    setAttempted(true);
    void onDecide(request.id, action, { note: values.note, takeover_reason: values.takeover_reason })
      .then((ok) => { if (ok) onClose(); });
  };
  return <>
    <Modal open title={approve ? "Setujui pengajuan" : "Tolak pengajuan"} className="persetujuan-dialog"
      closeOnEscape closeOnBackdrop dirty={dirty} onCloseBlocked={() => setConfirmDiscard(true)} onClose={onClose}
      initialFocusRef={noteRef}
      actions={<>
        <button type="button" className="ass-ui-button ass-ui-button-secondary" onClick={requestClose}>Batal</button>
        <button type="submit" form={formId} className={`ass-ui-button ${approve ? "ass-ui-button-primary" : "ass-ui-button-danger"}`} disabled={busy}>
          {approve ? "Konfirmasi persetujuan" : "Konfirmasi penolakan"}</button>
      </>}>
      <form id={formId} className="persetujuan-decision-form" onSubmit={submit}
        onInput={(event) => setDirty([...event.currentTarget.querySelectorAll("textarea")].some((field) => field.value !== ""))}>
        <p className="persetujuan-dialog-summary">{`${request.request_no} · ${request.title}`}</p>
        {attempted && error && <p role="alert" className="persetujuan-dialog-error">{error}</p>}
        <label>Catatan keputusan<textarea ref={noteRef} name="note" maxLength={5000} /></label>
        {request.takeover_required && <label>Alasan ambil alih HCGA<textarea name="takeover_reason" required maxLength={5000} /></label>}
      </form>
    </Modal>
    <ConfirmDialog open={confirmDiscard} title="Buang catatan keputusan?" message="Catatan yang sudah diketik akan hilang."
      confirmLabel="Buang" cancelLabel="Lanjutkan mengisi" destructive
      onConfirm={() => { setConfirmDiscard(false); onClose(); }} onCancel={() => setConfirmDiscard(false)} />
  </>;
}

// Read-only detail: closes with Escape, the backdrop, the close button or Tutup.
export function ApprovalRequestDetail({ request, busy, onClose }: { request: OperationRequest; busy: boolean; onClose: () => void }) {
  return <Modal open title="Detail Pengajuan" className="persetujuan-dialog persetujuan-detail" closeOnEscape closeOnBackdrop onClose={onClose}
    actions={<button type="button" className="ass-ui-button ass-ui-button-secondary" aria-label="Tutup detail" onClick={onClose}>Tutup</button>}>
    <ApprovalRequestCard request={request} busy={busy} detail />
  </Modal>;
}
