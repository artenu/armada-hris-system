import { standaloneAuthClient } from "../../../lib/api/apiClient.ts";

export type EmploymentReminder = { employee_id: string; employee_no: string; full_name: string;
  reminder_type: "probation" | "contract"; due_date: string; days_remaining: number;
  contract_id: string | null; pending_assessment_id: string | null };
export type Birthday = { employee_id: string; employee_no: string; full_name: string;
  due_date: string; days_remaining: number };
export type PeopleRadar = { birthdays: Birthday[]; employment_reminders: EmploymentReminder[] };

export const peopleRadarApi = {
  load: () => standaloneAuthClient.requestOperation<PeopleRadar>("/api/dashboard/people-radar"),
  followup: (id: string, body: { action: "EXTENDED" | "PROMOTED_PERMANENT" | "NOT_RENEWED";
    note: string; new_end_date: string | null }) => standaloneAuthClient.requestOperation(
      `/api/dashboard/employment-reminders/${encodeURIComponent(id)}/contract-followup`, "POST", body),
  confirmPermanent: (employeeId: string, assessmentId: string) => standaloneAuthClient.requestOperation(
    `/api/dashboard/employees/${encodeURIComponent(employeeId)}/confirm-permanent`, "POST",
    { assessment_id: assessmentId, note: null }),
};
