"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import type { AuthUser } from "../auth/apiClient";
import { groupNavigation } from "../shared/legacyNavigation";

export function StandaloneTopbar({ user, items, active, busy, onNavigate, onLogout }: {
  user: AuthUser; items: Array<[string, string]>; active: string; busy: boolean;
  onNavigate: (screen: string) => void; onLogout: () => void;
}) {
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const byLabel = new Map(items.map(([screen, label]) => [label, screen]));
  const { solo, groups } = groupNavigation(items.map(([, label]) => label), true);
  const activeLabel = items.find(([screen]) => screen === active)?.[1];
  const navigate = (screen: string) => { setOpenGroup(null); setProfileOpen(false); onNavigate(screen); };
  const navButton = (label: string) => <button type="button" key={label} className={activeLabel === label ? "active" : ""}
    onClick={() => navigate(byLabel.get(label)!)}><span className="nav-label">{label}</span></button>;
  return <header className="topbar">
    <div className="brand"><img src="/armada-logo.png" alt="Logo Armada Group" /><div><strong>ARMADA</strong><span>SINGLE SYSTEM</span></div></div>
    <nav aria-label="Navigasi utama">
      {solo.map(navButton)}
      {groups.map((group) => <div className="nav-group" key={group.key}>
        <button type="button" className={group.items.includes(activeLabel || "") ? "active" : ""} aria-haspopup="true"
          aria-expanded={openGroup === group.key} onClick={() => setOpenGroup((current) => current === group.key ? null : group.key)}>
          <span className="nav-label">{group.label}<i className="nav-group-caret" aria-hidden="true" /></span></button>
        {openGroup === group.key && (() => { const panel = <div className="nav-group-panel">{group.items.map(navButton)}</div>;
          return typeof document !== "undefined" && window.innerWidth <= 720 ? createPortal(panel, document.body) : panel; })()}
      </div>)}
    </nav>
    <div className="user-area"><div className="profile-menu-shell">
      <button type="button" className="profile-menu-trigger" aria-label="Buka menu profil" aria-expanded={profileOpen}
        onClick={() => setProfileOpen((current) => !current)}><span className="avatar">{user.full_name.split(" ").slice(0, 2).map((part) => part[0]).join("").toUpperCase()}
          <i className="online-dot" aria-label="Online" /></span><span className="profile-chevron" aria-hidden="true">⌄</span></button>
      {profileOpen && <div className="profile-dropdown"><header><strong>{user.full_name}</strong><span><i>✓</i> Akun terverifikasi</span></header>
        <button type="button" onClick={() => navigate("landing")}>Beranda</button><button type="button" onClick={() => navigate("profile")}>Profil Saya</button>
        <button type="button" className="logout-menu" disabled={busy} onClick={onLogout}>Keluar</button></div>}
    </div></div>
  </header>;
}
