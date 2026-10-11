import { standaloneAuthClient, type StandaloneAuthClient } from "../../../lib/api/client.ts";
import { endpoint } from "../../../lib/api/ops.ts";
import { toResult, enc } from "../../../lib/api/result.ts";

// HCGA Pusat Absensi (V17.37). Every method is bound to one fixed Node route;
// the backend re-checks HCGA and the V17 SQL functions check again.
export type RosterEmployee = { id: string; employee_no: string; full_name: string; status: "active" | "inactive" | "on_leave";
  company_code: string | null; position: string | null; always_present: boolean | null; join_date: string | null; inactive_date: string | null };
export type AttendanceRow = { id: string; attendance_date: string; employee_id: string; employee_no: string; full_name: string;
  position: string; work_location: string; shift_code: string; shift_name: string; first_in: string | null; last_out: string | null;
  status: string; late_minutes: number; early_leave_minutes: number; worked_minutes: number; payable_day: number;
  calculation_note?: string | null; employee_marker?: "KB" | "KR" | null };
export type OperationalDayRow = { id: string; attendance_period_id: string; period_code: string; company_code: string; company_name: string;
  work_date: string; day_type: string; is_payable_day: boolean; notes: string | null };
export type ShiftRow = { id: string; code: string; name: string; start_time: string; end_time: string; crosses_midnight: boolean;
  late_tolerance_minutes: number; break_minutes: number; is_active: boolean; logical_code?: string | null; version_effective_from?: string | null; is_off?: boolean };
export type WeeklyPatternRow = { id: string; code: string; name: string; description: string | null; is_active: boolean };
export type WeeklyPatternDayRow = { pattern_id: string; weekday: number; shift_id: string | null; is_off: boolean };
export type PatternAssignmentRow = { id: string; employee_id: string; pattern_id: string; calendar_id: string | null; effective_from: string; effective_until: string | null };
export type ScheduleOverrideRow = { id: string; employee_id: string; start_date: string; end_date: string; shift_id: string | null; is_off: boolean; reason: string; created_at: string };
export type CalendarRow = { id: string; code: string; name: string; effective_from: string; effective_until: string | null; is_active: boolean };
export type PeriodRow = { id: string; code: string; start_date: string; end_date: string; status: string };
export type AttendanceSettings = { shifts: ShiftRow[]; calendars: CalendarRow[]; periods: PeriodRow[]; weekly_patterns: WeeklyPatternRow[];
  weekly_pattern_days: WeeklyPatternDayRow[]; pattern_assignments: PatternAssignmentRow[]; schedule_overrides: ScheduleOverrideRow[] };
export type ImportRow = { employee_no: string; fingerprint_no?: string; attendance_date: string; first_in: string; last_out: string; status: string; source_note: string };
export type ImportResult = { inserted: number; recovered?: number; skipped_existing: number; unmatched_employee: number; invalid?: number };
export type LeaveBalanceRow = { employee_id: string; employee_no: string; full_name: string; employee_status: string; company: string | null;
  department: string | null; position: string | null; join_date: string | null; always_present: boolean | null; opening_balance: number;
  earned: number; carried_forward: number; used: number; reserved: number; available: number };
export type LeaveBalanceResult = { year: number; rows: LeaveBalanceRow[] };
export type LeaveCard = {
  employee: { employee_id: string; employee_no: string; full_name: string; id_number: string | null; position: string | null;
    company: string | null; department: string | null; join_date: string | null; employee_status: string | null };
  year: number; kuota_tahunan: number; sisa_cuti_awal: number;
  entries: Array<{ no: number; tanggal_pengajuan: string | null; jenis: string; mulai: string | null; selesai: string | null;
    lama: number | string; sisa_kuota: number | string | null; keterangan: string | null; status: string }>;
};

export function attendanceAdminApi(client: StandaloneAuthClient = standaloneAuthClient) {
  const b = "/api/attendance/admin";
  return {
    settings: endpoint<AttendanceSettings>(client, "GET", `${b}/settings`),
    roster: endpoint<RosterEmployee[]>(client, "GET", `${b}/roster`),
    daily: endpoint<AttendanceRow[]>(client, "GET", `${b}/daily`),
    periodCalendar: endpoint<OperationalDayRow[]>(client, "GET", `${b}/periods/:p_id/calendar`),
    openPeriod: endpoint<number>(client, "POST", `${b}/periods`),
    importRows: endpoint<ImportResult>(client, "POST", `${b}/import`),
    manual: endpoint<{ saved?: boolean; had_existing?: boolean }>(client, "POST", `${b}/manual`),
    manualRange: endpoint<{ processed_days?: number; skipped_days?: number }>(client, "POST", `${b}/manual-range`),
    createShift: endpoint(client, "POST", `${b}/shifts`),
    updateShift: endpoint(client, "PUT", `${b}/shifts/:p_id`),
    assignShift: endpoint(client, "POST", `${b}/shift-assignments`),
    saveWeeklyPattern: endpoint(client, "POST", `${b}/weekly-patterns`),
    assignWeeklyPattern: endpoint(client, "POST", `${b}/pattern-assignments`),
    createScheduleOverride: endpoint(client, "POST", `${b}/schedule-overrides`),
    recalculate: endpoint<{ processed?: number; rows_before?: number; rows_after?: number }>(client, "POST", `${b}/recalculate`),
    leaveBalances: (year: number) => toResult(client.requestOperation<LeaveBalanceResult>(`/api/leave/balances?year=${year}`)),
    leaveCard: (employeeId: string, year: number) => toResult(client.requestOperation<LeaveCard>(`/api/leave/employees/${enc(employeeId)}/card?year=${year}`)),
  };
}
