"use client";

import { useId, useRef, type ReactNode } from "react";
import { Modal } from "./Modal";

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  pending?: boolean;
  closeOnEscape?: boolean;
  closeOnBackdrop?: boolean;
}

export function ConfirmDialog({
  open, title, message, onConfirm, onCancel, confirmLabel = "Konfirmasi", cancelLabel = "Batal",
  destructive = false, pending = false, closeOnEscape = true, closeOnBackdrop = false,
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const messageId = useId();
  return <Modal
    open={open}
    title={title}
    role="alertdialog"
    ariaDescribedBy={messageId}
    showCloseButton={false}
    closeOnEscape={closeOnEscape}
    closeOnBackdrop={closeOnBackdrop}
    initialFocusRef={cancelRef}
    onClose={() => { if (!pending) onCancel(); }}
    actions={<>
      <button ref={cancelRef} type="button" className="ass-ui-button ass-ui-button-secondary" disabled={pending} onClick={onCancel}>{cancelLabel}</button>
      <button type="button" className={`ass-ui-button ${destructive ? "ass-ui-button-danger" : "ass-ui-button-primary"}`} disabled={pending} onClick={onConfirm}>{confirmLabel}</button>
    </>}
  >
    <div id={messageId} className="ass-ui-confirm-message">{message}</div>
  </Modal>;
}
