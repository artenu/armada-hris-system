import { createElement as h, Fragment, useState } from "react";
import type { OperationRequest, Decision } from "../lib/api/client.ts";
import { attendanceStatusLabel, clockTime as clock, formValues, requestStatusLabel, timelineLine } from "../lib/operations.ts";

export function RequestList({ title, items, busy, error, onDetail, onDecide, onCancel }: {
  title: string; items: OperationRequest[]; busy: boolean; onDetail: (id: string) => void;
  error?: string;
  onDecide?: (id: string, action: "approve" | "reject", body: Decision) => Promise<boolean>;
  onCancel?: (id: string, reason: string) => void;
}) {
  const isDetail = title.startsWith("Detail");
  const [decision, setDecision] = useState<{ request: OperationRequest; action: "approve" | "reject" } | null>(null);
  const content = h("section", { className: `my-requests service-history ${isDetail ? "standalone-request-detail" : ""}`, role: isDetail ? "dialog" : undefined,
    "aria-modal": isDetail ? true : undefined, "aria-label": isDetail ? title : undefined },
    h("div", { className: "standalone-request-heading" }, h("h2", {}, title),
      isDetail && items[0] && h("button", { type: "button", className: "outline-action", "aria-label": "Tutup detail", onClick: () => onDetail(items[0].id) }, "Tutup")),
    !items.length && h("p", { className: "ess-empty" }, "Belum ada pengajuan."),
    ...items.map((request) => h("article", { key: request.id, className: "standalone-request leave-history-card" },
      h("div", { className: "standalone-request-status" }, h("span", { className: `status-pill ${request.status}` }, requestStatusLabel(request.status))),
      h("div", {}, h("strong", {}, request.title), h("span", {}, `${request.request_no} · ${request.requester_name}`),
        h("span", {}, `Pemroses: ${request.current_approver || "—"}`), h("p", {}, request.details),
        Boolean(request.payload.start_date) && h("p", {}, `${request.payload.start_date} — ${request.payload.end_date} · ${request.payload.days} hari kerja`),
        Boolean(request.payload.attendance_date) && h("p", {}, `Koreksi ${request.payload.attendance_date} · ${attendanceStatusLabel(String(request.payload.requested_status ?? ""))}`),
        request.attendance && h("p", {}, `Tercatat: ${request.attendance.date} · ${attendanceStatusLabel(request.attendance.status)} · Masuk ${clock(request.attendance.first_in)} · Keluar ${clock(request.attendance.last_out)}`)),
      !isDetail && h("button", { type: "button", className: "outline-action", disabled: busy, onClick: () => onDetail(request.id) }, "Detail / Riwayat"),
      onDecide && request.can_decide && h("div", { className: "standalone-attendance-actions standalone-review-actions" },
        h("button", { type: "button", className: "primary-action", disabled: busy, onClick: () => setDecision({ request, action: "approve" }) }, "Setujui"),
        h("button", { type: "button", className: "outline-action", disabled: busy, onClick: () => setDecision({ request, action: "reject" }) }, "Tolak")),
      onCancel && request.can_cancel && h("form", { className: "standalone-cancel", onSubmit: (event: Parameters<typeof formValues>[0]) => {
        const values = formValues(event); onCancel(request.id, values.reason);
      } }, h("label", {}, "Alasan pembatalan", h("input", { name: "reason", required: true, minLength: 5, maxLength: 5000 })),
      h("button", { className: "outline-action", disabled: busy }, "Batalkan")),
      request.timeline?.length > 0 && h("details", { open: isDetail }, h("summary", {}, "Jejak pengajuan"),
        ...request.timeline.map((item, index) => h("p", { key: index }, timelineLine(item)))))));
  const reviewDialog = decision && h("div", { className: "modal-backdrop", role: "presentation", onMouseDown: () => setDecision(null) },
    h("form", { className: "standalone-request-modal standalone-review-modal", role: "dialog", "aria-modal": true,
      "aria-label": `${decision.action === "approve" ? "Setujui" : "Tolak"} ${decision.request.request_no}`,
      onMouseDown: (event: { stopPropagation(): void }) => event.stopPropagation(),
      onSubmit: (event: Parameters<typeof formValues>[0]) => {
        const values = formValues(event);
        void onDecide?.(decision.request.id, decision.action, { note: values.note, takeover_reason: values.takeover_reason })
          .then((ok) => { if (ok) setDecision(null); });
      } }, h("h2", {}, decision.action === "approve" ? "Setujui pengajuan" : "Tolak pengajuan"),
      h("p", {}, `${decision.request.request_no} · ${decision.request.title}`),
      error && h("p", { role: "alert", className: "request-feedback" }, error),
      h("label", {}, "Catatan keputusan", h("textarea", { name: "note", maxLength: 5000 })),
      decision.request.takeover_required && h("label", {}, "Alasan ambil alih HCGA", h("textarea", { name: "takeover_reason", required: true, maxLength: 5000 })),
      h("div", { className: "standalone-attendance-actions" },
        h("button", { type: "submit", className: "primary-action", disabled: busy }, decision.action === "approve" ? "Konfirmasi persetujuan" : "Konfirmasi penolakan"),
        h("button", { type: "button", className: "outline-action", onClick: () => setDecision(null) }, "Batal"))));
  const detailDialog = isDetail && h("div", { className: "modal-backdrop", role: "presentation", onMouseDown: () => items[0] && onDetail(items[0].id) },
    h("div", { className: "standalone-request-modal", onMouseDown: (event: { stopPropagation(): void }) => event.stopPropagation() }, content));
  return h(Fragment, {}, isDetail ? detailDialog : content, reviewDialog);
}
