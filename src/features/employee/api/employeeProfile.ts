import { standaloneAuthClient, type StandaloneAuthClient } from "../../../lib/api/client.ts";
import { toResult, enc } from "../../../lib/api/result.ts";
import type { ProfileAddress } from "../../profile/profileAddress.ts";

// V17 HCGA "Profil Karyawan". The only standalone contract that carries tax,
// BPJS and bank identity fields; HCGA-only in Node and in SQL.
export type FullProfile = Record<string, string | boolean | null> & { id: string; employee_no: string; full_name: string; status: "active" | "inactive" | "on_leave" };
export type FullProfileAddress = ProfileAddress & { address_type: "ktp" | "domicile" };
export type FullProfileResult = { profile: FullProfile; addresses: FullProfileAddress[] };
export const fullProfileFields = ["full_name", "company_id", "position_id", "work_location_id", "employment_type_id", "ptkp_code", "join_date", "work_email",
  "status", "inactive_date", "personal_email", "mobile_phone", "birth_place", "birth_date", "gender", "marital_status", "id_number", "npwp_number",
  "bpjs_health", "bpjs_employment", "bank_name", "bank_account_no", "bank_account_name", "address", "emergency_contact_name", "emergency_contact_phone",
  "contract_start", "contract_end"] as const;
export type RegionOption = { code: string; name: string; postal_code?: string | null };

export function employeeProfileApi(client: StandaloneAuthClient = standaloneAuthClient) {
  return {
    load: (id: string) => toResult(client.requestOperation<{ result: FullProfileResult }>(`/api/employees/${enc(id)}/full-profile`).then(body => body.result)),
    save: (id: string, body: { payload: Record<string, unknown>; ktp: ProfileAddress | null; domicile: ProfileAddress | null }) =>
      toResult(client.requestOperation<{ result: { profile?: FullProfile; addresses?: unknown[] } & FullProfile }>(`/api/employees/${enc(id)}/full-profile`, "PUT", body).then(r => r.result)),
    setProgramExclusion: (id: string, enabled: boolean, reason: string | null) =>
      toResult(client.requestOperation(`/api/employees/${enc(id)}/hr-program-exclusion`, "PUT", { enabled, reason })),
    uploadPhoto: (id: string, file: File) => toResult(client.uploadOperation<{ path: string }>(`/api/employees/${enc(id)}/photo`, file, file.name)),
    photoLink: (id: string) => toResult(client.requestOperation<{ url: string | null }>(`/api/employees/${enc(id)}/photo-link`)),
    regions: (level: string, parent?: string) => client.requestOperation<{ items: RegionOption[] }>(`/api/employees/regions?${new URLSearchParams({ level, ...(parent ? { parent } : {}) })}`),
  };
}
