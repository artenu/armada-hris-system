import { createElement as h } from "react";
import type { AuthUser } from "./apiClient";

export function canViewDirectory(user: AuthUser | null): boolean {
  return Boolean(user?.roles.some((role) => role.role === "super_admin" ||
    (role.role === "function_admin" && role.function_code === "HCGA")));
}

export function StandaloneNavigation({ user, current, onNavigate }: {
  user: AuthUser; current: "landing" | "directory" | "attendance" | "leave" | "requests";
  onNavigate: (screen: "landing" | "directory" | "attendance" | "leave" | "requests") => void;
}) {
  return h("nav", { className: "standalone-auth-nav", "aria-label": "Navigasi utama" },
    h("button", { className: current === "landing" ? "selected" : "secondary",
      onClick: () => onNavigate("landing") }, "Profil Saya"),
    canViewDirectory(user) && h("button", { className: current === "directory" ? "selected" : "secondary",
      onClick: () => onNavigate("directory") }, "Karyawan"),
    h("button", { className: current === "attendance" ? "selected" : "secondary",
      onClick: () => onNavigate("attendance") }, "Kehadiran"),
    h("button",{className:current==="leave"?"selected":"secondary",onClick:()=>onNavigate("leave")},"Cuti / Izin"),
    h("button",{className:current==="requests"?"selected":"secondary",onClick:()=>onNavigate("requests")},"Layanan / Request"));
}
