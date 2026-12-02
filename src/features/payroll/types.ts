export type PayrollGroup = "ARMADA" | "ARTHA";
export type PayrollRun = { payroll_run_id: string; period_start: string; period_end: string; status: string; employee_count: number; gross_income: number; pph21_total: number; net_pay_total: number; version_no?: number; payroll_group?: PayrollGroup };
export type PayrollDetail = { id: string; employee_id: string; employee_no: string; full_name: string; company: string; gross_income: number; total_deduction: number; net_pay: number; pph21_amount: number; bpjs_health_amount: number; bpjs_employment_amount: number; deposit_amount: number; cash_advance: number; status: string; workflow_step?: string; reviewed?: boolean; chargeable_late_occurrences?: number;
  direct_deduction?: number; direct_deduction_note?: string | null; payment_note?: string | null; payroll_group?: PayrollGroup };
export type PayrollOption = { start_date: string; end_date: string; label: string; available: boolean; reason: string; payroll_group?: PayrollGroup };
export type PayrollWorkspace = { runs: PayrollRun[]; policy: Record<string, unknown> | null; creation_options: PayrollOption[]; payroll_groups?: PayrollGroup[] };
export type Payslip = { payroll_run_id: string; result_id: string; period_start: string; period_end: string; status: string; gross_income: number; pph21_amount: number; bpjs_health_amount: number; bpjs_employment_amount: number; deposit_amount: number; cash_advance: number; total_deduction: number; net_pay: number; bank_name: string | null; bank_account_masked: string | null;
  base_salary?: number; attendance_allowance?: number; fixed_allowance?: number; meal_allowance?: number; attendance_deduction?: number;
  payable_days?: number; standard_work_days?: number; maternity_leave_days?: number; maternity_pay_amount?: number;
  regular_pay_amount?: number; regular_pay_days?: number; loan_installment_no?: number; loan_total_installments?: number;
  loan_principal?: number; loan_balance_after?: number;
  direct_deduction?: number; direct_deduction_note?: string | null; company_name?: string | null; payroll_group?: PayrollGroup };
export type PayrollDirectDeduction = { employee_id: string; amount: number; note: string; updated_at?: string };
export type PayrollDetailResponse = { run: { id: string; status: string; workflow_step?: string; payroll_group?: PayrollGroup }; details: PayrollDetail[]; overrides: unknown[]; direct_deductions?: PayrollDirectDeduction[] };

export const PAYROLL_GROUP_LABEL: Record<PayrollGroup, string> = { ARMADA: "Armada", ARTHA: "Artha (ATN)" };
export const payrollGroupOf = (value: { payroll_group?: PayrollGroup } | undefined | null): PayrollGroup => value?.payroll_group === "ARTHA" ? "ARTHA" : "ARMADA";
