import { AuthApiError } from "./api/client.ts";
export function operationMessage(error: unknown): string {
 const messages: Record<string,string> = { FORBIDDEN:"Anda tidak berwenang melakukan tindakan ini.", NOT_FOUND:"Pengajuan atau data kehadiran tidak ditemukan.",
 CORRECTION_ALREADY_PENDING:"Masih ada pengajuan koreksi aktif untuk tanggal ini.",
 ATTENDANCE_DAY_MISSING:"Belum ada catatan absensi pada tanggal ini, jadi belum bisa dikoreksi. Hubungi HCGA untuk input absensi manual.", ATTENDANCE_PERIOD_LOCKED:"Periode absensi sudah dikunci.",
 REQUEST_STATE_CONFLICT:"Status pengajuan sudah berubah. Muat ulang daftar.", MANAGER_REQUIRED:"Atasan langsung belum ditetapkan atau tidak aktif. Hubungi HCGA.",
 INSUFFICIENT_LEAVE_BALANCE:"Saldo cuti tidak mencukupi.", LEAVE_INTERVAL_OVERLAP:"Tanggal cuti/izin bertabrakan dengan pengajuan aktif atau yang sudah disetujui.", NO_WORK_DAYS:"Rentang hanya berisi hari OFF/libur.", ANNUAL_LEAVE_CROSSES_YEAR:"Pisahkan cuti tahunan lintas tahun menjadi dua pengajuan.",
 CORRECTION_TIME_INVALID:"Jam keluar harus setelah jam masuk.", CORRECTION_DATE_INVALID:"Tanggal koreksi belum tersedia.", TAKEOVER_REASON_REQUIRED:"Alasan ambil alih wajib diisi.",
 EMPLOYEE_NOT_LINKED:"Akun belum terhubung ke data karyawan.", REQUEST_TYPE_UNAVAILABLE:"Jenis layanan tidak tersedia.", INVALID_REQUEST:"Periksa kembali data pengajuan.",
 UNAUTHORIZED:"Sesi berakhir. Silakan masuk kembali." };
 return error instanceof AuthApiError ? messages[error.code] ?? "Layanan belum tersedia. Silakan coba lagi." : "Tidak dapat menghubungi layanan. Silakan coba lagi.";
}
// Indonesian labels for the raw enum values the API returns (request_status and
// attendance_day_status). Unknown values fall back to the raw value.
// Same wording as approvalStatus() used by Persetujuan and Layanan Saya.
const REQUEST_STATUS_LABEL: Record<string, string> = { draft: "Draft", submitted: "Menunggu", in_review: "Diproses", approved: "Disetujui",
 rejected: "Ditolak", cancelled: "Dibatalkan", expired: "Kedaluwarsa" };
const ATTENDANCE_STATUS_LABEL: Record<string, string> = { present: "Hadir", late: "Terlambat", absent: "Absen", leave: "Cuti", permit: "Izin",
 sick: "Sakit", holiday: "Libur", off: "Off", duty_outside: "Dinas luar", maternity_leave: "Cuti melahirkan", dispensation: "Dispensasi", paid_off: "Off dibayar" };
export const requestStatusLabel = (status: string | null | undefined) => status ? REQUEST_STATUS_LABEL[status] ?? status : "—";
export const attendanceStatusLabel = (status: string | null | undefined) => status ? ATTENDANCE_STATUS_LABEL[status] ?? status : "—";
// "2026-10-08T08:05:00+07:00" -> "08.05" (Jakarta time); unparseable values are shown as-is.
export const clockTime = (value: string | null | undefined) => {
 if (!value) return "—";
 const date = new Date(value);
 return Number.isNaN(date.getTime()) ? value : date.toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" });
};
// "2026-12-01T15:53:10+07:00" -> "1 Des 2026 15.53" (Jakarta time) for audit trails.
export const dateTimeLabel = (value: string | null | undefined) => {
 if (!value) return "—";
 const date = new Date(value);
 return Number.isNaN(date.getTime()) ? value : date.toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};
// One audit-trail line: when · what (Indonesian status label where known) · note.
export const timelineLine = (item: { at: string; event: string; note: string | null }) =>
 [dateTimeLabel(item.at), requestStatusLabel(item.event), item.note].filter(Boolean).join(" · ");
export const jakartaDate = () => new Date(Date.now()+7*3600000).toISOString().slice(0,10);
export const formValues = (event: { currentTarget: HTMLFormElement; preventDefault(): void }) => {
 event.preventDefault(); return Object.fromEntries(new FormData(event.currentTarget).entries()) as Record<string,string>;
};
