"use client";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase";
import { buildOfficeVehicleUsagePdf, buildOfficeVehicleMonthlyRecapPdf, buildOfficeVehicleUsageBatchPdf, UsagePdfChecklistItem, UsagePdfBodySide, UsagePdfData } from "../../lib/documents/officeVehicleUsagePdf";

type VehicleStatus = "aktif" | "servis" | "nonaktif";
type ChecklistStatus = "baik" | "catatan";
type ChecklistItem = { key: string; label: string; status: ChecklistStatus; note: string; photos: string[] };
type TirePsi = Record<string, number>;
type BodySide = "depan" | "belakang" | "kiri" | "kanan";
type BodyCondition = "baik" | "temuan";
type BodyPhotoItem = { photo: string; condition: BodyCondition; note: string };
type BodyPhotos = Partial<Record<BodySide, BodyPhotoItem>>;

type OilStatusCode = "ok" | "segera" | "jatuh_tempo" | "unknown";
type OilInfo = {
  status: OilStatusCode;
  date_due: string | null;
  km_due: number | null;
  days_remaining: number | null;
  km_remaining: number | null;
};
type OilChangeRow = { id: string; changed_at: string; km_at_change: number; note: string | null };

type VehicleRow = {
  id: string;
  plate_number: string;
  brand_model: string | null;
  vehicle_year: number | null;
  color: string | null;
  status: VehicleStatus;
  current_km: number;
  current_fuel_level: number;
  photo_url: string | null;
  stnk_number: string | null;
  stnk_expiry: string | null;
  stnk_photo: string | null;
  oil_change_baseline_km: number | null;
  oil_change_baseline_date: string | null;
  oil: OilInfo;
  is_in_use: boolean;
  active_usage_id: string | null;
  active_usage_by: string | null;
  active_usage_started_at: string | null;
  active_usage_purpose: string | null;
  active_usage_is_mine: boolean;
};

type MyActiveUsage = {
  id: string;
  vehicle_id: string;
  plate_number: string;
  brand_model: string | null;
  purpose: string;
  started_at: string;
  km_start: number;
  fuel_start: number;
  tire_psi_start: TirePsi;
  checklist_start: ChecklistItem[];
} | null;

type Workspace = { is_admin: boolean; vehicles: VehicleRow[]; my_active_usage: MyActiveUsage };

type HistoryRow = {
  id: string;
  plate_number: string;
  brand_model: string | null;
  employee_name: string;
  purpose: string;
  status: "dipakai" | "selesai";
  started_at: string;
  ended_at: string | null;
  km_start: number;
  km_end: number | null;
  km_used: number | null;
};

type UsageDetail = {
  id: string;
  vehicle: { plate_number: string; brand_model: string | null; color: string | null };
  employee_name: string;
  employee_no: string;
  purpose: string;
  status: "dipakai" | "selesai";
  started_at: string;
  ended_at: string | null;
  km_start: number;
  km_end: number | null;
  fuel_start: number;
  fuel_end: number | null;
  tire_psi_start: TirePsi;
  tire_psi_end: TirePsi | null;
  checklist_start: ChecklistItem[];
  checklist_end: ChecklistItem[] | null;
  fuel_purchased: boolean;
  fuel_purchase_amount: number | null;
  fuel_purchase_photo: string | null;
  body_photos_start: BodyPhotos | null;
  body_photos_end: BodyPhotos | null;
};

type RecapRow = { plate_number: string; brand_model: string | null; total_pemakaian: number; total_km: number; pemakai: string[] };

type EmployeeOption = { id: string; full_name: string; employee_no: string | null };

type VehicleDraft = {
  plate_number: string;
  brand_model: string;
  vehicle_year: string;
  color: string;
  status: VehicleStatus;
  current_km: string;
  current_fuel_level: string;
  notes: string;
  stnk_number: string;
  stnk_expiry: string;
  stnk_photo: string;
};

const EMPTY_WORKSPACE: Workspace = { is_admin: false, vehicles: [], my_active_usage: null };
const EMPTY_VEHICLE_DRAFT: VehicleDraft = { plate_number: "", brand_model: "", vehicle_year: "", color: "", status: "aktif", current_km: "0", current_fuel_level: "5", notes: "", stnk_number: "", stnk_expiry: "", stnk_photo: "" };

const BODY_SIDES: { key: BodySide; label: string }[] = [
  { key: "depan", label: "Depan" },
  { key: "belakang", label: "Belakang" },
  { key: "kiri", label: "Kiri" },
  { key: "kanan", label: "Kanan" },
];

function emptyBodyPhotos(): BodyPhotos { return {}; }

function oilBadge(oil: OilInfo | null | undefined): { label: string; cls: string } | null {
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

function stnkStatus(expiry: string | null): { label: string; cls: string } | null {
  if (!expiry) return null;
  const days = Math.ceil((new Date(expiry + "T00:00:00").getTime() - new Date(new Date().toDateString()).getTime()) / 86400000);
  if (days < 0) return { label: `STNK lewat ${Math.abs(days)} hari`, cls: "danger" };
  if (days <= 30) return { label: `STNK H-${days}`, cls: "warning" };
  return { label: "STNK berlaku", cls: "ok" };
}

const TIRE_POSITIONS: { key: string; label: string }[] = [
  { key: "depan_kiri", label: "Depan kiri" },
  { key: "depan_kanan", label: "Depan kanan" },
  { key: "belakang_kiri", label: "Belakang kiri" },
  { key: "belakang_kanan", label: "Belakang kanan" },
];

const CHECKLIST_CATEGORIES: { key: string; label: string; hint: string }[] = [
  { key: "body", label: "Body & eksterior", hint: "Lecet, penyok, cat, kaca, spion" },
  { key: "lampu", label: "Lampu & kelistrikan", hint: "Lampu depan/belakang, sein, klakson" },
  { key: "interior", label: "Interior & kelengkapan", hint: "Jok, AC, sabuk pengaman, dokumen kendaraan" },
  { key: "mesin", label: "Mesin & oli", hint: "Suara mesin, kebocoran, level oli" },
  { key: "darurat", label: "Rem & kelengkapan darurat", hint: "Rem, dongkrak, ban serep, segitiga pengaman, P3K" },
  { key: "lainnya", label: "Temuan lainnya", hint: "Hal lain yang perlu dicatat" },
];

const STATUS_LABEL: Record<VehicleStatus, string> = { aktif: "Aktif", servis: "Dalam servis", nonaktif: "Nonaktif" };
const MONTHS_ID = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

function err(value: unknown): string {
  if (value instanceof Error) return value.message;
  if (value && typeof value === "object") {
    const x = value as Record<string, unknown>;
    return [x.message, x.details, x.hint].filter(Boolean).join(" · ") || JSON.stringify(value);
  }
  return String(value || "Terjadi kesalahan");
}

function fmtDateTime(value: string | null | undefined): string {
  if (!value) return "-";
  return new Date(value).toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function fmtKm(value: number | null | undefined): string {
  if (value == null) return "-";
  return `${Number(value).toLocaleString("id-ID")} km`;
}

function fmtDateID(value: string | null | undefined): string {
  if (!value) return "-";
  return new Date(value + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

function emptyChecklist(): ChecklistItem[] {
  return CHECKLIST_CATEGORIES.map(c => ({ key: c.key, label: c.label, status: "baik", note: "", photos: [] }));
}

function fuelColor(value: number): string {
  if (value <= 1) return "#d32f2f";
  if (value === 2) return "#e2942f";
  if (value === 3) return "#c9a227";
  return "#0f8f6b";
}

function FuelBar({ value, onChange }: { value: number; onChange?: (next: number) => void }) {
  const segments = [1, 2, 3, 4, 5];
  return (
    <div className="ovm-fuelbar">
      <span className="ovm-fuelbar-label">E</span>
      <div className="ovm-fuelbar-track">
        {segments.map(n => (
          <button
            key={n}
            type="button"
            disabled={!onChange}
            aria-label={`Level bahan bakar ${n} dari 5`}
            className="ovm-fuelbar-seg"
            style={value >= n ? { background: fuelColor(value) } : undefined}
            onClick={() => onChange && onChange(n)}
          />
        ))}
      </div>
      <span className="ovm-fuelbar-label">F</span>
    </div>
  );
}

function TirePsiGrid({ value, onChange, readOnly }: { value: Record<string, string>; onChange?: (key: string, next: string) => void; readOnly?: boolean }) {
  return (
    <div className="ovm-tire-grid">
      {TIRE_POSITIONS.map(pos => (
        <label key={pos.key} className="ovm-tire-cell">
          <span>{pos.label}</span>
          <div className="ovm-tire-input">
            <input
              type="number"
              min={0}
              max={80}
              inputMode="decimal"
              value={value[pos.key] ?? ""}
              disabled={readOnly}
              placeholder="0"
              onChange={e => onChange && onChange(pos.key, e.target.value)}
            />
            <em>PSI</em>
          </div>
        </label>
      ))}
    </div>
  );
}

const CHECKLIST_ICON_PATHS: Record<string, string> = {
  body: "M4 13l1.5-4.5A2 2 0 0 1 7.4 7h9.2a2 2 0 0 1 1.9 1.5L20 13M4 13v4h16v-4M4 13h16M7 17v1M17 17v1",
  lampu: "M9 18h6M10 21h4M12 3a6 6 0 0 0-3 11.2c.6.4 1 1.1 1 1.8h4c0-.7.4-1.4 1-1.8A6 6 0 0 0 12 3Z",
  interior: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM12 4v4M12 16v4M4 12h4M16 12h4",
  mesin: "M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11Z",
  darurat: "M12 4 2 20h20L12 4Z M12 10v4M12 17h.01",
  lainnya: "M9 4h6a1 1 0 0 1 1 1v1H8V5a1 1 0 0 1 1-1Z M6 6h12v14H6zM9 11h6M9 15h6",
};
function CategoryIcon({ categoryKey }: { categoryKey: string }) {
  const d = CHECKLIST_ICON_PATHS[categoryKey] || CHECKLIST_ICON_PATHS.lainnya;
  return (
    <span className="ovm-checklist-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d={d} />
      </svg>
    </span>
  );
}

function ChecklistSection({
  items,
  onChange,
  onAddPhoto,
  onRemovePhoto,
  onViewPhoto,
  uploadingKey,
  readOnly,
}: {
  items: ChecklistItem[];
  onChange: (key: string, patch: Partial<ChecklistItem>) => void;
  onAddPhoto: (key: string, file: File) => void;
  onRemovePhoto: (key: string, path: string) => void;
  onViewPhoto: (path: string) => void;
  uploadingKey: string;
  readOnly?: boolean;
}) {
  return (
    <div className="ovm-checklist">
      {items.map(item => (
        <div className="ovm-checklist-row" key={item.key}>
          <div className="ovm-checklist-row-head">
            <div className="ovm-checklist-row-title">
              <CategoryIcon categoryKey={item.key} />
              <span>{item.label}<small>{CHECKLIST_CATEGORIES.find(c => c.key === item.key)?.hint}</small></span>
            </div>
            {readOnly ? (
              <span className={`ovm-status-pill ${item.status === "catatan" ? "catatan" : "baik"}`}>{item.status === "catatan" ? "Ada catatan" : "Baik"}</span>
            ) : (
              <div className="ovm-checklist-toggle">
                <button type="button" className={item.status === "baik" ? "active-baik" : ""} onClick={() => onChange(item.key, { status: "baik" })}>Baik</button>
                <button type="button" className={item.status === "catatan" ? "active-catatan" : ""} onClick={() => onChange(item.key, { status: "catatan" })}>Ada catatan</button>
              </div>
            )}
          </div>
          {item.status === "catatan" && (
            <div className="ovm-checklist-detail">
              {readOnly ? (
                <p className="ovm-checklist-note-text">{item.note || "Tidak ada catatan tertulis."}</p>
              ) : (
                <textarea
                  placeholder="Jelaskan temuan atau kondisinya…"
                  value={item.note}
                  onChange={e => onChange(item.key, { note: e.target.value })}
                />
              )}
              <div className="ovm-photo-row">
                {(item.photos || []).map(path => (
                  <span className="ovm-photo-chip" key={path}>
                    <button type="button" onClick={() => onViewPhoto(path)}>📷 Lihat foto</button>
                    {!readOnly && <button type="button" className="ovm-photo-remove" aria-label="Hapus foto" onClick={() => onRemovePhoto(item.key, path)}>×</button>}
                  </span>
                ))}
                {!readOnly && (
                  <label className="ovm-photo-add">
                    {uploadingKey === item.key ? "Mengunggah…" : "+ Tambah foto"}
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      hidden
                      disabled={uploadingKey === item.key}
                      onChange={e => {
                        const file = e.target.files?.[0];
                        if (file) onAddPhoto(item.key, file);
                        e.target.value = "";
                      }}
                    />
                  </label>
                )}
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function BodyPhotoGrid({
  value,
  onAddPhoto,
  onRemovePhoto,
  onCondition,
  onNote,
  onViewPhoto,
  uploadingSide,
  readOnly,
}: {
  value: BodyPhotos;
  onAddPhoto: (side: BodySide, file: File) => void;
  onRemovePhoto: (side: BodySide) => void;
  onCondition: (side: BodySide, condition: BodyCondition) => void;
  onNote: (side: BodySide, note: string) => void;
  onViewPhoto: (path: string) => void;
  uploadingSide: BodySide | "";
  readOnly?: boolean;
}) {
  return (
    <div className="ovm-bodyphoto-grid">
      {BODY_SIDES.map(side => {
        const item = value[side.key];
        return (
          <div className="ovm-bodyphoto-cell" key={side.key}>
            <div className="ovm-bodyphoto-preview">
              {item?.photo ? (
                <button type="button" className="ovm-bodyphoto-view" onClick={() => onViewPhoto(item.photo)}>📷 Lihat foto</button>
              ) : readOnly ? (
                <span className="ovm-bodyphoto-empty">Tidak ada foto</span>
              ) : (
                <label className="ovm-bodyphoto-add">
                  {uploadingSide === side.key ? "Mengunggah…" : "+ Foto"}
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    hidden
                    disabled={uploadingSide === side.key}
                    onChange={e => {
                      const file = e.target.files?.[0];
                      if (file) onAddPhoto(side.key, file);
                      e.target.value = "";
                    }}
                  />
                </label>
              )}
            </div>
            <div className="ovm-bodyphoto-info">
              <p>{side.label}</p>
              {readOnly ? (
                <span className={`ovm-status-pill ${item?.condition === "temuan" ? "catatan" : "baik"}`}>
                  {item ? (item.condition === "temuan" ? "Ada temuan" : "Baik / mulus") : "-"}
                </span>
              ) : (
                <select
                  value={item?.condition || "baik"}
                  disabled={!item?.photo}
                  onChange={e => onCondition(side.key, e.target.value as BodyCondition)}
                >
                  <option value="baik">Baik / mulus</option>
                  <option value="temuan">Ada temuan</option>
                </select>
              )}
              {item?.condition === "temuan" && (
                readOnly ? (
                  <p className="ovm-checklist-note-text">{item.note || "Tidak ada catatan tertulis."}</p>
                ) : (
                  <textarea
                    placeholder="Jelaskan temuan (mis. lecet, penyok)…"
                    value={item.note}
                    onChange={e => onNote(side.key, e.target.value)}
                  />
                )
              )}
              {!readOnly && item?.photo && (
                <button type="button" className="ovm-bodyphoto-remove" onClick={() => onRemovePhoto(side.key)}>Ganti foto</button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function OfficeVehicleModule({ admin = false, director = false }: { admin?: boolean; director?: boolean }) {
  const [workspace, setWorkspace] = useState<Workspace>(EMPTY_WORKSPACE);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [tab, setTab] = useState<"pakai" | "data" | "riwayat">("pakai");

  const isAdmin = workspace.is_admin || admin;
  // Direktur tidak mengelola data mobil (bukan admin), tapi berhak melihat riwayat &
  // rekap pemakaian seluruh karyawan secara penuh (read-only), seperti modul lain.
  const canViewAllHistory = isAdmin || director;

  const [employeeOptions, setEmployeeOptions] = useState<EmployeeOption[]>([]);

  async function load() {
    const { data, error } = await supabase.rpc("get_office_vehicle_workspace");
    if (error) setMessage(err(error));
    else {
      setWorkspace((data || EMPTY_WORKSPACE) as Workspace);
      setMessage("");
    }
  }
  useEffect(() => { void load(); }, []);
  useEffect(() => {
    if (!isAdmin) { setEmployeeOptions([]); return; }
    void (async () => {
      const { data, error } = await supabase.rpc("list_office_vehicle_employee_options");
      if (!error) setEmployeeOptions((data || []) as EmployeeOption[]);
    })();
  }, [isAdmin]);

  // ===== Wizard (Pakai / Kembalikan) =====
  const [wizard, setWizard] = useState<null | { mode: "start" | "end"; vehicle: VehicleRow; usage?: MyActiveUsage }>(null);
  const [wizPurpose, setWizPurpose] = useState("");
  const [wizFuel, setWizFuel] = useState(5);
  const [wizKmEnd, setWizKmEnd] = useState("");
  const [wizTirePsi, setWizTirePsi] = useState<Record<string, string>>({});
  const [wizChecklist, setWizChecklist] = useState<ChecklistItem[]>(emptyChecklist());
  const [wizUploading, setWizUploading] = useState("");
  const [wizBodyPhotos, setWizBodyPhotos] = useState<BodyPhotos>(emptyBodyPhotos());
  const [wizBodyUploading, setWizBodyUploading] = useState<BodySide | "">("");
  const [wizEmployeeId, setWizEmployeeId] = useState("");
  const [wizFuelPurchased, setWizFuelPurchased] = useState(false);
  const [wizFuelPurchaseAmount, setWizFuelPurchaseAmount] = useState("");
  const [wizFuelPurchasePhoto, setWizFuelPurchasePhoto] = useState("");
  const [wizFuelPurchaseUploading, setWizFuelPurchaseUploading] = useState(false);

  function resetWizardForm() {
    setWizPurpose("");
    setWizFuel(5);
    setWizKmEnd("");
    setWizTirePsi({});
    setWizChecklist(emptyChecklist());
    setWizUploading("");
    setWizBodyPhotos(emptyBodyPhotos());
    setWizBodyUploading("");
    setWizEmployeeId("");
    setWizFuelPurchased(false);
    setWizFuelPurchaseAmount("");
    setWizFuelPurchasePhoto("");
    setWizFuelPurchaseUploading(false);
  }
  function openStartWizard(vehicle: VehicleRow) {
    resetWizardForm();
    setWizFuel(vehicle.current_fuel_level ?? 5);
    setMessage("");
    setWizard({ mode: "start", vehicle });
  }
  function openEndWizard() {
    if (!workspace.my_active_usage) return;
    const vehicle = workspace.vehicles.find(v => v.id === workspace.my_active_usage!.vehicle_id);
    if (!vehicle) return;
    resetWizardForm();
    setWizFuel(workspace.my_active_usage.fuel_start);
    const startChecklist = workspace.my_active_usage.checklist_start;
    if (Array.isArray(startChecklist) && startChecklist.length) {
      setWizChecklist(startChecklist.map(it => ({
        key: it.key,
        label: it.label,
        status: it.status,
        note: it.note || "",
        photos: [...(it.photos || [])],
      })));
    }
    setMessage("");
    setWizard({ mode: "end", vehicle, usage: workspace.my_active_usage });
  }
  function closeWizard() {
    const hasNotes = wizChecklist.some(x => x.status === "catatan" && (x.note.trim() || (x.photos || []).length));
    if ((wizPurpose.trim() || hasNotes || wizKmEnd || wizFuelPurchased) && !window.confirm("Batalkan pengisian formulir ini? Data yang sudah diisi akan hilang.")) return;
    setWizard(null);
  }

  async function addPhoto(itemKey: string, file: File) {
    if (!wizard) return;
    setWizUploading(itemKey);
    const stage = wizard.mode === "end" ? "kembali" : "pakai";
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `${wizard.vehicle.id}/${stage}/${Date.now()}_${safeName}`;
    const { error } = await supabase.storage.from("office-vehicle-photos").upload(path, file, { upsert: true });
    setWizUploading("");
    if (error) { setMessage(err(error)); return; }
    setWizChecklist(prev => prev.map(it => it.key === itemKey ? { ...it, photos: [...(it.photos || []), path] } : it));
  }
  function removePhoto(itemKey: string, path: string) {
    setWizChecklist(prev => prev.map(it => it.key === itemKey ? { ...it, photos: (it.photos || []).filter(p => p !== path) } : it));
  }

  async function addBodyPhoto(side: BodySide, file: File) {
    if (!wizard) return;
    setWizBodyUploading(side);
    const stage = wizard.mode === "end" ? "kembali" : "pakai";
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `${wizard.vehicle.id}/body/${stage}/${side}/${Date.now()}_${safeName}`;
    const { error } = await supabase.storage.from("office-vehicle-photos").upload(path, file, { upsert: true });
    setWizBodyUploading("");
    if (error) { setMessage(err(error)); return; }
    setWizBodyPhotos(prev => ({ ...prev, [side]: { photo: path, condition: prev[side]?.condition || "baik", note: prev[side]?.note || "" } }));
  }
  function removeBodyPhoto(side: BodySide) {
    setWizBodyPhotos(prev => { const next = { ...prev }; delete next[side]; return next; });
  }
  function setBodyCondition(side: BodySide, condition: BodyCondition) {
    setWizBodyPhotos(prev => prev[side] ? { ...prev, [side]: { ...prev[side]!, condition, note: condition === "baik" ? "" : prev[side]!.note } } : prev);
  }
  function setBodyNote(side: BodySide, note: string) {
    setWizBodyPhotos(prev => prev[side] ? { ...prev, [side]: { ...prev[side]!, note } } : prev);
  }

  async function addFuelPurchasePhoto(file: File) {
    if (!wizard) return;
    setWizFuelPurchaseUploading(true);
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `${wizard.vehicle.id}/bbm/${Date.now()}_${safeName}`;
    const { error } = await supabase.storage.from("office-vehicle-photos").upload(path, file, { upsert: true });
    setWizFuelPurchaseUploading(false);
    if (error) { setMessage(err(error)); return; }
    setWizFuelPurchasePhoto(path);
  }
  function removeFuelPurchasePhoto() {
    setWizFuelPurchasePhoto("");
  }
  async function viewPhoto(path: string) {
    const { data, error } = await supabase.storage.from("office-vehicle-photos").createSignedUrl(path, 300);
    if (error || !data?.signedUrl) { setMessage(err(error) || "Gagal membuka foto."); return; }
    window.open(data.signedUrl, "_blank");
  }

  function validateWizard(): string {
    if (!wizard) return "";
    if (wizard.mode === "start" && !wizPurpose.trim()) return "Keperluan wajib diisi.";
    if (wizard.mode === "end") {
      const kmEndNum = Number(wizKmEnd);
      if (!wizKmEnd || Number.isNaN(kmEndNum)) return "KM akhir wajib diisi.";
      if (wizard.usage && kmEndNum < wizard.usage.km_start) return `KM akhir tidak boleh lebih kecil dari KM awal (${wizard.usage.km_start.toLocaleString("id-ID")}).`;
      if (wizFuelPurchased && !wizFuelPurchasePhoto) return "Unggah bukti pembelian BBM.";
    }
    for (const pos of TIRE_POSITIONS) {
      const raw = wizTirePsi[pos.key];
      if (!raw || Number.isNaN(Number(raw)) || Number(raw) <= 0) return `Tekanan ban ${pos.label} wajib diisi.`;
    }
    for (const item of wizChecklist) {
      if (item.status === "catatan" && !item.note.trim()) return `Catatan untuk "${item.label}" wajib diisi.`;
    }
    for (const side of BODY_SIDES) {
      const item = wizBodyPhotos[side.key];
      if (!item?.photo) return `Foto body sisi "${side.label}" wajib diunggah.`;
      if (item.condition === "temuan" && !item.note.trim()) return `Catatan temuan untuk sisi "${side.label}" wajib diisi.`;
    }
    return "";
  }

  async function submitWizard() {
    if (!wizard) return;
    const v = validateWizard();
    if (v) { setMessage(v); return; }
    const tirePayload: TirePsi = {};
    TIRE_POSITIONS.forEach(pos => { tirePayload[pos.key] = Number(wizTirePsi[pos.key]); });
    setBusy(true);
    if (wizard.mode === "start") {
      const { error } = await supabase.rpc("start_office_vehicle_usage", {
        p_vehicle_id: wizard.vehicle.id,
        p_purpose: wizPurpose.trim(),
        p_fuel_start: wizFuel,
        p_tire_psi: tirePayload,
        p_checklist: wizChecklist,
        p_employee_id: isAdmin && wizEmployeeId ? wizEmployeeId : null,
        p_body_photos: wizBodyPhotos,
      });
      setBusy(false);
      if (error) { setMessage(err(error)); return; }
      setWizard(null);
      setMessage("Pemakaian mobil berhasil dicatat. Jangan lupa kembalikan setelah selesai.");
      await load();
    } else {
      const { error } = await supabase.rpc("end_office_vehicle_usage", {
        p_usage_id: wizard.usage!.id,
        p_km_end: Number(wizKmEnd),
        p_fuel_end: wizFuel,
        p_tire_psi: tirePayload,
        p_checklist: wizChecklist,
        p_fuel_purchased: wizFuelPurchased,
        p_fuel_purchase_amount: wizFuelPurchased && wizFuelPurchaseAmount ? Number(wizFuelPurchaseAmount) : null,
        p_fuel_purchase_photo: wizFuelPurchased ? wizFuelPurchasePhoto : null,
        p_body_photos: wizBodyPhotos,
      });
      setBusy(false);
      if (error) { setMessage(err(error)); return; }
      setWizard(null);
      setMessage("Mobil berhasil dikembalikan. Terima kasih.");
      await load();
    }
  }

  // ===== Data Mobil (admin) =====
  const [vehicleModalOpen, setVehicleModalOpen] = useState(false);
  const [editingVehicleId, setEditingVehicleId] = useState<string | null>(null);
  const [vehicleDraft, setVehicleDraft] = useState<VehicleDraft>(EMPTY_VEHICLE_DRAFT);
  const [stnkPhotoUploading, setStnkPhotoUploading] = useState(false);

  async function uploadStnkPhoto(file: File) {
    setStnkPhotoUploading(true);
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `stnk/${editingVehicleId || "baru-" + Date.now()}/${Date.now()}_${safeName}`;
    const { error } = await supabase.storage.from("office-vehicle-photos").upload(path, file, { upsert: true });
    setStnkPhotoUploading(false);
    if (error) { setMessage(err(error)); return; }
    setVehicleDraft(d => ({ ...d, stnk_photo: path }));
  }

  function openAddVehicle() {
    setEditingVehicleId(null);
    setVehicleDraft(EMPTY_VEHICLE_DRAFT);
    setMessage("");
    setVehicleModalOpen(true);
  }
  async function openEditVehicle(v: VehicleRow) {
    setEditingVehicleId(v.id);
    setVehicleDraft({
      plate_number: v.plate_number,
      brand_model: v.brand_model || "",
      vehicle_year: v.vehicle_year ? String(v.vehicle_year) : "",
      color: v.color || "",
      status: v.status,
      current_km: String(v.current_km),
      current_fuel_level: String(v.current_fuel_level),
      notes: "",
      stnk_number: v.stnk_number || "",
      stnk_expiry: v.stnk_expiry || "",
      stnk_photo: v.stnk_photo || "",
    });
    setMessage("");
    setVehicleModalOpen(true);
    const { data } = await supabase.from("office_vehicles").select("notes").eq("id", v.id).maybeSingle();
    if (data) setVehicleDraft(d => ({ ...d, notes: (data as { notes: string | null }).notes || "" }));
  }
  async function saveVehicle() {
    if (!vehicleDraft.plate_number.trim()) { setMessage("Plat nomor wajib diisi."); return; }
    setBusy(true);
    const { error } = await supabase.rpc("save_office_vehicle", {
      p_id: editingVehicleId,
      p_plate_number: vehicleDraft.plate_number.trim().toUpperCase(),
      p_brand_model: vehicleDraft.brand_model.trim() || null,
      p_vehicle_year: vehicleDraft.vehicle_year ? Number(vehicleDraft.vehicle_year) : null,
      p_color: vehicleDraft.color.trim() || null,
      p_status: vehicleDraft.status,
      p_current_km: vehicleDraft.current_km ? Number(vehicleDraft.current_km) : 0,
      p_current_fuel_level: vehicleDraft.current_fuel_level ? Number(vehicleDraft.current_fuel_level) : 5,
      p_notes: vehicleDraft.notes.trim() || null,
      p_stnk_number: vehicleDraft.stnk_number.trim() || null,
      p_stnk_expiry: vehicleDraft.stnk_expiry || null,
      p_stnk_photo: vehicleDraft.stnk_photo || null,
    });
    setBusy(false);
    if (error) { setMessage(err(error)); return; }
    setVehicleModalOpen(false);
    setMessage(editingVehicleId ? "Data mobil berhasil diperbarui." : "Mobil baru berhasil ditambahkan.");
    await load();
  }

  // ===== Jadwal ganti oli =====
  const [oilModalVehicle, setOilModalVehicle] = useState<VehicleRow | null>(null);
  const [oilDraft, setOilDraft] = useState({ changed_at: "", km_at_change: "", note: "" });
  const [oilHistory, setOilHistory] = useState<OilChangeRow[]>([]);
  const [oilHistoryLoading, setOilHistoryLoading] = useState(false);
  const [oilEditingId, setOilEditingId] = useState<string | null>(null);

  async function reloadOilHistory(vehicleId: string) {
    setOilHistoryLoading(true);
    const { data } = await supabase
      .from("office_vehicle_oil_changes")
      .select("id, changed_at, km_at_change, note")
      .eq("vehicle_id", vehicleId)
      .order("created_at", { ascending: false })
      .limit(5);
    setOilHistory((data || []) as OilChangeRow[]);
    setOilHistoryLoading(false);
  }

  async function openOilModal(v: VehicleRow) {
    setOilModalVehicle(v);
    setOilEditingId(null);
    setOilDraft({ changed_at: new Date().toISOString().slice(0, 10), km_at_change: String(v.current_km ?? ""), note: "" });
    setMessage("");
    setOilHistory([]);
    await reloadOilHistory(v.id);
  }

  function startEditOilChange(h: OilChangeRow) {
    setOilEditingId(h.id);
    setOilDraft({ changed_at: h.changed_at, km_at_change: String(h.km_at_change), note: h.note ?? "" });
    setMessage("");
  }

  function cancelEditOilChange() {
    setOilEditingId(null);
    setOilDraft({ changed_at: new Date().toISOString().slice(0, 10), km_at_change: String(oilModalVehicle?.current_km ?? ""), note: "" });
  }

  async function saveOilChange() {
    if (!oilModalVehicle) return;
    if (!oilDraft.changed_at) { setMessage("Tanggal ganti oli wajib diisi."); return; }
    if (!oilDraft.km_at_change || Number(oilDraft.km_at_change) < 0) { setMessage("KM saat ganti oli wajib diisi."); return; }
    setBusy(true);
    const { error } = oilEditingId
      ? await supabase.rpc("update_office_vehicle_oil_change", {
          p_change_id: oilEditingId,
          p_changed_at: oilDraft.changed_at,
          p_km_at_change: Number(oilDraft.km_at_change),
          p_note: oilDraft.note.trim() || null,
        })
      : await supabase.rpc("record_office_vehicle_oil_change", {
          p_vehicle_id: oilModalVehicle.id,
          p_changed_at: oilDraft.changed_at,
          p_km_at_change: Number(oilDraft.km_at_change),
          p_note: oilDraft.note.trim() || null,
        });
    setBusy(false);
    if (error) { setMessage(err(error)); return; }
    setOilModalVehicle(null);
    setOilEditingId(null);
    setMessage(oilEditingId ? "Catatan ganti oli berhasil diperbarui. Jadwal berikutnya dihitung ulang otomatis." : "Catatan ganti oli berhasil disimpan. Jadwal berikutnya dihitung ulang otomatis.");
    await load();
  }

  // ===== Riwayat & Rekap =====
  const now = new Date();
  const [histOnlyMine, setHistOnlyMine] = useState(true);
  const [histYear, setHistYear] = useState<number>(now.getFullYear());
  const [histMonth, setHistMonth] = useState<number | "">(now.getMonth() + 1);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [historyMessage, setHistoryMessage] = useState("");
  const [detailUsage, setDetailUsage] = useState<UsageDetail | null>(null);
  const [recap, setRecap] = useState<RecapRow[]>([]);

  async function loadHistory() {
    const { data, error } = await supabase.rpc("get_office_vehicle_history", {
      p_only_mine: canViewAllHistory ? histOnlyMine : true,
      p_year: histYear || null,
      p_month: histMonth === "" ? null : histMonth,
    });
    if (error) setHistoryMessage(err(error));
    else { setHistory((data || []) as HistoryRow[]); setHistoryMessage(""); }
  }
  async function loadRecap() {
    if (!canViewAllHistory || histMonth === "") { setRecap([]); return; }
    const { data, error } = await supabase.rpc("get_office_vehicle_monthly_recap", { p_year: histYear, p_month: histMonth });
    if (!error) setRecap((data || []) as RecapRow[]);
  }
  useEffect(() => {
    if (tab !== "riwayat") return;
    void loadHistory();
    void loadRecap();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, histOnlyMine, histYear, histMonth]);

  async function openDetail(id: string) {
    setBusy(true);
    const { data, error } = await supabase.rpc("get_office_vehicle_usage_detail", { p_usage_id: id });
    setBusy(false);
    if (error) setMessage(err(error));
    else setDetailUsage(data as UsageDetail);
  }

  async function resolvePhotoUrls(paths: string[]): Promise<string[]> {
    const urls: string[] = [];
    for (const p of paths) {
      const { data } = await supabase.storage.from("office-vehicle-photos").createSignedUrl(p, 300);
      if (data?.signedUrl) urls.push(data.signedUrl);
    }
    return urls;
  }

  async function downloadUsagePdf(usage: UsageDetail) {
    setBusy(true);
    try {
      const mapItems = async (items: ChecklistItem[]): Promise<UsagePdfChecklistItem[]> => {
        const out: UsagePdfChecklistItem[] = [];
        for (const it of items) {
          const photoUrls = (it.photos || []).length ? await resolvePhotoUrls(it.photos) : [];
          out.push({ key: it.key, label: it.label, status: it.status, note: it.note, photoUrls });
        }
        return out;
      };
      const checklistStart = await mapItems(usage.checklist_start || []);
      const checklistEnd = await mapItems(usage.checklist_end || []);
      const mapBodyPhotos = async (photos: BodyPhotos | null): Promise<UsagePdfBodySide[]> => {
        const out: UsagePdfBodySide[] = [];
        for (const side of BODY_SIDES) {
          const item = photos?.[side.key];
          if (!item) continue;
          const urls = item.photo ? await resolvePhotoUrls([item.photo]) : [];
          out.push({ side: side.key, label: side.label, condition: item.condition, note: item.note, photoUrl: urls[0] || null });
        }
        return out;
      };
      const bodyPhotosStart = await mapBodyPhotos(usage.body_photos_start);
      const bodyPhotosEnd = await mapBodyPhotos(usage.body_photos_end);
      let fuelPurchasePhotoUrl: string | null = null;
      if (usage.fuel_purchased && usage.fuel_purchase_photo) {
        const urls = await resolvePhotoUrls([usage.fuel_purchase_photo]);
        fuelPurchasePhotoUrl = urls[0] || null;
      }
      const blob = await buildOfficeVehicleUsagePdf({
        plate_number: usage.vehicle.plate_number,
        brand_model: usage.vehicle.brand_model,
        color: usage.vehicle.color,
        employee_name: usage.employee_name,
        employee_no: usage.employee_no,
        purpose: usage.purpose,
        status: usage.status,
        started_at: usage.started_at,
        ended_at: usage.ended_at,
        km_start: usage.km_start,
        km_end: usage.km_end,
        fuel_start: usage.fuel_start,
        fuel_end: usage.fuel_end,
        tire_psi_start: usage.tire_psi_start || {},
        tire_psi_end: usage.tire_psi_end,
        checklist_start: checklistStart,
        checklist_end: checklistEnd,
        body_photos_start: bodyPhotosStart,
        body_photos_end: bodyPhotosEnd,
        fuel_purchased: usage.fuel_purchased,
        fuel_purchase_amount: usage.fuel_purchase_amount,
        fuel_purchase_photo_url: fuelPurchasePhotoUrl,
      });
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (e) {
      setMessage(err(e));
    } finally {
      setBusy(false);
    }
  }

  async function downloadRecapPdf() {
    if (histMonth === "") return;
    setBusy(true);
    try {
      const blob = await buildOfficeVehicleMonthlyRecapPdf(recap, `${MONTHS_ID[Number(histMonth) - 1]} ${histYear}`);
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (e) {
      setMessage(err(e));
    } finally {
      setBusy(false);
    }
  }

  const [batchBusy, setBatchBusy] = useState(false);
  async function downloadAllUsagesPdf() {
    if (histMonth === "") return;
    setBatchBusy(true);
    try {
      const { data, error } = await supabase.rpc("get_office_vehicle_usage_detail_batch", { p_year: histYear, p_month: histMonth });
      if (error) { setMessage(err(error)); return; }
      const usages = (data || []) as UsageDetail[];
      if (!usages.length) { setMessage("Belum ada pemakaian pada periode ini."); return; }
      const mapItems = async (items: ChecklistItem[]): Promise<UsagePdfChecklistItem[]> => {
        const out: UsagePdfChecklistItem[] = [];
        for (const it of items) {
          const photoUrls = (it.photos || []).length ? await resolvePhotoUrls(it.photos) : [];
          out.push({ key: it.key, label: it.label, status: it.status, note: it.note, photoUrls });
        }
        return out;
      };
      const mapBodyPhotos = async (photos: BodyPhotos | null): Promise<UsagePdfBodySide[]> => {
        const out: UsagePdfBodySide[] = [];
        for (const side of BODY_SIDES) {
          const item = photos?.[side.key];
          if (!item) continue;
          const urls = item.photo ? await resolvePhotoUrls([item.photo]) : [];
          out.push({ side: side.key, label: side.label, condition: item.condition, note: item.note, photoUrl: urls[0] || null });
        }
        return out;
      };
      const batchData: UsagePdfData[] = [];
      for (const usage of usages) {
        const checklistStart = await mapItems(usage.checklist_start || []);
        const checklistEnd = await mapItems(usage.checklist_end || []);
        const bodyPhotosStart = await mapBodyPhotos(usage.body_photos_start);
        const bodyPhotosEnd = await mapBodyPhotos(usage.body_photos_end);
        let fuelPurchasePhotoUrl: string | null = null;
        if (usage.fuel_purchased && usage.fuel_purchase_photo) {
          const urls = await resolvePhotoUrls([usage.fuel_purchase_photo]);
          fuelPurchasePhotoUrl = urls[0] || null;
        }
        batchData.push({
          plate_number: usage.vehicle.plate_number,
          brand_model: usage.vehicle.brand_model,
          color: usage.vehicle.color,
          employee_name: usage.employee_name,
          employee_no: usage.employee_no,
          purpose: usage.purpose,
          status: usage.status,
          started_at: usage.started_at,
          ended_at: usage.ended_at,
          km_start: usage.km_start,
          km_end: usage.km_end,
          fuel_start: usage.fuel_start,
          fuel_end: usage.fuel_end,
          tire_psi_start: usage.tire_psi_start || {},
          tire_psi_end: usage.tire_psi_end,
          checklist_start: checklistStart,
          checklist_end: checklistEnd,
          body_photos_start: bodyPhotosStart,
          body_photos_end: bodyPhotosEnd,
          fuel_purchased: usage.fuel_purchased,
          fuel_purchase_amount: usage.fuel_purchase_amount,
          fuel_purchase_photo_url: fuelPurchasePhotoUrl,
        });
      }
      const blob = await buildOfficeVehicleUsageBatchPdf(batchData, `${MONTHS_ID[Number(histMonth) - 1]} ${histYear}`);
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (e) {
      setMessage(err(e));
    } finally {
      setBatchBusy(false);
    }
  }

  const activeVehicleId = workspace.my_active_usage?.vehicle_id || null;
  const availableCount = useMemo(() => workspace.vehicles.filter(v => v.status === "aktif" && !v.is_in_use).length, [workspace.vehicles]);
  const inUseCount = useMemo(() => workspace.vehicles.filter(v => v.is_in_use).length, [workspace.vehicles]);
  const yearOptions = useMemo(() => { const y = now.getFullYear(); return [y, y - 1, y - 2]; }, []);

  return (
    <section className="fleet-module ovm-module">
      <div className="employee-titlebar">
        <div>
          <p className="eyebrow">INVENTARIS KANTOR</p>
          <h1>Pemakaian mobil kantor</h1>
          <p>Catat pemakaian, kondisi, dan riwayat mobil operasional kantor.</p>
        </div>
      </div>

      <div className="employee-summary">
        <article><span>Mobil aktif</span><strong>{workspace.vehicles.filter(v => v.status === "aktif").length}</strong><small>Total mobil siap pakai</small></article>
        <article><span>Tersedia</span><strong>{availableCount}</strong><small>Bisa dipakai sekarang</small></article>
        <article><span>Sedang dipakai</span><strong>{inUseCount}</strong><small>Belum dikembalikan</small></article>
        <article><span>Dalam servis</span><strong>{workspace.vehicles.filter(v => v.status === "servis").length}</strong><small>Tidak tersedia sementara</small></article>
      </div>

      {message && <div className="fleet-message"><span>{message}</span><button type="button" onClick={() => setMessage("")} aria-label="Tutup">×</button></div>}

      <nav className="icon-tabs" aria-label="Bagian Pemakaian Mobil">
        <button type="button" aria-label="Pakai Mobil" className={`icon-tab${tab === "pakai" ? " active" : ""}`} onClick={() => setTab("pakai")}>
          <span className="icon-tab-circle amber" aria-hidden="true">🚗</span>
          <span className="icon-tab-tooltip">Pakai Mobil</span>
        </button>
        {isAdmin && (
          <button type="button" aria-label="Data Mobil" className={`icon-tab${tab === "data" ? " active" : ""}`} onClick={() => setTab("data")}>
            <span className="icon-tab-circle navy" aria-hidden="true">🗂️</span>
            <span className="icon-tab-tooltip">Data Mobil · {workspace.vehicles.length}</span>
          </button>
        )}
        <button type="button" aria-label="Riwayat & Rekap" className={`icon-tab${tab === "riwayat" ? " active" : ""}`} onClick={() => setTab("riwayat")}>
          <span className="icon-tab-circle green" aria-hidden="true">📖</span>
          <span className="icon-tab-tooltip">Riwayat &amp; Rekap</span>
        </button>
      </nav>

      {tab === "pakai" && (
        <div>
          {workspace.my_active_usage && (
            <div className="ovm-active-banner">
              <div>
                <b>Anda sedang memakai {workspace.my_active_usage.plate_number}</b>
                <span>{workspace.my_active_usage.brand_model || "-"} · keperluan: {workspace.my_active_usage.purpose}</span>
                <small>Sejak {fmtDateTime(workspace.my_active_usage.started_at)}</small>
              </div>
              <button type="button" className="primary-action" onClick={openEndWizard}>Kembalikan mobil</button>
            </div>
          )}
          <div className="ovm-vehicle-grid">
            {workspace.vehicles.map(v => {
              const isMine = v.id === activeVehicleId;
              const blocked = !!activeVehicleId && !isMine;
              return (
                <article className="ovm-vehicle-card" key={v.id}>
                  <div className="ovm-vehicle-card-head">
                    <b>{v.plate_number}</b>
                    <span className={`ovm-vehicle-badge ${isMine ? "mine" : v.is_in_use ? "inuse" : v.status}`}>
                      {isMine ? "Anda pakai" : v.is_in_use ? "Dipakai" : STATUS_LABEL[v.status]}
                    </span>
                  </div>
                  <p className="ovm-vehicle-model">{v.brand_model || "-"}{v.color ? ` · ${v.color}` : ""}{v.vehicle_year ? ` · ${v.vehicle_year}` : ""}</p>
                  <div className="ovm-vehicle-meta">
                    <span>{fmtKm(v.current_km)}</span>
                    <FuelBar value={v.current_fuel_level} />
                  </div>
                  {(() => { const s = stnkStatus(v.stnk_expiry); return s ? <span className={`ovm-stnk-badge ${s.cls}`}>{s.label}</span> : null; })()}
                  {(() => { const o = oilBadge(v.oil); return o && o.cls !== "missing" ? <span className={`ovm-stnk-badge ${o.cls}`}>{o.label}</span> : null; })()}
                  {v.is_in_use && !isMine && (
                    <p className="ovm-vehicle-inuse-note">Dipakai oleh <b>{v.active_usage_by}</b> sejak {fmtDateTime(v.active_usage_started_at)}<br />Keperluan: {v.active_usage_purpose}</p>
                  )}
                  {isMine ? (
                    <button type="button" className="primary-action" onClick={openEndWizard}>Kembalikan mobil</button>
                  ) : (
                    <button
                      type="button"
                      className="secondary-action"
                      disabled={v.status !== "aktif" || v.is_in_use || blocked}
                      title={blocked ? "Kembalikan mobil yang sedang Anda pakai terlebih dahulu." : v.status !== "aktif" ? STATUS_LABEL[v.status] : v.is_in_use ? "Sedang dipakai karyawan lain" : ""}
                      onClick={() => openStartWizard(v)}
                    >
                      Pakai mobil
                    </button>
                  )}
                </article>
              );
            })}
            {!workspace.vehicles.length && <div className="ess-empty">Belum ada data mobil kantor. Hubungi HCGA untuk menambahkan.</div>}
          </div>
        </div>
      )}

      {tab === "data" && isAdmin && (
        <section className="fleet-panel">
          <div className="fleet-panel-toolbar">
            <span>{workspace.vehicles.length} mobil terdaftar</span>
            <button type="button" className="primary-action" onClick={openAddVehicle}>+ Tambah mobil</button>
          </div>
          <div className="ovm-vehicle-table-wrap">
            <table className="ovm-vehicle-table">
              <thead><tr><th>Plat</th><th>Model</th><th>Tahun</th><th>Warna</th><th>Status</th><th>KM saat ini</th><th>BBM</th><th>STNK</th><th>Oli</th><th>Ganti Oli Terakhir</th><th>Estimasi Berikutnya</th><th></th></tr></thead>
              <tbody>
                {workspace.vehicles.map(v => {
                  const s = stnkStatus(v.stnk_expiry);
                  const o = oilBadge(v.oil);
                  return (
                  <tr key={v.id}>
                    <td><b>{v.plate_number}</b></td>
                    <td>{v.brand_model || "-"}</td>
                    <td>{v.vehicle_year || "-"}</td>
                    <td>{v.color || "-"}</td>
                    <td><span className={`ovm-vehicle-badge ${v.status}`}>{STATUS_LABEL[v.status]}</span></td>
                    <td>{fmtKm(v.current_km)}</td>
                    <td>{v.current_fuel_level}/5</td>
                    <td>{s ? <span className={`ovm-stnk-badge ${s.cls}`}>{s.label}</span> : <span className="ovm-stnk-badge missing">Belum diisi</span>}</td>
                    <td>{o ? <span className={`ovm-stnk-badge ${o.cls}`}>{o.label}</span> : "-"}</td>
                    <td>{v.oil_change_baseline_date ? fmtDateID(v.oil_change_baseline_date) : "-"}</td>
                    <td>
                      {v.oil?.date_due ? (
                        <span className="ovm-oil-next">
                          <b>{fmtDateID(v.oil.date_due)}</b>
                          <small>atau {fmtKm(v.oil.km_due)}, mana lebih dulu</small>
                        </span>
                      ) : "-"}
                    </td>
                    <td className="ovm-table-actions">
                      <button type="button" className="secondary-action" onClick={() => void openEditVehicle(v)}>Edit</button>
                      <button type="button" className="secondary-action" onClick={() => void openOilModal(v)}>Catat Oli</button>
                    </td>
                  </tr>
                  );
                })}
                {!workspace.vehicles.length && <tr><td colSpan={12} className="ess-empty">Belum ada data mobil.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "riwayat" && (
        <section className="fleet-panel">
          <div className="fleet-panel-toolbar ovm-history-filters">
            {canViewAllHistory && (
              <div className="ovm-history-scope">
                <button type="button" className={histOnlyMine ? "active" : ""} onClick={() => setHistOnlyMine(true)}>Riwayat saya</button>
                <button type="button" className={!histOnlyMine ? "active" : ""} onClick={() => setHistOnlyMine(false)}>Semua karyawan</button>
              </div>
            )}
            <select value={histYear} onChange={e => setHistYear(Number(e.target.value))}>
              {yearOptions.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
            <select value={histMonth} onChange={e => setHistMonth(e.target.value === "" ? "" : Number(e.target.value))}>
              <option value="">Semua bulan</option>
              {MONTHS_ID.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </select>
          </div>
          {historyMessage && <div className="fleet-message"><span>{historyMessage}</span><button type="button" onClick={() => setHistoryMessage("")} aria-label="Tutup">×</button></div>}
          <div className="ovm-history-table-wrap">
            <table className="ovm-history-table">
              <thead><tr>{(!histOnlyMine && canViewAllHistory) && <th>Karyawan</th>}<th>Mobil</th><th>Keperluan</th><th>Mulai</th><th>Selesai</th><th>KM terpakai</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {history.map(row => (
                  <tr key={row.id}>
                    {(!histOnlyMine && canViewAllHistory) && <td>{row.employee_name}</td>}
                    <td><b>{row.plate_number}</b><br /><small>{row.brand_model}</small></td>
                    <td>{row.purpose}</td>
                    <td>{fmtDateTime(row.started_at)}</td>
                    <td>{row.ended_at ? fmtDateTime(row.ended_at) : "-"}</td>
                    <td>{row.km_used != null ? `${row.km_used.toLocaleString("id-ID")} km` : "-"}</td>
                    <td><span className={`ovm-vehicle-badge ${row.status === "dipakai" ? "inuse" : "aktif"}`}>{row.status === "dipakai" ? "Sedang dipakai" : "Selesai"}</span></td>
                    <td className="ovm-history-action-cell">
                      <button type="button" className="ovm-row-icon-btn" aria-label="Lihat detail" onClick={() => void openDetail(row.id)}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></svg>
                      </button>
                    </td>
                  </tr>
                ))}
                {!history.length && <tr><td colSpan={8} className="ess-empty">Belum ada riwayat pada periode ini.</td></tr>}
              </tbody>
            </table>
          </div>

          {canViewAllHistory && histMonth !== "" && (
            <div className="ovm-recap">
              <div className="ovm-recap-head">
                <h3>Rekap pemakaian {MONTHS_ID[Number(histMonth) - 1]} {histYear}</h3>
                <div className="ovm-recap-head-actions">
                  <button type="button" className="secondary-action" disabled={busy || !recap.length} onClick={() => void downloadRecapPdf()}>{busy ? "Menyiapkan…" : "Unduh PDF rekap"}</button>
                  <button type="button" className="secondary-action" disabled={batchBusy} onClick={() => void downloadAllUsagesPdf()}>{batchBusy ? "Menyiapkan…" : "Unduh PDF detail semua pemakaian"}</button>
                </div>
              </div>
              <div className="ovm-recap-table-wrap">
                <table className="ovm-recap-table">
                  <thead><tr><th>Mobil</th><th>Total pemakaian</th><th>Total KM</th><th>Pemakai</th></tr></thead>
                  <tbody>
                    {recap.map(r => (
                      <tr key={r.plate_number}>
                        <td><b>{r.plate_number}</b><br /><small>{r.brand_model}</small></td>
                        <td>{r.total_pemakaian}×</td>
                        <td>{r.total_km.toLocaleString("id-ID")} km</td>
                        <td>{r.pemakai.length ? r.pemakai.join(", ") : "-"}</td>
                      </tr>
                    ))}
                    {!recap.length && <tr><td colSpan={4} className="ess-empty">Belum ada pemakaian pada bulan ini.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {wizard && (
        <div className="modal-backdrop ovm-wizard-backdrop">
          <div className="ovm-wizard">
            <header>
              <div>
                <p>{wizard.mode === "start" ? "PAKAI MOBIL" : "KEMBALIKAN MOBIL"}</p>
                <h2>{wizard.vehicle.plate_number}</h2>
                <span>{wizard.vehicle.brand_model || "-"}</span>
              </div>
              <button type="button" aria-label="Tutup" onClick={closeWizard}>×</button>
            </header>
            <main>
              {wizard.mode === "start" ? (
                <>
                  <section className="ovm-wizard-section">
                    {isAdmin && (
                      <label>Karyawan (khusus admin)
                        <select value={wizEmployeeId} onChange={e => setWizEmployeeId(e.target.value)}>
                          <option value="">Saya sendiri (akun ini)</option>
                          {employeeOptions.map(o => (
                            <option key={o.id} value={o.id}>{o.full_name}{o.employee_no ? ` (${o.employee_no})` : ""}</option>
                          ))}
                        </select>
                        <small>Pilih nama karyawan jika mencatatkan pemakaian mobil untuk orang lain (mis. akun admin HCGA tanpa data karyawan pribadi).</small>
                      </label>
                    )}
                    <label>Keperluan*
                      <input value={wizPurpose} onChange={e => setWizPurpose(e.target.value)} placeholder="Contoh: Antar dokumen ke klien" />
                    </label>
                    <div className="ovm-wizard-km"><span>KM awal</span><b>{fmtKm(wizard.vehicle.current_km)}</b><small>Otomatis dari data terakhir mobil ini</small></div>
                  </section>
                  <section className="ovm-wizard-section">
                    <h3>Bahan bakar saat ini</h3>
                    <FuelBar value={wizFuel} onChange={setWizFuel} />
                  </section>
                  <section className="ovm-wizard-section">
                    <h3>Foto kondisi body <span className="ovm-required-badge">Wajib</span></h3>
                    <p className="ovm-wizard-hint">Foto 4 sisi mobil sebelum jalan. Tandai kondisi tiap sisi.</p>
                    <BodyPhotoGrid
                      value={wizBodyPhotos}
                      onAddPhoto={addBodyPhoto}
                      onRemovePhoto={removeBodyPhoto}
                      onCondition={setBodyCondition}
                      onNote={setBodyNote}
                      onViewPhoto={viewPhoto}
                      uploadingSide={wizBodyUploading}
                    />
                  </section>
                  <section className="ovm-wizard-section">
                    <h3>Tekanan angin ban</h3>
                    <TirePsiGrid value={wizTirePsi} onChange={(k, val) => setWizTirePsi(prev => ({ ...prev, [k]: val }))} />
                  </section>
                  <section className="ovm-wizard-section">
                    <h3>Cek kondisi sebelum jalan</h3>
                    <ChecklistSection
                      items={wizChecklist}
                      onChange={(k, patch) => setWizChecklist(prev => prev.map(it => it.key === k ? { ...it, ...patch } : it))}
                      onAddPhoto={addPhoto}
                      onRemovePhoto={removePhoto}
                      onViewPhoto={viewPhoto}
                      uploadingKey={wizUploading}
                    />
                  </section>
                </>
              ) : (
                <>
                  <section className="ovm-wizard-section">
                    <div className="ovm-wizard-summary">
                      <p><span>Keperluan awal</span><b>{wizard.usage?.purpose}</b></p>
                      <p><span>Mulai</span><b>{fmtDateTime(wizard.usage?.started_at)}</b></p>
                      <p><span>KM awal</span><b>{fmtKm(wizard.usage?.km_start)}</b></p>
                    </div>
                    <label>KM akhir*
                      <input type="number" inputMode="numeric" value={wizKmEnd} onChange={e => setWizKmEnd(e.target.value)} placeholder={String(wizard.usage?.km_start ?? "")} />
                    </label>
                  </section>
                  <section className="ovm-wizard-section">
                    <h3>Sisa bahan bakar</h3>
                    <FuelBar value={wizFuel} onChange={setWizFuel} />
                  </section>
                  <section className="ovm-wizard-section">
                    <h3>Foto kondisi body <span className="ovm-required-badge">Wajib</span></h3>
                    <p className="ovm-wizard-hint">Foto 4 sisi mobil setelah dipakai. Tandai kondisi tiap sisi.</p>
                    <BodyPhotoGrid
                      value={wizBodyPhotos}
                      onAddPhoto={addBodyPhoto}
                      onRemovePhoto={removeBodyPhoto}
                      onCondition={setBodyCondition}
                      onNote={setBodyNote}
                      onViewPhoto={viewPhoto}
                      uploadingSide={wizBodyUploading}
                    />
                  </section>
                  <section className="ovm-wizard-section">
                    <h3>Pembelian BBM</h3>
                    <label>Apakah ada pembelian bahan bakar selama pemakaian?
                      <div className="ovm-checklist-toggle">
                        <button type="button" className={!wizFuelPurchased ? "active-baik" : ""} onClick={() => { setWizFuelPurchased(false); setWizFuelPurchaseAmount(""); setWizFuelPurchasePhoto(""); }}>Tidak</button>
                        <button type="button" className={wizFuelPurchased ? "active-catatan" : ""} onClick={() => setWizFuelPurchased(true)}>Ya</button>
                      </div>
                    </label>
                    {wizFuelPurchased && (
                      <>
                        <label>Nominal pembelian (opsional)
                          <input type="number" inputMode="numeric" value={wizFuelPurchaseAmount} onChange={e => setWizFuelPurchaseAmount(e.target.value)} placeholder="Contoh: 150000" />
                        </label>
                        <div className="ovm-photo-row">
                          {wizFuelPurchasePhoto ? (
                            <span className="ovm-photo-chip">
                              <button type="button" onClick={() => void viewPhoto(wizFuelPurchasePhoto)}>📷 Lihat bukti</button>
                              <button type="button" className="ovm-photo-remove" aria-label="Hapus bukti" onClick={removeFuelPurchasePhoto}>×</button>
                            </span>
                          ) : (
                            <label className="ovm-photo-add">
                              {wizFuelPurchaseUploading ? "Mengunggah…" : "+ Unggah bukti pembelian*"}
                              <input
                                type="file"
                                accept="image/*"
                                capture="environment"
                                hidden
                                disabled={wizFuelPurchaseUploading}
                                onChange={e => {
                                  const file = e.target.files?.[0];
                                  if (file) void addFuelPurchasePhoto(file);
                                  e.target.value = "";
                                }}
                              />
                            </label>
                          )}
                        </div>
                      </>
                    )}
                  </section>
                  <section className="ovm-wizard-section">
                    <h3>Tekanan angin ban</h3>
                    <TirePsiGrid value={wizTirePsi} onChange={(k, val) => setWizTirePsi(prev => ({ ...prev, [k]: val }))} />
                  </section>
                  <section className="ovm-wizard-section">
                    <h3>Cek kondisi setelah dipakai</h3>
                    <ChecklistSection
                      items={wizChecklist}
                      onChange={(k, patch) => setWizChecklist(prev => prev.map(it => it.key === k ? { ...it, ...patch } : it))}
                      onAddPhoto={addPhoto}
                      onRemovePhoto={removePhoto}
                      onViewPhoto={viewPhoto}
                      uploadingKey={wizUploading}
                    />
                  </section>
                </>
              )}
            </main>
            <footer>
              <button type="button" onClick={closeWizard}>Batal</button>
              <button type="button" className="primary-action" disabled={busy} onClick={() => void submitWizard()}>
                {busy ? "Menyimpan…" : wizard.mode === "start" ? "Pakai mobil" : "Kembalikan mobil"}
              </button>
            </footer>
          </div>
        </div>
      )}

      {vehicleModalOpen && (
        <div className="modal-backdrop">
          <div className="ovm-vehicle-modal">
            <header>
              <div><p>DATA MOBIL</p><h2>{editingVehicleId ? "Edit mobil" : "Tambah mobil baru"}</h2></div>
              <button type="button" aria-label="Tutup" onClick={() => setVehicleModalOpen(false)}>×</button>
            </header>
            <main>
              <label>Plat nomor*<input value={vehicleDraft.plate_number} onChange={e => setVehicleDraft({ ...vehicleDraft, plate_number: e.target.value })} placeholder="B 1234 XYZ" /></label>
              <label>Merek &amp; model<input value={vehicleDraft.brand_model} onChange={e => setVehicleDraft({ ...vehicleDraft, brand_model: e.target.value })} placeholder="Toyota Avanza" /></label>
              <div className="form-grid">
                <label>Tahun<input value={vehicleDraft.vehicle_year} onChange={e => setVehicleDraft({ ...vehicleDraft, vehicle_year: e.target.value })} placeholder="2022" /></label>
                <label>Warna<input value={vehicleDraft.color} onChange={e => setVehicleDraft({ ...vehicleDraft, color: e.target.value })} placeholder="Putih" /></label>
              </div>
              <div className="form-grid">
                <label>Status
                  <select value={vehicleDraft.status} onChange={e => setVehicleDraft({ ...vehicleDraft, status: e.target.value as VehicleStatus })}>
                    <option value="aktif">Aktif</option>
                    <option value="servis">Dalam servis</option>
                    <option value="nonaktif">Nonaktif</option>
                  </select>
                </label>
                <label>KM saat ini<input type="number" value={vehicleDraft.current_km} onChange={e => setVehicleDraft({ ...vehicleDraft, current_km: e.target.value })} /></label>
              </div>
              <label>Bahan bakar saat ini
                <select value={vehicleDraft.current_fuel_level} onChange={e => setVehicleDraft({ ...vehicleDraft, current_fuel_level: e.target.value })}>
                  {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}/5</option>)}
                </select>
              </label>
              <label>Catatan<textarea value={vehicleDraft.notes} onChange={e => setVehicleDraft({ ...vehicleDraft, notes: e.target.value })} placeholder="Catatan tambahan (opsional)" /></label>
              <div className="ovm-stnk-section">
                <h3>Dokumen STNK</h3>
                <div className="form-grid">
                  <label>Nomor STNK<input value={vehicleDraft.stnk_number} onChange={e => setVehicleDraft({ ...vehicleDraft, stnk_number: e.target.value })} placeholder="Contoh: 12345678" /></label>
                  <label>Masa berlaku (tanggal pajak/STNK)<input type="date" value={vehicleDraft.stnk_expiry} onChange={e => setVehicleDraft({ ...vehicleDraft, stnk_expiry: e.target.value })} /></label>
                </div>
                <div className="ovm-photo-row">
                  {vehicleDraft.stnk_photo ? (
                    <span className="ovm-photo-chip">
                      <button type="button" onClick={() => void viewPhoto(vehicleDraft.stnk_photo)}>📄 Lihat foto/scan STNK</button>
                      <button type="button" className="ovm-photo-remove" aria-label="Hapus foto STNK" onClick={() => setVehicleDraft({ ...vehicleDraft, stnk_photo: "" })}>×</button>
                    </span>
                  ) : (
                    <label className="ovm-photo-add">
                      {stnkPhotoUploading ? "Mengunggah…" : "+ Unggah foto/scan STNK"}
                      <input
                        type="file"
                        accept="image/*"
                        hidden
                        disabled={stnkPhotoUploading}
                        onChange={e => {
                          const file = e.target.files?.[0];
                          if (file) void uploadStnkPhoto(file);
                          e.target.value = "";
                        }}
                      />
                    </label>
                  )}
                </div>
              </div>
            </main>
            <footer>
              <button type="button" onClick={() => setVehicleModalOpen(false)}>Batal</button>
              <button type="button" className="primary-action" disabled={busy} onClick={() => void saveVehicle()}>{busy ? "Menyimpan…" : "Simpan"}</button>
            </footer>
          </div>
        </div>
      )}

      {oilModalVehicle && (
        <div className="modal-backdrop">
          <div className="ovm-vehicle-modal">
            <header>
              <div><p>JADWAL GANTI OLI</p><h2>{oilModalVehicle.plate_number}</h2></div>
              <button type="button" aria-label="Tutup" onClick={() => setOilModalVehicle(null)}>×</button>
            </header>
            <main>
              <p className="ovm-oil-current">
                Jadwal saat ini: {(() => {
                  const o = oilBadge(oilModalVehicle.oil);
                  return o ? <span className={`ovm-stnk-badge ${o.cls}`}>{o.label}</span> : null;
                })()}
                {oilModalVehicle.oil?.date_due && (
                  <small> · jatuh tempo {fmtDateID(oilModalVehicle.oil.date_due)} atau {fmtKm(oilModalVehicle.oil.km_due)}</small>
                )}
              </p>
              <p className="ovm-oil-hint">
                {oilEditingId
                  ? "Mengoreksi catatan yang sudah ada. Jadwal berikutnya (3 bulan / 5.000 km, mana lebih dulu) otomatis dihitung ulang dari tanggal & KM yang diperbarui."
                  : "Catat setiap kali oli benar-benar diganti. Jadwal berikutnya (3 bulan / 5.000 km, mana lebih dulu) otomatis dihitung ulang dari tanggal & KM yang dicatat di sini."}
              </p>
              <div className="form-grid">
                <label>Tanggal ganti oli<input type="date" value={oilDraft.changed_at} onChange={e => setOilDraft({ ...oilDraft, changed_at: e.target.value })} /></label>
                <label>KM saat ganti oli<input type="number" min={0} value={oilDraft.km_at_change} onChange={e => setOilDraft({ ...oilDraft, km_at_change: e.target.value })} /></label>
              </div>
              <label>Catatan<textarea value={oilDraft.note} onChange={e => setOilDraft({ ...oilDraft, note: e.target.value })} placeholder="Contoh: koreksi data, bengkel, jenis oli (opsional)" /></label>
              {oilEditingId && (
                <p className="ovm-oil-hint">Sedang mengedit 1 catatan di atas. <button type="button" className="ovm-oil-cancel-edit" onClick={cancelEditOilChange}>Batal edit, catat baru</button></p>
              )}
              <div className="ovm-oil-history">
                <h3>Riwayat terakhir</h3>
                {oilHistoryLoading ? (
                  <p className="ovm-oil-hint">Memuat…</p>
                ) : oilHistory.length ? (
                  <ul>
                    {oilHistory.map(h => (
                      <li key={h.id} className={oilEditingId === h.id ? "ovm-oil-history-editing" : ""}>
                        <span>
                          <b>{fmtDateID(h.changed_at)}</b> · {fmtKm(h.km_at_change)}
                          {h.note ? <span> — {h.note}</span> : null}
                        </span>
                        <button type="button" className="ovm-oil-edit-btn" onClick={() => startEditOilChange(h)}>Edit</button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="ovm-oil-hint">Belum ada riwayat.</p>
                )}
              </div>
            </main>
            <footer>
              <button type="button" onClick={() => setOilModalVehicle(null)}>Batal</button>
              <button type="button" className="primary-action" disabled={busy} onClick={() => void saveOilChange()}>{busy ? "Menyimpan…" : oilEditingId ? "Perbarui" : "Simpan"}</button>
            </footer>
          </div>
        </div>
      )}

      {detailUsage && (
        <div className="modal-backdrop">
          <div className="ovm-detail-modal">
            <header>
              <div>
                <p>{detailUsage.vehicle.plate_number} · {detailUsage.vehicle.brand_model}</p>
                <h2>{detailUsage.employee_name}</h2>
                <span>{detailUsage.employee_no} · {detailUsage.purpose}</span>
              </div>
              <div className="ovm-detail-header-actions">
                <button type="button" className="secondary-action" disabled={busy} onClick={() => void downloadUsagePdf(detailUsage)}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ width: 13, height: 13, flex: "none" }}><path d="M12 4v11m0 0-4-4m4 4 4-4M5 18h14" /></svg>
                  <span className="ovm-btn-label">{busy ? "Menyiapkan…" : "Unduh PDF"}</span>
                </button>
                <button type="button" aria-label="Tutup" onClick={() => setDetailUsage(null)}>×</button>
              </div>
            </header>
            <main>
              <div className="ovm-detail-grid">
                <article><span>Mulai</span><b>{fmtDateTime(detailUsage.started_at)}</b></article>
                <article><span>Selesai</span><b>{detailUsage.ended_at ? fmtDateTime(detailUsage.ended_at) : "Sedang dipakai"}</b></article>
                <article><span>KM awal → akhir</span><b>{fmtKm(detailUsage.km_start)} → {detailUsage.km_end != null ? fmtKm(detailUsage.km_end) : "-"}</b></article>
                <article><span>Warna</span><b>{detailUsage.vehicle.color || "-"}</b></article>
              </div>

              {detailUsage.checklist_end && (
                <div className="ovm-checklist-row" style={{ marginBottom: 16 }}>
                  <div className="ovm-checklist-row-head">
                    <div className="ovm-checklist-row-title"><span>Pembelian BBM</span></div>
                    <span className={`ovm-status-pill ${detailUsage.fuel_purchased ? "catatan" : "baik"}`}>{detailUsage.fuel_purchased ? "Ada" : "Tidak ada"}</span>
                  </div>
                  {detailUsage.fuel_purchased && (
                    <div className="ovm-checklist-detail">
                      {detailUsage.fuel_purchase_amount != null && (
                        <p className="ovm-checklist-note-text">Nominal: Rp {Number(detailUsage.fuel_purchase_amount).toLocaleString("id-ID")}</p>
                      )}
                      {detailUsage.fuel_purchase_photo && (
                        <div className="ovm-photo-row">
                          <span className="ovm-photo-chip">
                            <button type="button" onClick={() => void viewPhoto(detailUsage.fuel_purchase_photo!)}>📷 Lihat bukti</button>
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="ovm-detail-compare">
                <section>
                  <h3>Saat berangkat</h3>
                  <FuelBar value={detailUsage.fuel_start} />
                  <h4 className="ovm-detail-subhead">Foto kondisi body</h4>
                  <BodyPhotoGrid
                    readOnly
                    value={detailUsage.body_photos_start || {}}
                    onAddPhoto={() => {}}
                    onRemovePhoto={() => {}}
                    onCondition={() => {}}
                    onNote={() => {}}
                    onViewPhoto={viewPhoto}
                    uploadingSide=""
                  />
                  <TirePsiGrid readOnly value={Object.fromEntries(Object.entries(detailUsage.tire_psi_start || {}).map(([k, v]) => [k, String(v)]))} />
                  <ChecklistSection
                    readOnly
                    items={detailUsage.checklist_start || []}
                    onChange={() => {}}
                    onAddPhoto={() => {}}
                    onRemovePhoto={() => {}}
                    onViewPhoto={viewPhoto}
                    uploadingKey=""
                  />
                </section>
                {detailUsage.checklist_end && (
                  <section>
                    <h3>Saat kembali</h3>
                    <FuelBar value={detailUsage.fuel_end || 0} />
                    <h4 className="ovm-detail-subhead">Foto kondisi body</h4>
                    <BodyPhotoGrid
                      readOnly
                      value={detailUsage.body_photos_end || {}}
                      onAddPhoto={() => {}}
                      onRemovePhoto={() => {}}
                      onCondition={() => {}}
                      onNote={() => {}}
                      onViewPhoto={viewPhoto}
                      uploadingSide=""
                    />
                    <TirePsiGrid readOnly value={Object.fromEntries(Object.entries(detailUsage.tire_psi_end || {}).map(([k, v]) => [k, String(v)]))} />
                    <ChecklistSection
                      readOnly
                      items={detailUsage.checklist_end || []}
                      onChange={() => {}}
                      onAddPhoto={() => {}}
                      onRemovePhoto={() => {}}
                      onViewPhoto={viewPhoto}
                      uploadingKey=""
                    />
                  </section>
                )}
              </div>
            </main>
          </div>
        </div>
      )}
    </section>
  );
}
