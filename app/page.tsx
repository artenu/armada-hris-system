"use client";

import { FormEvent, ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { User } from "@supabase/supabase-js";
import { createActivationClient, supabase } from "./supabase";
import { APP_VERSION, APP_VERSION_LABEL } from "./version";
import StandaloneAuthShell from "./auth/StandaloneAuthShell";
import KpiModule from "./KpiModule";
import AssessmentModule from "./AssessmentModule";
import OrgAssessmentModule from "./OrgAssessmentModule";
import OfficeVehicleModule from "./OfficeVehicleModule";
import FleetModule from "./FleetModule";
import TrainingModule from "./TrainingModule";
import TravelModule from "./TravelModule";
import EmployeeInventoryModule from "./EmployeeInventoryModule";
import HcgaCommandCenterModule from "./HcgaCommandCenterModule";
import RecruitmentModule from "./RecruitmentModule";
import HandoverNoteModule from "./HandoverNoteModule";
import { buildBiodataPdfBlob, fieldDate } from "./biodataPdf";
import PdfBiodataViewer from "./PdfBiodataViewer";
import { buildKartuKendaliPdfBlob, type KartuKendaliEntry } from "./kartuKendaliPdf";
import { buildAttendanceCategoryReportPdf } from "./attendanceCategoryReportPdf";
import { buildPayrollMemoPdf } from "./payrollMemoPdf";
import { buildDepositRefundMemoPdf } from "./depositRefundMemoPdf";
import "./v1466.css";

function formatPeriodLabel(startDate: string | null | undefined, endDate: string | null | undefined): string {
  if (!startDate || !endDate) return "-";
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  const coverMonth = end.toLocaleDateString("id-ID", { month: "long", year: "numeric" });
  const startLabel = start.toLocaleDateString("id-ID", { day: "numeric", month: "long" });
  const endLabel = end.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
  return `${coverMonth} (${startLabel} - ${endLabel})`;
}

function PayrollReportViewer({ access }: { access: string[] }) {
  const [activeView, setActiveView] = useState<string>(access[0] || "PPH21");
  const [pph21Data, setPph21Data] = useState<Pph21ViewResult | null>(null);
  const [entityData, setEntityData] = useState<EntityBreakdownResult | null>(null);
  const [selectedRunId, setSelectedRunId] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const money = (v: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(v || 0);

  async function loadPph21(runId?: string) {
    setBusy(true); setMessage("");
    const { data, error } = await supabase.rpc("get_payroll_pph21_view", { p_run_id: runId || null });
    setBusy(false);
    if (error) { setMessage(error.message); return; }
    const result = data as Pph21ViewResult;
    setPph21Data(result);
    if (result?.run_id) setSelectedRunId(result.run_id);
  }
  async function loadEntity(runId?: string) {
    setBusy(true); setMessage("");
    const { data, error } = await supabase.rpc("get_payroll_entity_breakdown", { p_run_id: runId || null });
    setBusy(false);
    if (error) { setMessage(error.message); return; }
    const result = data as EntityBreakdownResult;
    setEntityData(result);
    if (result?.run_id) setSelectedRunId(result.run_id);
  }
  useEffect(() => {
    setSelectedRunId("");
    if (activeView === "PPH21") void loadPph21();
    else void loadEntity();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeView]);

  function changePeriod(runId: string) {
    setSelectedRunId(runId);
    if (activeView === "PPH21") void loadPph21(runId);
    else void loadEntity(runId);
  }

  const periods: PayrollPeriodOption[] = activeView === "PPH21" ? (pph21Data?.available_periods || []) : (entityData?.available_periods || []);

  return (
    <section className="payroll-report-viewer">
      <div className="employee-titlebar">
        <div><p className="eyebrow">PAYROLL · MODE BACA</p><h1>Laporan Payroll</h1><p>Akses ini hanya untuk melihat laporan. Tidak dapat memproses, mengubah, atau menyetujui payroll.</p></div>
        {access.length > 1 && <div className="icon-tabs">{access.map(v => <button key={v} type="button" className={activeView === v ? "active" : ""} onClick={() => setActiveView(v)}>{v === "PPH21" ? "Rekap PPh 21" : "Breakdown Entitas"}</button>)}</div>}
      </div>
      {periods.length > 0 && <label className="payroll-report-period-picker">Periode<select value={selectedRunId} onChange={e => changePeriod(e.target.value)}>{periods.map(p => <option key={p.run_id} value={p.run_id}>{formatPeriodLabel(p.period_start, p.period_end)} · {p.status.toUpperCase()}</option>)}</select></label>}
      {message && <div className="request-feedback">{message}</div>}
      {busy && <div className="empty-state">Memuat laporan…</div>}
      {!busy && activeView === "PPH21" && (!pph21Data || pph21Data.rows.length === 0) && <div className="empty-state">Belum ada data untuk periode ini.</div>}
      {!busy && activeView === "PPH21" && pph21Data && pph21Data.rows.length > 0 && (
        <table className="payroll-management-report-table"><thead><tr><th>No</th><th>No. Absen</th><th>No. KTP</th><th>Nama karyawan</th><th>Perusahaan</th><th>PTKP</th><th>Penghasilan bruto</th><th>PPh 21</th></tr></thead><tbody>
          {(() => {
            const groups: Record<string, Pph21ViewRow[]> = {};
            pph21Data.rows.forEach(row => { const key = row.company || "-"; (groups[key] = groups[key] || []).push(row); });
            let rowNo = 0;
            return Object.keys(groups).sort().flatMap(company => {
              const rows = groups[company];
              const subGross = rows.reduce((s, r) => s + r.gross_income, 0);
              const subPph = rows.reduce((s, r) => s + r.pph21_amount, 0);
              const dataRows = rows.map(row => { rowNo++; return <tr key={`${company}-${row.employee_no}`}><td>{rowNo}</td><td>{row.employee_no}</td><td>{row.id_number || "-"}</td><td>{row.full_name}</td><td>{row.company}</td><td>{row.ptkp_code || ""}</td><td>{money(row.gross_income)}</td><td><b>{money(row.pph21_amount)}</b></td></tr>; });
              return [...dataRows, <tr key={`${company}-subtotal`} className="payroll-entity-subtotal"><td colSpan={6}>Subtotal {company} · {rows.length} karyawan</td><td>{money(subGross)}</td><td><b>{money(subPph)}</b></td></tr>];
            });
          })()}
        </tbody><tfoot><tr><td colSpan={6}>TOTAL</td><td>{money(pph21Data.rows.reduce((s, r) => s + r.gross_income, 0))}</td><td>{money(pph21Data.rows.reduce((s, r) => s + r.pph21_amount, 0))}</td></tr></tfoot></table>
      )}
      {!busy && activeView === "ENTITY_BREAKDOWN" && (!entityData || entityData.rows.length === 0) && <div className="empty-state">Belum ada data untuk periode ini.</div>}
      {!busy && activeView === "ENTITY_BREAKDOWN" && entityData && entityData.rows.length > 0 && (
        <table className="entity-breakdown-table"><thead><tr><th>Entitas</th><th>Karyawan</th><th>Total Bruto</th><th>Iuran Persh. Kesehatan</th><th>Iuran Persh. Ketenagakerjaan</th><th>Iuran Kry. Kesehatan</th><th>Iuran Kry. Ketenagakerjaan</th><th>Deposit</th><th>Kasbon</th><th>Absensi</th><th>PPh 21</th><th>Total Potongan</th><th>Total Netto</th></tr></thead><tbody>
          {entityData.rows.map(row => <tr key={row.entitas} className={row.entitas.includes("Tanpa Entitas") ? "entity-row-muted" : ""}><td>{row.entitas}</td><td>{row.jumlah_karyawan}</td><td>{money(row.total_bruto)}</td><td>{money(row.iuran_perusahaan_kesehatan)}</td><td>{money(row.iuran_perusahaan_ketenagakerjaan)}</td><td>{money(row.iuran_karyawan_kesehatan)}</td><td>{money(row.iuran_karyawan_ketenagakerjaan)}</td><td>{money(row.deposit)}</td><td>{money(row.kasbon)}</td><td>{money(row.absensi)}</td><td>{money(row.pph21)}</td><td>{money(row.total_potongan)}</td><td><b>{money(row.total_netto)}</b></td></tr>)}
        </tbody><tfoot><tr><td>TOTAL</td><td>{entityData.rows.reduce((s, r) => s + Number(r.jumlah_karyawan || 0), 0)}</td><td>{money(entityData.rows.reduce((s, r) => s + Number(r.total_bruto || 0), 0))}</td><td>{money(entityData.rows.reduce((s, r) => s + Number(r.iuran_perusahaan_kesehatan || 0), 0))}</td><td>{money(entityData.rows.reduce((s, r) => s + Number(r.iuran_perusahaan_ketenagakerjaan || 0), 0))}</td><td>{money(entityData.rows.reduce((s, r) => s + Number(r.iuran_karyawan_kesehatan || 0), 0))}</td><td>{money(entityData.rows.reduce((s, r) => s + Number(r.iuran_karyawan_ketenagakerjaan || 0), 0))}</td><td>{money(entityData.rows.reduce((s, r) => s + Number(r.deposit || 0), 0))}</td><td>{money(entityData.rows.reduce((s, r) => s + Number(r.kasbon || 0), 0))}</td><td>{money(entityData.rows.reduce((s, r) => s + Number(r.absensi || 0), 0))}</td><td>{money(entityData.rows.reduce((s, r) => s + Number(r.pph21 || 0), 0))}</td><td>{money(entityData.rows.reduce((s, r) => s + Number(r.total_potongan || 0), 0))}</td><td><b>{money(entityData.rows.reduce((s, r) => s + Number(r.total_netto || 0), 0))}</b></td></tr></tfoot></table>
      )}
    </section>
  );
}

function printIsolatedDocument(selector: string, title: string, orientation: "portrait" | "landscape" = "portrait") {
  const source = document.querySelector(selector);
  if (!source) return;
  const oldFrame = document.getElementById("armada-print-frame");
  oldFrame?.remove();
  const frame = document.createElement("iframe");
  frame.id = "armada-print-frame";
  frame.setAttribute("aria-hidden", "true");
  frame.style.position = "fixed";
  frame.style.right = "0";
  frame.style.bottom = "0";
  frame.style.width = "1px";
  frame.style.height = "1px";
  frame.style.border = "0";
  frame.style.opacity = "0";
  document.body.appendChild(frame);
  const printWindow = frame.contentWindow;
  const printDocument = frame.contentDocument;
  if (!printWindow || !printDocument) {
    frame.remove();
    window.alert("Dokumen cetak tidak dapat disiapkan.");
    return;
  }
  const styles = Array.from(document.querySelectorAll('link[rel="stylesheet"],style'))
    .map((node) => node.outerHTML).join("\n");
  const payrollAppendix = selector === ".payroll-management-report"
    ? document.querySelector(".payroll-attendance-print-source")?.innerHTML ?? ""
    : selector === ".payroll-accountability-report"
    ? document.querySelector(".payroll-accountability-print-source")?.innerHTML ?? ""
    : "";
  printDocument.open();
  printDocument.write(`<!doctype html><html><head><meta charset="utf-8"><title>${title}</title>${styles}<style>
    @page{size:A4 ${orientation};margin:8mm}
    html,body{margin:0!important;padding:0!important;background:#fff!important}
    body>*{display:none!important}
    #print-root{display:block!important;width:100%!important}
    #print-root *{visibility:visible!important}
    #print-root button,#print-root .no-print{display:none!important}
    #print-root .payroll-zero-notes-print{display:block!important;margin:10px 0!important}
    #print-root article,#print-root .attendance-report-document{width:100%!important;max-width:none!important;margin:0!important;padding:0!important;border:0!important;box-shadow:none!important}
    #print-root .payroll-management-report{position:static!important;inset:auto!important;min-height:0!important}
    #print-root .payroll-accountability-report{position:static!important;inset:auto!important;min-height:0!important}
    #print-root .payroll-attendance-appendix{display:block!important;position:relative!important;clear:both!important;visibility:visible!important;break-before:page!important;page-break-before:always!important}
    #print-root .payroll-attendance-appendix *{visibility:visible!important}
    #print-root .payroll-accountability-attach-page{display:block!important;position:relative!important;clear:both!important;visibility:visible!important;break-before:page!important;page-break-before:always!important;padding-top:10mm}
    #print-root .payroll-accountability-attach-page *{visibility:visible!important}
    #print-root .payroll-accountability-attach-title{display:flex!important;position:relative!important;clear:both!important;visibility:visible!important;break-before:page!important;page-break-before:always!important}
    #print-root .payroll-accountability-attach-title *{visibility:visible!important}
    #print-root .payroll-accountability-attach-page-heading{margin:0 0 4mm!important;font-size:10pt!important;font-weight:700!important;color:#132238!important;text-align:center!important}
    #print-root .payroll-accountability-attach-page-grid{display:grid!important;grid-template-columns:repeat(3,1fr)!important;grid-template-rows:repeat(2,1fr)!important;gap:6mm!important;width:100%!important;height:172mm!important}
    #print-root .payroll-accountability-attach-page-cell{display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:center!important;border:1px solid #d7dee6!important;border-radius:3mm!important;padding:4mm!important;overflow:hidden!important;height:100%!important;box-sizing:border-box!important}
    #print-root .payroll-accountability-attach-page-cell img{max-width:100%!important;max-height:130mm!important;width:auto!important;height:auto!important;object-fit:contain!important;display:block!important;margin:0 auto!important}
    #print-root .payroll-accountability-attach-page-cell embed{width:100%!important;height:130mm!important}
    #print-root .payroll-accountability-attach-page-cell p{margin:3mm 0 0!important;font-size:8pt!important;color:#555!important;text-align:center!important;max-width:100%!important;overflow:hidden!important;text-overflow:ellipsis!important;white-space:nowrap!important}
    #print-root table{width:100%!important}
    #print-root thead{display:table-header-group!important}
    #print-root tr{break-inside:avoid-page!important}
  </style></head><body><main id="print-root">${source.outerHTML}${payrollAppendix}</main></body></html>`);
  printDocument.close();
  const runPrint = () => {
    printWindow.focus();
    printWindow.print();
    window.setTimeout(() => frame.remove(), 1000);
  };
  if (printDocument.readyState === "complete") window.setTimeout(runPrint, 50);
  else frame.addEventListener("load", () => window.setTimeout(runPrint, 50), { once: true });
}

const modules = [
  {
    code: "EMP",
    icon: "\u{1F465}",
    title: "Database Karyawan",
    detail: "Single Source of Truth",
    tone: "red",
  },
  {
    code: "APR",
    icon: "\u2705",
    title: "Workflow & Approval",
    detail: "6 pengajuan menunggu",
    tone: "navy",
  },
  {
    code: "ESS",
    icon: "\u{1F6AA}",
    title: "Employee Self-Service",
    detail: "Portal layanan karyawan",
    tone: "blue",
  },
  {
    code: "ATT",
    icon: "\u{1F552}",
    title: "Absensi",
    detail: "Integrasi tahap berikutnya",
    tone: "amber",
  },
  {
    code: "PAY",
    icon: "\u{1F4B3}",
    title: "Payroll & Pajak",
    detail: "Fondasi rekonsiliasi",
    tone: "green",
  },
  {
    code: "INV",
    icon: "\u{1F4E6}",
    title: "Inventaris & ATK",
    detail: "Sistem aktif terintegrasi",
    tone: "purple",
  },
];

const activities = [
  {
    title: "Perubahan data rekening",
    person: "Henny M. A. Simanjuntak",
    time: "10 menit lalu",
    status: "Menunggu HCGA",
  },
  {
    title: "Pengajuan koreksi absensi",
    person: "Ernita",
    time: "42 menit lalu",
    status: "Menunggu Atasan",
  },
  {
    title: "Permintaan perangkat kerja",
    person: "Yasinta Suci Nurlaili",
    time: "1 jam lalu",
    status: "Diproses",
  },
];

type EmployeeRow = {
  id: string;
  employee_no: string;
  full_name: string;
  company: string;
  company_id: string;
  company_code: string;
  status: "active" | "inactive" | "on_leave";
  position: string;
  position_id: string;
  department: string;
  division?: string;
  grade?: string;
  work_location: string;
  work_location_id: string;
  employment_type: string;
  employment_type_id: string;
  ptkp_code: string;
  join_date: string | null;
  inactive_date: string | null;
  work_email: string | null;
  personal_email?: string | null;
  mobile_phone?: string | null;
  birth_place?: string | null;
  birth_date?: string | null;
  gender?: string | null;
  education_level?: string | null;
  marital_status?: string | null;
  id_number?: string | null;
  npwp_number?: string | null;
  bpjs_health?: string | null;
  bpjs_employment?: string | null;
  bank_name?: string | null;
  bank_account_no?: string | null;
  bank_account_name?: string | null;
  address?: string | null;
  emergency_contact_name?: string | null;
  emergency_contact_phone?: string | null;
  contract_start?: string | null;
  contract_end?: string | null;
  profile_photo_path?: string | null;
  employment_relationship?: "pkwtt" | "pkwt";
  lifecycle_status?: "probation" | "permanent" | "contract_active" | "pending_inactive" | "inactive";
  probation_start?: string | null;
  probation_end?: string | null;
  permanent_date?: string | null;
  separation_effective_date?: string | null;
  hr_program_excluded?: boolean;
  hr_program_exclusion_reason?: string | null;
  hr_program_exclusion_set_by?: string | null;
  hr_program_exclusion_set_at?: string | null;
  always_present?: boolean | null;
};
type AssessmentEligibilityRow = {
  employee_id: string;
  employee_no: string;
  full_name: string;
  position: string;
  join_date: string | null;
  due_30d: string | null;
  due_60d: string | null;
  due_90d: string | null;
  due_3m: string | null;
  due_6m: string | null;
  status_3_bulan: "MEMENUHI" | "BELUM_MEMENUHI" | "DIKECUALIKAN" | "DATA_KOSONG";
  status_6_bulan: "MEMENUHI" | "BELUM_MEMENUHI" | "DIKECUALIKAN" | "DATA_KOSONG";
  excluded_reason: string | null;
  sudah_ada_asesmen_3bln: boolean;
  sudah_ada_asesmen_6bln: boolean;
};
type PayrollPolicy = {
  id: string;
  cutoff_start_day: number;
  cutoff_end_day: number;
  standard_work_days: number;
  full_month_when_inactive_on_period_end: boolean;
  proration_basis: string;
  probation_months: number;
  contract_max_years: number;
};
type PayrollRunSummary = { payroll_run_id:string; period_start:string; period_end:string; status:string; employee_count:number; gross_income:number; pph21_total:number; net_pay_total:number; version_no?:number; revision_reason?:string|null };
type PayrollCreationOption = { start_date:string; end_date:string; label:string; source_run_id:string|null; source_status:string|null; existing_run_id:string|null; existing_status:string|null; available:boolean; reason:string };
type PayrollDetailRow = { id:string; employee_id:string; payroll_run_id:string; period_start:string; period_end:string; status:string; workflow_step?:string; reviewed?:boolean; payment_note?:string|null; manual_net_pay?:number|null; system_net_pay?:number|null; employee_no:string; full_name:string; ptkp_code:string; id_number?:string|null; company:string; position:string; base_salary:number; attendance_allowance:number; fixed_allowance:number; meal_allowance:number; monthly_gross:number; payable_days:number; standard_work_days:number; prorated_gross:number; gross_income:number; arrears_amount:number; cash_advance:number; attendance_deduction:number; pph21_amount:number; bpjs_health_amount:number; bpjs_employment_amount:number; deposit_amount:number; total_deduction:number; net_pay:number; late_occurrences?:number; chargeable_late_occurrences?:number; unpaid_absence_days?:number; bank_name:string|null; bank_account_no:string|null; calculation_note?:string|null; proration_basis?:string|null; join_date?:string|null; inactive_date?:string|null };
type PayrollOverride = { payroll_result_id:string;pph_mode:"employee"|"company"|"manual";pph_manual_amount:number|null;lateness_mode:"system"|"waived"|"occurrences"|"manual";lateness_occurrences:number|null;lateness_manual_amount:number|null;system_pph_amount:number;system_attendance_deduction:number;reason:string };
type PayrollRosterCandidate = {
  employee_id:string; employee_no:string; full_name:string; company:string; join_date:string|null;
  inactive_date:string|null; current_in_roster:boolean; eligible:boolean;
  recommendation:"keep"|"add"|"remove"; reason:string;
};
type PayrollValidationChoice = {
  pph_deducted:boolean;
  lateness_deducted:boolean;
  bpjs_health_deducted:boolean;
  bpjs_employment_deducted:boolean;
  deposit_deducted:boolean;
  deposit_amount:number;
};
type DirectorPayrollFinal = { payroll_run_id:string;period_start:string;period_end:string;status:string;employee_count:number;gross_total:number;deduction_total:number;pph21_total:number;net_total:number;companies:Array<{company:string;employee_count:number}> };
type CompensationRow = { id:string; employee_id:string; base_gross:number; base_salary:number; attendance_allowance:number; fixed_allowance:number; meal_allowance:number; variable_allowance:number; recurring_deduction:number; bpjs_health_base:number; bpjs_employment_base:number; monthly_deposit:number; meal_daily:number; effective_from:string; effective_to:string|null; note:string|null };
type EmploymentReminder = {
  employee_id: string;
  employee_no: string;
  full_name: string;
  reminder_type: string;
  due_date: string;
  days_remaining: number;
  contract_id?: string | null;
  pending_assessment_id?: string | null;
  is_resolved?: boolean;
  should_show?: boolean;
};
type RequestType = {
  code: string;
  name: string;
  description: string;
  icon_code: string;
  sla_hours: number;
};
type ServiceRequest = {
  id: string;
  request_no: string;
  title: string;
  details: string;
  status: string;
  submitted_at: string;
  type_code: string;
  type_name: string;
  icon_code: string;
  requester_name: string;
  requester_position: string;
  approval_status: string;
  approval_note: string | null;
  payload?: Record<string, unknown>;
};
type LeaveSummary = { year:number; opening:number; earned:number; carry:number; used:number; reserved:number; available:number };
type LeaveWorkflowRequest = ServiceRequest & { employee_no?:string;current_approver?:string;approver_role?:string;step_status?:string;approval_step_id?:string;takeover_required?:boolean;timeline?:Array<{event:string;note:string|null;at:string}>;acted_at?:string|null };
type LeaveWorkflowWorkspace = { my_requests:LeaveWorkflowRequest[];actionable_requests:LeaveWorkflowRequest[];monitoring_requests:LeaveWorkflowRequest[];actionable_count:number;monitoring_count:number;is_hcga:boolean };
type LeaveSubmitResult = {id:string;request_no:string;status:string;days:number;start_date:string;end_date:string;excluded_dates:string[];approver:string;approver_role:string};
type ArmadaNotification = { id:number; category:string; title:string; body:string|null; target_tab:string|null; entity_id:string|null; created_at:string };
type ReferenceOption = { id: string; name: string; code: string };
type AccountRow = {
  user_id: string;
  email: string;
  full_name: string;
  status: "invited" | "active" | "suspended" | "disabled";
  employee_no: string | null;
  employee_name: string | null;
  roles: string;
  employee_id: string | null;
  fingerprint_no: string | null;
  biodata_work_email?: string | null;
  biodata_personal_email?: string | null;
};
type ProfileReviewRow = {
  employee_id: string; employee_no: string; full_name: string; position: string; company: string;
  profile_status: string; missing_fields: string[]; employee_submitted_at: string | null;
  verification_note: string | null; personal_email: string | null; mobile_phone: string | null;
  id_number: string | null; npwp_number: string | null; bpjs_health: string | null;
  bpjs_employment: string | null; bank_account_no: string | null;
};
type ReportingLineRow = {
  employee_id: string; employee_no: string; full_name: string; status: string;
  manager_id: string | null; manager_no: string | null; manager_name: string | null;
  department: string; position: string;
};
type EmployeeTaskRow = {
  id: string; task_no: string; title: string; description: string | null;
  assigner_id: string; assigner_name: string; assigner_position: string;
  assignee_id: string; assignee_name: string; assignee_position: string;
  priority: "low" | "normal" | "high" | "urgent"; status: string; progress: number;
  due_at: string | null; cross_division: boolean; recipient_manager_id: string | null;
  result_note: string | null; blocker_note: string | null; overdue: boolean;
};
type AnnouncementRow = { id:string; title:string; content:string; announcement_type?:string; document_no?:string|null; attachment_path?:string|null; attachment_name?:string|null; attachment_mime?:string|null; target_type:"all"|"company"|"department"; target_id:string|null; is_important:boolean; status:string; published_at:string; expires_at:string|null; author_name:string; is_read:boolean; read_at:string|null };
type PayslipRow = { payroll_run_id:string; result_id:string; period_start:string; period_end:string; status:"approved"|"paid"; gross_income:number; pph21_amount:number; other_deductions:number; net_pay:number; bank_name:string|null; bank_account_masked:string|null; base_salary:number; attendance_allowance:number; fixed_allowance:number; meal_allowance:number; cash_advance:number; attendance_deduction:number; bpjs_health_amount:number; bpjs_employment_amount:number; deposit_amount:number; total_deduction:number; payable_days:number; standard_work_days:number; proration_basis:string|null; maternity_leave_days?:number; regular_pay_days?:number; maternity_pay_amount?:number; regular_pay_amount?:number; loan_installment_no?:number|null; loan_total_installments?:number|null; loan_principal?:number|null; loan_balance_after?:number|null };
type LoanLedgerRow = { id:string; employee_no:string; full_name:string; company_name?:string|null; principal_amount:number; installment_amount:number; total_installments:number; paid_installments:number; paid_amount:number; balance:number; status:string; reference_no?:string|null; repayment_type?:string; installments:Array<{installment_no:number;amount:number;status:string;paid_at:string|null;period_start:string;period_end:string}> };
type DepositLedgerRow = { employee_no:string; full_name:string; company_name?:string|null; start_period:string|null; amount_per_period:number; status:string; balance:number; effective_periods:number; excluded_periods:number; last_transaction:string|null; as_of_date:string|null; source_name:string|null };
type LoanTransactionRow = { employee_no:string; full_name:string; company_name?:string|null; installment_no:number; amount:number; status:string; paid_at:string|null; period_start:string|null; period_end:string|null };
type DepositTransactionRow = { employee_no:string; full_name:string; company_name?:string|null; transaction_date:string; transaction_type:string; amount:number };
type PayrollFinancialLedgers = { loans:LoanLedgerRow[]; deposits:DepositLedgerRow[]; deposit_total:number; deposit_as_of?:string|null; deposit_source?:string|null; loan_transactions?:LoanTransactionRow[]; deposit_transactions?:DepositTransactionRow[] };
type DepositRefundCandidate = { employee_id:string; employee_no:string; full_name:string; company_name:string|null; inactive_date:string|null; bank_name:string|null; bank_account_no:string|null; bank_account_name:string|null; account_status:string; balance:number };
// V17.37: hasil "Hitung Ulang Saldo Deposit" (dry-run atau sudah diterapkan) -- lihat
// migrasi deposit_recalculation_from_join_date_v1 untuk rumus & alasan direksi dikecualikan.
type DepositRecalcResult = { applicable:boolean; employee_no?:string; full_name?:string; join_date?:string|null; as_of_date?:string|null; computed_periods?:number; current_balance?:number; expected_balance?:number; delta?:number; applied?:boolean; reason?:string };
type LeaveBalanceRow = { employee_id:string; employee_no:string; full_name:string; employee_status:string; company:string|null; department:string|null; position:string|null; join_date:string|null; always_present:boolean|null; opening_balance:number; earned:number; carried_forward:number; used:number; reserved:number; available:number };
type LeaveBalanceResult = { year:number; rows:LeaveBalanceRow[] };
type EntityBreakdownRow = { entitas:string; jumlah_karyawan:number; total_bruto:number; iuran_perusahaan_kesehatan:number; iuran_perusahaan_ketenagakerjaan:number; iuran_karyawan_kesehatan:number; iuran_karyawan_ketenagakerjaan:number; deposit:number; kasbon:number; absensi:number; pph21:number; total_potongan:number; total_netto:number };
type EntityBreakdownResult = { run_id:string; period_start:string; period_end:string; rows:EntityBreakdownRow[]; company_rate_kesehatan:number; company_rate_ketenagakerjaan:number };
type PayrollPeriodOption = { run_id:string; period_start:string; period_end:string; status:string };
type Pph21ViewRow = { employee_no:string; full_name:string; company:string; ptkp_code:string; id_number?:string|null; gross_income:number; pph21_amount:number };
type Pph21ViewResult = { run_id:string|null; period_start:string; period_end:string; status:string; rows:Pph21ViewRow[]; available_periods:PayrollPeriodOption[] };
type PayrollAccountabilityAttachment = { id:string; file_path:string; file_name:string; content_type:string|null; uploaded_at:string; url?:string };
type PayrollAccountabilityReport = { id:string|null; payroll_run_id:string; uraian:string; prepared_by_name:string; prepared_by_title:string; approved_by_name:string; approved_by_title:string };
type AccountabilityRow = { employee_no:string; full_name:string; company:string; net_pay:number };
type UserRole = {
  role: "super_admin" | "function_admin" | "employee";
  function_code: string | null;
};
type DirectorWorkspace = {
  profile:{id:string;employee_no:string;full_name:string;position:string}|null;
  selected_period_id?:string|null;
  periods:Array<{id:string;code:string;start_date:string;end_date:string;status:string}>;
  team:Array<{id:string;employee_no:string;full_name:string;position:string;department:string;status:string}>;
  pending_requests:Array<{id:string;request_no:string;title:string;details:string;submitted_at:string;requester_name:string;requester_position:string;payload:Record<string,unknown>}>;
  kpi_reviews:Array<{id:string;employee_id:string;employee_no:string;employee_name:string;position:string;department:string;period_start:string;period_end:string;total_score:number;kpi_score:number;discipline_score:number;behavior_score:number;rating:string;status:string;reviewer_name:string;scores:Array<{name:string;target:number;actual:number;achievement:number;contribution:number}>}>;
  attendance:{present:number;late:number;absent:number;leave:number};
  headcount:{active:number;inactive:number;direct_reports:number};
};
type HcgaCommandSummary = {
  work:{berjalan:number;terkendala:number;selesai_bulan_ini:number;overdue_terkendala:Array<{instruction_text:string;target_date:string}>};
  recruitment:{dalam_proses:number;diterima:number;gagal:number};
};
type EssDashboard = {
  profile: EmployeeRow | null;
  profile_state: {
    status: string;
    missing_fields: string[];
    verification_note: string | null;
  } | null;
  attendance: {
    present: number;
    late: number;
    leave: number;
    absent: number;
    worked_minutes: number;
  };
  latest_attendance: {
    attendance_date: string;
    first_in: string | null;
    last_out: string | null;
    status: string;
    late_minutes: number;
  } | null;
  latest_payroll: {
    period_start: string;
    period_end: string;
    status: string;
    gross_income: number;
    pph21_amount: number;
    net_pay: number;
  } | null;
  requests: Array<{
    id: string;
    request_no: string;
    type_code: string;
    type_name: string;
    title: string;
    status: string;
    submitted_at: string;
  }>;
  kpi: { available: boolean; message: string };
  preferences?: { theme: string; avatar_url: string | null; compact_mode: boolean } | null;
  addresses?: Array<{address_type:string;street_address:string|null;province:string|null;city:string|null;district:string|null;village:string|null;postal_code:string|null}>;
};
type MyAttendanceRow = { attendance_date:string; first_in:string|null; last_out:string|null; status:string; late_minutes:number; early_leave_minutes:number; worked_minutes:number; shift_name:string|null; work_location:string|null; calculation_note?:string|null; is_corrected?:boolean };
type MyAttendancePeriod = { id:string; code:string; start_date:string; end_date:string; status:string; company_name:string };
type ChatCoworker = { employee_id:string; employee_no:string; full_name:string; position:string; avatar_url:string|null; unread_count:number };
type ChatMessage = { id:string; sender_id:string; recipient_id:string; body:string; created_at:string; read_at:string|null };
type AttendanceRow = {
  id: string;
  attendance_date: string;
  employee_id: string;
  employee_no: string;
  full_name: string;
  position: string;
  work_location: string;
  shift_code: string;
  shift_name: string;
  first_in: string | null;
  last_out: string | null;
  status: string;
  late_minutes: number;
  early_leave_minutes: number;
  worked_minutes: number;
  payable_day: number;
  calculation_note?: string | null;
  employee_marker?: "KB" | "KR" | null;
};
type AttendanceSummary={total:number;present:number;late:number;duty:number;leave:number;absent:number};
function summarizeAttendanceRows<T extends {attendance_date:string;status:string;late_minutes:number;employee_id?:string}>(rows:T[]):AttendanceSummary{
  const uniqueRows=Array.from(new Map(rows.map(row=>[`${row.employee_id||"self"}|${row.attendance_date}`,row])).values());
  const duty=uniqueRows.filter(row=>row.status==="duty_outside").length;
  // V17.30: klasifikasi "terlambat" HARUS mengikuti status resmi (row.status==="late")
  // yang sudah dihitung mesin absensi dengan mempertimbangkan toleransi keterlambatan
  // per shift (shifts.late_tolerance_minutes) -- BUKAN late_minutes>0 mentah. Sebelumnya
  // baris berstatus "present" tapi punya late_minutes>0 (mis. telat 3-9 menit, masih
  // dalam toleransi shift) ikut dihitung sebagai "Terlambat", membuat Laporan Kehadiran
  // per kategori jauh lebih tinggi dari status resmi karyawan (lihat bugfix log).
  const late=uniqueRows.filter(row=>row.status==="late").length;
  const present=uniqueRows.filter(row=>row.status==="present").length;
  const leave=uniqueRows.filter(row=>["leave","permit","sick","maternity_leave","dispensation","paid_off"].includes(row.status)).length;
  const absent=uniqueRows.filter(row=>row.status==="absent").length;
  return{present,late,duty,leave,absent,total:present+late+duty};
}
type AttendanceCategoryRow={employee_id:string;employee_no:string;full_name:string;position_name:string;count:number;total_minutes:number};
function groupAttendanceByCategory<T extends {attendance_date:string;status:string;late_minutes:number;early_leave_minutes:number;employee_id?:string;employee_no?:string;full_name?:string;position_name?:string}>(rows:T[]):Record<string,AttendanceCategoryRow[]>{
  const uniqueRows=Array.from(new Map(rows.map(row=>[`${row.employee_id||"self"}|${row.attendance_date}`,row])).values());
  const buckets:Record<string,T[]>={present:[],late:[],duty:[],early:[],leave:[],absent:[]};
  for(const row of uniqueRows){
    if(row.status==="duty_outside")buckets.duty.push(row);
    // V17.30: sama seperti summarizeAttendanceRows -- percayakan pada status resmi
    // ("late"), jangan re-derive dari late_minutes>0 mentah (lihat catatan di atas).
    else if(row.status==="late")buckets.late.push(row);
    else if(row.status==="present")buckets.present.push(row);
    if(["leave","permit","sick","maternity_leave","dispensation","paid_off"].includes(row.status))buckets.leave.push(row);
    if(row.status==="absent")buckets.absent.push(row);
    if(Number(row.early_leave_minutes||0)>0)buckets.early.push(row);
  }
  const result:Record<string,AttendanceCategoryRow[]>={};
  for(const key of Object.keys(buckets)){
    const byEmployee=new Map<string,AttendanceCategoryRow>();
    for(const row of buckets[key]){
      const id=row.employee_id||"self";
      const minutes=key==="late"?Number(row.late_minutes||0):key==="early"?Number(row.early_leave_minutes||0):0;
      const existing=byEmployee.get(id);
      if(existing){existing.count+=1;existing.total_minutes+=minutes;}
      else byEmployee.set(id,{employee_id:id,employee_no:row.employee_no||"-",full_name:row.full_name||"-",position_name:row.position_name||"-",count:1,total_minutes:minutes});
    }
    result[key]=Array.from(byEmployee.values()).sort((a,b)=>a.full_name.localeCompare(b.full_name));
  }
  return result;
}
type ShiftRow = {
  id: string;
  code: string;
  name: string;
  start_time: string;
  end_time: string;
  crosses_midnight: boolean;
  late_tolerance_minutes: number;
  break_minutes: number;
  is_active: boolean;
  logical_code?: string | null;
  version_effective_from?: string | null;
  is_off?: boolean;
};
type WeeklyPatternRow = { id:string; code:string; name:string; description:string|null; is_active:boolean };
type WeeklyPatternDayRow = { pattern_id:string; weekday:number; shift_id:string|null; is_off:boolean };
type PatternAssignmentRow = { id:string;employee_id:string;pattern_id:string;calendar_id:string|null;effective_from:string;effective_until:string|null };
type ScheduleOverrideRow = { id:string;employee_id:string;start_date:string;end_date:string;shift_id:string|null;is_off:boolean;reason:string;created_at:string };
type CalendarRow = {
  id: string;
  code: string;
  name: string;
  effective_from: string;
  effective_until: string | null;
  is_active: boolean;
};
type PeriodRow = {
  id: string;
  code: string;
  start_date: string;
  end_date: string;
  status: string;
};
type OperationalDayRow = {
  id: string;
  attendance_period_id: string;
  period_code: string;
  company_code: string;
  company_name: string;
  work_date: string;
  day_type: string;
  is_payable_day: boolean;
  notes: string | null;
};
type OrgRow = {
  id: string;
  code: string;
  name: string;
  is_active?: boolean;
  company_id?: string;
  department_id?: string;
  division_id?: string;
  grade_id?: string | null;
  parent_name?: string;
};
type RegionOption = {
  code: string;
  name: string;
  province_code?: string;
  city_code?: string;
  district_code?: string;
  postal_code?: string | null;
};
type EmployeeAddress = {
  address_type: "ktp" | "domicile";
  street_address: string;
  province_code: string;
  city_code: string;
  district_code: string;
  village_code: string;
  postal_code: string;
  same_as_ktp: boolean;
};

function employeeInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

function ageInYears(birthDate?: string | null) {
  if (!birthDate) return null;
  const birth = new Date(`${birthDate}T00:00:00`);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const beforeBirthday =
    today.getMonth() < birth.getMonth() ||
    (today.getMonth() === birth.getMonth() &&
      today.getDate() < birth.getDate());
  if (beforeBirthday) age -= 1;
  return age >= 0 ? age : null;
}

function whatsappUrl(phone?: string | null) {
  if (!phone) return "";
  const digits = phone.replace(/\D/g, "");
  if (!digits) return "";
  const normalized = digits.startsWith("0")
    ? `62${digits.slice(1)}`
    : digits.startsWith("62")
      ? digits
      : `62${digits}`;
  return `https://wa.me/${normalized}`;
}
function localDateKey(date:Date){return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`}
function cutoffMonthFromDate(value:string|null|undefined){if(!value)return"";const date=new Date(`${value}T00:00:00`);if(date.getDate()>=26)date.setMonth(date.getMonth()+1);return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}`}
function cutoffRangeFromMonth(value:string){const match=value.match(/^(\d{4})-(\d{2})$/);if(!match)return null;const year=Number(match[1]),month=Number(match[2])-1;return{start:localDateKey(new Date(year,month-1,26)),end:localDateKey(new Date(year,month,25))}}
async function loadLegacyExcelParser(){
  const w=window as typeof window&{XLSX?:{read:(data:ArrayBuffer,options:Record<string,unknown>)=>{SheetNames:string[];Sheets:Record<string,unknown>};utils:{sheet_to_json:(sheet:unknown,options:Record<string,unknown>)=>unknown[][]}}};
  if(w.XLSX)return w.XLSX;
  await new Promise<void>((resolve,reject)=>{const old=document.querySelector<HTMLScriptElement>('script[data-armada-xls]');if(old){old.addEventListener("load",()=>resolve(),{once:true});old.addEventListener("error",()=>reject(new Error("Parser XLS gagal dimuat")),{once:true});return}const script=document.createElement("script");script.src="https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js";script.dataset.armadaXls="true";script.onload=()=>resolve();script.onerror=()=>reject(new Error("Parser XLS tidak dapat diunduh. Pastikan perangkat terhubung internet saat impor pertama."));document.head.appendChild(script)});
  if(!w.XLSX)throw new Error("Parser XLS tidak tersedia");return w.XLSX;
}

function EmployeeAvatar({
  employee,
  large = false,
}: {
  employee: EmployeeRow;
  large?: boolean;
}) {
  const [photoUrl, setPhotoUrl] = useState("");
  useEffect(() => {
    if (!employee.profile_photo_path) {
      setPhotoUrl("");
      return;
    }
    supabase.storage
      .from("employee-photos")
      .createSignedUrl(employee.profile_photo_path, 3600)
      .then(({ data }) => setPhotoUrl(data?.signedUrl ?? ""));
  }, [employee.profile_photo_path]);
  return (
    <span
      className={`employee-avatar ${large ? "large" : ""}`}
      aria-label={`Foto ${employee.full_name}`}
    >
      {photoUrl ? (
        <img src={photoUrl} alt="" />
      ) : (
        employeeInitials(employee.full_name)
      )}
    </span>
  );
}

function OrganizationMaster({ reportingLines, onSetManager }: { reportingLines: ReportingLineRow[]; onSetManager: (employeeId: string, managerId: string) => Promise<string | null> }) {
  const [companies, setCompanies] = useState<OrgRow[]>([]);
  const [departments, setDepartments] = useState<OrgRow[]>([]);
  const [divisions, setDivisions] = useState<OrgRow[]>([]);
  const [positions, setOrgPositions] = useState<OrgRow[]>([]);
  const [grades, setGrades] = useState<OrgRow[]>([]);
  const [kind, setKind] = useState<"department" | "division" | "position">(
    "department",
  );
  const [form, setForm] = useState({
    code: "",
    name: "",
    parent_id: "",
    grade_id: "",
  });
  const [feedback, setFeedback] = useState("");
  const [saving, setSaving] = useState(false);
  const [editingManagers, setEditingManagers] = useState(false);
  const [managerDraft, setManagerDraft] = useState<Record<string, string>>({});
  const [managerSaving, setManagerSaving] = useState(false);
  async function load() {
    const [c, d, v, p, g] = await Promise.all([
      supabase.from("companies").select("id,code,name,is_active").order("code"),
      supabase
        .from("departments")
        .select("id,company_id,code,name,is_active")
        .order("code"),
      supabase
        .from("divisions")
        .select("id,department_id,code,name,is_active")
        .order("code"),
      supabase
        .from("positions")
        .select("id,division_id,grade_id,code,name,is_active")
        .order("code"),
      supabase.from("grades").select("id,code,name").order("rank"),
    ]);
    setCompanies((c.data as OrgRow[] | null) ?? []);
    setDepartments((d.data as OrgRow[] | null) ?? []);
    setDivisions((v.data as OrgRow[] | null) ?? []);
    setOrgPositions((p.data as OrgRow[] | null) ?? []);
    setGrades((g.data as OrgRow[] | null) ?? []);
  }
  useEffect(() => {
    void load();
  }, []);
  useEffect(() => {
    if (!editingManagers) setManagerDraft(Object.fromEntries(reportingLines.map((row) => [row.employee_id, row.manager_id || ""])));
  }, [reportingLines, editingManagers]);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFeedback("");
    const values = {
      code: form.code.trim().toUpperCase(),
      name: form.name.trim(),
      is_active: true,
    };
    let result;
    if (kind === "department")
      result = await supabase
        .from("departments")
        .insert({ ...values, company_id: form.parent_id });
    else if (kind === "division")
      result = await supabase
        .from("divisions")
        .insert({ ...values, department_id: form.parent_id });
    else
      result = await supabase.from("positions").insert({
        ...values,
        division_id: form.parent_id,
        grade_id: form.grade_id || null,
      });
    setFeedback(
      result.error
        ? result.error.code === "23505"
          ? "Kode tersebut sudah digunakan."
          : result.error.message
        : "Data master berhasil ditambahkan.",
    );
    if (!result.error) {
      setForm({ code: "", name: "", parent_id: "", grade_id: "" });
      await load();
    }
    setSaving(false);
  }
  const parentOptions =
    kind === "department"
      ? companies
      : kind === "division"
        ? departments
        : divisions;
  const changedManagers = reportingLines.filter((row) => (managerDraft[row.employee_id] ?? row.manager_id ?? "") !== (row.manager_id ?? ""));
  async function saveManagerStructure() {
    if (!changedManagers.length) { setEditingManagers(false); return; }
    if (!window.confirm(`Simpan ${changedManagers.length} perubahan struktur atasan? Perubahan ini memengaruhi penugasan dan alur persetujuan.`)) return;
    setManagerSaving(true);
    const failures: string[] = [];
    for (const row of changedManagers) {
      const errorMessage = await onSetManager(row.employee_id, managerDraft[row.employee_id] || "");
      if (errorMessage) failures.push(`${row.full_name}: ${errorMessage}`);
    }
    setManagerSaving(false);
    if (failures.length) {
      setFeedback(`${failures.length} dari ${changedManagers.length} perubahan gagal tersimpan — ${failures.join("; ")}`);
      return;
    }
    setEditingManagers(false); setFeedback("Struktur atasan berhasil disimpan.");
  }
  const renderOrgNode = (row: ReportingLineRow, path: string[] = []): ReactNode => {
    if (path.includes(row.employee_id) || path.length > 12) return null;
    const children = reportingLines.filter((child) => child.manager_id === row.employee_id);
    return <li key={row.employee_id}><div className="org-person"><b>{row.full_name}</b><span>{row.position}</span><small>{row.employee_no}  {row.department}</small></div>{children.length > 0 && <ul>{children.map((child) => renderOrgNode(child,[...path,row.employee_id]))}</ul>}</li>;
  };
  return (
    <section className="organization-page">
      <div className="employee-titlebar profile-titlebar">
        <span className="organization-brand"><img src="/armada-logo.png" alt="Armada" /></span>
        <div>
          <p className="eyebrow">MASTER DATA  ORGANISASI</p>
          <h1>Struktur Perusahaan</h1>
          <p>
            Kelola pilihan dinamis yang digunakan pada profil karyawan dan modul
            lainnya.
          </p>
        </div>
      </div>
      <div className="org-summary">
        <article>
          <span>Perusahaan</span>
          <strong>{companies.length}</strong>
        </article>
        <article>
          <span>Departemen</span>
          <strong>{departments.length}</strong>
        </article>
        <article>
          <span>Divisi / Bagian</span>
          <strong>{divisions.length}</strong>
        </article>
        <article>
          <span>Jabatan</span>
          <strong>{positions.length}</strong>
        </article>
      </div>
      <section className="reporting-structure">
        <div className="reporting-head"><div><p className="eyebrow">BAGAN ORGANISASI</p><h2>Direktur dan Garis Pelaporan</h2><span>Struktur terkunci untuk mencegah perubahan tidak sengaja.</span></div><div>{editingManagers ? <><button className="reject-button" onClick={() => { setEditingManagers(false); setManagerDraft(Object.fromEntries(reportingLines.map((row) => [row.employee_id,row.manager_id || ""]))); }}>Batal</button><button className="approve-button" disabled={managerSaving} onClick={() => void saveManagerStructure()}>{managerSaving ? "Menyimpan" : `Simpan Perubahan${changedManagers.length ? ` (${changedManagers.length})` : ""}`}</button></> : <button className="outline-action" onClick={() => setEditingManagers(true)}>Edit Struktur</button>}</div></div>
        <div className="org-chart-scroll"><div className="org-chart"><div className="director-node"><span>PIMPINAN TERTINGGI</span><b>DIREKTUR</b><small>Armada Group</small></div><ul className="org-root-list">{reportingLines.filter((row) => !row.manager_id).map((row) => renderOrgNode(row))}</ul></div></div>
        <div className={`manager-editor ${editingManagers ? "editing" : "locked"}`}><div className="account-head"><b>Atasan Langsung</b><span>{editingManagers ? "Pilih atasan, kemudian simpan seluruh perubahan" : "Terkunci  klik Edit Struktur untuk mengubah"}</span></div>{reportingLines.map((row) => <article key={row.employee_id}><div><b>{row.employee_no}  {row.full_name}</b><small>{row.position}  {row.department}</small></div><select disabled={!editingManagers || managerSaving} value={managerDraft[row.employee_id] ?? row.manager_id ?? ""} onChange={(event) => setManagerDraft((current) => ({...current,[row.employee_id]:event.target.value}))}><option value="">Direktur / pimpinan tertinggi</option>{reportingLines.filter((manager) => manager.employee_id !== row.employee_id).map((manager) => <option key={manager.employee_id} value={manager.employee_id}>{manager.employee_no}  {manager.full_name}</option>)}</select></article>)}</div>
      </section>
      <div className="org-layout">
        <section className="org-tree">
          <div className="settings-head">
            <div>
              <h2>Struktur Aktif</h2>
              <p>Perusahaan   Departemen   Divisi   Jabatan</p>
            </div>
          </div>
          {companies.map((company) => (
            <div className="org-company" key={company.id}>
              <b>{company.name}</b>
              {departments
                .filter((d) => d.company_id === company.id)
                .map((dept) => (
                  <div className="org-dept" key={dept.id}>
                    <strong>
                      {dept.code}  {dept.name}
                    </strong>
                    {divisions
                      .filter((v) => v.department_id === dept.id)
                      .map((division) => (
                        <div className="org-division" key={division.id}>
                          <span>{division.name}</span>
                          <small>
                            {positions
                              .filter((p) => p.division_id === division.id)
                              .map((p) => p.name)
                              .join("  ") || "Belum ada jabatan"}
                          </small>
                        </div>
                      ))}
                  </div>
                ))}
            </div>
          ))}
        </section>
        <form className="org-form" onSubmit={save}>
          <p className="eyebrow">TAMBAH MASTER</p>
          <h2>Data Organisasi Baru</h2>
          <div className="segmented org-kind">
            <button
              type="button"
              className={kind === "department" ? "active" : ""}
              onClick={() => {
                setKind("department");
                setForm({ ...form, parent_id: "" });
              }}
            >
              Departemen
            </button>
            <button
              type="button"
              className={kind === "division" ? "active" : ""}
              onClick={() => {
                setKind("division");
                setForm({ ...form, parent_id: "" });
              }}
            >
              Divisi
            </button>
            <button
              type="button"
              className={kind === "position" ? "active" : ""}
              onClick={() => {
                setKind("position");
                setForm({ ...form, parent_id: "" });
              }}
            >
              Jabatan
            </button>
          </div>
          <label>
            Induk
            <select
              required
              value={form.parent_id}
              onChange={(e) => setForm({ ...form, parent_id: e.target.value })}
            >
              <option value="">
                Pilih{" "}
                {kind === "department"
                  ? "perusahaan"
                  : kind === "division"
                    ? "departemen"
                    : "divisi"}
              </option>
              {parentOptions.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.code}  {row.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Kode
            <input
              required
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
              placeholder={kind === "position" ? "SPV-HCGA" : "HCGA"}
            />
          </label>
          <label>
            Nama
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Nama resmi"
            />
          </label>
          {kind === "position" && (
            <label>
              Grade
              <select
                value={form.grade_id}
                onChange={(e) => setForm({ ...form, grade_id: e.target.value })}
              >
                <option value="">Tanpa grade</option>
                {grades.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.code}  {row.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {feedback && <div className="request-feedback">{feedback}</div>}
          <button className="login-button" disabled={saving}>
            {saving ? "Menyimpan" : "+ Tambah ke Database"}
          </button>
        </form>
      </div>
    </section>
  );
}

function StructuredAddressEditor({
  employeeId,
  registerPayload,
  hideSaveButton = false,
  highlightRequired = false,
  onProgress,
}: {
  employeeId: string;
  registerPayload?: (
    getPayload: () => {
      ktp: EmployeeAddress;
      domicile: EmployeeAddress;
      valid: boolean;
    },
  ) => void;
  hideSaveButton?: boolean;
  highlightRequired?: boolean;
  onProgress?: (value: number) => void;
}) {
  const blank = (type: "ktp" | "domicile"): EmployeeAddress => ({
    address_type: type,
    street_address: "",
    province_code: "",
    city_code: "",
    district_code: "",
    village_code: "",
    postal_code: "",
    same_as_ktp: false,
  });
  const [provinces, setProvinces] = useState<RegionOption[]>([]),
    [cities, setCities] = useState<RegionOption[]>([]),
    [districts, setDistricts] = useState<RegionOption[]>([]),
    [villages, setVillages] = useState<RegionOption[]>([]);
  const [ktp, setKtp] = useState<EmployeeAddress>(blank("ktp")),
    [domicile, setDomicile] = useState<EmployeeAddress>(blank("domicile"));
  const [message, setMessage] = useState("");
  const [savingAddress, setSavingAddress] = useState(false);
  const regionRequests = useRef(new Set<string>());
  const addressRequiredFields: Array<keyof EmployeeAddress> = [
    "street_address",
    "province_code",
    "city_code",
    "district_code",
    "village_code",
    "postal_code",
  ];
  async function loadRegionLevel(
    level: "cities" | "districts" | "villages",
    parentCode: string,
  ) {
    if (!parentCode) return;
    const requestKey = `${level}:${parentCode}`;
    if (regionRequests.current.has(requestKey)) return;
    regionRequests.current.add(requestKey);
    setMessage("Memuat data wilayah");
    try {
      if (level === "cities") {
        const { data, error } = await supabase.from("indonesia_cities").select("code,name,province_code").eq("province_code", parentCode).order("name");
        if (error) throw error;
        const rows = (data as RegionOption[] | null) ?? [];
        setCities((current) => [...current.filter((x) => x.province_code !== parentCode), ...rows]);
      } else if (level === "districts") {
        const { data, error } = await supabase.from("indonesia_districts").select("code,name,city_code").eq("city_code", parentCode).order("name");
        if (error) throw error;
        const rows = (data as RegionOption[] | null) ?? [];
        setDistricts((current) => [...current.filter((x) => x.city_code !== parentCode), ...rows]);
      } else {
        const { data, error } = await supabase.from("indonesia_villages").select("code,name,district_code,postal_code").eq("district_code", parentCode).order("name");
        if (error) throw error;
        const rows = (data as RegionOption[] | null) ?? [];
        setVillages((current) => [...current.filter((x) => x.district_code !== parentCode), ...rows]);
      }
      setMessage("");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? `Data wilayah gagal dimuat: ${error.message}`
          : "Data wilayah gagal dimuat. Silakan coba kembali.",
      );
    } finally {
      regionRequests.current.delete(requestKey);
    }
  }
  useEffect(() => {
    Promise.all([
      supabase.from("indonesia_provinces").select("code,name").order("name"),
      supabase
        .from("employee_addresses")
        .select(
          "address_type,street_address,province_code,city_code,district_code,village_code,postal_code,same_as_ktp",
        )
        .eq("employee_id", employeeId),
    ]).then(([p, a]) => {
      if (p.error || a.error) {
        setMessage(
          p.error
            ? `Provinsi gagal dimuat: ${p.error.message}`
            : `Alamat gagal dimuat: ${a.error?.message}`,
        );
        return;
      }
      setProvinces((p.data as RegionOption[] | null) ?? []);
      const rows = (a.data as EmployeeAddress[] | null) ?? [];
      setKtp(rows.find((x) => x.address_type === "ktp") ?? blank("ktp"));
      setDomicile(
        rows.find((x) => x.address_type === "domicile") ?? blank("domicile"),
      );
    });
  }, [employeeId]);
  useEffect(() => {
    [ktp, domicile].forEach((address) => {
      if (address.province_code && !cities.some((row) => row.province_code === address.province_code))
        void loadRegionLevel("cities", address.province_code);
    });
  }, [ktp.province_code, domicile.province_code]);
  useEffect(() => {
    [ktp, domicile].forEach((address) => {
      if (address.city_code && !districts.some((row) => row.city_code === address.city_code))
        void loadRegionLevel("districts", address.city_code);
    });
  }, [ktp.city_code, domicile.city_code]);
  useEffect(() => {
    [ktp, domicile].forEach((address) => {
      if (address.district_code && !villages.some((row) => row.district_code === address.district_code))
        void loadRegionLevel("villages", address.district_code);
    });
  }, [ktp.district_code, domicile.district_code]);
  const change = (type: "ktp" | "domicile", patch: Partial<EmployeeAddress>) =>
    (type === "ktp" ? setKtp : setDomicile)((current) => ({
      ...current,
      ...patch,
    }));
  const fields = (
    title: string,
    row: EmployeeAddress,
    type: "ktp" | "domicile",
  ) => {
    const locked = type === "domicile" && domicile.same_as_ktp,
      source = locked ? ktp : row;
    return (
      <div className="address-block">
        <h3>{title}</h3>
        <div className="form-grid">
          <label className="full-field">
            Nama jalan / nomor / RT / RW
            <textarea
              rows={2}
              disabled={locked}
              value={source.street_address}
              onChange={(e) => change(type, { street_address: e.target.value })}
            />
          </label>
          <label>
            Provinsi
            <select
              disabled={locked}
              value={source.province_code}
              onChange={(e) => {
                change(type, {
                  province_code: e.target.value,
                  city_code: "",
                  district_code: "",
                  village_code: "",
                  postal_code: "",
                });
                void loadRegionLevel("cities", e.target.value);
              }}
            >
              <option value="">Pilih provinsi</option>
              {provinces.map((x) => (
                <option key={x.code} value={x.code}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Kota / Kabupaten
            <select
              disabled={locked || !source.province_code}
              value={source.city_code}
              onChange={(e) => {
                change(type, {
                  city_code: e.target.value,
                  district_code: "",
                  village_code: "",
                  postal_code: "",
                });
                void loadRegionLevel("districts", e.target.value);
              }}
            >
              <option value="">Pilih kota / kabupaten</option>
              {cities
                .filter((x) => x.province_code === source.province_code)
                .map((x) => (
                  <option key={x.code} value={x.code}>
                    {x.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Kecamatan
            <select
              disabled={locked || !source.city_code}
              value={source.district_code}
              onChange={(e) => {
                change(type, {
                  district_code: e.target.value,
                  village_code: "",
                  postal_code: "",
                });
                void loadRegionLevel("villages", e.target.value);
              }}
            >
              <option value="">Pilih kecamatan</option>
              {districts
                .filter((x) => x.city_code === source.city_code)
                .map((x) => (
                  <option key={x.code} value={x.code}>
                    {x.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Kelurahan / Desa
            <select
              disabled={locked || !source.district_code}
              value={source.village_code}
              onChange={async (e) => {
                const villageCode = e.target.value;
                const village = villages.find((x) => x.code === villageCode);
                change(type, {
                  village_code: villageCode,
                  postal_code: village?.postal_code || "",
                });
                if (!villageCode) return;
                const lookup = await supabase
                  .from("indonesia_villages")
                  .select("postal_code")
                  .eq("code", villageCode)
                  .single();
                const postalCode = lookup.data?.postal_code ?? "";
                change(type, { village_code: villageCode, postal_code: postalCode });
                if (lookup.error || !postalCode) {
                  setMessage(
                    lookup.error
                      ? `Kode pos gagal dimuat: ${lookup.error.message}`
                      : "Kode pos wilayah ini belum tersedia di database.",
                  );
                } else {
                  setMessage("");
                }
              }}
            >
              <option value="">Pilih kelurahan / desa</option>
              {villages
                .filter((x) => x.district_code === source.district_code)
                .map((x) => (
                  <option key={x.code} value={x.code}>
                    {x.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Kode pos
            <input
              readOnly
              value={source.postal_code}
              placeholder="Terisi otomatis"
            />
          </label>
        </div>
      </div>
    );
  };
  function getAddressPayload() {
    const domicileIsBlank = addressRequiredFields.every(
      (field) => !String(domicile[field] ?? "").trim(),
    );
    const residence = domicile.same_as_ktp || domicileIsBlank
      ? { ...ktp, address_type: "domicile" as const, same_as_ktp: true }
      : { ...domicile, same_as_ktp: false };
    const valid = !(
      addressRequiredFields.some((field) => !String(ktp[field] ?? "").trim()) ||
      addressRequiredFields.some((field) => !String(residence[field] ?? "").trim())
    );
    return {
      ktp: { ...ktp, same_as_ktp: false },
      domicile: residence,
      valid,
    };
  }
  async function saveAddress(): Promise<boolean> {
    const addressPayload = getAddressPayload();
    if (!addressPayload.valid) {
      setMessage(
        "Lengkapi alamat KTP dan domisili sampai kelurahan/desa serta kode pos.",
      );
      return false;
    }
    setSavingAddress(true);
    setMessage("Menyimpan alamat");
    const { data: savedData, error } = await supabase.rpc(
      "save_employee_addresses",
      {
        p_employee_id: employeeId,
        p_ktp: addressPayload.ktp,
        p_domicile: addressPayload.domicile,
      },
    );
    if (error) {
      setMessage(`Alamat belum dapat disimpan: ${error.message}`);
      setSavingAddress(false);
      return false;
    }
    const savedRows = (savedData as EmployeeAddress[] | null) ?? [];
    const savedKtp = savedRows.find((row) => row.address_type === "ktp");
    const savedDomicile = savedRows.find(
      (row) => row.address_type === "domicile",
    );
    const matches = (saved: EmployeeAddress, expected: EmployeeAddress) =>
      addressRequiredFields.every(
        (field) => String(saved[field] ?? "") === String(expected[field] ?? ""),
      ) && saved.same_as_ktp === expected.same_as_ktp;
    if (
      !savedKtp ||
      !savedDomicile ||
      !matches(savedKtp, addressPayload.ktp) ||
      !matches(savedDomicile, addressPayload.domicile)
    ) {
      setMessage(
        "Alamat dikirim, tetapi database tidak mengembalikan hasil verifikasi yang sesuai.",
      );
      setSavingAddress(false);
      return false;
    }
    setKtp(savedKtp);
    setDomicile(savedDomicile);
    setMessage("Alamat KTP dan domisili berhasil disimpan dan diverifikasi.");
    setSavingAddress(false);
    return true;
  }
  useEffect(() => {
    registerPayload?.(getAddressPayload);
  }, [registerPayload, ktp, domicile]);
  useEffect(() => {
    const payload = getAddressPayload();
    const filled = [payload.ktp, payload.domicile].reduce(
      (total, address) => total + addressRequiredFields.filter((field) => String(address[field] ?? "").trim()).length,
      0,
    );
    onProgress?.(Math.round((filled / (addressRequiredFields.length * 2)) * 100));
  }, [ktp, domicile, onProgress]);
  return (
    <div className={`structured-address ${highlightRequired ? "highlight-required" : ""}`}>
      {fields("Alamat KTP", ktp, "ktp")}
      <label className="same-address-check">
        <input
          type="checkbox"
          checked={domicile.same_as_ktp}
          onChange={(e) =>
            setDomicile((current) => ({
              ...current,
              same_as_ktp: e.target.checked,
            }))
          }
        />{" "}
        Alamat domisili sama dengan alamat KTP
      </label>
      {fields("Alamat Domisili", domicile, "domicile")}
      {!hideSaveButton && <button
        type="button"
        className="outline-action"
        onClick={() => void saveAddress()}
        disabled={savingAddress}
      >
        {savingAddress ? "Menyimpan" : "Simpan Alamat"}
      </button>}
      {message && <small className="address-message">{message}</small>}
    </div>
  );
}

function EmployeeProfileEditor({
  employee,
  positions,
  locations,
  employmentTypes,
  onBack,
  onSaved,
}: {
  employee: EmployeeRow;
  positions: ReferenceOption[];
  locations: ReferenceOption[];
  employmentTypes: ReferenceOption[];
  onBack: () => void;
  onSaved: (employee: EmployeeRow) => void;
}) {
  const [data, setData] = useState<EmployeeRow>({ ...employee });
  const [companies, setCompanies] = useState<ReferenceOption[]>([]);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [message, setMessage] = useState("");
  const [compensations, setCompensations] = useState<CompensationRow[]>([]);
  const [compensationDraft, setCompensationDraft] = useState({base_salary:"",attendance_allowance:"",fixed_allowance:"",meal_allowance:"",variable_allowance:"",recurring_deduction:"",bpjs_health_base:"",bpjs_employment_base:"",monthly_deposit:"",meal_daily:"",effective_from:new Date().toISOString().slice(0,10),note:""});
  const [savingCompensation, setSavingCompensation] = useState(false);
  const [compensationUnlocked,setCompensationUnlocked]=useState(false);
  const [compensationPin,setCompensationPin]=useState("");
  const [compensationPinModal,setCompensationPinModal]=useState(false);
  const [compensationPinMessage,setCompensationPinMessage]=useState("");
  const compensationEmployeeRef = useRef(employee.id);
  const addressPayloadRef = useRef<null | (() => {
    ktp: EmployeeAddress;
    domicile: EmployeeAddress;
    valid: boolean;
  })>(null);
  const field = (key: keyof EmployeeRow, value: string | null) =>
    setData((current) => ({ ...current, [key]: value }));
  const numericField = (key: keyof EmployeeRow, value: string) =>
    field(key, value.replace(/\D/g, ""));
  useEffect(() => {
    supabase
      .from("companies")
      .select("id,name,code")
      .eq("is_active", true)
      .order("code")
      .then(({ data: rows }) =>
        setCompanies((rows as ReferenceOption[] | null) ?? []),
      );
  }, []);
  async function loadCompensations() {
    const expectedEmployeeId=employee.id;
    const {data:rows,error} = await supabase.from("employee_compensations").select("id,employee_id,base_gross,base_salary,attendance_allowance,fixed_allowance,meal_allowance,variable_allowance,recurring_deduction,bpjs_health_base,bpjs_employment_base,monthly_deposit,meal_daily,effective_from,effective_to,note").eq("employee_id",employee.id).order("effective_from",{ascending:false});
    if(compensationEmployeeRef.current!==expectedEmployeeId)return;
    if (error) { setMessage(`Kompensasi belum dapat dibuka: ${error.message}`); return; }
    const list=(rows as CompensationRow[]|null)??[]; setCompensations(list);
    const latest=list[0]; if(latest) setCompensationDraft({base_salary:String(latest.base_salary||0),attendance_allowance:String(latest.attendance_allowance||0),fixed_allowance:String(latest.fixed_allowance||0),meal_allowance:String(latest.meal_allowance||0),variable_allowance:String(latest.variable_allowance||0),recurring_deduction:String(latest.recurring_deduction||0),bpjs_health_base:String(latest.bpjs_health_base||0),bpjs_employment_base:String(latest.bpjs_employment_base||0),monthly_deposit:String(latest.monthly_deposit||0),meal_daily:String(latest.meal_daily||0),effective_from:latest.effective_from,note:latest.note||""});
  }
  useEffect(() => { compensationEmployeeRef.current=employee.id; setData({...employee}); setCompensations([]); setCompensationUnlocked(false); setCompensationPin(""); void loadCompensations(); }, [employee.id]);
  const separatedNumber=(value:string|number)=>String(value??"").replace(/\D/g,"").replace(/\B(?=(\d{3})+(?!\d))/g,".");
  async function unlockCompensation() {
    setCompensationPinMessage("");
    if(!/^\d{6}$/.test(compensationPin)){setCompensationPinMessage("PIN harus tepat 6 angka.");return;}
    const {data:ok,error}=await supabase.rpc("verify_payroll_pin",{p_pin:compensationPin});
    if(error||ok!==true){setCompensationPinMessage(error?.message||"PIN payroll salah.");return;}
    setCompensationUnlocked(true);setCompensationPinModal(false);
  }
  async function saveCompensation() {
    if (!compensationDraft.effective_from || Number(compensationDraft.base_salary)<=0) { setMessage("Gaji pokok dan tanggal efektif wajib diisi."); return; }
    setSavingCompensation(true);
    const {error}=await supabase.rpc("save_employee_compensation_with_pin",{p_employee_id:employee.id,p_payload:Object.fromEntries(Object.entries(compensationDraft).map(([key,value])=>[key,["effective_from","note"].includes(key)?value:Number(value||0)])),p_pin:compensationPin});
    setMessage(error?`Kompensasi belum tersimpan: ${error.message}`:"Master kompensasi berhasil disimpan dan riwayat tanggal efektif diperbarui.");
    if(!error){await loadCompensations();setCompensationUnlocked(false);setCompensationPin("");} setSavingCompensation(false);
  }
  async function uploadProfilePhoto(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 3 * 1024 * 1024) {
      setMessage("Gunakan file gambar dengan ukuran maksimal 3 MB.");
      return;
    }
    setUploadingPhoto(true);
    const extension = file.name.split(".").pop()?.toLowerCase() || "jpg";
    const path = `${data.id}/profile-${Date.now()}.${extension}`;
    const upload = await supabase.storage
      .from("employee-photos")
      .upload(path, file, { upsert: true, contentType: file.type });
    if (upload.error) {
      setMessage("Foto belum berhasil diunggah.");
      setUploadingPhoto(false);
      return;
    }
    const update = await supabase
      .from("employees")
      .update({ profile_photo_path: path })
      .eq("id", data.id);
    if (update.error)
      setMessage("Foto terunggah tetapi belum dapat dipasang ke profil.");
    else {
      const updated = { ...data, profile_photo_path: path };
      setData(updated);
      onSaved(updated);
      setMessage("Foto profil berhasil diperbarui.");
    }
    setUploadingPhoto(false);
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    const payload = {
      full_name: data.full_name.toUpperCase(),
      company_id: data.company_id,
      position_id: data.position_id,
      work_location_id: data.work_location_id || null,
      employment_type_id: data.employment_type_id || null,
      ptkp_code: data.ptkp_code,
      join_date: data.join_date || null,
      work_email: data.work_email || null,
      status: data.status,
      inactive_date:
        data.status === "inactive"
          ? data.inactive_date || new Date().toISOString().slice(0, 10)
          : null,
      personal_email: data.personal_email || null,
      mobile_phone: data.mobile_phone || null,
      birth_place: data.birth_place || null,
      birth_date: data.birth_date || null,
      gender: data.gender || null,
      marital_status: data.marital_status || null,
      id_number: data.id_number || null,
      npwp_number: data.npwp_number || null,
      bpjs_health: data.bpjs_health || null,
      bpjs_employment: data.bpjs_employment || null,
      bank_name: data.bank_name || null,
      bank_account_no: data.bank_account_no || null,
      bank_account_name: data.bank_account_name || null,
      address: data.address || null,
      emergency_contact_name: data.emergency_contact_name || null,
      emergency_contact_phone: data.emergency_contact_phone || null,
      contract_start: data.contract_start || null,
      contract_end: data.contract_end || null,
    };
    const addressPayload = addressPayloadRef.current?.();
    const isDeactivation = data.status === "inactive";
    if (!isDeactivation && !addressPayload?.valid) {
      setMessage(
        "Belum disimpan: lengkapi alamat KTP sampai kode pos. Domisili kosong akan otomatis disamakan dengan KTP.",
      );
      setSaving(false);
      return;
    }
    const { data: savedData, error } = isDeactivation
      ? await supabase.rpc("save_employee_full_profile", { p_employee_id:data.id, p_payload:payload })
      : await supabase.rpc("save_employee_profile_bundle", {
          p_employee_id: data.id,
          p_payload: payload,
          p_ktp: addressPayload!.ktp,
          p_domicile: addressPayload!.domicile,
        });
    if (error) {
      setMessage(`${isDeactivation?"Status nonaktif":"Profil lengkap"} belum dapat disimpan: ${error.message}`);
      setSaving(false);
      return;
    }
    if (!savedData) {
      setMessage(
        "Perubahan dikirim, tetapi database tidak mengembalikan profil hasil penyimpanan.",
      );
      setSaving(false);
      return;
    }
    const bundle = savedData as {
      profile?: EmployeeRow;
      addresses?: EmployeeAddress[];
    };
    const saved = isDeactivation ? savedData as EmployeeRow : bundle.profile;
    if (!saved || (!isDeactivation && (!Array.isArray(bundle.addresses) || bundle.addresses.length !== 2))) {
      setMessage(isDeactivation?"Database tidak mengembalikan hasil penonaktifan karyawan.":"Database tidak mengembalikan paket profil dan dua alamat yang lengkap.");
      setSaving(false);
      return;
    }
    const isPersisted = Object.entries(payload).every(
      ([key, value]) =>
        String(saved[key as keyof EmployeeRow] ?? "") === String(value ?? ""),
    );
    if (!isPersisted) {
      setMessage(
        "Database belum mengembalikan seluruh perubahan. Data tidak ditandai berhasil; silakan periksa hak akses atau migrasi profil.",
      );
      setSaving(false);
      return;
    }
    setData(saved);
    onSaved(saved);
    setMessage(isDeactivation?"Karyawan berhasil dinonaktifkan. Kelengkapan biodata dilewati khusus proses terminasi.":"Profil dan dua alamat berhasil disimpan dalam satu transaksi dan diverifikasi.");
    setSaving(false);
  }
  return (
    <section className="profile-editor-page">
      <div className="employee-titlebar">
        <div>
          <p className="eyebrow">MASTER KARYAWAN  {data.employee_no}</p>
          <h1>{data.full_name}</h1>
          <p>
            {ageInYears(data.birth_date) === null
              ? "Usia belum diisi"
              : `${ageInYears(data.birth_date)} tahun`}{" "}
             {data.position}
          </p>
          <label className="photo-upload-button">
            {uploadingPhoto ? "Mengunggah" : "Ubah foto"}
            <input
              type="file"
              accept="image/*"
              disabled={uploadingPhoto}
              onChange={(event) =>
                void uploadProfilePhoto(event.target.files?.[0])
              }
            />
          </label>
        </div>
        <button className="outline-action" onClick={onBack}>
            Kembali
        </button>
      </div>
      <form className="profile-editor" onSubmit={save}>
        <section>
          <h2>Identitas Pribadi</h2>
          <div className="form-grid">
            <label>
              Employee ID / Nomor Karyawan
              <input value={data.employee_no} readOnly aria-readonly="true" />
              <small>Dibuat saat pendaftaran dan tidak dapat diubah.</small>
            </label>
            <label>
              Nama lengkap
              <input
                required
                value={data.full_name}
                onChange={(e) => field("full_name", e.target.value)}
              />
            </label>
            <label>
              NIK KTP
              <input
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={16}
                value={data.id_number || ""}
                onChange={(e) => numericField("id_number", e.target.value)}
              />
            </label>
            <label>
              Tempat lahir
              <input
                value={data.birth_place || ""}
                onChange={(e) => field("birth_place", e.target.value)}
              />
            </label>
            <label>
              Tanggal lahir
              <input
                type="date"
                value={data.birth_date || ""}
                onChange={(e) => field("birth_date", e.target.value || null)}
              />
            </label>
            <label>
              Jenis kelamin
              <select
                value={data.gender || ""}
                onChange={(e) => field("gender", e.target.value || null)}
              >
                <option value="">Pilih</option>
                <option value="male">Laki-laki</option>
                <option value="female">Perempuan</option>
              </select>
            </label>
            <label>
              Status perkawinan
              <select
                value={data.marital_status || ""}
                onChange={(e) =>
                  field("marital_status", e.target.value || null)
                }
              >
                <option value="">Pilih</option>
                <option value="single">Belum menikah</option>
                <option value="married">Menikah</option>
                <option value="divorced">Cerai</option>
              </select>
            </label>
          </div>
          <StructuredAddressEditor
            employeeId={data.id}
            registerPayload={(getPayload) => {
              addressPayloadRef.current = getPayload;
            }}
          />
        </section>
        <section>
          <h2>Pekerjaan & Kontrak</h2>
          <div className="form-grid">
            <label>
              Perusahaan / entitas pajak
              <select
                required
                value={data.company_id}
                onChange={(e) => field("company_id", e.target.value)}
              >
                {companies.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.code}  {x.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Jabatan
              <select
                value={data.position_id}
                onChange={(e) => field("position_id", e.target.value)}
              >
                {positions.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.code}  {x.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Lokasi kerja
              <select
                value={data.work_location_id || ""}
                onChange={(e) => field("work_location_id", e.target.value)}
              >
                {locations.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Hubungan kerja
              <select
                value={data.employment_type_id || ""}
                onChange={(e) => field("employment_type_id", e.target.value)}
              >
                {employmentTypes.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Status
              <select
                value={data.status}
                onChange={(e) => {
                  const status=e.target.value as EmployeeRow["status"];
                  setData({...data,status,inactive_date:status==="inactive"?(data.inactive_date||localDateKey(new Date())):null});
                }}
              >
                <option value="active">Aktif</option>
                <option value="on_leave">Cuti</option>
                <option value="inactive">Nonaktif</option>
              </select>
            </label>
            <label className={`termination-field ${data.status !== "inactive" ? "inactive-control" : ""}`}>
              Periode nonaktif (cut-off 2625)
              <input type="month" value={cutoffMonthFromDate(data.inactive_date)} disabled={data.status!=="inactive"} onChange={(e)=>{const range=cutoffRangeFromMonth(e.target.value);if(range)setData({...data,inactive_date:data.inactive_date&&data.inactive_date>=range.start&&data.inactive_date<=range.end?data.inactive_date:range.end})}} />
              <small>Pilih periode untuk mengisi tanggal 25 sebagai default; tanggal masih dapat disesuaikan.</small>
            </label>
            <label className={`termination-field ${data.status !== "inactive" ? "inactive-control" : ""}`}>
              Tanggal kerja terakhir {data.status === "inactive" ? "(wajib)" : ""}
              <input
                type="date"
                value={data.inactive_date || ""}
                min={data.join_date || undefined}
                disabled={data.status !== "inactive"}
                required={data.status === "inactive"}
                onChange={(e) => field("inactive_date", e.target.value || null)}
              />
              <small>{data.status === "inactive" ? "Tanggal ini tetap dihitung sebagai hari kerja terakhir dan menjadi acuan KR serta payroll prorata." : "Pilih Status Nonaktif untuk membuka tanggal kerja terakhir."}</small>
            </label>
            <label>
              Tanggal masuk
              <input
                type="date"
                value={data.join_date || ""}
                onChange={(e) => field("join_date", e.target.value || null)}
              />
            </label>
            <label>
              Mulai kontrak
              <input
                type="date"
                value={data.contract_start || ""}
                onChange={(e) =>
                  field("contract_start", e.target.value || null)
                }
              />
            </label>
            <label>
              Berakhir kontrak
              <input
                type="date"
                value={data.contract_end || ""}
                onChange={(e) => field("contract_end", e.target.value || null)}
              />
            </label>
          </div>
        </section>
        <section>
          <h2>Kontak & Darurat</h2>
          <div className="form-grid">
            <label>
              Email kerja
              <input
                type="email"
                value={data.work_email || ""}
                onChange={(e) => field("work_email", e.target.value)}
              />
            </label>
            <label>
              Email pribadi
              <input
                type="email"
                value={data.personal_email || ""}
                onChange={(e) => field("personal_email", e.target.value)}
              />
            </label>
            <label>
              Nomor HP
              <input
                value={data.mobile_phone || ""}
                onChange={(e) => field("mobile_phone", e.target.value)}
              />
            </label>
            <label>
              Kontak darurat
              <input
                value={data.emergency_contact_name || ""}
                onChange={(e) =>
                  field("emergency_contact_name", e.target.value)
                }
              />
            </label>
            <label>
              HP kontak darurat
              <input
                value={data.emergency_contact_phone || ""}
                onChange={(e) =>
                  field("emergency_contact_phone", e.target.value)
                }
              />
            </label>
          </div>
        </section>
        <section>
          <h2>Pajak, BPJS & Rekening</h2>
          <div className="form-grid">
            <label>
              PTKP
              <select
                value={data.ptkp_code}
                onChange={(e) => field("ptkp_code", e.target.value)}
              >
                <option>TK/0</option>
                <option>K/0</option>
                <option>K/1</option>
                <option>K/2</option>
                <option>K/3</option>
              </select>
            </label>
            <label>
              NPWP
              <input
                inputMode="numeric"
                pattern="[0-9]*"
                value={data.npwp_number || ""}
                onChange={(e) => numericField("npwp_number", e.target.value)}
              />
            </label>
            <label>
              BPJS Kesehatan
              <input
                inputMode="numeric"
                pattern="[0-9]*"
                value={data.bpjs_health || ""}
                onChange={(e) => numericField("bpjs_health", e.target.value)}
              />
            </label>
            <label>
              BPJS Ketenagakerjaan
              <input
                inputMode="numeric"
                pattern="[0-9]*"
                value={data.bpjs_employment || ""}
                onChange={(e) => numericField("bpjs_employment", e.target.value)}
              />
            </label>
            <label>
              Bank
              <input
                value={data.bank_name || ""}
                onChange={(e) => field("bank_name", e.target.value)}
              />
            </label>
            <label>
              Nomor rekening
              <input
                inputMode="numeric"
                pattern="[0-9]*"
                value={data.bank_account_no || ""}
                onChange={(e) => numericField("bank_account_no", e.target.value)}
              />
            </label>
            <label>
              Nama pemilik rekening
              <input
                value={data.bank_account_name || ""}
                onChange={(e) => field("bank_account_name", e.target.value)}
              />
            </label>
          </div>
        </section>
        <section className="compensation-master">
          <div className="section-heading"><div><p className="eyebrow">AKSES TERBATAS  PAYROLL</p><h2>Kompensasi & Payroll</h2><p>Nominal tersembunyi secara default. Edit menggunakan PIN yang sama dengan menu Payroll.</p></div><strong>{compensationUnlocked?`Total bruto dasar ${new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(Number(compensationDraft.base_salary||0)+Number(compensationDraft.attendance_allowance||0)+Number(compensationDraft.fixed_allowance||0)+Number(compensationDraft.meal_allowance||0)+Number(compensationDraft.variable_allowance||0))}`:"Total bruto dasar Rp xxxxxx"}</strong></div>
          {!compensationUnlocked&&<button type="button" className="primary-action compensation-unlock-action" onClick={()=>{setCompensationPin("");setCompensationPinMessage("");setCompensationPinModal(true);}}>Buka & Edit Rincian Gaji</button>}
          <div className="form-grid">
            <label>Gaji pokok<input inputMode="numeric" readOnly={!compensationUnlocked} placeholder="Rp xxxxxx" value={compensationUnlocked?separatedNumber(compensationDraft.base_salary):""} onChange={(e)=>setCompensationDraft({...compensationDraft,base_salary:e.target.value.replace(/\D/g,"")})}/></label>
            <label>Uang kerajinan<input inputMode="numeric" readOnly={!compensationUnlocked} placeholder="Rp xxxxxx" value={compensationUnlocked?separatedNumber(compensationDraft.attendance_allowance):""} onChange={(e)=>setCompensationDraft({...compensationDraft,attendance_allowance:e.target.value.replace(/\D/g,"")})}/></label>
            <label>Uang pulsa, transport & jabatan<input inputMode="numeric" readOnly={!compensationUnlocked} placeholder="Rp xxxxxx" value={compensationUnlocked?separatedNumber(compensationDraft.fixed_allowance):""} onChange={(e)=>setCompensationDraft({...compensationDraft,fixed_allowance:e.target.value.replace(/\D/g,"")})}/></label>
            <label>Uang makan bulanan<input inputMode="numeric" readOnly={!compensationUnlocked} placeholder="Rp xxxxxx" value={compensationUnlocked?separatedNumber(compensationDraft.meal_allowance):""} onChange={(e)=>setCompensationDraft({...compensationDraft,meal_allowance:e.target.value.replace(/\D/g,"")})}/></label>
            <label>Uang makan per hari<input inputMode="numeric" readOnly={!compensationUnlocked} placeholder="Rp xxxxxx" value={compensationUnlocked?separatedNumber(compensationDraft.meal_daily):""} onChange={(e)=>setCompensationDraft({...compensationDraft,meal_daily:e.target.value.replace(/\D/g,"")})}/></label>
            <label>THR / bonus / komponen variabel<input inputMode="numeric" readOnly={!compensationUnlocked} placeholder="Rp xxxxxx" value={compensationUnlocked?separatedNumber(compensationDraft.variable_allowance):""} onChange={(e)=>setCompensationDraft({...compensationDraft,variable_allowance:e.target.value.replace(/\D/g,"")})}/></label>
            <label>Dasar BPJS Kesehatan<input inputMode="numeric" readOnly={!compensationUnlocked} placeholder="Rp xxxxxx" value={compensationUnlocked?separatedNumber(compensationDraft.bpjs_health_base):""} onChange={(e)=>setCompensationDraft({...compensationDraft,bpjs_health_base:e.target.value.replace(/\D/g,"")})}/></label>
            <label>Dasar BPJS Ketenagakerjaan<input inputMode="numeric" readOnly={!compensationUnlocked} placeholder="Rp xxxxxx" value={compensationUnlocked?separatedNumber(compensationDraft.bpjs_employment_base):""} onChange={(e)=>setCompensationDraft({...compensationDraft,bpjs_employment_base:e.target.value.replace(/\D/g,"")})}/></label>
            <label>Deposit bulanan<input inputMode="numeric" readOnly={!compensationUnlocked} placeholder="Rp xxxxxx" value={compensationUnlocked?separatedNumber(compensationDraft.monthly_deposit):""} onChange={(e)=>setCompensationDraft({...compensationDraft,monthly_deposit:e.target.value.replace(/\D/g,"")})}/></label>
            <label>Potongan rutin lainnya<input inputMode="numeric" readOnly={!compensationUnlocked} placeholder="Rp xxxxxx" value={compensationUnlocked?separatedNumber(compensationDraft.recurring_deduction):""} onChange={(e)=>setCompensationDraft({...compensationDraft,recurring_deduction:e.target.value.replace(/\D/g,"")})}/></label>
            <label>Tanggal mulai berlaku<input type="date" disabled={!compensationUnlocked} value={compensationDraft.effective_from} onChange={(e)=>setCompensationDraft({...compensationDraft,effective_from:e.target.value})}/></label>
            <label>Catatan perubahan<input readOnly={!compensationUnlocked} value={compensationUnlocked?compensationDraft.note:""} onChange={(e)=>setCompensationDraft({...compensationDraft,note:e.target.value})} placeholder={compensationUnlocked?"Contoh: penyesuaian gaji 2026":"Terkunci"}/></label>
          </div>
          {compensationUnlocked&&<div className="modal-actions compensation-edit-actions"><button type="button" className="reject-button" onClick={()=>{setCompensationUnlocked(false);setCompensationPin("");void loadCompensations();}}>Batal & Kunci</button><button type="button" className="primary-action" disabled={savingCompensation} onClick={()=>void saveCompensation()}>{savingCompensation?"Menyimpan":"Simpan Kompensasi"}</button></div>}
          <div className="compensation-history"><h3>Riwayat kompensasi</h3>{compensations.length===0?<p>Belum ada master kompensasi untuk karyawan ini.</p>:compensations.map((row)=><article key={row.id}><div><b>{new Date(`${row.effective_from}T00:00:00`).toLocaleDateString("id-ID")}</b><span>{row.effective_to?`s.d. ${new Date(`${row.effective_to}T00:00:00`).toLocaleDateString("id-ID")}`:"Aktif"}</span></div><strong>{compensationUnlocked?new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(row.base_gross):"Rp xxxxxx"}</strong><small>{compensationUnlocked?`Pokok ${new Intl.NumberFormat("id-ID").format(row.base_salary)}  Kerajinan ${new Intl.NumberFormat("id-ID").format(row.attendance_allowance)}  Pulsa/transport/jabatan ${new Intl.NumberFormat("id-ID").format(row.fixed_allowance)}  Makan ${new Intl.NumberFormat("id-ID").format(row.meal_allowance)}  ${row.note||"Tanpa catatan"}`:"Rincian nominal terkunci"}</small></article>)}</div>
          {compensationPinModal&&<div className="modal-backdrop" onMouseDown={()=>{setCompensationPin("");setCompensationPinModal(false)}}><div className="employee-modal compensation-pin-modal" role="dialog" aria-modal="true" aria-label="Verifikasi PIN Payroll" onMouseDown={(event)=>event.stopPropagation()}><div className="modal-heading"><div><p className="eyebrow">AKSES KOMPENSASI</p><h2>Verifikasi PIN Payroll</h2></div><button type="button" aria-label="Tutup" onClick={()=>{setCompensationPin("");setCompensationPinModal(false)}}>×</button></div><p className="compensation-pin-copy">Rincian gaji dilindungi. Masukkan PIN 6 angka untuk membuka sesi edit ini.</p><input className="credential-decoy" tabIndex={-1} aria-hidden="true" autoComplete="username" name="armada-compensation-decoy-user"/><input className="credential-decoy" tabIndex={-1} aria-hidden="true" type="password" autoComplete="current-password" name="armada-compensation-decoy-password"/><label>PIN Payroll<input type="password" name="armada-payroll-security-pin" autoComplete="new-password" inputMode="numeric" pattern="[0-9]*" maxLength={6} data-1p-ignore="true" data-lpignore="true" data-form-type="other" placeholder="PIN 6 angka" value={compensationPin} onChange={(event)=>setCompensationPin(event.target.value.replace(/\D/g,""))} onKeyDown={(event)=>{if(event.key==="Enter"){event.preventDefault();void unlockCompensation()}}}/></label>{compensationPinMessage&&<div className="request-feedback">{compensationPinMessage}</div>}<div className="modal-actions"><button type="button" className="reject-button" onClick={()=>{setCompensationPin("");setCompensationPinModal(false)}}>Batal</button><button type="button" className="primary-action" disabled={compensationPin.length!==6} onClick={()=>void unlockCompensation()}>Buka Rincian Gaji</button></div></div></div>}
        </section>
        {message && <div className="request-feedback">{message}</div>}
        <div className="profile-save">
          <button className="login-button" disabled={saving}>
            {saving ? "Menyimpan" : "Simpan Profil Lengkap"}
          </button>
        </div>
      </form>
    </section>
  );
}

function AttendanceMatrix({
  rows,
  employees,
  from,
  to,
  selected,
  onFrom,
  onTo,
  onToggle,
  onAll,
  onRefresh,
  onCsv,
  onImport,
  importing,
  periods,
  periodKey,
  onPeriod,
  calendarDays,
}: {
  rows: AttendanceRow[];
  employees: EmployeeRow[];
  from: string;
  to: string;
  selected: string[];
  onFrom: (value: string) => void;
  onTo: (value: string) => void;
  onToggle: (id: string) => void;
  onAll: () => void;
  onRefresh: () => void;
  onCsv: () => void;
  onImport: (file?: File) => void;
  importing: boolean;
  periods: Array<{ key: string; label: string; start_date: string; end_date: string }>;
  periodKey: string;
  onPeriod: (value: string) => void;
  calendarDays: OperationalDayRow[];
}) {
  const [printDetail,setPrintDetail]=useState<"summary"|"complete">("complete");
  const dates: string[] = [];
  if (from && to) {
    const cursor = new Date(`${from}T00:00:00`);
    const end = new Date(`${to}T00:00:00`);
    while (cursor <= end && dates.length < 62) {
      dates.push(localDateKey(cursor));
      cursor.setDate(cursor.getDate() + 1);
    }
  }
  const executiveOrder = (employee: EmployeeRow) =>
    employee.employee_no === "DIR-001" ? 1 : employee.employee_no === "DIR-002" ? 2 : employee.employee_no === "KOM-001" ? 3 : employee.always_present ? 4 : 99;
  const chosen = (selected.length
    ? employees.filter((employee) => selected.includes(employee.id))
    : employees).slice().sort((left, right) => {
      const rank = executiveOrder(left) - executiveOrder(right);
      return rank || left.employee_no.localeCompare(right.employee_no, "id", { numeric: true });
    });
  const byEmployee = new Map<string, Map<string, AttendanceRow>>();
  rows.forEach((row) => {
    if (!byEmployee.has(row.employee_id))
      byEmployee.set(row.employee_id, new Map());
    byEmployee.get(row.employee_id)?.set(row.attendance_date, row);
  });
  const calendarByDate = new Map<string, OperationalDayRow>();
  const calendarByCompanyDate = new Map<string, OperationalDayRow>();
  calendarDays.forEach((day) => {
    if (!calendarByDate.has(day.work_date)) calendarByDate.set(day.work_date, day);
    calendarByCompanyDate.set(`${day.company_code}|${day.work_date}`,day);
  });
  const calendarFor=(date:string,employee?:EmployeeRow)=>employee?calendarByCompanyDate.get(`${employee.company_code}|${date}`)??calendarByDate.get(date):calendarByDate.get(date);
  const isSunday=(date:string)=>new Date(`${date}T00:00:00`).getDay()===0;
  const isNonWorkday=(date:string,employee?:EmployeeRow)=>{const calendar=calendarFor(date,employee);return calendar?calendar.day_type!=="workday":isSunday(date)};
  const dayLabel = (date: string) =>
    new Date(`${date}T00:00:00`)
      .toLocaleDateString("id-ID", { weekday: "short" })
      .replace(".", "");
  const dateLabel = (date: string) =>
    new Date(`${date}T00:00:00`)
      .toLocaleDateString("id-ID", { day: "2-digit", month: "short" })
      .replace(" ", "-");
  const time = (value: string | null) =>
    value
      ? new Date(value)
          .toLocaleTimeString("id-ID", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          })
          .replace(".", ":")
      : "";
  const lifecycleMarker=(employee:EmployeeRow,date:string)=>{
    if(employee.inactive_date&&chosenPeriod&&employee.inactive_date>=chosenPeriod.start_date&&employee.inactive_date<=chosenPeriod.end_date&&date>employee.inactive_date)return"KR";
    if(employee.join_date&&chosenPeriod&&employee.join_date>=chosenPeriod.start_date&&employee.join_date<=chosenPeriod.end_date&&date<employee.join_date)return"KB";
    return"";
  };
  const periodMarker=(employee:EmployeeRow)=>employee.inactive_date&&chosenPeriod&&employee.inactive_date>=chosenPeriod.start_date&&employee.inactive_date<=chosenPeriod.end_date?"KR":employee.join_date&&chosenPeriod&&employee.join_date>=chosenPeriod.start_date&&employee.join_date<=chosenPeriod.end_date?"KB":"";
  const code = (row: AttendanceRow | undefined, date: string,employee:EmployeeRow) => {
    const lifecycle=lifecycleMarker(employee,date);
    // Tanggal nonaktif adalah hari kerja terakhir. Semua tanggal setelahnya
    // selalu KR, sekalipun pernah terbentuk baris absent dari proses terdahulu.
    if(lifecycle==="KR")return"KR";
    if(lifecycle==="KB"&&!row)return"KB";
    const masuk = row ? time(row.first_in) : "";
    const keluar = row ? time(row.last_out) : "";
    if (employee.always_present && row?.status === "present") return "H";
    if (row?.status === "duty_outside") return "DL";
    if (masuk || keluar)
      return `${masuk ? `M ${masuk}` : ""}${masuk && keluar ? "\n" : ""}${keluar ? `K ${keluar}` : ""}`;
    if (!row && isNonWorkday(date,employee)) return "OFF";
    if (!row) return "-";
    if (row.status === "off" || row.status === "holiday") return "OFF";
    if (row.status === "leave") return "C";
    if (row.status === "maternity_leave") return "CM";
    if (row.status === "dispensation") return "DSP";
    if (row.status === "paid_off") return "OFF*";
    if (row.status === "sick") return "S";
    if (row.status === "permit") return "I";
    if (row.status === "duty_outside") return "DL";
    if (row.status === "absent") return "A";
    return row.status === "late"
        ? "L"
         : "-";
  };
  const issueMarkers = (row: AttendanceRow | undefined, employee?: EmployeeRow) => {
    if (!row) return [] as { code: string; label: string; tone: string }[];
    const markers: { code: string; label: string; tone: string }[] = [];
    const lateMinutes = Number(row.late_minutes || 0);
    const earlyMinutes = Number(row.early_leave_minutes || 0);
    if (lateMinutes > 0) markers.push({ code: `T ${lateMinutes}m`, label: `Terlambat ${lateMinutes} menit`, tone: "late" });
    if (earlyMinutes > 0) markers.push({ code: `PA ${earlyMinutes}m`, label: `Pulang lebih awal ${earlyMinutes} menit`, tone: "early" });
    if(row.calculation_note?.includes("DINAS MASUK"))markers.push({code:"DM",label:"Jam masuk terkait dinas",tone:"corrected"});
    if(row.calculation_note?.includes("DINAS PULANG"))markers.push({code:"DP",label:"Jam pulang terkait dinas",tone:"corrected"});
    // Karyawan "hadir mutlak" (Direktur/Komisaris) tidak wajib tap masuk/pulang,
    // jadi TM/TP tidak relevan dan tidak boleh ditampilkan sebagai masalah.
    const punchExpected = (row.status === "present" || row.status === "late") && !employee?.always_present;
    if (punchExpected && !row.first_in) markers.push({ code: "TM", label: "Tidak absen masuk", tone: "missing" });
    if (punchExpected && !row.last_out) markers.push({ code: "TP", label: "Tidak absen pulang", tone: "missing" });
    return markers;
  };
  const issueTitle = (row: AttendanceRow | undefined, employee?: EmployeeRow) => issueMarkers(row, employee).map((marker) => marker.label).join("  ");
  const tone = (row: AttendanceRow | undefined, date: string,employee?:EmployeeRow) =>
    employee&&lifecycleMarker(employee,date)
      ? "lifecycle"
      : row?.status === "duty_outside"
      ? "permit"
      : row?.first_in || row?.last_out
      ? row.late_minutes > 0 || row.status === "late" ? "late" : "present"
      : !row
      ? calendarFor(date,employee)?.day_type === "national_holiday" || calendarFor(date,employee)?.day_type === "collective_leave" || calendarFor(date,employee)?.day_type === "company_holiday"
        ? "holiday"
        : isNonWorkday(date,employee) ? "off" : "empty"
      : row.status === "off" || row.status === "holiday"
        ? "off"
        : row.status === "leave" || row.status === "maternity_leave"
          ? "leave"
          : row.status === "sick" || row.status === "permit" || row.status === "dispensation" || row.status === "duty_outside"
            ? "permit"
            : row.status === "paid_off"
              ? "off"
            : row.status === "late" || row.late_minutes > 0
              ? "late"
              : row.status === "absent"
                ? "absent"
                : "present";
  const allSelected = selected.length === 0;
  const chosenPeriod = periods.find((period) => period.key === periodKey)
    || periods.find((period) => period.start_date === from && period.end_date === to);
  const dateLimit = new Date(`${from}T00:00:00`);
  dateLimit.setDate(dateLimit.getDate() + 29);
  const maximumTo = chosenPeriod && localDateKey(dateLimit) < chosenPeriod.end_date
    ? localDateKey(dateLimit)
    : chosenPeriod?.end_date;
  return (
    <section className="attendance-matrix-page">
      <div className="employee-titlebar report-screen-head">
        <div>
          <p className="eyebrow">TAHAP 2  LAPORAN ABSENSI</p>
          <h1>Laporan Absensi Karyawan</h1>
          <p>Tampilan matriks harian sesuai format operasional Armada.</p>
        </div>
      </div>
      <div className="matrix-controls">
        <label className="period-control">
          Periode laporan
          <select value={periodKey} onChange={(e) => onPeriod(e.target.value)} required>
            <option value="">Pilih periode</option>
            <option value="manual">Rentang tanggal manual</option>
            {periods.map((period) => (
              <option key={period.key} value={period.key}>{period.label}</option>
            ))}
          </select>
        </label>
        <label>
          Dari tanggal
          <input
            type="date"
            value={from}
            min={chosenPeriod?.start_date}
            max={to}
            onChange={(e) => onFrom(e.target.value)}
            disabled={periodKey!=="manual"}
          />
        </label>
        <label>
          Sampai tanggal
          <input
            type="date"
            value={to}
            min={from}
            max={maximumTo}
            onChange={(e) => onTo(e.target.value)}
            disabled={periodKey!=="manual"}
          />
        </label>
        <details className="employee-picker">
          <summary>
            {allSelected
              ? "Semua karyawan"
              : `${selected.length} karyawan dipilih`}
          </summary>
          <div className="employee-picker-menu">
            <label className="select-all">
              <input type="checkbox" checked={allSelected} onChange={onAll} />{" "}
              Semua karyawan
            </label>
            {employees.map((employee) => (
              <label key={employee.id}>
                <input
                  type="checkbox"
                  checked={!allSelected && selected.includes(employee.id)}
                  onChange={() => onToggle(employee.id)}
                />
                <span>
                  <b>{employee.employee_no}</b>
                  {employee.full_name}
                </span>
              </label>
            ))}
          </div>
        </details>
        <button className="outline-action" onClick={onRefresh} disabled={!periodKey}>
          Tampilkan
        </button>
        <button className="outline-action" onClick={onRefresh} disabled={!periodKey}>
            Muat Ulang
        </button>
        <label className={`outline-action attendance-upload-shortcut ${importing?"disabled":""}`}>
          {importing ? "Mengimpor" : "  Upload Backup Absensi"}
          <input
            hidden
            type="file"
            accept=".json,.xls,.xlsx"
            disabled={importing}
            onChange={(event) => {
              onImport(event.target.files?.[0]);
              event.currentTarget.value="";
            }}
          />
        </label>
        <button className="outline-action" onClick={onCsv}>
          Unduh CSV
        </button>
        <label className="print-detail-control">
          Isi PDF
          <select value={printDetail} onChange={(event)=>setPrintDetail(event.target.value as "summary"|"complete")}>
            <option value="complete">Lengkap  jam dan keterangan</option>
            <option value="summary">Ringkas  nilai absensi saja</option>
          </select>
        </label>
        <button className="primary-action" onClick={() => printIsolatedDocument(".attendance-report-document","Laporan Absensi Karyawan","landscape")}>
          Cetak / Simpan PDF
        </button>
      </div>
      <div className={`attendance-report-document print-${printDetail}`}>
        <header className="matrix-print-head">
          <img src="/armada-logo.png" alt="Armada" />
          <div>
            <h2>LAPORAN ABSENSI KARYAWAN  PT. ARMADA LOGISTIK INDONESIA</h2>
            <p>
              Periode:{" "}
              {from &&
                new Date(`${from}T00:00:00`)
                  .toLocaleDateString("id-ID", {
                    day: "2-digit",
                    month: "long",
                    year: "numeric",
                  })
                  .toUpperCase()}{" "}
              {" "}
              {to &&
                new Date(`${to}T00:00:00`)
                  .toLocaleDateString("id-ID", {
                    day: "2-digit",
                    month: "long",
                    year: "numeric",
                  })
                  .toUpperCase()}
            </p>
          </div>
        </header>
        <div className="matrix-scroll">
          <table className="attendance-matrix">
            <thead>
              <tr>
                <th>No</th>
                <th>NIK</th>
                <th>Nama</th>
                {dates.map((date) => (
                  <th className={tone(undefined, date)} key={date}>
                    <b>{dayLabel(date)}</b>
                    <span>{dateLabel(date)}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {chosen.map((employee, index) => (
                <tr key={employee.id}>
                  <td>{index + 1}</td>
                  <td>{employee.employee_no}</td>
                  <td><span>{employee.full_name}</span>{periodMarker(employee)&&<em className={`attendance-pill ${periodMarker(employee).toLowerCase()}`}>{periodMarker(employee)}</em>}</td>
                  {dates.map((date) => {
                    const row = byEmployee.get(employee.id)?.get(date);
                    return (
                      <td className={`${tone(row, date,employee)} ${lifecycleMarker(employee,date).toLowerCase()}`} key={date} title={issueTitle(row, employee) || undefined}>
                        {code(row, date,employee)
                          .split("\n")
                          .map((line, i) => (
                            <span key={i}>{line}</span>
                          ))}
                        {!!issueMarkers(row, employee).length && (
                          <small className="attendance-issues">
                            {issueMarkers(row, employee).map((marker) => (
                              <b className={marker.tone} key={`${marker.code}-${marker.label}`}>{marker.code}</b>
                            ))}
                          </small>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
              {!chosen.length && (
                <tr>
                  <td colSpan={dates.length + 3}>
                    Belum ada karyawan dipilih.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <footer className="matrix-legend">
          <span>
            <i className="present" />
            M/K = Masuk/Keluar
          </span>
          <span>
            <i className="late" />
            Terlambat
          </span>
          <span>
            <i className="leave" />C = Cuti
          </span>
          <span>
            <i className="permit" />
            I/S = Izin/Sakit
          </span>
          <span>
            <i className="off" />
            OFF = Libur
          </span>
          <span><b className="legend-code late">T</b>Terlambat (menit)</span>
          <span><b className="legend-code early">PA</b>Pulang awal (menit)</span>
          <span><b className="legend-code missing">TM</b>Tidak absen masuk</span>
          <span><b className="legend-code missing">TP</b>Tidak absen pulang</span>
        </footer>
      </div>
    </section>
  );
}

function PayrollAttendanceAppendix({
  details,
  rows,
}: {
  details: PayrollDetailRow[];
  rows: AttendanceRow[];
}) {
  if (!details.length) return null;
  const dates:string[]=[];
  const cursor=new Date(`${details[0].period_start}T00:00:00`);
  const end=new Date(`${details[0].period_end}T00:00:00`);
  while(cursor<=end&&dates.length<35){dates.push(localDateKey(cursor));cursor.setDate(cursor.getDate()+1);}
  const byEmployee=new Map<string,Map<string,AttendanceRow>>();
  rows.forEach(row=>{
    if(!byEmployee.has(row.employee_id))byEmployee.set(row.employee_id,new Map());
    byEmployee.get(row.employee_id)?.set(row.attendance_date,row);
  });
  const punchTime=(value:string|null)=>value?new Date(value).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit",hour12:false}).replace(".",":"):"";
  const cellContent=(row?:AttendanceRow)=>{
    if(!row)return"-";
    if(row.status==="duty_outside")return"DL";
    if(row.status==="leave")return"C";
    if(row.status==="maternity_leave")return"CM";
    if(row.status==="sick")return"S";
    if(row.status==="permit")return"I";
    if(row.status==="absent")return"A";
    if(row.status==="off"||row.status==="holiday"||row.status==="paid_off")return"OFF";
    const masuk=punchTime(row.first_in);
    const keluar=punchTime(row.last_out);
    if(masuk||keluar)return <>{masuk||"-"}<br/>{keluar||"-"}</>;
    return row.status==="present"||row.status==="late"?"H":row.status.toUpperCase();
  };
  // Terlambat/pulang awal SENGAJA tidak dibedakan warnanya di lampiran ini (permintaan user:
  // tampilkan jam masuk/keluar & keterangan izin/dinas/dll, tanpa detail keterlambatan) --
  // baris "late" memakai kelas yang sama dengan "present" supaya tidak ada penonjolan visual.
  const cellTone=(row?:AttendanceRow)=>{
    if(!row)return"empty";
    return row.status==="late"?"present":row.status;
  };
  return <article className="payroll-attendance-appendix">
    <header>
      <div><b>ARMADA GROUP</b><small>ARMADA SINGLE SYSTEM</small></div>
      <div><h1>LAMPIRAN LAPORAN ABSENSI RINGKAS</h1><p>Periode payroll {formatPeriodLabel(details[0].period_start, details[0].period_end)}</p></div>
      <em>{details[0].status.toUpperCase()}</em>
    </header>
    <table>
      <thead><tr><th>No</th><th>NIK / Nama</th>{dates.map(date=><th key={date}>{new Date(`${date}T00:00:00`).toLocaleDateString("id-ID",{day:"2-digit",month:"2-digit"})}</th>)}</tr></thead>
      <tbody>{details.map((employee,index)=><tr key={employee.id}><td>{index+1}</td><td><b>{employee.employee_no}</b><br/>{employee.full_name}</td>{dates.map(date=>{const row=byEmployee.get(employee.employee_id)?.get(date);return <td key={date} className={cellTone(row)}>{cellContent(row)}</td>;})}</tr>)}</tbody>
    </table>
    <p className="payroll-report-note">Kolom menampilkan jam masuk &amp; jam keluar sesuai catatan absensi (baris atas = masuk, baris bawah = keluar). H = hadir tanpa catatan jam (mis. jabatan yang tidak wajib absen mesin), DL = dinas luar, C = cuti, CM = cuti melahirkan, S = sakit, I = izin, A = alpa, OFF = hari libur, - = tidak ada catatan. Lampiran ini tidak menampilkan menit keterlambatan, pulang lebih awal, atau rincian anomali lainnya.</p>
  </article>;
}

function EssHome({
  dashboard,
  loading,
  message,
  onNavigate,
  onSubmitProfile,
  completion,
  newTaskCount,
  shortcuts,
  availableShortcuts,
  fixedShortcuts,
  shortcutEditorOpen,
  onToggleShortcutEditor,
  onToggleShortcut,
  onMoveShortcut,
  showSalary,
  onToggleSalary,
  birthdays,
  clock,
  checkoutMessage,
  onCheckout,
  checkinMessage,
  onCheckin,
  onBirthdayWish,
  attendanceSummary,
}: {
  dashboard: EssDashboard | null;
  loading: boolean;
  message: string;
  onNavigate: (tab: string) => void;
  onSubmitProfile: () => void;
  completion: number;
  newTaskCount: number;
  shortcuts: string[];
  availableShortcuts: string[];
  fixedShortcuts: string[];
  shortcutEditorOpen: boolean;
  onToggleShortcutEditor: () => void;
  onToggleShortcut: (item: string) => void;
  onMoveShortcut: (item: string, direction: -1 | 1) => void;
  showSalary: boolean;
  onToggleSalary: () => void;
  birthdays: Array<{employee_id:string;full_name:string;employee_no:string;is_me:boolean}>;
  clock: Date;
  checkoutMessage: string;
  onCheckout: () => void;
  checkinMessage: string;
  onCheckin: () => void;
  onBirthdayWish: () => void;
  attendanceSummary: AttendanceSummary;
}) {
  if (loading)
    return <section className="ess-home ess-loading">Memuat dashboard pribadi</section>;
  if (!dashboard?.profile)
    return (
      <section className="ess-home ess-empty">
        Akun belum terhubung ke master karyawan. Hubungi HCGA.
      </section>
    );
  const state = dashboard.profile_state?.status || "draft";
  const verified = state === "verified_complete" || state === "verified_incomplete";
  const stateLabel =
    state === "submitted"
      ? "Menunggu verifikasi HCGA"
      : state === "verified_complete"
        ? "Terverifikasi lengkap"
        : state === "verified_incomplete"
          ? "Terverifikasi  ada data administratif yang belum lengkap"
          : state === "revision_requested"
            ? "Perlu diperbaiki"
            : "Draft  dapat dilengkapi";
  const money = (value: number) =>
    new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(value || 0);
  const latestAttendance=dashboard.latest_attendance&&dashboard.latest_attendance.attendance_date<=new Date().toLocaleDateString("en-CA")?dashboard.latest_attendance:null;
  // V15.93 fix: latestAttendance sengaja menampilkan catatan HARI TERAKHIR (bisa beberapa
  // hari lalu) untuk kartu "Aktivitas Terakhir". Tombol Masuk/Pulang di id-card WAJIB hanya
  // mencerminkan absensi HARI INI  memakai latestAttendance di sana membuat jam masuk lama
  // terlihat seolah absensi hari ini sudah tercatat padahal belum.
  const todayAttendance=dashboard.latest_attendance&&dashboard.latest_attendance.attendance_date===new Date().toLocaleDateString("en-CA")?dashboard.latest_attendance:null;
  return (
    <section className={`ess-home theme-${dashboard.preferences?.theme||"armada"} ${dashboard.preferences?.compact_mode?"compact":""}`}>
      <div className={`dashboard-id-card id-card-slim id-theme-${dashboard.preferences?.theme||"armada"} profile-${state}`}><div className="id-card-photo">{dashboard.preferences?.avatar_url?<img src={dashboard.preferences.avatar_url} alt="Foto karyawan"/>:<span>{dashboard.profile.full_name.split(" ").slice(0,2).map(x=>x[0]).join("")}</span>}</div><div className="id-card-copy"><small>ARMADA GROUP · DIGITAL EMPLOYEE ID</small><h2>{dashboard.profile.full_name} {verified&&<i className="verified-check" title="Diverifikasi HCGA">✓</i>}</h2><p>{dashboard.profile.employee_no} · {dashboard.profile.position} · {dashboard.profile.department}</p></div><div className="id-card-attendance"><button type="button" className={`att-btn att-in ${todayAttendance?.first_in?"done":""}`} onClick={onCheckin} disabled={Boolean(todayAttendance?.first_in)} aria-label="Absen masuk" title={todayAttendance?.first_in?"Sudah absen masuk hari ini":"Absen masuk"}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/></svg><span>{todayAttendance?.first_in?new Date(todayAttendance.first_in).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"}):"Masuk"}</span></button><button type="button" className={`att-btn att-out ${todayAttendance?.last_out?"done":""}`} onClick={onCheckout} disabled={!todayAttendance?.first_in||Boolean(todayAttendance?.last_out)} aria-label="Absen pulang" title={!todayAttendance?.first_in?"Absen masuk dahulu":todayAttendance?.last_out?"Sudah absen pulang hari ini":"Absen pulang"}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg><span>{todayAttendance?.last_out?new Date(todayAttendance.last_out).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"}):"Pulang"}</span></button></div><div className="id-card-qr">{whatsappUrl(dashboard.profile.mobile_phone)?<img src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=4&data=${encodeURIComponent(whatsappUrl(dashboard.profile.mobile_phone)||"")}`} alt="QR WhatsApp" title="Hubungi via WA"/>:<small>WA belum ada</small>}</div></div>
      {(checkinMessage||checkoutMessage)&&<div className="request-feedback">{checkinMessage||checkoutMessage}</div>}
      {birthdays.length>0&&<section className={`birthday-employee-banner ${birthdays.some(person=>person.is_me)?"mine":""}`}><div><span>HBD</span><div><small>{birthdays.some(person=>person.is_me)?"HARI SPESIAL ANDA":"ULANG TAHUN HARI INI"}</small><h2>{birthdays.some(person=>person.is_me)?`Selamat ulang tahun, ${dashboard.profile.full_name}!`:`Selamat ulang tahun, ${birthdays.map(person=>person.full_name).join(", ")}!`}</h2><p>{birthdays.some(person=>person.is_me)?"Semoga selalu sehat, bahagia, dan sukses bersama Armada Group.":"Mari berikan ucapan terbaik untuk rekan kita."}</p></div></div>{!birthdays.some(person=>person.is_me)&&<button onClick={onBirthdayWish}>Ucapkan Selamat</button>}</section>}
      {message && <div className="request-feedback">{message}</div>}
      <section className="dashboard-shortcuts employee"><div className="shortcut-heading"><div><p className="eyebrow">SHORTCUT SAYA</p><h2>Akses sekali klik</h2><small>Shortcut bawaan terkunci. Shortcut pilihan dapat dipasang, dilepas, dan diurutkan.</small></div><button type="button" className="shortcut-manage" onClick={onToggleShortcutEditor}>{shortcutEditorOpen?"Selesai":"Atur Shortcut"}</button></div><div className="shortcut-grid">{shortcuts.map((item,index)=><article className={`shortcut-card ${fixedShortcuts.includes(item)?"fixed":""}`} key={item}><button className="shortcut-open" onClick={()=>onNavigate(item)}><i>{item.slice(0,1)}</i><span>{item}</span><b>{"\u2192"}</b></button>{fixedShortcuts.includes(item)?<span className="shortcut-lock" title="Shortcut bawaan" aria-label="Shortcut bawaan"><i aria-hidden="true"/></span>:shortcutEditorOpen?<div className="shortcut-order"><button type="button" disabled={index<=fixedShortcuts.length} onClick={()=>onMoveShortcut(item,-1)} aria-label={`Geser ${item} ke kiri`}>{"\u2190"}</button><button type="button" disabled={index===shortcuts.length-1} onClick={()=>onMoveShortcut(item,1)} aria-label={`Geser ${item} ke kanan`}>{"\u2192"}</button><button type="button" onClick={()=>onToggleShortcut(item)} aria-label={`Lepas ${item}`}>{"\u00D7"}</button></div>:<button type="button" className="shortcut-remove" title={`Lepas ${item}`} aria-label={`Lepas ${item}`} onClick={()=>onToggleShortcut(item)}>{"\u00D7"}</button>}</article>)}</div>{shortcutEditorOpen&&<div className="shortcut-picker open">{availableShortcuts.map(item=><button type="button" key={item} disabled={fixedShortcuts.includes(item)} className={`${shortcuts.includes(item)?"installed":""} ${fixedShortcuts.includes(item)?"fixed":""}`} onClick={()=>onToggleShortcut(item)}><span>{fixedShortcuts.includes(item)?"KUNCI":shortcuts.includes(item)?"OK":"+"}</span>{item}<small>{fixedShortcuts.includes(item)?"Bawaan":shortcuts.includes(item)?"Terpasang":"Pasang"}</small></button>)}</div>}</section>
      {newTaskCount > 0 && <button className="new-task-alert" onClick={() => onNavigate("Penugasan")}><span>{newTaskCount}</span><div><b>Anda memiliki {newTaskCount} tugas baru</b><small>Buka Penugasan untuk membaca instruksi dari atasan.</small></div><strong>Lihat tugas  </strong></button>}
      <div className="ess-summary-grid">
        <button onClick={() => onNavigate("Absensi Saya")}>
          <span>Kehadiran bulan ini</span>
          <strong>{attendanceSummary.total} hari</strong>
          <small>{attendanceSummary.present} hadir  {attendanceSummary.late} terlambat  {attendanceSummary.duty} dinas</small>
        </button>
        <button className="salary-summary" onClick={() => onNavigate("Slip Gaji")}>
          <span>Slip gaji terbaru</span>
          <strong>{dashboard.latest_payroll ? (showSalary?money(dashboard.latest_payroll.net_pay):"Rp x.xxx.xxx") : "Belum tersedia"}</strong>
          <small>{dashboard.latest_payroll ? `Periode s.d. ${new Date(dashboard.latest_payroll.period_end).toLocaleDateString("id-ID")}` : "Muncul setelah payroll disetujui"}</small>
          {dashboard.latest_payroll&&<span role="button" tabIndex={0} className="salary-visibility" onClick={(event)=>{event.stopPropagation();onToggleSalary()}} onKeyDown={(event)=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();event.stopPropagation();onToggleSalary()}}}>{showSalary?"Sembunyikan":"Lihat nominal"}</span>}
        </button>
        <button onClick={() => onNavigate("KPI Saya")}>
          <span>KPI & performa</span>
          <strong>{dashboard.kpi.available ? "Lihat hasil" : "Belum tersedia"}</strong>
          <small>{dashboard.kpi.message}</small>
        </button>
        <button onClick={() => onNavigate("Layanan Saya")}>
          <span>Pengajuan saya</span>
          <strong>{dashboard.requests.filter((item) => ["submitted", "in_review"].includes(item.status)).length} diproses</strong>
          <small>Cuti, koreksi absensi, dan perubahan data</small>
        </button>
      </div>
      <div className="ess-main-grid">
        <article className="ess-today-card">
          <p className="eyebrow">AKTIVITAS TERAKHIR</p>
          <h2>Absensi Saya</h2>
          {latestAttendance ? (
            <div className="ess-attendance-line">
              <strong>{new Date(latestAttendance.attendance_date).toLocaleDateString("id-ID", { day: "numeric", month: "long" })}</strong>
              <span>Masuk {latestAttendance.first_in ? new Date(latestAttendance.first_in).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) : ""}</span>
              <span>Pulang {latestAttendance.last_out ? new Date(latestAttendance.last_out).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) : ""}</span>
              <em>{latestAttendance.status}</em>
            </div>
          ) : <p>Belum ada data absensi.</p>}
          <button className="outline-action" onClick={() => onNavigate("Absensi Saya")}>Lihat Rekap Absensi</button>
        </article>
        <article className="ess-request-card">
          <p className="eyebrow">PENGAJUAN TERBARU</p>
          <h2>Status layanan</h2>
          {dashboard.requests.length ? dashboard.requests.slice(0, 3).map((item) => (
            <div key={item.id}>
              <span>{item.type_name}</span>
              <b>{item.title}</b>
              <em className={`request-status ${item.status}`}>{item.status}</em>
            </div>
          )) : <p>Belum ada pengajuan.</p>}
          <button className="outline-action" onClick={() => onNavigate("Layanan Saya")}>Buat Pengajuan</button>
        </article>
      </div>
      {(state === "draft" || state === "revision_requested") && (
        <div className="ess-submit-banner">
          <div><b>Data sudah siap diperiksa?</b><span>Kolom BPJS, NPWP, dan rekening boleh tetap kosong dan dapat dilengkapi HCGA.</span></div>
          <button className="primary-action" disabled={completion < 100} onClick={onSubmitProfile}>{completion < 100 ? `Lengkapi Profil (${completion}%)` : "Kirim untuk Verifikasi"}</button>
        </div>
      )}
    </section>
  );
}

const NAV_GROUP_DEFS: { key: string; label: string; items: string[] }[] = [
  { key: "sdm", label: "SDM & Kinerja", items: ["Karyawan", "Rekrutmen", "Organisasi", "KPI", "KPI Saya", "Assessment", "Assessment Saya", "Assessment Organisasi", "Assessment Organisasi Saya", "Pelatihan & Pengembangan"] },
  { key: "ops", label: "Operasional", items: ["Absensi", "Absensi Saya", "Persetujuan", "Penugasan", "Perjalanan Dinas"] },
  { key: "keu", label: "Keuangan", items: ["Payroll", "Kasbon & Deposit", "Slip Gaji", "Laporan Payroll"] },
  { key: "aset", label: "Aset & Inventaris", items: ["Aset Management", "Inventaris Kantor", "Inventaris Karyawan", "Inventaris Saya"] },
  { key: "lain", label: "Lainnya", items: ["Laporan Eksekutif", "Pengumuman", "Layanan Saya", "Akun", "Pengaturan", "Profil Saya"] },
];
function groupNavigation(navigation: string[]) {
  const solo: string[] = [];
  const groups: { key: string; label: string; items: string[] }[] = [];
  navigation.forEach((item) => {
    if (item === "Beranda") { solo.push(item); return; }
    const def = NAV_GROUP_DEFS.find((g) => g.items.includes(item));
    if (!def) { solo.push(item); return; }
    let group = groups.find((g) => g.key === def.key);
    if (!group) { group = { key: def.key, label: def.label, items: [] }; groups.push(group); }
    group.items.push(item);
  });
  groups.sort((a, b) => NAV_GROUP_DEFS.findIndex((g) => g.key === a.key) - NAV_GROUP_DEFS.findIndex((g) => g.key === b.key));
  return { solo, groups };
}

function LegacyHome() {
  const [activeTab, setActiveTab] = useState("Beranda");
  const [dashboardShortcuts,setDashboardShortcuts]=useState<string[]>(["Absensi","Payroll","Karyawan","Persetujuan"]);
  const [shortcutEditorOpen,setShortcutEditorOpen]=useState(false);
  const [dashboardAttendance,setDashboardAttendance]=useState<Array<{attendance_date:string;status:string;late_minutes:number;early_leave_minutes:number;employee_id?:string;employee_no?:string;full_name?:string;position_name?:string}>>([]);
  const [attendanceReportOpen,setAttendanceReportOpen]=useState(false);
  const [attendanceReportCategory,setAttendanceReportCategory]=useState<string>("late");
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [email, setEmail] = useState("");
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [securityIdentity, setSecurityIdentity] = useState<{full_name:string;employee_no:string;login_id:string;is_username_login:boolean}|null>(null);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState("");
  const [registerMode, setRegisterMode] = useState(false);
  const [registerName, setRegisterName] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [employeeStatus, setEmployeeStatus] = useState("all");
  const [employeeReportOpen,setEmployeeReportOpen]=useState(false);
  const [employeeReportDimension,setEmployeeReportDimension]=useState("company");
  const [employeeReportValue,setEmployeeReportValue]=useState("all");
  const [employeeLoading, setEmployeeLoading] = useState(false);
  const [requestTypes, setRequestTypes] = useState<RequestType[]>([]);
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [requestType, setRequestType] = useState("LEAVE");
  const [requestTitle, setRequestTitle] = useState("");
  const [requestDetails, setRequestDetails] = useState("");
  const [requestMessage, setRequestMessage] = useState("");
  const [requestSubmitting, setRequestSubmitting] = useState(false);
  const [leaveSummary,setLeaveSummary]=useState<LeaveSummary|null>(null);
  const [leaveDraft,setLeaveDraft]=useState({leave_type:"annual",start_date:"",end_date:"",reason:""});
  const [leavePreview,setLeavePreview]=useState<{calendar_days:number;chargeable_days:number;excluded_dates:string[]}|null>(null);
  const [leaveWorkflow,setLeaveWorkflow]=useState<LeaveWorkflowWorkspace|null>(null);
  const [leaveSuccess,setLeaveSuccess]=useState<LeaveSubmitResult|null>(null);
  const [leaveDecision,setLeaveDecision]=useState<{id:string;decision:"approved"|"rejected";note:string;takeover_reason:string;context:{employee_no?:string;requester_name?:string;request_no:string;title?:string;start_date?:string;end_date?:string;days?:string|number;details?:string|null;isTakeover:boolean}}|null>(null);
  const [notifications,setNotifications]=useState<ArmadaNotification[]>([]);
  const [profileMenuOpen,setProfileMenuOpen]=useState(false);
  const [openNavGroup,setOpenNavGroup]=useState<string|null>(null);
  const [employeeModal, setEmployeeModal] = useState(false);
  const [positions, setPositions] = useState<ReferenceOption[]>([]);
  const [locations, setLocations] = useState<ReferenceOption[]>([]);
  const [employmentTypes, setEmploymentTypes] = useState<ReferenceOption[]>([]);
  const [newEmployee, setNewEmployee] = useState({
    employee_no: "",
    full_name: "",
    position_id: "",
    work_location_id: "",
    employment_type_id: "",
    ptkp_code: "TK/0",
    join_date: "",
    work_email: "",
    education_level: "",
    employment_relationship: "pkwtt" as "pkwtt" | "pkwt",
    probation_months: 3,
    contract_no: "",
    contract_start: "",
    contract_end: "",
  });
  const [payrollPolicy, setPayrollPolicy] = useState<PayrollPolicy | null>(null);
  const [employmentReminders, setEmploymentReminders] = useState<EmploymentReminder[]>([]);
  const [contractFollowupItem, setContractFollowupItem] = useState<EmploymentReminder | null>(null);
  const [contractFollowupDraft, setContractFollowupDraft] = useState<{ action: "EXTENDED" | "PROMOTED_PERMANENT" | "NOT_RENEWED"; note: string; new_end_date: string }>({ action: "EXTENDED", note: "", new_end_date: "" });
  const [contractFollowupBusy, setContractFollowupBusy] = useState(false);
  const [contractFollowupMessage, setContractFollowupMessage] = useState("");
  const [payrollMessage, setPayrollMessage] = useState("");
  const [attendanceImporting,setAttendanceImporting]=useState(false);
  const [payrollRuns, setPayrollRuns] = useState<PayrollRunSummary[]>([]);
  const [payrollDetails, setPayrollDetails] = useState<PayrollDetailRow[]>([]);
  const [payrollOverrides,setPayrollOverrides]=useState<Record<string,PayrollOverride>>({});
  const [payrollRosterPreview,setPayrollRosterPreview]=useState<PayrollRosterCandidate[]>([]);
  const [payrollRosterSelection,setPayrollRosterSelection]=useState<Record<string,boolean>>({});
  const [payrollValidationChoices,setPayrollValidationChoices]=useState<Record<string,PayrollValidationChoice>>({});
  const [payrollOverrideRow,setPayrollOverrideRow]=useState<PayrollDetailRow|null>(null);
  const [payrollOverrideDraft,setPayrollOverrideDraft]=useState({pph_mode:"employee",pph_manual_amount:0,lateness_mode:"system",lateness_occurrences:0,lateness_manual_amount:0,reason:""});
  const [payrollAdjustmentRow,setPayrollAdjustmentRow]=useState<PayrollDetailRow|null>(null);
  const [payrollSalaryDetailRow,setPayrollSalaryDetailRow]=useState<PayrollDetailRow|null>(null);
  const [payrollFinalValueRow,setPayrollFinalValueRow]=useState<PayrollDetailRow|null>(null);
  const [payrollFinalValueDraft,setPayrollFinalValueDraft]=useState({amount:0,note:""});
  const [zeroPayNoteDrafts,setZeroPayNoteDrafts]=useState<Record<string,string>>({});
  const [zeroPayNoteBusy,setZeroPayNoteBusy]=useState<string|null>(null);
  const [zeroPayNoteMessage,setZeroPayNoteMessage]=useState<Record<string,string>>({});
  const [payrollAdjustmentDraft,setPayrollAdjustmentDraft]=useState({type:"arrears",calculation_mode:"nominal",description:"",amount:0,multiplier:1});
  const [payrollAdjustmentMessage,setPayrollAdjustmentMessage]=useState("");
  const [directorPayrollFinal,setDirectorPayrollFinal]=useState<DirectorPayrollFinal[]>([]);
  const [payrollFinancialLedgers,setPayrollFinancialLedgers]=useState<PayrollFinancialLedgers>({loans:[],deposits:[],deposit_total:0,loan_transactions:[],deposit_transactions:[]});
  const [leaveBalances,setLeaveBalances]=useState<LeaveBalanceResult>({year:new Date().getFullYear(),rows:[]});
  const [leaveBalanceLoading,setLeaveBalanceLoading]=useState(false);
  const [leaveBalanceMessage,setLeaveBalanceMessage]=useState("");
  const [leaveBalanceSearch,setLeaveBalanceSearch]=useState("");
  const [leaveBalanceStatus,setLeaveBalanceStatus]=useState<"active"|"all">("active");
  const [entityBreakdownRunId,setEntityBreakdownRunId]=useState("");
  const [entityBreakdown,setEntityBreakdown]=useState<EntityBreakdownResult|null>(null);
  const [entityBreakdownMessage,setEntityBreakdownMessage]=useState("");
  const [entityBreakdownOpen,setEntityBreakdownOpen]=useState(false);
  const [loanModal,setLoanModal]=useState(false);
  const [depositEditRow,setDepositEditRow]=useState<DepositLedgerRow|null>(null);
  const [depositEditDraft,setDepositEditDraft]=useState({amount_per_period:0,status:"active",start_period:"",note:""});
  const [depositEditMessage,setDepositEditMessage]=useState("");
  const [depositRefundReady,setDepositRefundReady]=useState<DepositRefundCandidate[]>([]);
  const [depositRefundPending,setDepositRefundPending]=useState<DepositRefundCandidate[]>([]);
  const [depositRefundBusy,setDepositRefundBusy]=useState<string|null>(null);
  const [depositRefundMessage,setDepositRefundMessage]=useState("");
  // V17.37: daftar saran penyesuaian saldo deposit (deteksi otomatis berbasis tanggal
  // masuk) + status "Hitung Ulang" per-karyawan di modal Edit Deposit.
  const [depositRecalcSuggestions,setDepositRecalcSuggestions]=useState<DepositRecalcResult[]>([]);
  const [depositRecalcBusy,setDepositRecalcBusy]=useState<string|null>(null);
  const [depositRecalcMessage,setDepositRecalcMessage]=useState("");
  const [depositEditRecalc,setDepositEditRecalc]=useState<DepositRecalcResult|null>(null);
  const [depositEditRecalcBusy,setDepositEditRecalcBusy]=useState(false);
  const [payrollMemoModal,setPayrollMemoModal]=useState(false);
  const [payrollMemoDate,setPayrollMemoDate]=useState("");
  const [payrollMemoBusy,setPayrollMemoBusy]=useState(false);
  const [payrollMemoMessage,setPayrollMemoMessage]=useState("");
  const [loanDraft,setLoanDraft]=useState({
    employee_id:"",principal_amount:0,repayment_type:"installment",
    installment_count:5,installment_amount:0,start_period:"",note:""
  });
  const [selectedPayrollRun, setSelectedPayrollRun] = useState("");
  const [payrollReportMode,setPayrollReportMode]=useState<"transfer"|"pph"|null>(null);
  const [newPayrollModal,setNewPayrollModal]=useState(false);
  const [payrollCreationOptions,setPayrollCreationOptions]=useState<PayrollCreationOption[]>([]);
  const [selectedPayrollPeriod,setSelectedPayrollPeriod]=useState("");
  const [reopenPayrollModal, setReopenPayrollModal] = useState(false);
  const [reopenPayrollReason, setReopenPayrollReason] = useState("");
  const [payrollUnlocked,setPayrollUnlocked]=useState(false);
  const [payrollPin,setPayrollPin]=useState("");
  const [payrollPinMessage,setPayrollPinMessage]=useState("");
  const [changePayrollPinModal,setChangePayrollPinModal]=useState(false);
  const [payrollPinChange,setPayrollPinChange]=useState({current:"",next:"",confirm:""});
  const [payrollAccessManagerModal,setPayrollAccessManagerModal]=useState(false);
  const [payrollReportAccessGrants,setPayrollReportAccessGrants]=useState<{id:string;employee_id:string;employee_name:string;employee_no:string;view_type:string}[]>([]);
  const [payrollAccessBusy,setPayrollAccessBusy]=useState(false);
  const [payrollAccessDraft,setPayrollAccessDraft]=useState({employee_id:"",view_type:"PPH21"});
  const [payrollAccountabilityOpen,setPayrollAccountabilityOpen]=useState(false);
  const [payrollAccountabilityReport,setPayrollAccountabilityReport]=useState<PayrollAccountabilityReport|null>(null);
  const [payrollAccountabilityAttachments,setPayrollAccountabilityAttachments]=useState<PayrollAccountabilityAttachment[]>([]);
  const [payrollAccountabilityBusy,setPayrollAccountabilityBusy]=useState(false);
  const [payrollAccountabilityMessage,setPayrollAccountabilityMessage]=useState("");
  const [payrollAccountabilitySupersededCount,setPayrollAccountabilitySupersededCount]=useState(0);
  const [directorAccountabilityRun,setDirectorAccountabilityRun]=useState<DirectorPayrollFinal|null>(null);
  const [directorAccountabilityRows,setDirectorAccountabilityRows]=useState<AccountabilityRow[]>([]);
  const payrollRosterAutoLoadRef=useRef("");
  useEffect(()=>{
    document.body.classList.remove("payroll-guided-active","payroll-guided-2","payroll-guided-3","payroll-guided-4","payroll-guided-5");
    if(payrollDetails.length===0)return;
    const rank=payrollWorkflowRank(payrollDetails[0]);
    document.body.classList.add("payroll-guided-active",`payroll-guided-${Math.min(rank,5)}`);
  },[payrollDetails.length,payrollDetails[0]?.workflow_step,payrollDetails[0]?.status,payrollRosterPreview.length]);
  function focusPayrollStep(rank:number){
    const selector=rank===2?".payroll-override-panel":rank===3?".payroll-roster-review":rank===4?".payroll-calculate-action":".payroll-preview";
    window.setTimeout(()=>{
      const target=document.querySelector(selector) as HTMLElement|null;
      if(!target)return;
      const header=document.querySelector(".topbar") as HTMLElement|null;
      const offset=(header?.getBoundingClientRect().height||82)+16;
      window.scrollTo({top:Math.max(0,target.getBoundingClientRect().top+window.scrollY-offset),behavior:"smooth"});
      target.focus({preventScroll:true});
    },320);
  }
  async function unlockPayroll(event:FormEvent){
    event.preventDefault();
    setPayrollPinMessage("");
    const{data,error}=await supabase.rpc("verify_payroll_pin",{p_pin:payrollPin});
    if(error||data!==true){setPayrollPinMessage(error?.message||"PIN payroll salah.");return;}
    setPayrollUnlocked(true);setPayrollPin("");
  }
  async function changePayrollPin(event:FormEvent){
    event.preventDefault();setPayrollPinMessage("");
    if(!/^\d{6}$/.test(payrollPinChange.next)){setPayrollPinMessage("PIN baru harus tepat 6 angka.");return;}
    if(payrollPinChange.next!==payrollPinChange.confirm){setPayrollPinMessage("Konfirmasi PIN baru tidak sama.");return;}
    const{error}=await supabase.rpc("change_payroll_pin",{p_current_pin:payrollPinChange.current,p_new_pin:payrollPinChange.next});
    if(error){setPayrollPinMessage(error.message);return;}
    setChangePayrollPinModal(false);setPayrollPinChange({current:"",next:"",confirm:""});setPayrollPinMessage("PIN payroll berhasil diubah.");
  }
  async function movePayrollRevisionStep(step:"copied"|"policy_set"|"roster_checked"|"reviewing"){
    if(!selectedPayrollRun)return;
    const{error}=await supabase.rpc("set_payroll_revision_step",{p_run_id:selectedPayrollRun,p_step:step,p_reason:"Navigasi koreksi payroll oleh HCGA"});
    if(error){setPayrollMessage(error.message);return;}
    setPayrollRosterPreview([]);
    await Promise.all([loadPayrollDetails(selectedPayrollRun),loadPayrollRuns()]);
    focusPayrollStep(step==="copied"?2:step==="policy_set"?3:step==="roster_checked"?4:5);
  }
  async function unvalidatePayroll(){
    if(!selectedPayrollRun)return;
    setSubmitting(true);setPayrollMessage("");
    const{error}=await supabase.rpc("unvalidate_payroll",{p_run_id:selectedPayrollRun,p_reason:"Batalkan validasi oleh HCGA"});
    setSubmitting(false);
    if(error){setPayrollMessage(error.message);return;}
    await Promise.all([loadPayrollDetails(selectedPayrollRun),loadPayrollRuns()]);
    focusPayrollStep(5);
  }
  useEffect(()=>{
    const detail=payrollDetails[0];
    if(activeTab!=="Payroll"||!selectedPayrollRun||detail?.workflow_step!=="policy_set"||payrollRosterPreview.length>0||submitting)return;
    if(payrollRosterAutoLoadRef.current===selectedPayrollRun)return;
    payrollRosterAutoLoadRef.current=selectedPayrollRun;
    void previewPayrollRoster();
  },[activeTab,selectedPayrollRun,payrollDetails[0]?.workflow_step,payrollRosterPreview.length]);
  const [employeeMessage, setEmployeeMessage] = useState("");
  const [selectedEmployee, setSelectedEmployee] = useState<EmployeeRow | null>(
    null,
  );
  const [editEmployee, setEditEmployee] = useState<EmployeeRow | null>(null);
  const [programExclusionReason, setProgramExclusionReason] = useState("");
  const [programExclusionMessage, setProgramExclusionMessage] = useState("");
  const [savingProgramExclusion, setSavingProgramExclusion] = useState(false);
  const [pdfViewer, setPdfViewer] = useState<{ title: string; blobUrl: string; fileName: string } | null>(null);
  const [pdfBusyId, setPdfBusyId] = useState<string | null>(null);
  function closePdfViewer() {
    if (pdfViewer) URL.revokeObjectURL(pdfViewer.blobUrl);
    setPdfViewer(null);
  }
  async function viewEmployeeBiodata(employee: EmployeeRow) {
    setPdfBusyId(employee.id);
    try {
      const blob = await buildBiodataPdfBlob({
        docTitle: "BIODATA KARYAWAN",
        subtitle: `${employee.full_name} · ${employee.employee_no}`,
        sections: [
          {
            heading: "Data Diri",
            fields: [
              ["Nama Lengkap", employee.full_name],
              ["No. Induk Karyawan", employee.employee_no],
              ["NIK", employee.id_number],
              ["NPWP", employee.npwp_number],
              ["Tempat Lahir", employee.birth_place],
              fieldDate("Tanggal Lahir", employee.birth_date),
              ["Jenis Kelamin", employee.gender === "male" ? "Laki-laki" : employee.gender === "female" ? "Perempuan" : employee.gender],
              ["Status Pernikahan", employee.marital_status],
              ["Pendidikan Akhir", employee.education_level],
              ["Alamat", employee.address],
            ],
          },
          {
            heading: "Kontak",
            fields: [
              ["No. HP", employee.mobile_phone],
              ["Email Kantor", employee.work_email],
              ["Email Pribadi", employee.personal_email],
              ["Kontak Darurat", employee.emergency_contact_name],
              ["No. Telepon Darurat", employee.emergency_contact_phone],
            ],
          },
          {
            heading: "Kepegawaian",
            fields: [
              ["Perusahaan", employee.company],
              ["Jabatan", employee.position],
              ["Departemen", employee.department],
              ["Divisi", employee.division],
              ["Lokasi Kerja", employee.work_location],
              ["Jenis Kepegawaian", employee.employment_type],
              ["Hubungan Kerja", employee.employment_relationship === "pkwtt" ? "PKWTT" : employee.employment_relationship === "pkwt" ? "PKWT" : employee.employment_relationship],
              ["Status", employee.status === "active" ? "Aktif" : employee.status === "inactive" ? "Nonaktif" : "Cuti"],
              fieldDate("Tanggal Bergabung", employee.join_date),
              fieldDate("Tanggal Nonaktif", employee.inactive_date),
              fieldDate("Mulai Kontrak", employee.contract_start),
              fieldDate("Akhir Kontrak", employee.contract_end),
              ["Kode PTKP", employee.ptkp_code],
              ["Golongan/Grade", employee.grade],
            ],
          },
          {
            heading: "Rekening & BPJS",
            fields: [
              ["Nama Bank", employee.bank_name],
              ["No. Rekening", employee.bank_account_no],
              ["Atas Nama", employee.bank_account_name],
              ["BPJS Kesehatan", employee.bpjs_health],
              ["BPJS Ketenagakerjaan", employee.bpjs_employment],
            ],
          },
        ],
        footerNote: "Dokumen ini dihasilkan otomatis dari data yang tersimpan di menu Karyawan. Perubahan data harus dilakukan melalui menu tersebut.",
      });
      const url = URL.createObjectURL(blob);
      setPdfViewer({ title: `Biodata — ${employee.full_name}`, blobUrl: url, fileName: `Biodata_${employee.full_name.replace(/\s+/g, "_")}.pdf` });
    } catch (e) {
      window.alert(e instanceof Error ? e.message : "Gagal menyiapkan PDF biodata.");
    } finally {
      setPdfBusyId(null);
    }
  }
  async function printLeaveCard(row: LeaveBalanceRow) {
    setPdfBusyId(row.employee_id);
    try {
      const timeout = new Promise<never>((_, reject) =>
        window.setTimeout(() => reject(new Error("Waktu habis. Periksa koneksi internet lalu coba lagi.")), 20000),
      );
      const { data, error } = await Promise.race([
        supabase.rpc("get_employee_leave_card", {
          p_employee_id: row.employee_id,
          p_year: leaveBalances.year,
        }),
        timeout,
      ]);
      if (error) throw error;
      const card = data as {
        employee: {
          employee_id: string;
          employee_no: string;
          full_name: string;
          id_number: string | null;
          position: string | null;
          company: string | null;
          department: string | null;
          join_date: string | null;
          employee_status: string | null;
        };
        year: number;
        kuota_tahunan: number;
        sisa_cuti_awal: number;
        entries: Array<{
          no: number;
          tanggal_pengajuan: string | null;
          jenis: string;
          mulai: string | null;
          selesai: string | null;
          lama: number | string;
          sisa_kuota: number | string | null;
          keterangan: string | null;
          status: string;
        }>;
      };
      const statusLabel: Record<string, string> = {
        pending: "Diajukan",
        submitted: "Diajukan",
        expired: "Kadaluarsa",
        cancelled: "Dibatalkan",
      };
      const entries: KartuKendaliEntry[] = (card.entries || []).map((e) => {
        const isApproved = e.status === "approved" || e.status === "disetujui";
        const isRejected = e.status === "rejected";
        const statusCode: "approved" | "rejected" | "other" = isApproved ? "approved" : isRejected ? "rejected" : "other";
        // Untuk status yang belum final (menunggu/kadaluarsa/dibatalkan), kolom
        // Paraf dibiarkan kosong (perlu paraf manual), jadi jenis permohonan
        // diberi keterangan singkat di sini supaya tetap jelas kenapa kosong.
        // Untuk disetujui/ditolak cukup simbol centang/silang di kolom Paraf.
        const suffix = statusCode === "other" ? statusLabel[e.status] : "";
        return {
          no: e.no,
          tglPengajuan: e.tanggal_pengajuan,
          jenisPermohonan: suffix ? `${e.jenis} (${suffix})` : e.jenis,
          mulai: e.mulai,
          selesai: e.selesai,
          lamaHari: e.lama,
          sisaCuti: e.sisa_kuota,
          keterangan: e.keterangan || "-",
          statusCode,
        };
      });
      const pdfTimeout = new Promise<never>((_, reject) =>
        window.setTimeout(() => reject(new Error("Gagal memuat komponen PDF (waktu habis). Periksa koneksi internet lalu coba lagi.")), 20000),
      );
      const blob = await Promise.race([
        buildKartuKendaliPdfBlob({
          namaKaryawan: card.employee.full_name,
          jabatan: card.employee.position || "-",
          nik: card.employee.id_number || card.employee.employee_no || "-",
          departemen: card.employee.department || card.employee.company || "-",
          statusPegawai: card.employee.employee_status || "-",
          mulaiKerja: card.employee.join_date,
          tahunBerjalan: card.year,
          hakCutiTahun: card.kuota_tahunan,
          sisaCutiAwal: card.sisa_cuti_awal,
          entries,
        }),
        pdfTimeout,
      ]);
      const url = URL.createObjectURL(blob);
      setPdfViewer({
        title: `Kartu Kendali — ${card.employee.full_name}`,
        blobUrl: url,
        fileName: `Kartu_Kendali_${card.employee.full_name.replace(/\s+/g, "_")}_${card.year}.pdf`,
      });
    } catch (e) {
      window.alert(e instanceof Error ? e.message : "Gagal menyiapkan kartu kendali karyawan.");
    } finally {
      setPdfBusyId(null);
    }
  }
  const [accounts, setAccounts] = useState<AccountRow[]>([]);
  const [accountSearch, setAccountSearch] = useState("");
  const [accountLinkFilter, setAccountLinkFilter] = useState<"all" | "linked" | "unlinked">("all");
  const [profileReviews, setProfileReviews] = useState<ProfileReviewRow[]>([]);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [reviewMissing, setReviewMissing] = useState<Record<string, string>>({});
  const [reportingLines, setReportingLines] = useState<ReportingLineRow[]>([]);
  const [tasks, setTasks] = useState<EmployeeTaskRow[]>([]);
  const [taskModal, setTaskModal] = useState(false);
  const [taskDraft, setTaskDraft] = useState({ assignee_id: "", title: "", description: "", priority: "normal", due_at: "" });
  const [taskProgress, setTaskProgress] = useState<Record<string, number>>({});
  const [taskNotes, setTaskNotes] = useState<Record<string, string>>({});
  const [taskMessage, setTaskMessage] = useState("");
  const [announcements, setAnnouncements] = useState<AnnouncementRow[]>([]);
  const [announcementModal, setAnnouncementModal] = useState(false);
  const [announcementMessage, setAnnouncementMessage] = useState("");
  const [announcementDepartments, setAnnouncementDepartments] = useState<ReferenceOption[]>([]);
  const [announcementDraft, setAnnouncementDraft] = useState({ title:"", content:"", announcement_type:"announcement", document_no:"", target_type:"all" as "all"|"company"|"department", target_id:"", important:false, published_at:"", expires_at:"" });
  const [announcementFile,setAnnouncementFile]=useState<File|null>(null);
  const [announcementUseExistingNo,setAnnouncementUseExistingNo]=useState(false);
  const [announcementPreview,setAnnouncementPreview]=useState<AnnouncementRow|null>(null);
  const [announcementAttachmentUrl,setAnnouncementAttachmentUrl]=useState("");
  const [showDashboardSalary,setShowDashboardSalary]=useState(false);
  const [employeeBirthdays,setEmployeeBirthdays]=useState<Array<{employee_id:string;full_name:string;employee_no:string;is_me:boolean}>>([]);
  const [employeeClock,setEmployeeClock]=useState(()=>new Date());
  const [checkoutMessage,setCheckoutMessage]=useState("");
  const [checkinMessage,setCheckinMessage]=useState("");
  const [accountModal, setAccountModal] = useState(false);
  const [accountEmployeeId, setAccountEmployeeId] = useState("");
  const [accountRole, setAccountRole] = useState<"employee" | "function_admin" | "director">("employee");
  const [accountPassword, setAccountPassword] = useState("");
  const [accountEmployeeLinks, setAccountEmployeeLinks] = useState<Record<string,string>>({});
  const [fingerprintDrafts, setFingerprintDrafts] = useState<Record<string,string>>({});
  const [emailEditDrafts, setEmailEditDrafts] = useState<Record<string,string>>({});
  const [accountActionMessage, setAccountActionMessage] = useState<Record<string,string>>({});
  const [savingAccountEmail, setSavingAccountEmail] = useState<string | null>(null);
  const [resettingPassword, setResettingPassword] = useState<string | null>(null);
  const [revealedCredential, setRevealedCredential] = useState<{full_name:string; login_email:string; temporary_password:string; is_new_account:boolean; warning:string|null} | null>(null);
  const [portalMode, setPortalMode] = useState<"admin" | "employee">("admin");
  const currentUserIdRef = useRef<string | null>(null);
  const authGenerationRef = useRef(0);
  const [userRoles, setUserRoles] = useState<UserRole[]>([]);
  const [directorWorkspace,setDirectorWorkspace]=useState<DirectorWorkspace|null>(null);
  const [directorPeriod,setDirectorPeriod]=useState("");
  const [directorKpiFilter,setDirectorKpiFilter]=useState("all");
  const [directorStageTip,setDirectorStageTip]=useState<string|null>(null);
  const [directorMessage,setDirectorMessage]=useState("");
  const [hcgaCommandSummary,setHcgaCommandSummary]=useState<HcgaCommandSummary|null>(null);
  const [essDashboard, setEssDashboard] = useState<EssDashboard | null>(null);
  const [myFleetAccess, setMyFleetAccess] = useState(false);
  const [myPayrollReportAccess, setMyPayrollReportAccess] = useState<string[]>([]);
  const [payslips, setPayslips] = useState<PayslipRow[]>([]);
  const [selectedPayslipId, setSelectedPayslipId] = useState("");
  const [showPayslipAmount, setShowPayslipAmount] = useState(false);
  const [payslipMessage, setPayslipMessage] = useState("");
  const [kpiUnreadCount, setKpiUnreadCount] = useState(0);
  const [essLoading, setEssLoading] = useState(false);
  const [essMessage, setEssMessage] = useState("");
  const [essProfileDraft, setEssProfileDraft] = useState<Partial<EmployeeRow>>({});
  const [essProfileDirty,setEssProfileDirty]=useState(false);
  const essAddressPayloadRef = useRef<null | (() => { ktp: EmployeeAddress; domicile: EmployeeAddress; valid: boolean })>(null);
  const [essAddressProgress, setEssAddressProgress] = useState(0);
  const [myAttendanceRows, setMyAttendanceRows] = useState<MyAttendanceRow[]>([]);
  const [myAttendancePeriods,setMyAttendancePeriods]=useState<MyAttendancePeriod[]>([]);
  const [myAttendancePeriodStart, setMyAttendancePeriodStart] = useState(()=>{const now=new Date(),d=new Date(now.getFullYear(),now.getMonth()-(now.getDate()<26?1:0),26);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`});
  const [settingsMessage, setSettingsMessage] = useState("");
  const [settingsPassword, setSettingsPassword] = useState({password:"",confirm:""});
  const [settingsEmail, setSettingsEmail] = useState("");
  const [chatOpen,setChatOpen]=useState(false),[chatCoworkers,setChatCoworkers]=useState<ChatCoworker[]>([]),[chatPeer,setChatPeer]=useState<ChatCoworker|null>(null),[chatMessages,setChatMessages]=useState<ChatMessage[]>([]),[chatBody,setChatBody]=useState(""),[onlineEmployeeIds,setOnlineEmployeeIds]=useState<string[]>([]);
  const [chatPosition,setChatPosition]=useState<{x:number;y:number}|null>(null); const chatDragRef=useRef<{dx:number;dy:number}|null>(null); const chatRootRef=useRef<HTMLDivElement|null>(null);
  useEffect(()=>{const close=(event:PointerEvent)=>{if(chatOpen&&chatRootRef.current&&!chatRootRef.current.contains(event.target as Node))setChatOpen(false)};document.addEventListener("pointerdown",close);return()=>document.removeEventListener("pointerdown",close)},[chatOpen]);
  const [attendanceDate, setAttendanceDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [attendanceRows, setAttendanceRows] = useState<AttendanceRow[]>([]);
  const attendanceReportRequestRef=useRef(0);
  const [manualModal, setManualModal] = useState(false);
  const [manualEntry, setManualEntry] = useState({
    employee_id: "",
    attendance_date: new Date().toISOString().slice(0,10),
    end_date: new Date().toISOString().slice(0,10),
    first_in: "",
    last_out: "",
    status: "present",
    reason: "",
    duty_in: false,
    duty_out: false,
  });
  const [manualExisting,setManualExisting]=useState<AttendanceRow|null>(null);
  const [manualLoading,setManualLoading]=useState(false);
  const [manualEmployeeStatus,setManualEmployeeStatus]=useState<"active"|"inactive"|"all">("active");
  const [manualSuccess,setManualSuccess]=useState("");
  const [attendanceMessage, setAttendanceMessage] = useState("");
  const [quickFixEmployeeId,setQuickFixEmployeeId]=useState("");
  const [quickFixOpenDate,setQuickFixOpenDate]=useState<string|null>(null);
  const [quickFixDraft,setQuickFixDraft]=useState({first_in:"",last_out:"",status:"present"});
  const [quickFixSaving,setQuickFixSaving]=useState(false);
  const [quickFixMessage,setQuickFixMessage]=useState("");
  function freshManualEntry(){const today=new Date().toISOString().slice(0,10);return{employee_id:"",attendance_date:today,end_date:today,first_in:"",last_out:"",status:"present",reason:"",duty_in:false,duty_out:false}}
  function openFreshManualAttendance(){setManualExisting(null);setManualSuccess("");setManualEntry(freshManualEntry());setManualModal(true)}
  function closeManualAttendance(){setManualModal(false);setManualExisting(null);setManualLoading(false);setManualSuccess("");setManualEntry(freshManualEntry())}
  useEffect(()=>{
    if(!manualModal||!manualEntry.employee_id||!manualEntry.attendance_date){setManualExisting(null);return}
    let cancelled=false;setManualLoading(true);
    void supabase.from("attendance_daily_directory").select("id,employee_id,attendance_date,first_in,last_out,status,late_minutes,early_leave_minutes,worked_minutes,payable_day,calculation_note,employee_no,full_name,position,work_location,shift_code,shift_name,employee_marker").eq("employee_id",manualEntry.employee_id).eq("attendance_date",manualEntry.attendance_date).maybeSingle().then(({data,error})=>{
      if(cancelled)return;setManualLoading(false);
      if(error){setAttendanceMessage(error.message);return}
      const row=(data as AttendanceRow|null)??null;setManualExisting(row);
      const time=(value:string|null|undefined)=>value?new Date(value).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit",hour12:false}):"";
      setManualEntry(current=>({...current,end_date:current.attendance_date,first_in:time(row?.first_in),last_out:time(row?.last_out),status:row?.status??"present",reason:row?"Koreksi absensi manual oleh HCGA":"Input absensi manual oleh HCGA",duty_in:Boolean(row?.calculation_note?.includes("DINAS MASUK")),duty_out:Boolean(row?.calculation_note?.includes("DINAS PULANG"))}));
    });
    return()=>{cancelled=true};
  },[manualModal,manualEntry.employee_id,manualEntry.attendance_date]);
  const [attendanceSection, setAttendanceSection] = useState<
    "home" | "report" | "shift" | "settings" | "leave-balance" | "quick-fix"
  >("home");
  const [reportMode, setReportMode] = useState<"daily" | "monthly">("daily");
  const [reportMonth, setReportMonth] = useState(
    new Date().toISOString().slice(0, 7),
  );
  const [reportEmployee, setReportEmployee] = useState("all");
  const [reportFrom, setReportFrom] = useState(
    new Date(new Date().getFullYear(), new Date().getMonth(), 1)
      .toISOString()
      .slice(0, 10),
  );
  const [reportTo, setReportTo] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [reportEmployees, setReportEmployees] = useState<string[]>([]);
  const [shifts, setShifts] = useState<ShiftRow[]>([]);
  const [weeklyPatterns,setWeeklyPatterns]=useState<WeeklyPatternRow[]>([]);
  const [weeklyPatternDays,setWeeklyPatternDays]=useState<WeeklyPatternDayRow[]>([]);
  const [patternAssignments,setPatternAssignments]=useState<PatternAssignmentRow[]>([]);
  const [scheduleOverrides,setScheduleOverrides]=useState<ScheduleOverrideRow[]>([]);
  const [shiftWorkspaceTab,setShiftWorkspaceTab]=useState<"times"|"patterns"|"placement"|"override">("times");
  const [patternForm,setPatternForm]=useState({code:"",name:"",description:"",days:[1,2,3,4,5,6,7].map(weekday=>({weekday,shift_id:"",is_off:weekday===7}))});
  const [selectedScheduleEmployees,setSelectedScheduleEmployees]=useState<string[]>([]);
  const [patternPlacement,setPatternPlacement]=useState({pattern_id:"",calendar_id:"",effective_from:new Date().toISOString().slice(0,10),effective_until:""});
  const [scheduleOverride,setScheduleOverride]=useState({start_date:new Date().toISOString().slice(0,10),end_date:new Date().toISOString().slice(0,10),shift_id:"",is_off:false,reason:""});
  const [calendars, setCalendars] = useState<CalendarRow[]>([]);
  const [periods, setPeriods] = useState<PeriodRow[]>([]);
  const [workPeriodKey, setWorkPeriodKey] = useState("");
  const [periodModal, setPeriodModal] = useState(false);
  const [selectedPeriodId, setSelectedPeriodId] = useState("");
  const [operationalDays, setOperationalDays] = useState<OperationalDayRow[]>([]);
  const [newPeriodMonth, setNewPeriodMonth] = useState(new Date().toISOString().slice(0, 7));
  const periodChoices = periods.reduce<Array<{ key: string; label: string; start_date: string; end_date: string; representative_id: string }>>((choices, period) => {
    const key = `${period.start_date}|${period.end_date}`;
    if (!choices.some((choice) => choice.key === key)) {
      choices.push({
        key,
        label: formatPeriodLabel(period.start_date, period.end_date),
        start_date: period.start_date,
        end_date: period.end_date,
        representative_id: period.id,
      });
    }
    return choices;
  }, []);
  const activeWorkPeriod = periodChoices.find((period) => period.key === workPeriodKey);
  const localDateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const monthlyPeriodOptions = Array.from({ length: 12 }, (_, index) => {
    const year = new Date().getFullYear();
    const monthStart = new Date(year, index, 1);
    const start = new Date(year, index - 1, 26);
    const end = new Date(year, index, 25);
    const startDate = localDateKey(start);
    const endDate = localDateKey(end);
    const opened = periods.some((period) => period.start_date === startDate && period.end_date === endDate);
    const eligible = new Date().toISOString().slice(0, 10) >= startDate;
    return {
      value: `${year}-${String(index + 1).padStart(2, "0")}`,
      label: monthStart.toLocaleDateString("id-ID", { month: "long", year: "numeric" }),
      startDate,
      endDate,
      opened,
      eligible,
      status: opened ? "Sudah dibuka" : eligible ? "Siap dibuka" : "Belum dapat dibuka",
    };
  });
  const selectedNewPeriod = monthlyPeriodOptions.find((period) => period.value === newPeriodMonth);
  const [shiftModal, setShiftModal] = useState(false);
  const [editingShift, setEditingShift] = useState<ShiftRow | null>(null);
  const [newShift, setNewShift] = useState({
    code: "",
    name: "",
    start_time: "08:00",
    end_time: "17:00",
    late_tolerance_minutes: 10,
    break_minutes: 60,
  });
  const [shiftEdit, setShiftEdit] = useState({
    name: "",
    start_time: "08:00",
    end_time: "17:00",
    late_tolerance_minutes: 10,
    break_minutes: 60,
    effective_from: new Date().toISOString().slice(0, 10),
    recalculate_existing: true,
    recalculate_from: "",
    recalculate_to: "",
  });
  const [assignment, setAssignment] = useState({
    employee_id: "",
    shift_id: "",
    calendar_id: "",
    effective_from: new Date().toISOString().slice(0, 10),
  });
  const [correctionRow, setCorrectionRow] = useState<AttendanceRow | null>(
    null,
  );
  const [correction, setCorrection] = useState({
    first_in: "",
    last_out: "",
    status: "present",
    reason: "",
  });
  const [essCorrection, setEssCorrection] = useState({
    date: new Date().toISOString().slice(0, 10),
    first_in: "",
    last_out: "",
    status: "present",
    reason: "",
  });

  function clearUserScopedState() {
    setActiveTab("Beranda");
    setPortalMode("admin");
    setUserRoles([]);
    setAccounts([]);
    setProfileReviews([]);
    setReportingLines([]);
    setTasks([]);
    setAnnouncements([]);
    setEmployees([]);
    setRequests([]);
    setRequestTypes([]);
    setEssDashboard(null);
    setDirectorWorkspace(null);
    setDirectorPeriod("");
    setDirectorMessage("");
    setKpiUnreadCount(0);
    setEssProfileDraft({});
    setEssMessage("");
    setRequestMessage("");
    setMustChangePassword(false);
    setSecurityIdentity(null);
  }
  async function activateSession(nextUser: User | null) {
    // Fungsi ini dipanggil ulang setiap ada perubahan status auth Supabase --
    // termasuk saat token direfresh secara diam-diam. Kalau user yang login
    // TETAP SAMA seperti sebelumnya (bukan login baru / logout), ini murni
    // validasi ulang di latar belakang: jangan tampilkan layar login /
    // mengosongkan data dashboard yang sudah dimuat, supaya tidak terlihat
    // seperti "logout" tiap kali validasi ulang berjalan.
    const previousUserId = currentUserIdRef.current;
    const isRevalidation = !!(nextUser && previousUserId && nextUser.id === previousUserId);
    const generation = ++authGenerationRef.current;
    currentUserIdRef.current = nextUser?.id ?? null;
    if (!isRevalidation) {
      clearUserScopedState();
      // Jangan pernah membawa password login sementara ke formulir pembuatan
      // password pribadi setelah autentikasi berhasil.
      setPassword("");
      setConfirmPassword("");
      setShowPassword(false);
      setUser(null);
    }
    if (!nextUser) {
      setChecking(false);
      return;
    }
    if (!isRevalidation) setChecking(true);
    await supabase.rpc("claim_employee_account");
    if (generation !== authGenerationRef.current || currentUserIdRef.current !== nextUser.id) return;
    const { data: securityState, error: securityError } = await supabase
      .from("app_users")
      .select("must_change_password,status,employee_id")
      .eq("user_id", nextUser.id)
      .maybeSingle();
    if (generation !== authGenerationRef.current || currentUserIdRef.current !== nextUser.id) return;
    if (securityError) {
      // Gangguan jaringan/API sesaat saat memvalidasi ulang sesi yang SUDAH
      // aktif -- JANGAN paksa logout karena ini kemungkinan besar cuma
      // masalah koneksi sesaat, bukan sesi yang benar-benar berakhir.
      // Sesi yang sedang berjalan dibiarkan apa adanya; validasi berikutnya
      // (refresh token / pemeriksaan berkala) akan mencoba lagi.
      if (!isRevalidation) setChecking(false);
      return;
    }
    if (securityState?.status !== "active") {
      setMessage("Akun belum aktif. Hubungi HCGA.");
      await supabase.auth.signOut({ scope: "local" });
      currentUserIdRef.current = null;
      setUser(null);
      setChecking(false);
      return;
    }
    // Auth menjadi sumber email login. Master karyawan baru disinkronkan setelah
    // Supabase menyelesaikan verifikasi perubahan email.
    await supabase.rpc("sync_my_verified_email");
    const internalLogin = String(nextUser.email || "").endsWith("@auth.ass.armada.internal");
    let identity = {full_name:String(nextUser.user_metadata?.full_name || "Pengguna"),employee_no:"-",login_id:internalLogin?String(nextUser.email||"").split("@")[0]:String(nextUser.email||"-"),is_username_login:internalLogin};
    if (securityState.employee_id) {
      const {data: employeeIdentity}=await supabase.from("employees").select("full_name,employee_no").eq("id",securityState.employee_id).maybeSingle();
      if(employeeIdentity) identity={...identity,full_name:employeeIdentity.full_name,employee_no:employeeIdentity.employee_no};
    }
    setSecurityIdentity(identity);
    setMustChangePassword(Boolean(securityState.must_change_password));
    setUser(nextUser);
    setChecking(false);
  }
  async function secureSignOut() {
    ++authGenerationRef.current;
    currentUserIdRef.current = null;
    clearUserScopedState();
    setUser(null);
    setChecking(false);
    await supabase.auth.signOut({ scope: "local" });
  }
  async function changeDashboardGreeting() {
    if (!user) return;
    const fallback = String(
      user.user_metadata.preferred_name
      || essDashboard?.profile?.full_name?.split(" ")[0]
      || user.user_metadata.full_name?.split(" ")[0]
      || user.email?.split("@")[0]
      || "Pengguna"
    );
    const requested = window.prompt("Nama sapaan yang tampil di dashboard:", fallback);
    if (requested === null) return;
    const preferredName = requested.trim().replace(/\s+/g, " ").slice(0, 40);
    if (!preferredName) {
      setMessage("Nama sapaan tidak boleh kosong.");
      return;
    }
    const { data, error } = await supabase.auth.updateUser({ data: { preferred_name: preferredName } });
    if (error) {
      setMessage(error.message);
      return;
    }
    if (data.user) setUser(data.user);
    setMessage(`Nama sapaan dashboard diubah menjadi ${preferredName}.`);
  }
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => void activateSession(data.session?.user ?? null));
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") setRecoveryMode(true);
      if (event === "SIGNED_OUT") {
        // Refresh token Supabase sekali-pakai: kalau ada beberapa tab terbuka
        // untuk sesi yang sama dan kebetulan me-refresh nyaris bersamaan, tab
        // yang "kalah" bisa menerima event SIGNED_OUT palsu padahal sesinya
        // sendiri baru saja berhasil diperbarui oleh tab lain. Cek ulang dulu
        // (beri jeda sedikit supaya penulisan sesi baru dari tab lain sempat
        // tersinkron) sebelum benar-benar menganggap sesi ini berakhir --
        // supaya tidak logout keliru hanya karena buka beberapa tab sekaligus.
        window.setTimeout(async () => {
          const { data: recheck } = await supabase.auth.getSession();
          void activateSession(recheck.session?.user ?? null);
        }, 400);
        return;
      }
      if ((session?.user?.id ?? null) === currentUserIdRef.current) return;
      window.setTimeout(() => void activateSession(session?.user ?? null), 0);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  // Deteksi versi baru di server tanpa perlu refresh manual. Dicek berkala
  // dan setiap kali tab kembali aktif (misal setelah lama dibiarkan terbuka),
  // supaya tab lama tidak terus menampilkan versi yang sudah usang.
  // Hanya aktif untuk sesi yang SUDAH login -- di layar login tidak boleh
  // memaksa reload karena akan mengganggu orang yang sedang mengetik password
  // (password terhapus setiap reload). Ada juga penjaga anti-loop supaya tidak
  // reload berulang-ulang kalau ada lapisan cache lain yang belum sinkron.
  useEffect(() => {
    let stopped = false;
    async function checkVersion() {
      try {
        if (!currentUserIdRef.current) return;
        const response = await fetch(`/version.txt?_=${Date.now()}`, { cache: "no-store" });
        if (!response.ok) return;
        const serverVersion = (await response.text()).trim();
        if (stopped || !serverVersion || serverVersion === APP_VERSION) return;
        const lastReload = Number(window.sessionStorage.getItem("armada-version-reload-at") || "0");
        if (Date.now() - lastReload < 3 * 60 * 1000) return;
        window.sessionStorage.setItem("armada-version-reload-at", String(Date.now()));
        window.localStorage.setItem(
          "armada-session-notice",
          "Sistem telah diperbarui ke versi terbaru. Silakan login kembali.",
        );
        setMessage("Sistem diperbarui, akan keluar otomatis dalam beberapa detik...");
        window.setTimeout(() => {
          void supabase.auth.signOut({ scope: "local" }).finally(() => window.location.reload());
        }, 5000);
      } catch {
        // Abaikan kegagalan jaringan sesaat; percobaan berikutnya akan mencoba lagi.
      }
    }
    void checkVersion();
    const interval = window.setInterval(checkVersion, 90000);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") void checkVersion();
    });
    return () => {
      stopped = true;
      window.clearInterval(interval);
    };
  }, []);
  // Logout otomatis setelah 5 jam tanpa aktivitas sama sekali, khusus saat
  // sudah login. Aktivitas apa pun (klik, ketik, geser, sentuh) mereset hitungan.
  useEffect(() => {
    if (!user) return;
    const idleLimitMs = 5 * 60 * 60 * 1000;
    let lastActivity = Date.now();
    const markActive = () => { lastActivity = Date.now(); };
    const events: Array<keyof DocumentEventMap> = ["mousedown", "mousemove", "keydown", "touchstart", "scroll"];
    events.forEach((eventName) => document.addEventListener(eventName, markActive, { passive: true }));
    const interval = window.setInterval(() => {
      if (Date.now() - lastActivity < idleLimitMs) return;
      window.localStorage.setItem(
        "armada-session-notice",
        "Sesi berakhir karena tidak ada aktivitas selama 5 jam. Silakan login kembali.",
      );
      void secureSignOut();
    }, 60000);
    return () => {
      events.forEach((eventName) => document.removeEventListener(eventName, markActive));
      window.clearInterval(interval);
    };
  }, [user]);
  useEffect(() => {
    const notice = window.localStorage.getItem("armada-session-notice");
    if (notice) {
      setMessage(notice);
      window.localStorage.removeItem("armada-session-notice");
    }
  }, []);
  useEffect(()=>{
    if(!user)return;
    try{
      const saved=window.localStorage.getItem(`armada-dashboard-shortcuts:${user.id}`);
      if(saved){const parsed=JSON.parse(saved);if(Array.isArray(parsed))setDashboardShortcuts(parsed);}
    }catch{}
  },[user?.id]);
  useEffect(()=>{
    if(!profileMenuOpen)return;
    const closeProfileMenu=(event:MouseEvent)=>{
      const target=event.target as HTMLElement|null;
      if(!target?.closest(".profile-menu-shell"))setProfileMenuOpen(false);
    };
    document.addEventListener("mousedown",closeProfileMenu);
    return()=>document.removeEventListener("mousedown",closeProfileMenu);
  },[profileMenuOpen]);
  useEffect(()=>{
    if(!openNavGroup)return;
    const closeNavGroup=(event:MouseEvent)=>{
      const target=event.target as HTMLElement|null;
      // Panel di mobile di-portal ke document.body, jadi bukan lagi descendant
      // dari .nav-group -- harus dicek terpisah juga sebagai "di dalam".
      if(!target?.closest(".nav-group") && !target?.closest(".nav-group-panel"))setOpenNavGroup(null);
    };
    document.addEventListener("mousedown",closeNavGroup);
    return()=>document.removeEventListener("mousedown",closeNavGroup);
  },[openNavGroup]);

  useEffect(() => {
    if (!user) return;
    setEmployeeLoading(true);
    const userId = user.id;
    supabase
      .from("employee_directory")
      .select("*")
      .order("employee_no")
      .then(({ data }) => {
        if (currentUserIdRef.current !== userId) return;
        setEmployees((data as EmployeeRow[] | null) ?? []);
        setEmployeeLoading(false);
      });
  }, [user]);
  useEffect(() => { if (user) void loadPayrollRuns(); }, [user]);

  async function loadRequests() {
    const userId = currentUserIdRef.current;
    const [{ data: types }, { data: requestRows }] = await Promise.all([
      supabase
        .from("request_types")
        .select("code,name,description,icon_code,sla_hours")
        .order("name"),
      supabase
        .from("request_directory")
        .select("*")
        .order("submitted_at", { ascending: false }),
    ]);
    if (currentUserIdRef.current === userId) {
      setRequestTypes((types as RequestType[] | null) ?? []);
      setRequests((requestRows as ServiceRequest[] | null) ?? []);
    }
  }
  async function loadDirectorWorkspace(periodId?:string){
    const {data,error}=await supabase.rpc("get_director_dashboard",{p_period_id:periodId||null});
    if(error){setDirectorMessage(`Dashboard Direktur belum dapat dimuat: ${error.message}`);return;}
    const workspace=data as DirectorWorkspace;
    setDirectorWorkspace(workspace);
    setDirectorMessage("");
    if(!periodId&&workspace.selected_period_id&&directorPeriod!==workspace.selected_period_id)setDirectorPeriod(workspace.selected_period_id);
    else if(!directorPeriod&&workspace.periods?.length)setDirectorPeriod(workspace.periods[0].id);
  }
  async function loadHcgaCommandSummary(){
    const{data,error}=await supabase.rpc("get_hcga_command_summary");
    if(error)return;
    setHcgaCommandSummary(data as HcgaCommandSummary);
  }
  async function loadDirectorPayrollFinal(){
    const{data,error}=await supabase.rpc("get_director_payroll_final");
    if(error){setDirectorMessage(`Ringkasan payroll final belum dapat dimuat: ${error.message}`);return}
    setDirectorPayrollFinal(((data as DirectorPayrollFinal[]|null)??[]).map(row=>({...row,employee_count:Number(row.employee_count),gross_total:Number(row.gross_total),deduction_total:Number(row.deduction_total),pph21_total:Number(row.pph21_total),net_total:Number(row.net_total)})));
  }
  async function loadActionCenter(){
    const [{data:leave},{data:notice},{data:workflow}]=await Promise.all([
      supabase.rpc("get_my_leave_summary",{p_year:new Date().getFullYear()}),
      supabase.rpc("get_my_notifications"),
      supabase.rpc("get_leave_workflow_workspace")
    ]);
    if(leave)setLeaveSummary(leave as LeaveSummary);
    setNotifications((notice as ArmadaNotification[]|null)??[]);
    if(workflow)setLeaveWorkflow(workflow as LeaveWorkflowWorkspace);
  }
  // V15.93 fix: badge notifikasi lonceng/tab tidak pernah berkurang karena frontend
  // tidak pernah memanggil RPC mark_*_notifications_read yang sebenarnya sudah ada
  // di database. Dua fungsi ini menandai notifikasi terkait sebagai sudah dibaca lalu
  // menyegarkan hitungan badge, dipanggil saat lonceng/menu terkait benar-benar dibuka.
  async function markAllNotificationsRead(){
    await supabase.rpc("mark_my_notifications_read");
    await loadActionCenter();
  }
  async function markLayananSayaNotificationsRead(){
    await supabase.rpc("mark_layanan_saya_notifications_read");
    await loadActionCenter();
  }

  async function loadProfileReviews() {
    const userId = currentUserIdRef.current;
    const { data, error } = await supabase.rpc("get_profile_review_inbox");
    if (currentUserIdRef.current !== userId) return;
    setProfileReviews(error ? [] : ((data as ProfileReviewRow[] | null) ?? []));
    if (error && userRoles.some((role) => role.role === "super_admin" || (role.role === "function_admin" && role.function_code === "HCGA"))) {
      setRequestMessage(`Inbox verifikasi profil belum dapat dimuat: ${error.message}`);
    }
  }
  async function loadTaskWorkspace() {
    const userId = currentUserIdRef.current;
    const { data, error } = await supabase.rpc("get_my_task_workspace");
    if (currentUserIdRef.current !== userId) return;
    const workspace = data as { reporting_lines?: ReportingLineRow[]; tasks?: EmployeeTaskRow[] } | null;
    setReportingLines(error ? [] : (workspace?.reporting_lines ?? []).filter((row) => row.status === "active"));
    setTasks(error ? [] : (workspace?.tasks ?? []));
    if (error) setTaskMessage(`Inbox tugas belum dapat dimuat: ${error.message}`);
  }
  async function loadAnnouncements() {
    const userId=currentUserIdRef.current;
    const {data,error}=await supabase.rpc("get_my_announcements");
    if(currentUserIdRef.current!==userId) return;
    setAnnouncements(error?[]:((data as AnnouncementRow[]|null)??[]));
    if(error) setAnnouncementMessage(`Pengumuman belum dapat dimuat: ${error.message}`);
  }
  async function createAnnouncement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();setSubmitting(true);setAnnouncementMessage("Menerbitkan pengumuman");
    let attachmentPath:string|null=null;
    if(announcementFile){const safe=announcementFile.name.replace(/[^a-zA-Z0-9._-]/g,"-");attachmentPath=`${new Date().getFullYear()}/${crypto.randomUUID()}-${safe}`;const upload=await supabase.storage.from("announcement-files").upload(attachmentPath,announcementFile,{contentType:announcementFile.type,upsert:false});if(upload.error){setAnnouncementMessage(`Lampiran gagal diunggah: ${upload.error.message}`);setSubmitting(false);return}}
    const {data,error}=await supabase.rpc("create_announcement_v3",{p_title:announcementDraft.title,p_content:announcementDraft.content,p_type:announcementDraft.announcement_type,p_target_type:announcementDraft.target_type,p_target_id:announcementDraft.target_type==="all"?null:announcementDraft.target_id||null,p_important:announcementDraft.important,p_published_at:announcementDraft.published_at?new Date(announcementDraft.published_at).toISOString():null,p_expires_at:announcementDraft.expires_at?new Date(announcementDraft.expires_at).toISOString():null,p_attachment_path:attachmentPath,p_attachment_name:announcementFile?.name||null,p_attachment_mime:announcementFile?.type||null,p_document_no:announcementUseExistingNo?announcementDraft.document_no:null});
    if(error){if(attachmentPath)await supabase.storage.from("announcement-files").remove([attachmentPath]);setAnnouncementMessage(`Pengumuman belum diterbitkan: ${error.message}`)}else{const created=data as {document_no?:string}|null;setAnnouncementMessage(`Pengumuman ${created?.document_no||""} berhasil diterbitkan.`);setAnnouncementModal(false);setAnnouncementFile(null);setAnnouncementUseExistingNo(false);setAnnouncementDraft({title:"",content:"",announcement_type:"announcement",document_no:"",target_type:"all",target_id:"",important:false,published_at:"",expires_at:""});await loadAnnouncements()}
    setSubmitting(false);
  }
  async function openAnnouncementComposer(){const{data,error}=await supabase.rpc("next_announcement_document_no",{p_type:"announcement"});setAnnouncementUseExistingNo(false);setAnnouncementDraft(current=>({...current,announcement_type:"announcement",document_no:error?"Nomor dibuat saat terbit":String(data||"")}));setAnnouncementModal(true)}
  async function changeAnnouncementType(value:string){const{data}=await supabase.rpc("next_announcement_document_no",{p_type:value});setAnnouncementDraft(current=>({...current,announcement_type:value,document_no:String(data||"Nomor dibuat saat terbit")}))}
  async function openAnnouncementPreview(item:AnnouncementRow){setAnnouncementPreview(item);setAnnouncementAttachmentUrl("");if(item.attachment_path){const{data,error}=await supabase.storage.from("announcement-files").createSignedUrl(item.attachment_path,900);if(!error)setAnnouncementAttachmentUrl(data.signedUrl)}if(!item.is_read)await readAnnouncement(item.id)}
  async function readAnnouncement(id:string) { const {error}=await supabase.rpc("mark_announcement_read",{p_announcement_id:id}); if(!error) await loadAnnouncements(); }
  function essDeviceClass(){return window.matchMedia("(min-width: 901px) and (pointer: fine)").matches?"desktop":"mobile"}
  async function employeeCheckout(){
    if(!navigator.geolocation){setCheckoutMessage("Browser tidak mendukung lokasi.");return}
    setCheckoutMessage("Memeriksa lokasi kerja");
    navigator.geolocation.getCurrentPosition(async position=>{const{data,error}=await supabase.rpc("employee_desktop_checkout",{p_latitude:position.coords.latitude,p_longitude:position.coords.longitude,p_accuracy_m:position.coords.accuracy,p_device_class:essDeviceClass()});setCheckoutMessage(error?error.message:`Jam pulang berhasil dicatat pukul ${new Date((data as {time:string}).time).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"})}.`);if(!error)await Promise.all([loadEssDashboard(),loadMyAttendance()])},error=>setCheckoutMessage(error.code===1?"Izin lokasi ditolak. Aktifkan lokasi browser/HP untuk absen pulang.":"Lokasi belum dapat diperoleh. Coba lagi di area dengan sinyal lokasi lebih baik."),{enableHighAccuracy:true,timeout:15000,maximumAge:0})
  }
  async function employeeCheckin(){
    if(!navigator.geolocation){setCheckinMessage("Browser tidak mendukung lokasi.");return}
    setCheckinMessage("Memeriksa lokasi kerja");
    navigator.geolocation.getCurrentPosition(async position=>{const{data,error}=await supabase.rpc("employee_desktop_checkin",{p_latitude:position.coords.latitude,p_longitude:position.coords.longitude,p_accuracy_m:position.coords.accuracy,p_device_class:essDeviceClass()});setCheckinMessage(error?error.message:`Jam masuk berhasil dicatat pukul ${new Date((data as {time:string}).time).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"})}.`);if(!error)await Promise.all([loadEssDashboard(),loadMyAttendance()])},error=>setCheckinMessage(error.code===1?"Izin lokasi ditolak. Aktifkan lokasi browser/HP untuk absen masuk.":"Lokasi belum dapat diperoleh. Coba lagi di area dengan sinyal lokasi lebih baik."),{enableHighAccuracy:true,timeout:15000,maximumAge:0})
  }

  useEffect(() => {
    if (user) { void loadRequests(); void loadProfileReviews(); void loadTaskWorkspace(); void loadAnnouncements(); void loadActionCenter(); supabase.from("departments").select("id,name,code").order("name").then(({data})=>setAnnouncementDepartments((data as ReferenceOption[]|null)??[])); }
  }, [user]);
  useEffect(()=>{if(!user)return;void supabase.rpc("get_employee_birthdays_today").then(({data})=>setEmployeeBirthdays((data as Array<{employee_id:string;full_name:string;employee_no:string;is_me:boolean}>|null)??[]));const timer=window.setInterval(()=>setEmployeeClock(new Date()),1000);return()=>window.clearInterval(timer)},[user]);
  useEffect(() => {
    if (!user) return;
    const refreshWorkspace = () => { void loadTaskWorkspace(); void loadProfileReviews(); void loadAnnouncements(); void loadRequests(); void loadActionCenter(); };
    window.addEventListener("focus", refreshWorkspace);
    // V17.32: dari 30 detik -> 3 menit (audit kuota egress Supabase). Refresh
    // instan saat tab di-focus tetap ada (baris di atas), jadi data tetap
    // langsung segar begitu user kembali membuka tab -- interval ini murni
    // jaring pengaman untuk tab yang dibiarkan terbuka tanpa di-focus ulang.
    const timer = window.setInterval(refreshWorkspace, 180000);
    return () => { window.removeEventListener("focus", refreshWorkspace); window.clearInterval(timer); };
  }, [user]);
  useEffect(() => {
    if (user) {
      const userId = user.id;
      supabase
        .from("account_identity_directory")
        .select("*")
        .order("employee_name")
        .then(({ data }) => {
          if (currentUserIdRef.current === userId) setAccounts((data as AccountRow[] | null) ?? []);
      });
    }
  }, [user]);
  // Deteksi Direktur tidak boleh hanya bergantung pada pembacaan user_roles.
  // Pada akun username, RLS dapat membuat daftar role datang lebih lambat atau
  // kosong walaupun fungsi server sudah mengenali kewenangannya. Identitas
  // karyawan DIR-* dan jabatan Direktur menjadi fallback aman untuk ruang kerja.
  const hasDirectorRole = userRoles.some(
    (role) => role.role === "function_admin" && String(role.function_code || "").trim().toUpperCase() === "DIRECTOR",
  ) || /^DIR-/i.test(String(securityIdentity?.employee_no || essDashboard?.profile?.employee_no || ""))
    || /\bDIREKT(UR|OR)\b/i.test(String(essDashboard?.profile?.position || ""));
  useEffect(() => {
    if (!hasDirectorRole) return;
    setPortalMode("admin");
    setActiveTab((current) =>
      ["Profil Saya", "Absensi Saya", "Slip Gaji", "KPI Saya", "Layanan Saya"].includes(current)
        ? "Beranda"
        : current,
    );
  }, [hasDirectorRole]);
  useEffect(()=>{
    if(user&&hasDirectorRole)void loadDirectorWorkspace(directorPeriod||undefined);
  },[user?.id,hasDirectorRole,directorPeriod]);
  useEffect(()=>{if(user&&hasDirectorRole)void loadDirectorPayrollFinal()},[user?.id,hasDirectorRole]);
  useEffect(()=>{if(user&&hasDirectorRole)void loadHcgaCommandSummary()},[user?.id,hasDirectorRole]);
  useEffect(()=>{
    if(!user)return;
    const refreshKpiDashboards=(event:Event)=>{
      const detail=(event as CustomEvent<{periodId?:string|null}>).detail;
      if(hasDirectorRole)void loadDirectorWorkspace(detail?.periodId||directorPeriod||undefined);
    };
    window.addEventListener("armada:kpi-updated",refreshKpiDashboards);
    return()=>window.removeEventListener("armada:kpi-updated",refreshKpiDashboards);
  },[user?.id,hasDirectorRole,directorPeriod]);
  useEffect(() => {
    if (user) {
      const userId = user.id;
      supabase
        .from("user_roles")
        .select("role,function_code")
        .eq("user_id", user.id)
        .is("valid_until", null)
        .then(({ data }) => {
          if (currentUserIdRef.current === userId) setUserRoles((data as UserRole[] | null) ?? []);
        });
    }
  }, [user]);
  // V17.32: parameter `light` dipakai oleh loop auto-refresh berkala (lihat
  // refreshPayslip di bawah) supaya TIDAK menarik ulang preferensi tampilan,
  // alamat domisili, akses armada, dan akses laporan payroll setiap siklus --
  // empat data itu nyaris tidak pernah berubah di antara satu refresh 5 menit
  // dengan yang berikutnya, padahal sebelumnya ikut ditarik ulang tiap 15
  // detik lewat Promise.all di bawah, jadi ini kontributor terbesar egress
  // Supabase (lihat audit kuota egress V17.32). Mode light hanya memanggil
  // get_my_ess_dashboard (ringkasan payroll/absensi yang memang perlu selalu
  // segar) dan menggabungkannya ke state yang sudah ada, TANPA menimpa
  // preferences/addresses yang sudah tersimpan. Aksi eksplisit user (ganti
  // tema, unggah foto, ganti email, checkin/checkout) tetap memanggil versi
  // penuh (light=false, default) supaya perubahan itu langsung sinkron.
  async function loadEssDashboard(silent=false, light=false) {
    const userId = currentUserIdRef.current;
    if(!silent&&!essDashboard) setEssLoading(true);
    if (light) {
      const { data, error } = await supabase.rpc("get_my_ess_dashboard");
      if (currentUserIdRef.current !== userId) return;
      if (error) { setEssMessage(error.message); if(!silent) setEssLoading(false); return; }
      setEssDashboard((current) => current ? { ...current, ...(data as EssDashboard) } : (data as EssDashboard));
      setEssMessage("");
      if(!silent) setEssLoading(false);
      return;
    }
    const [{ data, error }, preferenceResult,addressResult,fleetAccessResult,payrollReportAccessResult] = await Promise.all([supabase.rpc("get_my_ess_dashboard"),supabase.rpc("get_my_ess_preferences"),supabase.rpc("get_my_profile_addresses"),supabase.rpc("get_my_fleet_access"),supabase.rpc("get_my_payroll_report_access")]);
    if (currentUserIdRef.current === userId) setMyFleetAccess(Boolean(fleetAccessResult.data));
    if (currentUserIdRef.current === userId) setMyPayrollReportAccess((payrollReportAccessResult.data as string[]) || []);
    if (currentUserIdRef.current !== userId) return;
    if (error) {
      setEssDashboard(null);
      setEssMessage(error.message);
    } else {
      const dashboard = {...(data as EssDashboard),preferences:preferenceResult.data as EssDashboard["preferences"],addresses:(addressResult.data as EssDashboard["addresses"])||[]};
      if(dashboard.profile?.profile_photo_path){const signed=await supabase.storage.from("employee-photos").createSignedUrl(dashboard.profile.profile_photo_path,3600);if(signed.data?.signedUrl)dashboard.preferences={...(dashboard.preferences||{theme:"armada",avatar_url:null,compact_mode:false}),avatar_url:signed.data.signedUrl}}
      setEssDashboard(dashboard);
      if (dashboard.profile?.id) {
        const { data: addressRows } = await supabase.from("employee_addresses").select("street_address,province_code,city_code,district_code,village_code,postal_code").eq("employee_id", dashboard.profile.id);
        if (currentUserIdRef.current !== userId) return;
        const fields = ["street_address", "province_code", "city_code", "district_code", "village_code", "postal_code"];
        const filled = ((addressRows as Array<Record<string, string | null>> | null) ?? []).reduce((total, row) => total + fields.filter((field) => String(row[field] ?? "").trim()).length, 0);
        setEssAddressProgress(Math.round((filled / 12) * 100));
      }
      setEssMessage("");
    }
    if(!silent) setEssLoading(false);
  }
  async function loadMyPayslips() {
    const userId = currentUserIdRef.current;
    const { data, error } = await supabase.rpc("get_my_payslips");
    if (currentUserIdRef.current !== userId) return;
    if (error) { setPayslips([]); setPayslipMessage(error.message); return; }
    const rows = (data as PayslipRow[] | null) ?? [];
    setPayslips(rows);
    setSelectedPayslipId((current) => rows.some((row) => row.result_id === current) ? current : (rows[0]?.result_id ?? ""));
    setPayslipMessage("");
  }
  async function loadMyAttendance(start = myAttendancePeriodStart) {
    const period=myAttendancePeriods.find(row=>row.start_date===start); if(!period){setMyAttendanceRows([]);return;}
    const {data,error}=await supabase.rpc("get_my_attendance_history",{p_start:period.start_date,p_end:period.end_date});
    setMyAttendanceRows(error?[]:((data as MyAttendanceRow[]|null)??[]));
    if(error) setEssMessage(`Riwayat absensi belum dapat dimuat: ${error.message}`);
  }
  async function loadMyAttendancePeriods(){const{data,error}=await supabase.rpc("get_my_attendance_periods");const rows=error?[]:((data as MyAttendancePeriod[]|null)??[]);setMyAttendancePeriods(rows);if(rows.length)setMyAttendancePeriodStart(current=>rows.some(row=>row.start_date===current)?current:rows[0].start_date)}
  async function saveEssPreferences(theme:string,compactMode:boolean) {
    const {error}=await supabase.rpc("save_my_ess_preferences",{p_theme:theme,p_compact_mode:compactMode});
    setSettingsMessage(error?error.message:"Tampilan portal berhasil disimpan."); if(!error) await loadEssDashboard();
  }
  async function uploadEssAvatar(file:File) {
    if(!essDashboard?.profile?.id) return; if(file.size>2*1024*1024){setSettingsMessage("Ukuran foto maksimal 2 MB.");return;}
    const ext=file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg"; const path=`${essDashboard.profile.id}/profile.${ext}`;
    const {error}=await supabase.storage.from("employee-photos").upload(path,file,{upsert:true,contentType:file.type,cacheControl:"60"});
    if(error){setSettingsMessage(`Foto belum tersimpan: ${error.message}`);return;}
    const result=await supabase.rpc("save_my_profile_photo_path",{p_path:path}); setSettingsMessage(result.error?result.error.message:"Foto profil tersimpan dan tersinkron ke master karyawan."); if(!result.error) await loadEssDashboard();
  }
  async function changeEssPassword(event:FormEvent<HTMLFormElement>){event.preventDefault();const {password,confirm}=settingsPassword;if(password.length<12||!/[A-Z]/.test(password)||!/[a-z]/.test(password)||!/[0-9]/.test(password)||!/[\W_]/.test(password)){setSettingsMessage("Gunakan minimal 12 karakter berisi huruf besar, kecil, angka, dan simbol.");return;}if(password!==confirm){setSettingsMessage("Konfirmasi kata sandi tidak sama.");return;}const {error}=await supabase.auth.updateUser({password});setSettingsMessage(error?error.message:"Kata sandi berhasil diganti. Silakan gunakan kata sandi baru pada login berikutnya.");if(!error)setSettingsPassword({password:"",confirm:""});}
  async function changeAccountEmail(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const nextEmail=settingsEmail.trim().toLowerCase();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)){setSettingsMessage("Masukkan alamat email yang valid.");return;}
    const usernameLogin=String(user?.email||"").endsWith("@auth.ass.armada.internal");
    if(usernameLogin){
      const {error}=await supabase.rpc("update_my_contact_email",{p_email:nextEmail});
      setSettingsMessage(error?error.message:"Email kontak tersimpan dan langsung tersinkron ke biodata. Username login tidak berubah.");
      if(!error){setSettingsEmail("");await loadEssDashboard();}
      return;
    }
    const {error}=await supabase.auth.updateUser({email:nextEmail});
    setSettingsMessage(error?error.message:"Tautan verifikasi dikirim ke email baru. Biodata baru diperbarui setelah email tersebut diverifikasi.");
    if(!error)setSettingsEmail("");
  }
  async function loadChatCoworkers(){const{data}=await supabase.rpc("get_my_chat_coworkers");setChatCoworkers((data as ChatCoworker[]|null)??[])}
  async function loadChatMessages(peerId:string){const{data}=await supabase.rpc("get_my_chat_messages",{p_peer_id:peerId});setChatMessages((data as ChatMessage[]|null)??[]);await supabase.rpc("mark_my_chat_read",{p_peer_id:peerId});void loadChatCoworkers()}
  async function sendChat(event:FormEvent){event.preventDefault();if(!chatPeer||!chatBody.trim())return;const{error}=await supabase.rpc("send_employee_chat",{p_recipient_id:chatPeer.employee_id,p_body:chatBody.trim()});if(!error){setChatBody("");await loadChatMessages(chatPeer.employee_id)}}
  useEffect(() => {
    if (user) { void loadEssDashboard(); void loadMyPayslips(); }
  }, [user]);
  useEffect(()=>{if(user)void loadMyAttendancePeriods()},[user]);
  useEffect(()=>{if(user&&myAttendancePeriods.length) void loadMyAttendance(myAttendancePeriodStart);else setMyAttendanceRows([])},[user,myAttendancePeriodStart,myAttendancePeriods.length]);
  useEffect(()=>{if(!user||!essDashboard?.profile?.id)return;void loadChatCoworkers();const channel=supabase.channel("armada-employee-presence",{config:{presence:{key:essDashboard.profile.id}}}).on("presence",{event:"sync"},()=>{const state=channel.presenceState();setOnlineEmployeeIds(Object.keys(state))}).on("postgres_changes",{event:"INSERT",schema:"public",table:"employee_chat_messages"},payload=>{const row=payload.new as ChatMessage;if(row.sender_id===chatPeer?.employee_id||row.recipient_id===chatPeer?.employee_id)void loadChatMessages(chatPeer.employee_id);else void loadChatCoworkers()}).subscribe(async status=>{if(status==="SUBSCRIBED")await channel.track({employee_id:essDashboard.profile?.id,online_at:new Date().toISOString()})});return()=>{void supabase.removeChannel(channel)}},[user,essDashboard?.profile?.id,chatPeer?.employee_id]);
  useEffect(()=>{try{const saved=window.localStorage.getItem("armada-chat-position");if(saved)setChatPosition(JSON.parse(saved))}catch{}},[]);
  useEffect(() => {
    if (!user) return;
    const refreshKpiNotice = async () => {
      const { data } = await supabase.rpc("get_my_kpi_workspace");
      if (currentUserIdRef.current === user.id) setKpiUnreadCount(Number((data as { unread_count?: number } | null)?.unread_count || 0));
    };
    void refreshKpiNotice();
    // V17.32: dari 30 detik -> 3 menit (audit kuota egress Supabase); refresh
    // instan saat focus tetap ada di bawah.
    const timer = window.setInterval(refreshKpiNotice,180000);
    window.addEventListener("focus",refreshKpiNotice);
    return () => { window.clearInterval(timer); window.removeEventListener("focus",refreshKpiNotice); };
  }, [user]);
  useEffect(() => {
    const hcgaMode = userRoles.some((item) => item.role === "super_admin" || (item.role === "function_admin" && item.function_code === "HCGA"));
    const employeeMode = !hcgaMode || portalMode === "employee";
    if (!user || !employeeMode) return;
    // V17.32: loadEssDashboard dipanggil dengan light=true di sini (lihat
    // definisinya di atas) supaya siklus ini tidak ikut menarik ulang
    // preferensi/alamat/akses armada/akses laporan payroll yang nyaris tidak
    // pernah berubah -- itu kontributor terbesar egress Supabase sebelumnya.
    const refreshPayslip = () => { void loadMyPayslips(); void loadEssDashboard(true, true); };
    const channel = supabase.channel(`employee-payroll-${user.id}`).on("postgres_changes",{event:"UPDATE",schema:"public",table:"payroll_runs"},refreshPayslip).subscribe();
    // V17.32: dari 15 detik -> 5 menit (audit kuota egress Supabase). Update
    // payroll yang sesungguhnya tetap real-time lewat channel Realtime di
    // atas (postgres_changes), dan refresh instan tetap ada saat tab
    // di-focus/visible lagi (baris di bawah) -- interval ini murni jaring
    // pengaman berkala, bukan jalur utama lagi.
    const timer = window.setInterval(refreshPayslip,300000);
    window.addEventListener("focus",refreshPayslip);
    document.addEventListener("visibilitychange",refreshPayslip);
    return () => { window.clearInterval(timer); window.removeEventListener("focus",refreshPayslip); document.removeEventListener("visibilitychange",refreshPayslip); void supabase.removeChannel(channel); };
  }, [user,userRoles,portalMode]);
  useEffect(() => {
    if (essDashboard?.profile&&!essProfileDirty) setEssProfileDraft({ ...essDashboard.profile });
  }, [essDashboard?.profile?.id,essDashboard?.profile?.personal_email,essProfileDirty]);
  async function persistMyProfileDraft() {
    const { error } = await supabase.rpc("save_my_employee_profile", { p_payload: essProfileDraft });
    const addressPayload = essAddressPayloadRef.current?.();
    const addressResult = !error && addressPayload
      ? await supabase.rpc("save_my_employee_addresses_draft", { p_ktp: addressPayload.ktp, p_domicile: addressPayload.domicile })
      : { error: null };
    if (error || addressResult.error) {
      setEssMessage(`Draft belum tersimpan: ${(error || addressResult.error)?.message}`);
      return false;
    }
    await loadEssDashboard();
    setEssProfileDirty(false);
    return true;
  }
  async function saveMyProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setEssMessage("Menyimpan profil");
    const saved = await persistMyProfileDraft();
    if (saved) setEssMessage("Draft profil dan alamat berhasil disimpan dan telah dikonfirmasi dari database.");
    setSubmitting(false);
  }
  async function submitProfileForVerification() {
    if (profileCompletion < 100) {
      setEssMessage(`Profil baru ${profileCompletion}% lengkap. Lengkapi seluruh kolom wajib yang ditandai sebelum dikirim.`);
      setActiveTab("Profil Saya");
      return;
    }
    setSubmitting(true);
    setEssMessage("Menyimpan data terakhir sebelum dikirim");
    const saved = await persistMyProfileDraft();
    if (!saved) {
      setSubmitting(false);
      return;
    }
    setEssMessage("Data tersimpan. Mengirim profil untuk verifikasi");
    const { error } = await supabase.rpc("submit_my_profile_for_verification");
    if (error) {
      setEssMessage(`Profil belum dapat dikirim: ${error.message}`);
      setSubmitting(false);
      return;
    }
    setEssMessage("Profil berhasil dikirim dan sekarang terkunci sampai diperiksa HCGA.");
    await loadEssDashboard();
    setSubmitting(false);
  }
  useEffect(() => {
    if (user) void loadAttendanceReport();
  }, [user, reportFrom, reportTo, workPeriodKey]);
  useEffect(()=>{
    if(!user||!leaveDraft.start_date||!leaveDraft.end_date||leaveDraft.end_date<leaveDraft.start_date){setLeavePreview(null);return}
    let active=true;
    void supabase.rpc("preview_my_leave_range",{p_start_date:leaveDraft.start_date,p_end_date:leaveDraft.end_date}).then(({data,error})=>{
      if(active)setLeavePreview(error?null:data as {calendar_days:number;chargeable_days:number;excluded_dates:string[]});
    });
    return()=>{active=false};
  },[user,leaveDraft.start_date,leaveDraft.end_date]);
  useEffect(() => {
    if (user) void loadAttendanceSettings();
  }, [user]);
  useEffect(() => {
    if (!workPeriodKey && periodChoices.length) {
      applyWorkPeriod(periodChoices[0].key);
    }
  }, [periods, workPeriodKey]);
  useEffect(()=>{
    if(!user||activeTab!=="Beranda"||portalMode==="employee")return;
    const admin=userRoles.some(role=>role.role==="super_admin"||(role.role==="function_admin"&&role.function_code==="HCGA"));
    if(!admin&&!hasDirectorRole)return;
    const period=periodChoices[0];if(!period)return;
    void supabase.rpc("get_attendance_dashboard_detail",{p_start:period.start_date,p_end:period.end_date}).then(({data})=>setDashboardAttendance((data as Array<{attendance_date:string;status:string;late_minutes:number;early_leave_minutes:number;employee_id?:string;employee_no?:string;full_name?:string;position_name?:string}>|null)??[]));
  },[user?.id,activeTab,portalMode,userRoles,periods.length,hasDirectorRole]);
  useEffect(() => {
    if (!user) return;
    Promise.all([
      supabase.from("payroll_policies").select("*").eq("code", "DEFAULT").single(),
      supabase.from("employment_reminder_directory").select("*").eq("should_show", true).order("days_remaining"),
    ]).then(([policy, reminders]) => {
      setPayrollPolicy((policy.data as PayrollPolicy | null) ?? null);
      setEmploymentReminders((reminders.data as EmploymentReminder[] | null) ?? []);
    });
  }, [user]);

  async function reloadEmploymentReminders() {
    const { data } = await supabase.from("employment_reminder_directory").select("*").eq("should_show", true).order("days_remaining");
    setEmploymentReminders((data as EmploymentReminder[] | null) ?? []);
  }

  function openContractFollowup(item: EmploymentReminder) {
    setContractFollowupItem(item);
    setContractFollowupDraft({ action: "EXTENDED", note: "", new_end_date: "" });
    setContractFollowupMessage("");
  }

  async function submitContractFollowup() {
    if (!contractFollowupItem?.contract_id) return;
    if (!contractFollowupDraft.note.trim()) { setContractFollowupMessage("Catatan wajib diisi."); return; }
    if (contractFollowupDraft.action === "EXTENDED" && !contractFollowupDraft.new_end_date) {
      setContractFollowupMessage("Tanggal akhir kontrak baru wajib diisi untuk perpanjangan.");
      return;
    }
    setContractFollowupBusy(true);
    const { error } = await supabase.rpc("record_contract_followup", {
      p_contract_id: contractFollowupItem.contract_id,
      p_action: contractFollowupDraft.action,
      p_note: contractFollowupDraft.note.trim(),
      p_new_end_date: contractFollowupDraft.action === "EXTENDED" ? contractFollowupDraft.new_end_date : null,
    });
    setContractFollowupBusy(false);
    if (error) { setContractFollowupMessage(error.message); return; }
    await reloadEmploymentReminders();
    setContractFollowupItem(null);
  }

  const [confirmPermanentBusy, setConfirmPermanentBusy] = useState<string | null>(null);
  async function confirmEmployeePermanent(item: EmploymentReminder) {
    if (!item.pending_assessment_id) return;
    if (!window.confirm(`Konfirmasi ${item.full_name} menjadi karyawan tetap (PKWTT) berdasarkan Assessment yang sudah disetujui?`)) return;
    setConfirmPermanentBusy(item.employee_id);
    const { error } = await supabase.rpc("confirm_employee_permanent", {
      p_employee_id: item.employee_id,
      p_assessment_id: item.pending_assessment_id,
    });
    setConfirmPermanentBusy(null);
    if (error) { alert(error.message); return; }
    await reloadEmploymentReminders();
  }

  async function savePayrollPolicy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!payrollPolicy) return;
    setSubmitting(true);
    const { error } = await supabase
      .from("payroll_policies")
      .update({
        cutoff_start_day: payrollPolicy.cutoff_start_day,
        cutoff_end_day: payrollPolicy.cutoff_end_day,
        standard_work_days: payrollPolicy.standard_work_days,
        full_month_when_inactive_on_period_end: payrollPolicy.full_month_when_inactive_on_period_end,
        proration_basis: payrollPolicy.proration_basis,
        probation_months: payrollPolicy.probation_months,
        contract_max_years: payrollPolicy.contract_max_years,
        updated_at: new Date().toISOString(),
      })
      .eq("id", payrollPolicy.id);
    setPayrollMessage(error ? error.message : "Pengaturan payroll berhasil disimpan.");
    setSubmitting(false);
  }
  async function loadPayrollReportAccessGrants() {
    const { data, error } = await supabase.rpc("list_payroll_report_access_grants");
    if (error) { setPayrollMessage(error.message); return; }
    setPayrollReportAccessGrants(((data?.items || []) as typeof payrollReportAccessGrants));
  }
  async function grantPayrollReportAccess() {
    if (!payrollAccessDraft.employee_id) return;
    setPayrollAccessBusy(true);
    const { error } = await supabase.rpc("set_payroll_report_access_grant", { p_employee_id: payrollAccessDraft.employee_id, p_view_type: payrollAccessDraft.view_type, p_grant: true });
    setPayrollAccessBusy(false);
    if (error) { setPayrollMessage(error.message); return; }
    setPayrollAccessDraft({ employee_id: "", view_type: "PPH21" });
    await loadPayrollReportAccessGrants();
  }
  async function revokePayrollReportAccess(employeeId: string, viewType: string) {
    setPayrollAccessBusy(true);
    const { error } = await supabase.rpc("set_payroll_report_access_grant", { p_employee_id: employeeId, p_view_type: viewType, p_grant: false });
    setPayrollAccessBusy(false);
    if (error) { setPayrollMessage(error.message); return; }
    await loadPayrollReportAccessGrants();
  }
  async function loadPayrollRuns() {
    const { data, error } = await supabase.from("payroll_company_pph_summary").select("payroll_run_id,period_start,period_end,status,employee_count,gross_income,pph21_total,net_pay_total,version_no,revision_reason").order("period_end",{ascending:false});
    if (error) { setPayrollMessage(error.message); return; }
    const grouped = new Map<string,PayrollRunSummary>();
    for (const item of (data as PayrollRunSummary[] | null) ?? []) {
      const row = grouped.get(item.payroll_run_id);
      if (row) { row.employee_count+=Number(item.employee_count); row.gross_income+=Number(item.gross_income); row.pph21_total+=Number(item.pph21_total); row.net_pay_total+=Number(item.net_pay_total); }
      else grouped.set(item.payroll_run_id,{...item,employee_count:Number(item.employee_count),gross_income:Number(item.gross_income),pph21_total:Number(item.pph21_total),net_pay_total:Number(item.net_pay_total)});
    }
    const runs=Array.from(grouped.values()); setPayrollRuns(runs);
    const preferred=runs.find((row)=>row.status==="draft")??runs.find((row)=>row.status==="revision")??runs[0];
    if(preferred){setSelectedPayrollRun(preferred.payroll_run_id);await loadPayrollDetails(preferred.payroll_run_id);}
  }
  async function loadPayrollFinancialLedgers(){
    const{data,error}=await supabase.rpc("get_payroll_financial_ledgers");
    if(error){setPayrollMessage(error.message);return;}
    const value=(data as PayrollFinancialLedgers|null)??{loans:[],deposits:[],deposit_total:0};
    setPayrollFinancialLedgers({loans:value.loans??[],deposits:value.deposits??[],deposit_total:Number(value.deposit_total||0),deposit_as_of:value.deposit_as_of??null,deposit_source:value.deposit_source??null,loan_transactions:value.loan_transactions??[],deposit_transactions:value.deposit_transactions??[]});
  }
  function openDepositEdit(row:DepositLedgerRow){
    setDepositEditRow(row);setDepositEditMessage("");setDepositEditRecalc(null);
    setDepositEditDraft({amount_per_period:Number(row.amount_per_period||0),status:row.status||"active",start_period:row.start_period||"",note:""});
  }
  async function saveDepositAccount(){
    if(!depositEditRow)return;
    const emp=employees.find(e=>e.employee_no===depositEditRow.employee_no);
    if(!emp){setDepositEditMessage("Karyawan tidak ditemukan di data master.");return;}
    setSubmitting(true);setDepositEditMessage("");
    const{error}=await supabase.rpc("set_employee_deposit_account",{
      p_employee_id:emp.id,p_amount_per_period:depositEditDraft.amount_per_period,
      p_status:depositEditDraft.status,p_start_period:depositEditDraft.start_period||null,
      p_note:depositEditDraft.note.trim()||null
    });
    setSubmitting(false);
    if(error){setDepositEditMessage(error.message);return;}
    setDepositEditRow(null);
    await Promise.all([loadPayrollFinancialLedgers(),loadDepositRecalcSuggestions()]);
  }
  // V17.37: "Hitung Ulang Saldo Deposit" -- membandingkan saldo tercatat dengan hasil
  // rumus periode dari tanggal masuk biodata. Dua langkah sengaja dipisah (preview lalu
  // terapkan) supaya tidak ada penyesuaian saldo yang tertulis tanpa ditinjau dulu --
  // lihat catatan di migrasi deposit_recalculation_from_join_date_v1 soal kasus direksi.
  async function previewDepositEditRecalc(){
    if(!depositEditRow)return;
    const emp=employees.find(e=>e.employee_no===depositEditRow.employee_no);
    if(!emp){setDepositEditMessage("Karyawan tidak ditemukan di data master.");return;}
    setDepositEditRecalcBusy(true);setDepositEditRecalc(null);
    const{data,error}=await supabase.rpc("apply_employee_deposit_recalculation",{p_employee_id:emp.id,p_dry_run:true});
    setDepositEditRecalcBusy(false);
    if(error){setDepositEditMessage(error.message);return;}
    setDepositEditRecalc(data as DepositRecalcResult);
  }
  async function applyDepositEditRecalc(){
    if(!depositEditRow)return;
    const emp=employees.find(e=>e.employee_no===depositEditRow.employee_no);
    if(!emp)return;
    setDepositEditRecalcBusy(true);
    const{data,error}=await supabase.rpc("apply_employee_deposit_recalculation",{p_employee_id:emp.id,p_dry_run:false});
    setDepositEditRecalcBusy(false);
    if(error){setDepositEditMessage(error.message);return;}
    setDepositEditRecalc(data as DepositRecalcResult);
    await Promise.all([loadPayrollFinancialLedgers(),loadDepositRecalcSuggestions()]);
  }
  // Daftar saran penyesuaian (deteksi otomatis) ditampilkan di panel "Kasbon & Deposit";
  // menerapkan satu saran langsung dari daftar ini (tanpa perlu buka modal Edit Deposit).
  async function loadDepositRecalcSuggestions(){
    const{data,error}=await supabase.rpc("get_deposit_recalculation_suggestions");
    if(error){setDepositRecalcMessage(error.message);return;}
    setDepositRecalcSuggestions((data as DepositRecalcResult[]|null)??[]);
  }
  async function applyDepositRecalcSuggestion(row:DepositRecalcResult){
    if(!row.employee_no)return;
    const emp=employees.find(e=>e.employee_no===row.employee_no);
    if(!emp){setDepositRecalcMessage("Karyawan tidak ditemukan di data master.");return;}
    setDepositRecalcBusy(row.employee_no);setDepositRecalcMessage("");
    const{data,error}=await supabase.rpc("apply_employee_deposit_recalculation",{p_employee_id:emp.id,p_dry_run:false});
    setDepositRecalcBusy(null);
    if(error){setDepositRecalcMessage(error.message);return;}
    const result=data as DepositRecalcResult;
    setDepositRecalcMessage(result.applied?`Saldo deposit ${result.full_name} disesuaikan ${payrollMoney(result.delta||0)} (sekarang ${payrollMoney(result.expected_balance||0)}).`:(result.reason||"Tidak ada perubahan yang diterapkan."));
    await Promise.all([loadPayrollFinancialLedgers(),loadDepositRecalcSuggestions()]);
  }
  async function loadDepositRefundCandidates(){
    const{data,error}=await supabase.rpc("get_inactive_deposit_refund_candidates");
    if(error){setDepositRefundMessage(error.message);return;}
    const value=(data as {ready:DepositRefundCandidate[];pending_finance:DepositRefundCandidate[]}|null)??{ready:[],pending_finance:[]};
    setDepositRefundReady(value.ready??[]);
    setDepositRefundPending(value.pending_finance??[]);
  }
  // V17.33: satu tombol yang menggabungkan dua langkah -- mengajukan
  // pencairan (menandai status akun deposit "refund_due" di database) DAN
  // langsung mengunduh Nota Dinas untuk karyawan tsb, supaya HCGA tidak
  // perlu membuka menu terpisah untuk keduanya.
  async function submitDepositRefundMemo(row:DepositRefundCandidate){
    setDepositRefundBusy(row.employee_id);setDepositRefundMessage("");
    const{data,error}=await supabase.rpc("submit_deposit_refund_request",{p_employee_id:row.employee_id});
    if(error){setDepositRefundMessage(error.message);setDepositRefundBusy(null);return;}
    const result=data as {employee_id:string;employee_no:string;full_name:string;inactive_date:string|null;bank_name:string|null;bank_account_no:string|null;bank_account_name:string|null;balance:number};
    try{
      const blob=await buildDepositRefundMemoPdf({
        employee_no:result.employee_no,full_name:result.full_name,company_name:row.company_name,
        inactive_date:result.inactive_date,bank_name:result.bank_name,bank_account_no:result.bank_account_no,
        bank_account_name:result.bank_account_name,balance:Number(result.balance||0),
        issued_date:new Date().toISOString().slice(0,10),
        prepared_by_name:"Junardi Ridwan",approved_by_name:"Veronika Rettob",
      });
      const url=URL.createObjectURL(blob);window.open(url,"_blank");setTimeout(()=>URL.revokeObjectURL(url),30000);
    }catch{
      setDepositRefundMessage("Status sudah tersimpan sebagai \"Diajukan Pencairan\", tetapi nota dinas gagal dibuat. Coba unduh ulang dari daftar \"Menunggu Transfer Finance\".");
    }
    await Promise.all([loadDepositRefundCandidates(),loadPayrollFinancialLedgers()]);
    setDepositRefundBusy(null);
  }
  async function confirmDepositRefundPaid(row:DepositRefundCandidate){
    if(!window.confirm(`Tandai saldo deposit ${row.full_name} (${payrollMoney(row.balance)}) sudah ditransfer Finance? Saldo akan dinolkan pada laporan setelah ini.`))return;
    setDepositRefundBusy(row.employee_id);setDepositRefundMessage("");
    const{error}=await supabase.rpc("confirm_deposit_refund_paid",{p_employee_id:row.employee_id});
    if(error){setDepositRefundMessage(error.message);setDepositRefundBusy(null);return;}
    await Promise.all([loadDepositRefundCandidates(),loadPayrollFinancialLedgers()]);
    setDepositRefundBusy(null);
  }
  async function generatePayrollMemo(){
    if(!selectedPayrollRun||!payrollDetails.length)return;
    setPayrollMemoBusy(true);setPayrollMemoMessage("");
    const{data,error}=await supabase.rpc("get_payroll_entity_breakdown",{p_run_id:selectedPayrollRun});
    if(error){setPayrollMemoMessage(error.message);setPayrollMemoBusy(false);return;}
    const breakdown=data as {rows:{entitas:string;jumlah_karyawan:number;total_bruto:number}[]}|null;
    const entities=(breakdown?.rows||[]).filter(row=>row.entitas!=="Tanpa entitas").map(row=>({company_name:row.entitas,employee_count:row.jumlah_karyawan,gross_total:row.total_bruto}));
    if(entities.length===0){setPayrollMemoMessage("Tidak ada entitas dengan karyawan pada payroll run ini.");setPayrollMemoBusy(false);return;}
    try{
      const blob=await buildPayrollMemoPdf({
        period_start:payrollDetails[0].period_start,period_end:payrollDetails[0].period_end,
        proposed_payment_date:payrollMemoDate||payrollDetails[0].period_end,
        issued_date:new Date().toISOString().slice(0,10),
        entities,prepared_by_name:"Junardi Ridwan",approved_by_name:"Veronika Rettob",
      });
      const url=URL.createObjectURL(blob);window.open(url,"_blank");setTimeout(()=>URL.revokeObjectURL(url),30000);
      setPayrollMemoModal(false);
    }catch{
      setPayrollMemoMessage("Nota dinas gagal dibuat. Coba lagi.");
    }
    setPayrollMemoBusy(false);
  }
  async function loadLeaveBalances(year?:number){
    setLeaveBalanceLoading(true);setLeaveBalanceMessage("");
    const{data,error}=await supabase.rpc("get_all_leave_balances",{p_year:year??leaveBalances.year??new Date().getFullYear()});
    setLeaveBalanceLoading(false);
    if(error){setLeaveBalanceMessage(error.message);return;}
    const value=(data as LeaveBalanceResult|null)??{year:new Date().getFullYear(),rows:[]};
    setLeaveBalances({year:value.year,rows:value.rows??[]});
  }
  async function loadEntityBreakdown(runId:string){
    if(!runId){setEntityBreakdown(null);return;}
    setEntityBreakdownMessage("");
    const{data,error}=await supabase.rpc("get_payroll_entity_breakdown",{p_run_id:runId});
    if(error){setEntityBreakdownMessage(error.message);setEntityBreakdown(null);return;}
    setEntityBreakdown(data as EntityBreakdownResult);
  }
  async function openEntityBreakdown(runId:string){
    if(!runId)return;
    setEntityBreakdownRunId(runId);
    setEntityBreakdownOpen(true);
    await loadEntityBreakdown(runId);
  }
  function closeEntityBreakdown(){
    setEntityBreakdownOpen(false);
  }
  async function createEmployeeLoan(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!loanDraft.employee_id||loanDraft.principal_amount<=0||!loanDraft.start_period){
      setPayrollMessage("Karyawan, pokok kasbon, dan periode mulai wajib diisi.");return;
    }
    setSubmitting(true);
    const count=loanDraft.repayment_type==="single"?1:Math.max(1,loanDraft.installment_count);
    const amount=loanDraft.repayment_type==="single"
      ?loanDraft.principal_amount
      :(loanDraft.installment_amount>0?loanDraft.installment_amount:Math.round(loanDraft.principal_amount/count));
    const{data,error}=await supabase.rpc("create_employee_loan",{
      p_employee_id:loanDraft.employee_id,p_principal_amount:loanDraft.principal_amount,
      p_repayment_type:loanDraft.repayment_type,p_installment_count:count,
      p_installment_amount:amount,p_start_period:loanDraft.start_period,p_note:loanDraft.note.trim()
    });
    setPayrollMessage(error?error.message:`Kasbon tersimpan dengan nomor ${(data as {reference_no:string}).reference_no}.`);
    if(!error){
      setLoanModal(false);
      setLoanDraft({employee_id:"",principal_amount:0,repayment_type:"installment",installment_count:5,installment_amount:0,start_period:"",note:""});
      await loadPayrollFinancialLedgers();
    }
    setSubmitting(false);
  }
  async function loadPayrollDetails(runId:string) {
    const [{data,error},{data:overrideData}]=await Promise.all([
      supabase.from("payroll_admin_detail").select("*").eq("payroll_run_id",runId).order("employee_no"),
      supabase.from("payroll_employee_overrides").select("*")
    ]);
    if(error){setPayrollMessage(error.message);setPayrollDetails([]);return;}
    const normalized=((data as PayrollDetailRow[]|null)??[]).map((row)=>({...row,base_salary:Number(row.base_salary),attendance_allowance:Number(row.attendance_allowance),fixed_allowance:Number(row.fixed_allowance),meal_allowance:Number(row.meal_allowance),monthly_gross:Number(row.monthly_gross),payable_days:Number(row.payable_days),standard_work_days:Number(row.standard_work_days||26),prorated_gross:Number(row.prorated_gross),gross_income:Number(row.gross_income),arrears_amount:Number(row.arrears_amount||0),cash_advance:Number(row.cash_advance),attendance_deduction:Number(row.attendance_deduction),pph21_amount:Number(row.pph21_amount),bpjs_health_amount:Number(row.bpjs_health_amount),bpjs_employment_amount:Number(row.bpjs_employment_amount),deposit_amount:Number(row.deposit_amount),total_deduction:Number(row.total_deduction),net_pay:Number(row.net_pay)})).sort((a,b)=>{
      const priority=(row:PayrollDetailRow)=>row.employee_no==="DIR-001"?0:row.employee_no==="DIR-002"?1:row.employee_no==="KOM-001"?2:3;
      return priority(a)-priority(b)||a.employee_no.localeCompare(b.employee_no,"id");
    });
    const overrides=Object.fromEntries(((overrideData as PayrollOverride[]|null)??[]).map(row=>[row.payroll_result_id,row]));
    setPayrollDetails(normalized);
    setPayrollOverrides(overrides);
    setPayrollValidationChoices(Object.fromEntries(normalized.map(row=>{
      return [
      row.id,
      {
         pph_deducted:overrides[row.id]?overrides[row.id].pph_mode!=="company":true,
         lateness_deducted:overrides[row.id]?.lateness_mode!=="waived",
         bpjs_health_deducted:Number(row.bpjs_health_amount||0)>0,
         bpjs_employment_deducted:Number(row.bpjs_employment_amount||0)>0,
         deposit_deducted:Number(row.deposit_amount||0)>0,
         deposit_amount:Number(row.deposit_amount||0),
      },
    ]})));
    if(normalized[0]?.workflow_step==="copied"){
      const{data:prefillData,error:prefillError}=await supabase.rpc("ensure_payroll_policy_roster",{p_run_id:runId});
      const prefill=prefillData as {changed?:boolean}|null;
      if(prefillError){
        setPayrollMessage(`Sinkronisasi karyawan baru gagal: ${prefillError.message}`);
      }else if(prefill?.changed){
        await loadPayrollDetails(runId);
      }
    }
  }
  function openPayrollOverride(row:PayrollDetailRow){
    const saved=payrollOverrides[row.id];
    setPayrollOverrideRow(row);
    setPayrollOverrideDraft({
      pph_mode:saved?.pph_mode??"employee",pph_manual_amount:Number(saved?.pph_manual_amount??row.pph21_amount),
      lateness_mode:saved?.lateness_mode??"system",lateness_occurrences:Number(saved?.lateness_occurrences??row.chargeable_late_occurrences??0),
      lateness_manual_amount:Number(saved?.lateness_manual_amount??row.attendance_deduction),reason:saved?.reason??""
    });
  }
  async function savePayrollOverride(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(!payrollOverrideRow)return;setSubmitting(true);
    const{error}=await supabase.rpc("set_payroll_employee_override",{
      p_result_id:payrollOverrideRow.id,p_pph_mode:payrollOverrideDraft.pph_mode,
      p_pph_manual_amount:payrollOverrideDraft.pph_manual_amount,p_lateness_mode:payrollOverrideDraft.lateness_mode,
      p_lateness_occurrences:payrollOverrideDraft.lateness_occurrences,p_lateness_manual_amount:payrollOverrideDraft.lateness_manual_amount,
      p_reason:payrollOverrideDraft.reason.trim()
    });
    setPayrollMessage(error?error.message:`Pengaturan ${payrollOverrideRow.full_name} disimpan dan total payroll dihitung ulang.`);
    if(!error){setPayrollOverrideRow(null);await Promise.all([loadPayrollDetails(payrollOverrideRow.payroll_run_id),loadPayrollRuns()])}
    setSubmitting(false);
  }
  async function advancePayroll(runId:string,status:"calculated"|"approved"|"paid") {
    setSubmitting(true);
    if(status==="calculated"){
      const choices=payrollDetails.map(row=>({
        result_id:row.id,
         pph_deducted:payrollValidationChoices[row.id]?.pph_deducted!==false,
         lateness_deducted:payrollValidationChoices[row.id]?.lateness_deducted!==false,
         bpjs_health_deducted:payrollValidationChoices[row.id]?.bpjs_health_deducted!==false,
         bpjs_employment_deducted:payrollValidationChoices[row.id]?.bpjs_employment_deducted!==false,
      }));
      const{error:choiceError}=await supabase.rpc("set_payroll_validation_choices",{p_run_id:runId,p_choices:choices});
      if(choiceError){setPayrollMessage(choiceError.message);setSubmitting(false);return;}
    }
    const {error}=await supabase.rpc("advance_payroll_status",{p_run_id:runId,p_status:status});
    setPayrollMessage(error?error.message:`Status payroll berhasil diubah menjadi ${status}.`); if(!error) await loadPayrollRuns(); setSubmitting(false);
  }
  async function reopenPayroll(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedPayrollRun || reopenPayrollReason.trim().length<10) { setPayrollMessage("Alasan revisi wajib diisi minimal 10 karakter."); return; }
    setSubmitting(true);
    const isPaidReopen=payrollDetails[0]?.status==="paid";
    const {error}=await supabase.rpc(isPaidReopen?"reopen_paid_payroll_for_revision":"reopen_locked_payroll_for_revision",{p_run_id:selectedPayrollRun,p_reason:reopenPayrollReason.trim()});
    setPayrollMessage(error?error.message:(isPaidReopen?"Payroll yang sudah dibayar berhasil dibuka kembali untuk koreksi. Status PAID sebelumnya tersimpan di histori dan payroll kembali ke tahap revisi.":"Payroll berhasil dibuka kembali. Versi lama tersimpan di histori dan payroll wajib divalidasi serta disetujui ulang."));
    if(!error){setReopenPayrollModal(false);setReopenPayrollReason("");await loadPayrollRuns();await loadPayrollDetails(selectedPayrollRun);}
    setSubmitting(false);
  }
  async function cloneLatestPayroll() {
    const previousMonth = new Date(); previousMonth.setMonth(previousMonth.getMonth()-1);
    const source = payrollRuns.find((row) => { const end=new Date(`${row.period_end}T00:00:00`); return row.status!=="cancelled" && end.getFullYear()===previousMonth.getFullYear() && end.getMonth()===previousMonth.getMonth(); });
    if (!source) { setPayrollMessage("Payroll Juni belum ditemukan."); return; }
    const start = new Date(`${source.period_start}T00:00:00`); start.setMonth(start.getMonth()+1);
    const end = new Date(`${source.period_end}T00:00:00`); end.setMonth(end.getMonth()+1);
    setSubmitting(true);
    const { data, error } = await supabase.rpc("clone_payroll_from_previous",{p_source_run_id:source.payroll_run_id,p_target_start:localDateKey(start),p_target_end:localDateKey(end)});
    setPayrollMessage(error ? error.message : `Draft payroll berhasil dibuat untuk ${(data as {employee_count:number}).employee_count} karyawan. Bruto, PPh 21, dan netto sama dengan periode sebelumnya.`);
    if (!error) await loadPayrollRuns();
    setSubmitting(false);
  }
  async function openNewPayrollWizard(){
    setSubmitting(true);
    const{data,error}=await supabase.rpc("get_payroll_creation_options");
    const options=error?[]:((data as PayrollCreationOption[]|null)??[]);
    setPayrollCreationOptions(options);
    setSelectedPayrollPeriod(options.find(option=>option.available)?.start_date||"");
    setPayrollMessage(error?error.message:"");
    if(!error)setNewPayrollModal(true);
    setSubmitting(false);
  }
  async function createNewGuidedPayroll(){
    const option=payrollCreationOptions.find(item=>item.start_date===selectedPayrollPeriod);
    if(!option||!option.available)return;
    setSubmitting(true);
    const{data,error}=await supabase.rpc("create_guided_payroll",{p_start:option.start_date,p_end:option.end_date});
    if(error){
      setPayrollMessage(error.message);
    }else{
      const result=data as {target_run_id:string;employee_count:number};
      setPayrollMessage(`Payroll baru dibuat untuk ${result.employee_count} karyawan. Mulai Tahap 1: periksa hasil salinan.`);
      setNewPayrollModal(false);
      await loadPayrollRuns();
      setSelectedPayrollRun(result.target_run_id);
      await loadPayrollDetails(result.target_run_id);
      focusPayrollStep(2);
    }
    setSubmitting(false);
  }
  async function previewPayrollRoster(){
    if(!selectedPayrollRun)return;
    setSubmitting(true);
    const{data,error}=await supabase.rpc("preview_payroll_roster",{p_run_id:selectedPayrollRun});
    if(error){
      setPayrollMessage(error.message);
      setPayrollRosterPreview([]);
    }else{
      const candidates=((data as {candidates?:PayrollRosterCandidate[]}|null)?.candidates??[]);
      setPayrollRosterPreview(candidates);
      setPayrollRosterSelection(Object.fromEntries(candidates.map(row=>[row.employee_id,row.eligible])));
      setPayrollMessage(`Validasi roster siap: ${candidates.filter(row=>row.recommendation==="add").length} karyawan baru, ${candidates.filter(row=>row.recommendation==="remove").length} perlu dikeluarkan.`);
      focusPayrollStep(3);
    }
    setSubmitting(false);
  }
  async function applyPayrollRoster(){
    if(!selectedPayrollRun||payrollRosterPreview.length===0)return;
    setSubmitting(true);
    const includedIds=payrollRosterPreview.filter(row=>payrollRosterSelection[row.employee_id]).map(row=>row.employee_id);
    const{data,error}=await supabase.rpc("apply_payroll_roster",{p_run_id:selectedPayrollRun,p_included_employee_ids:includedIds});
    if(error){
      setPayrollMessage(error.message);
    }else{
      const result=(Array.isArray(data)?data[0]:data) as {added?:number;removed?:number;employee_count?:number;workflow_step?:string}|null;
      let confirmedStep=result?.workflow_step;
      if(confirmedStep!=="roster_checked"){
        const{data:stepData,error:stepError}=await supabase.rpc("mark_payroll_roster_checked",{p_run_id:selectedPayrollRun});
        if(stepError){
          setPayrollMessage(`Roster sudah tersimpan, tetapi tahap berikutnya gagal dibuka: ${stepError.message}`);
          setSubmitting(false);
          return;
        }
        const stepResult=(Array.isArray(stepData)?stepData[0]:stepData) as {workflow_step?:string}|null;
        confirmedStep=stepResult?.workflow_step;
      }
      if(confirmedStep!=="roster_checked"){
        setPayrollMessage("Roster sudah tersimpan, tetapi status tahap server belum berubah. Data roster tidak diulang; hubungi HCGA untuk pemeriksaan workflow.");
        setSubmitting(false);
        return;
      }
      setPayrollMessage(`Roster diterapkan: ${result?.added??0} ditambahkan, ${result?.removed??0} dikeluarkan, total ${result?.employee_count??includedIds.length} karyawan. Lanjutkan Hitung Ulang Payroll.`);
      setPayrollRosterPreview([]);
      await Promise.all([loadPayrollDetails(selectedPayrollRun),loadPayrollRuns()]);
      focusPayrollStep(4);
    }
    setSubmitting(false);
  }
  async function savePayrollValidationChoices(){
    if(!selectedPayrollRun||payrollDetails.length===0)return;
    setSubmitting(true);
    const currentPeriodRows=payrollDetails.filter(row=>!row.inactive_date||row.inactive_date>=row.period_start);
    const choices=currentPeriodRows.map(row=>({
      result_id:row.id,
      pph_deducted:payrollValidationChoices[row.id]?.pph_deducted!==false,
      lateness_deducted:payrollValidationChoices[row.id]?.lateness_deducted!==false,
      bpjs_health_deducted:payrollValidationChoices[row.id]?.bpjs_health_deducted!==false,
      bpjs_employment_deducted:payrollValidationChoices[row.id]?.bpjs_employment_deducted!==false,
      deposit_deducted:payrollValidationChoices[row.id]?.deposit_deducted!==false,
      deposit_amount:payrollValidationChoices[row.id]?.deposit_amount??row.deposit_amount??0,
    }));
    const{data,error}=await supabase.rpc("save_payroll_policy_choices",{p_run_id:selectedPayrollRun,p_choices:choices});
    setPayrollMessage(error?error.message:`Kebijakan PPh, terlambat, BPJS Kesehatan, dan BPJS TK untuk ${(data as {saved:number}).saved} karyawan ditetapkan. Lanjutkan Periksa Roster.`);
    if(!error){await Promise.all([loadPayrollDetails(selectedPayrollRun),loadPayrollRuns()]);await previewPayrollRoster();}
    setSubmitting(false);
  }
  async function calculatePayrollWorkflow(){
    if(!selectedPayrollRun)return;
    setSubmitting(true);
    const inactivePolicy=await supabase.rpc("prepare_payroll_inactive_exceptions",{p_run_id:selectedPayrollRun});
    if(inactivePolicy.error){
      setPayrollMessage(inactivePolicy.error.message);
      setSubmitting(false);
      return;
    }
    const bpjsResult=await supabase.rpc("recalculate_payroll_bpjs",{p_run_id:selectedPayrollRun});
    if(bpjsResult.error){
      setPayrollMessage(bpjsResult.error.message);
      setSubmitting(false);
      return;
    }
    const{data,error}=await supabase.rpc("calculate_payroll_workflow",{p_run_id:selectedPayrollRun});
    const bpjs=bpjsResult.data as {bpjs_health_total:number;bpjs_employment_total:number};
    setPayrollMessage(error?error.message:`Payroll dihitung ulang untuk ${(data as {updated:number}).updated} karyawan. BPJS Kesehatan ${payrollMoney(Number(bpjs.bpjs_health_total||0))}, BPJS TK ${payrollMoney(Number(bpjs.bpjs_employment_total||0))}.`);
    if(!error){
      await Promise.all([loadPayrollDetails(selectedPayrollRun),loadPayrollRuns()]);
      focusPayrollStep(5);
    }
    setSubmitting(false);
  }
  async function togglePayrollReview(row:PayrollDetailRow,reviewed:boolean){
    const{data,error}=await supabase.rpc("set_payroll_payment_decision",{p_result_id:row.id,p_approved:reviewed,p_manual_net:null,p_note:reviewed?null:"Pembayaran ditahan pada pratinjau payroll"});
    if(error){setPayrollMessage(error.message);return;}
    const result=data as {net_pay:number;total_deduction:number;system_net_pay:number};
    setPayrollDetails(current=>current.map(item=>item.id===row.id?{...item,reviewed,manual_net_pay:null,payment_note:reviewed?null:"Pembayaran ditahan pada pratinjau payroll",net_pay:Number(result.net_pay),total_deduction:Number(result.total_deduction),system_net_pay:Number(result.system_net_pay)}:item));
  }
  async function setAllPayrollReviews(reviewed:boolean){
    const rows=payrollDetails.filter(row=>row.workflow_step==="reviewing");
    setSubmitting(true);
    const results=await Promise.all(rows.map(row=>supabase.rpc("set_payroll_payment_decision",{p_result_id:row.id,p_approved:reviewed,p_manual_net:null,p_note:reviewed?null:"Pembayaran ditahan pada pratinjau payroll"})));
    const failed=results.find(result=>result.error)?.error;
    setPayrollMessage(failed?failed.message:reviewed?"Semua karyawan disetujui untuk dibayar.":"Seluruh pembayaran ditahan.");
    if(!failed)await loadPayrollDetails(selectedPayrollRun);
    setSubmitting(false);
  }
  function openPayrollFinalValue(row:PayrollDetailRow){
    setPayrollMessage("");
    setPayrollFinalValueRow(row);
    setPayrollFinalValueDraft({amount:Number(row.manual_net_pay??row.net_pay??0),note:row.payment_note||""});
  }
  async function savePayrollFinalValue(event:FormEvent){
    event.preventDefault();
    if(!payrollFinalValueRow)return;
    if(payrollFinalValueDraft.amount<0||payrollFinalValueDraft.amount>Number(payrollFinalValueRow.gross_income||0)){
      setPayrollMessage("Nilai akhir manual harus antara Rp0 dan bruto aktual.");return;
    }
    if(payrollFinalValueDraft.note.trim().length<5){setPayrollMessage("Catatan penyesuaian minimal 5 karakter.");return;}
    setSubmitting(true);
    const{error}=await supabase.rpc("set_payroll_payment_decision",{p_result_id:payrollFinalValueRow.id,p_approved:true,p_manual_net:payrollFinalValueDraft.amount,p_note:payrollFinalValueDraft.note.trim()});
    setPayrollMessage(error?error.message:`Nilai akhir ${payrollFinalValueRow.full_name} ditetapkan ${payrollMoney(payrollFinalValueDraft.amount)}.`);
    if(!error){setPayrollFinalValueRow(null);await loadPayrollDetails(selectedPayrollRun);}
    setSubmitting(false);
  }
  function zeroPayNoteValue(row:PayrollDetailRow){
    return zeroPayNoteDrafts[row.id]??row.payment_note??"";
  }
  async function saveZeroPayNote(row:PayrollDetailRow,noteText:string){
    setZeroPayNoteBusy(row.id);
    setZeroPayNoteMessage(current=>({...current,[row.id]:""}));
    const{data,error}=await supabase.rpc("set_payroll_payment_decision",{p_result_id:row.id,p_approved:Boolean(row.reviewed),p_manual_net:row.manual_net_pay??null,p_note:noteText.trim()||null});
    if(error){setZeroPayNoteMessage(current=>({...current,[row.id]:error.message}));setZeroPayNoteBusy(null);return;}
    const result=data as {net_pay:number;total_deduction:number;system_net_pay:number};
    setPayrollDetails(current=>current.map(item=>item.id===row.id?{...item,payment_note:noteText.trim()||null,net_pay:Number(result.net_pay),total_deduction:Number(result.total_deduction),system_net_pay:Number(result.system_net_pay)}:item));
    setZeroPayNoteDrafts(current=>{const next={...current};delete next[row.id];return next;});
    setZeroPayNoteMessage(current=>({...current,[row.id]:"Catatan disimpan."}));
    setZeroPayNoteBusy(null);
  }
  function payrollWorkflowRank(row:PayrollDetailRow){
    if(row.status==="paid")return 9;
    if(row.status==="approved")return 8;
    if(row.status==="calculated")return 7;
    return {copied:2,policy_set:3,roster_checked:4,calculated:5,reviewing:5,validated:7}[row.workflow_step||"copied"]||2;
  }
  async function validateReviewedPayroll(){
    if(!selectedPayrollRun)return;
    const zeroCompensation=payrollDetails.filter(row=>row.reviewed&&Number(row.monthly_gross||0)<=0);
    if(zeroCompensation.length){
      setPayrollMessage(`Validasi ditolak: kompensasi ${zeroCompensation.map(row=>row.full_name).join(", ")} masih Rp 0. Lengkapi Master Kompensasi terlebih dahulu.`);
      return;
    }
    const approved=payrollDetails.filter(row=>row.reviewed);
    if(!approved.length){
      setPayrollMessage("Validasi ditolak: belum ada karyawan yang disetujui untuk dibayar.");
      return;
    }
    setSubmitting(true);
    const{error}=await supabase.rpc("validate_reviewed_payroll",{p_run_id:selectedPayrollRun});
    setPayrollMessage(error?error.message:"Payroll sudah divalidasi. Selanjutnya kunci payroll.");
    if(!error)await Promise.all([loadPayrollDetails(selectedPayrollRun),loadPayrollRuns()]);
    setSubmitting(false);
  }
  function openPayrollAdjustment(row:PayrollDetailRow){
    setPayrollAdjustmentMessage("");
    setPayrollAdjustmentRow(row);
    setPayrollAdjustmentDraft({
      type:"arrears",
      calculation_mode:"nominal",
      description:row.arrears_amount>0?"Rapel/penyesuaian penghasilan periode ini":"",
      amount:Number(row.arrears_amount||0),
      multiplier:1,
    });
  }
  async function savePayrollAdjustment(event:FormEvent){
    event.preventDefault();
    if(!payrollAdjustmentRow)return;
    const adjustmentAmount=payrollAdjustmentDraft.calculation_mode==="multiplier"
      ?Math.round(Number(payrollAdjustmentRow.monthly_gross||0)*Number(payrollAdjustmentDraft.multiplier||0))
      :Number(payrollAdjustmentDraft.amount||0);
    if(!Number.isFinite(adjustmentAmount)||adjustmentAmount<=0){
      setPayrollAdjustmentMessage("Nilai rapel harus lebih besar dari Rp0.");
      return;
    }
    const currentRow=payrollAdjustmentRow;
    setPayrollAdjustmentMessage("");
    setSubmitting(true);
    const{error}=await supabase.rpc("set_payroll_income_adjustment",{
      p_run_id:currentRow.payroll_run_id,
      p_employee_id:currentRow.employee_id,
      p_type:payrollAdjustmentDraft.type,
      p_description:payrollAdjustmentDraft.description.trim(),
      p_amount:adjustmentAmount,
    });
    if(error){
      setPayrollAdjustmentMessage(`Gagal menyimpan: ${error.message}`);
      setSubmitting(false);
      return;
    }
    const{error:calculationError}=await supabase.rpc("calculate_payroll_workflow",{p_run_id:currentRow.payroll_run_id});
    if(calculationError){
      setPayrollAdjustmentMessage(`Rapel tersimpan, tetapi hitung ulang gagal: ${calculationError.message}`);
      setSubmitting(false);
      return;
    }
    setPayrollAdjustmentRow(null);
    setPayrollMessage(`Rapel ${currentRow.full_name} sebesar ${payrollMoney(adjustmentAmount)} tersimpan dan payroll sudah dihitung ulang.`);
    await Promise.all([loadPayrollDetails(currentRow.payroll_run_id),loadPayrollRuns()]);
    setSubmitting(false);
  }
  async function deleteDraftPayroll(){
    if(!selectedPayrollRun)return;
    const run=payrollRuns.find((row)=>row.payroll_run_id===selectedPayrollRun);
    if(!run||run.status!=="draft"){setPayrollMessage("Hanya payroll berstatus Draft yang dapat dihapus.");return;}
    if(!window.confirm(`Hapus seluruh draft payroll ${run.period_start} s.d. ${run.period_end}? Rincian draft akan dihapus dan dapat dibuat ulang.`))return;
    setSubmitting(true);
    const{error}=await supabase.rpc("delete_payroll_draft",{p_run_id:selectedPayrollRun});
    setPayrollMessage(error?error.message:"Draft payroll berhasil dihapus. Anda dapat menyalin ulang periode 2625.");
    if(!error){setSelectedPayrollRun("");setPayrollDetails([]);await loadPayrollRuns();}
    setSubmitting(false);
  }
  function setAllRosterSelection(selected:boolean){
    setPayrollRosterSelection(Object.fromEntries(payrollRosterPreview.map(row=>[
      row.employee_id,selected?row.eligible:false
    ])));
  }
  function setAllPayrollChoice(field:keyof PayrollValidationChoice,selected:boolean){
    const currentPeriodRows=payrollDetails.filter(row=>!row.inactive_date||row.inactive_date>=row.period_start);
    setPayrollValidationChoices(current=>{
      const next={...current};
      currentPeriodRows.forEach(row=>{next[row.id]={...(next[row.id]||{pph_deducted:true,lateness_deducted:true,bpjs_health_deducted:Number(row.bpjs_health_amount)>0,bpjs_employment_deducted:Number(row.bpjs_employment_amount)>0,deposit_deducted:Number(row.deposit_amount)>0,deposit_amount:Number(row.deposit_amount||0)}),[field]:selected};});
      return next;
    });
  }
  // Bug 26 Sep 2026: tombol "X: Semua" sebelumnya selalu memanggil setAllPayrollChoice(field,true)
  // secara hardcode -- bisa mencentang semua tapi tidak pernah bisa melepas semua sekaligus.
  // isAllPayrollChoiceTrue() menghitung status saat ini supaya tombolnya berfungsi sebagai
  // toggle sungguhan: klik pertama centang semua, klik lagi (saat semua sudah tercentang)
  // melepas semua.
  function isAllPayrollChoiceTrue(field:keyof PayrollValidationChoice):boolean{
    const currentPeriodRows=payrollDetails.filter(row=>!row.inactive_date||row.inactive_date>=row.period_start);
    if(currentPeriodRows.length===0)return false;
    return currentPeriodRows.every(row=>{
      const choice=payrollValidationChoices[row.id]??{pph_deducted:true,lateness_deducted:true,bpjs_health_deducted:Number(row.bpjs_health_amount)>0,bpjs_employment_deducted:Number(row.bpjs_employment_amount)>0,deposit_deducted:Number(row.deposit_amount)>0,deposit_amount:Number(row.deposit_amount||0)};
      return !!choice[field];
    });
  }
  async function removePayrollEmployee(row:PayrollDetailRow){const reason=window.prompt(`Alasan menghapus ${row.full_name} dari payroll ini:`);if(!reason)return;setSubmitting(true);const{error}=await supabase.rpc("remove_payroll_employee",{p_run_id:row.payroll_run_id,p_employee_id:row.employee_id,p_reason:reason});setPayrollMessage(error?error.message:`${row.full_name} dihapus. Total payroll dihitung ulang otomatis.`);if(!error){await loadPayrollDetails(row.payroll_run_id);await loadPayrollRuns()}setSubmitting(false)}
  async function importAttendanceBackup(file?:File){
    if(!file)return;setAttendanceImporting(true);setAttendanceMessage("Membaca dan memvalidasi backup absensi");
    try{
      const rows:Array<Record<string,unknown>>=[];let unsupported=0;const fallbackFingerprintNames=new Set<string>();const aliasMatches=new Set<string>();
      if(file.name.toLowerCase().endsWith(".json")){
        const backup=JSON.parse(await file.text()) as {roster:Array<{id:string;nik:string}>;periods:Record<string,{cells:Record<string,Record<string,{masuk?:string;keluar?:string;status?:string;note?:string;keterangan?:string}>>}>};
        const roster=new Map(backup.roster.map(x=>[x.id,x.nik]));const statusMap:Record<string,string>={"":"present",OFF:"off",L:"holiday",DL:"present",I:"permit",S:"sick",C:"leave"};
        Object.values(backup.periods||{}).forEach(period=>Object.entries(period.cells||{}).forEach(([localId,days])=>Object.entries(days||{}).forEach(([date,value])=>{const code=value.status||"";if(!(code in statusMap)){unsupported++;return}const employeeNo=roster.get(localId);if(!employeeNo)return;rows.push({employee_no:employeeNo,attendance_date:date,first_in:value.masuk||"",last_out:value.keluar||"",status:statusMap[code],source_note:value.note||value.keterangan||"Backup Absensi Armada"})})));
      }else{
        if(!file.name.toLowerCase().includes("catatan kehadiran karyawan"))throw new Error("Gunakan file Catatan Kehadiran Karyawan.xls sebagai sumber utama.");
        const XLSX=await loadLegacyExcelParser();const book=XLSX.read(await file.arrayBuffer(),{type:"array",cellDates:true});const matrix=XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]],{header:1,raw:false,defval:""}) as unknown[][];
        const clean=(v:unknown)=>String(v??"").trim();const key=(v:unknown)=>clean(v).toLowerCase().replace(/[^a-z0-9]/g,"");
        const employeeByName=new Map(employees.map(e=>[key(e.full_name),e.employee_no]));const employeeNos=new Set(employees.map(e=>e.employee_no.toUpperCase()));
        const editDistance=(left:string,right:string)=>{const previous=Array.from({length:right.length+1},(_,i)=>i);for(let i=1;i<=left.length;i++){let diagonal=previous[0];previous[0]=i;for(let j=1;j<=right.length;j++){const saved=previous[j];previous[j]=Math.min(previous[j]+1,previous[j-1]+1,diagonal+(left[i-1]===right[j-1]?0:1));diagonal=saved}}return previous[right.length]};
        const resolveEmployeeNo=(rawName:unknown)=>{
          const normalized=key(rawName);if(!normalized)return undefined;
          const exact=employeeByName.get(normalized);if(exact)return exact;
          // Laporan mesin sering hanya menyimpan nama panggilan/nama depan (mis. ALISA,
          // RUFIKA, DAHNIAR), sedangkan master HCGA menyimpan nama lengkap. Gunakan
          // prefix hanya bila hasilnya unik agar tidak salah mengaitkan karyawan.
          const prefixMatches=employees.filter(e=>{const master=key(e.full_name);return master.startsWith(normalized)||normalized.startsWith(master)});
          if(prefixMatches.length===1){aliasMatches.add(`${clean(rawName)}   ${prefixMatches[0].full_name}`);return prefixMatches[0].employee_no}
          const sourceFirst=key(clean(rawName).split(/\s+/)[0]);const ranked=employees.map(employee=>{const masterFirst=key(clean(employee.full_name).split(/\s+/)[0]);return{employee,distance:editDistance(sourceFirst,masterFirst)}}).sort((a,b)=>a.distance-b.distance);const limit=sourceFirst.length>=5?2:1;
          if(ranked[0]&&ranked[0].distance<=limit&&(!ranked[1]||ranked[1].distance>ranked[0].distance)){aliasMatches.add(`${clean(rawName)}   ${ranked[0].employee.full_name}`);return ranked[0].employee.employee_no}
          return undefined;
        };
        const dateValue=(value:unknown)=>{const s=clean(value);const m=s.match(/(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);if(m)return `${m[3]}-${m[2].padStart(2,"0")}-${m[1].padStart(2,"0")}`;const iso=s.match(/(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/);return iso?`${iso[1]}-${iso[2].padStart(2,"0")}-${iso[3].padStart(2,"0")}`:""};
        const timeValue=(value:unknown)=>{const s=clean(value);const m=s.match(/(\d{1,2}):(\d{2})/);return m?`${m[1].padStart(2,"0")}:${m[2]}`:""};
        const periodText=matrix.flat().map(clean).find(v=>/Tanggal Kehadiran\s*:/i.test(v))||"";const periodMatch=periodText.match(/(\d{4}-\d{2}-\d{2})\s*~\s*(\d{4}-\d{2}-\d{2})/);
        if(periodMatch){
          const start=new Date(`${periodMatch[1]}T00:00:00`),end=new Date(`${periodMatch[2]}T00:00:00`);
          matrix.forEach((headerRow,index)=>{const userLabel=headerRow.findIndex(v=>key(v).startsWith("userid"));const nameLabel=headerRow.findIndex(v=>key(v)==="nama"||key(v)==="name");if(userLabel<0||nameLabel<0)return;const rawId=clean(headerRow[userLabel+1]),name=clean(headerRow[nameLabel+1]);const employeeNo=resolveEmployeeNo(name);
            const nextHeader=matrix.findIndex((row,rowIndex)=>rowIndex>index&&row.some(v=>key(v).startsWith("userid")));const blockEnd=nextHeader>index?nextHeader:Math.min(matrix.length,index+6);const blockRows=matrix.slice(index+1,blockEnd);
            const dayRow=blockRows.find(row=>row.filter(value=>{const day=Number(clean(value));return Number.isInteger(day)&&day>=1&&day<=31}).length>=3)||matrix[index+1]||[];
            const dayIndex=matrix.indexOf(dayRow);const punchRows=matrix.slice(Math.max(index+1,dayIndex+1),blockEnd).filter(row=>row.some(value=>(clean(value).match(/\d{1,2}:\d{2}/g)||[]).length>0));
            if(!employeeNo)fallbackFingerprintNames.add(name||`ID ${rawId}`);let cursor=new Date(start);
            for(let c=0;c<dayRow.length&&cursor<=end;c++){const day=Number(clean(dayRow[c]));if(!day)continue;while(cursor<=end&&cursor.getDate()!==day)cursor.setDate(cursor.getDate()+1);if(cursor>end)break;const punches=punchRows.flatMap(row=>clean(row[c]).match(/\d{1,2}:\d{2}/g)||[]).sort();if(punches.length)rows.push({employee_no:employeeNo||"",fingerprint_no:rawId,attendance_date:localDateKey(cursor),first_in:timeValue(punches[0]),last_out:punches.length>1?timeValue(punches[punches.length-1]):"",status:"present",source_note:`Impor semua baris mesin ${file.name}  ID ${rawId}`});cursor.setDate(cursor.getDate()+1)}
          });
          // NOVHA/NOVA dan SARAI adalah tenaga freelance tanpa kewajiban fingerprint.
          // Setiap impor periode mengisi hari yang masih kosong dengan jadwal tetap.
          const freelanceEmployees=employees.filter(employee=>{const name=key(employee.full_name);return name.startsWith("novha")||name.startsWith("nova")||name.startsWith("sarai")});
          for(const employee of freelanceEmployees){
            for(let date=new Date(start);date<=end;date.setDate(date.getDate()+1)){
              const weekday=date.getDay();if(weekday===0)continue;
              rows.push({employee_no:employee.employee_no,attendance_date:localDateKey(date),first_in:"08:30",last_out:weekday===6?"14:00":"17:00",status:"present",source_note:"Kehadiran default freelance  SeninJumat 08.3017.00  Sabtu 08.3014.00"});
            }
          }          const executiveEmployees=employees.filter(employee=>employee.always_present);
          const importedDates=Array.from(new Set(rows.map(row=>String(row.attendance_date||"")).filter(Boolean)));
          for(const employee of executiveEmployees){
            for(const attendanceDate of importedDates){
              const workDate=new Date(`${attendanceDate}T00:00:00`);if(workDate.getDay()===0)continue;
              rows.push({employee_no:employee.employee_no,attendance_date:attendanceDate,first_in:"",last_out:"",status:"present",source_note:"Kehadiran payroll-only pimpinan  H"});
            }
          }
        }
        if(!rows.length){
          const headerIndex=matrix.findIndex(r=>r.some(c=>key(c)==="nama")||r.some(c=>key(c)==="name"));if(headerIndex<0)throw new Error("Baris identitas Nama/User ID tidak ditemukan pada laporan mesin.");const headers=matrix[headerIndex].map(key);const col=(...names:string[])=>headers.findIndex(h=>names.some(n=>h.includes(n)));const nameCol=col("nama","name"),nikCol=col("nik","nomorinduk","idkaryawan","userid","noid"),dateCol=col("tanggalkehadiran","tanggal","datetime","waktu","catatankehadiran"),inCol=col("jammasuk","masuk","checkin"),outCol=col("jamkeluar","keluar","checkout");if(nameCol<0||dateCol<0)throw new Error("Format blok dikenali tetapi tidak ada catatan jam yang dapat diimpor.");matrix.slice(headerIndex+1).forEach(r=>{const name=clean(r[nameCol]);const rawNik=nikCol>=0?clean(r[nikCol]).toUpperCase():"";const employeeNo=employeeNos.has(rawNik)?rawNik:resolveEmployeeNo(name);const date=dateValue(r[dateCol]);if(!date){unsupported++;return}if(!employeeNo)fallbackFingerprintNames.add(name||`ID ${rawNik}`);rows.push({employee_no:employeeNo||"",fingerprint_no:rawNik,attendance_date:date,first_in:inCol>=0?timeValue(r[inCol]):"",last_out:outCol>=0?timeValue(r[outCol]):"",status:"present",source_note:`Impor ${file.name}`})});
        }
        if(!rows.length)throw new Error("Tidak ada jam masuk/keluar yang dapat dibaca dari file ini.");
      }
      let inserted=0,recovered=0,skipped=0,unmatched=0,invalid=0;for(let i=0;i<rows.length;i+=150){const{data,error}=await supabase.rpc("import_attendance_fill_blanks",{p_rows:rows.slice(i,i+150)});if(error)throw new Error(error.message||error.details||"Fungsi impor absensi belum terpasang");const result=data as {inserted:number;recovered?:number;skipped_existing:number;unmatched_employee:number;invalid?:number};inserted+=Number(result.inserted||0);recovered+=Number(result.recovered||0);skipped+=Number(result.skipped_existing||0);unmatched+=Number(result.unmatched_employee||0);invalid+=Number(result.invalid||0)}
      const aliases=Array.from(aliasMatches);const fallbacks=Array.from(fallbackFingerprintNames);setAttendanceMessage(`Impor selesai: ${inserted} tanggal kosong diisi, ${recovered} data yang pernah tertimpa berhasil dipulihkan, ${skipped} data lama dipertahankan, ${unmatched} karyawan tidak cocok, ${invalid} baris tidak valid.${aliases.length?` Nama diselaraskan: ${aliases.join(", ")}.`:""}${fallbacks.length?` Nama memakai fallback fingerprint/perlu dicek: ${fallbacks.join(", ")}.`:""}${unsupported?` ${unsupported} baris sumber tidak dapat dibaca.`:""}`);await loadAttendanceReport();
    }catch(error){const detail=error instanceof Error?error.message:typeof error==="object"&&error&&"message"in error?String((error as {message:unknown}).message):String(error);setAttendanceMessage(`Impor gagal: ${detail}`)}finally{setAttendanceImporting(false)}
  }

  async function loadAttendance(date: string) {
    const { data } = await supabase
      .from("attendance_daily_directory")
      .select("*")
      .eq("attendance_date", date)
      .order("employee_no");
    setAttendanceRows((data as AttendanceRow[] | null) ?? []);
  }
  async function loadAttendanceReport(from=reportFrom,to=reportTo,mode=workPeriodKey) {
    const requestId=++attendanceReportRequestRef.current;
    if (!mode){if(requestId===attendanceReportRequestRef.current)setAttendanceRows([]);return}
    if(!from||!to||from>to)return;
    const { data,error } = await supabase
      .from("attendance_daily_directory")
      .select("*")
      .gte("attendance_date", from)
      .lte("attendance_date", to)
      .order("attendance_date")
      .order("employee_no");
    if(requestId!==attendanceReportRequestRef.current)return;
    if(error){setAttendanceMessage(`Laporan absensi belum dapat dimuat: ${error.message}`);return}
    setAttendanceRows((data as AttendanceRow[] | null) ?? []);
  }
  async function openPayrollManagementReport(mode:"transfer"|"pph"){
    if(!payrollDetails.length)return;
    setAttendanceMessage("");
    await loadAttendanceReport(payrollDetails[0].period_start,payrollDetails[0].period_end,"payroll-report");
    setPayrollReportMode(mode);
  }
  async function printPayrollManagementReport(){
    // Muat ulang absensi tepat sebelum mencetak, supaya PDF selalu memakai data
    // absensi terbaru meskipun laporan ini sudah dibuka sebelum ada koreksi absensi.
    if(payrollDetails.length&&payrollReportMode==="transfer"){
      await loadAttendanceReport(payrollDetails[0].period_start,payrollDetails[0].period_end,"payroll-report");
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    }
    printIsolatedDocument(".payroll-management-report","Laporan Payroll","landscape");
  }
  async function loadPayrollAccountabilityAttachments(reportId:string){
    const{data,error}=await supabase.from("payroll_accountability_attachments").select("id,file_path,file_name,content_type,uploaded_at").eq("report_id",reportId).order("uploaded_at");
    if(error){setPayrollAccountabilityMessage(error.message);return}
    const rows=(data as PayrollAccountabilityAttachment[]|null)??[];
    const withUrls=await Promise.all(rows.map(async row=>{
      const signed=await supabase.storage.from("payroll-accountability-files").createSignedUrl(row.file_path,3600);
      return {...row,url:signed.data?.signedUrl||""};
    }));
    setPayrollAccountabilityAttachments(withUrls);
  }
  async function openPayrollAccountability(run:PayrollRunSummary){
    setPayrollAccountabilityBusy(true);setPayrollAccountabilityMessage("");setPayrollAccountabilitySupersededCount(0);
    const existing=await supabase.from("payroll_accountability_reports").select("*").eq("payroll_run_id",run.payroll_run_id).is("superseded_at",null).maybeSingle();
    if(existing.error){setPayrollAccountabilityBusy(false);setPayrollAccountabilityMessage(existing.error.message);return}
    let report=existing.data as any;
    if(!report){
      const created=await supabase.from("payroll_accountability_reports").insert({payroll_run_id:run.payroll_run_id,version_no:run.version_no||1}).select("*").single();
      if(created.error){setPayrollAccountabilityBusy(false);setPayrollAccountabilityMessage(created.error.message);return}
      report=created.data;
    }
    const superseded=await supabase.from("payroll_accountability_reports").select("id",{count:"exact",head:true}).eq("payroll_run_id",run.payroll_run_id).not("superseded_at","is",null);
    setPayrollAccountabilitySupersededCount(superseded.count||0);
    setPayrollAccountabilityReport({id:report.id,payroll_run_id:report.payroll_run_id,uraian:report.uraian||"",prepared_by_name:report.prepared_by_name||"Junardi Ridwan",prepared_by_title:report.prepared_by_title||"Supervisor HCGA",approved_by_name:report.approved_by_name||"Veronika Rettob",approved_by_title:report.approved_by_title||"Direktur"});
    await loadPayrollAccountabilityAttachments(report.id);
    setPayrollAccountabilityBusy(false);
    setPayrollAccountabilityOpen(true);
  }
  async function openPayrollAccountabilityForDirector(run:DirectorPayrollFinal){
    setPayrollAccountabilityBusy(true);setPayrollAccountabilityMessage("");setPayrollAccountabilitySupersededCount(0);
    const existing=await supabase.from("payroll_accountability_reports").select("*").eq("payroll_run_id",run.payroll_run_id).is("superseded_at",null).maybeSingle();
    if(existing.error){setPayrollAccountabilityBusy(false);setPayrollAccountabilityMessage(existing.error.message);return}
    if(!existing.data){setPayrollAccountabilityBusy(false);setPayrollAccountabilityMessage("Laporan Pertanggungjawaban belum diterbitkan HCGA untuk periode ini.");return}
    const report=existing.data as any;
    setPayrollAccountabilityReport({id:report.id,payroll_run_id:report.payroll_run_id,uraian:report.uraian||"",prepared_by_name:report.prepared_by_name||"Junardi Ridwan",prepared_by_title:report.prepared_by_title||"Supervisor HCGA",approved_by_name:report.approved_by_name||"Veronika Rettob",approved_by_title:report.approved_by_title||"Direktur"});
    await loadPayrollAccountabilityAttachments(report.id);
    const rowsResult=await supabase.rpc("get_director_payroll_accountability_rows",{p_payroll_run_id:run.payroll_run_id});
    if(rowsResult.error){setPayrollAccountabilityBusy(false);setPayrollAccountabilityMessage(rowsResult.error.message);return}
    setDirectorAccountabilityRows((rowsResult.data as AccountabilityRow[]|null)??[]);
    setDirectorAccountabilityRun(run);
    setPayrollAccountabilityBusy(false);
    setPayrollAccountabilityOpen(true);
  }
  function updatePayrollAccountabilityField<K extends keyof PayrollAccountabilityReport>(field:K,value:PayrollAccountabilityReport[K]){
    setPayrollAccountabilityReport(prev=>prev?{...prev,[field]:value}:prev);
  }
  async function savePayrollAccountabilityFields(){
    if(!payrollAccountabilityReport?.id)return;
    setPayrollAccountabilityBusy(true);
    const{error}=await supabase.from("payroll_accountability_reports").update({
      uraian:payrollAccountabilityReport.uraian,
      prepared_by_name:payrollAccountabilityReport.prepared_by_name,
      prepared_by_title:payrollAccountabilityReport.prepared_by_title,
      approved_by_name:payrollAccountabilityReport.approved_by_name,
      approved_by_title:payrollAccountabilityReport.approved_by_title,
    }).eq("id",payrollAccountabilityReport.id);
    setPayrollAccountabilityBusy(false);
    setPayrollAccountabilityMessage(error?error.message:"Tersimpan.");
  }
  // V17.35: mengisi otomatis "Uraian" (catatan khusus) LPJ Gaji -- khusus menjelaskan
  // kuirk pembayaran gaji Junardi sendiri (masuk ke rekening penampung yang sama dengan
  // rekening penerima dana payroll dari perusahaan, sehingga tidak ada bukti transfer
  // terpisah untuk gaji yang bersangkutan) -- dihitung dari net_pay aktual payrollDetails
  // periode berjalan (bukan angka tetap), supaya otomatis menyesuaikan bila nominal gaji
  // berubah tiap periode. Redaksi disederhanakan atas arahan user 30 September 2026 --
  // hanya satu kalimat tentang Junardi, tanpa uraian rincian Veronika/Max Rettob.
  async function autofillAccountabilityUraian(){
    if(!payrollAccountabilityReport?.id||directorAccountabilityRun)return;
    const junardiRow=payrollDetails.find(r=>r.employee_no==="HO-003");
    if(!junardiRow){setPayrollAccountabilityMessage("Karyawan an. Junardi (HO-003) tidak ditemukan pada payroll run ini -- catatan khusus tidak bisa diisi otomatis.");return;}
    const junardi=junardiRow.net_pay||0;
    const text=`Gaji an. Junardi ${payrollMoney(junardi)} dibayarkan langsung ke rekening yang sama dengan rekening penerima dana payroll dari perusahaan, sehingga tidak tersedia bukti transfer terpisah untuk pembayaran gaji yang bersangkutan.`;
    setPayrollAccountabilityBusy(true);
    const{error}=await supabase.from("payroll_accountability_reports").update({uraian:text}).eq("id",payrollAccountabilityReport.id);
    setPayrollAccountabilityBusy(false);
    if(error){setPayrollAccountabilityMessage(error.message);return;}
    setPayrollAccountabilityReport(prev=>prev?{...prev,uraian:text}:prev);
    setPayrollAccountabilityMessage("Catatan khusus terisi otomatis & tersimpan.");
  }
  async function uploadPayrollAccountabilityFiles(files:FileList){
    if(!payrollAccountabilityReport?.id||!files.length)return;
    setPayrollAccountabilityBusy(true);setPayrollAccountabilityMessage("Mengunggah…");
    for(const file of Array.from(files)){
      const safe=file.name.replace(/[^a-zA-Z0-9._-]/g,"-");
      const path=`${payrollAccountabilityReport.payroll_run_id}/${crypto.randomUUID()}-${safe}`;
      const upload=await supabase.storage.from("payroll-accountability-files").upload(path,file,{contentType:file.type,upsert:false});
      if(upload.error){setPayrollAccountabilityMessage(`Gagal mengunggah ${file.name}: ${upload.error.message}`);continue}
      const insertRow=await supabase.from("payroll_accountability_attachments").insert({report_id:payrollAccountabilityReport.id,file_path:path,file_name:file.name,content_type:file.type});
      if(insertRow.error)setPayrollAccountabilityMessage(insertRow.error.message);
    }
    await loadPayrollAccountabilityAttachments(payrollAccountabilityReport.id);
    setPayrollAccountabilityBusy(false);
  }
  async function removePayrollAccountabilityAttachment(attachment:PayrollAccountabilityAttachment){
    if(!payrollAccountabilityReport?.id)return;
    setPayrollAccountabilityBusy(true);
    await supabase.storage.from("payroll-accountability-files").remove([attachment.file_path]);
    const{error}=await supabase.from("payroll_accountability_attachments").delete().eq("id",attachment.id);
    if(error)setPayrollAccountabilityMessage(error.message);
    await loadPayrollAccountabilityAttachments(payrollAccountabilityReport.id);
    setPayrollAccountabilityBusy(false);
  }
  function closePayrollAccountability(){
    setPayrollAccountabilityOpen(false);
    setPayrollAccountabilityReport(null);
    setPayrollAccountabilityAttachments([]);
    setPayrollAccountabilityMessage("");
    setPayrollAccountabilitySupersededCount(0);
    setDirectorAccountabilityRun(null);
    setDirectorAccountabilityRows([]);
  }
  function printPayrollAccountabilityReport(){
    printIsolatedDocument(".payroll-accountability-report","Laporan Pertanggungjawaban Gaji","landscape");
  }
  function applyWorkPeriod(key: string) {
    setWorkPeriodKey(key);
    const period = periodChoices.find((item) => item.key === key);
    if (!period) {
      return;
    }
    setReportFrom(period.start_date);
    setReportTo(period.end_date);
    setAttendanceDate(period.end_date);
    void loadOperationalCalendar(period.representative_id);
  }
  function changeReportFrom(value: string) {
    if(workPeriodKey==="manual"){setReportFrom(value);if(reportTo<value)setReportTo(value);return}
    if (!activeWorkPeriod) return;
    const from = value < activeWorkPeriod.start_date ? activeWorkPeriod.start_date : value;
    const latest = new Date(`${from}T00:00:00`);
    latest.setDate(latest.getDate() + 29);
    const maximum = localDateKey(latest) < activeWorkPeriod.end_date
      ? localDateKey(latest)
      : activeWorkPeriod.end_date;
    setReportFrom(from);
    if (reportTo > maximum || reportTo < from) setReportTo(maximum);
  }
  function changeReportTo(value: string) {
    if(workPeriodKey==="manual"){setReportTo(value);return}
    if (!activeWorkPeriod) return;
    const latest = new Date(`${reportFrom}T00:00:00`);
    latest.setDate(latest.getDate() + 29);
    const maximum = localDateKey(latest) < activeWorkPeriod.end_date
      ? localDateKey(latest)
      : activeWorkPeriod.end_date;
    if (value > maximum) {
      setReportTo(maximum);
      setAttendanceMessage("Rentang laporan dibatasi maksimum 30 hari dan tidak boleh melewati periode terpilih.");
    } else setReportTo(value);
  }
  async function loadAttendanceSettings() {
    const [s, c, p,wp,wd,pa,so] = await Promise.all([
      supabase.from("shifts").select("*").order("code"),
      supabase
        .from("work_calendars")
        .select("id,code,name,effective_from,effective_until,is_active")
        .order("code"),
      supabase
        .from("attendance_periods")
        .select("id,code,start_date,end_date,status")
        .order("start_date", { ascending: false }),
      supabase.from("weekly_shift_patterns").select("*").order("code"),
      supabase.from("weekly_shift_pattern_days").select("*").order("weekday"),
      supabase.from("employee_pattern_assignments").select("*").order("effective_from",{ascending:false}),
      supabase.from("employee_schedule_overrides").select("*").order("created_at",{ascending:false}).limit(100),
    ]);
    setShifts((s.data as ShiftRow[] | null) ?? []);
    setCalendars((c.data as CalendarRow[] | null) ?? []);
    setPeriods((p.data as PeriodRow[] | null) ?? []);
    setWeeklyPatterns((wp.data as WeeklyPatternRow[]|null)??[]);
    setWeeklyPatternDays((wd.data as WeeklyPatternDayRow[]|null)??[]);
    setPatternAssignments((pa.data as PatternAssignmentRow[]|null)??[]);
    setScheduleOverrides((so.data as ScheduleOverrideRow[]|null)??[]);
    const loadedPeriods=(p.data as PeriodRow[]|null)??[];
    if(!workPeriodKey&&loadedPeriods.length){
      const today=new Date().toISOString().slice(0,10);
      const preferred=loadedPeriods.find(item=>today>=item.start_date&&today<=item.end_date)??loadedPeriods[0];
      const key=`${preferred.start_date}|${preferred.end_date}`;
      setWorkPeriodKey(key);setReportFrom(preferred.start_date);setReportTo(preferred.end_date);setAttendanceDate(preferred.end_date);void loadOperationalCalendar(preferred.id);
    }
  }
  async function loadOperationalCalendar(periodId: string) {
    setSelectedPeriodId(periodId);
    if (!periodId) return setOperationalDays([]);
    const { data } = await supabase
      .from("operational_period_calendar_directory")
      .select("*")
      .eq("attendance_period_id", periodId)
      .order("work_date");
    setOperationalDays((data as OperationalDayRow[] | null) ?? []);
  }
  async function openOperationalPeriod(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    const { data, error } = await supabase.rpc("open_monthly_operational_period", {
      p_period_month: `${newPeriodMonth}-01`,
    });
    setAttendanceMessage(
      error
        ? error.message
        : `Periode berhasil dibuka untuk ${data} perusahaan. Payroll dan kalender harian sudah dibuat.`,
    );
    if (!error) {
      setPeriodModal(false);
      await loadAttendanceSettings();
    }
    setSubmitting(false);
  }
  const visibleAttendance = attendanceRows.filter(
    (r) =>
      (reportEmployees.length === 0 ||
        reportEmployees.includes(r.employee_id)) &&
      (reportEmployee === "all" || r.employee_id === reportEmployee),
  );
  const visibleAttendanceSummary=summarizeAttendanceRows(visibleAttendance);
  const effectiveReportPeriod=activeWorkPeriod||periodChoices.find(period=>period.start_date===reportFrom&&period.end_date===reportTo);
  const attendanceRosterEmployees=employees.filter(employee=>{const start=effectiveReportPeriod?.start_date||(workPeriodKey==="manual"?reportFrom:"");const end=effectiveReportPeriod?.end_date||(workPeriodKey==="manual"?reportTo:"");if(!start||!end)return employee.status!=="inactive";return(!employee.join_date||employee.join_date<=end)&&(!employee.inactive_date||employee.inactive_date>=start)});
  function exportAttendance() {
    const exportRows=attendanceSection==="report"?attendanceRows.filter(row=>reportEmployees.length===0||reportEmployees.includes(row.employee_id)):visibleAttendance;
    const rows = [
      [
        "Tanggal",
        "NIK",
        "Nama",
        "Lokasi",
        "Shift",
        "Masuk",
        "Keluar",
        "Terlambat (menit)",
        "Jam Kerja (menit)",
        "Status",
      ],
      ...exportRows.map((r) => [
        r.attendance_date,
        r.employee_no,
        r.full_name,
        r.work_location,
        r.shift_code,
        r.first_in ? new Date(r.first_in).toLocaleTimeString("id-ID") : "",
        r.last_out ? new Date(r.last_out).toLocaleTimeString("id-ID") : "",
        r.late_minutes,
        r.worked_minutes,
        r.status,
      ]),
    ];
    const csv = rows
      .map((row) =>
        row.map((v) => `"${String(v ?? "").replaceAll('"', '""')}"`).join(","),
      )
      .join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["\uFEFF" + csv], { type: "text/csv" }),
    );
    a.download = `laporan-absensi-${reportFrom}-${reportTo}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }
  async function createShift(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    const { error } = await supabase.from("shifts").insert({
      ...newShift,
      crosses_midnight: newShift.end_time <= newShift.start_time,
    });
    setAttendanceMessage(
      error ? error.message : "Shift baru berhasil disimpan.",
    );
    if (!error) {
      setShiftModal(false);
      await loadAttendanceSettings();
    }
    setSubmitting(false);
  }
  function openShiftEdit(shift: ShiftRow) {
    const period = activeWorkPeriod ?? periodChoices[0];
    setEditingShift(shift);
    setShiftEdit({
      name: shift.name,
      start_time: shift.start_time.slice(0, 5),
      end_time: shift.end_time.slice(0, 5),
      late_tolerance_minutes: shift.late_tolerance_minutes,
      break_minutes: shift.break_minutes,
      effective_from: period?.start_date ?? new Date().toISOString().slice(0, 10),
      recalculate_existing: true,
      recalculate_from: period?.start_date ?? "",
      recalculate_to: period?.end_date ?? "",
            });
          }

  async function updateShift(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingShift) return;
    setSubmitting(true);
    const { error } = await supabase.rpc("update_shift_version", {
      p_shift_id: editingShift.id,
      p_name: shiftEdit.name,
      p_start_time: shiftEdit.start_time,
      p_end_time: shiftEdit.end_time,
      p_late_tolerance_minutes: shiftEdit.late_tolerance_minutes,
      p_break_minutes: shiftEdit.break_minutes,
      p_effective_from: shiftEdit.effective_from,
      p_recalculate_from: shiftEdit.recalculate_existing ? shiftEdit.recalculate_from || null : null,
      p_recalculate_to: shiftEdit.recalculate_existing ? shiftEdit.recalculate_to || null : null,
    });
    setAttendanceMessage(error ? error.message : "Shift berhasil diperbarui. Versi lama tetap tersimpan untuk histori.");
    if (!error) {
      setEditingShift(null);
      await loadAttendanceSettings();
      if (shiftEdit.recalculate_existing) await loadAttendanceReport();
    }
    setSubmitting(false);
  }
  async function assignShift(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    const { error } = await supabase.rpc("assign_employee_shift", {
      p_employee_id: assignment.employee_id,
      p_shift_id: assignment.shift_id,
      p_calendar_id: assignment.calendar_id,
      p_effective_from: assignment.effective_from,
      p_effective_until: null,
    });
    setAttendanceMessage(
      error ? error.message : "Penugasan shift berhasil disimpan.",
    );
    setSubmitting(false);
  }
  const activeScheduleEmployees=employees.filter(employee=>employee.status==="active");
  function toggleScheduleEmployee(id:string){setSelectedScheduleEmployees(current=>current.includes(id)?current.filter(value=>value!==id):[...current,id])}
  async function saveWeeklyPattern(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setSubmitting(true);
    const days=patternForm.days.map(day=>({...day,shift_id:day.is_off?null:day.shift_id}));
    if(days.some(day=>!day.is_off&&!day.shift_id)){setAttendanceMessage("Pilih jam kerja atau OFF untuk seluruh hari SeninMinggu.");setSubmitting(false);return}
    const {error}=await supabase.rpc("save_weekly_shift_pattern",{p_id:null,p_code:patternForm.code,p_name:patternForm.name,p_description:patternForm.description,p_days:days});
    setAttendanceMessage(error?error.message:"Pola shift mingguan berhasil disimpan.");if(!error){setPatternForm({code:"",name:"",description:"",days:[1,2,3,4,5,6,7].map(weekday=>({weekday,shift_id:"",is_off:weekday===7}))});await loadAttendanceSettings()}setSubmitting(false);
  }
  async function assignWeeklyPattern(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(!selectedScheduleEmployees.length){setAttendanceMessage("Pilih minimal satu karyawan.");return}setSubmitting(true);
    const {error}=await supabase.rpc("assign_weekly_pattern",{p_employee_ids:selectedScheduleEmployees,p_pattern_id:patternPlacement.pattern_id,p_calendar_id:patternPlacement.calendar_id||null,p_effective_from:patternPlacement.effective_from,p_effective_until:patternPlacement.effective_until||null});
    setAttendanceMessage(error?error.message:`Pola shift diterapkan ke ${selectedScheduleEmployees.length} karyawan.`);if(!error)await loadAttendanceSettings();setSubmitting(false);
  }
  async function saveScheduleOverride(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(!selectedScheduleEmployees.length){setAttendanceMessage("Pilih minimal satu karyawan.");return}setSubmitting(true);
    const {error}=await supabase.rpc("create_schedule_override",{p_employee_ids:selectedScheduleEmployees,p_start_date:scheduleOverride.start_date,p_end_date:scheduleOverride.end_date,p_shift_id:scheduleOverride.is_off?null:scheduleOverride.shift_id,p_is_off:scheduleOverride.is_off,p_reason:scheduleOverride.reason});
    setAttendanceMessage(error?error.message:`Jadwal khusus tersimpan untuk ${selectedScheduleEmployees.length} karyawan.`);if(!error)await loadAttendanceSettings();setSubmitting(false);
  }
  async function recalculateAttendanceFromSchedule(){
    const period=activeWorkPeriod??periodChoices[0];
    if(!period){setAttendanceMessage("Buka atau pilih periode absensi terlebih dahulu.");return}
    setSubmitting(true);
    setAttendanceMessage(`Menghitung ulang status kehadiran periode ${period.start_date} s.d. ${period.end_date} tanpa menghapus data mesin...`);
    const {data,error}=await supabase.rpc("recalculate_attendance_after_schedule",{p_start:period.start_date,p_end:period.end_date});
    if(error){setAttendanceMessage(error.message)}else{
      const result=(data??{}) as {processed?:number;rows_before?:number;rows_after?:number};
      setAttendanceMessage(`Proses ulang selesai: ${result.processed??0} catatan diperbarui. Jam masukkeluar tetap tersimpan (${result.rows_before??0}   ${result.rows_after??0} baris).`);
      await Promise.all([loadAttendanceReport(),loadAttendanceSettings()]);
    }
    setSubmitting(false);
  }
  function openCorrection(row: AttendanceRow) {
    const time = (value: string | null) =>
      value
        ? new Date(value).toLocaleTimeString("en-GB", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          })
        : "";
    setCorrectionRow(row);
    setCorrection({
      first_in: time(row.first_in),
      last_out: time(row.last_out),
      status: row.status,
      reason: "",
    });
  }
  function openAdminAttendanceCorrection(row: AttendanceRow) {
    const time = (value:string|null) => value ? new Date(value).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit",hour12:false}) : "";
    setManualEntry({employee_id:row.employee_id,attendance_date:row.attendance_date,end_date:row.attendance_date,first_in:time(row.first_in),last_out:time(row.last_out),status:row.status,reason:row.status==="duty_outside"?"Dinas luar kantor  jam fingerprint dipertahankan":"Koreksi data kehadiran oleh HCGA",duty_in:row.status==="duty_outside",duty_out:row.status==="duty_outside"});
    setManualModal(true);
  }
  async function submitCorrection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!correctionRow) return;
    setSubmitting(true);
    const zone = (value: string) =>
      value
        ? new Date(
            `${correctionRow.attendance_date}T${value}:00+07:00`,
          ).toISOString()
        : null;
    const { error } = await supabase.rpc("submit_attendance_correction", {
      p_attendance_daily_id: correctionRow.id,
      p_requested_first_in: zone(correction.first_in),
      p_requested_last_out: zone(correction.last_out),
      p_requested_status: correction.status,
      p_reason: correction.reason,
    });
    setAttendanceMessage(
      error ? error.message : "Pengajuan koreksi berhasil dikirim ke HCGA.",
    );
    if (!error) {
      setCorrectionRow(null);
      await loadRequests();
    }
    setSubmitting(false);
  }

  async function processAttendance() {
    setAttendanceMessage("Memproses absensi");
    const { error } = await supabase.rpc("process_attendance_range", {
      p_start: attendanceDate,
      p_end: attendanceDate,
    });
    setAttendanceMessage(
      error ? error.message : "Absensi harian berhasil diproses.",
    );
    if (!error) await loadAttendance(attendanceDate);
  }

  async function saveManualAttendance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setManualSuccess("");
    // V16.1 fix: bersihkan pesan lama supaya pesan gagal simpan (mis. periode
    // terkunci, alasan kurang, atau gagal verifikasi) selalu tampil di dalam
    // modal ini sendiri, bukan hanya di attendanceMessage yang sebelumnya cuma
    // dirender di layar Laporan Kehadiran (tidak terlihat sama sekali saat
    // modal Input Absensi Manual terbuka dari layar Home).
    setAttendanceMessage("");
    setSubmitting(true);
    const entry={...manualEntry};
    const isRange=entry.end_date>entry.attendance_date;
    const response=isRange?await supabase.rpc("manual_attendance_range",{p_employee_id:manualEntry.employee_id,p_start_date:manualEntry.attendance_date,p_end_date:manualEntry.end_date,p_first_in:manualEntry.first_in||null,p_last_out:manualEntry.last_out||null,p_status:manualEntry.status,p_reason:[manualEntry.duty_in?"DINAS MASUK":"",manualEntry.duty_out?"DINAS PULANG":"",manualEntry.reason].filter(Boolean).join("  ")}):await supabase.rpc("manual_attendance_correction",{p_employee_id:manualEntry.employee_id,p_date:manualEntry.attendance_date,p_first_in:manualEntry.first_in||null,p_last_out:manualEntry.last_out||null,p_status:manualEntry.status,p_reason:manualEntry.reason,p_duty_in:manualEntry.duty_in,p_duty_out:manualEntry.duty_out});
    const {data,error}=response;
    const result=data as {saved?:boolean;had_existing?:boolean;processed_days?:number;skipped_days?:number}|null;
    if(!error){
      const verification=await supabase.from("attendance_daily_directory").select("id,attendance_date").eq("employee_id",entry.employee_id).gte("attendance_date",entry.attendance_date).lte("attendance_date",entry.end_date||entry.attendance_date);
      if(verification.error){setAttendanceMessage(`Absensi tersimpan, tetapi verifikasi laporan gagal: ${verification.error.message}`);setSubmitting(false);return}
      if((verification.data?.length??0)===0){setAttendanceMessage("Penyimpanan belum terverifikasi. Formulir tetap dibuka dan data lama tidak dihapus; silakan coba kembali.");setSubmitting(false);return}
    }
    setAttendanceMessage(
      error ? error.message : isRange?`${result?.processed_days??0} hari berhasil diproses; ${result?.skipped_days??0} hari OFF/libur dilewati. Formulir lama sudah dibersihkan.`:`${result?.had_existing?"Data sebelumnya berhasil diperbarui":"Absensi manual berhasil dibuat"}. Jam masukkeluar tersimpan dan laporan Super Admin/Employee telah disinkronkan.`,
    );
    if (!error) {
      setManualSuccess(isRange
        ? `${result?.processed_days??0} hari berhasil diproses; ${result?.skipped_days??0} hari OFF/libur dilewati. Form siap untuk input berikutnya.`
        : `${result?.had_existing?"Data sebelumnya berhasil diperbarui":"Absensi manual berhasil dibuat"}. Form siap untuk input berikutnya.`);
      setManualExisting(null);
      setManualEntry(freshManualEntry());
      setAttendanceDate(entry.attendance_date);
       // V15.93 fix: laporan periode WAJIB selalu disegarkan di sini, terlepas dari
       // attendanceSection yang sedang aktif saat form disimpan (form ini adalah modal
       // yang bisa dibuka dari layar "home"). Sebelumnya refresh hanya jalan kalau
       // attendanceSection==="report", jadi begitu HCGA pindah ke Laporan Kehadiran,
       // baris attendanceRows yang tampil masih data lama sampai periode dipilih ulang.
       // V16.1 fix: SELALU kirim start/end/mode eksplisit ke loadAttendanceReport saat
       // periodenya ditemukan (bukan cuma waktu workPeriodKey berbeda). Sebelumnya, kalau
       // workPeriodKey kebetulan SUDAH sama dengan matchingPeriod.key (mis. modal dibuka
       // dari Home sebelum loadAttendanceSettings() selesai mengisi periode), kode jatuh
       // ke cabang "else" dan memanggil loadAttendanceReport() tanpa argumen. Karena
       // reportFrom/reportTo/workPeriodKey saat itu masih string kosong ("" — nilai awal
       // useState), loadAttendanceReport() langsung mengosongkan attendanceRows menjadi []
       // (lihat guard "if(!mode)"), sehingga Laporan Kehadiran tampil BLANK sampai HCGA
       // memilih ulang dropdown periode secara manual (yang baru men-trigger effect
       // [reportFrom,reportTo,workPeriodKey] dan memuat ulang datanya).
       const matchingPeriod=periodChoices.find(period=>entry.attendance_date>=period.start_date&&entry.attendance_date<=period.end_date);
       if(matchingPeriod){
         if(workPeriodKey!==matchingPeriod.key){
           setWorkPeriodKey(matchingPeriod.key);setReportFrom(matchingPeriod.start_date);setReportTo(matchingPeriod.end_date);
         }
         await loadAttendanceReport(matchingPeriod.start_date,matchingPeriod.end_date,matchingPeriod.key);
       } else if (workPeriodKey) {
         await loadAttendanceReport();
       }
       await loadAttendance(entry.attendance_date);
    }
    setSubmitting(false);
  }
  const qfTime=(value:string|null|undefined)=>value?new Date(value).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit",hour12:false}):"";
  function quickFixRows(employeeId:string){
    const out:Array<{date:string;dayLabel:string;dateLabel:string;row:AttendanceRow|undefined;incomplete:boolean;holidayLabel:string|null}>=[];
    if(!employeeId||!reportFrom||!reportTo||reportFrom>reportTo)return out;
    const emp=attendanceRosterEmployees.find(e=>e.id===employeeId);
    const rowsByDate=new Map(attendanceRows.filter(r=>r.employee_id===employeeId).map(r=>[r.attendance_date,r]));
    const calByDate=new Map<string,OperationalDayRow>();
    const calByCompanyDate=new Map<string,OperationalDayRow>();
    operationalDays.forEach(day=>{
      if(!calByDate.has(day.work_date))calByDate.set(day.work_date,day);
      calByCompanyDate.set(`${day.company_code}|${day.work_date}`,day);
    });
    const calendarFor=(date:string)=>emp?calByCompanyDate.get(`${emp.company_code}|${date}`)??calByDate.get(date):calByDate.get(date);
    const holidayName=(cal:OperationalDayRow)=>cal.notes?.trim()||(cal.day_type==="national_holiday"?"Libur Nasional":cal.day_type==="collective_leave"?"Cuti Bersama":"OFF");
    const cursor=new Date(`${reportFrom}T00:00:00`);
    const end=new Date(`${reportTo}T00:00:00`);
    while(cursor<=end&&out.length<62){
      const date=localDateKey(cursor);
      const row=rowsByDate.get(date);
      const cal=calendarFor(date);
      const isSunday=cursor.getDay()===0;
      const holidayLabel=cal&&cal.day_type!=="workday"?holidayName(cal):!cal&&isSunday?"Libur Mingguan":null;
      const incomplete=!row?!holidayLabel:((row.status==="present"||row.status==="late")&&(!row.first_in||!row.last_out));
      out.push({
        date,
        dayLabel:cursor.toLocaleDateString("id-ID",{weekday:"short"}).replace(".",""),
        dateLabel:cursor.toLocaleDateString("id-ID",{day:"2-digit",month:"short"}).replace(" ","-"),
        row,
        incomplete,
        holidayLabel:!row?holidayLabel:null,
      });
      cursor.setDate(cursor.getDate()+1);
    }
    return out;
  }
  function openQuickFixDate(date:string,row?:AttendanceRow){
    setQuickFixMessage("");
    setQuickFixDraft({
      first_in:qfTime(row?.first_in),
      last_out:qfTime(row?.last_out),
      status:row?.status||"present",
    });
    setQuickFixOpenDate(date);
  }
  async function saveQuickFix(employeeId:string,date:string){
    if(!quickFixDraft.status){setQuickFixMessage("Pilih status kehadiran dulu.");return false}
    if((quickFixDraft.status==="present"||quickFixDraft.status==="late")&&!quickFixDraft.first_in){setQuickFixMessage("Isi jam masuk untuk status hadir/terlambat.");return false}
    setQuickFixSaving(true);setQuickFixMessage("");
    const{error}=await supabase.rpc("manual_attendance_correction",{p_employee_id:employeeId,p_date:date,p_first_in:quickFixDraft.first_in||null,p_last_out:quickFixDraft.last_out||null,p_status:quickFixDraft.status,p_reason:"Koreksi cepat absensi oleh HCGA",p_duty_in:false,p_duty_out:false});
    setQuickFixSaving(false);
    if(error){setQuickFixMessage(error.message);return false}
    await loadAttendanceReport();
    return true;
  }
  async function handleQuickFixSaveAndNext(employeeId:string,date:string){
    const list=quickFixRows(employeeId);
    const ok=await saveQuickFix(employeeId,date);
    if(!ok)return;
    const next=list.find(r=>r.date>date&&r.incomplete);
    if(next){openQuickFixDate(next.date,next.row)}else{setQuickFixOpenDate(null);setQuickFixMessage("Semua tanggal pada periode ini sudah lengkap.")}
  }

  useEffect(() => {
    if (!user) return;
    Promise.all([
      supabase
        .from("positions")
        .select("id,name,code")
        .eq("is_active", true)
        .order("name"),
      supabase.from("work_locations").select("id,name,code").order("name"),
      supabase.from("employment_types").select("id,name,code").order("name"),
    ]).then(([p, l, t]) => {
      setPositions((p.data as ReferenceOption[] | null) ?? []);
      setLocations((l.data as ReferenceOption[] | null) ?? []);
      setEmploymentTypes((t.data as ReferenceOption[] | null) ?? []);
    });
  }, [user]);

  function exportEmployees() {
    const sourceRows=employeeReportOpen?employeeReportRows:visibleEmployees;
    const rows = [
      ["NIK", "Nama", "Perusahaan", "Jabatan", "Departemen", "Pendidikan", "Jenis Kelamin", "Lokasi", "Status Kerja", "PTKP", "Status"],
      ...sourceRows.map((e) => [
        e.employee_no,
        e.full_name,
        e.company,
        e.position,
        e.department,
        e.education_level||"Belum diisi",
        e.gender||"Belum diisi",
        e.work_location,
        e.employment_type,
        e.ptkp_code,
        e.status,
      ]),
    ];
    const csv = rows
      .map((row) =>
        row
          .map((cell) => `"${String(cell ?? "").replaceAll('"', '""')}"`)
          .join(","),
      )
      .join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }),
    );
    link.download = `armada-karyawan-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  async function createEmployee(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setEmployeeMessage("");
    setSubmitting(true);
    const { data: createdEmployeeId, error } = await supabase.rpc("create_employee", {
      p_employee_no: newEmployee.employee_no,
      p_full_name: newEmployee.full_name,
      p_position_id: newEmployee.position_id,
      p_work_location_id: newEmployee.work_location_id,
      p_employment_type_id: newEmployee.employment_type_id,
      p_ptkp_code: newEmployee.ptkp_code,
      p_join_date: newEmployee.join_date || null,
      p_work_email: newEmployee.work_email || null,
    });
    if (error)
      setEmployeeMessage(
        error.message.includes("duplicate")
          ? "NIK atau email sudah digunakan."
          : "Data belum dapat disimpan. Pastikan Paket 6 sudah dipasang.",
      );
    else {
      const joinDate = newEmployee.join_date || new Date().toISOString().slice(0, 10);
      const probationEnd = new Date(joinDate + "T00:00:00");
      probationEnd.setMonth(probationEnd.getMonth() + Number(newEmployee.probation_months));
      probationEnd.setDate(probationEnd.getDate() - 1);
      await supabase
        .from("employees")
        .update({
          employment_relationship: newEmployee.employment_relationship,
          lifecycle_status: newEmployee.employment_relationship === "pkwtt" ? "probation" : "contract_active",
          probation_start: newEmployee.employment_relationship === "pkwtt" ? joinDate : null,
          probation_end: newEmployee.employment_relationship === "pkwtt" ? localDateKey(probationEnd) : null,
          contract_start: newEmployee.employment_relationship === "pkwt" ? newEmployee.contract_start : null,
           contract_end: newEmployee.employment_relationship === "pkwt" ? newEmployee.contract_end : null,
          education_level: newEmployee.education_level || null,
        })
        .eq("id", createdEmployeeId);
      if (newEmployee.employment_relationship === "pkwt") {
        await supabase.from("employee_contracts").insert({
          employee_id: createdEmployeeId,
          sequence_no: 1,
          contract_no: newEmployee.contract_no || null,
          start_date: newEmployee.contract_start,
          end_date: newEmployee.contract_end,
          status: "active",
        });
      }
      setEmployeeMessage("Karyawan berhasil ditambahkan.");
      setEmployeeModal(false);
      const { data } = await supabase
        .from("employee_directory")
        .select("*")
        .order("employee_no");
      setEmployees((data as EmployeeRow[] | null) ?? []);
    }
    setSubmitting(false);
  }

  async function updateEmployee(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editEmployee) return;
    setSubmitting(true);
    setEmployeeMessage("");
    const { error } = await supabase.rpc("update_employee_profile", {
      p_employee_id: editEmployee.id,
      p_full_name: editEmployee.full_name,
      p_position_id: editEmployee.position_id,
      p_work_location_id: editEmployee.work_location_id,
      p_employment_type_id: editEmployee.employment_type_id,
      p_ptkp_code: editEmployee.ptkp_code,
      p_join_date: editEmployee.join_date,
      p_work_email: editEmployee.work_email || null,
      p_status: editEmployee.status,
      p_inactive_date:
        editEmployee.status === "inactive"
          ? editEmployee.inactive_date || new Date().toISOString().slice(0, 10)
          : null,
      p_note: "Perubahan melalui Employee Master",
    });
    if (error)
      setEmployeeMessage(
        `Perubahan belum dapat disimpan: ${error.message}`,
      );
    else {
      const { data, error: verificationError } = await supabase
        .from("employee_directory")
        .select("*")
        .eq("id", editEmployee.id)
        .single();
      if (verificationError || !data) {
        setEmployeeMessage(
          `Perubahan dikirim, tetapi belum dapat diverifikasi dari database${verificationError ? `: ${verificationError.message}` : "."}`,
        );
        setSubmitting(false);
        return;
      }
      const saved = data as EmployeeRow;
      if (isHcgaAdmin) {
        await supabase.from("employees").update({education_level:editEmployee.education_level||null}).eq("id",editEmployee.id);
        saved.education_level=editEmployee.education_level||null;
      }
      setEmployees((current) =>
        current.map((employee) =>
          employee.id === saved.id ? saved : employee,
        ),
      );
      setEmployeeMessage("Profil karyawan berhasil disimpan dan diverifikasi.");
      setSelectedEmployee(null);
      setEditEmployee(null);
    }
    setSubmitting(false);
  }

  async function saveProgramExclusion(enabled: boolean) {
    if (!editEmployee) return;
    if (enabled && programExclusionReason.trim().length < 3) {
      setProgramExclusionMessage("Alasan wajib diisi minimal 3 karakter.");
      return;
    }
    setSavingProgramExclusion(true);
    setProgramExclusionMessage("");
    const { error } = await supabase.rpc("set_employee_hr_program_exclusion", {
      p_employee_id: editEmployee.id,
      p_enabled: enabled,
      p_reason: enabled ? programExclusionReason.trim() : null,
    });
    setSavingProgramExclusion(false);
    if (error) {
      setProgramExclusionMessage(error.message);
      return;
    }
    const updated: EmployeeRow = {
      ...editEmployee,
      hr_program_excluded: enabled,
      hr_program_exclusion_reason: enabled ? programExclusionReason.trim() : null,
    };
    setEditEmployee(updated);
    setSelectedEmployee(updated);
    setEmployees((current) =>
      current.map((employee) => (employee.id === updated.id ? updated : employee)),
    );
    setProgramExclusionMessage(enabled ? "Karyawan dikecualikan dari program HR." : "Pengecualian dibatalkan.");
  }

  async function submitRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRequestSubmitting(true);
    setRequestMessage("");
    if (requestType === "ATT_CORR" || activeTab === "Koreksi Absensi") {
      const { data: daily, error: findError } = await supabase
        .from("attendance_daily_directory")
        .select("id")
        .eq("attendance_date", essCorrection.date)
        .maybeSingle();
      if (findError || !daily) {
        setRequestMessage("Data absensi pada tanggal tersebut belum tersedia.");
        setRequestSubmitting(false);
        return;
      }
      const zone = (value: string) =>
        value
          ? new Date(`${essCorrection.date}T${value}:00+07:00`).toISOString()
          : null;
      const { error } = await supabase.rpc("submit_attendance_correction", {
        p_attendance_daily_id: daily.id,
        p_requested_first_in: zone(essCorrection.first_in),
        p_requested_last_out: zone(essCorrection.last_out),
        p_requested_status: essCorrection.status,
        p_reason: essCorrection.reason,
      });
      setRequestMessage(
        error ? error.message : "Koreksi absensi berhasil dikirim ke HCGA.",
      );
      if (!error) {
        setEssCorrection({
          ...essCorrection,
          first_in: "",
          last_out: "",
          reason: "",
        });
        await loadRequests();
      }
      setRequestSubmitting(false);
      return;
    }
    if(requestType==="LEAVE"){
      const {data,error}=await supabase.rpc("create_leave_request_v2",{p_leave_type:leaveDraft.leave_type,p_start_date:leaveDraft.start_date,p_end_date:leaveDraft.end_date,p_reason:leaveDraft.reason,p_attachment_path:null});
      setRequestMessage(error?error.message:"");
      if(!error){setLeaveSuccess(data as LeaveSubmitResult);setLeaveDraft({leave_type:"annual",start_date:"",end_date:"",reason:""});setLeavePreview(null);await Promise.all([loadRequests(),loadActionCenter()]);}
      setRequestSubmitting(false);return;
    }
    const { error } = await supabase.rpc("create_service_request", {
      p_type_code: requestType,
      p_title: requestTitle,
      p_details: requestDetails,
      p_payload: {},
    });
    if (error)
      setRequestMessage(
        "Pengajuan belum dapat dikirim. Pastikan Paket 5 sudah dipasang.",
      );
    else {
      setRequestMessage("Pengajuan berhasil dikirim ke antrean persetujuan.");
      setRequestTitle("");
      setRequestDetails("");
      await loadRequests();
    }
    setRequestSubmitting(false);
  }

  async function decideRequest(id: string, decision: "approved" | "rejected") {
    const note =
      decision === "approved"
        ? "Disetujui melalui ARMADA Single System"
        : "Ditolak untuk diperbaiki";
    const { error } = await supabase.rpc("decide_service_request", {
      p_request_id: id,
      p_decision: decision,
      p_note: note,
    });
    setRequestMessage(
      error
        ? "Keputusan belum dapat disimpan."
        : decision === "approved"
          ? "Pengajuan disetujui."
          : "Pengajuan ditolak.",
    );
    if (!error) await loadRequests();
  }

  async function submitLeaveDecision(){
    if(!leaveDecision)return;
    setRequestSubmitting(true);setRequestMessage("");
    const{error}=await supabase.rpc("decide_leave_request_v2",{p_request_id:leaveDecision.id,p_decision:leaveDecision.decision,p_note:leaveDecision.note||null,p_takeover_reason:leaveDecision.takeover_reason||null});
    setRequestSubmitting(false);
    if(error){setRequestMessage(error.message);return;}
    setRequestMessage(leaveDecision.decision==="approved"?"Pengajuan cuti disetujui dan kehadiran diperbarui.":"Pengajuan cuti ditolak dan saldo cadangan dilepas.");
    setLeaveDecision(null);await Promise.all([loadRequests(),loadActionCenter()]);
  }
  async function cancelLeaveRequest(id:string){
    if(!window.confirm("Batalkan pengajuan ini? Saldo yang dicadangkan akan dikembalikan."))return;
    const{error}=await supabase.rpc("cancel_my_leave_request",{p_request_id:id,p_reason:"Dibatalkan oleh karyawan melalui ESS"});
    setRequestMessage(error?error.message:"Pengajuan berhasil dibatalkan.");
    if(!error)await Promise.all([loadRequests(),loadActionCenter()]);
  }

  async function reviewProfile(employeeId: string, result: "verified_complete" | "verified_incomplete" | "revision_requested") {
    const missingFields = (reviewMissing[employeeId] || "").split(",").map((field) => field.trim()).filter(Boolean);
    setRequestMessage("Menyimpan hasil verifikasi profil...");
    const { error } = await supabase.rpc("review_employee_profile", {
      p_employee_id: employeeId, p_result: result, p_missing_fields: missingFields,
      p_note: reviewNotes[employeeId]?.trim() || null,
    });
    setRequestMessage(error ? `Verifikasi belum tersimpan: ${error.message}` : "Hasil verifikasi profil berhasil disimpan.");
    if (!error) await loadProfileReviews();
  }
  async function createTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSubmitting(true); setTaskMessage("Membuat tugas...");
    const { error } = await supabase.rpc("create_employee_task", { p_assignee_id: taskDraft.assignee_id, p_title: taskDraft.title, p_description: taskDraft.description, p_priority: taskDraft.priority, p_due_at: taskDraft.due_at ? new Date(taskDraft.due_at).toISOString() : null });
    setTaskMessage(error ? `Tugas belum dibuat: ${error.message}` : "Tugas berhasil dibuat.");
    if (!error) { setTaskModal(false); setTaskDraft({ assignee_id: "", title: "", description: "", priority: "normal", due_at: "" }); await loadTaskWorkspace(); }
    setSubmitting(false);
  }
  async function updateTask(taskId: string, status: "read" | "in_progress" | "review" | "blocked") {
    const { error } = await supabase.rpc("update_my_task", { p_task_id: taskId, p_status: status, p_progress: taskProgress[taskId] ?? (status === "read" ? 0 : 10), p_note: taskNotes[taskId]?.trim() || null });
    setTaskMessage(error ? `Progres belum tersimpan: ${error.message}` : "Progres tugas berhasil diperbarui."); if (!error) await loadTaskWorkspace();
  }
  async function reviewTask(taskId: string, accept: boolean) {
    const { error } = await supabase.rpc("review_employee_task", { p_task_id: taskId, p_accept: accept, p_note: taskNotes[taskId]?.trim() || null });
    setTaskMessage(error ? `Review belum tersimpan: ${error.message}` : accept ? "Tugas diselesaikan." : "Tugas dikembalikan untuk revisi."); if (!error) await loadTaskWorkspace();
  }
  async function approveCrossTask(taskId: string, approve: boolean) {
    const { error } = await supabase.rpc("approve_cross_division_task", { p_task_id: taskId, p_approve: approve, p_note: taskNotes[taskId]?.trim() || null });
    setTaskMessage(error ? `Persetujuan belum tersimpan: ${error.message}` : "Keputusan tugas lintas divisi tersimpan."); if (!error) await loadTaskWorkspace();
  }
  async function setManager(employeeId: string, managerId: string): Promise<string | null> {
    const { error } = await supabase.rpc("set_employee_manager", { p_employee_id: employeeId, p_manager_id: managerId || null });
    setTaskMessage(error ? `Atasan belum tersimpan: ${error.message}` : "Atasan langsung berhasil diperbarui."); if (!error) await loadTaskWorkspace();
    return error ? error.message : null;
  }

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setMessage("");
    const identifier = email.trim().toLowerCase();
    const loginEmail = identifier.includes("@")
      ? identifier
      : `${identifier.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, "")}@auth.ass.armada.internal`;
    const { error } = await supabase.auth.signInWithPassword({
      email: loginEmail,
      password,
    });
    setMessage(
      error ? "Nama pengguna Direktur/email kerja atau kata sandi belum sesuai." : "Berhasil masuk.",
    );
    setSubmitting(false);
  }

  async function resetPassword() {
    if (!email.trim() || !email.includes("@"))
      return setMessage("Pemulihan mandiri hanya tersedia melalui email kerja. Untuk akun nama pengguna, hubungi Super Admin.");
    setSubmitting(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.origin,
    });
    setMessage(
      error
        ? "Tautan pemulihan belum dapat dikirim."
        : "Tautan pemulihan telah dikirim ke email kerja.",
    );
    setSubmitting(false);
  }

  async function saveNewPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    if (password.length < 8)
      return setMessage("Kata sandi minimal 8 karakter.");
    if (password !== confirmPassword)
      return setMessage("Konfirmasi kata sandi belum sama.");
    setSubmitting(true);
    const { error } = await supabase.auth.updateUser({ password });
    if (error)
      setMessage(
        "Kata sandi belum dapat disimpan. Silakan minta tautan pemulihan baru.",
      );
    else {
      setMessage("Kata sandi baru berhasil disimpan.");
      setRecoveryMode(false);
      setPassword("");
      setConfirmPassword("");
    }
    setSubmitting(false);
  }

  async function saveRequiredPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    const strongPassword = password.length >= 12
      && /[a-z]/.test(password)
      && /[A-Z]/.test(password)
      && /\d/.test(password)
      && /[^A-Za-z0-9]/.test(password);
    if (!strongPassword) return setMessage("Gunakan minimal 12 karakter dengan huruf besar, huruf kecil, angka, dan simbol.");
    if (password !== confirmPassword) return setMessage("Konfirmasi kata sandi belum sama.");
    setSubmitting(true);
    const { error: passwordError } = await supabase.auth.updateUser({ password });
    if (passwordError) {
      setMessage(`Kata sandi belum dapat disimpan: ${passwordError.message}`);
      setSubmitting(false);
      return;
    }
    const { error: completionError } = await supabase.rpc("complete_required_password_change");
    if (completionError) {
      setMessage(`Password berubah, tetapi status keamanan belum selesai: ${completionError.message}`);
      setSubmitting(false);
      return;
    }
    setPassword("");
    setConfirmPassword("");
    setMessage("Kata sandi berhasil diganti. Silakan masuk kembali dengan kata sandi baru.");
    await secureSignOut();
    setSubmitting(false);
  }

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setMessage("");
    const { error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { full_name: registerName.trim() } },
    });
    setMessage(
      error
        ? "Aktivasi belum dapat diproses."
        : "Aktivasi berhasil. Periksa email untuk konfirmasi akun.",
    );
    setSubmitting(false);
  }

  async function changeAccountStatus(id: string, status: AccountRow["status"]) {
    const { error } = await supabase.rpc("set_account_status", {
      p_user_id: id,
      p_status: status,
    });
    setRequestMessage(
      error
        ? "Status akun belum dapat diubah."
        : "Status akses berhasil diperbarui.",
    );
    if (!error) {
      const { data } = await supabase
        .from("account_identity_directory")
        .select("*")
        .order("employee_name");
      setAccounts((data as AccountRow[] | null) ?? []);
    }
  }

  async function changeAccountRole(
    id: string,
    role: "employee" | "function_admin" | "director",
  ) {
    const { error } = await supabase.rpc("set_user_access_role", {
      p_user_id: id,
      p_role: role==="director"?"function_admin":role,
      p_function_code: role === "function_admin" ? "HCGA" : role==="director"?"DIRECTOR":null,
    });
    setRequestMessage(
      error ? "Peran belum dapat diubah." : "Peran akses berhasil diperbarui.",
    );
    if (!error) {
      const { data } = await supabase
        .from("account_identity_directory")
        .select("*")
        .order("employee_name");
      setAccounts((data as AccountRow[] | null) ?? []);
    }
  }

  async function createEmployeeAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const employee = employees.find((item) => item.id === accountEmployeeId);
    if (!employee?.work_email) {
      setRequestMessage("Karyawan harus memiliki email kerja sebelum akun dibuat.");
      return;
    }
    if (accountPassword.length < 8) {
      setRequestMessage("Kata sandi sementara minimal 8 karakter.");
      return;
    }
    setSubmitting(true);
    const activationClient = createActivationClient();
    const { data, error } = await activationClient.auth.signUp({
      email: employee.work_email,
      password: accountPassword,
      options: { data: { full_name: employee.full_name } },
    });
    if (error || !data.user) {
      const rawMessage = error?.message || "Akun belum dapat dibuat.";
      const isEmailRateLimit = /email.*rate limit|rate limit.*email/i.test(rawMessage);
      setRequestMessage(isEmailRateLimit
        ? "Batas pengiriman email aktivasi Supabase sedang tercapaiini bukan batas jumlah akun. Akun belum dibuat. Tunggu kuota pulih atau aktifkan SMTP perusahaan di Supabase, lalu coba sekali lagi."
        : rawMessage);
      setSubmitting(false);
      return;
    }
    const { error: linkError } = await supabase.rpc("link_account_to_employee", {
      p_user_id: data.user.id,
      p_employee_id: employee.id,
    });
    if (linkError) {
      setRequestMessage(`Akun dibuat, tetapi belum terhubung: ${linkError.message}`);
      setSubmitting(false);
      return;
    }
    if (accountRole === "function_admin"||accountRole==="director") {
      const { error: roleError } = await supabase.rpc("set_user_access_role", {
        p_user_id: data.user.id,
        p_role: "function_admin",
        p_function_code: accountRole==="director"?"DIRECTOR":"HCGA",
      });
      if (roleError) {
        setRequestMessage(`Akun dibuat, tetapi peran ${accountRole==="director"?"Direktur":"Admin HCGA"} belum dapat diterapkan.`);
        setSubmitting(false);
        return;
      }
    }
    setRequestMessage(`Akun ${employee.full_name} berhasil dibuat. Karyawan perlu mengonfirmasi emailnya.`);
    setAccountModal(false);
    setAccountEmployeeId("");
    setAccountPassword("");
    const { data: rows } = await supabase.from("account_identity_directory").select("*").order("employee_name");
    setAccounts((rows as AccountRow[] | null) ?? []);
    setSubmitting(false);
  }
  async function linkExistingAccount(userId: string) {
    const employeeId=accountEmployeeLinks[userId];
    if (!employeeId) return setRequestMessage("Pilih karyawan yang akan dihubungkan.");
    const { error }=await supabase.rpc("link_account_to_employee",{p_user_id:userId,p_employee_id:employeeId});
    setRequestMessage(error?`Akun belum terhubung: ${error.message}`:"Akun berhasil dihubungkan ke master karyawan.");
    if (!error) {
      const {data}=await supabase.from("account_identity_directory").select("*").order("employee_name");
      setAccounts((data as AccountRow[] | null)??[]);
    }
  }
  async function saveFingerprint(account: AccountRow) {
    if (!account.employee_id) return;
    const value=fingerprintDrafts[account.user_id] ?? account.fingerprint_no ?? "";
    const {error}=await supabase.rpc("set_master_fingerprint_no",{p_employee_id:account.employee_id,p_fingerprint_no:value});
    setRequestMessage(error?`Fingerprint belum disimpan: ${error.message}`:"Nomor fingerprint berhasil dihubungkan.");
    if (!error) {
      const {data}=await supabase.from("account_identity_directory").select("*").order("employee_name");
      setAccounts((data as AccountRow[] | null)??[]);
    }
  }
  async function saveAccountEmail(account: AccountRow) {
    const value=(emailEditDrafts[account.user_id]??account.email).trim();
    if (!value) return;
    setSavingAccountEmail(account.user_id);
    setAccountActionMessage((current)=>({...current,[account.user_id]:""}));
    const {error}=await supabase.rpc("admin_set_account_email",{p_user_id:account.user_id,p_new_email:value});
    setSavingAccountEmail(null);
    if (error) {
      setAccountActionMessage((current)=>({...current,[account.user_id]:error.message}));
      return;
    }
    setAccountActionMessage((current)=>({...current,[account.user_id]:"Email login berhasil diperbarui."}));
    const {data}=await supabase.from("account_identity_directory").select("*").order("employee_name");
    setAccounts((data as AccountRow[] | null)??[]);
  }
  async function resetAccountPassword(account: AccountRow) {
    if (!account.employee_id) return;
    setResettingPassword(account.user_id);
    setAccountActionMessage((current)=>({...current,[account.user_id]:""}));
    const {data,error}=await supabase.rpc("admin_set_employee_password",{p_employee_id:account.employee_id});
    setResettingPassword(null);
    if (error) {
      setAccountActionMessage((current)=>({...current,[account.user_id]:error.message}));
      return;
    }
    const result=data as {full_name:string; login_email:string; temporary_password:string; is_new_account:boolean; warning:string|null};
    setRevealedCredential(result);
    const {data:refreshed}=await supabase.from("account_identity_directory").select("*").order("employee_name");
    setAccounts((refreshed as AccountRow[] | null)??[]);
  }

  if (checking)
    return (
      <main className="auth-shell">
        <div className="auth-loading">Memeriksa akses aman</div>
      </main>
    );

  if (recoveryMode)
    return (
      <main className="auth-shell">
        <section className="auth-brand-panel">
          <div className="auth-brand">
            <img src="/armada-logo.png" alt="Logo Armada Group" />
            <div>
              <strong>ARMADA</strong>
              <span>SINGLE SYSTEM</span>
            </div>
          </div>
          <div className="auth-statement">
            <p className="eyebrow">PEMULIHAN AKUN</p>
            <h1>Buat kata sandi baru yang aman.</h1>
            <p>Tautan pemulihan telah diverifikasi oleh Supabase.</p>
          </div>
          <small>PT Armada Logistik Indonesia</small>
        </section>
        <section className="auth-form-panel">
          <form className="login-card" onSubmit={saveNewPassword}>
            <span className="security-mark">TAUTAN TERVERIFIKASI</span>
            <h2>Atur kata sandi baru</h2>
            <p>
              Gunakan minimal 8 karakter dan jangan memakai kata sandi lama.
            </p>
            <label>
              Kata sandi baru
              <div className="input-field">
                <span aria-hidden="true"></span>
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 8 karakter"
                  minLength={8}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                >
                  {showPassword ? "Sembunyikan" : "Lihat"}
                </button>
              </div>
            </label>
            <label>
              Ulangi kata sandi
              <div className="input-field">
                <span aria-hidden="true"></span>
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ketik ulang kata sandi"
                  minLength={8}
                  required
                />
              </div>
            </label>
            {message && (
              <div className="auth-message" role="status">
                {message}
              </div>
            )}
            <button
              className="login-button"
              type="submit"
              disabled={submitting}
            >
              {submitting ? "Menyimpan" : "Simpan kata sandi baru"}
            </button>
          </form>
        </section>
      </main>
    );

  if (user && mustChangePassword)
    return (
      <main className="auth-shell">
        <section className="auth-brand-panel">
          <div className="auth-brand">
            <img src="/armada-logo.png" alt="Logo Armada Group" />
            <div><strong>ARMADA</strong><span>SINGLE SYSTEM</span></div>
          </div>
          <div className="auth-statement">
            <p className="eyebrow">PERLINDUNGAN AKUN</p>
            <h1>Amankan akun sebelum mulai bekerja.</h1>
            <p>Password sementara hanya berlaku untuk akses pertama dan wajib diganti oleh pemilik akun.</p>
          </div>
          <small>PT Armada Logistik Indonesia</small>
        </section>
        <section className="auth-form-panel">
          <form className="login-card" onSubmit={saveRequiredPassword}>
          <span className="login-version">ARMADA SINGLE SYSTEM · {APP_VERSION_LABEL}</span>
            <span className="security-mark">WAJIB GANTI PASSWORD</span>
            <h2>Buat password pribadi</h2>
            <p>Minimal 12 karakter, berisi huruf besar, huruf kecil, angka, dan simbol.</p>
            {securityIdentity&&<div className="password-owner-card"><small>AKUN YANG DIAMANKAN</small><strong>{securityIdentity.full_name}</strong><span>{securityIdentity.employee_no} · {securityIdentity.is_username_login?`Username ${securityIdentity.login_id}`:securityIdentity.login_id}</span></div>}
            <label>
              Password baru
              <div className="input-field">
                <span aria-hidden="true">••</span>
                <input type={showPassword ? "text" : "password"} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={12} required />
                <button type="button" onClick={() => setShowPassword((value) => !value)}>{showPassword ? "Sembunyikan" : "Lihat"}</button>
              </div>
            </label>
            <label>
              Ulangi password baru
              <div className="input-field">
                <span aria-hidden="true">••</span>
                <input type={showPassword ? "text" : "password"} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} minLength={12} required />
              </div>
            </label>
            {message && <div className="auth-message" role="status">{message}</div>}
            <button className="login-button" type="submit" disabled={submitting}>{submitting ? "Mengamankan akun" : "Ganti Password & Masuk Kembali"}</button>
            <button className="forgot-button" type="button" onClick={() => void secureSignOut()}>Keluar</button>
          </form>
        </section>
      </main>
    );

  if (!user)
    return (
      <main className="auth-shell">
        <section className="auth-brand-panel">
          <div className="auth-brand">
            <img src="/armada-logo.png" alt="Logo Armada Group" />
            <div>
              <strong>ARMADA</strong>
              <span>SINGLE SYSTEM</span>
            </div>
          </div>
          <div className="auth-statement">
            <p className="eyebrow">SATU DATA  SATU ALUR  SATU KENDALI</p>
            <h1>Sistem kerja terpadu untuk seluruh Armada Group.</h1>
            <p>
              Kelola layanan karyawan, persetujuan, dan data HCGA melalui akses
              yang aman dan terukur.
            </p>
          </div>
          <small>PT Armada Logistik Indonesia</small>
        </section>
        <section className="auth-form-panel">
	          <form
	            className="login-card"
	            onSubmit={registerMode ? register : signIn}
	          >
	            <span className="login-version">ARMADA Single System · {APP_VERSION_LABEL}</span>
	            <span className="security-mark">AKSES AMAN</span>
            <h2>{registerMode ? "Aktivasi akun" : "Masuk ke sistem"}</h2>
            <p>
              {registerMode
                ? "Gunakan email kerja yang sudah dicatat HCGA."
                : "Gunakan akun kerja yang telah didaftarkan oleh HCGA."}
            </p>
            {registerMode && (
              <label>
                Nama lengkap
                <div className="input-field">
                  <span>ID</span>
                  <input
                    value={registerName}
                    onChange={(e) => setRegisterName(e.target.value)}
                    required
                  />
                </div>
              </label>
            )}
            <label>
              {registerMode ? "Email kerja" : "Nama pengguna Direktur atau email kerja"}
              <div className="input-field">
                <span aria-hidden="true">ID</span>
                <input
                  type={registerMode ? "email" : "text"}
                  autoComplete={registerMode ? "email" : "username"}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={registerMode ? "nama@armada.co.id" : "Contoh: veronika atau email kerja"}
                  required
                />
              </div>
            </label>
            <label>
              Kata sandi
              <div className="input-field">
                <span aria-hidden="true"></span>
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={
                    showPassword
                      ? "Sembunyikan kata sandi"
                      : "Tampilkan kata sandi"
                  }
                >
                  {showPassword ? "Sembunyikan" : "Lihat"}
                </button>
              </div>
            </label>
            {message && (
              <div className="auth-message" role="status">
                {message}
              </div>
            )}
            <button
              className="login-button"
              type="submit"
              disabled={submitting}
            >
              {submitting
                ? "Memproses"
                : registerMode
                  ? "Aktivasi Akun"
                  : "Masuk"}
            </button>
            {!registerMode && (
              <button
                className="forgot-button"
                type="button"
                onClick={resetPassword}
                disabled={submitting}
              >
                Lupa kata sandi?
              </button>
            )}
            <button
              className="register-switch"
              type="button"
              onClick={() => {
                setRegisterMode(!registerMode);
                setMessage("");
              }}
            >
              {registerMode
                ? "Sudah punya akun? Masuk"
                : "Belum punya akun? Aktivasi melalui HCGA"}
            </button>
            <div className="auth-note">
              <b>Perlindungan akun</b>
              <span>
                Hak akses mengikuti peran dan unit kerja. Aktivitas sensitif
                tercatat otomatis.
              </span>
            </div>
          </form>
        </section>
      </main>
    );

  const visibleEmployees = employees.filter((employee) => {
    const query = employeeSearch.trim().toLowerCase();
    const matches =
      !query ||
      employee.full_name.toLowerCase().includes(query) ||
      employee.employee_no.toLowerCase().includes(query) ||
      employee.position.toLowerCase().includes(query);
    return (
      matches &&
      (employeeStatus === "all" || employee.status === employeeStatus)
    );
  });
  // V17.10: pengingat data wajib yang masih kosong untuk karyawan aktif — dipakai supaya
  // HCGA tidak lupa melengkapi No. Rekening & Atasan Langsung setelah merekrut/menambah
  // karyawan baru (kedua form itu sendiri tidak punya kolom ini, lihat rule bertingkat
  // di bugfix-2026-09-10). "Belum punya atasan" memakai hitungan reportingLines yang sama
  // dengan panel "Struktur Atasan Langsung" yang sudah ada, supaya tidak dobel logika.
  const employeesMissingBankAccount = employees.filter((e) => e.status === "active" && !e.bank_account_no);
  const employeesMissingManagerCount = reportingLines.filter((row) => !row.manager_id).length;
  const employeeReportDimensions:Record<string,{label:string;value:(employee:EmployeeRow)=>string}>={
    company:{label:"Perusahaan",value:e=>e.company||"Belum diisi"},department:{label:"Departemen",value:e=>e.department||"Belum diisi"},
    division:{label:"Divisi",value:e=>e.division||"Belum diisi"},position:{label:"Jabatan",value:e=>e.position||"Belum diisi"},
    education:{label:"Pendidikan",value:e=>e.education_level||"Belum diisi"},gender:{label:"Jenis kelamin",value:e=>e.gender==="male"?"Laki-laki":e.gender==="female"?"Perempuan":"Belum diisi"},
    employment:{label:"Status kerja",value:e=>e.employment_type||"Belum diisi"},location:{label:"Lokasi kerja",value:e=>e.work_location||"Belum diisi"},
    ptkp:{label:"PTKP",value:e=>e.ptkp_code||"Belum diisi"},status:{label:"Status karyawan",value:e=>e.status==="active"?"Aktif":e.status==="inactive"?"Nonaktif":"Cuti"}
  };
  const employeeReportConfig=employeeReportDimensions[employeeReportDimension];
  const employeeReportGroups=Object.entries(employees.reduce<Record<string,number>>((groups,employee)=>{const key=employeeReportConfig.value(employee);groups[key]=(groups[key]||0)+1;return groups},{})).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
  const employeeReportRows=employees.filter(employee=>employeeReportValue==="all"||employeeReportConfig.value(employee)===employeeReportValue);
  const requiredProfileFields: Array<keyof EmployeeRow> = ["personal_email", "mobile_phone", "birth_place", "birth_date", "gender", "marital_status", "id_number", "emergency_contact_name", "emergency_contact_phone"];
  const completedProfileFields = requiredProfileFields.filter((field) => String(essProfileDraft[field] ?? "").trim()).length;
  const nikIsValid = /^\d{16}$/.test(String(essProfileDraft.id_number || ""));
  const profileCompletion = Math.min(100, Math.round(((completedProfileFields - (essProfileDraft.id_number && !nikIsValid ? 1 : 0) + essAddressProgress / 100) / (requiredProfileFields.length + 1)) * 100));
  const profileFieldLabels:Record<string,string>={personal_email:"Email pribadi",mobile_phone:"Nomor handphone",birth_place:"Tempat lahir",birth_date:"Tanggal lahir",gender:"Jenis kelamin",marital_status:"Status perkawinan",id_number:"NIK KTP 16 digit",emergency_contact_name:"Nama kontak darurat",emergency_contact_phone:"Telepon kontak darurat"};
  const missingProfileLabels=requiredProfileFields.filter(field=>!String(essProfileDraft[field]??"").trim()||(field==="id_number"&&!nikIsValid)).map(field=>profileFieldLabels[field]);
  const visibleAccounts = accounts.filter((account) => {
    const query = accountSearch.trim().toLowerCase();
    const matchesSearch = !query || [account.employee_name, account.full_name, account.employee_no, account.email, account.fingerprint_no].some((value) => (value || "").toLowerCase().includes(query));
    const matchesLink = accountLinkFilter === "all" || (accountLinkFilter === "linked" ? Boolean(account.employee_id) : !account.employee_id);
    return matchesSearch && matchesLink;
  });
  const submittedProfiles = profileReviews.filter((profile) => profile.profile_status === "submitted");
  const pendingRequests = requests.filter(
    (request) =>
      request.status === "submitted" || request.status === "in_review",
  );
  const leaveActionableCount=leaveWorkflow?.actionable_count??0;
  const myPendingLeaveCount=(leaveWorkflow?.my_requests??[]).filter(r=>r.status==="submitted"||r.status==="in_review").length;
  const unreadRequestNoticeCount=notifications.filter(n=>n.target_tab==="Layanan Saya"||n.category==="request").length;
  const isSuperAdmin = userRoles.some((item) => item.role === "super_admin");
  const isHcgaAdmin =
    isSuperAdmin ||
    userRoles.some(
      (item) => item.role === "function_admin" && item.function_code === "HCGA",
    );
  const isDirector=hasDirectorRole;
  // Direktur selalu berada di Executive Workspace. Hanya admin HCGA yang dapat
  // berpindah ke portal karyawannya sendiri, sedangkan employee tetap di ESS.
  const isEmployeePortal = isDirector
    ? false
    : !isHcgaAdmin || portalMode === "employee";
  const myEmployeeId = essDashboard?.profile?.id || null;
  const myTeam = reportingLines.filter((row) => row.manager_id === myEmployeeId);
  const receivedTasks = tasks.filter((task) => task.assignee_id === myEmployeeId);
  const newTaskCount = receivedTasks.filter((task) => task.status === "assigned").length;
  const unreadAnnouncements = announcements.filter((item) => !item.is_read && item.status === "published");
  const latestPayslipNotice = payslips[0] ?? null;
  const payrollMoney = (value:number) => new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(value||0);
  function renderPaymentApprovalPreview(){
    if(!payrollDetails.length)return null;
    const approvedRows=payrollDetails.filter(row=>row.reviewed);
    const withheldRows=payrollDetails.filter(row=>!row.reviewed);
    const approvedTotal=approvedRows.reduce((sum,row)=>sum+Number(row.net_pay||0),0);
    const selectedZeroComp=approvedRows.filter(row=>Number(row.monthly_gross||0)<=0);
    const status=payrollDetails[0].status;
    const reviewing=payrollDetails[0].workflow_step==="reviewing";
    return <section className="payroll-preview payroll-payment-approval">
      <div className="payroll-preview-head">
        <div>
          <p className="eyebrow">PRATINJAU & PERSETUJUAN PEMBAYARAN</p>
          <h2>Putuskan nilai akhir per karyawan</h2>
          <p>{approvedRows.length} dibayar · {withheldRows.length} ditahan · {payrollEmployeeMarkerCounts()}</p>
          {status==="revision"&&<small>Perlu revisi: {payrollRuns.find(row=>row.payroll_run_id===selectedPayrollRun)?.revision_reason}</small>}
        </div>
        <div className="payroll-status-actions">
          {["draft","revision"].includes(status)&&reviewing&&<>
            <button type="button" className="outline-action" disabled={submitting} onClick={()=>void setAllPayrollReviews(true)}>Setujui Semua Dibayar</button>
            <button type="button" className="outline-action" disabled={submitting} onClick={()=>void setAllPayrollReviews(false)}>Tahan Semua</button>
            <button type="button" className="primary-action" disabled={submitting||approvedRows.length===0||selectedZeroComp.length>0} onClick={()=>void validateReviewedPayroll()}>Validasi Payroll</button>
          </>}
          {status==="calculated"&&<button className="primary-action" disabled={submitting} onClick={()=>void advancePayroll(selectedPayrollRun,"approved")}>Kunci Payroll</button>}
          {status==="approved"&&<><button className="reject-button" disabled={submitting} onClick={()=>setReopenPayrollModal(true)}>Buka Revisi</button><button className="primary-action" disabled={submitting} onClick={()=>void advancePayroll(selectedPayrollRun,"paid")}>Bayar / Tandai Ditransfer</button></>}
          {status==="paid"&&<button className="reject-button payroll-unlock-paid" disabled={submitting} onClick={()=>setReopenPayrollModal(true)}>Buka Kunci (Sudah Dibayar)</button>}
        </div>
      </div>
      <div className="payroll-approved-total" aria-live="polite">
        <div><span>TOTAL PEMBAYARAN DISETUJUI</span><b>{payrollMoney(approvedTotal)}</b></div>
        <small>{approvedRows.length} dari {payrollDetails.length} karyawan akan dibayar. Baris tanpa centang tidak masuk pembayaran maupun total.</small>
      </div>
      {selectedZeroComp.length>0&&<div className="request-feedback payroll-blocker"><b>Validasi terkunci.</b> Karyawan tercentang dengan kompensasi Rp0: {selectedZeroComp.map(row=>row.full_name).join(", ")}.</div>}
      <div className="payroll-table-wrap"><table>
        <thead><tr><th>Bayar</th><th>Karyawan</th><th>Penanda</th><th>Hari dibayar</th><th>Gaji pokok</th><th>Tunjangan</th><th>Rapel</th><th>Bruto aktual</th><th>Kasbon</th><th>Absensi</th><th>PPh 21</th><th>BPJS</th><th>Deposit</th><th>Total potongan</th><th>Netto disetujui</th><th>Aksi</th></tr></thead>
        <tbody>{payrollDetails.map(row=>{
          const marker=payrollEmployeeMarker(row);
          const zero=Number(row.monthly_gross||0)<=0;
          return <tr key={row.id} className={`${marker?`payroll-${marker.toLowerCase()}`:""} ${zero?"payroll-zero-comp":""} ${!row.reviewed?"payroll-withheld":""}`}>
            <td><label className="payroll-payment-check"><input type="checkbox" aria-label={`Bayar ${row.full_name}`} disabled={!reviewing||zero} checked={Boolean(row.reviewed)} onChange={event=>void togglePayrollReview(row,event.target.checked)}/><small>{row.reviewed?"Dibayar":"Ditahan"}</small></label></td>
            <td><b>{row.employee_no}</b><span className="payroll-employee-name"> · {row.full_name}</span><small>{zero?"KOMPENSASI BELUM DIISI":row.company}</small></td>
            <td>{marker?<><em className={`attendance-pill ${marker.toLowerCase()}`}>{marker}</em><small className="payroll-marker-date">{marker==="KB"&&row.join_date?`Masuk ${new Date(`${row.join_date}T00:00:00`).toLocaleDateString("id-ID")}`:marker==="KR"&&row.inactive_date?`Aktif s.d. ${new Date(`${row.inactive_date}T00:00:00`).toLocaleDateString("id-ID")}`:""}</small></>:""}</td>
            <td><b>{row.payable_days} / {row.standard_work_days||26} hari</b><small>{row.proration_basis||"Periode penuh"}</small></td>
            <td>{payrollMoney(row.base_salary)}</td><td>{payrollMoney(Number(row.attendance_allowance||0)+Number(row.fixed_allowance||0)+Number(row.meal_allowance||0))}</td><td>{payrollMoney(row.arrears_amount)}</td><td>{payrollMoney(row.gross_income)}</td><td>{payrollMoney(row.cash_advance)}</td><td>{payrollMoney(row.attendance_deduction)}</td><td>{payrollMoney(row.pph21_amount)}</td><td>{payrollMoney(Number(row.bpjs_health_amount||0)+Number(row.bpjs_employment_amount||0))}</td><td>{payrollMoney(row.deposit_amount)}</td><td>{payrollMoney(row.total_deduction)}</td>
            <td><b>{row.reviewed?payrollMoney(row.net_pay):"Rp 0"}</b>{row.manual_net_pay!==null&&row.manual_net_pay!==undefined&&<><em className="manual-value-badge">Manual</em><small title={row.payment_note||""}>{row.payment_note}</small></>}</td>
            <td><div className="payroll-row-actions"><button type="button" className="outline-action" disabled={!reviewing||zero} onClick={()=>openPayrollFinalValue(row)}>Atur Nilai Akhir</button><button type="button" className="outline-action" disabled={!reviewing} onClick={()=>openPayrollAdjustment(row)}>Rapel / Tambahan</button></div></td>
          </tr>})}</tbody>
        <tfoot><tr><td colSpan={6}>TOTAL DISETUJUI · {approvedRows.length} KARYAWAN</td><td>{payrollMoney(approvedRows.reduce((sum,row)=>sum+Number(row.arrears_amount||0),0))}</td><td>{payrollMoney(approvedRows.reduce((sum,row)=>sum+Number(row.gross_income||0),0))}</td><td colSpan={2}></td><td>{payrollMoney(approvedRows.reduce((sum,row)=>sum+Number(row.pph21_amount||0),0))}</td><td colSpan={2}></td><td>{payrollMoney(approvedRows.reduce((sum,row)=>sum+Number(row.total_deduction||0),0))}</td><td>{payrollMoney(approvedTotal)}</td><td></td></tr></tfoot>
      </table></div>
    </section>;
  }
  function payrollEmployeeMarkerCounts(){
    return `${payrollDetails.filter(row=>payrollEmployeeMarker(row)==="KB").length} KB · ${payrollDetails.filter(row=>payrollEmployeeMarker(row)==="KR").length} KR`;
  }
  const payrollEmployeeMarker=(row:PayrollDetailRow):"KB"|"KR"|null=>{
    const within=(date?:string|null)=>Boolean(date&&date>=row.period_start&&date<=row.period_end);
    if(within(row.inactive_date))return "KR";
    if(within(row.join_date))return "KB";
    return null;
  };
  const selectedMyAttendancePeriod=myAttendancePeriods.find(row=>row.start_date===myAttendancePeriodStart)||null;
  const myAttendanceEnd=selectedMyAttendancePeriod?new Date(`${selectedMyAttendancePeriod.end_date}T00:00:00`):null;
  const myAttendanceDays=selectedMyAttendancePeriod?Array.from({length:Math.min(31,Math.floor((new Date(`${selectedMyAttendancePeriod.end_date}T00:00:00`).getTime()-new Date(`${selectedMyAttendancePeriod.start_date}T00:00:00`).getTime())/86400000)+1)},(_,i)=>{const d=new Date(`${selectedMyAttendancePeriod.start_date}T00:00:00`);d.setDate(d.getDate()+i);return d}):[];
  const myAttendanceSummary=summarizeAttendanceRows(myAttendanceRows);
  const essCorrectionOriginal=myAttendanceRows.find(row=>row.attendance_date===essCorrection.date)||null;
  const announcementCompanies = Array.from(new Map(employees.filter((employee) => employee.company_id).map((employee) => [employee.company_id,{id:employee.company_id,name:employee.company,code:employee.company_code}])).values());
  const assignedTasks = tasks.filter((task) => task.assigner_id === myEmployeeId);
  const approvalTasks = tasks.filter((task) => task.recipient_manager_id === myEmployeeId && task.status === "pending_approval");
  const navigation = isDirector&&!isEmployeePortal
    ? ["Beranda","Persetujuan","KPI","Assessment","Assessment Organisasi","Penugasan","Organisasi","Rekrutmen","Aset Management","Inventaris Kantor","Pelatihan & Pengembangan","HCGA Command Center","Perjalanan Dinas","Laporan Eksekutif","Pengumuman","Layanan Saya","Pengaturan"]
    : !isEmployeePortal ? [
        "Beranda",
        "Karyawan",
        ...(isSuperAdmin ? ["Organisasi"] : []),
        "Absensi",
        "Payroll",
        "Kasbon & Deposit",
        "KPI",
        "Assessment",
        "Assessment Organisasi",
        "Persetujuan",
        "Penugasan",
        "Aset Management",
        "Inventaris Kantor",
        ...(isHcgaAdmin ? ["Inventaris Karyawan"] : []),
        ...(isHcgaAdmin ? ["Rekrutmen"] : []),
        "Pelatihan & Pengembangan",
        ...(isHcgaAdmin ? ["HCGA Command Center"] : []),
        "Perjalanan Dinas",
        "Pengumuman",
        "Layanan Saya",
        ...(isSuperAdmin ? ["Akun"] : []),
      ]
    : ["Beranda", "Profil Saya", ...(leaveActionableCount>0||myTeam.length>0?["Persetujuan"]:[]), "Penugasan", "Pengumuman", "Absensi Saya", "Slip Gaji", ...(myPayrollReportAccess.length>0?["Laporan Payroll"]:[]), "KPI Saya", "Assessment Saya", "Assessment Organisasi Saya", ...(myFleetAccess?["Aset Management"]:[]), "Inventaris Kantor", "Inventaris Saya", "Tanda Terima", "Pelatihan & Pengembangan", "Perjalanan Dinas", "Layanan Saya", "Pengaturan"];
  const fixedShortcuts=(isEmployeePortal?["Profil Saya","Absensi Saya","Layanan Saya"]:isDirector?["Persetujuan","KPI","Laporan Eksekutif"]:["Karyawan","Absensi","Payroll","Persetujuan"]).filter(item=>navigation.includes(item));
  const customShortcuts=dashboardShortcuts.filter(item=>navigation.includes(item)&&item!=="Beranda"&&!fixedShortcuts.includes(item));
  const shortcutOptions=[...fixedShortcuts,...customShortcuts];
  function openMenu(item:string){
    setActiveTab(item);
    if(item==="Absensi")setAttendanceSection("home");
    if(item==="Penugasan")void loadTaskWorkspace();
    if(item==="Persetujuan")void loadProfileReviews();
    if(item==="Pengumuman")void loadAnnouncements();
    if(item==="Slip Gaji")void loadMyPayslips();
    if(item==="Payroll")void loadPayrollRuns();
    if(item==="Kasbon & Deposit"){void loadPayrollFinancialLedgers();void loadDepositRefundCandidates();void loadDepositRecalcSuggestions();}
    if(item==="Laporan Eksekutif")void loadDirectorPayrollFinal();
    if(item==="Layanan Saya")void markLayananSayaNotificationsRead();
  }
  function toggleDashboardShortcut(item:string){
    if(fixedShortcuts.includes(item))return;
    const next=dashboardShortcuts.includes(item)?dashboardShortcuts.filter(value=>value!==item):[...dashboardShortcuts,item];
    setDashboardShortcuts(next);
    if(user)window.localStorage.setItem(`armada-dashboard-shortcuts:${user.id}`,JSON.stringify(next));
  }
  function moveDashboardShortcut(item:string,direction:-1|1){
    const current=customShortcuts.indexOf(item);
    const target=current+direction;
    if(current<0||target<0||target>=customShortcuts.length)return;
    const next=[...customShortcuts];
    [next[current],next[target]]=[next[target],next[current]];
    setDashboardShortcuts(next);
    if(user)window.localStorage.setItem(`armada-dashboard-shortcuts:${user.id}`,JSON.stringify(next));
  }
  const todayDashboard=new Date();
  const birthdayUpcoming=employees.filter(employee=>employee.status==="active"&&employee.birth_date).map(employee=>{
    const birth=new Date(`${employee.birth_date}T00:00:00`);let next=new Date(todayDashboard.getFullYear(),birth.getMonth(),birth.getDate());if(next<new Date(todayDashboard.getFullYear(),todayDashboard.getMonth(),todayDashboard.getDate()))next=new Date(todayDashboard.getFullYear()+1,birth.getMonth(),birth.getDate());return{...employee,next,days:Math.ceil((next.getTime()-new Date(todayDashboard.getFullYear(),todayDashboard.getMonth(),todayDashboard.getDate()).getTime())/86400000)};
  }).filter(item=>item.days<=30).sort((a,b)=>a.days-b.days);
  const activeEmployees=employees.filter(employee=>employee.status==="active");
  const dashboardAttendanceSummary=summarizeAttendanceRows(dashboardAttendance);
  const attendanceChart=[
    {key:"present",label:"Hadir tepat waktu",tone:"green",value:dashboardAttendanceSummary.present},
    {key:"late",label:"Terlambat",tone:"amber",value:dashboardAttendanceSummary.late},
    {key:"duty",label:"Dinas luar",tone:"blue",value:dashboardAttendanceSummary.duty},
    {key:"early",label:"Pulang awal",tone:"orange",value:dashboardAttendance.filter(row=>row.early_leave_minutes>0).length},
    {key:"leave",label:"Izin/Cuti/Sakit",tone:"blue",value:dashboardAttendanceSummary.leave},
    {key:"absent",label:"Absen",tone:"red",value:dashboardAttendanceSummary.absent},
  ];
  const chartMaximum=Math.max(1,...attendanceChart.map(item=>item.value));
  const attendanceReportByCategory=groupAttendanceByCategory(dashboardAttendance);
  const activeWorkPeriodChoice=periodChoices[0]||null;
  async function downloadAttendanceCategoryReport(){
    const blob = await buildAttendanceCategoryReportPdf(
      attendanceChart.map(item=>({key:item.key,label:item.label,rows:attendanceReportByCategory[item.key]||[]})),
      activeWorkPeriodChoice?.label||"Periode aktif",
    );
    const url=URL.createObjectURL(blob);
    window.open(url,"_blank");
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  const directorReviews=(directorWorkspace?.kpi_reviews||[]).filter(row=>directorKpiFilter==="all"||row.department===directorKpiFilter);
  const directorDepartments=Array.from(new Set((directorWorkspace?.kpi_reviews||[]).map(row=>row.department))).sort();
  const directorKpiAverage=directorReviews.length?directorReviews.reduce((sum,row)=>sum+Number(row.total_score||0),0)/directorReviews.length:0;
  const directorStageCounts=(()=>{const rows=directorReviews.filter(row=>row.status!=="cancelled");const hcga=rows.filter(row=>row.status==="employee_draft").length;const manager=rows.filter(row=>row.status==="waiting_manager").length;const final=rows.filter(row=>row.status==="manager_reviewed"||row.status==="hcga_validation").length;const published=rows.filter(row=>row.status==="published"||row.status==="acknowledged").length;return{total:rows.length,hcga,manager,final,published}})();
  const accountabilityMeta:{period_start:string;period_end:string;status:string}|null = directorAccountabilityRun
    ? {period_start:directorAccountabilityRun.period_start,period_end:directorAccountabilityRun.period_end,status:directorAccountabilityRun.status}
    : (payrollDetails[0] ? {period_start:payrollDetails[0].period_start,period_end:payrollDetails[0].period_end,status:payrollDetails[0].status} : null);
  const accountabilityRows:AccountabilityRow[] = directorAccountabilityRun ? directorAccountabilityRows : payrollDetails;
  const accountabilitySummary = directorAccountabilityRun
    ? {employee_count:directorAccountabilityRun.employee_count,gross_total:directorAccountabilityRun.gross_total,pph21_total:directorAccountabilityRun.pph21_total,net_total:directorAccountabilityRun.net_total}
    : {employee_count:payrollDetails.length,gross_total:payrollDetails.reduce((s,r)=>s+r.gross_income,0),pph21_total:payrollDetails.reduce((s,r)=>s+r.pph21_amount,0),net_total:payrollDetails.reduce((s,r)=>s+r.net_pay,0)};
  async function directorApproveKpi(reviewId:string){
    const note=window.prompt("Catatan kalibrasi Direktur (opsional):")||null;
    const{error}=await supabase.rpc("director_approve_kpi",{p_review_id:reviewId,p_note:note});
    setDirectorMessage(error?error.message:"KPI disetujui Direktur dan diteruskan ke HCGA untuk publikasi.");
    if(!error)await loadDirectorWorkspace(directorPeriod||undefined);
  }
  return (
    <main className="app-shell">
      <div className="brand-line" />
      {payrollReportMode==="transfer"&&payrollDetails.length>0&&
        <div className="payroll-attendance-print-source" aria-hidden="true">
          <PayrollAttendanceAppendix details={payrollDetails} rows={attendanceRows}/>
        </div>}
      <header className="topbar">
        <div className="brand">
          <img src="/armada-logo.png" alt="Logo Armada Group" />
          <div>
            <strong>ARMADA</strong>
            <span>SINGLE SYSTEM</span>
          </div>
        </div>
        <nav aria-label="Navigasi utama">
          {(() => {
            const navBadge = (item: string) => (
              <>
                {item === "Penugasan" && isEmployeePortal && newTaskCount > 0 && <em className="nav-badge">{newTaskCount > 99 ? "99+" : newTaskCount}</em>}
                {item === "Pengumuman" && isEmployeePortal && unreadAnnouncements.length > 0 && <em className="nav-badge">{unreadAnnouncements.length > 99 ? "99+" : unreadAnnouncements.length}</em>}
                {item === "KPI Saya" && isEmployeePortal && kpiUnreadCount > 0 && <em className="nav-badge">{kpiUnreadCount > 99 ? "99+" : kpiUnreadCount}</em>}
                {item === "Slip Gaji" && isEmployeePortal && latestPayslipNotice && <em className={`nav-badge payroll ${latestPayslipNotice.status}`}>{latestPayslipNotice.status==="paid"?"SLIP":"PRO"}</em>}
                {item === "Layanan Saya" && isEmployeePortal && myPendingLeaveCount+unreadRequestNoticeCount>0 && <em className="nav-badge">{myPendingLeaveCount+unreadRequestNoticeCount}</em>}
                {item === "Persetujuan" && !isEmployeePortal && leaveActionableCount+submittedProfiles.length>0 && <em className="nav-badge">{leaveActionableCount+submittedProfiles.length}</em>}
              </>
            );
            const navItemBadgeCount = (item: string) => {
              if (item === "Penugasan" && isEmployeePortal) return newTaskCount;
              if (item === "Pengumuman" && isEmployeePortal) return unreadAnnouncements.length;
              if (item === "KPI Saya" && isEmployeePortal) return kpiUnreadCount;
              if (item === "Layanan Saya" && isEmployeePortal) return myPendingLeaveCount+unreadRequestNoticeCount;
              if (item === "Persetujuan" && !isEmployeePortal) return leaveActionableCount+submittedProfiles.length;
              return 0;
            };
            const { solo, groups } = groupNavigation(navigation);
            return (
              <>
                {solo.map((item) => (
                  <button key={item} className={activeTab === item ? "active" : ""} onClick={() => openMenu(item)}>
                    <span className="nav-label">{item}{navBadge(item)}</span>
                  </button>
                ))}
                {groups.map((group) => {
                  const groupActive = group.items.includes(activeTab);
                  const groupBadgeTotal = group.items.reduce((sum, item) => sum + navItemBadgeCount(item), 0);
                  return (
                    <div className="nav-group" key={group.key}>
                      <button
                        type="button"
                        className={groupActive ? "active" : ""}
                        aria-haspopup="true"
                        aria-expanded={openNavGroup === group.key}
                        onClick={() => setOpenNavGroup(value => value === group.key ? null : group.key)}
                      >
                        <span className="nav-label">{group.label}
                          {groupBadgeTotal > 0 && <em className="nav-badge">{groupBadgeTotal > 99 ? "99+" : groupBadgeTotal}</em>}
                          <i className="nav-group-caret" aria-hidden="true" />
                        </span>
                      </button>
                      {openNavGroup === group.key && (() => {
                        const panel = (
                          <div className="nav-group-panel">
                            {group.items.map((item) => (
                              <button
                                key={item}
                                type="button"
                                className={activeTab === item ? "active" : ""}
                                onClick={() => { openMenu(item); setOpenNavGroup(null); }}
                              >
                                <span className="nav-label">{item}{navBadge(item)}</span>
                              </button>
                            ))}
                          </div>
                        );
                        // Di layar sempit, .topbar nav punya overflow-x:auto sementara panel ini
                        // position:fixed -- beberapa browser mobile (khususnya Safari iOS) salah
                        // mengurung elemen fixed di dalam ancestor yang scrollable, membuat panel
                        // tidak terlihat/kepotong. Portal ke document.body menghindari masalah ini
                        // sepenuhnya karena panel tidak lagi jadi descendant dari container scroll itu.
                        if (typeof document !== "undefined" && window.innerWidth <= 720) {
                          return createPortal(panel, document.body);
                        }
                        return panel;
                      })()}
                    </div>
                  );
                })}
              </>
            );
          })()}
        </nav>
        <div className="user-area">
          {!isEmployeePortal && (
            <button
              className="header-icon-button notification-bell"
              aria-label={(pendingRequests.length + submittedProfiles.length + notifications.length)>0?`${pendingRequests.length + submittedProfiles.length + notifications.length} notifikasi`:"Tidak ada notifikasi baru"}
              title="Notifikasi"
              onClick={() => { setActiveTab("Persetujuan"); void markAllNotificationsRead(); }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>
              {(pendingRequests.length + submittedProfiles.length + notifications.length)>0&&<em>{pendingRequests.length + submittedProfiles.length + notifications.length}</em>}
            </button>
          )}
          {isEmployeePortal && <button className="header-icon-button notification-bell" aria-label={`${newTaskCount+leaveActionableCount+unreadRequestNoticeCount} notifikasi`} title="Notifikasi" onClick={() => { setActiveTab(leaveActionableCount>0?"Persetujuan":newTaskCount>0?"Penugasan":"Layanan Saya"); if(newTaskCount>0)void loadTaskWorkspace(); void markAllNotificationsRead(); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>{newTaskCount+leaveActionableCount+unreadRequestNoticeCount>0&&<em>{newTaskCount+leaveActionableCount+unreadRequestNoticeCount}</em>}</button>}
          <div className="profile-menu-shell">
            <button type="button" className="profile-menu-trigger" aria-label="Buka menu profil" aria-expanded={profileMenuOpen} onClick={()=>setProfileMenuOpen(value=>!value)}>
              <span className="avatar">{essDashboard?.preferences?.avatar_url?<img src={essDashboard.preferences.avatar_url} alt="Foto profil"/>:(user.user_metadata.full_name || user.email || "US").split(/\s|@/).filter(Boolean).slice(0,2).map((part: string) => part[0]).join("").toUpperCase()}<i className="online-dot" aria-label="Online"/></span>
              <span className="profile-chevron" aria-hidden="true"><svg viewBox="0 0 20 20"><path d="m5 7.5 5 5 5-5"/></svg></span>
            </button>
            {profileMenuOpen&&<div className="profile-dropdown">
              <header><strong>{user.user_metadata.full_name || user.email?.split("@")[0]}</strong><span><i>{"\u2713"}</i> Akun terverifikasi</span></header>
              {isHcgaAdmin&&essDashboard?.profile&&<button type="button" onClick={()=>{const next=portalMode==="admin"?"employee":"admin";setPortalMode(next);setActiveTab("Beranda");setProfileMenuOpen(false)}}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v14H4zM8 9h3v3H8zM14 9h3M14 13h3M8 16h9"/></svg><span>{portalMode==="admin"?"Portal Karyawan":"Mode Admin"}<small>Ganti ruang kerja</small></span></button>}
              <button type="button" onClick={()=>{setActiveTab(isHcgaAdmin&&!isEmployeePortal?"Akun":"Pengaturan");setProfileMenuOpen(false)}}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21a8 8 0 0 1 16 0"/></svg><span>Pengaturan Akun<small>Profil dan keamanan</small></span></button>
              <button type="button" className="logout-menu" onClick={()=>void secureSignOut()}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4H4v16h6M14 8l4 4-4 4M8 12h10"/></svg><span>Keluar<small>Akhiri sesi dengan aman</small></span></button>
            </div>}
          </div>
        </div>
      </header>

      <section className="content">
        {activeTab !== "Beranda" &&
          activeTab !== "Absensi" &&
          activeTab !== "Profil Karyawan" && (
            <div className="context-backbar">
              <span className="icon-btn-wrap">
                <button
                  type="button"
                  className="icon-only-btn"
                  aria-label="Kembali ke Beranda"
                  onClick={() => setActiveTab("Beranda")}
                >
                  ←
                </button>
                <span className="icon-btn-tip" role="tooltip">Kembali ke Beranda</span>
              </span>
              {fixedShortcuts.includes(activeTab)?<span className="icon-btn-wrap"><span className="icon-only-btn is-static" aria-hidden="true">📌</span><span className="icon-btn-tip" role="tooltip">Shortcut bawaan, tidak bisa dilepas</span></span>:<span className="icon-btn-wrap"><button type="button" className={`icon-only-btn ${dashboardShortcuts.includes(activeTab)?"saved":""}`} aria-label={dashboardShortcuts.includes(activeTab)?"Lepas dari Dashboard":"Pasang ke Dashboard"} onClick={()=>toggleDashboardShortcut(activeTab)}>📌</button><span className="icon-btn-tip" role="tooltip">{dashboardShortcuts.includes(activeTab)?"Lepas dari Dashboard":"Pasang ke Dashboard"}</span></span>}
            </div>
          )}
        {activeTab === "Beranda" && isDirector&&!isEmployeePortal ? (
          <section className="director-dashboard">
            <div className="exec-hero theme-director"><div className="exec-hero-photo">{(directorWorkspace?.profile?.full_name||"Direktur").split(" ").slice(0,2).map(x=>x[0]).join("")}</div><div className="exec-hero-copy"><small>Executive workspace</small><h2>{directorWorkspace?.profile?.full_name||"Direktur"}</h2><p>Direktur · {APP_VERSION_LABEL}</p></div><div className="exec-hero-actions"><select value={directorPeriod} onChange={e=>setDirectorPeriod(e.target.value)}>{(directorWorkspace?.periods||[]).map(period=><option key={period.id} value={period.id}>{period.code}</option>)}</select></div></div>
            {directorMessage&&<div className="request-feedback">{directorMessage}</div>}
            <div className="director-stats"><article><span>Karyawan aktif</span><strong>{directorWorkspace?.headcount.active||0}</strong><small>{directorWorkspace?.headcount.inactive||0} nonaktif</small></article><article><span>Bawahan langsung</span><strong>{directorWorkspace?.headcount.direct_reports||0}</strong><small>SPV/pimpinan dalam hierarki</small></article><article><span>Menunggu keputusan</span><strong>{directorWorkspace?.pending_requests.length||0}</strong><small>Cuti, izin, dan layanan</small></article><article><span>Rata-rata KPI</span><strong>{directorKpiAverage.toFixed(1)}</strong><small>{directorReviews.length} penilaian periode</small></article></div>
            <div className="director-grid">
              <section className="panel director-approval"><div className="section-heading compact"><div><p className="eyebrow">PERLU KEPUTUSAN</p><h2>Persetujuan bawahan</h2></div><button onClick={()=>setActiveTab("Persetujuan")}>Lihat semua</button></div>{!(directorWorkspace?.pending_requests.length)?<p className="empty-dashboard-note">Tidak ada pengajuan yang menunggu keputusan.</p>:directorWorkspace?.pending_requests.slice(0,5).map(request=><article key={request.id}><div><b>{request.requester_name}</b><span>{request.requester_position}  {request.request_no}</span><small>{request.title}  {new Date(request.submitted_at).toLocaleDateString("id-ID")}</small></div><button onClick={()=>setActiveTab("Persetujuan")}>Periksa </button></article>)}</section>
              <section className="panel director-attendance"><div className="section-heading compact"><div><p className="eyebrow">PEOPLE HEALTH</p><h2>Kehadiran perusahaan</h2></div><button onClick={()=>{setAttendanceReportCategory("late");setAttendanceReportOpen(true);}}>Lihat laporan</button></div><div className="executive-bars">{[["Hadir",directorWorkspace?.attendance.present||0,"green"],["Terlambat",directorWorkspace?.attendance.late||0,"amber"],["Cuti/Izin",directorWorkspace?.attendance.leave||0,"blue"],["Mangkir",directorWorkspace?.attendance.absent||0,"red"]].map(([label,value,tone])=><article key={String(label)}><span>{label}</span><div><i className={String(tone)} style={{width:`${Math.max(5,Number(value)/Math.max(1,directorWorkspace?.attendance.present||1)*100)}%`}}/></div><b>{value}</b></article>)}</div></section>
              <section className="panel director-hcga-command"><div className="section-heading compact"><div><p className="eyebrow">HCGA COMMAND CENTER</p><h2>Instruksi kerja</h2></div><button onClick={()=>setActiveTab("HCGA Command Center")}>Lihat semua</button></div>
                <div className="exec-grid">
                  <article><span>Instruksi berjalan</span><b>{hcgaCommandSummary?.work.berjalan??0}</b></article>
                  <article className={hcgaCommandSummary&&hcgaCommandSummary.work.terkendala>0?"warn":""}><span>Instruksi terkendala</span><b>{hcgaCommandSummary?.work.terkendala??0}</b></article>
                  <article><span>Selesai bulan ini</span><b>{hcgaCommandSummary?.work.selesai_bulan_ini??0}</b></article>
                </div>
                {!!hcgaCommandSummary?.work.overdue_terkendala.length&&<div className="exec-alert"><b>Perlu perhatian:</b> {hcgaCommandSummary.work.overdue_terkendala.length} instruksi berstatus Terkendala sudah lewat tanggal target — {hcgaCommandSummary.work.overdue_terkendala.slice(0,2).map(i=>i.instruction_text).join(", ")}{hcgaCommandSummary.work.overdue_terkendala.length>2?", dll.":"."}</div>}
                {!hcgaCommandSummary&&<p className="empty-dashboard-note">Ringkasan belum dapat dimuat.</p>}
              </section>
              <section className="panel director-hcga-command"><div className="section-heading compact"><div><p className="eyebrow">REKRUTMEN</p><h2>Pipeline kandidat</h2></div><button onClick={()=>setActiveTab("Rekrutmen")}>Lihat semua</button></div>
                <div className="exec-grid">
                  <article><span>Kandidat proses</span><b>{hcgaCommandSummary?.recruitment.dalam_proses??0}</b></article>
                  <article className={hcgaCommandSummary&&hcgaCommandSummary.recruitment.gagal>0?"warn":""}><span>Kandidat gagal</span><b>{hcgaCommandSummary?.recruitment.gagal??0}</b></article>
                </div>
                {!hcgaCommandSummary&&<p className="empty-dashboard-note">Ringkasan belum dapat dimuat.</p>}
              </section>
            </div>
            <section className="panel director-kpi"><div className="section-heading"><div><p className="eyebrow">KPI INTERAKTIF</p><h2>Rekap kinerja pimpinan & tim</h2><p>Nilai atasan langsung tampil segera; hasil final tetap diterbitkan oleh HCGA.</p></div><div className="director-kpi-controls"><select value={directorKpiFilter} onChange={e=>setDirectorKpiFilter(e.target.value)}><option value="all">Semua departemen</option>{directorDepartments.map(item=><option key={item}>{item}</option>)}</select><button onClick={()=>setActiveTab("KPI")}>Buka Penilaian</button></div></div>{directorStageCounts.total>0&&<div className="kpi-stage-chart"><div className="kpi-stage-chart-head"><span>Progres dokumen KPI</span><b>{directorStageCounts.total} total dokumen</b></div><div className="kpi-stage-bar"><i className="s-hcga" style={{width:`${directorStageCounts.hcga/directorStageCounts.total*100}%`}}/><i className="s-manager" style={{width:`${directorStageCounts.manager/directorStageCounts.total*100}%`}}/><i className="s-final" style={{width:`${directorStageCounts.final/directorStageCounts.total*100}%`}}/><i className="s-published" style={{width:`${directorStageCounts.published/directorStageCounts.total*100}%`}}/></div><div className="kpi-stage-legend"><span className="s-hcga"><i/>Menunggu HCGA<b>{directorStageCounts.hcga}</b></span><span className="s-manager"><i/>Menunggu atasan<b>{directorStageCounts.manager}</b></span><span className="s-final"><i/>Siap final<b>{directorStageCounts.final}</b></span><span className="s-published"><i/>Terbit<b>{directorStageCounts.published}</b></span></div></div>}<div className="director-kpi-table"><div className="director-kpi-head"><span>Karyawan</span><span>Bagian</span><span>Kinerja</span><span>Disiplin</span><span>Perilaku</span><span>Total</span><span>Status</span></div>{directorReviews.length===0?<div className="empty-dashboard-note">Belum ada aktivitas KPI pada periode ini.</div>:directorReviews.map(review=><details key={review.id}><summary><span><b>{review.employee_name}</b><small>{review.employee_no}  {review.position}</small></span><span>{review.department}</span><span>{Number(review.kpi_score||0).toFixed(1)}</span><span>{Number(review.discipline_score||0).toFixed(1)}</span><span>{Number(review.behavior_score||0).toFixed(1)}</span><strong>{Number(review.total_score||0).toFixed(1)}</strong>{review.status==="cancelled"?<em className="kpi-stage-cancelled">Dibatalkan</em>:(()=>{const passedManager=review.status!=="employee_draft";const passedFinal=["manager_reviewed","hcga_validation","published","acknowledged"].includes(review.status);const passedPublished=["published","acknowledged"].includes(review.status);const step=!passedManager?1:!passedFinal?2:!passedPublished?3:4;const names=["HCGA","Atasan","Final"];const dots=[{n:1,done:passedManager,sub:"Realisasi terisi"},{n:2,done:passedFinal,sub:"Dinilai atasan"},{n:3,done:passedPublished,sub:passedPublished?Number(review.total_score||0).toFixed(1):"Menunggu HCGA"}];const caption=step===1?"Menunggu HCGA":step===2?"Menunggu atasan":step===3?"Siap final":`Terbit · ${Number(review.total_score||0).toFixed(1)}`;return <div className="kpi-stage-wrap" onClick={e=>{e.preventDefault();e.stopPropagation();}}><div className="kpi-stage-stepper">{dots.map((d,i)=>{const tipKey=`${review.id}-${d.n}`;return <div key={d.n} className={`stage-dot ${d.done?"done":step===d.n?"current":""} ${i>0&&dots[i-1].done?"line-done":""}`}><button type="button" className="stage-circle" onClick={e=>{e.preventDefault();e.stopPropagation();setDirectorStageTip(cur=>cur===tipKey?null:tipKey)}}>{d.done?"✓":d.n}</button>{directorStageTip===tipKey&&<div className="stage-tip" role="tooltip">{names[i]}<small>{d.done?d.sub:step===d.n?"Menunggu":"Belum"}</small></div>}</div>;})}</div><small className="kpi-stage-caption">{caption}</small></div>;})()}</summary><div className="director-score-detail">{(review.scores||[]).map((score,index)=><article key={`${review.id}-${index}`}><div><b>{score.name}</b><small>Target {score.target}  Realisasi {score.actual??"Belum diisi"}</small></div><span>Capaian {Number(score.achievement||0).toFixed(1)}%</span><strong>Nilai {Number(score.contribution||0).toFixed(1)}</strong></article>)}</div></details>)}</div></section>
            {attendanceReportOpen && (
              <div className="modal-backdrop" onMouseDown={() => setAttendanceReportOpen(false)}>
                <div className="employee-modal attendance-report-modal" onMouseDown={(e) => e.stopPropagation()}>
                  <button type="button" className="modal-close" onClick={() => setAttendanceReportOpen(false)}>×</button>
                  <p className="eyebrow">LAPORAN KEHADIRAN</p>
                  <h2>Kehadiran per kategori</h2>
                  <p>{activeWorkPeriodChoice?.label || "Periode aktif"} · {dashboardAttendance.length} catatan dianalisis</p>
                  <div className="training-category-filter">
                    {attendanceChart.map(item => (
                      <button
                        type="button"
                        key={item.key}
                        className={attendanceReportCategory === item.key ? "active" : ""}
                        onClick={() => setAttendanceReportCategory(item.key)}
                      >
                        {item.label} ({item.value})
                      </button>
                    ))}
                  </div>
                  <div className="employee-table-wrap">
                    <table className="employee-table">
                      <thead><tr><th>Nama Karyawan</th><th>Jabatan</th><th>Jumlah Hari</th><th>Total Menit</th></tr></thead>
                      <tbody>
                        {(attendanceReportByCategory[attendanceReportCategory] || []).map(row => (
                          <tr key={row.employee_id}>
                            <td><b>{row.full_name}</b><br /><small>{row.employee_no}</small></td>
                            <td>{row.position_name}</td>
                            <td>{row.count}</td>
                            <td>{row.total_minutes > 0 ? `${row.total_minutes} menit` : "-"}</td>
                          </tr>
                        ))}
                        {!(attendanceReportByCategory[attendanceReportCategory] || []).length && (
                          <tr><td colSpan={4} className="table-empty">Tidak ada karyawan pada kategori ini.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  <div className="modal-actions">
                    <button type="button" className="reject-button" onClick={() => setAttendanceReportOpen(false)}>Tutup</button>
                    <button type="button" className="approve-button" onClick={() => void downloadAttendanceCategoryReport()}>Unduh PDF (semua kategori)</button>
                  </div>
                </div>
              </div>
            )}
          </section>
        ) : activeTab === "Laporan Eksekutif" && isDirector && !isEmployeePortal ? (
          <section className="director-dashboard">
            <div className="employee-titlebar"><div><p className="eyebrow">LAPORAN EKSEKUTIF  FINAL ONLY</p><h1>Ringkasan Payroll Final</h1><p>Direktur hanya melihat hasil agregat payroll yang sudah disetujui atau dibayar. Nominal per karyawan dan fungsi perubahan tetap dibatasi untuk HCGA.</p></div></div>
            {directorMessage&&<div className="request-feedback">{directorMessage}</div>}
            <div className="executive-payroll-list">
              {directorPayrollFinal.length===0?<div className="empty-dashboard-note">Belum ada payroll berstatus disetujui atau dibayar.</div>:directorPayrollFinal.map(run=><article key={run.payroll_run_id}>
                <header><div><span>Periode</span><b>{formatPeriodLabel(run.period_start, run.period_end)}</b></div><em className={`request-status ${run.status}`}>{run.status==="paid"?"Dibayar":"Disetujui"}</em></header>
                <div className="executive-payroll-metrics"><div><span>Karyawan</span><b>{run.employee_count}</b></div><div><span>Total bruto</span><b>{payrollMoney(run.gross_total)}</b></div><div><span>Total potongan</span><b>{payrollMoney(run.deduction_total)}</b></div><div><span>Total PPh 21</span><b>{payrollMoney(run.pph21_total)}</b></div><div className="net"><span>Total netto</span><b>{payrollMoney(run.net_total)}</b></div></div>
                <footer>{(run.companies||[]).map(company=><span key={company.company}>{company.company}  {company.employee_count} karyawan</span>)}</footer>
                <div className="executive-payroll-actions"><button type="button" className="outline-action" onClick={()=>void openEntityBreakdown(run.payroll_run_id)}>Lihat Breakdown Entitas</button>{run.status==="paid"&&<button type="button" className="primary-action" disabled={payrollAccountabilityBusy} onClick={()=>void openPayrollAccountabilityForDirector(run)}>Laporan Pertanggungjawaban</button>}</div>
              </article>)}
            </div>
            <div className="executive-access-note"><b>Batas akses Direktur</b><span>Tidak tersedia: slip individual, rekening, PPh per orang, potongan terlambat per orang, edit, kalkulasi ulang, finalisasi, dan penandaan transfer.</span></div>
          </section>
        ) : activeTab === "Beranda" && isEmployeePortal ? (
          <EssHome
            key={`employee-portal-${essDashboard?.profile?.id || user.id}`}
            dashboard={essDashboard}
            loading={essLoading}
            message={essMessage}
            onNavigate={setActiveTab}
            onSubmitProfile={() => void submitProfileForVerification()}
            completion={profileCompletion}
            newTaskCount={newTaskCount}
            shortcuts={shortcutOptions}
            availableShortcuts={navigation.filter(item=>item!=="Beranda")}
            fixedShortcuts={fixedShortcuts}
            shortcutEditorOpen={shortcutEditorOpen}
            onToggleShortcutEditor={()=>setShortcutEditorOpen(value=>!value)}
            onToggleShortcut={toggleDashboardShortcut}
            onMoveShortcut={moveDashboardShortcut}
            showSalary={showDashboardSalary}
            onToggleSalary={()=>setShowDashboardSalary(value=>!value)}
            birthdays={employeeBirthdays}
            clock={employeeClock}
            checkoutMessage={checkoutMessage}
            onCheckout={()=>void employeeCheckout()}
            checkinMessage={checkinMessage}
            onCheckin={()=>void employeeCheckin()}
            onBirthdayWish={()=>{setChatOpen(true);void loadChatCoworkers()}}
            attendanceSummary={myAttendanceSummary}
          />
        ) : activeTab === "Pengumuman" ? (
          <section className="announcement-page">
            <div className="employee-titlebar"><div><p className="eyebrow">INFORMASI PERUSAHAAN</p><h1>Pengumuman</h1><p>{isEmployeePortal ? "Informasi resmi dan pembaruan terbaru untuk Anda." : "Terbitkan informasi terarah dan pantau status pembacaan."}</p></div>{!isEmployeePortal && <button className="primary-action" onClick={() => void openAnnouncementComposer()}>+ Buat Pengumuman</button>}</div>
            {announcementMessage && <div className="request-feedback">{announcementMessage}</div>}
            <div className="announcement-summary"><article><span>Total tayang</span><strong>{announcements.filter((item)=>item.status==="published").length}</strong></article><article><span>Belum dibaca</span><strong>{unreadAnnouncements.length}</strong></article><article><span>Penting</span><strong>{announcements.filter((item)=>item.is_important).length}</strong></article></div>
            <div className="announcement-list">{announcements.length===0?<div className="empty-state"><b>Belum ada pengumuman</b><span>Pengumuman yang diterbitkan akan tampil di sini.</span></div>:announcements.map((item)=><article role="button" tabIndex={0} onClick={()=>void openAnnouncementPreview(item)} onKeyDown={event=>{if(event.key==="Enter")void openAnnouncementPreview(item)}} className={`${item.is_important?"important":""} ${!item.is_read?"unread":""}`} key={item.id}><div className="announcement-meta"><span>{({internal_memo:"INTERNAL MEMO",circular:"SURAT EDARAN",policy:"KEBIJAKAN",invitation:"UNDANGAN",announcement:"PENGUMUMAN"} as Record<string,string>)[item.announcement_type||"announcement"]}</span><small>{item.document_no||"Tanpa nomor"}  {new Date(item.published_at).toLocaleString("id-ID")}</small>{!item.is_read&&<em>Baru</em>}</div><h2>{item.title}</h2><p>{item.content||"Buka untuk melihat lampiran dokumen."}</p><footer><small>Oleh {item.author_name}  Target {item.target_type==="all"?"seluruh karyawan":item.target_type}</small><button className="outline-action" onClick={event=>{event.stopPropagation();void openAnnouncementPreview(item)}}>Buka</button></footer></article>)}</div>
            {announcementModal&&<div className="modal-backdrop" onMouseDown={()=>setAnnouncementModal(false)}><form className="employee-modal announcement-modal" onSubmit={createAnnouncement} onMouseDown={event=>event.stopPropagation()}><div className="modal-heading"><div><p className="eyebrow">DOKUMEN INFORMASI BARU</p><h2>Terbitkan Informasi</h2></div><button type="button" onClick={()=>setAnnouncementModal(false)} aria-label="Tutup">×</button></div><div className="announcement-number"><small>{announcementUseExistingNo?"Nomor dokumen asli":"Nomor usulan berikutnya"}</small>{announcementUseExistingNo?<input required value={announcementDraft.document_no} onChange={event=>setAnnouncementDraft({...announcementDraft,document_no:event.target.value.toUpperCase()})} placeholder="Contoh: 015/MEMO/HCGA/VII/2026"/>:<strong>{announcementDraft.document_no||"Memuat nomor"}</strong>}<span>{announcementUseExistingNo?"Gunakan hanya jika file sudah memiliki nomor resmi.":"Nomor final dikunci saat diterbitkan dan nomor batal tidak dipakai ulang."}</span><label className="setting-check"><input type="checkbox" checked={announcementUseExistingNo} onChange={event=>setAnnouncementUseExistingNo(event.target.checked)}/><span><b>Gunakan nomor yang sudah ada</b><small>Untuk dokumen lama atau file resmi yang telah bernomor.</small></span></label></div><div className="form-grid"><label>Jenis<select value={announcementDraft.announcement_type} onChange={event=>void changeAnnouncementType(event.target.value)}><option value="announcement">Pengumuman</option><option value="internal_memo">Internal Memo</option><option value="circular">Surat Edaran</option><option value="policy">Kebijakan</option><option value="invitation">Undangan</option></select></label><label>Judul<input required value={announcementDraft.title} onChange={event=>setAnnouncementDraft({...announcementDraft,title:event.target.value})}/></label></div><label>Isi langsung (opsional jika ada file)<textarea rows={7} value={announcementDraft.content} onChange={event=>setAnnouncementDraft({...announcementDraft,content:event.target.value})} placeholder="Ketik isi pengumuman di sini"/></label><label className="announcement-upload">Lampiran PDF/gambar<input type="file" accept="application/pdf,image/png,image/jpeg,image/webp" onChange={event=>setAnnouncementFile(event.target.files?.[0]||null)}/><small>{announcementFile?`${announcementFile.name}  ${(announcementFile.size/1024/1024).toFixed(2)} MB`:"Maksimal 10 MB. File ditampilkan dalam popup kepada karyawan."}</small></label><div className="form-grid"><label>Target<select value={announcementDraft.target_type} onChange={event=>setAnnouncementDraft({...announcementDraft,target_type:event.target.value as "all"|"company"|"department",target_id:""})}><option value="all">Seluruh karyawan</option><option value="company">Perusahaan tertentu</option><option value="department">Departemen tertentu</option></select></label>{announcementDraft.target_type!=="all"&&<label>Pilih target<select required value={announcementDraft.target_id} onChange={event=>setAnnouncementDraft({...announcementDraft,target_id:event.target.value})}><option value="">Pilih target</option>{(announcementDraft.target_type==="company"?announcementCompanies:announcementDepartments).map(target=><option key={target.id} value={target.id}>{target.code}  {target.name}</option>)}</select></label>}<label>Mulai tayang<input type="datetime-local" value={announcementDraft.published_at} onChange={event=>setAnnouncementDraft({...announcementDraft,published_at:event.target.value})}/></label><label>Berakhir (opsional)<input type="datetime-local" value={announcementDraft.expires_at} onChange={event=>setAnnouncementDraft({...announcementDraft,expires_at:event.target.value})}/></label></div><label className="setting-check"><input type="checkbox" checked={announcementDraft.important} onChange={event=>setAnnouncementDraft({...announcementDraft,important:event.target.checked})}/><span><b>Tandai sebagai penting</b><small>Ditampilkan paling atas untuk penerima.</small></span></label><div className="modal-actions"><button type="button" className="reject-button" onClick={()=>setAnnouncementModal(false)}>Batal</button><button className="approve-button" disabled={submitting||(!announcementDraft.content.trim()&&!announcementFile)}>{submitting?"Menerbitkan":"Terbitkan"}</button></div></form></div>}
            {announcementPreview&&<div className="modal-backdrop announcement-reader-backdrop" onMouseDown={()=>setAnnouncementPreview(null)}><section className="announcement-reader" onMouseDown={event=>event.stopPropagation()}><header><div><p>{announcementPreview.document_no||"INFORMASI RESMI"}</p><h2>{announcementPreview.title}</h2><span>{new Date(announcementPreview.published_at).toLocaleString("id-ID")}  {announcementPreview.author_name}</span></div><button onClick={()=>setAnnouncementPreview(null)}></button></header>{announcementPreview.content&&<div className="announcement-reader-content">{announcementPreview.content}</div>}{announcementPreview.attachment_path&&(announcementAttachmentUrl?<div className="announcement-attachment-view">{announcementPreview.attachment_mime==="application/pdf"?<iframe src={announcementAttachmentUrl} title={announcementPreview.attachment_name||"Lampiran"}/>:<img src={announcementAttachmentUrl} alt={announcementPreview.attachment_name||"Lampiran"}/>}<a href={announcementAttachmentUrl} target="_blank" rel="noreferrer">Buka / unduh {announcementPreview.attachment_name}</a></div>:<div className="request-feedback">Menyiapkan lampiran</div>)}</section></div>}
          </section>
        ) : activeTab === "Penugasan" ? (
          <section className="task-page">
            <div className="employee-titlebar"><div><p className="eyebrow">PENUGASAN TERINTEGRASI</p><h1>{isEmployeePortal ? "Dashboard Penugasan" : "Monitor Penugasan Karyawan"}</h1><p>{isEmployeePortal ? "Terima tugas, perbarui progres, dan periksa pekerjaan tim Anda." : "Pantau seluruh tugas dan kelola struktur atasan langsung."}</p></div>{(isEmployeePortal ? myTeam.length > 0 : isSuperAdmin) && <button className="primary-action" onClick={() => setTaskModal(true)}>+ Buat Tugas</button>}</div>
            {taskMessage && <div className="request-feedback">{taskMessage}</div>}
            <div className="task-summary"><article><span>Tugas diterima</span><strong>{isEmployeePortal ? receivedTasks.length : tasks.length}</strong></article><article><span>Sedang berjalan</span><strong>{(isEmployeePortal ? receivedTasks : tasks).filter((t) => ["assigned","read","in_progress","revision","blocked"].includes(t.status)).length}</strong></article><article><span>Menunggu review</span><strong>{(isEmployeePortal ? [...receivedTasks,...assignedTasks] : tasks).filter((t) => t.status === "review").length}</strong></article><article><span>Terlambat</span><strong>{(isEmployeePortal ? receivedTasks : tasks).filter((t) => t.overdue).length}</strong></article></div>
            {!isEmployeePortal && <div className="manager-panel"><div className="account-head"><b>Struktur Atasan Langsung</b><span>{reportingLines.filter((row) => !row.manager_id).length} karyawan belum memiliki atasan</span></div>{reportingLines.map((row) => <article key={row.employee_id}><div><b>{row.employee_no}  {row.full_name}</b><small>{row.position}  {row.department}</small></div><select value={row.manager_id || ""} onChange={(event) => void setManager(row.employee_id,event.target.value)}><option value="">Pimpinan tertinggi / belum ditentukan</option>{reportingLines.filter((manager) => manager.employee_id !== row.employee_id).map((manager) => <option key={manager.employee_id} value={manager.employee_id}>{manager.employee_no}  {manager.full_name}</option>)}</select></article>)}</div>}
            {isEmployeePortal && approvalTasks.length > 0 && <div className="task-section"><h2>Persetujuan Tugas Lintas Divisi</h2>{approvalTasks.map((task) => <article className="task-card" key={task.id}><div><b>{task.title}</b><span>Dari {task.assigner_name} untuk {task.assignee_name}</span></div><div className="task-actions"><button className="approve-button" onClick={() => void approveCrossTask(task.id,true)}>Setujui</button><button className="reject-button" onClick={() => void approveCrossTask(task.id,false)}>Tolak</button></div></article>)}</div>}
            <div className="task-section"><h2>{isEmployeePortal ? "Tugas Saya" : "Seluruh Progres Tugas"}</h2>{(isEmployeePortal ? receivedTasks : tasks).length === 0 ? <div className="empty-state"><b>Belum ada tugas</b><span>Tugas baru akan tampil di sini.</span></div> : (isEmployeePortal ? receivedTasks : tasks).map((task) => <article className={`task-card ${task.overdue ? "overdue" : ""}`} key={task.id}><div className="task-card-main"><div className="task-meta"><b>{task.task_no}</b><em className={`request-status ${task.status}`}>{task.status.replaceAll("_"," ")}</em>{task.cross_division && <em className="cross-badge">Lintas divisi</em>}</div><h3>{task.title}</h3><p>{task.description || "Tanpa deskripsi"}</p><small>{task.assigner_name}   {task.assignee_name}  Tenggat {task.due_at ? new Date(task.due_at).toLocaleString("id-ID") : "tidak ditentukan"}</small><div className="task-progress"><span><i style={{width:`${task.progress}%`}} /></span><b>{task.progress}%</b></div></div>{isEmployeePortal && task.assignee_id === myEmployeeId && !["completed","cancelled","pending_approval","review"].includes(task.status) && <div className="task-controls"><input type="range" min="0" max="100" value={taskProgress[task.id] ?? task.progress} onChange={(event) => setTaskProgress((current) => ({...current,[task.id]:Number(event.target.value)}))}/><textarea rows={2} value={taskNotes[task.id] || ""} onChange={(event) => setTaskNotes((current) => ({...current,[task.id]:event.target.value}))} placeholder="Catatan hasil atau kendala"/><div className="task-actions">{task.status === "assigned" && <button className="outline-action" onClick={() => void updateTask(task.id,"read")}>Sudah Dibaca</button>}<button className="outline-action" onClick={() => void updateTask(task.id,"in_progress")}>Simpan Progres</button><button className="reject-button" onClick={() => void updateTask(task.id,"blocked")}>Laporkan Kendala</button><button className="approve-button" onClick={() => void updateTask(task.id,"review")}>Kirim Hasil</button></div></div>}{isEmployeePortal && task.assigner_id === myEmployeeId && task.status === "review" && <div className="task-controls"><textarea rows={2} value={taskNotes[task.id] || ""} onChange={(event) => setTaskNotes((current) => ({...current,[task.id]:event.target.value}))} placeholder="Catatan review"/><div className="task-actions"><button className="approve-button" onClick={() => void reviewTask(task.id,true)}>Terima & Selesai</button><button className="reject-button" onClick={() => void reviewTask(task.id,false)}>Minta Revisi</button></div></div>}</article>)}</div>
            {isEmployeePortal && assignedTasks.length > 0 && <div className="task-section"><h2>Tugas yang Saya Berikan</h2>{assignedTasks.map((task) => <article className="task-card compact" key={task.id}><div><b>{task.title}</b><span>{task.assignee_name}  {task.progress}%  {task.status.replaceAll("_"," ")}</span></div></article>)}</div>}
            {taskModal && <div className="modal-backdrop" onMouseDown={() => setTaskModal(false)}><form className="employee-modal" onSubmit={createTask} onMouseDown={(event) => event.stopPropagation()}><div className="modal-heading"><div><p className="eyebrow">TUGAS BARU</p><h2>Berikan Penugasan</h2></div><button type="button" onClick={() => setTaskModal(false)} aria-label="Tutup">×</button></div><label>Penerima tugas<select required value={taskDraft.assignee_id} onChange={(event) => setTaskDraft({...taskDraft,assignee_id:event.target.value})}><option value="">Pilih karyawan</option>{reportingLines.filter((row) => row.employee_id !== myEmployeeId).map((row) => <option key={row.employee_id} value={row.employee_id}>{row.employee_no}  {row.full_name}{row.manager_id === myEmployeeId ? "  Anak buah" : "  Lintas divisi"}</option>)}</select></label><label>Judul tugas<input required value={taskDraft.title} onChange={(event) => setTaskDraft({...taskDraft,title:event.target.value})}/></label><label>Instruksi<textarea required rows={4} value={taskDraft.description} onChange={(event) => setTaskDraft({...taskDraft,description:event.target.value})}/></label><div className="form-grid"><label>Prioritas<select value={taskDraft.priority} onChange={(event) => setTaskDraft({...taskDraft,priority:event.target.value})}><option value="low">Rendah</option><option value="normal">Normal</option><option value="high">Tinggi</option><option value="urgent">Mendesak</option></select></label><label>Tenggat<input type="datetime-local" value={taskDraft.due_at} onChange={(event) => setTaskDraft({...taskDraft,due_at:event.target.value})}/></label></div><small>Penugasan di luar anak buah langsung akan menunggu persetujuan atasan penerima.</small><div className="modal-actions"><button type="button" className="reject-button" onClick={() => setTaskModal(false)}>Batal</button><button className="approve-button" disabled={submitting}>{submitting ? "Menyimpan..." : "Berikan Tugas"}</button></div></form></div>}
          </section>
        ) : activeTab === "Profil Saya" && isEmployeePortal ? (
          <section className="ess-detail-page">
            <div className="employee-titlebar">
              <div><p className="eyebrow">PROFIL SAYA</p><h1>Data pribadi & pekerjaan</h1><p>Data pekerjaan berasal dari master HCGA dan tidak dapat diubah oleh karyawan.</p></div>
            </div>
            <div className="ess-profile-overview ess-work-summary">
              <article><span>Nama lengkap</span><strong>{essDashboard?.profile?.full_name || ""}</strong></article>
              <article><span>Nomor karyawan</span><strong>{essDashboard?.profile?.employee_no || ""}</strong></article>
              <article><span>Perusahaan</span><strong>{essDashboard?.profile?.company || ""}</strong></article>
              <article><span>Jabatan</span><strong>{essDashboard?.profile?.position || ""}</strong></article>
            </div>
            {essDashboard?.profile_state?.status?.startsWith("verified") ? <div className="verified-profile-view">
              <aside className="profile-identity-card"><div className="profile-photo">{essDashboard.preferences?.avatar_url?<img src={essDashboard.preferences.avatar_url} alt="Foto karyawan"/>:<span>{(essDashboard.profile?.full_name||"K").split(" ").slice(0,2).map(x=>x[0]).join("")}</span>}</div><div><h2>{essDashboard.profile?.full_name}</h2><p>{essDashboard.profile?.employee_no} · {essDashboard.profile?.position}</p><strong><i>✓</i> Terverifikasi HCGA</strong></div><button type="button" className="outline-action" onClick={()=>setActiveTab("Pengaturan")}>Ubah foto & tampilan</button></aside>
              <div className="profile-facts">{[["Nomor karyawan",essDashboard.profile?.employee_no],["Email kerja",essDashboard.profile?.work_email],["Perusahaan",essDashboard.profile?.company],["Departemen / Divisi",`${essDashboard.profile?.department||""} / ${essDashboard.profile?.division||""}`],["Jabatan / Grade",`${essDashboard.profile?.position||""} / ${essDashboard.profile?.grade||""}`],["Lokasi kerja",essDashboard.profile?.work_location],["Status kerja",`${essDashboard.profile?.employment_type||""}  ${essDashboard.profile?.lifecycle_status||essDashboard.profile?.status||""}`],["Tanggal bergabung",essDashboard.profile?.join_date?new Date(`${essDashboard.profile.join_date}T00:00:00`).toLocaleDateString("id-ID"):""],["Kontak",essDashboard.profile?.mobile_phone],["Email pribadi",essDashboard.profile?.personal_email],["Tempat, tanggal lahir",`${essDashboard.profile?.birth_place||""}, ${essDashboard.profile?.birth_date?new Date(`${essDashboard.profile.birth_date}T00:00:00`).toLocaleDateString("id-ID"):""}`],["Jenis kelamin / Status",`${essDashboard.profile?.gender||""}  ${essDashboard.profile?.marital_status||""}`],["NIK KTP",essDashboard.profile?.id_number],["NPWP",essDashboard.profile?.npwp_number||"Belum dilengkapi"],["BPJS Kesehatan",essDashboard.profile?.bpjs_health||"Belum dilengkapi"],["BPJS Ketenagakerjaan",essDashboard.profile?.bpjs_employment||"Belum dilengkapi"],["Kontak darurat",`${essDashboard.profile?.emergency_contact_name||""}  ${essDashboard.profile?.emergency_contact_phone||""}`],["Rekening",essDashboard.profile?.bank_name?`${essDashboard.profile.bank_name}  ${essDashboard.profile.bank_account_no||""}  ${essDashboard.profile.bank_account_name||""}`:"Belum dilengkapi"]].map(([label,value])=><article key={label}><span>{label}</span><b>{value||""}</b></article>)}</div>
              <div className="profile-addresses">{(essDashboard.addresses||[]).map(address=><article key={address.address_type}><span>{address.address_type==="ktp"?"Alamat KTP":"Alamat domisili"}</span><b>{[address.street_address,address.village,address.district,address.city,address.province,address.postal_code].filter(Boolean).join(", ")||"Belum dilengkapi"}</b></article>)}</div>
            </div> : <form className="ess-profile-form" onSubmit={saveMyProfile}>
              {([
                ["personal_email","Email pribadi","email",true,false],["mobile_phone","Nomor handphone","tel",true,true],
                ["birth_place","Tempat lahir","text",true,false],["birth_date","Tanggal lahir","date",true,false],
                ["id_number","NIK KTP (16 digit)","text",true,true],["npwp_number","NPWP (opsional)","text",false,true],
                ["bpjs_health","BPJS Kesehatan (opsional)","text",false,true],["bpjs_employment","BPJS Ketenagakerjaan (opsional)","text",false,true],
                ["bank_name","Nama bank (opsional)","text",false,false],["bank_account_no","Nomor rekening (opsional)","text",false,true],
                ["bank_account_name","Nama pemilik rekening (opsional)","text",false,false],
                ["emergency_contact_name","Nama kontak darurat","text",true,false],["emergency_contact_phone","Telepon kontak darurat","tel",true,true]
              ] as Array<[keyof EmployeeRow,string,string,boolean,boolean]>).map(([key,label,type,isRequired,numeric]) => (
                <label key={key} className={isRequired ? "required-field" : ""}>{label}<input type={type} inputMode={numeric ? "numeric" : undefined} pattern={numeric ? "[0-9]*" : undefined} maxLength={key === "id_number" ? 16 : undefined} value={String(essProfileDraft[key] || "")} disabled={Boolean(essDashboard?.profile_state?.status?.startsWith("verified") || essDashboard?.profile_state?.status === "submitted")} onChange={(event) => {setEssProfileDirty(true);setEssProfileDraft((current) => ({...current,[key]:numeric ? event.target.value.replace(/\D/g, "") : event.target.value}))}} /></label>
              ))}
              <label className="full-field required-field">Jenis kelamin<select value={String(essProfileDraft.gender || "")} disabled={Boolean(essDashboard?.profile_state?.status?.startsWith("verified") || essDashboard?.profile_state?.status === "submitted")} onChange={(event) => {setEssProfileDirty(true);setEssProfileDraft((current) => ({...current,gender:event.target.value}))}}><option value="">Pilih</option><option value="male">Laki-laki</option><option value="female">Perempuan</option></select></label>
              <label className="full-field required-field">Status perkawinan<select value={String(essProfileDraft.marital_status || "")} disabled={Boolean(essDashboard?.profile_state?.status?.startsWith("verified") || essDashboard?.profile_state?.status === "submitted")} onChange={(event) => {setEssProfileDirty(true);setEssProfileDraft((current) => ({...current,marital_status:event.target.value}))}}><option value="">Pilih</option><option value="single">Belum menikah</option><option value="married">Menikah</option><option value="divorced">Cerai</option><option value="widowed">Duda/Janda</option></select></label>
              {!essDashboard?.profile_state?.status?.startsWith("verified") && essDashboard?.profile_state?.status !== "submitted" && essDashboard?.profile?.id && <div className="full-field"><StructuredAddressEditor employeeId={essDashboard.profile.id} hideSaveButton highlightRequired onProgress={setEssAddressProgress} registerPayload={(getPayload) => { essAddressPayloadRef.current = getPayload; }} /></div>}
              {essMessage && <div className="request-feedback full-field">{essMessage}</div>}
              {!essDashboard?.profile_state?.status?.startsWith("verified") && essDashboard?.profile_state?.status !== "submitted" && <button className="primary-action" disabled={submitting}>{submitting ? "Menyimpan" : "Simpan Draft"}</button>}
            </form>}
            <div className="ess-submit-banner">
              <div><b>{essDashboard?.profile_state?.status?.startsWith("verified") ? "Profil sudah terkunci" : `Kelengkapan profil ${profileCompletion}%`}</b><span>{essDashboard?.profile_state?.status?.startsWith("verified") ? "Perubahan berikutnya harus diajukan kepada HCGA." : profileCompletion===100?"Semua data wajib lengkap. Profil siap dikirim ke HR.":`Belum lengkap: ${[...missingProfileLabels,...(essAddressProgress<100?["Alamat KTP dan domisili"]:[])].join(", ")}.`}</span></div>
              <button className="primary-action" disabled={submitting || (!essDashboard?.profile_state?.status?.startsWith("verified") && profileCompletion < 100)} onClick={() => essDashboard?.profile_state?.status?.startsWith("verified") ? setActiveTab("Layanan Saya") : void submitProfileForVerification()}>{submitting ? "Memproses" : essDashboard?.profile_state?.status?.startsWith("verified") ? "Ajukan Perubahan" : "Kirim ke HR"}</button>
            </div>
          </section>
        ) : activeTab === "Absensi Saya" && isEmployeePortal ? (
          <section className="ess-detail-page">
            <div className="employee-titlebar"><div><p className="eyebrow">ABSENSI SAYA</p><h1>Ringkasan kehadiran</h1><p>Periode berasal langsung dari periode absensi yang dibuka Super Admin.</p></div>{myAttendancePeriods.length>0&&<label className="admin-period-select"><span>Periode HCGA</span><select value={myAttendancePeriodStart} onChange={event=>setMyAttendancePeriodStart(event.target.value)}>{myAttendancePeriods.map(period=><option key={period.id} value={period.start_date}>{period.code}  {new Date(`${period.start_date}T00:00:00`).toLocaleDateString("id-ID",{day:"2-digit",month:"short"})}{new Date(`${period.end_date}T00:00:00`).toLocaleDateString("id-ID",{day:"2-digit",month:"short",year:"numeric"})}  {period.status}</option>)}</select></label>}</div>
            <div className="ess-summary-grid attendance-summary-detailed">
              <article className="attendance-total-card"><span>Total kehadiran</span><strong>{myAttendanceSummary.total} hari</strong></article>
              <article><span>Hadir tepat waktu</span><strong>{myAttendanceSummary.present} hari</strong></article>
              <article><span>Terlambat</span><strong>{myAttendanceSummary.late} hari</strong></article>
              <article><span>Dinas luar</span><strong>{myAttendanceSummary.duty} hari</strong></article>
              <article><span>Izin/cuti/sakit</span><strong>{myAttendanceSummary.leave} hari</strong></article>
              <article><span>Absen</span><strong>{myAttendanceSummary.absent} hari</strong></article>
            </div>
            {selectedMyAttendancePeriod?<><div className="period-source-banner"><b>{selectedMyAttendancePeriod.code}</b><span>{selectedMyAttendancePeriod.company_name}  Status {selectedMyAttendancePeriod.status}  {formatPeriodLabel(selectedMyAttendancePeriod.start_date, selectedMyAttendancePeriod.end_date)}</span></div><div className="attendance-horizontal employee-attendance-detail"><table><thead><tr><th>CATATAN</th>{myAttendanceDays.map(d=><th key={localDateKey(d)} className={d.getDay()===0?"sunday":""}><span>{d.toLocaleDateString("id-ID",{weekday:"short"})}</span><b>{d.getDate()}</b></th>)}</tr></thead><tbody><tr><th>Status</th>{myAttendanceDays.map(d=>{const key=localDateKey(d),row=myAttendanceRows.find(x=>x.attendance_date===key);const notes=row?[row.late_minutes>0?`T ${row.late_minutes}m`:"",row.early_leave_minutes>0?`PA ${row.early_leave_minutes}m`:"",!row.first_in&&row.status!=="off"&&row.status!=="holiday"?"TM":"",!row.last_out&&row.first_in?"TP":"",row.calculation_note?.includes("DINAS MASUK")?"DM":"",row.calculation_note?.includes("DINAS PULANG")?"DP":""].filter(Boolean):[];return <td key={key} className={`${row?.status||"empty"} ${row?.is_corrected?"corrected":""}`} title={row?.calculation_note||(!row?"Belum ada data":row.status)}><b>{row?({present:"H",late:"T",leave:"C",permit:"I",sick:"S",duty_outside:"DL",maternity_leave:"CM",dispensation:"DS",paid_off:"OFF",absent:"A",off:"L",holiday:"L"} as Record<string,string>)[row.status]||"":""}</b>{notes.map(note=><small key={note}>{note}</small>)}{row?.is_corrected&&<small className="corrected-mark">KOREKSI</small>}</td>})}</tr><tr><th>Jam masuk</th>{myAttendanceDays.map(d=>{const key=localDateKey(d),row=myAttendanceRows.find(x=>x.attendance_date===key);return <td key={key} className={row?.is_corrected?"corrected-time":""}>{row?.first_in?new Date(row.first_in).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"}):""}</td>})}</tr><tr><th>Jam pulang</th>{myAttendanceDays.map(d=>{const key=localDateKey(d),row=myAttendanceRows.find(x=>x.attendance_date===key);return <td key={key} className={row?.is_corrected?"corrected-time":""}>{row?.last_out?new Date(row.last_out).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"}):""}</td>})}</tr></tbody></table></div><div className="attendance-legend"><span><i className="present"/>Hadir</span><span><i className="duty_outside"/>DL  Dinas Luar</span><span><i className="late"/>Terlambat</span><span><b className="legend-mini">PA</b>Pulang awal</span><span><b className="legend-mini">TM/TP</b>Tidak absen masuk/pulang</span><span><b className="legend-mini">DM/DP</b>Dinas masuk/pulang</span><span><i className="corrected"/>Hasil koreksi disetujui</span><span><i className="leave"/>Cuti/Izin/Sakit</span><span><i className="absent"/>Absen</span></div></>:<div className="period-empty"><b>Belum ada periode absensi dibuka</b><span>Periode akan muncul otomatis setelah Super Admin membuka periode absensi untuk perusahaan Anda.</span></div>}
            <button className="primary-action" onClick={() => setActiveTab("Koreksi Absensi")}>Ajukan Koreksi Absensi</button>
          </section>
        ) : activeTab === "Pengaturan" && (isEmployeePortal || isDirector) ? (
          <section className="ess-settings"><div className="employee-titlebar"><div><p className="eyebrow">{isDirector?"AKUN DIREKTUR":"PENGATURAN PRIBADI"}</p><h1>{isDirector?"Profil & keamanan eksekutif":"Pengaturan portal"}</h1><p>{isDirector?"Kelola identitas opsional dan keamanan akun tanpa mengubah kewenangan Direktur.":"Kelola foto, tampilan, dan keamanan akun Anda."}</p></div></div>{settingsMessage&&<div className="request-feedback">{settingsMessage}</div>}<div className="settings-grid"><article><h2>Foto profil</h2><p>JPG/PNG/WebP, maksimal 2 MB. Foto hanya dapat diubah oleh pemilik akun.</p><label className="photo-upload"><input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{const f=e.target.files?.[0];if(f)void uploadEssAvatar(f)}}/><span>Pilih foto baru</span></label></article>{!isDirector&&<article><h2>Tampilan dashboard</h2><p>Pilih nuansa halaman pribadi dan nama sapaan dashboard.</p><div className="theme-options">{[["armada","Armada"],["ocean","Ocean"],["forest","Forest"],["graphite","Graphite"]].map(([value,label])=><button type="button" key={value} className={`${value} ${essDashboard?.preferences?.theme===value?"active":""}`} onClick={()=>void saveEssPreferences(value,Boolean(essDashboard?.preferences?.compact_mode))}><i/><span>{label}</span></button>)}</div><label className="setting-check"><input type="checkbox" checked={Boolean(essDashboard?.preferences?.compact_mode)} onChange={e=>void saveEssPreferences(essDashboard?.preferences?.theme||"armada",e.target.checked)}/><span><b>Mode compact</b><small>Memadatkan kartu dan jarak antarkonten.</small></span></label><button type="button" className="outline-action" onClick={changeDashboardGreeting}>Atur nama sapaan</button></article>}<form onSubmit={changeEssPassword}><h2>Ganti kata sandi</h2><p>Perubahan hanya berlaku untuk akun <b>{essDashboard?.profile?.full_name||securityIdentity?.full_name||"Anda"}</b>. Minimal 12 karakter dengan huruf besar, kecil, angka, dan simbol.</p><label>Kata sandi baru<input type="password" autoComplete="new-password" value={settingsPassword.password} onChange={e=>setSettingsPassword({...settingsPassword,password:e.target.value})}/></label><label>Ulangi kata sandi<input type="password" autoComplete="new-password" value={settingsPassword.confirm} onChange={e=>setSettingsPassword({...settingsPassword,confirm:e.target.value})}/></label><button className="primary-action">Perbarui kata sandi</button></form><form onSubmit={changeAccountEmail}><h2>{String(user?.email||"").endsWith("@auth.ass.armada.internal")?"Email kontak":"Ubah email akun"}</h2><p>{String(user?.email||"").endsWith("@auth.ass.armada.internal")?"Akun direktur tetap masuk memakai username. Email ini menjadi kontak dan tersinkron ke biodata.":"Email biodata baru berubah setelah alamat baru berhasil diverifikasi, sehingga akun dan master karyawan tidak terputus."}</p><label>Email baru<input type="email" autoComplete="email" value={settingsEmail} onChange={e=>setSettingsEmail(e.target.value)} placeholder={essDashboard?.profile?.work_email||"nama@perusahaan.com"}/></label><button className="primary-action">{String(user?.email||"").endsWith("@auth.ass.armada.internal")?"Simpan email kontak":"Kirim verifikasi email"}</button></form><article><h2>Privasi & sesi</h2><p>Keluar dari perangkat bersama setelah selesai. Aktivitas sensitif dicatat dan akses mengikuti peran akun.</p><button className="outline-action" onClick={()=>void secureSignOut()}>Keluar dari sesi ini</button></article></div></section>
        ) : activeTab === "Slip Gaji" && isEmployeePortal ? (() => {
          const slip = payslips.find((row) => row.result_id === selectedPayslipId) ?? payslips[0];
          const money = (value:number) => new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(value || 0);
          const period = (row:PayslipRow) => `${new Date(`${row.period_start}T00:00:00`).toLocaleDateString("id-ID",{day:"2-digit",month:"short",year:"numeric"})}  ${new Date(`${row.period_end}T00:00:00`).toLocaleDateString("id-ID",{day:"2-digit",month:"short",year:"numeric"})}`;
          const downloadSlipPng = () => {
            if (!slip) return;
            const canvas=document.createElement("canvas"); canvas.width=1600; canvas.height=1000;
            const ctx=canvas.getContext("2d"); if(!ctx) return;
            const text=(value:string,x:number,y:number,size=22,weight="400",align:CanvasTextAlign="left",color="#242424")=>{ctx.font=`${weight} ${size}px Arial`;ctx.textAlign=align;ctx.fillStyle=color;ctx.fillText(value,x,y);};
            const line=(x1:number,y1:number,x2:number,y2:number,color="#c7392b",width=3)=>{ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();};
            ctx.fillStyle="#fff";ctx.fillRect(0,0,1600,1000);
            text("ARMADA GROUP",70,70,36,"700","left","#c7392b");text("Jl. Raya Perjuangan No. 11F Kebon Jeruk Jakarta Barat",70,104,17,"400","left","#666");
            text(slip.status==="approved"?"PROFORMA SLIP GAJI":"SLIP GAJI",1530,70,34,"700","right","#c7392b");text(new Date(`${slip.period_end}T00:00:00`).toLocaleDateString("id-ID",{month:"long",year:"numeric"}),1530,104,17,"400","right","#666");line(70,130,1530,130);
            if(slip.status==="approved"){ctx.fillStyle="#fff2c7";ctx.fillRect(70,148,1460,48);text("PROFORMA - Belum merupakan bukti pembayaran dan masih dapat dikoreksi sebelum transfer.",800,180,18,"700","center","#7a5700");}
            ctx.fillStyle="#f5f5f5";ctx.fillRect(70,215,1460,135);
            const identity=[["Nama karyawan",essDashboard?.profile?.full_name||"-"],["NIK",essDashboard?.profile?.employee_no||"-"],["Jabatan",essDashboard?.profile?.position||"-"],["No. rekening",slip.bank_account_masked?`${slip.bank_account_masked} (${slip.bank_name||""})`:"-"],["Hari dibayar",`${slip.payable_days} / ${slip.standard_work_days} hari`],["Periode",period(slip)]];
            identity.forEach(([label,value],i)=>{const col=i%3,row=Math.floor(i/3),x=95+col*490,y=255+row*58;text(label,x,y,16,"400","left","#777");text(value,x+145,y,17,"700");});
            const income=[["Gaji Pokok",slip.base_salary],["Uang Kerajinan",slip.attendance_allowance],["Tunjangan (Pulsa/Transport/Jabatan)",slip.fixed_allowance],["Uang Makan",slip.meal_allowance]];
            const deduction=[["Kasbon",slip.cash_advance],["Potongan Absensi",slip.attendance_deduction],["PPh 21",slip.pph21_amount],["BPJS Kesehatan",slip.bpjs_health_amount],["BPJS TK",slip.bpjs_employment_amount],["Deposit",slip.deposit_amount]];
            text("PENGHASILAN",70,400,22,"700","left","#119663");line(70,415,760,415,"#20a773",3);text("POTONGAN",840,400,22,"700","left","#c7392b");line(840,415,1530,415);
            income.forEach(([label,value],i)=>{const y=460+i*48;text(String(label),70,y,18);text(money(Number(value)),760,y,18,"700","right");});
            deduction.forEach(([label,value],i)=>{const y=460+i*39;text(String(label),840,y,18);text(`(${money(Number(value))})`,1530,y,18,"700","right");});
            line(70,660,760,660,"#777",1);text("Total penghasilan",70,697,19,"700");text(money(slip.gross_income),760,697,19,"700","right");line(840,700,1530,700,"#777",1);text("Total potongan",840,737,19,"700");text(`(${money(slip.total_deduction)})`,1530,737,19,"700","right");
            ctx.fillStyle="#c93528";ctx.fillRect(70,775,1460,82);text("GAJI DITERIMA (TAKE-HOME)",105,827,24,"700","left","#fff");text(money(slip.net_pay),1495,827,34,"700","right","#fff");
            text("Karyawan",280,905,16,"400","center","#555");text(essDashboard?.profile?.full_name||"-",280,956,17,"700","center");text("HRD / Pimpinan",1320,905,16,"400","center","#555");text("Supervisor HCGA",1320,956,17,"700","center");
            canvas.toBlob((blob)=>{if(!blob)return;const url=URL.createObjectURL(blob);const anchor=document.createElement("a");anchor.href=url;anchor.download=`${slip.status==="approved"?"Proforma":"SlipGaji"}_${essDashboard?.profile?.employee_no||"Karyawan"}_${slip.period_end.slice(0,7)}.png`;anchor.click();URL.revokeObjectURL(url);},"image/png");
          };
          return <section className="ess-detail-page payslip-page">
            <div className="employee-titlebar"><div><p className="eyebrow">SLIP GAJI</p><h1>Penghasilan saya</h1><p>Proforma tersedia setelah payroll disetujui. Slip final diterbitkan setelah transfer.</p></div>{slip && <div className="payslip-export-actions no-print"><button className="outline-action" onClick={downloadSlipPng}>Unduh PNG</button><button className="outline-action" onClick={() => printIsolatedDocument(".payslip-sheet","Slip Gaji","portrait")}>Cetak / Simpan PDF</button></div>}</div>
            {payslipMessage && <div className="request-feedback">{payslipMessage}</div>}
            {!slip ? <div className="ess-empty">Slip gaji belum tersedia. Slip akan muncul setelah payroll disetujui.</div> : <div className="payslip-layout">
              <aside className="payslip-history no-print"><h2>Riwayat penghasilan</h2>{payslips.map((row) => <button key={row.result_id} className={row.result_id === slip.result_id ? "active" : ""} onClick={() => { setSelectedPayslipId(row.result_id); setShowPayslipAmount(false); }}><span>{new Date(`${row.period_end}T00:00:00`).toLocaleDateString("id-ID",{month:"long",year:"numeric"})}</span><small>{row.status === "paid" ? "Slip gaji terbit" : "Proforma tersedia"}</small></button>)}</aside>
              <article className={`payslip-document ${slip.status==="approved"?"is-proforma":"is-final"}`}>
                <header><div><b>ARMADA GROUP</b><span>Jl. Raya Perjuangan No. 11F Kebon Jeruk Jakarta Barat</span></div><div className="payslip-title"><b>{slip.status==="approved"?"PROFORMA SLIP GAJI":"SLIP GAJI"}</b><span>{new Date(`${slip.period_end}T00:00:00`).toLocaleDateString("id-ID",{month:"long",year:"numeric"})}</span></div></header>
                {slip.status==="approved"&&<div className="payslip-proforma-note">PROFORMA - Belum merupakan bukti pembayaran. Nominal masih dapat dikoreksi sebelum transfer.</div>}
                {slip.payable_days < slip.standard_work_days && <div className="payslip-prorate"><b>PRORATA - Hari dibayar {slip.payable_days} dari {slip.standard_work_days} hari ({((slip.payable_days/slip.standard_work_days)*100).toFixed(1)}%)</b><span>Komponen tetap dihitung proporsional berdasarkan tanggal masuk/keluar dan hari kerja yang dibayar.</span></div>}
                <div className="payslip-identity"><div><span>Nama karyawan</span><b>{essDashboard?.profile?.full_name || "-"}</b></div><div><span>NIK</span><b>{essDashboard?.profile?.employee_no || "-"}</b></div><div><span>Jabatan</span><b>{essDashboard?.profile?.position || "-"}</b></div><div><span>No. rekening</span><b>{slip.bank_account_masked ? `${slip.bank_account_masked}${slip.bank_name?` (${slip.bank_name})`:""}`:"-"}</b></div><div><span>Hari dibayar</span><b>{slip.payable_days} / {slip.standard_work_days} hari</b></div><div><span>Periode</span><b>{period(slip)}</b></div></div>
                <div className="payslip-breakdown"><section><h3>PENGHASILAN</h3><div><span>Gaji Pokok</span><b>{money(slip.base_salary)}</b></div><div><span>Uang Kerajinan</span><b>{money(slip.attendance_allowance)}</b></div><div><span>Tunjangan (Pulsa/Transport/Jabatan)</span><b>{money(slip.fixed_allowance)}</b></div><div><span>Uang Makan</span><b>{money(slip.meal_allowance)}</b></div><footer><span>Total penghasilan</span><b>{money(slip.gross_income)}</b></footer></section><section><h3>POTONGAN</h3><div><span>Kasbon</span><b>({money(slip.cash_advance)})</b></div><div><span>Potongan Absensi</span><b>({money(slip.attendance_deduction)})</b></div><div><span>PPh 21</span><b>({money(slip.pph21_amount)})</b></div><div><span>BPJS Kesehatan</span><b>({money(slip.bpjs_health_amount)})</b></div><div><span>BPJS TK</span><b>({money(slip.bpjs_employment_amount)})</b></div><div><span>Deposit</span><b>({money(slip.deposit_amount)})</b></div><footer><span>Total potongan</span><b>({money(slip.total_deduction)})</b></footer></section></div>
                {!!slip.maternity_leave_days&&<div className="payslip-policy-note"><b>CUTI MELAHIRKAN  {slip.maternity_leave_days} hari dibayar</b><span>Gaji pokok dibayar {money(slip.maternity_pay_amount||0)}  komponen hari kerja normal {money(slip.regular_pay_amount||0)} ({slip.regular_pay_days||0} hari).</span></div>}
                {!!slip.loan_installment_no&&<div className="payslip-policy-note loan"><b>KASBON  Cicilan {slip.loan_installment_no}/{slip.loan_total_installments}</b><span>Pokok {money(slip.loan_principal||0)}  potongan periode ini {money(slip.cash_advance)}  sisa setelah potongan {money(slip.loan_balance_after||0)}.</span></div>}
                <div className="payslip-takehome"><span>GAJI DITERIMA (TAKE-HOME)</span><strong>{showPayslipAmount ? money(slip.net_pay) : "Rp "}</strong><button className="outline-action no-print" onClick={() => setShowPayslipAmount((value) => !value)}>{showPayslipAmount ? "Sembunyikan" : "Tampilkan nominal"}</button></div>
                <div className="payslip-signatures"><div><span>Karyawan,</span><i></i><b>{essDashboard?.profile?.full_name || "-"}</b><small>{essDashboard?.profile?.position || "-"}</small></div><div><span>HRD / Pimpinan,</span><i></i><b>Supervisor HCGA</b><small>ARMADA GROUP</small></div></div>
                <footer className="payslip-note">PPh 21 = Penghasilan Bruto x Tarif TER. Dokumen diterbitkan secara digital oleh ARMADA Single System.</footer>
              </article>
            </div>}
          </section>;
        })()
        : activeTab === "KPI Saya" && isEmployeePortal ? (
          <KpiModule />
        ) : activeTab === "KPI" && !isEmployeePortal ? (
          <KpiModule admin={!isDirector} director={isDirector} />
        ) : activeTab === "Assessment" && !isEmployeePortal ? (
          <AssessmentModule admin={!isDirector} director={isDirector} />
        ) : activeTab === "Assessment Saya" && isEmployeePortal ? (
          <AssessmentModule />
        ) : activeTab === "Assessment Organisasi" && !isEmployeePortal ? (
          <OrgAssessmentModule admin={!isDirector} director={isDirector} />
        ) : activeTab === "Assessment Organisasi Saya" && isEmployeePortal ? (
          <OrgAssessmentModule />
        ) : activeTab === "Aset Management" && (!isEmployeePortal || myFleetAccess) ? (
          <FleetModule readOnly={isDirector} canManageAccess={isHcgaAdmin && !isEmployeePortal} employeeDirectory={employees.filter(e => e.status === "active").map(e => ({ id: e.id, full_name: e.full_name, employee_no: e.employee_no, position: e.position }))} />
        ) : activeTab === "Inventaris Kantor" ? (
          <OfficeVehicleModule admin={!isEmployeePortal && !isDirector && isHcgaAdmin} director={isDirector && !isEmployeePortal} />
        ) : activeTab === "Inventaris Karyawan" && !isEmployeePortal && isHcgaAdmin ? (
          <EmployeeInventoryModule admin />
        ) : activeTab === "Inventaris Saya" && isEmployeePortal ? (
          <EmployeeInventoryModule />
        ) : activeTab === "Tanda Terima" && isEmployeePortal ? (
          <HandoverNoteModule />
        ) : activeTab === "Pelatihan & Pengembangan" ? (
          <TrainingModule admin={!isEmployeePortal && !isDirector && isHcgaAdmin} director={isDirector && !isEmployeePortal} />
        ) : activeTab === "HCGA Command Center" && !isEmployeePortal ? (
          <HcgaCommandCenterModule admin={!isDirector && isHcgaAdmin} director={isDirector} />
        ) : activeTab === "Rekrutmen" && !isEmployeePortal ? (
          <RecruitmentModule admin={!isDirector && isHcgaAdmin} director={isDirector} />
        ) : activeTab === "Perjalanan Dinas" ? (
          <TravelModule admin={!isEmployeePortal && !isDirector && isHcgaAdmin} director={isDirector && !isEmployeePortal} />
        ) : activeTab === "Laporan Payroll" && isEmployeePortal && myPayrollReportAccess.length > 0 ? (
          <PayrollReportViewer access={myPayrollReportAccess} />
        ) : activeTab === "Absensi" && attendanceSection === "home" ? (
          <section className="attendance-home">
            <div className="employee-titlebar">
              <div>
                <p className="eyebrow">TAHAP 2  ABSENSI</p>
                <h1>Pusat Absensi</h1>
                <p>
                  Pilih aktivitas yang dibutuhkan. Setiap aktivitas dibuka
                  sebagai halaman tersendiri.
                </p>
              </div>
            </div>
            <div className="attendance-launcher">
              <button
                className="launcher-card report"
                onClick={() => setAttendanceSection("report")}
              >
                <span>LAP</span>
                <div>
                  <b>Lihat Laporan Absensi</b>
                  <small>
                    Pilih periode dan beberapa karyawan, lalu cetak atau unduh.
                  </small>
                </div>
                <em></em>
              </button>
              {isHcgaAdmin && (
                <>
                  <button
                    className="launcher-card shift"
                    onClick={() => setAttendanceSection("shift")}
                  >
                    <span>SFT</span>
                    <div>
                      <b>Pengaturan Shift</b>
                      <small>
                        Kelola jam kerja dan penugasan shift karyawan.
                      </small>
                    </div>
                    <em></em>
                  </button>
                  <button
                    className="launcher-card settings"
                    onClick={() => setAttendanceSection("settings")}
                  >
                    <span>ATU</span>
                    <div>
                      <b>Pengaturan Absensi</b>
                      <small>
                        Kalender kerja, periode, koreksi, dan ekspor payroll.
                      </small>
                    </div>
                    <em></em>
                  </button>
                  <button
                    className="launcher-card manual"
                    onClick={openFreshManualAttendance}
                  >
                    <span>MAN</span>
                    <div>
                      <b>Input Absensi Manual</b>
                      <small>
                        Catat absensi gagal, lupa, atau bermasalah dengan audit.
                      </small>
                    </div>
                    <em></em>
                  </button>
                  <button
                    className="launcher-card quick-fix"
                    onClick={() => {
                      setQuickFixOpenDate(null);
                      setQuickFixMessage("");
                      setAttendanceSection("quick-fix");
                    }}
                  >
                    <span>QF</span>
                    <div>
                      <b>Koreksi Cepat</b>
                      <small>
                        Pilih karyawan, lengkapi tanggal yang kurang satu per satu.
                      </small>
                    </div>
                    <em></em>
                  </button>
                  <button
                    className="launcher-card leave-balance"
                    onClick={() => {
                      setAttendanceSection("leave-balance");
                      void loadLeaveBalances();
                    }}
                  >
                    <span>CTI</span>
                    <div>
                      <b>Saldo Cuti Karyawan</b>
                      <small>
                        Lihat sisa cuti seluruh karyawan dalam satu tabel.
                      </small>
                    </div>
                    <em></em>
                  </button>
                </>
              )}
            </div>
            {manualModal && (
              <div
                className="modal-backdrop"
                onMouseDown={closeManualAttendance}
              >
                <form
                  className="employee-modal manual-attendance-modal"
                  onSubmit={saveManualAttendance}
                  onMouseDown={(e) => e.stopPropagation()}
                >
                   <div className="modal-heading">
                    <div>
                      <p className="eyebrow">KOREKSI TERKONTROL</p>
                      <h2>Input Absensi Manual</h2>
                    </div>
                    <button type="button" onClick={closeManualAttendance} aria-label="Tutup">×</button>
                   </div>
                   {manualSuccess&&<div className="manual-success-banner" role="status">S {manualSuccess}</div>}
                   {!manualSuccess&&attendanceMessage&&<div className="manual-error-banner" role="alert">! {attendanceMessage}</div>}
                   <div className={`manual-existing-banner ${manualExisting?"found":"empty"}`}><b>{manualLoading?"Memuat nilai sebelumnya...":manualExisting?"Nilai absensi sebelumnya ditemukan":"Belum ada nilai absensi pada tanggal ini"}</b>{manualExisting&&<span>Masuk {manualExisting.first_in?new Date(manualExisting.first_in).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"}):""}  Pulang {manualExisting.last_out?new Date(manualExisting.last_out).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"}):""}  {manualExisting.status}</span>}</div>
                   <div className="form-grid">
                     <label>
                       Status karyawan
                       <select
                         value={manualEmployeeStatus}
                         onChange={(event)=>{
                           const status=event.target.value as "active"|"inactive"|"all";
                           setManualEmployeeStatus(status);
                           setManualExisting(null);
                           setManualEntry(current=>({...current,employee_id:"",first_in:"",last_out:"",reason:"",duty_in:false,duty_out:false}));
                         }}
                       >
                         <option value="active">Karyawan aktif</option>
                         <option value="inactive">Karyawan nonaktif</option>
                         <option value="all">Semua karyawan</option>
                       </select>
                     </label>
                     <label>
                      Karyawan
                      <select
                        value={manualEntry.employee_id}
                        onChange={(e) =>
                          setManualEntry({
                            ...manualEntry,
                            employee_id: e.target.value,
                            first_in:"",last_out:"",status:"present",reason:"",duty_in:false,duty_out:false,
                          })
                        }
                        required
                      >
                         <option value="">Pilih karyawan</option>
                         {employees
                           .filter((e) => manualEmployeeStatus==="all" || e.status===manualEmployeeStatus)
                           .map((e) => (
                             <option value={e.id} key={e.id}>
                               {e.employee_no}  {e.full_name}{e.status==="inactive"?"  NONAKTIF":""}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label>Tanggal mulai<input type="date" value={manualEntry.attendance_date} onChange={(e)=>setManualEntry({...manualEntry,attendance_date:e.target.value,end_date:e.target.value})} required /></label>
                    <label>Tanggal selesai<input type="date" min={manualEntry.attendance_date} value={manualEntry.end_date} onChange={e=>setManualEntry({...manualEntry,end_date:e.target.value})} required/></label>
                    <label className="full-field">
                      Status
                      <select
                        value={manualEntry.status}
                        onChange={(e) => { const status=e.target.value; setManualEntry({...manualEntry,status,reason:status==="duty_outside"?"Dinas luar pagi  jam fingerprint dipertahankan  terlambat dibebaskan":manualEntry.reason}) }}
                      >
                        <option value="present">Hadir</option>
                        <option value="late">Terlambat</option>
                        <option value="sick">Sakit</option>
                        <option value="permit">Izin</option>
                        <option value="duty_outside">DL / Dinas Luar  hadir & bebas terlambat</option>
                        <option value="leave">Cuti Tahunan  paid</option>
                        <option value="maternity_leave">Cuti Melahirkan  paid</option>
                        <option value="dispensation">Dispensasi  paid</option>
                        <option value="paid_off">OFF Khusus / Tukar OFF  paid</option>
                        <option value="absent">Absen</option>
                      </select>
                    </label>
                    <label>
                      Jam masuk
                      <input
                        type="time"
                        value={manualEntry.first_in}
                        onChange={(e) =>
                          setManualEntry({
                            ...manualEntry,
                            first_in: e.target.value,
                          })
                        }
                      />
                      <span className="manual-duty-check"><input type="checkbox" checked={manualEntry.duty_in} onChange={e=>setManualEntry({...manualEntry,duty_in:e.target.checked})}/> Dinas pada jam masuk</span>
                    </label>
                    <label>
                      Jam keluar
                      <input
                        type="time"
                        value={manualEntry.last_out}
                        onChange={(e) =>
                          setManualEntry({
                            ...manualEntry,
                            last_out: e.target.value,
                          })
                        }
                      />
                      <span className="manual-duty-check"><input type="checkbox" checked={manualEntry.duty_out} onChange={e=>setManualEntry({...manualEntry,duty_out:e.target.checked})}/> Dinas pada jam pulang</span>
                    </label>
                    <label className="full-field">
                      Alasan
                      <textarea
                        rows={3}
                        value={manualEntry.reason}
                        onChange={(e) =>
                          setManualEntry({
                            ...manualEntry,
                            reason: e.target.value,
                          })
                        }
                        required
                        minLength={5}
                      />
                    </label>
                  </div>
                  <div className="modal-actions">
                    <button
                      type="button"
                      className="reject-button"
                      onClick={closeManualAttendance}
                    >
                      Batal
                    </button>
                    <button className="approve-button" disabled={submitting}>
                      {submitting ? "Menyimpan" : "Simpan Absensi"}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </section>
        ) : activeTab === "Absensi" && attendanceSection === "report" ? (
          <section className="attendance-detail-screen">
            <div className="detail-backbar">
              <button
                className="outline-action"
                onClick={() => setAttendanceSection("home")}
              >
                  Kembali ke Pusat Absensi
              </button>
            </div>
            <AttendanceMatrix
              rows={attendanceRows}
              employees={attendanceRosterEmployees}
              from={reportFrom}
              to={reportTo}
              selected={reportEmployees}
              onFrom={changeReportFrom}
              onTo={changeReportTo}
              onToggle={(id) =>
                setReportEmployees((current) =>
                  current.includes(id)
                    ? current.filter((item) => item !== id)
                    : [...current, id],
                )
              }
              onAll={() => setReportEmployees([])}
              onRefresh={() => void loadAttendanceReport()}
              onCsv={exportAttendance}
              onImport={importAttendanceBackup}
              importing={attendanceImporting}
              periods={periodChoices}
              periodKey={workPeriodKey}
              onPeriod={applyWorkPeriod}
              calendarDays={operationalDays}
            />
          </section>
        ) : activeTab === "Absensi" && attendanceSection === "quick-fix" ? (
          <section className="attendance-detail-screen">
            <div className="detail-backbar">
              <button
                className="outline-action"
                onClick={() => { setAttendanceSection("home"); setQuickFixOpenDate(null); }}
              >
                  Kembali ke Pusat Absensi
              </button>
            </div>
            <div className="quickfix-head">
              <select value={quickFixEmployeeId} onChange={e=>{setQuickFixEmployeeId(e.target.value);setQuickFixOpenDate(null);setQuickFixMessage("");}}>
                <option value="">Pilih karyawan</option>
                {attendanceRosterEmployees.map(e=>(
                  <option value={e.id} key={e.id}>{e.employee_no} · {e.full_name}</option>
                ))}
              </select>
              <select value={workPeriodKey} onChange={(e) => applyWorkPeriod(e.target.value)}>
                <option value="">Pilih periode</option>
                {periodChoices.map((period) => (<option key={period.key} value={period.key}>{period.label}</option>))}
              </select>
            </div>
            {quickFixMessage && <div className="request-feedback">{quickFixMessage}</div>}
            {quickFixEmployeeId && (()=>{
              const list=quickFixRows(quickFixEmployeeId);
              const incompleteCount=list.filter(r=>r.incomplete).length;
              const pct=list.length?Math.round(((list.length-incompleteCount)/list.length)*100):100;
              const jumpToNext=()=>{const next=list.find(r=>r.incomplete);if(next)openQuickFixDate(next.date,next.row);};
              const statusOptions:[string,string][]=[["present","Hadir"],["late","Terlambat"],["sick","Sakit"],["permit","Izin"],["duty_outside","Dinas luar"],["leave","Cuti"],["maternity_leave","Cuti melahirkan"],["dispensation","Dispensasi"],["paid_off","OFF khusus"],["absent","Alpa"]];
              return (
                <div className="quickfix-panel">
                  <div className="quickfix-progress">
                    <div className="quickfix-progress-bar"><div style={{width:`${pct}%`}} className={incompleteCount===0?"done":"pending"}/></div>
                    <span className="quickfix-progress-label">{incompleteCount===0?`${list.length}/${list.length} lengkap`:`${incompleteCount}/${list.length} kurang`}</span>
                    {incompleteCount>0 && <button type="button" className="quickfix-jump" onClick={jumpToNext}>Lompat →</button>}
                  </div>
                  <div className="quickfix-list">
                    {list.map(item=>(
                      <div key={item.date} className="quickfix-row">
                        <button type="button" className={`quickfix-row-head ${item.incomplete?"incomplete":""}`} onClick={()=>quickFixOpenDate===item.date?setQuickFixOpenDate(null):openQuickFixDate(item.date,item.row)}>
                          <span className="quickfix-day">{item.dayLabel}</span>
                          <span className="quickfix-date">{item.dateLabel}</span>
                          <span className="quickfix-summary">{item.row?`${qfTime(item.row.first_in)||"?"} – ${qfTime(item.row.last_out)||"?"}${item.row.status&&item.row.status!=="present"&&item.row.status!=="late"?` · ${item.row.status}`:""}`:item.holidayLabel||"Kosong"}</span>
                          <em className="quickfix-dot">{!item.incomplete?"✓":""}</em>
                          <i className={`quickfix-chevron ${quickFixOpenDate===item.date?"open":""}`} aria-hidden="true"></i>
                        </button>
                        {quickFixOpenDate===item.date && (
                          <div className="quickfix-editor">
                            <div className="quickfix-editor-times">
                              <input type="time" value={quickFixDraft.first_in} onChange={e=>setQuickFixDraft({...quickFixDraft,first_in:e.target.value})}/>
                              <input type="time" value={quickFixDraft.last_out} onChange={e=>setQuickFixDraft({...quickFixDraft,last_out:e.target.value})}/>
                              <button type="button" title="Simpan" disabled={quickFixSaving} onClick={async()=>{const ok=await saveQuickFix(quickFixEmployeeId,item.date);if(ok)setQuickFixOpenDate(null);}}>Simpan</button>
                            </div>
                            <select value={quickFixDraft.status} onChange={e=>setQuickFixDraft({...quickFixDraft,status:e.target.value})}>
                              {statusOptions.map(([val,label])=><option value={val} key={val}>{label}</option>)}
                            </select>
                            <button type="button" title="Simpan dan lanjut ke tanggal kosong berikutnya" className="quickfix-next" disabled={quickFixSaving} onClick={()=>handleQuickFixSaveAndNext(quickFixEmployeeId,item.date)}>Lanjut →</button>
                          </div>
                        )}
                      </div>
                    ))}
                    {!list.length && <p className="ledger-empty-note">Pilih periode untuk melihat tanggal.</p>}
                  </div>
                </div>
              );
            })()}
          </section>
        ) : activeTab === "Absensi" && attendanceSection === "leave-balance" ? (
          <section className="attendance-detail-screen">
            <div className="detail-backbar">
              <button
                className="outline-action"
                onClick={() => setAttendanceSection("home")}
              >
                  Kembali ke Pusat Absensi
              </button>
            </div>
            <div className="employee-titlebar">
              <div>
                <p className="eyebrow">HCGA · CUTI</p>
                <h1>Saldo Cuti Karyawan</h1>
                <p>Rekap sisa cuti tahunan seluruh karyawan, dihitung dari jatah, terpakai, dan yang sedang ditahan (pengajuan berjalan).</p>
              </div>
              <div className="title-actions">
                <select value={leaveBalances.year} onChange={e=>{const y=Number(e.target.value);setLeaveBalances(current=>({...current,year:y}));void loadLeaveBalances(y);}}>
                  {Array.from({length:5},(_,i)=>new Date().getFullYear()-3+i).map(y=><option key={y} value={y}>{y}</option>)}
                </select>
                <button className="outline-action" onClick={()=>void loadLeaveBalances()}>{leaveBalanceLoading?"Memuat...":"Perbarui"}</button>
              </div>
            </div>
            {leaveBalanceMessage && <div className="request-feedback">{leaveBalanceMessage}</div>}
            <div className="financial-summary">
              <article><span>Total karyawan</span><b>{leaveBalances.rows.length}</b></article>
              <article><span>Sisa cuti terkecil</span><b>{leaveBalances.rows.length?Math.min(...leaveBalances.rows.map(r=>r.available)):0} hari</b></article>
              <article><span>Total pengajuan ditahan</span><b>{leaveBalances.rows.reduce((s,r)=>s+Number(r.reserved||0),0)} hari</b></article>
            </div>
            <div className="ledger-view-body">
              <div className="title-actions" style={{marginBottom:8}}>
                <input placeholder="Cari nama atau No. Pegawai..." value={leaveBalanceSearch} onChange={e=>setLeaveBalanceSearch(e.target.value)} />
                <select value={leaveBalanceStatus} onChange={e=>setLeaveBalanceStatus(e.target.value as "active"|"all")}>
                  <option value="active">Hanya aktif</option>
                  <option value="all">Semua status</option>
                </select>
              </div>
              <div className="payroll-table-wrap">
                <table>
                  <thead><tr><th>Karyawan</th><th>Jabatan</th><th>Status</th><th>Jatah</th><th>Terpakai</th><th>Ditahan</th><th>Sisa</th><th>Cetak</th></tr></thead>
                  <tbody>
                    {leaveBalances.rows
                      .filter(row=>leaveBalanceStatus==="all"||row.employee_status==="active")
                      .filter(row=>{const q=leaveBalanceSearch.trim().toLowerCase();return !q||row.full_name.toLowerCase().includes(q)||row.employee_no.toLowerCase().includes(q);})
                      .map(row=>(
                        <tr key={row.employee_id}>
                          <td><b>{row.employee_no}</b><span>{row.full_name}</span></td>
                          <td>{row.position||"—"}<small>{row.department||""}</small></td>
                          <td><em className={`request-status ${row.employee_status}`}>{row.employee_status}</em></td>
                          <td>{(Number(row.opening_balance||0)+Number(row.earned||0)+Number(row.carried_forward||0))} hari</td>
                          <td>{row.used} hari</td>
                          <td>{row.reserved} hari</td>
                          <td><b>{row.available} hari</b></td>
                          <td>
                            <button
                              type="button"
                              className="outline-action"
                              style={{padding:"4px 10px",fontSize:12}}
                              title="Cetak Kartu Kendali Karyawan"
                              disabled={pdfBusyId===row.employee_id}
                              onClick={()=>void printLeaveCard(row)}
                            >
                              {pdfBusyId===row.employee_id?"Menyiapkan…":"🖨️ Cetak"}
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
                {!leaveBalanceLoading && leaveBalances.rows.length===0 && <p className="ledger-empty-note">Belum ada data saldo cuti untuk tahun ini.</p>}
              </div>
            </div>
          </section>
        ) : activeTab === "Profil Karyawan" && editEmployee ? (
          <EmployeeProfileEditor
            employee={editEmployee}
            positions={positions}
            locations={locations}
            employmentTypes={employmentTypes}
            onBack={() => setActiveTab("Karyawan")}
            onSaved={(updated) => {
              setEditEmployee(updated);
              setEmployees((current) =>
                current.map((item) =>
                  item.id === updated.id ? updated : item,
                ),
              );
            }}
          />
        ) : activeTab === "Organisasi" ? (
          <OrganizationMaster reportingLines={reportingLines} onSetManager={setManager} />
        ) : activeTab === "Kasbon & Deposit" ? (
          <section className="financial-ledger-page">
            <div className="employee-titlebar"><div><p className="eyebrow">KONTROL POTONGAN KARYAWAN</p><h1>Kasbon & Saldo Deposit</h1><p>Kasbon dicatat satu kali di master ini; payroll hanya mengambil cicilan periode yang sah.</p></div><div className="title-actions"><button className="outline-action" onClick={()=>{void loadPayrollFinancialLedgers();void loadDepositRefundCandidates();void loadDepositRecalcSuggestions();}}>Perbarui laporan</button><button className="primary-action" onClick={()=>setLoanModal(true)}>+ Tambah Kasbon</button></div></div>
            {payrollMessage&&<div className="request-feedback">{payrollMessage}</div>}
            <div className="financial-summary"><article><span>Total saldo deposit</span><b>{payrollMoney(payrollFinancialLedgers.deposit_total)}</b></article><article><span>Kasbon aktif</span><b>{payrollFinancialLedgers.loans.filter(row=>row.status==="active").length}</b></article><article><span>Saldo kasbon berjalan</span><b>{payrollMoney(payrollFinancialLedgers.loans.reduce((sum,row)=>sum+Number(row.balance||0),0))}</b></article></div>
            <details className="ledger-view" open><summary>Per orang</summary><div className="ledger-view-body">
              <details className="ledger-card" open><summary className="ledger-head"><div><p className="eyebrow">HISTORI KASBON</p><h2>Cicilan karyawan</h2></div></summary><div className="payroll-table-wrap"><table><thead><tr><th>Karyawan</th><th>Pokok</th><th>Cicilan/bulan</th><th>Progress</th><th>Sudah dibayar</th><th>Sisa</th><th>Status</th></tr></thead><tbody>{payrollFinancialLedgers.loans.map(row=><tr key={row.id}><td><b>{row.employee_no}</b><span>{row.full_name}</span></td><td>{payrollMoney(row.principal_amount)}</td><td>{payrollMoney(row.installment_amount)}</td><td><b>{row.paid_installments}/{row.total_installments}</b><small>{row.installments.map(item=>`${item.installment_no}: ${item.status}`).join("  ")}</small></td><td>{payrollMoney(row.paid_amount)}</td><td><b>{payrollMoney(row.balance)}</b></td><td><em className={`request-status ${row.status}`}>{row.status}</em></td></tr>)}</tbody>{payrollFinancialLedgers.loans.length>0&&<tfoot><tr><td>Total</td><td>{payrollMoney(payrollFinancialLedgers.loans.reduce((s,r)=>s+Number(r.principal_amount||0),0))}</td><td>—</td><td>—</td><td>{payrollMoney(payrollFinancialLedgers.loans.reduce((s,r)=>s+Number(r.paid_amount||0),0))}</td><td>{payrollMoney(payrollFinancialLedgers.loans.reduce((s,r)=>s+Number(r.balance||0),0))}</td><td>—</td></tr></tfoot>}</table></div></details>
              <details className="ledger-card" open><summary className="ledger-head"><div><p className="eyebrow">LAPORAN SALDO DEPOSIT</p><h2>Saldo per karyawan</h2><p>Snapshot terkunci{payrollFinancialLedgers.deposit_as_of?` per ${new Date(`${payrollFinancialLedgers.deposit_as_of}T00:00:00`).toLocaleDateString("id-ID")}`:""}; transaksi baru ditambahkan tanpa mengubah histori.</p></div><span className="ledger-source-badge">Sumber terverifikasi · Juli 2026</span></summary><div className="payroll-table-wrap"><table><thead><tr><th>Karyawan</th><th>Mulai deposit</th><th>Tarif historis</th><th>Periode efektif</th><th>Periode dikecualikan</th><th>Saldo s.d.</th><th>Saldo terkunci</th><th>Status</th><th>Aksi</th></tr></thead><tbody>{payrollFinancialLedgers.deposits.map(row=>{
                const emp=employees.find(e=>e.employee_no===row.employee_no);
                // V17.37: "Mulai periode" akun deposit boleh beda dari Tanggal Masuk biodata
                // (kasus sah, mis. direksi yang skema depositnya dihitung dari tanggal lain --
                // lihat migrasi deposit_recalculation_from_join_date_v1), jadi tidak dikunci
                // sama persis -- hanya diberi tanda peringatan kalau beda, sesuai arahan HCGA.
                const joinMismatch=Boolean(emp?.join_date&&row.start_period&&emp.join_date!==row.start_period);
                return <tr key={row.employee_no}><td><b>{row.employee_no}</b><span>{row.full_name}</span></td><td>{row.start_period?new Date(`${row.start_period}T00:00:00`).toLocaleDateString("id-ID",{month:"long",year:"numeric"}):"—"}{joinMismatch&&<small className="field-mismatch-warning" title={`Beda dari Tanggal Masuk di biodata (${emp?.join_date?new Date(`${emp.join_date}T00:00:00`).toLocaleDateString("id-ID"):"-"})`}>beda dari biodata</small>}</td><td>{payrollMoney(row.amount_per_period)}</td><td>{row.effective_periods??0} periode</td><td>{row.excluded_periods??0} periode</td><td>{row.last_transaction?new Date(`${row.last_transaction}T00:00:00`).toLocaleDateString("id-ID"):"—"}</td><td><b>{payrollMoney(row.balance)}</b></td><td><em className={`request-status ${row.status}`}>{row.status.replace("_"," ")}</em></td><td><button type="button" className="outline-action" onClick={()=>openDepositEdit(row)}>Edit</button></td></tr>;
              })}</tbody>{payrollFinancialLedgers.deposits.length>0&&<tfoot><tr><td>Total</td><td>—</td><td>—</td><td>{payrollFinancialLedgers.deposits.reduce((s,r)=>s+Number(r.effective_periods||0),0)} periode</td><td>{payrollFinancialLedgers.deposits.reduce((s,r)=>s+Number(r.excluded_periods||0),0)} periode</td><td>—</td><td>{payrollMoney(payrollFinancialLedgers.deposits.reduce((s,r)=>s+Number(r.balance||0),0))}</td><td>—</td><td>—</td></tr></tfoot>}</table></div></details>
              <details className="ledger-card" open={depositRecalcSuggestions.length>0}><summary className="ledger-head"><div><p className="eyebrow">DETEKSI OTOMATIS</p><h2>Penyesuaian Saldo Deposit{depositRecalcSuggestions.length>0?` · ${depositRecalcSuggestions.length} perlu ditinjau`:""}</h2><p>Dihitung otomatis dari tanggal masuk biodata vs. saldo snapshot yang tercatat (direksi/komisaris dikecualikan). Penyesuaian baru tertulis ke saldo setelah diklik "Terapkan".</p></div></summary><div className="payroll-table-wrap">
                {depositRecalcMessage&&<div className="request-feedback">{depositRecalcMessage}</div>}
                <table><thead><tr><th>Karyawan</th><th>Tanggal masuk</th><th>Saldo tercatat</th><th>Saldo seharusnya</th><th>Selisih</th><th>Aksi</th></tr></thead><tbody>
                  {depositRecalcSuggestions.length===0&&<tr><td colSpan={6}><span className="ledger-empty-note">Tidak ada selisih terdeteksi antara tanggal masuk dan saldo deposit tercatat.</span></td></tr>}
                  {depositRecalcSuggestions.map(row=><tr key={row.employee_no}><td><b>{row.employee_no}</b><span>{row.full_name}</span></td><td>{row.join_date?new Date(`${row.join_date}T00:00:00`).toLocaleDateString("id-ID"):"—"}</td><td>{payrollMoney(row.current_balance||0)}</td><td><b>{payrollMoney(row.expected_balance||0)}</b></td><td><em className={(row.delta||0)<0?"request-status rejected":"request-status approved"}>{(row.delta||0)>0?"+":""}{payrollMoney(row.delta||0)}</em></td><td><button type="button" className="primary-action" disabled={depositRecalcBusy===row.employee_no} onClick={()=>void applyDepositRecalcSuggestion(row)}>{depositRecalcBusy===row.employee_no?"Memproses":"Terapkan"}</button></td></tr>)}
                </tbody></table>
              </div></details>
            </div></details>
            <details className="ledger-view" open={depositRefundReady.length>0||depositRefundPending.length>0}><summary>Pencairan Deposit Karyawan Nonaktif{depositRefundReady.length>0?` · ${depositRefundReady.length} perlu nota dinas`:""}</summary><div className="ledger-view-body">
              {depositRefundMessage&&<div className="request-feedback">{depositRefundMessage}</div>}
              <details className="ledger-card" open><summary className="ledger-head"><div><p className="eyebrow">BELUM DIAJUKAN</p><h2>Karyawan nonaktif dengan saldo deposit</h2><p>Klik "Buat Nota Dinas" untuk menandai status akun sebagai "Perlu Dikembalikan" sekaligus mengunduh nota dinas pengajuan pembayarannya ke Finance.</p></div></summary><div className="payroll-table-wrap"><table><thead><tr><th>Karyawan</th><th>Perusahaan</th><th>Tanggal nonaktif</th><th>Saldo deposit</th><th>Aksi</th></tr></thead><tbody>
                {depositRefundReady.length===0&&<tr><td colSpan={5}><span className="ledger-empty-note">Tidak ada karyawan nonaktif dengan saldo deposit yang belum diajukan.</span></td></tr>}
                {depositRefundReady.map(row=><tr key={row.employee_id}><td><b>{row.employee_no}</b><span>{row.full_name}</span></td><td>{row.company_name||"-"}</td><td>{row.inactive_date?new Date(`${row.inactive_date}T00:00:00`).toLocaleDateString("id-ID"):"-"}</td><td><b>{payrollMoney(row.balance)}</b></td><td><button type="button" className="primary-action" disabled={depositRefundBusy===row.employee_id} onClick={()=>void submitDepositRefundMemo(row)}>{depositRefundBusy===row.employee_id?"Memproses":"Buat Nota Dinas"}</button></td></tr>)}
              </tbody></table></div></details>
              <details className="ledger-card"><summary className="ledger-head"><div><p className="eyebrow">MENUNGGU TRANSFER FINANCE</p><h2>Sudah diajukan, belum ditandai lunas</h2><p>Setelah Finance benar-benar mentransfer, tandai "Sudah Dibayar" supaya saldo deposit karyawan ini dinolkan pada laporan.</p></div></summary><div className="payroll-table-wrap"><table><thead><tr><th>Karyawan</th><th>Perusahaan</th><th>Saldo diajukan</th><th>Aksi</th></tr></thead><tbody>
                {depositRefundPending.length===0&&<tr><td colSpan={4}><span className="ledger-empty-note">Tidak ada pengajuan yang menunggu konfirmasi transfer.</span></td></tr>}
                {depositRefundPending.map(row=><tr key={row.employee_id}><td><b>{row.employee_no}</b><span>{row.full_name}</span></td><td>{row.company_name||"-"}</td><td><b>{payrollMoney(row.balance)}</b></td><td><button type="button" className="approve-button" disabled={depositRefundBusy===row.employee_id} onClick={()=>void confirmDepositRefundPaid(row)}>{depositRefundBusy===row.employee_id?"Memproses":"Tandai Sudah Dibayar"}</button></td></tr>)}
              </tbody></table></div></details>
            </div></details>
            <details className="ledger-view"><summary>Total per bulan per entitas</summary><div className="ledger-view-body">
              {(()=>{
                const abbr:Record<string,string>={"PT Armada Logistik Indonesia":"ALI","PT Armada Lintas Nusantara":"ALN","PT Armada Segara Nusantara":"ASN","PT Gapura Segara Borneo":"GSB","PT Gapura Segara Nusantara":"GSN","PT Gapura Segara Nauli":"GSNa"};
                const companyLabel=(name:string)=>abbr[name]||name;
                const monthLabel=(key:string)=>key?new Date(`${key}-01T00:00:00`).toLocaleDateString("id-ID",{month:"long",year:"numeric"}):"Tanpa tanggal";
                const addMonth=(key:string,delta:number)=>{const parts=key.split("-").map(Number);const d=new Date(parts[0],parts[1]-1+delta,1);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`;};
                const deposits=payrollFinancialLedgers.deposits||[];
                if(!deposits.length)return <p className="ledger-empty-note">Belum ada saldo deposit yang tercatat.</p>;
                const companies=Array.from(new Set(deposits.map(d=>d.company_name||"Tanpa entitas"))).sort();
                const rows:{company:string;month:string;amount:number}[]=[];
                deposits.forEach(d=>{
                  const company=d.company_name||"Tanpa entitas";
                  const periods=Number(d.effective_periods||0);
                  const perAmount=Number(d.amount_per_period||0);
                  if(!d.start_period||periods<=0||perAmount<=0)return;
                  let cur=d.start_period.slice(0,7);
                  for(let i=0;i<periods;i++){rows.push({company,month:cur,amount:perAmount});cur=addMonth(cur,1);}
                });
                if(!rows.length)return <p className="ledger-empty-note">Belum ada jadwal potongan deposit yang bisa dihitung per bulan.</p>;
                const years=Array.from(new Set(rows.map(r=>r.month.slice(0,4)))).sort().reverse();
                const sumFor=(month:string,company:string)=>rows.filter(r=>r.month===month&&r.company===company).reduce((s,r)=>s+r.amount,0);
                const grandTotal=rows.reduce((s,r)=>s+r.amount,0);
                return <>
                  <p className="ledger-matrix-label">Total setoran deposit per entitas · akumulasi sejak mulai potongan masing-masing karyawan</p>
                  {years.map((year,yi)=>{
                    const yearRows=rows.filter(r=>r.month.startsWith(year));
                    const monthsInYear=Array.from(new Set(yearRows.map(r=>r.month))).sort().reverse();
                    const yearTotal=yearRows.reduce((s,r)=>s+r.amount,0);
                    return <details key={year} className="ledger-year-group" open={yi===0}><summary><span>Tahun {year}</span><b>{payrollMoney(yearTotal)}</b></summary>
                      <table className="ledger-matrix-table"><thead><tr><th>Bulan</th>{companies.map(c=><th key={c} title={c}>{companyLabel(c)}</th>)}<th>Total</th></tr></thead><tbody>
                        {monthsInYear.map(m=>{const total=companies.reduce((s,c)=>s+sumFor(m,c),0);return <tr key={m}><td>{monthLabel(m)}</td>{companies.map(c=><td key={c}>{payrollMoney(sumFor(m,c))}</td>)}<td className="total">{payrollMoney(total)}</td></tr>;})}
                      </tbody><tfoot><tr><td>Total {year}</td>{companies.map(c=>{const t=yearRows.filter(r=>r.company===c).reduce((s,r)=>s+r.amount,0);return <td key={c}>{payrollMoney(t)}</td>;})}<td className="total">{payrollMoney(yearTotal)}</td></tr></tfoot></table>
                    </details>;
                  })}
                  <div className="ledger-grand-total"><span>Total keseluruhan (semua tahun)</span><b>{payrollMoney(grandTotal)}</b></div>
                  <p className="ledger-abbr-legend">{companies.map(c=>`${companyLabel(c)} = ${c}`).join("  ·  ")}</p>
                </>;
              })()}
            </div></details>
            {loanModal&&<div className="modal-backdrop" onMouseDown={()=>setLoanModal(false)}><form className="employee-modal loan-modal" onSubmit={createEmployeeLoan} onMouseDown={event=>event.stopPropagation()}><div className="modal-heading"><div><p className="eyebrow">MASTER KASBON</p><h2>Tambah Kasbon Karyawan</h2></div><button type="button" onClick={()=>setLoanModal(false)}>×</button></div><div className="form-grid"><label>Karyawan<select required value={loanDraft.employee_id} onChange={e=>setLoanDraft({...loanDraft,employee_id:e.target.value})}><option value="">Pilih karyawan</option>{employees.filter(row=>row.status==="active").map(row=><option key={row.id} value={row.id}>{row.employee_no} · {row.full_name}</option>)}</select></label><label>Pokok kasbon<input type="number" min="1" required value={loanDraft.principal_amount||""} onChange={e=>setLoanDraft({...loanDraft,principal_amount:Number(e.target.value)})}/></label><label>Skema pembayaran<select value={loanDraft.repayment_type} onChange={e=>setLoanDraft({...loanDraft,repayment_type:e.target.value})}><option value="installment">Cicilan</option><option value="single">Sekali bayar</option></select></label>{loanDraft.repayment_type==="installment"&&<><label>Jumlah cicilan<input type="number" min="1" value={loanDraft.installment_count} onChange={e=>setLoanDraft({...loanDraft,installment_count:Number(e.target.value)})}/></label><label>Nominal per bulan (0 = otomatis)<input type="number" min="0" value={loanDraft.installment_amount||""} onChange={e=>setLoanDraft({...loanDraft,installment_amount:Number(e.target.value)})}/></label></>}<label>Mulai periode<input type="date" required value={loanDraft.start_period} onChange={e=>setLoanDraft({...loanDraft,start_period:e.target.value})}/></label></div><label>Catatan / bukti transaksi<textarea required minLength={5} value={loanDraft.note} onChange={e=>setLoanDraft({...loanDraft,note:e.target.value})} placeholder="Contoh: Kasbon Rp10.000.000, dipotong 5 kali mulai Juni 2026"/></label><div className="loan-simulation"><span>Cicilan payroll</span><b>{payrollMoney(loanDraft.repayment_type==="single"?loanDraft.principal_amount:(loanDraft.installment_amount||Math.round(loanDraft.principal_amount/Math.max(loanDraft.installment_count,1))))}</b></div><div className="modal-actions"><button type="button" className="reject-button" onClick={()=>setLoanModal(false)}>Batal</button><button className="approve-button" disabled={submitting}>{submitting?"Menyimpan":"Simpan Kasbon"}</button></div></form></div>}
          {depositEditRow&&(()=>{
            const emp=employees.find(e=>e.employee_no===depositEditRow.employee_no);
            // V17.37: tanda peringatan live mengikuti isian form, bukan hanya data tersimpan --
            // supaya kelihatan begitu HCGA mengetik "Mulai periode" yang beda dari biodata.
            const joinMismatch=Boolean(emp?.join_date&&depositEditDraft.start_period&&emp.join_date!==depositEditDraft.start_period);
            return <div className="modal-backdrop" onMouseDown={()=>setDepositEditRow(null)}><div className="employee-modal deposit-edit-modal" onMouseDown={event=>event.stopPropagation()}><div className="modal-heading"><div><p className="eyebrow">REKENING DEPOSIT</p><h2>{depositEditRow.full_name}</h2><small>{depositEditRow.employee_no}</small></div><button type="button" aria-label="Tutup" onClick={()=>setDepositEditRow(null)}>×</button></div><p className="policy-note">Nominal ini yang benar-benar dipakai payroll untuk potongan deposit  bukan field “Deposit bulanan” di Kompensasi & Payroll. Jadikan status “Dikecualikan” agar potongan berhenti tanpa menghapus riwayat saldo.</p><div className="form-grid"><label>Tarif per periode<input type="number" min="0" value={depositEditDraft.amount_per_period} onChange={e=>setDepositEditDraft({...depositEditDraft,amount_per_period:Number(e.target.value)})}/></label><label>Status<select value={depositEditDraft.status} onChange={e=>setDepositEditDraft({...depositEditDraft,status:e.target.value})}><option value="active">Aktif (dipotong tiap periode)</option><option value="excluded">Dikecualikan (tidak dipotong)</option><option value="refund_due">Perlu dikembalikan</option><option value="refunded">Sudah dikembalikan</option></select></label><label>Mulai periode<input type="date" value={depositEditDraft.start_period} onChange={e=>setDepositEditDraft({...depositEditDraft,start_period:e.target.value})}/>{joinMismatch&&<small className="field-mismatch-warning">Beda dari Tanggal Masuk di biodata ({emp?.join_date?new Date(`${emp.join_date}T00:00:00`).toLocaleDateString("id-ID"):"-"})</small>}</label></div>
              <div className="deposit-recalc-panel"><div className="deposit-recalc-head"><span>Hitung Ulang Saldo Deposit</span><button type="button" className="outline-action" disabled={depositEditRecalcBusy} onClick={()=>void previewDepositEditRecalc()}>{depositEditRecalcBusy?"Menghitung...":"Hitung Ulang"}</button></div>
                {depositEditRecalc&&(!depositEditRecalc.applicable||depositEditRecalc.delta===0
                  ? <p className="deposit-recalc-note">{depositEditRecalc.reason}</p>
                  : <div className="deposit-recalc-result"><p>Berdasarkan tanggal masuk {depositEditRecalc.join_date?new Date(`${depositEditRecalc.join_date}T00:00:00`).toLocaleDateString("id-ID"):"-"}: saldo tercatat <b>{payrollMoney(depositEditRecalc.current_balance||0)}</b> &rarr; seharusnya <b>{payrollMoney(depositEditRecalc.expected_balance||0)}</b> (selisih {payrollMoney(depositEditRecalc.delta||0)}).</p>
                      {depositEditRecalc.applied?<p className="deposit-recalc-note">Penyesuaian sudah diterapkan.</p>:<button type="button" className="primary-action" disabled={depositEditRecalcBusy} onClick={()=>void applyDepositEditRecalc()}>{depositEditRecalcBusy?"Menerapkan...":"Terapkan Penyesuaian"}</button>}
                    </div>)}
              </div>
              <label>Catatan perubahan<textarea rows={3} value={depositEditDraft.note} onChange={e=>setDepositEditDraft({...depositEditDraft,note:e.target.value})} placeholder="Contoh: Dinonaktifkan sesuai instruksi HCGA 27 Agustus 2026"/></label>{depositEditMessage&&<div className="request-feedback">{depositEditMessage}</div>}<div className="modal-actions"><button type="button" className="reject-button" onClick={()=>setDepositEditRow(null)}>Batal</button><button type="button" className="approve-button" disabled={submitting} onClick={()=>void saveDepositAccount()}>{submitting?"Menyimpan":"Simpan Rekening Deposit"}</button></div></div></div>;
          })()}
          </section>
        ) : activeTab === "Payroll" && !payrollUnlocked ? (
          <section className="payroll-pin-gate">
            <form onSubmit={unlockPayroll}>
              <div className="payroll-pin-icon" aria-hidden="true">PAY</div>
              <p className="eyebrow">AKSES TERBATAS</p>
              <h1>Verifikasi PIN Payroll</h1>
              <p>Payroll, PPh 21, rekening, dan nominal penghasilan dilindungi dengan PIN kedua.</p>
              <label>PIN 6 angka<input autoFocus type="password" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={payrollPin} onChange={event=>setPayrollPin(event.target.value.replace(/\D/g,""))}/></label>
              {payrollPinMessage&&<div className="request-feedback">{payrollPinMessage}</div>}
              <button className="primary-action" disabled={payrollPin.length!==6}>Buka Payroll</button>
            </form>
          </section>
        ) : activeTab === "Payroll" ? (
          <section className={`payroll-page ${payrollDetails[0]?.status==="paid"?"is-paid":""}`}>
            <div className="work-period-context">
              <span>Periode kerja aktif</span>
              <select value={workPeriodKey} onChange={(e) => applyWorkPeriod(e.target.value)}>
                <option value="">Pilih periode</option>
                {periodChoices.map((period) => <option key={period.key} value={period.key}>{period.label}</option>)}
              </select>
              <small>Payroll mengikuti periode absensi yang dipilih.</small>
            </div>
            <div className="employee-titlebar"><div><p className="eyebrow">PAYROLL & PAJAK  PROSES TERPANDU</p><h1>Pusat Proses Payroll</h1><p>Mulai payroll baru dari satu tombol, kemudian ikuti tahap aktif secara berurutan sampai pembayaran.</p></div><div className="payroll-security-actions"><button type="button" className="outline-action" onClick={()=>{setPayrollAccessManagerModal(true);void loadPayrollReportAccessGrants();}}>Kelola Akses Lihat</button><button type="button" className="outline-action" onClick={()=>setChangePayrollPinModal(true)}>Ubah PIN Payroll</button><button type="button" className="reject-button" onClick={()=>{setPayrollUnlocked(false);setPayrollPinMessage("");}}>Kunci Akses</button></div></div>
            <section className="payroll-process-card" tabIndex={-1}>
              <div><p className="eyebrow">SATU PINTU PROSES PAYROLL</p><h2>{payrollDetails[0]?.status==="paid"?"Mulai periode payroll berikutnya":"Buat Payroll Baru"}</h2><p>{payrollDetails[0]?.status==="paid"?"Payroll terakhir sudah dibayar. Pilih periode absensi berikutnya yang telah dibuka untuk memulai proses baru.":"Pilih hanya periode absensi yang sudah dibuka. Periode berikutnya tetap terkunci sampai payroll aktif selesai dibayar."}</p></div>
              <button type="button" className="primary-action" disabled={submitting||payrollRuns.some(run=>!["paid","cancelled"].includes(run.status))} onClick={()=>void openNewPayrollWizard()}>{submitting?"Memeriksa periode":"+ Buat Payroll Baru"}</button>
              {selectedPayrollRun&&payrollDetails[0]?.workflow_step==="policy_set"&&<button type="button" className="outline-action" disabled={submitting} onClick={()=>void previewPayrollRoster()}>Berikutnya: Periksa Orang Keluar/Masuk</button>}
              {selectedPayrollRun&&payrollDetails[0]?.workflow_step==="roster_checked"&&<button type="button" className="primary-action payroll-calculate-action" disabled={submitting} onClick={()=>void calculatePayrollWorkflow()}>Hitung Ulang Payroll</button>}
              {payrollRuns.find((row)=>row.payroll_run_id===selectedPayrollRun)?.status==="draft"&&<button type="button" className="reject-button" disabled={submitting} onClick={()=>void deleteDraftPayroll()}>Hapus Draft & Buat Ulang</button>}
            </section>
            {newPayrollModal&&<div className="modal-backdrop" onMouseDown={()=>setNewPayrollModal(false)}><div className="employee-modal payroll-create-modal" onMouseDown={event=>event.stopPropagation()}><div className="modal-heading"><div><p className="eyebrow">MULAI PAYROLL TERPANDU</p><h2>Pilih periode yang dibuka</h2></div><button type="button" onClick={()=>setNewPayrollModal(false)} aria-label="Tutup">×</button></div><p>Sistem hanya mengizinkan satu payroll aktif. Periode sebelumnya wajib sudah dibayar.</p><div className="payroll-period-options">{payrollCreationOptions.map(option=><label key={`${option.start_date}-${option.end_date}`} className={option.available?"available":"locked"}><input type="radio" name="payroll-period" disabled={!option.available} checked={selectedPayrollPeriod===option.start_date} onChange={()=>setSelectedPayrollPeriod(option.start_date)}/><span><b>{option.label}</b><small>{option.available?"Siap dibuat":`Terkunci  ${option.reason}`}</small></span></label>)}</div>{payrollCreationOptions.length===0&&<div className="empty-state">Belum ada periode absensi terbuka yang dapat diproses.</div>}<div className="modal-actions"><button type="button" className="reject-button" onClick={()=>setNewPayrollModal(false)}>Batal</button><button type="button" className="approve-button" disabled={submitting||!selectedPayrollPeriod} onClick={()=>void createNewGuidedPayroll()}>{submitting?"Membuat":"Buat & Mulai Tahap 1"}</button></div></div></div>}
            {changePayrollPinModal&&<div className="modal-backdrop" onMouseDown={()=>setChangePayrollPinModal(false)}><form className="employee-modal payroll-pin-change" onSubmit={changePayrollPin} onMouseDown={event=>event.stopPropagation()}><div className="modal-heading"><div><p className="eyebrow">KEAMANAN PAYROLL</p><h2>Ubah PIN Payroll</h2></div><button type="button" onClick={()=>setChangePayrollPinModal(false)} aria-label="Tutup">×</button></div><p>Menu ini sengaja berada di dalam Payroll, bukan Pengaturan umum.</p><label>PIN lama<input type="password" inputMode="numeric" maxLength={6} value={payrollPinChange.current} onChange={event=>setPayrollPinChange({...payrollPinChange,current:event.target.value.replace(/\D/g,"")})}/></label><label>PIN baru 6 angka<input type="password" inputMode="numeric" maxLength={6} value={payrollPinChange.next} onChange={event=>setPayrollPinChange({...payrollPinChange,next:event.target.value.replace(/\D/g,"")})}/></label><label>Ulangi PIN baru<input type="password" inputMode="numeric" maxLength={6} value={payrollPinChange.confirm} onChange={event=>setPayrollPinChange({...payrollPinChange,confirm:event.target.value.replace(/\D/g,"")})}/></label>{payrollPinMessage&&<div className="request-feedback">{payrollPinMessage}</div>}<div className="modal-actions"><button type="button" className="reject-button" onClick={()=>setChangePayrollPinModal(false)}>Batal</button><button className="approve-button">Simpan PIN Baru</button></div></form></div>}
            {payrollAccessManagerModal&&<div className="modal-backdrop" onMouseDown={()=>setPayrollAccessManagerModal(false)}><div className="employee-modal payroll-access-manager" onMouseDown={event=>event.stopPropagation()}><div className="modal-heading"><div><p className="eyebrow">KEAMANAN PAYROLL</p><h2>Kelola Akses Lihat Laporan</h2></div><button type="button" onClick={()=>setPayrollAccessManagerModal(false)} aria-label="Tutup">×</button></div><p>Karyawan yang ditandai di sini hanya bisa <b>melihat</b> laporan terpilih (tab &quot;Laporan Payroll&quot; di akunnya) dan tidak dapat memproses, mengubah, atau menyetujui payroll.</p><div className="payroll-access-grant-list">{payrollReportAccessGrants.length===0&&<div className="empty-state">Belum ada akses yang diberikan.</div>}{payrollReportAccessGrants.map(g=><div key={g.id} className="payroll-access-grant-row"><span><b>{g.employee_name}</b><small>{g.employee_no}</small></span><em>{g.view_type==="PPH21"?"Rekap PPh 21":"Breakdown per Entitas"}</em><button type="button" className="reject-button" disabled={payrollAccessBusy} onClick={()=>void revokePayrollReportAccess(g.employee_id,g.view_type)}>Cabut</button></div>)}</div><div className="form-grid payroll-access-grant-form"><label>Karyawan<select value={payrollAccessDraft.employee_id} onChange={e=>setPayrollAccessDraft({...payrollAccessDraft,employee_id:e.target.value})}><option value="">— Pilih karyawan —</option>{employees.filter(e=>e.status==="active").map(e=><option key={e.id} value={e.id}>{e.employee_no} · {e.full_name}</option>)}</select></label><label>Jenis laporan<select value={payrollAccessDraft.view_type} onChange={e=>setPayrollAccessDraft({...payrollAccessDraft,view_type:e.target.value})}><option value="PPH21">Rekap PPh 21 (nilai gaji &amp; pajak terlihat)</option><option value="ENTITY_BREAKDOWN">Breakdown per Entitas (hanya total, kasbon termasuk)</option></select></label></div><div className="modal-actions"><button type="button" className="reject-button" onClick={()=>setPayrollAccessManagerModal(false)}>Tutup</button><button type="button" className="approve-button" disabled={payrollAccessBusy||!payrollAccessDraft.employee_id} onClick={()=>void grantPayrollReportAccess()}>{payrollAccessBusy?"Menyimpan":"Beri Akses"}</button></div></div></div>}
            {payrollMessage && <div className="request-feedback">{payrollMessage}</div>}
            {payrollDetails.length>0&&<div className="payroll-workflow-strip">{["Salin periode sebelumnya","Tetapkan PPh & potongan","Periksa orang keluar/masuk","Hitung ulang payroll","Periksa setiap karyawan","Validasi payroll","Kunci payroll","Bayar / transfer"].map((label,index)=>{const rank=payrollWorkflowRank(payrollDetails[0]);const step=index+1;return <span key={label} className={step<rank?"done":step===rank?"active":"pending"}><i>{step<rank?"S":step}</i><b>{label}</b><small>{step<rank?"Selesai":step===rank?"Tahap aktif":"Menunggu tahap sebelumnya"}</small></span>})}</div>}
            {payrollDetails.length>0&&["draft","revision"].includes(payrollDetails[0]?.status)&&<nav className="payroll-revision-navigation" aria-label="Navigasi koreksi payroll"><div><b>{payrollDetails[0]?.status==="revision"?"Mode Koreksi Aktif":"Ada yang salah?"}</b><small>Anda dapat kembali ke tahap sebelumnya kapan saja untuk membetulkan, tanpa kehilangan histori versi terkunci.</small></div><div>{payrollDetails[0].workflow_step==="reviewing"&&<button type="button" className="outline-action" onClick={()=>void movePayrollRevisionStep("roster_checked")}>  Kembali ke Hitung Ulang</button>}{payrollDetails[0].workflow_step==="roster_checked"&&<><button type="button" className="outline-action" onClick={()=>void movePayrollRevisionStep("policy_set")}>  Kembali ke Roster</button><button type="button" className="primary-action" onClick={()=>void calculatePayrollWorkflow()}>Hitung & Lanjutkan  </button></>}{payrollDetails[0].workflow_step==="policy_set"&&<><button type="button" className="outline-action" onClick={()=>void movePayrollRevisionStep("copied")}>  Kembali ke PPh</button><button type="button" className="primary-action" onClick={()=>void previewPayrollRoster()}>Periksa Roster  </button></>}{payrollDetails[0].workflow_step==="copied"&&<span className="revision-hint">Tetapkan kembali PPh dan denda pada tabel tahap 2.</span>}</div></nav>}
            {payrollRosterPreview.length>0&&<section className="payroll-roster-review"><div className="section-heading"><div><p className="eyebrow">VALIDASI ROSTER</p><h2>Periksa karyawan periode ini</h2><p>Karyawan yang memenuhi periode otomatis tercentang. Karyawan nonaktif sebelum periode otomatis tidak tercentang dan tidak akan masuk tabel potongan.</p><div className="bulk-check-actions"><button type="button" className="outline-action" onClick={()=>setAllRosterSelection(true)}>Pilih Semua yang Layak</button><button type="button" className="outline-action" onClick={()=>setAllRosterSelection(false)}>Batalkan Semua</button></div></div><button type="button" className="primary-action" disabled={submitting} onClick={()=>void applyPayrollRoster()}>{submitting?"Memproses":"Terapkan Roster"}</button></div><div className="payroll-roster-table"><table><thead><tr><th>Masuk payroll</th><th>Karyawan</th><th>Tanggal masuk</th><th>Tanggal nonaktif</th><th>Status pemeriksaan</th></tr></thead><tbody>{payrollRosterPreview.map(row=><tr key={row.employee_id} className={`roster-${row.recommendation}`}><td><input type="checkbox" checked={Boolean(payrollRosterSelection[row.employee_id])} onChange={event=>setPayrollRosterSelection(current=>({...current,[row.employee_id]:event.target.checked}))}/></td><td><b>{row.employee_no}  {row.full_name}</b><small>{row.company}</small></td><td>{row.join_date?new Date(`${row.join_date}T00:00:00`).toLocaleDateString("id-ID"):""}</td><td>{row.inactive_date?new Date(`${row.inactive_date}T00:00:00`).toLocaleDateString("id-ID"):""}</td><td><em>{row.recommendation==="add"?"KARYAWAN BARU":row.recommendation==="remove"?"KELUARKAN":"SESUAI"}</em><small>{row.reason}</small></td></tr>)}</tbody></table></div></section>}
            {payrollRuns.length>0&&<section className="payroll-archive-picker"><label>Arsip & periode payroll<select value={selectedPayrollRun} onChange={event=>{const runId=event.target.value;setSelectedPayrollRun(runId);setPayrollRosterPreview([]);void loadPayrollDetails(runId);}}>{payrollRuns.map(run=><option key={run.payroll_run_id} value={run.payroll_run_id}>{formatPeriodLabel(run.period_start, run.period_end)}  {run.status.toUpperCase()}</option>)}</select></label><small>Payroll yang sudah dikunci atau dibayar dibuka dalam mode baca. Gunakan Buka Revisi hanya jika nilainya perlu dikoreksi.</small></section>}
            <div className="payroll-run-list">
              {payrollRuns.slice(0,4).map((run) => <article key={run.payroll_run_id} className={selectedPayrollRun===run.payroll_run_id?"selected":""} onClick={()=>{setSelectedPayrollRun(run.payroll_run_id);void loadPayrollDetails(run.payroll_run_id);}}><div><span>Periode</span><b>{formatPeriodLabel(run.period_start, run.period_end)}</b><em className={`request-status ${run.status}`}>{run.status}</em></div><div><span>Karyawan</span><b>{run.employee_count}</b></div><div><span>Bruto</span><b>{new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(run.gross_income)}</b></div><div><span>PPh 21</span><b>{new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(run.pph21_total)}</b></div><div><span>Netto</span><b>{new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(run.net_pay_total)}</b></div></article>)}
            </div>
            {payrollDetails.length>0&&<section className="payroll-preview"><div className="payroll-preview-head"><div><p className="eyebrow">PRATINJAU PAYROLL  V{payrollRuns.find((r)=>r.payroll_run_id===selectedPayrollRun)?.version_no||1}</p><h2>Rincian per karyawan</h2><p>{payrollDetails.length} karyawan  {payrollDetails.filter((r)=>payrollEmployeeMarker(r)==="KB").length} KB  {payrollDetails.filter((r)=>payrollEmployeeMarker(r)==="KR").length} KR  {payrollDetails.filter(r=>r.reviewed).length} sudah diperiksa  {payrollDetails.filter(r=>!r.reviewed).length} belum diperiksa</p>{payrollDetails[0].status==="revision"&&<small>Perlu revisi: {payrollRuns.find((r)=>r.payroll_run_id===selectedPayrollRun)?.revision_reason}</small>}</div><div className="payroll-status-actions">{["draft","revision"].includes(payrollDetails[0].status)&&payrollDetails[0].workflow_step==="reviewing"&&<><button type="button" className="outline-action" disabled={submitting} onClick={()=>void setAllPayrollReviews(true)}>Tandai Semua Diperiksa</button><button type="button" className="outline-action" disabled={submitting} onClick={()=>void setAllPayrollReviews(false)}>Batalkan Semua</button><button className="primary-action" disabled={submitting||payrollDetails.some(row=>Number(row.monthly_gross||0)<=0)} onClick={()=>void validateReviewedPayroll()}>Validasi Payroll</button></>}{payrollDetails[0].status==="calculated"&&<><button type="button" className="outline-action" disabled={submitting} onClick={()=>void unvalidatePayroll()}>← Batalkan Validasi</button><button className="primary-action" disabled={submitting} onClick={()=>void advancePayroll(selectedPayrollRun,"approved")}>Kunci Payroll</button></>}{payrollDetails[0].status==="approved"&&<><button className="reject-button" disabled={submitting} onClick={()=>setReopenPayrollModal(true)}>Buka Revisi</button><button className="primary-action" disabled={submitting} onClick={()=>void advancePayroll(selectedPayrollRun,"paid")}>Bayar / Tandai Ditransfer</button></>}{payrollDetails[0].status==="paid"&&<button className="reject-button payroll-unlock-paid" disabled={submitting} onClick={()=>setReopenPayrollModal(true)}>Buka Kunci (Sudah Dibayar)</button>}</div></div>{payrollDetails.some(row=>Number(row.monthly_gross||0)<=0)&&<div className="request-feedback payroll-blocker"><b>Validasi terkunci.</b> Master kompensasi masih Rp 0: {payrollDetails.filter(row=>Number(row.monthly_gross||0)<=0).map(row=>row.full_name).join(", ")}.</div>}<div className="payroll-table-wrap"><table><thead><tr><th>Periksa</th><th>Karyawan</th><th>Penanda</th><th>Hari dibayar</th><th>Gaji Pokok</th><th>Tunjangan</th><th>Rapel</th><th>Bruto Aktual</th><th>Kasbon</th><th>Absensi</th><th>PPh 21</th><th>BPJS</th><th>Deposit</th><th>Total Potongan</th><th>Netto</th><th>Aksi</th></tr></thead><tbody>{payrollDetails.map((row)=>{const marker=payrollEmployeeMarker(row);const zero=Number(row.monthly_gross||0)<=0;return <tr key={row.id} className={`${marker?`payroll-${marker.toLowerCase()}`:""} ${zero?"payroll-zero-comp":""}`}><td><input type="checkbox" aria-label={`Periksa ${row.full_name}`} disabled={row.workflow_step!=="reviewing"||zero} checked={Boolean(row.reviewed)} onChange={event=>void togglePayrollReview(row,event.target.checked)}/></td><td><b>{row.employee_no}</b><span className="payroll-employee-name">  {row.full_name}</span><small>{zero?"KOMPENSASI BELUM DIISI":row.company}</small></td><td>{marker?<><em className={`attendance-pill ${marker.toLowerCase()}`} title={marker==="KB"?`Karyawan baru  masuk ${row.join_date}`:`Karyawan resign  hari kerja terakhir ${row.inactive_date}`}>{marker}</em><small className="payroll-marker-date">{marker==="KB"&&row.join_date?`Masuk ${new Date(`${row.join_date}T00:00:00`).toLocaleDateString("id-ID")}`:marker==="KR"&&row.inactive_date?`Aktif s.d. ${new Date(`${row.inactive_date}T00:00:00`).toLocaleDateString("id-ID")}`:""}</small></>:""}</td><td><b>{row.payable_days} / {row.standard_work_days||26} hari</b><small>{marker==="KR"&&row.inactive_date?`Aktif s.d. ${new Date(`${row.inactive_date}T00:00:00`).toLocaleDateString("id-ID")}`:row.proration_basis||"Periode penuh"}</small></td><td>{payrollMoney(row.base_salary)}</td><td>{payrollMoney(row.attendance_allowance+row.fixed_allowance+row.meal_allowance)}</td><td>{row.arrears_amount>0?<b>{payrollMoney(row.arrears_amount)}</b>:""}</td><td>{payrollMoney(row.gross_income)}</td><td>{payrollMoney(row.cash_advance)}</td><td>{payrollMoney(row.attendance_deduction)}</td><td>{payrollMoney(row.pph21_amount)}</td><td>{payrollMoney(row.bpjs_health_amount+row.bpjs_employment_amount)}</td><td>{payrollMoney(row.deposit_amount)}</td><td>{payrollMoney(row.total_deduction)}</td><td><b>{payrollMoney(row.net_pay)}</b></td><td><button type="button" className="outline-action" disabled={!["draft","revision"].includes(row.status)} onClick={()=>openPayrollAdjustment(row)}>Rapel / Tambahan</button></td></tr>})}</tbody><tfoot><tr><td colSpan={2}>TOTAL</td><td colSpan={4}></td><td>{payrollMoney(payrollDetails.reduce((s,r)=>s+r.arrears_amount,0))}</td><td>{payrollMoney(payrollDetails.reduce((s,r)=>s+r.gross_income,0))}</td><td colSpan={2}></td><td>{payrollMoney(payrollDetails.reduce((s,r)=>s+r.pph21_amount,0))}</td><td colSpan={2}></td><td>{payrollMoney(payrollDetails.reduce((s,r)=>s+r.total_deduction,0))}</td><td>{payrollMoney(payrollDetails.reduce((s,r)=>s+r.net_pay,0))}</td><td></td></tr></tfoot></table></div></section>}
            {payrollDetails.length>0&&(payrollWorkflowRank(payrollDetails[0])>=7||["validated","locked","calculated","approved","paid"].includes(payrollDetails[0].status))&&<section className="payroll-report-launcher"><div><p className="eyebrow">LAPORAN PIMPINAN  MODE BACA</p><h2>Payroll tervalidasi tetap dapat ditinjau</h2><p>Proforma, rekap PPh 21, serta rincian setiap karyawan tersedia tanpa membuka kunci nilai payroll.</p></div><div>{payrollDetails[0].status==="paid"&&<button type="button" className="reject-button payroll-unlock-paid" disabled={submitting} onClick={()=>setReopenPayrollModal(true)}>Buka Kunci (Sudah Dibayar)</button>}<select aria-label="Pilih rincian karyawan" defaultValue="" onChange={event=>{const row=payrollDetails.find(item=>item.id===event.target.value);if(row)setPayrollSalaryDetailRow(row);event.currentTarget.value="";}}><option value="" disabled>Detail gaji per karyawan</option>{payrollDetails.map(row=><option key={row.id} value={row.id}>{row.employee_no}  {row.full_name}</option>)}</select>{payrollDetails[0].status==="paid"?<button type="button" className="primary-action payroll-lpj-launch" disabled={payrollAccountabilityBusy} onClick={()=>void openPayrollAccountability(payrollRuns.find(r=>r.payroll_run_id===selectedPayrollRun)!)}>{payrollAccountabilityBusy?"Memuat…":"Laporan Pertanggungjawaban"}</button>:<button type="button" className="outline-action" onClick={()=>void openPayrollManagementReport("transfer")}>Proforma Siap Transfer</button>}<button type="button" className="outline-action" onClick={()=>{setPayrollMemoDate(payrollDetails[0].period_end);setPayrollMemoMessage("");setPayrollMemoModal(true);}}>Buat Nota Dinas</button><button type="button" className="primary-action" onClick={()=>void openPayrollManagementReport("pph")}>Rekap PPh 21</button><button type="button" className="outline-action" onClick={()=>void openEntityBreakdown(selectedPayrollRun)}>Breakdown per Entitas</button></div></section>}
            {payrollMemoModal&&<div className="modal-backdrop" onMouseDown={()=>setPayrollMemoModal(false)}><div className="employee-modal payroll-memo-modal" onMouseDown={event=>event.stopPropagation()}><div className="modal-heading"><div><p className="eyebrow">NOTA DINAS</p><h2>Pengajuan Pembayaran Upah</h2></div><button type="button" onClick={()=>setPayrollMemoModal(false)} aria-label="Tutup">×</button></div><p className="policy-note">Nota dinas dibuat satu halaman per entitas (perusahaan) yang punya karyawan pada payroll run ini, memakai jumlah karyawan &amp; total bruto milik entitas tsb masing-masing.</p><label>Tanggal pembayaran diusulkan<input type="date" value={payrollMemoDate} onChange={e=>setPayrollMemoDate(e.target.value)}/></label>{payrollMemoMessage&&<div className="request-feedback">{payrollMemoMessage}</div>}<div className="modal-actions"><button type="button" className="reject-button" onClick={()=>setPayrollMemoModal(false)}>Batal</button><button type="button" className="approve-button" disabled={payrollMemoBusy||!payrollMemoDate} onClick={()=>void generatePayrollMemo()}>{payrollMemoBusy?"Membuat":"Buat & Unduh Nota Dinas"}</button></div></div></div>}
            {payrollSalaryDetailRow&&<div className="modal-backdrop" onMouseDown={()=>setPayrollSalaryDetailRow(null)}><div className="employee-modal payroll-salary-detail" onMouseDown={event=>event.stopPropagation()}><div className="modal-heading"><div><p className="eyebrow">RINCIAN GAJI  MODE BACA</p><h2>{payrollSalaryDetailRow.full_name}</h2><small>{payrollSalaryDetailRow.employee_no}  {payrollSalaryDetailRow.company}  {payrollSalaryDetailRow.position}</small></div><button type="button" onClick={()=>setPayrollSalaryDetailRow(null)} aria-label="Tutup">×</button></div><div className="salary-detail-summary"><div><span>Hari dibayar</span><b>{payrollSalaryDetailRow.payable_days} / {payrollSalaryDetailRow.standard_work_days||26}</b></div><div><span>Bruto aktual</span><b>{payrollMoney(payrollSalaryDetailRow.gross_income)}</b></div><div className="primary"><span>Netto diterima</span><b>{payrollMoney(payrollSalaryDetailRow.net_pay)}</b></div></div><div className="salary-detail-columns"><section><h3>Penghasilan</h3><p><span>Gaji pokok</span><b>{payrollMoney(payrollSalaryDetailRow.base_salary)}</b></p><p><span>Tunjangan kehadiran</span><b>{payrollMoney(payrollSalaryDetailRow.attendance_allowance)}</b></p><p><span>Tunjangan tetap</span><b>{payrollMoney(payrollSalaryDetailRow.fixed_allowance)}</b></p><p><span>Uang makan</span><b>{payrollMoney(payrollSalaryDetailRow.meal_allowance)}</b></p><p><span>Rapel/tambahan</span><b>{payrollMoney(payrollSalaryDetailRow.arrears_amount)}</b></p></section><section><h3>Potongan</h3><p><span>Kasbon</span><b>{payrollMoney(payrollSalaryDetailRow.cash_advance)}</b></p><p><span>Absensi</span><b>{payrollMoney(payrollSalaryDetailRow.attendance_deduction)}</b></p><p><span>PPh 21</span><b>{payrollMoney(payrollSalaryDetailRow.pph21_amount)}</b></p><p><span>BPJS</span><b>{payrollMoney(payrollSalaryDetailRow.bpjs_health_amount+payrollSalaryDetailRow.bpjs_employment_amount)}</b></p><p><span>Deposit</span><b>{payrollMoney(payrollSalaryDetailRow.deposit_amount)}</b></p><p className="total"><span>Total potongan</span><b>{payrollMoney(payrollSalaryDetailRow.total_deduction)}</b></p></section></div><p className="policy-note">{payrollSalaryDetailRow.calculation_note||payrollSalaryDetailRow.proration_basis||"Perhitungan payroll periode penuh."}</p><div className="modal-actions"><button type="button" className="outline-action" onClick={()=>printIsolatedDocument(".payroll-salary-detail","Rincian Gaji","portrait")}>Cetak Rincian</button><button type="button" className="primary-action" onClick={()=>setPayrollSalaryDetailRow(null)}>Selesai</button></div></div></div>}
            {payrollReportMode&&payrollDetails.length>0&&<div className="payroll-report-backdrop" onMouseDown={()=>setPayrollReportMode(null)}><div className="payroll-report-shell" onMouseDown={event=>event.stopPropagation()}><div className="payroll-report-controls"><button type="button" className="reject-button" onClick={()=>setPayrollReportMode(null)}>Tutup</button><button type="button" className="primary-action" onClick={()=>void printPayrollManagementReport()}>Cetak / Simpan PDF</button></div><article className="payroll-management-report"><header><div><b>ARMADA GROUP</b><small>ARMADA SINGLE SYSTEM</small></div><div><h1>{payrollReportMode==="transfer"?"PROFORMA SIAP TRANSFER PAYROLL":"REKAPITULASI PPh 21"}</h1><p>Periode {formatPeriodLabel(payrollDetails[0].period_start, payrollDetails[0].period_end)}</p></div><em>{payrollDetails[0].status.toUpperCase()}</em></header><section className="payroll-report-summary"><div><span>Karyawan</span><b>{payrollDetails.length}</b></div><div><span>Bruto</span><b>{payrollMoney(payrollDetails.reduce((s,r)=>s+r.gross_income,0))}</b></div><div><span>PPh 21</span><b>{payrollMoney(payrollDetails.reduce((s,r)=>s+r.pph21_amount,0))}</b></div>{payrollReportMode==="transfer"&&<><div><span>Kasbon periode ini</span><b>{payrollMoney(payrollDetails.reduce((s,r)=>s+r.cash_advance,0))}</b></div><div><span>Deposit periode ini</span><b>{payrollMoney(payrollDetails.reduce((s,r)=>s+r.deposit_amount,0))}</b></div><div className="primary"><span>Siap ditransfer</span><b>{payrollMoney(payrollDetails.reduce((s,r)=>s+r.net_pay,0))}</b></div></>}</section>{payrollReportMode==="transfer"?<table className="payroll-transfer-table"><thead><tr><th>No</th><th>NIK / Nama</th><th>Bank / Rekening</th><th>Bruto</th><th>Kasbon</th><th>BPJS</th><th>Deposit</th><th>PPh 21</th><th>Total potongan</th><th>Netto transfer</th></tr></thead><tbody>{payrollDetails.map((row,index)=><tr key={row.id}><td>{index+1}</td><td><b>{row.employee_no}</b><br/>{row.full_name}</td><td>{row.bank_name||""}<br/>{row.bank_account_no||""}</td><td>{payrollMoney(row.gross_income)}</td><td>{payrollMoney(row.cash_advance)}</td><td>{payrollMoney(row.bpjs_health_amount+row.bpjs_employment_amount)}</td><td>{payrollMoney(row.deposit_amount)}</td><td>{payrollMoney(row.pph21_amount)}</td><td>{payrollMoney(row.total_deduction)}</td><td><b>{payrollMoney(row.net_pay)}</b></td></tr>)}</tbody><tfoot><tr><td colSpan={3}>TOTAL</td><td>{payrollMoney(payrollDetails.reduce((s,r)=>s+r.gross_income,0))}</td><td>{payrollMoney(payrollDetails.reduce((s,r)=>s+r.cash_advance,0))}</td><td>{payrollMoney(payrollDetails.reduce((s,r)=>s+r.bpjs_health_amount+r.bpjs_employment_amount,0))}</td><td>{payrollMoney(payrollDetails.reduce((s,r)=>s+r.deposit_amount,0))}</td><td>{payrollMoney(payrollDetails.reduce((s,r)=>s+r.pph21_amount,0))}</td><td>{payrollMoney(payrollDetails.reduce((s,r)=>s+r.total_deduction,0))}</td><td>{payrollMoney(payrollDetails.reduce((s,r)=>s+r.net_pay,0))}</td></tr></tfoot></table>:<table><thead><tr><th>No</th><th>No. Absen</th><th>No. KTP</th><th>Nama karyawan</th><th>Perusahaan</th><th>PTKP</th><th>Penghasilan bruto</th><th>PPh 21</th></tr></thead><tbody>{(()=>{const groups:Record<string,PayrollDetailRow[]>={};payrollDetails.forEach(row=>{const key=row.company||"-";(groups[key]=groups[key]||[]).push(row);});let rowNo=0;return Object.keys(groups).sort().flatMap(company=>{const rows=groups[company];const subGross=rows.reduce((s,r)=>s+r.gross_income,0);const subPph=rows.reduce((s,r)=>s+r.pph21_amount,0);const dataRows=rows.map(row=>{rowNo++;return <tr key={row.id}><td>{rowNo}</td><td>{row.employee_no}</td><td>{row.id_number||"-"}</td><td>{row.full_name}</td><td>{row.company}</td><td>{row.ptkp_code||""}</td><td>{payrollMoney(row.gross_income)}</td><td><b>{payrollMoney(row.pph21_amount)}</b></td></tr>;});return [...dataRows,<tr key={`${company}-subtotal`} className="payroll-entity-subtotal"><td colSpan={6}>Subtotal {company}  {rows.length} karyawan</td><td>{payrollMoney(subGross)}</td><td><b>{payrollMoney(subPph)}</b></td></tr>];});})()}</tbody><tfoot><tr><td colSpan={6}>TOTAL</td><td>{payrollMoney(payrollDetails.reduce((s,r)=>s+r.gross_income,0))}</td><td>{payrollMoney(payrollDetails.reduce((s,r)=>s+r.pph21_amount,0))}</td></tr></tfoot></table>}{payrollReportMode==="transfer"&&payrollDetails.some(row=>Number(row.net_pay||0)===0)&&<section className="payroll-report-zero-notes no-print"><h3>Keterangan Karyawan Netto Rp0</h3><p>Isi alasan setiap karyawan dengan netto transfer Rp0 pada periode ini. Catatan yang tersimpan akan ikut tercetak pada proforma di bawah tabel (kotak isian &amp; tombol di sini sendiri tidak ikut tercetak).</p><div className="payroll-zero-note-list">{payrollDetails.filter(row=>Number(row.net_pay||0)===0).map(row=><div key={row.id} className="payroll-zero-note-row"><div className="payroll-zero-note-name"><b>{row.employee_no}</b><span>{row.full_name}</span></div><textarea className="payroll-zero-note-input" placeholder="Alasan netto Rp0..." value={zeroPayNoteValue(row)} onChange={event=>setZeroPayNoteDrafts(current=>({...current,[row.id]:event.target.value}))}/><div className="payroll-zero-note-actions"><button type="button" className="outline-action" disabled={zeroPayNoteBusy===row.id} onClick={()=>void saveZeroPayNote(row,zeroPayNoteValue(row))}>{zeroPayNoteBusy===row.id?"Menyimpan":"Simpan"}</button><button type="button" className="reject-button" disabled={zeroPayNoteBusy===row.id||!zeroPayNoteValue(row)} onClick={()=>void saveZeroPayNote(row,"")}>Hapus</button></div>{zeroPayNoteMessage[row.id]&&<small className="payroll-zero-note-message">{zeroPayNoteMessage[row.id]}</small>}</div>)}</div></section>}{payrollReportMode==="transfer"&&payrollDetails.some(row=>Number(row.net_pay||0)===0)&&<section className="payroll-zero-notes-print"><h3>Keterangan Karyawan Netto Rp0</h3><ul>{payrollDetails.filter(row=>Number(row.net_pay||0)===0).map(row=><li key={row.id}><b>{row.employee_no}  {row.full_name}</b>: {row.payment_note?.trim()||"Belum ada keterangan."}</li>)}</ul></section>}<p className="payroll-report-note">{payrollDetails[0].status==="paid"?"Laporan final payroll yang telah ditandai dibayar.":"PROFORMA  untuk pemeriksaan dan persetujuan pimpinan; belum merupakan bukti transfer."} Kasbon adalah angsuran periode berjalan. Deposit adalah tambahan saldo titipan periode berjalan, bukan pendapatan perusahaan.</p><footer><div>Disiapkan HCGA<br/><span>________________________</span></div><div>Diperiksa Finance<br/><span>________________________</span></div><div>Disetujui Pimpinan<br/><span>________________________</span></div></footer></article></div></div>}
            {payrollAccountabilityOpen && payrollAccountabilityReport && (directorAccountabilityRun || payrollDetails.length>0) && accountabilityMeta && (
              <div className="payroll-report-backdrop" onMouseDown={closePayrollAccountability}>
                <div className="payroll-report-shell" onMouseDown={event=>event.stopPropagation()}>
                  <div className="payroll-report-controls">
                    <button type="button" className="reject-button" onClick={closePayrollAccountability}>Tutup</button>
                    {!directorAccountabilityRun && <button type="button" className="outline-action" disabled={payrollAccountabilityBusy} onClick={()=>void savePayrollAccountabilityFields()}>Simpan</button>}
                    <button type="button" className="primary-action" onClick={printPayrollAccountabilityReport}>Cetak / Simpan PDF</button>
                  </div>
                  {payrollAccountabilityMessage && <div className="request-feedback">{payrollAccountabilityMessage}</div>}
                  {payrollAccountabilitySupersededCount>0 && <div className="request-feedback payroll-accountability-superseded-note no-print">{payrollAccountabilitySupersededCount} laporan pertanggungjawaban sebelumnya untuk periode ini telah ditandai <b>Digantikan</b> karena payroll pernah dibuka ulang untuk revisi setelah dibayar. Laporan yang tampil di bawah ini adalah versi terbaru yang berlaku.</div>}
                  <article className="payroll-accountability-report payroll-management-report">
                    <header>
                      <div><b>ARMADA GROUP</b><small>ARMADA SINGLE SYSTEM</small></div>
                      <div><h1>LAPORAN PERTANGGUNGJAWABAN PEMBAYARAN GAJI</h1><p>Periode {formatPeriodLabel(accountabilityMeta.period_start, accountabilityMeta.period_end)}</p></div>
                      <em>{accountabilityMeta.status.toUpperCase()}</em>
                    </header>
                    <section className="payroll-report-summary">
                      <div><span>Karyawan</span><b>{accountabilitySummary.employee_count}</b></div>
                      <div><span>Bruto</span><b>{payrollMoney(accountabilitySummary.gross_total)}</b></div>
                      <div><span>PPh 21</span><b>{payrollMoney(accountabilitySummary.pph21_total)}</b></div>
                      {!directorAccountabilityRun && <>
                        <div><span>Kasbon periode ini</span><b>{payrollMoney(payrollDetails.reduce((s,r)=>s+r.cash_advance,0))}</b></div>
                        <div><span>Deposit periode ini</span><b>{payrollMoney(payrollDetails.reduce((s,r)=>s+r.deposit_amount,0))}</b></div>
                      </>}
                      <div className="primary"><span>Total Netto Ditransfer</span><b>{payrollMoney(accountabilitySummary.net_total)}</b></div>
                    </section>
                    <section className="payroll-accountability-section">
                      <h2>Daftar Karyawan Penerima Gaji</h2>
                      <p className="payroll-accountability-note">Daftar rincian karyawan sesuai payroll yang telah diproses dan dibayarkan pada periode ini{directorAccountabilityRun?" (nomor rekening & PPh 21 per karyawan disembunyikan sesuai batas akses Direktur)":""}.</p>
                      {directorAccountabilityRun ? (
                        <table className="payroll-management-report-table"><thead><tr><th>No</th><th>NIK</th><th>Nama Karyawan</th><th>Perusahaan</th><th>Netto Transfer</th></tr></thead><tbody>
                          {(()=>{
                            const groups:Record<string,AccountabilityRow[]>={};
                            accountabilityRows.forEach(row=>{const key=row.company||"-";(groups[key]=groups[key]||[]).push(row);});
                            let rowNo=0;
                            return Object.keys(groups).sort().flatMap(company=>{
                              const rows=groups[company];
                              const subNetto=rows.reduce((s,r)=>s+r.net_pay,0);
                              const dataRows=rows.map(row=>{rowNo++;return <tr key={row.employee_no}><td>{rowNo}</td><td>{row.employee_no}</td><td>{row.full_name}</td><td>{row.company}</td><td>{payrollMoney(row.net_pay)}</td></tr>;});
                              return [...dataRows,<tr key={`${company}-subtotal`} className="payroll-entity-subtotal"><td colSpan={4}>Subtotal {company} · {rows.length} karyawan</td><td><b>{payrollMoney(subNetto)}</b></td></tr>];
                            });
                          })()}
                        </tbody><tfoot><tr><td colSpan={4}>TOTAL · {accountabilityRows.length} karyawan</td><td><b>{payrollMoney(accountabilityRows.reduce((s,r)=>s+r.net_pay,0))}</b></td></tr></tfoot></table>
                      ) : (
                        <table className="payroll-transfer-table"><thead><tr><th>No</th><th>NIK / Nama</th><th>Bank / Rekening</th><th>Bruto</th><th>Kasbon</th><th>BPJS</th><th>Deposit</th><th>PPh 21</th><th>Total potongan</th><th>Netto transfer</th></tr></thead><tbody>
                          {payrollDetails.map((row,index)=><tr key={row.id}><td>{index+1}</td><td><b>{row.employee_no}</b><br/>{row.full_name}</td><td>{row.bank_name||""}<br/>{row.bank_account_no||""}</td><td>{payrollMoney(row.gross_income)}</td><td>{payrollMoney(row.cash_advance)}</td><td>{payrollMoney(row.bpjs_health_amount+row.bpjs_employment_amount)}</td><td>{payrollMoney(row.deposit_amount)}</td><td>{payrollMoney(row.pph21_amount)}</td><td>{payrollMoney(row.total_deduction)}</td><td><b>{payrollMoney(row.net_pay)}</b></td></tr>)}
                        </tbody><tfoot><tr><td colSpan={3}>TOTAL</td><td>{payrollMoney(payrollDetails.reduce((s,r)=>s+r.gross_income,0))}</td><td>{payrollMoney(payrollDetails.reduce((s,r)=>s+r.cash_advance,0))}</td><td>{payrollMoney(payrollDetails.reduce((s,r)=>s+r.bpjs_health_amount+r.bpjs_employment_amount,0))}</td><td>{payrollMoney(payrollDetails.reduce((s,r)=>s+r.deposit_amount,0))}</td><td>{payrollMoney(payrollDetails.reduce((s,r)=>s+r.pph21_amount,0))}</td><td>{payrollMoney(payrollDetails.reduce((s,r)=>s+r.total_deduction,0))}</td><td>{payrollMoney(payrollDetails.reduce((s,r)=>s+r.net_pay,0))}</td></tr></tfoot></table>
                      )}
                    </section>
                    <section className="payroll-accountability-section">
                      <div className="payroll-accountability-uraian-head"><h2>Uraian</h2>{!directorAccountabilityRun && <button type="button" className="outline-action no-print" disabled={payrollAccountabilityBusy} onClick={()=>void autofillAccountabilityUraian()}>Isi Otomatis Catatan Khusus</button>}</div>
                      <textarea
                        className="payroll-accountability-textarea"
                        value={payrollAccountabilityReport.uraian}
                        disabled={Boolean(directorAccountabilityRun)}
                        onChange={e=>updatePayrollAccountabilityField("uraian", e.target.value)}
                        onBlur={()=>{if(!directorAccountabilityRun)void savePayrollAccountabilityFields()}}
                        placeholder={`Pembayaran gaji karyawan periode ${formatPeriodLabel(accountabilityMeta.period_start, accountabilityMeta.period_end)} untuk ${new Set(accountabilityRows.map(r=>r.company)).size} perusahaan Armada Group telah dilaksanakan melalui transfer bank. Bukti transfer terlampir sebagai dokumen pendukung pertanggungjawaban ini.`}
                      />
                    </section>
                    <section className="payroll-accountability-section no-print">
                      <h2>Lampiran Bukti Transfer</h2>
                      <p className="payroll-accountability-note">{directorAccountabilityRun?"Bukti transfer yang dilampirkan HCGA pada laporan ini.":"Unggah foto/scan struk transfer atau file PDF. Setiap lampiran akan dicetak pada halaman terpisah saat Cetak / Simpan PDF."}</p>
                      {!directorAccountabilityRun && <>
                        <input id="lpjFileInput" type="file" multiple accept="image/*,application/pdf" style={{display:"none"}} onChange={e=>{if(e.target.files&&e.target.files.length)void uploadPayrollAccountabilityFiles(e.target.files);e.currentTarget.value="";}} />
                        <button type="button" className="outline-action" disabled={payrollAccountabilityBusy} onClick={()=>document.getElementById("lpjFileInput")?.click()}>+ Unggah Bukti Transfer</button>
                      </>}
                      <div className="payroll-accountability-attach-grid">
                        {payrollAccountabilityAttachments.length===0 && <div className="empty-state">Belum ada bukti transfer diunggah.</div>}
                        {payrollAccountabilityAttachments.map(att=>(
                          <div key={att.id} className="payroll-accountability-attach-card">
                            {(att.content_type||"").indexOf("image/")===0
                              ? <img src={att.url} alt={att.file_name}/>
                              : <div className="payroll-accountability-pdf-ic">PDF</div>}
                            <div className="payroll-accountability-attach-name">{att.file_name}</div>
                            {!directorAccountabilityRun && <button type="button" className="payroll-accountability-attach-remove" onClick={()=>void removePayrollAccountabilityAttachment(att)} title="Hapus lampiran">×</button>}
                          </div>
                        ))}
                      </div>
                    </section>
                    <section className="payroll-accountability-sig-block">
                      <div className="payroll-accountability-sig-col">
                        <span>Disusun oleh,</span>
                        <input value={payrollAccountabilityReport.prepared_by_name} disabled={Boolean(directorAccountabilityRun)} onChange={e=>updatePayrollAccountabilityField("prepared_by_name", e.target.value)} onBlur={()=>{if(!directorAccountabilityRun)void savePayrollAccountabilityFields()}} />
                        <input value={payrollAccountabilityReport.prepared_by_title} disabled={Boolean(directorAccountabilityRun)} onChange={e=>updatePayrollAccountabilityField("prepared_by_title", e.target.value)} onBlur={()=>{if(!directorAccountabilityRun)void savePayrollAccountabilityFields()}} />
                      </div>
                      <div className="payroll-accountability-sig-col">
                        <span>Disetujui oleh,</span>
                        <input value={payrollAccountabilityReport.approved_by_name} disabled={Boolean(directorAccountabilityRun)} onChange={e=>updatePayrollAccountabilityField("approved_by_name", e.target.value)} onBlur={()=>{if(!directorAccountabilityRun)void savePayrollAccountabilityFields()}} />
                        <input value={payrollAccountabilityReport.approved_by_title} disabled={Boolean(directorAccountabilityRun)} onChange={e=>updatePayrollAccountabilityField("approved_by_title", e.target.value)} onBlur={()=>{if(!directorAccountabilityRun)void savePayrollAccountabilityFields()}} />
                      </div>
                    </section>
                    <p className="payroll-report-note">Laporan Pertanggungjawaban ini merangkum pembayaran gaji yang telah divalidasi pada modul Payroll & Pajak. Daftar karyawan di atas diambil langsung dari data payroll periode ini.</p>
                    <div className="payroll-accountability-print-source" style={{display:"none"}}>
                      {payrollAccountabilityAttachments.length>0 && (
                        <div className="payroll-accountability-attach-title">
                          <h2>Lampiran Laporan Pertanggungjawaban</h2>
                          <p>Pembayaran Gaji Periode {formatPeriodLabel(accountabilityMeta.period_start, accountabilityMeta.period_end)}</p>
                        </div>
                      )}
                      {(()=>{
                        const perPage=6;
                        const attachments=payrollAccountabilityAttachments;
                        const pages:PayrollAccountabilityAttachment[][]=[];
                        for(let i=0;i<attachments.length;i+=perPage)pages.push(attachments.slice(i,i+perPage));
                        return pages.map((pageAttachments,pageIndex)=>(
                          <div key={pageIndex} className="payroll-accountability-attach-page">
                            <p className="payroll-accountability-attach-page-heading">Lampiran Bukti Transfer — Halaman {pageIndex+1} / {pages.length}</p>
                            <div className="payroll-accountability-attach-page-grid">
                              {pageAttachments.map(att=>(
                                <div key={att.id} className="payroll-accountability-attach-page-cell">
                                  {(att.content_type||"").indexOf("image/")===0
                                    ? <img src={att.url} alt={att.file_name}/>
                                    : <embed src={att.url} type="application/pdf"/>}
                                  <p>{att.file_name}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        ));
                      })()}
                    </div>
                  </article>
                </div>
              </div>
            )}
            {renderPaymentApprovalPreview()}
            {payrollFinalValueRow&&<div className="modal-backdrop" onMouseDown={()=>setPayrollFinalValueRow(null)}>
              <form className="employee-modal payroll-final-value-modal" onSubmit={savePayrollFinalValue} onMouseDown={event=>event.stopPropagation()}>
                <div className="modal-heading"><div><p className="eyebrow">PERSETUJUAN NILAI AKHIR</p><h2>{payrollFinalValueRow.full_name}</h2></div><button type="button" aria-label="Tutup" onClick={()=>setPayrollFinalValueRow(null)}>×</button></div>
                <div className="payroll-value-comparison"><span>Nilai sistem<b>{payrollMoney(Number(payrollFinalValueRow.system_net_pay??payrollFinalValueRow.net_pay??0))}</b></span><span>Nilai akhir manual<b>{payrollMoney(payrollFinalValueDraft.amount)}</b></span></div>
                <label>Nilai akhir yang disetujui<input type="number" min="0" max={Number(payrollFinalValueRow.gross_income||0)} step="1" required value={payrollFinalValueDraft.amount} onChange={event=>setPayrollFinalValueDraft(current=>({...current,amount:Number(event.target.value)}))}/></label>
                <label>Catatan keputusan<textarea required minLength={5} rows={4} value={payrollFinalValueDraft.note} onChange={event=>setPayrollFinalValueDraft(current=>({...current,note:event.target.value}))} placeholder="Contoh: Disetujui Rp800.000 sesuai keputusan pimpinan tanggal 1 Agustus 2026"/></label>
                <p className="policy-note">Nilai kalkulasi sistem tetap disimpan sebagai baseline audit. Penyesuaian ini hanya mengubah nilai akhir pembayaran periode terpilih.</p>
                {payrollMessage&&<div className="request-feedback">{payrollMessage}</div>}
                <div className="modal-actions"><button type="button" className="reject-button" onClick={()=>setPayrollFinalValueRow(null)}>Batal</button><button className="approve-button" disabled={submitting||payrollFinalValueDraft.note.trim().length<5}>{submitting?"Menyimpan":"Simpan & Setujui Bayar"}</button></div>
              </form>
            </div>}
            {payrollAdjustmentRow&&<div className="modal-backdrop" onMouseDown={()=>setPayrollAdjustmentRow(null)}>
              <form className="employee-modal payroll-override-modal" onSubmit={savePayrollAdjustment} onMouseDown={event=>event.stopPropagation()}>
                <div className="modal-heading"><div><p className="eyebrow">PENGHASILAN SATU KALI</p><h2>{payrollAdjustmentRow.full_name}</h2></div><button type="button" onClick={()=>setPayrollAdjustmentRow(null)} aria-label="Tutup">×</button></div>
                <div className="override-grid">
                  <label>Jenis<select value={payrollAdjustmentDraft.type} onChange={e=>setPayrollAdjustmentDraft({...payrollAdjustmentDraft,type:e.target.value})}><option value="arrears">Rapel gaji</option><option value="bonus">Bonus</option><option value="other">Tambahan lainnya</option></select></label>
                  <label>Metode perhitungan<select value={payrollAdjustmentDraft.calculation_mode} onChange={e=>setPayrollAdjustmentDraft({...payrollAdjustmentDraft,calculation_mode:e.target.value})}><option value="nominal">Input nominal langsung</option><option value="multiplier">Perkalian total gaji</option></select></label>
                  {payrollAdjustmentDraft.calculation_mode==="nominal"
                    ?<label>Nominal rapel<input type="number" min="0" step="1" value={payrollAdjustmentDraft.amount} onChange={e=>setPayrollAdjustmentDraft({...payrollAdjustmentDraft,amount:Number(e.target.value)})}/></label>
                    :<>
                      <label>Total gaji per bulan<input type="text" readOnly value={payrollMoney(Number(payrollAdjustmentRow.monthly_gross||0))}/></label>
                      <label>Jumlah bulan / pengali<input type="number" min="0" max="24" step="1" value={payrollAdjustmentDraft.multiplier} onChange={e=>setPayrollAdjustmentDraft({...payrollAdjustmentDraft,multiplier:Number(e.target.value)})}/></label>
                      <label>Hasil rapel<input type="text" readOnly value={payrollMoney(Math.round(Number(payrollAdjustmentRow.monthly_gross||0)*Number(payrollAdjustmentDraft.multiplier||0)))}/></label>
                    </>}
                </div>
                <label>Keterangan<textarea required minLength={5} rows={4} value={payrollAdjustmentDraft.description} onChange={e=>setPayrollAdjustmentDraft({...payrollAdjustmentDraft,description:e.target.value})} placeholder="Contoh: Rapel gaji JanuariJuni 2026"/></label>
                <p className="policy-note"><b>Perlakuan PPh 21:</b> rapel masuk ke penghasilan bruto periode pembayaran. Setelah disimpan, wajib jalankan <b>Hitung Ulang Payroll</b> agar tarif PPh 21, total potongan, dan netto diperbarui. Nilai hanya berlaku pada periode terpilih dan tercatat dalam audit.</p>
                {payrollAdjustmentMessage&&<div className="request-feedback payroll-blocker">{payrollAdjustmentMessage}</div>}
                <div className="modal-actions"><button type="button" className="reject-button" onClick={()=>setPayrollAdjustmentRow(null)}>Batal</button><button className="approve-button" disabled={submitting||payrollAdjustmentDraft.description.trim().length<5||(payrollAdjustmentDraft.calculation_mode==="multiplier"&&Number(payrollAdjustmentDraft.multiplier)<=0)||(payrollAdjustmentDraft.calculation_mode==="nominal"&&Number(payrollAdjustmentDraft.amount)<=0)}>{submitting?"Menyimpan & menghitung":"Simpan Penyesuaian"}</button></div>
              </form>
            </div>}
            {reopenPayrollModal&&<div className="modal-backdrop" onMouseDown={()=>setReopenPayrollModal(false)}><form className="employee-modal" onSubmit={reopenPayroll} onMouseDown={(event)=>event.stopPropagation()}><div className="modal-heading"><div><p className="eyebrow">{payrollDetails[0]?.status==="paid"?"KOREKSI SETELAH TRANSFER":"KOREKSI SEBELUM TRANSFER"}</p><h2>{payrollDetails[0]?.status==="paid"?"Buka Kunci Payroll (Sudah Dibayar)":"Buka Kembali Payroll"}</h2></div><button type="button" onClick={()=>setReopenPayrollModal(false)} aria-label="Tutup">×</button></div><p>{payrollDetails[0]?.status==="paid"?"Payroll ini sudah berstatus PAID. Status PAID sebelumnya akan disimpan sebagai histori, lalu payroll kembali ke tahap revisi dan wajib dihitung, disetujui, serta ditandai dibayar ulang. Gunakan hanya selama sistem masih tahap penyesuaian sebelum go-live.":"Versi yang sudah disetujui akan disimpan sebagai histori. Setelah revisi, payroll wajib dihitung dan disetujui ulang."}</p><label>Alasan revisi<textarea required minLength={10} rows={5} value={reopenPayrollReason} onChange={(event)=>setReopenPayrollReason(event.target.value)} placeholder="Contoh: Koreksi absensi Alisa tanggal 17 Juni"/></label><div className="modal-actions"><button type="button" className="reject-button" onClick={()=>setReopenPayrollModal(false)}>Batal</button><button className="approve-button" disabled={submitting||reopenPayrollReason.trim().length<10}>{submitting?"Membuka":"Buka untuk Revisi"}</button></div></form></div>}
            {payrollDetails.length>0&&["draft","revision"].includes(payrollDetails[0].status)&&<section className="payroll-override-panel">
              <div className="section-heading payroll-policy-heading">
                <div><p className="eyebrow">TAHAP 2 · TETAPKAN KEBIJAKAN</p><h2>Kebijakan potongan per karyawan</h2><p>Atur PPh, terlambat, BPJS, dan deposit per karyawan. Nominal deposit bisa diubah langsung di tabel, khusus periode ini.</p></div>
                <button type="button" className="primary-action" disabled={submitting} onClick={()=>void savePayrollValidationChoices()}>{submitting?"Menyimpan":"Tetapkan Kebijakan & Lanjutkan"}</button>
              </div>
              <div className="bulk-check-actions">
                <button type="button" className="outline-action" onClick={()=>setAllPayrollChoice("pph_deducted",!isAllPayrollChoiceTrue("pph_deducted"))}>PPh: Semua</button>
                <button type="button" className="outline-action" onClick={()=>setAllPayrollChoice("lateness_deducted",!isAllPayrollChoiceTrue("lateness_deducted"))}>Terlambat: Semua</button>
                <button type="button" className="outline-action" onClick={()=>setAllPayrollChoice("bpjs_health_deducted",!isAllPayrollChoiceTrue("bpjs_health_deducted"))}>BPJS Kes: Semua</button>
                <button type="button" className="outline-action" onClick={()=>setAllPayrollChoice("bpjs_employment_deducted",!isAllPayrollChoiceTrue("bpjs_employment_deducted"))}>BPJS TK: Semua</button>
                <button type="button" className="outline-action" onClick={()=>setAllPayrollChoice("deposit_deducted",!isAllPayrollChoiceTrue("deposit_deducted"))}>Deposit: Semua</button>
              </div>
              <div className="payroll-validation-table"><table><thead><tr><th>Karyawan</th><th>PPh</th><th>Terlambat</th><th>BPJS Kesehatan</th><th>BPJS TK</th><th>Deposit</th><th>Khusus</th></tr></thead><tbody>
                {payrollDetails.filter(row=>!row.inactive_date||row.inactive_date>=row.period_start).map(row=>{
                  const choice=payrollValidationChoices[row.id]??{pph_deducted:true,lateness_deducted:true,bpjs_health_deducted:Number(row.bpjs_health_amount)>0,bpjs_employment_deducted:Number(row.bpjs_employment_amount)>0,deposit_deducted:Number(row.deposit_amount)>0,deposit_amount:Number(row.deposit_amount||0)};
                  const update=(field:keyof PayrollValidationChoice,value:boolean)=>setPayrollValidationChoices(current=>({...current,[row.id]:{...choice,[field]:value}}));
                  const updateDepositAmount=(value:number)=>setPayrollValidationChoices(current=>({...current,[row.id]:{...choice,deposit_amount:value}}));
                  return <tr key={row.id}><td><b>{row.employee_no} · {row.full_name}</b><small>{row.company}</small></td>
                    <td><label className="payroll-check"><input type="checkbox" checked={choice.pph_deducted} onChange={e=>update("pph_deducted",e.target.checked)}/><span>{choice.pph_deducted?"Karyawan":"Perusahaan"}</span></label></td>
                    <td><label className="payroll-check"><input type="checkbox" checked={choice.lateness_deducted} onChange={e=>update("lateness_deducted",e.target.checked)}/><span>{choice.lateness_deducted?"Dipotong":"Dibebaskan"}</span></label></td>
                    <td><label className="payroll-check"><input type="checkbox" checked={choice.bpjs_health_deducted} onChange={e=>update("bpjs_health_deducted",e.target.checked)}/><span>{choice.bpjs_health_deducted?"Dipotong":"Tidak"}</span></label></td>
                    <td><label className="payroll-check"><input type="checkbox" checked={choice.bpjs_employment_deducted} onChange={e=>update("bpjs_employment_deducted",e.target.checked)}/><span>{choice.bpjs_employment_deducted?"Dipotong":"Tidak"}</span></label></td>
                    <td className="payroll-deposit-cell"><label className="payroll-check"><input type="checkbox" checked={choice.deposit_deducted} onChange={e=>update("deposit_deducted",e.target.checked)}/><span>{choice.deposit_deducted?"Dipotong":"Tidak"}</span></label>{choice.deposit_deducted&&<input className="payroll-deposit-amount" type="text" inputMode="numeric" value={String(choice.deposit_amount||0).replace(/\B(?=(\d{3})+(?!\d))/g,".")} onChange={e=>updateDepositAmount(Number(e.target.value.replace(/\D/g,""))||0)}/>}</td>
                    <td><button type="button" className="outline-action" onClick={()=>openPayrollOverride(row)}>Nominal manual</button></td></tr>
                })}
              </tbody></table></div>
            </section>}
            {payrollOverrideRow&&<div className="modal-backdrop" onMouseDown={()=>setPayrollOverrideRow(null)}><form className="employee-modal payroll-override-modal" onSubmit={savePayrollOverride} onMouseDown={event=>event.stopPropagation()}><div className="modal-heading"><div><p className="eyebrow">OVERRIDE TERKONTROL</p><h2>{payrollOverrideRow.full_name}</h2></div><button type="button" onClick={()=>setPayrollOverrideRow(null)} aria-label="Tutup">×</button></div><div className="override-grid"><label>PPh 21<select value={payrollOverrideDraft.pph_mode} onChange={e=>setPayrollOverrideDraft({...payrollOverrideDraft,pph_mode:e.target.value})}><option value="employee">Dibebankan ke karyawan</option><option value="company">Ditanggung perusahaan</option><option value="manual">Nominal manual</option></select></label>{payrollOverrideDraft.pph_mode==="manual"&&<label>Nominal PPh manual<input type="number" min="0" value={payrollOverrideDraft.pph_manual_amount} onChange={e=>setPayrollOverrideDraft({...payrollOverrideDraft,pph_manual_amount:Number(e.target.value)})}/></label>}<label>Denda keterlambatan<select value={payrollOverrideDraft.lateness_mode} onChange={e=>setPayrollOverrideDraft({...payrollOverrideDraft,lateness_mode:e.target.value})}><option value="system">Ikuti sistem</option><option value="waived">Bebaskan denda terlambat</option><option value="occurrences">Pilih jumlah kejadian</option><option value="manual">Nominal denda manual</option></select></label>{payrollOverrideDraft.lateness_mode==="occurrences"&&<label>Jumlah kejadian dipotong<input type="number" min="0" max={payrollOverrideRow.chargeable_late_occurrences||0} value={payrollOverrideDraft.lateness_occurrences} onChange={e=>setPayrollOverrideDraft({...payrollOverrideDraft,lateness_occurrences:Number(e.target.value)})}/></label>}{payrollOverrideDraft.lateness_mode==="manual"&&<label>Nominal denda terlambat<input type="number" min="0" value={payrollOverrideDraft.lateness_manual_amount} onChange={e=>setPayrollOverrideDraft({...payrollOverrideDraft,lateness_manual_amount:Number(e.target.value)})}/></label>}</div><p className="policy-note">Potongan alpa, izin tanpa bayar, dan ketidakhadiran lain tetap dihitung dalam semua pilihan di atas.</p><label>Alasan perubahan<textarea required minLength={5} value={payrollOverrideDraft.reason} onChange={e=>setPayrollOverrideDraft({...payrollOverrideDraft,reason:e.target.value})} placeholder="Wajib diisi untuk audit payroll"/></label><div className="modal-actions"><button type="button" className="reject-button" onClick={()=>setPayrollOverrideRow(null)}>Batal</button><button className="approve-button" disabled={submitting}>{submitting?"Menyimpan":"Simpan & Hitung Ulang"}</button></div></form></div>}
            <div className="payroll-rule-highlight"><span>ACUAN SIAP TRANSFER</span><strong>Nonaktif tanggal 25 = satu bulan gaji penuh</strong><p>Selain tanggal 25: upah harian  hari hadir dibayar. Hari OFF tidak dihitung.</p></div>
            {payrollPolicy ? (
              <form className="payroll-settings-grid" onSubmit={savePayrollPolicy}>
                <article><h2>Periode Payroll</h2><div className="form-grid">
                  <label>Mulai cut-off<input type="number" min="1" max="31" value={payrollPolicy.cutoff_start_day} onChange={(e) => setPayrollPolicy({...payrollPolicy, cutoff_start_day:Number(e.target.value)})} /></label>
                  <label>Akhir cut-off<input type="number" min="1" max="31" value={payrollPolicy.cutoff_end_day} onChange={(e) => setPayrollPolicy({...payrollPolicy, cutoff_end_day:Number(e.target.value)})} /></label>
                  <label>Hari kerja standar<input type="number" min="1" step="0.5" value={payrollPolicy.standard_work_days} onChange={(e) => setPayrollPolicy({...payrollPolicy, standard_work_days:Number(e.target.value)})} /></label>
                </div></article>
                <article><h2>Karyawan Nonaktif</h2>
                  <label className="setting-check"><input type="checkbox" checked={payrollPolicy.full_month_when_inactive_on_period_end} onChange={(e) => setPayrollPolicy({...payrollPolicy, full_month_when_inactive_on_period_end:e.target.checked})} /><span><b>Bayar penuh jika nonaktif tepat tanggal cut-off</b><small>Untuk periode 2625, tanggal 25 menerima satu bulan gaji.</small></span></label>
                  <label>Dasar prorata<select value={payrollPolicy.proration_basis} onChange={(e) => setPayrollPolicy({...payrollPolicy, proration_basis:e.target.value})}><option value="attendance_present_excluding_off">Kehadiran dibayar, OFF dikecualikan</option><option value="work_days">Hari kerja efektif</option><option value="calendar_days">Hari kalender</option></select></label>
                </article>
                <article><h2>Siklus Karyawan</h2><div className="form-grid">
                  <label>Probation (bulan)<input type="number" min="1" max="12" value={payrollPolicy.probation_months} onChange={(e) => setPayrollPolicy({...payrollPolicy, probation_months:Number(e.target.value)})} /></label>
                  <label>Maksimum PKWT (tahun)<input type="number" min="1" max="10" value={payrollPolicy.contract_max_years} onChange={(e) => setPayrollPolicy({...payrollPolicy, contract_max_years:Number(e.target.value)})} /></label>
                </div><p className="policy-note">Reminder otomatis H-30, H-14, dan H-7 sebelum probation atau kontrak berakhir.</p></article>
                <article><h2>Reminder Terdekat</h2><div className="reminder-list">
                  {employmentReminders.length ? employmentReminders.slice(0, 5).map((item) => <div key={`${item.reminder_type}-${item.employee_id}`}><span>{item.employee_no}</span><b>{item.full_name}</b><em>{item.reminder_type === "probation" ? "Probation" : "Kontrak"}  H-{item.days_remaining}</em></div>) : <p>Belum ada probation atau kontrak yang berakhir dalam 30 hari.</p>}
                </div></article>
                <div className="payroll-savebar"><span>{payrollMessage}</span><button className="primary-action" disabled={submitting}>{submitting ? "Menyimpan" : "Simpan Pengaturan"}</button></div>
              </form>
            ) : <div className="request-feedback">Jalankan migration Paket 19 agar pengaturan payroll aktif.</div>}
          </section>
        ) : activeTab === "Koreksi Absensi" ? (
          <section className="correction-page">
            <div className="employee-titlebar">
              <div>
                <p className="eyebrow">EMPLOYEE SELF-SERVICE  ABSENSI</p>
                <h1>Ajukan Koreksi Absensi</h1>
                <p>
                  Laporkan lupa absen, mesin gagal membaca, atau jam yang tidak
                  sesuai.
                </p>
              </div>
            </div>
            <div className="correction-layout">
              <form
                className="request-form correction-form"
                onSubmit={submitRequest}
              >
                <p className="eyebrow">DATA KOREKSI</p>
                <h2>Jam Kehadiran yang Benar</h2>
                <label>
                  Tanggal absensi
                  <input
                    type="date"
                    value={essCorrection.date}
                    onChange={(e) =>
                      setEssCorrection({
                        ...essCorrection,
                        date: e.target.value,
                      })
                    }
                    required
                  />
                </label>
                <div className="request-time-grid">
                  <label>
                    Jam masuk
                    <input
                      type="time"
                      value={essCorrection.first_in}
                      onChange={(e) =>
                        setEssCorrection({
                          ...essCorrection,
                          first_in: e.target.value,
                        })
                      }
                    />
                  </label>
                  <label>
                    Jam keluar
                    <input
                      type="time"
                      value={essCorrection.last_out}
                      onChange={(e) =>
                        setEssCorrection({
                          ...essCorrection,
                          last_out: e.target.value,
                        })
                      }
                    />
                  </label>
                </div>
                <label>
                  Status yang benar
                  <select
                    value={essCorrection.status}
                    onChange={(e) =>
                      setEssCorrection({
                        ...essCorrection,
                        status: e.target.value,
                      })
                    }
                  >
                    <option value="present">Hadir</option>
                    <option value="late">Terlambat</option>
                    <option value="sick">Sakit</option>
                    <option value="permit">Izin</option>
                    <option value="leave">Cuti Tahunan  paid</option>
                    <option value="maternity_leave">Cuti Melahirkan  paid</option>
                    <option value="dispensation">Dispensasi  paid</option>
                    <option value="paid_off">OFF Khusus / Tukar OFF  paid</option>
                    <option value="absent">Absen</option>
                  </select>
                </label>
                <label>
                  Alasan koreksi
                  <textarea
                    rows={5}
                    minLength={5}
                    required
                    value={essCorrection.reason}
                    onChange={(e) =>
                      setEssCorrection({
                        ...essCorrection,
                        reason: e.target.value,
                      })
                    }
                    placeholder="Contoh: Mesin fingerprint gagal membaca saat pulang"
                  />
                </label>
                {requestMessage && (
                  <div className="request-feedback">{requestMessage}</div>
                )}
                <button className="login-button" disabled={requestSubmitting}>
                  {requestSubmitting ? "Mengirim" : "Kirim ke HCGA"}
                </button>
              </form>
              <section className="correction-guide">
                <span className="service-icon">ABS</span>
                <h2>Alur Persetujuan</h2>
                <ol>
                  <li>
                    <b>Isi data yang benar</b>
                    <small>Pilih tanggal, jam masuk/keluar, dan alasan.</small>
                  </li>
                  <li>
                    <b>Verifikasi HCGA</b>
                    <small>Pengajuan masuk ke antrean persetujuan.</small>
                  </li>
                  <li>
                    <b>Diterapkan otomatis</b>
                    <small>
                      Data berubah setelah disetujui dan seluruh proses diaudit.
                    </small>
                  </li>
                </ol>
                <div className="history-note">
                  Periode yang sudah dikunci untuk payroll tidak dapat
                  dikoreksi.
                </div>
              </section>
            </div>
            <section className="my-requests">
              <div className="section-heading compact">
                <div>
                  <p className="eyebrow">RIWAYAT</p>
                  <h2>Koreksi terbaru</h2>
                </div>
              </div>
              {requests
                .filter((r) => r.type_code === "ATT_CORR")
                .slice(0, 6)
                .map((r) => (
                  <article key={r.id}>
                    <span className="service-icon">ABS</span>
                    <div>
                      <b>{r.title}</b>
                      <small>
                        {r.request_no} {" "}
                        {new Date(r.submitted_at).toLocaleDateString("id-ID")}
                      </small>
                    </div>
                    <em className={`request-status ${r.status}`}>
                      {r.status === "approved"
                        ? "Disetujui"
                        : r.status === "rejected"
                          ? "Ditolak"
                          : "Menunggu"}
                    </em>
                  </article>
                ))}
            </section>
          </section>
        ) : activeTab === "Karyawan" ? (
          <section className="employee-master">
            <div className="employee-titlebar">
              <div>
                <p className="eyebrow">MASTER DATA  TAHAP 1</p>
                <h1>Database Karyawan</h1>
                <p>Satu sumber data organisasi dan karyawan Armada Group.</p>
              </div>
              {isHcgaAdmin && (
                <div className="employee-master-actions"><button className="outline-action" onClick={()=>setEmployeeReportOpen(value=>!value)}> Laporan Dinamis</button><button className="primary-action" onClick={() => setEmployeeModal(true)}>+ Tambah Karyawan</button></div>
              )}
            </div>
            {employeeReportOpen&&<section className="employee-report-builder">
              <div className="employee-report-head"><div><p className="eyebrow">LAPORAN DINAMIS</p><h2>Panggil data karyawan sesuai kebutuhan</h2><p>Pilih kategori, lalu klik kelompok untuk menampilkan rincian. Data berasal langsung dari Master Karyawan.</p></div><div className="employee-report-controls"><label>Kelompokkan berdasarkan<select value={employeeReportDimension} onChange={e=>{setEmployeeReportDimension(e.target.value);setEmployeeReportValue("all")}}>{Object.entries(employeeReportDimensions).map(([key,item])=><option key={key} value={key}>{item.label}</option>)}</select></label><button className="outline-action" onClick={exportEmployees}>Ekspor hasil</button></div></div>
              <div className="employee-report-groups"><button className={employeeReportValue==="all"?"active":""} onClick={()=>setEmployeeReportValue("all")}><span>Semua karyawan</span><b>{employees.length}</b></button>{employeeReportGroups.map(([label,count])=><button key={label} className={employeeReportValue===label?"active":""} onClick={()=>setEmployeeReportValue(label)}><span>{label}</span><b>{count}</b><small>{employees.length?Math.round(count/employees.length*100):0}%</small></button>)}</div>
              <div className="employee-report-result"><div><b>{employeeReportValue==="all"?`Semua karyawan berdasarkan ${employeeReportConfig.label}`:employeeReportValue}</b><span>{employeeReportRows.length} karyawan ditemukan</span></div><div className="employee-report-mini-list">{employeeReportRows.slice(0,12).map(employee=><button key={employee.id} onClick={()=>{setEditEmployee({...employee});setActiveTab("Profil Karyawan")}}><b>{employee.employee_no}  {employee.full_name}</b><span>{employee.company}  {employee.position}</span></button>)}{employeeReportRows.length>12&&<small>+ {employeeReportRows.length-12} karyawan lainnya tersedia pada tabel di bawah.</small>}</div></div>
            </section>}
            <div className="employee-summary">
              <article>
                <span>Total data</span>
                <strong>{employees.length || 23}</strong>
                <small>Terhubung dari master karyawan</small>
              </article>
              <article>
                <span>Karyawan aktif</span>
                <strong>
                  {employees.filter((e) => e.status === "active").length || 21}
                </strong>
                <small>Siap untuk ESS & workflow</small>
              </article>
              <article>
                <span>Nonaktif</span>
                <strong>
                  {employees.filter((e) => e.status === "inactive").length || 2}
                </strong>
                <small>Riwayat tetap tersimpan</small>
              </article>
              <article
                className="summary-link"
                onClick={() => setActiveTab("Organisasi")}
              >
                <span>Struktur organisasi</span>
                <strong>
                  {new Set(employees.map((e) => e.department)).size}
                </strong>
                <small>Buka dan kelola struktur  </small>
              </article>
            </div>
            {isHcgaAdmin && (employeesMissingBankAccount.length > 0 || employeesMissingManagerCount > 0) && (
              <div className="employee-mandatory-reminder">
                <div className="employee-mandatory-reminder-head">
                  <b> Data wajib belum lengkap</b>
                  <span>Lengkapi data ini supaya karyawan siap untuk payroll &amp; struktur organisasi.</span>
                </div>
                {employeesMissingManagerCount > 0 && (
                  <div className="employee-mandatory-reminder-row">
                    <div>
                      <b>{employeesMissingManagerCount} karyawan belum memiliki Atasan Langsung</b>
                      <small>Termasuk karyawan yang memang berada di puncak struktur (langsung di bawah Direktur)  periksa satu per satu di Struktur Organisasi.</small>
                    </div>
                    <button type="button" className="outline-action" onClick={() => setActiveTab("Organisasi")}>Buka Struktur Organisasi</button>
                  </div>
                )}
                {employeesMissingBankAccount.length > 0 && (
                  <div className="employee-mandatory-reminder-row employee-mandatory-reminder-row-wrap">
                    <div>
                      <b>{employeesMissingBankAccount.length} karyawan belum punya No. Rekening</b>
                      <div className="employee-mandatory-reminder-chips">
                        {employeesMissingBankAccount.slice(0, 8).map((e) => (
                          <button key={e.id} type="button" className="employee-mandatory-reminder-chip" onClick={() => { setEditEmployee({ ...e }); setActiveTab("Profil Karyawan"); }}>{e.employee_no}  {e.full_name}</button>
                        ))}
                        {employeesMissingBankAccount.length > 8 && <small>+{employeesMissingBankAccount.length - 8} lainnya</small>}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
            <div className="employee-panel">
              <div className="employee-tools">
                <div className="search-box">
                  <span aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m16.5 16.5 4 4"/></svg></span>
                  <input
                    aria-label="Cari karyawan"
                    value={employeeSearch}
                    onChange={(e) => setEmployeeSearch(e.target.value)}
                    placeholder="Cari nama, NIK, atau jabatan"
                  />
                </div>
                <select
                  aria-label="Filter status"
                  value={employeeStatus}
                  onChange={(e) => setEmployeeStatus(e.target.value)}
                >
                  <option value="all">Semua status</option>
                  <option value="active">Aktif</option>
                  <option value="inactive">Nonaktif</option>
                </select>
                {isHcgaAdmin && (
                  <button className="outline-action" onClick={exportEmployees}>
                    Ekspor data
                  </button>
                )}
              </div>
              <div className="employee-table-wrap">
                <table className="employee-table">
                  <thead>
                    <tr>
                      <th>Karyawan</th>
                      <th>Perusahaan</th>
                      <th>Jabatan</th>
                      <th>Departemen</th>
                      <th>Lokasi</th>
                      <th>PTKP</th>
                      <th>Status</th>
                      <th>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {employeeLoading ? (
                      <tr>
                        <td colSpan={6} className="table-empty">
                          Memuat master karyawan
                        </td>
                      </tr>
                    ) : (
                      visibleEmployees.map((employee) => (
                        <tr
                          key={employee.id}
                          onClick={() => {
                            setSelectedEmployee(employee);
                            setEditEmployee({ ...employee });
                            setProgramExclusionReason(employee.hr_program_exclusion_reason || "");
                            setProgramExclusionMessage("");
                          }}
                          className="clickable-row"
                        >
                          <td className="employee-name-cell">
                            <EmployeeAvatar employee={employee} />
                            <span className="employee-name-copy">
                              <button
                                type="button"
                                className="employee-name-link"
                                title="Lihat biodata (PDF)"
                                disabled={pdfBusyId === employee.id}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void viewEmployeeBiodata(employee);
                                }}
                              >
                                <b>{pdfBusyId === employee.id ? "Menyiapkan PDF…" : employee.full_name}</b>
                              </button>
                              <span>
                                {employee.employee_no} {" "}
                                {ageInYears(employee.birth_date) === null
                                  ? "usia belum diisi"
                                  : `${ageInYears(employee.birth_date)} tahun`}
                              </span>
                            </span>
                          </td>
                          <td>{employee.company}</td>
                          <td>{employee.position}</td>
                          <td>{employee.department}</td>
                          <td>{employee.work_location}</td>
                          <td>{employee.ptkp_code}</td>
                          <td>
                            <em className={`status-pill ${employee.status}`}>
                              {employee.status === "active"
                                ? "Aktif"
                                : employee.status === "inactive"
                                  ? "Nonaktif"
                                  : "Cuti"}
                            </em>
                          </td>
                          <td>
                            <div className="employee-row-actions">
                              {whatsappUrl(employee.mobile_phone) && (
                                <a
                                  className="whatsapp-action"
                                  href={whatsappUrl(employee.mobile_phone)}
                                  target="_blank"
                                  rel="noreferrer"
                                  aria-label={`WhatsApp ${employee.full_name}`}
                                  title="Hubungi melalui WhatsApp"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M12.01 2C6.48 2 2 6.48 2 12c0 1.85.5 3.58 1.36 5.07L2 22l5.06-1.33A9.94 9.94 0 0 0 12.01 22C17.53 22 22 17.52 22 12S17.53 2 12.01 2Zm0 18.13c-1.7 0-3.28-.5-4.6-1.36l-.33-.2-3 .79.8-2.93-.21-.3A8.1 8.1 0 0 1 3.9 12c0-4.47 3.64-8.1 8.11-8.1 4.47 0 8.1 3.63 8.1 8.1s-3.63 8.13-8.1 8.13Zm4.47-6.07c-.24-.12-1.44-.71-1.66-.79-.22-.08-.39-.12-.55.12-.16.24-.63.79-.78.95-.14.16-.28.18-.53.06-.24-.12-1.03-.38-1.96-1.21-.72-.65-1.21-1.44-1.35-1.68-.14-.24-.02-.37.11-.49.11-.11.24-.28.36-.42.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.55-1.33-.76-1.82-.2-.48-.4-.42-.55-.42h-.47c-.16 0-.42.06-.64.3-.22.24-.85.83-.85 2.03s.87 2.36 1 2.52c.12.16 1.71 2.62 4.15 3.67.58.25 1.03.4 1.38.51.58.18 1.11.16 1.53.1.47-.07 1.44-.59 1.64-1.16.2-.57.2-1.05.14-1.16-.06-.1-.22-.16-.46-.28Z"/></svg>
                                </a>
                              )}
                              <button
                                className="table-edit"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedEmployee(null);
                                  setEditEmployee({ ...employee });
                                  setActiveTab("Profil Karyawan");
                                }}
                              >
                                Edit
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                    {!employeeLoading && visibleEmployees.length === 0 && (
                      <tr>
                        <td colSpan={7} className="table-empty">
                          Belum ada data yang sesuai.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="table-footer">
                <span>
                  Menampilkan {visibleEmployees.length} dari{" "}
                  {employees.length || 23} karyawan
                </span>
                <b>Company   Department   Division   Position   Employee</b>
              </div>
            </div>
            {employeeMessage && (
              <div className="request-feedback">{employeeMessage}</div>
            )}
            {employeeModal && (
              <div
                className="modal-backdrop"
                role="presentation"
                onMouseDown={() => setEmployeeModal(false)}
              >
                <form
                  className="employee-modal"
                  onSubmit={createEmployee}
                  onMouseDown={(e) => e.stopPropagation()}
                >
                  <div className="modal-heading">
                    <div>
                      <p className="eyebrow">MASTER KARYAWAN</p>
                      <h2>Tambah Karyawan</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEmployeeModal(false)}
                      aria-label="Tutup"
                    >×</button>
                  </div>
                  <div className="form-grid">
                    <label>
                      NIK
                      <input
                        value={newEmployee.employee_no}
                        onChange={(e) =>
                          setNewEmployee({
                            ...newEmployee,
                            employee_no: e.target.value,
                          })
                        }
                        placeholder="HO-014"
                        required
                      />
                    </label>
                    <label>
                      Nama lengkap
                      <input
                        value={newEmployee.full_name}
                        onChange={(e) =>
                          setNewEmployee({
                            ...newEmployee,
                            full_name: e.target.value,
                          })
                        }
                        required
                      />
                    </label>
                    <label>
                      Jabatan
                      <select
                        value={newEmployee.position_id}
                        onChange={(e) =>
                          setNewEmployee({
                            ...newEmployee,
                            position_id: e.target.value,
                          })
                        }
                        required
                      >
                        <option value="">Pilih jabatan</option>
                        {positions.map((x) => (
                          <option value={x.id} key={x.id}>
                            {x.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Lokasi kerja
                      <select
                        value={newEmployee.work_location_id}
                        onChange={(e) =>
                          setNewEmployee({
                            ...newEmployee,
                            work_location_id: e.target.value,
                          })
                        }
                        required
                      >
                        <option value="">Pilih lokasi</option>
                        {locations.map((x) => (
                          <option value={x.id} key={x.id}>
                            {x.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Status kerja
                      <select
                        value={newEmployee.employment_type_id}
                        onChange={(e) =>
                          setNewEmployee({
                            ...newEmployee,
                            employment_type_id: e.target.value,
                          })
                        }
                        required
                      >
                        <option value="">Pilih status</option>
                        {employmentTypes.map((x) => (
                          <option value={x.id} key={x.id}>
                            {x.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Hubungan kerja
                      <select value={newEmployee.employment_relationship} onChange={(e) => setNewEmployee({...newEmployee, employment_relationship:e.target.value as "pkwtt" | "pkwt"})}>
                        <option value="pkwtt">PKWTT  mulai Probation</option>
                        <option value="pkwt">PKWT  Karyawan Kontrak</option>
                      </select>
                    </label>
                    {newEmployee.employment_relationship === "pkwtt" ? (
                      <label>
                        Masa probation (bulan)
                        <input type="number" min="1" max="12" value={newEmployee.probation_months} onChange={(e) => setNewEmployee({...newEmployee, probation_months:Number(e.target.value)})} />
                      </label>
                    ) : (
                      <>
                        <label>No. kontrak<input value={newEmployee.contract_no} onChange={(e) => setNewEmployee({...newEmployee, contract_no:e.target.value})} /></label>
                        <label>Awal Kontrak I<input required type="date" value={newEmployee.contract_start} onChange={(e) => setNewEmployee({...newEmployee, contract_start:e.target.value})} /></label>
                        <label>Akhir Kontrak I<input required type="date" value={newEmployee.contract_end} onChange={(e) => setNewEmployee({...newEmployee, contract_end:e.target.value})} /></label>
                      </>
                    )}
                    <label>
                      PTKP
                      <select
                        value={newEmployee.ptkp_code}
                        onChange={(e) =>
                          setNewEmployee({
                            ...newEmployee,
                            ptkp_code: e.target.value,
                          })
                        }
                      >
                        <option>TK/0</option>
                        <option>K/0</option>
                        <option>K/1</option>
                        <option>K/2</option>
                        <option>K/3</option>
                      </select>
                    </label>
                    <label>Pendidikan terakhir<select value={newEmployee.education_level} onChange={e=>setNewEmployee({...newEmployee,education_level:e.target.value})}><option value="">Belum diisi</option>{["SD","SMP","SMA/SMK","D1","D2","D3","D4","S1","S2","S3"].map(value=><option key={value}>{value}</option>)}</select></label>
                    <label>
                      Tanggal masuk
                      <input
                        type="date"
                        value={newEmployee.join_date}
                        onChange={(e) =>
                          setNewEmployee({
                            ...newEmployee,
                            join_date: e.target.value,
                          })
                        }
                      />
                    </label>
                    <label>
                      Email kerja
                      <input
                        type="email"
                        value={newEmployee.work_email}
                        onChange={(e) =>
                          setNewEmployee({
                            ...newEmployee,
                            work_email: e.target.value,
                          })
                        }
                      />
                    </label>
                  </div>
                  <p style={{ fontSize: 11, color: "#946200", margin: "0 0 4px" }}>Atasan Langsung dan No. Rekening tidak diisi di sini  lengkapi di Struktur Organisasi dan Profil Karyawan setelah data ini tersimpan; sistem akan mengingatkan bila belum lengkap.</p>
                  <div className="modal-actions">
                    <button
                      type="button"
                      className="reject-button"
                      onClick={() => setEmployeeModal(false)}
                    >
                      Batal
                    </button>
                    <button className="approve-button" disabled={submitting}>
                      {submitting ? "Menyimpan" : "Simpan Karyawan"}
                    </button>
                  </div>
                </form>
              </div>
            )}
            {selectedEmployee && editEmployee && (
              <div
                className="modal-backdrop"
                onMouseDown={() => setSelectedEmployee(null)}
              >
                <form
                  className="employee-modal"
                  onSubmit={updateEmployee}
                  onMouseDown={(e) => e.stopPropagation()}
                >
                  <div className="modal-heading">
                    <div>
                      <p className="eyebrow">
                        PROFIL  {editEmployee.employee_no}
                      </p>
                      <h2>{editEmployee.full_name}</h2>
                      <span className="profile-subtitle">
                        {editEmployee.department} {" "}
                        {editEmployee.employment_type || "Karyawan"}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedEmployee(null)}
                     aria-label="Tutup">×</button>
                  </div>
                  <div
                    className={`form-grid ${!isHcgaAdmin ? "readonly-profile" : ""}`}
                  >
                    <label>
                      Nama lengkap
                      <input
                        value={editEmployee.full_name}
                        onChange={(e) =>
                          setEditEmployee({
                            ...editEmployee,
                            full_name: e.target.value,
                          })
                        }
                        disabled={!isHcgaAdmin}
                        required
                      />
                    </label>
                    <label>
                      Status karyawan
                      <select
                        value={editEmployee.status}
                        onChange={(e) => {const status=e.target.value as EmployeeRow["status"];setEditEmployee({...editEmployee,status,inactive_date:status==="inactive"?(editEmployee.inactive_date||localDateKey(new Date())):null})}}
                        disabled={!isHcgaAdmin}
                      >
                        <option value="active">Aktif</option>
                        <option value="on_leave">Cuti</option>
                        <option value="inactive">Nonaktif</option>
                      </select>
                    </label>
                    <label className={`termination-field ${editEmployee.status !== "inactive" ? "inactive-control" : ""}`}>
                      Periode nonaktif (cut-off 2625)
                      <input type="month" value={cutoffMonthFromDate(editEmployee.inactive_date)} disabled={!isHcgaAdmin||editEmployee.status!=="inactive"} onChange={(e)=>{const range=cutoffRangeFromMonth(e.target.value);if(range)setEditEmployee({...editEmployee,inactive_date:editEmployee.inactive_date&&editEmployee.inactive_date>=range.start&&editEmployee.inactive_date<=range.end?editEmployee.inactive_date:range.end})}} />
                      <small>Periode mengikuti tanggal terakhir kerja dan otomatis tersinkron dua arah.</small>
                    </label>
                    <label className={`termination-field ${editEmployee.status !== "inactive" ? "inactive-control" : ""}`}>
                      Tanggal kerja terakhir {editEmployee.status === "inactive" ? "(wajib)" : ""}
                      <input type="date" value={editEmployee.inactive_date || ""} min={editEmployee.join_date || undefined} onChange={(e)=>setEditEmployee({...editEmployee,inactive_date:e.target.value||null})} disabled={!isHcgaAdmin || editEmployee.status !== "inactive"} required={editEmployee.status === "inactive"} />
                      <small>{editEmployee.status === "inactive" ? "Tanggal ini tetap dihitung sebagai hari kerja. Setelahnya karyawan ditandai KR dan keluar dari roster berikutnya." : "Ubah Status Karyawan menjadi Nonaktif untuk mengisi tanggal kerja terakhir."}</small>
                    </label>
                    <label>
                      Jabatan
                      <select
                        value={editEmployee.position_id}
                        onChange={(e) =>
                          setEditEmployee({
                            ...editEmployee,
                            position_id: e.target.value,
                          })
                        }
                        disabled={!isHcgaAdmin}
                      >
                        {positions.map((x) => (
                          <option value={x.id} key={x.id}>
                            {x.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Lokasi
                      <select
                        value={editEmployee.work_location_id}
                        onChange={(e) =>
                          setEditEmployee({
                            ...editEmployee,
                            work_location_id: e.target.value,
                          })
                        }
                        disabled={!isHcgaAdmin}
                      >
                        {locations.map((x) => (
                          <option value={x.id} key={x.id}>
                            {x.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Status kerja
                      <select
                        value={editEmployee.employment_type_id}
                        onChange={(e) =>
                          setEditEmployee({
                            ...editEmployee,
                            employment_type_id: e.target.value,
                          })
                        }
                        disabled={!isHcgaAdmin}
                      >
                        {employmentTypes.map((x) => (
                          <option value={x.id} key={x.id}>
                            {x.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      PTKP
                      <select
                        value={editEmployee.ptkp_code}
                        onChange={(e) =>
                          setEditEmployee({
                            ...editEmployee,
                            ptkp_code: e.target.value,
                          })
                        }
                        disabled={!isHcgaAdmin}
                      >
                        <option>TK/0</option>
                        <option>K/0</option>
                        <option>K/1</option>
                        <option>K/2</option>
                        <option>K/3</option>
                      </select>
                    </label>
                    <label>Pendidikan terakhir<select value={editEmployee.education_level||""} onChange={e=>setEditEmployee({...editEmployee,education_level:e.target.value||null})} disabled={!isHcgaAdmin}><option value="">Belum diisi</option>{["SD","SMP","SMA/SMK","D1","D2","D3","D4","S1","S2","S3"].map(value=><option key={value}>{value}</option>)}</select></label>
                    <label>
                      Tanggal masuk
                      <input
                        type="date"
                        value={editEmployee.join_date || ""}
                        onChange={(e) =>
                          setEditEmployee({
                            ...editEmployee,
                            join_date: e.target.value || null,
                          })
                        }
                        disabled={!isHcgaAdmin}
                      />
                    </label>
                    <label>
                      Email kerja
                      <input
                        type="email"
                        value={editEmployee.work_email || ""}
                        onChange={(e) =>
                          setEditEmployee({
                            ...editEmployee,
                            work_email: e.target.value,
                          })
                        }
                        disabled={!isHcgaAdmin}
                      />
                    </label>
                  </div>
                  {isHcgaAdmin && editEmployee && (
                    <div className="program-exclusion-panel">
                      <div className="program-exclusion-head">
                        <div>
                          <b>Status program HR</b>
                          <small>Mengecualikan karyawan dari seleksi Assessment (30/60/90 hari, 3/6 bulan) dan program HR sejenis. Tidak memengaruhi Payroll.</small>
                        </div>
                        <label className="program-exclusion-switch">
                          <input
                            type="checkbox"
                            checked={Boolean(editEmployee.hr_program_excluded)}
                            disabled={savingProgramExclusion}
                            onChange={(e) => {
                              const enabled = e.target.checked;
                              if (!enabled) {
                                void saveProgramExclusion(false);
                              } else {
                                setEditEmployee({ ...editEmployee, hr_program_excluded: true });
                              }
                            }}
                          />
                          <span>{editEmployee.hr_program_excluded ? "Dikecualikan" : "Ikut program"}</span>
                        </label>
                      </div>
                      {editEmployee.hr_program_excluded && (
                        <div className="program-exclusion-reason">
                          <label>
                            Alasan pengecualian
                            <input
                              type="text"
                              value={programExclusionReason}
                              onChange={(e) => setProgramExclusionReason(e.target.value)}
                              placeholder="Contoh: Non-operasional, hanya ditempel untuk kategori penggajian"
                              disabled={savingProgramExclusion}
                            />
                          </label>
                          <button
                            type="button"
                            className="outline-action"
                            disabled={savingProgramExclusion}
                            onClick={() => void saveProgramExclusion(true)}
                          >
                            {savingProgramExclusion ? "Menyimpan" : "Simpan Alasan"}
                          </button>
                        </div>
                      )}
                      {programExclusionMessage && <div className="request-feedback">{programExclusionMessage}</div>}
                      {editEmployee.hr_program_excluded && editEmployee.hr_program_exclusion_set_at && (
                        <small className="program-exclusion-meta">Diatur {new Date(editEmployee.hr_program_exclusion_set_at).toLocaleString("id-ID")}</small>
                      )}
                    </div>
                  )}
                  {isHcgaAdmin && (
                    <>
                      <div className="history-note">
                        Setiap perubahan profil dan status akan tercatat
                        otomatis dalam riwayat audit.
                      </div>
                      <div className="modal-actions">
                        <button
                          type="button"
                          className="reject-button"
                          onClick={() => setSelectedEmployee(null)}
                        >
                          Batal
                        </button>
                        <button
                          className="approve-button"
                          disabled={submitting}
                        >
                          {submitting ? "Menyimpan" : "Simpan Perubahan"}
                        </button>
                      </div>
                    </>
                  )}
                </form>
              </div>
            )}
          </section>
        ) : activeTab === "Persetujuan" ? (
          <section className="workflow-page">
            <div className="employee-titlebar">
              <div>
                <p className="eyebrow">WORKFLOW  TAHAP 1</p>
                <h1>Antrean Persetujuan</h1>
                <p>
                  Keputusan terpusat dengan status dan jejak proses yang jelas.
                </p>
              </div>
            </div>
            <div className="workflow-summary">
              <article>
                <span>Menunggu keputusan</span>
                <strong>
                  {
                    requests.filter(
                      (r) =>
                        r.status === "submitted" || r.status === "in_review",
                    ).length + submittedProfiles.length
                  }
                </strong>
              </article>
              <article>
                <span>Disetujui</span>
                <strong>
                  {requests.filter((r) => r.status === "approved").length}
                </strong>
              </article>
              <article>
                <span>Ditolak</span>
                <strong>
                  {requests.filter((r) => r.status === "rejected").length}
                </strong>
              </article>
            </div>
            {requestMessage && (
              <div className="request-feedback">{requestMessage}</div>
            )}
            {(leaveWorkflow?.actionable_requests.length??0)>0&&<section className="leave-approval-section"><div className="section-heading compact"><div><p className="eyebrow">KEPUTUSAN ANDA</p><h2>Cuti & izin bawahan</h2></div><span>{leaveWorkflow?.actionable_count} menunggu</span></div>{leaveWorkflow?.actionable_requests.map(request=><article className="leave-approval-card" key={request.id}><div><b>{request.employee_no} · {request.requester_name}</b><span>{request.requester_position} · {request.request_no}</span><strong>{request.title} · {String(request.payload?.start_date)} – {String(request.payload?.end_date)}</strong><small>{String(request.payload?.days)} hari kerja · {request.details}</small></div><div><button className="approve-button" onClick={()=>setLeaveDecision({id:request.id,decision:"approved",note:"",takeover_reason:"",context:{employee_no:request.employee_no,requester_name:request.requester_name,request_no:request.request_no,title:request.title,start_date:String(request.payload?.start_date||""),end_date:String(request.payload?.end_date||""),days:String(request.payload?.days||""),details:request.details,isTakeover:false}})}>Setujui</button><button className="reject-button" onClick={()=>setLeaveDecision({id:request.id,decision:"rejected",note:"",takeover_reason:"",context:{employee_no:request.employee_no,requester_name:request.requester_name,request_no:request.request_no,title:request.title,start_date:String(request.payload?.start_date||""),end_date:String(request.payload?.end_date||""),days:String(request.payload?.days||""),details:request.details,isTakeover:false}})}>Tolak</button></div></article>)}</section>}
            {isHcgaAdmin&&(leaveWorkflow?.monitoring_requests.length??0)>0&&<details className="leave-monitoring"><summary>Monitoring HCGA · {leaveWorkflow?.monitoring_count} pengajuan berjalan</summary>{leaveWorkflow?.monitoring_requests.map(request=>{const monitorCtx={employee_no:request.employee_no,requester_name:request.requester_name,request_no:request.request_no,title:request.title,start_date:String(request.payload?.start_date||""),end_date:String(request.payload?.end_date||""),days:String(request.payload?.days||""),details:request.details,isTakeover:true};return<article key={request.id} className="leave-monitoring-row"><div><b>{request.employee_no} · {request.requester_name}</b><span>{request.request_no} · Menunggu {request.current_approver||"HCGA"}</span><strong>{request.title} · {String(request.payload?.start_date||"-")} – {String(request.payload?.end_date||"-")}</strong><small>{String(request.payload?.days||"-")} hari kerja{request.details?` · ${request.details}`:""}</small></div>{request.takeover_required&&<div className="leave-monitoring-actions"><button className="approve-button" onClick={()=>setLeaveDecision({id:request.id,decision:"approved",note:"",takeover_reason:"",context:monitorCtx})}>Setujui (ambil alih)</button><button className="reject-button" onClick={()=>setLeaveDecision({id:request.id,decision:"rejected",note:"",takeover_reason:"",context:monitorCtx})}>Tolak (ambil alih)</button></div>}</article>;})}</details>}
            {isHcgaAdmin&&<div className="profile-review-panel">
              <div className="account-head">
                <div><b>Verifikasi Profil Karyawan</b><small>{submittedProfiles.length} profil menunggu pemeriksaan HR</small></div>
                <span>Data kosong tetap dapat diverifikasi dan dilengkapi HR</span>
              </div>
              {submittedProfiles.length === 0 ? (
                <div className="empty-state"><b>Tidak ada profil menunggu verifikasi</b><span>Profil yang dikirim karyawan akan muncul di sini.</span></div>
              ) : submittedProfiles.map((profile) => {
                const suggestedMissing = [!profile.npwp_number && "npwp_number", !profile.bpjs_health && "bpjs_health", !profile.bpjs_employment && "bpjs_employment", !profile.bank_account_no && "bank_account_no"].filter(Boolean).join(", ");
                return <article className="profile-review-card" key={profile.employee_id}>
                  <div className="profile-review-title"><b>{profile.employee_no}  {profile.full_name}</b><span>{profile.position}  {profile.company}</span></div>
                  <div className="profile-review-data">
                    <span>Email pribadi<strong>{profile.personal_email || ""}</strong></span><span>Telepon<strong>{profile.mobile_phone || ""}</strong></span><span>NIK<strong>{profile.id_number || ""}</strong></span><span>NPWP<strong>{profile.npwp_number || ""}</strong></span><span>BPJS Kesehatan<strong>{profile.bpjs_health || ""}</strong></span><span>BPJS TK<strong>{profile.bpjs_employment || ""}</strong></span>
                  </div>
                  <div className="profile-review-inputs">
                    <label>Kolom yang masih kosong<input value={reviewMissing[profile.employee_id] ?? suggestedMissing} onChange={(e) => setReviewMissing((current) => ({ ...current, [profile.employee_id]: e.target.value }))} placeholder="Pisahkan dengan koma" /></label>
                    <label>Catatan HR<input value={reviewNotes[profile.employee_id] || ""} onChange={(e) => setReviewNotes((current) => ({ ...current, [profile.employee_id]: e.target.value }))} placeholder="Catatan verifikasi atau revisi" /></label>
                  </div>
                  <div className="profile-review-actions"><button className="approve-button" onClick={() => void reviewProfile(profile.employee_id, "verified_complete")}>Verifikasi Lengkap</button><button className="outline-action" onClick={() => void reviewProfile(profile.employee_id, "verified_incomplete")}>Verifikasi dengan Data Kosong</button><button className="reject-button" onClick={() => void reviewProfile(profile.employee_id, "revision_requested")}>Minta Revisi</button></div>
                </article>;
              })}
            </div>}
            {leaveDecision && (
              <div className="modal-backdrop">
                <div className="employee-modal leave-decision-modal">
                  <button type="button" className="modal-close" onClick={() => setLeaveDecision(null)}>×</button>
                  <p className="eyebrow">{leaveDecision.context.isTakeover ? "AMBIL ALIH KEPUTUSAN · HCGA" : "KEPUTUSAN CUTI/IZIN"}</p>
                  <h2>{leaveDecision.decision === "approved" ? "Setujui" : "Tolak"} pengajuan {leaveDecision.context.title || "cuti/izin"}</h2>
                  <div className="leave-decision-detail">
                    <p><b>{leaveDecision.context.employee_no} · {leaveDecision.context.requester_name}</b></p>
                    <p>{leaveDecision.context.request_no} · {leaveDecision.context.start_date} – {leaveDecision.context.end_date} · {leaveDecision.context.days} hari kerja</p>
                    {leaveDecision.context.details && <p className="muted">{leaveDecision.context.details}</p>}
                  </div>
                  <label>Catatan (opsional)<textarea rows={2} value={leaveDecision.note} onChange={(e) => setLeaveDecision((cur) => cur ? { ...cur, note: e.target.value } : cur)} /></label>
                  {leaveDecision.context.isTakeover && (
                    <label>Alasan ambil alih (wajib)<textarea rows={2} value={leaveDecision.takeover_reason} onChange={(e) => setLeaveDecision((cur) => cur ? { ...cur, takeover_reason: e.target.value } : cur)} placeholder="Contoh: atasan langsung tidak merespons 3 hari kerja" /></label>
                  )}
                  <div className="modal-actions">
                    <button type="button" className="reject-button" onClick={() => setLeaveDecision(null)}>Batal</button>
                    <button type="button" className="approve-button" disabled={requestSubmitting || (leaveDecision.context.isTakeover && !leaveDecision.takeover_reason.trim())} onClick={() => void submitLeaveDecision()}>{requestSubmitting ? "Memproses…" : "Konfirmasi"}</button>
                  </div>
                </div>
              </div>
            )}
            <div className="approval-list">
              {requests.length === 0 ? (
                <div className="empty-state">
                  <b>Belum ada pengajuan</b>
                  <span>Pengajuan dari ESS akan muncul di antrean ini.</span>
                </div>
              ) : (
                requests.filter(request=>request.type_code!=="LEAVE").map((request) => (
                  <article className="approval-card" key={request.id}>
                    <span className="service-icon">{request.icon_code}</span>
                    <div className="approval-main">
                      <div className="approval-meta">
                        <b>{request.request_no}</b>
                        <span>
                          {new Date(request.submitted_at).toLocaleDateString(
                            "id-ID",
                          )}
                        </span>
                      </div>
                      <h3>{request.title}</h3>
                      <p>
                        {request.requester_name}  {request.requester_position}
                      </p>
                      <small>
                        {request.type_name}  {request.details}
                      </small>
                    </div>
                    <div className="approval-side">
                      <em className={`request-status ${request.status}`}>
                        {request.status === "approved"
                          ? "Disetujui"
                          : request.status === "rejected"
                            ? "Ditolak"
                            : "Menunggu"}
                      </em>
                      {(request.status === "submitted" ||
                        request.status === "in_review") && (
                        <div>
                          <button
                            className="approve-button"
                            onClick={() =>
                              decideRequest(request.id, "approved")
                            }
                          >
                            Setujui
                          </button>
                          <button
                            className="reject-button"
                            onClick={() =>
                              decideRequest(request.id, "rejected")
                            }
                          >
                            Tolak
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                ))
              )}
            </div>
          </section>
        ) : activeTab === "Absensi" ? (
          <section className="attendance-page">
            <div className="employee-titlebar">
              <div>
                <p className="eyebrow">TAHAP 2  ABSENSI</p>
                <h1>
                  {attendanceSection === "shift"
                    ? "Pengaturan Shift"
                    : "Pengaturan Absensi"}
                </h1>
                <p>
                  {attendanceSection === "shift"
                    ? "Kelola jam kerja dan penugasan shift karyawan."
                    : "Kelola kalender, periode, koreksi, dan kebutuhan operasional absensi."}
                </p>
              </div>
              <button
                className="outline-action"
                onClick={() => setAttendanceSection("home")}
              >
                  Kembali ke Pusat Absensi
              </button>
            </div>
            <div className="work-period-context">
              <span>Periode operasional</span>
              <select value={workPeriodKey} onChange={(e) => applyWorkPeriod(e.target.value)}>
                <option value="">Pilih periode</option>
                {periodChoices.map((period) => <option key={period.key} value={period.key}>{period.label}</option>)}
              </select>
              <small>Absensi, kalender, koreksi, dan payroll mengikuti pilihan ini.</small>
            </div>
            <div className="attendance-import-card">
              <div><b>Impor Backup Absensi <span className="muted"> Engine V14.42.9</span></b><small>Cuti melahirkan, dispensasi, dan OFF khusus/tukar OFF tersedia sebagai status paid dan terhubung ke payroll.</small></div>
              <label className={`outline-action ${attendanceImporting?"disabled":""}`}>{attendanceImporting?"Mengimpor":"Pilih JSON / Catatan XLS"}<input type="file" accept="application/json,.json,.xls,.xlsx,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden disabled={attendanceImporting} onChange={event=>void importAttendanceBackup(event.target.files?.[0])}/></label>
            </div>
            {attendanceMessage && (
              <div className="request-feedback">{attendanceMessage}</div>
            )}
            {attendanceSection === "report" && (
              <>
                <div className="report-toolbar">
                  <div className="segmented">
                    <button
                      className={reportMode === "daily" ? "active" : ""}
                      onClick={() => setReportMode("daily")}
                    >
                      Per Hari
                    </button>
                    <button
                      className={reportMode === "monthly" ? "active" : ""}
                      onClick={() => setReportMode("monthly")}
                    >
                      Per Bulan
                    </button>
                  </div>
                  {reportMode === "daily" ? (
                    <input
                      type="date"
                      value={attendanceDate}
                      onChange={(e) => setAttendanceDate(e.target.value)}
                    />
                  ) : (
                    <input
                      type="month"
                      value={reportMonth}
                      onChange={(e) => setReportMonth(e.target.value)}
                    />
                  )}
                  <select
                    value={reportEmployee}
                    onChange={(e) => setReportEmployee(e.target.value)}
                  >
                    <option value="all">Semua karyawan</option>
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.employee_no}  {e.full_name}
                      </option>
                    ))}
                  </select>
                  <button className="outline-action" onClick={exportAttendance}>
                    Unduh CSV
                  </button>
                </div>
                <div className="workflow-summary attendance-summary-inline admin-attendance-summary">
                  <article><span>Total kehadiran</span><strong>{visibleAttendanceSummary.total}</strong></article>
                  <article><span>Hadir tepat waktu</span><strong>{visibleAttendanceSummary.present}</strong></article>
                  <article><span>Terlambat</span><strong>{visibleAttendanceSummary.late}</strong></article>
                  <article><span>Dinas luar</span><strong>{visibleAttendanceSummary.duty}</strong></article>
                  <article><span>Izin/cuti/sakit</span><strong>{visibleAttendanceSummary.leave}</strong></article>
                  <article><span>Absen</span><strong>{visibleAttendanceSummary.absent}</strong></article>
                </div>
                <div className="employee-panel">
                  <div className="employee-table-wrap">
                    <table className="employee-table attendance-report">
                      <thead>
                        <tr>
                          <th>Tanggal</th>
                          <th>Karyawan</th>
                          <th>Penanda</th>
                          <th>Lokasi</th>
                          <th>Shift</th>
                          <th>Masuk</th>
                          <th>Keluar</th>
                          <th>Terlambat</th>
                          <th>Pulang cepat</th>
                          <th>Jam Kerja</th>
                          <th>Status</th>
                          <th>Koreksi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleAttendance.map((row) => (
                          <tr key={`${row.id}-${row.attendance_date}`}>
                            <td>
                              {new Date(
                                row.attendance_date + "T00:00:00",
                              ).toLocaleDateString("id-ID")}
                            </td>
                            <td>
                              <b>{row.full_name}</b>
                              <span>{row.employee_no}</span>
                            </td>
                            <td>{row.employee_marker?<em className={`attendance-pill ${row.employee_marker.toLowerCase()}`}>{row.employee_marker}</em>:""}</td>
                            <td>{row.work_location}</td>
                            <td>{row.shift_code}</td>
                            <td>
                              {row.first_in
                                ? new Date(row.first_in).toLocaleTimeString(
                                    "id-ID",
                                    { hour: "2-digit", minute: "2-digit" },
                                  )
                                : ""}
                            </td>
                            <td>
                              {row.last_out
                                ? new Date(row.last_out).toLocaleTimeString(
                                    "id-ID",
                                    { hour: "2-digit", minute: "2-digit" },
                                  )
                                : ""}
                            </td>
                            <td>{row.late_minutes} mnt</td>
                            <td>{row.early_leave_minutes} mnt</td>
                            <td>
                              {Math.floor(row.worked_minutes / 60)}j{" "}
                              {row.worked_minutes % 60}m
                            </td>
                            <td>
                              <em className={`attendance-pill ${row.status}`}>
                                {row.status==="duty_outside"?"DL  Dinas Luar":row.status}
                              </em>
                            </td>
                            <td><button type="button" className="outline-action compact" onClick={()=>openAdminAttendanceCorrection(row)}>{row.late_minutes>0?"Koreksi / Jadikan DL":"Koreksi Kehadiran"}</button></td>
                          </tr>
                        ))}
                        {!visibleAttendance.length && (
                          <tr>
                            <td colSpan={12} className="table-empty">
                              Belum ada data pada periode ini.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
            {attendanceSection === "shift" && (
              <div className="schedule-workspace">
                <div className="settings-card schedule-recalculate-banner">
                  <div><b>Perbarui hasil absensi dari jadwal terbaru</b><span>Menghitung ulang terlambat, pulang awal, dan jam kerja. Data mesin, jam masukkeluar, serta input manual tidak dihapus.</span></div>
                  <button type="button" className="primary-action" disabled={submitting} onClick={recalculateAttendanceFromSchedule}>{submitting?"Memproses...":"Proses Ulang Absensi"}</button>
                </div>
                <nav className="icon-tabs" aria-label="Bagian Pengaturan Shift">
                  {([['times','Jam Kerja','navy','⏰'],['patterns','Pola Shift Mingguan','amber','📅'],['placement','Penempatan Shift','green','👤'],['override','Jadwal Khusus','purple','🗓️']] as const).map(([key,label,tone,icon])=><button type="button" key={key} aria-label={label} className={`icon-tab${shiftWorkspaceTab===key?' active':''}`} onClick={()=>setShiftWorkspaceTab(key)}><span className={`icon-tab-circle ${tone}`} aria-hidden="true">{icon}</span><span className="icon-tab-tooltip">{label}</span></button>)}
                </nav>
              {shiftWorkspaceTab==="times"&&<div className="settings-layout">
                <section className="settings-card">
                  <div className="settings-head">
                    <div>
                       <h2>Master Jam Kerja</h2>
                       <p>Kode jam masukpulang yang digunakan di dalam pola shift.</p>
                    </div>
                    <button
                      className="primary-action"
                      onClick={() => setShiftModal(true)}
                    >
                       + Jam Kerja
                    </button>
                  </div>
                  {shifts.filter((s) => s.is_active).map((s) => (
                    <article className="shift-row" key={s.id}>
                      <span>
                        <b>{s.logical_code || s.code}</b>
                        <small>{s.name}</small>
                      </span>
                      <strong>
                        {s.start_time.slice(0, 5)}{s.end_time.slice(0, 5)}
                      </strong>
                      <em>
                        Toleransi {s.late_tolerance_minutes} mnt  Istirahat{" "}
                        {s.break_minutes} mnt
                      </em>
                      <i className={s.is_active ? "active" : ""}>
                        {s.is_active ? "Aktif" : "Nonaktif"}
                      </i>
                      <button type="button" className="outline-action compact" onClick={() => openShiftEdit(s)}>Edit</button>
                    </article>
                  ))}
                </section>
                 <div className="settings-card assignment-form">
                   <div className="settings-head"><div><h2>Prinsip Jadwal</h2><p>Jam kerja bukan lagi penempatan langsung ke karyawan.</p></div></div>
                   <div className="schedule-priority"><b>1. Jadwal Khusus</b><span>Menggantikan jadwal hanya pada tanggal/rentang tertentu.</span><b>2. Pola Mingguan</b><span>Berulang otomatis setiap SeninMinggu.</span><b>3. Kalender</b><span>Hari libur perusahaan menjadi OFF jika tidak ada override.</span></div>
                 </div>
                 <form style={{display:'none'}}
                  className="settings-card assignment-form"
                  onSubmit={assignShift}
                >
                  <div className="settings-head">
                    <div>
                      <h2>Penugasan Shift</h2>
                      <p>Tetapkan shift efektif per karyawan.</p>
                    </div>
                  </div>
                  <label>
                    Karyawan
                    <select
                      required
                      value={assignment.employee_id}
                      onChange={(e) =>
                        setAssignment({
                          ...assignment,
                          employee_id: e.target.value,
                        })
                      }
                    >
                      <option value="">Pilih karyawan</option>
                      {employees
                        .filter((e) => e.status === "active")
                        .map((e) => (
                          <option key={e.id} value={e.id}>
                            {e.employee_no}  {e.full_name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    Shift
                    <select
                      required
                      value={assignment.shift_id}
                      onChange={(e) =>
                        setAssignment({
                          ...assignment,
                          shift_id: e.target.value,
                        })
                      }
                    >
                      <option value="">Pilih shift</option>
                      {shifts
                        .filter((s) => s.is_active)
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.code}  {s.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    Kalender kerja
                    <select
                      required
                      value={assignment.calendar_id}
                      onChange={(e) =>
                        setAssignment({
                          ...assignment,
                          calendar_id: e.target.value,
                        })
                      }
                    >
                      <option value="">Pilih kalender</option>
                      {calendars
                        .filter((c) => c.is_active)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    Efektif mulai
                    <input
                      type="date"
                      required
                      value={assignment.effective_from}
                      onChange={(e) =>
                        setAssignment({
                          ...assignment,
                          effective_from: e.target.value,
                        })
                      }
                    />
                  </label>
                  <button className="login-button" disabled={submitting}>
                    Simpan Penugasan
                  </button>
                 </form>
               </div>}
               {shiftWorkspaceTab==="patterns"&&<div className="settings-layout">
                 <form className="settings-card" onSubmit={saveWeeklyPattern}>
                   <div className="settings-head"><div><h2>Buat Pola Shift</h2><p>Susun jadwal SeninMinggu yang berulang otomatis.</p></div></div>
                   <div className="form-grid"><label>Kode<input required value={patternForm.code} onChange={e=>setPatternForm({...patternForm,code:e.target.value.toUpperCase()})}/></label><label>Nama pola<input required value={patternForm.name} onChange={e=>setPatternForm({...patternForm,name:e.target.value})}/></label><label className="full-field">Keterangan<input value={patternForm.description} onChange={e=>setPatternForm({...patternForm,description:e.target.value})}/></label></div>
                   <div className="weekly-pattern-grid">{patternForm.days.map((day,index)=><div className="weekly-day" key={day.weekday}><b>{['Senin','Selasa','Rabu','Kamis','Jumat','Sabtu','Minggu'][index]}</b><label><input type="checkbox" checked={day.is_off} onChange={e=>setPatternForm({...patternForm,days:patternForm.days.map(item=>item.weekday===day.weekday?{...item,is_off:e.target.checked,shift_id:e.target.checked?'':item.shift_id}:item)})}/> OFF</label>{!day.is_off&&<select required value={day.shift_id} onChange={e=>setPatternForm({...patternForm,days:patternForm.days.map(item=>item.weekday===day.weekday?{...item,shift_id:e.target.value}:item)})}><option value="">Pilih jam kerja</option>{shifts.filter(s=>s.is_active&&!s.is_off).map(s=><option key={s.id} value={s.id}>{s.logical_code||s.code}  {s.start_time.slice(0,5)}{s.end_time.slice(0,5)}</option>)}</select>}</div>)}</div>
                   <button className="login-button" disabled={submitting}>Simpan Pola Mingguan</button>
                 </form>
                 <section className="settings-card"><div className="settings-head"><div><h2>Pola Tersimpan</h2><p>Ringkasan jadwal berulang yang siap ditempatkan.</p></div></div>{weeklyPatterns.map(pattern=><article className="pattern-summary" key={pattern.id}><b>{pattern.code}  {pattern.name}</b><small>{pattern.description||'Tanpa keterangan'}</small><div>{[1,2,3,4,5,6,7].map((weekday,index)=>{const day=weeklyPatternDays.find(item=>item.pattern_id===pattern.id&&item.weekday===weekday);const time=shifts.find(item=>item.id===day?.shift_id);return <span key={weekday}><i>{['Sen','Sel','Rab','Kam','Jum','Sab','Min'][index]}</i>{day?.is_off?'OFF':time?.logical_code||time?.code||''}</span>})}</div></article>)}{!weeklyPatterns.length&&<p className="table-empty">Belum ada pola mingguan.</p>}</section>
               </div>}
               {(shiftWorkspaceTab==="placement"||shiftWorkspaceTab==="override")&&<div className="settings-layout">
                 <section className="settings-card"><div className="settings-head"><div><h2>Pilih Karyawan</h2><p>Bisa satu, beberapa, atau seluruh karyawan aktif.</p></div><button type="button" className="outline-action compact" onClick={()=>setSelectedScheduleEmployees(selectedScheduleEmployees.length===activeScheduleEmployees.length?[]:activeScheduleEmployees.map(e=>e.id))}>{selectedScheduleEmployees.length===activeScheduleEmployees.length?'Kosongkan':'Pilih semua'}</button></div><div className="employee-check-grid">{activeScheduleEmployees.map(employee=><label key={employee.id}><input type="checkbox" checked={selectedScheduleEmployees.includes(employee.id)} onChange={()=>toggleScheduleEmployee(employee.id)}/><span><b>{employee.employee_no}</b>{employee.full_name}</span></label>)}</div></section>
                 {shiftWorkspaceTab==="placement"?<form className="settings-card assignment-form" onSubmit={assignWeeklyPattern}><div className="settings-head"><div><h2>Tempatkan Pola Shift</h2><p>{selectedScheduleEmployees.length} karyawan dipilih.</p></div></div><label>Pola mingguan<select required value={patternPlacement.pattern_id} onChange={e=>setPatternPlacement({...patternPlacement,pattern_id:e.target.value})}><option value="">Pilih pola</option>{weeklyPatterns.filter(p=>p.is_active).map(p=><option key={p.id} value={p.id}>{p.code}  {p.name}</option>)}</select></label><label>Kalender kerja<select value={patternPlacement.calendar_id} onChange={e=>setPatternPlacement({...patternPlacement,calendar_id:e.target.value})}><option value="">Kalender perusahaan</option>{calendars.filter(c=>c.is_active).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Efektif mulai<input required type="date" value={patternPlacement.effective_from} onChange={e=>setPatternPlacement({...patternPlacement,effective_from:e.target.value})}/></label><label>Efektif sampai (opsional)<input type="date" min={patternPlacement.effective_from} value={patternPlacement.effective_until} onChange={e=>setPatternPlacement({...patternPlacement,effective_until:e.target.value})}/></label><button className="login-button" disabled={submitting}>Terapkan Pola Shift</button></form>:
                 <form className="settings-card assignment-form" onSubmit={saveScheduleOverride}><div className="settings-head"><div><h2>Jadwal Khusus</h2><p>Mengganti pola mingguan hanya pada tanggal yang dipilih.</p></div></div><label>Dari tanggal<input required type="date" value={scheduleOverride.start_date} onChange={e=>setScheduleOverride({...scheduleOverride,start_date:e.target.value,end_date:e.target.value>scheduleOverride.end_date?e.target.value:scheduleOverride.end_date})}/></label><label>Sampai tanggal<input required type="date" min={scheduleOverride.start_date} value={scheduleOverride.end_date} onChange={e=>setScheduleOverride({...scheduleOverride,end_date:e.target.value})}/></label><label className="shift-recalc-check"><input type="checkbox" checked={scheduleOverride.is_off} onChange={e=>setScheduleOverride({...scheduleOverride,is_off:e.target.checked,shift_id:e.target.checked?'':scheduleOverride.shift_id})}/> Jadikan OFF</label>{!scheduleOverride.is_off&&<label>Jam kerja pengganti<select required value={scheduleOverride.shift_id} onChange={e=>setScheduleOverride({...scheduleOverride,shift_id:e.target.value})}><option value="">Pilih jam kerja</option>{shifts.filter(s=>s.is_active&&!s.is_off).map(s=><option key={s.id} value={s.id}>{s.logical_code||s.code}  {s.start_time.slice(0,5)}{s.end_time.slice(0,5)}</option>)}</select></label>}<label>Alasan<textarea required minLength={5} value={scheduleOverride.reason} onChange={e=>setScheduleOverride({...scheduleOverride,reason:e.target.value})}/></label><button className="login-button" disabled={submitting}>Simpan Jadwal Khusus</button></form>}
               </div>}
               {(shiftWorkspaceTab==="placement"&&patternAssignments.length>0)&&<section className="settings-card schedule-history"><div className="settings-head"><div><h2>Riwayat Penempatan</h2><p>Penempatan terakhir tersimpan dan dapat diaudit.</p></div></div>{patternAssignments.slice(0,20).map(row=><article key={row.id}><b>{employees.find(e=>e.id===row.employee_id)?.full_name||row.employee_id}</b><span>{weeklyPatterns.find(p=>p.id===row.pattern_id)?.name||'Pola'}</span><small>{row.effective_from} s.d. {row.effective_until||'seterusnya'}</small></article>)}</section>}
               {(shiftWorkspaceTab==="override"&&scheduleOverrides.length>0)&&<section className="settings-card schedule-history"><div className="settings-head"><div><h2>Riwayat Jadwal Khusus</h2><p>Override terbaru berada paling atas.</p></div></div>{scheduleOverrides.slice(0,20).map(row=><article key={row.id}><b>{employees.find(e=>e.id===row.employee_id)?.full_name||row.employee_id}</b><span>{row.is_off?'OFF':shifts.find(s=>s.id===row.shift_id)?.name||'Jam kerja'}</span><small>{row.start_date} s.d. {row.end_date}  {row.reason}</small></article>)}</section>}
              </div>
            )}
            {attendanceSection === "settings" && (
              <div className="settings-grid">
                <section className="settings-card">
                  <div className="settings-head">
                    <div>
                      <h2>Kalender Kerja</h2>
                      <p>Hari kerja berdasarkan lokasi.</p>
                    </div>
                  </div>
                  {calendars.map((c) => (
                    <article className="simple-setting" key={c.id}>
                      <span>
                        <b>{c.code}</b>
                        <small>{c.name}</small>
                      </span>
                      <em>
                        Mulai{" "}
                        {new Date(
                          c.effective_from + "T00:00:00",
                        ).toLocaleDateString("id-ID")}
                      </em>
                    </article>
                  ))}
                </section>
                <section className="settings-card">
                  <div className="settings-head">
                    <div>
                      <h2>Periode Absensi</h2>
                      <p>Setiap periode dibuka otomatis membuat periode payroll, OFF, libur nasional, dan cuti bersama.</p>
                    </div>
                    {isHcgaAdmin && (
                      <button className="primary-action" onClick={() => setPeriodModal(true)}>
                        + Buka Periode
                      </button>
                    )}
                  </div>
                  {monthlyPeriodOptions.map((p) => (
                    <article className="simple-setting" key={p.value}>
                      <span>
                        <b>{p.label}</b>
                        <small>
                          {p.startDate} s.d. {p.endDate}
                        </small>
                      </span>
                      <i className={p.opened ? "opened" : p.eligible ? "ready" : "locked"}>{p.status}</i>
                    </article>
                  ))}
                </section>
                <section className="settings-card operational-calendar-card">
                  <div className="settings-head">
                    <div>
                      <h2>Kalender Periode</h2>
                      <p>Lihat hari kerja, OFF, libur nasional, dan cuti bersama pada periode aktif.</p>
                    </div>
                    <select value={selectedPeriodId} onChange={(e) => void loadOperationalCalendar(e.target.value)}>
                      <option value="">Pilih periode</option>
                      {periods.map((p) => <option value={p.id} key={p.id}>{formatPeriodLabel(p.start_date, p.end_date)}</option>)}
                    </select>
                  </div>
                  {selectedPeriodId ? (
                    <div className="employee-table-wrap">
                      <table className="employee-table calendar-table">
                        <thead><tr><th>Tanggal</th><th>Perusahaan</th><th>Jenis Hari</th><th>Dibayar</th><th>Keterangan</th></tr></thead>
                        <tbody>
                          {operationalDays.map((day) => <tr key={day.id}><td>{new Date(day.work_date + "T00:00:00").toLocaleDateString("id-ID",{weekday:"short",day:"2-digit",month:"short",year:"numeric"})}</td><td>{day.company_code}</td><td><em className={`day-type ${day.day_type}`}>{day.day_type.replaceAll("_"," ")}</em></td><td>{day.is_payable_day ? "Ya" : "Tidak"}</td><td>{day.notes || ""}</td></tr>)}
                          {!operationalDays.length && <tr><td colSpan={5} className="table-empty">Kalender belum terbentuk untuk periode ini.</td></tr>}
                        </tbody>
                      </table>
                    </div>
                  ) : <p className="empty-setting">Pilih periode untuk menampilkan kalender.</p>}
                </section>
                <section className="settings-card settings-menu">
                  <h2>Menu terkait Absensi</h2>
                  <button onClick={() => setAttendanceSection("shift")}>
                    Penugasan shift karyawan <b></b>
                  </button>
                  <button onClick={() => setAttendanceSection("report")}>
                    Laporan keterlambatan <b></b>
                  </button>
                  <button onClick={() => setActiveTab("Persetujuan")}>
                    Koreksi & approval <b></b>
                  </button>
                  <button onClick={() => setAttendanceSection("report")}>
                    Ekspor data payroll <b></b>
                  </button>
                </section>
              </div>
            )}
            {manualModal && (
              <div
                className="modal-backdrop"
                onMouseDown={closeManualAttendance}
              >
                <form
                  className="employee-modal"
                  onSubmit={saveManualAttendance}
                  onMouseDown={(e) => e.stopPropagation()}
                >
                  <div className="modal-heading">
                    <div>
                      <p className="eyebrow">KOREKSI TERKONTROL</p>
                      <h2>Input Absensi Manual</h2>
                    </div>
                    <button type="button" onClick={closeManualAttendance} aria-label="Tutup">×</button>
                  </div>
                  {manualSuccess&&<div className="manual-success-banner" role="status">S {manualSuccess}</div>}
                  {!manualSuccess&&attendanceMessage&&<div className="manual-error-banner" role="alert">! {attendanceMessage}</div>}
                  <div className={`manual-existing-banner ${manualExisting?"found":"empty"}`}><b>{manualLoading?"Memuat nilai sebelumnya...":manualExisting?"Nilai absensi sebelumnya ditemukan":"Belum ada nilai absensi pada tanggal ini"}</b>{manualExisting&&<span>Masuk {manualExisting.first_in?new Date(manualExisting.first_in).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"}):""}  Pulang {manualExisting.last_out?new Date(manualExisting.last_out).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"}):""}  {manualExisting.status}</span>}</div>
                  <div className="form-grid">
                    <label>
                      Karyawan
                      <select
                        value={manualEntry.employee_id}
                        onChange={(e) =>
                          setManualEntry({
                            ...manualEntry,
                            employee_id: e.target.value,
                            first_in:"",last_out:"",status:"present",reason:"",duty_in:false,duty_out:false,
                          })
                        }
                        required
                      >
                        <option value="">Pilih karyawan</option>
                        {employees
                          .filter((e) => e.status !== "inactive")
                          .map((e) => (
                            <option value={e.id} key={e.id}>
                              {e.employee_no}  {e.full_name}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label>Tanggal mulai<input type="date" value={manualEntry.attendance_date} onChange={(e)=>setManualEntry({...manualEntry,attendance_date:e.target.value,end_date:e.target.value})} required/></label>
                    <label>Tanggal selesai<input type="date" min={manualEntry.attendance_date} value={manualEntry.end_date} onChange={e=>setManualEntry({...manualEntry,end_date:e.target.value})} required/></label>
                    <label>
                      Status
                      <select
                        value={manualEntry.status}
                        onChange={(e) => { const status=e.target.value; setManualEntry({...manualEntry,status,reason:status==="duty_outside"?"Dinas luar pagi  jam fingerprint dipertahankan  terlambat dibebaskan":manualEntry.reason}) }}
                      >
                        <option value="present">Hadir</option>
                        <option value="late">Terlambat</option>
                        <option value="sick">Sakit</option>
                        <option value="permit">Izin</option>
                        <option value="duty_outside">DL / Dinas Luar  hadir & bebas terlambat</option>
                        <option value="leave">Cuti Tahunan  paid</option>
                        <option value="maternity_leave">Cuti Melahirkan  paid</option>
                        <option value="dispensation">Dispensasi  paid</option>
                        <option value="paid_off">OFF Khusus / Tukar OFF  paid</option>
                        <option value="absent">Absen</option>
                      </select>
                    </label>
                    <label>
                      Jam masuk
                      <input
                        type="time"
                        value={manualEntry.first_in}
                        onChange={(e) =>
                          setManualEntry({
                            ...manualEntry,
                            first_in: e.target.value,
                          })
                        }
                      />
                      <span className="manual-duty-check"><input type="checkbox" checked={manualEntry.duty_in} onChange={e=>setManualEntry({...manualEntry,duty_in:e.target.checked})}/> Dinas pada jam masuk</span>
                    </label>
                    <label>
                      Jam keluar
                      <input
                        type="time"
                        value={manualEntry.last_out}
                        onChange={(e) =>
                          setManualEntry({
                            ...manualEntry,
                            last_out: e.target.value,
                          })
                        }
                      />
                      <span className="manual-duty-check"><input type="checkbox" checked={manualEntry.duty_out} onChange={e=>setManualEntry({...manualEntry,duty_out:e.target.checked})}/> Dinas pada jam pulang</span>
                    </label>
                    <label className="full-field">
                      Alasan
                      <textarea
                        rows={3}
                        value={manualEntry.reason}
                        onChange={(e) =>
                          setManualEntry({
                            ...manualEntry,
                            reason: e.target.value,
                          })
                        }
                        required
                        minLength={5}
                      />
                    </label>
                  </div>
                  <div className="modal-actions">
                    <button
                      type="button"
                      className="reject-button"
                      onClick={closeManualAttendance}
                    >
                      Batal
                    </button>
                    <button className="approve-button" disabled={submitting}>
                      {submitting ? "Menyimpan" : "Simpan Absensi"}
                    </button>
                  </div>
                </form>
              </div>
            )}
            {periodModal && (
              <div className="modal-backdrop" onMouseDown={() => setPeriodModal(false)}>
                <form className="employee-modal" onSubmit={openOperationalPeriod} onMouseDown={(e) => e.stopPropagation()}>
                  <div className="modal-heading"><div><p className="eyebrow">ABSENSI + PAYROLL</p><h2>Buka Periode Operasional</h2></div><button type="button" onClick={() => setPeriodModal(false)} aria-label="Tutup">×</button></div>
                  <p className="policy-note">Pilih bulan payroll. Sistem otomatis menetapkan tanggal 26 bulan sebelumnya sampai tanggal 25, lalu membentuk absensi, payroll, Minggu OFF, dan tanggal merah.</p>
                  <div className="form-grid">
                    <label className="full-field">Bulan periode
                      <select required value={newPeriodMonth} onChange={(e) => setNewPeriodMonth(e.target.value)}>
                        {monthlyPeriodOptions.map((period) => <option key={period.value} value={period.value} disabled={!period.eligible && !period.opened}>{period.label}  {period.status}</option>)}
                      </select>
                    </label>
                    {selectedNewPeriod && <div className={`period-preview full-field ${selectedNewPeriod.opened ? "opened" : selectedNewPeriod.eligible ? "ready" : "locked"}`}><b>{selectedNewPeriod.label}</b><span>{selectedNewPeriod.startDate} s.d. {selectedNewPeriod.endDate}</span><em>{selectedNewPeriod.status}</em></div>}
                  </div>
                  <div className="modal-actions"><button type="button" className="reject-button" onClick={() => setPeriodModal(false)}>Batal</button><button className="approve-button" disabled={submitting || !selectedNewPeriod?.eligible || selectedNewPeriod?.opened}>{submitting ? "Membuka" : selectedNewPeriod?.opened ? "Sudah Dibuka" : "Buka Periode"}</button></div>
                </form>
              </div>
            )}
            {shiftModal && (
              <div
                className="modal-backdrop"
                onMouseDown={() => setShiftModal(false)}
              >
                <form
                  className="employee-modal"
                  onSubmit={createShift}
                  onMouseDown={(e) => e.stopPropagation()}
                >
                  <div className="modal-heading">
                    <div>
                      <p className="eyebrow">PENGATURAN</p>
                      <h2>Tambah Shift</h2>
                    </div>
                    <button type="button" onClick={() => setShiftModal(false)} aria-label="Tutup">×</button>
                  </div>
                  <div className="form-grid">
                    <label>
                      Kode
                      <input
                        required
                        value={newShift.code}
                        onChange={(e) =>
                          setNewShift({
                            ...newShift,
                            code: e.target.value.toUpperCase(),
                          })
                        }
                      />
                    </label>
                    <label>
                      Nama shift
                      <input
                        required
                        value={newShift.name}
                        onChange={(e) =>
                          setNewShift({ ...newShift, name: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      Jam masuk
                      <input
                        type="time"
                        required
                        value={newShift.start_time}
                        onChange={(e) =>
                          setNewShift({
                            ...newShift,
                            start_time: e.target.value,
                          })
                        }
                      />
                    </label>
                    <label>
                      Jam keluar
                      <input
                        type="time"
                        required
                        value={newShift.end_time}
                        onChange={(e) =>
                          setNewShift({ ...newShift, end_time: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      Toleransi terlambat
                      <input
                        type="number"
                        min="0"
                        value={newShift.late_tolerance_minutes}
                        onChange={(e) =>
                          setNewShift({
                            ...newShift,
                            late_tolerance_minutes: Number(e.target.value),
                          })
                        }
                      />
                    </label>
                    <label>
                      Istirahat (menit)
                      <input
                        type="number"
                        min="0"
                        value={newShift.break_minutes}
                        onChange={(e) =>
                          setNewShift({
                            ...newShift,
                            break_minutes: Number(e.target.value),
                          })
                        }
                      />
                    </label>
                  </div>
                  <div className="modal-actions">
                    <button
                      type="button"
                      className="reject-button"
                      onClick={() => setShiftModal(false)}
                    >
                      Batal
                    </button>
                    <button className="approve-button" disabled={submitting}>
                      Simpan Shift
                    </button>
                  </div>
                </form>
              </div>
            )}
            {editingShift && (
              <div className="modal-backdrop" onMouseDown={() => setEditingShift(null)}>
                <form className="employee-modal" onSubmit={updateShift} onMouseDown={(e) => e.stopPropagation()}>
                  <div className="modal-heading">
                    <div><p className="eyebrow">VERSI SHIFT</p><h2>Perbarui {editingShift.logical_code || editingShift.code}</h2></div>
                    <button type="button" onClick={() => setEditingShift(null)} aria-label="Tutup">×</button>
                  </div>
                  <p className="shift-version-note">Perubahan berlaku mulai tanggal yang dipilih. Data sebelum tanggal tersebut tetap memakai jam shift lama.</p>
                  <div className="form-grid">
                    <label>Nama shift<input required value={shiftEdit.name} onChange={(e) => setShiftEdit({...shiftEdit, name:e.target.value})}/></label>
                    <label>Tanggal mulai berlaku<input required type="date" value={shiftEdit.effective_from} onChange={(e) => setShiftEdit({...shiftEdit, effective_from:e.target.value})}/></label>
                    <label>Jam masuk<input required type="time" value={shiftEdit.start_time} onChange={(e) => setShiftEdit({...shiftEdit, start_time:e.target.value})}/></label>
                    <label>Jam keluar<input required type="time" value={shiftEdit.end_time} onChange={(e) => setShiftEdit({...shiftEdit, end_time:e.target.value})}/></label>
                    <label>Toleransi terlambat (menit)<input required type="number" min="0" value={shiftEdit.late_tolerance_minutes} onChange={(e) => setShiftEdit({...shiftEdit, late_tolerance_minutes:Number(e.target.value)})}/></label>
                    <label>Istirahat (menit)<input required type="number" min="0" value={shiftEdit.break_minutes} onChange={(e) => setShiftEdit({...shiftEdit, break_minutes:Number(e.target.value)})}/></label>
                    <label className="full-field shift-recalc-check"><input type="checkbox" checked={shiftEdit.recalculate_existing} onChange={(e) => setShiftEdit({...shiftEdit, recalculate_existing:e.target.checked})}/> Hitung ulang laporan kehadiran pada rentang berikut</label>
                    {shiftEdit.recalculate_existing && <><label>Dari tanggal<input required type="date" value={shiftEdit.recalculate_from} onChange={(e) => setShiftEdit({...shiftEdit, recalculate_from:e.target.value})}/></label><label>Sampai tanggal<input required type="date" value={shiftEdit.recalculate_to} onChange={(e) => setShiftEdit({...shiftEdit, recalculate_to:e.target.value})}/></label></>}
                  </div>
                  <div className="modal-actions"><button type="button" className="reject-button" onClick={() => setEditingShift(null)}>Batal</button><button className="approve-button" disabled={submitting}>{submitting?"Menyimpan":"Simpan Perubahan"}</button></div>
                </form>
              </div>
            )}
          </section>
        ) : activeTab === "Akun" ? (
          <section className="accounts-page">
            <div className="employee-titlebar">
              <div>
                <p className="eyebrow">AKSES & KEAMANAN</p>
                <h1>Manajemen Akun</h1>
                <p>
                  Kontrol status akun, peran, dan keterhubungan profil karyawan.
                </p>
              </div>
              <div className="title-actions">
                <button className="outline-action" onClick={changeDashboardGreeting}>Preferensi sapaan</button>
                <button className="primary-action" onClick={() => setAccountModal(true)}>
                  + Tambah Akun
                </button>
              </div>
            </div>
            {requestMessage && (
              <div className="request-feedback">{requestMessage}</div>
            )}
            <div className="account-toolbar">
              <input value={accountSearch} onChange={(event) => setAccountSearch(event.target.value)} placeholder="Cari nama, email, Employee ID, atau fingerprint" />
              <select value={accountLinkFilter} onChange={(event) => setAccountLinkFilter(event.target.value as "all" | "linked" | "unlinked")}><option value="all">Semua keterhubungan</option><option value="linked">Sudah terhubung</option><option value="unlinked">Belum terhubung</option></select>
            </div>
            <div className="account-panel">
              <div className="account-head">
                <b>{visibleAccounts.length} dari {accounts.length} akun</b>
                <span>Keterhubungan akun menggunakan Employee ID master</span>
              </div>
              {visibleAccounts.map((account) => (
                <article key={account.user_id}>
                  <span className="account-avatar">
                    {(account.employee_name || account.full_name)
                      .slice(0, 2)
                      .toUpperCase()}
                  </span>
                  <div>
                    <b>{account.employee_name || account.full_name}</b>
                    <small>
                      {account.employee_no || "Belum terhubung"} {" "}
                      {account.email}
                    </small>
                    {account.employee_no && <small>Fingerprint: {account.fingerprint_no || "Belum terhubung"}</small>}
                    <em>{account.roles}</em>
                    {account.employee_id && account.biodata_work_email && account.email.toLowerCase()!==account.biodata_work_email.toLowerCase() && (
                      <small className="account-email-mismatch">Tidak sama dengan email biodata ({account.biodata_work_email})</small>
                    )}
                  </div>
                  {!account.employee_id ? (
                    <div className="identity-link-controls">
                      <select value={accountEmployeeLinks[account.user_id] || ""} onChange={(e)=>setAccountEmployeeLinks((current)=>({...current,[account.user_id]:e.target.value}))}>
                        <option value="">Pilih karyawan</option>
                        {employees.filter((employee)=>employee.status!=="inactive"&&!accounts.some((row)=>row.employee_id===employee.id)).map((employee)=><option key={employee.id} value={employee.id}>{employee.employee_no}  {employee.full_name}</option>)}
                      </select>
                      <button className="outline-action" onClick={()=>void linkExistingAccount(account.user_id)}>Hubungkan</button>
                    </div>
                  ) : (
                    <div className="identity-link-controls">
                      <input value={fingerprintDrafts[account.user_id] ?? account.fingerprint_no ?? ""} onChange={(e)=>setFingerprintDrafts((current)=>({...current,[account.user_id]:e.target.value}))} placeholder="No. fingerprint" />
                      <button className="outline-action" onClick={()=>void saveFingerprint(account)}>Simpan Fingerprint</button>
                    </div>
                  )}
                  {account.employee_id && (
                    <div className="account-credential-controls">
                      <div className="account-email-edit">
                        <input type="email" value={emailEditDrafts[account.user_id] ?? account.email} onChange={(e)=>setEmailEditDrafts((current)=>({...current,[account.user_id]:e.target.value}))} placeholder="Email login" />
                        <button type="button" className="outline-action" disabled={savingAccountEmail===account.user_id} onClick={()=>void saveAccountEmail(account)}>{savingAccountEmail===account.user_id?"Menyimpan":"Ubah Email Login"}</button>
                      </div>
                      <button type="button" className="outline-action account-reset-password" disabled={resettingPassword===account.user_id} onClick={()=>void resetAccountPassword(account)}>{resettingPassword===account.user_id?"Memproses":"Reset Password Sementara"}</button>
                      {accountActionMessage[account.user_id] && <small className="account-action-feedback">{accountActionMessage[account.user_id]}</small>}
                    </div>
                  )}
                  <div className="account-controls">
                    <select
                      value={
                        account.roles.includes("super_admin")
                          ? "super_admin"
                          : account.roles.includes("DIRECTOR")
                            ? "director"
                          : account.roles.includes("function_admin")
                            ? "function_admin"
                            : "employee"
                      }
                      onChange={(e) =>
                        e.target.value !== "super_admin" &&
                        changeAccountRole(
                          account.user_id,
                          e.target.value as "employee" | "function_admin" | "director",
                        )
                      }
                      disabled={account.roles.includes("super_admin")}
                    >
                      <option value="employee">Employee</option>
                      <option value="function_admin">Admin HCGA</option>
                      <option value="director">Direktur</option>
                      {account.roles.includes("super_admin") && (
                        <option value="super_admin">Super Admin</option>
                      )}
                    </select>
                    <select
                      value={account.status}
                      onChange={(e) =>
                        changeAccountStatus(
                          account.user_id,
                          e.target.value as AccountRow["status"],
                        )
                      }
                    >
                      <option value="active">Aktif</option>
                      <option value="invited">Diundang</option>
                      <option value="suspended">Ditangguhkan</option>
                      <option value="disabled">Nonaktif</option>
                    </select>
                  </div>
                </article>
              ))}
            </div>
            {accountModal && (
              <div className="modal-backdrop" onMouseDown={() => setAccountModal(false)}>
                <form className="employee-modal account-create-modal" onSubmit={createEmployeeAccount} onMouseDown={(event) => event.stopPropagation()}>
                  <div className="modal-heading">
                    <div><p className="eyebrow">AKTIVASI KARYAWAN</p><h2>Tambah Akun</h2></div>
                    <button type="button" onClick={() => setAccountModal(false)} aria-label="Tutup">×</button>
                  </div>
                  <p>Pilih karyawan dari master. Akun akan otomatis terhubung melalui email kerja.</p>
                  <label>Karyawan
                    <select required value={accountEmployeeId} onChange={(event) => setAccountEmployeeId(event.target.value)}>
                      <option value="">Pilih karyawan</option>
                      {employees.filter((employee) => employee.status === "active" && employee.work_email && !accounts.some((account) => account.employee_no === employee.employee_no)).map((employee) => (
                        <option key={employee.id} value={employee.id}>{employee.employee_no}  {employee.full_name}  {employee.work_email}</option>
                      ))}
                    </select>
                  </label>
                  <label>Peran akses
                    <select value={accountRole} onChange={(event) => setAccountRole(event.target.value as "employee" | "function_admin" | "director")}>
                      <option value="employee">Employee</option>
                      <option value="function_admin">Admin HCGA</option>
                      <option value="director">Direktur</option>
                    </select>
                  </label>
                  <label>Kata sandi sementara
                    <input required minLength={8} type="password" value={accountPassword} onChange={(event) => setAccountPassword(event.target.value)} placeholder="Minimal 8 karakter" />
                  </label>
                  <small>Satu email aktivasi dikirim untuk setiap akun. Hindari klik berulang. Untuk pemakaian produksi tanpa batas rendah bawaan Supabase, gunakan SMTP perusahaan.</small>
                  <div className="modal-actions">
                    <button type="button" className="reject-button" onClick={() => setAccountModal(false)}>Batal</button>
                    <button className="approve-button" disabled={submitting}>{submitting ? "Membuat" : "Buat & Kirim Aktivasi"}</button>
                  </div>
                </form>
              </div>
            )}
            {revealedCredential && (
              <div className="modal-backdrop" onMouseDown={() => setRevealedCredential(null)}>
                <div className="employee-modal credential-reveal-modal" onMouseDown={(event) => event.stopPropagation()}>
                  <div className="modal-heading">
                    <div><p className="eyebrow">PASSWORD SEMENTARA</p><h2>{revealedCredential.full_name}</h2></div>
                    <button type="button" onClick={() => setRevealedCredential(null)} aria-label="Tutup">×</button>
                  </div>
                  <p>Sampaikan kredensial ini langsung kepada karyawan melalui jalur aman (tatap muka atau chat internal). Password ini hanya ditampilkan sekali dan wajib diganti oleh karyawan saat login pertama.</p>
                  <div className="credential-reveal-row"><span>Email login</span><b>{revealedCredential.login_email}</b></div>
                  <div className="credential-reveal-row"><span>Password sementara</span><b className="credential-reveal-password">{revealedCredential.temporary_password}</b></div>
                  {revealedCredential.warning && <div className="request-feedback">{revealedCredential.warning}</div>}
                  <div className="modal-actions">
                    <button type="button" className="approve-button" onClick={() => setRevealedCredential(null)}>Selesai, Sudah Disampaikan</button>
                  </div>
                </div>
              </div>
            )}
          </section>
        ) : activeTab === "Layanan Saya" ? (
          <section className="ess-page">
            {leaveSuccess&&<div className="modal-backdrop leave-confirm-backdrop" role="dialog" aria-modal="true"><section className="leave-confirm-modal"><span className="leave-success-icon">✓</span><p className="eyebrow">PENGAJUAN TERKIRIM</p><h2>{leaveSuccess.request_no}</h2><p>Pengajuan {leaveSuccess.days} hari kerja berhasil diteruskan kepada <b>{leaveSuccess.approver}</b>.</p><dl><div><dt>Periode</dt><dd>{leaveSuccess.start_date} – {leaveSuccess.end_date}</dd></div><div><dt>Status</dt><dd>Menunggu keputusan atasan</dd></div></dl><button className="primary-action" onClick={()=>setLeaveSuccess(null)}>Lihat riwayat pengajuan</button></section></div>}
            <div className="employee-titlebar">
              <div>
                <p className="eyebrow">EMPLOYEE SELF-SERVICE  TAHAP 1</p>
                <h1>Layanan Saya</h1>
                <p>Buat pengajuan dan pantau prosesnya dari satu halaman.</p>
              </div>
            </div>
            <div className="ess-layout">
              <section className="service-catalog">
                <div className="section-heading compact">
                  <div>
                    <p className="eyebrow">KATALOG</p>
                    <h2>Pilih layanan</h2>
                  </div>
                </div>
                <div className="service-grid">
                  {requestTypes.map((type) => (
                    <button
                      key={type.code}
                      className={`service-card ${requestType === type.code ? "selected" : ""}`}
                      onClick={() => setRequestType(type.code)}
                    >
                      <span>{type.icon_code}</span>
                      <b>{type.name}</b>
                    </button>
                  ))}
                </div>
              </section>
              <form className="request-form" onSubmit={submitRequest}>
                <p className="eyebrow">PENGAJUAN BARU</p>
                <h2>
                  {requestTypes.find((t) => t.code === requestType)?.name ||
                    "Pilih layanan"}
                </h2>
                {requestType==="LEAVE"&&<>
                  <div className="leave-balance-card"><div><small>Saldo tersedia {leaveSummary?.year||new Date().getFullYear()}</small><strong>{leaveSummary?.available??0} hari</strong></div><span>Terpakai {leaveSummary?.used??0}  Dicadangkan {leaveSummary?.reserved??0}</span></div>
                  <div className="leave-form-grid">
                    <label>Jenis pengajuan<select value={leaveDraft.leave_type} onChange={e=>setLeaveDraft(v=>({...v,leave_type:e.target.value}))}><option value="annual">Cuti tahunan</option><option value="permit">Izin</option><option value="sick">Sakit</option><option value="special">Cuti khusus</option><option value="unpaid">Di luar tanggungan</option></select></label>
                    <label>Tanggal mulai<input type="date" value={leaveDraft.start_date} onChange={e=>setLeaveDraft(v=>({...v,start_date:e.target.value}))} required/></label>
                    <label>Tanggal selesai<input type="date" min={leaveDraft.start_date} value={leaveDraft.end_date} onChange={e=>setLeaveDraft(v=>({...v,end_date:e.target.value}))} required/></label>
                  </div>
                  {leavePreview&&<div className="request-flow-note"><b>{leavePreview.chargeable_days} hari kerja dihitung</b> dari {leavePreview.calendar_days} hari kalender. {leavePreview.excluded_dates.length} hari OFF/libur dilewati dan tidak memotong saldo.</div>}
                  <label>Alasan / keterangan<textarea rows={4} value={leaveDraft.reason} onChange={e=>setLeaveDraft(v=>({...v,reason:e.target.value}))} placeholder="Jelaskan alasan dan kontak selama tidak masuk" required/></label>
                </>}
                {requestType==="ATT_CORR"&&<div className="structured-correction"><label>Tanggal absensi<input type="date" max={new Date().toLocaleDateString("en-CA")} value={essCorrection.date} onChange={e=>setEssCorrection({...essCorrection,date:e.target.value})} required/></label><div className="correction-original"><span>Nilai yang tercatat</span><b>Masuk {essCorrectionOriginal?.first_in?new Date(essCorrectionOriginal.first_in).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"}):""}</b><b>Pulang {essCorrectionOriginal?.last_out?new Date(essCorrectionOriginal.last_out).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"}):""}</b><em>{essCorrectionOriginal?.status||"Data belum dimuat"}</em></div><div className="request-time-grid"><label>Usulan jam masuk<input type="time" value={essCorrection.first_in} onChange={e=>setEssCorrection({...essCorrection,first_in:e.target.value})}/></label><label>Usulan jam keluar<input type="time" value={essCorrection.last_out} onChange={e=>setEssCorrection({...essCorrection,last_out:e.target.value})}/></label></div><label>Status yang diajukan<select value={essCorrection.status} onChange={e=>setEssCorrection({...essCorrection,status:e.target.value})}><option value="present">Hadir</option><option value="late">Terlambat</option><option value="duty_outside">DL / Dinas Luar</option><option value="sick">Sakit</option><option value="permit">Izin</option><option value="absent">Absen</option></select></label><label>Alasan koreksi<textarea rows={4} minLength={5} value={essCorrection.reason} onChange={e=>setEssCorrection({...essCorrection,reason:e.target.value})} placeholder="Contoh: jam masuk salah terbaca karena dinas luar" required/></label></div>}
                {requestType!=="LEAVE"&&requestType!=="ATT_CORR"&&<label>
                  Judul pengajuan
                  <input
                    value={requestTitle}
                    onChange={(e) => setRequestTitle(e.target.value)}
                    placeholder="Contoh: Cuti keluarga"
                    required
                  />
                </label>}
                {requestType!=="LEAVE"&&requestType!=="ATT_CORR"&&<label>
                  Detail pengajuan
                  <textarea
                    value={requestDetails}
                    onChange={(e) => setRequestDetails(e.target.value)}
                    placeholder="Jelaskan kebutuhan dan tanggal terkait"
                    required
                    rows={5}
                  />
                </label>}
                {requestMessage && (
                  <div className="request-feedback">{requestMessage}</div>
                )}
                <button className="login-button" disabled={requestSubmitting}>
                  {requestSubmitting ? "Mengirim" : "Kirim Pengajuan"}
                </button>
              </form>
              <section className="my-requests service-history">
                <div className="section-heading compact">
                  <div>
                    <p className="eyebrow">RIWAYAT</p>
                    <h2>Pengajuan terbaru</h2>
                  </div>
                </div>
              {(leaveWorkflow?.my_requests??[]).map(request=><article className="leave-history-card" key={request.id}><span className="service-icon">CUTI</span><div><b>{request.title}</b><small>{request.request_no} · {String(request.payload?.start_date)} – {String(request.payload?.end_date)} · {String(request.payload?.days)} hari kerja</small><span>Tujuan: {request.current_approver||"Selesai"}{request.approval_note?` · ${request.approval_note}`:""}</span><div className="leave-timeline">{(request.timeline??[]).map((event,index)=><i key={`${request.id}-${index}`}>{event.event.replaceAll("_"," ")} · {new Date(event.at).toLocaleString("id-ID")}</i>)}</div></div><div className="leave-history-actions"><em className={`request-status ${request.status}`}>{request.status==="approved"?"Disetujui":request.status==="rejected"?"Ditolak":request.status==="cancelled"?"Dibatalkan":"Menunggu atasan"}</em>{(request.status==="submitted"||request.status==="in_review")&&<button type="button" className="outline-action" onClick={()=>void cancelLeaveRequest(request.id)}>Batalkan</button>}</div></article>)}
              {requests.filter(request=>request.type_code!=="LEAVE").slice(0, 8).map((request) => (
                <article key={request.id}>
                  <span className="service-icon">{request.icon_code}</span>
                  <div>
                    <b>{request.title}</b>
                    <small>
                      {request.request_no}  {request.type_name}
                    </small>
                  </div>
                  <em className={`request-status ${request.status}`}>
                    {request.status === "approved"
                      ? "Disetujui"
                      : request.status === "rejected"
                        ? "Ditolak"
                        : "Menunggu"}
                  </em>
                </article>
              ))}
              </section>
            </div>
          </section>
        ) : (
          <>
            <div className="exec-hero theme-admin"><div className="exec-hero-photo">{String(user.user_metadata.preferred_name || essDashboard?.profile?.full_name || user.user_metadata.full_name || user.email?.split("@")[0] || "Pengguna").split(" ").slice(0,2).map(x=>x[0]).join("")}</div><div className="exec-hero-copy"><small>{todayDashboard.toLocaleDateString("id-ID",{day:"numeric",month:"long"})}</small><h2>Selamat datang, {String(user.user_metadata.preferred_name || essDashboard?.profile?.full_name?.split(" ")[0] || user.user_metadata.full_name?.split(" ")[0] || user.email?.split("@")[0] || "Pengguna")}.</h2><p>Pusat kendali HCGA · {APP_VERSION_LABEL}</p></div><div className="exec-hero-actions"><button className="primary-action" onClick={() => setActiveTab("Layanan Saya")}>+ Pengajuan</button></div></div>

            <section className="dashboard-shortcuts admin">
              <div className="shortcut-heading"><div><p className="eyebrow">AKSES PALING SERING</p><h2>Shortcut saya</h2><small>Shortcut bawaan terkunci. Shortcut pilihan dapat dipasang, dilepas, dan diurutkan.</small></div><button type="button" className="shortcut-manage" onClick={()=>setShortcutEditorOpen(value=>!value)}>{shortcutEditorOpen?"Selesai":"Atur Shortcut"}</button></div>
              <div className="shortcut-grid">{shortcutOptions.map((item,index)=><article className={`shortcut-card ${fixedShortcuts.includes(item)?"fixed":""}`} key={item}><button className="shortcut-open" onClick={()=>openMenu(item)}><i>{item.slice(0,1)}</i><span>{item}<small>{item==="Absensi"?"Laporan kehadiran & koreksi":item==="Payroll"?"Proses, revisi & slip":item==="Karyawan"?"Biodata & terminasi":item==="Persetujuan"?`${pendingRequests.length+submittedProfiles.length} menunggu`:"Buka modul"}</small></span><b>{"\u2192"}</b></button>{fixedShortcuts.includes(item)?<span className="shortcut-lock" title="Shortcut bawaan" aria-label="Shortcut bawaan"><i aria-hidden="true"/></span>:shortcutEditorOpen?<div className="shortcut-order"><button type="button" disabled={index<=fixedShortcuts.length} onClick={()=>moveDashboardShortcut(item,-1)} aria-label={`Geser ${item} ke kiri`}>{"\u2190"}</button><button type="button" disabled={index===shortcutOptions.length-1} onClick={()=>moveDashboardShortcut(item,1)} aria-label={`Geser ${item} ke kanan`}>{"\u2192"}</button><button type="button" onClick={()=>toggleDashboardShortcut(item)} aria-label={`Lepas ${item}`}>{"\u00D7"}</button></div>:<button type="button" className="shortcut-remove" title={`Lepas ${item}`} aria-label={`Lepas ${item}`} onClick={()=>toggleDashboardShortcut(item)}>{"\u00D7"}</button>}</article>)}</div>
              {shortcutEditorOpen&&<div className="shortcut-picker open">{navigation.filter(item=>item!=="Beranda").map(item=><button type="button" key={item} disabled={fixedShortcuts.includes(item)} className={`${shortcutOptions.includes(item)?"installed":""} ${fixedShortcuts.includes(item)?"fixed":""}`} onClick={()=>toggleDashboardShortcut(item)}><span>{fixedShortcuts.includes(item)?"x":shortcutOptions.includes(item)?"S":"+"}</span>{item}<small>{fixedShortcuts.includes(item)?"Bawaan":shortcutOptions.includes(item)?"Terpasang":"Pasang"}</small></button>)}</div>}
            </section>

            <div className="stats" aria-label="Ringkasan utama">
              <article>
                <span>Total Karyawan</span>
                <strong>{employees.length}</strong>
                <small>{activeEmployees.length} aktif  {employees.length-activeEmployees.length} nonaktif</small>
              </article>
              <article>
                <span>Menunggu Persetujuan</span>
                <strong>{pendingRequests.length + submittedProfiles.length}</strong>
                <small className="warning">Data langsung dari workflow</small>
              </article>
              <article>
                <span>Kehadiran Hari Ini</span>
                <strong>{dashboardAttendance.length?Math.round((dashboardAttendance.filter(row=>["present","late","duty_outside","dispensation"].includes(row.status)).length/dashboardAttendance.length)*100):0}%</strong>
                <small>Periode operasional aktif</small>
              </article>
              <article>
                <span>Kelengkapan Data</span>
                <strong>87%</strong>
                <small className="danger">3 data perlu dilengkapi</small>
              </article>
            </div>

            <div className="dashboard-intelligence-grid">
              <section className="panel people-radar"><div className="section-heading compact"><div><p className="eyebrow">PEOPLE RADAR  30 HARI</p><h2>Momen penting karyawan</h2></div><button onClick={()=>openMenu("Karyawan")}>Buka karyawan</button></div><div className="people-event-list">
                {birthdayUpcoming.slice(0,4).map(item=><article key={`birthday-${item.id}`}><i className="birthday">HBD</i><div><b>{item.full_name}</b><small>Ulang tahun  {item.next.toLocaleDateString("id-ID",{day:"numeric",month:"long"})}</small></div><em>{item.days===0?"Hari ini":`H-${item.days}`}</em></article>)}
                {employmentReminders.slice(0,5).map(item=><article key={`${item.reminder_type}-${item.employee_id}`}><i className={item.reminder_type}></i><div><b>{item.full_name}</b><small>{item.reminder_type==="probation"?"Probation berakhir":"Kontrak berakhir"}  {new Date(`${item.due_date}T00:00:00`).toLocaleDateString("id-ID",{day:"numeric",month:"long",year:"numeric"})}</small></div><em>{item.days_remaining<0?`Terlambat ${Math.abs(item.days_remaining)} hari`:`H-${item.days_remaining}`}</em>{item.reminder_type==="contract"?<button type="button" className="radar-followup-btn" onClick={()=>openContractFollowup(item)}>Kelola</button>:item.pending_assessment_id?<button type="button" className="radar-followup-btn confirm" disabled={confirmPermanentBusy===item.employee_id} onClick={()=>confirmEmployeePermanent(item)}>{confirmPermanentBusy===item.employee_id?"Memproses...":"Konfirmasi Tetap"}</button>:<button type="button" className="radar-followup-btn" onClick={()=>openMenu("Assessment")}>Nilai</button>}</article>)}
                {!birthdayUpcoming.length&&!employmentReminders.length&&<p className="empty-dashboard-note">Tidak ada ulang tahun, probation, atau kontrak berakhir dalam 30 hari.</p>}
              </div></section>
              <section className="panel attendance-chart-card"><div className="section-heading compact"><div><p className="eyebrow">KEHADIRAN</p><h2>Diagram periode aktif</h2></div><button onClick={()=>{setAttendanceReportCategory("late");setAttendanceReportOpen(true);}}>Lihat laporan</button></div><div className="attendance-bar-chart">{attendanceChart.map(item=><article key={item.key}><span>{item.label}</span><div><i className={item.tone} style={{width:`${Math.max(item.value?8:0,(item.value/chartMaximum)*100)}%`}}/></div><b>{item.value}</b></article>)}</div><footer><span>{dashboardAttendance.length} catatan dianalisis</span><small>Terlambat dan pulang awal ditampilkan terpisah.</small></footer></section>
            </div>
            {attendanceReportOpen && (
              <div className="modal-backdrop" onMouseDown={() => setAttendanceReportOpen(false)}>
                <div className="employee-modal attendance-report-modal" onMouseDown={(e) => e.stopPropagation()}>
                  <button type="button" className="modal-close" onClick={() => setAttendanceReportOpen(false)}>×</button>
                  <p className="eyebrow">LAPORAN KEHADIRAN</p>
                  <h2>Kehadiran per kategori</h2>
                  <p>{activeWorkPeriodChoice?.label || "Periode aktif"} · {dashboardAttendance.length} catatan dianalisis</p>
                  <div className="training-category-filter">
                    {attendanceChart.map(item => (
                      <button
                        type="button"
                        key={item.key}
                        className={attendanceReportCategory === item.key ? "active" : ""}
                        onClick={() => setAttendanceReportCategory(item.key)}
                      >
                        {item.label} ({item.value})
                      </button>
                    ))}
                  </div>
                  <div className="employee-table-wrap">
                    <table className="employee-table">
                      <thead><tr><th>Nama Karyawan</th><th>Jabatan</th><th>Jumlah Hari</th><th>Total Menit</th></tr></thead>
                      <tbody>
                        {(attendanceReportByCategory[attendanceReportCategory] || []).map(row => (
                          <tr key={row.employee_id}>
                            <td><b>{row.full_name}</b><br /><small>{row.employee_no}</small></td>
                            <td>{row.position_name}</td>
                            <td>{row.count}</td>
                            <td>{row.total_minutes > 0 ? `${row.total_minutes} menit` : "-"}</td>
                          </tr>
                        ))}
                        {!(attendanceReportByCategory[attendanceReportCategory] || []).length && (
                          <tr><td colSpan={4} className="table-empty">Tidak ada karyawan pada kategori ini.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  <div className="modal-actions">
                    <button type="button" className="reject-button" onClick={() => setAttendanceReportOpen(false)}>Tutup</button>
                    <button type="button" className="approve-button" onClick={() => void downloadAttendanceCategoryReport()}>Unduh PDF (semua kategori)</button>
                  </div>
                </div>
              </div>
            )}
            {contractFollowupItem && (
              <div className="modal-backdrop" onMouseDown={() => setContractFollowupItem(null)}>
                <form
                  className="employee-modal contract-followup-modal"
                  onSubmit={(event) => { event.preventDefault(); void submitContractFollowup(); }}
                  onMouseDown={(e) => e.stopPropagation()}
                >
                  <div className="modal-heading">
                    <div>
                      <p className="eyebrow">TINDAK LANJUT KONTRAK</p>
                      <h2>{contractFollowupItem.full_name}</h2>
                    </div>
                    <button type="button" onClick={() => setContractFollowupItem(null)}>×</button>
                  </div>
                  <p className="contract-followup-due">Kontrak berakhir {new Date(`${contractFollowupItem.due_date}T00:00:00`).toLocaleDateString("id-ID",{day:"numeric",month:"long",year:"numeric"})}</p>
                  <div className="form-grid">
                    <label>
                      Keputusan
                      <select
                        value={contractFollowupDraft.action}
                        onChange={(event) => setContractFollowupDraft(draft => ({ ...draft, action: event.target.value as typeof draft.action }))}
                      >
                        <option value="EXTENDED">Perpanjang kontrak</option>
                        <option value="PROMOTED_PERMANENT">Naikkan ke Karyawan Tetap (PKWTT)</option>
                        <option value="NOT_RENEWED">Tidak diperpanjang</option>
                      </select>
                    </label>
                    {contractFollowupDraft.action === "EXTENDED" && (
                      <label>
                        Tanggal akhir kontrak baru
                        <input
                          type="date"
                          value={contractFollowupDraft.new_end_date}
                          onChange={(event) => setContractFollowupDraft(draft => ({ ...draft, new_end_date: event.target.value }))}
                        />
                      </label>
                    )}
                    <label>
                      Catatan
                      <textarea
                        rows={3}
                        value={contractFollowupDraft.note}
                        onChange={(event) => setContractFollowupDraft(draft => ({ ...draft, note: event.target.value }))}
                        placeholder="Contoh: Perpanjangan disetujui atasan langsung, kinerja baik."
                      />
                    </label>
                  </div>
                  {contractFollowupMessage && <p className="form-error">{contractFollowupMessage}</p>}
                  <div className="modal-actions">
                    <button type="button" onClick={() => setContractFollowupItem(null)} disabled={contractFollowupBusy}>Batal</button>
                    <button type="submit" className="primary-action" disabled={contractFollowupBusy}>{contractFollowupBusy ? "Menyimpan..." : "Simpan Tindak Lanjut"}</button>
                  </div>
                </form>
              </div>
            )}

            <section className="section-block">
              <div className="section-heading">
                <div>
                  <p className="eyebrow">AKSES CEPAT</p>
                  <h2>Modul utama</h2>
                </div>
                <button>Lihat semua modul</button>
              </div>
              <div className="module-grid">
                {modules.map((module) => (
                  <button
                    className="module-card"
                    key={module.code}
                    onClick={() =>
                      module.code === "EMP"
                        ? setActiveTab("Karyawan")
                        : module.code === "APR"
                          ? setActiveTab("Persetujuan")
                          : module.code === "ESS"
                            ? setActiveTab("Layanan Saya")
                            : module.code === "ATT"
                              ? setActiveTab("Absensi")
                              : module.code === "PAY" && setActiveTab("Payroll")
                    }
                  >
                    <span className={`module-icon ${module.tone}`}>
                      <span aria-hidden="true">{module.icon}</span>
                    </span>
                    <span>
                      <strong>{module.title}</strong>
                      <small>
                        {module.code === "APR"
                          ? `${pendingRequests.length + submittedProfiles.length} persetujuan menunggu`
                          : module.detail}
                      </small>
                    </span>
                    <b aria-hidden="true"></b>
                  </button>
                ))}
              </div>
            </section>

            <div className="lower-grid">
              <section className="panel">
                <div className="section-heading compact">
                  <div>
                    <p className="eyebrow">WORKFLOW</p>
                    <h2>Aktivitas terbaru</h2>
                  </div>
                  <button>Lihat semua</button>
                </div>
                <div className="activity-list">
                  {activities.map((activity) => (
                    <article key={activity.title}>
                      <span className="activity-dot" />
                      <div>
                        <strong>{activity.title}</strong>
                        <p>
                          {activity.person}  {activity.time}
                        </p>
                      </div>
                      <em>{activity.status}</em>
                    </article>
                  ))}
                </div>
              </section>
              <aside className="panel readiness">
                <p className="eyebrow">TAHAP 1</p>
                <h2>Kesiapan fondasi</h2>
                <div className="progress">
                  <span />
                </div>
                <strong>Blueprint terkunci</strong>
                <p>
                  Kontrol identitas, peran, dan keamanan data telah terhubung ke
                  Supabase.
                </p>
                <ul>
                  <li className="done">Arsitektur modular</li>
                  <li className="done">Design system Armada</li>
                  <li className="done">Authentication & Authorization</li>
                </ul>
              </aside>
            </div>
          </>
        )}
      </section>
      {entityBreakdownOpen&&<div className="payroll-report-backdrop" onMouseDown={closeEntityBreakdown}><div className="payroll-report-shell" onMouseDown={event=>event.stopPropagation()}><div className="payroll-report-controls"><button type="button" className="reject-button" onClick={closeEntityBreakdown}>Tutup</button>{entityBreakdown&&<button type="button" className="primary-action" onClick={()=>printIsolatedDocument(".entity-breakdown-report","Breakdown Entitas","landscape")}>Cetak / Simpan PDF</button>}</div><article className="payroll-management-report entity-breakdown-report"><header><div><b>ARMADA GROUP</b><small>ARMADA SINGLE SYSTEM</small></div><div><h1>Breakdown Potongan per Entitas</h1>{entityBreakdown&&<p>Periode {formatPeriodLabel(entityBreakdown.period_start, entityBreakdown.period_end)}</p>}</div></header>{entityBreakdownMessage&&<div className="request-feedback">{entityBreakdownMessage}</div>}{!entityBreakdown&&!entityBreakdownMessage&&<div className="empty-state">Memuat rincian per entitas</div>}{entityBreakdown&&<><section className="payroll-report-summary"><div><span>Total bruto</span><b>{payrollMoney(entityBreakdown.rows.reduce((s,r)=>s+Number(r.total_bruto||0),0))}</b></div><div><span>Total iuran perusahaan (BPJS)</span><b>{payrollMoney(entityBreakdown.rows.reduce((s,r)=>s+Number(r.iuran_perusahaan_kesehatan||0)+Number(r.iuran_perusahaan_ketenagakerjaan||0),0))}</b></div><div className="primary"><span>Total netto diterima</span><b>{payrollMoney(entityBreakdown.rows.reduce((s,r)=>s+Number(r.total_netto||0),0))}</b></div></section><table className="entity-breakdown-table"><thead><tr><th>Entitas</th><th>Karyawan</th><th>Total Bruto</th><th>Iuran Persh. Kesehatan</th><th>Iuran Persh. Ketenagakerjaan</th><th>Iuran Kry. Kesehatan</th><th>Iuran Kry. Ketenagakerjaan</th><th>Deposit</th><th>Kasbon</th><th>Absensi</th><th>PPh 21</th><th>Total Potongan</th><th>Total Netto</th></tr></thead><tbody>{entityBreakdown.rows.map(row=><tr key={row.entitas} className={row.entitas.includes("Tanpa Entitas")?"entity-row-muted":""}><td>{row.entitas}</td><td>{row.jumlah_karyawan}</td><td>{payrollMoney(row.total_bruto)}</td><td>{payrollMoney(row.iuran_perusahaan_kesehatan)}</td><td>{payrollMoney(row.iuran_perusahaan_ketenagakerjaan)}</td><td>{payrollMoney(row.iuran_karyawan_kesehatan)}</td><td>{payrollMoney(row.iuran_karyawan_ketenagakerjaan)}</td><td>{payrollMoney(row.deposit)}</td><td>{payrollMoney(row.kasbon)}</td><td>{payrollMoney(row.absensi)}</td><td>{payrollMoney(row.pph21)}</td><td>{payrollMoney(row.total_potongan)}</td><td><b>{payrollMoney(row.total_netto)}</b></td></tr>)}</tbody><tfoot><tr><td>TOTAL</td><td>{entityBreakdown.rows.reduce((s,r)=>s+Number(r.jumlah_karyawan||0),0)}</td><td>{payrollMoney(entityBreakdown.rows.reduce((s,r)=>s+Number(r.total_bruto||0),0))}</td><td>{payrollMoney(entityBreakdown.rows.reduce((s,r)=>s+Number(r.iuran_perusahaan_kesehatan||0),0))}</td><td>{payrollMoney(entityBreakdown.rows.reduce((s,r)=>s+Number(r.iuran_perusahaan_ketenagakerjaan||0),0))}</td><td>{payrollMoney(entityBreakdown.rows.reduce((s,r)=>s+Number(r.iuran_karyawan_kesehatan||0),0))}</td><td>{payrollMoney(entityBreakdown.rows.reduce((s,r)=>s+Number(r.iuran_karyawan_ketenagakerjaan||0),0))}</td><td>{payrollMoney(entityBreakdown.rows.reduce((s,r)=>s+Number(r.deposit||0),0))}</td><td>{payrollMoney(entityBreakdown.rows.reduce((s,r)=>s+Number(r.kasbon||0),0))}</td><td>{payrollMoney(entityBreakdown.rows.reduce((s,r)=>s+Number(r.absensi||0),0))}</td><td>{payrollMoney(entityBreakdown.rows.reduce((s,r)=>s+Number(r.pph21||0),0))}</td><td>{payrollMoney(entityBreakdown.rows.reduce((s,r)=>s+Number(r.total_potongan||0),0))}</td><td>{payrollMoney(entityBreakdown.rows.reduce((s,r)=>s+Number(r.total_netto||0),0))}</td></tr></tfoot></table><p className="payroll-report-note">Iuran Perusahaan dihitung otomatis dari basis BPJS karyawan: Kesehatan {(entityBreakdown.company_rate_kesehatan*100).toFixed(0)}%, Ketenagakerjaan {(entityBreakdown.company_rate_ketenagakerjaan*100).toFixed(2)}% (asumsi tarif standar). Baris "Direktur & Komisaris" dipisah dari entitas operasional.</p></>}</article></div></div>}
      {isEmployeePortal&&<div className={`employee-chat ${chatOpen?"open":""}`} style={chatPosition?{left:chatPosition.x,top:chatPosition.y,right:"auto",bottom:"auto"}:undefined}><button type="button" className="chat-drag-handle" aria-label="Pindahkan chat" title="Geser posisi chat" onPointerDown={event=>{const rect=event.currentTarget.parentElement?.getBoundingClientRect();if(!rect)return;chatDragRef.current={dx:event.clientX-rect.left,dy:event.clientY-rect.top};event.currentTarget.setPointerCapture(event.pointerId)}} onPointerMove={event=>{if(!chatDragRef.current)return;setChatPosition({x:Math.max(8,Math.min(window.innerWidth-175,event.clientX-chatDragRef.current.dx)),y:Math.max(70,Math.min(window.innerHeight-58,event.clientY-chatDragRef.current.dy))})}} onPointerUp={event=>{chatDragRef.current=null;event.currentTarget.releasePointerCapture(event.pointerId);if(chatPosition)window.localStorage.setItem("armada-chat-position",JSON.stringify(chatPosition))}}>⋮⋮</button><button className="chat-launcher" onClick={()=>{setChatOpen(!chatOpen);if(!chatOpen)void loadChatCoworkers()}}><span aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M20 11.5a8 8 0 0 1-12 7L4 20l1.5-3.5a8 8 0 1 1 14.5-5Z"/><path d="M8 11h.01M12 11h.01M16 11h.01"/></svg></span><b>Chat Armada</b>{chatCoworkers.reduce((n,x)=>n+Number(x.unread_count||0),0)>0&&<em>{chatCoworkers.reduce((n,x)=>n+Number(x.unread_count||0),0)}</em>}</button>{chatOpen&&<div className="chat-panel"><header><button onClick={()=>{if(chatPeer)setChatPeer(null);else setChatOpen(false)}}>{chatPeer?"←":"⌄"}</button><div><b>{chatPeer?.full_name||"Chat Karyawan"}</b><small>{chatPeer?(onlineEmployeeIds.includes(chatPeer.employee_id)?"Online":"Offline"):"Percakapan internal Armada"}</small></div></header>{chatPeer?<><div className="chat-messages">{chatMessages.length?chatMessages.map(msg=><article key={msg.id} className={msg.sender_id===myEmployeeId?"mine":"theirs"}><p>{msg.body}</p><small>{new Date(msg.created_at).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"})}</small></article>):<div className="chat-empty">Mulai percakapan dengan {chatPeer.full_name}.</div>}</div><form onSubmit={sendChat}><input value={chatBody} onChange={e=>setChatBody(e.target.value)} placeholder="Tulis pesan" maxLength={2000}/><button>Kirim</button></form></>:<div className="chat-contacts">{chatCoworkers.map(person=><button key={person.employee_id} onClick={()=>{setChatPeer(person);void loadChatMessages(person.employee_id)}}><span className="contact-avatar">{person.avatar_url?<img src={person.avatar_url} alt=""/>:person.full_name.split(" ").slice(0,2).map(x=>x[0]).join("")}{onlineEmployeeIds.includes(person.employee_id)&&<i/>}</span><div><b>{person.full_name}</b><small>{person.position}</small></div>{person.unread_count>0&&<em>{person.unread_count}</em>}</button>)}</div>}</div>}</div>}
      {/* Dipindahkan ke luar semua cabang activeTab (semula hanya ada di dalam
          cabang tab "Karyawan") supaya viewer PDF tetap muncul walau tombol
          cetak diklik dari tab lain, mis. Saldo Cuti Karyawan / Aset Management.
          Sebelumnya: state pdfViewer berhasil di-set dan blob PDF berhasil
          dibuat, tapi modalnya tidak pernah ter-render karena JSX-nya berada
          di cabang activeTab==="Karyawan" saja. */}
      {pdfViewer && (
        <PdfBiodataViewer title={pdfViewer.title} blobUrl={pdfViewer.blobUrl} fileName={pdfViewer.fileName} onClose={closePdfViewer} />
      )}
    </main>
  );
}

export default function Home() {
  return import.meta.env?.VITE_STANDALONE_AUTH === "true"
    ? <StandaloneAuthShell />
    : <LegacyHome />;
}




