import { createElement as h, useState } from "react";
import { getLeaveSummary, getLeaveRequests, previewLeave, submitLeave, cancelLeave, leaveDetail, decideLeave, type LeavePreview } from "../../lib/api/leave.ts";
import type { AuthApiError, OperationRequest } from "../../lib/api/client.ts";
import { RequestList } from "../../components/RequestList.ts";
import { ServiceRequestDetail, ServiceRequestList } from "../requests/ServiceRequestList.ts";
import { formValues, jakartaDate } from "../../lib/operations.ts";
import { useWorkflow } from "../../hooks/useWorkflow.ts";

// embedded: rendered inside Layanan Saya for the LEAVE service (V17 LegacyHome.tsx:9229);
// decisions are made in Persetujuan.
export function LeaveWorkflow({ onAuthError, embedded = false }: { onAuthError: (error: AuthApiError) => void; embedded?: boolean }) {
  const [start, setStart] = useState(jakartaDate);
  const [end, setEnd] = useState(jakartaDate);
  const [preview, setPreview] = useState<LeavePreview | null>(null);
  const [selected, setSelected] = useState<OperationRequest | null>(null);
  // Shown next to the submit button. Without it a successful submit gave no sign (the
  // form kept its values) and a second click produced an overlap error shown off-screen.
  const [submitOutcome, setSubmitOutcome] = useState<"ok" | "error" | null>(null);
  const state = useWorkflow(async () => {
    const summary = await getLeaveSummary(Number(jakartaDate().slice(0, 4)));
    const [own, inbox] = await Promise.all([getLeaveRequests(), summary.can_approve ? getLeaveRequests(true) : Promise.resolve({ items: [] })]);
    return { summary, own: own.items, inbox: inbox.items };
  }, onAuthError);
  async function detail(id: string, inbox: boolean) {
    await state.run(async () => { setSelected((await leaveDetail(id, inbox)).request); });
  }
  const ListComponent = embedded ? ServiceRequestList : RequestList;
  return h("section", { className: "ess-detail-page standalone-leave" },
    !embedded && h("div", { className: "employee-titlebar" }, h("div", {}, h("p", { className: "eyebrow" }, "CUTI / IZIN"), h("h1", {}, "Pengajuan cuti & izin"),
      h("p", {}, "Saldo, pengajuan, dan persetujuan Anda."))),
    state.busy && h("p", { role: "status", className: embedded ? "layanan-saya-loading" : undefined }, "Memuat…"),
    state.error && h("p", { role: "alert", className: embedded ? "layanan-saya-error" : undefined }, state.error),
    !embedded && h("button", { className: "outline-action", disabled: state.busy, onClick: () => { void state.run(); } }, "Muat / Coba lagi"),
    state.data && h("div", { className: "leave-balance-card" }, h("div", {}, h("small", {}, `SALDO CUTI ${state.data.summary.year}`),
      h("strong", {}, `${state.data.summary.available} hari`), h("span", {}, `Digunakan ${state.data.summary.used} · Dicadangkan ${state.data.summary.reserved}`))),
    h("form", { className: "request-form standalone-operation-form", onSubmit: (event: Parameters<typeof formValues>[0]) => {
      const form = event.currentTarget; const values = formValues(event);
      setSubmitOutcome(null);
      void state.run(() => submitLeave({ leave_type: values.leave_type, start_date: start, end_date: end, reason: values.reason }))
        .then((ok) => {
          setSubmitOutcome(ok ? "ok" : "error");
          if (ok) { setPreview(null); form.reset(); setStart(jakartaDate()); setEnd(jakartaDate()); }
        });
    } }, h("h2", {}, "Pengajuan Cuti / Izin"),
    h("div", { className: "leave-form-grid" },
      h("label", {}, "Jenis", h("select", { name: "leave_type" }, ...[["annual", "Cuti Tahunan"], ["permit", "Izin"], ["sick", "Sakit"], ["unpaid", "Cuti di luar tanggungan"], ["special", "Cuti Khusus"]]
        .map(([value, label]) => h("option", { key: value, value }, label)))),
      h("label", {}, "Mulai", h("input", { type: "date", required: true, value: start, onChange: (event: { target: { value: string } }) => { setStart(event.target.value); setPreview(null); } })),
      h("label", {}, "Selesai", h("input", { type: "date", required: true, min: start, value: end, onChange: (event: { target: { value: string } }) => { setEnd(event.target.value); setPreview(null); } }))),
    h("button", { type: "button", className: "outline-action", disabled: state.busy || !start || !end, onClick: () => {
      void state.run(async () => { setPreview(await previewLeave({ start_date: start, end_date: end })); });
    } }, "Hitung Hari Kerja"),
    preview && h("p", { role: "status", className: "request-flow-note" }, `${preview.chargeable_days} hari kerja · ${preview.calendar_days} hari kalender · OFF/libur: ${preview.excluded_dates.join(", ") || "—"}`),
    h("label", {}, "Alasan / catatan", h("textarea", { name: "reason", required: true, maxLength: 5000 })),
    h("button", { className: "primary-action", disabled: state.busy }, "Kirim Pengajuan"),
    submitOutcome === "ok" && h("p", { className: "request-feedback leave-submit-feedback", role: "status" }, "Pengajuan terkirim dan menunggu persetujuan atasan."),
    submitOutcome === "error" && state.error && h("p", { className: "request-feedback leave-submit-feedback", role: "alert" }, state.error)),
    h(ListComponent, { title: "Pengajuan Saya", items: state.data?.own ?? [], busy: state.busy, error: state.error,
      onDetail: (id) => { void detail(id, false); },
      onCancel: (id, reason) => { void state.run(() => cancelLeave(id, reason)).then((ok) => { if (ok) setSelected(null); }); } }),
    !embedded && state.data?.summary.can_approve && h(RequestList, { title: "Inbox Persetujuan Cuti / Izin", items: state.data.inbox, busy: state.busy, error: state.error,
      onDetail: (id) => { void detail(id, true); },
      onDecide: (id, action, body) => state.run(() => decideLeave(id, action, body)) }),
    selected && (embedded
      ? h(ServiceRequestDetail, { title: "Detail Pengajuan", request: selected, busy: state.busy, onClose: () => setSelected(null) })
      : h(RequestList, { title: "Detail Pengajuan", items: [selected], busy: state.busy, onDetail: () => setSelected(null) })));
}

