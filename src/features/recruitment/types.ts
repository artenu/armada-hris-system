// Extracted unchanged from RecruitmentModule.tsx (frontend finalization).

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

export type StatusEntry = { id: string; status: string; status_date: string; note: string | null; created_at: string };
export type ScoreEntry = { id: string; rater_type: "hcga" | "user"; aspect_key: string; aspect_label: string; score: number | null; evidence_text: string | null };
export type InterviewInfo = {
  id: string; interview_date: string | null; status: "in_progress" | "completed";
  hcga_interviewer_id: string | null; hcga_interviewer_name: string | null;
  user_interviewer_id: string | null; user_interviewer_name: string | null;
  recommendation: string | null; followup_note: string | null;
  hr_notes: string | null;
  h_score: number | null; t_score: number | null; na_score: number | null; grade: string | null; mandatory_met: boolean | null;
  finalized_at: string | null; scores: ScoreEntry[];
} | null;
export type ChecklistEntry = { id: string; document_name: string; status: "lengkap" | "belum" | "na"; note: string | null; checked_at: string | null; checked_by: string | null };
export type CandidateProfile = {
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
export type InterviewLetter = {
  id: string; letter_no: string; letter_date: string; test_type: string | null; schedule_at: string | null;
  timezone_label: string | null; location_or_link: string | null; hcga_contact: string | null;
  required_documents: string[] | null; issued_by_employee_id: string | null;
} | null;
export type OfferingLetter = {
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
// wpi -> {ipsative:true, dominant, domains}, DISC -> {disc:true, domains}.
// Skor SELALU dihitung di server
// (score_hcga_recruitment_test), tidak pernah dihitung ulang di klien.
export type TestResultDomain = { key: string; label: string; score: number };
export type TestResult =
  | { overall: number; domains: TestResultDomain[]; ipsative?: undefined; disc?: undefined }
  | { ipsative: true; dominant: TestResultDomain; domains: TestResultDomain[]; disc?: undefined }
  | { disc: true; domains: TestResultDomain[]; overall?: undefined; ipsative?: undefined };
export type TestAssignment = {
  id: string; mode: "online" | "offline"; module_key: "eq" | "gca" | "wpi" | "sta" | "disc" | "pauli" | null; test_type: string;
  status: "menunggu" | "selesai"; self_fill_token: string | null; self_fill_expires_at: string | null;
  result: TestResult | null; manual_score: string | null; manual_date: string | null; manual_note: string | null;
  completed_at: string | null; created_at: string;
};
export type CandidateRow = {
  id: string; candidate_name: string; position_level: "staf" | "spv" | "ops"; position_type: "baru" | "menggantikan";
  department_id: string | null; department_name: string | null; requisition_id: string | null; requisition_title: string | null;
  screening_date: string | null; short_address: string | null; phone_no: string | null; created_at: string;
  recruited_employee_no: string | null;
  history: StatusEntry[]; profile: CandidateProfile; checklist: ChecklistEntry[]; interview: InterviewInfo;
  interview_letter: InterviewLetter; offering_letter: OfferingLetter;
  interview_schedule_jenis: "test" | "wawancara" | null;
  interview_schedule_date: string | null; interview_schedule_time: string | null;
  interview_schedule_mode: "online" | "offline" | null;
  interview_schedule_outcome: "selesai" | "tidak_hadir" | null;
  test_assignments: TestAssignment[];
  test_conclusion_status: "lulus" | "tidak_lulus" | "perlu_ditinjau" | null;
  test_conclusion_note: string | null; test_concluded_at: string | null; test_concluded_by_name: string | null;
  // V19 (25 Sep 2026): satu token sesi per kandidat, menggantikan token per-
  // assignment -- lihat migration 20260925150000_recruitment_test_unified_session_v19.sql.
  test_session_token: string | null; test_session_expires_at: string | null;
};
export type RequisitionRow = {
  id: string; position_title: string; department_id: string | null; department_name: string | null; headcount: number;
  target_start_date: string | null; employment_relationship: "pkwt" | "pkwtt"; pkwt_duration: string | null;
  reason_type: "penambahan" | "menggantikan"; replacing_employee_id: string | null; replacing_employee_name: string | null;
  workload_basis: string | null; salary_range_min: number | null; salary_range_max: number | null; budget_note: string | null;
  qual_age: string | null; qual_education: string | null; qual_skill: string | null; qual_experience: string | null; qual_competency: string | null;
  status: "menunggu_verifikasi" | "diverifikasi" | "dibatalkan"; posting_status: "draft" | "tayang" | "tutup"; posting_closed_note: string | null;
  requester_employee_id: string | null; requester_name: string | null; verified_by_name: string | null; verified_at: string | null;
  applicant_count: number; created_at: string;
};
export type DepartmentOption = { id: string; name: string; code: string };
export type EmployeeOption = { id: string; full_name: string; employee_no: string; department: string | null; position_name: string | null };
export type RefOption = { id: string; name: string; code: string };
// V17.31: badge status Test di kartu pipeline -- menampilkan progres
// pengerjaan (X/Y modul selesai) selama masih berjalan, lalu begitu SEMUA
// modul selesai beralih menampilkan kesimpulan (lulus/tidak lulus/perlu
// ditinjau) dari test_conclusion_status, atau "Menunggu kesimpulan" jika
// semua modul sudah selesai tapi HCGA belum menyimpulkan. Tidak perlu field
// DB baru -- murni derivasi dari test_assignments & test_conclusion_status
// yang sudah di-fetch (lihat CandidateRow).
export type TestBadgeInfo = { text: string; variant: "progress" | "pass" | "fail" | "review" | "pending" } | null;
