import { standaloneAuthClient, type DirectoryQuery, type DirectoryEmployee } from "../../../lib/api/apiClient.ts";

export type EmployeeDetail = {
  id: string; employee_no: string; full_name: string; status: "active" | "inactive" | "on_leave";
  join_date: string | null; inactive_date: string | null;
  work_email: string | null; personal_email: string | null; mobile_phone: string | null;
  birth_place: string | null; birth_date: string | null; gender: string | null;
  marital_status: string | null; id_number: string | null;
  emergency_contact_name: string | null; emergency_contact_phone: string | null;
  employment_relationship: string | null; lifecycle_status: string | null;
  probation_start: string | null; probation_end: string | null;
  permanent_date: string | null; separation_effective_date: string | null;
  company_id: string; company: string; department: string; division: string;
  position_id: string; position: string; grade: string | null;
  work_location_id: string; work_location: string;
  employment_type_id: string; employment_type: string;
  education_level: string | null;
  addresses: Array<{ address_type: string; street_address: string | null; village: string | null;
    district: string | null; city: string | null; province: string | null; postal_code: string | null }>;
};

export type EmployeeDraft = {
  employee_no?: string; full_name: string; position_id: string;
  work_location_id: string; employment_type_id: string;
  join_date: string | null; work_email: string | null;
  status?: EmployeeDetail["status"]; inactive_date?: string | null; note?: string | null;
  employment_relationship?: "pkwtt" | "pkwt"; probation_end?: string | null;
  probation_months?: number; contract_start?: string | null; contract_end?: string | null;
  contract_no?: string | null; ptkp_code?: string | null; education_level?: string | null;
};

export type EmployeeReportDimension = "company" | "department" | "division" | "position" | "education" |
  "gender" | "employment" | "location" | "ptkp" | "status";
export type EmployeeReportRow = { id: string; employee_no: string; full_name: string; company: string;
  department: string; division: string; position: string; education_level: string | null;
  gender: string | null; employment_type: string; work_location: string | null; ptkp_code: string | null; status: string };
export type EmployeeReport = { dimension: EmployeeReportDimension; groups: Array<{ label: string; count: number }>;
  total: number; page: number; page_size: number; items: EmployeeReportRow[] };

export const employeeApi = {
  report: (dimension: EmployeeReportDimension, group: string | null = null, page = 1, pageSize = 50) =>
    standaloneAuthClient.requestOperation<EmployeeReport>(`/api/employees/report?${new URLSearchParams({ dimension,
      ...(group ? { group } : {}), page: String(page), page_size: String(pageSize) })}`),
  detail: (id: string) => standaloneAuthClient.requestOperation<{ employee: EmployeeDetail }>(`/api/employees/${encodeURIComponent(id)}`),
  create: (body: EmployeeDraft) => standaloneAuthClient.requestOperation<{ id: string; employee: EmployeeDetail }>("/api/employees", "POST", body),
  update: (id: string, body: EmployeeDraft) => standaloneAuthClient.requestOperation<{ employee: EmployeeDetail }>(`/api/employees/${encodeURIComponent(id)}`, "PATCH", body),
  async exportList(query: DirectoryQuery): Promise<DirectoryEmployee[]> {
    const first = await standaloneAuthClient.getDirectory({ ...query, page: 1, page_size: 50 });
    const pages = Math.ceil(first.total / 50);
    if (pages > 200) throw new Error("Hasil terlalu besar untuk ekspor browser. Persempit filter dahulu.");
    const items = [...first.items];
    for (let page = 2; page <= pages; page++) {
      const next = await standaloneAuthClient.getDirectory({ ...query, page, page_size: 50 });
      items.push(...next.items);
    }
    return items;
  },
};
