import type { Capabilities } from "../../lib/api/hcga.ts";

export type Phase4Screen = "payroll" | "deposits" | "payslip" | "payrollReport";

// Navigation mirrors the V17 Keuangan group. SQL and Node repeat each check.
export function phase4Screens(caps: Capabilities | null, reportGrants: string[] = []): Array<[Phase4Screen, string]> {
  if (!caps) return [];
  return ([
    ["payroll", "Payroll", caps.hcga],
    ["deposits", "Kasbon & Deposit", caps.hcga],
    ["payslip", "Slip Gaji", caps.employee_linked],
    // V17 names the Director view "Laporan Eksekutif" (LegacyHome.tsx:6071).
    ["payrollReport", caps.director && !caps.hcga ? "Laporan Eksekutif" : "Laporan Payroll", caps.hcga || caps.director || reportGrants.length > 0],
  ] as Array<[Phase4Screen, string, boolean]>).filter(([, , visible]) => visible).map(([screen, label]) => [screen, label]);
}
