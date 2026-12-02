import { createElement as h, useEffect, useRef, useState } from "react";
import { getSchedule, getCorrections, submitCorrection, correctionDetail, decideCorrection, type AttendanceSchedule } from "../../lib/api/attendance.ts";
import { type AuthApiError, type OperationRequest } from "../../lib/api/client.ts";
import { RequestList } from "../../components/RequestList.ts";
import { formValues, jakartaDate } from "../../lib/operations.ts";
import { useWorkflow } from "../../hooks/useWorkflow.ts";

export function attendancePeriodNavigation(periods: AttendanceSchedule["periods"], date: string) {
  const ordered = [...periods].sort((a, b) => a.start_date.localeCompare(b.start_date));
  const matching = ordered.findIndex(period => period.start_date <= date && date <= period.end_date);
  const earlier = ordered.findLastIndex(period => period.start_date <= date);
  const index = matching >= 0 ? matching : earlier >= 0 ? earlier : 0;
  return { current: ordered[index] ?? null, previous: ordered[index - 1] ?? null, next: ordered[index + 1] ?? null };
}

export function AttendanceWorkflow({ reviewer, onAuthError, embedded = false }: { reviewer: boolean; onAuthError: (error: AuthApiError) => void; embedded?: boolean }) {
  const [date, setDate] = useState(jakartaDate);
  const [selected, setSelected] = useState<OperationRequest | null>(null);
  // Outcome of the last correction submit, shown next to the button: the workflow-level
  // message sits above the schedule, off-screen when the employee is at the form.
  const [submitOutcome, setSubmitOutcome] = useState<"ok" | "error" | null>(null);
  const initialDate = useRef(true);
  const state = useWorkflow(async () => {
    const [schedule, own, inbox] = await Promise.all([getSchedule(date), getCorrections(), reviewer ? getCorrections(true) : Promise.resolve({ items: [] })]);
    return { schedule, own: own.items, inbox: inbox.items };
  }, onAuthError);
  useEffect(() => {
    if (initialDate.current) { initialDate.current = false; return; }
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) void state.run();
  }, [date]);
  async function detail(id: string, inbox: boolean) {
    await state.run(async () => { setSelected((await correctionDetail(id, inbox)).request); });
  }
  const schedule = state.data?.schedule;
  const periods = attendancePeriodNavigation(schedule?.periods ?? [], date);
  return h("section", { className: "ess-detail-page standalone-attendance-workflow" },
    !embedded && h("div", { className: "employee-titlebar" }, h("div", {}, h("p", { className: "eyebrow" }, "JADWAL KERJA"),
      h("h2", {}, "Jadwal / Periode Kehadiran"), h("p", {}, "Periode dan kalender kerja yang berlaku pada tanggal terpilih."))),
    state.busy && h("p", { role: "status" }, "Memuat…"), state.error && h("p", { role: "alert" }, state.error),
    h("form", { className: "standalone-directory-filters standalone-schedule-picker", onSubmit: (event: { preventDefault(): void }) => { event.preventDefault(); void state.run(); } },
      h("label", {}, "Tanggal jadwal", h("input", { type: "date", required: true, value: date, onChange: (event: { target: { value: string } }) => setDate(event.target.value) })),
      h("button", { disabled: state.busy, className: "outline-action" }, "Muat / Coba lagi")),
    schedule && h("nav", { className: "standalone-period-navigation", "aria-label": "Navigasi periode kehadiran" },
      h("button", { type: "button", className: "outline-action", disabled: state.busy || !periods.previous,
        onClick: () => periods.previous && setDate(periods.previous.start_date) }, "Periode sebelumnya"),
      h("span", { "aria-live": "polite" }, periods.current
        ? `${periods.current.code} · ${periods.current.start_date} – ${periods.current.end_date}` : "Belum ada periode kehadiran"),
      h("button", { type: "button", className: "outline-action", disabled: state.busy || !periods.next,
        onClick: () => periods.next && setDate(periods.next.start_date) }, "Periode berikutnya")),
    schedule && h("div", { className: "standalone-schedule-overview" },
      h("article", {}, h("small", {}, "SHIFT"), h("strong", {}, schedule.schedule?.shift_name ?? "Belum ada shift"),
        h("span", {}, `${schedule.schedule?.is_off ? "OFF" : "Hari kerja"} · ${schedule.schedule?.start_time ?? "—"} – ${schedule.schedule?.end_time ?? "—"}`)),
      h("article", {}, h("small", {}, "KALENDER"), h("strong", {}, schedule.calendar?.name ?? "Kalender belum ditetapkan")),
      ...schedule.periods.map((period) => h("article", { key: period.id }, h("small", {}, period.code),
        h("strong", {}, `${period.start_date} — ${period.end_date}`), h("span", {}, period.status)))),
    schedule && schedule.operational_days.length > 0 && h("div", { className: "period-source-banner" }, h("b", {}, "Hari operasional"),
      h("span", {}, schedule.operational_days.map((day) => `${day.date}: ${day.day_type}${day.notes ? ` (${day.notes})` : ""}`).join(" · "))),
    h("form", { className: "request-form standalone-operation-form standalone-correction-form", onSubmit: (event: Parameters<typeof formValues>[0]) => {
      const form = event.currentTarget; const values = formValues(event);
      setSubmitOutcome(null);
      void state.run(() => submitCorrection({ date: values.date, first_in: values.first_in || null, last_out: values.last_out || null,
        status: values.status, reason: values.reason })).then((ok) => { setSubmitOutcome(ok ? "ok" : "error"); if (ok) form.reset(); });
    } }, h("h2", {}, "Ajukan Koreksi Kehadiran"),
    h("div", { className: "standalone-correction-grid" },
      h("label", {}, "Tanggal absensi", h("input", { name: "date", type: "date", required: true, max: jakartaDate(), defaultValue: jakartaDate() })),
      h("label", {}, "Usulan jam masuk", h("input", { name: "first_in", type: "time" })),
      h("label", {}, "Usulan jam keluar", h("input", { name: "last_out", type: "time" })),
      h("label", {}, "Status usulan", h("select", { name: "status" }, ...[["present", "Hadir"], ["late", "Terlambat"], ["duty_outside", "Dinas Luar"], ["sick", "Sakit"], ["permit", "Izin"], ["absent", "Absen"]]
        .map(([value, label]) => h("option", { key: value, value }, label))))),
    h("label", {}, "Alasan koreksi", h("textarea", { name: "reason", required: true, minLength: 5, maxLength: 5000 })),
    h("button", { className: "primary-action", disabled: state.busy }, "Kirim Koreksi"),
    submitOutcome === "ok" && h("p", { className: "request-feedback correction-feedback", role: "status" }, "Pengajuan koreksi terkirim dan menunggu persetujuan HCGA."),
    submitOutcome === "error" && state.error && h("p", { className: "request-feedback correction-feedback", role: "alert" }, state.error)),
    h(RequestList, { title: "Koreksi Saya", items: state.data?.own ?? [], busy: state.busy, onDetail: (id) => { void detail(id, false); } }),
    reviewer && h(RequestList, { title: "Inbox Koreksi HCGA", items: state.data?.inbox ?? [], busy: state.busy, error: state.error,
      onDetail: (id) => { void detail(id, true); }, onDecide: (id, action, body) => state.run(() => decideCorrection(id, action, body)) }),
    selected && h(RequestList, { title: "Detail Koreksi", items: [selected], busy: state.busy, onDetail: () => setSelected(null) }));
}
