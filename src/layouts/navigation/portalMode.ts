// V17.37 portals (LegacyHome.tsx:5993, 6070-6094, 6281). Directors always use
// the executive workspace. An HCGA admin (including Super Admin) works in the
// admin portal and, with an employee record, can switch to their own employee
// portal from the profile menu. Employees only have the employee portal.
export type PortalMode = "admin" | "employee";
type Caps = { hcga?: boolean; director?: boolean; employee_linked?: boolean } | null | undefined;

// Screens of the V17 employee portal only ("... Saya", Cuti / Izin, Pengaturan).
const EMPLOYEE_ONLY = new Set(["profile", "attendance", "leave", "payslip", "kpiSelf", "assessmentSelf", "orgAssessmentSelf", "inventory", "handover", "trainingSelf", "settings"]);
// Screens of the V17 admin portal only (Persetujuan is decided in the shell:
// admin portal, Director, or an employee who approves leave).
const ADMIN_ONLY = new Set(["profileReviews", "directory", "attendanceAdmin", "payroll", "deposits", "inventoryAdmin", "recruitment", "hcga", "kpi", "assessment", "orgAssessment", "organization", "accounts"]);
// Own-record screens that need a linked employee (their /api/me routes refuse otherwise).
const NEEDS_EMPLOYEE = new Set(["profile", "attendance", "leave", "requests", "payslip", "travel"]);

export function canSwitchPortal(caps: Caps) {
  return Boolean(caps?.hcga && caps.employee_linked && !caps.director);
}

/** Filters the capability-based menu down to the active V17 portal. */
export function portalItems<T extends string>(items: Array<[T, string]>, mode: PortalMode, caps: Caps, payrollReportGrants = 0): Array<[T, string]> {
  if (!caps) return items;
  const linked = Boolean(caps.employee_linked);
  const effective: PortalMode | null = caps.director ? "admin" : caps.hcga ? (linked ? mode : "admin") : null;
  return items.filter(([screen]) => {
    if (!linked && NEEDS_EMPLOYEE.has(screen)) return false;
    if (effective === "admin") return !EMPLOYEE_ONLY.has(screen) || (caps.director && screen === "settings");
    if (effective === "employee") return !ADMIN_ONLY.has(screen) && (screen !== "payrollReport" || payrollReportGrants > 0);
    return true;
  });
}

/** V17 "Portal Karyawan" / "Mode Admin" profile-menu label. */
export const portalSwitchLabel = (mode: PortalMode) => mode === "admin" ? "Portal Karyawan" : "Mode Admin";
