import { createElement as h, useEffect, useState } from "react";
import { AuthApiError, standaloneAuthClient, type StandaloneAuthClient, type AttendanceToday, type AttendanceItem, type AttendanceLocation } from "../../lib/api/apiClient.ts";

export function attendanceMessage(error: unknown): string {
  const messages: Record<string, string> = {
    EMPLOYEE_NOT_LINKED: "Akun belum terhubung ke data karyawan.", ALREADY_CHECKED_IN: "Jam masuk hari ini sudah tercatat.",
    ALREADY_CHECKED_OUT: "Jam pulang hari ini sudah tercatat.", CHECK_IN_REQUIRED: "Jam masuk hari ini belum tersedia.",
    ATTENDANCE_PERIOD_LOCKED: "Periode absensi sudah dikunci.", LOCATION_INACCURATE: "Akurasi lokasi harus 350 meter atau lebih baik.",
    GEOFENCE_NOT_CONFIGURED: "Titik absensi lokasi kerja belum diatur HCGA.", OUTSIDE_GEOFENCE: "Anda berada di luar radius lokasi kerja.",
    INVALID_REQUEST: "Periksa rentang tanggal (maksimal 93 hari) atau data lokasi.", UNAUTHORIZED: "Sesi berakhir. Silakan masuk kembali.",
  };
  return error instanceof AuthApiError ? messages[error.code] ?? "Layanan kehadiran belum tersedia. Silakan coba lagi."
    : "Permintaan belum berhasil. Periksa koneksi dan izin lokasi, lalu coba lagi.";
}

export function attendanceLocation(geolocation: Geolocation | undefined, deviceClass: "desktop" | "mobile"): Promise<AttendanceLocation> {
  return new Promise((resolve, reject) => {
    if (!geolocation) { reject(new Error("LOCATION_UNAVAILABLE")); return; }
    geolocation.getCurrentPosition((position) => resolve({ latitude: position.coords.latitude,
      longitude: position.coords.longitude, accuracy_m: position.coords.accuracy, device_class: deviceClass }),
    () => reject(new Error("LOCATION_DENIED")), { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  });
}

export async function loadAttendance(client: StandaloneAuthClient, range?: { start: string; end: string }) {
  const today = await client.getAttendanceToday();
  const dates = range ?? { start: today.date.slice(0, 8) + "01", end: today.date };
  const history = await client.getAttendanceHistory(dates.start, dates.end);
  return { today, items: history.items, ...dates };
}
const time = (value: string | null) => value ? new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
}).format(new Date(value)) : "—";
const marks: Record<string, string> = { present: "H", late: "T", duty_outside: "DL", leave: "C", permit: "I", sick: "S", absent: "A", off: "L", holiday: "L" };

// `todayOnly`: on "Absensi Saya" the V17 period view (MyAttendancePeriodView) already
// shows the title, the six summary cards and the day grid, so this view renders only
// today's punch block there. Without it both summaries and both grids appeared twice.
export function AttendanceView({ today, items, loading, busy, error, start, end, onRange, onReload, onPunch, todayOnly = false }: {
  today: AttendanceToday | null; items: AttendanceItem[]; loading: boolean; busy: boolean; error: string;
  start: string; end: string; onRange: (key: "start" | "end", value: string) => void;
  onReload: () => void; onPunch: (action: "check-in" | "check-out") => void; todayOnly?: boolean;
}) {
  const counts = {
    present: items.filter((item) => item.status === "present").length,
    late: items.filter((item) => item.status === "late").length,
    duty: items.filter((item) => item.status === "duty_outside").length,
    leave: items.filter((item) => ["leave", "permit", "sick", "maternity_leave", "dispensation"].includes(item.status)).length,
    absent: items.filter((item) => item.status === "absent").length,
  };
  const summary = [["Total kehadiran", counts.present + counts.late + counts.duty], ["Hadir tepat waktu", counts.present],
    ["Terlambat", counts.late], ["Dinas luar", counts.duty], ["Izin/cuti/sakit", counts.leave], ["Absen", counts.absent]] as const;
  const byDate = new Map(items.map((item) => [item.attendance_date, item]));
  const dates: string[] = [];
  if (start && end) {
    const cursor = new Date(`${start}T00:00:00Z`);
    const finish = new Date(`${end}T00:00:00Z`);
    for (let index = 0; cursor <= finish && index < 93; index++) {
      dates.push(cursor.toISOString().slice(0, 10));
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
  }
  const tableRows = ([
    ["Status", (item: AttendanceItem | undefined) => item ? `${marks[item.status] ?? item.status}${item.is_corrected ? " *" : ""}` : ""],
    ["Jam masuk", (item: AttendanceItem | undefined) => item ? time(item.first_in) : ""],
    ["Jam pulang", (item: AttendanceItem | undefined) => item ? time(item.last_out) : ""],
  ] as const).map(([label, value]) => h("tr", { key: label }, h("th", {}, label),
    ...dates.map((date) => h("td", { key: date, className: byDate.get(date)?.status ?? "empty",
      title: byDate.get(date)?.calculation_note ?? byDate.get(date)?.status ?? "Belum ada data" }, value(byDate.get(date))))));
  return h("section", { className: `ess-detail-page standalone-attendance${todayOnly ? " attendance-today-only" : ""}` },
    !todayOnly && h("div", { className: "employee-titlebar" }, h("div", {}, h("p", { className: "eyebrow" }, "ABSENSI SAYA"),
      h("h1", {}, "Ringkasan kehadiran"), h("p", {}, "Lihat riwayat kehadiran dan jam kerja Anda."))),
    loading && h("p", { role: "status" }, "Memuat kehadiran…"), error && h("p", { role: "alert" }, error),
    !todayOnly && h("div", { className: "ess-summary-grid attendance-summary-detailed" }, ...summary.map(([label, value]) =>
      h("article", { key: label }, h("span", {}, label), h("strong", {}, `${value} hari`)))),
    h("h2", { className: "standalone-today-title" }, "Kehadiran Hari Ini"),
    today && h("div", { className: "period-source-banner" }, h("b", {}, "Kehadiran Hari Ini"),
      h("span", {}, `${today.date} · ${today.shift_name ?? "Belum ada shift tercatat"} · ${today.status ?? "Belum absen"} · Masuk ${time(today.first_in)} · Pulang ${time(today.last_out)}`)),
    h("div", { className: "standalone-attendance-actions" },
      h("button", { className: "primary-action", disabled: busy || loading || !today || Boolean(today.first_in), onClick: () => onPunch("check-in") }, "Check In"),
      h("button", { className: "outline-action", disabled: busy || loading || !today?.first_in || Boolean(today.last_out), onClick: () => onPunch("check-out") }, "Check Out")),
    h("p", { className: "standalone-attendance-note" }, "Absen memakai lokasi perangkat dan waktu server Asia/Jakarta."),
    ...(todayOnly ? [] : [
    h("div", { key: "history-title", className: "employee-titlebar" }, h("div", {}, h("p", { className: "eyebrow" }, "RIWAYAT ABSENSI"), h("h2", {}, "Riwayat Kehadiran"))),
    h("form", { className: "standalone-directory-filters standalone-attendance-range", onSubmit: (event: { preventDefault: () => void }) => { event.preventDefault(); onReload(); } },
      h("label", {}, "Dari", h("input", { type: "date", required: true, value: start, onChange: (event: { target: { value: string } }) => onRange("start", event.target.value) })),
      h("label", {}, "Sampai", h("input", { type: "date", required: true, value: end, onChange: (event: { target: { value: string } }) => onRange("end", event.target.value) })),
      h("button", { className: "outline-action", disabled: loading || busy }, "Muat / Coba lagi")),
    h("div", { className: "attendance-horizontal employee-attendance-detail" }, h("table", {},
      h("thead", {}, h("tr", {}, h("th", {}, "CATATAN"), ...dates.map((date) => h("th", { key: date, className: new Date(`${date}T00:00:00Z`).getUTCDay() === 0 ? "sunday" : "" },
        h("span", {}, new Intl.DateTimeFormat("id-ID", { weekday: "short", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`))), h("b", {}, date.slice(-2)))))),
      h("tbody", {}, ...tableRows))),
    h("div", { className: "attendance-legend" }, ...[["present", "Hadir"], ["late", "Terlambat"], ["duty_outside", "Dinas luar"], ["leave", "Cuti / izin / sakit"], ["absent", "Absen"]]
      .map(([status, label]) => h("span", { key: status }, h("i", { className: status }), label))),
    !loading && !items.length && h("p", {}, "Belum ada riwayat pada rentang ini.")]));
}

export function StandaloneAttendance({ onAuthError, todayOnly = false }: { onAuthError: (error: AuthApiError) => void; todayOnly?: boolean }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof loadAttendance>> | null>(null);
  const [start, setStart] = useState(""); const [end, setEnd] = useState("");
  const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  function fail(reason: unknown) {
    if (reason instanceof AuthApiError && (reason.status === 401 || reason.code === "PASSWORD_CHANGE_REQUIRED")) onAuthError(reason);
    else setError(attendanceMessage(reason));
  }
  useEffect(() => {
    let active = true;
    loadAttendance(standaloneAuthClient).then((result) => {
      if (active) { setData(result); setStart(result.start); setEnd(result.end); }
    }).catch((reason) => { if (active) fail(reason); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  async function reload() {
    setLoading(true); setError("");
    try { const result = await loadAttendance(standaloneAuthClient, start && end ? { start, end } : undefined);
      setData(result); setStart(result.start); setEnd(result.end);
    } catch (reason) { fail(reason); } finally { setLoading(false); }
  }
  async function punch(action: "check-in" | "check-out") {
    setBusy(true); setError("");
    try {
      const device = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? "mobile" : "desktop";
      const location = await attendanceLocation(navigator.geolocation, device);
      await standaloneAuthClient.punchAttendance(action, location);
      await reload();
    } catch (reason) { fail(reason); } finally { setBusy(false); }
  }
  return h(AttendanceView, { today: data?.today ?? null, items: data?.items ?? [], loading, busy, error, start, end, todayOnly,
    onRange: (key, value) => key === "start" ? setStart(value) : setEnd(value),
    onReload: () => { void reload(); }, onPunch: (action) => { void punch(action); } });
}
