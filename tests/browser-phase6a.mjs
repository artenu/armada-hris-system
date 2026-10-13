// Phase 6A local pre-UAT browser pass: per role, compare the menu with the V17
// navigation lists (src/legacy/v17/LegacyHome.tsx:6070-6094), open every menu
// item at desktop and mobile, run a few key actions, and record network health.
// Local only. Reads the ignored synthetic DEV credential file named in
// ASS_DEV_CREDENTIALS_FILE; no password, token or page content is written.
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const credentialsFile = process.env.ASS_DEV_CREDENTIALS_FILE;
if (!credentialsFile) throw new Error('Set ASS_DEV_CREDENTIALS_FILE to the ignored synthetic DEV credential file');
const lines = (await readFile(credentialsFile, 'utf8')).split(/\r?\n/);
const passwordFor = (name) => { const at = lines.indexOf(name); if (at < 0 || !lines[at + 1]) throw new Error(`Synthetic credential unavailable: ${name}`); return lines[at + 1]; };
const UI = process.env.ASS_FRONTEND_URL || 'http://localhost:3012/';
const API = process.env.ASS_API_URL || 'http://localhost:3011';
const PORT = Number(process.env.ASS_CDP_PORT || 9233);
const outDir = resolve(process.env.ASS_EVIDENCE_DIR || 'docs/migration/phase6a-browser');
const shotDir = resolve(process.env.ASS_SCREENSHOT_DIR || outDir);
await mkdir(outDir, { recursive: true }); await mkdir(shotDir, { recursive: true });
const health = await (await fetch(API + '/health')).json();
if (!/^armada_ass_uat[a-z0-9]+_dev$/.test(health.database?.name ?? '')) throw new Error('Browser pre-UAT must run against a UAT clone');

// V17 lists (Beranda excluded; it is the home button).
const V17 = {
  director: ['Persetujuan', 'KPI', 'Assessment', 'Assessment Organisasi', 'Penugasan', 'Organisasi', 'Rekrutmen', 'Aset Management', 'Inventaris Kantor', 'Pelatihan & Pengembangan', 'HCGA Command Center', 'Perjalanan Dinas', 'Laporan Eksekutif', 'Pengumuman', 'Layanan Saya', 'Pengaturan'],
  hcgaAdmin: ['Karyawan', 'Absensi', 'Payroll', 'Kasbon & Deposit', 'KPI', 'Assessment', 'Assessment Organisasi', 'Persetujuan', 'Penugasan', 'Aset Management', 'Inventaris Kantor', 'Inventaris Karyawan', 'Rekrutmen', 'Pelatihan & Pengembangan', 'HCGA Command Center', 'Perjalanan Dinas', 'Pengumuman', 'Layanan Saya'],
  superAdmin: ['Karyawan', 'Organisasi', 'Absensi', 'Payroll', 'Kasbon & Deposit', 'KPI', 'Assessment', 'Assessment Organisasi', 'Persetujuan', 'Penugasan', 'Aset Management', 'Inventaris Kantor', 'Inventaris Karyawan', 'Rekrutmen', 'Pelatihan & Pengembangan', 'HCGA Command Center', 'Perjalanan Dinas', 'Pengumuman', 'Layanan Saya', 'Akun'],
  employee: ['Profil Saya', 'Penugasan', 'Pengumuman', 'Absensi Saya', 'Slip Gaji', 'KPI Saya', 'Assessment Saya', 'Assessment Organisasi Saya', 'Inventaris Kantor', 'Inventaris Saya', 'Tanda Terima', 'Pelatihan & Pengembangan', 'Perjalanan Dinas', 'Layanan Saya', 'Pengaturan'],
};
// Documented, accepted differences (CURRENT_HANDOFF "Known small differences").
const KNOWN = { superAdmin: { missing: ['Layanan Saya', 'Perjalanan Dinas'], note: 'Unlinked Super Admin has no employee record' } };
const sessions = [
  { role: 'E', account: 'dev.employee', expect: 'employee', optional: ['Persetujuan', 'Laporan Payroll', 'Aset Management'] },
  { role: 'H-admin', account: 'dev.hcga', expect: 'hcgaAdmin' },
  { role: 'H-employee', account: 'dev.hcga', expect: 'employee', portal: 'Portal Karyawan', optional: ['Persetujuan', 'Laporan Payroll', 'Aset Management'] },
  { role: 'D', account: 'dev.director', expect: 'director' },
  { role: 'SA', account: 'dev.superadmin', expect: 'superAdmin' },
];

const edge = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', [`--remote-debugging-port=${PORT}`,
  `--user-data-dir=${resolve('../armada-single-system-be/database/private/phase6a-edge-profile')}`, '--headless=new', '--window-size=1365,768', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
let target;
for (let i = 0; i < 60 && !target; i++) { await new Promise((r) => setTimeout(r, 300)); try { target = (await (await fetch(`http://localhost:${PORT}/json`)).json()).find((x) => x.type === 'page'); } catch {} }
if (!target) throw new Error('No Edge page target');
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((ok, fail) => { socket.onopen = ok; socket.onerror = fail; });
let id = 0; const pending = new Map();
const net = { supabase: [], sockets: [], apiErrors: [], exceptions: [], notFound: [] };
let page = 'init';
socket.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result); }
  if (m.method === 'Network.requestWillBeSent' && /supabase\.(co|in)/i.test(m.params.request.url)) net.supabase.push(page);
  if (m.method === 'Network.webSocketCreated' && !m.params.url.includes('localhost')) net.sockets.push(page);
  if (m.method === 'Network.responseReceived') {
    const { url, status } = m.params.response; const path = new URL(url).pathname;
    if (url.startsWith(API) && status >= 400 && path !== '/api/auth/refresh') net.apiErrors.push({ page, path: path.replace(/[0-9a-f-]{36}/g, ':id'), status });
    if (status === 404 && !url.startsWith(API)) net.notFound.push({ page, path });
  }
  if (m.method === 'Runtime.exceptionThrown') net.exceptions.push({ page, text: String(m.params.exceptionDetails?.exception?.description ?? m.params.exceptionDetails?.text).slice(0, 160) });
};
const send = (method, params = {}) => new Promise((res, rej) => { const k = ++id; pending.set(k, { resolve: res, reject: rej }); socket.send(JSON.stringify({ id: k, method, params })); });
const q = JSON.stringify;
async function evaluate(expression) { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.text); return r.result?.value; }
async function until(expression, timeout = 20000) { const end = Date.now() + timeout; while (Date.now() < end) { if (await evaluate(expression)) return true; await new Promise((r) => setTimeout(r, 250)); } return false; }
async function viewport(width, height) { await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 }); await new Promise((r) => setTimeout(r, 350)); }
async function shot(name) { const r = await send('Page.captureScreenshot', { format: 'png' }); await writeFile(join(shotDir, name), Buffer.from(r.data, 'base64')); }
const logins = [];
async function throttle() { const recent = logins.filter((t) => t > Date.now() - 61000); if (recent.length >= 4) await new Promise((r) => setTimeout(r, recent[recent.length - 4] + 61500 - Date.now())); logins.push(Date.now()); }
async function signIn(account) {
  await send('Network.clearBrowserCookies'); await send('Storage.clearDataForOrigin', { origin: new URL(UI).origin, storageTypes: 'all' });
  await send('Page.navigate', { url: UI });
  if (!(await until('Boolean(document.querySelector(".standalone-v17-login form"))', 90000))) throw new Error('standalone login form not shown');
  await throttle();
  await evaluate(`(() => { const f=document.querySelector('.standalone-v17-login form'); const i=f.querySelectorAll('input'); const s=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;
    s.call(i[0],${q(account)}); i[0].dispatchEvent(new Event('input',{bubbles:true})); s.call(i[1],${q(passwordFor(account))}); i[1].dispatchEvent(new Event('input',{bubbles:true})); f.requestSubmit(); })()`);
  if (!(await until('Boolean(document.querySelector(".standalone-v17-app header.topbar"))', 30000))) throw new Error(`login failed for ${account}`);
  await new Promise((r) => setTimeout(r, 1200));
}
async function menu() {
  const solo = await evaluate(`Array.from(document.querySelectorAll('header.topbar nav > button, header.topbar nav > a')).map(x=>x.textContent.trim()).filter(Boolean)`);
  const groups = await evaluate(`Array.from(document.querySelectorAll('header.topbar .nav-group > button')).map(x=>x.textContent.trim())`);
  const items = [...solo];
  for (const group of groups) {
    await evaluate(`Array.from(document.querySelectorAll('header.topbar .nav-group > button')).find(x=>x.textContent.trim()===${q(group)})?.click(); true`);
    await until(`document.querySelectorAll('.nav-group-panel button').length > 0`, 4000);
    items.push(...(await evaluate(`Array.from(document.querySelectorAll('.nav-group-panel button')).map(x=>x.textContent.trim().replace(/\\s*\\d+$/,''))`)));
    await evaluate(`document.body.click(); document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'})); true`);
  }
  return { groups, items: [...new Set(items.map((x) => x.replace(/\s+\d+$/, '').trim()).filter((x) => x && x !== 'Beranda'))] };
}
async function open(label) {
  const direct = await evaluate(`(() => { const x=Array.from(document.querySelectorAll('header.topbar nav > button')).find(x=>x.textContent.trim().replace(/\\s*\\d+$/,'')===${q(label)}); x?.click(); return Boolean(x); })()`);
  if (!direct) {
    const groups = await evaluate(`Array.from(document.querySelectorAll('header.topbar .nav-group > button')).map(x=>x.textContent.trim())`);
    let found = false;
    for (const group of groups) {
      await evaluate(`Array.from(document.querySelectorAll('header.topbar .nav-group > button')).find(x=>x.textContent.trim()===${q(group)})?.click(); true`);
      await until(`document.querySelectorAll('.nav-group-panel button').length > 0`, 3000);
      found = await evaluate(`(() => { const x=Array.from(document.querySelectorAll('.nav-group-panel button')).find(x=>x.textContent.trim().replace(/\\s*\\d+$/,'')===${q(label)}); x?.click(); return Boolean(x); })()`);
      if (found) break;
      await evaluate(`document.body.click(); true`);
    }
    if (!found) return { ok: false, reason: 'menu item not reachable' };
  }
  await new Promise((r) => setTimeout(r, 900));
  await until(`!document.querySelector('.standalone-v17-content [aria-busy=true], .loading-state')`, 6000);
  return evaluate(`(() => { const c=document.querySelector('.standalone-v17-content')||document.body; const h=c.querySelector('h1,h2');
    const errs=Array.from(c.querySelectorAll('[role=alert], .request-feedback.error, .fleet-message.error, .error-state')).map(x=>x.textContent.trim()).filter(Boolean);
    return { ok: Boolean(h), heading: h?.textContent.trim().slice(0,80) ?? '', overflow: document.documentElement.scrollWidth - innerWidth, errors: errs.slice(0,2).map(x=>x.slice(0,120)) }; })()`);
}
async function portal(label) {
  await evaluate(`document.querySelector('[aria-label="Buka menu profil"]')?.click(); true`);
  await until(`Array.from(document.querySelectorAll('.profile-dropdown button')).some(x=>x.textContent.includes(${q(label)}))`, 5000);
  await evaluate(`Array.from(document.querySelectorAll('.profile-dropdown button')).find(x=>x.textContent.includes(${q(label)}))?.click(); true`);
  await new Promise((r) => setTimeout(r, 1200));
}

const report = { generated_at: new Date().toISOString(), database: health.database.name, frontend: UI, viewports: ['1365x768', '390x844'], roles: {} };
try {
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  await send('Network.setBlockedURLs', { urls: ['*://*.supabase.co/*', '*://*.supabase.in/*'] });
  for (const session of sessions) {
    page = `${session.role} login`;
    await viewport(1365, 768);
    await signIn(session.account);
    if (session.portal) await portal(session.portal);
    const observed = await menu();
    const expected = V17[session.expect];
    const known = KNOWN[session.expect] ?? { missing: [] };
    const missing = expected.filter((x) => !observed.items.includes(x));
    const extra = observed.items.filter((x) => !expected.includes(x) && !(session.optional ?? []).includes(x));
    const result = { account: session.account, portal: session.portal ?? 'default', menu: observed.items, groups: observed.groups,
      v17_missing: missing.filter((x) => !known.missing.includes(x)), v17_missing_known: missing.filter((x) => known.missing.includes(x)), extra_vs_v17: extra,
      known_note: known.note, desktop: {}, mobile: {}, actions: {} };
    page = `${session.role} dashboard`;
    result.desktop.Beranda = await evaluate(`({ ok: Boolean(document.querySelector('.standalone-v17-content')), overflow: document.documentElement.scrollWidth - innerWidth })`);
    await shot(`${session.role}-desktop-dashboard.png`);
    for (const label of observed.items) { page = `${session.role} desktop ${label}`; result.desktop[label] = await open(label); }

    // Shared-module variants follow V17 `!isEmployeePortal` (LegacyHome.tsx:6555-6571).
    if (['E', 'H-admin', 'H-employee', 'D'].includes(session.role)) {
      page = `${session.role} portal variants`;
      await open('Pelatihan & Pengembangan');
      const training = await evaluate(`document.querySelector('.standalone-v17-content h1')?.textContent.trim() ?? ''`);
      await open('Perjalanan Dinas');
      const travelPanel = await evaluate(`Boolean(document.querySelector('button[aria-label="Kelola & Persetujuan"]'))`);
      const adminExpected = session.role === 'H-admin' || session.role === 'D';
      result.actions.portal_variants = { training_view: training.includes('Kalender') ? 'admin' : 'employee', travel_review_tab: travelPanel,
        expected: adminExpected ? 'admin' : 'employee',
        pass: (training.includes('Kalender') === adminExpected) && travelPanel === adminExpected };
    }

    // Key actions per role.
    if (session.role === 'H-admin') {
      page = 'H-admin Karyawan detail';
      await open('Karyawan');
      await evaluate(`Array.from(document.querySelectorAll('.standalone-directory button, .employee-table button')).find(x=>x.textContent.trim()==='Detail')?.click(); true`);
      result.actions.employee_detail = await until(`Boolean(document.querySelector('.standalone-employee-detail[role=dialog]'))`, 8000);
      await evaluate(`document.querySelector('.standalone-employee-detail [aria-label="Tutup"]')?.click(); true`);
      page = 'H-admin Payroll PIN';
      await open('Payroll');
      await evaluate(`Array.from(document.querySelectorAll('button')).find(x=>x.textContent.includes('Ubah PIN'))?.click(); true`);
      result.actions.payroll_pin_modal = await until(`Boolean(document.querySelector('[aria-label="Ubah PIN Payroll"]'))`, 8000);
      await shot('H-admin-payroll-pin.png');
      await evaluate(`document.querySelector('[aria-label="Ubah PIN Payroll"] [aria-label="Tutup"]')?.click(); true`);
      page = 'H-admin Persetujuan';
      await open('Persetujuan'); await shot('H-admin-persetujuan.png');
      result.actions.persetujuan_heading = await evaluate(`document.querySelector('.standalone-v17-content h1')?.textContent.trim() ?? ''`);
    }
    if (session.role === 'E') {
      page = 'E Layanan Saya leave form';
      await open('Layanan Saya');
      result.actions.leave_form = await until(`Boolean(Array.from(document.querySelectorAll('.standalone-v17-content form, .standalone-v17-content select')).length)`, 8000);
      page = 'E Pengumuman reader';
      await open('Pengumuman');
      const hasItem = await evaluate(`Boolean(document.querySelector('.announcement-list article'))`);
      if (hasItem) { await evaluate(`document.querySelector('.announcement-list article button')?.click(); true`); result.actions.announcement_reader = await until(`Boolean(document.querySelector('.announcement-reader'))`, 6000); await evaluate(`document.querySelector('.announcement-reader [aria-label="Tutup"]')?.click(); true`); }
      else result.actions.announcement_reader = 'no announcement in data';
      page = 'E profile menu';
      await evaluate(`document.querySelector('[aria-label="Buka menu profil"]')?.click(); true`);
      await until(`Boolean(document.querySelector('.profile-dropdown'))`, 4000);
      result.actions.profile_menu = await evaluate(`Array.from(document.querySelectorAll('.profile-dropdown button')).map(x=>x.textContent.trim().split('\\n')[0]).filter(Boolean)`);
      await evaluate(`document.body.click(); true`);
    }
    if (session.role === 'D') { page = 'D Laporan Eksekutif'; await open('Laporan Eksekutif'); await shot('D-laporan-eksekutif.png'); result.actions.executive_report = await evaluate(`document.querySelector('.standalone-v17-content h1')?.textContent.trim() ?? ''`); }
    if (session.role === 'SA') { page = 'SA Akun'; await open('Akun'); result.actions.account_rows = await evaluate(`document.querySelectorAll('.account-panel article').length`); await shot('SA-akun.png'); }

    await viewport(390, 844);
    page = `${session.role} mobile dashboard`;
    await evaluate(`Array.from(document.querySelectorAll('header.topbar nav > button')).find(x=>x.textContent.trim()==='Beranda')?.click(); true`);
    await new Promise((r) => setTimeout(r, 700));
    await shot(`${session.role}-mobile-dashboard.png`);
    for (const label of observed.items) { page = `${session.role} mobile ${label}`; result.mobile[label] = await open(label); }
    report.roles[session.role] = result;
  }
  const rows = Object.values(report.roles).flatMap((r) => [...Object.entries(r.desktop).map(([k, v]) => ({ k, v, vp: 'desktop' })), ...Object.entries(r.mobile).map(([k, v]) => ({ k, v, vp: 'mobile' }))]);
  report.network = { supabase_requests: net.supabase.length, external_websockets: net.sockets.length, page_exceptions: net.exceptions, api_errors: net.apiErrors, not_found: net.notFound };
  report.summary = { screens_opened: rows.length, screens_ok: rows.filter((r) => r.v.ok).length,
    screens_with_overflow: rows.filter((r) => r.v.overflow > 0).map((r) => `${r.vp} ${r.k} ${r.v.overflow}px`),
    screens_with_error_banner: rows.filter((r) => r.v.errors?.length).map((r) => `${r.vp} ${r.k}`),
    menu_v17_missing: Object.fromEntries(Object.entries(report.roles).map(([k, r]) => [k, r.v17_missing])),
    menu_extra_vs_v17: Object.fromEntries(Object.entries(report.roles).map(([k, r]) => [k, r.extra_vs_v17])),
    portal_variants: Object.fromEntries(Object.entries(report.roles).filter(([, r]) => r.actions.portal_variants).map(([k, r]) => [k, r.actions.portal_variants])),
    key_actions: Object.fromEntries(Object.entries(report.roles).map(([k, r]) => [k, Object.fromEntries(Object.entries(r.actions).filter(([a]) => a !== 'portal_variants'))])) };
  await writeFile(join(outDir, 'report.json'), JSON.stringify(report, null, 1));
  console.log(JSON.stringify({ summary: report.summary, network: { ...report.network, page_exceptions: report.network.page_exceptions.length, api_errors: report.network.api_errors.length } }, null, 1));
} finally { socket.close(); edge.kill(); }
