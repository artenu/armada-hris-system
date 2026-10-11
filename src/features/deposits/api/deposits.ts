import { standaloneAuthClient } from "../../../lib/api/apiClient.ts";
import { endpoint } from "../../../lib/api/ops.ts";

export type DepositLedger = { employee_no: string; full_name: string; balance: number; amount_per_period?: number; status: string; employee_id?: string };
export type LoanLedger = { employee_no: string; full_name: string; principal_amount: number; balance: number; reference_no: string };
export type FinancialTransaction = { employee_no?: string; full_name?: string; company_name?: string | null; transaction_date?: string; transaction_type?: string; amount?: number; reference_no?: string };
export type FinancialLedgers = { deposits: DepositLedger[]; loans: LoanLedger[]; deposit_total: number; loan_transactions: FinancialTransaction[]; deposit_transactions: FinancialTransaction[] };

export const depositsApi = {
  ledgers: endpoint<FinancialLedgers>(standaloneAuthClient, "GET", "/api/payroll/financial-ledgers"),
  suggestions: endpoint<Array<Record<string, unknown>>>(standaloneAuthClient, "GET", "/api/deposits/recalculation-suggestions"),
  refundCandidates: endpoint<{ ready: DepositLedger[]; pending_finance: DepositLedger[] }>(standaloneAuthClient, "GET", "/api/deposits/refund-candidates"),
  setAccount: endpoint<unknown>(standaloneAuthClient, "PUT", "/api/deposits/accounts/:p_employee_id"),
  recalculate: endpoint<unknown>(standaloneAuthClient, "POST", "/api/deposits/accounts/:p_employee_id/recalculate"),
  requestRefund: endpoint<unknown>(standaloneAuthClient, "POST", "/api/deposits/accounts/:p_employee_id/refund-request"),
  confirmRefund: endpoint<unknown>(standaloneAuthClient, "POST", "/api/deposits/accounts/:p_employee_id/refund-paid"),
  createLoan: endpoint<unknown>(standaloneAuthClient, "POST", "/api/deposits/loans"),
};
