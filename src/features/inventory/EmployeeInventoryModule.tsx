"use client";
import { FormEvent, useEffect, useState } from "react";
import { inventory } from "./api/inventory.ts";
import { buildEmployeeInventoryReceiptPdf, EmployeeInventoryReceiptPdfData } from "../../lib/documents/employeeInventoryReceiptPdf";
import { buildEmployeeInventoryReturnReceiptPdf, EmployeeInventoryReturnReceiptPdfData } from "../../lib/documents/employeeInventoryReturnReceiptPdf";

type Asset = {
  id: string;
  asset_tag: string;
  item_type: string;
  item_type_other: string | null;
  item_name: string;
  brand: string | null;
  model: string | null;
  serial_number: string | null;
  specification: string | null;
  condition_current: string;
  current_status: "in_stock" | "assigned" | "verified" | "written_off";
  current_employee_id: string | null;
  current_employee_no: string | null;
  current_employee_name: string | null;
  work_location_id: string | null;
  work_location_code: string | null;
  work_location_name: string | null;
  detected_processor: string | null;
  detected_memory: string | null;
  detected_system_model: string | null;
  detected_gpu: string | null;
  detected_os: string | null;
  registered_at: string;
  written_off_at: string | null;
  written_off_reason: string | null;
  estimated_loss_value: number | null;
  payroll_deduction_status: string | null;
};
type Handover = {
  handover_id: string;
  status: "assigned" | "verified" | "returned" | "written_off";
  assigned_at: string;
  verified_at: string | null;
  verified_condition_note: string | null;
  returned_at: string | null;
  return_condition: string | null;
  return_note: string | null;
  written_off_at: string | null;
  written_off_reason: string | null;
  estimated_loss_value: number | null;
  payroll_deduction_status: string | null;
  employee_id?: string;
  employee_no?: string;
  employee_name?: string;
  asset_id: string;
  asset_tag: string;
  item_type: string;
  item_type_other: string | null;
  item_name: string;
  brand: string | null;
  model: string | null;
  serial_number: string | null;
  specification: string | null;
  condition_current: string;
  detected_processor?: string | null;
  detected_memory?: string | null;
  detected_system_model?: string | null;
  detected_gpu?: string | null;
  detected_os?: string | null;
};
type EmployeeLite = { id: string; employee_no: string; full_name: string; position: string; status: string };
type WorkLocation = { id: string; code: string; name: string };
type ReceiptSnapshotItem = { asset_id: string; asset_tag: string; item_type: string; item_type_other: string | null; item_name: string; brand: string | null; model: string | null; serial_number: string | null; specification: string | null; condition_current: string; detected_processor?: string | null; detected_memory?: string | null; detected_system_model?: string | null; detected_gpu?: string | null; detected_os?: string | null; assigned_at: string; handover_status: string };
type Receipt = { id: string; receipt_number: string; status: "aktif" | "digantikan" | "selesai"; issued_at: string; superseded_at: string | null; superseded_by_receipt_id: string | null; items_snapshot: ReceiptSnapshotItem[]; employee_id?: string; employee_no?: string; employee_name?: string; issued_by_name?: string | null; issued_by_position?: string | null; triggered_by_return_receipt_id?: string | null; triggered_by_return_receipt_number?: string | null };
type ReturnReceipt = {
  id: string; receipt_number: string; employee_id?: string; employee_no?: string; employee_name?: string;
  handover_id: string; asset_id: string; asset_tag: string; item_type: string; item_type_other: string | null;
  item_name: string; brand: string | null; model: string | null; serial_number: string | null; specification: string | null;
  condition_at_handover: string | null; return_condition: string; return_note: string | null;
  assigned_at: string; returned_at: string;
  closed_previous_receipt_id?: string | null; closed_previous_receipt_number?: string | null;
  resulting_receipt_id: string | null; resulting_receipt_number: string | null;
  issued_by_name?: string | null; issued_by_position?: string | null;
};
type Workspace = { admin: boolean; me: EmployeeLite | null; employees: EmployeeLite[]; work_locations: WorkLocation[]; assets: Asset[]; handovers: Handover[]; my_items: Handover[]; receipts: Receipt[]; return_receipts: ReturnReceipt[] };
type AssetFields = { item_type: string; item_type_other: string; item_name: string; asset_tag: string; brand: string; model: string; serial_number: string; specification: string; condition_current: string };
type DxdiagState = { text: string; fileName: string; parsed: ReturnType<typeof parseDxdiagPreview> | null };
type RegisterModal = AssetFields & { mode: "create" | "edit"; id?: string; work_location_id: string; dxdiag: DxdiagState };
type AssignModal = { employeeId: string; mode: "from_stock" | "new_unit"; assetId: string; fields: AssetFields; dxdiag: DxdiagState };

const ITEM_TYPE_LABEL: Record<string, string> = { laptop: "Laptop", handphone: "Handphone", tas_kerja: "Tas Kerja", seragam: "Seragam", kartu_akses: "Kartu Akses", lainnya: "Lainnya" };
const CONDITION_LABEL: Record<string, string> = { baik: "Baik", cukup: "Cukup", rusak_ringan: "Rusak Ringan" };
const ASSET_STATUS_LABEL: Record<string, string> = { in_stock: "Di Gudang", assigned: "Menunggu Verifikasi", verified: "Diterima", written_off: "Hilang / Rusak" };
const HANDOVER_STATUS_LABEL: Record<string, string> = { assigned: "Menunggu Verifikasi", verified: "Diterima", returned: "Dikembalikan", written_off: "Hilang / Rusak" };
const LOAD_ERROR_PREFIX = "Inventaris belum dapat dimuat: ";
const money = (value: number | null | undefined) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value || 0);
const fmtDate = (value: string | null | undefined) => (value ? new Date(value).toLocaleString("id-ID", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "-");
const blankFields = (): AssetFields => ({ item_type: "laptop", item_type_other: "", item_name: "", asset_tag: "", brand: "", model: "", serial_number: "", specification: "", condition_current: "baik" });
const blankDxdiag = (): DxdiagState => ({ text: "", fileName: "", parsed: null });
const typeLabel = (type: string, other: string | null) => (type === "lainnya" ? other || "Lainnya" : ITEM_TYPE_LABEL[type] || type);

function specLines(a: { brand: string | null; model: string | null; serial_number: string | null; asset_tag?: string; specification: string | null }): string {
  const lines: string[] = [];
  if (a.brand || a.model) lines.push(`${a.brand || ""} ${a.model || ""}`.trim());
  if (a.serial_number) lines.push(`SN: ${a.serial_number}`);
  if (a.asset_tag) lines.push(`Nomor Aset: ${a.asset_tag}`);
  if (a.specification) lines.push(a.specification);
  return lines.join("\n");
}

function parseDxdiagPreview(text: string) {
  const grab = (label: string) => {
    const m = text.match(new RegExp(label + ":\\s*([^\\r\\n]+)"));
    return m ? m[1].trim() : undefined;
  };
  return { processor: grab("Processor"), memory: grab("Memory"), system_model: grab("System Model"), gpu: grab("Card name"), os: grab("Operating System") };
}

function AssetFieldsForm({ fields, onChange, assetTagDisplay, dxdiag, onDxdiagChange }: { fields: AssetFields; onChange: (next: AssetFields) => void; assetTagDisplay: "auto" | string; dxdiag?: DxdiagState; onDxdiagChange?: (next: DxdiagState) => void }) {
  async function handleDxdiagFile(file?: File) {
    if (!file || !onDxdiagChange) return;
    if (!file.name.toLowerCase().endsWith(".txt")) { window.alert("Gunakan file .txt hasil dxdiag (Start → ketik dxdiag → Save All Information)."); return; }
    const text = await file.text();
    onDxdiagChange({ text, fileName: file.name, parsed: parseDxdiagPreview(text) });
  }
  return (
    <>
      <div className="form-grid">
        <label>Jenis Barang
          <select required value={fields.item_type} onChange={(e) => onChange({ ...fields, item_type: e.target.value })}>
            {Object.entries(ITEM_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        {fields.item_type === "lainnya" && (
          <label>Sebutkan Jenis Lainnya
            <input required value={fields.item_type_other} onChange={(e) => onChange({ ...fields, item_type_other: e.target.value })} />
          </label>
        )}
        <label>Nama Barang
          <input required value={fields.item_name} onChange={(e) => onChange({ ...fields, item_name: e.target.value })} placeholder="Contoh: Laptop Dell Latitude 5420" />
        </label>
        <label>Nomor Aset
          <input value={assetTagDisplay === "auto" ? "Dibuat otomatis oleh sistem setelah disimpan" : assetTagDisplay} disabled readOnly />
        </label>
        <label>Merek
          <input value={fields.brand} onChange={(e) => onChange({ ...fields, brand: e.target.value })} />
        </label>
        <label>Model
          <input value={fields.model} onChange={(e) => onChange({ ...fields, model: e.target.value })} />
        </label>
        <label>Nomor Seri
          <input value={fields.serial_number} onChange={(e) => onChange({ ...fields, serial_number: e.target.value })} />
        </label>
        <label>Kondisi Saat Ini
          <select value={fields.condition_current} onChange={(e) => onChange({ ...fields, condition_current: e.target.value })}>
            {Object.entries(CONDITION_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
      </div>
      <label style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 13, fontSize: 10, fontWeight: 700, color: "#4b5563" }}>Spesifikasi / Catatan
        <textarea rows={3} value={fields.specification} onChange={(e) => onChange({ ...fields, specification: e.target.value })} placeholder={fields.item_type === "laptop" ? "Spesifikasi lengkap akan otomatis dilengkapi saat karyawan memverifikasi via unggahan dxdiag." : "Detail tambahan bila ada"} />
      </label>
      {fields.item_type === "laptop" && onDxdiagChange && dxdiag && (
        <div className="inv-dxdiag-box" style={{ marginTop: 10 }}>
          <b>Lengkapi otomatis dengan dxdiag (opsional, disarankan)</b>
          Buka Start, ketik <b>dxdiag</b>, tekan Enter, lalu klik <b>Save All Information</b> dan simpan sebagai .txt. Unggah file tersebut di sini agar Processor, RAM, Model, GPU, dan versi Windows otomatis tercatat tanpa perlu diketik ulang.
          <div style={{ marginTop: 8 }}>
            <input type="file" accept=".txt" onChange={(e) => void handleDxdiagFile(e.target.files?.[0])} />
          </div>
          {dxdiag.fileName && <small>File terpilih: {dxdiag.fileName}</small>}
          {dxdiag.parsed && (
            <div className="inv-dxdiag-preview">
              {dxdiag.parsed.processor && <div>Processor: {dxdiag.parsed.processor}</div>}
              {dxdiag.parsed.memory && <div>Memory: {dxdiag.parsed.memory}</div>}
              {dxdiag.parsed.system_model && <div>System Model: {dxdiag.parsed.system_model}</div>}
              {dxdiag.parsed.gpu && <div>GPU: {dxdiag.parsed.gpu}</div>}
              {dxdiag.parsed.os && <div>OS: {dxdiag.parsed.os}</div>}
              {!dxdiag.parsed.processor && !dxdiag.parsed.memory && !dxdiag.parsed.system_model && <div>Beberapa data tidak terbaca otomatis dari file ini; lengkapi manual bila perlu.</div>}
            </div>
          )}
        </div>
      )}
      {fields.item_type === "laptop" && !onDxdiagChange && <p className="inv-writeoff-warning">Untuk laptop, cukup isi merek/model bila diketahui dari pengadaan. Spesifikasi teknis lengkap akan terisi otomatis saat karyawan memverifikasi via unggahan dxdiag.</p>}
    </>
  );
}

export default function EmployeeInventoryModule({ admin = false }: { admin?: boolean }) {
  const [workspace, setWorkspace] = useState<Workspace>({ admin: false, me: null, employees: [], work_locations: [], assets: [], handovers: [], my_items: [], receipts: [], return_receipts: [] });
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [adminView, setAdminView] = useState<"stock" | "per_employee" | "ledger">("per_employee");
  const [selectedEmployeeId, setSelectedEmployeeId] = useState("");
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [showAllEmployees, setShowAllEmployees] = useState(false);
  const [ledgerFilters, setLedgerFilters] = useState({ status: "all", item_type: "all", search: "" });
  const [registerModal, setRegisterModal] = useState<RegisterModal | null>(null);
  const [assignModal, setAssignModal] = useState<AssignModal | null>(null);
  const [returnModal, setReturnModal] = useState<null | { asset: Asset; condition: string; note: string; work_location_id: string }>(null);
  const [writeoffModal, setWriteoffModal] = useState<null | { asset: Asset; reason: string; estimated_value: string }>(null);
  const [verifyModal, setVerifyModal] = useState<null | { item: Handover; note: string; dxdiagText: string; fileName: string; parsed: ReturnType<typeof parseDxdiagPreview> | null }>(null);

  async function load() {
    setLoading(true);
    const { data, error } = await inventory.workspace(admin);
    if (error) setMessage(`${LOAD_ERROR_PREFIX}${error.message}`);
    // Clear only a stale load error. V17 cleared every message here, which
    // erased the success feedback set just before each action's reload.
    else { setWorkspace((data as Workspace) || { admin: false, me: null, employees: [], work_locations: [], assets: [], handovers: [], my_items: [], receipts: [] }); setMessage(current => current.startsWith(LOAD_ERROR_PREFIX) ? "" : current); }
    setLoading(false);
  }
  useEffect(() => { void load(); }, []);

  const filteredEmployees = workspace.employees.filter((employee) => {
    if (!showAllEmployees && employee.status === "inactive") return false;
    const q = employeeSearch.trim().toLowerCase();
    return q === "" || employee.full_name.toLowerCase().includes(q) || employee.employee_no.toLowerCase().includes(q);
  });
  // Karyawan nonaktif yang masih tercatat memegang aset (belum dikembalikan/diverifikasi) —
  // ditampilkan sebagai pengingat tindak lanjut penarikan aset, terlepas dari filter aktif/semua di atas.
  const pendingReturnByInactive = workspace.employees
    .filter((employee) => employee.status === "inactive")
    .map((employee) => ({
      employee,
      assets: workspace.assets.filter((a) => a.current_employee_id === employee.id && (a.current_status === "assigned" || a.current_status === "verified")),
    }))
    .filter((row) => row.assets.length > 0);
  const selectedEmployee = workspace.employees.find((e) => e.id === selectedEmployeeId) || null;
  const selectedEmployeeHandovers = workspace.handovers.filter((h) => h.employee_id === selectedEmployeeId);
  const selectedEmployeeReceipts = workspace.receipts.filter((r) => r.employee_id === selectedEmployeeId);
  const selectedEmployeeReturnReceipts = workspace.return_receipts.filter((r) => r.employee_id === selectedEmployeeId);
  const stockAssets = workspace.assets.filter((a) => a.current_status === "in_stock");
  // The delete RPC only accepts never-handed-over assets; a returned asset is
  // in_stock too but its handover history blocks the delete with a FK error.
  const handedOverAssetIds = new Set(workspace.handovers.map((h) => h.asset_id));
  const activeAssets = workspace.assets.filter((a) => a.current_status !== "written_off");
  const ledgerRows = activeAssets.filter((a) => {
    if (ledgerFilters.status !== "all" && a.current_status !== ledgerFilters.status) return false;
    if (ledgerFilters.item_type !== "all" && a.item_type !== ledgerFilters.item_type) return false;
    const q = ledgerFilters.search.trim().toLowerCase();
    if (q === "") return true;
    return a.item_name.toLowerCase().includes(q) || a.asset_tag.toLowerCase().includes(q) || (a.current_employee_name || "").toLowerCase().includes(q);
  });
  const categoryTotals = Object.keys(ITEM_TYPE_LABEL).map((type) => {
    const rows = workspace.assets.filter((a) => a.item_type === type);
    const total = rows.filter((a) => a.current_status !== "written_off").length;
    const held = rows.filter((a) => a.current_status === "assigned" || a.current_status === "verified").length;
    const stock = rows.filter((a) => a.current_status === "in_stock").length;
    const lost = rows.filter((a) => a.current_status === "written_off").length;
    return { type, total, held, stock, lost };
  }).filter((row) => row.total + row.lost > 0);

  async function submitRegister(event: FormEvent) {
    event.preventDefault();
    if (!registerModal) return;
    setSubmitting(true);
    const { error } = registerModal.mode === "create"
      ? await inventory.register({
          item_type: registerModal.item_type, item_type_other: registerModal.item_type_other || null, item_name: registerModal.item_name,
          brand: registerModal.brand || null, model: registerModal.model || null,
          serial_number: registerModal.serial_number || null, specification: registerModal.specification || null,
          condition_current: registerModal.condition_current, work_location_id: registerModal.work_location_id || null,
        })
      : await inventory.update(registerModal.id ?? "", {
          item_type: registerModal.item_type, item_type_other: registerModal.item_type_other || null,
          item_name: registerModal.item_name, brand: registerModal.brand || null,
          model: registerModal.model || null, serial_number: registerModal.serial_number || null,
          specification: registerModal.specification || null, condition_current: registerModal.condition_current,
          dxdiag_text: registerModal.dxdiag.text || null,
        });
    setMessage(error ? `Aset belum tersimpan: ${error.message}` : "Aset berhasil disimpan.");
    if (!error) { setRegisterModal(null); await load(); }
    setSubmitting(false);
  }

  async function deleteAsset(asset: Asset) {
    if (!window.confirm(`Hapus aset "${asset.item_name}" (${asset.asset_tag}) dari stock?`)) return;
    setSubmitting(true);
    const { error } = await inventory.remove(asset.id);
    setMessage(error ? error.message : "Aset dihapus dari stock.");
    if (!error) await load();
    setSubmitting(false);
  }

  async function cancelAssignment(asset: Asset) {
    if (!window.confirm(`Batalkan penyerahan "${asset.item_name}" dan kembalikan ke stock?`)) return;
    setSubmitting(true);
    const { error } = await inventory.cancelAssignment(asset.id);
    setMessage(error ? error.message : "Penyerahan dibatalkan, aset kembali ke stock.");
    if (!error) await load();
    setSubmitting(false);
  }

  async function submitAssign(event: FormEvent) {
    event.preventDefault();
    if (!assignModal) return;
    if (!assignModal.employeeId) { setMessage("Pilih karyawan penerima terlebih dahulu."); return; }
    setSubmitting(true);
    const { error } = assignModal.mode === "from_stock"
      ? await inventory.assign(assignModal.assetId, assignModal.employeeId)
      : await inventory.createAndAssign({
          employee_id: assignModal.employeeId, item_type: assignModal.fields.item_type, item_type_other: assignModal.fields.item_type_other || null,
          item_name: assignModal.fields.item_name, brand: assignModal.fields.brand || null,
          model: assignModal.fields.model || null, serial_number: assignModal.fields.serial_number || null,
          specification: assignModal.fields.specification || null, condition_current: assignModal.fields.condition_current,
          dxdiag_text: assignModal.dxdiag.text || null,
        });
    setMessage(error ? `Belum dapat diserahkan: ${error.message}` : "Barang berhasil diserahkan dan notifikasi dikirim ke karyawan.");
    if (!error) { setAssignModal(null); await load(); }
    setSubmitting(false);
  }

  async function issueReceiptForEmployee(employee: EmployeeLite) {
    if (!window.confirm(`Terbitkan/Update Berita Acara Serah Terima Inventaris untuk ${employee.full_name}?\n\nBA ini akan merekap SEMUA barang yang sedang dipegang karyawan (bukan hanya yang baru). BA lama (jika ada) otomatis ditandai "Digantikan" namun tetap tersimpan sebagai riwayat.`)) return;
    setSubmitting(true);
    const { data, error } = await inventory.issueReceipt(employee.id);
    if (error) { setMessage(`BA belum dapat diterbitkan: ${error.message}`); setSubmitting(false); return; }
    setMessage("Berita Acara Serah Terima Inventaris berhasil diterbitkan.");
    await load();
    setSubmitting(false);
    await downloadReceiptPdf(data as Receipt, employee);
  }

  async function downloadReceiptPdf(receipt: Receipt, employee?: EmployeeLite | null) {
    const pdfData: EmployeeInventoryReceiptPdfData = {
      receipt_number: receipt.receipt_number,
      issued_at: receipt.issued_at,
      status: receipt.status,
      superseded_at: receipt.superseded_at,
      employee_no: receipt.employee_no || employee?.employee_no || "-",
      employee_name: receipt.employee_name || employee?.full_name || "-",
      position: employee?.position || null,
      // issued_by_name/position diresolusi di database (get_my_inventory_workspace
      // maupun issue_employee_inventory_receipt keduanya sudah mengembalikan field
      // ini). Resolusinya TIDAK hanya berdasarkan akun yang menekan tombol -- kalau
      // akun tsb tidak terhubung ke data karyawan (mis. akun super_admin/pemilik),
      // server otomatis jatuh ke karyawan aktif pemegang jabatan HCGA tertinggi
      // (SPV/Kepala HCGA) sebagai penandatangan resmi. workspace.me hanya dipakai
      // sebagai jaring pengaman terakhir kalau server benar-benar tidak mengisi apa pun.
      hcga_name: receipt.issued_by_name || workspace.me?.full_name || null,
      hcga_position: receipt.issued_by_position || workspace.me?.position || null,
      items: receipt.items_snapshot.map((i) => ({
        item_name: i.item_name, asset_tag: i.asset_tag, item_type: i.item_type, item_type_other: i.item_type_other,
        brand: i.brand, model: i.model, serial_number: i.serial_number, specification: i.specification, condition_current: i.condition_current,
      })),
    };
    const blob = await buildEmployeeInventoryReceiptPdf(pdfData);
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank");
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  async function downloadReturnReceiptPdf(receipt: ReturnReceipt, employee?: EmployeeLite | null) {
    const pdfData: EmployeeInventoryReturnReceiptPdfData = {
      receipt_number: receipt.receipt_number,
      returned_at: receipt.returned_at,
      employee_no: receipt.employee_no || employee?.employee_no || "-",
      employee_name: receipt.employee_name || employee?.full_name || "-",
      position: employee?.position || null,
      hcga_name: receipt.issued_by_name || workspace.me?.full_name || null,
      hcga_position: receipt.issued_by_position || workspace.me?.position || null,
      item_name: receipt.item_name,
      asset_tag: receipt.asset_tag,
      item_type: receipt.item_type,
      item_type_other: receipt.item_type_other,
      brand: receipt.brand,
      model: receipt.model,
      serial_number: receipt.serial_number,
      specification: receipt.specification,
      assigned_at: receipt.assigned_at,
      condition_at_handover: receipt.condition_at_handover,
      return_condition: receipt.return_condition,
      return_note: receipt.return_note,
      closed_previous_receipt_number: receipt.closed_previous_receipt_number,
      resulting_receipt_number: receipt.resulting_receipt_number,
    };
    const blob = await buildEmployeeInventoryReturnReceiptPdf(pdfData);
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank");
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  async function submitReturn(event: FormEvent) {
    event.preventDefault();
    if (!returnModal) return;
    if (!returnModal.work_location_id) { setMessage("Pilih lokasi penyimpanan setelah dikembalikan."); return; }
    setSubmitting(true);
    const employee = workspace.employees.find((e) => e.id === returnModal.asset.current_employee_id) || null;
    const { data, error } = await inventory.processReturn(returnModal.asset.id, {
      return_condition: returnModal.condition,
      return_note: returnModal.note || null, work_location_id: returnModal.work_location_id,
    });
    if (error) {
      setMessage(error.message);
      setSubmitting(false);
      return;
    }
    const returnReceipt = data as ReturnReceipt;
    const followUp = returnReceipt.resulting_receipt_number
      ? `BA Serah Terima diperbarui otomatis menjadi No. ${returnReceipt.resulting_receipt_number} (hanya memuat aset yang masih dipegang).`
      : returnReceipt.closed_previous_receipt_number
        ? `Seluruh aset pada BA Serah Terima No. ${returnReceipt.closed_previous_receipt_number} sudah dikembalikan -- BA tersebut kini berstatus Selesai.`
        : "";
    setMessage(`Aset ditandai dikembalikan dan masuk kembali ke stock. BA Pengembalian No. ${returnReceipt.receipt_number} diterbitkan otomatis sebagai bukti resmi. ${followUp}`.trim());
    setReturnModal(null);
    await load();
    await downloadReturnReceiptPdf(returnReceipt, employee);
    setSubmitting(false);
  }

  async function submitWriteoff(event: FormEvent) {
    event.preventDefault();
    if (!writeoffModal) return;
    const value = Number(writeoffModal.estimated_value);
    if (!writeoffModal.reason.trim() || writeoffModal.reason.trim().length < 5) { setMessage("Alasan hilang/rusak wajib diisi (minimal 5 karakter)."); return; }
    if (!(value >= 0)) { setMessage("Estimasi nilai kerugian wajib diisi dan tidak boleh negatif."); return; }
    setSubmitting(true);
    const { error } = await inventory.writeOff(writeoffModal.asset.id, { reason: writeoffModal.reason.trim(), estimated_value: value });
    setMessage(error ? error.message : "Aset ditandai hilang/rusak dan dikeluarkan dari stock aktif. Estimasi nilai kerugian menunggu diproses ke payroll.");
    if (!error) { setWriteoffModal(null); await load(); }
    setSubmitting(false);
  }

  async function handleDxdiagFile(file?: File) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".txt")) { setMessage("Gunakan file .txt hasil dxdiag (Start → ketik dxdiag → Save All Information)."); return; }
    const text = await file.text();
    setVerifyModal((current) => (current ? { ...current, dxdiagText: text, fileName: file.name, parsed: parseDxdiagPreview(text) } : current));
  }

  async function submitVerify(event: FormEvent) {
    event.preventDefault();
    if (!verifyModal) return;
    setSubmitting(true);
    const { error } = await inventory.verify(verifyModal.item.handover_id, { note: verifyModal.note || null, dxdiag_text: verifyModal.dxdiagText || null });
    setMessage(error ? error.message : "Terima kasih — penerimaan inventaris berhasil diverifikasi.");
    if (!error) { setVerifyModal(null); await load(); }
    setSubmitting(false);
  }

  if (loading) return <section className="ess-detail-page"><div className="ess-empty">Memuat inventaris karyawan…</div></section>;

  return (
    <section className="ess-detail-page">
      <div className="employee-titlebar">
        <div>
          <p className="eyebrow">{admin ? "INVENTARIS KARYAWAN" : "INVENTARIS SAYA"}</p>
          <h1>{admin ? "Kelola inventaris & tanda terima" : "Tanda terima inventaris digital"}</h1>
          <p>{admin ? "Stock gudang, penyerahan per karyawan, dan buku besar seluruh aset dalam satu tempat." : "Barang yang tercatat atas nama Anda. Verifikasi menggantikan tanda tangan fisik."}</p>
        </div>
      </div>
      {message && <div className="request-feedback">{message}</div>}

      {admin && pendingReturnByInactive.length > 0 && (
        <div className="inv-return-reminder">
          <div className="inv-return-reminder-head">
            <b>⚠ Perlu tindak lanjut: penarikan aset karyawan nonaktif</b>
            <span>{pendingReturnByInactive.length} karyawan nonaktif masih tercatat memegang aset yang belum dikembalikan</span>
          </div>
          {pendingReturnByInactive.map(({ employee, assets }) => (
            <div className="inv-return-reminder-row" key={employee.id}>
              <div>
                <b>{employee.full_name}</b>
                <small>{employee.employee_no} · {assets.length} aset belum dikembalikan: {assets.map((a) => a.item_name).join(", ")}</small>
              </div>
              <button type="button" className="outline-action" onClick={() => { setAdminView("per_employee"); setShowAllEmployees(true); setSelectedEmployeeId(employee.id); }}>Proses Pengembalian</button>
            </div>
          ))}
        </div>
      )}

      {admin && (
        <>
          <nav className="inv-subtabs" aria-label="Bagian Inventaris">
            <button type="button" className={adminView === "stock" ? "active" : ""} onClick={() => setAdminView("stock")}>Stock Gudang{stockAssets.length ? ` (${stockAssets.length})` : ""}</button>
            <button type="button" className={adminView === "per_employee" ? "active" : ""} onClick={() => setAdminView("per_employee")}>Per Karyawan</button>
            <button type="button" className={adminView === "ledger" ? "active" : ""} onClick={() => setAdminView("ledger")}>Buku Besar</button>
          </nav>

          {adminView === "stock" && (
            <div className="inv-panel">
              <div className="inv-panel-head">
                <div><h3>Stock Gudang</h3><span>Aset yang belum diserahterimakan ke karyawan mana pun</span></div>
                <button type="button" className="primary-action" onClick={() => setRegisterModal({ mode: "create", ...blankFields(), work_location_id: workspace.work_locations[0]?.id || "", dxdiag: blankDxdiag() })}>+ Daftarkan Aset Baru</button>
              </div>
              {stockAssets.length === 0 && <div className="ess-empty">Tidak ada aset di stock saat ini.</div>}
              {stockAssets.map((asset) => (
                <div className="inv-item-row" key={asset.id}>
                  <div className="inv-item-main">
                    <b>{asset.item_name}</b>
                    <small>{typeLabel(asset.item_type, asset.item_type_other)} · Kondisi {CONDITION_LABEL[asset.condition_current] || asset.condition_current} · Lokasi {asset.work_location_name || "-"}</small>
                    {specLines(asset) && <span className="inv-item-spec">{specLines(asset)}</span>}
                  </div>
                  <div className="inv-item-actions">
                    <button type="button" className="primary-action" onClick={() => setAssignModal({ employeeId: "", mode: "from_stock", assetId: asset.id, fields: blankFields(), dxdiag: blankDxdiag() })}>Serahkan ke Karyawan</button>
                    <button type="button" className="outline-action" onClick={() => setRegisterModal({ mode: "edit", id: asset.id, item_type: asset.item_type, item_type_other: asset.item_type_other || "", item_name: asset.item_name, asset_tag: asset.asset_tag, brand: asset.brand || "", model: asset.model || "", serial_number: asset.serial_number || "", specification: asset.specification || "", condition_current: asset.condition_current, work_location_id: asset.work_location_id || "", dxdiag: blankDxdiag() })}>Edit</button>
                    <button type="button" className="reject-button" disabled={submitting || handedOverAssetIds.has(asset.id)} title={handedOverAssetIds.has(asset.id) ? "Aset yang pernah diserahkan tidak dapat dihapus karena riwayat serah terimanya tersimpan" : undefined} onClick={() => void deleteAsset(asset)}>Hapus</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {adminView === "per_employee" && (
            <div className="inv-layout">
              <div>
                <input className="inv-employee-search" placeholder="Cari nama / NIK" value={employeeSearch} onChange={(e) => setEmployeeSearch(e.target.value)} />
                <label className="inv-employee-toggle-all">
                  <input type="checkbox" checked={showAllEmployees} onChange={(e) => setShowAllEmployees(e.target.checked)} />
                  Tampilkan semua (termasuk nonaktif)
                </label>
                <div className="inv-employee-list">
                  {filteredEmployees.map((employee) => {
                    const count = workspace.assets.filter((a) => a.current_employee_id === employee.id && a.current_status !== "written_off").length;
                    return (
                      <button key={employee.id} type="button" className={employee.id === selectedEmployeeId ? "active" : ""} onClick={() => setSelectedEmployeeId(employee.id)}>
                        <b>{employee.full_name}{employee.status === "inactive" && <em className="inv-employee-inactive-tag">Nonaktif</em>}</b>
                        <small>{employee.employee_no} · {employee.position}{count > 0 ? ` · ${count} aktif` : ""}</small>
                      </button>
                    );
                  })}
                  {filteredEmployees.length === 0 && <div className="ess-empty">{showAllEmployees ? "Karyawan tidak ditemukan." : "Tidak ada karyawan aktif yang cocok. Coba centang \"Tampilkan semua\"."}</div>}
                </div>
              </div>
              <div className="inv-panel">
                {!selectedEmployee ? (
                  <div className="ess-empty">Pilih karyawan di sebelah kiri untuk melihat atau menyerahkan inventaris.</div>
                ) : (
                  <>
                    <div className="inv-panel-head">
                      <div>
                        <h3>{selectedEmployee.full_name}</h3>
                        <span>{selectedEmployee.employee_no} · {selectedEmployee.position}</span>
                      </div>
                      <div style={{ display: "flex", gap: 8 }}>
                        <button type="button" className="outline-action" disabled={submitting} onClick={() => void issueReceiptForEmployee(selectedEmployee)}>Terbitkan/Update Tanda Terima (BA)</button>
                        <button type="button" className="primary-action" onClick={() => setAssignModal({ employeeId: selectedEmployee.id, mode: "from_stock", assetId: "", fields: blankFields(), dxdiag: blankDxdiag() })}>+ Serahkan Barang</button>
                      </div>
                    </div>
                    {selectedEmployeeHandovers.length === 0 && <div className="ess-empty">Belum ada riwayat inventaris untuk karyawan ini.</div>}
                    {selectedEmployeeHandovers.map((h) => {
                      const asset = workspace.assets.find((a) => a.id === h.asset_id);
                      const returnReceipt = workspace.return_receipts.find((rr) => rr.handover_id === h.handover_id);
                      return (
                        <div className="inv-item-row" key={h.handover_id}>
                          <div className="inv-item-main">
                            <b>{h.item_name}</b>
                            <small>{typeLabel(h.item_type, h.item_type_other)} · Diserahkan {fmtDate(h.assigned_at)}</small>
                            {specLines(h) && <span className="inv-item-spec">{specLines({ ...h, asset_tag: h.asset_tag })}</span>}
                            {h.status === "returned" && <small>Dikembalikan {fmtDate(h.returned_at)} · Kondisi {h.return_condition}{h.return_note ? ` · ${h.return_note}` : ""}{returnReceipt ? ` · BA Pengembalian No. ${returnReceipt.receipt_number}` : ""}</small>}
                            {h.status === "written_off" && <small>Hilang/rusak {fmtDate(h.written_off_at)} · {h.written_off_reason} · Estimasi kerugian {money(h.estimated_loss_value)} ({h.payroll_deduction_status === "menunggu_diproses" ? "menunggu diproses payroll" : h.payroll_deduction_status})</small>}
                          </div>
                          <div className="inv-item-actions">
                            <em className={`request-status ${h.status}`}>{HANDOVER_STATUS_LABEL[h.status]}</em>
                            {asset && h.status !== "written_off" && (
                              <button type="button" className="outline-action" onClick={() => setRegisterModal({ mode: "edit", id: asset.id, item_type: asset.item_type, item_type_other: asset.item_type_other || "", item_name: asset.item_name, asset_tag: asset.asset_tag, brand: asset.brand || "", model: asset.model || "", serial_number: asset.serial_number || "", specification: asset.specification || "", condition_current: asset.condition_current, work_location_id: asset.work_location_id || "", dxdiag: blankDxdiag() })}>Edit</button>
                            )}
                            {asset && h.status === "assigned" && <button type="button" className="reject-button" onClick={() => void cancelAssignment(asset)}>Batalkan Penyerahan</button>}
                            {asset && (h.status === "assigned" || h.status === "verified") && (
                              <>
                                <button type="button" className="outline-action" onClick={() => setReturnModal({ asset, condition: "baik", note: "", work_location_id: workspace.work_locations[0]?.id || "" })}>Tandai Dikembalikan</button>
                                <button type="button" className="reject-button" onClick={() => setWriteoffModal({ asset, reason: "", estimated_value: "" })}>Hilang/Rusak</button>
                              </>
                            )}
                            {h.status === "returned" && returnReceipt && (
                              <button type="button" className="outline-action" onClick={() => void downloadReturnReceiptPdf(returnReceipt, selectedEmployee)}>Unduh BA Pengembalian</button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    <h4 className="inv-receipts-heading">Riwayat Berita Acara Serah Terima (BA)</h4>
                    {selectedEmployeeReceipts.length === 0 && <div className="ess-empty">Belum ada BA yang diterbitkan untuk karyawan ini.</div>}
                    {selectedEmployeeReceipts.map((r) => (
                      <div className="inv-item-row inv-receipt-row" key={r.id}>
                        <div className="inv-item-main">
                          <b>{r.receipt_number}</b>
                          <small>
                            Diterbitkan {fmtDate(r.issued_at)} · {r.items_snapshot.length} unit
                            {r.status !== "aktif" && r.superseded_at ? ` · ${r.status === "selesai" ? "Selesai" : "Digantikan"} ${fmtDate(r.superseded_at)}` : ""}
                            {r.triggered_by_return_receipt_number ? ` · Diperbarui otomatis setelah pengembalian (BA Pengembalian No. ${r.triggered_by_return_receipt_number})` : ""}
                          </small>
                        </div>
                        <div className="inv-item-actions">
                          <em className={`request-status ${r.status === "aktif" ? "verified" : r.status === "selesai" ? "selesai" : "returned"}`}>{r.status === "aktif" ? "Aktif" : r.status === "selesai" ? "Selesai" : "Digantikan"}</em>
                          <button type="button" className="outline-action" onClick={() => void downloadReceiptPdf(r, selectedEmployee)}>Unduh PDF</button>
                        </div>
                      </div>
                    ))}
                    <h4 className="inv-receipts-heading">Riwayat Berita Acara Pengembalian</h4>
                    {selectedEmployeeReturnReceipts.length === 0 && <div className="ess-empty">Belum ada aset yang dikembalikan karyawan ini.</div>}
                    {selectedEmployeeReturnReceipts.map((r) => (
                      <div className="inv-item-row inv-receipt-row" key={r.id}>
                        <div className="inv-item-main">
                          <b>{r.receipt_number}</b>
                          <small>{r.item_name} · Dikembalikan {fmtDate(r.returned_at)} · Kondisi {CONDITION_LABEL[r.return_condition] || r.return_condition}</small>
                        </div>
                        <div className="inv-item-actions">
                          <button type="button" className="outline-action" onClick={() => void downloadReturnReceiptPdf(r, selectedEmployee)}>Unduh PDF</button>
                        </div>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </div>
          )}

          {adminView === "ledger" && (
            <div className="inv-panel">
              <div className="inv-panel-head">
                <div><h3>Buku Besar Inventaris</h3><span>{ledgerRows.length} dari {activeAssets.length} aset aktif</span></div>
              </div>
              {categoryTotals.length > 0 && (
                <div className="inv-category-totals">
                  {categoryTotals.map((row) => (
                    <div className="inv-category-total-card" key={row.type}>
                      <b>{ITEM_TYPE_LABEL[row.type]}</b>
                      <strong>{row.total}</strong>
                      <small>{row.held} dipegang karyawan · {row.stock} di gudang{row.lost ? ` · ${row.lost} hilang/rusak` : ""}</small>
                    </div>
                  ))}
                </div>
              )}
              <div className="inv-ledger-filters">
                <input placeholder="Cari karyawan / barang / nomor aset" value={ledgerFilters.search} onChange={(e) => setLedgerFilters({ ...ledgerFilters, search: e.target.value })} />
                <select value={ledgerFilters.status} onChange={(e) => setLedgerFilters({ ...ledgerFilters, status: e.target.value })}>
                  <option value="all">Semua status</option>
                  {Object.entries(ASSET_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <select value={ledgerFilters.item_type} onChange={(e) => setLedgerFilters({ ...ledgerFilters, item_type: e.target.value })}>
                  <option value="all">Semua jenis</option>
                  {Object.entries(ITEM_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              <div className="inv-ledger-table">
                <table>
                  <thead><tr><th>Nomor Aset</th><th>Jenis</th><th>Nama Barang / Spek</th><th>Kondisi</th><th>Lokasi / Pemegang</th><th>Status</th></tr></thead>
                  <tbody>
                    {ledgerRows.map((a) => (
                      <tr key={a.id}>
                        <td><b>{a.asset_tag}</b></td>
                        <td>{typeLabel(a.item_type, a.item_type_other)}</td>
                        <td>{a.item_name}{specLines(a) ? <><br /><small>{specLines(a).replaceAll("\n", " · ")}</small></> : null}</td>
                        <td>{CONDITION_LABEL[a.condition_current] || a.condition_current}</td>
                        <td>{a.current_employee_name ? <><b>{a.current_employee_no}</b><br />{a.current_employee_name}</> : (a.work_location_name || "-")}</td>
                        <td><em className={`request-status ${a.current_status}`}>{ASSET_STATUS_LABEL[a.current_status]}</em></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {ledgerRows.length === 0 && <div className="ess-empty">Tidak ada aset yang cocok dengan filter.</div>}
              </div>
            </div>
          )}
        </>
      )}

      {!admin && (
        <>
          {workspace.my_items.length === 0 && <div className="ess-empty">Belum ada inventaris yang tercatat atas nama Anda.</div>}
          {workspace.my_items.map((item) => {
            const returnReceipt = workspace.return_receipts.find((rr) => rr.handover_id === item.handover_id);
            return (
            <div className="inv-receipt-card" key={item.handover_id}>
              <div className="inv-receipt-head">
                <div>
                  <b>{item.item_name}</b>
                  <small>{typeLabel(item.item_type, item.item_type_other)} · Diserahkan {fmtDate(item.assigned_at)}</small>
                </div>
                <em className={`request-status ${item.status}`}>{HANDOVER_STATUS_LABEL[item.status]}</em>
              </div>
              <div className="inv-receipt-grid">
                {(item.brand || item.model) && <div><span>MEREK / MODEL</span>{item.brand} {item.model}</div>}
                {item.serial_number && <div><span>NOMOR SERI</span>{item.serial_number}</div>}
                {item.asset_tag && <div><span>NOMOR ASET</span>{item.asset_tag}</div>}
                <div><span>KONDISI SAAT DITERIMA</span>{CONDITION_LABEL[item.condition_current] || item.condition_current}</div>
                {item.specification && <div><span>SPESIFIKASI</span>{item.specification}</div>}
              </div>
              {item.status === "assigned" && (
                <>
                  <p className="inv-receipt-note">Tombol di bawah adalah pengganti tanda tangan basah. Dengan menekan tombol ini, Anda menyatakan telah menerima barang sesuai data di atas.</p>
                  <button type="button" className="primary-action" style={{ width: "100%" }} onClick={() => setVerifyModal({ item, note: "", dxdiagText: "", fileName: "", parsed: null })}>Verifikasi Terima Barang</button>
                </>
              )}
              {item.status === "verified" && (
                <div className="inv-verified-stamp">✓ Diverifikasi {fmtDate(item.verified_at)}{item.verified_condition_note ? ` · ${item.verified_condition_note}` : ""}</div>
              )}
              {item.status === "returned" && (
                <>
                  <p className="inv-receipt-note">Dikembalikan {fmtDate(item.returned_at)} · Kondisi saat dikembalikan: {item.return_condition}{item.return_note ? ` · ${item.return_note}` : ""}{returnReceipt ? ` · BA Pengembalian No. ${returnReceipt.receipt_number}` : ""}</p>
                  {returnReceipt && (
                    <button type="button" className="outline-action" style={{ width: "100%" }} onClick={() => void downloadReturnReceiptPdf(returnReceipt, workspace.me)}>Unduh Bukti Pengembalian (BA)</button>
                  )}
                </>
              )}
              {item.status === "written_off" && <p className="inv-receipt-note">Ditandai hilang/rusak {fmtDate(item.written_off_at)} · {item.written_off_reason}</p>}
            </div>
            );
          })}
          {workspace.receipts.length > 0 && (
            <>
              <h4 className="inv-receipts-heading">Berita Acara Serah Terima Inventaris (BA)</h4>
              {workspace.receipts.map((r) => (
                <div className="inv-item-row inv-receipt-row" key={r.id}>
                  <div className="inv-item-main">
                    <b>{r.receipt_number}</b>
                    <small>
                      Diterbitkan {fmtDate(r.issued_at)} · {r.items_snapshot.length} unit
                      {r.status !== "aktif" && r.superseded_at ? ` · ${r.status === "selesai" ? "Selesai" : "Digantikan"} ${fmtDate(r.superseded_at)}` : ""}
                      {r.triggered_by_return_receipt_number ? ` · Diperbarui otomatis setelah pengembalian (BA Pengembalian No. ${r.triggered_by_return_receipt_number})` : ""}
                    </small>
                  </div>
                  <div className="inv-item-actions">
                    <em className={`request-status ${r.status === "aktif" ? "verified" : r.status === "selesai" ? "selesai" : "returned"}`}>{r.status === "aktif" ? "Aktif" : r.status === "selesai" ? "Selesai" : "Digantikan"}</em>
                    <button type="button" className="outline-action" onClick={() => void downloadReceiptPdf(r, workspace.me)}>Unduh PDF</button>
                  </div>
                </div>
              ))}
            </>
          )}
          {workspace.return_receipts.length > 0 && (
            <>
              <h4 className="inv-receipts-heading">Berita Acara Pengembalian Aset</h4>
              {workspace.return_receipts.map((r) => (
                <div className="inv-item-row inv-receipt-row" key={r.id}>
                  <div className="inv-item-main">
                    <b>{r.receipt_number}</b>
                    <small>{r.item_name} · Dikembalikan {fmtDate(r.returned_at)} · Kondisi {CONDITION_LABEL[r.return_condition] || r.return_condition}</small>
                  </div>
                  <div className="inv-item-actions">
                    <button type="button" className="outline-action" onClick={() => void downloadReturnReceiptPdf(r, workspace.me)}>Unduh PDF</button>
                  </div>
                </div>
              ))}
            </>
          )}
        </>
      )}

      {registerModal && (
        <div className="modal-backdrop" onMouseDown={() => setRegisterModal(null)}>
          <form className="employee-modal" onSubmit={submitRegister} onMouseDown={(e) => e.stopPropagation()}>
            <div className="modal-heading">
              <div><p className="eyebrow">STOCK GUDANG</p><h2>{registerModal.mode === "create" ? "Daftarkan Aset Baru" : "Ubah Aset"}</h2></div>
              <button type="button" onClick={() => setRegisterModal(null)} aria-label="Tutup">×</button>
            </div>
            <AssetFieldsForm fields={registerModal} onChange={(next) => setRegisterModal({ ...registerModal, ...next })} assetTagDisplay={registerModal.mode === "create" ? "auto" : registerModal.asset_tag} dxdiag={registerModal.mode === "edit" ? registerModal.dxdiag : undefined} onDxdiagChange={registerModal.mode === "edit" ? (next) => setRegisterModal({ ...registerModal, dxdiag: next }) : undefined} />
            {registerModal.mode === "create" && (
              <div className="form-grid" style={{ gridTemplateColumns: "1fr", marginTop: 4 }}>
                <label>Lokasi Penyimpanan
                  <select required value={registerModal.work_location_id} onChange={(e) => setRegisterModal({ ...registerModal, work_location_id: e.target.value })}>
                    <option value="">Pilih lokasi</option>
                    {workspace.work_locations.map((wl) => <option key={wl.id} value={wl.id}>{wl.code} · {wl.name}</option>)}
                  </select>
                </label>
              </div>
            )}
            <div className="modal-actions">
              <button type="button" className="reject-button" onClick={() => setRegisterModal(null)}>Batal</button>
              <button type="submit" className="primary-action" disabled={submitting}>{submitting ? "Menyimpan…" : "Simpan"}</button>
            </div>
          </form>
        </div>
      )}

      {assignModal && (
        <div className="modal-backdrop" onMouseDown={() => setAssignModal(null)}>
          <form className="employee-modal" onSubmit={submitAssign} onMouseDown={(e) => e.stopPropagation()}>
            <div className="modal-heading">
              <div><p className="eyebrow">SERAHKAN KE KARYAWAN</p><h2>{assignModal.mode === "from_stock" && assignModal.assetId ? (workspace.assets.find((a) => a.id === assignModal.assetId)?.item_name || "Aset") : "Pilih Barang"}</h2></div>
              <button type="button" onClick={() => setAssignModal(null)} aria-label="Tutup">×</button>
            </div>
            <label>Karyawan Penerima
              <select required value={assignModal.employeeId} onChange={(e) => setAssignModal({ ...assignModal, employeeId: e.target.value })}>
                <option value="">Pilih karyawan</option>
                {workspace.employees.filter((e) => e.status !== "inactive").map((e) => <option key={e.id} value={e.id}>{e.employee_no} · {e.full_name}</option>)}
              </select>
            </label>
            {!assignModal.assetId && (
              <nav className="inv-subtabs" aria-label="Sumber barang" style={{ marginTop: 12 }}>
                <button type="button" className={assignModal.mode === "from_stock" ? "active" : ""} onClick={() => setAssignModal({ ...assignModal, mode: "from_stock" })}>Pilih dari Stock</button>
                <button type="button" className={assignModal.mode === "new_unit" ? "active" : ""} onClick={() => setAssignModal({ ...assignModal, mode: "new_unit" })}>Unit Baru</button>
              </nav>
            )}
            {assignModal.mode === "from_stock" ? (
              !assignModal.assetId ? (
                <label>Pilih Aset dari Stock
                  <select required value={assignModal.assetId} onChange={(e) => setAssignModal({ ...assignModal, assetId: e.target.value })}>
                    <option value="">Pilih aset tersedia</option>
                    {stockAssets.map((a) => <option key={a.id} value={a.id}>{a.asset_tag} · {a.item_name} ({a.work_location_code})</option>)}
                  </select>
                </label>
              ) : (
                <p className="inv-receipt-note">Nomor Aset: <b>{workspace.assets.find((a) => a.id === assignModal.assetId)?.asset_tag}</b> — {workspace.assets.find((a) => a.id === assignModal.assetId)?.item_name}</p>
              )
            ) : (
              <AssetFieldsForm fields={assignModal.fields} onChange={(next) => setAssignModal({ ...assignModal, fields: next })} assetTagDisplay="auto" dxdiag={assignModal.dxdiag} onDxdiagChange={(next) => setAssignModal({ ...assignModal, dxdiag: next })} />
            )}
            <div className="modal-actions">
              <button type="button" className="reject-button" onClick={() => setAssignModal(null)}>Batal</button>
              <button type="submit" className="primary-action" disabled={submitting}>{submitting ? "Menyimpan…" : "Serahkan & Kirim ke Karyawan"}</button>
            </div>
          </form>
        </div>
      )}

      {returnModal && (
        <div className="modal-backdrop" onMouseDown={() => setReturnModal(null)}>
          <form className="employee-modal" onSubmit={submitReturn} onMouseDown={(e) => e.stopPropagation()}>
            <div className="modal-heading">
              <div><p className="eyebrow">PENGEMBALIAN INVENTARIS</p><h2>{returnModal.asset.item_name}</h2></div>
              <button type="button" onClick={() => setReturnModal(null)} aria-label="Tutup">×</button>
            </div>
            <div className="form-grid">
              <label>Kondisi Saat Dikembalikan
                <select value={returnModal.condition} onChange={(e) => setReturnModal({ ...returnModal, condition: e.target.value })}>
                  {Object.entries(CONDITION_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </label>
              <label>Disimpan di Lokasi
                <select required value={returnModal.work_location_id} onChange={(e) => setReturnModal({ ...returnModal, work_location_id: e.target.value })}>
                  <option value="">Pilih lokasi</option>
                  {workspace.work_locations.map((wl) => <option key={wl.id} value={wl.id}>{wl.code} · {wl.name}</option>)}
                </select>
              </label>
            </div>
            <label style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 13, fontSize: 10, fontWeight: 700, color: "#4b5563" }}>Catatan (opsional)
              <textarea rows={2} value={returnModal.note} onChange={(e) => setReturnModal({ ...returnModal, note: e.target.value })} />
            </label>
            <p className="inv-writeoff-warning">Aset akan kembali berstatus "Di Gudang" pada lokasi ini dan bisa diserahkan lagi ke karyawan lain. Sistem otomatis menerbitkan Berita Acara Pengembalian sebagai bukti resmi untuk karyawan, dan memperbarui BA Serah Terima aktif karyawan ini (kalau masih ada aset lain yang dipegang) atau menutupnya sebagai "Selesai" (kalau ini aset terakhir).</p>
            <div className="modal-actions">
              <button type="button" className="reject-button" onClick={() => setReturnModal(null)}>Batal</button>
              <button type="submit" className="primary-action" disabled={submitting}>{submitting ? "Menyimpan…" : "Tandai Dikembalikan"}</button>
            </div>
          </form>
        </div>
      )}

      {writeoffModal && (
        <div className="modal-backdrop" onMouseDown={() => setWriteoffModal(null)}>
          <form className="employee-modal" onSubmit={submitWriteoff} onMouseDown={(e) => e.stopPropagation()}>
            <div className="modal-heading">
              <div><p className="eyebrow">HILANG / RUSAK</p><h2>{writeoffModal.asset.item_name}</h2></div>
              <button type="button" onClick={() => setWriteoffModal(null)} aria-label="Tutup">×</button>
            </div>
            <p className="inv-writeoff-warning">Estimasi nilai kerugian akan tercatat sebagai komponen pemotongan gaji yang menunggu diproses ke payroll (integrasi pemotongan otomatis dibangun terpisah). Aset ini akan dikeluarkan dari total stock aktif.</p>
            <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 10, fontWeight: 700, color: "#4b5563" }}>Alasan (wajib, minimal 5 karakter)
              <textarea required minLength={5} rows={3} value={writeoffModal.reason} onChange={(e) => setWriteoffModal({ ...writeoffModal, reason: e.target.value })} placeholder="Contoh: Hilang saat perjalanan dinas tanggal ..." />
            </label>
            <div className="form-grid" style={{ gridTemplateColumns: "1fr" }}>
              <label>Estimasi Nilai Kerugian (Rp) — wajib
                <input required type="number" min="0" step="1000" value={writeoffModal.estimated_value} onChange={(e) => setWriteoffModal({ ...writeoffModal, estimated_value: e.target.value })} />
              </label>
            </div>
            <div className="modal-actions">
              <button type="button" className="reject-button" onClick={() => setWriteoffModal(null)}>Batal</button>
              <button type="submit" className="primary-action" disabled={submitting}>{submitting ? "Menyimpan…" : "Simpan & Tandai Hilang/Rusak"}</button>
            </div>
          </form>
        </div>
      )}

      {verifyModal && (
        <div className="modal-backdrop" onMouseDown={() => setVerifyModal(null)}>
          <form className="employee-modal" onSubmit={submitVerify} onMouseDown={(e) => e.stopPropagation()}>
            <div className="modal-heading">
              <div><p className="eyebrow">VERIFIKASI TERIMA BARANG</p><h2>{verifyModal.item.item_name}</h2></div>
              <button type="button" onClick={() => setVerifyModal(null)} aria-label="Tutup">×</button>
            </div>
            <p className="inv-receipt-note">Dengan menekan tombol verifikasi, Anda menyatakan telah menerima barang ini sesuai data yang tercatat. Tindakan ini sah menggantikan tanda tangan fisik dan tidak dapat dibatalkan sendiri.</p>
            {verifyModal.item.item_type === "laptop" && (
              <div className="inv-dxdiag-box">
                <b>Lengkapi otomatis dengan dxdiag (opsional, disarankan)</b>
                Buka Start, ketik <b>dxdiag</b>, tekan Enter, lalu klik <b>Save All Information</b> dan simpan sebagai .txt. Unggah file tersebut di sini agar Processor, RAM, Model, GPU, dan versi Windows otomatis tercatat tanpa perlu diketik ulang oleh HCGA.
                <div style={{ marginTop: 8 }}>
                  <input type="file" accept=".txt" onChange={(e) => void handleDxdiagFile(e.target.files?.[0])} />
                </div>
                {verifyModal.fileName && <small>File terpilih: {verifyModal.fileName}</small>}
                {verifyModal.parsed && (
                  <div className="inv-dxdiag-preview">
                    {verifyModal.parsed.processor && <div>Processor: {verifyModal.parsed.processor}</div>}
                    {verifyModal.parsed.memory && <div>Memory: {verifyModal.parsed.memory}</div>}
                    {verifyModal.parsed.system_model && <div>System Model: {verifyModal.parsed.system_model}</div>}
                    {verifyModal.parsed.gpu && <div>GPU: {verifyModal.parsed.gpu}</div>}
                    {verifyModal.parsed.os && <div>OS: {verifyModal.parsed.os}</div>}
                    {!verifyModal.parsed.processor && !verifyModal.parsed.memory && !verifyModal.parsed.system_model && <div>Beberapa data tidak terbaca otomatis dari file ini; HCGA dapat melengkapi manual bila perlu.</div>}
                  </div>
                )}
              </div>
            )}
            <label style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 13, fontSize: 10, fontWeight: 700, color: "#4b5563" }}>Catatan (opsional)
              <textarea rows={2} value={verifyModal.note} onChange={(e) => setVerifyModal({ ...verifyModal, note: e.target.value })} placeholder="Contoh: kondisi baik, lengkap dengan charger" />
            </label>
            <div className="modal-actions">
              <button type="button" className="reject-button" onClick={() => setVerifyModal(null)}>Batal</button>
              <button type="submit" className="primary-action" disabled={submitting}>{submitting ? "Memproses…" : "Verifikasi Terima Barang"}</button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
