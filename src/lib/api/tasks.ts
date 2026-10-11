import { standaloneAuthClient, type StandaloneAuthClient } from "./client.ts";
import { endpoint } from "./ops.ts";

// V17 "Organisasi" master and "Penugasan". Fixed Node routes; the SQL
// functions scope tasks by the caller's employee and re-check admin rights.
export type OrgRow = { id: string; code: string; name: string; is_active?: boolean; company_id?: string; department_id?: string; division_id?: string; grade_id?: string | null };
export type OrganizationMaster = { companies: OrgRow[]; departments: OrgRow[]; divisions: OrgRow[]; positions: OrgRow[]; grades: OrgRow[] };
export type ReportingLineRow = { employee_id: string; employee_no: string; full_name: string; status: string; manager_id: string | null;
  manager_no: string | null; manager_name: string | null; department: string; position: string };
export type EmployeeTaskRow = { id: string; task_no: string; title: string; description: string | null; assigner_id: string; assigner_name: string;
  assigner_position: string; assignee_id: string; assignee_name: string; assignee_position: string; priority: "low" | "normal" | "high" | "urgent";
  status: string; progress: number; due_at: string | null; cross_division: boolean; recipient_manager_id: string | null;
  result_note: string | null; blocker_note: string | null; overdue: boolean };
export type TaskWorkspace = { reporting_lines: ReportingLineRow[]; tasks: EmployeeTaskRow[]; archived_tasks: EmployeeTaskRow[] };

export function tasksApi(client: StandaloneAuthClient = standaloneAuthClient) {
  return {
    organization: endpoint<OrganizationMaster>(client, "GET", "/api/organization"),
    createOrganizationUnit: endpoint<string>(client, "POST", "/api/organization/units"),
    setManager: endpoint(client, "PUT", "/api/organization/employees/:p_employee_id/manager"),
    workspace: endpoint<TaskWorkspace>(client, "GET", "/api/me/tasks"),
    create: endpoint<string>(client, "POST", "/api/me/tasks"),
    progress: endpoint(client, "POST", "/api/me/tasks/:p_task_id/progress"),
    review: endpoint(client, "POST", "/api/me/tasks/:p_task_id/review"),
    crossApproval: endpoint(client, "POST", "/api/me/tasks/:p_task_id/cross-approval"),
  };
}
