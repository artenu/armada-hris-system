export { standaloneAuthClient, StandaloneAuthClient, AuthApiError } from "../auth/apiClient.ts";
export type OperationRequest = {
 id: string; request_no: string; title: string; details: string; status: string; submitted_at: string;
 type_code: string; type_name: string; requester_name: string; employee_no: string;
 payload: Record<string, unknown>; attendance: null | { date: string; first_in: string | null; last_out: string | null; status: string };
 can_decide: boolean; can_cancel: boolean; takeover_required: boolean; current_approver: string;
 approval_note: string | null; timeline: Array<{ event: string; note: string | null; at: string }>;
};
export type Decision = { note?: string; takeover_reason?: string };
