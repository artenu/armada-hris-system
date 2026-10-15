"use client";

import { useCallback, useEffect, useId, useRef, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";

export type ModalCloseReason = "button" | "escape" | "backdrop";

export interface ModalProps {
  open: boolean;
  title: string;
  children: ReactNode;
  onClose: (reason: ModalCloseReason) => void;
  description?: string;
  ariaDescribedBy?: string;
  actions?: ReactNode;
  className?: string;
  role?: "dialog" | "alertdialog";
  closeOnEscape?: boolean;
  closeOnBackdrop?: boolean;
  showCloseButton?: boolean;
  dirty?: boolean;
  onCloseBlocked?: (reason: ModalCloseReason) => void;
  initialFocusRef?: RefObject<HTMLElement | null>;
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const openModals: HTMLElement[] = [];

export function Modal({
  open, title, children, onClose, description, ariaDescribedBy, actions, className = "", role = "dialog",
  closeOnEscape = false, closeOnBackdrop = false, showCloseButton = true,
  dirty = false, onCloseBlocked, initialFocusRef,
}: ModalProps) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  const requestClose = useCallback((reason: ModalCloseReason) => {
    if (dirty) {
      onCloseBlocked?.(reason);
      return;
    }
    onClose(reason);
  }, [dirty, onClose, onCloseBlocked]);
  const requestCloseRef = useRef(requestClose);
  requestCloseRef.current = requestClose;
  const closeOnEscapeRef = useRef(closeOnEscape);
  closeOnEscapeRef.current = closeOnEscape;

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = panelRef.current;
    if (panel) openModals.push(panel);
    (initialFocusRef?.current || panel?.querySelector<HTMLElement>(FOCUSABLE) || panel)?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (openModals.at(-1) !== panel) return;
      if (event.key === "Escape" && closeOnEscapeRef.current) {
        event.preventDefault();
        event.stopPropagation();
        requestCloseRef.current("escape");
      }
      if (event.key !== "Tab" || !panel) return;
      const focusable = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE))
        .filter((element) => element.getClientRects().length > 0);
      if (!focusable.length) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    }

    function onFocusIn(event: FocusEvent) {
      if (panel && openModals.at(-1) === panel && !panel.contains(event.target as Node)) panel.focus();
    }

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("focusin", onFocusIn);
      if (panel) openModals.splice(openModals.lastIndexOf(panel), 1);
      previousFocus?.focus();
    };
  }, [open, initialFocusRef]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="ass-ui-modal-backdrop" onMouseDown={(event) => {
      if (closeOnBackdrop && event.target === event.currentTarget) requestClose("backdrop");
    }}>
      <div
        ref={panelRef}
        className={`ass-ui-modal ${className}`.trim()}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={ariaDescribedBy || (description ? descriptionId : undefined)}
        tabIndex={-1}
      >
        <header className="ass-ui-modal-header">
          <h2 id={titleId}>{title}</h2>
          {showCloseButton && <button type="button" className="ass-ui-modal-close" aria-label="Tutup" onClick={() => requestClose("button")}>×</button>}
        </header>
        {description && <p id={descriptionId} className="ass-ui-modal-description">{description}</p>}
        <div className="ass-ui-modal-content">{children}</div>
        {actions && <footer className="ass-ui-modal-actions">{actions}</footer>}
      </div>
    </div>,
    document.body,
  );
}
