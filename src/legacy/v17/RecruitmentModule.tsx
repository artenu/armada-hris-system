"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "./supabase";
import { buildBiodataPdfBlob, fieldDate } from "../../lib/documents/biodataPdf";
import { buildTestReportPdfBlob, type TestReportModuleResult } from "../../lib/documents/testReportPdf";
import PdfBiodataViewer from "../../components/PdfBiodataViewer";
import { formatThousands, unformatThousands } from "../../lib/formatNumber";
import { CandidateDomicileAddressFields, YesNoQuestion, PTKP_OPTIONS, type CandidateDomicileAddress } from "./candidateAddressFields";
import { buildOfferingLetterPaktaDocx, DEFAULT_REMUNERATION_ITEMS, DEFAULT_SAVINGS_DEDUCTION, type RemunerationItem } from "../../lib/documents/offeringLetterDocx";

// ============================================================
// Rekrutmen - V17.0 (V17.1: perbaikan bug Biodata/tautan mandiri/pewawancara
// HCGA, lihat migrasi pgcrypto & hcga_employee_options_position_name di
// bawah. V17.2: migrasi pgcrypto V17.1 ternyata belum benar-benar menutup
// bug tautan -- lihat 20260918100000_fix_pgcrypto_search_path_v172_real.sql.
// V17.3: base URL tautan isi mandiri ternyata hardcoded ke domain yang
// tidak resolve (ass.armadagroup.co.id) -- diganti window.location.origin,
// plus tombol Salin Tautan. V17.4: refresh via onChanged() dari dalam panel
// detail kandidat (ScoringPanel dkk) memicu layar loading PENUH yang
// unmount seluruh dashboard, me-reset tab detail balik ke "Biodata" tiap
// blur field -- lihat parameter `silent` pada load()). V17.5: Penilaian
// Interview belum menghitung & menyarankan rekomendasi otomatis dari skor --
// H/T/NA/Grade hanya dihitung server-side SAAT finalisasi, dan dropdown
// "Rekomendasi Pewawancara" default ke literal "direkomendasikan" tanpa
// terhubung ke nilai sama sekali. Ditambahkan computeInterviewAssessment()
// (meniru persis rumus finalize_hcga_recruitment_interview & grid resmi
// D.2 FR.HCGA.01.03: NA=H*0.4+T*0.6, grade dari ambang 85/70/60/40,
// wajib semua aspek >=3 baru grade A/B boleh direkomendasikan) untuk
// pratinjau LIVE sebelum finalisasi + auto-isi dropdown rekomendasi
// (tetap bisa diubah manual, form resmi mengizinkan penyimpangan dari
// grade asalkan didokumentasikan di catatan tindak lanjut): menu tersendiri
// (dikembangkan dari HCGA Command Center), mengikuti field resmi
// FR.HCGA.01.01-01.06. Lihat migrasi
// 20260918090000_recruitment_expansion_standalone_v17.sql untuk skema & RPC.
// ============================================================

type StatusEntry = { id: string; status: string; status_date: string; note: string | null; created_at: string };
type ScoreEntry = { id: string; rater_type: "hcga" | "user"; aspect_key: string; aspect_label: string; score: number | null; evidence_text: string | null };
type InterviewInfo = {
  id: string; interview_date: string | null; status: "in_progress" | "completed";
  hcga_interviewer_id: string | null; hcga_interviewer_name: string | null;
  user_interviewer_id: string | null; user_interviewer_name: string | null;
  recommendation: string | null; followup_note: string | null;
  h_score: number | null; t_score: number | null; na_score: number | null; grade: string | null; mandatory_met: boolean | null;
  finalized_at: string | null; scores: ScoreEntry[];
} | null;
type ChecklistEntry = { id: string; document_name: string; status: "lengkap" | "belum" | "na"; note: string | null; checked_at: string | null; checked_by: string | null };
type CandidateProfile = {
  id: string; birth_place: string | null; birth_date: string | null; id_number: string | null; domicile_address: string | null;
  domicile_street_address: string | null; domicile_province_code: string | null; domicile_city_code: string | null;
  domicile_district_code: string | null; domicile_village_code: string | null; domicile_postal_code: string | null;
  marital_status_admin: string | null; email: string | null;
  gender: string | null; npwp_number: string | null; ptkp_status: string | null;
  bank_name: string | null; bank_account_no: string | null; bank_account_name: string | null;
  screen_willing_mon_sat: boolean | null; screen_domicile_jakbar: boolean | null;
  screen_willing_relocate: boolean | null; screen_bound_other_contract: boolean | null;
  family_members: { hubungan: string; nama: string; usia: string; pendidikan: string; pekerjaan: string }[];
  education_history: { jenjang: string; institusi: string; jurusan: string; tahun_lulus: string; nilai: string }[];
  work_experience: { perusahaan: string; jabatan: string; periode: string; alasan_keluar: string }[];
  courses_certifications: { bidang: string; penyelenggara: string; sertifikasi: string; tahun: string }[];
  personality_traits: { kekuatan: string; area_pengembangan: string }[];
  skills_text: string | null;
  ref_work_name: string | null; ref_work_phone: string | null; ref_work_institution: string | null; ref_work_relation: string | null;
  ref_prof_name: string | null; ref_prof_phone: string | null; ref_prof_institution: string | null; ref_prof_relation: string | null;
  salary_expectation: number | null; source_of_info: string | null; work_readiness: string | null; current_status: string | null;
  filled_by: "hcga" | "candidate_self"; self_fill_token: string | null; self_fill_expires_at: string | null; submitted_at: string | null;
} | null;
type InterviewLetter = {
  id: string; letter_no: string; letter_date: string; test_type: string | null; schedule_at: string | null;
  timezone_label: string | null; location_or_link: string | null; hcga_contact: string | null;
  required_documents: string[] | null; issued_by_employee_id: string | null;
} | null;
type OfferingLetter = {
  id: string; letter_no: string; letter_date: string; position_title: string | null; department_id: string | null;
  employment_relationship: "pkwt" | "pkwtt" | null; pkwt_duration: string | null;
  base_salary: number | null; allowance_note: string | null; join_date: string | null; work_location: string | null;
  confirmation_deadline: string | null; hcga_contact: string | null; issued_by_employee_id: string | null;
  candidate_response: string | null;
  // V17.31: remunerasi custom (line items) + atasan langsung + snapshot
  // entitas, dipakai mengisi docx FR.HCGA.01.06 -- lihat offeringLetterDocx.ts.
  remuneration_items: { label: string; amount: string; note: string }[] | null;
  savings_deduction: number | null; direct_supervisor_name: string | null;
  entity_code: string | null; entity_name: string | null;
} | null;
// Modul Test (V17.17) -- lihat migration 20260923120000_recruitment_test_module_v18.sql.
// `result` bentuknya beda tergantung module_key: eq/gca/sta -> {overall, domains},
// wpi -> {ipsative:true, dominant, domains}. Skor SELALU dihitung di server
// (score_hcga_recruitment_test), tidak pernah dihitung ulang di klien.
type TestResultDomain = { key: string; label: string; score: number };
type TestResult =
  | { overall: number; domains: TestResultDomain[]; ipsative?: undefined }
  | { ipsative: true; dominant: TestResultDomain; domains: TestResultDomain[] };
type TestAssignment = {
  id: string; mode: "online" | "offline"; module_key: "eq" | "gca" | "wpi" | "sta" | null; test_type: string;
  status: "menunggu" | "selesai"; self_fill_token: string | null; self_fill_expires_at: string | null;
  result: TestResult | null; manual_score: string | null; manual_date: string | null; manual_note: string | null;
  completed_at: string | null; created_at: string;
};

type CandidateRow = {
  id: string; candidate_name: string; position_level: "staf" | "spv" | "ops"; position_type: "baru" | "menggantikan";
  department_id: string | null; department_name: string | null; requisition_id: string | null; requisition_title: string | null;
  screening_date: string | null; short_address: string | null; phone_no: string | null; created_at: string;
  recruited_employee_no: string | null;
  history: StatusEntry[]; profile: CandidateProfile; checklist: ChecklistEntry[]; interview: InterviewInfo;
  interview_letter: InterviewLetter; offering_letter: OfferingLetter;
  test_assignments: TestAssignment[];
  test_conclusion_status: "lulus" | "tidak_lulus" | "perlu_ditinjau" | null;
  test_conclusion_note: string | null; test_concluded_at: string | null; test_concluded_by_name: string | null;
  // V19 (25 Sep 2026): satu token sesi per kandidat, menggantikan token per-
  // assignment -- lihat migration 20260925150000_recruitment_test_unified_session_v19.sql.
  test_session_token: string | null; test_session_expires_at: string | null;
};
type RequisitionRow = {
  id: string; position_title: string; department_id: string | null; department_name: string | null; headcount: number;
  target_start_date: string | null; employment_relationship: "pkwt" | "pkwtt"; pkwt_duration: string | null;
  reason_type: "penambahan" | "menggantikan"; replacing_employee_id: string | null; replacing_employee_name: string | null;
  workload_basis: string | null; salary_range_min: number | null; salary_range_max: number | null; budget_note: string | null;
  qual_age: string | null; qual_education: string | null; qual_skill: string | null; qual_experience: string | null; qual_competency: string | null;
  status: "menunggu_verifikasi" | "diverifikasi" | "dibatalkan"; posting_status: "draft" | "tayang" | "tutup"; posting_closed_note: string | null;
  requester_employee_id: string | null; requester_name: string | null; verified_by_name: string | null; verified_at: string | null;
  applicant_count: number; created_at: string;
};
type DepartmentOption = { id: string; name: string; code: string };
type EmployeeOption = { id: string; full_name: string; employee_no: string; department: string | null; position_name: string | null };
type RefOption = { id: string; name: string; code: string };

const STATUS_LABEL: Record<string, string> = { lamaran: "Lamaran Masuk", screening: "Screening", test: "Test", wawancara: "Wawancara", penawaran: "Penawaran", onboarding: "Onboarding", diterima: "Diterima", gagal: "Gagal" };
const STATUS_ORDER = ["lamaran", "screening", "test", "wawancara", "penawaran", "onboarding", "diterima", "gagal"];
const PIPELINE_STAGES = ["lamaran", "screening", "test", "wawancara", "penawaran", "onboarding"];
const STATUS_REASONS: Record<string, string[]> = {
  lamaran: ["Lamaran baru masuk", "Menunggu review berkas"],
  screening: ["Berkas sedang direview HCGA", "Dijadwalkan screening telepon"],
  test: ["Menunggu jadwal psikotes / tes kompetensi", "Sedang proses penilaian hasil tes"],
  wawancara: ["Dijadwalkan wawancara HCGA", "Dijadwalkan wawancara user / atasan", "Menunggu hasil wawancara"],
  penawaran: ["Menunggu respon kandidat", "Negosiasi gaji / benefit", "Kandidat masih mempertimbangkan"],
  onboarding: ["Menunggu kelengkapan dokumen", "Menunggu tanggal mulai kerja"],
  diterima: ["Sudah tanda tangan kontrak", "Sudah onboarding, aktif bekerja"],
  gagal: ["Karyawan tidak hadir", "Tidak bisa dihubungi", "Mengundurkan diri"],
};
const LEVEL_LABEL: Record<string, string> = { staf: "Staf", spv: "SPV", ops: "Ops" };
const POSITION_TYPE_LABEL: Record<string, string> = { baru: "Posisi Baru", menggantikan: "Menggantikan" };

function fmtDate(d: string | null) {
  if (!d) return "-";
  return new Date(`${d}T00:00:00`).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
}
function fmtDateTime(d: string | null) {
  if (!d) return "-";
  return new Date(d).toLocaleString("id-ID", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function money(v: number | null) {
  if (v === null || v === undefined) return "-";
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(v);
}
function activeEntry(history: StatusEntry[]): StatusEntry {
  return history.length ? history[history.length - 1] : { id: "", status: "lamaran", status_date: todayIso(), note: null, created_at: "" };
}
// V17.31: badge status Test di kartu pipeline -- menampilkan progres
// pengerjaan (X/Y modul selesai) selama masih berjalan, lalu begitu SEMUA
// modul selesai beralih menampilkan kesimpulan (lulus/tidak lulus/perlu
// ditinjau) dari test_conclusion_status, atau "Menunggu kesimpulan" jika
// semua modul sudah selesai tapi HCGA belum menyimpulkan. Tidak perlu field
// DB baru -- murni derivasi dari test_assignments & test_conclusion_status
// yang sudah di-fetch (lihat CandidateRow).
type TestBadgeInfo = { text: string; variant: "progress" | "pass" | "fail" | "review" | "pending" } | null;
function testStageBadge(row: CandidateRow): TestBadgeInfo {
  const assignments = row.test_assignments || [];
  if (!assignments.length) return null;
  const done = assignments.filter((a) => a.status === "selesai").length;
  const total = assignments.length;
  if (done < total) return { text: `Test ${done}/${total} selesai`, variant: "progress" };
  if (row.test_conclusion_status === "lulus") return { text: "✓ Lulus test", variant: "pass" };
  if (row.test_conclusion_status === "tidak_lulus") return { text: "✕ Tidak lulus test", variant: "fail" };
  if (row.test_conclusion_status === "perlu_ditinjau") return { text: "⚠ Perlu ditinjau", variant: "review" };
  return { text: "Test selesai · menunggu kesimpulan", variant: "pending" };
}
function normalizedPhone(phone: string | null) {
  if (!phone) return null;
  const digits = phone.replace(/[^\d+]/g, "");
  const normalized = digits.startsWith("+") ? digits.slice(1) : digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
  return normalized || null;
}
function waUrl(phone: string | null, text: string) {
  const n = normalizedPhone(phone);
  if (!n) return null;
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
}
// V17.16: tombol WA di kartu pipeline sebelumnya cuma 1 pesan generik untuk
// semua tahap. Sekarang tiap tahap punya redaksi sendiri (lihat
// waMessageScreening/Test/InterviewInvite/Penawaran di bawah) -- lihat
// handleWaClick() di dalam RecruitmentModule untuk pemilihan redaksi per tahap
// & modal jadwal Test/Wawancara (waScheduleModal).
const RECRUITMENT_ADDRESS_BLOCK =
  "📍 Lokasi: Head Office PT Armada Logistik Indonesia\nJalan Raya Perjuangan No. 11F, Kebon Jeruk, Jakarta Barat.\n📍 https://maps.app.goo.gl/J4DcjCDoD5RYwEbE8?g_st=iw";
function positionLabel(row: CandidateRow) {
  return row.requisition_title || `${LEVEL_LABEL[row.position_level]}${row.department_name ? ` · ${row.department_name}` : ""}`;
}
function waMessageGeneric(row: CandidateRow) {
  return `Halo ${row.candidate_name}, terkait proses rekrutmen di Armada Group, kami ingin menginformasikan perkembangan lamaran Anda.`;
}
function waMessageScreening(row: CandidateRow) {
  const sumber = row.profile?.source_of_info ? ` yang kami posting di ${row.profile.source_of_info}` : "";
  return `Hai ${row.candidate_name},\n\nPerkenalkan saya dari HCGA PT Armada Logistik Indonesia (Armada Group). Kami sudah menerima lamaran Anda untuk lowongan ${positionLabel(row)}${sumber} dan ingin melanjutkan proses rekrutmen ke tahap selanjutnya.\n\nSilakan balas pesan ini jika Anda ingin melanjutkan proses rekrutmen.`;
}
// Redaksi tahap Test sengaja dibiarkan sederhana (kirim link biodata saja,
// tanpa auto-generate token) -- rencana ke depan akan ada Modul Test
// tersendiri (offline/online) yang menggantikan alur ini, jadi belum perlu
// dikembangkan lebih jauh sekarang (permintaan user, lihat bugfix log).
function waMessageTestLink(row: CandidateRow, appOrigin: string) {
  const token = row.profile?.self_fill_token;
  if (!token) return null;
  const link = `${appOrigin}/rekrutmen/biodata/${token}`;
  return `Hai ${row.candidate_name}, silakan lengkapi biodata Anda melalui tautan berikut untuk melanjutkan proses rekrutmen ${positionLabel(row)} di Armada Group:\n${link}\n\nMohon diisi selengkap-lengkapnya ya. Terima kasih!`;
}
// V19 (25 Sep 2026): redaksi WA untuk SATU tautan sesi test gabungan --
// MENGGANTIKAN waMessageTestAssignment lama (V17.17, satu tautan per
// assignment). Sekarang HCGA hanya generate 1 tautan per kandidat yang
// mencakup seluruh modul online berstatus menunggu; kandidat mengerjakannya
// berurutan dalam satu sesi tanpa perlu tautan baru per modul.
function waMessageTestSession(row: CandidateRow, token: string, appOrigin: string, pendingLabels: string[]) {
  const link = `${appOrigin}/rekrutmen/test/${token}`;
  const daftar = pendingLabels.map((l, i) => `${i + 1}. ${l}`).join("\n");
  const jumlahText = pendingLabels.length > 1 ? `${pendingLabels.length} test berikut secara berurutan` : "test berikut";
  return `Hai ${row.candidate_name},\n\nSebagai bagian dari proses rekrutmen ${positionLabel(row)} di Armada Group, mohon kerjakan ${jumlahText} lewat SATU tautan ini:\n${link}\n\n${daftar}\n\nKerjakan sendiri sampai semua selesai dalam sekali waktu. Jika ada kendala membuka tautan, silakan balas pesan ini. Terima kasih!`;
}
function fmtDateLong(iso: string) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("id-ID", { weekday: "long", day: "2-digit", month: "long", year: "numeric" });
}
function waMessageInterviewInvite(row: CandidateRow, jenis: "test" | "wawancara", tanggal: string, jam: string) {
  const jenisLabel = jenis === "test" ? "Test/Psikotes" : "Wawancara";
  const tanggalLabel = tanggal ? fmtDateLong(tanggal) : "(tanggal menyusul)";
  const jamLabel = jam ? `${jam} WIB` : "(jam menyusul)";
  return `Hai ${row.candidate_name},\n\nAnda kami undang untuk mengikuti *${jenisLabel}* tahap rekrutmen posisi ${positionLabel(row)} di PT Armada Logistik Indonesia (Armada Group), dengan detail sebagai berikut:\n\n🗓️ Tanggal: ${tanggalLabel}\n🕐 Pukul: ${jamLabel}\n\n${RECRUITMENT_ADDRESS_BLOCK}\n\nMohon konfirmasi kehadiran Anda dengan membalas pesan ini. Terima kasih.`;
}
function waMessagePenawaran(row: CandidateRow) {
  const deadline = row.offering_letter?.confirmation_deadline ? fmtDate(row.offering_letter.confirmation_deadline) : null;
  const deadlineText = deadline ? ` Mohon berikan konfirmasi paling lambat ${deadline}.` : "";
  return `Hai ${row.candidate_name},\n\nSelamat! Proses rekrutmen Anda untuk posisi ${positionLabel(row)} di PT Armada Logistik Indonesia (Armada Group) telah sampai pada tahap penawaran.\n\nSurat Penawaran Kerja (Offering Letter) akan kami kirimkan secara terpisah dalam format PDF. Mohon dibaca dengan saksama.${deadlineText}\n\nJika ada pertanyaan, jangan ragu menghubungi kami melalui chat ini. Terima kasih.`;
}
function daysSince(iso: string) {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000)) + 1;
}
function emptyProfile(): NonNullable<CandidateProfile> {
  return {
    id: "", birth_place: "", birth_date: "", id_number: "", domicile_address: "",
    domicile_street_address: "", domicile_province_code: "", domicile_city_code: "", domicile_district_code: "", domicile_village_code: "", domicile_postal_code: "",
    marital_status_admin: "", email: "",
    gender: "", npwp_number: "", ptkp_status: "",
    bank_name: "", bank_account_no: "", bank_account_name: "",
    screen_willing_mon_sat: null, screen_domicile_jakbar: null, screen_willing_relocate: null, screen_bound_other_contract: null,
    family_members: [], education_history: [], work_experience: [], courses_certifications: [], personality_traits: [],
    skills_text: "", ref_work_name: "", ref_work_phone: "", ref_work_institution: "", ref_work_relation: "",
    ref_prof_name: "", ref_prof_phone: "", ref_prof_institution: "", ref_prof_relation: "",
    salary_expectation: null, source_of_info: "", work_readiness: "", current_status: "",
    filled_by: "hcga", self_fill_token: null, self_fill_expires_at: null, submitted_at: null,
  };
}
function profileAddress(p: NonNullable<CandidateProfile>): CandidateDomicileAddress {
  return {
    street_address: p.domicile_street_address || "", province_code: p.domicile_province_code || "",
    city_code: p.domicile_city_code || "", district_code: p.domicile_district_code || "",
    village_code: p.domicile_village_code || "", postal_code: p.domicile_postal_code || "",
  };
}

const emptyRequisitionDraft = {
  id: "" as string | "",
  requester_employee_id: "",
  position_title: "",
  department_id: "",
  headcount: 1,
  target_start_date: "",
  employment_relationship: "pkwt" as "pkwt" | "pkwtt",
  pkwt_duration: "",
  reason_type: "penambahan" as "penambahan" | "menggantikan",
  replacing_employee_id: "",
  workload_basis: "",
  salary_range_min: "",
  salary_range_max: "",
  budget_note: "",
  qual_age: "",
  qual_education: "",
  qual_skill: "",
  qual_experience: "",
  qual_competency: "",
};
const emptyCandidateDraft = {
  id: "" as string | "",
  candidate_name: "",
  position_level: "staf" as CandidateRow["position_level"],
  department_id: "",
  position_type: "baru" as CandidateRow["position_type"],
  screening_date: todayIso(),
  short_address: "",
  phone_no: "",
  requisition_id: "",
};

export default function RecruitmentModule({ admin, director = false }: { admin: boolean; director?: boolean }) {
  const readOnly = director || !admin;
  const [tab, setTab] = useState<"req" | "pipeline" | "riwayat">("req");
  const [requisitions, setRequisitions] = useState<RequisitionRow[]>([]);
  const [candidates, setCandidates] = useState<CandidateRow[]>([]);
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [employeeOptions, setEmployeeOptions] = useState<EmployeeOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const detailPanelRef = useRef<HTMLDivElement | null>(null);
  // Fix (audit 25 Sep 2026): klik "Lihat Detail" hanya set state, panel detail
  // ter-render jauh di bawah papan kanban tanpa auto-scroll -- terlihat seperti
  // klik tidak berefek apa-apa. Scroll ke panel begitu kandidat terpilih berubah.
  useEffect(() => {
    if (selectedCandidateId) {
      detailPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [selectedCandidateId]);

  // V17.4: `load()` dulu SELALU setLoading(true), dan render-nya di bawah
  // (`if (loading) return <p>Memuat…</p>`) mengganti SELURUH pohon komponen
  // dengan teks loading -- termasuk CandidateDetailBlock beserta state lokal
  // `detailTab`-nya. Karena onChanged={load} diteruskan sampai ke dalam
  // ScoringPanel/BiodataPanel/dst, tiap kali sebuah field di-blur (misalnya
  // isi skor/bukti wawancara), seluruh dashboard sempat unmount lalu remount
  // dari nol -- detailTab kembali ke default "biodata", persis bug yang
  // dilaporkan user ("setiap isi kolom manapun, selalu kembali ke menu
  // biodata"). Fix: parameter `silent` -- refresh yang dipicu dari dalam
  // panel detail (lewat onChanged) tidak lagi menampilkan/mentrigger layar
  // loading penuh, cuma memperbarui data candidates/requisitions di tempat.
  // Loading penuh tetap dipakai untuk fetch AWAL saat modul pertama dibuka.
  async function load(silent = false) {
    if (!silent) setLoading(true);
    const { data, error } = await supabase.rpc("get_hcga_recruitment_workspace");
    if (!error) {
      const payload = data as { requisitions: RequisitionRow[]; candidates: CandidateRow[] } | null;
      setRequisitions(payload?.requisitions ?? []);
      setCandidates(payload?.candidates ?? []);
    } else setMessage(error.message);
    if (!silent) setLoading(false);
  }
  useEffect(() => { void load(); }, []);
  useEffect(() => {
    supabase.from("departments").select("id,name,code").order("name").then(({ data, error }) => {
      if (!error) setDepartments((data || []) as DepartmentOption[]);
    });
    if (!readOnly) {
      supabase.rpc("list_hcga_employee_options").then(({ data, error }) => {
        if (!error) setEmployeeOptions((data || []) as EmployeeOption[]);
      });
    }
  }, [readOnly]);

  const selectedCandidate = candidates.find((c) => c.id === selectedCandidateId) || null;
  const appOrigin = typeof window !== "undefined" ? window.location.origin : "";

  // ---------------- Tombol WA di kartu pipeline (V17.16) ----------------
  // Tahap "wawancara" perlu tanggal & jam undangan yang belum tentu ada
  // (surat panggilan mungkin belum diterbitkan), jadi dibuka lewat modal kecil
  // supaya HCGA bisa isi/pilih tanggal-jam dulu sebelum WhatsApp terbuka.
  // Tahap lain langsung buka WA dengan redaksi masing-masing.
  const [waScheduleModal, setWaScheduleModal] = useState<{ row: CandidateRow; jenis: "test" | "wawancara"; date: string; time: string } | null>(null);
  function handleWaClick(row: CandidateRow, stage: string) {
    if (stage === "wawancara") {
      const letter = row.interview_letter;
      const defaultJenis: "test" | "wawancara" = letter?.test_type && !/wawancara/i.test(letter.test_type) ? "test" : "wawancara";
      let date = "", time = "";
      if (letter?.schedule_at) {
        const dt = new Date(letter.schedule_at);
        if (!isNaN(dt.getTime())) {
          date = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
          time = `${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}`;
        }
      }
      setWaScheduleModal({ row, jenis: defaultJenis, date, time });
      return;
    }
    let text: string;
    if (stage === "screening") text = waMessageScreening(row);
    else if (stage === "test") {
      const t = waMessageTestLink(row, appOrigin);
      if (!t) { setMessage(`Biodata ${row.candidate_name} belum punya tautan isi mandiri. Buka Detail kandidat → panel Biodata → buat tautan terlebih dahulu, baru kirim WA.`); return; }
      text = t;
    } else if (stage === "penawaran") text = waMessagePenawaran(row);
    else text = waMessageGeneric(row);
    const url = waUrl(row.phone_no, text);
    if (url) window.open(url, "_blank", "noopener,noreferrer");
  }
  function openWaScheduleMessage() {
    if (!waScheduleModal) return;
    const { row, jenis, date, time } = waScheduleModal;
    const url = waUrl(row.phone_no, waMessageInterviewInvite(row, jenis, date, time));
    setWaScheduleModal(null);
    if (url) window.open(url, "_blank", "noopener,noreferrer");
  }

  // ---------------- Requisition modal ----------------
  const [reqModalOpen, setReqModalOpen] = useState(false);
  const [reqDraft, setReqDraft] = useState(emptyRequisitionDraft);
  const [reqSaving, setReqSaving] = useState(false);

  function openCreateRequisition() {
    setReqDraft(emptyRequisitionDraft);
    setReqModalOpen(true);
  }
  function openEditRequisition(row: RequisitionRow) {
    setReqDraft({
      id: row.id, requester_employee_id: row.requester_employee_id || "", position_title: row.position_title,
      department_id: row.department_id || "", headcount: row.headcount, target_start_date: row.target_start_date || "",
      employment_relationship: row.employment_relationship, pkwt_duration: row.pkwt_duration || "",
      reason_type: row.reason_type, replacing_employee_id: row.replacing_employee_id || "",
      workload_basis: row.workload_basis || "", salary_range_min: row.salary_range_min?.toString() || "",
      salary_range_max: row.salary_range_max?.toString() || "", budget_note: row.budget_note || "",
      qual_age: row.qual_age || "", qual_education: row.qual_education || "", qual_skill: row.qual_skill || "",
      qual_experience: row.qual_experience || "", qual_competency: row.qual_competency || "",
    });
    setReqModalOpen(true);
  }
  async function saveRequisition() {
    if (!reqDraft.position_title.trim()) { setMessage("Posisi yang dibutuhkan wajib diisi."); return; }
    if (!reqDraft.requester_employee_id) { setMessage("Nama pemohon wajib dipilih."); return; }
    setReqSaving(true);
    const { error } = await supabase.rpc("save_hcga_recruitment_requisition", {
      p_id: reqDraft.id || null,
      p_requester_employee_id: reqDraft.requester_employee_id,
      p_position_title: reqDraft.position_title,
      p_department_id: reqDraft.department_id || null,
      p_headcount: Number(reqDraft.headcount) || 1,
      p_target_start_date: reqDraft.target_start_date || null,
      p_employment_relationship: reqDraft.employment_relationship,
      p_pkwt_duration: reqDraft.employment_relationship === "pkwt" ? reqDraft.pkwt_duration || null : null,
      p_reason_type: reqDraft.reason_type,
      p_replacing_employee_id: reqDraft.reason_type === "menggantikan" ? reqDraft.replacing_employee_id || null : null,
      p_workload_basis: reqDraft.workload_basis || null,
      p_salary_range_min: reqDraft.salary_range_min ? Number(reqDraft.salary_range_min) : null,
      p_salary_range_max: reqDraft.salary_range_max ? Number(reqDraft.salary_range_max) : null,
      p_budget_note: reqDraft.budget_note || null,
      p_qual_age: reqDraft.qual_age || null,
      p_qual_education: reqDraft.qual_education || null,
      p_qual_skill: reqDraft.qual_skill || null,
      p_qual_experience: reqDraft.qual_experience || null,
      p_qual_competency: reqDraft.qual_competency || null,
    });
    setReqSaving(false);
    if (error) { setMessage(error.message); return; }
    setReqModalOpen(false);
    setMessage(reqDraft.id ? "Permintaan diperbarui." : "Permintaan tenaga kerja baru tersimpan.");
    void load();
  }
  async function verifyRequisition(id: string) {
    const { error } = await supabase.rpc("verify_hcga_recruitment_requisition", { p_id: id });
    if (error) { setMessage(error.message); return; }
    setMessage("Permintaan diverifikasi HCGA dan lowongan ditayangkan.");
    void load();
  }
  async function closeRequisition(id: string) {
    const note = window.prompt("Catatan penutupan lowongan (opsional):") || null;
    const { error } = await supabase.rpc("close_hcga_recruitment_requisition", { p_id: id, p_note: note });
    if (error) { setMessage(error.message); return; }
    setMessage("Lowongan ditutup.");
    void load();
  }

  // ---------------- Candidate modal ----------------
  const [candModalOpen, setCandModalOpen] = useState(false);
  const [candDraft, setCandDraft] = useState(emptyCandidateDraft);
  const [candSaving, setCandSaving] = useState(false);

  function openCreateCandidate(requisitionId?: string) {
    setCandDraft({ ...emptyCandidateDraft, requisition_id: requisitionId || "" });
    setCandModalOpen(true);
  }
  function openEditCandidate(row: CandidateRow) {
    setCandDraft({
      id: row.id, candidate_name: row.candidate_name, position_level: row.position_level,
      department_id: row.department_id || "", position_type: row.position_type,
      screening_date: row.screening_date || todayIso(), short_address: row.short_address || "",
      phone_no: row.phone_no || "", requisition_id: row.requisition_id || "",
    });
    setCandModalOpen(true);
  }
  async function saveCandidate() {
    if (!candDraft.candidate_name.trim()) { setMessage("Nama kandidat wajib diisi."); return; }
    setCandSaving(true);
    const { error } = await supabase.rpc("save_hcga_recruitment_candidate", {
      p_id: candDraft.id || null,
      p_candidate_name: candDraft.candidate_name,
      p_position_level: candDraft.position_level,
      p_department_id: candDraft.department_id || null,
      p_position_type: candDraft.position_type,
      p_screening_date: candDraft.screening_date || null,
      p_short_address: candDraft.short_address || null,
      p_phone_no: candDraft.phone_no || null,
      p_requisition_id: candDraft.requisition_id || null,
    });
    setCandSaving(false);
    if (error) { setMessage(error.message); return; }
    setCandModalOpen(false);
    setMessage(candDraft.id ? "Data kandidat diperbarui." : "Kandidat baru tersimpan.");
    void load();
  }
  async function deleteCandidate(id: string) {
    if (!window.confirm("Hapus kandidat ini beserta seluruh riwayat, biodata, dan penilaiannya?")) return;
    const { error } = await supabase.rpc("delete_hcga_recruitment_candidate", { p_id: id });
    if (error) { setMessage(error.message); return; }
    setMessage("Kandidat dihapus.");
    if (selectedCandidateId === id) setSelectedCandidateId(null);
    void load();
  }

  // ---------------- Status editor ----------------
  const [statusEditor, setStatusEditor] = useState<{ row: CandidateRow; status: string; date: string; note: string } | null>(null);
  const [statusSaving, setStatusSaving] = useState(false);
  function openStatusEditor(row: CandidateRow, status: string, isUpdate = false) {
    setStatusEditor({ row, status, date: todayIso(), note: isUpdate ? "" : (STATUS_REASONS[status]?.[0] || "") });
  }
  async function submitStatusEditor() {
    if (!statusEditor) return;
    setStatusSaving(true);
    const { error } = await supabase.rpc("add_hcga_recruitment_status", {
      p_candidate_id: statusEditor.row.id, p_status: statusEditor.status, p_status_date: statusEditor.date, p_note: statusEditor.note.trim() || null,
    });
    setStatusSaving(false);
    if (error) { setMessage(error.message); return; }
    setStatusEditor(null);
    void load();
  }
  const statusEditorActiveStatus = statusEditor ? activeEntry(statusEditor.row.history).status : "";
  const statusEditorIsUpdate = !!statusEditor && statusEditor.status === statusEditorActiveStatus;

  // ---------------- Summary ----------------
  const dalamProsesCount = candidates.filter((r) => PIPELINE_STAGES.includes(activeEntry(r.history).status)).length;
  const diterimaCount = candidates.filter((r) => activeEntry(r.history).status === "diterima").length;
  const gagalCount = candidates.filter((r) => activeEntry(r.history).status === "gagal").length;
  const openRequisitionCount = requisitions.filter((r) => r.status === "menunggu_verifikasi").length;
  const activePostingCount = requisitions.filter((r) => r.posting_status === "tayang").length;
  const recruitedThisMonth = candidates.filter((r) => {
    if (!r.recruited_employee_no) return false;
    const diterimaEntry = r.history.find((h) => h.status === "diterima");
    if (!diterimaEntry) return false;
    const d = new Date(diterimaEntry.status_date);
    const now = new Date();
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  }).length;

  if (loading) return <section className="fleet-module hcga-module"><p>Memuat Dashboard Rekrutmen…</p></section>;

  return (
    <section className="fleet-module hcga-module">
      <div className="employee-titlebar">
        <div>
          <p className="eyebrow">HCGA · REKRUTMEN</p>
          <h1>Dashboard Rekrutmen</h1>
          <p>{readOnly ? "Ringkasan seluruh proses rekrutmen (baca-saja)." : "Permintaan tambah karyawan → lowongan → pipeline kandidat → rekrut jadi karyawan → riwayat."}</p>
        </div>
        {!readOnly && <button className="primary-action" onClick={openCreateRequisition}>+ Permintaan Karyawan Baru</button>}
      </div>

      <div className="recruit-subtabs">
        <button className={tab === "req" ? "active" : ""} onClick={() => setTab("req")}>Permintaan &amp; Lowongan <span className="badge">{requisitions.length}</span></button>
        <button className={tab === "pipeline" ? "active" : ""} onClick={() => setTab("pipeline")}>Pipeline Kandidat <span className="badge">{dalamProsesCount}</span></button>
        <button className={tab === "riwayat" ? "active" : ""} onClick={() => setTab("riwayat")}>Riwayat</button>
      </div>

      <div className="employee-summary recruit-summary-compact">
        <article><span>Permintaan Terbuka</span><strong>{openRequisitionCount}</strong><small>Diverifikasi HCGA, tanpa approval Direktur</small></article>
        <article><span>Lowongan Tayang</span><strong>{activePostingCount}</strong><small>Sedang buka lamaran</small></article>
        <article><span>Kandidat Aktif</span><strong>{dalamProsesCount}</strong><small>Semua tahap proses</small></article>
        <article><span>Diterima (bulan ini)</span><strong>{diterimaCount}</strong><small>{recruitedThisMonth} sudah direkrut jadi karyawan</small></article>
        <article><span>Gagal</span><strong>{gagalCount}</strong><small>Semua tahap</small></article>
        <article><span>Total Kandidat</span><strong>{candidates.length}</strong><small>Sepanjang waktu</small></article>
      </div>

      {message && <div className="fleet-message"><span>{message}</span><button type="button" onClick={() => setMessage("")} aria-label="Tutup">×</button></div>}

      {tab === "req" && (
        <div>
          {!readOnly && <p className="recruit-note ok"><b>Sudah disesuaikan:</b> permintaan tambah karyawan cukup diverifikasi HCGA — tidak ada gerbang approval Direktur. Direktur tetap dapat melihat seluruh data ini (mode baca-saja).</p>}
          <div className="employee-table-wrap">
            <table className="employee-table">
              <thead><tr><th>Posisi Diminta</th><th>Bagian</th><th>Jenis</th><th>Diminta oleh</th><th>Status</th><th>Lowongan</th>{!readOnly && <th>Aksi</th>}</tr></thead>
              <tbody>
                {requisitions.map((row) => (
                  <tr key={row.id}>
                    <td><b>{row.position_title}</b><small>{row.headcount} orang · target {fmtDate(row.target_start_date)}</small></td>
                    <td>{row.department_name || "-"}</td>
                    <td>
                      {POSITION_TYPE_LABEL[row.reason_type === "menggantikan" ? "menggantikan" : "baru"]}
                      {row.reason_type === "menggantikan" && row.replacing_employee_name && <><br /><small>Gantikan: {row.replacing_employee_name}</small></>}
                    </td>
                    <td>{row.requester_name || "-"}<br /><small>diajukan {fmtDate(row.created_at.slice(0, 10))}</small></td>
                    <td>
                      <em className={`status-pill ${row.status === "diverifikasi" ? "diterima" : row.status === "dibatalkan" ? "gagal" : "lamaran"}`}>
                        {row.status === "menunggu_verifikasi" ? "Menunggu Verifikasi HCGA" : row.status === "diverifikasi" ? "Diverifikasi HCGA" : "Dibatalkan"}
                      </em>
                    </td>
                    <td>
                      {row.posting_status === "draft" ? <small>-</small> : (
                        <em className={`status-pill ${row.posting_status === "tayang" ? "diterima" : "gagal"}`}>{row.posting_status === "tayang" ? "Tayang" : "Ditutup"}</em>
                      )}
                      {row.applicant_count > 0 && <div className="req-approve-note">{row.applicant_count} kandidat</div>}
                    </td>
                    {!readOnly && (
                      <td>
                        <div className="employee-row-actions">
                          {row.status === "menunggu_verifikasi" && <button className="table-edit" onClick={() => void verifyRequisition(row.id)}>Verifikasi &amp; Buka</button>}
                          {row.posting_status === "tayang" && <button className="table-edit" onClick={() => openCreateCandidate(row.id)}>+ Kandidat</button>}
                          {row.posting_status === "tayang" && <button className="reject-button" onClick={() => void closeRequisition(row.id)}>Tutup</button>}
                          <button className="table-edit" onClick={() => openEditRequisition(row)}>Edit</button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
                {!requisitions.length && <tr><td colSpan={readOnly ? 6 : 7} className="table-empty">Belum ada permintaan tenaga kerja.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "pipeline" && (
        <div>
          <p className="recruit-note"><b>Urutan tahap:</b> Lamaran Masuk → Screening → Test → Wawancara → Penawaran → Onboarding, dengan &quot;Diterima&quot; dan &quot;Gagal&quot; bisa dicapai dari tahap mana pun.</p>
          {!readOnly && <button className="outline-action" style={{ marginBottom: 12 }} onClick={() => openCreateCandidate()}>+ Kandidat Baru (tanpa lowongan)</button>}
          <div className="recruit-pipeline-board">
            {PIPELINE_STAGES.map((stage) => {
              const rowsInStage = candidates.filter((c) => activeEntry(c.history).status === stage);
              return (
                <div key={stage} className="recruit-pipeline-col" data-stage={stage}>
                  <div className="recruit-pipeline-col-head"><b>{STATUS_LABEL[stage]}</b><span>{rowsInStage.length}</span></div>
                  {rowsInStage.map((row) => {
                    const active = activeEntry(row.history);
                    const hasWa = !!normalizedPhone(row.phone_no);
                    const days = active.created_at ? daysSince(active.created_at) : null;
                    return (
                      <div key={row.id} className={`recruit-cand-card ${selectedCandidateId === row.id ? "selected" : ""}`} onClick={() => setSelectedCandidateId(row.id)}>
                        <div className="recruit-cand-name-row">
                          <b>{row.candidate_name}</b>
                          {hasWa && (
                            <button type="button" className="recruit-cand-wa" onClick={(e) => { e.stopPropagation(); handleWaClick(row, stage); }} aria-label={`WhatsApp ${row.candidate_name}`} title={`Hubungi ${row.candidate_name} via WhatsApp`}>
                              <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true"><path d="M12.01 2C6.48 2 2 6.48 2 12c0 1.85.5 3.58 1.36 5.07L2 22l5.06-1.33A9.94 9.94 0 0 0 12.01 22C17.53 22 22 17.52 22 12S17.53 2 12.01 2Zm0 18.13c-1.7 0-3.28-.5-4.6-1.36l-.33-.2-3 .79.8-2.93-.21-.3A8.1 8.1 0 0 1 3.9 12c0-4.47 3.64-8.1 8.11-8.1 4.47 0 8.1 3.63 8.1 8.1s-3.63 8.13-8.1 8.13Zm4.47-6.07c-.24-.12-1.44-.71-1.66-.79-.22-.08-.39-.12-.55.12-.16.24-.63.79-.78.95-.14.16-.28.18-.53.06-.24-.12-1.03-.38-1.96-1.21-.72-.65-1.21-1.44-1.35-1.68-.14-.24-.02-.37.11-.49.11-.11.24-.28.36-.42.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.55-1.33-.76-1.82-.2-.48-.4-.42-.55-.42h-.47c-.16 0-.42.06-.64.3-.22.24-.85.83-.85 2.03s.87 2.36 1 2.52c.12.16 1.71 2.62 4.15 3.67.58.25 1.03.4 1.38.51.58.18 1.11.16 1.53.1.47-.07 1.44-.59 1.64-1.16.2-.57.2-1.05.14-1.16-.06-.1-.22-.16-.46-.28Z"/></svg>
                            </button>
                          )}
                        </div>
                        <div className="recruit-cand-meta">{LEVEL_LABEL[row.position_level]}{row.department_name ? ` · ${row.department_name}` : ""}</div>
                        {days !== null && <span className={`recruit-cand-days ${days > 7 ? "slow" : ""}`}>Hari ke-{days}</span>}
                        {row.profile?.submitted_at && <div className="recruit-cand-biodata-badge" title={`Biodata dikirim ${fmtDateTime(row.profile.submitted_at)}`}>✓ Biodata terkirim</div>}
                        {(() => {
                          const tb = testStageBadge(row);
                          if (!tb) return null;
                          const title = row.test_concluded_at
                            ? `Disimpulkan ${fmtDateTime(row.test_concluded_at)}${row.test_concluded_by_name ? ` oleh ${row.test_concluded_by_name}` : ""}${row.test_conclusion_note ? ` -- ${row.test_conclusion_note}` : ""}`
                            : undefined;
                          return <div className={`recruit-cand-test-badge ${tb.variant}`} title={title}>{tb.text}</div>;
                        })()}
                        {row.recruited_employee_no && <div className="req-approve-note">✓ Karyawan NIK {row.recruited_employee_no}</div>}
                        <button type="button" className="recruit-detail-link" onClick={(e) => { e.stopPropagation(); setSelectedCandidateId(row.id); }}>Lihat Detail →</button>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>

          {selectedCandidate && (
            <div ref={detailPanelRef}>
              <CandidateDetailBlock
                candidate={selectedCandidate}
                readOnly={readOnly}
                departments={departments}
                employeeOptions={employeeOptions}
                onMessage={setMessage}
                onChanged={() => load(true)}
                onOpenStatusEditor={openStatusEditor}
                onOpenEdit={openEditCandidate}
                onDelete={deleteCandidate}
              />
            </div>
          )}
        </div>
      )}

      {tab === "riwayat" && (
        <div className="employee-table-wrap">
          <table className="employee-table">
            <thead><tr><th>Kandidat</th><th>Posisi</th><th>Hasil Akhir</th><th>Tanggal</th><th>Catatan</th></tr></thead>
            <tbody>
              {candidates.filter((r) => ["diterima", "gagal"].includes(activeEntry(r.history).status)).map((row) => {
                const active = activeEntry(row.history);
                return (
                  <tr key={row.id}>
                    <td><b>{row.candidate_name}</b></td>
                    <td>{row.requisition_title || `${LEVEL_LABEL[row.position_level]} · ${row.department_name || "-"}`}</td>
                    <td className={active.status === "diterima" ? "outcome-diterima" : "outcome-gagal"}>
                      {STATUS_LABEL[active.status]}{row.recruited_employee_no ? ` (NIK ${row.recruited_employee_no})` : ""}
                    </td>
                    <td>{fmtDate(active.status_date)}</td>
                    <td>{active.note || "-"}</td>
                  </tr>
                );
              })}
              {!candidates.filter((r) => ["diterima", "gagal"].includes(activeEntry(r.history).status)).length && (
                <tr><td colSpan={5} className="table-empty">Belum ada kandidat dengan hasil akhir.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ---------------- Modal: Jadwal Undangan Test/Wawancara via WA (V17.16) ---------------- */}
      {waScheduleModal && (
        <div className="modal-backdrop" onClick={() => setWaScheduleModal(null)}>
          <div className="employee-modal wa-schedule-modal" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="modal-close" onClick={() => setWaScheduleModal(null)}>×</button>
            <p className="eyebrow">KIRIM UNDANGAN VIA WHATSAPP</p>
            <h2>{waScheduleModal.row.candidate_name}</h2>
            <p className="recruit-note">Isi jenis undangan, tanggal &amp; jam terlebih dahulu — redaksi pesan &amp; alamat kantor akan otomatis terisi sebelum WhatsApp dibuka.</p>
            <div className="form-grid">
              <label>Jenis Undangan
                <select value={waScheduleModal.jenis} onChange={(e) => setWaScheduleModal({ ...waScheduleModal, jenis: e.target.value as "test" | "wawancara" })}>
                  <option value="test">Test / Psikotes</option>
                  <option value="wawancara">Wawancara</option>
                </select>
              </label>
              <label>Tanggal
                <input type="date" value={waScheduleModal.date} onChange={(e) => setWaScheduleModal({ ...waScheduleModal, date: e.target.value })} />
              </label>
              <label>Jam
                <input type="time" value={waScheduleModal.time} onChange={(e) => setWaScheduleModal({ ...waScheduleModal, time: e.target.value })} />
              </label>
            </div>
            <p className="recruit-note">Lokasi terkirim otomatis: Head Office PT Armada Logistik Indonesia, Jalan Raya Perjuangan No. 11F, Kebon Jeruk, Jakarta Barat.</p>
            <div className="modal-actions">
              <button type="button" className="outline-action" onClick={() => setWaScheduleModal(null)}>Batal</button>
              <button type="button" className="primary-action" onClick={openWaScheduleMessage} disabled={!waScheduleModal.date || !waScheduleModal.time}>Buka WhatsApp</button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- Modal: Permintaan Tenaga Kerja (FR.HCGA.01.01) ---------------- */}
      {reqModalOpen && !readOnly && (
        <div className="modal-backdrop">
          <form className="employee-modal" onSubmit={(e) => { e.preventDefault(); void saveRequisition(); }}>
            <button type="button" className="modal-close" onClick={() => setReqModalOpen(false)}>×</button>
            <p className="eyebrow">FR.HCGA.01.01 · FORM PERMINTAAN TENAGA KERJA</p>
            <h2>{reqDraft.id ? "Ubah permintaan" : "Permintaan tambah karyawan"}</h2>
            <div className="form-grid">
              <label>Nama Pemohon<select required value={reqDraft.requester_employee_id} onChange={(e) => setReqDraft({ ...reqDraft, requester_employee_id: e.target.value })}>
                <option value="">Pilih karyawan</option>
                {employeeOptions.map((o) => <option key={o.id} value={o.id}>{o.full_name} ({o.employee_no})</option>)}
              </select></label>
              <label>Departemen / Divisi<select value={reqDraft.department_id} onChange={(e) => setReqDraft({ ...reqDraft, department_id: e.target.value })}>
                <option value="">Pilih bagian</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select></label>
              <label className="wide">Posisi yang Dibutuhkan<input required value={reqDraft.position_title} onChange={(e) => setReqDraft({ ...reqDraft, position_title: e.target.value })} placeholder="Contoh: Staff Admin Operasional" /></label>
              <label>Jumlah (orang)<input type="number" min={1} value={reqDraft.headcount} onChange={(e) => setReqDraft({ ...reqDraft, headcount: Number(e.target.value) })} /></label>
              <label>Target Tanggal Mulai Kerja<input type="date" value={reqDraft.target_start_date} onChange={(e) => setReqDraft({ ...reqDraft, target_start_date: e.target.value })} /></label>
              <label>Jenis Hubungan Kerja<select value={reqDraft.employment_relationship} onChange={(e) => setReqDraft({ ...reqDraft, employment_relationship: e.target.value as "pkwt" | "pkwtt" })}>
                <option value="pkwt">PKWT</option><option value="pkwtt">PKWTT</option>
              </select></label>
              {reqDraft.employment_relationship === "pkwt" && <label>Durasi PKWT<input value={reqDraft.pkwt_duration} onChange={(e) => setReqDraft({ ...reqDraft, pkwt_duration: e.target.value })} placeholder="Contoh: 6 bulan" /></label>}
              <label>Alasan Kebutuhan<select value={reqDraft.reason_type} onChange={(e) => setReqDraft({ ...reqDraft, reason_type: e.target.value as "penambahan" | "menggantikan" })}>
                <option value="penambahan">Penambahan</option><option value="menggantikan">Menggantikan</option>
              </select></label>
              {reqDraft.reason_type === "menggantikan" && <label>Menggantikan Karyawan<select value={reqDraft.replacing_employee_id} onChange={(e) => setReqDraft({ ...reqDraft, replacing_employee_id: e.target.value })}>
                <option value="">Pilih karyawan</option>
                {employeeOptions.map((o) => <option key={o.id} value={o.id}>{o.full_name} ({o.employee_no})</option>)}
              </select></label>}
              <label className="wide">Dasar Kebutuhan / Beban Kerja<input value={reqDraft.workload_basis} onChange={(e) => setReqDraft({ ...reqDraft, workload_basis: e.target.value })} /></label>
              <label>Usulan Gaji Min (Rp)<input inputMode="numeric" value={formatThousands(reqDraft.salary_range_min)} onChange={(e) => setReqDraft({ ...reqDraft, salary_range_min: unformatThousands(e.target.value) })} placeholder="Contoh: 5.000.000" /></label>
              <label>Usulan Gaji Maks (Rp)<input inputMode="numeric" value={formatThousands(reqDraft.salary_range_max)} onChange={(e) => setReqDraft({ ...reqDraft, salary_range_max: unformatThousands(e.target.value) })} placeholder="Contoh: 8.000.000" /></label>
              <label className="wide">Anggaran<input value={reqDraft.budget_note} onChange={(e) => setReqDraft({ ...reqDraft, budget_note: e.target.value })} /></label>
              <label>Kualifikasi: Usia<input value={reqDraft.qual_age} onChange={(e) => setReqDraft({ ...reqDraft, qual_age: e.target.value })} /></label>
              <label>Kualifikasi: Pendidikan<input value={reqDraft.qual_education} onChange={(e) => setReqDraft({ ...reqDraft, qual_education: e.target.value })} /></label>
              <label>Kualifikasi: Keterampilan<input value={reqDraft.qual_skill} onChange={(e) => setReqDraft({ ...reqDraft, qual_skill: e.target.value })} /></label>
              <label>Kualifikasi: Pengalaman<input value={reqDraft.qual_experience} onChange={(e) => setReqDraft({ ...reqDraft, qual_experience: e.target.value })} /></label>
              <label className="wide">Kualifikasi: Kompetensi / Lisensi<input value={reqDraft.qual_competency} onChange={(e) => setReqDraft({ ...reqDraft, qual_competency: e.target.value })} /></label>
            </div>
            <p style={{ fontSize: 11, color: "var(--muted)" }}>Kolom persetujuan Direktur pada dokumen cetak FR.HCGA.01.01 tetap ada sebagai bagian dokumen resmi (ditandatangani manual), bukan syarat lanjut proses di sistem.</p>
            <div className="modal-actions">
              <button type="button" className="reject-button" onClick={() => setReqModalOpen(false)}>Batal</button>
              <button type="submit" className="approve-button" disabled={reqSaving}>{reqSaving ? "Menyimpan…" : "Simpan"}</button>
            </div>
          </form>
        </div>
      )}

      {/* ---------------- Modal: Kandidat ---------------- */}
      {candModalOpen && !readOnly && (
        <div className="modal-backdrop">
          <form className="employee-modal" onSubmit={(e) => { e.preventDefault(); void saveCandidate(); }}>
            <button type="button" className="modal-close" onClick={() => setCandModalOpen(false)}>×</button>
            <p className="eyebrow">{candDraft.id ? "EDIT KANDIDAT" : "KANDIDAT BARU"}</p>
            <h2>{candDraft.id ? "Ubah data kandidat" : "Tambah kandidat"}</h2>
            <div className="form-grid">
              <label className="wide">Nama kandidat<input required value={candDraft.candidate_name} onChange={(e) => setCandDraft({ ...candDraft, candidate_name: e.target.value })} /></label>
              <label>Lowongan Terkait<select value={candDraft.requisition_id} onChange={(e) => setCandDraft({ ...candDraft, requisition_id: e.target.value })}>
                <option value="">(Tanpa lowongan / walk-in)</option>
                {requisitions.filter((r) => r.posting_status === "tayang").map((r) => <option key={r.id} value={r.id}>{r.position_title}</option>)}
              </select></label>
              <label>Posisi (level)<select value={candDraft.position_level} onChange={(e) => setCandDraft({ ...candDraft, position_level: e.target.value as CandidateRow["position_level"] })}>
                {Object.entries(LEVEL_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select></label>
              <label>Bagian<select value={candDraft.department_id} onChange={(e) => setCandDraft({ ...candDraft, department_id: e.target.value })}>
                <option value="">Pilih bagian</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select></label>
              <label>Jenis posisi<select value={candDraft.position_type} onChange={(e) => setCandDraft({ ...candDraft, position_type: e.target.value as CandidateRow["position_type"] })}>
                {Object.entries(POSITION_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select></label>
              <label>Tanggal screening<input type="date" value={candDraft.screening_date} onChange={(e) => setCandDraft({ ...candDraft, screening_date: e.target.value })} /></label>
              <label>No. telepon (WA)<input value={candDraft.phone_no} onChange={(e) => setCandDraft({ ...candDraft, phone_no: e.target.value })} placeholder="08xx-xxxx-xxxx" /></label>
              <label className="wide">Alamat singkat<input value={candDraft.short_address} onChange={(e) => setCandDraft({ ...candDraft, short_address: e.target.value })} placeholder="Contoh: Jakarta Barat" /></label>
            </div>
            <div className="modal-actions">
              <button type="button" className="reject-button" onClick={() => setCandModalOpen(false)}>Batal</button>
              <button type="submit" className="approve-button" disabled={candSaving}>{candSaving ? "Menyimpan…" : "Simpan"}</button>
            </div>
          </form>
        </div>
      )}

      {/* ---------------- Modal: Status editor ---------------- */}
      {statusEditor && (
        <div className="modal-backdrop">
          <form className="employee-modal hcga-status-modal" onSubmit={(e) => { e.preventDefault(); void submitStatusEditor(); }}>
            <button type="button" className="modal-close" onClick={() => setStatusEditor(null)}>×</button>
            <p className="eyebrow">{statusEditorIsUpdate ? "TAMBAH UPDATE PROGRES" : "UBAH STATUS"}</p>
            <h2>{statusEditor.row.candidate_name}</h2>
            <p className="hcga-status-modal-change">
              {statusEditorIsUpdate ? (
                <em className={`status-pill ${statusEditor.status}`}>{STATUS_LABEL[statusEditor.status]} (status tidak berubah)</em>
              ) : (
                <>
                  <em className={`status-pill ${activeEntry(statusEditor.row.history).status}`}>{STATUS_LABEL[activeEntry(statusEditor.row.history).status]}</em>
                  <span> → </span>
                  <em className={`status-pill ${statusEditor.status}`}>{STATUS_LABEL[statusEditor.status]}</em>
                </>
              )}
            </p>
            <div className="form-grid">
              <label className="wide">Pindahkan ke Tahap
                <select value={statusEditor.status} onChange={(e) => setStatusEditor((s) => s && { ...s, status: e.target.value })}>
                  {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                </select>
              </label>
              <label>Tanggal<input required type="date" value={statusEditor.date} onChange={(e) => setStatusEditor((s) => s && { ...s, date: e.target.value })} /></label>
              <label>Template catatan (opsional)<select value="" onChange={(e) => { const v = e.target.value; if (v) setStatusEditor((s) => s && { ...s, note: v }); }}>
                <option value="">-- pilih template catatan --</option>
                {(STATUS_REASONS[statusEditor.status] || []).map((r) => <option key={r} value={r}>{r}</option>)}
              </select></label>
              <label className="wide">Catatan<textarea rows={3} value={statusEditor.note} onChange={(e) => setStatusEditor((s) => s && { ...s, note: e.target.value })} placeholder="Tulis catatan proses secara manual di sini" /></label>
            </div>
            <div className="modal-actions">
              <button type="button" className="reject-button" onClick={() => setStatusEditor(null)}>Batal</button>
              <button type="submit" className="approve-button" disabled={statusSaving}>{statusSaving ? "Menyimpan…" : statusEditorIsUpdate ? "Simpan Update" : "Simpan Status"}</button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}

// ================================================================
// Blok Detail Kandidat: Biodata (FR.HCGA.01.02) / Checklist (FR.HCGA.01.04) /
// Penilaian Interview (FR.HCGA.01.03) + Surat (FR.HCGA.01.05/01.06) + Rekrut jadi Karyawan
// ================================================================
function CandidateDetailBlock({
  candidate, readOnly, departments, employeeOptions, onMessage, onChanged, onOpenStatusEditor, onOpenEdit, onDelete,
}: {
  candidate: CandidateRow; readOnly: boolean; departments: DepartmentOption[]; employeeOptions: EmployeeOption[];
  onMessage: (m: string) => void; onChanged: () => void;
  onOpenStatusEditor: (row: CandidateRow, status: string, isUpdate?: boolean) => void;
  onOpenEdit: (row: CandidateRow) => void; onDelete: (id: string) => void;
}) {
  const [detailTab, setDetailTab] = useState<"biodata" | "checklist" | "test" | "scoring">("biodata");
  const active = activeEntry(candidate.history);
  // V17.15: Penilaian Interview HARUS tetap terkunci sampai status kandidat
  // pernah diupdate ke "Wawancara" (atau tahap setelahnya) -- supaya alur
  // penilaian interview tidak tumpang tindih dengan tahap screening/test
  // yang belum sampai wawancara. Dicek dari SELURUH riwayat status (bukan
  // hanya status aktif saat ini), supaya tetap terbuka walau kandidat
  // kemudian dipindah ke status lain (mis. "Gagal" setelah sempat wawancara).
  const reachedInterviewStage = candidate.history.some((h) => ["wawancara", "penawaran", "onboarding", "diterima"].includes(h.status));
  // V17.17: Modul Test mengikuti pola kunci yang sama persis -- terkunci
  // sampai status kandidat pernah diupdate ke "Test" (atau tahap setelahnya).
  const reachedTestStage = candidate.history.some((h) => ["test", "wawancara", "penawaran", "onboarding", "diterima"].includes(h.status));

  return (
    <div className="recruit-detail-block" id="recruit-detail-block">
      <div className="recruit-detail-head">
        <div>
          <b>Detail Kandidat — {candidate.candidate_name}</b>
          <small>{LEVEL_LABEL[candidate.position_level]} · {candidate.requisition_title || candidate.department_name || "-"} · Tahap: {STATUS_LABEL[active.status]}</small>
        </div>
        {!readOnly && (
          <div className="employee-row-actions">
            <button className="table-edit" onClick={() => onOpenStatusEditor(candidate, active.status, true)}>Ubah Status / Update Progres</button>
            <button className="table-edit" onClick={() => onOpenEdit(candidate)}>Edit</button>
            <button className="reject-button" onClick={() => onDelete(candidate.id)}>Hapus</button>
          </div>
        )}
      </div>
      <div className="recruit-detail-subtabs">
        <button className={detailTab === "biodata" ? "active" : ""} onClick={() => setDetailTab("biodata")}>Biodata Kandidat</button>
        <button className={detailTab === "checklist" ? "active" : ""} onClick={() => setDetailTab("checklist")}>Checklist Dokumen ({candidate.checklist.filter((c) => c.status === "lengkap").length}/{candidate.checklist.length})</button>
        <button
          className={detailTab === "test" ? "active" : ""}
          disabled={!reachedTestStage}
          title={!reachedTestStage ? 'Terkunci — akan terbuka otomatis saat status kandidat diupdate menjadi "Test"' : undefined}
          onClick={() => reachedTestStage && setDetailTab("test")}
        >
          {!reachedTestStage ? "🔒 " : ""}Modul Test <span className="recruit-hcga-only-tag">HCGA</span>
        </button>
        <button
          className={detailTab === "scoring" ? "active" : ""}
          disabled={!reachedInterviewStage}
          title={!reachedInterviewStage ? 'Terkunci — akan terbuka otomatis saat status kandidat diupdate menjadi "Wawancara"' : undefined}
          onClick={() => reachedInterviewStage && setDetailTab("scoring")}
        >
          {!reachedInterviewStage ? "🔒 " : ""}Penilaian Interview <span className="recruit-hcga-only-tag">HCGA</span>
        </button>
      </div>
      {detailTab === "biodata" && <BiodataPanel candidate={candidate} readOnly={readOnly} onMessage={onMessage} onChanged={onChanged} />}
      {detailTab === "checklist" && <ChecklistPanel candidate={candidate} readOnly={readOnly} onMessage={onMessage} onChanged={onChanged} />}
      {detailTab === "test" && (reachedTestStage
        ? <TestModulePanel candidate={candidate} readOnly={readOnly} onMessage={onMessage} onChanged={onChanged} />
        : <div className="recruit-locked-banner">🔒 Modul Test terkunci — akan terbuka otomatis saat status kandidat diupdate menjadi &quot;Test&quot;, supaya alur tidak tumpang tindih dengan tahap sebelumnya.</div>
      )}
      {detailTab === "scoring" && (reachedInterviewStage
        ? <ScoringPanel candidate={candidate} readOnly={readOnly} employeeOptions={employeeOptions} onMessage={onMessage} onChanged={onChanged} />
        : <div className="recruit-locked-banner">🔒 Penilaian Interview terkunci — akan terbuka otomatis saat status kandidat diupdate menjadi &quot;Wawancara&quot;, supaya alur tidak tumpang tindih dengan tahap sebelumnya.</div>
      )}

      <div className="recruit-detail-panel">
        <LettersAndHirePanel candidate={candidate} readOnly={readOnly} departments={departments} employeeOptions={employeeOptions} onMessage={onMessage} onChanged={onChanged} />
      </div>
    </div>
  );
}

function BiodataPanel({ candidate, readOnly, onMessage, onChanged }: { candidate: CandidateRow; readOnly: boolean; onMessage: (m: string) => void; onChanged: () => void }) {
  const [draft, setDraft] = useState<NonNullable<CandidateProfile>>(candidate.profile || emptyProfile());
  const [saving, setSaving] = useState(false);
  const [linking, setLinking] = useState(false);
  const [linkInfo, setLinkInfo] = useState<{ token: string; expires_at: string } | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  // V17.15: biodata yang sudah DIISI MANDIRI oleh kandidat (submitted_at
  // terisi) dikunci secara default saat dibuka admin -- mencegah perubahan
  // tidak sengaja menimpa data yang sudah dikonfirmasi kandidat sendiri.
  // Admin masih bisa membuka kunci secara eksplisit ("Buka Kunci untuk
  // Edit") kalau memang perlu koreksi; kunci otomatis aktif lagi begitu
  // biodata disimpan atau saat berpindah ke kandidat lain.
  const [unlocked, setUnlocked] = useState(false);
  useEffect(() => { setDraft(candidate.profile || emptyProfile()); setLinkInfo(null); setUnlocked(false); }, [candidate.id, candidate.profile]);
  const isLockedBySubmission = !readOnly && !!draft.submitted_at && !unlocked;
  const viewOnly = readOnly || isLockedBySubmission;

  async function save() {
    setSaving(true);
    const { error } = await supabase.rpc("save_hcga_recruitment_candidate_profile", {
      p_candidate_id: candidate.id,
      p_birth_place: draft.birth_place || null, p_birth_date: draft.birth_date || null, p_id_number: draft.id_number || null,
      p_domicile_address: null, p_marital_status_admin: draft.marital_status_admin || null, p_email: draft.email || null,
      p_family_members: draft.family_members, p_education_history: draft.education_history, p_work_experience: draft.work_experience,
      p_courses_certifications: draft.courses_certifications, p_personality_traits: draft.personality_traits, p_skills_text: draft.skills_text || null,
      p_ref_work_name: draft.ref_work_name || null, p_ref_work_phone: draft.ref_work_phone || null, p_ref_work_institution: draft.ref_work_institution || null, p_ref_work_relation: draft.ref_work_relation || null,
      p_ref_prof_name: draft.ref_prof_name || null, p_ref_prof_phone: draft.ref_prof_phone || null, p_ref_prof_institution: draft.ref_prof_institution || null, p_ref_prof_relation: draft.ref_prof_relation || null,
      p_salary_expectation: draft.salary_expectation, p_source_of_info: draft.source_of_info || null,
      p_work_readiness: draft.work_readiness || null, p_current_status: draft.current_status || null,
      p_domicile_street_address: draft.domicile_street_address || null, p_domicile_province_code: draft.domicile_province_code || null,
      p_domicile_city_code: draft.domicile_city_code || null, p_domicile_district_code: draft.domicile_district_code || null,
      p_domicile_village_code: draft.domicile_village_code || null, p_domicile_postal_code: draft.domicile_postal_code || null,
      p_bank_name: draft.bank_name || null, p_bank_account_no: draft.bank_account_no || null, p_bank_account_name: draft.bank_account_name || null,
      p_screen_willing_mon_sat: draft.screen_willing_mon_sat, p_screen_domicile_jakbar: draft.screen_domicile_jakbar,
      p_screen_willing_relocate: draft.screen_domicile_jakbar === false ? draft.screen_willing_relocate : null,
      p_screen_bound_other_contract: draft.screen_bound_other_contract,
      p_gender: draft.gender || null, p_npwp_number: draft.npwp_number || null, p_ptkp_status: draft.ptkp_status || null,
    });
    setSaving(false);
    if (error) { onMessage(error.message); return; }
    onMessage("Biodata kandidat tersimpan.");
    setUnlocked(false);
    onChanged();
  }
  function updateAddress(patch: Partial<CandidateDomicileAddress>) {
    setDraft((d) => ({
      ...d,
      domicile_street_address: patch.street_address !== undefined ? patch.street_address : d.domicile_street_address,
      domicile_province_code: patch.province_code !== undefined ? patch.province_code : d.domicile_province_code,
      domicile_city_code: patch.city_code !== undefined ? patch.city_code : d.domicile_city_code,
      domicile_district_code: patch.district_code !== undefined ? patch.district_code : d.domicile_district_code,
      domicile_village_code: patch.village_code !== undefined ? patch.village_code : d.domicile_village_code,
      domicile_postal_code: patch.postal_code !== undefined ? patch.postal_code : d.domicile_postal_code,
    }));
  }
  async function generateLink() {
    setLinking(true);
    const { data, error } = await supabase.rpc("generate_hcga_candidate_self_fill_link", { p_candidate_id: candidate.id });
    setLinking(false);
    if (error) { onMessage(error.message); return; }
    setLinkInfo(data as { token: string; expires_at: string });
    setLinkCopied(false);
    onMessage("Tautan isi mandiri berhasil dibuat.");
    onChanged();
  }

  async function copySelfFillLink(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      onMessage("Gagal menyalin tautan — salin manual dari kolom teks.");
    }
  }

  function addRow<K extends keyof NonNullable<CandidateProfile>>(key: K, row: unknown) {
    setDraft((d) => ({ ...d, [key]: [...(d[key] as unknown[]), row] }) as NonNullable<CandidateProfile>);
  }
  function removeRow<K extends keyof NonNullable<CandidateProfile>>(key: K, idx: number) {
    setDraft((d) => ({ ...d, [key]: (d[key] as unknown[]).filter((_, i) => i !== idx) }) as NonNullable<CandidateProfile>);
  }
  function updateRow<K extends keyof NonNullable<CandidateProfile>>(key: K, idx: number, field: string, value: string) {
    setDraft((d) => ({ ...d, [key]: (d[key] as Record<string, string>[]).map((r, i) => (i === idx ? { ...r, [field]: value } : r)) }) as NonNullable<CandidateProfile>);
  }

  // PENTING (V17.3): base URL tautan isi mandiri SEBELUMNYA hardcoded ke
  // "https://ass.armadagroup.co.id" -- domain itu ternyata tidak resolve
  // sama sekali (DNS_PROBE_FINISHED_NXDOMAIN) sehingga tautan yang dibuat
  // selalu gagal dibuka oleh kandidat walau proses generate-nya sendiri
  // sukses. Diganti pakai window.location.origin supaya tautan SELALU
  // ikut domain sebenarnya tempat HCGA sedang membuka aplikasi ini --
  // otomatis benar di domain manapun aplikasi ini di-deploy, tidak perlu
  // hardcode lagi.
  const appOrigin = typeof window !== "undefined" ? window.location.origin : "";
  const selfFillUrl = linkInfo ? `${appOrigin}/rekrutmen/biodata/${linkInfo.token}` : draft.self_fill_token ? `${appOrigin}/rekrutmen/biodata/${draft.self_fill_token}` : null;

  return (
    <div className="recruit-detail-panel">
      {!readOnly && (
        <div className="recruit-selffill-banner">
          <span>
            {draft.submitted_at ? <>Diisi mandiri oleh kandidat — dikirim {fmtDateTime(draft.submitted_at)}</> : selfFillUrl ? <>Tautan isi mandiri: <code>{selfFillUrl}</code> (berlaku s.d. {fmtDateTime(linkInfo?.expires_at || draft.self_fill_expires_at)}) <button type="button" className="recruit-copy-link-btn" onClick={() => void copySelfFillLink(selfFillUrl)}>{linkCopied ? "Tersalin ✓" : "Salin Tautan"}</button></> : <>Belum ada tautan isi mandiri untuk kandidat ini.</>}
          </span>
          {!draft.submitted_at && <button type="button" className="outline-action" disabled={linking} onClick={() => void generateLink()}>{linking ? "Membuat…" : "Buat / Perbarui Tautan"}</button>}
        </div>
      )}

      {isLockedBySubmission && (
        <div className="recruit-locked-banner">
          <span>🔒 Biodata ini diisi &amp; dikirim mandiri oleh kandidat pada {fmtDateTime(draft.submitted_at)} — dikunci otomatis supaya tidak berubah tanpa sengaja.</span>
          <button type="button" className="outline-action" onClick={() => { if (window.confirm("Buka kunci biodata ini untuk diedit? Pastikan perubahan sudah dikonfirmasi ke kandidat.")) setUnlocked(true); }}>Buka Kunci untuk Edit</button>
        </div>
      )}
      {!readOnly && unlocked && draft.submitted_at && (
        <div className="recruit-locked-banner unlocked">
          <span>🔓 Mode edit aktif — biodata ini akan terkunci lagi otomatis setelah disimpan atau saat berpindah kandidat.</span>
        </div>
      )}

      <div className="recruit-section">
        <h4>A. Data Pribadi</h4>
        <div className="recruit-field-grid">
          <div className="recruit-field-row"><label>Nama Lengkap</label><div className="recruit-value">{candidate.candidate_name}</div></div>
          <div className="recruit-field-row"><label>No. HP</label><div className="recruit-value">{candidate.phone_no || "-"}</div></div>
          {viewOnly ? (
            <>
              <div className="recruit-field-row"><label>Tempat, Tanggal Lahir</label><div className="recruit-value">{draft.birth_place || "-"}, {fmtDate(draft.birth_date)}</div></div>
              <div className="recruit-field-row"><label>Jenis Kelamin</label><div className="recruit-value">{draft.gender === "male" ? "Laki-laki" : draft.gender === "female" ? "Perempuan" : "-"}</div></div>
              <div className="recruit-field-row"><label>No. KTP</label><div className="recruit-value">{draft.id_number || "-"}</div></div>
              <div className="recruit-field-row"><label>No. NPWP</label><div className="recruit-value">{draft.npwp_number || "-"}</div></div>
              <div className="recruit-field-row"><label>Email</label><div className="recruit-value">{draft.email || "-"}</div></div>
              <div className="recruit-field-row"><label>Status PTKP</label><div className="recruit-value">{draft.ptkp_status || "-"}</div></div>
              <div className="recruit-field-row"><label>Alamat Domisili</label><div className="recruit-value">{draft.domicile_address || "-"}</div></div>
              <div className="recruit-field-row"><label>Rekening Bank</label><div className="recruit-value">{draft.bank_name ? `${draft.bank_name} — ${draft.bank_account_no || "-"} a.n. ${draft.bank_account_name || "-"}` : "-"}</div></div>
            </>
          ) : (
            <>
              <label>Tempat Lahir<input value={draft.birth_place || ""} onChange={(e) => setDraft({ ...draft, birth_place: e.target.value })} /></label>
              <label>Tanggal Lahir<input type="date" value={draft.birth_date || ""} onChange={(e) => setDraft({ ...draft, birth_date: e.target.value })} /></label>
              <label>Jenis Kelamin<select value={draft.gender || ""} onChange={(e) => setDraft({ ...draft, gender: e.target.value })}>
                <option value="">Pilih</option><option value="male">Laki-laki</option><option value="female">Perempuan</option>
              </select></label>
              <label>No. KTP<input value={draft.id_number || ""} onChange={(e) => setDraft({ ...draft, id_number: e.target.value })} /></label>
              <label>No. NPWP<input value={draft.npwp_number || ""} onChange={(e) => setDraft({ ...draft, npwp_number: e.target.value })} placeholder="Kosongkan jika belum punya" /></label>
              <label>Email<input type="email" value={draft.email || ""} onChange={(e) => setDraft({ ...draft, email: e.target.value })} /></label>
              <label>Status PTKP<select value={draft.ptkp_status || ""} onChange={(e) => setDraft({ ...draft, ptkp_status: e.target.value })}>
                <option value="">Pilih</option>{PTKP_OPTIONS.map((p) => <option key={p} value={p}>{p}</option>)}
              </select></label>
            </>
          )}
        </div>
        {!viewOnly && (
          <>
            <p className="recruit-subhead">Alamat Domisili</p>
            <div className="recruit-field-grid">
              <CandidateDomicileAddressFields value={profileAddress(draft)} onChange={updateAddress} wideClassName="wide" />
            </div>
            <p className="recruit-subhead">Data Rekening Bank</p>
            <div className="recruit-field-grid">
              <label>Nama Bank<input value={draft.bank_name || ""} onChange={(e) => setDraft({ ...draft, bank_name: e.target.value })} placeholder="Contoh: BCA / Mandiri / BRI" /></label>
              <label>No. Rekening<input value={draft.bank_account_no || ""} onChange={(e) => setDraft({ ...draft, bank_account_no: e.target.value })} /></label>
              <label className="wide">Nama Pemilik Rekening<input value={draft.bank_account_name || ""} onChange={(e) => setDraft({ ...draft, bank_account_name: e.target.value })} /></label>
            </div>
            <p className="recruit-subhead">Pertanyaan Skrining</p>
            <div className="recruit-field-grid">
              <YesNoQuestion label="Bersedia bekerja dengan sistem hari kerja Senin–Sabtu?" value={draft.screen_willing_mon_sat} onChange={(v) => setDraft({ ...draft, screen_willing_mon_sat: v })} />
              <YesNoQuestion label="Apakah berdomisili di Jakarta Barat?" value={draft.screen_domicile_jakbar} onChange={(v) => setDraft({ ...draft, screen_domicile_jakbar: v, screen_willing_relocate: v === true ? null : draft.screen_willing_relocate })} />
              {draft.screen_domicile_jakbar === false && (
                <YesNoQuestion label="Karena tidak berdomisili di Jakarta Barat, bersedia relokasi tempat tinggal?" value={draft.screen_willing_relocate} onChange={(v) => setDraft({ ...draft, screen_willing_relocate: v })} />
              )}
              <YesNoQuestion label="Masih terikat kontrak/bekerja di tempat lain saat ini?" value={draft.screen_bound_other_contract} onChange={(v) => setDraft({ ...draft, screen_bound_other_contract: v })} />
            </div>
          </>
        )}
        {viewOnly && (draft.screen_willing_mon_sat !== null || draft.screen_domicile_jakbar !== null || draft.screen_bound_other_contract !== null) && (
          <>
            <p className="recruit-subhead">Pertanyaan Skrining</p>
            <div className="recruit-field-grid">
              <div className="recruit-field-row"><label>Kerja Senin–Sabtu</label><div className="recruit-value">{draft.screen_willing_mon_sat === null ? "-" : draft.screen_willing_mon_sat ? "Ya" : "Tidak"}</div></div>
              <div className="recruit-field-row"><label>Domisili Jakarta Barat</label><div className="recruit-value">{draft.screen_domicile_jakbar === null ? "-" : draft.screen_domicile_jakbar ? "Ya" : "Tidak"}</div></div>
              {draft.screen_domicile_jakbar === false && <div className="recruit-field-row"><label>Bersedia Relokasi</label><div className="recruit-value">{draft.screen_willing_relocate === null ? "-" : draft.screen_willing_relocate ? "Ya" : "Tidak"}</div></div>}
              <div className="recruit-field-row"><label>Masih Terikat Kontrak Lain</label><div className="recruit-value">{draft.screen_bound_other_contract === null ? "-" : draft.screen_bound_other_contract ? "Ya" : "Tidak"}</div></div>
            </div>
          </>
        )}
      </div>

      <div className="recruit-section">
        <h4>B. Susunan Keluarga</h4>
        <table className="recruit-mini-table">
          <thead><tr><th>Hubungan</th><th>Nama</th><th>Usia</th><th>Pendidikan</th><th>Pekerjaan</th>{!viewOnly && <th></th>}</tr></thead>
          <tbody>
            {draft.family_members.map((r, i) => (
              <tr key={i}>
                {viewOnly ? (<><td>{r.hubungan}</td><td>{r.nama}</td><td>{r.usia}</td><td>{r.pendidikan}</td><td>{r.pekerjaan}</td></>) : (<>
                  <td><input value={r.hubungan} onChange={(e) => updateRow("family_members", i, "hubungan", e.target.value)} placeholder="Ayah/Ibu/Saudara/dll" /></td>
                  <td><input value={r.nama} onChange={(e) => updateRow("family_members", i, "nama", e.target.value)} /></td>
                  <td><input value={r.usia} onChange={(e) => updateRow("family_members", i, "usia", e.target.value)} /></td>
                  <td><input value={r.pendidikan} onChange={(e) => updateRow("family_members", i, "pendidikan", e.target.value)} /></td>
                  <td><input value={r.pekerjaan} onChange={(e) => updateRow("family_members", i, "pekerjaan", e.target.value)} /></td>
                  <td><button type="button" className="recruit-row-remove" onClick={() => removeRow("family_members", i)}>×</button></td>
                </>)}
              </tr>
            ))}
            {!draft.family_members.length && <tr><td colSpan={6} className="table-empty">Belum ada data.</td></tr>}
          </tbody>
        </table>
        {!viewOnly && <button type="button" className="recruit-row-add" onClick={() => addRow("family_members", { hubungan: "", nama: "", usia: "", pendidikan: "", pekerjaan: "" })}>+ Tambah Anggota Keluarga</button>}
      </div>

      <div className="recruit-section">
        <h4>C. Riwayat Pendidikan</h4>
        <table className="recruit-mini-table">
          <thead><tr><th>Jenjang</th><th>Institusi</th><th>Jurusan</th><th>Tahun Lulus</th><th>Nilai/IPK</th>{!viewOnly && <th></th>}</tr></thead>
          <tbody>
            {draft.education_history.map((r, i) => (
              <tr key={i}>
                {viewOnly ? (<><td>{r.jenjang}</td><td>{r.institusi}</td><td>{r.jurusan}</td><td>{r.tahun_lulus}</td><td>{r.nilai}</td></>) : (<>
                  <td><input value={r.jenjang} onChange={(e) => updateRow("education_history", i, "jenjang", e.target.value)} placeholder="SMA/D3/S1" /></td>
                  <td><input value={r.institusi} onChange={(e) => updateRow("education_history", i, "institusi", e.target.value)} /></td>
                  <td><input value={r.jurusan} onChange={(e) => updateRow("education_history", i, "jurusan", e.target.value)} /></td>
                  <td><input value={r.tahun_lulus} onChange={(e) => updateRow("education_history", i, "tahun_lulus", e.target.value)} /></td>
                  <td><input value={r.nilai} onChange={(e) => updateRow("education_history", i, "nilai", e.target.value)} /></td>
                  <td><button type="button" className="recruit-row-remove" onClick={() => removeRow("education_history", i)}>×</button></td>
                </>)}
              </tr>
            ))}
            {!draft.education_history.length && <tr><td colSpan={6} className="table-empty">Belum ada data.</td></tr>}
          </tbody>
        </table>
        {!viewOnly && <button type="button" className="recruit-row-add" onClick={() => addRow("education_history", { jenjang: "", institusi: "", jurusan: "", tahun_lulus: "", nilai: "" })}>+ Tambah Pendidikan</button>}
      </div>

      <div className="recruit-section">
        <h4>D. Riwayat Pengalaman Kerja</h4>
        <table className="recruit-mini-table">
          <thead><tr><th>Perusahaan</th><th>Jabatan</th><th>Periode</th><th>Alasan Keluar</th>{!viewOnly && <th></th>}</tr></thead>
          <tbody>
            {draft.work_experience.map((r, i) => (
              <tr key={i}>
                {viewOnly ? (<><td>{r.perusahaan}</td><td>{r.jabatan}</td><td>{r.periode}</td><td>{r.alasan_keluar}</td></>) : (<>
                  <td><input value={r.perusahaan} onChange={(e) => updateRow("work_experience", i, "perusahaan", e.target.value)} /></td>
                  <td><input value={r.jabatan} onChange={(e) => updateRow("work_experience", i, "jabatan", e.target.value)} /></td>
                  <td><input value={r.periode} onChange={(e) => updateRow("work_experience", i, "periode", e.target.value)} placeholder="2022-2026" /></td>
                  <td><input value={r.alasan_keluar} onChange={(e) => updateRow("work_experience", i, "alasan_keluar", e.target.value)} /></td>
                  <td><button type="button" className="recruit-row-remove" onClick={() => removeRow("work_experience", i)}>×</button></td>
                </>)}
              </tr>
            ))}
            {!draft.work_experience.length && <tr><td colSpan={5} className="table-empty">Belum ada data.</td></tr>}
          </tbody>
        </table>
        {!viewOnly && <button type="button" className="recruit-row-add" onClick={() => addRow("work_experience", { perusahaan: "", jabatan: "", periode: "", alasan_keluar: "" })}>+ Tambah Pengalaman Kerja</button>}
      </div>

      <div className="recruit-section">
        <h4>E. Kursus / Training / Sertifikasi</h4>
        <table className="recruit-mini-table">
          <thead><tr><th>Bidang</th><th>Penyelenggara</th><th>Sertifikasi</th><th>Tahun</th>{!viewOnly && <th></th>}</tr></thead>
          <tbody>
            {draft.courses_certifications.map((r, i) => (
              <tr key={i}>
                {viewOnly ? (<><td>{r.bidang}</td><td>{r.penyelenggara}</td><td>{r.sertifikasi}</td><td>{r.tahun}</td></>) : (<>
                  <td><input value={r.bidang} onChange={(e) => updateRow("courses_certifications", i, "bidang", e.target.value)} /></td>
                  <td><input value={r.penyelenggara} onChange={(e) => updateRow("courses_certifications", i, "penyelenggara", e.target.value)} /></td>
                  <td><input value={r.sertifikasi} onChange={(e) => updateRow("courses_certifications", i, "sertifikasi", e.target.value)} /></td>
                  <td><input value={r.tahun} onChange={(e) => updateRow("courses_certifications", i, "tahun", e.target.value)} /></td>
                  <td><button type="button" className="recruit-row-remove" onClick={() => removeRow("courses_certifications", i)}>×</button></td>
                </>)}
              </tr>
            ))}
            {!draft.courses_certifications.length && <tr><td colSpan={5} className="table-empty">Belum ada data.</td></tr>}
          </tbody>
        </table>
        {!viewOnly && <button type="button" className="recruit-row-add" onClick={() => addRow("courses_certifications", { bidang: "", penyelenggara: "", sertifikasi: "", tahun: "" })}>+ Tambah Kursus/Sertifikasi</button>}
      </div>

      <div className="recruit-section">
        <h4>F. Keterampilan</h4>
        {viewOnly ? (
          <p style={{ fontSize: 12, color: "var(--ink)", whiteSpace: "pre-wrap" }}>{draft.skills_text || "-"}</p>
        ) : (
          <label className="recruit-textarea-label">Keterampilan dan contoh penerapannya dalam pekerjaan
            <textarea rows={3} value={draft.skills_text || ""} onChange={(e) => setDraft({ ...draft, skills_text: e.target.value })} />
          </label>
        )}
      </div>

      <div className="recruit-section">
        <h4>G. Sifat Kepribadian</h4>
        <table className="recruit-mini-table">
          <thead><tr><th>Kekuatan</th><th>Area Pengembangan</th>{!viewOnly && <th></th>}</tr></thead>
          <tbody>
            {draft.personality_traits.map((r, i) => (
              <tr key={i}>
                {viewOnly ? (<><td>{r.kekuatan}</td><td>{r.area_pengembangan}</td></>) : (<>
                  <td><input value={r.kekuatan} onChange={(e) => updateRow("personality_traits", i, "kekuatan", e.target.value)} /></td>
                  <td><input value={r.area_pengembangan} onChange={(e) => updateRow("personality_traits", i, "area_pengembangan", e.target.value)} /></td>
                  <td><button type="button" className="recruit-row-remove" onClick={() => removeRow("personality_traits", i)}>×</button></td>
                </>)}
              </tr>
            ))}
            {!draft.personality_traits.length && <tr><td colSpan={3} className="table-empty">Belum ada data.</td></tr>}
          </tbody>
        </table>
        {!viewOnly && <button type="button" className="recruit-row-add" onClick={() => addRow("personality_traits", { kekuatan: "", area_pengembangan: "" })}>+ Tambah Sifat</button>}
      </div>

      <div className="recruit-section">
        <h4>H. Referensi</h4>
        <div className="recruit-field-grid">
          <label>Referensi Kerja - Nama<input disabled={viewOnly} value={draft.ref_work_name || ""} onChange={(e) => setDraft({ ...draft, ref_work_name: e.target.value })} /></label>
          <label>Referensi Kerja - No. Telepon<input disabled={viewOnly} value={draft.ref_work_phone || ""} onChange={(e) => setDraft({ ...draft, ref_work_phone: e.target.value })} /></label>
          <label>Referensi Kerja - Instansi/Jabatan<input disabled={viewOnly} value={draft.ref_work_institution || ""} onChange={(e) => setDraft({ ...draft, ref_work_institution: e.target.value })} /></label>
          <label>Referensi Kerja - Hubungan<input disabled={viewOnly} value={draft.ref_work_relation || ""} onChange={(e) => setDraft({ ...draft, ref_work_relation: e.target.value })} /></label>
          <label>Referensi Profesional - Nama<input disabled={viewOnly} value={draft.ref_prof_name || ""} onChange={(e) => setDraft({ ...draft, ref_prof_name: e.target.value })} /></label>
          <label>Referensi Profesional - No. Telepon<input disabled={viewOnly} value={draft.ref_prof_phone || ""} onChange={(e) => setDraft({ ...draft, ref_prof_phone: e.target.value })} /></label>
          <label>Referensi Profesional - Instansi/Jabatan<input disabled={viewOnly} value={draft.ref_prof_institution || ""} onChange={(e) => setDraft({ ...draft, ref_prof_institution: e.target.value })} /></label>
          <label>Referensi Profesional - Hubungan<input disabled={viewOnly} value={draft.ref_prof_relation || ""} onChange={(e) => setDraft({ ...draft, ref_prof_relation: e.target.value })} /></label>
        </div>
      </div>

      <div className="recruit-section">
        <h4>I. Informasi Tambahan</h4>
        <div className="recruit-field-grid">
          <label>Ekspektasi Gaji (Rp/bulan)<input disabled={viewOnly} inputMode="numeric" value={draft.salary_expectation !== null && draft.salary_expectation !== undefined ? formatThousands(String(draft.salary_expectation)) : ""} onChange={(e) => { const digits = unformatThousands(e.target.value); setDraft({ ...draft, salary_expectation: digits ? Number(digits) : null }); }} placeholder="Contoh: 5.000.000" /></label>
          <label>Sumber Informasi Lowongan<input disabled={viewOnly} value={draft.source_of_info || ""} onChange={(e) => setDraft({ ...draft, source_of_info: e.target.value })} placeholder="Referensi karyawan / Job portal / dll" /></label>
          <label>Kesiapan Kerja <span className="recruit-new-tag">BARU</span><input disabled={viewOnly} value={draft.work_readiness || ""} onChange={(e) => setDraft({ ...draft, work_readiness: e.target.value })} placeholder="Contoh: siap mulai 2 minggu setelah offering" /></label>
          <label>Status Saat Ini <span className="recruit-new-tag">BARU</span><input disabled={viewOnly} value={draft.current_status || ""} onChange={(e) => setDraft({ ...draft, current_status: e.target.value })} placeholder="Contoh: masih bekerja, perlu notice period" /></label>
        </div>
      </div>

      {!viewOnly && (
        <div className="modal-actions" style={{ padding: 0, marginTop: 16 }}>
          <button type="button" className="approve-button" disabled={saving} onClick={() => void save()}>{saving ? "Menyimpan…" : "Simpan Biodata"}</button>
        </div>
      )}
      <p style={{ fontSize: 11, color: "var(--muted)", marginTop: 10 }}>Struktur field ini selaras dengan modul Data Karyawan sehingga saat kandidat direkrut, data ini otomatis dipetakan ke data karyawan baru.</p>
    </div>
  );
}

function ChecklistPanel({ candidate, readOnly, onMessage, onChanged }: { candidate: CandidateRow; readOnly: boolean; onMessage: (m: string) => void; onChanged: () => void }) {
  const [savingId, setSavingId] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  async function setStatus(row: ChecklistEntry, status: "lengkap" | "belum" | "na") {
    setSavingId(row.id);
    const { error } = await supabase.rpc("set_hcga_recruitment_document_status", { p_checklist_id: row.id, p_status: status, p_note: notes[row.id] ?? row.note });
    setSavingId(null);
    if (error) { onMessage(error.message); return; }
    onChanged();
  }
  return (
    <div className="recruit-detail-panel">
      <table className="recruit-mini-table">
        <thead><tr><th>No.</th><th>Dokumen</th><th>Status</th><th>Keterangan</th></tr></thead>
        <tbody>
          {candidate.checklist.map((row, i) => (
            <tr key={row.id}>
              <td>{i + 1}</td>
              <td>{row.document_name}</td>
              <td>
                {readOnly ? (
                  <span className={`recruit-checklist-status ${row.status}`}>{row.status === "lengkap" ? "Lengkap" : row.status === "belum" ? "Belum" : "N/A"}</span>
                ) : (
                  <select className={`recruit-checklist-status ${row.status}`} value={row.status} disabled={savingId === row.id} onChange={(e) => void setStatus(row, e.target.value as "lengkap" | "belum" | "na")}>
                    <option value="lengkap">Lengkap</option><option value="belum">Belum</option><option value="na">N/A</option>
                  </select>
                )}
              </td>
              <td>
                {readOnly ? (row.note || "-") : (
                  <input defaultValue={row.note || ""} placeholder="Keterangan (opsional)" onChange={(e) => setNotes((n) => ({ ...n, [row.id]: e.target.value }))} onBlur={() => void setStatus(row, row.status)} />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const ASPECT_ORDER = ["integritas", "motivasi", "komunikasi", "kerja_sama", "adaptasi_disiplin", "pengetahuan_jabatan", "keterampilan_praktis", "pemecahan_masalah", "mutu_ketelitian", "sop_k3"];

// V17.5: perhitungan H/T/NA/Grade & rekomendasi otomatis, mengikuti persis
// rumus di RPC finalize_hcga_recruitment_interview dan grid resmi
// FR.HCGA.01.03 (bagian D.2). Dipakai untuk pratinjau LIVE (sebelum
// finalisasi) supaya pewawancara melihat hasil sebelum submit, dan untuk
// mengisi default dropdown "Rekomendasi Pewawancara" secara otomatis --
// dropdown tetap bisa diubah manual (form resmi mengizinkan penyimpangan
// dari grade asalkan didokumentasikan di catatan tindak lanjut).
function computeInterviewAssessment(scores: ScoreEntry[]): {
  complete: boolean;
  h: number | null;
  t: number | null;
  na: number | null;
  grade: "A" | "B" | "C" | "D" | "E" | null;
  mandatoryMet: boolean;
  suggestedRecommendation: "direkomendasikan" | "dipertimbangkan_ulang" | "tidak_direkomendasikan" | null;
} {
  const hcga = scores.filter((s) => s.rater_type === "hcga");
  const user = scores.filter((s) => s.rater_type === "user");
  const complete = scores.length === 10 && scores.every((s) => s.score !== null && s.score !== undefined && (s.evidence_text || "").trim() !== "");
  if (!complete) return { complete: false, h: null, t: null, na: null, grade: null, mandatoryMet: false, suggestedRecommendation: null };
  const sum = (rows: ScoreEntry[]) => rows.reduce((acc, r) => acc + (r.score ?? 0), 0);
  const h = Math.round((sum(hcga) / 25) * 100 * 100) / 100;
  const t = Math.round((sum(user) / 25) * 100 * 100) / 100;
  const na = Math.round((h * 0.4 + t * 0.6) * 100) / 100;
  const grade: "A" | "B" | "C" | "D" | "E" = na >= 85 ? "A" : na >= 70 ? "B" : na >= 60 ? "C" : na >= 40 ? "D" : "E";
  const mandatoryMet = scores.every((s) => (s.score ?? 0) >= 3);
  let suggestedRecommendation: "direkomendasikan" | "dipertimbangkan_ulang" | "tidak_direkomendasikan";
  if (!mandatoryMet) suggestedRecommendation = "tidak_direkomendasikan";
  else if (grade === "A" || grade === "B") suggestedRecommendation = "direkomendasikan";
  else if (grade === "C") suggestedRecommendation = "dipertimbangkan_ulang";
  else suggestedRecommendation = "tidak_direkomendasikan";
  return { complete: true, h, t, na, grade, mandatoryMet, suggestedRecommendation };
}

const RECOMMENDATION_LABEL: Record<"direkomendasikan" | "dipertimbangkan_ulang" | "tidak_direkomendasikan", string> = {
  direkomendasikan: "Direkomendasikan",
  dipertimbangkan_ulang: "Dipertimbangkan Ulang",
  tidak_direkomendasikan: "Tidak Direkomendasikan",
};

// ================================================================
// Modul Test (V17.17) -- panel "Modul Test" pada detail kandidat rekrutmen.
// Meniru pola BiodataPanel (tautan self-fill + tombol WA) & ScoringPanel
// (kesimpulan manual HCGA), TAPI skor test SELALU dihitung server-side
// (score_hcga_recruitment_test, lihat migration ...v18.sql) -- panel ini
// hanya menampilkan hasil yang sudah dihitung server, tidak pernah
// menghitung ulang di klien. DISC/Pauli/Raven/Big Five (prioritas 1-4
// menurut instruksi user) BELUM ditambahkan di sini -- akan menyusul satu
// per satu ke MODULE_ORDER (testModuleContent.ts) + score_hcga_recruitment_test
// setelah 4 modul awal ini (EQ/GCA/WPI/STA) berjalan stabil.
//
// V20 (25 Sep 2026): tombol "Buat Tautan Test" di bawah otomatis menugaskan
// SEMUA modul online dari katalog (hcga_recruitment_test_online_catalog() di
// migration ...auto_assign_all_online_v20.sql) -- HCGA tidak lagi memilih
// modul satu per satu di UI ini.
// ================================================================
const TEST_CONCLUSION_OPTIONS: { value: "" | "lulus" | "tidak_lulus" | "perlu_ditinjau"; label: string }[] = [
  { value: "", label: "Belum Ditentukan" },
  { value: "lulus", label: "Lulus" },
  { value: "tidak_lulus", label: "Tidak Lulus" },
  { value: "perlu_ditinjau", label: "Perlu Ditinjau" },
];

function TestModulePanel({ candidate, readOnly, onMessage, onChanged }: { candidate: CandidateRow; readOnly: boolean; onMessage: (m: string) => void; onChanged: () => void }) {
  // V20 (25 Sep 2026): modul test ONLINE tidak lagi dipilih manual satu per
  // satu -- "Buat Tautan Test" di bawah otomatis menugaskan SELURUH modul
  // katalog (lihat hcga_recruitment_test_online_catalog() di migration
  // ...auto_assign_all_online_v20.sql). Form "+ Tambah Test" di sini sekarang
  // HANYA untuk input hasil test OFFLINE/manual (test tertulis di atas kertas
  // dsb.) -- bukan lagi untuk menambah modul online.
  const [showAddForm, setShowAddForm] = useState(false);
  const [offlineType, setOfflineType] = useState("");
  const [offlineScore, setOfflineScore] = useState("");
  const [offlineDate, setOfflineDate] = useState(todayIso());
  const [offlineNote, setOfflineNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  // V19 (25 Sep 2026): SATU token sesi per kandidat (bukan lagi per-assignment) --
  // lihat waMessageTestSession & migration ...recruitment_test_unified_session_v19.sql.
  const [sessionLinkInfo, setSessionLinkInfo] = useState<{ token: string; expires_at: string } | null>(null);
  const [sessionLinkBusy, setSessionLinkBusy] = useState(false);
  const [sessionCopied, setSessionCopied] = useState(false);
  useEffect(() => { setSessionLinkInfo(null); setSessionCopied(false); }, [candidate.id]);

  const [conclusionStatus, setConclusionStatus] = useState<"" | "lulus" | "tidak_lulus" | "perlu_ditinjau">(candidate.test_conclusion_status || "");
  const [conclusionNote, setConclusionNote] = useState(candidate.test_conclusion_note || "");
  const [savingConclusion, setSavingConclusion] = useState(false);
  const [savedFlag, setSavedFlag] = useState("");
  useEffect(() => {
    setConclusionStatus(candidate.test_conclusion_status || "");
    setConclusionNote(candidate.test_conclusion_note || "");
  }, [candidate.id, candidate.test_conclusion_status, candidate.test_conclusion_note]);

  const [pdfViewer, setPdfViewer] = useState<{ title: string; blobUrl: string; fileName: string } | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  function closePdfViewer() {
    if (pdfViewer) URL.revokeObjectURL(pdfViewer.blobUrl);
    setPdfViewer(null);
  }

  const appOrigin = typeof window !== "undefined" ? window.location.origin : "";
  const assignments = candidate.test_assignments || [];
  const pendingOnlineAssignments = assignments.filter((a) => a.mode === "online" && a.status === "menunggu");
  // V17.25 (25 Sep 2026, laporan user): sebelumnya Kesimpulan & Rekomendasi
  // selalu tampil aktif walau BELUM ADA hasil test sama sekali (termasuk
  // menampilkan kesimpulan lama yang jadi tidak nyambung begitu assignment
  // lama dihapus/diganti) -- membingungkan karena tampak seperti keputusan
  // sudah diambil padahal kandidat belum mengerjakan apa pun. Sekarang
  // digerbang: baru aktif setelah minimal 1 hasil test tersedia (online yang
  // sudah dikerjakan kandidat ATAU offline yang diinput manual -- keduanya
  // ditandai status 'selesai' di database).
  const hasAnyResult = assignments.some((a) => a.status === "selesai");
  const [refreshing, setRefreshing] = useState(false);
  function refreshResults() {
    setRefreshing(true);
    onChanged();
    window.setTimeout(() => setRefreshing(false), 900);
  }
  const effectiveSessionToken = sessionLinkInfo?.token || candidate.test_session_token;
  const effectiveSessionExpires = sessionLinkInfo?.expires_at || candidate.test_session_expires_at;
  const sessionExpired = !effectiveSessionExpires || new Date(effectiveSessionExpires) < new Date();

  function resetAddForm() {
    setOfflineType(""); setOfflineScore(""); setOfflineDate(todayIso()); setOfflineNote("");
  }

  async function submitAddForm() {
    if (!offlineType.trim()) { onMessage("Jenis test wajib diisi."); return; }
    setSaving(true);
    const { error } = await supabase.rpc("add_hcga_recruitment_test_offline", {
      p_candidate_id: candidate.id, p_test_type: offlineType.trim(),
      p_manual_score: offlineScore || null, p_manual_date: offlineDate || null, p_manual_note: offlineNote || null,
    });
    setSaving(false);
    if (error) { onMessage(error.message); return; }
    onMessage("Hasil test offline tersimpan.");
    setShowAddForm(false);
    resetAddForm();
    onChanged();
  }

  async function deleteAssignment(id: string) {
    if (!window.confirm("Hapus test ini? Tindakan ini tidak bisa dibatalkan.")) return;
    setDeletingId(id);
    const { error } = await supabase.rpc("delete_hcga_recruitment_test_assignment", { p_id: id });
    setDeletingId(null);
    if (error) { onMessage(error.message); return; }
    onChanged();
  }

  // V19: generate/perbarui SATU tautan sesi test untuk seluruh modul online
  // milik kandidat ini yang masih berstatus menunggu (mencakup modul yang
  // ditambahkan belakangan juga, tanpa perlu generate ulang, selama tautan
  // belum kedaluwarsa -- lihat get_candidate_test_session di migration).
  async function generateSessionLink() {
    setSessionLinkBusy(true);
    const { data, error } = await supabase.rpc("generate_hcga_recruitment_test_session_link", { p_candidate_id: candidate.id });
    setSessionLinkBusy(false);
    if (error) { onMessage(error.message); return; }
    const payload = data as { token: string; expires_at: string; pending_count: number } | null;
    if (payload?.token) {
      setSessionLinkInfo({ token: payload.token, expires_at: payload.expires_at });
      onMessage(`Tautan test berhasil dibuat/diperbarui, mencakup ${payload.pending_count} modul online.`);
      onChanged();
    }
  }

  async function copySessionLink() {
    if (!effectiveSessionToken) return;
    const link = `${appOrigin}/rekrutmen/test/${effectiveSessionToken}`;
    try {
      await navigator.clipboard.writeText(link);
      setSessionCopied(true);
      window.setTimeout(() => setSessionCopied(false), 2000);
    } catch {
      onMessage("Gagal menyalin tautan — salin manual dari kolom teks.");
    }
  }

  function sendSessionWa() {
    if (!effectiveSessionToken) return;
    const text = waMessageTestSession(candidate, effectiveSessionToken, appOrigin, pendingOnlineAssignments.map((a) => a.test_type));
    const url = waUrl(candidate.phone_no, text);
    if (!url) { onMessage(`${candidate.candidate_name} belum punya nomor HP yang valid untuk dikirimi WhatsApp.`); return; }
    window.open(url, "_blank", "noopener,noreferrer");
  }

  async function saveConclusion() {
    setSavingConclusion(true);
    const { error } = await supabase.rpc("set_hcga_recruitment_test_conclusion", {
      p_candidate_id: candidate.id, p_status: conclusionStatus || null, p_note: conclusionNote || null,
    });
    setSavingConclusion(false);
    if (error) { onMessage(error.message); return; }
    setSavedFlag(`Tersimpan ${new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}`);
    window.setTimeout(() => setSavedFlag(""), 2500);
    onChanged();
  }

  async function viewTestReportPdf() {
    setPdfBusy(true);
    try {
      const modules: TestReportModuleResult[] = assignments.map((a) => {
        const modeLabel = a.mode === "online" ? (a.status === "selesai" ? "Online · Selesai" : "Online · Menunggu Kandidat") : "Offline";
        // Fix (audit 25 Sep 2026): online + belum ada a.result berarti kandidat belum
        // mengerjakan sama sekali -- ini BUKAN "manual" (dulu keduanya sama-sama masuk
        // cabang manual sehingga laporan PDF salah menulis "diinput manual oleh HCGA"
        // untuk test yang justru belum diisi siapa pun).
        if (a.mode === "online" && !a.result) {
          return { kind: "pending", label: a.test_type, modeLabel, expiresAt: a.self_fill_expires_at };
        }
        if (a.mode === "offline" || !a.result) {
          return { kind: "manual", label: a.test_type, modeLabel, manualScore: a.manual_score, manualNote: a.manual_note, completedAt: a.completed_at };
        }
        if (a.result.ipsative) {
          return { kind: "ipsative", label: a.test_type, modeLabel, dominant: a.result.dominant, domains: a.result.domains, completedAt: a.completed_at };
        }
        return { kind: "objective", label: a.test_type, modeLabel, overall: a.result.overall, domains: a.result.domains, completedAt: a.completed_at };
      });
      const blob = await buildTestReportPdfBlob({
        candidateName: candidate.candidate_name,
        positionLabel: positionLabel(candidate),
        modules,
        conclusionStatus: candidate.test_conclusion_status,
        conclusionNote: candidate.test_conclusion_note,
        concludedByName: candidate.test_concluded_by_name,
        concludedAt: candidate.test_concluded_at,
      });
      const url = URL.createObjectURL(blob);
      setPdfViewer({ title: `Laporan Hasil Test — ${candidate.candidate_name}`, blobUrl: url, fileName: `Laporan_Test_${candidate.candidate_name.replace(/\s+/g, "_")}.pdf` });
    } catch (e) {
      onMessage(e instanceof Error ? e.message : "Gagal menyiapkan laporan PDF.");
    } finally {
      setPdfBusy(false);
    }
  }

  return (
    <div className="recruit-detail-panel">
      {/* V19 (25 Sep 2026): SATU tautan sesi untuk seluruh modul online kandidat
          ini -- kandidat mengerjakannya berurutan (Modul 1 -> 2 -> ... -> selesai)
          dalam satu sesi, menggantikan tautan per-modul yang lama. */}
      <div className="testmod-session-card">
        <div className="testmod-session-head">
          <b>Tautan Test Kandidat</b>
          <span className="testmod-muted" style={{ fontSize: 11 }}>1 tautan mencakup semua modul online berstatus menunggu</span>
        </div>
        {effectiveSessionToken && !sessionExpired ? (
          <>
            <div className="testmod-token-box">
              <code>{appOrigin}/rekrutmen/test/{effectiveSessionToken}</code>
              {!readOnly && <button type="button" className="testmod-btn-sm" onClick={() => void copySessionLink()}>{sessionCopied ? "Tersalin ✓" : "Salin Tautan"}</button>}
            </div>
            <div className="testmod-muted" style={{ fontSize: 10.5, marginTop: 4 }}>Berlaku s.d. {fmtDateTime(effectiveSessionExpires)} · mencakup {pendingOnlineAssignments.length} modul menunggu.</div>
          </>
        ) : (
          <p className="testmod-muted" style={{ margin: "4px 0" }}>Belum ada tautan aktif — klik &quot;Buat Tautan Test&quot; untuk membuat tautan yang otomatis mencakup seluruh modul test online (EQ, Tes Kemampuan Umum, Inventori Preferensi Kerja, Tes Struktur Kemampuan Berpikir).</p>
        )}
        {!readOnly && (
          <div style={{ marginTop: 8, display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="testmod-btn-sm primary" disabled={sessionLinkBusy} onClick={() => void generateSessionLink()}>
              {sessionLinkBusy ? "Membuat…" : effectiveSessionToken && !sessionExpired ? "Perbarui Tautan Test" : "Buat Tautan Test"}
            </button>
            {effectiveSessionToken && !sessionExpired && pendingOnlineAssignments.length > 0 && (
              <button type="button" className="testmod-btn-sm" onClick={sendSessionWa}>Kirim via WhatsApp</button>
            )}
          </div>
        )}
      </div>

      <div className="testmod-session-head" style={{ marginTop: 16 }}>
        <b>Daftar Test &amp; Hasil</b>
        <button type="button" className="testmod-btn-sm" disabled={refreshing} onClick={refreshResults}>
          {refreshing ? "Menyegarkan…" : "↻ Refresh Hasil"}
        </button>
      </div>
      <p className="testmod-muted" style={{ margin: "0 0 10px", fontSize: 11 }}>Hasil test online muncul otomatis begitu kandidat submit — klik &quot;Refresh Hasil&quot; untuk memeriksa tanpa memuat ulang halaman.</p>
      <div className="testmod-list">
        {assignments.map((a) => (
          <div className="testmod-card" key={a.id}>
            <div className="testmod-card-top">
              <span className="testmod-type">{a.test_type}</span>
              <span className={`testmod-badge ${a.mode}`}>{a.mode === "online" ? "Online" : "Offline"}</span>
              <span className={`testmod-pill ${a.status === "selesai" ? "done" : "wait"}`}>{a.status === "selesai" ? "Selesai" : "Menunggu Kandidat"}</span>
              {!readOnly && <button type="button" className="testmod-delete" title="Hapus test ini" onClick={() => void deleteAssignment(a.id)} disabled={deletingId === a.id}>×</button>}
            </div>
            <div className="testmod-card-body">
              {a.mode === "offline" ? (
                <>
                  <div><b>Skor/Nilai:</b> {a.manual_score || "-"}</div>
                  <div className="testmod-muted" style={{ marginTop: 4 }}>{a.manual_note || "Tidak ada catatan."}</div>
                  <div className="testmod-muted" style={{ marginTop: 6, fontSize: 11 }}>Dilaksanakan {fmtDate(a.completed_at)} · diinput manual oleh HCGA</div>
                </>
              ) : a.status === "menunggu" ? (
                <div className="testmod-muted">Bagian dari tautan test gabungan di atas — menunggu kandidat mengerjakan modul ini.</div>
              ) : a.result && a.result.ipsative ? (
                <>
                  <div className="testmod-overall"><span className="testmod-muted" style={{ fontSize: 12 }}>Trait dominan:</span> <b style={{ fontSize: 17 }}>{a.result.dominant.label}</b></div>
                  <div className="testmod-muted" style={{ fontSize: 11, margin: "2px 0 8px" }}>Hasil bersifat ipsatif (preferensi relatif antar dimensi kerja) — dibaca sebagai profil kecenderungan, bukan nilai baik/buruk.</div>
                  {a.result.domains.slice().sort((x, y) => y.score - x.score).map((d) => (
                    <div className="testmod-domain-row" key={d.key}><span>{d.label}</span><span className="testmod-domain-bar"><span style={{ width: `${d.score}%` }} /></span><span>{d.score}</span></div>
                  ))}
                  <div className="testmod-muted" style={{ marginTop: 8, fontSize: 11 }}>Diselesaikan kandidat {fmtDate(a.completed_at)} · profil ini catatan objektif dari sistem, bukan keputusan lulus/tidak — keputusan tetap manual di bagian Kesimpulan &amp; Rekomendasi di bawah.</div>
                </>
              ) : a.result ? (
                <>
                  <div className="testmod-overall">Skor keseluruhan <b>{a.result.overall}</b><span className="testmod-muted">/100</span></div>
                  {a.result.domains.map((d) => (
                    <div className="testmod-domain-row" key={d.key}><span>{d.label}</span><span className="testmod-domain-bar"><span style={{ width: `${d.score}%` }} /></span><span>{d.score}</span></div>
                  ))}
                  <div className="testmod-muted" style={{ marginTop: 8, fontSize: 11 }}>Diselesaikan kandidat {fmtDate(a.completed_at)} · skor ini catatan objektif dari sistem, bukan keputusan lulus/tidak — keputusan tetap manual di bagian Kesimpulan &amp; Rekomendasi di bawah.</div>
                </>
              ) : null}
            </div>
          </div>
        ))}
        {!assignments.length && <p className="testmod-muted">Belum ada test yang ditugaskan untuk kandidat ini.</p>}
      </div>

      {!readOnly && (showAddForm ? (
        <div className="testmod-add-form">
          <p className="testmod-muted" style={{ margin: "0 0 8px" }}>Untuk hasil test yang dikerjakan secara offline/tertulis di atas kertas (bukan lewat tautan online di atas) — nilainya diinput manual di sini.</p>
          <div className="recruit-field-grid">
            <label>Jenis Test<input value={offlineType} onChange={(e) => setOfflineType(e.target.value)} placeholder="Contoh: Tes Tertulis Kompetensi HCGA" /></label>
            <label>Skor/Nilai<input value={offlineScore} onChange={(e) => setOfflineScore(e.target.value)} placeholder="Contoh: 82" /></label>
            <label>Tanggal Pelaksanaan<input type="date" value={offlineDate} onChange={(e) => setOfflineDate(e.target.value)} /></label>
            <label className="wide">Catatan<textarea rows={2} value={offlineNote} onChange={(e) => setOfflineNote(e.target.value)} /></label>
          </div>
          <div style={{ marginTop: 12, display: "flex", gap: 8 }}>
            <button type="button" className="approve-button" disabled={saving} onClick={() => void submitAddForm()}>{saving ? "Menyimpan…" : "Simpan Test"}</button>
            <button type="button" className="outline-action" onClick={() => { setShowAddForm(false); resetAddForm(); }}>Batal</button>
          </div>
        </div>
      ) : (
        <div style={{ marginTop: 14 }}>
          <button type="button" className="outline-action" onClick={() => setShowAddForm(true)}>+ Tambah Hasil Test Offline/Manual</button>
        </div>
      ))}

      <div className="testmod-conclusion-block">
        <h4>Kesimpulan &amp; Rekomendasi HCGA</h4>
        {hasAnyResult ? (
          <>
            <p className="testmod-muted" style={{ marginTop: -4 }}>Diisi manual oleh HCGA berdasarkan seluruh hasil test di atas — sistem tidak menghitung kelulusan otomatis.</p>
            <div className="recruit-field-grid">
              <label>Kesimpulan
                <select value={conclusionStatus} disabled={readOnly} onChange={(e) => setConclusionStatus(e.target.value as typeof conclusionStatus)}>
                  {TEST_CONCLUSION_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </label>
              <label className="wide">Catatan<textarea rows={3} disabled={readOnly} value={conclusionNote} placeholder="Ringkasan pertimbangan HCGA terhadap seluruh hasil test kandidat ini…" onChange={(e) => setConclusionNote(e.target.value)} /></label>
            </div>
            {candidate.test_concluded_by_name && (
              <p className="testmod-muted" style={{ fontSize: 10.5, marginTop: 6 }}>Terakhir disimpulkan oleh {candidate.test_concluded_by_name} · {fmtDateTime(candidate.test_concluded_at)}</p>
            )}
            {!readOnly && (
              <div style={{ marginTop: 10, display: "flex", alignItems: "center", gap: 10 }}>
                <button type="button" className="approve-button" disabled={savingConclusion} onClick={() => void saveConclusion()}>{savingConclusion ? "Menyimpan…" : "Simpan Kesimpulan"}</button>
                {savedFlag && <span className="testmod-muted">{savedFlag}</span>}
              </div>
            )}
          </>
        ) : (
          <p className="testmod-muted" style={{ marginTop: -4 }}>
            Belum ada hasil test yang bisa disimpulkan — kesimpulan baru bisa diisi setelah minimal satu test selesai (online yang sudah dikerjakan kandidat, atau offline yang diinput manual di atas). Klik &quot;↻ Refresh Hasil&quot; di atas kalau kandidat baru saja menyelesaikan test.
          </p>
        )}
        {!!assignments.length && (
          <div style={{ marginTop: 14 }}>
            <button type="button" className="outline-action" disabled={pdfBusy} onClick={() => void viewTestReportPdf()}>🖨️ Lihat / Cetak Laporan PDF</button>
          </div>
        )}
      </div>

      {pdfViewer && <PdfBiodataViewer title={pdfViewer.title} blobUrl={pdfViewer.blobUrl} fileName={pdfViewer.fileName} onClose={closePdfViewer} />}
    </div>
  );
}

function ScoringPanel({ candidate, readOnly, employeeOptions, onMessage, onChanged }: { candidate: CandidateRow; readOnly: boolean; employeeOptions: EmployeeOption[]; onMessage: (m: string) => void; onChanged: () => void }) {
  const [starting, setStarting] = useState(false);
  const [hcgaInterviewer, setHcgaInterviewer] = useState("");
  const [userInterviewer, setUserInterviewer] = useState("");
  const [interviewDate, setInterviewDate] = useState(todayIso());
  const [recommendation, setRecommendation] = useState<"direkomendasikan" | "dipertimbangkan_ulang" | "tidak_direkomendasikan">("direkomendasikan");
  const [recommendationTouched, setRecommendationTouched] = useState(false);
  const [followupNote, setFollowupNote] = useState("");
  const [finalizing, setFinalizing] = useState(false);
  const interview = candidate.interview;
  // "Pewawancara HCGA" hanya menampilkan karyawan yang jabatannya HCGA (mis.
  // "STAFF HCGA", "SPV HCGA") - bukan berdasarkan departemen, supaya karyawan
  // lain yang kebetulan berada di departemen HCGA (mis. office boy) tidak ikut
  // muncul. "Pewawancara User / Teknis" tetap menampilkan seluruh karyawan.
  const hcgaEmployeeOptions = useMemo(() => employeeOptions.filter((o) => (o.position_name || "").toLowerCase().includes("hcga")), [employeeOptions]);
  const assessment = useMemo(() => computeInterviewAssessment(interview?.scores ?? []), [interview?.scores]);

  // Begitu semua 10 aspek terisi lengkap, dropdown rekomendasi otomatis
  // mengikuti hasil grid (assessment.suggestedRecommendation) -- KECUALI
  // pewawancara sudah pernah mengubahnya sendiri secara manual
  // (recommendationTouched), supaya override manual tidak tertimpa diam-diam.
  useEffect(() => {
    if (assessment.complete && assessment.suggestedRecommendation && !recommendationTouched) {
      setRecommendation(assessment.suggestedRecommendation);
    }
  }, [assessment.complete, assessment.suggestedRecommendation, recommendationTouched]);

  async function startInterview() {
    if (!hcgaInterviewer || !userInterviewer) { onMessage("Pilih pewawancara HCGA dan User/Teknis terlebih dahulu."); return; }
    setStarting(true);
    const { error } = await supabase.rpc("save_hcga_recruitment_interview", {
      p_id: null, p_candidate_id: candidate.id, p_interview_date: interviewDate, p_hcga_interviewer_id: hcgaInterviewer, p_user_interviewer_id: userInterviewer,
    });
    setStarting(false);
    if (error) { onMessage(error.message); return; }
    onMessage("Sesi interview dimulai.");
    onChanged();
  }
  async function saveScore(scoreId: string, score: number | null, evidence: string) {
    const { error } = await supabase.rpc("save_hcga_recruitment_interview_score", { p_score_id: scoreId, p_score: score, p_evidence_text: evidence || null });
    if (error) onMessage(error.message);
    else onChanged();
  }
  async function finalize() {
    if (!interview) return;
    setFinalizing(true);
    const { error } = await supabase.rpc("finalize_hcga_recruitment_interview", { p_interview_id: interview.id, p_recommendation: recommendation, p_followup_note: followupNote || null });
    setFinalizing(false);
    if (error) { onMessage(error.message); return; }
    onMessage("Penilaian interview difinalisasi.");
    onChanged();
  }

  if (!interview) {
    return (
      <div className="recruit-detail-panel">
        <p className="recruit-note"><b>Belum ada sesi interview.</b> Menu ini hanya tersedia di HCGA, ditampilkan terpisah dari tabel kandidat biasa, dan setiap skor terhubung ke akun pewawancara sungguhan.</p>
        {!readOnly && (
          <div className="recruit-field-grid">
            <label>Pewawancara HCGA<select value={hcgaInterviewer} onChange={(e) => setHcgaInterviewer(e.target.value)}>
              <option value="">Pilih karyawan</option>{hcgaEmployeeOptions.map((o) => <option key={o.id} value={o.id}>{o.full_name}</option>)}
            </select></label>
            <label>Pewawancara User / Teknis<select value={userInterviewer} onChange={(e) => setUserInterviewer(e.target.value)}>
              <option value="">Pilih karyawan</option>{employeeOptions.map((o) => <option key={o.id} value={o.id}>{o.full_name}</option>)}
            </select></label>
            <label>Tanggal Interview<input type="date" value={interviewDate} onChange={(e) => setInterviewDate(e.target.value)} /></label>
          </div>
        )}
        {!readOnly && <button type="button" className="approve-button" style={{ marginTop: 14 }} disabled={starting} onClick={() => void startInterview()}>{starting ? "Memulai…" : "Mulai Sesi Interview"}</button>}
      </div>
    );
  }

  const sorted = [...interview.scores].sort((a, b) => ASPECT_ORDER.indexOf(a.aspect_key) - ASPECT_ORDER.indexOf(b.aspect_key));
  const hcgaScores = sorted.filter((s) => s.rater_type === "hcga");
  const userScores = sorted.filter((s) => s.rater_type === "user");
  const gradeClass = interview.grade ? `grade-${interview.grade.toLowerCase()}` : "";

  return (
    <div className="recruit-detail-panel">
      <div className="recruit-field-grid">
        <div className="recruit-field-row"><label>Pewawancara HCGA</label><div className="recruit-value">{interview.hcga_interviewer_name || "-"}</div></div>
        <div className="recruit-field-row"><label>Pewawancara User / Teknis</label><div className="recruit-value">{interview.user_interviewer_name || "-"}</div></div>
      </div>

      <ScoreSection title="B. Penilaian HCGA (Kepribadian, Motivasi, Kesesuaian Budaya)" rows={hcgaScores} readOnly={readOnly || interview.status === "completed"} onSave={saveScore} />
      <ScoreSection title="C. Penilaian User / Teknis (Atasan Terkait)" rows={userScores} readOnly={readOnly || interview.status === "completed"} onSave={saveScore} />

      {interview.status === "completed" ? (
        <>
          <div className="recruit-score-summary">
            <article><span>HCGA (H)</span><strong>{interview.h_score ?? "-"}</strong></article>
            <article><span>Teknis (T)</span><strong>{interview.t_score ?? "-"}</strong></article>
            <article><span>Nilai Akhir (NA)</span><strong>{interview.na_score ?? "-"}</strong></article>
            <article><span>Grade</span><strong className={gradeClass}>{interview.grade ?? "-"}</strong></article>
          </div>
          {interview.mandatory_met === false && <p className="recruit-note"><b>Catatan:</b> ada aspek dengan skor &lt; 3 — grade A/B tidak dapat direkomendasikan meski nilai akhir memenuhi ambang, sesuai pedoman FR.HCGA.01.03.</p>}
          <div className="recruit-field-grid" style={{ marginTop: 16 }}>
            <div className="recruit-field-row"><label>Rekomendasi Pewawancara</label><div className="recruit-value">{interview.recommendation === "direkomendasikan" ? "☑ Direkomendasikan" : interview.recommendation === "dipertimbangkan_ulang" ? "☑ Dipertimbangkan Ulang" : "☑ Tidak Direkomendasikan"}</div></div>
            <div className="recruit-field-row"><label>Tindak Lanjut / PIC / Target</label><div className="recruit-value">{interview.followup_note || "-"}</div></div>
          </div>
          <div className="recruit-sig-grid">
            <div className="recruit-sig-box"><b>Pewawancara HCGA — {interview.hcga_interviewer_name}</b><small>Difinalisasi {fmtDateTime(interview.finalized_at)}</small></div>
            <div className="recruit-sig-box"><b>Pewawancara User — {interview.user_interviewer_name}</b><small>Difinalisasi {fmtDateTime(interview.finalized_at)}</small></div>
          </div>
        </>
      ) : !readOnly && (
        <>
          <div className="recruit-score-summary">
            <article><span>HCGA (H)</span><strong>{assessment.h !== null ? assessment.h.toFixed(2) : "-"}</strong></article>
            <article><span>Teknis (T)</span><strong>{assessment.t !== null ? assessment.t.toFixed(2) : "-"}</strong></article>
            <article><span>Nilai Akhir (NA)</span><strong>{assessment.na !== null ? assessment.na.toFixed(2) : "-"}</strong></article>
            <article><span>Grade</span><strong className={assessment.grade ? `grade-${assessment.grade.toLowerCase()}` : ""}>{assessment.grade ?? "-"}</strong></article>
          </div>
          {!assessment.complete ? (
            <p className="recruit-note">Pratinjau nilai &amp; rekomendasi akan muncul otomatis setelah 10 aspek terisi lengkap (skor 1-5 + bukti wawancara).</p>
          ) : (
            <>
              {assessment.mandatoryMet === false && <p className="recruit-note"><b>Catatan:</b> ada aspek dengan skor &lt; 3 — grade A/B tidak dapat direkomendasikan meski nilai akhir memenuhi ambang, sesuai pedoman FR.HCGA.01.03.</p>}
              <p className="recruit-note">Saran sistem berdasarkan grid FR.HCGA.01.03: <b>{assessment.suggestedRecommendation ? RECOMMENDATION_LABEL[assessment.suggestedRecommendation] : "-"}</b>. Pewawancara tetap dapat mengubah pilihan di bawah, dengan mencatat alasannya pada kolom Tindak Lanjut.</p>
            </>
          )}
          <div className="recruit-field-grid" style={{ marginTop: 16 }}>
            <label>Rekomendasi Pewawancara<select value={recommendation} onChange={(e) => { setRecommendation(e.target.value as typeof recommendation); setRecommendationTouched(true); }}>
              <option value="direkomendasikan">Direkomendasikan</option>
              <option value="dipertimbangkan_ulang">Dipertimbangkan Ulang</option>
              <option value="tidak_direkomendasikan">Tidak Direkomendasikan</option>
            </select></label>
            <label className="wide">Tindak Lanjut / PIC / Target<input value={followupNote} onChange={(e) => setFollowupNote(e.target.value)} /></label>
          </div>
          <button type="button" className="approve-button" style={{ marginTop: 14 }} disabled={finalizing} onClick={() => void finalize()}>{finalizing ? "Memfinalisasi…" : "Finalisasi Penilaian"}</button>
          <p style={{ fontSize: 11, color: "var(--muted)", marginTop: 8 }}>Semua 10 aspek wajib diisi skor (1-5) beserta bukti wawancara sebelum finalisasi bisa dilakukan.</p>
        </>
      )}
    </div>
  );
}

function ScoreSection({ title, rows, readOnly, onSave }: { title: string; rows: ScoreEntry[]; readOnly: boolean; onSave: (id: string, score: number | null, evidence: string) => void }) {
  const [local, setLocal] = useState<Record<string, { score: string; evidence: string }>>({});
  return (
    <div className="recruit-section">
      <h4>{title}</h4>
      <div className="recruit-score-grid">
        <div className="h">Aspek</div><div className="h">Skor</div><div className="h">Bukti Wawancara</div>
        {rows.map((s) => {
          const draft = local[s.id] ?? { score: s.score?.toString() ?? "", evidence: s.evidence_text ?? "" };
          return (
            <div key={s.id} style={{ display: "contents" }}>
              <div>{s.aspect_label}</div>
              <div>
                {readOnly ? <b>{s.score ?? "-"}</b> : (
                  <input className="recruit-score-input" type="number" min={1} max={5} value={draft.score}
                    onChange={(e) => setLocal((l) => ({ ...l, [s.id]: { ...draft, score: e.target.value } }))}
                    onBlur={() => onSave(s.id, draft.score ? Number(draft.score) : null, draft.evidence)} />
                )}
              </div>
              <div>
                {readOnly ? (s.evidence_text || "-") : (
                  <input className="recruit-score-evidence" value={draft.evidence} placeholder="Bukti / indikator perilaku"
                    onChange={(e) => setLocal((l) => ({ ...l, [s.id]: { ...draft, evidence: e.target.value } }))}
                    onBlur={() => onSave(s.id, draft.score ? Number(draft.score) : null, draft.evidence)} />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function LettersAndHirePanel({
  candidate, readOnly, departments, employeeOptions, onMessage, onChanged,
}: { candidate: CandidateRow; readOnly: boolean; departments: DepartmentOption[]; employeeOptions: EmployeeOption[]; onMessage: (m: string) => void; onChanged: () => void }) {
  const active = activeEntry(candidate.history);
  const [showInterviewLetterForm, setShowInterviewLetterForm] = useState(false);
  const [showOfferForm, setShowOfferForm] = useState(false);
  const [showHireForm, setShowHireForm] = useState(false);
  const [issuing, setIssuing] = useState(false);

  const [ilForm, setIlForm] = useState({ test_type: "", schedule_at: "", timezone_label: "WIB", location_or_link: "", hcga_contact: "", issued_by_employee_id: "" });
  // V17.31: base_salary/allowance_note (satu gaji pokok + catatan bebas) diganti
  // remuneration_items (baris remunerasi bisa ditambah/dihapus/dikustom),
  // defaultnya mengikuti struktur template asli FR.HCGA.01.06 -- lihat
  // offeringLetterDocx.ts. Ditambahkan juga direct_supervisor_name (Atasan
  // Langsung, field baru di docx) & savings_deduction (Tabungan Perusahaan).
  const [ofForm, setOfForm] = useState({
    position_title: candidate.requisition_title || "", department_id: candidate.department_id || "",
    employment_relationship: "pkwt" as "pkwt" | "pkwtt", pkwt_duration: "", direct_supervisor_name: "",
    remuneration_items: DEFAULT_REMUNERATION_ITEMS.map((it) => ({ ...it })) as RemunerationItem[],
    savings_deduction: DEFAULT_SAVINGS_DEDUCTION,
    join_date: "", work_location: "", confirmation_deadline: "", hcga_contact: "", issued_by_employee_id: "",
  });
  function updateRemItem(idx: number, patch: Partial<RemunerationItem>) {
    setOfForm((f) => ({ ...f, remuneration_items: f.remuneration_items.map((it, i) => (i === idx ? { ...it, ...patch } : it)) }));
  }
  function addRemItem() {
    setOfForm((f) => ({ ...f, remuneration_items: [...f.remuneration_items, { label: "", amount: "", note: "" }] }));
  }
  function removeRemItem(idx: number) {
    setOfForm((f) => ({ ...f, remuneration_items: f.remuneration_items.filter((_, i) => i !== idx) }));
  }
  const ofTotal = ofForm.remuneration_items.reduce((s, it) => s + (Number(it.amount) || 0), 0);

  const [positions, setPositions] = useState<RefOption[]>([]);
  const [workLocations, setWorkLocations] = useState<RefOption[]>([]);
  const [employmentTypes, setEmploymentTypes] = useState<RefOption[]>([]);
  const [hireForm, setHireForm] = useState({ employee_no: "", position_id: "", work_location_id: "", employment_type_id: "", ptkp_code: "TK/0", join_date: todayIso(), work_email: "" });
  const [hiring, setHiring] = useState(false);
  const [pdfViewer, setPdfViewer] = useState<{ title: string; blobUrl: string; fileName: string } | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);

  function closePdfViewer() {
    if (pdfViewer) URL.revokeObjectURL(pdfViewer.blobUrl);
    setPdfViewer(null);
  }
  function employeeName(id: string | null) {
    if (!id) return "-";
    return employeeOptions.find((o) => o.id === id)?.full_name || "-";
  }
  async function viewInterviewLetterPdf() {
    const letter = candidate.interview_letter;
    if (!letter) return;
    setPdfBusy(true);
    try {
      const blob = await buildBiodataPdfBlob({
        docTitle: "SURAT PANGGILAN TES / INTERVIEW",
        subtitle: `${candidate.candidate_name} · No. ${letter.letter_no}`,
        sections: [
          {
            heading: "Detail Panggilan (FR.HCGA.01.05)",
            fields: [
              ["Nomor Surat", letter.letter_no],
              fieldDate("Tanggal Surat", letter.letter_date),
              ["Jenis Tes/Interview", letter.test_type],
              ["Jadwal", letter.schedule_at ? new Date(letter.schedule_at).toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short" }) : null],
              ["Zona Waktu", letter.timezone_label],
              ["Lokasi / Tautan Daring", letter.location_or_link],
              ["Narahubung HCGA", letter.hcga_contact],
              ["Dokumen yang Perlu Dibawa", (letter.required_documents || []).join(", ") || null],
            ],
          },
          {
            heading: "Penerima",
            fields: [
              ["Nama Kandidat", candidate.candidate_name],
              ["No. HP", candidate.phone_no],
              ["Posisi Dilamar", candidate.requisition_title],
            ],
          },
        ],
        footerNote: `Surat ini diterbitkan oleh ${employeeName(letter.issued_by_employee_id)} melalui Armada Single System dan tercatat resmi dengan nomor surat di atas (kode UND, mengikuti pola penomoran surat HCGA).`,
      });
      const url = URL.createObjectURL(blob);
      setPdfViewer({ title: `Surat Panggilan — ${candidate.candidate_name}`, blobUrl: url, fileName: `Surat_Panggilan_${candidate.candidate_name.replace(/\s+/g, "_")}_${letter.letter_no.replace(/\//g, "-")}.pdf` });
    } catch (e) {
      onMessage(e instanceof Error ? e.message : "Gagal menyiapkan PDF surat panggilan.");
    } finally {
      setPdfBusy(false);
    }
  }
  // V17.31: offering letter TIDAK LAGI dirender sebagai PDF generik
  // (buildBiodataPdfBlob) -- diganti file .docx hasil isi template ASLI user
  // (FR.HCGA.01.06 + FR.HCGA.01.07 sebagai satu dokumen gabungan, urutan
  // Offering Letter lalu Pakta Integritas). Lihat offeringLetterDocx.ts untuk
  // detail pemetaan field & alasan format nomor/tanggal.
  async function downloadOfferingLetterDocx() {
    const letter = candidate.offering_letter;
    if (!letter) return;
    setPdfBusy(true);
    try {
      const deptName = departments.find((d) => d.id === letter.department_id)?.name || "-";
      const items: RemunerationItem[] = letter.remuneration_items && letter.remuneration_items.length ? letter.remuneration_items : DEFAULT_REMUNERATION_ITEMS;
      const blob = await buildOfferingLetterPaktaDocx({
        nomor_surat: letter.letter_no,
        nama_kandidat: candidate.candidate_name,
        posisi: letter.position_title || "-",
        departemen: deptName,
        atasan_langsung: letter.direct_supervisor_name || "-",
        employment_relationship: letter.employment_relationship || "pkwt",
        pkwt_duration: letter.pkwt_duration,
        tanggal_mulai_kerja: letter.join_date,
        lokasi_kerja: letter.work_location || "-",
        items,
        savings_deduction: String(letter.savings_deduction ?? DEFAULT_SAVINGS_DEDUCTION),
        tanggal_surat: letter.letter_date,
        nama_pt: letter.entity_name || "PT. Armada Logistik Indonesia",
        penandatangan_nama: employeeName(letter.issued_by_employee_id),
        no_identitas: candidate.profile?.id_number || "-",
        jabatan_divisi: `${letter.position_title || "-"} / ${deptName}`,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Offering_Letter_${candidate.candidate_name.replace(/\s+/g, "_")}_${letter.letter_no.replace(/\//g, "-")}.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      onMessage("Offering Letter + Pakta Integritas (.docx) berhasil diunduh.");
    } catch (e) {
      onMessage(e instanceof Error ? e.message : "Gagal membuat file Offering Letter.");
    } finally {
      setPdfBusy(false);
    }
  }

  function openHireForm() {
    // V17.15: prefill PTKP dari status PTKP yang sudah diisi kandidat sendiri
    // (biodata) -- admin tinggal konfirmasi/lanjut, bukan input ulang dari
    // nol. Tetap bisa diubah manual kalau ternyata perlu dikoreksi saat hire.
    if (candidate.profile?.ptkp_status) setHireForm((f) => ({ ...f, ptkp_code: candidate.profile!.ptkp_status! }));
    if (!positions.length) {
      void Promise.all([
        supabase.from("positions").select("id,name,code").order("name"),
        supabase.from("work_locations").select("id,name,code").order("name"),
        supabase.from("employment_types").select("id,name,code").order("name"),
      ]).then(([p, w, t]) => {
        setPositions((p.data || []) as RefOption[]);
        setWorkLocations((w.data || []) as RefOption[]);
        setEmploymentTypes((t.data || []) as RefOption[]);
      });
    }
    setShowHireForm(true);
  }

  async function issueInterviewLetter() {
    setIssuing(true);
    const { error } = await supabase.rpc("issue_hcga_recruitment_interview_letter", {
      p_candidate_id: candidate.id, p_test_type: ilForm.test_type || null,
      p_schedule_at: ilForm.schedule_at ? new Date(ilForm.schedule_at).toISOString() : null,
      p_timezone_label: ilForm.timezone_label || null, p_location_or_link: ilForm.location_or_link || null,
      p_hcga_contact: ilForm.hcga_contact || null, p_required_documents: ["KTP Asli", "Ijazah Asli", "CV Terbaru", "Pas Foto"],
      p_issued_by_employee_id: ilForm.issued_by_employee_id || null,
    });
    setIssuing(false);
    if (error) { onMessage(error.message); return; }
    onMessage("Surat panggilan tes/interview (FR.HCGA.01.05) berhasil diterbitkan.");
    setShowInterviewLetterForm(false);
    onChanged();
  }
  async function issueOfferingLetter() {
    const cleanItems = ofForm.remuneration_items.filter((it) => it.label.trim());
    if (!cleanItems.some((it) => Number(it.amount) > 0)) {
      onMessage("Isi minimal satu baris remunerasi dengan nominal lebih dari 0 (mis. Gaji Pokok).");
      return;
    }
    // base_salary/allowance_note (kolom lama) tetap diisi supaya kompatibel
    // dengan bagian lain yang mungkin membacanya -- diturunkan dari baris
    // "Gaji Pokok" (atau baris pertama) + ringkasan baris lain. Sumber
    // kebenaran untuk docx tetap remuneration_items (jsonb).
    const baseSalaryItem = cleanItems.find((it) => it.label.trim().toLowerCase() === "gaji pokok") || cleanItems[0];
    const otherItems = cleanItems.filter((it) => it !== baseSalaryItem);
    setIssuing(true);
    const { error } = await supabase.rpc("issue_hcga_recruitment_offering_letter", {
      p_candidate_id: candidate.id, p_position_title: ofForm.position_title || null, p_department_id: ofForm.department_id || null,
      p_employment_relationship: ofForm.employment_relationship, p_pkwt_duration: ofForm.employment_relationship === "pkwt" ? ofForm.pkwt_duration || null : null,
      p_base_salary: baseSalaryItem ? Number(baseSalaryItem.amount) || null : null,
      p_allowance_note: otherItems.length ? otherItems.map((it) => `${it.label}: Rp${formatThousands(it.amount)}${it.note ? ` (${it.note})` : ""}`).join("; ") : null,
      p_join_date: ofForm.join_date || null, p_work_location: ofForm.work_location || null,
      p_confirmation_deadline: ofForm.confirmation_deadline ? new Date(ofForm.confirmation_deadline).toISOString() : null,
      p_hcga_contact: ofForm.hcga_contact || null, p_issued_by_employee_id: ofForm.issued_by_employee_id || null,
      p_remuneration_items: cleanItems, p_savings_deduction: Number(ofForm.savings_deduction) || 0,
      p_direct_supervisor_name: ofForm.direct_supervisor_name || null,
    });
    setIssuing(false);
    if (error) { onMessage(error.message); return; }
    onMessage("Surat penawaran kerja (FR.HCGA.01.06) berhasil diterbitkan.");
    setShowOfferForm(false);
    onChanged();
  }
  async function respondOffer(response: "menerima" | "menolak") {
    if (!candidate.offering_letter) return;
    const { error } = await supabase.rpc("respond_hcga_recruitment_offering_letter", { p_letter_id: candidate.offering_letter.id, p_response: response });
    if (error) { onMessage(error.message); return; }
    onMessage(`Respons kandidat dicatat: ${response}.`);
    onChanged();
  }
  async function hireAsEmployee() {
    if (!hireForm.employee_no.trim()) { onMessage("NIK wajib diisi."); return; }
    if (!hireForm.position_id) { onMessage("Posisi wajib dipilih."); return; }
    if (!hireForm.work_location_id) { onMessage("Lokasi Kerja wajib dipilih."); return; }
    if (!hireForm.employment_type_id) { onMessage("Jenis Pegawai wajib dipilih."); return; }
    setHiring(true);
    const { error } = await supabase.rpc("recruit_hcga_candidate_as_employee", {
      p_candidate_id: candidate.id, p_employee_no: hireForm.employee_no, p_position_id: hireForm.position_id || null,
      p_work_location_id: hireForm.work_location_id || null, p_employment_type_id: hireForm.employment_type_id || null,
      p_ptkp_code: hireForm.ptkp_code, p_join_date: hireForm.join_date || null, p_work_email: hireForm.work_email || null,
    });
    setHiring(false);
    if (error) { onMessage(error.message); return; }
    onMessage("Kandidat berhasil direkrut sebagai karyawan. Lengkapi data lanjutan (gaji, kontrak) di menu Karyawan.");
    setShowHireForm(false);
    onChanged();
  }

  return (
    <div>
      <h4 style={{ margin: "0 0 8px", fontSize: 11.5, color: "var(--red)", textTransform: "uppercase", letterSpacing: ".4px" }}>Surat &amp; Rekrutmen</h4>

      {candidate.interview_letter && (
        <p className="req-approve-note">
          Surat Panggilan: <b>{candidate.interview_letter.letter_no}</b> · {fmtDate(candidate.interview_letter.letter_date)} · {candidate.interview_letter.test_type || "-"}{" "}
          <button type="button" className="outline-action" disabled={pdfBusy} onClick={() => void viewInterviewLetterPdf()}>🖨️ Lihat / Cetak PDF</button>
        </p>
      )}
      {candidate.offering_letter && (
        <p className="req-approve-note">
          Offering Letter: <b>{candidate.offering_letter.letter_no}</b> · {fmtDate(candidate.offering_letter.letter_date)} ·{" "}
          {candidate.offering_letter.candidate_response ? `Respons: ${candidate.offering_letter.candidate_response}` : "Menunggu respons kandidat"}{" "}
          <button type="button" className="outline-action" disabled={pdfBusy} onClick={() => void downloadOfferingLetterDocx()}>⬇️ Unduh Offering Letter + Pakta (.docx)</button>
        </p>
      )}

      {!readOnly && (
        <div className="employee-row-actions" style={{ marginBottom: 12 }}>
          {["test", "wawancara"].includes(active.status) && <button className="outline-action" onClick={() => setShowInterviewLetterForm((v) => !v)}>{candidate.interview_letter ? "Terbitkan Ulang Surat Panggilan" : "Terbitkan Surat Panggilan (FR.HCGA.01.05)"}</button>}
          {["wawancara", "penawaran"].includes(active.status) && <button className="outline-action" onClick={() => setShowOfferForm((v) => !v)}>{candidate.offering_letter ? "Terbitkan Ulang Offering Letter" : "Terbitkan Offering Letter (FR.HCGA.01.06)"}</button>}
          {candidate.offering_letter && !candidate.offering_letter.candidate_response && (
            <>
              <button className="mini-btn approve" onClick={() => void respondOffer("menerima")}>Kandidat Menerima</button>
              <button className="mini-btn reject" onClick={() => void respondOffer("menolak")}>Kandidat Menolak</button>
            </>
          )}
          {!candidate.recruited_employee_no ? (
            <button className="recruit-action" onClick={() => openHireForm()}>✓ Rekrut sebagai Karyawan</button>
          ) : (
            <span className="req-approve-note">✓ Sudah menjadi karyawan (NIK {candidate.recruited_employee_no})</span>
          )}
        </div>
      )}

      {showInterviewLetterForm && (
        <div className="form-doc" style={{ border: "1px dashed #c7cdd6", borderRadius: 10, padding: 16, marginBottom: 14 }}>
          <p className="eyebrow">FR.HCGA.01.05 · SURAT PANGGILAN TES/INTERVIEW</p>
          <div className="recruit-field-grid">
            <label>Jenis Tes/Interview<input value={ilForm.test_type} onChange={(e) => setIlForm({ ...ilForm, test_type: e.target.value })} /></label>
            <label>Jadwal<input type="datetime-local" value={ilForm.schedule_at} onChange={(e) => setIlForm({ ...ilForm, schedule_at: e.target.value })} /></label>
            <label>Zona Waktu<input value={ilForm.timezone_label} onChange={(e) => setIlForm({ ...ilForm, timezone_label: e.target.value })} /></label>
            <label>Lokasi / Tautan Daring<input value={ilForm.location_or_link} onChange={(e) => setIlForm({ ...ilForm, location_or_link: e.target.value })} /></label>
            <label>Narahubung HCGA<input value={ilForm.hcga_contact} onChange={(e) => setIlForm({ ...ilForm, hcga_contact: e.target.value })} /></label>
            <label>Ditandatangani oleh<select value={ilForm.issued_by_employee_id} onChange={(e) => setIlForm({ ...ilForm, issued_by_employee_id: e.target.value })}>
              <option value="">Pilih karyawan</option>{employeeOptions.map((o) => <option key={o.id} value={o.id}>{o.full_name}</option>)}
            </select></label>
          </div>
          <div className="modal-actions" style={{ padding: 0, marginTop: 12 }}>
            <button type="button" className="reject-button" onClick={() => setShowInterviewLetterForm(false)}>Batal</button>
            <button type="button" className="approve-button" disabled={issuing} onClick={() => void issueInterviewLetter()}>{issuing ? "Menerbitkan…" : "Terbitkan Surat"}</button>
          </div>
        </div>
      )}

      {showOfferForm && (
        <div className="form-doc" style={{ border: "1px dashed #c7cdd6", borderRadius: 10, padding: 16, marginBottom: 14 }}>
          <p className="eyebrow">FR.HCGA.01.06 · SURAT PENAWARAN KERJA (OFFERING LETTER)</p>
          <div className="recruit-field-grid">
            <label>Posisi / Jabatan<input value={ofForm.position_title} onChange={(e) => setOfForm({ ...ofForm, position_title: e.target.value })} /></label>
            <label>Departemen / Divisi<select value={ofForm.department_id} onChange={(e) => setOfForm({ ...ofForm, department_id: e.target.value })}>
              <option value="">Pilih bagian</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select></label>
            <label>Jenis Hubungan Kerja<select value={ofForm.employment_relationship} onChange={(e) => setOfForm({ ...ofForm, employment_relationship: e.target.value as "pkwt" | "pkwtt" })}>
              <option value="pkwt">PKWT</option><option value="pkwtt">PKWTT</option>
            </select></label>
            {ofForm.employment_relationship === "pkwt" && <label>Durasi PKWT (mis. &quot;3 bulan&quot;)<input value={ofForm.pkwt_duration} onChange={(e) => setOfForm({ ...ofForm, pkwt_duration: e.target.value })} placeholder="Contoh: 3 bulan" /></label>}
            <label>Atasan Langsung<input value={ofForm.direct_supervisor_name} onChange={(e) => setOfForm({ ...ofForm, direct_supervisor_name: e.target.value })} placeholder="Nama atasan langsung" /></label>
            <label>Tanggal Mulai Kerja<input type="date" value={ofForm.join_date} onChange={(e) => setOfForm({ ...ofForm, join_date: e.target.value })} /></label>
            <label>Lokasi Kerja<input value={ofForm.work_location} onChange={(e) => setOfForm({ ...ofForm, work_location: e.target.value })} /></label>
            <label>Batas Konfirmasi<input type="datetime-local" value={ofForm.confirmation_deadline} onChange={(e) => setOfForm({ ...ofForm, confirmation_deadline: e.target.value })} /></label>
            <label>Narahubung HCGA<input value={ofForm.hcga_contact} onChange={(e) => setOfForm({ ...ofForm, hcga_contact: e.target.value })} /></label>
            <label>Ditandatangani oleh<select value={ofForm.issued_by_employee_id} onChange={(e) => setOfForm({ ...ofForm, issued_by_employee_id: e.target.value })}>
              <option value="">Pilih karyawan</option>{employeeOptions.map((o) => <option key={o.id} value={o.id}>{o.full_name}</option>)}
            </select></label>
          </div>

          {/* V17.31: tabel remunerasi kustom -- default mengikuti struktur
              template asli, baris bisa ditambah/dihapus/diedit bebas. Semua
              nominal ditampilkan berpemisah ribuan (formatThousands). */}
          <p className="recruit-subhead" style={{ marginTop: 16 }}>B. Remunerasi dan Fasilitas</p>
          <div className="offer-remuneration-table">
            <div className="offer-remuneration-row offer-remuneration-head">
              <span>Komponen</span><span>Nilai / Dasar Perhitungan (Rp)</span><span>Keterangan</span><span></span>
            </div>
            {ofForm.remuneration_items.map((item, idx) => (
              <div className="offer-remuneration-row" key={idx}>
                <input value={item.label} onChange={(e) => updateRemItem(idx, { label: e.target.value })} placeholder="Nama komponen" />
                <input inputMode="numeric" value={formatThousands(item.amount)} onChange={(e) => updateRemItem(idx, { amount: unformatThousands(e.target.value) })} placeholder="0" />
                <input value={item.note} onChange={(e) => updateRemItem(idx, { note: e.target.value })} placeholder="Catatan (opsional)" />
                <button type="button" className="mini-btn reject" onClick={() => removeRemItem(idx)} title="Hapus baris" aria-label="Hapus baris">✕</button>
              </div>
            ))}
            <div className="offer-remuneration-row offer-remuneration-total">
              <span>Total Penawaran*</span><span>{money(ofTotal)}</span><span /><span />
            </div>
          </div>
          <button type="button" className="outline-action" style={{ marginTop: 8 }} onClick={addRemItem}>+ Tambah Baris Remunerasi</button>
          <div className="recruit-field-grid" style={{ marginTop: 12 }}>
            <label>* Tabungan Perusahaan (Rp/bulan)<input inputMode="numeric" value={formatThousands(ofForm.savings_deduction)} onChange={(e) => setOfForm({ ...ofForm, savings_deduction: unformatThousands(e.target.value) })} /></label>
          </div>
          <p style={{ fontSize: 11, color: "var(--muted)", marginTop: 4 }}>Dipotong dari gaji tiap bulan, dikembalikan penuh saat karyawan resign/berhenti dan sudah menyelesaikan serah terima (sesuai catatan kaki template FR.HCGA.01.06).</p>

          <div className="modal-actions" style={{ padding: 0, marginTop: 12 }}>
            <button type="button" className="reject-button" onClick={() => setShowOfferForm(false)}>Batal</button>
            <button type="button" className="approve-button" disabled={issuing} onClick={() => void issueOfferingLetter()}>{issuing ? "Menerbitkan…" : "Terbitkan Surat"}</button>
          </div>
        </div>
      )}

      {showHireForm && (
        <div className="form-doc" style={{ border: "1px dashed #c7cdd6", borderRadius: 10, padding: 16, marginBottom: 14 }}>
          <p className="eyebrow">REKRUT SEBAGAI KARYAWAN</p>
          <div className="recruit-field-grid">
            <label>NIK*<input required value={hireForm.employee_no} onChange={(e) => setHireForm({ ...hireForm, employee_no: e.target.value })} placeholder="Contoh: AG-0231" /></label>
            <label>Posisi*<select required value={hireForm.position_id} onChange={(e) => setHireForm({ ...hireForm, position_id: e.target.value })}>
              <option value="">Pilih posisi</option>{positions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select></label>
            <label>Lokasi Kerja*<select required value={hireForm.work_location_id} onChange={(e) => setHireForm({ ...hireForm, work_location_id: e.target.value })}>
              <option value="">Pilih lokasi</option>{workLocations.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select></label>
            <label>Jenis Pegawai*<select required value={hireForm.employment_type_id} onChange={(e) => setHireForm({ ...hireForm, employment_type_id: e.target.value })}>
              <option value="">Pilih jenis</option>{employmentTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select></label>
            <label>PTKP<select value={hireForm.ptkp_code} onChange={(e) => setHireForm({ ...hireForm, ptkp_code: e.target.value })}>
              {PTKP_OPTIONS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select></label>
            <label>Tanggal Bergabung<input type="date" value={hireForm.join_date} onChange={(e) => setHireForm({ ...hireForm, join_date: e.target.value })} /></label>
            <label>Email Kerja<input type="email" value={hireForm.work_email} onChange={(e) => setHireForm({ ...hireForm, work_email: e.target.value })} /></label>
          </div>
          <p style={{ fontSize: 11, color: "var(--muted)", marginTop: 8 }}>Data pribadi (TTL, KTP, alamat domisili, no. HP, email, pendidikan, rekening bank) otomatis dipetakan dari biodata kandidat. Lengkapi gaji, kontrak, alamat KTP, dan detail lain di menu Karyawan setelah ini.</p>
          <p style={{ fontSize: 11, color: "#946200", marginTop: 4 }}>* wajib diisi sebelum bisa disimpan. Atasan Langsung tidak diisi di sini — lengkapi di menu Struktur Organisasi setelah karyawan dibuat; sistem akan mengingatkan bila belum lengkap.</p>
          <div className="modal-actions" style={{ padding: 0, marginTop: 12 }}>
            <button type="button" className="reject-button" onClick={() => setShowHireForm(false)}>Batal</button>
            <button type="button" className="approve-button" disabled={hiring} onClick={() => void hireAsEmployee()}>{hiring ? "Memproses…" : "Rekrut sebagai Karyawan"}</button>
          </div>
        </div>
      )}
      {pdfViewer && <PdfBiodataViewer title={pdfViewer.title} blobUrl={pdfViewer.blobUrl} fileName={pdfViewer.fileName} onClose={closePdfViewer} />}
    </div>
  );
}
