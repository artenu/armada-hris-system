// UI stabilization shell check: the header menu at desktop, tablet and phone
// widths; outside click, Escape and one-menu-at-a-time; content not hidden behind
// the bottom menu bar. Uses real mouse and key events through Edge DevTools.
// Local only, against a disposable UAT clone. Reads the ignored synthetic DEV
// credential file named in ASS_DEV_CREDENTIALS_FILE; no password, token or page
// content is written. Opens read-only screens only; submits nothing.
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const credentialsFile = process.env.ASS_DEV_CREDENTIALS_FILE;
if (!credentialsFile) throw new Error('Set ASS_DEV_CREDENTIALS_FILE to the ignored synthetic DEV credential file');
const lines = (await readFile(credentialsFile, 'utf8')).split(/\r?\n/);
const passwordFor = (name) => { const at = lines.indexOf(name); if (at < 0 || !lines[at + 1]) throw new Error(`Synthetic credential unavailable: ${name}`); return lines[at + 1]; };
const UI = process.env.ASS_FRONTEND_URL || 'http://localhost:3012/';
const API = process.env.ASS_API_URL || 'http://localhost:3011';
const PORT = Number(process.env.ASS_CDP_PORT || 9251);
const outDir = resolve(process.env.ASS_EVIDENCE_DIR || 'docs/migration/ui-stabilization');
const shotDir = resolve(process.env.ASS_SCREENSHOT_DIR || outDir);
const profileDir = resolve(process.env.ASS_EDGE_PROFILE || '../armada-single-system-be/database/private/ui-shell-edge-profile');
await mkdir(outDir, { recursive: true }); await mkdir(shotDir, { recursive: true });
const health = await (await fetch(API + '/health')).json();
if (!/^armada_ass_uat[a-z0-9]+_dev$/.test(health.database?.name ?? '')) throw new Error('Shell check must run against a UAT clone');

const WIDTHS = [1365, 1024, 960, 901, 900, 820, 768, 721, 720, 390];
const heightFor = (width) => width < 600 ? 844 : width <= 900 ? 1024 : 768;
const sessions = [
  { role: 'H-admin', account: 'dev.hcga' },
  { role: 'E', account: 'dev.employee' },
  { role: 'D', account: 'dev.director' },
  { role: 'SA', account: 'dev.superadmin' },
];
const SHOTS = new Set([1024, 820, 768]);

const edge = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', [`--remote-debugging-port=${PORT}`,
  `--user-data-dir=${profileDir}`, '--headless=new', '--window-size=1365,768', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
let target;
for (let i = 0; i < 60 && !target; i++) { await new Promise((r) => setTimeout(r, 300)); try { target = (await (await fetch(`http://localhost:${PORT}/json`)).json()).find((x) => x.type === 'page'); } catch { /* Edge still starting */ } }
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function evaluate(expression) { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.text); return r.result?.value; }
async function until(expression, timeout = 20000) { const end = Date.now() + timeout; while (Date.now() < end) { if (await evaluate(expression)) return true; await sleep(250); } return false; }
async function viewport(width, height) { await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 }); await sleep(450); }
async function shot(name) { const r = await send('Page.captureScreenshot', { format: 'png' }); await writeFile(join(shotDir, name), Buffer.from(r.data, 'base64')); }
async function clickAt(x, y) {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  await sleep(300);
}
// Scrolls the element into view (the bottom bar scrolls sideways) and clicks its centre.
async function click(selectorExpression) {
  const point = await evaluate(`(() => { const el=${selectorExpression}; if (!el) return null; el.scrollIntoView({ block:'nearest', inline:'nearest' });
    const b=el.getBoundingClientRect(); return { x:b.left+b.width/2, y:b.top+b.height/2 }; })()`);
  if (!point) return false;
  await clickAt(point.x, point.y); return true;
}
async function key(name) {
  const code = { Escape: 27, Enter: 13, Tab: 9 }[name];
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: name, code: name, windowsVirtualKeyCode: code, nativeVirtualKeyCode: code, ...(name === 'Enter' ? { text: '\r' } : {}) });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code: name, windowsVirtualKeyCode: code, nativeVirtualKeyCode: code });
  await sleep(300);
}
const logins = [];
async function throttle() { const recent = logins.filter((t) => t > Date.now() - 61000); if (recent.length >= 4) await sleep(recent[recent.length - 4] + 61500 - Date.now()); logins.push(Date.now()); }
async function signIn(account) {
  await send('Network.clearBrowserCookies'); await send('Storage.clearDataForOrigin', { origin: new URL(UI).origin, storageTypes: 'all' });
  await send('Page.navigate', { url: UI });
  if (!(await until('Boolean(document.querySelector(".standalone-v17-login form"))', 90000))) throw new Error('standalone login form not shown');
  await throttle();
  await evaluate(`(() => { const f=document.querySelector('.standalone-v17-login form'); const i=f.querySelectorAll('input'); const s=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;
    s.call(i[0],${q(account)}); i[0].dispatchEvent(new Event('input',{bubbles:true})); s.call(i[1],${q(passwordFor(account))}); i[1].dispatchEvent(new Event('input',{bubbles:true})); f.requestSubmit(); })()`);
  if (!(await until('Boolean(document.querySelector(".standalone-v17-app header.topbar nav button"))', 30000))) throw new Error(`login failed for ${account}`);
  await sleep(1500);
}

const GROUP_BUTTON = (index) => `document.querySelectorAll('header.topbar nav .nav-group > button')[${index}]`;
const BRAND = `document.querySelector('header.topbar .brand')`;
const PROFILE = `document.querySelector('header.topbar .profile-menu-trigger')`;
const panelOpen = `Boolean(document.querySelector('.nav-group-panel'))`;
const profileOpen = `Boolean(document.querySelector('.profile-dropdown'))`;
const inViewport = (expr) => `(() => { const el=${expr}; if (!el) return false; const r=el.getBoundingClientRect(); const s=getComputedStyle(el);
  return s.display!=='none' && s.visibility!=='hidden' && r.width>0 && r.height>0 && r.left>=-1 && r.top>=-1 && r.right<=innerWidth+1 && r.bottom<=innerHeight+1; })()`;

async function home() {
  if (await evaluate(`!document.querySelector('.context-backbar')`)) return;
  await click(`document.querySelector('.context-backbar button')`);
  await until(`!document.querySelector('.context-backbar')`, 8000);
}
// The outside click under test: the brand block is outside both menus and not a control.
async function clickOutside() { await click(BRAND); }
// Starts each sub-check with both menus closed, through their own toggle buttons,
// so a menu that failed to close cannot skew the next check.
async function resetMenus() {
  if (await evaluate(profileOpen)) await click(PROFILE);
  const open = await evaluate(`[...document.querySelectorAll('header.topbar nav .nav-group > button')].findIndex((b) => b.getAttribute('aria-expanded') === 'true')`);
  if (open >= 0) await click(GROUP_BUTTON(open));
}
const CHECKS = ['visible', 'no_misplaced_buttons', 'no_page_overflow', 'group_panels', 'escape_closes_group', 'profile_menu_visible',
  'profile_closed_by_outside_click', 'escape_closes_profile', 'one_menu_at_a_time_mouse', 'one_menu_at_a_time_keyboard', 'navigates_from_panel', 'content_clears_bottom_bar',
  'focus_ring_on_tab', 'no_ring_on_mouse_click', 'current_page_marked', 'current_group_marked', 'title_on_home', 'title_after_navigation'];
const APP_TITLE = 'ARMADA SINGLE SYSTEM';
const itemLabel = (text) => text.trim().replace(/\s*\d+\+?$/, '');
// Tabs from the brand block through the header; returns each focused control's ring.
async function tabThroughHeader() {
  await clickOutside();
  const seen = [];
  for (let i = 0; i < 14; i++) {
    await key('Tab');
    const focus = await evaluate(`(() => { const el=document.activeElement; if (!el || !el.closest('header.topbar, .nav-group-panel, .profile-dropdown')) return null;
      const s=getComputedStyle(el); return { label: (el.getAttribute('aria-label') || el.textContent).trim().slice(0, 40), style: s.outlineStyle, width: parseFloat(s.outlineWidth), color: s.outlineColor }; })()`);
    if (!focus) break;
    seen.push(focus);
  }
  return seen;
}

async function checkWidth(width) {
  await viewport(width, heightFor(width));
  await resetMenus(); await home();
  const layout = await evaluate(`(() => { const nav=document.querySelector('header.topbar nav'); const s=getComputedStyle(nav); const r=nav.getBoundingClientRect();
    const buttons=[...nav.querySelectorAll(':scope > button, :scope > .nav-group > button')];
    const brand=document.querySelector('header.topbar .brand').getBoundingClientRect(); const user=document.querySelector('header.topbar .user-area').getBoundingClientRect();
    const bar=s.position==='fixed';
    const misplaced=bar ? [] : buttons.filter((b) => { const x=b.getBoundingClientRect(); return x.left<brand.right-1 || x.right>user.left+1 || x.right>innerWidth+1; }).map((b) => b.textContent.trim());
    return { display:s.display, position:s.position, layout: s.display==='none' ? 'hidden' : bar ? 'bottom-bar' : 'top', visible: s.display!=='none' && r.width>0 && r.height>0 && r.top>=0 && r.bottom<=innerHeight+1,
      buttons:buttons.length, misplaced, scrollable: nav.scrollWidth>nav.clientWidth+1, doc_overflow: document.documentElement.scrollWidth-innerWidth,
      nav_font_px: Math.min(...buttons.map((b) => parseFloat(getComputedStyle(b).fontSize))) }; })()`);
  const result = { ...layout, groups: [] };
  if (!layout.visible) return { ...result, checks: { visible: false }, pass: false };
  // Home: tab title and the current-page marker on Beranda.
  result.title_on_home = await evaluate(`document.title`);
  result.current_on_home = await evaluate(`[...document.querySelectorAll('header.topbar nav [aria-current="page"]')].map((b) => b.textContent.trim())`);
  // Keyboard focus: Tab through the header; then a mouse click must not show the ring.
  result.tab_focus = await tabThroughHeader();
  await resetMenus(); await click(GROUP_BUTTON(0));
  result.ring_after_mouse_click = await evaluate(`document.activeElement === ${GROUP_BUTTON(0)} && document.activeElement.matches(':focus-visible')`);
  await resetMenus();
  const groupCount = await evaluate(`document.querySelectorAll('header.topbar nav .nav-group > button').length`);
  for (let index = 0; index < groupCount; index++) {
    await resetMenus();
    await click(GROUP_BUTTON(index));
    const label = await evaluate(`${GROUP_BUTTON(index)}.textContent.trim()`);
    const open = await evaluate(`(() => { const p=document.querySelector('.nav-group-panel'); return { expanded: ${GROUP_BUTTON(index)}.getAttribute('aria-expanded')==='true', items: p ? p.querySelectorAll('button').length : 0 }; })()`);
    const visible = await evaluate(inViewport(`document.querySelector('.nav-group-panel')`));
    if (index === 0 && SHOTS.has(width)) await shot(`${page.split(' ')[0]}-${width}-group-open.png`);
    await clickOutside();
    result.groups.push({ label, ...open, visible, closed_by_outside_click: !(await evaluate(panelOpen)) });
  }
  // Escape closes the open group and returns focus to its button.
  await resetMenus(); await click(GROUP_BUTTON(0)); await key('Escape');
  result.escape_closes_group = !(await evaluate(panelOpen)) && await evaluate(`document.activeElement === ${GROUP_BUTTON(0)}`);
  // Profile menu: outside click, Escape, and one menu at a time (mouse and keyboard).
  await resetMenus(); await click(PROFILE);
  result.profile_menu_visible = await evaluate(inViewport(`document.querySelector('.profile-dropdown')`));
  await clickOutside(); result.profile_closed_by_outside_click = !(await evaluate(profileOpen));
  await resetMenus(); await click(PROFILE); await key('Escape');
  result.escape_closes_profile = !(await evaluate(profileOpen)) && await evaluate(`document.activeElement === ${PROFILE}`);
  await resetMenus(); await click(PROFILE); await click(GROUP_BUTTON(0));
  const groupAfterProfile = { panel: await evaluate(panelOpen), profile: await evaluate(profileOpen) };
  await click(PROFILE);
  const profileAfterGroup = { panel: await evaluate(panelOpen), profile: await evaluate(profileOpen) };
  result.one_menu_at_a_time_mouse = groupAfterProfile.panel && !groupAfterProfile.profile && profileAfterGroup.profile && !profileAfterGroup.panel;
  await resetMenus();
  await evaluate(`${GROUP_BUTTON(0)}.focus()`); await key('Enter');
  await evaluate(`${PROFILE}.focus()`); await key('Enter');
  result.one_menu_at_a_time_keyboard = await evaluate(profileOpen) && !(await evaluate(panelOpen));
  await resetMenus();
  // Open a screen from the last group, then check the page end clears the bottom bar.
  await click(GROUP_BUTTON(groupCount - 1));
  const target = itemLabel(await evaluate(`document.querySelector('.nav-group-panel button:not(.active)')?.textContent ?? ''`));
  const opened = await click(`document.querySelector('.nav-group-panel button:not(.active)')`);
  result.navigates_from_panel = opened && await until(`Boolean(document.querySelector('.context-backbar'))`, 10000) && !(await evaluate(panelOpen));
  await sleep(800);
  // The opened screen names the tab and is marked current inside its reopened group.
  result.opened_screen = target;
  result.title_after_navigation = await evaluate(`document.title`);
  await click(GROUP_BUTTON(groupCount - 1));
  result.current_after_navigation = await evaluate(`({ items: [...document.querySelectorAll('.nav-group-panel [aria-current="page"]')].map((b) => b.textContent.trim()),
    group: ${GROUP_BUTTON(groupCount - 1)}.getAttribute('aria-current') })`);
  await resetMenus();
  if (layout.layout === 'bottom-bar') {
    await evaluate(`window.scrollTo(0, document.documentElement.scrollHeight)`); await sleep(300);
    result.content_clears_bottom_bar = await evaluate(`(() => { const c=document.querySelector('.app-shell .content'); const nav=document.querySelector('header.topbar nav');
      const end=c.getBoundingClientRect().bottom-parseFloat(getComputedStyle(c).paddingBottom); return end <= nav.getBoundingClientRect().top + 1; })()`);
    if (SHOTS.has(width)) await shot(`${page.split(' ')[0]}-${width}-screen-end.png`);
    await evaluate(`window.scrollTo(0, 0)`);
  }
  result.doc_overflow_on_screen = await evaluate(`document.documentElement.scrollWidth-innerWidth`);
  await resetMenus(); await home();
  const checks = { visible: result.visible, no_misplaced_buttons: result.misplaced.length === 0,
    no_page_overflow: result.doc_overflow <= 0 && result.doc_overflow_on_screen <= 0,
    group_panels: result.groups.every((g) => g.expanded && g.items > 0 && g.visible && g.closed_by_outside_click),
    escape_closes_group: result.escape_closes_group, profile_menu_visible: result.profile_menu_visible,
    profile_closed_by_outside_click: result.profile_closed_by_outside_click, escape_closes_profile: result.escape_closes_profile,
    one_menu_at_a_time_mouse: result.one_menu_at_a_time_mouse, one_menu_at_a_time_keyboard: result.one_menu_at_a_time_keyboard,
    navigates_from_panel: Boolean(result.navigates_from_panel), content_clears_bottom_bar: result.layout !== 'bottom-bar' || Boolean(result.content_clears_bottom_bar),
    focus_ring_on_tab: result.tab_focus.length >= 3 && result.tab_focus.every((f) => f.style === 'solid' && f.width >= 2),
    no_ring_on_mouse_click: result.ring_after_mouse_click === false,
    current_page_marked: result.current_on_home.length === 1 && result.current_on_home[0] === 'Beranda'
      && result.current_after_navigation.items.length === 1 && itemLabel(result.current_after_navigation.items[0]) === target,
    current_group_marked: result.current_after_navigation.group === 'true',
    title_on_home: result.title_on_home === `Beranda · ${APP_TITLE}`,
    title_after_navigation: result.title_after_navigation === `${target} · ${APP_TITLE}` };
  return { ...result, checks, pass: Object.values(checks).every(Boolean) };
}

const report = { generated_at: new Date().toISOString(), database: health.database.name, frontend: UI, widths: WIDTHS, roles: {} };
try {
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  await send('Network.setBlockedURLs', { urls: ['*://*.supabase.co/*', '*://*.supabase.in/*'] });
  for (const session of sessions) {
    page = `${session.role} login`;
    await viewport(1365, 768);
    await signIn(session.account);
    report.roles[session.role] = {};
    for (const width of WIDTHS) {
      page = `${session.role} ${width}`;
      try { report.roles[session.role][width] = await checkWidth(width); }
      catch (error) { report.roles[session.role][width] = { pass: false, error: String(error.message).slice(0, 160) }; }
    }
  }
  report.network = { supabase_requests: net.supabase.length, external_websockets: net.sockets.length, page_exceptions: net.exceptions, api_errors: net.apiErrors, not_found: net.notFound };
  const failures = Object.entries(report.roles).flatMap(([role, widths]) => Object.entries(widths).filter(([, r]) => !r.pass)
    .map(([width, r]) => `${role} ${width}: ${r.error ?? CHECKS.filter((name) => r.checks?.[name] === false).join(', ')}`));
  const runs = Object.values(report.roles).flatMap((widths) => Object.values(widths));
  report.summary = { role_width_runs: runs.length, passed: runs.filter((r) => r.pass).length, failures,
    failed_by_check: Object.fromEntries(CHECKS.map((name) => [name, runs.filter((r) => r.checks?.[name] === false).length]).filter(([, n]) => n > 0)),
    layout_by_width: Object.fromEntries(WIDTHS.map((w) => [w, report.roles['SA']?.[w]?.layout])),
    nav_font_px_by_width: Object.fromEntries(WIDTHS.map((w) => [w, report.roles['SA']?.[w]?.nav_font_px])) };
  await writeFile(join(outDir, 'report.json'), JSON.stringify(report, null, 1));
  console.log(JSON.stringify({ summary: report.summary, network: { ...report.network, page_exceptions: report.network.page_exceptions.length, api_errors: report.network.api_errors.length } }, null, 1));
} finally { socket.close(); edge.kill(); }
