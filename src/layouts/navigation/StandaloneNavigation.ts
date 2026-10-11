import { createElement as h } from "react";
import type { AuthUser } from "../../lib/api/apiClient";

export function canViewDirectory(user: AuthUser | null): boolean {
  return Boolean(user?.roles.some((role) => role.role === "super_admin" ||
    (role.role === "function_admin" && role.function_code === "HCGA")));
}

export function StandaloneNavigation<S extends string>({ user, current, onNavigate, extra = [] }: {
  user: AuthUser; current: S;
  onNavigate: (screen: S) => void;
  /** Additional migrated-domain screens, already filtered for the viewer. */
  extra?: Array<[S, string]>;
}) {
  const go = (screen: string) => onNavigate(screen as S);
  return h("nav", { className: "standalone-auth-nav", "aria-label": "Navigasi utama" },
    h("button", { className: current === "landing" ? "selected" : "secondary",
      onClick: () => go("landing") }, "Profil Saya"),
    canViewDirectory(user) && h("button", { className: current === "directory" ? "selected" : "secondary",
      onClick: () => go("directory") }, "Karyawan"),
    h("button", { className: current === "attendance" ? "selected" : "secondary",
      onClick: () => go("attendance") }, "Kehadiran"),
    h("button",{className:current==="leave"?"selected":"secondary",onClick:()=>go("leave")},"Cuti / Izin"),
    h("button",{className:current==="requests"?"selected":"secondary",onClick:()=>go("requests")},"Layanan / Request"),
    ...extra.map(([screen, label]) => h("button", { key: screen, className: current === screen ? "selected" : "secondary",
      onClick: () => onNavigate(screen) }, label)));
}
