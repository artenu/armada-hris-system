import type { Capabilities } from "../../lib/api/hcga.ts";

export type Phase2Screen = "recruitment" | "hcga" | "handover" | "inventory" | "inventoryAdmin" | "training" | "trainingSelf" | "travel"
  | "kpi" | "kpiSelf" | "assessment" | "assessmentSelf" | "orgAssessment" | "orgAssessmentSelf" | "fleet" | "officeVehicle";

// Menu visibility mirrors the V17.37 portal rules; it is UI convenience only.
// Every Node route re-checks access, and the SQL functions check again.
export function phase2Screens(caps: Capabilities | null): Array<[Phase2Screen, string]> {
  if (!caps) return [];
  const reviewer = caps.hcga || caps.director;
  const items: Array<[Phase2Screen, string, boolean]> = [
    ["recruitment", "Rekrutmen", reviewer],
    ["hcga", "HCGA Command Center", reviewer],
    ["handover", "Tanda Terima", caps.employee_linked],
    ["inventory", "Inventaris Saya", caps.employee_linked],
    ["inventoryAdmin", "Inventaris Karyawan", caps.hcga],
    ["training", "Pelatihan & Pengembangan", caps.employee_linked || reviewer],
    ["trainingSelf", "Pelatihan Saya", reviewer && caps.employee_linked],
    ["travel", "Perjalanan Dinas", caps.employee_linked || reviewer],
    // Phase 3. Reviewer views mirror the legacy admin portal; "Saya" views the employee portal.
    ["kpi", "KPI", reviewer],
    ["kpiSelf", "KPI Saya", caps.employee_linked && !caps.director],
    ["assessment", "Assessment", reviewer],
    ["assessmentSelf", "Assessment Saya", caps.employee_linked && !caps.director],
    ["orgAssessment", "Assessment Organisasi", reviewer],
    ["orgAssessmentSelf", "Assessment Organisasi Saya", caps.employee_linked && !caps.director],
    ["fleet", "Aset Management", Boolean(caps.fleet_view)],
    ["officeVehicle", "Inventaris Kantor", caps.employee_linked || reviewer],
  ];
  return items.filter(([, , visible]) => visible).map(([screen, label]) => [screen, label]);
}
