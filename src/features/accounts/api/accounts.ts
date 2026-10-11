import { standaloneAuthClient, type StandaloneAuthClient } from "../../../lib/api/client.ts";
import { endpoint } from "../../../lib/api/ops.ts";

// V17 "Akun" (Super Admin). Fixed Node routes only; each V17 SQL function
// repeats its own Super Admin / HCGA check.
export type AccountStatus = "active" | "invited" | "suspended" | "disabled";
export type AccountRow = { user_id: string; email: string; full_name: string; status: AccountStatus; last_seen_at: string | null;
  created_at: string; employee_no: string | null; employee_name: string | null; roles: string; employee_id: string | null;
  fingerprint_no: string | null; biodata_work_email: string | null };
export type AccountEmployee = { id: string; employee_no: string; full_name: string; status: string; work_email: string | null };
export type AccountRole = "employee" | "function_admin" | "director";
export type TemporaryCredential = { full_name: string; login_email: string; temporary_password: string; is_new_account: boolean; warning: string | null };

export function accountsApi(client: StandaloneAuthClient = standaloneAuthClient) {
  return {
    directory: endpoint<{ accounts: AccountRow[]; employees: AccountEmployee[] }>(client, "GET", "/api/accounts"),
    create: endpoint<{ user_id: string; login_email: string; full_name: string; warning: string | null }>(client, "POST", "/api/accounts"),
    linkEmployee: endpoint(client, "POST", "/api/accounts/:p_id/employee-link"),
    setStatus: endpoint(client, "PUT", "/api/accounts/:p_id/status"),
    setRole: endpoint(client, "PUT", "/api/accounts/:p_id/role"),
    setEmail: endpoint(client, "PUT", "/api/accounts/:p_id/email"),
    temporaryPassword: endpoint<TemporaryCredential>(client, "POST", "/api/accounts/employees/:p_id/temporary-password"),
    setFingerprint: endpoint(client, "PUT", "/api/accounts/employees/:p_id/fingerprint"),
  };
}
