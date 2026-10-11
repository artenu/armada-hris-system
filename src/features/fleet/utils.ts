// Extracted unchanged from FleetModule.tsx (frontend finalization).
import type { Workspace, ServiceOrderRow, AssetDocCatKey, UnitRow, DriverRow, DriverExportCol } from "./types";

export function formatPeriodLabel(startDate: string | null | undefined, endDate: string | null | undefined): string {
  if (!startDate || !endDate) return "-";
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  const coverMonth = end.toLocaleDateString("id-ID", { month: "long", year: "numeric" });
  const startLabel = start.toLocaleDateString("id-ID", { day: "numeric", month: "long" });
  const endLabel = end.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
  return `${coverMonth} (${startLabel} - ${endLabel})`;
}
export const EMPTY: Workspace = { drivers: [], units: [] };
export const DAMAGE_CATEGORY_LABEL: Record<string, string> = {
  TR: "Tire (Ban)", BR: "Brake (Rem)", SU: "Suspension", BH: "Bearing / Hub", AX: "Axle",
  CH: "Chassis", EL: "Electrical", EN: "Engine", TM: "Transmission", DF: "Differential",
  CL: "Cooling", AS: "Air System", OT: "Other",
};
export const SERVICE_STATUS_LABEL: Record<string, string> = { GOOD: "Baik", MONITOR: "Pantau", REPAIR: "Perlu Perbaikan", CRITICAL: "Kritis" };
export const REPAIR_STAGE_LABEL: Record<string, string> = { PENDING: "Pending", IN_PROGRESS: "Dikerjakan", DONE: "Selesai" };
export const REPAIR_STAGE_PILL_CLASS: Record<string, string> = { PENDING: "pending", IN_PROGRESS: "dikerjakan", DONE: "selesai" };
export function repairCountdownLabel(row: ServiceOrderRow): string {
  if (row.repair_stage === "PENDING") return row.estimated_hours ? `Estimasi ${row.estimated_hours} jam · belum mulai` : "Belum ada estimasi";
  if (row.repair_stage === "IN_PROGRESS") {
    if (!row.repair_started_at || !row.estimated_hours) return "Dikerjakan (tanpa estimasi)";
    const deadline = new Date(row.repair_started_at).getTime() + row.estimated_hours * 3600000;
    const diffMs = deadline - Date.now();
    const diffH = Math.floor(Math.abs(diffMs) / 3600000);
    const diffM = Math.floor((Math.abs(diffMs) % 3600000) / 60000);
    return diffMs >= 0 ? `Sisa ${diffH}j ${diffM}m` : `Lewat estimasi ${diffH}j ${diffM}m`;
  }
  if (row.repair_stage === "DONE" && row.repair_started_at && row.repair_finished_at && row.estimated_hours) {
    const deadline = new Date(row.repair_started_at).getTime() + row.estimated_hours * 3600000;
    const finished = new Date(row.repair_finished_at).getTime();
    return finished <= deadline ? "Selesai · tepat waktu" : "Selesai · telat";
  }
  return row.repair_finished_at ? `Selesai ${new Date(row.repair_finished_at).toLocaleString("id-ID")}` : "-";
}
export const REPAIR_STATUS_LABEL: Record<string, string> = { PENDING: "Pending", TERLAMBAT: "Terlambat", PROSES: "Proses", SELESAI: "Selesai" };
export const SCHEDULE_STATUS_LABEL: Record<string, string> = { PLANNED: "Terjadwal", DONE: "Selesai", SKIPPED_AUTO: "Digantikan", CANCELLED: "Dibatalkan" };
export const RESULT_STATUS_LABEL: Record<string, string> = { BAIK: "Baik", RM: "RM", RB: "RB", RUSAK: "Rusak", HILANG: "Tidak Ada" };
export const STATUS_CODE_TOOLTIP: Record<string, string> = { BAIK: "Kondisi baik / normal", RM: "Rusak Minor — rusak kecil, belum mengganggu operasional", RB: "Rusak Berat — rusak parah, perlu perbaikan segera", RUSAK: "Rusak / tidak berfungsi", HILANG: "Item tidak ada di unit" };
export const ASSET_DOC_AWARE_DAYS = 60;
export const ASSET_DOC_CATS: { key: AssetDocCatKey; label: string; no: keyof UnitRow | null; exp: keyof UnitRow; expLabel: string; extra: keyof UnitRow | null; extraLabel: string | null }[] = [
  { key: "stnk", label: "STNK", no: null, exp: "stnk_annual_tax_due", expLabel: "Pajak tahunan", extra: "stnk_five_year_expiry", extraLabel: "Fisik 5 tahun" },
  { key: "kirunit", label: "KIR unit", no: "kir_head_number", exp: "kir_head_expiry", expLabel: "Masa berlaku", extra: null, extraLabel: null },
  { key: "kirchassis", label: "KIR chassis", no: "kir_chassis_number", exp: "kir_chassis_expiry", expLabel: "Masa berlaku", extra: null, extraLabel: null },
  { key: "stid", label: "STID", no: "stid_number", exp: "stid_expiry", expLabel: "Masa berlaku", extra: null, extraLabel: null },
];
export function formatDMY(dateStr: string | null): string {
  if (!dateStr) return "—";
  const [y, m, d] = dateStr.split("-");
  if (!y || !m || !d) return dateStr;
  return `${d}-${m}-${y}`;
}
export function assetDocStatus(dateStr: string | null): { label: string; cls: string; countdown: string } {
  if (!dateStr) return { label: "Data belum lengkap", cls: "data_kosong", countdown: "—" };
  const today = new Date(nowLocalDate() + "T00:00:00");
  const target = new Date(dateStr + "T00:00:00");
  const diff = Math.round((target.getTime() - today.getTime()) / 86400000);
  if (diff < 0) return { label: "Kadaluarsa", cls: "overdue", countdown: `Lewat ${Math.abs(diff)} hari` };
  if (diff <= ASSET_DOC_AWARE_DAYS) return { label: "Segera berakhir", cls: "due_soon", countdown: `H-${diff}` };
  return { label: "Aktif", cls: "ok", countdown: `H-${diff}` };
}
export const TIRE_POSITIONS = [
  { code: "STEER-FL", label: "Kepala - Kemudi Depan Kiri", short: "Kemudi Kiri", group: "HEAD" as const }, { code: "STEER-FR", label: "Kepala - Kemudi Depan Kanan", short: "Kemudi Kanan", group: "HEAD" as const },
  { code: "HD-LI", label: "Kepala - As Belakang Kiri Dalam", short: "Dalam", group: "HEAD" as const }, { code: "HD-LO", label: "Kepala - As Belakang Kiri Luar", short: "Luar", group: "HEAD" as const },
  { code: "HD-RI", label: "Kepala - As Belakang Kanan Dalam", short: "Dalam", group: "HEAD" as const }, { code: "HD-RO", label: "Kepala - As Belakang Kanan Luar", short: "Luar", group: "HEAD" as const },
  { code: "TR-A1-LI", label: "Chassis As 1 - Kiri Dalam", short: "Dalam", group: "CHASSIS" as const, axle: 1 }, { code: "TR-A1-LO", label: "Chassis As 1 - Kiri Luar", short: "Luar", group: "CHASSIS" as const, axle: 1 },
  { code: "TR-A1-RI", label: "Chassis As 1 - Kanan Dalam", short: "Dalam", group: "CHASSIS" as const, axle: 1 }, { code: "TR-A1-RO", label: "Chassis As 1 - Kanan Luar", short: "Luar", group: "CHASSIS" as const, axle: 1 },
  { code: "TR-A2-LI", label: "Chassis As 2 - Kiri Dalam", short: "Dalam", group: "CHASSIS" as const, axle: 2 }, { code: "TR-A2-LO", label: "Chassis As 2 - Kiri Luar", short: "Luar", group: "CHASSIS" as const, axle: 2 },
  { code: "TR-A2-RI", label: "Chassis As 2 - Kanan Dalam", short: "Dalam", group: "CHASSIS" as const, axle: 2 }, { code: "TR-A2-RO", label: "Chassis As 2 - Kanan Luar", short: "Luar", group: "CHASSIS" as const, axle: 2 },
  { code: "TR-A3-LI", label: "Chassis As 3 - Kiri Dalam", short: "Dalam", group: "CHASSIS" as const, axle: 3 }, { code: "TR-A3-LO", label: "Chassis As 3 - Kiri Luar", short: "Luar", group: "CHASSIS" as const, axle: 3 },
  { code: "TR-A3-RI", label: "Chassis As 3 - Kanan Dalam", short: "Dalam", group: "CHASSIS" as const, axle: 3 }, { code: "TR-A3-RO", label: "Chassis As 3 - Kanan Luar", short: "Luar", group: "CHASSIS" as const, axle: 3 },
  { code: "SPARE-1", label: "Ban Serep", short: "Serep", group: "SPARE" as const },
];
export const MAX_TIRE_PSI = 120;
export const TIRE_PSI_OPTIONS = [60, 70, 80, 90, 100, 105, 110, 115, 120, 125, 130, 135, 140, 150];
export const TIRE_KONDISI_OPTIONS = [100, 90, 80, 75, 70, 60, 50, 40, 30, 20, 10];
export const TIRE_JENIS_OPTIONS = ["Original", "Vulkanisir"];
export const TIRE_EVENT_LABEL: Record<string, string> = {
  NEW_INSTALL: "Pasang Baru", ROTATE: "Rotasi Posisi", PATCH_REPAIR: "Tambal Ban",
  SENT_TO_RETREAD: "Kirim Vulkanisir", RETREAD_RETURNED: "Kembali dari Vulkanisir", SCRAP: "Scrap / Afkir",
};
export const TIRE_STATUS_LABEL: Record<string, string> = {
  NEW: "Baru", IN_SERVICE: "Terpasang", RETREAD_CANDIDATE: "Kandidat/Kirim Vulkanisir", RETREADED: "Hasil Vulkanisir", SCRAP: "Scrap",
};
export const DRIVER_STATUS_LABEL: Record<string, string> = { PROSES: "Proses bergabung", AKTIF: "Aktif", NONAKTIF: "Nonaktif" };
export const UNIT_STATUS_LABEL: Record<string, string> = { AKTIF: "Aktif", NONAKTIF: "Nonaktif", PERBAIKAN: "Perbaikan" };
export const ROSTER_ROLE_LABEL: Record<string, string> = { UNIT_TETAP: "Utama", SEREP: "Cadangan" };
export const RELATIONSHIP_FULL: Record<string, string> = { ORANG_TUA: "Orang Tua", SAUDARA_KANDUNG: "Saudara Kandung", ISTRI: "Istri", LAINNYA: "Lainnya" };
export const COMPLIANCE_LABEL: Record<string, string> = { OVERDUE: "Lewat jatuh tempo", DUE_SOON: "Segera jatuh tempo", OK: "Aman", DATA_KOSONG: "Data belum lengkap" };
export const DOC_ITEMS: { key: keyof DriverRow; label: string }[] = [
  { key: "doc_photo", label: "Pas foto 4x6 (2 lembar)" },
  { key: "doc_ktp", label: "Fotokopi KTP (2 lembar)" },
  { key: "doc_sim", label: "Fotokopi SIM B2 (2 lembar)" },
  { key: "doc_kk", label: "Fotokopi Kartu Keluarga (2 lembar)" },
  { key: "doc_guarantor_statement", label: "Surat Pernyataan Penanggung Jawab (FR.HCGA.09.11)" },
  { key: "doc_guarantor_ktp", label: "Fotokopi KTP Penanggung Jawab (2 lembar)" },
  { key: "doc_certification", label: "Sertifikasi pelatihan mengemudi (jika ada)" },
];
export function fmtIdDate(d: string | null | undefined): string {
  if (!d) return "";
  return new Date(`${d}T00:00:00`).toLocaleDateString("id-ID");
}
export const DRIVER_EXPORT_COLUMNS: DriverExportCol[] = [
  // Identitas
  { key: "driver_no", label: "No. Supir", group: "Identitas", get: d => d.driver_no || "" },
  { key: "nickname", label: "Nama Panggilan", group: "Identitas", get: d => d.nickname || "" },
  { key: "nik", label: "NIK", group: "Identitas", get: d => d.nik || "" },
  { key: "birth_place", label: "Tempat Lahir", group: "Identitas", get: d => d.birth_place || "" },
  { key: "birth_date", label: "Tanggal Lahir", group: "Identitas", get: d => fmtIdDate(d.birth_date) },
  { key: "bpjs_tk_number", label: "No. BPJS Ketenagakerjaan", group: "Identitas", get: d => d.bpjs_tk_number || "" },
  // Kontak
  { key: "phone_primary", label: "No. HP Utama", group: "Kontak", get: d => d.phone_primary || "" },
  { key: "phone_secondary", label: "No. HP Kedua", group: "Kontak", get: d => d.phone_secondary || "" },
  { key: "email", label: "Email", group: "Kontak", get: d => d.email || "" },
  { key: "domicile_address", label: "Alamat Domisili", group: "Kontak", get: d => d.domicile_address || "" },
  // Kelengkapan Mengemudi
  { key: "sim_b2_number", label: "No. SIM B2", group: "Kelengkapan Mengemudi", get: d => d.sim_b2_number || "" },
  { key: "sim_b2_expiry", label: "Masa Berlaku SIM", group: "Kelengkapan Mengemudi", get: d => fmtIdDate(d.sim_b2_expiry) },
  { key: "education_level", label: "Pendidikan Akhir", group: "Kelengkapan Mengemudi", get: d => d.education_level || "" },
  { key: "driving_experience", label: "Pengalaman Mengemudi", group: "Kelengkapan Mengemudi", get: d => d.driving_experience || "" },
  // Rekening Bank
  { key: "bank_name", label: "Nama Bank", group: "Rekening Bank", get: d => d.bank_name || "" },
  { key: "bank_account_number", label: "No. Rekening", group: "Rekening Bank", get: d => d.bank_account_number || "" },
  { key: "bank_account_holder", label: "Nama Pemilik Rekening", group: "Rekening Bank", get: d => d.bank_account_holder || "" },
  // Penugasan
  { key: "status", label: "Status", group: "Penugasan", get: d => DRIVER_STATUS_LABEL[d.status] || d.status },
  { key: "roster_group", label: "Grup Roster", group: "Penugasan", get: d => d.roster_group || "" },
  { key: "roster_role", label: "Peran", group: "Penugasan", get: d => ROSTER_ROLE_LABEL[d.roster_role] || d.roster_role },
  { key: "join_date", label: "Tanggal Bergabung", group: "Penugasan", get: d => fmtIdDate(d.join_date) },
  { key: "current_unit", label: "Unit Saat Ini", group: "Penugasan", get: d => d.current_unit?.plate_number || "" },
  // Seragam & APD
  { key: "uniform_size", label: "Ukuran Seragam", group: "Seragam & APD", get: d => d.uniform_size || "" },
  { key: "shoe_size", label: "Ukuran Sepatu", group: "Seragam & APD", get: d => d.shoe_size || "" },
  // Penanggung Jawab
  { key: "guarantor_name", label: "Nama Penanggung Jawab", group: "Penanggung Jawab", get: d => d.guarantor?.full_name || "" },
  { key: "guarantor_phone", label: "No. Telp Penanggung Jawab", group: "Penanggung Jawab", get: d => d.guarantor?.phone || "" },
];
export const DRIVER_EXPORT_GROUPS = Array.from(new Set(DRIVER_EXPORT_COLUMNS.map(c => c.group)));
export function addDaysISO(dateStr: string, days: number) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}
export const WEEKDAY_LABELS = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat"];
export function nowLocalDate() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function nowLocalDateTime() {
  const d = new Date();
  return `${nowLocalDate()}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
export function err(value: unknown) {
  if (value instanceof Error) return value.message;
  if (value && typeof value === "object") {
    const x = value as Record<string, unknown>;
    return [x.message, x.details, x.hint].filter(Boolean).join(" · ") || JSON.stringify(value);
  }
  return String(value || "Terjadi kesalahan");
}
export const EMPTY_DRIVER_FORM = {
  full_name: "", nickname: "", birth_place: "", birth_date: "", domicile_address: "", phone_primary: "", phone_secondary: "",
  nik: "", sim_b2_number: "", sim_b2_expiry: "", education_level: "", driving_experience: "",
  previous_work_history: "", training_certification: "", health_notes: "", reference_name: "", reference_phone: "",
  uniform_size: "", shoe_size: "", bpjs_tk_number: "",
  status: "PROSES", join_date: "", email: "", roster_group: "", roster_role: "UNIT_TETAP",
  bank_name: "", bank_account_number: "", bank_account_holder: "", notes: "",
  doc_photo: false, doc_ktp: false, doc_sim: false, doc_kk: false, doc_guarantor_statement: false, doc_guarantor_ktp: false, doc_certification: false,
};
export const EMPTY_GUARANTOR_FORM = { full_name: "", birth_place: "", birth_date: "", nik: "", address: "", phone: "", relationship: "" };
export const EMPTY_UNIT_FORM = {
  plate_number: "", unit_type: "", brand_model: "", year: "", status: "AKTIF", notes: "",
  chassis_number: "", chassis_length: "", ownership_entity: "", location: "",
  kir_head_number: "", kir_head_expiry: "", kir_chassis_number: "", kir_chassis_expiry: "",
  stid_number: "", stid_expiry: "", stnk_five_year_expiry: "", stnk_annual_tax_due: "", compliance_notes: "",
};
export function tireWearColor(pct: number | null | undefined) {
  if (pct == null) return "#c7ccd4";
  if (pct >= 0.8) return "#d32f2f";
  if (pct >= 0.5) return "#b08000";
  return "#0f6e56";
}
