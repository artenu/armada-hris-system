import type { Capabilities } from "../api/hcga.ts";

export type Phase2Screen = "recruitment" | "hcga" | "handover" | "inventory" | "inventoryAdmin" | "training" | "trainingSelf" | "travel";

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
  ];
  return items.filter(([, , visible]) => visible).map(([screen, label]) => [screen, label]);
}
