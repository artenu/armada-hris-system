import { standaloneAuthClient, type AttendanceItem } from "../../auth/apiClient.ts";
import { getRequests } from "../../api/requests.ts";
import type { OperationRequest } from "../../api/client.ts";
import { payrollApi } from "../../modules/payroll/api/payroll.ts";
import { peopleRadarApi, type PeopleRadar } from "./peopleRadar.ts";

export type DashboardSummary = {
  employees: number | null;
  pending: number | null;
  attendance: string | null;
  attendanceCount: number | null;
  lastAttendance: AttendanceItem | null;
  myRequests: OperationRequest[] | null;
  latestPayroll: { net_pay: number; period_end: string } | null;
  hcgaAttendance: { recorded: number; present: number; late: number; absent: number; leave: number } | null;
  director: { headcount: { active: number; inactive: number; direct_reports: number };
    attendance: { present: number; late: number; absent: number; leave: number };
    pending_requests: number } | null;
  peopleRadar: PeopleRadar | null;
};

export const emptyDashboardSummary = (): DashboardSummary => ({
  employees: null, pending: null, attendance: null, attendanceCount: null,
  lastAttendance: null, myRequests: null, latestPayroll: null, hcgaAttendance: null, director: null, peopleRadar: null,
});

export async function loadDashboardSummary(reviewer: boolean, director: boolean): Promise<DashboardSummary> {
  const today = new Date();
  const date = (value: Date) => `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
  const start = date(new Date(today.getFullYear(), today.getMonth(), 1));
  const [employees, inbox, attendance, history, requests, slips, hcgaAttendance, directorData, peopleRadar] = await Promise.allSettled([
    reviewer ? standaloneAuthClient.getDirectory({ page: 1, page_size: 1 }) : Promise.resolve(null),
    reviewer ? getRequests(true) : Promise.resolve(null),
    standaloneAuthClient.getAttendanceToday(),
    standaloneAuthClient.getAttendanceHistory(start, date(today)),
    getRequests(false),
    payrollApi.slips(),
    reviewer ? standaloneAuthClient.requestOperation<DashboardSummary["hcgaAttendance"]>("/api/dashboard/hcga-attendance") : Promise.resolve(null),
    director ? standaloneAuthClient.requestOperation<DashboardSummary["director"]>("/api/dashboard/director-summary") : Promise.resolve(null),
    reviewer ? peopleRadarApi.load() : Promise.resolve(null),
  ]);
  const attendanceItems = history.status === "fulfilled" ? history.value.items : null;
  const newestAttendance = attendanceItems?.reduce<AttendanceItem | null>((latest, item) =>
    !latest || item.attendance_date > latest.attendance_date ? item : latest, null) || null;
  const ownRequests = requests.status === "fulfilled"
    ? [...requests.value.items].sort((a, b) => b.submitted_at.localeCompare(a.submitted_at)) : null;
  return {
    employees: employees.status === "fulfilled" ? employees.value?.total ?? null : null,
    pending: inbox.status === "fulfilled" ? inbox.value?.items.filter((item) => ["submitted", "in_review"].includes(item.status)).length ?? null : null,
    attendance: attendance.status === "fulfilled" ? attendance.value.status || "Belum absen" : null,
    attendanceCount: attendanceItems?.length ?? null,
    lastAttendance: newestAttendance,
    myRequests: ownRequests,
    latestPayroll: slips.status === "fulfilled" && !slips.value.error ? slips.value.data?.[0] || null : null,
    hcgaAttendance: hcgaAttendance.status === "fulfilled" ? hcgaAttendance.value : null,
    director: directorData.status === "fulfilled" ? directorData.value : null,
    peopleRadar: peopleRadar.status === "fulfilled" ? peopleRadar.value : null,
  };
}
