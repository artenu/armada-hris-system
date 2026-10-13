import { AuthApiError } from "./api/client.ts";
export function operationMessage(error: unknown): string {
 const messages: Record<string,string> = { FORBIDDEN:"Anda tidak berwenang melakukan tindakan ini.", NOT_FOUND:"Pengajuan atau data kehadiran tidak ditemukan.",
 CORRECTION_ALREADY_PENDING:"Masih ada pengajuan koreksi aktif untuk tanggal ini.", ATTENDANCE_PERIOD_LOCKED:"Periode absensi sudah dikunci.",
 REQUEST_STATE_CONFLICT:"Status pengajuan sudah berubah. Muat ulang daftar.", MANAGER_REQUIRED:"Atasan langsung belum ditetapkan atau tidak aktif. Hubungi HCGA.",
 INSUFFICIENT_LEAVE_BALANCE:"Saldo cuti tidak mencukupi.", LEAVE_INTERVAL_OVERLAP:"Tanggal cuti/izin bertabrakan dengan pengajuan aktif atau yang sudah disetujui.", NO_WORK_DAYS:"Rentang hanya berisi hari OFF/libur.", ANNUAL_LEAVE_CROSSES_YEAR:"Pisahkan cuti tahunan lintas tahun menjadi dua pengajuan.",
 CORRECTION_TIME_INVALID:"Jam keluar harus setelah jam masuk.", CORRECTION_DATE_INVALID:"Tanggal koreksi belum tersedia.", TAKEOVER_REASON_REQUIRED:"Alasan ambil alih wajib diisi.",
 EMPLOYEE_NOT_LINKED:"Akun belum terhubung ke data karyawan.", REQUEST_TYPE_UNAVAILABLE:"Jenis layanan tidak tersedia.", INVALID_REQUEST:"Periksa kembali data pengajuan.",
 UNAUTHORIZED:"Sesi berakhir. Silakan masuk kembali." };
 return error instanceof AuthApiError ? messages[error.code] ?? "Layanan belum tersedia. Silakan coba lagi." : "Tidak dapat menghubungi layanan. Silakan coba lagi.";
}
export const jakartaDate = () => new Date(Date.now()+7*3600000).toISOString().slice(0,10);
export const formValues = (event: { currentTarget: HTMLFormElement; preventDefault(): void }) => {
 event.preventDefault(); return Object.fromEntries(new FormData(event.currentTarget).entries()) as Record<string,string>;
};
