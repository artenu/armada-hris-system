"use client";
// V17.37 AttendanceMatrix extracted unchanged from LegacyHome.tsx. The roster is
// the narrow HCGA projection from /api/attendance/admin/roster, not the full
// employee directory row V17 loaded.
import { useState } from "react";
import { localDateKey, printIsolatedDocument } from "../shared/legacyPrint.ts";
import type { AttendanceRow, OperationalDayRow, RosterEmployee as EmployeeRow } from "../api/attendanceAdmin.ts";

export function AttendanceMatrix({
  rows,
  employees,
  from,
  to,
  selected,
  onFrom,
  onTo,
  onToggle,
  onAll,
  onRefresh,
  onCsv,
  onImport,
  importing,
  periods,
  periodKey,
  onPeriod,
  calendarDays,
}: {
  rows: AttendanceRow[];
  employees: EmployeeRow[];
  from: string;
  to: string;
  selected: string[];
  onFrom: (value: string) => void;
  onTo: (value: string) => void;
  onToggle: (id: string) => void;
  onAll: () => void;
  onRefresh: () => void;
  onCsv: () => void;
  onImport: (file?: File) => void;
  importing: boolean;
  periods: Array<{ key: string; label: string; start_date: string; end_date: string }>;
  periodKey: string;
  onPeriod: (value: string) => void;
  calendarDays: OperationalDayRow[];
}) {
  const [printDetail,setPrintDetail]=useState<"summary"|"complete">("complete");
  const dates: string[] = [];
  if (from && to) {
    const cursor = new Date(`${from}T00:00:00`);
    const end = new Date(`${to}T00:00:00`);
    while (cursor <= end && dates.length < 62) {
      dates.push(localDateKey(cursor));
      cursor.setDate(cursor.getDate() + 1);
    }
  }
  const executiveOrder = (employee: EmployeeRow) =>
    employee.employee_no === "DIR-001" ? 1 : employee.employee_no === "DIR-002" ? 2 : employee.employee_no === "KOM-001" ? 3 : employee.always_present ? 4 : 99;
  const chosen = (selected.length
    ? employees.filter((employee) => selected.includes(employee.id))
    : employees).slice().sort((left, right) => {
      const rank = executiveOrder(left) - executiveOrder(right);
      return rank || left.employee_no.localeCompare(right.employee_no, "id", { numeric: true });
    });
  const byEmployee = new Map<string, Map<string, AttendanceRow>>();
  rows.forEach((row) => {
    if (!byEmployee.has(row.employee_id))
      byEmployee.set(row.employee_id, new Map());
    byEmployee.get(row.employee_id)?.set(row.attendance_date, row);
  });
  const calendarByDate = new Map<string, OperationalDayRow>();
  const calendarByCompanyDate = new Map<string, OperationalDayRow>();
  calendarDays.forEach((day) => {
    if (!calendarByDate.has(day.work_date)) calendarByDate.set(day.work_date, day);
    calendarByCompanyDate.set(`${day.company_code}|${day.work_date}`,day);
  });
  const calendarFor=(date:string,employee?:EmployeeRow)=>employee?calendarByCompanyDate.get(`${employee.company_code}|${date}`)??calendarByDate.get(date):calendarByDate.get(date);
  const isSunday=(date:string)=>new Date(`${date}T00:00:00`).getDay()===0;
  const isNonWorkday=(date:string,employee?:EmployeeRow)=>{const calendar=calendarFor(date,employee);return calendar?calendar.day_type!=="workday":isSunday(date)};
  const dayLabel = (date: string) =>
    new Date(`${date}T00:00:00`)
      .toLocaleDateString("id-ID", { weekday: "short" })
      .replace(".", "");
  const dateLabel = (date: string) =>
    new Date(`${date}T00:00:00`)
      .toLocaleDateString("id-ID", { day: "2-digit", month: "short" })
      .replace(" ", "-");
  const time = (value: string | null) =>
    value
      ? new Date(value)
          .toLocaleTimeString("id-ID", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          })
          .replace(".", ":")
      : "";
  const lifecycleMarker=(employee:EmployeeRow,date:string)=>{
    if(employee.inactive_date&&chosenPeriod&&employee.inactive_date>=chosenPeriod.start_date&&employee.inactive_date<=chosenPeriod.end_date&&date>employee.inactive_date)return"KR";
    if(employee.join_date&&chosenPeriod&&employee.join_date>=chosenPeriod.start_date&&employee.join_date<=chosenPeriod.end_date&&date<employee.join_date)return"KB";
    return"";
  };
  const periodMarker=(employee:EmployeeRow)=>employee.inactive_date&&chosenPeriod&&employee.inactive_date>=chosenPeriod.start_date&&employee.inactive_date<=chosenPeriod.end_date?"KR":employee.join_date&&chosenPeriod&&employee.join_date>=chosenPeriod.start_date&&employee.join_date<=chosenPeriod.end_date?"KB":"";
  const code = (row: AttendanceRow | undefined, date: string,employee:EmployeeRow) => {
    const lifecycle=lifecycleMarker(employee,date);
    // Tanggal nonaktif adalah hari kerja terakhir. Semua tanggal setelahnya
    // selalu KR, sekalipun pernah terbentuk baris absent dari proses terdahulu.
    if(lifecycle==="KR")return"KR";
    if(lifecycle==="KB"&&!row)return"KB";
    const masuk = row ? time(row.first_in) : "";
    const keluar = row ? time(row.last_out) : "";
    if (employee.always_present && row?.status === "present") return "H";
    if (row?.status === "duty_outside") return "DL";
    if (masuk || keluar)
      return `${masuk ? `M ${masuk}` : ""}${masuk && keluar ? "\n" : ""}${keluar ? `K ${keluar}` : ""}`;
    if (!row && isNonWorkday(date,employee)) return "OFF";
    if (!row) return "-";
    if (row.status === "off" || row.status === "holiday") return "OFF";
    if (row.status === "leave") return "C";
    if (row.status === "maternity_leave") return "CM";
    if (row.status === "dispensation") return "DSP";
    if (row.status === "paid_off") return "OFF*";
    if (row.status === "sick") return "S";
    if (row.status === "permit") return "I";
    if (row.status === "duty_outside") return "DL";
    if (row.status === "absent") return "A";
    return row.status === "late"
        ? "L"
         : "-";
  };
  const issueMarkers = (row: AttendanceRow | undefined, employee?: EmployeeRow) => {
    if (!row) return [] as { code: string; label: string; tone: string }[];
    const markers: { code: string; label: string; tone: string }[] = [];
    const lateMinutes = Number(row.late_minutes || 0);
    const earlyMinutes = Number(row.early_leave_minutes || 0);
    if (lateMinutes > 0) markers.push({ code: `T ${lateMinutes}m`, label: `Terlambat ${lateMinutes} menit`, tone: "late" });
    if (earlyMinutes > 0) markers.push({ code: `PA ${earlyMinutes}m`, label: `Pulang lebih awal ${earlyMinutes} menit`, tone: "early" });
    if(row.calculation_note?.includes("DINAS MASUK"))markers.push({code:"DM",label:"Jam masuk terkait dinas",tone:"corrected"});
    if(row.calculation_note?.includes("DINAS PULANG"))markers.push({code:"DP",label:"Jam pulang terkait dinas",tone:"corrected"});
    // Karyawan "hadir mutlak" (Direktur/Komisaris) tidak wajib tap masuk/pulang,
    // jadi TM/TP tidak relevan dan tidak boleh ditampilkan sebagai masalah.
    const punchExpected = (row.status === "present" || row.status === "late") && !employee?.always_present;
    if (punchExpected && !row.first_in) markers.push({ code: "TM", label: "Tidak absen masuk", tone: "missing" });
    if (punchExpected && !row.last_out) markers.push({ code: "TP", label: "Tidak absen pulang", tone: "missing" });
    return markers;
  };
  const issueTitle = (row: AttendanceRow | undefined, employee?: EmployeeRow) => issueMarkers(row, employee).map((marker) => marker.label).join("  ");
  const tone = (row: AttendanceRow | undefined, date: string,employee?:EmployeeRow) =>
    employee&&lifecycleMarker(employee,date)
      ? "lifecycle"
      : row?.status === "duty_outside"
      ? "permit"
      : row?.first_in || row?.last_out
      ? row.late_minutes > 0 || row.status === "late" ? "late" : "present"
      : !row
      ? calendarFor(date,employee)?.day_type === "national_holiday" || calendarFor(date,employee)?.day_type === "collective_leave" || calendarFor(date,employee)?.day_type === "company_holiday"
        ? "holiday"
        : isNonWorkday(date,employee) ? "off" : "empty"
      : row.status === "off" || row.status === "holiday"
        ? "off"
        : row.status === "leave" || row.status === "maternity_leave"
          ? "leave"
          : row.status === "sick" || row.status === "permit" || row.status === "dispensation" || row.status === "duty_outside"
            ? "permit"
            : row.status === "paid_off"
              ? "off"
            : row.status === "late" || row.late_minutes > 0
              ? "late"
              : row.status === "absent"
                ? "absent"
                : "present";
  const allSelected = selected.length === 0;
  const chosenPeriod = periods.find((period) => period.key === periodKey)
    || periods.find((period) => period.start_date === from && period.end_date === to);
  const dateLimit = new Date(`${from}T00:00:00`);
  dateLimit.setDate(dateLimit.getDate() + 29);
  const maximumTo = chosenPeriod && localDateKey(dateLimit) < chosenPeriod.end_date
    ? localDateKey(dateLimit)
    : chosenPeriod?.end_date;
  return (
    <section className="attendance-matrix-page">
      <div className="employee-titlebar report-screen-head">
        <div>
          <p className="eyebrow">TAHAP 2  LAPORAN ABSENSI</p>
          <h1>Laporan Absensi Karyawan</h1>
          <p>Tampilan matriks harian sesuai format operasional Armada.</p>
        </div>
      </div>
      <div className="matrix-controls">
        <label className="period-control">
          Periode laporan
          <select value={periodKey} onChange={(e) => onPeriod(e.target.value)} required>
            <option value="">Pilih periode</option>
            <option value="manual">Rentang tanggal manual</option>
            {periods.map((period) => (
              <option key={period.key} value={period.key}>{period.label}</option>
            ))}
          </select>
        </label>
        <label>
          Dari tanggal
          <input
            type="date"
            value={from}
            min={chosenPeriod?.start_date}
            max={to}
            onChange={(e) => onFrom(e.target.value)}
            disabled={periodKey!=="manual"}
          />
        </label>
        <label>
          Sampai tanggal
          <input
            type="date"
            value={to}
            min={from}
            max={maximumTo}
            onChange={(e) => onTo(e.target.value)}
            disabled={periodKey!=="manual"}
          />
        </label>
        <details className="employee-picker">
          <summary>
            {allSelected
              ? "Semua karyawan"
              : `${selected.length} karyawan dipilih`}
          </summary>
          <div className="employee-picker-menu">
            <label className="select-all">
              <input type="checkbox" checked={allSelected} onChange={onAll} />{" "}
              Semua karyawan
            </label>
            {employees.map((employee) => (
              <label key={employee.id}>
                <input
                  type="checkbox"
                  checked={!allSelected && selected.includes(employee.id)}
                  onChange={() => onToggle(employee.id)}
                />
                <span>
                  <b>{employee.employee_no}</b>
                  {employee.full_name}
                </span>
              </label>
            ))}
          </div>
        </details>
        <button className="outline-action" onClick={onRefresh} disabled={!periodKey}>
          Tampilkan
        </button>
        <button className="outline-action" onClick={onRefresh} disabled={!periodKey}>
            Muat Ulang
        </button>
        <label className={`outline-action attendance-upload-shortcut ${importing?"disabled":""}`}>
          {importing ? "Mengimpor" : "  Upload Backup Absensi"}
          <input
            hidden
            type="file"
            accept=".json,.xls,.xlsx"
            disabled={importing}
            onChange={(event) => {
              onImport(event.target.files?.[0]);
              event.currentTarget.value="";
            }}
          />
        </label>
        <button className="outline-action" onClick={onCsv}>
          Unduh CSV
        </button>
        <label className="print-detail-control">
          Isi PDF
          <select value={printDetail} onChange={(event)=>setPrintDetail(event.target.value as "summary"|"complete")}>
            <option value="complete">Lengkap  jam dan keterangan</option>
            <option value="summary">Ringkas  nilai absensi saja</option>
          </select>
        </label>
        <button className="primary-action" onClick={() => printIsolatedDocument(".attendance-report-document","Laporan Absensi Karyawan","landscape")}>
          Cetak / Simpan PDF
        </button>
      </div>
      <div className={`attendance-report-document print-${printDetail}`}>
        <header className="matrix-print-head">
          <img src="/armada-logo.png" alt="Armada" />
          <div>
            <h2>LAPORAN ABSENSI KARYAWAN  PT. ARMADA LOGISTIK INDONESIA</h2>
            <p>
              Periode:{" "}
              {from &&
                new Date(`${from}T00:00:00`)
                  .toLocaleDateString("id-ID", {
                    day: "2-digit",
                    month: "long",
                    year: "numeric",
                  })
                  .toUpperCase()}{" "}
              {" "}
              {to &&
                new Date(`${to}T00:00:00`)
                  .toLocaleDateString("id-ID", {
                    day: "2-digit",
                    month: "long",
                    year: "numeric",
                  })
                  .toUpperCase()}
            </p>
          </div>
        </header>
        <div className="matrix-scroll">
          <table className="attendance-matrix">
            <thead>
              <tr>
                <th>No</th>
                <th>NIK</th>
                <th>Nama</th>
                {dates.map((date) => (
                  <th className={tone(undefined, date)} key={date}>
                    <b>{dayLabel(date)}</b>
                    <span>{dateLabel(date)}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {chosen.map((employee, index) => (
                <tr key={employee.id}>
                  <td>{index + 1}</td>
                  <td>{employee.employee_no}</td>
                  <td><span>{employee.full_name}</span>{periodMarker(employee)&&<em className={`attendance-pill ${periodMarker(employee).toLowerCase()}`}>{periodMarker(employee)}</em>}</td>
                  {dates.map((date) => {
                    const row = byEmployee.get(employee.id)?.get(date);
                    return (
                      <td className={`${tone(row, date,employee)} ${lifecycleMarker(employee,date).toLowerCase()}`} key={date} title={issueTitle(row, employee) || undefined}>
                        {code(row, date,employee)
                          .split("\n")
                          .map((line, i) => (
                            <span key={i}>{line}</span>
                          ))}
                        {!!issueMarkers(row, employee).length && (
                          <small className="attendance-issues">
                            {issueMarkers(row, employee).map((marker) => (
                              <b className={marker.tone} key={`${marker.code}-${marker.label}`}>{marker.code}</b>
                            ))}
                          </small>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
              {!chosen.length && (
                <tr>
                  <td colSpan={dates.length + 3}>
                    Belum ada karyawan dipilih.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <footer className="matrix-legend">
          <span>
            <i className="present" />
            M/K = Masuk/Keluar
          </span>
          <span>
            <i className="late" />
            Terlambat
          </span>
          <span>
            <i className="leave" />C = Cuti
          </span>
          <span>
            <i className="permit" />
            I/S = Izin/Sakit
          </span>
          <span>
            <i className="off" />
            OFF = Libur
          </span>
          <span><b className="legend-code late">T</b>Terlambat (menit)</span>
          <span><b className="legend-code early">PA</b>Pulang awal (menit)</span>
          <span><b className="legend-code missing">TM</b>Tidak absen masuk</span>
          <span><b className="legend-code missing">TP</b>Tidak absen pulang</span>
        </footer>
      </div>
    </section>
  );
}
