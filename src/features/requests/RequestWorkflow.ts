import { createElement as h, useState } from "react";
import { getRequestTypes, getRequests, submitRequest, requestDetail, decideRequest } from "../../lib/api/requests.ts";
import type { AuthApiError, OperationRequest } from "../../lib/api/client.ts";
import { formValues } from "../../lib/operations.ts";
import { useWorkflow } from "../../hooks/useWorkflow.ts";
import { LeaveWorkflow } from "../leave/LeaveWorkflow.ts";
import { AttendanceWorkflow } from "../attendance/AttendanceWorkflow.ts";
import { ServiceRequestDetail, ServiceRequestList } from "./ServiceRequestList.ts";

export function RequestWorkflow({ reviewer, onAuthError }: { reviewer: boolean; onAuthError: (error: AuthApiError) => void }) {
  const [selected, setSelected] = useState<OperationRequest | null>(null);
  // V17 opens the catalog on LEAVE (LegacyHome.tsx:2563).
  const [typeCode, setTypeCode] = useState("LEAVE");
  // Outcome of the last generic request submit, shown under its button (the page-level
  // status slot sits above the catalog, out of view at the form).
  const [submitOutcome, setSubmitOutcome] = useState<"ok" | "error" | null>(null);
  const state = useWorkflow(async () => {
    const [types, own, inbox] = await Promise.all([getRequestTypes(), getRequests(), reviewer ? getRequests(true) : Promise.resolve({ items: [] })]);
    return { types: types.items, own: own.items, inbox: inbox.items };
  }, onAuthError);
  async function detail(id: string, inbox: boolean) {
    await state.run(async () => { setSelected((await requestDetail(id, inbox)).request); });
  }
  // The generic catalog excludes LEAVE and ATT_CORR (migration 007); V17 lists
  // them first and opens their dedicated forms.
  const types = [{ code: "LEAVE", name: "Cuti / Izin" }, { code: "ATT_CORR", name: "Koreksi Kehadiran" },
    ...(state.data?.types ?? []).filter((type) => type.code !== "LEAVE" && type.code !== "ATT_CORR")];
  const chosen = types.find((type) => type.code === typeCode) ?? types[0];
  return h("section", { className: "ess-page standalone-services layanan-saya-page" },
    h("header", { className: "ass-ui-page-header" },
      h("div", {},
        h("p", { className: "ass-ui-page-eyebrow" }, "Layanan / Request"),
        h("h1", {}, "Layanan Saya"),
        h("p", { className: "ass-ui-page-subtitle" }, "Pilih layanan dan ikuti status pengajuan Anda.")),
      h("div", { className: "ass-ui-page-actions" },
        h("button", {
          type: "button",
          className: "ass-ui-button ass-ui-button-secondary",
          disabled: state.busy,
          onClick: () => { void state.run(); },
        }, "Muat / Coba lagi"))),
    (state.busy || state.error) && h("div", { className: "layanan-saya-status-slot" },
      state.busy && h("p", { role: "status", className: "layanan-saya-loading" }, "Memuat…"),
      state.error && h("p", { role: "alert", className: "layanan-saya-error" }, state.error)),
    h("div", { className: "ess-layout layanan-saya-layout" }, h("div", { className: "service-catalog" }, h("h2", {}, "Katalog layanan"),
      h("div", { className: "service-grid" }, ...types.map((type) => h("button", { type: "button", key: type.code,
        className: `service-card ${chosen?.code === type.code ? "selected" : ""}`, "aria-pressed": chosen?.code === type.code, onClick: () => setTypeCode(type.code) },
        h("span", {}, type.name.slice(0, 2).toUpperCase()), h("b", {}, type.name), h("small", {}, type.code))))),
    // V17 LegacyHome.tsx:9229-9240: LEAVE and ATT_CORR use their dedicated forms.
    chosen?.code === "LEAVE" ? h(LeaveWorkflow, { onAuthError, embedded: true })
    : chosen?.code === "ATT_CORR" ? h(AttendanceWorkflow, { reviewer: false, onAuthError, embedded: true })
    : h("form", { className: "request-form standalone-operation-form", onSubmit: (event: Parameters<typeof formValues>[0]) => {
      const form = event.currentTarget;
      const values = formValues(event);
      setSubmitOutcome(null);
      void state.run(() => submitRequest({ type_code: chosen?.code ?? values.type_code, title: values.title, details: values.details }))
        .then((ok) => { setSubmitOutcome(ok ? "ok" : "error"); if (ok) form.reset(); });
    } }, h("h2", {}, "Ajukan layanan"),
    h("label", {}, "Jenis layanan", h("select", { name: "type_code", required: true, value: chosen?.code ?? "", onChange: (event: { target: { value: string } }) => setTypeCode(event.target.value) },
      ...types.map((type) => h("option", { key: type.code, value: type.code }, type.name)))),
    h("label", {}, "Judul", h("input", { name: "title", required: true, maxLength: 500 })),
    h("label", {}, "Rincian", h("textarea", { name: "details", required: true, maxLength: 5000 })),
    h("button", { className: "primary-action", disabled: state.busy || !types.length }, "Kirim Request"),
    submitOutcome === "ok" && h("p", { className: "request-feedback service-submit-feedback", role: "status" }, "Pengajuan terkirim dan menunggu diproses HCGA."),
    submitOutcome === "error" && state.error && h("p", { className: "request-feedback service-submit-feedback", role: "alert" }, state.error)),
    h(ServiceRequestList, { title: "Riwayat Layanan Saya", items: (state.data?.own ?? []).filter((request) => request.type_code !== "LEAVE"), busy: state.busy,
      onDetail: (id) => { void detail(id, false); } })),
    reviewer && h(ServiceRequestList, { title: "Inbox Layanan HCGA", className: "layanan-saya-inbox-section", items: state.data?.inbox ?? [], busy: state.busy, error: state.error,
      onDetail: (id) => { void detail(id, true); },
      onDecide: (id, action, body) => state.run(() => decideRequest(id, action, body)) }),
    selected && h(ServiceRequestDetail, { title: "Detail Layanan", request: selected, busy: state.busy, onClose: () => setSelected(null) }));
}
