"use client";
// V17.37 HCGA "Pusat Absensi" (LegacyHome activeTab "Absensi"): launcher,
// report matrix, quick fix, leave balance/control card, shift settings,
// attendance settings and the manual entry modal. Markup and rules are ported
// from LegacyHome.tsx; Supabase reads/RPCs are replaced by fixed Node routes.
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { attendanceAdminApi, type AttendanceRow, type CalendarRow, type LeaveBalanceRow, type OperationalDayRow,
  type PatternAssignmentRow, type PeriodRow, type RosterEmployee, type ScheduleOverrideRow, type ShiftRow,
  type WeeklyPatternDayRow, type WeeklyPatternRow } from "./api/attendanceAdmin.ts";
import { AttendanceMatrix } from "./AttendanceMatrix.tsx";
import { parseAttendanceBackup } from "./attendanceImport.ts";
import { formatPeriodLabel, localDateKey } from "../../lib/legacyPrint.ts";
import { buildKartuKendaliPdfBlob, type KartuKendaliEntry } from "../../lib/documents/kartuKendaliPdf.ts";
import PdfBiodataViewer from "../../components/PdfBiodataViewer.tsx";
import { GeofencePanel } from "./GeofencePanel.tsx";
import { ApprovedLeavePanel } from "./ApprovedLeavePanel.tsx";

type Section = "home" | "report" | "quick-fix" | "leave-balance" | "shift" | "settings";
const api = attendanceAdminApi();
const today = () => new Date().toISOString().slice(0, 10);
const freshManualEntry = () => ({ employee_id: "", attendance_date: today(), end_date: today(), first_in: "", last_out: "", status: "present", reason: "", duty_in: false, duty_out: false });

export function AttendanceAdminModule({ onOpenApprovals }: { onOpenApprovals?: () => void }) {
  const [attendanceSection, setAttendanceSection] = useState<Section>("home");
  const [attendanceMessage, setAttendanceMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [employees, setEmployees] = useState<RosterEmployee[]>([]);
  const [attendanceRows, setAttendanceRows] = useState<AttendanceRow[]>([]);
  const [shifts, setShifts] = useState<ShiftRow[]>([]);
  const [calendars, setCalendars] = useState<CalendarRow[]>([]);
  const [periods, setPeriods] = useState<PeriodRow[]>([]);
  const [weeklyPatterns, setWeeklyPatterns] = useState<WeeklyPatternRow[]>([]);
  const [weeklyPatternDays, setWeeklyPatternDays] = useState<WeeklyPatternDayRow[]>([]);
  const [patternAssignments, setPatternAssignments] = useState<PatternAssignmentRow[]>([]);
  const [scheduleOverrides, setScheduleOverrides] = useState<ScheduleOverrideRow[]>([]);
  const [workPeriodKey, setWorkPeriodKey] = useState("");
  const [reportFrom, setReportFrom] = useState(new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10));
  const [reportTo, setReportTo] = useState(today());
  const [reportEmployees, setReportEmployees] = useState<string[]>([]);
  const [selectedPeriodId, setSelectedPeriodId] = useState("");
  const [operationalDays, setOperationalDays] = useState<OperationalDayRow[]>([]);
  const [periodModal, setPeriodModal] = useState(false);
  const [newPeriodMonth, setNewPeriodMonth] = useState(new Date().toISOString().slice(0, 7));
  const [attendanceImporting, setAttendanceImporting] = useState(false);
  const [manualModal, setManualModal] = useState(false);
  const [manualEntry, setManualEntry] = useState(freshManualEntry);
  const [manualEmployeeStatus, setManualEmployeeStatus] = useState<"active" | "inactive" | "all">("active");
  const [manualExisting, setManualExisting] = useState<AttendanceRow | null>(null);
  const [manualLoading, setManualLoading] = useState(false);
  const [manualSuccess, setManualSuccess] = useState("");
  const [quickFixEmployeeId, setQuickFixEmployeeId] = useState("");
  const [quickFixOpenDate, setQuickFixOpenDate] = useState<string | null>(null);
  const [quickFixDraft, setQuickFixDraft] = useState({ first_in: "", last_out: "", status: "present" });
  const [quickFixSaving, setQuickFixSaving] = useState(false);
  const [quickFixMessage, setQuickFixMessage] = useState("");
  const [leaveBalances, setLeaveBalances] = useState<{ year: number; rows: LeaveBalanceRow[] }>({ year: new Date().getFullYear(), rows: [] });
  const [leaveBalanceLoading, setLeaveBalanceLoading] = useState(false);
  const [leaveBalanceMessage, setLeaveBalanceMessage] = useState("");
  const [leaveBalanceSearch, setLeaveBalanceSearch] = useState("");
  const [leaveBalanceStatus, setLeaveBalanceStatus] = useState<"active" | "all">("active");
  const [pdfBusyId, setPdfBusyId] = useState<string | null>(null);
  const [pdfViewer, setPdfViewer] = useState<{ title: string; blobUrl: string; fileName: string } | null>(null);
  const [shiftWorkspaceTab, setShiftWorkspaceTab] = useState<"times" | "patterns" | "placement" | "override">("times");
  const [shiftModal, setShiftModal] = useState(false);
  const [newShift, setNewShift] = useState({ code: "", name: "", start_time: "08:00", end_time: "17:00", late_tolerance_minutes: 10, break_minutes: 60 });
  const [editingShift, setEditingShift] = useState<ShiftRow | null>(null);
  const [shiftEdit, setShiftEdit] = useState({ name: "", start_time: "08:00", end_time: "17:00", late_tolerance_minutes: 10, break_minutes: 60, effective_from: today(), recalculate_existing: true, recalculate_from: "", recalculate_to: "" });
  const [patternForm, setPatternForm] = useState({ code: "", name: "", description: "", days: [1, 2, 3, 4, 5, 6, 7].map(weekday => ({ weekday, shift_id: "", is_off: weekday === 7 })) });
  const [selectedScheduleEmployees, setSelectedScheduleEmployees] = useState<string[]>([]);
  const [patternPlacement, setPatternPlacement] = useState({ pattern_id: "", calendar_id: "", effective_from: today(), effective_until: "" });
  const [scheduleOverride, setScheduleOverride] = useState({ start_date: today(), end_date: today(), shift_id: "", is_off: false, reason: "" });
  const reportRequest = useRef(0);

  const periodChoices = useMemo(() => periods.reduce<Array<{ key: string; label: string; start_date: string; end_date: string; representative_id: string }>>((choices, period) => {
    const key = `${period.start_date}|${period.end_date}`;
    if (!choices.some(choice => choice.key === key)) choices.push({ key, label: formatPeriodLabel(period.start_date, period.end_date), start_date: period.start_date, end_date: period.end_date, representative_id: period.id });
    return choices;
  }, []), [periods]);
  const activeWorkPeriod = periodChoices.find(period => period.key === workPeriodKey);
  const monthlyPeriodOptions = Array.from({ length: 12 }, (_, index) => {
    const year = new Date().getFullYear();
    const monthStart = new Date(year, index, 1);
    const startDate = localDateKey(new Date(year, index - 1, 26));
    const endDate = localDateKey(new Date(year, index, 25));
    const opened = periods.some(period => period.start_date === startDate && period.end_date === endDate);
    const eligible = today() >= startDate;
    return { value: `${year}-${String(index + 1).padStart(2, "0")}`, label: monthStart.toLocaleDateString("id-ID", { month: "long", year: "numeric" }),
      startDate, endDate, opened, eligible, status: opened ? "Sudah dibuka" : eligible ? "Siap dibuka" : "Belum dapat dibuka" };
  });
  const selectedNewPeriod = monthlyPeriodOptions.find(period => period.value === newPeriodMonth);
  const effectiveReportPeriod = activeWorkPeriod || periodChoices.find(period => period.start_date === reportFrom && period.end_date === reportTo);
  const attendanceRosterEmployees = employees.filter(employee => {
    const start = effectiveReportPeriod?.start_date || (workPeriodKey === "manual" ? reportFrom : "");
    const end = effectiveReportPeriod?.end_date || (workPeriodKey === "manual" ? reportTo : "");
    if (!start || !end) return employee.status !== "inactive";
    return (!employee.join_date || employee.join_date <= end) && (!employee.inactive_date || employee.inactive_date >= start);
  });
  const activeScheduleEmployees = employees.filter(employee => employee.status === "active");

  async function loadAttendanceSettings() {
    const { data, error } = await api.settings();
    if (error || !data) { setAttendanceMessage(error?.message || "Pengaturan absensi belum dapat dimuat."); return; }
    setShifts(data.shifts); setCalendars(data.calendars); setPeriods(data.periods); setWeeklyPatterns(data.weekly_patterns);
    setWeeklyPatternDays(data.weekly_pattern_days); setPatternAssignments(data.pattern_assignments); setScheduleOverrides(data.schedule_overrides);
    if (!workPeriodKey && data.periods.length) {
      const preferred = data.periods.find(item => today() >= item.start_date && today() <= item.end_date) ?? data.periods[0];
      setWorkPeriodKey(`${preferred.start_date}|${preferred.end_date}`); setReportFrom(preferred.start_date); setReportTo(preferred.end_date);
      void loadOperationalCalendar(preferred.id);
    }
  }
  async function loadOperationalCalendar(periodId: string) {
    setSelectedPeriodId(periodId);
    if (!periodId) { setOperationalDays([]); return; }
    const { data } = await api.periodCalendar({ p_id: periodId });
    setOperationalDays(data ?? []);
  }
  async function loadAttendanceReport(from = reportFrom, to = reportTo, mode = workPeriodKey) {
    const requestId = ++reportRequest.current;
    if (!mode) { setAttendanceRows([]); return; }
    if (!from || !to || from > to) return;
    const { data, error } = await api.daily({ p_from: from, p_to: to });
    if (requestId !== reportRequest.current) return;
    if (error) { setAttendanceMessage(`Laporan absensi belum dapat dimuat: ${error.message}`); return; }
    setAttendanceRows(data ?? []);
  }
  useEffect(() => {
    void api.roster().then(({ data, error }) => { if (data) setEmployees(data); else if (error) setAttendanceMessage(error.message); });
    void loadAttendanceSettings();
  }, []);
  useEffect(() => { void loadAttendanceReport(); }, [reportFrom, reportTo, workPeriodKey]);
  useEffect(() => {
    if (!manualModal || !manualEntry.employee_id || !manualEntry.attendance_date) { setManualExisting(null); return; }
    let cancelled = false; setManualLoading(true);
    void api.daily({ p_from: manualEntry.attendance_date, p_to: manualEntry.attendance_date }).then(({ data }) => {
      if (cancelled) return; setManualLoading(false);
      setManualExisting(data?.find(row => row.employee_id === manualEntry.employee_id) ?? null);
    });
    return () => { cancelled = true; };
  }, [manualModal, manualEntry.employee_id, manualEntry.attendance_date]);

  function applyWorkPeriod(key: string) {
    setWorkPeriodKey(key);
    const period = periodChoices.find(item => item.key === key);
    if (!period) return;
    setReportFrom(period.start_date); setReportTo(period.end_date);
    void loadOperationalCalendar(period.representative_id);
  }
  function changeReportFrom(value: string) {
    if (workPeriodKey === "manual") { setReportFrom(value); if (reportTo < value) setReportTo(value); return; }
    if (!activeWorkPeriod) return;
    const from = value < activeWorkPeriod.start_date ? activeWorkPeriod.start_date : value;
    const latest = new Date(`${from}T00:00:00`); latest.setDate(latest.getDate() + 29);
    const maximum = localDateKey(latest) < activeWorkPeriod.end_date ? localDateKey(latest) : activeWorkPeriod.end_date;
    setReportFrom(from);
    if (reportTo > maximum || reportTo < from) setReportTo(maximum);
  }
  function changeReportTo(value: string) {
    if (workPeriodKey === "manual") { setReportTo(value); return; }
    if (!activeWorkPeriod) return;
    const latest = new Date(`${reportFrom}T00:00:00`); latest.setDate(latest.getDate() + 29);
    const maximum = localDateKey(latest) < activeWorkPeriod.end_date ? localDateKey(latest) : activeWorkPeriod.end_date;
    if (value > maximum) { setReportTo(maximum); setAttendanceMessage("Rentang laporan dibatasi maksimum 30 hari dan tidak boleh melewati periode terpilih."); }
    else setReportTo(value);
  }
  function exportAttendance() {
    const exportRows = attendanceRows.filter(row => reportEmployees.length === 0 || reportEmployees.includes(row.employee_id));
    const rows = [["Tanggal", "NIK", "Nama", "Lokasi", "Shift", "Masuk", "Keluar", "Terlambat (menit)", "Jam Kerja (menit)", "Status"],
      ...exportRows.map(r => [r.attendance_date, r.employee_no, r.full_name, r.work_location, r.shift_code,
        r.first_in ? new Date(r.first_in).toLocaleTimeString("id-ID") : "", r.last_out ? new Date(r.last_out).toLocaleTimeString("id-ID") : "",
        r.late_minutes, r.worked_minutes, r.status])];
    // Spreadsheet formula prefixes are neutralized, as in the standalone Employee export.
    const csv = rows.map(row => row.map(v => `"${String(v ?? "").replace(/^([=+\-@])/, "'$1").replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv" }));
    a.download = `laporan-absensi-${reportFrom}-${reportTo}.csv`;
    a.click(); URL.revokeObjectURL(a.href);
  }
  async function importAttendanceBackup(file?: File) {
    if (!file) return; setAttendanceImporting(true); setAttendanceMessage("Membaca dan memvalidasi backup absensi");
    try {
      const { rows, unsupported, aliases, fallbacks } = await parseAttendanceBackup(file, employees);
      let inserted = 0, recovered = 0, skipped = 0, unmatched = 0, invalid = 0;
      for (let i = 0; i < rows.length; i += 150) {
        const { data, error } = await api.importRows({ p_rows: rows.slice(i, i + 150) });
        if (error || !data) throw new Error(error?.message || "Fungsi impor absensi belum terpasang");
        inserted += Number(data.inserted || 0); recovered += Number(data.recovered || 0); skipped += Number(data.skipped_existing || 0);
        unmatched += Number(data.unmatched_employee || 0); invalid += Number(data.invalid || 0);
      }
      setAttendanceMessage(`Impor selesai: ${inserted} tanggal kosong diisi, ${recovered} data yang pernah tertimpa berhasil dipulihkan, ${skipped} data lama dipertahankan, ${unmatched} karyawan tidak cocok, ${invalid} baris tidak valid.${aliases.length ? ` Nama diselaraskan: ${aliases.join(", ")}.` : ""}${fallbacks.length ? ` Nama memakai fallback fingerprint/perlu dicek: ${fallbacks.join(", ")}.` : ""}${unsupported ? ` ${unsupported} baris sumber tidak dapat dibaca.` : ""}`);
      await loadAttendanceReport();
    } catch (error) { setAttendanceMessage(`Impor gagal: ${error instanceof Error ? error.message : String(error)}`); }
    finally { setAttendanceImporting(false); }
  }
  async function openOperationalPeriod(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSubmitting(true);
    const { data, error } = await api.openPeriod({ p_period_month: `${newPeriodMonth}-01` });
    setAttendanceMessage(error ? error.message : `Periode berhasil dibuka untuk ${data} perusahaan. Payroll dan kalender harian sudah dibuat.`);
    if (!error) { setPeriodModal(false); await loadAttendanceSettings(); }
    setSubmitting(false);
  }
  async function createShift(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSubmitting(true);
    const { error } = await api.createShift(newShift);
    setAttendanceMessage(error ? error.message : "Shift baru berhasil disimpan.");
    if (!error) { setShiftModal(false); await loadAttendanceSettings(); }
    setSubmitting(false);
  }
  function openShiftEdit(shift: ShiftRow) {
    const period = activeWorkPeriod ?? periodChoices[0];
    setEditingShift(shift);
    setShiftEdit({ name: shift.name, start_time: shift.start_time.slice(0, 5), end_time: shift.end_time.slice(0, 5), late_tolerance_minutes: shift.late_tolerance_minutes,
      break_minutes: shift.break_minutes, effective_from: period?.start_date ?? today(), recalculate_existing: true,
      recalculate_from: period?.start_date ?? "", recalculate_to: period?.end_date ?? "" });
  }
  async function updateShift(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!editingShift) return; setSubmitting(true);
    const { error } = await api.updateShift({ p_id: editingShift.id, name: shiftEdit.name, start_time: shiftEdit.start_time, end_time: shiftEdit.end_time,
      late_tolerance_minutes: shiftEdit.late_tolerance_minutes, break_minutes: shiftEdit.break_minutes, effective_from: shiftEdit.effective_from,
      recalculate_from: shiftEdit.recalculate_existing ? shiftEdit.recalculate_from || null : null,
      recalculate_to: shiftEdit.recalculate_existing ? shiftEdit.recalculate_to || null : null });
    setAttendanceMessage(error ? error.message : "Shift berhasil diperbarui. Versi lama tetap tersimpan untuk histori.");
    if (!error) { setEditingShift(null); await loadAttendanceSettings(); if (shiftEdit.recalculate_existing) await loadAttendanceReport(); }
    setSubmitting(false);
  }
  function toggleScheduleEmployee(id: string) { setSelectedScheduleEmployees(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id]); }
  async function saveWeeklyPattern(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSubmitting(true);
    const days = patternForm.days.map(day => ({ ...day, shift_id: day.is_off ? null : day.shift_id }));
    if (days.some(day => !day.is_off && !day.shift_id)) { setAttendanceMessage("Pilih jam kerja atau OFF untuk seluruh hari Senin–Minggu."); setSubmitting(false); return; }
    const { error } = await api.saveWeeklyPattern({ p_code: patternForm.code, p_name: patternForm.name, p_description: patternForm.description, p_days: days });
    setAttendanceMessage(error ? error.message : "Pola shift mingguan berhasil disimpan.");
    if (!error) { setPatternForm({ code: "", name: "", description: "", days: [1, 2, 3, 4, 5, 6, 7].map(weekday => ({ weekday, shift_id: "", is_off: weekday === 7 })) }); await loadAttendanceSettings(); }
    setSubmitting(false);
  }
  async function assignWeeklyPattern(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selectedScheduleEmployees.length) { setAttendanceMessage("Pilih minimal satu karyawan."); return; } setSubmitting(true);
    const { error } = await api.assignWeeklyPattern({ p_employee_ids: selectedScheduleEmployees, p_pattern_id: patternPlacement.pattern_id, p_calendar_id: patternPlacement.calendar_id || null,
      p_effective_from: patternPlacement.effective_from, p_effective_until: patternPlacement.effective_until || null });
    setAttendanceMessage(error ? error.message : `Pola shift diterapkan ke ${selectedScheduleEmployees.length} karyawan.`);
    if (!error) await loadAttendanceSettings(); setSubmitting(false);
  }
  async function saveScheduleOverride(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selectedScheduleEmployees.length) { setAttendanceMessage("Pilih minimal satu karyawan."); return; } setSubmitting(true);
    const { error } = await api.createScheduleOverride({ p_employee_ids: selectedScheduleEmployees, p_start_date: scheduleOverride.start_date, p_end_date: scheduleOverride.end_date,
      p_shift_id: scheduleOverride.is_off ? null : scheduleOverride.shift_id, p_is_off: scheduleOverride.is_off, p_reason: scheduleOverride.reason });
    setAttendanceMessage(error ? error.message : `Jadwal khusus tersimpan untuk ${selectedScheduleEmployees.length} karyawan.`);
    if (!error) await loadAttendanceSettings(); setSubmitting(false);
  }
  async function recalculateAttendanceFromSchedule() {
    const period = activeWorkPeriod ?? periodChoices[0];
    if (!period) { setAttendanceMessage("Buka atau pilih periode absensi terlebih dahulu."); return; }
    setSubmitting(true);
    setAttendanceMessage(`Menghitung ulang status kehadiran periode ${period.start_date} s.d. ${period.end_date} tanpa menghapus data mesin...`);
    const { data, error } = await api.recalculate({ p_start: period.start_date, p_end: period.end_date });
    if (error) setAttendanceMessage(error.message);
    else {
      setAttendanceMessage(`Proses ulang selesai: ${data?.processed ?? 0} catatan diperbarui. Jam masuk–keluar tetap tersimpan (${data?.rows_before ?? 0} → ${data?.rows_after ?? 0} baris).`);
      await Promise.all([loadAttendanceReport(), loadAttendanceSettings()]);
    }
    setSubmitting(false);
  }
  function openFreshManualAttendance() { setManualExisting(null); setManualSuccess(""); setManualEntry(freshManualEntry()); setManualModal(true); }
  function closeManualAttendance() { setManualModal(false); setManualExisting(null); setManualLoading(false); setManualSuccess(""); setManualEntry(freshManualEntry()); }
  async function saveManualAttendance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setManualSuccess(""); setAttendanceMessage(""); setSubmitting(true);
    const entry = { ...manualEntry };
    const isRange = entry.end_date > entry.attendance_date;
    const { data, error } = isRange
      ? await api.manualRange({ p_employee_id: entry.employee_id, p_start_date: entry.attendance_date, p_end_date: entry.end_date, p_first_in: entry.first_in || null,
        p_last_out: entry.last_out || null, p_status: entry.status, p_reason: [entry.duty_in ? "DINAS MASUK" : "", entry.duty_out ? "DINAS PULANG" : "", entry.reason].filter(Boolean).join(" · ") })
      : await api.manual({ p_employee_id: entry.employee_id, p_date: entry.attendance_date, p_first_in: entry.first_in || null, p_last_out: entry.last_out || null,
        p_status: entry.status, p_reason: entry.reason, p_duty_in: entry.duty_in, p_duty_out: entry.duty_out });
    const result = data as { had_existing?: boolean; processed_days?: number; skipped_days?: number } | null;
    if (!error) {
      const verification = await api.daily({ p_from: entry.attendance_date, p_to: entry.end_date || entry.attendance_date });
      if (verification.error) { setAttendanceMessage(`Absensi tersimpan, tetapi verifikasi laporan gagal: ${verification.error.message}`); setSubmitting(false); return; }
      if (!verification.data?.some(row => row.employee_id === entry.employee_id)) { setAttendanceMessage("Penyimpanan belum terverifikasi. Formulir tetap dibuka dan data lama tidak dihapus; silakan coba kembali."); setSubmitting(false); return; }
    }
    if (error) setAttendanceMessage(error.message);
    else {
      setManualSuccess(isRange ? `${result?.processed_days ?? 0} hari berhasil diproses; ${result?.skipped_days ?? 0} hari OFF/libur dilewati. Form siap untuk input berikutnya.`
        : `${result?.had_existing ? "Data sebelumnya berhasil diperbarui" : "Absensi manual berhasil dibuat"}. Form siap untuk input berikutnya.`);
      setManualExisting(null); setManualEntry(freshManualEntry());
      const matchingPeriod = periodChoices.find(period => entry.attendance_date >= period.start_date && entry.attendance_date <= period.end_date);
      if (matchingPeriod) {
        if (workPeriodKey !== matchingPeriod.key) { setWorkPeriodKey(matchingPeriod.key); setReportFrom(matchingPeriod.start_date); setReportTo(matchingPeriod.end_date); }
        await loadAttendanceReport(matchingPeriod.start_date, matchingPeriod.end_date, matchingPeriod.key);
      } else if (workPeriodKey) await loadAttendanceReport();
    }
    setSubmitting(false);
  }
  const qfTime = (value: string | null | undefined) => value ? new Date(value).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false }) : "";
  function quickFixRows(employeeId: string) {
    const out: Array<{ date: string; dayLabel: string; dateLabel: string; row: AttendanceRow | undefined; incomplete: boolean; holidayLabel: string | null }> = [];
    if (!employeeId || !reportFrom || !reportTo || reportFrom > reportTo) return out;
    const emp = attendanceRosterEmployees.find(e => e.id === employeeId);
    const rowsByDate = new Map(attendanceRows.filter(r => r.employee_id === employeeId).map(r => [r.attendance_date, r]));
    const calByDate = new Map<string, OperationalDayRow>(); const calByCompanyDate = new Map<string, OperationalDayRow>();
    operationalDays.forEach(day => { if (!calByDate.has(day.work_date)) calByDate.set(day.work_date, day); calByCompanyDate.set(`${day.company_code}|${day.work_date}`, day); });
    const calendarFor = (date: string) => emp ? calByCompanyDate.get(`${emp.company_code}|${date}`) ?? calByDate.get(date) : calByDate.get(date);
    const holidayName = (cal: OperationalDayRow) => cal.notes?.trim() || (cal.day_type === "national_holiday" ? "Libur Nasional" : cal.day_type === "collective_leave" ? "Cuti Bersama" : "OFF");
    const cursor = new Date(`${reportFrom}T00:00:00`); const end = new Date(`${reportTo}T00:00:00`);
    while (cursor <= end && out.length < 62) {
      const date = localDateKey(cursor); const row = rowsByDate.get(date); const cal = calendarFor(date); const isSunday = cursor.getDay() === 0;
      const holidayLabel = cal && cal.day_type !== "workday" ? holidayName(cal) : !cal && isSunday ? "Libur Mingguan" : null;
      const incomplete = !row ? !holidayLabel : ((row.status === "present" || row.status === "late") && (!row.first_in || !row.last_out));
      out.push({ date, dayLabel: cursor.toLocaleDateString("id-ID", { weekday: "short" }).replace(".", ""), dateLabel: cursor.toLocaleDateString("id-ID", { day: "2-digit", month: "short" }).replace(" ", "-"),
        row, incomplete, holidayLabel: !row ? holidayLabel : null });
      cursor.setDate(cursor.getDate() + 1);
    }
    return out;
  }
  function openQuickFixDate(date: string, row?: AttendanceRow) {
    setQuickFixMessage(""); setQuickFixDraft({ first_in: qfTime(row?.first_in), last_out: qfTime(row?.last_out), status: row?.status || "present" }); setQuickFixOpenDate(date);
  }
  async function saveQuickFix(employeeId: string, date: string) {
    if (!quickFixDraft.status) { setQuickFixMessage("Pilih status kehadiran dulu."); return false; }
    if ((quickFixDraft.status === "present" || quickFixDraft.status === "late") && !quickFixDraft.first_in) { setQuickFixMessage("Isi jam masuk untuk status hadir/terlambat."); return false; }
    setQuickFixSaving(true); setQuickFixMessage("");
    const { error } = await api.manual({ p_employee_id: employeeId, p_date: date, p_first_in: quickFixDraft.first_in || null, p_last_out: quickFixDraft.last_out || null,
      p_status: quickFixDraft.status, p_reason: "Koreksi cepat absensi oleh HCGA", p_duty_in: false, p_duty_out: false });
    setQuickFixSaving(false);
    if (error) { setQuickFixMessage(error.message); return false; }
    await loadAttendanceReport(); return true;
  }
  async function handleQuickFixSaveAndNext(employeeId: string, date: string) {
    const list = quickFixRows(employeeId);
    if (!await saveQuickFix(employeeId, date)) return;
    const next = list.find(r => r.date > date && r.incomplete);
    if (next) openQuickFixDate(next.date, next.row); else { setQuickFixOpenDate(null); setQuickFixMessage("Semua tanggal pada periode ini sudah lengkap."); }
  }
  async function loadLeaveBalances(year?: number) {
    setLeaveBalanceLoading(true); setLeaveBalanceMessage("");
    const { data, error } = await api.leaveBalances(year ?? leaveBalances.year ?? new Date().getFullYear());
    setLeaveBalanceLoading(false);
    if (error) { setLeaveBalanceMessage(error.message); return; }
    const value = data ?? { year: new Date().getFullYear(), rows: [] };
    setLeaveBalances({ year: value.year, rows: value.rows ?? [] });
  }
  async function printLeaveCard(row: LeaveBalanceRow) {
    setPdfBusyId(row.employee_id);
    try {
      const { data: card, error } = await api.leaveCard(row.employee_id, leaveBalances.year);
      if (error || !card) throw new Error(error?.message || "Kartu kendali belum tersedia.");
      const statusLabel: Record<string, string> = { pending: "Diajukan", submitted: "Diajukan", expired: "Kadaluarsa", cancelled: "Dibatalkan" };
      const entries: KartuKendaliEntry[] = (card.entries || []).map(e => {
        const statusCode: "approved" | "rejected" | "other" = e.status === "approved" || e.status === "disetujui" ? "approved" : e.status === "rejected" ? "rejected" : "other";
        const suffix = statusCode === "other" ? statusLabel[e.status] : "";
        return { no: e.no, tglPengajuan: e.tanggal_pengajuan, jenisPermohonan: suffix ? `${e.jenis} (${suffix})` : e.jenis, mulai: e.mulai, selesai: e.selesai,
          lamaHari: e.lama, sisaCuti: e.sisa_kuota, keterangan: e.keterangan || "-", statusCode };
      });
      const blob = await buildKartuKendaliPdfBlob({ namaKaryawan: card.employee.full_name, jabatan: card.employee.position || "-",
        nik: card.employee.id_number || card.employee.employee_no || "-", departemen: card.employee.department || card.employee.company || "-",
        statusPegawai: card.employee.employee_status || "-", mulaiKerja: card.employee.join_date, tahunBerjalan: card.year,
        hakCutiTahun: card.kuota_tahunan, sisaCutiAwal: card.sisa_cuti_awal, entries });
      setPdfViewer({ title: `Kartu Kendali — ${card.employee.full_name}`, blobUrl: URL.createObjectURL(blob),
        fileName: `Kartu_Kendali_${card.employee.full_name.replace(/\s+/g, "_")}_${card.year}.pdf` });
    } catch (e) { window.alert(e instanceof Error ? e.message : "Gagal menyiapkan kartu kendali karyawan."); }
    finally { setPdfBusyId(null); }
  }
  const backHome = <div className="detail-backbar"><button className="outline-action" onClick={() => { setAttendanceSection("home"); setQuickFixOpenDate(null); }}>← Kembali ke Pusat Absensi</button></div>;
  const shiftOption = (s: ShiftRow) => <option key={s.id} value={s.id}>{s.logical_code || s.code} · {s.start_time.slice(0, 5)}–{s.end_time.slice(0, 5)}</option>;

  return <div className="standalone-attendance-admin">
    {attendanceSection === "home" && <section className="attendance-home">
      <div className="employee-titlebar"><div><p className="eyebrow">TAHAP 2 · ABSENSI</p><h1>Pusat Absensi</h1><p>Pilih aktivitas yang dibutuhkan. Setiap aktivitas dibuka sebagai halaman tersendiri.</p></div></div>
      {attendanceMessage && !manualModal && <div className="request-feedback">{attendanceMessage}</div>}
      <div className="attendance-launcher">
        {([["report", "LAP", "Lihat Laporan Absensi", "Pilih periode dan beberapa karyawan, lalu cetak atau unduh."],
          ["shift", "SFT", "Pengaturan Shift", "Kelola jam kerja dan penugasan shift karyawan."],
          ["settings", "ATU", "Pengaturan Absensi", "Kalender kerja, periode, koreksi, dan ekspor payroll."]] as const).map(([key, code, title, detail]) =>
          <button key={key} className={`launcher-card ${key}`} onClick={() => setAttendanceSection(key)}><span>{code}</span><div><b>{title}</b><small>{detail}</small></div><em>→</em></button>)}
        <button className="launcher-card manual" onClick={openFreshManualAttendance}><span>MAN</span><div><b>Input Absensi Manual</b><small>Catat absensi gagal, lupa, atau bermasalah dengan audit.</small></div><em>→</em></button>
        <button className="launcher-card quick-fix" onClick={() => { setQuickFixOpenDate(null); setQuickFixMessage(""); setAttendanceSection("quick-fix"); }}><span>QF</span><div><b>Koreksi Cepat</b><small>Pilih karyawan, lengkapi tanggal yang kurang satu per satu.</small></div><em>→</em></button>
        <button className="launcher-card leave-balance" onClick={() => { setAttendanceSection("leave-balance"); void loadLeaveBalances(); }}><span>CTI</span><div><b>Saldo Cuti Karyawan</b><small>Lihat sisa cuti seluruh karyawan dalam satu tabel.</small></div><em>→</em></button>
      </div>
    </section>}

    {attendanceSection === "report" && <section className="attendance-detail-screen">{backHome}
      {attendanceMessage && <div className="request-feedback">{attendanceMessage}</div>}
      <AttendanceMatrix rows={attendanceRows} employees={attendanceRosterEmployees} from={reportFrom} to={reportTo} selected={reportEmployees}
        onFrom={changeReportFrom} onTo={changeReportTo}
        onToggle={id => setReportEmployees(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id])}
        onAll={() => setReportEmployees([])} onRefresh={() => void loadAttendanceReport()} onCsv={exportAttendance}
        onImport={file => void importAttendanceBackup(file)} importing={attendanceImporting} periods={periodChoices}
        periodKey={workPeriodKey} onPeriod={applyWorkPeriod} calendarDays={operationalDays} />
    </section>}

    {attendanceSection === "quick-fix" && <section className="attendance-detail-screen">{backHome}
      <div className="quickfix-head">
        <select aria-label="Karyawan" value={quickFixEmployeeId} onChange={e => { setQuickFixEmployeeId(e.target.value); setQuickFixOpenDate(null); setQuickFixMessage(""); }}>
          <option value="">Pilih karyawan</option>{attendanceRosterEmployees.map(e => <option value={e.id} key={e.id}>{e.employee_no} · {e.full_name}</option>)}</select>
        <select aria-label="Periode" value={workPeriodKey} onChange={e => applyWorkPeriod(e.target.value)}><option value="">Pilih periode</option>{periodChoices.map(period => <option key={period.key} value={period.key}>{period.label}</option>)}</select>
      </div>
      {quickFixMessage && <div className="request-feedback">{quickFixMessage}</div>}
      {quickFixEmployeeId && (() => {
        const list = quickFixRows(quickFixEmployeeId);
        const incompleteCount = list.filter(r => r.incomplete).length;
        const pct = list.length ? Math.round(((list.length - incompleteCount) / list.length) * 100) : 100;
        const jumpToNext = () => { const next = list.find(r => r.incomplete); if (next) openQuickFixDate(next.date, next.row); };
        const statusOptions: [string, string][] = [["present", "Hadir"], ["late", "Terlambat"], ["sick", "Sakit"], ["permit", "Izin"], ["duty_outside", "Dinas luar"], ["leave", "Cuti"], ["maternity_leave", "Cuti melahirkan"], ["dispensation", "Dispensasi"], ["paid_off", "OFF khusus"], ["absent", "Alpa"]];
        return <div className="quickfix-panel">
          <div className="quickfix-progress"><div className="quickfix-progress-bar"><div style={{ width: `${pct}%` }} className={incompleteCount === 0 ? "done" : "pending"} /></div>
            <span className="quickfix-progress-label">{incompleteCount === 0 ? `${list.length}/${list.length} lengkap` : `${incompleteCount}/${list.length} kurang`}</span>
            {incompleteCount > 0 && <button type="button" className="quickfix-jump" onClick={jumpToNext}>Lompat →</button>}</div>
          <div className="quickfix-list">
            {list.map(item => <div key={item.date} className="quickfix-row">
              <button type="button" className={`quickfix-row-head ${item.incomplete ? "incomplete" : ""}`} onClick={() => quickFixOpenDate === item.date ? setQuickFixOpenDate(null) : openQuickFixDate(item.date, item.row)}>
                <span className="quickfix-day">{item.dayLabel}</span><span className="quickfix-date">{item.dateLabel}</span>
                <span className="quickfix-summary">{item.row ? `${qfTime(item.row.first_in) || "?"} – ${qfTime(item.row.last_out) || "?"}${item.row.status && item.row.status !== "present" && item.row.status !== "late" ? ` · ${item.row.status}` : ""}` : item.holidayLabel || "Kosong"}</span>
                <em className="quickfix-dot">{!item.incomplete ? "✓" : ""}</em><i className={`quickfix-chevron ${quickFixOpenDate === item.date ? "open" : ""}`} aria-hidden="true">›</i></button>
              {quickFixOpenDate === item.date && <div className="quickfix-editor">
                <div className="quickfix-editor-times">
                  <input type="time" aria-label="Jam masuk" value={quickFixDraft.first_in} onChange={e => setQuickFixDraft({ ...quickFixDraft, first_in: e.target.value })} />
                  <input type="time" aria-label="Jam keluar" value={quickFixDraft.last_out} onChange={e => setQuickFixDraft({ ...quickFixDraft, last_out: e.target.value })} />
                  <button type="button" title="Simpan" disabled={quickFixSaving} onClick={async () => { if (await saveQuickFix(quickFixEmployeeId, item.date)) setQuickFixOpenDate(null); }}>Simpan</button></div>
                <select aria-label="Status" value={quickFixDraft.status} onChange={e => setQuickFixDraft({ ...quickFixDraft, status: e.target.value })}>{statusOptions.map(([val, label]) => <option value={val} key={val}>{label}</option>)}</select>
                <button type="button" title="Simpan dan lanjut ke tanggal kosong berikutnya" className="quickfix-next" disabled={quickFixSaving} onClick={() => void handleQuickFixSaveAndNext(quickFixEmployeeId, item.date)}>Lanjut →</button>
              </div>}
            </div>)}
            {!list.length && <p className="ledger-empty-note">Pilih periode untuk melihat tanggal.</p>}
          </div></div>;
      })()}
    </section>}

    {attendanceSection === "leave-balance" && <section className="attendance-detail-screen">{backHome}
      <div className="employee-titlebar"><div><p className="eyebrow">HCGA · CUTI</p><h1>Saldo Cuti Karyawan</h1><p>Rekap sisa cuti tahunan seluruh karyawan, dihitung dari jatah, terpakai, dan yang sedang ditahan (pengajuan berjalan).</p></div>
        <div className="title-actions"><select aria-label="Tahun" value={leaveBalances.year} onChange={e => { const y = Number(e.target.value); setLeaveBalances(current => ({ ...current, year: y })); void loadLeaveBalances(y); }}>
          {Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - 3 + i).map(y => <option key={y} value={y}>{y}</option>)}</select>
          <button className="outline-action" onClick={() => void loadLeaveBalances()}>{leaveBalanceLoading ? "Memuat..." : "Perbarui"}</button></div></div>
      {leaveBalanceMessage && <div className="request-feedback">{leaveBalanceMessage}</div>}
      <div className="financial-summary"><article><span>Total karyawan</span><b>{leaveBalances.rows.length}</b></article>
        <article><span>Sisa cuti terkecil</span><b>{leaveBalances.rows.length ? Math.min(...leaveBalances.rows.map(r => r.available)) : 0} hari</b></article>
        <article><span>Total pengajuan ditahan</span><b>{leaveBalances.rows.reduce((s, r) => s + Number(r.reserved || 0), 0)} hari</b></article></div>
      <div className="ledger-view-body">
        <div className="title-actions" style={{ marginBottom: 8 }}><input placeholder="Cari nama atau No. Pegawai..." value={leaveBalanceSearch} onChange={e => setLeaveBalanceSearch(e.target.value)} />
          <select aria-label="Status karyawan" value={leaveBalanceStatus} onChange={e => setLeaveBalanceStatus(e.target.value as "active" | "all")}><option value="active">Hanya aktif</option><option value="all">Semua status</option></select></div>
        <div className="leave-balance-table"><table>
          <thead><tr><th>Karyawan</th><th>Jabatan</th><th>Status</th><th>Jatah</th><th>Terpakai</th><th>Ditahan</th><th>Sisa</th><th>Cetak</th></tr></thead>
          <tbody>{leaveBalances.rows.filter(row => leaveBalanceStatus === "all" || row.employee_status === "active")
            .filter(row => { const q = leaveBalanceSearch.trim().toLowerCase(); return !q || row.full_name.toLowerCase().includes(q) || row.employee_no.toLowerCase().includes(q); })
            .map(row => <tr key={row.employee_id}><td><b>{row.full_name}</b><small>{row.employee_no}</small></td><td>{row.position || "—"}<small>{row.department || ""}</small></td>
              <td><em className={`request-status ${row.employee_status}`}>{({ active: "Aktif", inactive: "Nonaktif", on_leave: "Cuti" } as Record<string, string>)[row.employee_status] ?? row.employee_status}</em></td>
              <td>{Number(row.opening_balance || 0) + Number(row.earned || 0) + Number(row.carried_forward || 0)} hari</td><td>{row.used} hari</td><td>{row.reserved} hari</td><td><b>{row.available} hari</b></td>
              <td><button type="button" className="outline-action" style={{ padding: "4px 10px", fontSize: 12 }} title="Cetak Kartu Kendali Karyawan" disabled={pdfBusyId === row.employee_id} onClick={() => void printLeaveCard(row)}>{pdfBusyId === row.employee_id ? "Menyiapkan…" : "Cetak"}</button></td></tr>)}</tbody>
        </table>{!leaveBalanceLoading && leaveBalances.rows.length === 0 && <p className="ledger-empty-note">Belum ada data saldo cuti untuk tahun ini.</p>}</div>
      </div>
      <ApprovedLeavePanel year={leaveBalances.year} onChanged={() => void loadLeaveBalances()} />
    </section>}

    {(attendanceSection === "shift" || attendanceSection === "settings") && <section className="attendance-page">
      <div className="employee-titlebar"><div><p className="eyebrow">TAHAP 2 · ABSENSI</p><h1>{attendanceSection === "shift" ? "Pengaturan Shift" : "Pengaturan Absensi"}</h1>
        <p>{attendanceSection === "shift" ? "Kelola jam kerja dan penugasan shift karyawan." : "Kelola kalender, periode, koreksi, dan kebutuhan operasional absensi."}</p></div>
        <button className="outline-action" onClick={() => setAttendanceSection("home")}>← Kembali ke Pusat Absensi</button></div>
      <div className="work-period-context"><span>Periode operasional</span>
        <select aria-label="Periode operasional" value={workPeriodKey} onChange={e => applyWorkPeriod(e.target.value)}><option value="">Pilih periode</option>{periodChoices.map(period => <option key={period.key} value={period.key}>{period.label}</option>)}</select>
        <small>Absensi, kalender, koreksi, dan payroll mengikuti pilihan ini.</small></div>
      <div className="attendance-import-card"><div><b>Impor Backup Absensi <span className="muted">· Engine V14.42.9</span></b><small>Cuti melahirkan, dispensasi, dan OFF khusus/tukar OFF tersedia sebagai status paid dan terhubung ke payroll.</small></div>
        <label className={`outline-action ${attendanceImporting ? "disabled" : ""}`}>{attendanceImporting ? "Mengimpor" : "Pilih JSON / Catatan XLS"}<input type="file" accept="application/json,.json,.xls,.xlsx,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden disabled={attendanceImporting} onChange={event => { void importAttendanceBackup(event.target.files?.[0]); event.currentTarget.value = ""; }} /></label></div>
      {attendanceMessage && <div className="request-feedback">{attendanceMessage}</div>}
      {attendanceSection === "shift" && <div className="schedule-workspace">
        <div className="settings-card schedule-recalculate-banner"><div><b>Perbarui hasil absensi dari jadwal terbaru</b><span>Menghitung ulang terlambat, pulang awal, dan jam kerja. Data mesin, jam masuk–keluar, serta input manual tidak dihapus.</span></div>
          <button type="button" className="primary-action" disabled={submitting} onClick={() => void recalculateAttendanceFromSchedule()}>{submitting ? "Memproses..." : "Proses Ulang Absensi"}</button></div>
        <nav className="icon-tabs" aria-label="Bagian Pengaturan Shift">
          {([["times", "Jam Kerja", "navy", "JK"], ["patterns", "Pola Shift Mingguan", "amber", "PM"], ["placement", "Penempatan Shift", "green", "PS"], ["override", "Jadwal Khusus", "purple", "JS"]] as const).map(([key, label, tone, icon]) =>
            <button type="button" key={key} aria-label={label} className={`icon-tab${shiftWorkspaceTab === key ? " active" : ""}`} onClick={() => setShiftWorkspaceTab(key)}><span className={`icon-tab-circle ${tone}`} aria-hidden="true">{icon}</span><span className="icon-tab-tooltip">{label}</span></button>)}
        </nav>
        {shiftWorkspaceTab === "times" && <div className="settings-layout">
          <section className="settings-card"><div className="settings-head"><div><h2>Master Jam Kerja</h2><p>Kode jam masuk–pulang yang digunakan di dalam pola shift.</p></div><button className="primary-action" onClick={() => setShiftModal(true)}>+ Jam Kerja</button></div>
            {shifts.filter(s => s.is_active).map(s => <article className="shift-row" key={s.id}><span><b>{s.logical_code || s.code}</b><small>{s.name}</small></span><strong>{s.start_time.slice(0, 5)}–{s.end_time.slice(0, 5)}</strong>
              <em>Toleransi {s.late_tolerance_minutes} mnt · Istirahat {s.break_minutes} mnt</em><i className={s.is_active ? "active" : ""}>{s.is_active ? "Aktif" : "Nonaktif"}</i>
              <button type="button" className="outline-action compact" onClick={() => openShiftEdit(s)}>Edit</button></article>)}</section>
          <div className="settings-card assignment-form"><div className="settings-head"><div><h2>Prinsip Jadwal</h2><p>Jam kerja bukan lagi penempatan langsung ke karyawan.</p></div></div>
            <div className="schedule-priority"><b>1. Jadwal Khusus</b><span>Menggantikan jadwal hanya pada tanggal/rentang tertentu.</span><b>2. Pola Mingguan</b><span>Berulang otomatis setiap Senin–Minggu.</span><b>3. Kalender</b><span>Hari libur perusahaan menjadi OFF jika tidak ada override.</span></div></div>
        </div>}
        {shiftWorkspaceTab === "patterns" && <div className="settings-layout">
          <form className="settings-card" onSubmit={saveWeeklyPattern}><div className="settings-head"><div><h2>Buat Pola Shift</h2><p>Susun jadwal Senin–Minggu yang berulang otomatis.</p></div></div>
            <div className="form-grid"><label>Kode<input required value={patternForm.code} onChange={e => setPatternForm({ ...patternForm, code: e.target.value.toUpperCase() })} /></label>
              <label>Nama pola<input required value={patternForm.name} onChange={e => setPatternForm({ ...patternForm, name: e.target.value })} /></label>
              <label className="full-field">Keterangan<input value={patternForm.description} onChange={e => setPatternForm({ ...patternForm, description: e.target.value })} /></label></div>
            <div className="weekly-pattern-grid">{patternForm.days.map((day, index) => <div className="weekly-day" key={day.weekday}><b>{["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"][index]}</b>
              <label><input type="checkbox" checked={day.is_off} onChange={e => setPatternForm({ ...patternForm, days: patternForm.days.map(item => item.weekday === day.weekday ? { ...item, is_off: e.target.checked, shift_id: e.target.checked ? "" : item.shift_id } : item) })} /> OFF</label>
              {!day.is_off && <select required value={day.shift_id} onChange={e => setPatternForm({ ...patternForm, days: patternForm.days.map(item => item.weekday === day.weekday ? { ...item, shift_id: e.target.value } : item) })}><option value="">Pilih jam kerja</option>{shifts.filter(s => s.is_active && !s.is_off).map(shiftOption)}</select>}</div>)}</div>
            <button className="login-button" disabled={submitting}>Simpan Pola Mingguan</button></form>
          <section className="settings-card"><div className="settings-head"><div><h2>Pola Tersimpan</h2><p>Ringkasan jadwal berulang yang siap ditempatkan.</p></div></div>
            {weeklyPatterns.map(pattern => <article className="pattern-summary" key={pattern.id}><b>{pattern.code} · {pattern.name}</b><small>{pattern.description || "Tanpa keterangan"}</small>
              <div>{[1, 2, 3, 4, 5, 6, 7].map((weekday, index) => { const day = weeklyPatternDays.find(item => item.pattern_id === pattern.id && item.weekday === weekday); const time = shifts.find(item => item.id === day?.shift_id);
                return <span key={weekday}><i>{["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"][index]}</i>{day?.is_off ? "OFF" : time?.logical_code || time?.code || "—"}</span>; })}</div></article>)}
            {!weeklyPatterns.length && <p className="table-empty">Belum ada pola mingguan.</p>}</section>
        </div>}
        {(shiftWorkspaceTab === "placement" || shiftWorkspaceTab === "override") && <div className="settings-layout">
          <section className="settings-card"><div className="settings-head"><div><h2>Pilih Karyawan</h2><p>Bisa satu, beberapa, atau seluruh karyawan aktif.</p></div>
            <button type="button" className="outline-action compact" onClick={() => setSelectedScheduleEmployees(selectedScheduleEmployees.length === activeScheduleEmployees.length ? [] : activeScheduleEmployees.map(e => e.id))}>{selectedScheduleEmployees.length === activeScheduleEmployees.length ? "Kosongkan" : "Pilih semua"}</button></div>
            <div className="employee-check-grid">{activeScheduleEmployees.map(employee => <label key={employee.id}><input type="checkbox" checked={selectedScheduleEmployees.includes(employee.id)} onChange={() => toggleScheduleEmployee(employee.id)} /><span><b>{employee.employee_no}</b>{employee.full_name}</span></label>)}</div></section>
          {shiftWorkspaceTab === "placement" ? <form className="settings-card assignment-form" onSubmit={assignWeeklyPattern}><div className="settings-head"><div><h2>Tempatkan Pola Shift</h2><p>{selectedScheduleEmployees.length} karyawan dipilih.</p></div></div>
            <label>Pola mingguan<select required value={patternPlacement.pattern_id} onChange={e => setPatternPlacement({ ...patternPlacement, pattern_id: e.target.value })}><option value="">Pilih pola</option>{weeklyPatterns.filter(p => p.is_active).map(p => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}</select></label>
            <label>Kalender kerja<select value={patternPlacement.calendar_id} onChange={e => setPatternPlacement({ ...patternPlacement, calendar_id: e.target.value })}><option value="">Kalender perusahaan</option>{calendars.filter(c => c.is_active).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            <label>Efektif mulai<input required type="date" value={patternPlacement.effective_from} onChange={e => setPatternPlacement({ ...patternPlacement, effective_from: e.target.value })} /></label>
            <label>Efektif sampai (opsional)<input type="date" min={patternPlacement.effective_from} value={patternPlacement.effective_until} onChange={e => setPatternPlacement({ ...patternPlacement, effective_until: e.target.value })} /></label>
            <button className="login-button" disabled={submitting}>Terapkan Pola Shift</button></form>
            : <form className="settings-card assignment-form" onSubmit={saveScheduleOverride}><div className="settings-head"><div><h2>Jadwal Khusus</h2><p>Mengganti pola mingguan hanya pada tanggal yang dipilih.</p></div></div>
              <label>Dari tanggal<input required type="date" value={scheduleOverride.start_date} onChange={e => setScheduleOverride({ ...scheduleOverride, start_date: e.target.value, end_date: e.target.value > scheduleOverride.end_date ? e.target.value : scheduleOverride.end_date })} /></label>
              <label>Sampai tanggal<input required type="date" min={scheduleOverride.start_date} value={scheduleOverride.end_date} onChange={e => setScheduleOverride({ ...scheduleOverride, end_date: e.target.value })} /></label>
              <label className="shift-recalc-check"><input type="checkbox" checked={scheduleOverride.is_off} onChange={e => setScheduleOverride({ ...scheduleOverride, is_off: e.target.checked, shift_id: e.target.checked ? "" : scheduleOverride.shift_id })} /> Jadikan OFF</label>
              {!scheduleOverride.is_off && <label>Jam kerja pengganti<select required value={scheduleOverride.shift_id} onChange={e => setScheduleOverride({ ...scheduleOverride, shift_id: e.target.value })}><option value="">Pilih jam kerja</option>{shifts.filter(s => s.is_active && !s.is_off).map(shiftOption)}</select></label>}
              <label>Alasan<textarea required minLength={5} value={scheduleOverride.reason} onChange={e => setScheduleOverride({ ...scheduleOverride, reason: e.target.value })} /></label>
              <button className="login-button" disabled={submitting}>Simpan Jadwal Khusus</button></form>}
        </div>}
        {shiftWorkspaceTab === "placement" && patternAssignments.length > 0 && <section className="settings-card schedule-history"><div className="settings-head"><div><h2>Riwayat Penempatan</h2><p>Penempatan terakhir tersimpan dan dapat diaudit.</p></div></div>
          {patternAssignments.slice(0, 20).map(row => <article key={row.id}><b>{employees.find(e => e.id === row.employee_id)?.full_name || row.employee_id}</b><span>{weeklyPatterns.find(p => p.id === row.pattern_id)?.name || "Pola"}</span><small>{row.effective_from} s.d. {row.effective_until || "seterusnya"}</small></article>)}</section>}
        {shiftWorkspaceTab === "override" && scheduleOverrides.length > 0 && <section className="settings-card schedule-history"><div className="settings-head"><div><h2>Riwayat Jadwal Khusus</h2><p>Override terbaru berada paling atas.</p></div></div>
          {scheduleOverrides.slice(0, 20).map(row => <article key={row.id}><b>{employees.find(e => e.id === row.employee_id)?.full_name || row.employee_id}</b><span>{row.is_off ? "OFF" : shifts.find(s => s.id === row.shift_id)?.name || "Jam kerja"}</span><small>{row.start_date} s.d. {row.end_date} · {row.reason}</small></article>)}</section>}
      </div>}
      {attendanceSection === "settings" && <div className="settings-grid">
        <GeofencePanel />
        <section className="settings-card"><div className="settings-head"><div><h2>Kalender Kerja</h2><p>Hari kerja berdasarkan lokasi.</p></div></div>
          {calendars.map(c => <article className="simple-setting" key={c.id}><span><b>{c.code}</b><small>{c.name}</small></span><em>Mulai {new Date(c.effective_from + "T00:00:00").toLocaleDateString("id-ID")}</em></article>)}</section>
        <section className="settings-card"><div className="settings-head"><div><h2>Periode Absensi</h2><p>Setiap periode dibuka otomatis membuat periode payroll, OFF, libur nasional, dan cuti bersama.</p></div>
          <button className="primary-action" onClick={() => setPeriodModal(true)}>+ Buka Periode</button></div>
          {monthlyPeriodOptions.map(p => <article className="simple-setting" key={p.value}><span><b>{p.label}</b><small>{p.startDate} s.d. {p.endDate}</small></span><i className={p.opened ? "opened" : p.eligible ? "ready" : "locked"}>{p.status}</i></article>)}</section>
        <section className="settings-card operational-calendar-card"><div className="settings-head"><div><h2>Kalender Periode</h2><p>Lihat hari kerja, OFF, libur nasional, dan cuti bersama pada periode aktif.</p></div>
          <select aria-label="Periode kalender" value={selectedPeriodId} onChange={e => void loadOperationalCalendar(e.target.value)}><option value="">Pilih periode</option>{periods.map(p => <option value={p.id} key={p.id}>{formatPeriodLabel(p.start_date, p.end_date)}</option>)}</select></div>
          {selectedPeriodId ? <div className="employee-table-wrap"><table className="employee-table calendar-table"><thead><tr><th>Tanggal</th><th>Perusahaan</th><th>Jenis Hari</th><th>Dibayar</th><th>Keterangan</th></tr></thead>
            <tbody>{operationalDays.map(day => <tr key={day.id}><td>{new Date(day.work_date + "T00:00:00").toLocaleDateString("id-ID", { weekday: "short", day: "2-digit", month: "short", year: "numeric" })}</td><td>{day.company_code}</td><td><em className={`day-type ${day.day_type}`}>{day.day_type.replaceAll("_", " ")}</em></td><td>{day.is_payable_day ? "Ya" : "Tidak"}</td><td>{day.notes || "—"}</td></tr>)}
              {!operationalDays.length && <tr><td colSpan={5} className="table-empty">Kalender belum terbentuk untuk periode ini.</td></tr>}</tbody></table></div>
            : <p className="empty-setting">Pilih periode untuk menampilkan kalender.</p>}</section>
        <section className="settings-card settings-menu"><h2>Menu terkait Absensi</h2>
          <button onClick={() => setAttendanceSection("shift")}>Penugasan shift karyawan <b>›</b></button>
          <button onClick={() => setAttendanceSection("report")}>Laporan keterlambatan <b>›</b></button>
          {onOpenApprovals && <button onClick={onOpenApprovals}>Koreksi & approval <b>›</b></button>}
          <button onClick={() => setAttendanceSection("report")}>Ekspor data payroll <b>›</b></button></section>
      </div>}
    </section>}

    {manualModal && <div className="modal-backdrop" onMouseDown={closeManualAttendance}>
      <form className="employee-modal manual-attendance-modal" onSubmit={saveManualAttendance} onMouseDown={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Input Absensi Manual">
        <div className="modal-heading"><div><p className="eyebrow">KOREKSI TERKONTROL</p><h2>Input Absensi Manual</h2></div><button type="button" onClick={closeManualAttendance} aria-label="Tutup">×</button></div>
        {manualSuccess && <div className="manual-success-banner" role="status">✓ {manualSuccess}</div>}
        {!manualSuccess && attendanceMessage && <div className="manual-error-banner" role="alert">! {attendanceMessage}</div>}
        <div className={`manual-existing-banner ${manualExisting ? "found" : "empty"}`}><b>{manualLoading ? "Memuat nilai sebelumnya..." : manualExisting ? "Nilai absensi sebelumnya ditemukan" : "Belum ada nilai absensi pada tanggal ini"}</b>
          {manualExisting && <span>Masuk {manualExisting.first_in ? new Date(manualExisting.first_in).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) : "—"} · Pulang {manualExisting.last_out ? new Date(manualExisting.last_out).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) : "—"} · {manualExisting.status}</span>}</div>
        <div className="form-grid">
          <label>Status karyawan<select value={manualEmployeeStatus} onChange={event => { setManualEmployeeStatus(event.target.value as "active" | "inactive" | "all"); setManualExisting(null); setManualEntry(current => ({ ...current, employee_id: "", first_in: "", last_out: "", reason: "", duty_in: false, duty_out: false })); }}>
            <option value="active">Karyawan aktif</option><option value="inactive">Karyawan nonaktif</option><option value="all">Semua karyawan</option></select></label>
          <label>Karyawan<select required value={manualEntry.employee_id} onChange={e => setManualEntry({ ...manualEntry, employee_id: e.target.value, first_in: "", last_out: "", status: "present", reason: "", duty_in: false, duty_out: false })}>
            <option value="">Pilih karyawan</option>{employees.filter(e => manualEmployeeStatus === "all" || e.status === manualEmployeeStatus).map(e => <option value={e.id} key={e.id}>{e.employee_no} · {e.full_name}{e.status === "inactive" ? " · NONAKTIF" : ""}</option>)}</select></label>
          <label>Tanggal mulai<input type="date" required value={manualEntry.attendance_date} onChange={e => setManualEntry({ ...manualEntry, attendance_date: e.target.value, end_date: e.target.value })} /></label>
          <label>Tanggal selesai<input type="date" required min={manualEntry.attendance_date} value={manualEntry.end_date} onChange={e => setManualEntry({ ...manualEntry, end_date: e.target.value })} /></label>
          <label className="full-field">Status<select value={manualEntry.status} onChange={e => { const status = e.target.value; setManualEntry({ ...manualEntry, status, reason: status === "duty_outside" ? "Dinas luar pagi · jam fingerprint dipertahankan · terlambat dibebaskan" : manualEntry.reason }); }}>
            <option value="present">Hadir</option><option value="late">Terlambat</option><option value="sick">Sakit</option><option value="permit">Izin</option>
            <option value="duty_outside">DL / Dinas Luar · hadir & bebas terlambat</option><option value="leave">Cuti Tahunan · paid</option><option value="maternity_leave">Cuti Melahirkan · paid</option>
            <option value="dispensation">Dispensasi · paid</option><option value="paid_off">OFF Khusus / Tukar OFF · paid</option><option value="absent">Absen</option></select></label>
          <label>Jam masuk<input type="time" value={manualEntry.first_in} onChange={e => setManualEntry({ ...manualEntry, first_in: e.target.value })} />
            <span className="manual-duty-check"><input type="checkbox" checked={manualEntry.duty_in} onChange={e => setManualEntry({ ...manualEntry, duty_in: e.target.checked })} /> Dinas pada jam masuk</span></label>
          <label>Jam keluar<input type="time" value={manualEntry.last_out} onChange={e => setManualEntry({ ...manualEntry, last_out: e.target.value })} />
            <span className="manual-duty-check"><input type="checkbox" checked={manualEntry.duty_out} onChange={e => setManualEntry({ ...manualEntry, duty_out: e.target.checked })} /> Dinas pada jam pulang</span></label>
          <label className="full-field">Alasan<textarea rows={3} required minLength={5} value={manualEntry.reason} onChange={e => setManualEntry({ ...manualEntry, reason: e.target.value })} /></label>
        </div>
        <div className="modal-actions"><button type="button" className="reject-button" onClick={closeManualAttendance}>Batal</button><button className="approve-button" disabled={submitting}>{submitting ? "Menyimpan" : "Simpan Absensi"}</button></div>
      </form></div>}

    {periodModal && <div className="modal-backdrop" onMouseDown={() => setPeriodModal(false)}>
      <form className="employee-modal" onSubmit={openOperationalPeriod} onMouseDown={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Buka Periode Operasional">
        <div className="modal-heading"><div><p className="eyebrow">ABSENSI + PAYROLL</p><h2>Buka Periode Operasional</h2></div><button type="button" onClick={() => setPeriodModal(false)} aria-label="Tutup">×</button></div>
        <p className="policy-note">Pilih bulan payroll. Sistem otomatis menetapkan tanggal 26 bulan sebelumnya sampai tanggal 25, lalu membentuk absensi, payroll, Minggu OFF, dan tanggal merah.</p>
        <div className="form-grid"><label className="full-field">Bulan periode<select required value={newPeriodMonth} onChange={e => setNewPeriodMonth(e.target.value)}>
          {monthlyPeriodOptions.map(period => <option key={period.value} value={period.value} disabled={!period.eligible && !period.opened}>{period.label} · {period.status}</option>)}</select></label>
          {selectedNewPeriod && <div className={`period-preview full-field ${selectedNewPeriod.opened ? "opened" : selectedNewPeriod.eligible ? "ready" : "locked"}`}><b>{selectedNewPeriod.label}</b><span>{selectedNewPeriod.startDate} s.d. {selectedNewPeriod.endDate}</span><em>{selectedNewPeriod.status}</em></div>}</div>
        <div className="modal-actions"><button type="button" className="reject-button" onClick={() => setPeriodModal(false)}>Batal</button><button className="approve-button" disabled={submitting || !selectedNewPeriod?.eligible || selectedNewPeriod?.opened}>{submitting ? "Membuka" : selectedNewPeriod?.opened ? "Sudah Dibuka" : "Buka Periode"}</button></div>
      </form></div>}

    {shiftModal && <div className="modal-backdrop" onMouseDown={() => setShiftModal(false)}>
      <form className="employee-modal" onSubmit={createShift} onMouseDown={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Tambah Shift">
        <div className="modal-heading"><div><p className="eyebrow">PENGATURAN</p><h2>Tambah Shift</h2></div><button type="button" onClick={() => setShiftModal(false)} aria-label="Tutup">×</button></div>
        <div className="form-grid">
          <label>Kode<input required value={newShift.code} onChange={e => setNewShift({ ...newShift, code: e.target.value.toUpperCase() })} /></label>
          <label>Nama shift<input required value={newShift.name} onChange={e => setNewShift({ ...newShift, name: e.target.value })} /></label>
          <label>Jam masuk<input type="time" required value={newShift.start_time} onChange={e => setNewShift({ ...newShift, start_time: e.target.value })} /></label>
          <label>Jam keluar<input type="time" required value={newShift.end_time} onChange={e => setNewShift({ ...newShift, end_time: e.target.value })} /></label>
          <label>Toleransi terlambat<input type="number" min="0" value={newShift.late_tolerance_minutes} onChange={e => setNewShift({ ...newShift, late_tolerance_minutes: Number(e.target.value) })} /></label>
          <label>Istirahat (menit)<input type="number" min="0" value={newShift.break_minutes} onChange={e => setNewShift({ ...newShift, break_minutes: Number(e.target.value) })} /></label>
        </div>
        <div className="modal-actions"><button type="button" className="reject-button" onClick={() => setShiftModal(false)}>Batal</button><button className="approve-button" disabled={submitting}>Simpan Shift</button></div>
      </form></div>}

    {editingShift && <div className="modal-backdrop" onMouseDown={() => setEditingShift(null)}>
      <form className="employee-modal" onSubmit={updateShift} onMouseDown={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Perbarui shift">
        <div className="modal-heading"><div><p className="eyebrow">VERSI SHIFT</p><h2>Perbarui {editingShift.logical_code || editingShift.code}</h2></div><button type="button" onClick={() => setEditingShift(null)} aria-label="Tutup">×</button></div>
        <p className="shift-version-note">Perubahan berlaku mulai tanggal yang dipilih. Data sebelum tanggal tersebut tetap memakai jam shift lama.</p>
        <div className="form-grid">
          <label>Nama shift<input required value={shiftEdit.name} onChange={e => setShiftEdit({ ...shiftEdit, name: e.target.value })} /></label>
          <label>Tanggal mulai berlaku<input required type="date" value={shiftEdit.effective_from} onChange={e => setShiftEdit({ ...shiftEdit, effective_from: e.target.value })} /></label>
          <label>Jam masuk<input required type="time" value={shiftEdit.start_time} onChange={e => setShiftEdit({ ...shiftEdit, start_time: e.target.value })} /></label>
          <label>Jam keluar<input required type="time" value={shiftEdit.end_time} onChange={e => setShiftEdit({ ...shiftEdit, end_time: e.target.value })} /></label>
          <label>Toleransi terlambat (menit)<input required type="number" min="0" value={shiftEdit.late_tolerance_minutes} onChange={e => setShiftEdit({ ...shiftEdit, late_tolerance_minutes: Number(e.target.value) })} /></label>
          <label>Istirahat (menit)<input required type="number" min="0" value={shiftEdit.break_minutes} onChange={e => setShiftEdit({ ...shiftEdit, break_minutes: Number(e.target.value) })} /></label>
          <label className="full-field shift-recalc-check"><input type="checkbox" checked={shiftEdit.recalculate_existing} onChange={e => setShiftEdit({ ...shiftEdit, recalculate_existing: e.target.checked })} /> Hitung ulang laporan kehadiran pada rentang berikut</label>
          {shiftEdit.recalculate_existing && <><label>Dari tanggal<input required type="date" value={shiftEdit.recalculate_from} onChange={e => setShiftEdit({ ...shiftEdit, recalculate_from: e.target.value })} /></label>
            <label>Sampai tanggal<input required type="date" value={shiftEdit.recalculate_to} onChange={e => setShiftEdit({ ...shiftEdit, recalculate_to: e.target.value })} /></label></>}
        </div>
        <div className="modal-actions"><button type="button" className="reject-button" onClick={() => setEditingShift(null)}>Batal</button><button className="approve-button" disabled={submitting}>{submitting ? "Menyimpan" : "Simpan Perubahan"}</button></div>
      </form></div>}

    {pdfViewer && <PdfBiodataViewer title={pdfViewer.title} blobUrl={pdfViewer.blobUrl} fileName={pdfViewer.fileName} onClose={() => { URL.revokeObjectURL(pdfViewer.blobUrl); setPdfViewer(null); }} />}
  </div>;
}
