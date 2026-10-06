import { createElement as h, useEffect, useState } from "react";
import { AuthApiError, standaloneAuthClient, type StandaloneAuthClient, type AttendanceToday, type AttendanceItem, type AttendanceLocation } from "./apiClient.ts";

export function attendanceMessage(error: unknown): string {
  const messages: Record<string, string> = {
    EMPLOYEE_NOT_LINKED: "Akun belum terhubung ke data karyawan.",
    ALREADY_CHECKED_IN: "Jam masuk hari ini sudah tercatat.",
    ALREADY_CHECKED_OUT: "Jam pulang hari ini sudah tercatat.",
    CHECK_IN_REQUIRED: "Jam masuk hari ini belum tersedia.",
    ATTENDANCE_PERIOD_LOCKED: "Periode absensi sudah dikunci.",
    LOCATION_INACCURATE: "Akurasi lokasi harus 350 meter atau lebih baik.",
    GEOFENCE_NOT_CONFIGURED: "Titik absensi lokasi kerja belum diatur HCGA.",
    OUTSIDE_GEOFENCE: "Anda berada di luar radius lokasi kerja.",
    INVALID_REQUEST: "Periksa rentang tanggal (maksimal 93 hari) atau data lokasi.",
    UNAUTHORIZED: "Sesi berakhir. Silakan masuk kembali.",
  };
  return error instanceof AuthApiError ? messages[error.code] ?? "Layanan kehadiran belum tersedia. Silakan coba lagi."
    : "Permintaan belum berhasil. Periksa koneksi dan izin lokasi, lalu coba lagi.";
}

export function attendanceLocation(geolocation: Geolocation | undefined, deviceClass: "desktop" | "mobile"): Promise<AttendanceLocation> {
  return new Promise((resolve, reject) => {
    if (!geolocation) { reject(new Error("LOCATION_UNAVAILABLE")); return; }
    geolocation.getCurrentPosition(position => resolve({ latitude: position.coords.latitude,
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

export function AttendanceView({ today, items, loading, busy, error, start, end, onRange, onReload, onPunch }: {
  today: AttendanceToday | null; items: AttendanceItem[]; loading: boolean; busy: boolean; error: string;
  start: string; end: string; onRange: (key: "start" | "end", value: string) => void;
  onReload: () => void; onPunch: (action: "check-in" | "check-out") => void;
}) {
  return h("div", {}, h("h1", {}, "Kehadiran Hari Ini"),
    loading && h("p", { role: "status" }, "Memuat kehadiran…"),
    error && h("p", { role: "alert" }, error),
    today && h("dl", { className: "standalone-attendance-facts" },
      ...Object.entries({ Tanggal: today.date, "Zona waktu": today.timezone, Shift: today.shift_name ?? "Belum ada shift tercatat",
        "Jam Masuk": time(today.first_in), "Jam Keluar": time(today.last_out), Status: today.status ?? "Belum absen" })
        .map(([label, value]) => h("div", { key: label }, h("dt", {}, label), h("dd", {}, value)))),
    h("div", { className: "standalone-attendance-actions" },
      h("button", { disabled: busy || loading || !today || Boolean(today.first_in), onClick: () => onPunch("check-in") }, "Check In"),
      h("button", { disabled: busy || loading || !today?.first_in || Boolean(today.last_out), onClick: () => onPunch("check-out") }, "Check Out")),
    h("p", {}, "Absen memakai lokasi perangkat dan waktu server Asia/Jakarta."),
    h("h2", {}, "Riwayat Kehadiran"),
    h("form", { className: "standalone-directory-filters", onSubmit: (event: { preventDefault: () => void }) => { event.preventDefault(); onReload(); } },
      h("label", {}, "Dari", h("input", { type: "date", required: true, value: start, onChange: (event: { target: { value: string } }) => onRange("start", event.target.value) })),
      h("label", {}, "Sampai", h("input", { type: "date", required: true, value: end, onChange: (event: { target: { value: string } }) => onRange("end", event.target.value) })),
      h("button", { className: "secondary", disabled: loading || busy }, "Muat / Coba lagi")),
    h("div", { className: "standalone-directory-table-wrap" }, h("table", { className: "standalone-directory-table" },
      h("thead", {}, h("tr", {}, ...["Tanggal", "Shift", "Jam Masuk", "Jam Keluar", "Status"].map(label => h("th", { key: label }, label)))),
      h("tbody", {}, ...items.map(item => h("tr", { key: item.attendance_date },
        h("td", {}, item.attendance_date), h("td", {}, item.shift_name ?? "—"), h("td", {}, time(item.first_in)),
        h("td", {}, time(item.last_out)), h("td", {}, item.status, item.is_corrected && " (dikoreksi)")))))),
    !loading && !items.length && h("p", {}, "Belum ada riwayat pada rentang ini."));
}

export function StandaloneAttendance({ onAuthError }: { onAuthError: (error: AuthApiError) => void }) {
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
    loadAttendance(standaloneAuthClient).then(result => {
      if (active) { setData(result); setStart(result.start); setEnd(result.end); }
    }).catch(reason => { if (active) fail(reason); }).finally(() => { if (active) setLoading(false); });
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
  return h(AttendanceView, { today: data?.today ?? null, items: data?.items ?? [], loading, busy, error, start, end,
    onRange: (key, value) => key === "start" ? setStart(value) : setEnd(value),
    onReload: () => { void reload(); }, onPunch: action => { void punch(action); } });
}
