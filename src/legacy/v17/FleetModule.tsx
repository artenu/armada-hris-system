"use client";
import { FormEvent, ReactNode, useMemo, useState, useEffect, useRef } from "react";
import { supabase } from "./supabase";
import { buildBiodataPdfBlob, fieldDate } from "../../lib/documents/biodataPdf";
import PdfBiodataViewer from "../../components/PdfBiodataViewer";
import { buildFleetComplianceReportPdf, FleetReportRow } from "../../lib/documents/fleetReportPdf";
import { buildServiceOrdersReportPdf, ServiceReportRow } from "../../lib/documents/serviceReportPdf";
import { buildFleetInspectionFormPdf } from "../../lib/documents/fleetInspectionFormPdf";
import { buildFleetInspectionSummaryPdf, InspectionSummaryRow } from "../../lib/documents/fleetInspectionSummaryPdf";
import { loadChartJs } from "../../lib/chartLoader";
import { loadXlsxLib } from "../../lib/xlsxLoader";
import { buildDriverHandoverPdf, buildDriverPartnerStatementPdf, buildDriverPartnerDataPdf, buildDriverGuarantorStatementPdf } from "../../lib/documents/driverDocsPdf";
import { buildDriverExportPdf } from "../../lib/documents/driverExportPdf";

function formatPeriodLabel(startDate: string | null | undefined, endDate: string | null | undefined): string {
  if (!startDate || !endDate) return "-";
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  const coverMonth = end.toLocaleDateString("id-ID", { month: "long", year: "numeric" });
  const startLabel = start.toLocaleDateString("id-ID", { day: "numeric", month: "long" });
  const endLabel = end.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
  return `${coverMonth} (${startLabel} - ${endLabel})`;
}

type Guarantor = {
  id?: string;
  full_name: string | null;
  birth_place: string | null;
  birth_date: string | null;
  nik: string | null;
  address: string | null;
  phone: string | null;
  relationship: "ORANG_TUA" | "SAUDARA_KANDUNG" | "ISTRI" | "LAINNYA" | null;
};

type CurrentUnitRef = { unit_id: string; unit_no: string; plate_number: string; unit_type: string | null; chassis_length: "PENDEK" | "PANJANG" | null; assigned_start: string } | null;
type CurrentDriverRef = { driver_id: string; driver_no: string; full_name: string; roster_role: "UNIT_TETAP" | "SEREP" | null; assigned_start: string } | null;

type DriverRow = {
  id: string;
  driver_no: string;
  full_name: string;
  birth_place: string | null;
  birth_date: string | null;
  domicile_address: string | null;
  phone_primary: string | null;
  phone_secondary: string | null;
  nik: string | null;
  sim_b2_number: string | null;
  sim_b2_expiry: string | null;
  education_level: string | null;
  driving_experience: string | null;
  previous_work_history: string | null;
  training_certification: string | null;
  health_notes: string | null;
  reference_name: string | null;
  reference_phone: string | null;
  uniform_size: string | null;
  shoe_size: string | null;
  bpjs_tk_number: string | null;
  status: "PROSES" | "AKTIF" | "NONAKTIF";
  join_date: string | null;
  nickname: string | null;
  email: string | null;
  roster_group: string | null;
  roster_role: "UNIT_TETAP" | "SEREP";
  bank_name: string | null;
  bank_account_number: string | null;
  bank_account_holder: string | null;
  doc_photo: boolean;
  doc_ktp: boolean;
  doc_sim: boolean;
  doc_kk: boolean;
  doc_guarantor_statement: boolean;
  doc_guarantor_ktp: boolean;
  doc_certification: boolean;
  notes: string | null;
  guarantor: Guarantor | null;
  current_unit: CurrentUnitRef;
};

type UnitRow = {
  id: string;
  unit_no: string;
  plate_number: string;
  unit_type: string | null;
  brand_model: string | null;
  year: number | null;
  status: "AKTIF" | "NONAKTIF" | "PERBAIKAN";
  notes: string | null;
  chassis_number: string | null;
  chassis_length: "PENDEK" | "PANJANG" | null;
  ownership_entity: string | null;
  location: string | null;
  kir_head_number: string | null;
  kir_head_expiry: string | null;
  kir_chassis_number: string | null;
  kir_chassis_expiry: string | null;
  stid_number: string | null;
  stid_expiry: string | null;
  stnk_five_year_expiry: string | null;
  stnk_annual_tax_due: string | null;
  compliance_notes: string | null;
  compliance_status: "OVERDUE" | "DUE_SOON" | "OK" | "DATA_KOSONG";
  roster_group: string | null;
  current_driver: CurrentDriverRef;
};

type Workspace = { drivers: DriverRow[]; units: UnitRow[] };
const EMPTY: Workspace = { drivers: [], units: [] };

type AssetDocumentRow = {
  id: string;
  owner_type: "UNIT" | "DRIVER" | "ASSET";
  owner_id: string;
  owner_label: string | null;
  doc_type: string;
  doc_number: string | null;
  issued_date: string | null;
  expiry_date: string | null;
  file_path: string | null;
  file_name: string | null;
  notes: string | null;
  status: "BERLAKU" | "SEGERA_HABIS" | "KEDALUWARSA" | "TANPA_TANGGAL";
  created_at: string;
};

type DamageTypeRow = { id: string; category_code: string; damage_name: string; is_active: boolean };

const DAMAGE_CATEGORY_LABEL: Record<string, string> = {
  TR: "Tire (Ban)", BR: "Brake (Rem)", SU: "Suspension", BH: "Bearing / Hub", AX: "Axle",
  CH: "Chassis", EL: "Electrical", EN: "Engine", TM: "Transmission", DF: "Differential",
  CL: "Cooling", AS: "Air System", OT: "Other",
};

type ServicePartRow = { id?: string; part_name: string; qty: number; unit_cost: number | null };
type ServiceMechanicRow = { id?: string; employee_id?: string | null; mechanic_name: string; role_note: string | null };

type ServiceOrderRow = {
  id: string;
  service_no: string;
  unit_id: string;
  plate_number: string | null;
  km_current: number | null;
  service_date: string;
  service_type: "PREVENTIVE" | "CORRECTIVE";
  category_code: string | null;
  damage_type_id: string | null;
  damage_name: string | null;
  complaint: string | null;
  finding: string | null;
  root_cause: string | null;
  km_in: number | null;
  repair_started_at: string | null;
  repair_finished_at: string | null;
  downtime_hours: number | null;
  vendor_or_workshop: string | null;
  cost: number | null;
  next_inspection_due: string | null;
  next_service_due: string | null;
  status: "GOOD" | "MONITOR" | "REPAIR" | "CRITICAL";
  notes: string | null;
  kpi_evidence_recorded: boolean;
  repair_stage: "PENDING" | "IN_PROGRESS" | "DONE";
  parts_ready: boolean;
  estimated_hours: number | null;
  parts: ServicePartRow[];
  mechanics: ServiceMechanicRow[];
};

const SERVICE_STATUS_LABEL: Record<string, string> = { GOOD: "Baik", MONITOR: "Pantau", REPAIR: "Perlu Perbaikan", CRITICAL: "Kritis" };
const REPAIR_STAGE_LABEL: Record<string, string> = { PENDING: "Pending", IN_PROGRESS: "Dikerjakan", DONE: "Selesai" };
const REPAIR_STAGE_PILL_CLASS: Record<string, string> = { PENDING: "pending", IN_PROGRESS: "dikerjakan", DONE: "selesai" };
function repairCountdownLabel(row: ServiceOrderRow): string {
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

type ServiceCardRow = {
  unit_id: string; plate_number: string; unit_no: string; chassis_length: string | null; status: string;
  total_service: number; last_service_date: string | null; pending_findings: number; tires_needing_attention: number;
};
type RepairFindingRow = {
  id: string; unit_id: string; plate_number: string; description: string; damage_name: string | null;
  severity: string; planned_repair_date: string; linked_service_order_id: string | null;
  repair_status: "PENDING" | "TERLAMBAT" | "PROSES" | "SELESAI";
};
const REPAIR_STATUS_LABEL: Record<string, string> = { PENDING: "Pending", TERLAMBAT: "Terlambat", PROSES: "Proses", SELESAI: "Selesai" };

type ScheduleItemRow = {
  id: string; unit_id: string; plate_number: string; scheduled_date: string; slot_no: number;
  assigned_mechanic_id: string | null; assigned_mechanic_name: string | null; status: string; source: string; notes: string | null;
};
type ChecklistItemRow = { id: string; category: string; section_code: string; section_label: string; item_name: string; is_mandatory: boolean };
type MechanicOption = { id: string; full_name: string; employee_no: string | null };
type InspectionFormData = {
  id: string; unit_id: string; plate_number: string; chassis_length: string | null; inspection_date: string;
  check_time: string | null; odometer_km: number | null; location: string | null;
  driver_id: string | null; driver_name: string | null; mechanic_id: string | null; mechanic_name: string | null;
  surveyor_id: string | null; surveyor_name: string | null; status: string;
  results: { item_id: string; result_status: string; notes: string | null }[];
  tire_readings: { position_code: string; mechanic_condition_pct: number | null; pressure_psi_before: number | null; notes: string | null; jenis_ban: string | null; brand: string | null; serial_number: string | null; manufacture_year: number | null }[];
  battery_readings: { position_label: string; condition_status: string; notes: string | null }[];
  findings: { id?: string; description: string; damage_type_id: string | null; severity: string; planned_repair_date: string | null }[];
  checklist_items: ChecklistItemRow[];
};
const SCHEDULE_STATUS_LABEL: Record<string, string> = { PLANNED: "Terjadwal", DONE: "Selesai", SKIPPED_AUTO: "Digantikan", CANCELLED: "Dibatalkan" };
const RESULT_STATUS_LABEL: Record<string, string> = { BAIK: "Baik", RM: "RM", RB: "RB", RUSAK: "Rusak", HILANG: "Tidak Ada" };
const STATUS_CODE_TOOLTIP: Record<string, string> = { BAIK: "Kondisi baik / normal", RM: "Rusak Minor — rusak kecil, belum mengganggu operasional", RB: "Rusak Berat — rusak parah, perlu perbaikan segera", RUSAK: "Rusak / tidak berfungsi", HILANG: "Item tidak ada di unit" };

const ASSET_DOC_AWARE_DAYS = 60;
type AssetDocCatKey = "stnk" | "kirunit" | "kirchassis" | "stid";
const ASSET_DOC_CATS: { key: AssetDocCatKey; label: string; no: keyof UnitRow | null; exp: keyof UnitRow; expLabel: string; extra: keyof UnitRow | null; extraLabel: string | null }[] = [
  { key: "stnk", label: "STNK", no: null, exp: "stnk_annual_tax_due", expLabel: "Pajak tahunan", extra: "stnk_five_year_expiry", extraLabel: "Fisik 5 tahun" },
  { key: "kirunit", label: "KIR unit", no: "kir_head_number", exp: "kir_head_expiry", expLabel: "Masa berlaku", extra: null, extraLabel: null },
  { key: "kirchassis", label: "KIR chassis", no: "kir_chassis_number", exp: "kir_chassis_expiry", expLabel: "Masa berlaku", extra: null, extraLabel: null },
  { key: "stid", label: "STID", no: "stid_number", exp: "stid_expiry", expLabel: "Masa berlaku", extra: null, extraLabel: null },
];
function formatDMY(dateStr: string | null): string {
  if (!dateStr) return "—";
  const [y, m, d] = dateStr.split("-");
  if (!y || !m || !d) return dateStr;
  return `${d}-${m}-${y}`;
}
function assetDocStatus(dateStr: string | null): { label: string; cls: string; countdown: string } {
  if (!dateStr) return { label: "Data belum lengkap", cls: "data_kosong", countdown: "—" };
  const today = new Date(nowLocalDate() + "T00:00:00");
  const target = new Date(dateStr + "T00:00:00");
  const diff = Math.round((target.getTime() - today.getTime()) / 86400000);
  if (diff < 0) return { label: "Kadaluarsa", cls: "overdue", countdown: `Lewat ${Math.abs(diff)} hari` };
  if (diff <= ASSET_DOC_AWARE_DAYS) return { label: "Segera berakhir", cls: "due_soon", countdown: `H-${diff}` };
  return { label: "Aktif", cls: "ok", countdown: `H-${diff}` };
}

type TireRow = {
  id: string;
  tire_id_code: string;
  brand: string | null;
  tire_type: string | null;
  size: string | null;
  serial_number: string | null;
  purchase_date: string | null;
  purchase_price: number | null;
  tread_depth_new_mm: number | null;
  tread_min_mm: number;
  expected_life_km: number;
  retread_count: number;
  repair_count: number;
  status: "NEW" | "IN_SERVICE" | "RETREAD_CANDIDATE" | "RETREADED" | "SCRAP";
  scrap_reason: string | null;
  notes: string | null;
  current_unit_id: string | null;
  current_plate_number: string | null;
  current_position_code: string | null;
  current_mounted_at: string | null;
  current_km_in: number | null;
  last_tread_depth_mm: number | null;
  last_inspected_at: string | null;
  last_km_at_inspection: number | null;
  wear_pct_tapak: number | null;
  wear_pct_km: number | null;
};

const TIRE_POSITIONS = [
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
const MAX_TIRE_PSI = 120;
const TIRE_PSI_OPTIONS = [60, 70, 80, 90, 100, 105, 110, 115, 120, 125, 130, 135, 140, 150];
const TIRE_KONDISI_OPTIONS = [100, 90, 80, 75, 70, 60, 50, 40, 30, 20, 10];
const TIRE_JENIS_OPTIONS = ["Original", "Vulkanisir"];
const TIRE_EVENT_LABEL: Record<string, string> = {
  NEW_INSTALL: "Pasang Baru", ROTATE: "Rotasi Posisi", PATCH_REPAIR: "Tambal Ban",
  SENT_TO_RETREAD: "Kirim Vulkanisir", RETREAD_RETURNED: "Kembali dari Vulkanisir", SCRAP: "Scrap / Afkir",
};
const TIRE_STATUS_LABEL: Record<string, string> = {
  NEW: "Baru", IN_SERVICE: "Terpasang", RETREAD_CANDIDATE: "Kandidat/Kirim Vulkanisir", RETREADED: "Hasil Vulkanisir", SCRAP: "Scrap",
};

const DRIVER_STATUS_LABEL: Record<string, string> = { PROSES: "Proses bergabung", AKTIF: "Aktif", NONAKTIF: "Nonaktif" };
const UNIT_STATUS_LABEL: Record<string, string> = { AKTIF: "Aktif", NONAKTIF: "Nonaktif", PERBAIKAN: "Perbaikan" };
const ROSTER_ROLE_LABEL: Record<string, string> = { UNIT_TETAP: "Utama", SEREP: "Cadangan" };
const RELATIONSHIP_FULL: Record<string, string> = { ORANG_TUA: "Orang Tua", SAUDARA_KANDUNG: "Saudara Kandung", ISTRI: "Istri", LAINNYA: "Lainnya" };
const COMPLIANCE_LABEL: Record<string, string> = { OVERDUE: "Lewat jatuh tempo", DUE_SOON: "Segera jatuh tempo", OK: "Aman", DATA_KOSONG: "Data belum lengkap" };
const DOC_ITEMS: { key: keyof DriverRow; label: string }[] = [
  { key: "doc_photo", label: "Pas foto 4x6 (2 lembar)" },
  { key: "doc_ktp", label: "Fotokopi KTP (2 lembar)" },
  { key: "doc_sim", label: "Fotokopi SIM B2 (2 lembar)" },
  { key: "doc_kk", label: "Fotokopi Kartu Keluarga (2 lembar)" },
  { key: "doc_guarantor_statement", label: "Surat Pernyataan Penanggung Jawab (FR.HCGA.09.11)" },
  { key: "doc_guarantor_ktp", label: "Fotokopi KTP Penanggung Jawab (2 lembar)" },
  { key: "doc_certification", label: "Sertifikasi pelatihan mengemudi (jika ada)" },
];

function fmtIdDate(d: string | null | undefined): string {
  if (!d) return "";
  return new Date(`${d}T00:00:00`).toLocaleDateString("id-ID");
}

type DriverExportCol = { key: string; label: string; group: string; get: (d: DriverRow) => string };
const DRIVER_EXPORT_COLUMNS: DriverExportCol[] = [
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
const DRIVER_EXPORT_GROUPS = Array.from(new Set(DRIVER_EXPORT_COLUMNS.map(c => c.group)));

function addDaysISO(dateStr: string, days: number) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}
const WEEKDAY_LABELS = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat"];
function nowLocalDate() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function nowLocalDateTime() {
  const d = new Date();
  return `${nowLocalDate()}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function err(value: unknown) {
  if (value instanceof Error) return value.message;
  if (value && typeof value === "object") {
    const x = value as Record<string, unknown>;
    return [x.message, x.details, x.hint].filter(Boolean).join(" · ") || JSON.stringify(value);
  }
  return String(value || "Terjadi kesalahan");
}

const EMPTY_DRIVER_FORM = {
  full_name: "", nickname: "", birth_place: "", birth_date: "", domicile_address: "", phone_primary: "", phone_secondary: "",
  nik: "", sim_b2_number: "", sim_b2_expiry: "", education_level: "", driving_experience: "",
  previous_work_history: "", training_certification: "", health_notes: "", reference_name: "", reference_phone: "",
  uniform_size: "", shoe_size: "", bpjs_tk_number: "",
  status: "PROSES", join_date: "", email: "", roster_group: "", roster_role: "UNIT_TETAP",
  bank_name: "", bank_account_number: "", bank_account_holder: "", notes: "",
  doc_photo: false, doc_ktp: false, doc_sim: false, doc_kk: false, doc_guarantor_statement: false, doc_guarantor_ktp: false, doc_certification: false,
};
const EMPTY_GUARANTOR_FORM = { full_name: "", birth_place: "", birth_date: "", nik: "", address: "", phone: "", relationship: "" };
const EMPTY_UNIT_FORM = {
  plate_number: "", unit_type: "", brand_model: "", year: "", status: "AKTIF", notes: "",
  chassis_number: "", chassis_length: "", ownership_entity: "", location: "",
  kir_head_number: "", kir_head_expiry: "", kir_chassis_number: "", kir_chassis_expiry: "",
  stid_number: "", stid_expiry: "", stnk_five_year_expiry: "", stnk_annual_tax_due: "", compliance_notes: "",
};

function IconEdit() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}
function IconCheck() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}
function IconPower() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2v6" />
      <path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
    </svg>
  );
}
function IconPlus() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}
function IconWrench() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.16-3.16a5 5 0 0 1-6.63 6.63L7.7 19.3a1.5 1.5 0 0 1-2.12-2.12l7.53-7.53a5 5 0 0 1 6.63-6.63L16.5 6.5Z" />
    </svg>
  );
}
function IconEye() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}
function IconDownload() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <path d="M7 10l5 5 5-5" />
      <path d="M12 15V3" />
    </svg>
  );
}
function IconFileText() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
      <path d="M14 2v6h6" />
      <path d="M9 13h6M9 17h6M9 9h1" />
    </svg>
  );
}
function IconTrash() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 6h18" />
      <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </svg>
  );
}
function IconSave() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z" />
      <path d="M17 21v-8H7v8" />
      <path d="M7 3v5h8" />
    </svg>
  );
}
function IconSend() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 2 11 13" />
      <path d="M22 2 15 22l-4-9-9-4Z" />
    </svg>
  );
}
function IconChevronLeft() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M15 18l-6-6 6-6" />
    </svg>
  );
}
function IconChevronRight() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 18l6-6-6-6" />
    </svg>
  );
}
function KmInput({ value, onChange, required, placeholder }: { value: string; onChange: (v: string) => void; required?: boolean; placeholder?: string }) {
  const formatted = value ? Number(value).toLocaleString("id-ID") : "";
  return (
    <input
      type="text"
      inputMode="numeric"
      value={formatted}
      placeholder={placeholder || "0"}
      required={required}
      onChange={e => onChange(e.target.value.replace(/[^0-9]/g, ""))}
    />
  );
}

function ActionIcon({ title, danger, onClick, disabled, children }: { title: string; danger?: boolean; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button type="button" className={`fleet-icon-btn${danger ? " danger" : ""}`} title={title} aria-label={title} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

function tireWearColor(pct: number | null | undefined) {
  if (pct == null) return "#c7ccd4";
  if (pct >= 0.8) return "#d32f2f";
  if (pct >= 0.5) return "#b08000";
  return "#0f6e56";
}
function TirePositionDiagram({ tires, onPick }: { tires: TireRow[]; onPick: (pos: string) => void }) {
  const byPos: Record<string, TireRow> = {};
  for (const t of tires) if (t.current_position_code) byPos[t.current_position_code] = t;
  function dot(code: string, cx: number, cy: number) {
    const t = byPos[code];
    return (
      <g key={code} onClick={() => onPick(code)} style={{ cursor: "pointer" }}>
        <circle cx={cx} cy={cy} r={8} fill={tireWearColor(t?.wear_pct_tapak)} />
        <title>{code}{t ? ` · ${t.tire_id_code} · ${t.wear_pct_tapak != null ? `${(t.wear_pct_tapak * 100).toFixed(0)}%` : "-"}` : " · kosong"}</title>
      </g>
    );
  }
  return (
    <svg viewBox="0 0 220 400" width="220" height="400" className="tire-diagram">
      <rect x="60" y="4" width="100" height="146" rx="8" fill="#eef1f5" />
      <text x="110" y="17" textAnchor="middle" fontSize="8" fontWeight="800" fill="#5c6b80">KEPALA (HEAD UNIT)</text>
      <rect x="85" y="22" width="50" height="26" rx="6" fill="#e5e7eb" />
      {dot("STEER-FL", 70, 34)}{dot("STEER-FR", 150, 34)}
      <text x="18" y="80" textAnchor="middle" fontSize="7" fontWeight="800" fill="#8592a3">LUAR</text>
      <text x="50" y="80" textAnchor="middle" fontSize="7" fontWeight="800" fill="#8592a3">DALAM</text>
      <text x="170" y="80" textAnchor="middle" fontSize="7" fontWeight="800" fill="#8592a3">DALAM</text>
      <text x="202" y="80" textAnchor="middle" fontSize="7" fontWeight="800" fill="#8592a3">LUAR</text>
      {dot("HD-LO", 18, 100)}{dot("HD-LI", 50, 100)}{dot("HD-RI", 170, 100)}{dot("HD-RO", 202, 100)}
      <text x="110" y="128" textAnchor="middle" fontSize="6.5" fill="#9aa5b3">As belakang kepala</text>
      <rect x="104" y="152" width="12" height="16" fill="#c7ccd4" />
      <rect x="60" y="172" width="100" height="196" rx="8" fill="#eef1f5" />
      <text x="110" y="185" textAnchor="middle" fontSize="8" fontWeight="800" fill="#5c6b80">CHASSIS / TRAILER</text>
      <text x="18" y="204" textAnchor="middle" fontSize="7" fontWeight="800" fill="#8592a3">LUAR</text>
      <text x="50" y="204" textAnchor="middle" fontSize="7" fontWeight="800" fill="#8592a3">DALAM</text>
      <text x="170" y="204" textAnchor="middle" fontSize="7" fontWeight="800" fill="#8592a3">DALAM</text>
      <text x="202" y="204" textAnchor="middle" fontSize="7" fontWeight="800" fill="#8592a3">LUAR</text>
      {dot("TR-A1-LO", 18, 224)}{dot("TR-A1-LI", 50, 224)}{dot("TR-A1-RI", 170, 224)}{dot("TR-A1-RO", 202, 224)}
      {dot("TR-A2-LO", 18, 285)}{dot("TR-A2-LI", 50, 285)}{dot("TR-A2-RI", 170, 285)}{dot("TR-A2-RO", 202, 285)}
      {dot("TR-A3-LO", 18, 346)}{dot("TR-A3-LI", 50, 346)}{dot("TR-A3-RI", 170, 346)}{dot("TR-A3-RO", 202, 346)}
      <text x="110" y="386" textAnchor="middle" fontSize="8" fill="#8592a3">Titik dekat badan = Dalam &middot; titik di tepi = Luar</text>
    </svg>
  );
}

function InspectionTireDiagram({ values, selected, onSelect }: { values: Record<string, { mechanic_condition_pct: string }>; selected: string | null; onSelect: (pos: string) => void }) {
  function dot(code: string, cx: number, cy: number) {
    const label = TIRE_POSITIONS.find(p => p.code === code)?.label || code;
    const raw = values[code]?.mechanic_condition_pct;
    const pct = raw ? Number(raw) : null;
    const color = pct == null ? "#c7ccd4" : pct < 40 ? "#d32f2f" : pct < 70 ? "#b08000" : "#0f6e56";
    const isSelected = selected === code;
    return (
      <g key={code} onClick={() => onSelect(code)} style={{ cursor: "pointer" }}>
        <circle cx={cx} cy={cy} r={9} fill={color} stroke={isSelected ? "#16263b" : "#fff"} strokeWidth={isSelected ? 2.5 : 1.5} />
        <title>{label}{pct != null ? ` · ${pct}%` : " · belum diisi"}</title>
      </g>
    );
  }
  return (
    <svg viewBox="0 0 220 400" width="220" height="400" className="tire-diagram">
      <rect x="60" y="4" width="100" height="146" rx="8" fill="#eef1f5" />
      <text x="110" y="17" textAnchor="middle" fontSize="8" fontWeight="800" fill="#5c6b80">KEPALA (HEAD UNIT)</text>
      <rect x="85" y="22" width="50" height="26" rx="6" fill="#e5e7eb" />
      {dot("STEER-FL", 70, 34)}{dot("STEER-FR", 150, 34)}
      <text x="18" y="80" textAnchor="middle" fontSize="7" fontWeight="800" fill="#8592a3">LUAR</text>
      <text x="50" y="80" textAnchor="middle" fontSize="7" fontWeight="800" fill="#8592a3">DALAM</text>
      <text x="170" y="80" textAnchor="middle" fontSize="7" fontWeight="800" fill="#8592a3">DALAM</text>
      <text x="202" y="80" textAnchor="middle" fontSize="7" fontWeight="800" fill="#8592a3">LUAR</text>
      {dot("HD-LO", 18, 100)}{dot("HD-LI", 50, 100)}{dot("HD-RI", 170, 100)}{dot("HD-RO", 202, 100)}
      <text x="110" y="128" textAnchor="middle" fontSize="6.5" fill="#9aa5b3">As belakang kepala</text>
      <rect x="104" y="152" width="12" height="16" fill="#c7ccd4" />
      <rect x="60" y="172" width="100" height="196" rx="8" fill="#eef1f5" />
      <text x="110" y="185" textAnchor="middle" fontSize="8" fontWeight="800" fill="#5c6b80">CHASSIS / TRAILER</text>
      <text x="18" y="204" textAnchor="middle" fontSize="7" fontWeight="800" fill="#8592a3">LUAR</text>
      <text x="50" y="204" textAnchor="middle" fontSize="7" fontWeight="800" fill="#8592a3">DALAM</text>
      <text x="170" y="204" textAnchor="middle" fontSize="7" fontWeight="800" fill="#8592a3">DALAM</text>
      <text x="202" y="204" textAnchor="middle" fontSize="7" fontWeight="800" fill="#8592a3">LUAR</text>
      {dot("TR-A1-LO", 18, 224)}{dot("TR-A1-LI", 50, 224)}{dot("TR-A1-RI", 170, 224)}{dot("TR-A1-RO", 202, 224)}
      {dot("TR-A2-LO", 18, 285)}{dot("TR-A2-LI", 50, 285)}{dot("TR-A2-RI", 170, 285)}{dot("TR-A2-RO", 202, 285)}
      {dot("TR-A3-LO", 18, 346)}{dot("TR-A3-LI", 50, 346)}{dot("TR-A3-RI", 170, 346)}{dot("TR-A3-RO", 202, 346)}
      <text x="110" y="386" textAnchor="middle" fontSize="8" fill="#8592a3">Titik dekat badan = Dalam &middot; titik di tepi = Luar</text>
    </svg>
  );
}

function EvidencePickerMechanicRow({ employeeId, mechanicName, pick, onChange }: { employeeId: string; mechanicName: string; pick: string; onChange: (v: string) => void }) {
  const [items, setItems] = useState<{ target_item_id: string; item_name: string }[]>([]);
  const [loadingItems, setLoadingItems] = useState(true);
  useEffect(() => {
    (async () => {
      const { data } = await supabase.rpc("list_employee_active_kpi_items", { p_employee_id: employeeId });
      setItems((data || []) as { target_item_id: string; item_name: string }[]);
      setLoadingItems(false);
    })();
  }, [employeeId]);
  return (
    <div className="fleet-form-grid">
      {loadingItems ? (
        <p>Memuat indikator KPI {mechanicName}…</p>
      ) : items.length === 0 ? (
        <p className="fleet-hint">{mechanicName} belum punya siklus KPI aktif dengan indikator yang bisa dipilih.</p>
      ) : (
        <label>Indikator KPI — {mechanicName}
          <select value={pick} onChange={e => onChange(e.target.value)}>
            <option value="">— Lewati —</option>
            {items.map(i => <option key={i.target_item_id} value={i.target_item_id}>{i.item_name}</option>)}
          </select>
        </label>
      )}
    </div>
  );
}

function EvidencePickerModal({ order, onClose, onPick, busy }: { order: ServiceOrderRow; onClose: () => void; onPick: (picks: Record<string, string>) => void; busy: boolean }) {
  const [picks, setPicks] = useState<Record<string, string>>({});
  const mechanicsWithEmployee = order.mechanics.filter(m => m.employee_id) as (ServiceMechanicRow & { employee_id: string })[];
  const anyPicked = Object.values(picks).some(Boolean);
  return (
    <div className="fleet-modal-overlay" onClick={onClose}>
      <div className="fleet-modal fleet-modal-small" onClick={e => e.stopPropagation()}>
        <header><h2>Jadikan Bukti KPI — {order.service_no}</h2><button type="button" onClick={onClose}>×</button></header>
        <div className="fleet-modal-body">
          {mechanicsWithEmployee.length === 0 ? (
            <p className="fleet-hint">Mekanik pada kartu ini belum terhubung ke akun karyawan, sehingga tidak bisa dipilih target KPI-nya. Hubungkan mekanik ke data karyawan terlebih dahulu.</p>
          ) : (
            mechanicsWithEmployee.map(m => (
              <EvidencePickerMechanicRow
                key={m.employee_id}
                employeeId={m.employee_id}
                mechanicName={m.mechanic_name}
                pick={picks[m.employee_id] || ""}
                onChange={v => setPicks(prev => ({ ...prev, [m.employee_id]: v }))}
              />
            ))
          )}
        </div>
        <footer>
          <button type="button" onClick={onClose}>Batal</button>
          <button type="button" className="primary-action" disabled={!anyPicked || busy} onClick={() => onPick(picks)}>Simpan Evidence</button>
        </footer>
      </div>
    </div>
  );
}

type FleetEmployeeOption = { id: string; full_name: string; employee_no: string; position: string };

export default function FleetModule({ readOnly = false, canManageAccess = false, employeeDirectory = [] }: { readOnly?: boolean; canManageAccess?: boolean; employeeDirectory?: FleetEmployeeOption[] }) {
  const [workspace, setWorkspace] = useState<Workspace>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [tab, setTab] = useState<"supir" | "unit" | "sim">("supir");

  const [driverModalOpen, setDriverModalOpen] = useState(false);
  const [editingDriverId, setEditingDriverId] = useState<string | null>(null);
  const [driverForm, setDriverForm] = useState({ ...EMPTY_DRIVER_FORM });
  const [guarantorForm, setGuarantorForm] = useState({ ...EMPTY_GUARANTOR_FORM });

  const [driverExportOpen, setDriverExportOpen] = useState(false);
  const [driverExportCols, setDriverExportCols] = useState<Record<string, boolean>>(
    Object.fromEntries(["status", "roster_role", "current_unit", "phone_primary"].map(k => [k, true])),
  );
  const [driverExportScope, setDriverExportScope] = useState<"aktif" | "semua">("aktif");

  const [unitModalOpen, setUnitModalOpen] = useState(false);
  const [editingUnitId, setEditingUnitId] = useState<string | null>(null);
  const [unitForm, setUnitForm] = useState({ ...EMPTY_UNIT_FORM });

  const [assignTarget, setAssignTarget] = useState<{ kind: "unit" | "driver"; id: string; label: string } | null>(null);
  const [assignPick, setAssignPick] = useState("");

  const [pdfViewer, setPdfViewer] = useState<{ title: string; blobUrl: string; fileName: string } | null>(null);
  const [pdfBusyId, setPdfBusyId] = useState<string | null>(null);
  const [driverDocsFor, setDriverDocsFor] = useState<DriverRow | null>(null);
  const [driverDocBusy, setDriverDocBusy] = useState<string | null>(null);
  const [inspectionPdfBusyId, setInspectionPdfBusyId] = useState<string | null>(null);
  const [reportBusy, setReportBusy] = useState(false);

  const [tabMain, setTabMain] = useState<"aset" | "dokumen" | "service" | "pengecekan" | "dashboard" | "akses">("aset");
  const [accessGrants, setAccessGrants] = useState<{ id: string; employee_id: string; employee_name: string; employee_no: string }[]>([]);
  const [accessGrantsBusy, setAccessGrantsBusy] = useState(false);
  const [accessPickEmployeeId, setAccessPickEmployeeId] = useState("");

  // ===== Dokumen Aset =====
  const [documents, setDocuments] = useState<AssetDocumentRow[]>([]);
  const [docFilterOwner, setDocFilterOwner] = useState<"" | "UNIT" | "DRIVER">("");
  const [assetDocCat, setAssetDocCat] = useState<AssetDocCatKey>("stnk");
  const [clearingComplianceId, setClearingComplianceId] = useState<string | null>(null);
  async function clearUnitComplianceField(row: UnitRow, catKey: AssetDocCatKey) {
    const cat = ASSET_DOC_CATS.find(c => c.key === catKey);
    if (!cat || readOnly) return;
    if (!confirm(`Kosongkan data ${cat.label} untuk ${row.plate_number}?`)) return;
    const payload: Record<string, string> = {
      plate_number: row.plate_number, unit_type: row.unit_type || "", brand_model: row.brand_model || "",
      year: row.year ? String(row.year) : "", status: row.status, notes: row.notes || "",
      chassis_number: row.chassis_number || "", chassis_length: row.chassis_length || "", ownership_entity: row.ownership_entity || "", location: row.location || "",
      kir_head_number: row.kir_head_number || "", kir_head_expiry: row.kir_head_expiry || "",
      kir_chassis_number: row.kir_chassis_number || "", kir_chassis_expiry: row.kir_chassis_expiry || "",
      stid_number: row.stid_number || "", stid_expiry: row.stid_expiry || "",
      stnk_five_year_expiry: row.stnk_five_year_expiry || "", stnk_annual_tax_due: row.stnk_annual_tax_due || "",
      compliance_notes: row.compliance_notes || "",
    };
    if (cat.no) payload[cat.no as string] = "";
    payload[cat.exp as string] = "";
    if (cat.extra) payload[cat.extra as string] = "";
    setClearingComplianceId(row.id);
    const { error } = await supabase.rpc("save_fleet_unit", { p_id: row.id, p_unit: payload });
    setClearingComplianceId(null);
    if (error) { setMessage(err(error)); return; }
    setMessage(`Data ${cat.label} untuk ${row.plate_number} dikosongkan.`);
    await load();
  }
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const EMPTY_DOC_FORM = { owner_type: "UNIT", owner_id: "", doc_type: "", doc_number: "", issued_date: "", expiry_date: "", notes: "" };
  const [docForm, setDocForm] = useState({ ...EMPTY_DOC_FORM });
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docUploading, setDocUploading] = useState(false);

  // ===== Bank Jenis Kerusakan =====
  const [damageTypes, setDamageTypes] = useState<DamageTypeRow[]>([]);

  // ===== Kartu Service =====
  const [serviceOrders, setServiceOrders] = useState<ServiceOrderRow[]>([]);
  const [serviceFilterUnit, setServiceFilterUnit] = useState("");
  const [serviceFilterFrom, setServiceFilterFrom] = useState("");
  const [serviceFilterTo, setServiceFilterTo] = useState("");
  const [serviceModalOpen, setServiceModalOpen] = useState(false);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const EMPTY_SERVICE_FORM = {
    unit_id: "", km_current: "", service_date: new Date().toISOString().slice(0, 10), service_type: "CORRECTIVE",
    category_code: "TR", damage_type_id: "", complaint: "", finding: "", root_cause: "", km_in: "",
    repair_started_at: "", repair_finished_at: "", vendor_or_workshop: "", cost: "",
    next_inspection_due: "", next_service_due: "", status: "GOOD", notes: "",
    parts_ready: false, estimated_hours: "",
  };
  const [serviceForm, setServiceForm] = useState({ ...EMPTY_SERVICE_FORM });
  const [servicePartsForm, setServicePartsForm] = useState<ServicePartRow[]>([]);
  const [serviceMechanicsForm, setServiceMechanicsForm] = useState<ServiceMechanicRow[]>([]);
  const [serviceReportBusy, setServiceReportBusy] = useState(false);
  const [servicePdfBusyId, setServicePdfBusyId] = useState<string | null>(null);
  const [evidencePickerFor, setEvidencePickerFor] = useState<ServiceOrderRow | null>(null);
  const [serviceCards, setServiceCards] = useState<ServiceCardRow[]>([]);
  const [serviceCardsBusy, setServiceCardsBusy] = useState(false);
  const [repairTimeEstimates, setRepairTimeEstimates] = useState<Record<string, number>>({});
  const [serviceStageBusyId, setServiceStageBusyId] = useState<string | null>(null);
  const [serviceCardSearch, setServiceCardSearch] = useState("");
  const [selectedServiceUnitId, setSelectedServiceUnitId] = useState<string | null>(null);
  const [repairFindings, setRepairFindings] = useState<RepairFindingRow[]>([]);
  const [repairFindingsBusy, setRepairFindingsBusy] = useState(false);
  const [startingRepairId, setStartingRepairId] = useState<string | null>(null);
  const [, setServiceTick] = useState(0);

  // ===== Pengecekan Rutin =====
  const [inspSubTab, setInspSubTab] = useState<"kalender" | "form" | "riwayat" | "checklist">("checklist");
  const [cycleChecklist, setCycleChecklist] = useState<{ cycle_start: string | null; cycle_end: string | null; items: { unit_id: string; plate_number: string; chassis_length: string | null; schedule_id: string | null; scheduled_date: string | null; schedule_status: string | null; form_status: string | null; inspection_date: string | null; form_id: string | null }[] }>({ cycle_start: null, cycle_end: null, items: [] });
  const [cycleChecklistBusy, setCycleChecklistBusy] = useState(false);
  const [cycleOffset, setCycleOffset] = useState(0);
  const [periodSelected, setPeriodSelected] = useState<Set<string>>(new Set());
  const [periodSaving, setPeriodSaving] = useState(false);
  async function loadCycleChecklist(offset?: number) {
    const useOffset = typeof offset === "number" ? offset : cycleOffset;
    setCycleChecklistBusy(true);
    const { data, error } = await supabase.rpc("get_fleet_inspection_cycle_checklist", { p_cycle_offset: useOffset });
    setCycleChecklistBusy(false);
    if (error) { setMessage(err(error)); return; }
    const result = (data as any) || { cycle_start: null, cycle_end: null, items: [] };
    setCycleChecklist(result);
    const included = new Set<string>(
      (result.items || [])
        .filter((it: any) => it.schedule_status && it.schedule_status !== "CANCELLED")
        .map((it: any) => it.unit_id as string)
    );
    setPeriodSelected(included);
  }
  function goPrevPeriod() { if (!canManageAccess) return; const next = cycleOffset - 1; setCycleOffset(next); void loadCycleChecklist(next); }
  function goNextPeriod() { if (!canManageAccess) return; const next = cycleOffset + 1; setCycleOffset(next); void loadCycleChecklist(next); }
  function togglePeriodUnit(unitId: string, locked: boolean) {
    if (locked || readOnly) return;
    setPeriodSelected(prev => {
      const next = new Set(prev);
      if (next.has(unitId)) next.delete(unitId); else next.add(unitId);
      return next;
    });
  }
  async function savePeriodSelection() {
    if (!cycleChecklist.cycle_start || readOnly) return;
    setPeriodSaving(true);
    setMessage("");
    const { error } = await supabase.rpc("set_fleet_inspection_period_units", {
      p_cycle_start: cycleChecklist.cycle_start,
      p_include_unit_ids: Array.from(periodSelected),
    });
    setPeriodSaving(false);
    if (error) { setMessage(err(error)); return; }
    setMessage("Periode pengecekan berhasil disimpan.");
    void loadCycleChecklist(cycleOffset);
  }
  const [scheduleItems, setScheduleItems] = useState<ScheduleItemRow[]>([]);
  const [scheduleBusy, setScheduleBusy] = useState(false);
  const [weekStart, setWeekStart] = useState("2026-08-24");
  const [swapSlotId, setSwapSlotId] = useState<string | null>(null);
  const [swapDate, setSwapDate] = useState("");
  const [pinForm, setPinForm] = useState({ unit_id: "", scheduled_date: new Date().toISOString().slice(0, 10) });
  const [mechanicOptions, setMechanicOptions] = useState<MechanicOption[]>([]);
  const [surveyorOptions, setSurveyorOptions] = useState<MechanicOption[]>([]);
  const [activeForm, setActiveForm] = useState<InspectionFormData | null>(null);
  const [formBusy, setFormBusy] = useState(false);
  const EMPTY_FORM_HEADER = { inspection_date: nowLocalDate(), check_time: "", odometer_km: "", location: "", driver_id: "", driver_name: "", mechanic_id: "", mechanic_name: "", surveyor_id: "", surveyor_name: "" };
  const [formHeader, setFormHeader] = useState({ ...EMPTY_FORM_HEADER });
  const [formResults, setFormResults] = useState<Record<string, { result_status: string; notes: string }>>({});
  type TireFormRow = { mechanic_condition_pct: string; pressure_psi_before: string; notes: string; jenis_ban: string; brand: string; serial_number: string; manufacture_year: string };
  const EMPTY_TIRE_ROW: TireFormRow = { mechanic_condition_pct: "", pressure_psi_before: "", notes: "", jenis_ban: "", brand: "", serial_number: "", manufacture_year: "" };
  const [formTires, setFormTires] = useState<Record<string, TireFormRow>>({});
  const [selectedTirePos, setSelectedTirePos] = useState<string | null>(null);
  const [chassisOverride, setChassisOverride] = useState<"PANJANG" | "PENDEK" | null>(null);
  function updateTireField(code: string, field: keyof TireFormRow, value: string) {
    setFormTires(prev => ({ ...prev, [code]: { ...EMPTY_TIRE_ROW, ...(prev[code] || {}), [field]: value } }));
  }
  const effectiveChassisLength: "PANJANG" | "PENDEK" = chassisOverride || ((activeForm?.chassis_length as "PANJANG" | "PENDEK" | null) ?? "PANJANG");
  const tireHeadPositions = TIRE_POSITIONS.filter(p => p.group === "HEAD");
  // Chassis Panjang = 3 sumbu (As 1-3, 12 posisi); Chassis Pendek = 2 sumbu (As 1-2, 8 posisi) — sesuai data "Sumbu Chassis" di file LK Admin.
  const tireChassisPositions = TIRE_POSITIONS.filter(p => p.group === "CHASSIS" && (effectiveChassisLength === "PANJANG" || (p.axle ?? 0) <= 2));
  const tireSparePositions = TIRE_POSITIONS.filter(p => p.group === "SPARE");
  const tireVisiblePositions = [...tireHeadPositions, ...tireChassisPositions, ...tireSparePositions];
  function renderTireRows(positions: typeof TIRE_POSITIONS) {
    return positions.map(p => {
      const v = formTires[p.code] || EMPTY_TIRE_ROW;
      const paired = !v.mechanic_condition_pct === !v.pressure_psi_before;
      const overPressure = Number(v.pressure_psi_before) > MAX_TIRE_PSI;
      return (
        <tr key={p.code} id={`tire-row-${p.code}`}>
          <td className="insp-tire-pos">{p.label}</td>
          <td>
            <select value={v.jenis_ban} onChange={e => updateTireField(p.code, "jenis_ban", e.target.value)}>
              <option value="">-</option>
              {TIRE_JENIS_OPTIONS.map(j => <option key={j} value={j}>{j}</option>)}
            </select>
          </td>
          <td><input value={v.brand} placeholder="Merek" onChange={e => updateTireField(p.code, "brand", e.target.value)} /></td>
          <td><input value={v.serial_number} placeholder="No. seri" onChange={e => updateTireField(p.code, "serial_number", e.target.value)} /></td>
          <td><input value={v.manufacture_year} placeholder="Tahun" onChange={e => updateTireField(p.code, "manufacture_year", e.target.value)} /></td>
          <td className={!paired ? "insp-tire-req-missing" : undefined}>
            <select value={v.mechanic_condition_pct} onChange={e => updateTireField(p.code, "mechanic_condition_pct", e.target.value)}>
              <option value="">Pilih...</option>
              {TIRE_KONDISI_OPTIONS.map(pct => <option key={pct} value={pct}>{pct}%</option>)}
            </select>
          </td>
          <td className={!paired ? "insp-tire-req-missing" : undefined}>
            <select value={v.pressure_psi_before} onChange={e => updateTireField(p.code, "pressure_psi_before", e.target.value)}>
              <option value="">Pilih...</option>
              {TIRE_PSI_OPTIONS.map(psi => <option key={psi} value={psi}>{psi} psi{psi > MAX_TIRE_PSI ? " ⚠" : ""}</option>)}
            </select>
            {overPressure && <small className="insp-psi-warning">⚠ melebihi {MAX_TIRE_PSI} psi</small>}
          </td>
        </tr>
      );
    });
  }
  function tireBoxStatus(code: string): "empty" | "good" | "warn" | "critical" {
    const v = formTires[code];
    if (!v || !v.mechanic_condition_pct) return "empty";
    const pct = Number(v.mechanic_condition_pct);
    const psi = Number(v.pressure_psi_before);
    if (pct < 40 || (v.pressure_psi_before && psi > MAX_TIRE_PSI)) return "critical";
    if (pct < 70) return "warn";
    return "good";
  }
  function focusTireRow(code: string) {
    const el = document.getElementById(`tire-row-${code}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.add("insp-tire-row-flash");
    window.setTimeout(() => el.classList.remove("insp-tire-row-flash"), 1400);
  }
  function TireDiagramBox({ code, short }: { code: string; short: string }) {
    return (
      <button type="button" className={`insp-tire-diag-box status-${tireBoxStatus(code)}`} onClick={() => focusTireRow(code)} title={TIRE_POSITIONS.find(p => p.code === code)?.label || code}>
        {short}
      </button>
    );
  }
  function renderTireDiagram() {
    const axles = effectiveChassisLength === "PANJANG" ? [1, 2, 3] : [1, 2];
    return (
      <div className="insp-tire-diagram-wrap">
        <p className="fleet-hint">Tampak atas — posisi ban tetap sama walau ban dipindah atau ganti unit. Klik kotak untuk lompat ke baris isian.</p>
        <div className="insp-tire-diagram">
          <div className="insp-tire-diag-unit insp-tire-diag-head">
            <div className="insp-tire-diag-row">
              <TireDiagramBox code="STEER-FL" short="FL" />
              <TireDiagramBox code="HD-LI" short="LI" />
              <TireDiagramBox code="HD-LO" short="LO" />
            </div>
            <div className="insp-tire-diag-block">KEPALA</div>
            <div className="insp-tire-diag-row">
              <TireDiagramBox code="STEER-FR" short="FR" />
              <TireDiagramBox code="HD-RI" short="RI" />
              <TireDiagramBox code="HD-RO" short="RO" />
            </div>
            <small>Steer + As Kepala</small>
          </div>
          {axles.map(ax => (
            <div className="insp-tire-diag-unit insp-tire-diag-axle" key={ax}>
              <div className="insp-tire-diag-row">
                <TireDiagramBox code={`TR-A${ax}-LI`} short="LI" />
                <TireDiagramBox code={`TR-A${ax}-LO`} short="LO" />
              </div>
              <div className="insp-tire-diag-block">CHASSIS</div>
              <div className="insp-tire-diag-row">
                <TireDiagramBox code={`TR-A${ax}-RI`} short="RI" />
                <TireDiagramBox code={`TR-A${ax}-RO`} short="RO" />
              </div>
              <small>As {ax}</small>
            </div>
          ))}
          <div className="insp-tire-diag-unit insp-tire-diag-spare">
            <TireDiagramBox code="SPARE-1" short="S1" />
            <small>Serep</small>
          </div>
        </div>
        <div className="insp-tire-diag-legend">
          <span><b>LI</b> Kiri Dalam</span>
          <span><b>LO</b> Kiri Luar</span>
          <span><b>RI</b> Kanan Dalam</span>
          <span><b>RO</b> Kanan Luar</span>
          <span className="insp-tire-diag-legend-note">Warna kotak mengikuti kondisi ban yang sudah diisi (lihat legenda warna di atas).</span>
        </div>
      </div>
    );
  }
  const EMPTY_BATTERY = [{ position_label: "Aki pertama", condition_status: "BAIK", notes: "" }, { position_label: "Aki kedua", condition_status: "BAIK", notes: "" }];
  const [formBattery, setFormBattery] = useState<{ position_label: string; condition_status: string; notes: string }[]>(EMPTY_BATTERY);
  const [formFindings, setFormFindings] = useState<{ description: string; damage_type_id: string; severity: string; planned_repair_date: string; tindakan: string }[]>([]);
  const [inspectionHistory, setInspectionHistory] = useState<any[]>([]);
  const [inspectionHistoryBusy, setInspectionHistoryBusy] = useState(false);
  const [inspectionExcelBusy, setInspectionExcelBusy] = useState(false);
  const groupedChecklist = useMemo(() => {
    const map = new Map<string, { section_label: string; category: string; items: ChecklistItemRow[] }>();
    (activeForm?.checklist_items || []).forEach(ci => {
      if (!map.has(ci.section_code)) map.set(ci.section_code, { section_label: ci.section_label, category: ci.category, items: [] });
      map.get(ci.section_code)!.items.push(ci);
    });
    return Array.from(map.values());
  }, [activeForm]);

  // ===== Manajemen Ban =====
  const [tireModalUnitId, setTireModalUnitId] = useState<string | null>(null);
  const [tires, setTires] = useState<TireRow[]>([]);
  const [tireBusy, setTireBusy] = useState(false);
  const [newTireFormOpen, setNewTireFormOpen] = useState(false);
  const EMPTY_TIRE_FORM = { tire_id_code: "", brand: "", serial_number: "", manufacture_year: "", tire_type: "", size: "", tread_depth_new_mm: "18", tread_min_mm: "1.6", expected_life_km: "80000", position_code: "", km_at_event: "" };
  const [tireForm, setTireForm] = useState({ ...EMPTY_TIRE_FORM });
  const [tireEventFor, setTireEventFor] = useState<TireRow | null>(null);
  const EMPTY_TIRE_EVENT_FORM = { event_type: "PATCH_REPAIR", position_code: "", event_date: new Date().toISOString().slice(0, 10), km_at_event: "", cost: "", notes: "" };
  const [tireEventForm, setTireEventForm] = useState({ ...EMPTY_TIRE_EVENT_FORM });
  const [tireInspectFor, setTireInspectFor] = useState<TireRow | null>(null);
  const EMPTY_TIRE_INSPECT_FORM = { inspected_at: new Date().toISOString().slice(0, 10), km_at_inspection: "", tread_depth_mm: "", pressure_psi_before: "", pressure_psi_after: "", result: "GOOD", notes: "" };
  const [tireInspectForm, setTireInspectForm] = useState({ ...EMPTY_TIRE_INSPECT_FORM });
  const [tireHistoryFor, setTireHistoryFor] = useState<TireRow | null>(null);
  const [tireHistoryData, setTireHistoryData] = useState<{ positions: any[]; inspections: any[]; events: any[] } | null>(null);

  // ===== Dashboard =====
  const [dashboardYear, setDashboardYear] = useState(new Date().getFullYear());
  const [dashboardData, setDashboardData] = useState<{ months: any[]; damage_breakdown: any[] } | null>(null);
  const [dashboardBusy, setDashboardBusy] = useState(false);
  const chartRefs = useRef<Record<string, { destroy: () => void } | null>>({});

  function closePdfViewer() {
    if (pdfViewer) URL.revokeObjectURL(pdfViewer.blobUrl);
    setPdfViewer(null);
  }

  async function viewDriverBiodata(row: DriverRow) {
    setPdfBusyId(row.id);
    setMessage("");
    try {
      const blob = await buildBiodataPdfBlob({
        docTitle: "BIODATA MITRA PENGEMUDI",
        subtitle: `${row.full_name}${row.nickname ? ` (${row.nickname})` : ""} · ${row.driver_no}`,
        sections: [
          {
            heading: "Data Diri",
            fields: [
              ["Nama Lengkap", row.full_name],
              ["Nama Panggilan", row.nickname],
              ["NIK", row.nik],
              ["Tempat Lahir", row.birth_place],
              fieldDate("Tanggal Lahir", row.birth_date),
              ["No. HP Aktif", row.phone_primary],
              ["No. HP Kedua", row.phone_secondary],
              ["Email", row.email],
              ["Domisili", row.domicile_address],
            ],
          },
          {
            heading: "SIM, Grup & Status",
            fields: [
              ["No. SIM B2", row.sim_b2_number],
              fieldDate("Masa Berlaku SIM B2", row.sim_b2_expiry),
              ["Pendidikan Akhir", row.education_level],
              ["Pengalaman Mengemudi Trailer", row.driving_experience],
              ["Grup Roster", row.roster_group],
              ["Peran", ROSTER_ROLE_LABEL[row.roster_role] || row.roster_role],
              ["Status", DRIVER_STATUS_LABEL[row.status] || row.status],
              fieldDate("Tanggal Bergabung", row.join_date),
              ["Unit Saat Ini", row.current_unit ? `${row.current_unit.plate_number} (sejak ${row.current_unit.assigned_start})` : "Belum ditugaskan"],
            ],
          },
          {
            heading: "Referensi & Riwayat",
            fields: [
              ["Nama Referensi", row.reference_name],
              ["No. Telepon Referensi", row.reference_phone],
              ["Riwayat Pekerjaan Sebelumnya", row.previous_work_history],
              ["Sertifikasi Pelatihan", row.training_certification],
              ["Riwayat Sakit / Kondisi Kesehatan", row.health_notes],
            ],
          },
          {
            heading: "Penanggung Jawab (FR.HCGA.09.11)",
            fields: [
              ["Nama", row.guarantor?.full_name],
              ["Hubungan", row.guarantor?.relationship ? RELATIONSHIP_FULL[row.guarantor.relationship] || row.guarantor.relationship : null],
              ["NIK", row.guarantor?.nik],
              ["No. Telepon", row.guarantor?.phone],
              ["Alamat", row.guarantor?.address],
            ],
          },
          {
            heading: "Rekening Bank",
            fields: [
              ["Nama Bank", row.bank_name],
              ["No. Rekening", row.bank_account_number],
              ["Atas Nama", row.bank_account_holder],
            ],
          },
          {
            heading: "Kelengkapan Dokumen",
            fields: DOC_ITEMS.map((item) => [item.label, (row as unknown as Record<string, boolean>)[item.key as string] ? "Lengkap" : "Belum lengkap"] as [string, string]),
          },
          {
            heading: "Catatan HCGA",
            fields: [["Catatan", row.notes]],
          },
        ],
        footerNote: "Dokumen ini dihasilkan otomatis dari data yang tersimpan di menu Aset Management. Perubahan data harus dilakukan melalui menu tersebut.",
      });
      const url = URL.createObjectURL(blob);
      setPdfViewer({ title: `Biodata — ${row.full_name}`, blobUrl: url, fileName: `Biodata_${row.full_name.replace(/\s+/g, "_")}.pdf` });
    } catch (e) {
      setMessage(err(e));
    } finally {
      setPdfBusyId(null);
    }
  }

  const DRIVER_DOC_KINDS = [
    { key: "handover", code: "FR.HCGA.09.07", label: "Form Serah Terima Unit Kendaraan" },
    { key: "statement", code: "FR.HCGA.09.09", label: "Surat Pernyataan Mitra Kerja Pengemudi Truk" },
    { key: "data", code: "FR.HCGA.09.10", label: "Data Mitra Kerja Pengemudi Truk" },
    { key: "guarantor", code: "FR.HCGA.09.11", label: "Surat Pernyataan Penanggung Jawab Mitra Kerja" },
  ] as const;

  async function generateDriverDoc(row: DriverRow, kind: typeof DRIVER_DOC_KINDS[number]["key"]) {
    setDriverDocBusy(kind);
    setMessage("");
    try {
      let blob: Blob;
      let title: string;
      let fileCode: string;
      if (kind === "handover") {
        blob = await buildDriverHandoverPdf({ driver: row, currentUnit: row.current_unit });
        title = "Form Serah Terima Unit Kendaraan";
        fileCode = "FR.HCGA.09.07";
      } else if (kind === "statement") {
        blob = await buildDriverPartnerStatementPdf({ driver: row });
        title = "Surat Pernyataan Mitra Kerja Pengemudi Truk";
        fileCode = "FR.HCGA.09.09";
      } else if (kind === "data") {
        blob = await buildDriverPartnerDataPdf({ driver: row, guarantor: row.guarantor });
        title = "Data Mitra Kerja Pengemudi Truk";
        fileCode = "FR.HCGA.09.10";
      } else {
        blob = await buildDriverGuarantorStatementPdf({ driver: row, guarantor: row.guarantor });
        title = "Surat Pernyataan Penanggung Jawab Mitra Kerja";
        fileCode = "FR.HCGA.09.11";
      }
      const url = URL.createObjectURL(blob);
      setPdfViewer({ title: `${title} — ${row.full_name}`, blobUrl: url, fileName: `${fileCode}_${row.full_name.replace(/\s+/g, "_")}.pdf` });
      setDriverDocsFor(null);
    } catch (e) {
      setMessage(err(e));
    } finally {
      setDriverDocBusy(null);
    }
  }

  async function downloadComplianceReport() {
    setReportBusy(true);
    setMessage("");
    try {
      const rows: FleetReportRow[] = workspace.units.map((u, idx) => ({
        no: idx + 1,
        plate: u.plate_number,
        unitNo: u.unit_no,
        sasis: u.chassis_length === "PENDEK" ? "Pendek" : u.chassis_length === "PANJANG" ? "Panjang" : (u.chassis_number || "—"),
        kirHeadNo: u.kir_head_number || "",
        kirHeadExpiry: u.kir_head_expiry || "",
        kirChassisNo: u.kir_chassis_number || "",
        kirChassisExpiry: u.kir_chassis_expiry || "",
        stidNo: u.stid_number || "",
        stidExpiry: u.stid_expiry || "",
        stnk5: u.stnk_five_year_expiry || "",
        pajakTahunan: u.stnk_annual_tax_due || "",
        driver: u.current_driver?.full_name || "Belum ada supir",
        status: u.compliance_status,
        statusLabel: COMPLIANCE_LABEL[u.compliance_status] || u.compliance_status,
      }));
      const blob = await buildFleetComplianceReportPdf(rows);
      const url = URL.createObjectURL(blob);
      setPdfViewer({ title: "Laporan Kepatuhan Dokumen Armada", blobUrl: url, fileName: `Laporan_Kepatuhan_Armada_${new Date().toISOString().slice(0, 10)}.pdf` });
    } catch (e) {
      setMessage(err(e));
    } finally {
      setReportBusy(false);
    }
  }

  async function load() {
    setBusy(true);
    const { data, error } = await supabase.rpc("get_fleet_workspace");
    setBusy(false);
    if (error) { setMessage(err(error)); return; }
    setWorkspace((data || EMPTY) as Workspace);
    setMessage("");
  }
  async function loadDocuments() {
    const { data, error } = await supabase.rpc("list_fleet_asset_documents", { p_owner_type: null, p_owner_id: null });
    if (error) { setMessage(err(error)); return; }
    setDocuments((data || []) as AssetDocumentRow[]);
  }
  async function loadDamageTypes() {
    const { data, error } = await supabase.rpc("list_fleet_damage_types");
    if (error) return;
    setDamageTypes((data || []) as DamageTypeRow[]);
  }
  async function loadServiceOrders() {
    const { data, error } = await supabase.rpc("get_fleet_service_workspace", {
      p_unit_id: serviceFilterUnit || null,
      p_date_from: serviceFilterFrom || null,
      p_date_to: serviceFilterTo || null,
    });
    if (error) { setMessage(err(error)); return; }
    setServiceOrders(((data?.orders || []) as ServiceOrderRow[]));
  }
  async function loadTires(unitId: string | null) {
    setTireBusy(true);
    const { data, error } = await supabase.rpc("get_fleet_tire_workspace", { p_unit_id: unitId });
    setTireBusy(false);
    if (error) { setMessage(err(error)); return; }
    setTires(((data?.tires || []) as TireRow[]));
  }
  async function loadDashboard() {
    setDashboardBusy(true);
    const { data, error } = await supabase.rpc("get_fleet_service_dashboard_monthly", { p_year: dashboardYear });
    setDashboardBusy(false);
    if (error) { setMessage(err(error)); return; }
    setDashboardData(data as { months: any[]; damage_breakdown: any[] });
  }
  async function loadServiceCards() {
    setServiceCardsBusy(true);
    const { data, error } = await supabase.rpc("get_fleet_service_cards");
    setServiceCardsBusy(false);
    if (error) { setMessage(err(error)); return; }
    setServiceCards(((data?.items || []) as ServiceCardRow[]));
  }
  async function loadRepairTimeEstimates() {
    const { data, error } = await supabase.rpc("list_fleet_repair_time_estimates");
    if (error) return;
    const map: Record<string, number> = {};
    ((data || []) as { damage_type_id: string; estimated_hours: number }[]).forEach(r => { map[r.damage_type_id] = r.estimated_hours; });
    setRepairTimeEstimates(map);
  }
  async function loadRepairFindings() {
    setRepairFindingsBusy(true);
    const { data, error } = await supabase.rpc("get_fleet_repair_calendar", { p_date_from: null, p_date_to: null });
    setRepairFindingsBusy(false);
    if (error) { setMessage(err(error)); return; }
    setRepairFindings(((data?.items || []) as RepairFindingRow[]));
  }
  async function loadSchedule() {
    setScheduleBusy(true);
    const from = weekStart;
    const to = addDaysISO(weekStart, 6);
    const { data, error } = await supabase.rpc("get_fleet_inspection_schedule", { p_date_from: from, p_date_to: to });
    setScheduleBusy(false);
    if (error) { setMessage(err(error)); return; }
    setScheduleItems(((data?.items || []) as ScheduleItemRow[]));
  }
  async function loadMechanicOptions() {
    const { data, error } = await supabase.rpc("list_fleet_mechanics", { p_position_filter: "MEKANIK" });
    if (!error) setMechanicOptions((data || []) as MechanicOption[]);
    const { data: dataAll, error: errorAll } = await supabase.rpc("list_fleet_mechanics", { p_position_filter: null });
    if (!errorAll) setSurveyorOptions((dataAll || []) as MechanicOption[]);
  }
  async function loadInspectionHistory() {
    setInspectionHistoryBusy(true);
    const { data, error } = await supabase.rpc("list_fleet_inspection_forms", { p_unit_id: null, p_date_from: null, p_date_to: null, p_status: null });
    setInspectionHistoryBusy(false);
    if (error) { setMessage(err(error)); return; }
    setInspectionHistory(((data?.items || [])));
  }
  async function downloadInspectionFormPdf(formId: string, plateNumber: string) {
    setInspectionPdfBusyId(formId);
    setMessage("");
    try {
      const { data, error } = await supabase.rpc("get_fleet_inspection_form", { p_id: formId });
      if (error) { setMessage(err(error)); return; }
      if (!data) { setMessage("Data pengecekan tidak ditemukan."); return; }
      const blob = await buildFleetInspectionFormPdf(data as any, TIRE_POSITIONS, RESULT_STATUS_LABEL);
      const url = URL.createObjectURL(blob);
      setPdfViewer({ title: `Hasil Pengecekan — ${plateNumber}`, blobUrl: url, fileName: `Pengecekan_${plateNumber.replace(/\s+/g, "_")}_${(data as any).inspection_date}.pdf` });
    } catch (e: any) {
      setMessage(`Gagal membuat PDF: ${e?.message || "terjadi kesalahan tak terduga"}. Coba lagi atau periksa koneksi internet.`);
    } finally {
      setInspectionPdfBusyId(null);
    }
  }
  async function downloadInspectionSummaryPdf() {
    setMessage("Menyiapkan PDF ringkasan…");
    try {
      if (!inspectionHistory.length) { setMessage("Belum ada data riwayat untuk dirangkum."); return; }
      const rows: InspectionSummaryRow[] = inspectionHistory.map((h: any, i: number) => ({
        no: i + 1,
        tanggal: h.inspection_date,
        waktu: h.check_time ? new Date(h.check_time).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) : "-",
        unit: h.plate_number,
        km: h.odometer_km != null ? `${h.odometer_km} km` : "-",
        lokasi: h.location || "-",
        pengemudi: h.driver_name || "-",
        mekanik: h.mechanic_name || "-",
        surveyor: h.surveyor_name || "-",
        banKepala: `${h.tires_head_filled ?? 0}/6`,
        banChassis: `${h.tires_chassis_filled ?? 0}/12`,
        tekanan: h.tires_overpressure_count ? `⚠ ${h.tires_overpressure_count} berlebih` : "Normal",
        temuan: h.findings_summary || (h.findings_count ? `${h.findings_count} temuan` : "-"),
        tindakLanjut: h.service_order_numbers
          ? `Kartu Service: ${h.service_order_numbers}`
          : h.tindakan_count
          ? `${h.tindakan_count} tindakan dicatat`
          : h.findings_count
          ? "Belum ditindak"
          : "-",
        status: h.status === "SUBMITTED" ? "Selesai" : "Draft",
      }));
      const blob = await buildFleetInspectionSummaryPdf(rows, "Seluruh riwayat");
      const url = URL.createObjectURL(blob);
      setMessage(null);
      setPdfViewer({ title: "Ringkasan Pengisian Pengecekan Rutin", blobUrl: url, fileName: `Ringkasan_Pengecekan_Rutin_${new Date().toISOString().slice(0, 10)}.pdf` });
    } catch (e: any) {
      setMessage(`Gagal membuat PDF ringkasan: ${e?.message || "terjadi kesalahan tak terduga"}. Coba lagi atau periksa koneksi internet.`);
    }
  }

  const BATTERY_STATUS_LABEL: Record<string, string> = { BAIK: "Baik", PERLU_GANTI: "Perlu Ganti", RUSAK: "Rusak" };

  async function downloadInspectionSummaryExcel() {
    if (!inspectionHistory.length) { setMessage("Belum ada data riwayat untuk dirangkum."); return; }
    setInspectionExcelBusy(true);
    setMessage("Menyiapkan Excel ringkasan (LK Admin)…");
    try {
      const XLSX = await loadXlsxLib();
      // Ambil detail lengkap (per posisi ban, aki, temuan) untuk tiap baris riwayat — daftar Riwayat
      // hanya menyimpan ringkasan hitungan, bukan rincian per posisi.
      const details = await Promise.all(
        inspectionHistory.map(async (h: any) => {
          const { data, error } = await supabase.rpc("get_fleet_inspection_form", { p_id: h.id });
          if (error || !data) return null;
          return data as any;
        })
      );

      const header: string[] = ["No", "No. Plat", "No. Lambung", "Jenis Chassis", "Sumbu Chassis", "Tanggal", "Waktu", "KM", "Lokasi", "Pengemudi", "Mekanik", "Surveyor"];
      TIRE_POSITIONS.forEach(p => {
        header.push(`${p.code} - Merk & No. Seri`, `${p.code} - Tahun`, `${p.code} - Kondisi (%)`, `${p.code} - Tekanan (PSI)`);
      });
      header.push("Aki 1 - Merk & No. Seri", "Aki 1 - Kondisi", "Aki 2 - Merk & No. Seri", "Aki 2 - Kondisi", "Penemuan Kerusakan", "Tindakan", "Status");

      const rows: unknown[][] = [header];
      inspectionHistory.forEach((h: any, i: number) => {
        const d = details[i];
        const tiresByPos = new Map<string, any>((d?.tire_readings || []).map((t: any) => [t.position_code, t]));
        const batteries: any[] = d?.battery_readings || [];
        const findings: any[] = d?.findings || [];
        const sumbu = h.chassis_length === "PANJANG" ? 3 : h.chassis_length === "PENDEK" ? 2 : "-";
        const row: unknown[] = [
          i + 1,
          h.plate_number || "-",
          d?.unit_no || "-",
          h.chassis_length === "PANJANG" ? "Chassis Panjang" : h.chassis_length === "PENDEK" ? "Chassis Pendek" : "-",
          sumbu,
          h.inspection_date || "-",
          h.check_time ? new Date(h.check_time).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) : "-",
          h.odometer_km != null ? h.odometer_km : "-",
          h.location || "-",
          h.driver_name || "-",
          h.mechanic_name || "-",
          h.surveyor_name || "-",
        ];
        TIRE_POSITIONS.forEach(p => {
          const t = tiresByPos.get(p.code);
          const merek = t && (t.brand || t.serial_number) ? `${t.brand || ""} ${t.serial_number || ""}`.trim() : "-";
          row.push(
            merek,
            t?.manufacture_year || "-",
            t?.mechanic_condition_pct != null ? Math.round(t.mechanic_condition_pct * 100) : "-",
            t?.pressure_psi_before != null ? t.pressure_psi_before : "-"
          );
        });
        const b1 = batteries[0], b2 = batteries[1];
        row.push(
          b1 ? `${b1.brand || ""} ${b1.serial_number || ""}`.trim() || "-" : "-",
          b1 ? BATTERY_STATUS_LABEL[b1.condition_status] || b1.condition_status : "-",
          b2 ? `${b2.brand || ""} ${b2.serial_number || ""}`.trim() || "-" : "-",
          b2 ? BATTERY_STATUS_LABEL[b2.condition_status] || b2.condition_status : "-"
        );
        row.push(
          findings.length ? findings.map((f: any) => f.description).join("; ") : "-",
          findings.filter((f: any) => f.tindakan).length ? findings.filter((f: any) => f.tindakan).map((f: any) => f.tindakan).join("; ") : "-",
          h.status === "SUBMITTED" ? "Selesai" : "Draft"
        );
        rows.push(row);
      });

      const ws = XLSX.utils.aoa_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Lembar Kerja Admin - Pengecekan");
      XLSX.writeFile(wb, `Ringkasan_LK_Admin_Pengecekan_Rutin_${new Date().toISOString().slice(0, 10)}.xlsx`);
      setMessage(null);
    } catch (e: any) {
      setMessage(`Gagal membuat Excel ringkasan: ${e?.message || "terjadi kesalahan tak terduga"}. Coba lagi atau periksa koneksi internet.`);
    } finally {
      setInspectionExcelBusy(false);
    }
  }

  async function loadAccessGrants() {
    setAccessGrantsBusy(true);
    const { data, error } = await supabase.rpc("list_fleet_access_grants");
    setAccessGrantsBusy(false);
    if (error) { setMessage(err(error)); return; }
    setAccessGrants(((data?.items || []) as typeof accessGrants));
  }
  async function grantFleetAccess() {
    if (!accessPickEmployeeId) { setMessage("Pilih karyawan terlebih dahulu."); return; }
    const { error } = await supabase.rpc("set_fleet_access_grant", { p_employee_id: accessPickEmployeeId, p_grant: true });
    if (error) { setMessage(err(error)); return; }
    setAccessPickEmployeeId("");
    setMessage("Akses penuh Aset Management diberikan.");
    await loadAccessGrants();
  }
  async function revokeFleetAccess(employeeId: string) {
    if (!confirm("Cabut akses Aset Management karyawan ini dari ESS?")) return;
    const { error } = await supabase.rpc("set_fleet_access_grant", { p_employee_id: employeeId, p_grant: false });
    if (error) { setMessage(err(error)); return; }
    setMessage("Akses dicabut.");
    await loadAccessGrants();
  }

  useEffect(() => { void load(); void loadDocuments(); void loadDamageTypes(); void loadServiceOrders(); }, []);
  useEffect(() => { if (tabMain === "akses" && canManageAccess) void loadAccessGrants(); }, [tabMain, canManageAccess]);
  useEffect(() => { if (tabMain === "service") void loadServiceOrders(); }, [serviceFilterUnit, serviceFilterFrom, serviceFilterTo, tabMain]);
  useEffect(() => { if (tabMain === "service") { void loadServiceCards(); void loadRepairFindings(); void loadMechanicOptions(); void loadRepairTimeEstimates(); } }, [tabMain]);
  useEffect(() => {
    if (tabMain !== "service") return;
    const t = setInterval(() => setServiceTick(n => n + 1), 60000);
    return () => clearInterval(t);
  }, [tabMain]);
  useEffect(() => { if (tireModalUnitId) void loadTires(tireModalUnitId); }, [tireModalUnitId]);
  useEffect(() => { if (tabMain === "dashboard") void loadDashboard(); }, [tabMain, dashboardYear]);
  useEffect(() => { if (tabMain === "pengecekan") void loadMechanicOptions(); }, [tabMain]);
  useEffect(() => { if (tabMain === "pengecekan" && inspSubTab === "kalender") void loadSchedule(); }, [tabMain, inspSubTab, weekStart]);
  useEffect(() => { if (tabMain === "pengecekan" && inspSubTab === "riwayat") void loadInspectionHistory(); }, [tabMain, inspSubTab]);
  useEffect(() => { if (tabMain === "pengecekan" && inspSubTab === "checklist") void loadCycleChecklist(cycleOffset); }, [tabMain, inspSubTab]);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(""), 5000);
    return () => clearTimeout(t);
  }, [message]);

  const activeDrivers = useMemo(() => workspace.drivers.filter(d => d.status !== "NONAKTIF"), [workspace.drivers]);
  const activeUnits = useMemo(() => workspace.units.filter(u => u.status !== "NONAKTIF"), [workspace.units]);
  const unassignedUnits = useMemo(() => activeUnits.filter(u => !u.current_driver), [activeUnits]);
  const unassignedDrivers = useMemo(() => activeDrivers.filter(d => d.status === "AKTIF" && !d.current_unit), [activeDrivers]);
  const overdueUnits = useMemo(() => workspace.units.filter(u => u.compliance_status === "OVERDUE"), [workspace.units]);
  const dueSoonUnits = useMemo(() => workspace.units.filter(u => u.compliance_status === "DUE_SOON"), [workspace.units]);

  function driverAge(row: DriverRow): number | null {
    if (!row.birth_date) return null;
    const d = new Date(`${row.birth_date}T00:00:00`);
    if (Number.isNaN(d.getTime())) return null;
    const now = new Date();
    let age = now.getFullYear() - d.getFullYear();
    const monthDiff = now.getMonth() - d.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < d.getDate())) age--;
    return age;
  }
  function simDaysLeft(row: DriverRow): number | null {
    if (!row.sim_b2_expiry) return null;
    const d = new Date(`${row.sim_b2_expiry}T00:00:00`);
    if (Number.isNaN(d.getTime())) return null;
    return Math.round((d.getTime() - Date.now()) / 86400000);
  }
  function simStatusOf(row: DriverRow): "EXPIRED" | "DUE_SOON" | "OK" | "KOSONG" {
    const days = simDaysLeft(row);
    if (days === null) return "KOSONG";
    if (days < 0) return "EXPIRED";
    if (days <= 182) return "DUE_SOON";
    return "OK";
  }
  const [driverSortKey, setDriverSortKey] = useState<"nama" | "grup" | "usia" | "sim" | "kontak" | "unit" | "status">("nama");
  const [driverSortDir, setDriverSortDir] = useState<"asc" | "desc">("asc");
  function toggleDriverSort(key: typeof driverSortKey) {
    if (driverSortKey === key) setDriverSortDir(dir => (dir === "asc" ? "desc" : "asc"));
    else { setDriverSortKey(key); setDriverSortDir("asc"); }
  }
  function driverSortValue(row: DriverRow, key: typeof driverSortKey): string | number {
    switch (key) {
      case "nama": return row.full_name || "";
      case "grup": return row.roster_group || "";
      case "usia": return driverAge(row) ?? -1;
      case "sim": return row.sim_b2_expiry || "";
      case "kontak": return row.phone_primary || "";
      case "unit": return row.current_unit?.plate_number || "";
      case "status": return row.status || "";
      default: return "";
    }
  }
  const [driverSearch, setDriverSearch] = useState("");
  const [driverStatusFilter, setDriverStatusFilter] = useState<"ALL" | "AKTIF" | "NONAKTIF" | "PROSES">("AKTIF");
  const filteredDrivers = useMemo(() => {
    const q = driverSearch.trim().toLowerCase();
    return workspace.drivers.filter(row => {
      if (driverStatusFilter !== "ALL" && row.status !== driverStatusFilter) return false;
      if (!q) return true;
      const haystack = [row.full_name, row.nickname, row.driver_no, row.roster_group, row.phone_primary, row.nik, row.current_unit?.plate_number]
        .filter(Boolean).join(" ").toLowerCase();
      return haystack.includes(q);
    });
  }, [workspace.drivers, driverSearch, driverStatusFilter]);
  const sortedDrivers = useMemo(() => {
    const list = [...filteredDrivers];
    list.sort((a, b) => {
      const va = driverSortValue(a, driverSortKey);
      const vb = driverSortValue(b, driverSortKey);
      let cmp = 0;
      if (typeof va === "number" && typeof vb === "number") cmp = va - vb;
      else cmp = String(va).localeCompare(String(vb), "id");
      return driverSortDir === "asc" ? cmp : -cmp;
    });
    return list;
  }, [filteredDrivers, driverSortKey, driverSortDir]);
  const simDueOrExpired = useMemo(() => {
    return workspace.drivers
      .filter(d => d.status === "AKTIF" && (simStatusOf(d) === "EXPIRED" || simStatusOf(d) === "DUE_SOON"))
      .sort((a, b) => {
        const da = a.sim_b2_expiry || "9999-99-99";
        const db = b.sim_b2_expiry || "9999-99-99";
        return da.localeCompare(db);
      });
  }, [workspace.drivers]);
  const [driverView, setDriverView] = useState<"list" | "grup">("list");
  const STAFFING_TARGET: Record<"PENDEK" | "PANJANG", { utama: number; serep: number }> = {
    PENDEK: { utama: 3, serep: 1 },
    PANJANG: { utama: 4, serep: 1 },
  };
  const chassisSortKey = (code: string): [string, number] => {
    const m = code.match(/^([A-Za-z]+)-?(\d+)?/);
    return [m?.[1]?.toUpperCase() || code, m?.[2] ? parseInt(m[2], 10) : 0];
  };
  const groupChassisType = (code: string, members: DriverRow[]): "PENDEK" | "PANJANG" | null => {
    const [, num] = chassisSortKey(code);
    if (num === 1) return "PENDEK";
    if (num === 2) return "PANJANG";
    const seen = members.map(m => m.current_unit?.chassis_length).find(Boolean);
    return (seen as "PENDEK" | "PANJANG" | undefined) || null;
  };
  const driversByGroup = useMemo(() => {
    const groups: Record<string, DriverRow[]> = {};
    filteredDrivers.forEach(row => {
      const key = row.roster_group || "TANPA GRUP";
      (groups[key] = groups[key] || []).push(row);
    });
    const allGroups: Record<string, DriverRow[]> = {};
    workspace.drivers.forEach(row => {
      const key = row.roster_group || "TANPA GRUP";
      (allGroups[key] = allGroups[key] || []).push(row);
    });
    const orphanUnits: Record<string, UnitRow[]> = {};
    workspace.units.forEach(unit => {
      if (unit.status === "NONAKTIF" || unit.current_driver || !unit.roster_group) return;
      (orphanUnits[unit.roster_group] = orphanUnits[unit.roster_group] || []).push(unit);
    });
    return Object.keys(groups)
      .sort((a, b) => {
        if (a === "TANPA GRUP") return 1;
        if (b === "TANPA GRUP") return -1;
        const [letterA, numA] = chassisSortKey(a);
        const [letterB, numB] = chassisSortKey(b);
        return numA !== numB ? numA - numB : letterA.localeCompare(letterB, "id");
      })
      .map(key => {
        const allMembers = allGroups[key] || [];
        const chassisType = key === "TANPA GRUP" ? null : groupChassisType(key, allMembers);
        const target = chassisType ? STAFFING_TARGET[chassisType] : null;
        const activeMembers = allMembers.filter(m => m.status === "AKTIF");
        const utamaCount = activeMembers.filter(m => m.roster_role === "UNIT_TETAP").length;
        const serepCount = activeMembers.filter(m => m.roster_role === "SEREP").length;
        return {
          group: key,
          chassisType,
          target,
          utamaCount,
          serepCount,
          utamaShortage: target ? Math.max(0, target.utama - utamaCount) : 0,
          serepShortage: target ? Math.max(0, target.serep - serepCount) : 0,
          members: groups[key].sort((a, b) => {
            if (a.roster_role !== b.roster_role) return a.roster_role === "UNIT_TETAP" ? -1 : 1;
            return (a.full_name || "").localeCompare(b.full_name || "", "id");
          }),
          unassignedUnits: orphanUnits[key] || [],
        };
      });
  }, [filteredDrivers, workspace.drivers, workspace.units]);
  function SortTh({ label, sortKey }: { label: string; sortKey: typeof driverSortKey }) {
    const active = driverSortKey === sortKey;
    return (
      <button type="button" className={`sort-th${active ? " active" : ""}`} onClick={() => toggleDriverSort(sortKey)}>
        {label}<i className="sort-arrow">{active ? (driverSortDir === "asc" ? "▲" : "▼") : "↕"}</i>
      </button>
    );
  }

  function openNewDriver() {
    setEditingDriverId(null);
    setDriverForm({ ...EMPTY_DRIVER_FORM });
    setGuarantorForm({ ...EMPTY_GUARANTOR_FORM });
    setMessage("");
    setDriverModalOpen(true);
  }
  function openEditDriver(row: DriverRow) {
    setEditingDriverId(row.id);
    setDriverForm({
      full_name: row.full_name || "", nickname: row.nickname || "", birth_place: row.birth_place || "", birth_date: row.birth_date || "",
      domicile_address: row.domicile_address || "", phone_primary: row.phone_primary || "", phone_secondary: row.phone_secondary || "",
      nik: row.nik || "", sim_b2_number: row.sim_b2_number || "", sim_b2_expiry: row.sim_b2_expiry || "",
      education_level: row.education_level || "", driving_experience: row.driving_experience || "",
      previous_work_history: row.previous_work_history || "", training_certification: row.training_certification || "",
      health_notes: row.health_notes || "", reference_name: row.reference_name || "", reference_phone: row.reference_phone || "",
      uniform_size: row.uniform_size || "", shoe_size: row.shoe_size || "", bpjs_tk_number: row.bpjs_tk_number || "",
      status: row.status, join_date: row.join_date || "", email: row.email || "",
      roster_group: row.roster_group || "", roster_role: row.roster_role || "UNIT_TETAP",
      bank_name: row.bank_name || "", bank_account_number: row.bank_account_number || "", bank_account_holder: row.bank_account_holder || "",
      notes: row.notes || "",
      doc_photo: row.doc_photo, doc_ktp: row.doc_ktp, doc_sim: row.doc_sim, doc_kk: row.doc_kk,
      doc_guarantor_statement: row.doc_guarantor_statement, doc_guarantor_ktp: row.doc_guarantor_ktp, doc_certification: row.doc_certification,
    });
    setGuarantorForm({
      full_name: row.guarantor?.full_name || "", birth_place: row.guarantor?.birth_place || "", birth_date: row.guarantor?.birth_date || "",
      nik: row.guarantor?.nik || "", address: row.guarantor?.address || "", phone: row.guarantor?.phone || "",
      relationship: row.guarantor?.relationship || "",
    });
    setMessage("");
    setDriverModalOpen(true);
  }
  async function saveDriver(e: FormEvent) {
    e.preventDefault();
    if (!driverForm.full_name.trim()) { setMessage("Nama lengkap wajib diisi."); return; }
    if (!driverForm.phone_primary.trim()) { setMessage("No. HP aktif wajib diisi."); return; }
    setBusy(true);
    const { error } = await supabase.rpc("save_fleet_driver", {
      p_id: editingDriverId,
      p_driver: driverForm,
      p_guarantor: guarantorForm.full_name.trim() ? guarantorForm : null,
    });
    setBusy(false);
    if (error) { setMessage(err(error)); return; }
    setDriverModalOpen(false);
    setMessage(editingDriverId ? "Data supir berhasil diperbarui." : "Supir baru berhasil ditambahkan.");
    await load();
  }
  function activeDriverExportCols() {
    return DRIVER_EXPORT_COLUMNS.filter(c => driverExportCols[c.key]);
  }
  function scopedExportDrivers() {
    return driverExportScope === "aktif" ? workspace.drivers.filter(d => d.status === "AKTIF") : workspace.drivers;
  }
  function downloadDriversCsv() {
    const activeCols = activeDriverExportCols();
    const scopedDrivers = scopedExportDrivers();
    const header = ["Nama", ...activeCols.map(c => c.label)];
    const esc = (v: unknown) => {
      const s = v === null || v === undefined ? "" : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = scopedDrivers.map(d => [d.full_name, ...activeCols.map(c => c.get(d))]);
    const csv = [header, ...rows].map(r => r.map(esc).join(",")).join("\r\n");
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Data Supir ${driverExportScope === "aktif" ? "Aktif" : "Semua"} ${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setDriverExportOpen(false);
  }
  async function downloadDriversPdf() {
    const activeCols = activeDriverExportCols();
    const scopedDrivers = scopedExportDrivers();
    setBusy(true);
    try {
      const blob = await buildDriverExportPdf(
        scopedDrivers.map(d => ({ full_name: d.full_name, values: activeCols.map(c => c.get(d)) })),
        activeCols.map(c => c.label),
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Data Supir ${driverExportScope === "aktif" ? "Aktif" : "Semua"} ${new Date().toISOString().slice(0, 10)}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setDriverExportOpen(false);
    } finally {
      setBusy(false);
    }
  }
  async function changeDriverStatus(row: DriverRow, status: string) {
    setBusy(true);
    const { error } = await supabase.rpc("set_fleet_driver_status", { p_id: row.id, p_status: status });
    setBusy(false);
    if (error) { setMessage(err(error)); return; }
    await load();
  }
  async function removeDriver(row: DriverRow) {
    if (!confirm(`Nonaktifkan & hapus data supir "${row.full_name}" dari daftar? Riwayat penugasan unit akan otomatis diakhiri.`)) return;
    setBusy(true);
    const { error } = await supabase.rpc("delete_fleet_driver", { p_id: row.id });
    setBusy(false);
    if (error) { setMessage(err(error)); return; }
    setDriverSearch("");
    await load();
  }

  function openNewUnit() {
    setEditingUnitId(null);
    setUnitForm({ ...EMPTY_UNIT_FORM });
    setMessage("");
    setUnitModalOpen(true);
  }
  function openEditUnit(row: UnitRow) {
    setEditingUnitId(row.id);
    setUnitForm({
      plate_number: row.plate_number, unit_type: row.unit_type || "", brand_model: row.brand_model || "",
      year: row.year ? String(row.year) : "", status: row.status, notes: row.notes || "",
      chassis_number: row.chassis_number || "", chassis_length: row.chassis_length || "", ownership_entity: row.ownership_entity || "", location: row.location || "",
      kir_head_number: row.kir_head_number || "", kir_head_expiry: row.kir_head_expiry || "",
      kir_chassis_number: row.kir_chassis_number || "", kir_chassis_expiry: row.kir_chassis_expiry || "",
      stid_number: row.stid_number || "", stid_expiry: row.stid_expiry || "",
      stnk_five_year_expiry: row.stnk_five_year_expiry || "", stnk_annual_tax_due: row.stnk_annual_tax_due || "",
      compliance_notes: row.compliance_notes || "",
    });
    setMessage("");
    setUnitModalOpen(true);
  }
  async function saveUnit(e: FormEvent) {
    e.preventDefault();
    if (!unitForm.plate_number.trim()) { setMessage("No. plat unit wajib diisi."); return; }
    setBusy(true);
    const { error } = await supabase.rpc("save_fleet_unit", { p_id: editingUnitId, p_unit: unitForm });
    setBusy(false);
    if (error) { setMessage(err(error)); return; }
    setUnitModalOpen(false);
    setMessage(editingUnitId ? "Data unit berhasil diperbarui." : "Unit baru berhasil ditambahkan.");
    await load();
  }
  async function changeUnitStatus(row: UnitRow, status: string) {
    setBusy(true);
    const { error } = await supabase.rpc("set_fleet_unit_status", { p_id: row.id, p_status: status });
    setBusy(false);
    if (error) { setMessage(err(error)); return; }
    await load();
  }
  async function removeUnit(row: UnitRow) {
    if (!confirm(`Nonaktifkan & hapus unit "${row.plate_number}" dari daftar? Penugasan supir saat ini akan otomatis diakhiri.`)) return;
    setBusy(true);
    const { error } = await supabase.rpc("delete_fleet_unit", { p_id: row.id });
    setBusy(false);
    if (error) { setMessage(err(error)); return; }
    await load();
  }

  function openAssignForUnit(row: UnitRow) { setAssignTarget({ kind: "unit", id: row.id, label: row.plate_number }); setAssignPick(""); }
  function openAssignForDriver(row: DriverRow) { setAssignTarget({ kind: "driver", id: row.id, label: row.full_name }); setAssignPick(""); }
  async function confirmAssign() {
    if (!assignTarget || !assignPick) return;
    setBusy(true);
    const unit_id = assignTarget.kind === "unit" ? assignTarget.id : assignPick;
    const driver_id = assignTarget.kind === "driver" ? assignTarget.id : assignPick;
    const { error } = await supabase.rpc("assign_unit_to_driver", { p_unit_id: unit_id, p_driver_id: driver_id });
    setBusy(false);
    if (error) { setMessage(err(error)); return; }
    setAssignTarget(null);
    setMessage("Penugasan unit-supir berhasil disimpan.");
    await load();
  }
  async function releaseAssignment(unitId: string) {
    const unit = workspace.units.find(u => u.id === unitId);
    if (!unit?.current_driver) return;
    if (!confirm(`Lepas penugasan "${unit.plate_number}" dari ${unit.current_driver.full_name}?`)) return;
    setBusy(true);
    const { data } = await supabase
      .from("fleet_unit_assignments")
      .select("id")
      .eq("unit_id", unitId)
      .eq("status", "AKTIF")
      .maybeSingle();
    if (data?.id) {
      await supabase.rpc("release_unit_assignment", { p_assignment_id: data.id });
    }
    setBusy(false);
    await load();
  }

  // ===== Dokumen Aset handlers =====
  function openNewDoc() {
    setEditingDocId(null);
    setDocForm({ ...EMPTY_DOC_FORM });
    setDocFile(null);
    setMessage("");
    setDocModalOpen(true);
  }
  function openEditDoc(row: AssetDocumentRow) {
    setEditingDocId(row.id);
    setDocForm({
      owner_type: row.owner_type, owner_id: row.owner_id, doc_type: row.doc_type, doc_number: row.doc_number || "",
      issued_date: row.issued_date || "", expiry_date: row.expiry_date || "", notes: row.notes || "",
    });
    setDocFile(null);
    setMessage("");
    setDocModalOpen(true);
  }
  async function saveDocument(e: FormEvent) {
    e.preventDefault();
    if (!docForm.owner_id) { setMessage("Pilih pemilik dokumen (unit/supir) terlebih dahulu."); return; }
    if (!docForm.doc_type.trim()) { setMessage("Jenis dokumen wajib diisi."); return; }
    setBusy(true);
    let filePath: string | undefined;
    let fileName: string | undefined;
    if (docFile) {
      setDocUploading(true);
      const path = `${docForm.owner_type}/${docForm.owner_id}/${Date.now()}_${docFile.name}`;
      const { error: upErr } = await supabase.storage.from("fleet-asset-docs").upload(path, docFile, { upsert: true });
      setDocUploading(false);
      if (upErr) { setBusy(false); setMessage(err(upErr)); return; }
      filePath = path;
      fileName = docFile.name;
    }
    const { error } = await supabase.rpc("save_fleet_asset_document", {
      p_id: editingDocId,
      p_doc: { ...docForm, ...(filePath ? { file_path: filePath, file_name: fileName } : {}) },
    });
    setBusy(false);
    if (error) { setMessage(err(error)); return; }
    setDocModalOpen(false);
    setMessage(editingDocId ? "Dokumen berhasil diperbarui." : "Dokumen baru berhasil ditambahkan.");
    await loadDocuments();
  }
  async function deleteDocument(row: AssetDocumentRow) {
    if (!confirm(`Hapus dokumen "${row.doc_type}" milik ${row.owner_label || "-"}?`)) return;
    setBusy(true);
    const { error } = await supabase.rpc("delete_fleet_asset_document", { p_id: row.id });
    setBusy(false);
    if (error) { setMessage(err(error)); return; }
    await loadDocuments();
  }
  async function openDocFile(row: AssetDocumentRow) {
    if (!row.file_path) { setMessage("Dokumen ini belum punya file terlampir."); return; }
    const { data, error } = await supabase.storage.from("fleet-asset-docs").createSignedUrl(row.file_path, 300);
    if (error || !data?.signedUrl) { setMessage(err(error) || "Gagal membuka file."); return; }
    window.open(data.signedUrl, "_blank");
  }
  async function downloadDocFile(row: AssetDocumentRow) {
    if (!row.file_path) { setMessage("Dokumen ini belum punya file terlampir."); return; }
    const { data, error } = await supabase.storage.from("fleet-asset-docs").createSignedUrl(row.file_path, 300, { download: row.file_name || true } as any);
    if (error || !data?.signedUrl) { setMessage(err(error) || "Gagal mengunduh file."); return; }
    const a = document.createElement("a");
    a.href = data.signedUrl;
    a.download = row.file_name || "dokumen";
    a.click();
  }

  // ===== Kartu Service handlers =====
  function openServiceCard(unitId: string) {
    setSelectedServiceUnitId(unitId);
    setServiceFilterUnit(unitId);
    setServiceFilterFrom("");
    setServiceFilterTo("");
  }
  function closeServiceCard() {
    setSelectedServiceUnitId(null);
    setServiceFilterUnit("");
  }
  async function startRepairFromFinding(finding: RepairFindingRow) {
    setStartingRepairId(finding.id);
    const { error } = await supabase.rpc("start_repair_from_finding", { p_finding_id: finding.id });
    setStartingRepairId(null);
    if (error) { setMessage(err(error)); return; }
    setMessage(`Kartu Service untuk ${finding.plate_number} sudah dibuka dari temuan pengecekan.`);
    await Promise.all([loadRepairFindings(), loadServiceCards(), loadServiceOrders()]);
  }

  // ===== Pengecekan Rutin handlers =====
  async function pinSchedule() {
    if (!pinForm.unit_id || !pinForm.scheduled_date) { setMessage("Pilih unit dan tanggal terlebih dulu."); return; }
    setScheduleBusy(true);
    const { error } = await supabase.rpc("save_fleet_inspection_schedule", { p_id: null, p_item: { unit_id: pinForm.unit_id, scheduled_date: pinForm.scheduled_date } });
    setScheduleBusy(false);
    if (error) { setMessage(err(error)); return; }
    setPinForm({ unit_id: "", scheduled_date: new Date().toISOString().slice(0, 10) });
    await loadSchedule();
  }
  async function cancelScheduleSlot(item: ScheduleItemRow) {
    if (!confirm(`Batalkan jadwal ${item.plate_number} tanggal ${item.scheduled_date}?`)) return;
    const { error } = await supabase.rpc("save_fleet_inspection_schedule", { p_id: item.id, p_item: { cancel: true } });
    if (error) { setMessage(err(error)); return; }
    await loadSchedule();
  }
  function openSwapSlot(item: ScheduleItemRow) {
    setSwapSlotId(item.id);
    setSwapDate(item.scheduled_date);
  }
  async function confirmSwapSlot(item: ScheduleItemRow) {
    if (!swapDate) { setMessage("Pilih tanggal baru dulu."); return; }
    const { error } = await supabase.rpc("save_fleet_inspection_schedule", { p_id: item.id, p_item: { unit_id: item.unit_id, scheduled_date: swapDate } });
    if (error) { setMessage(err(error)); return; }
    setSwapSlotId(null);
    setSwapDate("");
    await loadSchedule();
  }
  function goPrevWeek() { setWeekStart(prev => addDaysISO(prev, -7)); }
  function goNextWeek() { setWeekStart(prev => addDaysISO(prev, 7)); }
  function applyFormData(data: InspectionFormData) {
    setActiveForm(data);
    setFormHeader({
      inspection_date: data.inspection_date || nowLocalDate(),
      check_time: data.check_time ? data.check_time.slice(0, 16) : "",
      odometer_km: data.odometer_km != null ? String(data.odometer_km) : "",
      location: data.location || "", driver_id: data.driver_id || "", driver_name: data.driver_name || "",
      mechanic_id: data.mechanic_id || "", mechanic_name: data.mechanic_name || "",
      surveyor_id: data.surveyor_id || "", surveyor_name: data.surveyor_name || "",
    });
    const resultsMap: Record<string, { result_status: string; notes: string }> = {};
    (data.results || []).forEach(r => { resultsMap[r.item_id] = { result_status: r.result_status, notes: r.notes || "" }; });
    setFormResults(resultsMap);
    const tiresMap: Record<string, TireFormRow> = {};
    (data.tire_readings || []).forEach(t => {
      tiresMap[t.position_code] = {
        mechanic_condition_pct: t.mechanic_condition_pct != null ? String(Math.round(t.mechanic_condition_pct * 100)) : "",
        pressure_psi_before: t.pressure_psi_before != null ? String(t.pressure_psi_before) : "", notes: t.notes || "",
        jenis_ban: t.jenis_ban || "", brand: t.brand || "", serial_number: t.serial_number || "",
        manufacture_year: t.manufacture_year != null ? String(t.manufacture_year) : "",
      };
    });
    setFormTires(tiresMap);
    setChassisOverride(null);
    setFormBattery((data.battery_readings || []).length ? data.battery_readings.map(b => ({ position_label: b.position_label || "Aki", condition_status: b.condition_status || "BAIK", notes: b.notes || "" })) : EMPTY_BATTERY);
    setFormFindings((data.findings || []).map(f => ({ description: f.description, damage_type_id: f.damage_type_id || "", severity: f.severity || "MINOR", planned_repair_date: f.planned_repair_date || "", tindakan: (f as any).tindakan || "" })));
  }
  async function openInspectionForm(scheduleId: string | null, unitId: string) {
    setFormBusy(true);
    const { data, error } = await supabase.rpc("start_fleet_inspection_form", { p_schedule_id: scheduleId, p_unit_id: unitId });
    setFormBusy(false);
    if (error) { setMessage(err(error)); return; }
    applyFormData(data as InspectionFormData);
    if (!(data as InspectionFormData).check_time) {
      setFormHeader(prev => ({ ...prev, inspection_date: prev.inspection_date || nowLocalDate(), check_time: nowLocalDateTime() }));
    }
    setInspSubTab("form");
  }
  async function resumeInspectionForm(formId: string) {
    setFormBusy(true);
    const { data, error } = await supabase.rpc("get_fleet_inspection_form", { p_id: formId });
    setFormBusy(false);
    if (error) { setMessage(err(error)); return; }
    applyFormData(data as InspectionFormData);
    setInspSubTab("form");
  }
  function addFinding() { setFormFindings(prev => [...prev, { description: "", damage_type_id: "", severity: "MINOR", planned_repair_date: "", tindakan: "" }]); }
  function removeFinding(idx: number) { setFormFindings(prev => prev.filter((_, i) => i !== idx)); }
  async function submitInspectionForm(submit: boolean) {
    if (!activeForm) return;
    if (submit) {
      if (!formHeader.odometer_km) { setMessage("KM saat pengecekan wajib diisi."); return; }
      const missing = activeForm.checklist_items.filter(ci => ci.is_mandatory && !formResults[ci.id]?.result_status);
      if (missing.length > 0) { setMessage(`Masih ada ${missing.length} item checklist wajib yang belum diisi.`); return; }
      const unpaired = Object.entries(formTires).filter(([, v]) => Boolean(v.mechanic_condition_pct) !== Boolean(v.pressure_psi_before));
      if (unpaired.length > 0) {
        const labels = unpaired.map(([code]) => TIRE_POSITIONS.find(p => p.code === code)?.label || code).join(", ");
        setMessage(`Kondisi dan tekanan ban wajib diisi bersamaan. Lengkapi posisi: ${labels}.`);
        return;
      }
    }
    setFormBusy(true);
    const resultsPayload = Object.entries(formResults).filter(([, v]) => v.result_status).map(([item_id, v]) => ({ item_id, result_status: v.result_status, notes: v.notes || null }));
    const tiresPayload = Object.entries(formTires).filter(([, v]) => v.mechanic_condition_pct || v.pressure_psi_before || v.brand || v.serial_number || v.jenis_ban).map(([position_code, v]) => ({
      position_code, mechanic_condition_pct: v.mechanic_condition_pct ? Number(v.mechanic_condition_pct) / 100 : null,
      pressure_psi_before: v.pressure_psi_before || null, notes: v.notes || null,
      jenis_ban: v.jenis_ban || null, brand: v.brand || null, serial_number: v.serial_number || null,
      manufacture_year: v.manufacture_year || null,
    }));
    const batteryPayload = formBattery.map(b => ({ battery_id: null, condition_status: b.condition_status, notes: b.notes || null, position_label: b.position_label }));
    const findingsPayload = formFindings.filter(f => f.description.trim()).map(f => ({ description: f.description, damage_type_id: f.damage_type_id || null, severity: f.severity, planned_repair_date: f.planned_repair_date || null, tindakan: f.tindakan || null }));

    const { error } = await supabase.rpc("save_fleet_inspection_form", {
      p_id: activeForm.id,
      p_form: {
        inspection_date: formHeader.inspection_date, check_time: formHeader.check_time ? new Date(formHeader.check_time).toISOString() : null,
        odometer_km: formHeader.odometer_km || null, location: formHeader.location || null,
        driver_id: formHeader.driver_id || null, driver_name: formHeader.driver_name || null,
        mechanic_id: formHeader.mechanic_id || null, mechanic_name: formHeader.mechanic_name || null,
        surveyor_id: formHeader.surveyor_id || null, surveyor_name: formHeader.surveyor_name || null,
      },
      p_results: resultsPayload, p_tire_readings: tiresPayload, p_battery_readings: batteryPayload, p_findings: findingsPayload,
      p_submit: submit,
    });
    setFormBusy(false);
    if (error) { setMessage(err(error)); return; }
    setMessage(submit ? "Form pengecekan berhasil disubmit." : "Draft tersimpan.");
    if (submit) {
      setActiveForm(null);
      setInspSubTab("kalender");
      await loadSchedule();
    }
  }

  function openNewService(unitId?: string) {
    setEditingServiceId(null);
    setServiceForm({ ...EMPTY_SERVICE_FORM, unit_id: unitId || "" });
    setServicePartsForm([]);
    setServiceMechanicsForm([]);
    setMessage("");
    setServiceModalOpen(true);
  }
  function openEditService(row: ServiceOrderRow) {
    setEditingServiceId(row.id);
    setServiceForm({
      unit_id: row.unit_id, km_current: row.km_current != null ? String(row.km_current) : "",
      service_date: row.service_date, service_type: row.service_type, category_code: row.category_code || "TR",
      damage_type_id: row.damage_type_id || "", complaint: row.complaint || "", finding: row.finding || "",
      root_cause: row.root_cause || "", km_in: row.km_in != null ? String(row.km_in) : "",
      repair_started_at: row.repair_started_at ? row.repair_started_at.slice(0, 16) : "",
      repair_finished_at: row.repair_finished_at ? row.repair_finished_at.slice(0, 16) : "",
      vendor_or_workshop: row.vendor_or_workshop || "", cost: row.cost != null ? String(row.cost) : "",
      next_inspection_due: row.next_inspection_due || "", next_service_due: row.next_service_due || "",
      status: row.status, notes: row.notes || "",
      parts_ready: row.parts_ready, estimated_hours: row.estimated_hours != null ? String(row.estimated_hours) : "",
    });
    setServicePartsForm(row.parts.map(p => ({ ...p })));
    setServiceMechanicsForm(row.mechanics.map(m => ({ ...m })));
    setMessage("");
    setServiceModalOpen(true);
  }
  async function saveServiceOrder(e: FormEvent) {
    e.preventDefault();
    if (!serviceForm.unit_id) { setMessage("Pilih unit terlebih dahulu."); return; }
    if (!serviceForm.km_current) { setMessage("KM saat ini wajib diisi."); return; }
    if (!serviceForm.km_in) { setMessage("KM awal masuk wajib diisi."); return; }
    setBusy(true);
    const { error } = await supabase.rpc("save_fleet_service_order", {
      p_id: editingServiceId,
      p_order: serviceForm,
      p_parts: servicePartsForm.filter(p => p.part_name.trim()),
      p_mechanics: serviceMechanicsForm.filter(m => m.mechanic_name.trim()),
    });
    setBusy(false);
    if (error) { setMessage(err(error)); return; }
    setServiceModalOpen(false);
    setMessage(editingServiceId ? "Kartu service berhasil diperbarui." : "Kartu service baru berhasil dibuat.");
    await Promise.all([loadServiceOrders(), loadServiceCards(), loadRepairTimeEstimates()]);
  }
  async function deleteServiceOrder(row: ServiceOrderRow) {
    if (!confirm(`Hapus kartu service "${row.service_no}"?`)) return;
    setBusy(true);
    const { error } = await supabase.rpc("delete_fleet_service_order", { p_id: row.id });
    setBusy(false);
    if (error) { setMessage(err(error)); return; }
    await loadServiceOrders();
  }
  async function startServiceRepair(row: ServiceOrderRow) {
    if (!row.mechanics.some(m => m.employee_id)) {
      setMessage("Tugaskan minimal satu mekanik (terhubung akun karyawan) dulu sebelum mulai kerjakan.");
      openEditService(row);
      return;
    }
    if (!row.parts_ready) {
      setMessage("Part belum ditandai lengkap. Centang \"Part sudah lengkap\" dulu di kartu service.");
      openEditService(row);
      return;
    }
    setServiceStageBusyId(row.id);
    const { error } = await supabase.rpc("start_fleet_service_repair", { p_id: row.id });
    setServiceStageBusyId(null);
    if (error) { setMessage(err(error)); return; }
    setMessage(`Perbaikan ${row.plate_number} dimulai.`);
    await loadServiceOrders();
  }
  async function finishServiceRepair(row: ServiceOrderRow) {
    setServiceStageBusyId(row.id);
    const { error } = await supabase.rpc("finish_fleet_service_repair", { p_id: row.id });
    setServiceStageBusyId(null);
    if (error) { setMessage(err(error)); return; }
    setMessage(`Perbaikan ${row.plate_number} ditandai selesai.`);
    await loadServiceOrders();
  }
  function addServicePart() { setServicePartsForm([...servicePartsForm, { part_name: "", qty: 1, unit_cost: null }]); }
  function addServiceMechanic() { setServiceMechanicsForm([...serviceMechanicsForm, { employee_id: null, mechanic_name: "", role_note: "" }]); }

  async function downloadServiceCardPdf(row: ServiceOrderRow) {
    setServicePdfBusyId(row.id);
    setMessage("");
    try {
      const blob = await buildBiodataPdfBlob({
        docTitle: "KARTU SERVICE UNIT",
        subtitle: `${row.plate_number || "-"} · ${row.service_no}`,
        sections: [
          {
            heading: "Identitas & Jenis Pekerjaan",
            fields: [
              ["No. Kartu", row.service_no], ["Unit", row.plate_number],
              fieldDate("Tanggal Service", row.service_date),
              ["Jenis Service", row.service_type === "PREVENTIVE" ? "Preventive" : "Corrective"],
              ["Kategori", row.category_code ? `${row.category_code} - ${DAMAGE_CATEGORY_LABEL[row.category_code] || ""}` : "-"],
              ["Jenis Kerusakan", row.damage_name], ["Status Akhir", SERVICE_STATUS_LABEL[row.status] || row.status],
            ],
          },
          {
            heading: "Kerusakan & Perbaikan",
            fields: [
              ["Keluhan", row.complaint], ["Temuan", row.finding], ["Penyebab", row.root_cause],
              ["KM Saat Ini", row.km_current != null ? String(row.km_current) : null],
              ["KM Awal Masuk", row.km_in != null ? String(row.km_in) : null],
              ["Mulai Perbaikan", row.repair_started_at ? new Date(row.repair_started_at).toLocaleString("id-ID") : null],
              ["Selesai Perbaikan", row.repair_finished_at ? new Date(row.repair_finished_at).toLocaleString("id-ID") : null],
              ["Downtime (jam)", row.downtime_hours != null ? row.downtime_hours.toFixed(1) : null],
            ],
          },
          {
            heading: "Part & Biaya",
            fields: [
              ["Part Diganti", row.parts.map(p => `${p.part_name} (${p.qty})`).join(", ") || "-"],
              ["Vendor / Bengkel", row.vendor_or_workshop],
              ["Biaya", row.cost != null ? `Rp ${row.cost.toLocaleString("id-ID")}` : null],
              ["Yang Mengerjakan", row.mechanics.map(m => m.mechanic_name).join(", ") || "-"],
              fieldDate("Next Inspection", row.next_inspection_due), fieldDate("Next Service", row.next_service_due),
            ],
          },
          { heading: "Catatan", fields: [["Catatan", row.notes]] },
        ],
        footerNote: "Dokumen ini dihasilkan otomatis dari menu Aset Management - Kartu Service.",
      });
      const url = URL.createObjectURL(blob);
      setPdfViewer({ title: `Kartu Service — ${row.service_no}`, blobUrl: url, fileName: `KartuService_${row.service_no}.pdf` });
    } catch (e) {
      setMessage(err(e));
    } finally {
      setServicePdfBusyId(null);
    }
  }

  async function downloadServiceOrdersBulkPdf() {
    setServiceReportBusy(true);
    setMessage("");
    try {
      const rows: ServiceReportRow[] = serviceOrders.map((o, idx) => ({
        no: idx + 1, serviceNo: o.service_no, plate: o.plate_number || "-",
        tanggal: o.service_date, jenis: o.service_type === "PREVENTIVE" ? "Preventive" : "Corrective",
        kategori: o.category_code || "-", kerusakan: o.damage_name || o.complaint || "-",
        part: o.parts.map(p => p.part_name).join(", ") || "-", kmAwal: o.km_in != null ? String(o.km_in) : "-",
        mekanik: o.mechanics.map(m => m.mechanic_name).join(", ") || "-",
        downtime: o.downtime_hours != null ? `${o.downtime_hours.toFixed(1)} jam` : "-",
        biaya: o.cost != null ? `Rp ${o.cost.toLocaleString("id-ID")}` : "-",
        status: SERVICE_STATUS_LABEL[o.status] || o.status,
      }));
      const periodLabel = serviceFilterFrom || serviceFilterTo ? `${serviceFilterFrom || "awal"} s.d. ${serviceFilterTo || "sekarang"}` : "Semua periode";
      const blob = await buildServiceOrdersReportPdf(rows, "LAPORAN KARTU SERVICE ARMADA", periodLabel);
      const url = URL.createObjectURL(blob);
      setPdfViewer({ title: "Laporan Kartu Service", blobUrl: url, fileName: `Laporan_Kartu_Service_${new Date().toISOString().slice(0, 10)}.pdf` });
    } catch (e) {
      setMessage(err(e));
    } finally {
      setServiceReportBusy(false);
    }
  }

  async function recordEvidence(picks: Record<string, string>) {
    if (!evidencePickerFor) return;
    const entries = Object.entries(picks).filter(([, targetItemId]) => targetItemId);
    if (entries.length === 0) return;
    setBusy(true);
    for (const [, targetItemId] of entries) {
      const { error } = await supabase.rpc("record_service_kpi_evidence", { p_service_order_id: evidencePickerFor.id, p_target_item_id: targetItemId });
      if (error) { setBusy(false); setMessage(err(error)); return; }
    }
    setBusy(false);
    setEvidencePickerFor(null);
    setMessage(`Kartu service berhasil dijadikan bukti KPI untuk ${entries.length} mekanik.`);
    await loadServiceOrders();
  }

  // ===== Manajemen Ban handlers =====
  function openTireManager(unitId: string) { setTireModalUnitId(unitId); setNewTireFormOpen(false); setTireForm({ ...EMPTY_TIRE_FORM }); }
  function closeTireManager() { setTireModalUnitId(null); setTires([]); }
  async function saveTireAndInstall(e: FormEvent) {
    e.preventDefault();
    if (!tireForm.tire_id_code.trim()) { setMessage("Kode Tire ID wajib diisi."); return; }
    if (!tireForm.position_code) { setMessage("Pilih posisi pemasangan."); return; }
    setBusy(true);
    const { data: newId, error } = await supabase.rpc("save_fleet_tire", {
      p_id: null,
      p_tire: { ...tireForm, status: "IN_SERVICE" },
    });
    if (error) { setBusy(false); setMessage(err(error)); return; }
    const { error: evError } = await supabase.rpc("record_tire_event", {
      p_event: {
        tire_id: newId, unit_id: tireModalUnitId, position_code: tireForm.position_code,
        event_type: "NEW_INSTALL", event_date: new Date().toISOString().slice(0, 10), km_at_event: tireForm.km_at_event, notes: "Pasang ban baru",
      },
    });
    setBusy(false);
    if (evError) { setMessage(err(evError)); return; }
    setNewTireFormOpen(false);
    setTireForm({ ...EMPTY_TIRE_FORM });
    setMessage("Ban baru berhasil dipasang.");
    await loadTires(tireModalUnitId);
  }
  async function submitTireEvent(e: FormEvent) {
    e.preventDefault();
    if (!tireEventFor) return;
    setBusy(true);
    const { error } = await supabase.rpc("record_tire_event", {
      p_event: {
        tire_id: tireEventFor.id, unit_id: tireModalUnitId,
        position_code: tireEventForm.position_code || tireEventFor.current_position_code,
        event_type: tireEventForm.event_type, event_date: tireEventForm.event_date,
        km_at_event: tireEventForm.km_at_event, cost: tireEventForm.cost, notes: tireEventForm.notes,
      },
    });
    setBusy(false);
    if (error) { setMessage(err(error)); return; }
    setTireEventFor(null);
    setTireEventForm({ ...EMPTY_TIRE_EVENT_FORM });
    setMessage("Kejadian ban berhasil dicatat.");
    await loadTires(tireModalUnitId);
  }
  async function submitTireInspection(e: FormEvent) {
    e.preventDefault();
    if (!tireInspectFor) return;
    setBusy(true);
    const { error } = await supabase.rpc("add_tire_inspection", { p_inspection: { ...tireInspectForm, tire_id: tireInspectFor.id } });
    setBusy(false);
    if (error) { setMessage(err(error)); return; }
    setTireInspectFor(null);
    setTireInspectForm({ ...EMPTY_TIRE_INSPECT_FORM });
    setMessage("Inspeksi ban berhasil disimpan.");
    await loadTires(tireModalUnitId);
  }
  async function openTireHistory(row: TireRow) {
    setTireHistoryFor(row);
    const { data, error } = await supabase.rpc("get_fleet_tire_history", { p_tire_id: row.id });
    if (error) { setMessage(err(error)); return; }
    setTireHistoryData(data as any);
  }
  async function downloadTireHistoryPdf(row: TireRow) {
    if (!tireHistoryData) return;
    const blob = await buildBiodataPdfBlob({
      docTitle: "RIWAYAT BAN",
      subtitle: `${row.tire_id_code} · ${row.brand || "-"} ${row.size || ""}`,
      sections: [
        {
          heading: "Identitas Ban",
          fields: [
            ["Tire ID", row.tire_id_code], ["Brand", row.brand], ["Tipe", row.tire_type], ["Ukuran", row.size],
            fieldDate("Tanggal Beli", row.purchase_date), ["Status", TIRE_STATUS_LABEL[row.status] || row.status],
            ["Jumlah Vulkanisir", String(row.retread_count)], ["Jumlah Tambal", String(row.repair_count)],
          ],
        },
        {
          heading: "Posisi Saat Ini & Keausan",
          fields: [
            ["Unit Terpasang", row.current_plate_number], ["Posisi", row.current_position_code],
            ["Wear % (Tapak)", row.wear_pct_tapak != null ? `${(row.wear_pct_tapak * 100).toFixed(1)}%` : "-"],
            ["Wear % (Proyeksi KM)", row.wear_pct_km != null ? `${(row.wear_pct_km * 100).toFixed(1)}%` : "-"],
          ],
        },
        {
          heading: "Riwayat Posisi",
          fields: (tireHistoryData.positions || []).map((p: any) => [
            `${p.position_code || "-"} (${p.unit_id ? "unit" : "-"})`,
            `${p.mounted_at || "-"} s.d. ${p.removed_at || "sekarang"} · KM ${p.km_in ?? "-"} - ${p.km_out ?? "-"}`,
          ] as [string, string]),
        },
        {
          heading: "Riwayat Kejadian",
          fields: (tireHistoryData.events || []).map((ev: any) => [
            `${TIRE_EVENT_LABEL[ev.event_type] || ev.event_type} · ${ev.event_date}`,
            ev.notes || "-",
          ] as [string, string]),
        },
      ],
      footerNote: "Dokumen ini dihasilkan otomatis dari menu Aset Management - Manajemen Ban.",
    });
    const url = URL.createObjectURL(blob);
    setPdfViewer({ title: `Riwayat Ban — ${row.tire_id_code}`, blobUrl: url, fileName: `Riwayat_Ban_${row.tire_id_code}.pdf` });
  }

  // ===== Dashboard chart rendering =====
  useEffect(() => {
    if (tabMain !== "dashboard" || !dashboardData) return;
    let cancelled = false;
    (async () => {
      const Chart = await loadChartJs();
      if (cancelled) return;
      Object.values(chartRefs.current).forEach(c => c?.destroy());
      chartRefs.current = {};
      const months = dashboardData.months || [];
      const labels = months.map((m: any) => m.month);
      const grid = { color: "rgba(128,128,128,0.15)" };
      const base = { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { font: { size: 11 } } } } };
      const ax = { x: { ticks: { font: { size: 10 } }, grid: { display: false } }, y: { ticks: { font: { size: 10 } }, grid } };
      const c1 = document.getElementById("fleet-chart-usage") as HTMLCanvasElement | null;
      const c2 = document.getElementById("fleet-chart-newretread") as HTMLCanvasElement | null;
      const c3 = document.getElementById("fleet-chart-patch") as HTMLCanvasElement | null;
      const c4 = document.getElementById("fleet-chart-damage") as HTMLCanvasElement | null;
      if (c1) chartRefs.current.c1 = new Chart(c1, { type: "line", data: { labels, datasets: [{ label: "Wear rata-rata % (tapak)", data: months.map((m: any) => m.avg_wear_pct_tapak != null ? Math.round(m.avg_wear_pct_tapak * 1000) / 10 : null), borderColor: "#0F6E56", backgroundColor: "rgba(15,110,86,0.15)", fill: true, tension: 0.3 }] }, options: { ...base, scales: ax } });
      if (c2) chartRefs.current.c2 = new Chart(c2, { type: "bar", data: { labels, datasets: [{ label: "Baru", data: months.map((m: any) => m.new_install), backgroundColor: "#378ADD" }, { label: "Kirim Vulkanisir", data: months.map((m: any) => m.sent_to_retread), backgroundColor: "#EF9F27" }, { label: "Kembali Vulkanisir", data: months.map((m: any) => m.retread_returned), backgroundColor: "#639922" }] }, options: { ...base, scales: { x: { ...ax.x, stacked: true }, y: { ...ax.y, stacked: true } } } });
      if (c3) chartRefs.current.c3 = new Chart(c3, { type: "bar", data: { labels, datasets: [{ label: "Tambal Ban", data: months.map((m: any) => m.patch_repair), backgroundColor: "#D85A30" }] }, options: { ...base, plugins: { legend: { display: false } }, scales: ax } });
      const damage = (dashboardData.damage_breakdown || []).slice(0, 10);
      if (c4) chartRefs.current.c4 = new Chart(c4, { type: "bar", data: { labels: damage.map((d: any) => d.damage_name), datasets: [{ label: "Kejadian", data: damage.map((d: any) => d.count), backgroundColor: "#7F77DD" }] }, options: { ...base, indexAxis: "y", plugins: { legend: { display: false } }, scales: ax } });
    })();
    return () => { cancelled = true; };
  }, [dashboardData, tabMain]);

  return (
    <section className="fleet-module">
      <div className="employee-titlebar">
        <div>
          <p className="eyebrow">HCGA · ASET &amp; OPERASIONAL{readOnly ? " · MODE LIHAT" : ""}</p>
          <h1>Aset Management</h1>
          <p>Unit truk, mitra pengemudi, dan kepatuhan dokumen.</p>
        </div>
      </div>

      <div className="employee-summary fleet-summary">
        <article><span>Supir aktif</span><strong>{workspace.drivers.filter(d => d.status === "AKTIF").length}</strong><small>Total mitra pengemudi aktif</small></article>
        <article><span>Unit aktif</span><strong>{workspace.units.filter(u => u.status === "AKTIF").length}</strong><small>Total unit truk aktif</small></article>
        <article><span>Unit belum bersupir</span><strong>{unassignedUnits.length}</strong><small>Perlu penugasan supir</small></article>
        <article><span>Supir belum ada unit</span><strong>{unassignedDrivers.length}</strong><small>Perlu penugasan unit</small></article>
        <article className={overdueUnits.length > 0 ? "stat-danger" : ""}><span>Dokumen lewat jatuh tempo</span><strong>{overdueUnits.length}</strong><small>Segera tindak lanjuti</small></article>
        <article className={dueSoonUnits.length > 0 ? "stat-warning" : ""}><span>Dokumen segera jatuh tempo</span><strong>{dueSoonUnits.length}</strong><small>Dalam waktu dekat</small></article>
      </div>

      {message && <div className="fleet-message"><span>{message}</span><button type="button" onClick={() => setMessage("")} aria-label="Tutup">×</button></div>}

      <nav className="icon-tabs" aria-label="Bagian Aset Management">
        <button type="button" aria-label="Data Aset" className={`icon-tab${tabMain === "aset" ? " active" : ""}`} onClick={() => setTabMain("aset")}>
          <span className="icon-tab-circle red" aria-hidden="true">👥</span>
          <span className="icon-tab-tooltip">Data Aset</span>
        </button>
        <button type="button" aria-label={`Dokumen Aset, ${documents.length} dokumen`} className={`icon-tab${tabMain === "dokumen" ? " active" : ""}`} onClick={() => setTabMain("dokumen")}>
          <span className="icon-tab-circle navy" aria-hidden="true">📄</span>
          <span className="icon-tab-tooltip">Dokumen Aset · {documents.length}</span>
        </button>
        <button type="button" aria-label="Pengecekan Rutin" className={`icon-tab${tabMain === "pengecekan" ? " active" : ""}`} onClick={() => setTabMain("pengecekan")}>
          <span className="icon-tab-circle amber" aria-hidden="true">🛞</span>
          <span className="icon-tab-tooltip">Pengecekan Rutin</span>
        </button>
        <button type="button" aria-label={`Kartu Service, ${serviceCards.length || workspace.units.length} unit`} className={`icon-tab${tabMain === "service" ? " active" : ""}`} onClick={() => { setTabMain("service"); setSelectedServiceUnitId(null); }}>
          <span className="icon-tab-circle green" aria-hidden="true">🔧</span>
          <span className="icon-tab-tooltip">Kartu Service · {serviceCards.length || workspace.units.length}</span>
        </button>
        <button type="button" aria-label="Dashboard" className={`icon-tab${tabMain === "dashboard" ? " active" : ""}`} onClick={() => setTabMain("dashboard")}>
          <span className="icon-tab-circle purple" aria-hidden="true">📊</span>
          <span className="icon-tab-tooltip">Dashboard</span>
        </button>
        {canManageAccess && (
          <button type="button" aria-label="Akses ESS" className={`icon-tab${tabMain === "akses" ? " active" : ""}`} onClick={() => setTabMain("akses")}>
            <span className="icon-tab-circle blue" aria-hidden="true">🔐</span>
            <span className="icon-tab-tooltip">Akses ESS</span>
          </button>
        )}
      </nav>

      {tabMain === "aset" && (<>
      <nav className="fleet-tabs-sub">
        <button type="button" className={tab === "supir" ? "active" : ""} onClick={() => setTab("supir")}>Supir ({workspace.drivers.length})</button>
        <button type="button" className={tab === "unit" ? "active" : ""} onClick={() => setTab("unit")}>Unit Truk ({workspace.units.length})</button>
        <button type="button" className={`fleet-tab-warning${tab === "sim" ? " active" : ""}`} onClick={() => setTab("sim")}>SIM Segera Habis ({simDueOrExpired.length})</button>
      </nav>

      {tab === "supir" ? (
        <section className="fleet-panel">
          <div className="fleet-panel-toolbar">
            <span>{busy ? "Memuat…" : filteredDrivers.length === workspace.drivers.length ? `${workspace.drivers.length} supir terdaftar` : `${filteredDrivers.length} dari ${workspace.drivers.length} supir`}</span>
            <div className="fleet-toolbar-actions">
              <div className="fleet-view-toggle" role="tablist" aria-label="Tampilan daftar supir">
                <button type="button" className={driverView === "list" ? "active" : ""} onClick={() => setDriverView("list")}>☰ Semua</button>
                <button type="button" className={driverView === "grup" ? "active" : ""} onClick={() => setDriverView("grup")}>🏆 Per Grup</button>
              </div>
              <button type="button" onClick={() => setDriverExportOpen(true)}>⬇ Download Data</button>
              {!readOnly && <button type="button" className="primary-action" onClick={openNewDriver}>+ Tambah Supir</button>}
            </div>
          </div>
          <div className="fleet-panel-filters">
            <input type="search" className="fleet-search-input" placeholder="Cari nama, No. Supir, No. HP, grup, unit…" value={driverSearch} onChange={e => setDriverSearch(e.target.value)} aria-label="Cari supir" />
            <div className="fleet-view-toggle fleet-status-toggle" role="tablist" aria-label="Filter status supir">
              <button type="button" className={driverStatusFilter === "ALL" ? "active" : ""} onClick={() => setDriverStatusFilter("ALL")}>Semua</button>
              <button type="button" className={driverStatusFilter === "AKTIF" ? "active" : ""} onClick={() => setDriverStatusFilter("AKTIF")}>Aktif</button>
              <button type="button" className={driverStatusFilter === "PROSES" ? "active" : ""} onClick={() => setDriverStatusFilter("PROSES")}>Proses</button>
              <button type="button" className={driverStatusFilter === "NONAKTIF" ? "active" : ""} onClick={() => setDriverStatusFilter("NONAKTIF")}>Nonaktif</button>
            </div>
          </div>
          {driverView === "grup" ? (
            <>
            {(() => {
              const shortGroups = driversByGroup.filter(g => g.target && (g.utamaShortage > 0 || g.serepShortage > 0));
              return shortGroups.length > 0 ? (
                <div className="fleet-shortage-banner">
                  <b>⚠ {shortGroups.length} grup kekurangan supir:</b>
                  <span>{shortGroups.map(g => `${g.group} (kurang ${[g.utamaShortage > 0 ? `${g.utamaShortage} utama` : "", g.serepShortage > 0 ? `${g.serepShortage} cadangan` : ""].filter(Boolean).join(", ")})`).join("; ")}</span>
                </div>
              ) : null;
            })()}
            <div className="fleet-groups-grid">
              {driversByGroup.map(({ group, members, chassisType, target, utamaCount, serepCount, utamaShortage, serepShortage, unassignedUnits }) => {
                const activeCount = members.filter(m => m.status === "AKTIF").length;
                const complete = target ? utamaShortage === 0 && serepShortage === 0 : null;
                return (
                  <article className="fleet-group-card" key={group}>
                    <header className="fleet-group-header">
                      <div><span className="fleet-group-badge">GRUP</span><h3>{group}</h3></div>
                      <small>{activeCount} aktif · {members.length - activeCount} nonaktif{unassignedUnits.length > 0 ? ` · ${unassignedUnits.length} unit kosong` : ""}</small>
                    </header>
                    {target && (
                      <div className={`fleet-group-staffing ${complete ? "complete" : "short"}`}>
                        <span className="fleet-group-staffing-type">{chassisType === "PENDEK" ? "Sasis Pendek" : "Sasis Panjang"}</span>
                        <span>Utama <b>{utamaCount}/{target.utama}</b></span>
                        <span>Cadangan <b>{serepCount}/{target.serep}</b></span>
                        {complete
                          ? <em className="ok">Lengkap</em>
                          : <em className="warn">Kurang {[utamaShortage > 0 ? `${utamaShortage} utama` : "", serepShortage > 0 ? `${serepShortage} cadangan` : ""].filter(Boolean).join(", ")}</em>}
                      </div>
                    )}
                    <div className="fleet-group-roster">
                      <div className="fleet-group-roster-head"><span>#</span><span>Supir</span><span>Usia</span><span>Peran</span><span>Unit</span><span>Status</span></div>
                      {members.map((row, index) => (
                        <div className="fleet-group-roster-row" key={row.id}>
                          <span className="fleet-group-rank">{index + 1}</span>
                          <div>
                            <button type="button" className="fleet-name-link" onClick={() => void viewDriverBiodata(row)} disabled={pdfBusyId === row.id} title="Lihat biodata (PDF)">
                              <b>{pdfBusyId === row.id ? "Menyiapkan…" : `${row.full_name}${row.nickname ? ` (${row.nickname})` : ""}`}</b>
                            </button>
                            <small>{row.driver_no}</small>
                          </div>
                          <span>{driverAge(row) !== null ? `${driverAge(row)} th` : "—"}</span>
                          <span className={`fleet-pill role-${row.roster_role.toLowerCase()}`}>{ROSTER_ROLE_LABEL[row.roster_role] || row.roster_role}</span>
                          <span>{row.current_unit ? row.current_unit.plate_number : "—"}</span>
                          <span className={`fleet-pill status-${row.status.toLowerCase()}`}>{DRIVER_STATUS_LABEL[row.status]}</span>
                        </div>
                      ))}
                      {unassignedUnits.map((unit, index) => (
                        <div className="fleet-group-roster-row unassigned" key={unit.id}>
                          <span className="fleet-group-rank">{members.length + index + 1}</span>
                          <div>
                            <b>—</b>
                            <small>Belum ada supir</small>
                          </div>
                          <span>—</span>
                          <span>—</span>
                          <span>{unit.plate_number}</span>
                          <span className="fleet-pill status-butuh-supir">Butuh supir</span>
                        </div>
                      ))}
                    </div>
                  </article>
                );
              })}
              {driversByGroup.length === 0 && !busy && <div className="fleet-empty">{workspace.drivers.length === 0 ? "Belum ada data supir. Klik \"Tambah Supir\" untuk mulai." : "Tidak ada supir yang cocok dengan pencarian/filter."}</div>}
            </div>
            </>
          ) : (
          <div className="fleet-table">
            <div className="fleet-table-head">
              <SortTh label="Supir" sortKey="nama" /><SortTh label="Grup" sortKey="grup" /><SortTh label="Usia" sortKey="usia" /><SortTh label="SIM B2" sortKey="sim" /><SortTh label="Kontak" sortKey="kontak" /><SortTh label="Unit saat ini" sortKey="unit" /><SortTh label="Status" sortKey="status" /><span>Aksi</span>
            </div>
            {sortedDrivers.map(row => (
              <div className="fleet-table-row" key={row.id}>
                <div>
                  <button type="button" className="fleet-name-link" onClick={() => void viewDriverBiodata(row)} disabled={pdfBusyId === row.id} title="Lihat biodata (PDF)">
                    <b>{pdfBusyId === row.id ? "Menyiapkan PDF…" : `${row.full_name}${row.nickname ? ` (${row.nickname})` : ""}`}</b>
                  </button>
                  <small>{row.driver_no}</small>
                </div>
                <div>
                  <span>{row.roster_group || "—"}</span>
                  <small>{ROSTER_ROLE_LABEL[row.roster_role] || row.roster_role}</small>
                </div>
                <div>
                  <span>{driverAge(row) !== null ? `${driverAge(row)} th` : "—"}</span>
                  <small>{row.birth_place || row.birth_date ? `${row.birth_place || ""}${row.birth_place && row.birth_date ? ", " : ""}${row.birth_date ? new Date(`${row.birth_date}T00:00:00`).toLocaleDateString("id-ID") : ""}` : "Tgl lahir belum diisi"}</small>
                </div>
                <div>
                  <span>{row.sim_b2_number || "—"}</span>
                  <small className={simStatusOf(row) === "EXPIRED" ? "fleet-text-danger" : simStatusOf(row) === "DUE_SOON" ? "fleet-text-warning" : undefined}>{row.sim_b2_expiry ? `Berlaku s.d. ${row.sim_b2_expiry}` : "Masa berlaku belum diisi"}</small>
                </div>
                <div>
                  <span>{row.phone_primary || "—"}</span>
                  <small>{row.guarantor?.full_name ? `PJ: ${row.guarantor.full_name}` : "Penanggung jawab belum diisi"}</small>
                </div>
                <div>
                  {row.current_unit ? (
                    <><span>{row.current_unit.plate_number}</span><small>sejak {row.current_unit.assigned_start}</small></>
                  ) : readOnly ? (
                    <small>Belum ditugaskan</small>
                  ) : (
                    <button type="button" className="fleet-link-action" onClick={() => openAssignForDriver(row)} disabled={row.status !== "AKTIF"}>Tugaskan unit</button>
                  )}
                </div>
                <div><span className={`fleet-pill status-${row.status.toLowerCase()}`}>{DRIVER_STATUS_LABEL[row.status]}</span></div>
                <div>
                  {!readOnly && (
                    <div className="fleet-row-actions">
                      <ActionIcon title="Cetak Dokumen Mitra" onClick={() => setDriverDocsFor(row)}><IconFileText /></ActionIcon>
                      <ActionIcon title="Ubah" onClick={() => openEditDriver(row)}><IconEdit /></ActionIcon>
                      {row.status !== "AKTIF" && <ActionIcon title="Aktifkan" onClick={() => changeDriverStatus(row, "AKTIF")}><IconCheck /></ActionIcon>}
                      {row.status === "AKTIF" && <ActionIcon title="Nonaktifkan" onClick={() => changeDriverStatus(row, "NONAKTIF")}><IconPower /></ActionIcon>}
                      <ActionIcon title="Hapus" danger onClick={() => removeDriver(row)}><IconTrash /></ActionIcon>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {sortedDrivers.length === 0 && !busy && <div className="fleet-empty">{workspace.drivers.length === 0 ? "Belum ada data supir. Klik \"Tambah Supir\" untuk mulai." : "Tidak ada supir yang cocok dengan pencarian/filter."}</div>}
          </div>
          )}
        </section>
      ) : tab === "sim" ? (
        <section className="fleet-panel">
          <div className="fleet-panel-toolbar">
            <span>{simDueOrExpired.length} supir dengan SIM B2 kedaluwarsa atau habis dalam 6 bulan</span>
          </div>
          <div className="fleet-table">
            <div className="fleet-table-head">
              <span>Supir</span><span>Grup</span><span>Usia</span><span>SIM B2</span><span>Kontak</span><span>Unit saat ini</span><span>Status</span><span>Aksi</span>
            </div>
            {simDueOrExpired.map(row => {
              const days = simDaysLeft(row);
              const status = simStatusOf(row);
              return (
                <div className="fleet-table-row" key={row.id}>
                  <div>
                    <button type="button" className="fleet-name-link" onClick={() => void viewDriverBiodata(row)} disabled={pdfBusyId === row.id} title="Lihat biodata (PDF)">
                      <b>{pdfBusyId === row.id ? "Menyiapkan PDF…" : `${row.full_name}${row.nickname ? ` (${row.nickname})` : ""}`}</b>
                    </button>
                    <small>{row.driver_no}</small>
                  </div>
                  <div>
                    <span>{row.roster_group || "—"}</span>
                    <small>{ROSTER_ROLE_LABEL[row.roster_role] || row.roster_role}</small>
                  </div>
                  <div>
                    <span>{driverAge(row) !== null ? `${driverAge(row)} th` : "—"}</span>
                    <small>{row.birth_place || "—"}</small>
                  </div>
                  <div>
                    <span>{row.sim_b2_number || "—"}</span>
                    <small className={status === "EXPIRED" ? "fleet-text-danger" : "fleet-text-warning"}>
                      {status === "EXPIRED" ? `Kedaluwarsa sejak ${row.sim_b2_expiry} (${Math.abs(days || 0)} hari lalu)` : `Habis ${row.sim_b2_expiry} (${days} hari lagi)`}
                    </small>
                  </div>
                  <div>
                    <span>{row.phone_primary || "—"}</span>
                    <small>{row.guarantor?.full_name ? `PJ: ${row.guarantor.full_name}` : "Penanggung jawab belum diisi"}</small>
                  </div>
                  <div>
                    {row.current_unit ? (
                      <><span>{row.current_unit.plate_number}</span><small>sejak {row.current_unit.assigned_start}</small></>
                    ) : (
                      <small>Belum ditugaskan</small>
                    )}
                  </div>
                  <div><span className={`fleet-pill status-${row.status.toLowerCase()}`}>{DRIVER_STATUS_LABEL[row.status]}</span></div>
                  <div>
                    {!readOnly && (
                      <div className="fleet-row-actions">
                        <ActionIcon title="Cetak Dokumen Mitra" onClick={() => setDriverDocsFor(row)}><IconFileText /></ActionIcon>
                        <ActionIcon title="Ubah" onClick={() => openEditDriver(row)}><IconEdit /></ActionIcon>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            {simDueOrExpired.length === 0 && <div className="fleet-empty">Tidak ada supir dengan SIM B2 kedaluwarsa atau segera habis dalam 6 bulan ke depan.</div>}
          </div>
        </section>
      ) : (
        <section className="fleet-panel">
          <div className="fleet-panel-toolbar">
            <span>{busy ? "Memuat…" : `${workspace.units.length} unit terdaftar`}</span>
            <div className="fleet-toolbar-actions">
              <button type="button" className="secondary-action" onClick={downloadComplianceReport} disabled={reportBusy || workspace.units.length === 0}>
                {reportBusy ? "Menyiapkan…" : "Unduh Laporan PDF"}
              </button>
              {!readOnly && <button type="button" className="primary-action" onClick={openNewUnit}>+ Tambah Unit</button>}
            </div>
          </div>
          <div className="fleet-table fleet-table-unit">
            <div className="fleet-table-head">
              <span>Unit</span><span>Sasis</span><span>Supir saat ini</span><span>Status</span><span>Kepatuhan Dokumen</span><span>Aksi</span>
            </div>
            {workspace.units.map(row => (
              <div className="fleet-table-row" key={row.id}>
                <div><b>{row.plate_number}</b><small>{row.unit_no}{row.chassis_number ? ` · Sasis ${row.chassis_number}` : ""}</small>{row.location && <small>📍 {row.location}</small>}</div>
                <div><span>{row.unit_type || row.chassis_length || "—"}</span><small>{row.brand_model || (row.year ? `Tahun ${row.year}` : "")}</small></div>
                <div>
                  {row.current_driver ? (
                    <>
                      <span>
                        {row.current_driver.full_name}
                        {row.current_driver.roster_role && (
                          <span className={`fleet-pill fleet-pill-sm role-${row.current_driver.roster_role.toLowerCase()}`}>
                            {ROSTER_ROLE_LABEL[row.current_driver.roster_role] || row.current_driver.roster_role}
                          </span>
                        )}
                      </span>
                      {!readOnly && <button type="button" className="fleet-link-action" onClick={() => releaseAssignment(row.id)}>Lepas tugas</button>}
                    </>
                  ) : readOnly ? (
                    <small>Belum bersupir</small>
                  ) : (
                    <button type="button" className="fleet-link-action" onClick={() => openAssignForUnit(row)} disabled={row.status !== "AKTIF"}>Tugaskan supir</button>
                  )}
                </div>
                <div><span className={`fleet-pill status-${row.status.toLowerCase()}`}>{UNIT_STATUS_LABEL[row.status]}</span></div>
                <div>
                  <span className={`fleet-pill compliance-${row.compliance_status.toLowerCase()}`}>{COMPLIANCE_LABEL[row.compliance_status]}</span>
                  {row.ownership_entity && <small>{row.ownership_entity}</small>}
                </div>
                <div>
                  {!readOnly && (
                    <div className="fleet-row-actions">
                      <ActionIcon title="Ubah" onClick={() => openEditUnit(row)}><IconEdit /></ActionIcon>
                      {row.status !== "AKTIF" && <ActionIcon title="Aktifkan" onClick={() => changeUnitStatus(row, "AKTIF")}><IconCheck /></ActionIcon>}
                      {row.status === "AKTIF" && <ActionIcon title="Perbaikan" onClick={() => changeUnitStatus(row, "PERBAIKAN")}><IconWrench /></ActionIcon>}
                      <ActionIcon title="Hapus" danger onClick={() => removeUnit(row)}><IconTrash /></ActionIcon>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {workspace.units.length === 0 && !busy && <div className="fleet-empty">Belum ada data unit. Klik "Tambah Unit" untuk mulai.</div>}
          </div>
        </section>
      )}
      </>)}

      {tabMain === "dokumen" && (
        <section className="fleet-panel">
          <nav className="fleet-tabs-sub">
            {ASSET_DOC_CATS.map(c => (
              <button type="button" key={c.key} className={assetDocCat === c.key ? "active" : ""} onClick={() => setAssetDocCat(c.key)}>
                {c.label} ({workspace.units.filter(u => (c.no ? u[c.no] : u[c.exp])).length})
              </button>
            ))}
          </nav>
          {(() => {
            const cat = ASSET_DOC_CATS.find(c => c.key === assetDocCat)!;
            const rows = workspace.units.map(u => ({ unit: u, status: assetDocStatus(u[cat.exp] as string | null) }));
            const counts = { Aktif: 0, "Segera berakhir": 0, Kadaluarsa: 0, "Data belum lengkap": 0 } as Record<string, number>;
            rows.forEach(r => { counts[r.status.label] = (counts[r.status.label] || 0) + 1; });
            return (
              <>
                <div className="employee-summary fleet-summary">
                  <article><span>Aktif</span><strong>{counts["Aktif"]}</strong><small>{cat.label}</small></article>
                  <article><span>Segera berakhir</span><strong>{counts["Segera berakhir"]}</strong><small>H-{ASSET_DOC_AWARE_DAYS} atau kurang</small></article>
                  <article><span>Kadaluarsa</span><strong>{counts["Kadaluarsa"]}</strong><small>Perlu tindak lanjut</small></article>
                  <article><span>Data belum lengkap</span><strong>{counts["Data belum lengkap"]}</strong><small>Belum ada tanggal</small></article>
                </div>
                <div className="insp-tire-table-wrap">
                  <table className="insp-tire-table">
                    <thead>
                      <tr>
                        <th>No. polisi</th>
                        {cat.no && <th>No. dokumen</th>}
                        {cat.extra && <th>{cat.extraLabel}</th>}
                        <th>{cat.expLabel}</th>
                        <th>Hitung mundur</th>
                        <th>Status</th>
                        {!readOnly && <th>Aksi</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map(({ unit, status }) => (
                        <tr key={unit.id}>
                          <td className="insp-tire-pos">{unit.plate_number}</td>
                          {cat.no && <td>{(unit[cat.no] as string) || "—"}</td>}
                          {cat.extra && <td>{formatDMY(unit[cat.extra] as string | null)}</td>}
                          <td>{formatDMY(unit[cat.exp] as string | null)}</td>
                          <td>{status.countdown}</td>
                          <td><span className={`fleet-pill compliance-${status.cls}`}>{status.label}</span></td>
                          {!readOnly && (
                            <td>
                              <div className="fleet-row-actions">
                                <ActionIcon title="Ubah" onClick={() => openEditUnit(unit)}><IconEdit /></ActionIcon>
                                <ActionIcon title="Hapus" danger onClick={() => void clearUnitComplianceField(unit, cat.key)}>
                                  {clearingComplianceId === unit.id ? "…" : <IconTrash />}
                                </ActionIcon>
                              </div>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {workspace.units.length === 0 && <div className="fleet-empty">Belum ada unit aktif.</div>}
              </>
            );
          })()}

          <div className="fleet-panel-toolbar">
            <span>{documents.length} berkas terlampir</span>
            <div className="fleet-toolbar-actions">
              <select value={docFilterOwner} onChange={e => setDocFilterOwner(e.target.value as any)}>
                <option value="">Semua pemilik</option>
                <option value="UNIT">Unit</option>
                <option value="DRIVER">Supir</option>
              </select>
              {!readOnly && <button type="button" className="primary-action" onClick={openNewDoc}>+ Tambah Dokumen</button>}
            </div>
          </div>
          <div className="fleet-table">
            <div className="fleet-table-head">
              <span>Pemilik</span><span>Jenis Dokumen</span><span>No. Dokumen</span><span>Berlaku s.d.</span><span>Status</span><span>Aksi</span>
            </div>
            {documents.filter(d => !docFilterOwner || d.owner_type === docFilterOwner).map(row => (
              <div className="fleet-table-row" key={row.id}>
                <div><b>{row.owner_label || "-"}</b><small>{row.owner_type === "UNIT" ? "Unit" : row.owner_type === "DRIVER" ? "Supir" : "Aset"}</small></div>
                <div><span>{row.doc_type}</span></div>
                <div><span>{row.doc_number || "—"}</span></div>
                <div><span>{row.expiry_date || "—"}</span></div>
                <div><span className={`fleet-pill compliance-${row.status === "BERLAKU" ? "ok" : row.status === "SEGERA_HABIS" ? "due_soon" : row.status === "KEDALUWARSA" ? "overdue" : "data_kosong"}`}>
                  {row.status === "BERLAKU" ? "Berlaku" : row.status === "SEGERA_HABIS" ? "Segera habis" : row.status === "KEDALUWARSA" ? "Kedaluwarsa" : "Tanpa tanggal"}
                </span></div>
                <div>
                  <div className="fleet-row-actions">
                    <ActionIcon title="Lihat" onClick={() => void openDocFile(row)}><IconEye /></ActionIcon>
                    <ActionIcon title="Unduh" onClick={() => void downloadDocFile(row)}><IconDownload /></ActionIcon>
                    {!readOnly && <ActionIcon title="Ubah" onClick={() => openEditDoc(row)}><IconEdit /></ActionIcon>}
                    {!readOnly && <ActionIcon title="Hapus" danger onClick={() => deleteDocument(row)}><IconTrash /></ActionIcon>}
                  </div>
                </div>
              </div>
            ))}
            {documents.length === 0 && <div className="fleet-empty">Belum ada dokumen. Klik "Tambah Dokumen" untuk mulai.</div>}
          </div>
        </section>
      )}

      {tabMain === "service" && selectedServiceUnitId === null && (
        <section className="fleet-panel">
          <div className="fleet-panel-toolbar">
            <span>{serviceCards.length} kartu unit</span>
            <div className="fleet-toolbar-actions">
              <input placeholder="Cari no. plat…" value={serviceCardSearch} onChange={e => setServiceCardSearch(e.target.value)} />
              <input type="date" value={serviceFilterFrom} onChange={e => setServiceFilterFrom(e.target.value)} title="Dari tanggal (laporan periode)" />
              <input type="date" value={serviceFilterTo} onChange={e => setServiceFilterTo(e.target.value)} title="Sampai tanggal (laporan periode)" />
              <button type="button" className="secondary-action" onClick={downloadServiceOrdersBulkPdf} disabled={serviceReportBusy || serviceOrders.length === 0}>
                {serviceReportBusy ? "Menyiapkan…" : "Unduh Laporan Periode (PDF)"}
              </button>
            </div>
          </div>
          {repairFindings.filter(f => f.repair_status !== "SELESAI").length > 0 && (
            <details className="insp-section repair-calendar-box">
              <summary>Kalender perbaikan &middot; {repairFindings.filter(f => f.repair_status !== "SELESAI").length} rencana dari pengecekan rutin</summary>
              <div className="repair-pending-box" style={{ margin: 0, border: "none", background: "transparent" }}>
                {repairFindings.filter(f => f.repair_status !== "SELESAI").sort((a, b) => a.planned_repair_date.localeCompare(b.planned_repair_date)).map(f => (
                  <div className="repair-pending-row" key={f.id}>
                    <span className={`fleet-pill status-${f.repair_status.toLowerCase()}`}>{REPAIR_STATUS_LABEL[f.repair_status]}</span>
                    <div>
                      <b>{f.plate_number} &middot; {f.description}</b>
                      <small>{f.damage_name ? `${f.damage_name} · ` : ""}Rencana {new Date(f.planned_repair_date).toLocaleDateString("id-ID")}</small>
                    </div>
                    <button type="button" className="secondary-action" onClick={() => openServiceCard(f.unit_id)}>Buka kartu</button>
                  </div>
                ))}
              </div>
            </details>
          )}
          {serviceCardsBusy && <p className="fleet-hint">Memuat kartu unit…</p>}
          <div className="service-card-grid">
            {serviceCards.filter(c => c.plate_number.toLowerCase().includes(serviceCardSearch.toLowerCase())).map(card => {
              const activeCount = serviceOrders.filter(o => o.unit_id === card.unit_id && o.repair_stage !== "DONE").length;
              return (
                <div key={card.unit_id} className="service-unit-card" role="button" tabIndex={0}
                  onClick={() => openServiceCard(card.unit_id)}
                  onKeyDown={e => { if (e.key === "Enter") openServiceCard(card.unit_id); }}>
                  <div className="service-unit-card-head">
                    <IconWrench />
                    <b>{card.plate_number}</b>
                    {!readOnly && (
                      <span style={{ marginLeft: "auto" }} onClick={e => e.stopPropagation()}>
                        <ActionIcon title="Input kerusakan" onClick={() => openNewService(card.unit_id)}><IconPlus /></ActionIcon>
                      </span>
                    )}
                  </div>
                  <small>{card.chassis_length === "PANJANG" ? "Chassis panjang" : card.chassis_length === "PENDEK" ? "Chassis pendek" : "-"}</small>
                  <div className="service-unit-card-stats">
                    <span>{activeCount} kerusakan aktif</span>
                    <span>{card.last_service_date ? new Date(card.last_service_date).toLocaleDateString("id-ID") : "Belum ada servis"}</span>
                  </div>
                  {(activeCount > 0 || card.tires_needing_attention > 0) && (
                    <div className="service-unit-card-badges">
                      {activeCount > 0 && <span className="fleet-pill status-repair">{activeCount} kerusakan</span>}
                      {card.tires_needing_attention > 0 && <span className="fleet-pill status-critical">{card.tires_needing_attention} ban perlu perhatian</span>}
                    </div>
                  )}
                </div>
              );
            })}
            {!serviceCardsBusy && serviceCards.length === 0 && <div className="fleet-empty">Belum ada data unit.</div>}
          </div>
        </section>
      )}

      {tabMain === "service" && selectedServiceUnitId !== null && (
        <section className="fleet-panel">
          <div className="fleet-panel-toolbar">
            <button type="button" className="secondary-action" onClick={closeServiceCard}>&larr; Kembali ke daftar unit</button>
            <div className="fleet-toolbar-actions">
              <input type="date" value={serviceFilterFrom} onChange={e => setServiceFilterFrom(e.target.value)} />
              <input type="date" value={serviceFilterTo} onChange={e => setServiceFilterTo(e.target.value)} />
              <button type="button" className="secondary-action" onClick={() => openTireManager(selectedServiceUnitId)}>Manajemen Ban</button>
              <button type="button" className="secondary-action" onClick={downloadServiceOrdersBulkPdf} disabled={serviceReportBusy || serviceOrders.length === 0}>
                {serviceReportBusy ? "Menyiapkan…" : "Unduh Semua (PDF)"}
              </button>
              {!readOnly && <button type="button" className="primary-action" onClick={() => openNewService(selectedServiceUnitId)}>+ Tambah riwayat servis</button>}
            </div>
          </div>
          {repairFindings.filter(f => f.unit_id === selectedServiceUnitId && f.repair_status !== "SELESAI").length > 0 && (
            <div className="repair-pending-box">
              <p>Rencana perbaikan dari pengecekan rutin</p>
              {repairFindings.filter(f => f.unit_id === selectedServiceUnitId && f.repair_status !== "SELESAI").map(f => (
                <div className="repair-pending-row" key={f.id}>
                  <span className={`fleet-pill status-${f.repair_status.toLowerCase()}`}>{REPAIR_STATUS_LABEL[f.repair_status]}</span>
                  <div>
                    <b>{f.description}</b>
                    <small>{f.damage_name ? `${f.damage_name} · ` : ""}Rencana {new Date(f.planned_repair_date).toLocaleDateString("id-ID")}</small>
                  </div>
                  {(f.repair_status === "PENDING" || f.repair_status === "TERLAMBAT") && !readOnly && (
                    <button type="button" className="secondary-action" onClick={() => startRepairFromFinding(f)} disabled={startingRepairId === f.id}>
                      {startingRepairId === f.id ? "Membuka…" : "Mulai Perbaikan"}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
          <div className="service-card-list">
            {serviceOrders.map(row => {
              const readyToStart = row.mechanics.some(m => m.employee_id) && row.parts_ready;
              return (
                <article className="service-order-card" key={row.id}>
                  <header>
                    <div>
                      <b>{row.plate_number}</b> <small>{row.service_no}</small>
                      <span className={`fleet-pill status-${row.status.toLowerCase()}`}>{SERVICE_STATUS_LABEL[row.status]}</span>
                      <span className={`fleet-pill status-${REPAIR_STAGE_PILL_CLASS[row.repair_stage]}`}>{REPAIR_STAGE_LABEL[row.repair_stage]}</span>
                    </div>
                    <div className="fleet-row-actions">
                      {!readOnly && row.repair_stage === "PENDING" && (
                        readyToStart ? (
                          <button type="button" className="secondary-action" onClick={() => startServiceRepair(row)} disabled={serviceStageBusyId === row.id}>{serviceStageBusyId === row.id ? "Memulai…" : "Mulai kerjakan"}</button>
                        ) : (
                          <button type="button" className="secondary-action" onClick={() => openEditService(row)}>Lengkapi &amp; tugaskan</button>
                        )
                      )}
                      {!readOnly && row.repair_stage === "IN_PROGRESS" && (
                        <button type="button" className="secondary-action" onClick={() => finishServiceRepair(row)} disabled={serviceStageBusyId === row.id}>{serviceStageBusyId === row.id ? "Menyimpan…" : "Tandai selesai"}</button>
                      )}
                      <ActionIcon title="Unduh PDF" onClick={() => downloadServiceCardPdf(row)} disabled={servicePdfBusyId === row.id}><IconDownload /></ActionIcon>
                      {!readOnly && <ActionIcon title="Ubah" onClick={() => openEditService(row)}><IconEdit /></ActionIcon>}
                      {!readOnly && !row.kpi_evidence_recorded && row.repair_finished_at && <ActionIcon title="Jadikan Bukti KPI" onClick={() => setEvidencePickerFor(row)}><IconCheck /></ActionIcon>}
                      {!readOnly && <ActionIcon title="Hapus" danger onClick={() => deleteServiceOrder(row)}><IconTrash /></ActionIcon>}
                    </div>
                  </header>
                  <p className="service-meta">{row.service_date} · {row.service_type === "PREVENTIVE" ? "Preventive" : "Corrective"} · {row.category_code ? `${row.category_code} - ${DAMAGE_CATEGORY_LABEL[row.category_code] || ""}` : "-"} {row.damage_name ? `· ${row.damage_name}` : ""} · {repairCountdownLabel(row)}</p>
                  <div className="service-fields">
                    <div><span>Kerusakan</span><b>{row.complaint || "-"}</b></div>
                    <div><span>Part diganti</span><b>{row.parts.map(p => p.part_name).join(", ") || "-"}</b></div>
                    <div><span>KM awal masuk</span><b>{row.km_in ?? "-"}</b></div>
                    <div><span>Mulai perbaikan</span><b>{row.repair_started_at ? new Date(row.repair_started_at).toLocaleString("id-ID") : "-"}</b></div>
                    <div><span>Selesai perbaikan</span><b>{row.repair_finished_at ? new Date(row.repair_finished_at).toLocaleString("id-ID") : "-"}</b></div>
                    <div><span>Yang mengerjakan</span><b>{row.mechanics.map(m => m.mechanic_name).join(", ") || "-"}</b></div>
                  </div>
                </article>
              );
            })}
            {serviceOrders.length === 0 && <div className="fleet-empty">Belum ada riwayat servis untuk unit ini.</div>}
          </div>
        </section>
      )}

      {tabMain === "pengecekan" && (
        <section className="fleet-panel">
          <nav className="fleet-tabs-sub">
            <button type="button" className={inspSubTab === "checklist" ? "active" : ""} onClick={() => setInspSubTab("checklist")}>Periode</button>
            <button type="button" className={inspSubTab === "form" ? "active" : ""} onClick={() => setInspSubTab("form")} disabled={!activeForm}>Isi Form</button>
            <button type="button" className={inspSubTab === "riwayat" ? "active" : ""} onClick={() => setInspSubTab("riwayat")}>Riwayat</button>
          </nav>

          {inspSubTab === "kalender" && (
            <div>
              <div className="fleet-panel-toolbar insp-week-toolbar">
                <div className="insp-week-nav">
                  <ActionIcon title="Minggu sebelumnya" onClick={goPrevWeek}><IconChevronLeft /></ActionIcon>
                  <b>{new Date(weekStart + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "long" })} - {new Date(addDaysISO(weekStart, 4) + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}</b>
                  <ActionIcon title="Minggu berikutnya" onClick={goNextWeek}><IconChevronRight /></ActionIcon>
                </div>
                {!readOnly && (
                  <div className="fleet-toolbar-actions">
                    <select value={pinForm.unit_id} onChange={e => setPinForm({ ...pinForm, unit_id: e.target.value })}>
                      <option value="">Pilih unit…</option>
                      {workspace.units.map(u => <option key={u.id} value={u.id}>{u.plate_number}</option>)}
                    </select>
                    <input type="date" value={pinForm.scheduled_date} onChange={e => setPinForm({ ...pinForm, scheduled_date: e.target.value })} />
                    <button type="button" className="secondary-action" onClick={pinSchedule} disabled={scheduleBusy}>+ Jadwalkan Manual</button>
                  </div>
                )}
              </div>
              {scheduleBusy && <p className="fleet-hint">Memuat jadwal…</p>}
              <div className="insp-week-grid">
                {WEEKDAY_LABELS.map((label, i) => {
                  const date = addDaysISO(weekStart, i);
                  const slots = scheduleItems.filter(s => s.scheduled_date === date && s.status !== "CANCELLED" && s.status !== "SKIPPED_AUTO");
                  return (
                    <div className="insp-week-col" key={date}>
                      <div className="insp-week-col-head">
                        <b>{label}</b>
                        <small>{new Date(date + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "long" })}</small>
                      </div>
                      {slots.map(s => (
                        <div className="insp-slot" key={s.id}>
                          <b>{s.plate_number}</b>
                          <small>{s.source === "MANUAL" ? "Manual" : "Otomatis"} &middot; {SCHEDULE_STATUS_LABEL[s.status] || s.status}</small>
                          {s.status === "PLANNED" && !readOnly && swapSlotId !== s.id && (
                            <div className="insp-slot-actions">
                              <button type="button" className="secondary-action" onClick={() => openInspectionForm(s.id, s.unit_id)} disabled={formBusy}>Isi form</button>
                              <button type="button" className="secondary-action" onClick={() => openSwapSlot(s)}>Tukar jadwal</button>
                              <ActionIcon title="Hapus" danger onClick={() => cancelScheduleSlot(s)}><IconTrash /></ActionIcon>
                            </div>
                          )}
                          {swapSlotId === s.id && (
                            <div className="insp-slot-swap">
                              <input type="date" value={swapDate} onChange={e => setSwapDate(e.target.value)} />
                              <div className="insp-slot-swap-actions">
                                <button type="button" className="primary-action" onClick={() => confirmSwapSlot(s)}>Pindah</button>
                                <button type="button" className="secondary-action" onClick={() => { setSwapSlotId(null); setSwapDate(""); }}>Batal</button>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                      {slots.length === 0 && !scheduleBusy && <div className="insp-week-col-empty">Belum ada jadwal</div>}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {inspSubTab === "form" && activeForm && (
            <div>
              <div className="fleet-panel-toolbar">
                <span><b>{activeForm.plate_number}</b> &middot; {activeForm.status === "DRAFT" ? "Draft" : "Sudah disubmit"}</span>
              </div>
              {!readOnly && (
                <div className="insp-fab-bar" role="group" aria-label="Aksi form pengecekan">
                  <button type="button" className="insp-fab insp-fab-draft" title="Simpan Draft" aria-label="Simpan Draft" onClick={() => submitInspectionForm(false)} disabled={formBusy}>
                    <IconSave /><span>Draft</span>
                  </button>
                  <button type="button" className="insp-fab insp-fab-submit" title="Submit" aria-label="Submit" onClick={() => submitInspectionForm(true)} disabled={formBusy}>
                    <IconSend /><span>Submit</span>
                  </button>
                </div>
              )}

              <details open className="insp-section">
                <summary>Info umum</summary>
                <div className="fleet-form-grid">
                  <label>Tanggal &amp; Waktu
                    <div className="insp-datetime-combo">
                      <input type="date" value={formHeader.inspection_date} onChange={e => setFormHeader({ ...formHeader, inspection_date: e.target.value })} />
                      <input type="time" value={formHeader.check_time ? formHeader.check_time.slice(11, 16) : ""} onChange={e => { const time = e.target.value; const datePart = formHeader.inspection_date || new Date().toISOString().slice(0, 10); setFormHeader({ ...formHeader, check_time: time ? `${datePart}T${time}` : "" }); }} />
                    </div>
                  </label>
                  <label>KM saat pengecekan*<KmInput value={formHeader.odometer_km} onChange={v => setFormHeader({ ...formHeader, odometer_km: v })} required /></label>
                </div>
                <div className="insp-people-row">
                  <label>Lokasi<input value={formHeader.location} onChange={e => setFormHeader({ ...formHeader, location: e.target.value })} /></label>
                  <label>Pengemudi<select value={formHeader.driver_id} onChange={e => { const d = workspace.drivers.find(x => x.id === e.target.value); setFormHeader({ ...formHeader, driver_id: e.target.value, driver_name: d?.full_name || "" }); }}>
                    <option value="">Pilih pengemudi…</option>
                    {workspace.drivers.map(d => <option key={d.id} value={d.id}>{d.full_name}</option>)}
                  </select></label>
                  <label>Mekanik<select value={formHeader.mechanic_id} onChange={e => { const m = mechanicOptions.find(x => x.id === e.target.value); setFormHeader({ ...formHeader, mechanic_id: e.target.value, mechanic_name: m?.full_name || "" }); }}>
                    <option value="">Pilih mekanik…</option>
                    {mechanicOptions.map(m => <option key={m.id} value={m.id}>{m.full_name}</option>)}
                  </select></label>
                  <label>Surveyor<select value={formHeader.surveyor_id} onChange={e => { const m = surveyorOptions.find(x => x.id === e.target.value); setFormHeader({ ...formHeader, surveyor_id: e.target.value, surveyor_name: m?.full_name || "" }); }}>
                    <option value="">Pilih surveyor…</option>
                    {surveyorOptions.map(m => <option key={m.id} value={m.id}>{m.full_name}</option>)}
                  </select></label>
                </div>
              </details>

              {groupedChecklist.map(section => (
                <details key={section.section_label} className="insp-section">
                  <summary>{section.section_label} ({section.items.filter(i => formResults[i.id]?.result_status).length}/{section.items.length})</summary>
                  <div className="insp-checklist">
                    {section.items.map(item => (
                      <div className="insp-checklist-row" key={item.id}>
                        <span>{item.item_name}{item.is_mandatory && <em>*</em>}</span>
                        <div className="insp-status-btns">
                          {(section.category === "TOOLS" ? ["BAIK", "RUSAK", "HILANG"] : ["BAIK", "RM", "RB", "HILANG"]).map(code => (
                            <button type="button" key={code}
                              title={STATUS_CODE_TOOLTIP[code] || RESULT_STATUS_LABEL[code]}
                              className={`insp-status-btn${formResults[item.id]?.result_status === code ? ` active-${code.toLowerCase()}` : ""}`}
                              onClick={() => setFormResults(prev => ({ ...prev, [item.id]: { result_status: code, notes: prev[item.id]?.notes || "" } }))}>
                              {RESULT_STATUS_LABEL[code]}
                            </button>
                          ))}
                        </div>
                        {formResults[item.id]?.result_status && formResults[item.id]?.result_status !== "BAIK" && (
                          <input className="insp-notes-input" placeholder="Catatan mekanik (wajib)" value={formResults[item.id]?.notes || ""} onChange={e => setFormResults(prev => ({ ...prev, [item.id]: { result_status: prev[item.id]!.result_status, notes: e.target.value } }))} />
                        )}
                      </div>
                    ))}
                  </div>
                </details>
              ))}

              <details open className="insp-section">
                <summary>Ban ({tireVisiblePositions.filter(pos => formTires[pos.code]?.mechanic_condition_pct).length}/{tireVisiblePositions.length} posisi)</summary>
                <div className="insp-tire-legend">
                  <span><i style={{ background: "#0f6e56" }} />Baik &ge; 70%</span>
                  <span><i style={{ background: "#b08000" }} />Perhatian 40&ndash;69%</span>
                  <span><i style={{ background: "#d32f2f" }} />Kritis &lt; 40%</span>
                  <span><i style={{ background: "#c7ccd4" }} />Belum diisi</span>
                </div>
                <div className="insp-chassis-toggle">
                  <span>Jenis chassis</span>
                  <button type="button" className={effectiveChassisLength === "PANJANG" ? "active" : ""} onClick={() => setChassisOverride("PANJANG")}>Panjang (12 titik)</button>
                  <button type="button" className={effectiveChassisLength === "PENDEK" ? "active" : ""} onClick={() => setChassisOverride("PENDEK")}>Pendek (8 titik)</button>
                  {!chassisOverride && activeForm?.chassis_length && <small className="fleet-hint">otomatis dari data unit</small>}
                </div>

                {renderTireDiagram()}

                <div className="insp-tire-section-label">Ban kepala (head unit)</div>
                <div className="insp-tire-table-wrap">
                  <table className="insp-tire-table">
                    <thead><tr><th>Posisi</th><th>Jenis</th><th>Merek</th><th>No. seri</th><th>Tahun</th><th>Kondisi *</th><th>Tekanan (PSI) *</th></tr></thead>
                    <tbody>{renderTireRows(tireHeadPositions)}</tbody>
                  </table>
                </div>

                <div className="insp-tire-section-label">Ban chassis</div>
                <div className="insp-tire-table-wrap">
                  <table className="insp-tire-table">
                    <thead><tr><th>Posisi</th><th>Jenis</th><th>Merek</th><th>No. seri</th><th>Tahun</th><th>Kondisi *</th><th>Tekanan (PSI) *</th></tr></thead>
                    <tbody>{renderTireRows(tireChassisPositions)}</tbody>
                  </table>
                </div>

                <div className="insp-tire-section-label">Ban serep</div>
                <div className="insp-tire-table-wrap">
                  <table className="insp-tire-table">
                    <thead><tr><th>Posisi</th><th>Jenis</th><th>Merek</th><th>No. seri</th><th>Tahun</th><th>Kondisi *</th><th>Tekanan (PSI) *</th></tr></thead>
                    <tbody>{renderTireRows(tireSparePositions)}</tbody>
                  </table>
                </div>
                <p className="fleet-hint">Kondisi dan tekanan wajib diisi bersamaan sebelum submit. Temuan kerusakan dicatat di bagian bawah.</p>
              </details>

              <details className="insp-section">
                <summary>Aki</summary>
                <div className="insp-tire-grid">
                  {formBattery.map((b, i) => (
                    <div className="insp-tire-row" key={i}>
                      <b>{b.position_label}</b>
                      <select value={b.condition_status} onChange={e => setFormBattery(prev => prev.map((x, xi) => xi === i ? { ...x, condition_status: e.target.value } : x))}>
                        <option value="BAIK">Baik</option>
                        <option value="PERLU_GANTI">Perlu Ganti</option>
                        <option value="RUSAK">Rusak</option>
                      </select>
                      <input placeholder="Catatan" value={b.notes} onChange={e => setFormBattery(prev => prev.map((x, xi) => xi === i ? { ...x, notes: e.target.value } : x))} />
                    </div>
                  ))}
                </div>
              </details>

              <details open className="insp-section">
                <summary>Temuan kerusakan &amp; rencana perbaikan ({formFindings.length})</summary>
                <div className="insp-findings">
                  {formFindings.map((f, i) => (
                    <div className="insp-finding-row" key={i}>
                      <input placeholder="Deskripsi temuan" value={f.description} onChange={e => setFormFindings(prev => prev.map((x, xi) => xi === i ? { ...x, description: e.target.value } : x))} />
                      <select value={f.damage_type_id} onChange={e => setFormFindings(prev => prev.map((x, xi) => xi === i ? { ...x, damage_type_id: e.target.value } : x))}>
                        <option value="">Kategori kerusakan…</option>
                        {damageTypes.map(d => <option key={d.id} value={d.id}>{d.damage_name}</option>)}
                      </select>
                      <select value={f.severity} onChange={e => setFormFindings(prev => prev.map((x, xi) => xi === i ? { ...x, severity: e.target.value } : x))}>
                        <option value="MINOR">Minor</option>
                        <option value="MAJOR">Major</option>
                        <option value="CRITICAL">Critical</option>
                      </select>
                      <input type="date" title="Tanggal rencana perbaikan" value={f.planned_repair_date} onChange={e => setFormFindings(prev => prev.map((x, xi) => xi === i ? { ...x, planned_repair_date: e.target.value } : x))} />
                      <input placeholder="Tindakan yang dilakukan" value={f.tindakan} onChange={e => setFormFindings(prev => prev.map((x, xi) => xi === i ? { ...x, tindakan: e.target.value } : x))} />
                      <ActionIcon title="Hapus" danger onClick={() => removeFinding(i)}><IconTrash /></ActionIcon>
                    </div>
                  ))}
                  <button type="button" className="secondary-action" onClick={addFinding}>+ Tambah temuan</button>
                </div>
              </details>
            </div>
          )}

          {inspSubTab === "riwayat" && (
            <div>
              <div className="fleet-panel-toolbar">
                <span>{inspectionHistory.length} hasil pengecekan</span>
                <button type="button" className="secondary-action" onClick={downloadInspectionSummaryPdf} disabled={inspectionHistory.length === 0}>Unduh Ringkasan PDF (LK Admin)</button>
                <button type="button" className="secondary-action" onClick={downloadInspectionSummaryExcel} disabled={inspectionHistory.length === 0 || inspectionExcelBusy}>{inspectionExcelBusy ? "Menyiapkan Excel…" : "Unduh Excel (LK Admin, rincian lengkap)"}</button>
              </div>
              {inspectionHistoryBusy && <p className="fleet-hint">Memuat riwayat…</p>}
              <div className="service-card-list">
                {inspectionHistory.map((h: any) => (
                  <article className="service-order-card" key={h.id}>
                    <header>
                      <div>
                        {h.status === "SUBMITTED" ? (
                          <button type="button" className="fleet-name-link" onClick={() => downloadInspectionFormPdf(h.id, h.plate_number)} disabled={inspectionPdfBusyId === h.id} title="Lihat hasil pengecekan (PDF)">
                            <b>{inspectionPdfBusyId === h.id ? "Menyiapkan PDF…" : h.plate_number}</b>
                          </button>
                        ) : <b>{h.plate_number}</b>}
                        {h.chassis_length && <small className="fleet-chassis-badge">{h.chassis_length === "PANJANG" ? "Chassis Panjang" : "Chassis Pendek"}</small>}
                        {" "}<small>{h.inspection_date}</small>
                        <span className={`fleet-pill status-${h.status === "SUBMITTED" ? "good" : "proses"}`}>{h.status === "SUBMITTED" ? "Selesai" : "Draft"}</span>
                      </div>
                      <div className="fleet-toolbar-actions">
                        {h.status === "DRAFT" && !readOnly && <button type="button" className="secondary-action" onClick={() => resumeInspectionForm(h.id)}>Lanjutkan</button>}
                      </div>
                    </header>
                    <p className="service-meta">Mekanik: {h.mechanic_name || "-"} &middot; Surveyor: {h.surveyor_name || "-"} &middot; {h.findings_count} temuan</p>
                  </article>
                ))}
                {!inspectionHistoryBusy && inspectionHistory.length === 0 && <div className="fleet-empty">Belum ada riwayat pengecekan.</div>}
              </div>
            </div>
          )}

          {inspSubTab === "checklist" && (
            <div>
              <div className="fleet-panel-toolbar insp-week-toolbar">
                <div className="insp-week-nav">
                  {canManageAccess && <ActionIcon title="Periode sebelumnya" onClick={goPrevPeriod}><IconChevronLeft /></ActionIcon>}
                  <b>
                    {cycleChecklist.cycle_start && cycleChecklist.cycle_end
                      ? `Periode: ${formatPeriodLabel(cycleChecklist.cycle_start, cycleChecklist.cycle_end)}`
                      : "Memuat periode…"}
                  </b>
                  {canManageAccess && <ActionIcon title="Periode berikutnya" onClick={goNextPeriod}><IconChevronRight /></ActionIcon>}
                </div>
                <div className="fleet-toolbar-actions">
                  <span className="fleet-hint">{periodSelected.size}/{cycleChecklist.items.length} unit dipilih &middot; {cycleChecklist.items.filter(it => it.form_status === "SUBMITTED" || it.schedule_status === "DONE").length} sudah selesai</span>
                  <button type="button" className="secondary-action" onClick={() => loadCycleChecklist(cycleOffset)} disabled={cycleChecklistBusy}>Muat Ulang</button>
                  {!readOnly && (
                    <button type="button" className="primary-action" onClick={savePeriodSelection} disabled={periodSaving || cycleChecklistBusy}>
                      {periodSaving ? "Menyimpan…" : "Simpan Pilihan"}
                    </button>
                  )}
                </div>
              </div>
              {cycleChecklistBusy && <p className="fleet-hint">Memuat unit periode ini…</p>}
              <div className="insp-period-grid">
                {cycleChecklist.items.map(it => {
                  const done = it.form_status === "SUBMITTED" || it.schedule_status === "DONE";
                  const checked = periodSelected.has(it.unit_id);
                  return (
                    <div className={`insp-slot insp-period-card${checked ? " checked" : ""}`} key={it.unit_id}>
                      <div className="insp-period-card-head">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={done || readOnly}
                          title={done ? "Unit ini sudah diperiksa — tidak bisa diubah" : undefined}
                          onChange={() => togglePeriodUnit(it.unit_id, done)}
                        />
                        <b>{it.plate_number}</b>
                      </div>
                      <small>{it.chassis_length === "PANJANG" ? "Chassis Panjang" : it.chassis_length === "PENDEK" ? "Chassis Pendek" : "-"}</small>
                      {done && <span className="fleet-pill status-selesai">Selesai</span>}
                      {done && it.form_id && (
                        <button type="button" className="secondary-action" onClick={() => downloadInspectionFormPdf(it.form_id as string, it.plate_number)} disabled={inspectionPdfBusyId === it.form_id}>
                          {inspectionPdfBusyId === it.form_id ? "Menyiapkan…" : "Lihat Laporan"}
                        </button>
                      )}
                      {!done && checked && it.schedule_id && !readOnly && (
                        <button type="button" className="secondary-action" onClick={() => openInspectionForm(it.schedule_id, it.unit_id)} disabled={formBusy}>Isi Form</button>
                      )}
                    </div>
                  );
                })}
              </div>
              {!cycleChecklistBusy && cycleChecklist.items.length === 0 && <div className="fleet-empty">Belum ada unit aktif.</div>}
            </div>
          )}
        </section>
      )}

      {tabMain === "dashboard" && (
        <section className="fleet-panel">
          <div className="fleet-panel-toolbar">
            <span>Dashboard Service &amp; Ban</span>
            <select value={dashboardYear} onChange={e => setDashboardYear(Number(e.target.value))}>
              {[dashboardYear - 1, dashboardYear, dashboardYear + 1].map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          <div className="fleet-dashboard-grid">
            <div className="fleet-chart-box"><p>Penggunaan ban (rata-rata wear% tapak)</p><div className="fleet-chart-canvas"><canvas id="fleet-chart-usage" /></div></div>
            <div className="fleet-chart-box"><p>Ban baru vs vulkanisir</p><div className="fleet-chart-canvas"><canvas id="fleet-chart-newretread" /></div></div>
            <div className="fleet-chart-box"><p>Report tambal ban</p><div className="fleet-chart-canvas"><canvas id="fleet-chart-patch" /></div></div>
            <div className="fleet-chart-box"><p>Breakdown jenis kerusakan</p><div className="fleet-chart-canvas"><canvas id="fleet-chart-damage" /></div></div>
          </div>
          {dashboardBusy && <p className="fleet-hint">Memuat data grafik…</p>}
        </section>
      )}

      {tabMain === "akses" && canManageAccess && (
        <section className="fleet-panel">
          <div className="fleet-panel-toolbar">
            <span>Akses penuh Aset Management di ESS</span>
          </div>
          <p className="fleet-hint" style={{ padding: "0 16px" }}>Karyawan yang diberi akses di sini akan melihat menu &ldquo;Aset Management&rdquo; di ESS mereka dengan hak penuh (bukan hanya lihat) — setara HCGA untuk modul ini, mirip akses Direktur namun bisa diberikan ke karyawan tertentu.</p>
          <div className="fleet-access-grant-form">
            <select value={accessPickEmployeeId} onChange={e => setAccessPickEmployeeId(e.target.value)}>
              <option value="">Pilih karyawan…</option>
              {employeeDirectory.filter(e => !accessGrants.some(g => g.employee_id === e.id)).map(e => (
                <option key={e.id} value={e.id}>{e.full_name} — {e.position || e.employee_no}</option>
              ))}
            </select>
            <button type="button" className="primary-action" onClick={grantFleetAccess}>+ Beri Akses Penuh</button>
          </div>
          <div className="fleet-table">
            <div className="fleet-table-head"><span>Karyawan</span><span>No. Induk</span><span>Aksi</span></div>
            {accessGrants.map(g => (
              <div className="fleet-table-row" key={g.id}>
                <div><b>{g.employee_name}</b></div>
                <div>{g.employee_no}</div>
                <div><ActionIcon title="Cabut akses" danger onClick={() => revokeFleetAccess(g.employee_id)}><IconTrash /></ActionIcon></div>
              </div>
            ))}
            {accessGrants.length === 0 && !accessGrantsBusy && <div className="insp-week-col-empty">Belum ada karyawan dengan akses penuh.</div>}
          </div>
          {accessGrantsBusy && <p className="fleet-hint">Memuat…</p>}
        </section>
      )}

      {driverModalOpen && (
        <div className="fleet-modal-overlay" onClick={() => setDriverModalOpen(false)}>
          <form className="fleet-modal" onClick={e => e.stopPropagation()} onSubmit={saveDriver}>
            <header><h2>{editingDriverId ? "Ubah Data Supir" : "Tambah Supir Baru"}</h2><button type="button" onClick={() => setDriverModalOpen(false)}>×</button></header>
            <div className="fleet-modal-body">
              <fieldset>
                <legend>Biodata Pengemudi (FR.HCGA.09.10)</legend>
                <div className="fleet-form-grid">
                  <label>Nama lengkap*<input value={driverForm.full_name} onChange={e => setDriverForm({ ...driverForm, full_name: e.target.value })} required /></label>
                  <label>Nama panggilan<input value={driverForm.nickname} onChange={e => setDriverForm({ ...driverForm, nickname: e.target.value })} /></label>
                  <label>Tempat lahir<input value={driverForm.birth_place} onChange={e => setDriverForm({ ...driverForm, birth_place: e.target.value })} /></label>
                  <label>Tanggal lahir<input type="date" value={driverForm.birth_date} onChange={e => setDriverForm({ ...driverForm, birth_date: e.target.value })} /></label>
                  <label>NIK<input value={driverForm.nik} onChange={e => setDriverForm({ ...driverForm, nik: e.target.value })} /></label>
                  <label>No. BPJS Ketenagakerjaan<input value={driverForm.bpjs_tk_number} onChange={e => setDriverForm({ ...driverForm, bpjs_tk_number: e.target.value })} /></label>
                  <label>No. HP aktif (WA)*<input value={driverForm.phone_primary} onChange={e => setDriverForm({ ...driverForm, phone_primary: e.target.value })} required /></label>
                  <label>No. HP kedua<input value={driverForm.phone_secondary} onChange={e => setDriverForm({ ...driverForm, phone_secondary: e.target.value })} /></label>
                  <label>Email<input type="email" value={driverForm.email} onChange={e => setDriverForm({ ...driverForm, email: e.target.value })} /></label>
                  <label className="span2">Domisili saat ini (lengkap)<textarea value={driverForm.domicile_address} onChange={e => setDriverForm({ ...driverForm, domicile_address: e.target.value })} /></label>
                  <label>No. SIM B2<input value={driverForm.sim_b2_number} onChange={e => setDriverForm({ ...driverForm, sim_b2_number: e.target.value })} /></label>
                  <label>Masa berlaku SIM B2<input type="date" value={driverForm.sim_b2_expiry} onChange={e => setDriverForm({ ...driverForm, sim_b2_expiry: e.target.value })} /></label>
                  <label>Pendidikan akhir<input value={driverForm.education_level} onChange={e => setDriverForm({ ...driverForm, education_level: e.target.value })} /></label>
                  <label>Lama pengalaman mengemudi truk trailer<input value={driverForm.driving_experience} onChange={e => setDriverForm({ ...driverForm, driving_experience: e.target.value })} /></label>
                  <label className="span2">Riwayat pekerjaan driver truk trailer sebelumnya<textarea value={driverForm.previous_work_history} onChange={e => setDriverForm({ ...driverForm, previous_work_history: e.target.value })} placeholder="Nama perusahaan, bulan & tahun" /></label>
                  <label className="span2">Sertifikasi pelatihan mengemudi (jika ada)<textarea value={driverForm.training_certification} onChange={e => setDriverForm({ ...driverForm, training_certification: e.target.value })} placeholder="Waktu pelaksanaan & masa berlaku" /></label>
                  <label className="span2">Riwayat sakit / kondisi kesehatan<textarea value={driverForm.health_notes} onChange={e => setDriverForm({ ...driverForm, health_notes: e.target.value })} /></label>
                  <label>Nama referensi<input value={driverForm.reference_name} onChange={e => setDriverForm({ ...driverForm, reference_name: e.target.value })} /></label>
                  <label>No. telepon referensi<input value={driverForm.reference_phone} onChange={e => setDriverForm({ ...driverForm, reference_phone: e.target.value })} /></label>
                  <label>Ukuran seragam<select value={driverForm.uniform_size} onChange={e => setDriverForm({ ...driverForm, uniform_size: e.target.value })}><option value="">Pilih</option><option value="S">S</option><option value="M">M</option><option value="L">L</option><option value="XL">XL</option><option value="XXL">XXL</option><option value="XXXL">XXXL</option></select></label>
                  <label>Ukuran sepatu<select value={driverForm.shoe_size} onChange={e => setDriverForm({ ...driverForm, shoe_size: e.target.value })}><option value="">Pilih</option>{["38","39","40","41","42","43","44","45"].map(s => <option key={s} value={s}>{s}</option>)}</select></label>
                  <label>Status<select value={driverForm.status} onChange={e => setDriverForm({ ...driverForm, status: e.target.value })}><option value="PROSES">Proses bergabung</option><option value="AKTIF">Aktif</option><option value="NONAKTIF">Nonaktif</option></select></label>
                  <label>Tanggal bergabung<input type="date" value={driverForm.join_date} onChange={e => setDriverForm({ ...driverForm, join_date: e.target.value })} /></label>
                  <label>Grup roster<input value={driverForm.roster_group} onChange={e => setDriverForm({ ...driverForm, roster_group: e.target.value })} placeholder="Contoh: A-01" /></label>
                  <label>Peran<select value={driverForm.roster_role} onChange={e => setDriverForm({ ...driverForm, roster_role: e.target.value })}><option value="UNIT_TETAP">Utama</option><option value="SEREP">Cadangan</option></select></label>
                </div>
              </fieldset>

              <fieldset>
                <legend>Rekening Bank (untuk pembayaran)</legend>
                <div className="fleet-form-grid">
                  <label>Nama bank<input value={driverForm.bank_name} onChange={e => setDriverForm({ ...driverForm, bank_name: e.target.value })} placeholder="Contoh: BCA, BRI, Mandiri" /></label>
                  <label>No. rekening<input value={driverForm.bank_account_number} onChange={e => setDriverForm({ ...driverForm, bank_account_number: e.target.value })} /></label>
                  <label>Nama pemilik rekening<input value={driverForm.bank_account_holder} onChange={e => setDriverForm({ ...driverForm, bank_account_holder: e.target.value })} /></label>
                </div>
              </fieldset>

              <fieldset>
                <legend>Penanggung Jawab (FR.HCGA.09.11)</legend>
                <div className="fleet-form-grid">
                  <label>Nama penanggung jawab<input value={guarantorForm.full_name} onChange={e => setGuarantorForm({ ...guarantorForm, full_name: e.target.value })} /></label>
                  <label>Hubungan<select value={guarantorForm.relationship} onChange={e => setGuarantorForm({ ...guarantorForm, relationship: e.target.value })}><option value="">Pilih</option><option value="ORANG_TUA">Orang Tua</option><option value="SAUDARA_KANDUNG">Saudara Kandung</option><option value="ISTRI">Istri</option><option value="LAINNYA">Lainnya</option></select></label>
                  <label>Tempat lahir<input value={guarantorForm.birth_place} onChange={e => setGuarantorForm({ ...guarantorForm, birth_place: e.target.value })} /></label>
                  <label>Tanggal lahir<input type="date" value={guarantorForm.birth_date} onChange={e => setGuarantorForm({ ...guarantorForm, birth_date: e.target.value })} /></label>
                  <label>NIK<input value={guarantorForm.nik} onChange={e => setGuarantorForm({ ...guarantorForm, nik: e.target.value })} /></label>
                  <label>No. telepon (wajib dapat dihubungi)<input value={guarantorForm.phone} onChange={e => setGuarantorForm({ ...guarantorForm, phone: e.target.value })} /></label>
                  <label className="span2">Alamat lengkap<textarea value={guarantorForm.address} onChange={e => setGuarantorForm({ ...guarantorForm, address: e.target.value })} /></label>
                </div>
              </fieldset>

              <fieldset>
                <legend>Kelengkapan Dokumen</legend>
                <div className="fleet-doc-checklist">
                  {DOC_ITEMS.map(item => (
                    <label key={String(item.key)}>
                      <input type="checkbox" checked={Boolean((driverForm as Record<string, unknown>)[item.key as string])} onChange={e => setDriverForm({ ...driverForm, [item.key]: e.target.checked })} />
                      {item.label}
                    </label>
                  ))}
                </div>
              </fieldset>

              <fieldset>
                <legend>Catatan HCGA</legend>
                <textarea className="fleet-notes" value={driverForm.notes} onChange={e => setDriverForm({ ...driverForm, notes: e.target.value })} placeholder="Catatan internal, tidak tampil di surat" />
              </fieldset>
            </div>
            <footer>
              <button type="button" onClick={() => setDriverModalOpen(false)}>Batal</button>
              <button type="submit" className="primary-action" disabled={busy}>{busy ? "Menyimpan…" : "Simpan Supir"}</button>
            </footer>
          </form>
        </div>
      )}

      {unitModalOpen && (
        <div className="fleet-modal-overlay" onClick={() => setUnitModalOpen(false)}>
          <form className="fleet-modal" onClick={e => e.stopPropagation()} onSubmit={saveUnit}>
            <header><h2>{editingUnitId ? "Ubah Data Unit" : "Tambah Unit Baru"}</h2><button type="button" onClick={() => setUnitModalOpen(false)}>×</button></header>
            <div className="fleet-modal-body">
              <fieldset>
                <legend>Identitas Unit</legend>
                <div className="fleet-form-grid">
                  <label>No. Polisi / Plat (Head)*<input value={unitForm.plate_number} onChange={e => setUnitForm({ ...unitForm, plate_number: e.target.value })} required /></label>
                  <label>No. Registrasi Chassis/Trailer<input value={unitForm.chassis_number} onChange={e => setUnitForm({ ...unitForm, chassis_number: e.target.value })} /></label>
                  <label>Jenis sasis<select value={unitForm.chassis_length} onChange={e => setUnitForm({ ...unitForm, chassis_length: e.target.value })}><option value="">Pilih</option><option value="PENDEK">Pendek</option><option value="PANJANG">Panjang</option></select></label>
                  <label>Jenis / tipe unit<input value={unitForm.unit_type} onChange={e => setUnitForm({ ...unitForm, unit_type: e.target.value })} placeholder="Trailer, Wingbox, Tronton, dst" /></label>
                  <label>Merek / model<input value={unitForm.brand_model} onChange={e => setUnitForm({ ...unitForm, brand_model: e.target.value })} /></label>
                  <label>Tahun<input type="number" value={unitForm.year} onChange={e => setUnitForm({ ...unitForm, year: e.target.value })} /></label>
                  <label>Status<select value={unitForm.status} onChange={e => setUnitForm({ ...unitForm, status: e.target.value })}><option value="AKTIF">Aktif</option><option value="PERBAIKAN">Perbaikan</option><option value="NONAKTIF">Nonaktif</option></select></label>
                  <label>Atas nama (STNK/KIR/STID)<input value={unitForm.ownership_entity} onChange={e => setUnitForm({ ...unitForm, ownership_entity: e.target.value })} placeholder="Isi jika berbeda dari entitas Armada" /></label>
                  <label>Lokasi / Garasi<input value={unitForm.location} onChange={e => setUnitForm({ ...unitForm, location: e.target.value })} placeholder="Contoh: Garasi Marunda Jakarta Utara" /></label>
                </div>
              </fieldset>

              <fieldset>
                <legend>KIR (Uji Kelayakan Kendaraan)</legend>
                <div className="fleet-form-grid">
                  <label>No. Uji KIR — Head<input value={unitForm.kir_head_number} onChange={e => setUnitForm({ ...unitForm, kir_head_number: e.target.value })} /></label>
                  <label>Masa berlaku KIR Head<input type="date" value={unitForm.kir_head_expiry} onChange={e => setUnitForm({ ...unitForm, kir_head_expiry: e.target.value })} /></label>
                  <label>No. Uji KIR — Chassis/Trailer<input value={unitForm.kir_chassis_number} onChange={e => setUnitForm({ ...unitForm, kir_chassis_number: e.target.value })} /></label>
                  <label>Masa berlaku KIR Chassis<input type="date" value={unitForm.kir_chassis_expiry} onChange={e => setUnitForm({ ...unitForm, kir_chassis_expiry: e.target.value })} /></label>
                </div>
              </fieldset>

              <fieldset>
                <legend>STID (Kartu Pelindo/TID) &amp; STNK</legend>
                <div className="fleet-form-grid">
                  <label>No. Kartu STID<input value={unitForm.stid_number} onChange={e => setUnitForm({ ...unitForm, stid_number: e.target.value })} /></label>
                  <label>Masa berlaku STID<input type="date" value={unitForm.stid_expiry} onChange={e => setUnitForm({ ...unitForm, stid_expiry: e.target.value })} /></label>
                  <label>STNK berlaku 5 tahun (fisik)<input type="date" value={unitForm.stnk_five_year_expiry} onChange={e => setUnitForm({ ...unitForm, stnk_five_year_expiry: e.target.value })} /></label>
                  <label>Pajak tahunan STNK (jatuh tempo)<input type="date" value={unitForm.stnk_annual_tax_due} onChange={e => setUnitForm({ ...unitForm, stnk_annual_tax_due: e.target.value })} /></label>
                </div>
              </fieldset>

              <fieldset>
                <legend>Catatan Kepatuhan / Kualitas Data</legend>
                <textarea className="fleet-notes" value={unitForm.compliance_notes} onChange={e => setUnitForm({ ...unitForm, compliance_notes: e.target.value })} placeholder="Isu dokumen, kepemilikan berbeda entitas, tanggal perkiraan, dll" />
              </fieldset>

              <fieldset>
                <legend>Catatan Umum</legend>
                <textarea className="fleet-notes" value={unitForm.notes} onChange={e => setUnitForm({ ...unitForm, notes: e.target.value })} />
              </fieldset>
            </div>
            <footer>
              <button type="button" onClick={() => setUnitModalOpen(false)}>Batal</button>
              <button type="submit" className="primary-action" disabled={busy}>{busy ? "Menyimpan…" : "Simpan Unit"}</button>
            </footer>
          </form>
        </div>
      )}

      {assignTarget && (
        <div className="fleet-modal-overlay" onClick={() => setAssignTarget(null)}>
          <div className="fleet-modal fleet-modal-small" onClick={e => e.stopPropagation()}>
            <header><h2>Tugaskan {assignTarget.kind === "unit" ? "Supir untuk" : "Unit untuk"} {assignTarget.label}</h2><button type="button" onClick={() => setAssignTarget(null)}>×</button></header>
            <div className="fleet-modal-body">
              <label>{assignTarget.kind === "unit" ? "Pilih supir aktif" : "Pilih unit aktif"}
                <select value={assignPick} onChange={e => setAssignPick(e.target.value)}>
                  <option value="">— Pilih —</option>
                  {assignTarget.kind === "unit"
                    ? unassignedDrivers.map(d => <option key={d.id} value={d.id}>{d.full_name} ({d.driver_no})</option>)
                    : unassignedUnits.map(u => <option key={u.id} value={u.id}>{u.plate_number} ({u.unit_type || u.unit_no})</option>)}
                </select>
              </label>
              {assignTarget.kind === "unit" && unassignedDrivers.length === 0 && <p className="fleet-hint">Tidak ada supir aktif yang belum memegang unit.</p>}
              {assignTarget.kind === "driver" && unassignedUnits.length === 0 && <p className="fleet-hint">Tidak ada unit aktif yang belum bersupir.</p>}
            </div>
            <footer>
              <button type="button" onClick={() => setAssignTarget(null)}>Batal</button>
              <button type="button" className="primary-action" disabled={!assignPick || busy} onClick={confirmAssign}>Simpan Penugasan</button>
            </footer>
          </div>
        </div>
      )}

      {driverExportOpen && (
        <div className="fleet-modal-overlay" onClick={() => setDriverExportOpen(false)}>
          <div className="fleet-modal" onClick={e => e.stopPropagation()}>
            <header><h2>Download Data Supir</h2><button type="button" onClick={() => setDriverExportOpen(false)}>×</button></header>
            <div className="fleet-modal-body">
              <fieldset>
                <legend>Cakupan Supir</legend>
                <div className="fleet-doc-checklist">
                  <label>
                    <input type="radio" name="driverExportScope" checked={driverExportScope === "aktif"} onChange={() => setDriverExportScope("aktif")} />
                    Supir Aktif saja ({workspace.drivers.filter(d => d.status === "AKTIF").length} supir)
                  </label>
                  <label>
                    <input type="radio" name="driverExportScope" checked={driverExportScope === "semua"} onChange={() => setDriverExportScope("semua")} />
                    Semua Supir — termasuk Proses & Nonaktif ({workspace.drivers.length} supir)
                  </label>
                </div>
              </fieldset>
              <p className="fleet-hint">
                Pilih kolom yang mau disertakan ({scopedExportDrivers().length} supir akan diunduh) —{" "}
                <button type="button" className="fleet-link-action" onClick={() => setDriverExportCols(Object.fromEntries(DRIVER_EXPORT_COLUMNS.map(c => [c.key, true])))}>Pilih Semua</button>
                {" · "}
                <button type="button" className="fleet-link-action" onClick={() => setDriverExportCols({})}>Kosongkan</button>
              </p>
              {DRIVER_EXPORT_GROUPS.map(group => (
                <fieldset key={group}>
                  <legend>{group}</legend>
                  <div className="fleet-doc-checklist">
                    {DRIVER_EXPORT_COLUMNS.filter(c => c.group === group).map(c => (
                      <label key={c.key}>
                        <input type="checkbox" checked={Boolean(driverExportCols[c.key])} onChange={e => setDriverExportCols({ ...driverExportCols, [c.key]: e.target.checked })} />
                        {c.label}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
            </div>
            <footer>
              <button type="button" onClick={() => setDriverExportOpen(false)}>Batal</button>
              <button type="button" onClick={downloadDriversCsv} disabled={busy}>Download CSV</button>
              <button type="button" className="primary-action" onClick={() => void downloadDriversPdf()} disabled={busy}>{busy ? "Menyiapkan…" : "Download PDF"}</button>
            </footer>
          </div>
        </div>
      )}

      {driverDocsFor && (
        <div className="fleet-modal-overlay" onClick={() => setDriverDocsFor(null)}>
          <div className="fleet-modal fleet-modal-small" onClick={e => e.stopPropagation()}>
            <header><h2>Cetak Dokumen Mitra — {driverDocsFor.full_name}</h2><button type="button" onClick={() => setDriverDocsFor(null)}>×</button></header>
            <div className="fleet-modal-body">
              <p className="fleet-hint">Field yang datanya sudah ada di sistem otomatis terisi. Field yang belum ada akan tampil kosong dan bisa diisi tangan, atau lengkapi dulu lewat tombol "Ubah" lalu cetak ulang.</p>
              {!driverDocsFor.guarantor?.full_name && (
                <p className="fleet-hint fleet-hint-warn">
                  Data Penanggung Jawab belum diisi untuk supir ini — dokumen FR.HCGA.09.10 & 09.11 akan tercetak dengan bagian penanggung jawab kosong.{" "}
                  <button type="button" className="fleet-link-action" onClick={() => { const row = driverDocsFor; setDriverDocsFor(null); openEditDriver(row); }}>Lengkapi sekarang</button>
                </p>
              )}
              {!driverDocsFor.current_unit && (
                <p className="fleet-hint fleet-hint-warn">Supir ini belum ditugaskan unit — kolom Nomor Polisi/Jenis Unit/Tanggal Mulai pada FR.HCGA.09.07 akan kosong.</p>
              )}
              <div className="fleet-doc-list">
                {DRIVER_DOC_KINDS.map(k => (
                  <button
                    key={k.key}
                    type="button"
                    className="fleet-doc-list-item"
                    disabled={driverDocBusy === k.key}
                    onClick={() => void generateDriverDoc(driverDocsFor, k.key)}
                  >
                    <span className="fleet-doc-code">{k.code}</span>
                    <span>{driverDocBusy === k.key ? "Menyiapkan PDF…" : k.label}</span>
                  </button>
                ))}
              </div>
            </div>
            <footer>
              <button type="button" onClick={() => setDriverDocsFor(null)}>Tutup</button>
            </footer>
          </div>
        </div>
      )}

      {docModalOpen && (
        <div className="fleet-modal-overlay" onClick={() => setDocModalOpen(false)}>
          <form className="fleet-modal fleet-modal-small" onClick={e => e.stopPropagation()} onSubmit={saveDocument}>
            <header><h2>{editingDocId ? "Ubah Dokumen" : "Tambah Dokumen"}</h2><button type="button" onClick={() => setDocModalOpen(false)}>×</button></header>
            <div className="fleet-modal-body">
              <div className="fleet-form-grid">
                <label>Tipe pemilik*
                  <select value={docForm.owner_type} onChange={e => setDocForm({ ...docForm, owner_type: e.target.value, owner_id: "" })}>
                    <option value="UNIT">Unit</option>
                    <option value="DRIVER">Supir</option>
                  </select>
                </label>
                <label>Pemilik*
                  <select value={docForm.owner_id} onChange={e => setDocForm({ ...docForm, owner_id: e.target.value })} required>
                    <option value="">— Pilih —</option>
                    {docForm.owner_type === "UNIT"
                      ? workspace.units.map(u => <option key={u.id} value={u.id}>{u.plate_number}</option>)
                      : workspace.drivers.map(d => <option key={d.id} value={d.id}>{d.full_name}</option>)}
                  </select>
                </label>
                <label>Jenis dokumen*<input value={docForm.doc_type} onChange={e => setDocForm({ ...docForm, doc_type: e.target.value })} placeholder="STNK, KIR Kepala, SIM B2, dst" required /></label>
                <label>No. dokumen<input value={docForm.doc_number} onChange={e => setDocForm({ ...docForm, doc_number: e.target.value })} /></label>
                <label>Tanggal terbit<input type="date" value={docForm.issued_date} onChange={e => setDocForm({ ...docForm, issued_date: e.target.value })} /></label>
                <label>Berlaku s.d.<input type="date" value={docForm.expiry_date} onChange={e => setDocForm({ ...docForm, expiry_date: e.target.value })} /></label>
                <label className="span2">File dokumen (PDF/JPG/PNG)<input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={e => setDocFile(e.target.files?.[0] || null)} /></label>
                <label className="span2">Catatan<textarea value={docForm.notes} onChange={e => setDocForm({ ...docForm, notes: e.target.value })} /></label>
              </div>
            </div>
            <footer>
              <button type="button" onClick={() => setDocModalOpen(false)}>Batal</button>
              <button type="submit" className="primary-action" disabled={busy || docUploading}>{docUploading ? "Mengunggah…" : busy ? "Menyimpan…" : "Simpan Dokumen"}</button>
            </footer>
          </form>
        </div>
      )}

      {serviceModalOpen && (
        <div className="fleet-modal-overlay" onClick={() => setServiceModalOpen(false)}>
          <form className="fleet-modal" onClick={e => e.stopPropagation()} onSubmit={saveServiceOrder}>
            <header><h2>{editingServiceId ? "Ubah Kartu Service" : "Kartu Service Baru"}</h2><button type="button" onClick={() => setServiceModalOpen(false)}>×</button></header>
            <div className="fleet-modal-body">
              <fieldset>
                <legend>Identitas & Jenis Pekerjaan</legend>
                <div className="fleet-form-grid">
                  <label>Unit*
                    <select value={serviceForm.unit_id} onChange={e => setServiceForm({ ...serviceForm, unit_id: e.target.value })} required>
                      <option value="">— Pilih unit —</option>
                      {workspace.units.map(u => <option key={u.id} value={u.id}>{u.plate_number}</option>)}
                    </select>
                  </label>
                  <label>KM saat ini*<KmInput value={serviceForm.km_current} onChange={v => setServiceForm({ ...serviceForm, km_current: v })} required /></label>
                  <label>Tanggal service<input type="date" value={serviceForm.service_date} onChange={e => setServiceForm({ ...serviceForm, service_date: e.target.value })} /></label>
                  <label>Jenis service<select value={serviceForm.service_type} onChange={e => setServiceForm({ ...serviceForm, service_type: e.target.value })}><option value="CORRECTIVE">Corrective</option><option value="PREVENTIVE">Preventive</option></select></label>
                  <label>Kategori
                    <select value={serviceForm.category_code} onChange={e => setServiceForm({ ...serviceForm, category_code: e.target.value, damage_type_id: "" })}>
                      {Object.entries(DAMAGE_CATEGORY_LABEL).map(([code, label]) => <option key={code} value={code}>{code} - {label}</option>)}
                    </select>
                  </label>
                  <label>Jenis kerusakan
                    <select value={serviceForm.damage_type_id} onChange={e => {
                      const id = e.target.value;
                      const est = repairTimeEstimates[id];
                      setServiceForm(prev => ({ ...prev, damage_type_id: id, estimated_hours: prev.estimated_hours || (est != null ? String(est) : prev.estimated_hours) }));
                    }}>
                      <option value="">— Pilih —</option>
                      {damageTypes.filter(d => d.category_code === serviceForm.category_code).map(d => <option key={d.id} value={d.id}>{d.damage_name}</option>)}
                    </select>
                  </label>
                  <label>Status akhir<select value={serviceForm.status} onChange={e => setServiceForm({ ...serviceForm, status: e.target.value })}><option value="GOOD">Baik</option><option value="MONITOR">Pantau</option><option value="REPAIR">Perlu Perbaikan</option><option value="CRITICAL">Kritis</option></select></label>
                </div>
              </fieldset>

              <fieldset>
                <legend>Kerusakan & Perbaikan</legend>
                <div className="fleet-form-grid">
                  <label className="span2">Keluhan<textarea value={serviceForm.complaint} onChange={e => setServiceForm({ ...serviceForm, complaint: e.target.value })} /></label>
                  <label className="span2">Temuan<textarea value={serviceForm.finding} onChange={e => setServiceForm({ ...serviceForm, finding: e.target.value })} /></label>
                  <label className="span2">Penyebab<textarea value={serviceForm.root_cause} onChange={e => setServiceForm({ ...serviceForm, root_cause: e.target.value })} /></label>
                  <label>KM awal masuk*<KmInput value={serviceForm.km_in} onChange={v => setServiceForm({ ...serviceForm, km_in: v })} required /></label>
                  <label>Vendor / bengkel<input value={serviceForm.vendor_or_workshop} onChange={e => setServiceForm({ ...serviceForm, vendor_or_workshop: e.target.value })} /></label>
                  <label>Mulai perbaikan (otomatis · terkunci)
                    <input type="text" readOnly disabled value={serviceForm.repair_started_at ? new Date(serviceForm.repair_started_at).toLocaleString("id-ID") : "Belum dimulai — pakai tombol \"Mulai kerjakan\""} />
                  </label>
                  <label>Selesai perbaikan (otomatis · terkunci)
                    <input type="text" readOnly disabled value={serviceForm.repair_finished_at ? new Date(serviceForm.repair_finished_at).toLocaleString("id-ID") : "Belum selesai — pakai tombol \"Tandai selesai\""} />
                  </label>
                  <label>Biaya (Rp)<input value={serviceForm.cost} onChange={e => setServiceForm({ ...serviceForm, cost: e.target.value })} /></label>
                  <label>Next inspection<input type="date" value={serviceForm.next_inspection_due} onChange={e => setServiceForm({ ...serviceForm, next_inspection_due: e.target.value })} /></label>
                  <label>Next service<input type="date" value={serviceForm.next_service_due} onChange={e => setServiceForm({ ...serviceForm, next_service_due: e.target.value })} /></label>
                  <label>Estimasi perbaikan (jam)<input type="number" step="0.5" min="0" value={serviceForm.estimated_hours} onChange={e => setServiceForm({ ...serviceForm, estimated_hours: e.target.value })} /></label>
                  <label><input type="checkbox" checked={serviceForm.parts_ready} onChange={e => setServiceForm({ ...serviceForm, parts_ready: e.target.checked })} /> Part sudah lengkap</label>
                </div>
              </fieldset>

              <fieldset>
                <legend>Part Diganti</legend>
                {servicePartsForm.map((p, idx) => (
                  <div className="fleet-form-grid" key={idx}>
                    <label>Nama part<input value={p.part_name} onChange={e => setServicePartsForm(servicePartsForm.map((x, i) => i === idx ? { ...x, part_name: e.target.value } : x))} /></label>
                    <label>Qty<input type="number" value={p.qty} onChange={e => setServicePartsForm(servicePartsForm.map((x, i) => i === idx ? { ...x, qty: Number(e.target.value) } : x))} /></label>
                    <label>Biaya satuan<input value={p.unit_cost ?? ""} onChange={e => setServicePartsForm(servicePartsForm.map((x, i) => i === idx ? { ...x, unit_cost: e.target.value ? Number(e.target.value) : null } : x))} /></label>
                    <button type="button" className="fleet-link-action" onClick={() => setServicePartsForm(servicePartsForm.filter((_, i) => i !== idx))}>Hapus</button>
                  </div>
                ))}
                <button type="button" className="secondary-action" onClick={addServicePart}>+ Tambah Part</button>
              </fieldset>

              <fieldset>
                <legend>Yang Mengerjakan (Mekanik)</legend>
                {serviceMechanicsForm.map((m, idx) => (
                  <div className="fleet-form-grid" key={idx}>
                    <label>Mekanik
                      <select value={m.employee_id || ""} onChange={e => {
                        const opt = mechanicOptions.find(x => x.id === e.target.value);
                        setServiceMechanicsForm(serviceMechanicsForm.map((x, i) => i === idx ? { ...x, employee_id: e.target.value || null, mechanic_name: opt?.full_name || "" } : x));
                      }}>
                        <option value="">— Pilih mekanik —</option>
                        {mechanicOptions.map(o => <option key={o.id} value={o.id}>{o.full_name}</option>)}
                      </select>
                    </label>
                    <label>Peran<input value={m.role_note || ""} placeholder="Utama / Bantu" onChange={e => setServiceMechanicsForm(serviceMechanicsForm.map((x, i) => i === idx ? { ...x, role_note: e.target.value } : x))} /></label>
                    <button type="button" className="fleet-link-action" onClick={() => setServiceMechanicsForm(serviceMechanicsForm.filter((_, i) => i !== idx))}>Hapus</button>
                  </div>
                ))}
                <button type="button" className="secondary-action" onClick={addServiceMechanic}>+ Tambah Mekanik</button>
              </fieldset>

              <fieldset>
                <legend>Catatan</legend>
                <textarea className="fleet-notes" value={serviceForm.notes} onChange={e => setServiceForm({ ...serviceForm, notes: e.target.value })} />
              </fieldset>
            </div>
            <footer>
              <button type="button" onClick={() => setServiceModalOpen(false)}>Batal</button>
              <button type="submit" className="primary-action" disabled={busy}>{busy ? "Menyimpan…" : "Simpan Kartu Service"}</button>
            </footer>
          </form>
        </div>
      )}

      {evidencePickerFor && (
        <EvidencePickerModal order={evidencePickerFor} onClose={() => setEvidencePickerFor(null)} onPick={recordEvidence} busy={busy} />
      )}

      {tireModalUnitId && (
        <div className="fleet-modal-overlay" onClick={closeTireManager}>
          <div className="fleet-modal" onClick={e => e.stopPropagation()}>
            <header><h2>Manajemen Ban — {workspace.units.find(u => u.id === tireModalUnitId)?.plate_number}</h2><button type="button" onClick={closeTireManager}>×</button></header>
            <div className="fleet-modal-body">
              <TirePositionDiagram tires={tires} onPick={(pos) => setTireForm(f => ({ ...f, position_code: pos }))} />
              {!readOnly && (
                <button type="button" className="secondary-action" onClick={() => setNewTireFormOpen(!newTireFormOpen)}>{newTireFormOpen ? "Batal Tambah Ban" : "+ Tambah Ban"}</button>
              )}
              {newTireFormOpen && (
                <form className="fleet-form-grid" onSubmit={saveTireAndInstall}>
                  <label>Tire ID*<input value={tireForm.tire_id_code} onChange={e => setTireForm({ ...tireForm, tire_id_code: e.target.value })} placeholder="TIRE-000123" required /></label>
                  <label>Brand<input value={tireForm.brand} onChange={e => setTireForm({ ...tireForm, brand: e.target.value })} /></label>
                  <label>No. Seri<input value={tireForm.serial_number} onChange={e => setTireForm({ ...tireForm, serial_number: e.target.value })} /></label>
                  <label>Tahun Pembuatan<input value={tireForm.manufacture_year} onChange={e => setTireForm({ ...tireForm, manufacture_year: e.target.value })} placeholder="2026" /></label>
                  <label>Ukuran<input value={tireForm.size} onChange={e => setTireForm({ ...tireForm, size: e.target.value })} placeholder="295/80 R22.5" /></label>
                  <label>Tapak baru (mm)<input value={tireForm.tread_depth_new_mm} onChange={e => setTireForm({ ...tireForm, tread_depth_new_mm: e.target.value })} /></label>
                  <label>Expected life (km)<input value={tireForm.expected_life_km} onChange={e => setTireForm({ ...tireForm, expected_life_km: e.target.value })} /></label>
                  <label>Posisi pasang*
                    <select value={tireForm.position_code} onChange={e => setTireForm({ ...tireForm, position_code: e.target.value })} required>
                      <option value="">— Klik diagram atau pilih —</option>
                      {TIRE_POSITIONS.map(p => <option key={p.code} value={p.code}>{p.label}</option>)}
                    </select>
                  </label>
                  <label>KM saat pasang<input value={tireForm.km_at_event} onChange={e => setTireForm({ ...tireForm, km_at_event: e.target.value })} /></label>
                  <button type="submit" className="primary-action" disabled={busy}>Pasang Ban</button>
                </form>
              )}
              <div className="fleet-table">
                <div className="fleet-table-head"><span>Tire ID</span><span>Posisi</span><span>Wear % Tapak</span><span>Wear % KM</span><span>Status</span><span>Aksi</span></div>
                {tires.map(t => (
                  <div className="fleet-table-row" key={t.id}>
                    <div><b>{t.tire_id_code}</b><small>{t.brand} {t.size}</small></div>
                    <div><span>{t.current_position_code || "—"}</span></div>
                    <div><span>{t.wear_pct_tapak != null ? `${(t.wear_pct_tapak * 100).toFixed(0)}%` : "—"}</span></div>
                    <div><span>{t.wear_pct_km != null ? `${(t.wear_pct_km * 100).toFixed(0)}%` : "—"}</span></div>
                    <div><span className="fleet-pill">{TIRE_STATUS_LABEL[t.status]}</span></div>
                    <div>
                      <div className="fleet-row-actions">
                        <ActionIcon title="Riwayat" onClick={() => void openTireHistory(t)}><IconEye /></ActionIcon>
                        {!readOnly && <ActionIcon title="Tambah Inspeksi" onClick={() => setTireInspectFor(t)}><IconCheck /></ActionIcon>}
                        {!readOnly && <ActionIcon title="Catat Kejadian" onClick={() => setTireEventFor(t)}><IconWrench /></ActionIcon>}
                      </div>
                    </div>
                  </div>
                ))}
                {tires.length === 0 && !tireBusy && <div className="fleet-empty">Belum ada ban terpasang untuk unit ini.</div>}
              </div>
            </div>
          </div>
        </div>
      )}

      {tireEventFor && (
        <div className="fleet-modal-overlay" onClick={() => setTireEventFor(null)}>
          <form className="fleet-modal fleet-modal-small" onClick={e => e.stopPropagation()} onSubmit={submitTireEvent}>
            <header><h2>Catat Kejadian — {tireEventFor.tire_id_code}</h2><button type="button" onClick={() => setTireEventFor(null)}>×</button></header>
            <div className="fleet-modal-body">
              <div className="fleet-form-grid">
                <label>Jenis kejadian
                  <select value={tireEventForm.event_type} onChange={e => setTireEventForm({ ...tireEventForm, event_type: e.target.value })}>
                    {Object.entries(TIRE_EVENT_LABEL).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                  </select>
                </label>
                {(tireEventForm.event_type === "ROTATE" || tireEventForm.event_type === "RETREAD_RETURNED") && (
                  <label>Posisi baru
                    <select value={tireEventForm.position_code} onChange={e => setTireEventForm({ ...tireEventForm, position_code: e.target.value })}>
                      <option value="">— Pilih —</option>
                      {TIRE_POSITIONS.map(p => <option key={p.code} value={p.code}>{p.label}</option>)}
                    </select>
                  </label>
                )}
                <label>Tanggal<input type="date" value={tireEventForm.event_date} onChange={e => setTireEventForm({ ...tireEventForm, event_date: e.target.value })} /></label>
                <label>KM saat kejadian<input value={tireEventForm.km_at_event} onChange={e => setTireEventForm({ ...tireEventForm, km_at_event: e.target.value })} /></label>
                <label>Biaya (Rp)<input value={tireEventForm.cost} onChange={e => setTireEventForm({ ...tireEventForm, cost: e.target.value })} /></label>
                <label className="span2">Catatan<textarea value={tireEventForm.notes} onChange={e => setTireEventForm({ ...tireEventForm, notes: e.target.value })} /></label>
              </div>
            </div>
            <footer>
              <button type="button" onClick={() => setTireEventFor(null)}>Batal</button>
              <button type="submit" className="primary-action" disabled={busy}>Simpan Kejadian</button>
            </footer>
          </form>
        </div>
      )}

      {tireInspectFor && (
        <div className="fleet-modal-overlay" onClick={() => setTireInspectFor(null)}>
          <form className="fleet-modal fleet-modal-small" onClick={e => e.stopPropagation()} onSubmit={submitTireInspection}>
            <header><h2>Tambah Inspeksi — {tireInspectFor.tire_id_code}</h2><button type="button" onClick={() => setTireInspectFor(null)}>×</button></header>
            <div className="fleet-modal-body">
              <div className="fleet-form-grid">
                <label>Tanggal inspeksi<input type="date" value={tireInspectForm.inspected_at} onChange={e => setTireInspectForm({ ...tireInspectForm, inspected_at: e.target.value })} /></label>
                <label>KM saat inspeksi<input value={tireInspectForm.km_at_inspection} onChange={e => setTireInspectForm({ ...tireInspectForm, km_at_inspection: e.target.value })} /></label>
                <label>Tapak sekarang (mm)<input value={tireInspectForm.tread_depth_mm} onChange={e => setTireInspectForm({ ...tireInspectForm, tread_depth_mm: e.target.value })} /></label>
                <label>Tekanan sebelum (psi)<input value={tireInspectForm.pressure_psi_before} onChange={e => setTireInspectForm({ ...tireInspectForm, pressure_psi_before: e.target.value })} /></label>
                <label>Tekanan sesudah (psi)<input value={tireInspectForm.pressure_psi_after} onChange={e => setTireInspectForm({ ...tireInspectForm, pressure_psi_after: e.target.value })} /></label>
                <label>Hasil<select value={tireInspectForm.result} onChange={e => setTireInspectForm({ ...tireInspectForm, result: e.target.value })}><option value="GOOD">Good</option><option value="MONITOR">Monitor</option><option value="PLAN_REPLACEMENT">Plan Replacement</option><option value="REMOVE">Remove</option></select></label>
                <label className="span2">Catatan<textarea value={tireInspectForm.notes} onChange={e => setTireInspectForm({ ...tireInspectForm, notes: e.target.value })} /></label>
              </div>
            </div>
            <footer>
              <button type="button" onClick={() => setTireInspectFor(null)}>Batal</button>
              <button type="submit" className="primary-action" disabled={busy}>Simpan Inspeksi</button>
            </footer>
          </form>
        </div>
      )}

      {tireHistoryFor && (
        <div className="fleet-modal-overlay" onClick={() => { setTireHistoryFor(null); setTireHistoryData(null); }}>
          <div className="fleet-modal" onClick={e => e.stopPropagation()}>
            <header><h2>Riwayat Ban — {tireHistoryFor.tire_id_code}</h2><button type="button" onClick={() => { setTireHistoryFor(null); setTireHistoryData(null); }}>×</button></header>
            <div className="fleet-modal-body">
              {!tireHistoryData ? <p>Memuat…</p> : (
                <>
                  <fieldset>
                    <legend>Riwayat Posisi</legend>
                    {(tireHistoryData.positions || []).map((p: any, i: number) => (
                      <p key={i}>{p.position_code || "-"} · {p.mounted_at} s.d. {p.removed_at || "sekarang"} · KM {p.km_in ?? "-"} - {p.km_out ?? "-"}</p>
                    ))}
                  </fieldset>
                  <fieldset>
                    <legend>Riwayat Inspeksi</legend>
                    {(tireHistoryData.inspections || []).map((ins: any, i: number) => (
                      <p key={i}>{ins.inspected_at} · Tapak {ins.tread_depth_mm ?? "-"}mm · {ins.result || "-"}</p>
                    ))}
                  </fieldset>
                  <fieldset>
                    <legend>Riwayat Kejadian</legend>
                    {(tireHistoryData.events || []).map((ev: any, i: number) => (
                      <p key={i}>{ev.event_date} · {TIRE_EVENT_LABEL[ev.event_type] || ev.event_type} · {ev.notes || "-"}</p>
                    ))}
                  </fieldset>
                </>
              )}
            </div>
            <footer>
              <button type="button" onClick={() => { setTireHistoryFor(null); setTireHistoryData(null); }}>Tutup</button>
              <button type="button" className="primary-action" disabled={!tireHistoryData} onClick={() => downloadTireHistoryPdf(tireHistoryFor)}>Unduh PDF</button>
            </footer>
          </div>
        </div>
      )}

      {pdfViewer && (
        <PdfBiodataViewer title={pdfViewer.title} blobUrl={pdfViewer.blobUrl} fileName={pdfViewer.fileName} onClose={closePdfViewer} />
      )}
    </section>
  );
}
