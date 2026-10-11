"use client";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase";
import { buildSuratTugasPdf } from "../../lib/documents/suratTugasPdf";
import { buildCashAdvanceFormPdf } from "../../lib/documents/cashAdvancePdf";
import { formatThousands, unformatThousands } from "../../lib/formatNumber";

type TripType = "LUAR_KOTA" | "LOKAL";
type TripStatus = "submitted" | "approved" | "rejected" | "completed";
type CostItem = { label: string; amount: number };
type Attendee = { name: string };
type ActionItem = { item: string };

type CashAdvance = {
  id: string;
  trip_id: string;
  amount_requested: number;
  bank_name: string | null;
  bank_account_no: string | null;
  bank_account_name: string | null;
  payment_method: "TRANSFER" | "TUNAI";
  status: "submitted" | "disbursed" | "rejected";
  disbursed_at: string | null;
  created_at: string;
};

type Reimbursement = {
  id: string;
  trip_id: string;
  category: "PERJALANAN_DINAS" | "ENTERTAIN_KLIEN";
  cost_items: CostItem[];
  total_amount: number;
  bank_name: string | null;
  bank_account_no: string | null;
  bank_account_name: string | null;
  requires_director_approval: boolean;
  director_approved: boolean;
  director_approved_at: string | null;
  status: "submitted" | "approved" | "paid" | "rejected";
  paid_at: string | null;
  created_at: string;
};

type TripReport = {
  id: string;
  trip_id: string;
  activity_summary: string | null;
  obstacles: string | null;
  follow_up: string | null;
  documentation_photos: string[];
  cost_items: CostItem[];
  total_realized_cost: number;
  cash_advance_received: number;
  reconciliation: "RETURN_TO_COMPANY" | "REIMBURSE_EMPLOYEE" | null;
  submitted_at: string;
};

type TripMeeting = {
  id: string;
  trip_id: string;
  meeting_date: string | null;
  meeting_time: string | null;
  location: string | null;
  attendees: Attendee[];
  discussion_points: string[];
  action_items: ActionItem[];
  entertain_planned: boolean;
  documentation_confirmed: boolean;
  submitted_at: string;
};

type TripRow = {
  id: string;
  employee_id: string;
  trip_type: TripType;
  status: TripStatus;
  destination_city: string | null;
  purpose: string | null;
  start_date: string | null;
  end_date: string | null;
  transport_mode: string | null;
  estimated_total_cost: number | null;
  entertain_planned: boolean;
  estimated_entertain_amount: number | null;
  trip_date: string | null;
  out_time: string | null;
  return_time: string | null;
  destination_local: string | null;
  needs_surat_tugas: boolean;
  notes: string | null;
  decision_note: string | null;
  is_takeover: boolean;
  takeover_reason: string | null;
  surat_tugas_number: string | null;
  surat_tugas_issued_at: string | null;
  created_at: string;
  employee_no?: string;
  full_name?: string;
  position_name?: string | null;
  report: TripReport | null;
  meeting: TripMeeting | null;
  cash_advances: CashAdvance[];
  reimbursements: Reimbursement[];
};

type MyProfile = {
  full_name: string;
  employee_no: string;
  position_name: string | null;
  bank_name: string | null;
  bank_account_no: string | null;
  bank_account_name: string | null;
};

// V17.6: Moda Transportasi diminta dropdown (sebelumnya input teks bebas)
// supaya HCGA/karyawan tidak salah ketik dan datanya konsisten untuk
// direkap -- tetap disediakan opsi "Lainnya" + kolom isian bebas karena
// moda transportasi di lapangan bisa bermacam-macam (travel/rental, ojek
// online, dsb.) yang tidak tercakup daftar baku.
const TRANSPORT_MODE_OPTIONS = ["Pesawat", "Kereta Api", "Mobil Dinas", "Mobil Pribadi", "Bus", "Kapal Laut", "Lainnya"];

const NEW_LUAR_KOTA = {
  destination_city: "",
  purpose: "",
  start_date: "",
  end_date: "",
  transport_mode: "",
  transport_mode_other: "",
  estimated_total_cost: "",
  entertain_planned: false,
  estimated_entertain_amount: "",
  notes: "",
};
const NEW_LOKAL = {
  trip_date: "",
  out_time: "",
  return_time: "",
  destination_local: "",
  needs_surat_tugas: false,
  entertain_planned: false,
  estimated_entertain_amount: "",
  notes: "",
};

const STATUS_LABEL: Record<TripStatus, string> = { submitted: "Menunggu Persetujuan", approved: "Disetujui", rejected: "Ditolak", completed: "Selesai" };
const STATUS_BADGE: Record<TripStatus, string> = { submitted: "servis", approved: "aktif", rejected: "inuse", completed: "mine" };

function err(value: unknown): string {
  if (value instanceof Error) return value.message;
  if (value && typeof value === "object") {
    const x = value as Record<string, unknown>;
    return [x.message, x.details, x.hint].filter(Boolean).join(" · ") || JSON.stringify(value);
  }
  return String(value || "Terjadi kesalahan");
}
function fmtDate(value?: string | null): string {
  if (!value) return "-";
  const d = new Date(`${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
}
function fmtDateTime(value?: string | null): string {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("id-ID", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
function fmtMoney(value?: number | null): string {
  if (value == null) return "-";
  return `Rp ${Number(value).toLocaleString("id-ID")}`;
}
function money(value: string): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}
function linesToArray(text: string): string[] {
  return text.split("\n").map(s => s.trim()).filter(Boolean);
}
function arrayToLines(arr: string[] | undefined): string {
  return (arr || []).join("\n");
}

function tripLabel(t: TripRow): { title: string; date: string } {
  if (t.trip_type === "LUAR_KOTA") return { title: t.destination_city || "-", date: `${fmtDate(t.start_date)} – ${fmtDate(t.end_date)}` };
  return { title: t.destination_local || "-", date: fmtDate(t.trip_date) };
}

function CostItemsEditor({ items, onChange, readOnly }: { items: CostItem[]; onChange?: (next: CostItem[]) => void; readOnly?: boolean }) {
  const total = items.reduce((s, it) => s + (Number(it.amount) || 0), 0);
  return (
    <div className="dinas-cost-editor">
      {items.map((it, idx) => (
        <div className="dinas-cost-row" key={idx}>
          <input
            placeholder="Keterangan biaya"
            value={it.label}
            disabled={readOnly}
            onChange={e => onChange && onChange(items.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)))}
          />
          <input
            inputMode="numeric"
            placeholder="Nominal"
            value={formatThousands(it.amount ? String(it.amount) : "")}
            disabled={readOnly}
            onChange={e => onChange && onChange(items.map((x, i) => (i === idx ? { ...x, amount: money(unformatThousands(e.target.value)) } : x)))}
          />
          {!readOnly && (
            <button type="button" aria-label="Hapus" onClick={() => onChange && onChange(items.filter((_, i) => i !== idx))}>×</button>
          )}
        </div>
      ))}
      {!readOnly && (
        <button type="button" className="secondary-action" onClick={() => onChange && onChange([...items, { label: "", amount: 0 }])}>+ Tambah biaya</button>
      )}
      <div className="dinas-cost-total"><span>Total</span><b>{fmtMoney(total)}</b></div>
    </div>
  );
}

export default function TravelModule({ admin = false, director = false }: { admin?: boolean; director?: boolean }) {
  const [myProfile, setMyProfile] = useState<MyProfile | null>(null);
  const [myTrips, setMyTrips] = useState<TripRow[]>([]);
  const [hasEmployee, setHasEmployee] = useState(true);
  const [adminTrips, setAdminTrips] = useState<TripRow[]>([]);
  const [viewer, setViewer] = useState<{ is_admin: boolean; is_director: boolean }>({ is_admin: false, is_director: false });
  const isPanelUser = admin || director;
  const [tab, setTab] = useState<"saya" | "kelola">(isPanelUser ? "kelola" : "saya");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | TripStatus>("all");

  async function loadMine() {
    const { data, error } = await supabase.rpc("get_my_business_trips");
    if (error) {
      if (/belum terhubung/i.test(err(error))) { setHasEmployee(false); return; }
      setMessage(err(error));
      return;
    }
    setHasEmployee(true);
    const payload = (data || {}) as { profile: MyProfile; trips: TripRow[] };
    setMyProfile(payload.profile || null);
    setMyTrips(payload.trips || []);
  }
  async function loadAdmin() {
    if (!isPanelUser) return;
    const { data, error } = await supabase.rpc("get_business_trip_workspace");
    if (error) { setMessage(err(error)); return; }
    const payload = (data || {}) as { trips: TripRow[]; viewer: { is_admin: boolean; is_director: boolean } };
    setAdminTrips(payload.trips || []);
    setViewer(payload.viewer || { is_admin: false, is_director: false });
  }
  async function loadAll() {
    await Promise.all([loadMine(), loadAdmin()]);
  }
  useEffect(() => { void loadAll(); }, []);

  // ===== Ajukan baru =====
  const [newTripModal, setNewTripModal] = useState<null | TripType>(null);
  const [luarDraft, setLuarDraft] = useState(NEW_LUAR_KOTA);
  const [lokalDraft, setLokalDraft] = useState(NEW_LOKAL);

  function openNewTrip(type: TripType) {
    setLuarDraft(NEW_LUAR_KOTA);
    setLokalDraft(NEW_LOKAL);
    setMessage("");
    setNewTripModal(type);
  }
  async function submitNewTrip() {
    if (newTripModal === "LUAR_KOTA") {
      if (!luarDraft.destination_city.trim() || !luarDraft.purpose.trim() || !luarDraft.start_date || !luarDraft.end_date) {
        setMessage("Tujuan, maksud penugasan, dan tanggal berangkat/kembali wajib diisi."); return;
      }
      if (luarDraft.end_date < luarDraft.start_date) { setMessage("Tanggal kembali tidak boleh sebelum tanggal berangkat."); return; }
      if (luarDraft.transport_mode === "Lainnya" && !luarDraft.transport_mode_other.trim()) { setMessage("Sebutkan moda transportasi lainnya."); return; }
      setBusy(true);
      const resolvedTransportMode = luarDraft.transport_mode === "Lainnya" ? luarDraft.transport_mode_other.trim() : luarDraft.transport_mode;
      const { error } = await supabase.rpc("save_business_trip", {
        p_trip: {
          trip_type: "LUAR_KOTA",
          destination_city: luarDraft.destination_city.trim(),
          purpose: luarDraft.purpose.trim(),
          start_date: luarDraft.start_date,
          end_date: luarDraft.end_date,
          transport_mode: resolvedTransportMode || null,
          estimated_total_cost: luarDraft.estimated_total_cost || null,
          entertain_planned: luarDraft.entertain_planned,
          estimated_entertain_amount: luarDraft.entertain_planned ? (luarDraft.estimated_entertain_amount || null) : null,
          notes: luarDraft.notes.trim() || null,
        },
      });
      setBusy(false);
      if (error) { setMessage(err(error)); return; }
      setNewTripModal(null);
      setMessage("Pengajuan perjalanan dinas luar kota berhasil dikirim, menunggu persetujuan Direktur.");
      await loadAll();
    } else if (newTripModal === "LOKAL") {
      if (!lokalDraft.trip_date || !lokalDraft.out_time || !lokalDraft.destination_local.trim()) {
        setMessage("Tanggal, jam keluar, dan tujuan wajib diisi."); return;
      }
      setBusy(true);
      const { error } = await supabase.rpc("save_business_trip", {
        p_trip: {
          trip_type: "LOKAL",
          trip_date: lokalDraft.trip_date,
          out_time: lokalDraft.out_time,
          return_time: lokalDraft.return_time || null,
          destination_local: lokalDraft.destination_local.trim(),
          needs_surat_tugas: lokalDraft.needs_surat_tugas,
          entertain_planned: lokalDraft.entertain_planned,
          estimated_entertain_amount: lokalDraft.entertain_planned ? (lokalDraft.estimated_entertain_amount || null) : null,
          purpose: lokalDraft.destination_local.trim(),
          notes: lokalDraft.notes.trim() || null,
        },
      });
      setBusy(false);
      if (error) { setMessage(err(error)); return; }
      setNewTripModal(null);
      setMessage("Izin perjalanan dinas lokal berhasil dikirim, menunggu persetujuan Direktur.");
      await loadAll();
    }
  }

  // ===== Detail & aksi =====
  const [selected, setSelected] = useState<{ source: "mine" | "admin"; id: string } | null>(null);
  const selectedTrip: TripRow | null = useMemo(() => {
    if (!selected) return null;
    const list = selected.source === "mine" ? myTrips : adminTrips;
    return list.find(t => t.id === selected.id) || null;
  }, [selected, myTrips, adminTrips]);

  function openDetail(source: "mine" | "admin", id: string) { setMessage(""); setSelected({ source, id }); }
  function closeDetail() { setSelected(null); }

  // decision
  const [decisionNote, setDecisionNote] = useState("");
  const [takeoverReason, setTakeoverReason] = useState("");
  useEffect(() => { setDecisionNote(""); setTakeoverReason(""); }, [selected?.id]);

  async function decide(decision: "approved" | "rejected") {
    if (!selectedTrip) return;
    const needsTakeover = admin && !director;
    if (needsTakeover && !takeoverReason.trim()) { setMessage("Alasan pengambilalihan wajib diisi karena Direktur berhalangan."); return; }
    setBusy(true);
    const { error } = await supabase.rpc("decide_business_trip", {
      p_trip_id: selectedTrip.id,
      p_decision: decision,
      p_note: decisionNote.trim() || null,
      p_takeover_reason: needsTakeover ? takeoverReason.trim() : null,
    });
    setBusy(false);
    if (error) { setMessage(err(error)); return; }
    setMessage(decision === "approved" ? "Pengajuan disetujui." : "Pengajuan ditolak.");
    await loadAll();
  }

  // LPJ
  const [reportDraft, setReportDraft] = useState<{ activity_summary: string; obstacles: string; follow_up: string; documentation_photos: string[]; cost_items: CostItem[]; reconciliation: string }>({
    activity_summary: "", obstacles: "", follow_up: "", documentation_photos: [], cost_items: [], reconciliation: "",
  });
  const [reportUploading, setReportUploading] = useState(false);
  useEffect(() => {
    if (selectedTrip?.report) {
      setReportDraft({
        activity_summary: selectedTrip.report.activity_summary || "",
        obstacles: selectedTrip.report.obstacles || "",
        follow_up: selectedTrip.report.follow_up || "",
        documentation_photos: selectedTrip.report.documentation_photos || [],
        cost_items: selectedTrip.report.cost_items || [],
        reconciliation: selectedTrip.report.reconciliation || "",
      });
    } else if (selectedTrip) {
      setReportDraft({ activity_summary: "", obstacles: "", follow_up: "", documentation_photos: [], cost_items: [], reconciliation: "" });
    }
  }, [selected?.id]);

  async function uploadReportPhoto(file: File) {
    if (!selectedTrip) return;
    setReportUploading(true);
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `${selectedTrip.id}/lpj/${Date.now()}_${safeName}`;
    const { error } = await supabase.storage.from("dinas-files").upload(path, file, { upsert: true });
    setReportUploading(false);
    if (error) { setMessage(err(error)); return; }
    setReportDraft(prev => ({ ...prev, documentation_photos: [...prev.documentation_photos, path] }));
  }
  async function viewFile(path: string) {
    const { data, error } = await supabase.storage.from("dinas-files").createSignedUrl(path, 300);
    if (error || !data?.signedUrl) { setMessage(err(error) || "Gagal membuka berkas."); return; }
    window.open(data.signedUrl, "_blank");
  }

  async function submitReport() {
    if (!selectedTrip) return;
    if (!reportDraft.activity_summary.trim()) { setMessage("Ringkasan hasil kegiatan wajib diisi."); return; }
    setBusy(true);
    const { error } = await supabase.rpc("submit_business_trip_report", {
      p_trip_id: selectedTrip.id,
      p_report: {
        activity_summary: reportDraft.activity_summary.trim(),
        obstacles: reportDraft.obstacles.trim() || null,
        follow_up: reportDraft.follow_up.trim() || null,
        documentation_photos: reportDraft.documentation_photos,
        cost_items: reportDraft.cost_items,
        reconciliation: reportDraft.reconciliation || null,
      },
    });
    setBusy(false);
    if (error) { setMessage(err(error)); return; }
    setMessage("Laporan Perjalanan Dinas berhasil disimpan.");
    await loadAll();
  }

  // MoM
  const [meetingDraft, setMeetingDraft] = useState({
    meeting_date: "", meeting_time: "", location: "", attendees: "", discussion_points: "", action_items: "",
    entertain_planned: false, documentation_confirmed: false,
  });
  useEffect(() => {
    if (selectedTrip?.meeting) {
      const m = selectedTrip.meeting;
      setMeetingDraft({
        meeting_date: m.meeting_date || "", meeting_time: m.meeting_time || "", location: m.location || "",
        attendees: arrayToLines((m.attendees || []).map(a => a.name)), discussion_points: arrayToLines(m.discussion_points),
        action_items: arrayToLines((m.action_items || []).map(a => a.item)),
        entertain_planned: m.entertain_planned, documentation_confirmed: m.documentation_confirmed,
      });
    } else if (selectedTrip) {
      setMeetingDraft({ meeting_date: selectedTrip.trip_date || "", meeting_time: "", location: "", attendees: "", discussion_points: "", action_items: "", entertain_planned: false, documentation_confirmed: false });
    }
  }, [selected?.id]);

  async function submitMeeting() {
    if (!selectedTrip) return;
    setBusy(true);
    const { error } = await supabase.rpc("submit_business_trip_meeting", {
      p_trip_id: selectedTrip.id,
      p_meeting: {
        meeting_date: meetingDraft.meeting_date || null,
        meeting_time: meetingDraft.meeting_time || null,
        location: meetingDraft.location.trim() || null,
        attendees: linesToArray(meetingDraft.attendees).map(name => ({ name })),
        discussion_points: linesToArray(meetingDraft.discussion_points),
        action_items: linesToArray(meetingDraft.action_items).map(item => ({ item })),
        entertain_planned: meetingDraft.entertain_planned,
        documentation_confirmed: meetingDraft.documentation_confirmed,
      },
    });
    setBusy(false);
    if (error) { setMessage(err(error)); return; }
    setMessage("Minute of Meeting berhasil disimpan.");
    await loadAll();
  }

  // Cash Advance
  const [caDraft, setCaDraft] = useState({ amount_requested: "", payment_method: "TRANSFER", bank_name: "", bank_account_no: "", bank_account_name: "" });
  useEffect(() => {
    if (myProfile) setCaDraft(d => ({ ...d, bank_name: myProfile.bank_name || "", bank_account_no: myProfile.bank_account_no || "", bank_account_name: myProfile.bank_account_name || "" }));
  }, [myProfile, selected?.id]);
  async function submitCashAdvance() {
    if (!selectedTrip) return;
    const amt = money(caDraft.amount_requested);
    if (amt < 500000) { setMessage("Nominal Cash Advance minimum Rp 500.000."); return; }
    setBusy(true);
    const { error } = await supabase.rpc("request_cash_advance", {
      p_trip_id: selectedTrip.id,
      p_ca: { amount_requested: amt, payment_method: caDraft.payment_method, bank_name: caDraft.bank_name.trim() || null, bank_account_no: caDraft.bank_account_no.trim() || null, bank_account_name: caDraft.bank_account_name.trim() || null },
    });
    setBusy(false);
    if (error) { setMessage(err(error)); return; }
    setCaDraft({ amount_requested: "", payment_method: "TRANSFER", bank_name: myProfile?.bank_name || "", bank_account_no: myProfile?.bank_account_no || "", bank_account_name: myProfile?.bank_account_name || "" });
    setMessage("Pengajuan Cash Advance terkirim ke HCGA.");
    await loadAll();
  }
  async function decideCashAdvance(id: string, decision: "disbursed" | "rejected") {
    setBusy(true);
    const { error } = await supabase.rpc("decide_cash_advance", { p_ca_id: id, p_decision: decision });
    setBusy(false);
    if (error) { setMessage(err(error)); return; }
    setMessage(decision === "disbursed" ? "Cash Advance ditandai sudah dicairkan." : "Cash Advance ditolak.");
    await loadAll();
  }

  // Reimbursement
  const [reimbDraft, setReimbDraft] = useState<{ category: "PERJALANAN_DINAS" | "ENTERTAIN_KLIEN"; cost_items: CostItem[]; bank_name: string; bank_account_no: string; bank_account_name: string }>({
    category: "PERJALANAN_DINAS", cost_items: [], bank_name: "", bank_account_no: "", bank_account_name: "",
  });
  useEffect(() => {
    if (myProfile) setReimbDraft(d => ({ ...d, bank_name: myProfile.bank_name || "", bank_account_no: myProfile.bank_account_no || "", bank_account_name: myProfile.bank_account_name || "" }));
  }, [myProfile, selected?.id]);
  async function submitReimbursement() {
    if (!selectedTrip) return;
    const total = reimbDraft.cost_items.reduce((s, it) => s + (Number(it.amount) || 0), 0);
    if (!reimbDraft.cost_items.length || total <= 0) { setMessage("Tambahkan minimal satu rincian biaya."); return; }
    setBusy(true);
    const { error } = await supabase.rpc("submit_reimbursement", {
      p_trip_id: selectedTrip.id,
      p_reimb: { category: reimbDraft.category, cost_items: reimbDraft.cost_items, bank_name: reimbDraft.bank_name.trim() || null, bank_account_no: reimbDraft.bank_account_no.trim() || null, bank_account_name: reimbDraft.bank_account_name.trim() || null },
    });
    setBusy(false);
    if (error) { setMessage(err(error)); return; }
    setReimbDraft({ category: "PERJALANAN_DINAS", cost_items: [], bank_name: myProfile?.bank_name || "", bank_account_no: myProfile?.bank_account_no || "", bank_account_name: myProfile?.bank_account_name || "" });
    setMessage("Pengajuan reimbursement terkirim ke HCGA.");
    await loadAll();
  }
  async function decideReimbursement(id: string, decision: "paid" | "rejected") {
    setBusy(true);
    const { error } = await supabase.rpc("decide_reimbursement", { p_reimb_id: id, p_decision: decision });
    setBusy(false);
    if (error) { setMessage(err(error)); return; }
    setMessage(decision === "paid" ? "Reimbursement ditandai sudah dibayar." : "Reimbursement ditolak.");
    await loadAll();
  }
  async function approveEntertain(id: string) {
    setBusy(true);
    const { error } = await supabase.rpc("approve_entertain_reimbursement", { p_reimb_id: id });
    setBusy(false);
    if (error) { setMessage(err(error)); return; }
    setMessage("Entertain di atas Rp 1.000.000 disetujui Direktur.");
    await loadAll();
  }

  function cashAdvanceFormAvailable(t: TripRow): boolean {
    return t.trip_type === "LUAR_KOTA" && (!!t.estimated_total_cost || t.cash_advances.length > 0);
  }

  async function downloadCashAdvanceForm(t: TripRow) {
    // V17.7: dulu (V17.6) fungsi ini butuh 1 baris Cash Advance spesifik (ca)
    // dan tombolnya ada di tiap baris Cash Advance. Sekarang tombolnya
    // dipindah ke header (sejajar "Unduh Surat Tugas") dan aktif begitu ada
    // data biaya sama sekali -- kalau karyawan sudah pernah mengajukan Cash
    // Advance digital, pakai nominal pengajuan itu (paling akurat, dianggap
    // amountIsEstimate=false); kalau belum, jatuh ke angka estimasi awal
    // saat pengajuan dinas (amountIsEstimate=true) supaya formulir tetap
    // bisa dicetak lebih awal untuk keperluan permintaan dana ke Direktur.
    const latestCa = t.cash_advances.length > 0 ? t.cash_advances[t.cash_advances.length - 1] : null;
    setBusy(true);
    try {
      const blob = await buildCashAdvanceFormPdf({
        surat_tugas_number: t.surat_tugas_number,
        employee_name: t.full_name || myProfile?.full_name || "-",
        employee_no: t.employee_no || myProfile?.employee_no || "-",
        position_name: t.position_name || myProfile?.position_name || null,
        destination_city: t.destination_city,
        purpose: t.purpose,
        start_date: t.start_date,
        end_date: t.end_date,
        amount: latestCa ? latestCa.amount_requested : (t.estimated_total_cost || 0),
        amountIsEstimate: !latestCa,
        payment_method: latestCa ? latestCa.payment_method : null,
        bank_name: latestCa ? latestCa.bank_name : null,
        bank_account_no: latestCa ? latestCa.bank_account_no : null,
        bank_account_name: latestCa ? latestCa.bank_account_name : null,
        requested_at: latestCa ? latestCa.created_at : null,
        estimated_entertain_amount: t.entertain_planned ? t.estimated_entertain_amount : null,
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

  async function downloadSuratTugas(t: TripRow) {
    if (!t.surat_tugas_number) return;
    setBusy(true);
    try {
      const blob = await buildSuratTugasPdf({
        surat_tugas_number: t.surat_tugas_number,
        surat_tugas_issued_at: t.surat_tugas_issued_at,
        employee_name: t.full_name || myProfile?.full_name || "-",
        employee_no: t.employee_no || myProfile?.employee_no || "-",
        position_name: t.position_name || myProfile?.position_name || null,
        trip_type: t.trip_type,
        destination_city: t.destination_city,
        destination_local: t.destination_local,
        purpose: t.purpose,
        start_date: t.start_date,
        end_date: t.end_date,
        trip_date: t.trip_date,
        transport_mode: t.transport_mode,
        decided_by_name: null,
        decision_note: t.decision_note,
        is_takeover: t.is_takeover,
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

  const kelolaList = useMemo(() => (statusFilter === "all" ? adminTrips : adminTrips.filter(t => t.status === statusFilter)), [adminTrips, statusFilter]);
  const pendingCount = useMemo(() => adminTrips.filter(t => t.status === "submitted").length, [adminTrips]);

  return (
    <section className="fleet-module dinas-module">
      <div className="employee-titlebar">
        <div>
          <p className="eyebrow">PERJALANAN DINAS</p>
          <h1>Pengajuan &amp; persetujuan perjalanan dinas</h1>
          <p>Perjalanan dinas luar kota dan lokal disetujui oleh Direktur; HCGA dapat mengambil alih keputusan jika Direktur berhalangan. Lengkap dengan surat tugas, laporan, dan pertanggungjawaban biaya.</p>
        </div>
      </div>

      {message && <div className="fleet-message"><span>{message}</span><button type="button" onClick={() => setMessage("")} aria-label="Tutup">×</button></div>}

      {(hasEmployee || isPanelUser) && (
        <nav className="icon-tabs" aria-label="Bagian Perjalanan Dinas">
          {hasEmployee && (
            <button type="button" aria-label="Pengajuan Saya" className={`icon-tab${tab === "saya" ? " active" : ""}`} onClick={() => setTab("saya")}>
              <span className="icon-tab-circle amber" aria-hidden="true">🧳</span>
              <span className="icon-tab-tooltip">Pengajuan Saya · {myTrips.length}</span>
            </button>
          )}
          {isPanelUser && (
            <button type="button" aria-label="Kelola & Persetujuan" className={`icon-tab${tab === "kelola" ? " active" : ""}`} onClick={() => setTab("kelola")}>
              <span className="icon-tab-circle navy" aria-hidden="true">📋</span>
              <span className="icon-tab-tooltip">Kelola &amp; Persetujuan{pendingCount ? ` · ${pendingCount} menunggu` : ""}</span>
            </button>
          )}
        </nav>
      )}

      {tab === "saya" && hasEmployee && (
        <section className="fleet-panel">
          <div className="fleet-panel-toolbar">
            <span>{myTrips.length} pengajuan</span>
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" className="secondary-action" onClick={() => openNewTrip("LUAR_KOTA")}>+ Luar Kota</button>
              <button type="button" className="primary-action" onClick={() => openNewTrip("LOKAL")}>+ Lokal</button>
            </div>
          </div>
          <div className="ovm-history-table-wrap">
            <table className="ovm-history-table">
              <thead><tr><th>Jenis</th><th>Tujuan</th><th>Tanggal</th><th>Status</th><th>Surat Tugas</th><th></th></tr></thead>
              <tbody>
                {myTrips.map(t => {
                  const lbl = tripLabel(t);
                  return (
                    <tr key={t.id}>
                      <td>{t.trip_type === "LUAR_KOTA" ? "Luar Kota" : "Lokal"}</td>
                      <td><b>{lbl.title}</b><br /><small>{t.purpose}</small></td>
                      <td>{lbl.date}</td>
                      <td><span className={`ovm-vehicle-badge ${STATUS_BADGE[t.status]}`}>{STATUS_LABEL[t.status]}</span></td>
                      <td>{t.surat_tugas_number || "-"}</td>
                      <td>
                        <button type="button" className="ovm-row-icon-btn" aria-label="Lihat detail" onClick={() => openDetail("mine", t.id)}>
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></svg>
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {!myTrips.length && <tr><td colSpan={6} className="ess-empty">Belum ada pengajuan perjalanan dinas.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "kelola" && isPanelUser && (
        <section className="fleet-panel">
          <div className="fleet-panel-filters">
            <div className="fleet-status-toggle">
              {(["all", "submitted", "approved", "rejected", "completed"] as const).map(s => (
                <button key={s} type="button" className={statusFilter === s ? "active" : ""} onClick={() => setStatusFilter(s)}>
                  {s === "all" ? "Semua" : STATUS_LABEL[s]}
                </button>
              ))}
            </div>
          </div>
          <div className="ovm-history-table-wrap">
            <table className="ovm-history-table">
              <thead><tr><th>Karyawan</th><th>Jenis</th><th>Tujuan</th><th>Tanggal</th><th>Status</th><th>Surat Tugas</th><th></th></tr></thead>
              <tbody>
                {kelolaList.map(t => {
                  const lbl = tripLabel(t);
                  return (
                    <tr key={t.id}>
                      <td><b>{t.full_name}</b><br /><small>{t.employee_no} · {t.position_name}</small></td>
                      <td>{t.trip_type === "LUAR_KOTA" ? "Luar Kota" : "Lokal"}</td>
                      <td><b>{lbl.title}</b><br /><small>{t.purpose}</small></td>
                      <td>{lbl.date}</td>
                      <td><span className={`ovm-vehicle-badge ${STATUS_BADGE[t.status]}`}>{STATUS_LABEL[t.status]}</span>{t.is_takeover && <><br /><small>Diambil alih HCGA</small></>}</td>
                      <td>{t.surat_tugas_number || "-"}</td>
                      <td>
                        <button type="button" className="ovm-row-icon-btn" aria-label="Lihat detail" onClick={() => openDetail("admin", t.id)}>
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></svg>
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {!kelolaList.length && <tr><td colSpan={7} className="ess-empty">Tidak ada pengajuan pada filter ini.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {newTripModal && (
        <div className="modal-backdrop">
          <div className="ovm-vehicle-modal">
            <header>
              <div><p>PENGAJUAN BARU</p><h2>{newTripModal === "LUAR_KOTA" ? "Perjalanan Dinas Luar Kota" : "Izin Perjalanan Dinas Lokal"}</h2></div>
              <button type="button" aria-label="Tutup" onClick={() => setNewTripModal(null)}>×</button>
            </header>
            <main>
              {newTripModal === "LUAR_KOTA" ? (
                <>
                  <label>Tujuan / Kota Lokasi*<input value={luarDraft.destination_city} onChange={e => setLuarDraft({ ...luarDraft, destination_city: e.target.value })} placeholder="Contoh: Balikpapan" /></label>
                  <label>Maksud Penugasan*<textarea value={luarDraft.purpose} onChange={e => setLuarDraft({ ...luarDraft, purpose: e.target.value })} placeholder="Tujuan/keperluan perjalanan dinas" /></label>
                  <div className="form-grid">
                    <label>Tanggal Berangkat*<input type="date" value={luarDraft.start_date} onChange={e => setLuarDraft({ ...luarDraft, start_date: e.target.value })} /></label>
                    <label>Tanggal Kembali*<input type="date" value={luarDraft.end_date} min={luarDraft.start_date || undefined} onChange={e => setLuarDraft({ ...luarDraft, end_date: e.target.value })} /></label>
                  </div>
                  <label>Moda Transportasi
                    <select value={luarDraft.transport_mode} onChange={e => setLuarDraft({ ...luarDraft, transport_mode: e.target.value })}>
                      <option value="">Pilih moda transportasi</option>
                      {TRANSPORT_MODE_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                    </select>
                  </label>
                  {luarDraft.transport_mode === "Lainnya" && (
                    <label>Sebutkan Moda Transportasi*<input value={luarDraft.transport_mode_other} onChange={e => setLuarDraft({ ...luarDraft, transport_mode_other: e.target.value })} placeholder="Contoh: Travel/rental, ojek online, dsb." /></label>
                  )}
                  <label>Estimasi Total Biaya (opsional)<input inputMode="numeric" value={formatThousands(luarDraft.estimated_total_cost)} onChange={e => setLuarDraft({ ...luarDraft, estimated_total_cost: unformatThousands(e.target.value) })} placeholder="Contoh: 3.000.000" /></label>
                  <label className="dinas-checkbox-row">
                    <input type="checkbox" checked={luarDraft.entertain_planned} onChange={e => setLuarDraft({ ...luarDraft, entertain_planned: e.target.checked })} />
                    <span>Ada rencana entertain klien</span>
                  </label>
                  {luarDraft.entertain_planned && (
                    <label>Estimasi Biaya Entertain<input inputMode="numeric" value={formatThousands(luarDraft.estimated_entertain_amount)} onChange={e => setLuarDraft({ ...luarDraft, estimated_entertain_amount: unformatThousands(e.target.value) })} placeholder="Contoh: 500.000" /></label>
                  )}
                  <label>Catatan (opsional)<textarea value={luarDraft.notes} onChange={e => setLuarDraft({ ...luarDraft, notes: e.target.value })} /></label>
                </>
              ) : (
                <>
                  <label>Tujuan*<input value={lokalDraft.destination_local} onChange={e => setLokalDraft({ ...lokalDraft, destination_local: e.target.value })} placeholder="Contoh: Kantor klien, Bank, dsb." /></label>
                  <div className="form-grid">
                    <label>Tanggal*<input type="date" value={lokalDraft.trip_date} onChange={e => setLokalDraft({ ...lokalDraft, trip_date: e.target.value })} /></label>
                    <label>Jam Keluar*<input type="time" value={lokalDraft.out_time} onChange={e => setLokalDraft({ ...lokalDraft, out_time: e.target.value })} /></label>
                  </div>
                  <label>Jam Kembali (opsional — kosongkan jika langsung pulang)<input type="time" value={lokalDraft.return_time} onChange={e => setLokalDraft({ ...lokalDraft, return_time: e.target.value })} /></label>
                  <label className="dinas-checkbox-row">
                    <input type="checkbox" checked={lokalDraft.needs_surat_tugas} onChange={e => setLokalDraft({ ...lokalDraft, needs_surat_tugas: e.target.checked })} />
                    <span>Lengkapi Surat Tugas &amp; bukti kunjungan</span>
                  </label>
                  <label className="dinas-checkbox-row">
                    <input type="checkbox" checked={lokalDraft.entertain_planned} onChange={e => setLokalDraft({ ...lokalDraft, entertain_planned: e.target.checked })} />
                    <span>Ada rencana entertain klien</span>
                  </label>
                  {lokalDraft.entertain_planned && (
                    <label>Estimasi Biaya Entertain<input inputMode="numeric" value={formatThousands(lokalDraft.estimated_entertain_amount)} onChange={e => setLokalDraft({ ...lokalDraft, estimated_entertain_amount: unformatThousands(e.target.value) })} placeholder="Contoh: 500.000" /></label>
                  )}
                  <label>Catatan (opsional)<textarea value={lokalDraft.notes} onChange={e => setLokalDraft({ ...lokalDraft, notes: e.target.value })} /></label>
                </>
              )}
            </main>
            <footer>
              <button type="button" onClick={() => setNewTripModal(null)}>Batal</button>
              <button type="button" className="primary-action" disabled={busy} onClick={() => void submitNewTrip()}>{busy ? "Mengirim…" : "Kirim Pengajuan"}</button>
            </footer>
          </div>
        </div>
      )}

      {selectedTrip && (
        <div className="modal-backdrop">
          <div className="ovm-detail-modal dinas-detail-modal">
            <header>
              <div>
                <p>{selectedTrip.trip_type === "LUAR_KOTA" ? "PERJALANAN DINAS LUAR KOTA" : "IZIN PERJALANAN DINAS LOKAL"}</p>
                <h2>{tripLabel(selectedTrip).title}</h2>
                <span>{selected?.source === "admin" ? `${selectedTrip.full_name} · ` : ""}{selectedTrip.purpose}</span>
              </div>
              <div className="ovm-detail-header-actions">
                {selectedTrip.surat_tugas_number && (
                  <button type="button" className="secondary-action" disabled={busy} onClick={() => void downloadSuratTugas(selectedTrip)}>
                    {busy ? "Menyiapkan…" : `Unduh Surat Tugas`}
                  </button>
                )}
                {selectedTrip.surat_tugas_number && cashAdvanceFormAvailable(selectedTrip) && (
                  <button type="button" className="secondary-action" disabled={busy} onClick={() => void downloadCashAdvanceForm(selectedTrip)}>
                    {busy ? "Menyiapkan…" : `Unduh Form Cash Advance`}
                  </button>
                )}
                <button type="button" aria-label="Tutup" onClick={closeDetail}>×</button>
              </div>
            </header>
            <main>
              <div className="ovm-detail-grid">
                <article><span>Status</span><b><span className={`ovm-vehicle-badge ${STATUS_BADGE[selectedTrip.status]}`}>{STATUS_LABEL[selectedTrip.status]}</span></b></article>
                <article><span>Tanggal</span><b>{tripLabel(selectedTrip).date}</b></article>
                <article><span>No. Surat Tugas</span><b>{selectedTrip.surat_tugas_number || "-"}</b></article>
                <article><span>Diajukan</span><b>{fmtDateTime(selectedTrip.created_at)}</b></article>
              </div>

              {selectedTrip.trip_type === "LUAR_KOTA" ? (
                <div className="dinas-info-block">
                  <p><span>Moda transportasi</span><b>{selectedTrip.transport_mode || "-"}</b></p>
                  <p><span>Estimasi biaya</span><b>{fmtMoney(selectedTrip.estimated_total_cost)}</b></p>
                  {selectedTrip.entertain_planned && <p><span>Estimasi entertain</span><b>{fmtMoney(selectedTrip.estimated_entertain_amount)}</b></p>}
                  {selectedTrip.notes && <p><span>Catatan</span><b>{selectedTrip.notes}</b></p>}
                </div>
              ) : (
                <div className="dinas-info-block">
                  <p><span>Jam keluar</span><b>{selectedTrip.out_time || "-"}</b></p>
                  <p><span>Jam kembali</span><b>{selectedTrip.return_time || "Langsung pulang ke rumah"}</b></p>
                  <p><span>Surat tugas &amp; bukti kunjungan</span><b>{selectedTrip.needs_surat_tugas ? "Diperlukan" : "Tidak diperlukan"}</b></p>
                  {selectedTrip.entertain_planned && <p><span>Estimasi entertain</span><b>{fmtMoney(selectedTrip.estimated_entertain_amount)}</b></p>}
                  {selectedTrip.notes && <p><span>Catatan</span><b>{selectedTrip.notes}</b></p>}
                </div>
              )}

              {selectedTrip.status !== "submitted" && selectedTrip.decision_note && (
                <div className="dinas-info-block"><p><span>Catatan keputusan</span><b>{selectedTrip.decision_note}</b></p>{selectedTrip.is_takeover && <p><span>Alasan ambil alih HCGA</span><b>{selectedTrip.takeover_reason}</b></p>}</div>
              )}

              {/* ===== Keputusan (admin/direktur) ===== */}
              {selected?.source === "admin" && selectedTrip.status === "submitted" && (admin || director) && (
                <section className="dinas-action-section">
                  <h3>Keputusan</h3>
                  <p className="dinas-approver-note">
                    {director ? "Anda memutuskan sebagai Direktur." : "Persetujuan utama ada di Direktur. Anda (HCGA) mengambil alih keputusan ini karena Direktur berhalangan."}
                  </p>
                  {admin && !director && (
                    <label>Alasan pengambilalihan (Direktur berhalangan)*<textarea value={takeoverReason} onChange={e => setTakeoverReason(e.target.value)} placeholder="Contoh: Direktur sedang cuti/dinas luar" /></label>
                  )}
                  <label>Catatan (opsional)<textarea value={decisionNote} onChange={e => setDecisionNote(e.target.value)} /></label>
                  <div className="dinas-action-buttons">
                    <button type="button" className="secondary-action" disabled={busy} onClick={() => void decide("rejected")}>Tolak</button>
                    <button type="button" className="primary-action" disabled={busy} onClick={() => void decide("approved")}>Setujui</button>
                  </div>
                </section>
              )}

              {/* ===== Cash Advance (LUAR_KOTA) ===== */}
              {selectedTrip.trip_type === "LUAR_KOTA" && selectedTrip.status !== "submitted" && (
                <section className="dinas-action-section">
                  <h3>Cash Advance</h3>
                  {selectedTrip.cash_advances.map(ca => (
                    <div className="dinas-subitem" key={ca.id}>
                      <p><b>{fmtMoney(ca.amount_requested)}</b> · {ca.payment_method === "TRANSFER" ? `${ca.bank_name || "-"} ${ca.bank_account_no || ""}` : "Tunai"}</p>
                      <span className={`ovm-vehicle-badge ${ca.status === "disbursed" ? "aktif" : ca.status === "rejected" ? "inuse" : "servis"}`}>{ca.status === "disbursed" ? "Sudah dicairkan" : ca.status === "rejected" ? "Ditolak" : "Menunggu diproses"}</span>
                      {selected?.source === "admin" && admin && ca.status === "submitted" && (
                        <div className="dinas-action-buttons">
                          <button type="button" className="secondary-action" disabled={busy} onClick={() => void decideCashAdvance(ca.id, "rejected")}>Tolak</button>
                          <button type="button" className="primary-action" disabled={busy} onClick={() => void decideCashAdvance(ca.id, "disbursed")}>Tandai Cair</button>
                        </div>
                      )}
                    </div>
                  ))}
                  {selected?.source === "mine" && selectedTrip.status === "approved" && (
                    <div className="dinas-form-block">
                      <label>Nominal diajukan (min Rp 500.000)*<input inputMode="numeric" value={formatThousands(caDraft.amount_requested)} onChange={e => setCaDraft({ ...caDraft, amount_requested: unformatThousands(e.target.value) })} placeholder="Contoh: 1.500.000" /></label>
                      <label>Metode pembayaran
                        <select value={caDraft.payment_method} onChange={e => setCaDraft({ ...caDraft, payment_method: e.target.value })}>
                          <option value="TRANSFER">Transfer bank</option>
                          <option value="TUNAI">Tunai</option>
                        </select>
                      </label>
                      {caDraft.payment_method === "TRANSFER" && (
                        <div className="form-grid">
                          <label>Nama bank<input value={caDraft.bank_name} onChange={e => setCaDraft({ ...caDraft, bank_name: e.target.value })} /></label>
                          <label>No. rekening<input value={caDraft.bank_account_no} onChange={e => setCaDraft({ ...caDraft, bank_account_no: e.target.value })} /></label>
                        </div>
                      )}
                      <button type="button" className="primary-action" disabled={busy} onClick={() => void submitCashAdvance()}>{busy ? "Mengirim…" : "Ajukan Cash Advance"}</button>
                    </div>
                  )}
                </section>
              )}

              {/* ===== LPJ (LUAR_KOTA) ===== */}
              {selectedTrip.trip_type === "LUAR_KOTA" && (selectedTrip.status === "approved" || selectedTrip.status === "completed") && (
                <section className="dinas-action-section">
                  <h3>Laporan Perjalanan Dinas (LPJ)</h3>
                  {selected?.source === "mine" ? (
                    <div className="dinas-form-block">
                      <label>Ringkasan hasil kegiatan*<textarea value={reportDraft.activity_summary} onChange={e => setReportDraft({ ...reportDraft, activity_summary: e.target.value })} placeholder="Hasil meeting/pekerjaan yang dilakukan" /></label>
                      <label>Kendala (opsional)<textarea value={reportDraft.obstacles} onChange={e => setReportDraft({ ...reportDraft, obstacles: e.target.value })} /></label>
                      <label>Tindak lanjut (opsional)<textarea value={reportDraft.follow_up} onChange={e => setReportDraft({ ...reportDraft, follow_up: e.target.value })} /></label>
                      <div className="dinas-photo-row">
                        {reportDraft.documentation_photos.map(p => (
                          <span className="ovm-photo-chip" key={p}>
                            <button type="button" onClick={() => void viewFile(p)}>📷 Dokumentasi</button>
                            <button type="button" className="ovm-photo-remove" aria-label="Hapus" onClick={() => setReportDraft(prev => ({ ...prev, documentation_photos: prev.documentation_photos.filter(x => x !== p) }))}>×</button>
                          </span>
                        ))}
                        <label className="ovm-photo-add">
                          {reportUploading ? "Mengunggah…" : "+ Tambah dokumentasi"}
                          <input type="file" accept="image/*" hidden disabled={reportUploading} onChange={e => { const f = e.target.files?.[0]; if (f) void uploadReportPhoto(f); e.target.value = ""; }} />
                        </label>
                      </div>
                      <p className="dinas-subhead">Rincian biaya realisasi</p>
                      <CostItemsEditor items={reportDraft.cost_items} onChange={items => setReportDraft({ ...reportDraft, cost_items: items })} />
                      <label>Rekonsiliasi dengan Cash Advance
                        <select value={reportDraft.reconciliation} onChange={e => setReportDraft({ ...reportDraft, reconciliation: e.target.value })}>
                          <option value="">Belum ditentukan</option>
                          <option value="RETURN_TO_COMPANY">Sisa dikembalikan ke perusahaan</option>
                          <option value="REIMBURSE_EMPLOYEE">Kekurangan direimburse ke karyawan</option>
                        </select>
                      </label>
                      <button type="button" className="primary-action" disabled={busy} onClick={() => void submitReport()}>{busy ? "Menyimpan…" : selectedTrip.report ? "Perbarui LPJ" : "Kirim LPJ"}</button>
                    </div>
                  ) : selectedTrip.report ? (
                    <div className="dinas-subitem">
                      <p><b>Ringkasan:</b> {selectedTrip.report.activity_summary}</p>
                      {selectedTrip.report.obstacles && <p><b>Kendala:</b> {selectedTrip.report.obstacles}</p>}
                      {selectedTrip.report.follow_up && <p><b>Tindak lanjut:</b> {selectedTrip.report.follow_up}</p>}
                      <p><b>Total realisasi:</b> {fmtMoney(selectedTrip.report.total_realized_cost)} · <b>CA diterima:</b> {fmtMoney(selectedTrip.report.cash_advance_received)}</p>
                      {selectedTrip.report.documentation_photos?.length > 0 && (
                        <div className="dinas-photo-row">{selectedTrip.report.documentation_photos.map(p => <span className="ovm-photo-chip" key={p}><button type="button" onClick={() => void viewFile(p)}>📷 Lihat</button></span>)}</div>
                      )}
                    </div>
                  ) : (
                    <p className="ess-empty">Belum diisi karyawan.</p>
                  )}
                </section>
              )}

              {/* ===== MoM (LOKAL) ===== */}
              {selectedTrip.trip_type === "LOKAL" && (selectedTrip.status === "approved" || selectedTrip.status === "completed") && (
                <section className="dinas-action-section">
                  <h3>Minute of Meeting</h3>
                  {selected?.source === "mine" ? (
                    <div className="dinas-form-block">
                      <div className="form-grid">
                        <label>Tanggal<input type="date" value={meetingDraft.meeting_date} onChange={e => setMeetingDraft({ ...meetingDraft, meeting_date: e.target.value })} /></label>
                        <label>Jam<input type="time" value={meetingDraft.meeting_time} onChange={e => setMeetingDraft({ ...meetingDraft, meeting_time: e.target.value })} /></label>
                      </div>
                      <label>Lokasi<input value={meetingDraft.location} onChange={e => setMeetingDraft({ ...meetingDraft, location: e.target.value })} /></label>
                      <label>Peserta (satu nama per baris)<textarea value={meetingDraft.attendees} onChange={e => setMeetingDraft({ ...meetingDraft, attendees: e.target.value })} /></label>
                      <label>Poin pembahasan (satu poin per baris)<textarea value={meetingDraft.discussion_points} onChange={e => setMeetingDraft({ ...meetingDraft, discussion_points: e.target.value })} /></label>
                      <label>Tindak lanjut (satu per baris)<textarea value={meetingDraft.action_items} onChange={e => setMeetingDraft({ ...meetingDraft, action_items: e.target.value })} /></label>
                      <label className="dinas-checkbox-row"><input type="checkbox" checked={meetingDraft.documentation_confirmed} onChange={e => setMeetingDraft({ ...meetingDraft, documentation_confirmed: e.target.checked })} /><span>Dokumentasi/bukti kunjungan sudah dilengkapi</span></label>
                      <button type="button" className="primary-action" disabled={busy} onClick={() => void submitMeeting()}>{busy ? "Menyimpan…" : selectedTrip.meeting ? "Perbarui MoM" : "Kirim MoM"}</button>
                    </div>
                  ) : selectedTrip.meeting ? (
                    <div className="dinas-subitem">
                      <p><b>Lokasi:</b> {selectedTrip.meeting.location || "-"} · {fmtDate(selectedTrip.meeting.meeting_date)} {selectedTrip.meeting.meeting_time || ""}</p>
                      <p><b>Peserta:</b> {(selectedTrip.meeting.attendees || []).map(a => a.name).join(", ") || "-"}</p>
                      <p><b>Pembahasan:</b> {(selectedTrip.meeting.discussion_points || []).join("; ") || "-"}</p>
                      <p><b>Tindak lanjut:</b> {(selectedTrip.meeting.action_items || []).map(a => a.item).join("; ") || "-"}</p>
                    </div>
                  ) : (
                    <p className="ess-empty">Belum diisi karyawan.</p>
                  )}
                </section>
              )}

              {/* ===== Reimbursement (semua jenis, setelah approved) ===== */}
              {(selectedTrip.status === "approved" || selectedTrip.status === "completed") && (
                <section className="dinas-action-section">
                  <h3>Reimbursement{selectedTrip.trip_type === "LOKAL" ? " / Pertanggungjawaban Entertain" : ""}</h3>
                  {selectedTrip.reimbursements.map(r => (
                    <div className="dinas-subitem" key={r.id}>
                      <p><b>{r.category === "ENTERTAIN_KLIEN" ? "Entertain Klien" : "Perjalanan Dinas"}</b> · {fmtMoney(r.total_amount)}</p>
                      <span className={`ovm-vehicle-badge ${r.status === "paid" ? "aktif" : r.status === "rejected" ? "inuse" : "servis"}`}>{r.status === "paid" ? "Sudah dibayar" : r.status === "rejected" ? "Ditolak" : r.status === "approved" ? "Disetujui Direktur" : "Menunggu diproses"}</span>
                      {r.requires_director_approval && !r.director_approved && <small> · Menunggu persetujuan Direktur (&gt; Rp 1.000.000)</small>}
                      {selected?.source === "admin" && director && r.requires_director_approval && !r.director_approved && (
                        <div className="dinas-action-buttons"><button type="button" className="primary-action" disabled={busy} onClick={() => void approveEntertain(r.id)}>Setujui (Direktur)</button></div>
                      )}
                      {selected?.source === "admin" && admin && (r.status === "submitted" || r.status === "approved") && (!r.requires_director_approval || r.director_approved) && (
                        <div className="dinas-action-buttons">
                          <button type="button" className="secondary-action" disabled={busy} onClick={() => void decideReimbursement(r.id, "rejected")}>Tolak</button>
                          <button type="button" className="primary-action" disabled={busy} onClick={() => void decideReimbursement(r.id, "paid")}>Tandai Dibayar</button>
                        </div>
                      )}
                    </div>
                  ))}
                  {selected?.source === "mine" && (
                    <div className="dinas-form-block">
                      <label>Kategori
                        <select value={reimbDraft.category} onChange={e => setReimbDraft({ ...reimbDraft, category: e.target.value as any })}>
                          <option value="PERJALANAN_DINAS">Biaya perjalanan dinas</option>
                          {selectedTrip.trip_type === "LOKAL" && <option value="ENTERTAIN_KLIEN">Entertain klien</option>}
                        </select>
                      </label>
                      <CostItemsEditor items={reimbDraft.cost_items} onChange={items => setReimbDraft({ ...reimbDraft, cost_items: items })} />
                      <div className="form-grid">
                        <label>Nama bank<input value={reimbDraft.bank_name} onChange={e => setReimbDraft({ ...reimbDraft, bank_name: e.target.value })} /></label>
                        <label>No. rekening<input value={reimbDraft.bank_account_no} onChange={e => setReimbDraft({ ...reimbDraft, bank_account_no: e.target.value })} /></label>
                      </div>
                      <button type="button" className="primary-action" disabled={busy} onClick={() => void submitReimbursement()}>{busy ? "Mengirim…" : "Ajukan Reimbursement"}</button>
                    </div>
                  )}
                </section>
              )}
            </main>
          </div>
        </div>
      )}
    </section>
  );
}
