import { standaloneAuthClient, type AttendanceItem } from "../../auth/apiClient.ts";
import { getRequests } from "../../api/requests.ts";
import type { OperationRequest } from "../../api/client.ts";
import { payrollApi } from "../../modules/payroll/api/payroll.ts";
import { peopleRadarApi, type PeopleRadar } from "./peopleRadar.ts";
import { essApi, type BirthdayToday, type PortalSettings } from "../../api/ess.ts";
import { tasksApi } from "../../api/tasks.ts";
import type { AttendanceToday } from "../../auth/apiClient.ts";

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
  today: AttendanceToday | null;
  attendanceItems: AttendanceItem[] | null;
  portal: PortalSettings | null;
  photoUrl: string | null;
  birthdays: BirthdayToday[];
  newTaskCount: number;
};

export const emptyDashboardSummary = (): DashboardSummary => ({
  employees: null, pending: null, attendance: null, attendanceCount: null,
  lastAttendance: null, myRequests: null, latestPayroll: null, hcgaAttendance: null, director: null, peopleRadar: null,
  today: null, attendanceItems: null, portal: null, photoUrl: null, birthdays: [], newTaskCount: 0,
});

export async function loadDashboardSummary(reviewer: boolean, director: boolean, myEmployeeId: string | null = null): Promise<DashboardSummary> {
  const today = new Date();
  const date = (value: Date) => `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
  const start = date(new Date(today.getFullYear(), today.getMonth(), 1));
  const ess = essApi();
  const [employees, inbox, attendance, history, requests, slips, hcgaAttendance, directorData, peopleRadar, portal, photo, birthdays, tasks] = await Promise.allSettled([
    reviewer ? standaloneAuthClient.getDirectory({ page: 1, page_size: 1 }) : Promise.resolve(null),
    reviewer ? getRequests(true) : Promise.resolve(null),
    standaloneAuthClient.getAttendanceToday(),
    standaloneAuthClient.getAttendanceHistory(start, date(today)),
    getRequests(false),
    payrollApi.slips(),
    reviewer ? standaloneAuthClient.requestOperation<DashboardSummary["hcgaAttendance"]>("/api/dashboard/hcga-attendance") : Promise.resolve(null),
    director ? standaloneAuthClient.requestOperation<DashboardSummary["director"]>("/api/dashboard/director-summary") : Promise.resolve(null),
    reviewer ? peopleRadarApi.load() : Promise.resolve(null),
    ess.portalSettings(),
    myEmployeeId ? ess.profilePhotoLink() : Promise.resolve(null),
    ess.birthdaysToday(),
    myEmployeeId ? tasksApi().workspace() : Promise.resolve(null),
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
    today: attendance.status === "fulfilled" ? attendance.value : null,
    attendanceItems,
    portal: portal.status === "fulfilled" ? portal.value.data : null,
    photoUrl: photo.status === "fulfilled" ? photo.value?.data?.url ?? null : null,
    birthdays: birthdays.status === "fulfilled" ? birthdays.value.data ?? [] : [],
    newTaskCount: tasks.status === "fulfilled" ? (tasks.value?.data?.tasks ?? []).filter(task => task.assignee_id === myEmployeeId && task.status === "assigned").length : 0,
  };
}
