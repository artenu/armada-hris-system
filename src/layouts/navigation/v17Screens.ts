import type { Capabilities } from "../../lib/api/hcga.ts";
import type { AuthUser } from "../../lib/api/apiClient.ts";

// Phase 4.8 V17.37 screens that had no standalone equivalent. Visibility mirrors
// the V17 navigation (LegacyHome `navigation`); it is UI convenience only and
// every Node route re-checks access, as do the V17 SQL functions.
export type V17Screen = "attendanceAdmin" | "accounts" | "organization" | "tasks" | "announcements" | "settings";

export const isSuperAdmin = (user: AuthUser | null) => Boolean(user?.roles.some(role => role.role === "super_admin"));

export function v17Screens(caps: Capabilities | null, user: AuthUser | null): Array<[V17Screen, string]> {
  if (!caps) return [];
  const items: Array<[V17Screen, string, boolean]> = [
    // V17 admin portal "Absensi" (Pusat Absensi) is HCGA/Super Admin only.
    ["attendanceAdmin", "Absensi", caps.hcga],
    // V17 "Organisasi": Super Admin (admin portal) and Director.
    ["organization", "Organisasi", isSuperAdmin(user) || caps.director],
    // V17 "Penugasan" is in every portal.
    ["tasks", "Penugasan", caps.employee_linked || caps.hcga || caps.director],
    // V17 "Pengumuman" is in every portal.
    ["announcements", "Pengumuman", caps.employee_linked || caps.hcga || caps.director],
    // V17 "Akun" is Super Admin only.
    ["accounts", "Akun", isSuperAdmin(user)],
    // V17 "Pengaturan": employee portal and Director.
    ["settings", "Pengaturan", caps.employee_linked || caps.director],
  ];
  return items.filter(([, , visible]) => visible).map(([screen, label]) => [screen, label]);
}
