"use client";
import { useState, useEffect, useMemo, useRef } from "react";
import { officeVehicle } from "./api/officeVehicle.ts";
import { UsagePdfChecklistItem, UsagePdfBodySide, buildOfficeVehicleUsagePdf, buildOfficeVehicleMonthlyRecapPdf, UsagePdfData, buildOfficeVehicleUsageBatchPdf } from "../../lib/documents/officeVehicleUsagePdf";
import type { Workspace, EmployeeOption, VehicleRow, MyActiveUsage, ChecklistItem, BodyPhotos, BodySide, BodyCondition, TirePsi, VehicleDraft, OilChangeRow, HistoryRow, UsageDetail, RecapRow, VehicleStatus } from "./types";
import { EMPTY_WORKSPACE, err, emptyChecklist, emptyBodyPhotos, TIRE_POSITIONS, BODY_SIDES, EMPTY_VEHICLE_DRAFT, MONTHS_ID, fmtDateTime, STATUS_LABEL, fmtKm, stnkStatus, oilBadge, fmtDateID } from "./utils";
import { FuelBar, BodyPhotoGrid, TirePsiGrid, ChecklistSection } from "./components/VehicleWidgets";

export default function OfficeVehicleModule({ admin = false, director = false }: { admin?: boolean; director?: boolean }) {
  const [workspace, setWorkspace] = useState<Workspace>(EMPTY_WORKSPACE);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const loadErrorRef = useRef<string | null>(null);
  const [tab, setTab] = useState<"pakai" | "data" | "riwayat">("pakai");

  const isAdmin = workspace.is_admin || admin;
  // Direktur tidak mengelola data mobil (bukan admin), tapi berhak melihat riwayat &
  // rekap pemakaian seluruh karyawan secara penuh (read-only), seperti modul lain.
  const canViewAllHistory = isAdmin || director;

  const [employeeOptions, setEmployeeOptions] = useState<EmployeeOption[]>([]);

  async function load() {
    const { data, error } = await officeVehicle.getOfficeVehicleWorkspace();
    if (error) { loadErrorRef.current = err(error); setMessage(loadErrorRef.current); }
    else {
      setWorkspace((data || EMPTY_WORKSPACE) as Workspace);
      // Clear only this loader's stale error; V17 cleared every message here,
      // erasing the success feedback set just before each action's reload.
      const staleError = loadErrorRef.current;
      loadErrorRef.current = null;
      if (staleError) setMessage(current => current === staleError ? "" : current);
    }
  }
  useEffect(() => { void load(); }, []);
  useEffect(() => {
    if (!isAdmin) { setEmployeeOptions([]); return; }
    void (async () => {
      const { data, error } = await officeVehicle.listOfficeVehicleEmployeeOptions();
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
    const { data: uploaded, error } = await officeVehicle.uploadPhoto(wizard.vehicle.id, stage, file);
    setWizUploading("");
    if (error || !uploaded) { setMessage(err(error)); return; }
    const path = uploaded.path;
    setWizChecklist(prev => prev.map(it => it.key === itemKey ? { ...it, photos: [...(it.photos || []), path] } : it));
  }
  function removePhoto(itemKey: string, path: string) {
    setWizChecklist(prev => prev.map(it => it.key === itemKey ? { ...it, photos: (it.photos || []).filter(p => p !== path) } : it));
  }

  async function addBodyPhoto(side: BodySide, file: File) {
    if (!wizard) return;
    setWizBodyUploading(side);
    const stage = wizard.mode === "end" ? "kembali" : "pakai";
    const { data: uploaded, error } = await officeVehicle.uploadPhoto(wizard.vehicle.id, `body/${stage}/${side}`, file);
    setWizBodyUploading("");
    if (error || !uploaded) { setMessage(err(error)); return; }
    const path = uploaded.path;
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
    const { data: uploaded, error } = await officeVehicle.uploadPhoto(wizard.vehicle.id, "bbm", file);
    setWizFuelPurchaseUploading(false);
    if (error || !uploaded) { setMessage(err(error)); return; }
    setWizFuelPurchasePhoto(uploaded.path);
  }
  function removeFuelPurchasePhoto() {
    setWizFuelPurchasePhoto("");
  }
  async function viewPhoto(path: string) {
    const { data, error } = await officeVehicle.photoLink(path);
    if (error || !data?.url) { setMessage(err(error) || "Gagal membuka foto."); return; }
    window.open(data.url, "_blank");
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
      const { error } = await officeVehicle.startOfficeVehicleUsage({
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
      const { error } = await officeVehicle.endOfficeVehicleUsage({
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
    const { data: uploaded, error } = await officeVehicle.uploadStnkPhoto(editingVehicleId || "baru-" + Date.now(), file);
    setStnkPhotoUploading(false);
    if (error || !uploaded) { setMessage(err(error)); return; }
    setVehicleDraft(d => ({ ...d, stnk_photo: uploaded.path }));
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
    const { data } = await officeVehicle.vehicleNotes({ p_id: v.id });
    if (data) setVehicleDraft(d => ({ ...d, notes: (data as { notes: string | null }).notes || "" }));
  }
  async function saveVehicle() {
    if (!vehicleDraft.plate_number.trim()) { setMessage("Plat nomor wajib diisi."); return; }
    setBusy(true);
    const { error } = await officeVehicle.saveOfficeVehicle({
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
    const { data } = await officeVehicle.oilHistory({ p_vehicle_id: vehicleId });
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
      ? await officeVehicle.updateOfficeVehicleOilChange({
          p_change_id: oilEditingId,
          p_changed_at: oilDraft.changed_at,
          p_km_at_change: Number(oilDraft.km_at_change),
          p_note: oilDraft.note.trim() || null,
        })
      : await officeVehicle.recordOfficeVehicleOilChange({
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
    const { data, error } = await officeVehicle.getOfficeVehicleHistory({
      p_only_mine: canViewAllHistory ? histOnlyMine : true,
      p_year: histYear || null,
      p_month: histMonth === "" ? null : histMonth,
    });
    if (error) setHistoryMessage(err(error));
    else { setHistory((data || []) as HistoryRow[]); setHistoryMessage(""); }
  }
  async function loadRecap() {
    if (!canViewAllHistory || histMonth === "") { setRecap([]); return; }
    const { data, error } = await officeVehicle.getOfficeVehicleMonthlyRecap({ p_year: histYear, p_month: histMonth });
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
    const { data, error } = await officeVehicle.getOfficeVehicleUsageDetail({ p_usage_id: id });
    setBusy(false);
    if (error) setMessage(err(error));
    else setDetailUsage(data as UsageDetail);
  }

  async function resolvePhotoUrls(paths: string[]): Promise<string[]> {
    const urls: string[] = [];
    for (const p of paths) {
      const { data } = await officeVehicle.photoLink(p);
      if (data?.url) urls.push(data.url);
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
      const { data, error } = await officeVehicle.getOfficeVehicleUsageDetailBatch({ p_year: histYear, p_month: histMonth });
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
            {/* The page-level message sits under this backdrop; repeat it here so
                a validation error explains why "Pakai/Kembalikan mobil" did nothing. */}
            {message && <div className="fleet-message" role="alert"><span>{message}</span></div>}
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
            {message && <div className="fleet-message" role="alert"><span>{message}</span></div>}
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
            {message && <div className="fleet-message" role="alert"><span>{message}</span></div>}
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
