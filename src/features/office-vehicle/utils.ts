// Extracted unchanged from OfficeVehicleModule.tsx (frontend finalization).
import type { Workspace, VehicleDraft, BodySide, BodyPhotos, OilInfo, VehicleStatus, ChecklistItem } from "./types";

export const EMPTY_WORKSPACE: Workspace = { is_admin: false, vehicles: [], my_active_usage: null };
export const EMPTY_VEHICLE_DRAFT: VehicleDraft = { plate_number: "", brand_model: "", vehicle_year: "", color: "", status: "aktif", current_km: "0", current_fuel_level: "5", notes: "", stnk_number: "", stnk_expiry: "", stnk_photo: "" };
export const BODY_SIDES: { key: BodySide; label: string }[] = [
  { key: "depan", label: "Depan" },
  { key: "belakang", label: "Belakang" },
  { key: "kiri", label: "Kiri" },
  { key: "kanan", label: "Kanan" },
];
export function emptyBodyPhotos(): BodyPhotos { return {}; }
export function oilBadge(oil: OilInfo | null | undefined): { label: string; cls: string } | null {
  if (!oil || oil.status === "unknown") return { label: "Belum ada data oli", cls: "missing" };
  if (oil.status === "jatuh_tempo") return { label: "Wajib ganti oli", cls: "danger" };
  if (oil.status === "segera") {
    const parts: string[] = [];
    if (oil.days_remaining != null && oil.days_remaining <= 14) parts.push(`H-${Math.max(oil.days_remaining, 0)}`);
    if (oil.km_remaining != null && oil.km_remaining <= 500) parts.push(`${Math.max(Math.round(oil.km_remaining), 0)} km lagi`);
    return { label: `Segera ganti oli${parts.length ? ` (${parts.join(" · ")})` : ""}`, cls: "warning" };
  }
  return { label: "Oli OK", cls: "ok" };
}
export function stnkStatus(expiry: string | null): { label: string; cls: string } | null {
  if (!expiry) return null;
  const days = Math.ceil((new Date(expiry + "T00:00:00").getTime() - new Date(new Date().toDateString()).getTime()) / 86400000);
  if (days < 0) return { label: `STNK lewat ${Math.abs(days)} hari`, cls: "danger" };
  if (days <= 30) return { label: `STNK H-${days}`, cls: "warning" };
  return { label: "STNK berlaku", cls: "ok" };
}
export const TIRE_POSITIONS: { key: string; label: string }[] = [
  { key: "depan_kiri", label: "Depan kiri" },
  { key: "depan_kanan", label: "Depan kanan" },
  { key: "belakang_kiri", label: "Belakang kiri" },
  { key: "belakang_kanan", label: "Belakang kanan" },
];
export const CHECKLIST_CATEGORIES: { key: string; label: string; hint: string }[] = [
  { key: "body", label: "Body & eksterior", hint: "Lecet, penyok, cat, kaca, spion" },
  { key: "lampu", label: "Lampu & kelistrikan", hint: "Lampu depan/belakang, sein, klakson" },
  { key: "interior", label: "Interior & kelengkapan", hint: "Jok, AC, sabuk pengaman, dokumen kendaraan" },
  { key: "mesin", label: "Mesin & oli", hint: "Suara mesin, kebocoran, level oli" },
  { key: "darurat", label: "Rem & kelengkapan darurat", hint: "Rem, dongkrak, ban serep, segitiga pengaman, P3K" },
  { key: "lainnya", label: "Temuan lainnya", hint: "Hal lain yang perlu dicatat" },
];
export const STATUS_LABEL: Record<VehicleStatus, string> = { aktif: "Aktif", servis: "Dalam servis", nonaktif: "Nonaktif" };
export const MONTHS_ID = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
export function err(value: unknown): string {
  if (value instanceof Error) return value.message;
  if (value && typeof value === "object") {
    const x = value as Record<string, unknown>;
    return [x.message, x.details, x.hint].filter(Boolean).join(" · ") || JSON.stringify(value);
  }
  return String(value || "Terjadi kesalahan");
}
export function fmtDateTime(value: string | null | undefined): string {
  if (!value) return "-";
  return new Date(value).toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
export function fmtKm(value: number | null | undefined): string {
  if (value == null) return "-";
  return `${Number(value).toLocaleString("id-ID")} km`;
}
export function fmtDateID(value: string | null | undefined): string {
  if (!value) return "-";
  return new Date(value + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}
export function emptyChecklist(): ChecklistItem[] {
  return CHECKLIST_CATEGORIES.map(c => ({ key: c.key, label: c.label, status: "baik", note: "", photos: [] }));
}
export function fuelColor(value: number): string {
  if (value <= 1) return "#d32f2f";
  if (value === 2) return "#e2942f";
  if (value === 3) return "#c9a227";
  return "#0f8f6b";
}
export const CHECKLIST_ICON_PATHS: Record<string, string> = {
  body: "M4 13l1.5-4.5A2 2 0 0 1 7.4 7h9.2a2 2 0 0 1 1.9 1.5L20 13M4 13v4h16v-4M4 13h16M7 17v1M17 17v1",
  lampu: "M9 18h6M10 21h4M12 3a6 6 0 0 0-3 11.2c.6.4 1 1.1 1 1.8h4c0-.7.4-1.4 1-1.8A6 6 0 0 0 12 3Z",
  interior: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM12 4v4M12 16v4M4 12h4M16 12h4",
  mesin: "M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11Z",
  darurat: "M12 4 2 20h20L12 4Z M12 10v4M12 17h.01",
  lainnya: "M9 4h6a1 1 0 0 1 1 1v1H8V5a1 1 0 0 1 1-1Z M6 6h12v14H6zM9 11h6M9 15h6",
};
