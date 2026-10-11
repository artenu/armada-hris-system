"use client";
// V17.37 dashboard shortcuts (EssHome + admin home): fixed shortcuts per portal
// are locked; custom shortcuts can be added, removed and reordered and are a
// per-viewer convenience kept in localStorage under the V17 key. V17 labels
// without a same-named standalone screen map to their standalone equivalent.
import { useEffect, useState } from "react";

const V17_TO_STANDALONE: Record<string, string> = { Persetujuan: "Layanan Saya", "Laporan Eksekutif": "Laporan Payroll" };
const map = (labels: string[]) => labels.map(label => V17_TO_STANDALONE[label] ?? label);
const storageKey = (userId: string) => `armada-dashboard-shortcuts:${userId}`;

export function DashboardShortcuts({ userId, portal, items, onNavigate, pendingCount = 0 }: {
  userId: string; portal: "employee" | "director" | "admin"; items: Array<[string, string]>; onNavigate: (screen: string) => void; pendingCount?: number;
}) {
  const labels = items.filter(([screen]) => screen !== "landing").map(([, label]) => label);
  const screenFor = new Map(items.map(([screen, label]) => [label, screen]));
  const fixed = map(portal === "employee" ? ["Profil Saya", "Absensi Saya", "Layanan Saya"] : portal === "director" ? ["Persetujuan", "KPI", "Laporan Eksekutif"] : ["Karyawan", "Absensi", "Payroll", "Persetujuan"])
    .filter((label, index, all) => labels.includes(label) && all.indexOf(label) === index);
  const [custom, setCustom] = useState<string[]>(map(["Absensi", "Payroll", "Karyawan", "Persetujuan"]));
  const [editorOpen, setEditorOpen] = useState(false);
  useEffect(() => {
    try { const saved = window.localStorage.getItem(storageKey(userId)); if (saved) { const parsed = JSON.parse(saved); if (Array.isArray(parsed)) setCustom(map(parsed.map(String))); } }
    catch { /* per-viewer convenience only */ }
  }, [userId]);
  const persist = (next: string[]) => { setCustom(next); try { window.localStorage.setItem(storageKey(userId), JSON.stringify(next)); } catch { /* ignore */ } };
  const customShortcuts = custom.filter(item => labels.includes(item) && !fixed.includes(item));
  const shortcuts = [...fixed, ...customShortcuts];
  const toggle = (item: string) => { if (fixed.includes(item)) return; persist(custom.includes(item) ? custom.filter(value => value !== item) : [...custom, item]); };
  const move = (item: string, direction: -1 | 1) => {
    const current = customShortcuts.indexOf(item), target = current + direction;
    if (current < 0 || target < 0 || target >= customShortcuts.length) return;
    const next = [...customShortcuts]; [next[current], next[target]] = [next[target], next[current]]; persist(next);
  };
  const admin = portal !== "employee";
  // V17 admin home subtitles.
  const subtitle = (item: string) => item === "Absensi" ? "Laporan kehadiran & koreksi" : item === "Payroll" ? "Proses, revisi & slip" : item === "Karyawan" ? "Biodata & terminasi"
    : item === V17_TO_STANDALONE.Persetujuan ? `${pendingCount} menunggu` : "Buka modul";
  return <section className={`dashboard-shortcuts ${admin ? "admin" : "employee"}`}>
    <div className="shortcut-heading"><div><p className="eyebrow">{admin ? "AKSES PALING SERING" : "SHORTCUT SAYA"}</p><h2>{admin ? "Shortcut saya" : "Akses sekali klik"}</h2>
      <small>Shortcut bawaan terkunci. Shortcut pilihan dapat dipasang, dilepas, dan diurutkan.</small></div>
      <button type="button" className="shortcut-manage" onClick={() => setEditorOpen(value => !value)}>{editorOpen ? "Selesai" : "Atur Shortcut"}</button></div>
    <div className="shortcut-grid">{shortcuts.map((item, index) => <article className={`shortcut-card ${fixed.includes(item) ? "fixed" : ""}`} key={item}>
      <button className="shortcut-open" onClick={() => onNavigate(screenFor.get(item)!)}><i>{item.slice(0, 1)}</i><span>{item}{admin && <small>{subtitle(item)}</small>}</span><b>→</b></button>
      {fixed.includes(item) ? <span className="shortcut-lock" title="Shortcut bawaan" aria-label="Shortcut bawaan"><i aria-hidden="true" /></span>
        : editorOpen ? <div className="shortcut-order"><button type="button" disabled={index <= fixed.length} onClick={() => move(item, -1)} aria-label={`Geser ${item} ke kiri`}>←</button>
          <button type="button" disabled={index === shortcuts.length - 1} onClick={() => move(item, 1)} aria-label={`Geser ${item} ke kanan`}>→</button>
          <button type="button" onClick={() => toggle(item)} aria-label={`Lepas ${item}`}>×</button></div>
        : <button type="button" className="shortcut-remove" title={`Lepas ${item}`} aria-label={`Lepas ${item}`} onClick={() => toggle(item)}>×</button>}
    </article>)}</div>
    {editorOpen && <div className="shortcut-picker open">{labels.map(item => <button type="button" key={item} disabled={fixed.includes(item)} className={`${shortcuts.includes(item) ? "installed" : ""} ${fixed.includes(item) ? "fixed" : ""}`} onClick={() => toggle(item)}>
      <span>{fixed.includes(item) ? "KUNCI" : shortcuts.includes(item) ? "OK" : "+"}</span>{item}<small>{fixed.includes(item) ? "Bawaan" : shortcuts.includes(item) ? "Terpasang" : "Pasang"}</small></button>)}</div>}
  </section>;
}
