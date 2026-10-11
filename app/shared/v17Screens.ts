import type { Capabilities } from "../api/hcga.ts";
import type { AuthUser } from "../auth/apiClient.ts";

// Phase 4.8 V17.37 screens that had no standalone equivalent. Visibility mirrors
// the V17 navigation (LegacyHome `navigation`); it is UI convenience only and
// every Node route re-checks access, as do the V17 SQL functions.
export type V17Screen = "attendanceAdmin" | "accounts";

export const isSuperAdmin = (user: AuthUser | null) => Boolean(user?.roles.some(role => role.role === "super_admin"));

export function v17Screens(caps: Capabilities | null, user: AuthUser | null): Array<[V17Screen, string]> {
  if (!caps) return [];
  const items: Array<[V17Screen, string, boolean]> = [
    // V17 admin portal "Absensi" (Pusat Absensi) is HCGA/Super Admin only.
    ["attendanceAdmin", "Absensi", caps.hcga],
    // V17 "Akun" is Super Admin only.
    ["accounts", "Akun", isSuperAdmin(user)],
  ];
  return items.filter(([, , visible]) => visible).map(([screen, label]) => [screen, label]);
}
