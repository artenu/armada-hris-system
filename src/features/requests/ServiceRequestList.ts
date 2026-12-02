"use client";
import { createElement as h, Fragment, useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import type { Decision, OperationRequest } from "../../lib/api/client.ts";
import { attendanceStatusLabel, clockTime, formValues, timelineLine } from "../../lib/operations.ts";
import { approvalStatus } from "../approvals/approvalStatus.ts";

type Action = "approve" | "reject";
type CloseReason = "button" | "escape" | "backdrop";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const openLayers: HTMLElement[] = [];

function ServiceDialog({ open, title, children, actions, className = "", role = "dialog", ariaDescribedBy, showCloseButton = true,
  dirty = false, onCloseBlocked, onClose, initialFocusRef }: {
  open: boolean; title: string; children: unknown; actions?: unknown; className?: string; role?: "dialog" | "alertdialog";
  ariaDescribedBy?: string; showCloseButton?: boolean; dirty?: boolean;
  onCloseBlocked?: (reason: CloseReason) => void; onClose: (reason: CloseReason) => void;
  initialFocusRef?: { current: HTMLElement | null };
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const requestClose = useCallback((reason: CloseReason) => {
    if (dirty) { onCloseBlocked?.(reason); return; }
    onClose(reason);
  }, [dirty, onClose, onCloseBlocked]);
  const requestCloseRef = useRef(requestClose);
  requestCloseRef.current = requestClose;

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = panelRef.current;
    if (panel) openLayers.push(panel);
    (initialFocusRef?.current || panel?.querySelector<HTMLElement>(FOCUSABLE) || panel)?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (openLayers.at(-1) !== panel) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        requestCloseRef.current("escape");
      }
      if (event.key !== "Tab" || !panel) return;
      const focusable = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE))
        .filter((element) => element.getClientRects().length > 0);
      if (!focusable.length) { event.preventDefault(); panel.focus(); return; }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) {
        event.preventDefault(); first.focus();
      }
    }

    function onFocusIn(event: FocusEvent) {
      if (panel && openLayers.at(-1) === panel && !panel.contains(event.target as Node)) panel.focus();
    }

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("focusin", onFocusIn);
      if (panel) openLayers.splice(openLayers.lastIndexOf(panel), 1);
      previousFocus?.focus();
    };
  }, [open, initialFocusRef]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    h("div", { className: "ass-ui-modal-backdrop", onMouseDown: (event: { target: unknown; currentTarget: unknown }) => {
      if (event.target === event.currentTarget) requestClose("backdrop");
    } },
      h("div", {
        ref: panelRef,
        className: `ass-ui-modal ${className}`.trim(),
        role,
        "aria-modal": "true",
        "aria-labelledby": titleId,
        "aria-describedby": ariaDescribedBy,
        tabIndex: -1,
      },
        h("header", { className: "ass-ui-modal-header" },
          h("h2", { id: titleId }, title),
          showCloseButton && h("button", { type: "button", className: "ass-ui-modal-close", "aria-label": "Tutup", onClick: () => requestClose("button") }, "×")),
        h("div", { className: "ass-ui-modal-content" }, children),
        Boolean(actions) && h("footer", { className: "ass-ui-modal-actions" }, actions))),
    document.body,
  );
}

function DiscardDialog({ open, title, message, onConfirm, onCancel }: {
  open: boolean; title: string; message: string; onConfirm: () => void; onCancel: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const messageId = useId();
  return h(ServiceDialog, {
    open,
    title,
    role: "alertdialog",
    ariaDescribedBy: messageId,
    showCloseButton: false,
    initialFocusRef: cancelRef,
    onClose: onCancel,
    actions: h(Fragment, {},
      h("button", { ref: cancelRef, type: "button", className: "ass-ui-button ass-ui-button-secondary", onClick: onCancel }, "Lanjutkan mengisi"),
      h("button", { type: "button", className: "ass-ui-button ass-ui-button-danger", onClick: onConfirm }, "Buang")),
  }, h("div", { id: messageId, className: "ass-ui-confirm-message" }, message));
}

// Layanan Saya's request lists, detail modal, leave cancellation dialog and
// HCGA review dialog. Preserves the exact fields, buttons, callbacks and API
// payloads of the shared RequestList while providing Indonesian status pills,
// readable typography and focus-trapped Modal dialogs.
export function ServiceRequestList({ title, items, busy, error, onDetail, onDecide, onCancel, className = "" }: {
  title: string;
  items: OperationRequest[];
  busy: boolean;
  error?: string;
  onDetail: (id: string) => void;
  onDecide?: (id: string, action: Action, body: Decision) => Promise<boolean>;
  onCancel?: (id: string, reason: string) => void;
  className?: string;
}) {
  const [decision, setDecision] = useState<{ request: OperationRequest; action: Action } | null>(null);
  const [cancelling, setCancelling] = useState<OperationRequest | null>(null);
  return h(Fragment, {},
    h("section", { className: `my-requests service-history layanan-saya-section ${className}`.trim(), "aria-label": title },
      h("div", { className: "standalone-request-heading layanan-saya-section-heading" }, h("h2", {}, title)),
      h("div", { className: "layanan-saya-list", role: "list", "aria-label": title },
        !items.length && h("p", { className: "ess-empty layanan-saya-empty" }, "Belum ada pengajuan."),
        ...items.map((request) => h(ServiceRequestCard, {
          key: request.id,
          request,
          busy,
          onDetail,
          onDecide: onDecide && request.can_decide ? (action: Action) => setDecision({ request, action }) : undefined,
          onCancel: onCancel && request.can_cancel ? () => setCancelling(request) : undefined,
        })))),
    decision && onDecide && h(ServiceDecisionDialog, {
      request: decision.request, action: decision.action, busy, error,
      onDecide, onClose: () => setDecision(null),
    }),
    cancelling && onCancel && h(ServiceCancelDialog, {
      request: cancelling, busy, error,
      onCancel, onClose: () => setCancelling(null),
    }));
}

export function ServiceRequestCard({ request, busy, detail = false, onDetail, onDecide, onCancel }: {
  request: OperationRequest;
  busy: boolean;
  detail?: boolean;
  onDetail?: (id: string) => void;
  onDecide?: (action: Action) => void;
  onCancel?: () => void;
}) {
  const status = approvalStatus(request.status);
  return h("article", { className: "standalone-request leave-history-card layanan-saya-card", role: detail ? undefined : "listitem" },
    h("div", { className: "standalone-request-status layanan-saya-card-status", "data-status": request.status },
      h("span", { className: `ass-ui-status-pill ass-ui-status-${status.tone}` }, status.label)),
    h("div", { className: "layanan-saya-card-body" },
      h("strong", {}, request.title),
      h("span", { className: "layanan-saya-card-meta" }, `${request.request_no} · ${request.requester_name}`),
      h("span", { className: "layanan-saya-card-meta" }, `Pemroses: ${request.current_approver || "—"}`),
      h("p", {}, request.details),
      Boolean(request.payload.start_date) && h("p", {}, `${request.payload.start_date} — ${request.payload.end_date} · ${request.payload.days} hari kerja`),
      Boolean(request.payload.attendance_date) && h("p", {}, `Koreksi ${request.payload.attendance_date} · ${attendanceStatusLabel(String(request.payload.requested_status ?? ""))}`),
      request.attendance && h("p", {}, `Tercatat: ${request.attendance.date} · ${attendanceStatusLabel(request.attendance.status)} · Masuk ${clockTime(request.attendance.first_in)} · Keluar ${clockTime(request.attendance.last_out)}`),
      request.timeline?.length > 0 && h("details", { open: detail }, h("summary", {}, "Jejak pengajuan"),
        ...request.timeline.map((item, index) => h("p", { key: index }, timelineLine(item))))),
    !detail && h("div", { className: "layanan-saya-actions" },
      h("button", { type: "button", className: "ass-ui-button ass-ui-button-secondary", disabled: busy, onClick: () => onDetail?.(request.id) }, "Detail / Riwayat"),
      onCancel && h("button", { type: "button", className: "ass-ui-button layanan-saya-reject", disabled: busy, onClick: onCancel }, "Batalkan"),
      onDecide && h(Fragment, {},
        h("button", { type: "button", className: "ass-ui-button layanan-saya-reject", disabled: busy, onClick: () => onDecide("reject") }, "Tolak"),
        h("button", { type: "button", className: "ass-ui-button ass-ui-button-primary", disabled: busy, onClick: () => onDecide("approve") }, "Setujui"))));
}

function ServiceCancelDialog({ request, busy, error, onCancel, onClose }: {
  request: OperationRequest;
  busy: boolean;
  error?: string;
  onCancel: (id: string, reason: string) => void;
  onClose: () => void;
}) {
  const formId = useId();
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const [reason, setReason] = useState("");
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [localError, setLocalError] = useState("");
  const dirty = reason.trim().length > 0;
  const requestClose = () => { if (dirty) setConfirmDiscard(true); else onClose(); };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    const values = formValues(event);
    const trimmed = (values.reason ?? "").trim();
    if (trimmed.length < 5) {
      setLocalError("Alasan pembatalan minimal 5 karakter.");
      reasonRef.current?.focus();
      return;
    }
    setLocalError("");
    onCancel(request.id, values.reason);
    onClose();
  };
  return h(Fragment, {},
    h(ServiceDialog, {
      open: true,
      title: "Batalkan pengajuan",
      className: "layanan-saya-dialog",
      dirty,
      onCloseBlocked: () => setConfirmDiscard(true),
      onClose: () => onClose(),
      initialFocusRef: reasonRef,
      actions: h(Fragment, {},
        h("button", { type: "button", className: "ass-ui-button ass-ui-button-secondary", onClick: requestClose }, "Kembali"),
        h("button", { type: "submit", form: formId, className: "ass-ui-button ass-ui-button-danger", disabled: busy }, "Konfirmasi pembatalan")),
    },
      h("form", { id: formId, className: "layanan-saya-dialog-form", onSubmit: submit, noValidate: true },
        h("p", { className: "layanan-saya-dialog-summary" }, `${request.request_no} · ${request.title}`),
        Boolean(localError || error) && h("p", { role: "alert", className: "layanan-saya-dialog-error" }, localError || error),
        h("label", {}, "Alasan pembatalan",
          h("textarea", {
            ref: reasonRef,
            name: "reason",
            required: true,
            minLength: 5,
            maxLength: 5000,
            value: reason,
            onChange: (event: { target: { value: string } }) => { setReason(event.target.value); if (localError) setLocalError(""); },
          })),
        h("p", { className: "layanan-saya-dialog-hint" }, "Minimal 5 karakter."))),
    h(DiscardDialog, {
      open: confirmDiscard,
      title: "Buang alasan pembatalan?",
      message: "Alasan yang sudah diketik akan hilang.",
      onConfirm: () => { setConfirmDiscard(false); onClose(); },
      onCancel: () => setConfirmDiscard(false),
    }));
}

function ServiceDecisionDialog({ request, action, busy, error, onDecide, onClose }: {
  request: OperationRequest;
  action: Action;
  busy: boolean;
  error?: string;
  onDecide: (id: string, action: Action, body: Decision) => Promise<boolean>;
  onClose: () => void;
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
  return h(Fragment, {},
    h(ServiceDialog, {
      open: true,
      title: approve ? "Setujui pengajuan" : "Tolak pengajuan",
      className: "layanan-saya-dialog",
      dirty,
      onCloseBlocked: () => setConfirmDiscard(true),
      onClose: () => onClose(),
      initialFocusRef: noteRef,
      actions: h(Fragment, {},
        h("button", { type: "button", className: "ass-ui-button ass-ui-button-secondary", onClick: requestClose }, "Batal"),
        h("button", { type: "submit", form: formId, className: `ass-ui-button ${approve ? "ass-ui-button-primary" : "ass-ui-button-danger"}`, disabled: busy },
          approve ? "Konfirmasi persetujuan" : "Konfirmasi penolakan")),
    },
      h("form", {
        id: formId,
        className: "layanan-saya-dialog-form",
        onSubmit: submit,
        onInput: (event: { currentTarget: HTMLFormElement }) => setDirty([...event.currentTarget.querySelectorAll("textarea")].some((field) => field.value !== "")),
      },
        h("p", { className: "layanan-saya-dialog-summary" }, `${request.request_no} · ${request.title}`),
        attempted && Boolean(error) && h("p", { role: "alert", className: "layanan-saya-dialog-error" }, error),
        h("label", {}, "Catatan keputusan", h("textarea", { ref: noteRef, name: "note", maxLength: 5000 })),
        request.takeover_required && h("label", {}, "Alasan ambil alih HCGA", h("textarea", { name: "takeover_reason", required: true, maxLength: 5000 })))),
    h(DiscardDialog, {
      open: confirmDiscard,
      title: "Buang catatan keputusan?",
      message: "Catatan yang sudah diketik akan hilang.",
      onConfirm: () => { setConfirmDiscard(false); onClose(); },
      onCancel: () => setConfirmDiscard(false),
    }));
}

export function ServiceRequestDetail({ title = "Detail Layanan", request, busy, onClose }: {
  title?: string;
  request: OperationRequest;
  busy: boolean;
  onClose: () => void;
}) {
  return h(ServiceDialog, {
    open: true,
    title,
    className: "layanan-saya-dialog layanan-saya-detail",
    onClose: () => onClose(),
    actions: h("button", { type: "button", className: "ass-ui-button ass-ui-button-secondary", "aria-label": "Tutup detail", onClick: onClose }, "Tutup"),
  }, h(ServiceRequestCard, { request, busy, detail: true }));
}

