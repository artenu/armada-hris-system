"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { AuthUser } from "../lib/api/apiClient";
import { groupNavigation } from "./navigation/legacyNavigation";

// V17.37 header (LegacyHome.tsx:6175-6295): grouped navigation with item and
// group badges, the notification bell and the profile menu.
const badgeText = (count: number) => count > 99 ? "99+" : String(count);
// Up to this width the menu is the bottom bar (globals.css "tablet navigation"),
// a scroll container, so open group panels are portaled out of it as in V17.
const BOTTOM_NAV_MAX_WIDTH = 900;

export function StandaloneTopbar({ user, items, active, busy, onNavigate, onLogout, notificationCount = 0, onNotifications, avatarUrl, settingsScreen, badges = {}, portalSwitch }: {
  user: AuthUser; items: Array<[string, string]>; active: string; busy: boolean;
  onNavigate: (screen: string) => void; onLogout: () => void;
  /** V17 header bell and "Pengaturan Akun" entry. */
  notificationCount?: number; onNotifications?: () => void; avatarUrl?: string | null; settingsScreen?: string | null;
  /** V17 nav badges keyed by screen. */
  badges?: Record<string, number>;
  /** V17 "Portal Karyawan" / "Mode Admin" switch (HCGA admins with an employee record). */
  portalSwitch?: { label: string; onSwitch: () => void } | null;
}) {
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  // V17 closes each menu on a mousedown outside it (LegacyHome.tsx:3366-3384);
  // the mobile group panel lives in document.body, so it counts as inside.
  // Escape also closes them and returns focus to the menu button.
  useEffect(() => {
    if (!openGroup && !profileOpen) return;
    const closeOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest(".profile-menu-shell")) setProfileOpen(false);
      if (!target?.closest(".nav-group") && !target?.closest(".nav-group-panel")) setOpenGroup(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const trigger = headerRef.current?.querySelector<HTMLElement>('[aria-expanded="true"]');
      setOpenGroup(null); setProfileOpen(false); trigger?.focus();
    };
    document.addEventListener("mousedown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => { document.removeEventListener("mousedown", closeOutside); document.removeEventListener("keydown", closeOnEscape); };
  }, [openGroup, profileOpen]);
  const byLabel = new Map(items.map(([screen, label]) => [label, screen]));
  const { solo, groups } = groupNavigation(items.map(([, label]) => label), true);
  const activeLabel = items.find(([screen]) => screen === active)?.[1];
  const badgeFor = (label: string) => badges[byLabel.get(label) ?? ""] ?? 0;
  const navigate = (screen: string) => { setOpenGroup(null); setProfileOpen(false); onNavigate(screen); };
  // The active screen is announced as the current page; its group as containing it.
  const navButton = (label: string) => <button type="button" key={label} className={activeLabel === label ? "active" : ""}
    aria-current={activeLabel === label ? "page" : undefined} onClick={() => navigate(byLabel.get(label)!)}><span className="nav-label">{label}{badgeFor(label) > 0 && <em className="nav-badge">{badgeText(badgeFor(label))}</em>}</span></button>;
  return <header className="topbar" ref={headerRef}>
    <div className="brand"><img src="/armada-logo.png" alt="Logo Armada Group" /><div><strong>ARMADA</strong><span>SINGLE SYSTEM</span></div></div>
    <nav aria-label="Navigasi utama">
      {solo.map(navButton)}
      {groups.map((group) => { const total = group.items.reduce((sum, label) => sum + badgeFor(label), 0);
        return <div className="nav-group" key={group.key}>
        <button type="button" className={group.items.includes(activeLabel || "") ? "active" : ""} aria-haspopup="true"
          aria-current={group.items.includes(activeLabel || "") ? "true" : undefined}
          aria-expanded={openGroup === group.key} onClick={() => { setProfileOpen(false); setOpenGroup((current) => current === group.key ? null : group.key); }}>
          <span className="nav-label">{group.label}{total > 0 && <em className="nav-badge">{badgeText(total)}</em>}<i className="nav-group-caret" aria-hidden="true" /></span></button>
        {openGroup === group.key && (() => { const panel = <div className="nav-group-panel">{group.items.map(navButton)}</div>;
          return typeof document !== "undefined" && window.innerWidth <= BOTTOM_NAV_MAX_WIDTH ? createPortal(panel, document.body) : panel; })()}
      </div>; })}
    </nav>
    <div className="user-area">
      {onNotifications && <button type="button" className="header-icon-button notification-bell" title="Notifikasi"
        aria-label={notificationCount > 0 ? `${notificationCount} notifikasi` : "Tidak ada notifikasi baru"} onClick={() => { setOpenGroup(null); setProfileOpen(false); onNotifications(); }}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>{notificationCount > 0 && <em>{notificationCount}</em>}</button>}
      <div className="profile-menu-shell">
      <button type="button" className="profile-menu-trigger" aria-label="Buka menu profil" aria-expanded={profileOpen}
        onClick={() => { setOpenGroup(null); setProfileOpen((current) => !current); }}><span className="avatar">{avatarUrl ? <img src={avatarUrl} alt="Foto profil" /> : user.full_name.split(" ").slice(0, 2).map((part) => part[0]).join("").toUpperCase()}
          <i className="online-dot" aria-label="Online" /></span><span className="profile-chevron" aria-hidden="true"><svg viewBox="0 0 20 20"><path d="m5 7.5 5 5 5-5" /></svg></span></button>
      {profileOpen && <div className="profile-dropdown"><header><strong>{user.full_name}</strong><span><i>✓</i> Akun terverifikasi</span></header>
        {portalSwitch && <button type="button" onClick={() => { setProfileOpen(false); portalSwitch.onSwitch(); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v14H4zM8 9h3v3H8zM14 9h3M14 13h3M8 16h9" /></svg><span>{portalSwitch.label}<small>Ganti ruang kerja</small></span></button>}
        {settingsScreen && <button type="button" onClick={() => navigate(settingsScreen)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21a8 8 0 0 1 16 0" /></svg><span>Pengaturan Akun<small>Profil dan keamanan</small></span></button>}
        <button type="button" className="logout-menu" disabled={busy} onClick={onLogout}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4H4v16h6M14 8l4 4-4 4M8 12h10" /></svg><span>Keluar<small>Akhiri sesi dengan aman</small></span></button></div>}
    </div></div>
  </header>;
}
