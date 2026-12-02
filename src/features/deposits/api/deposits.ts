import { standaloneAuthClient } from "../../../lib/api/apiClient.ts";
import { endpoint } from "../../../lib/api/ops.ts";

export type DepositLedger = { employee_no: string; full_name: string; balance: number; amount_per_period?: number; status: string; employee_id?: string };
export type LoanLedger = { employee_no: string; full_name: string; principal_amount: number; balance: number; reference_no: string;
  id?: string; status?: string; repayment_type?: "single" | "installment"; installment_amount?: number; installment_count?: number | null;
  total_installments?: number; paid_installments?: number; start_period?: string | null; note?: string | null };
export type LoanChangeResult = { id: string; affected_runs?: Array<{ run_id: string; period_start: string; period_end: string; status: string }> };
// Deposit rows carry transaction_date/type; loan rows are installments (installment_no,
// period, status, paid_at) from the same ledger response.
export type FinancialTransaction = { employee_no?: string; full_name?: string; company_name?: string | null; transaction_date?: string; transaction_type?: string; amount?: number; reference_no?: string;
  installment_no?: number; period_start?: string; period_end?: string; status?: string; paid_at?: string | null };
export type DepositRefundCandidate = { employee_id?: string; employee_no?: string; full_name: string; balance: number; inactive_date?: string | null;
  bank_name?: string | null; bank_account_no?: string | null; bank_account_name?: string | null };
export type DepositSuggestion = { employee_no?: string; full_name?: string; current_balance?: number; expected_balance?: number; delta?: number;
  computed_periods?: number; join_date?: string; as_of_date?: string; reason?: string };
export type FinancialLedgers = { deposits: DepositLedger[]; loans: LoanLedger[]; deposit_total: number; loan_transactions: FinancialTransaction[]; deposit_transactions: FinancialTransaction[] };

export const depositsApi = {
  ledgers: endpoint<FinancialLedgers>(standaloneAuthClient, "GET", "/api/payroll/financial-ledgers"),
  suggestions: endpoint<DepositSuggestion[]>(standaloneAuthClient, "GET", "/api/deposits/recalculation-suggestions"),
  refundCandidates: endpoint<{ ready: DepositRefundCandidate[]; pending_finance: DepositRefundCandidate[] }>(standaloneAuthClient, "GET", "/api/deposits/refund-candidates"),
  setAccount: endpoint<unknown>(standaloneAuthClient, "PUT", "/api/deposits/accounts/:p_employee_id"),
  recalculate: endpoint<unknown>(standaloneAuthClient, "POST", "/api/deposits/accounts/:p_employee_id/recalculate"),
  requestRefund: endpoint<unknown>(standaloneAuthClient, "POST", "/api/deposits/accounts/:p_employee_id/refund-request"),
  confirmRefund: endpoint<unknown>(standaloneAuthClient, "POST", "/api/deposits/accounts/:p_employee_id/refund-paid"),
  createLoan: endpoint<unknown>(standaloneAuthClient, "POST", "/api/deposits/loans"),
  updateLoan: endpoint<LoanChangeResult>(standaloneAuthClient, "PUT", "/api/deposits/loans/:p_loan_id"),
  cancelLoan: endpoint<LoanChangeResult>(standaloneAuthClient, "POST", "/api/deposits/loans/:p_loan_id/cancel"),
};
