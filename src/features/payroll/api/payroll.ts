import { standaloneAuthClient } from "../../../lib/api/apiClient.ts";
import { endpoint } from "../../../lib/api/ops.ts";
import { toResult } from "../../../lib/api/result.ts";
import type { PayrollDetailResponse, PayrollRun, PayrollWorkspace, Payslip } from "../types.ts";

export const payrollApi = {
  workspace: endpoint<PayrollWorkspace>(standaloneAuthClient, "GET", "/api/payroll/workspace"),
  detail: endpoint<PayrollDetailResponse>(standaloneAuthClient, "GET", "/api/payroll/runs/:p_run_id/detail"),
  create: endpoint<{ payroll_run_id?: string; run_id?: string; target_run_id?: string }>(standaloneAuthClient, "POST", "/api/payroll/runs"),
  rosterPreview: endpoint<unknown>(standaloneAuthClient, "GET", "/api/payroll/runs/:p_run_id/roster-preview"),
  applyRoster: endpoint<unknown>(standaloneAuthClient, "PUT", "/api/payroll/runs/:p_run_id/roster"),
  markRosterChecked: endpoint<unknown>(standaloneAuthClient, "POST", "/api/payroll/runs/:p_run_id/roster-checked"),
  savePolicyChoices: endpoint<unknown>(standaloneAuthClient, "PUT", "/api/payroll/runs/:p_run_id/policy-choices"),
  prepareInactive: endpoint<unknown>(standaloneAuthClient, "POST", "/api/payroll/runs/:p_run_id/prepare-inactive"),
  calculate: endpoint<unknown>(standaloneAuthClient, "POST", "/api/payroll/runs/:p_run_id/calculate"),
  recalculateBpjs: endpoint<unknown>(standaloneAuthClient, "POST", "/api/payroll/runs/:p_run_id/recalculate-bpjs"),
  validate: endpoint<unknown>(standaloneAuthClient, "POST", "/api/payroll/runs/:p_run_id/validate"),
  status: endpoint<unknown>(standaloneAuthClient, "POST", "/api/payroll/runs/:p_run_id/status"),
  unvalidate: endpoint<unknown>(standaloneAuthClient, "POST", "/api/payroll/runs/:p_run_id/unvalidate"),
  revisionStep: endpoint<unknown>(standaloneAuthClient, "POST", "/api/payroll/runs/:p_run_id/revision-step"),
  reopenLocked: endpoint<unknown>(standaloneAuthClient, "POST", "/api/payroll/runs/:p_run_id/reopen-locked"),
  reopenPaid: endpoint<unknown>(standaloneAuthClient, "POST", "/api/payroll/runs/:p_run_id/reopen-paid"),
  clone: endpoint<unknown>(standaloneAuthClient, "POST", "/api/payroll/runs/clone"),
  deleteDraft: endpoint<unknown>(standaloneAuthClient, "DELETE", "/api/payroll/runs/:p_run_id/draft"),
  removeEmployee: endpoint<unknown>(standaloneAuthClient, "POST", "/api/payroll/runs/:p_run_id/remove-employee"),
  validationChoices: endpoint<unknown>(standaloneAuthClient, "PUT", "/api/payroll/runs/:p_run_id/validation-choices"),
  override: endpoint<unknown>(standaloneAuthClient, "POST", "/api/payroll/overrides"),
  reportGrants: endpoint<{ items: Array<{ id: string; employee_id: string; employee_name: string; employee_no: string; view_type: "PPH21" | "ENTITY_BREAKDOWN" }> }>(standaloneAuthClient, "GET", "/api/payroll/report-grants"),
  setReportGrant: endpoint<unknown>(standaloneAuthClient, "POST", "/api/payroll/report-grants"),
  adjustment: endpoint<unknown>(standaloneAuthClient, "POST", "/api/payroll/adjustments"),
  paymentDecision: endpoint<unknown>(standaloneAuthClient, "POST", "/api/payroll/payment-decisions"),
  resultReview: endpoint<unknown>(standaloneAuthClient, "POST", "/api/payroll/result-reviews"),
  compensationRead: endpoint<Array<Record<string, unknown>>>(standaloneAuthClient, "POST", "/api/payroll/compensation/read"),
  compensationSave: endpoint<unknown>(standaloneAuthClient, "POST", "/api/payroll/compensation"),
  changePin: endpoint<unknown>(standaloneAuthClient, "POST", "/api/payroll/change-pin"),
  updatePolicy: endpoint<unknown>(standaloneAuthClient, "PUT", "/api/payroll/policy"),
  accountability: endpoint<{ report: Record<string, unknown> | null; attachments: Array<Record<string, unknown>>; superseded_count: number }>(standaloneAuthClient, "GET", "/api/payroll/runs/:p_run_id/accountability"),
  saveAccountability: endpoint<unknown>(standaloneAuthClient, "PUT", "/api/payroll/runs/:p_run_id/accountability"),
  attachmentLink: ({ p_run_id, p_attachment_id, download = false }: { p_run_id: string; p_attachment_id: string; download?: boolean }) =>
    toResult(standaloneAuthClient.requestOperation<{ url: string; expires_in: number }>(
      `/api/payroll/runs/${encodeURIComponent(p_run_id)}/accountability/attachments/${encodeURIComponent(p_attachment_id)}/link`,
      "POST", { download })),
  deleteAttachment: endpoint<{ deleted: boolean }>(standaloneAuthClient, "DELETE", "/api/payroll/runs/:p_run_id/accountability/attachments/:p_attachment_id"),
  uploadAttachment: (runId: string, file: File) => toResult(standaloneAuthClient.uploadOperation<{ id: string; file_name: string }>(
    `/api/payroll/runs/${encodeURIComponent(runId)}/accountability/attachments`, file, file.name)),
  slips: endpoint<Payslip[]>(standaloneAuthClient, "GET", "/api/me/payroll/slips"),
  reportAccess: endpoint<string[]>(standaloneAuthClient, "GET", "/api/me/payroll/report-access"),
  reportPeriods: (kind: "PPH21" | "ENTITY_BREAKDOWN") => toResult(standaloneAuthClient.requestOperation<{ items: Array<{ run_id: string; period_start: string; period_end: string; status: string }> }>(`/api/me/payroll/report-periods?kind=${kind}`)),
  tax: endpoint<{ rows: Array<Record<string, unknown>>; available_periods: unknown[] }>(standaloneAuthClient, "GET", "/api/tax/runs/:p_run_id/pph21"),
  entityBreakdown: endpoint<{ rows: Array<Record<string, unknown>> }>(standaloneAuthClient, "GET", "/api/payroll/runs/:p_run_id/entity-breakdown"),
  directorFinal: endpoint<PayrollRun[]>(standaloneAuthClient, "GET", "/api/payroll/director/final"),
  directorAccountability: endpoint<Array<{ employee_no: string; full_name: string; company: string; net_pay: number }>>(standaloneAuthClient, "GET", "/api/payroll/director/accountability"),
};
