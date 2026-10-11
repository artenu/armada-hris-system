// Extracted unchanged from RecruitmentModule.tsx (frontend finalization).
import type { StatusEntry, CandidateRow, TestBadgeInfo, CandidateProfile, ScoreEntry } from "./types";
import type { CandidateDomicileAddress } from "./candidateAddressFields";

export const STATUS_LABEL: Record<string, string> = { lamaran: "Lamaran Masuk", screening: "Screening", test: "Test", wawancara: "Wawancara", penawaran: "Penawaran", onboarding: "Onboarding", diterima: "Diterima", gagal: "Gagal" };
export const STATUS_ORDER = ["lamaran", "screening", "test", "wawancara", "penawaran", "onboarding", "diterima", "gagal"];
export const PIPELINE_STAGES = ["lamaran", "screening", "test", "wawancara", "penawaran", "onboarding"];
export const STATUS_REASONS: Record<string, string[]> = {
  lamaran: ["Lamaran baru masuk", "Menunggu review berkas"],
  screening: ["Berkas sedang direview HCGA", "Dijadwalkan screening telepon"],
  test: ["Menunggu jadwal psikotes / tes kompetensi", "Sedang proses penilaian hasil tes"],
  wawancara: ["Dijadwalkan wawancara HCGA", "Dijadwalkan wawancara user / atasan", "Menunggu hasil wawancara"],
  penawaran: ["Menunggu respon kandidat", "Negosiasi gaji / benefit", "Kandidat masih mempertimbangkan"],
  onboarding: ["Menunggu kelengkapan dokumen", "Menunggu tanggal mulai kerja"],
  diterima: ["Sudah tanda tangan kontrak", "Sudah onboarding, aktif bekerja"],
  gagal: ["Karyawan tidak hadir", "Tidak bisa dihubungi", "Mengundurkan diri"],
};
export const LEVEL_LABEL: Record<string, string> = { staf: "Staf", spv: "SPV", ops: "Ops" };
export const POSITION_TYPE_LABEL: Record<string, string> = { baru: "Posisi Baru", menggantikan: "Menggantikan" };
export function fmtDate(d: string | null) {
  if (!d) return "-";
  return new Date(`${d}T00:00:00`).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
}
export function fmtDateTime(d: string | null) {
  if (!d) return "-";
  return new Date(d).toLocaleString("id-ID", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
export function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function money(v: number | null) {
  if (v === null || v === undefined) return "-";
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(v);
}
export function activeEntry(history: StatusEntry[]): StatusEntry {
  return history.length ? history[history.length - 1] : { id: "", status: "lamaran", status_date: todayIso(), note: null, created_at: "" };
}
export function testStageBadge(row: CandidateRow): TestBadgeInfo {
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
export function normalizedPhone(phone: string | null) {
  if (!phone) return null;
  const digits = phone.replace(/[^\d+]/g, "");
  const normalized = digits.startsWith("+") ? digits.slice(1) : digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
  return normalized || null;
}
export function waUrl(phone: string | null, text: string) {
  const n = normalizedPhone(phone);
  if (!n) return null;
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
}
// V17.16: tombol WA di kartu pipeline sebelumnya cuma 1 pesan generik untuk
// semua tahap. Sekarang tiap tahap punya redaksi sendiri (lihat
// waMessageScreening/Test/InterviewInvite/Penawaran di bawah) -- lihat
// handleWaClick() di dalam RecruitmentModule untuk pemilihan redaksi per tahap
// & modal jadwal Test/Wawancara (waScheduleModal).
export const RECRUITMENT_ADDRESS_BLOCK =
  "📍 Lokasi: Head Office PT Armada Logistik Indonesia\nJalan Raya Perjuangan No. 11F, Kebon Jeruk, Jakarta Barat.\n📍 https://maps.app.goo.gl/J4DcjCDoD5RYwEbE8?g_st=iw";
export function positionLabel(row: CandidateRow) {
  return row.requisition_title || `${LEVEL_LABEL[row.position_level]}${row.department_name ? ` · ${row.department_name}` : ""}`;
}
export function waMessageGeneric(row: CandidateRow) {
  return `Halo ${row.candidate_name}, terkait proses rekrutmen di Armada Group, kami ingin menginformasikan perkembangan lamaran Anda.`;
}
export function waMessageScreening(row: CandidateRow) {
  const sumber = row.profile?.source_of_info ? ` yang kami posting di ${row.profile.source_of_info}` : "";
  return `Hai ${row.candidate_name},\n\nPerkenalkan saya dari HCGA PT Armada Logistik Indonesia (Armada Group). Kami sudah menerima lamaran Anda untuk lowongan ${positionLabel(row)}${sumber} dan ingin melanjutkan proses rekrutmen ke tahap selanjutnya.\n\nSilakan balas pesan ini jika Anda ingin melanjutkan proses rekrutmen.`;
}
// Redaksi tahap Test sengaja dibiarkan sederhana (kirim link biodata saja,
// tanpa auto-generate token) -- rencana ke depan akan ada Modul Test
// tersendiri (offline/online) yang menggantikan alur ini, jadi belum perlu
// dikembangkan lebih jauh sekarang (permintaan user, lihat bugfix log).
export function waMessageTestLink(row: CandidateRow, appOrigin: string) {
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
export function waMessageTestSession(row: CandidateRow, token: string, appOrigin: string, pendingLabels: string[]) {
  const link = `${appOrigin}/rekrutmen/test/${token}`;
  const daftar = pendingLabels.map((l, i) => `${i + 1}. ${l}`).join("\n");
  const jumlahText = pendingLabels.length > 1 ? `${pendingLabels.length} test berikut secara berurutan` : "test berikut";
  return `Hai ${row.candidate_name},\n\nSebagai bagian dari proses rekrutmen ${positionLabel(row)} di Armada Group, mohon kerjakan ${jumlahText} lewat SATU tautan ini:\n${link}\n\n${daftar}\n\nKerjakan sendiri sampai semua selesai dalam sekali waktu. Jika ada kendala membuka tautan, silakan balas pesan ini. Terima kasih!`;
}
export function fmtDateLong(iso: string) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("id-ID", { weekday: "long", day: "2-digit", month: "long", year: "numeric" });
}
export function waMessageInterviewInvite(row: CandidateRow, jenis: "test" | "wawancara", tanggal: string, jam: string) {
  const jenisLabel = jenis === "test" ? "Test/Psikotes" : "Wawancara";
  const tanggalLabel = tanggal ? fmtDateLong(tanggal) : "(tanggal menyusul)";
  const jamLabel = jam ? `${jam} WIB` : "(jam menyusul)";
  return `Hai ${row.candidate_name},\n\nAnda kami undang untuk mengikuti *${jenisLabel}* tahap rekrutmen posisi ${positionLabel(row)} di PT Armada Logistik Indonesia (Armada Group), dengan detail sebagai berikut:\n\n🗓️ Tanggal: ${tanggalLabel}\n🕐 Pukul: ${jamLabel}\n\n${RECRUITMENT_ADDRESS_BLOCK}\n\nMohon konfirmasi kehadiran Anda dengan membalas pesan ini. Terima kasih.`;
}
export function waMessagePenawaran(row: CandidateRow) {
  const deadline = row.offering_letter?.confirmation_deadline ? fmtDate(row.offering_letter.confirmation_deadline) : null;
  const deadlineText = deadline ? ` Mohon berikan konfirmasi paling lambat ${deadline}.` : "";
  return `Hai ${row.candidate_name},\n\nSelamat! Proses rekrutmen Anda untuk posisi ${positionLabel(row)} di PT Armada Logistik Indonesia (Armada Group) telah sampai pada tahap penawaran.\n\nSurat Penawaran Kerja (Offering Letter) akan kami kirimkan secara terpisah dalam format PDF. Mohon dibaca dengan saksama.${deadlineText}\n\nJika ada pertanyaan, jangan ragu menghubungi kami melalui chat ini. Terima kasih.`;
}
export function daysSince(iso: string) {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000)) + 1;
}
export function emptyProfile(): NonNullable<CandidateProfile> {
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
export function profileAddress(p: NonNullable<CandidateProfile>): CandidateDomicileAddress {
  return {
    street_address: p.domicile_street_address || "", province_code: p.domicile_province_code || "",
    city_code: p.domicile_city_code || "", district_code: p.domicile_district_code || "",
    village_code: p.domicile_village_code || "", postal_code: p.domicile_postal_code || "",
  };
}
export const emptyRequisitionDraft = {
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
export const emptyCandidateDraft = {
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
export const ASPECT_ORDER = ["integritas", "motivasi", "komunikasi", "kerja_sama", "adaptasi_disiplin", "pengetahuan_jabatan", "keterampilan_praktis", "pemecahan_masalah", "mutu_ketelitian", "sop_k3"];
// V17.5: perhitungan H/T/NA/Grade & rekomendasi otomatis, mengikuti persis
// rumus di RPC finalize_hcga_recruitment_interview dan grid resmi
// FR.HCGA.01.03 (bagian D.2). Dipakai untuk pratinjau LIVE (sebelum
// finalisasi) supaya pewawancara melihat hasil sebelum submit, dan untuk
// mengisi default dropdown "Rekomendasi Pewawancara" secara otomatis --
// dropdown tetap bisa diubah manual (form resmi mengizinkan penyimpangan
// dari grade asalkan didokumentasikan di catatan tindak lanjut).
export function computeInterviewAssessment(scores: ScoreEntry[]): {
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
export const RECOMMENDATION_LABEL: Record<"direkomendasikan" | "dipertimbangkan_ulang" | "tidak_direkomendasikan", string> = {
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
export const TEST_CONCLUSION_OPTIONS: { value: "" | "lulus" | "tidak_lulus" | "perlu_ditinjau"; label: string }[] = [
  { value: "", label: "Belum Ditentukan" },
  { value: "lulus", label: "Lulus" },
  { value: "tidak_lulus", label: "Tidak Lulus" },
  { value: "perlu_ditinjau", label: "Perlu Ditinjau" },
];
