// UI stabilization zero-difference check: snapshots the computed style of every
// element (all standard properties, ::before/::after, position and size) on the
// shell states of 4 roles at 7 widths, then compares a later run element by
// element. Custom properties are excluded, so adding CSS variables is allowed;
// every resolved value must stay identical. Local only, against a disposable UAT
// clone. Reads the ignored synthetic DEV credential file named in
// ASS_DEV_CREDENTIALS_FILE; writes hashes and element paths only, no page text.
//   ASS_SNAPSHOT_OUT      file to write this run's hashes (keep it outside Git)
//   ASS_SNAPSHOT_COMPARE  earlier hashes file; the run then reports differences
//   ASS_SNAPSHOT_DETAIL   with COMPARE: also dump the differing properties
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

const credentialsFile = process.env.ASS_DEV_CREDENTIALS_FILE;
if (!credentialsFile) throw new Error('Set ASS_DEV_CREDENTIALS_FILE to the ignored synthetic DEV credential file');
const snapshotOut = process.env.ASS_SNAPSHOT_OUT;
if (!snapshotOut) throw new Error('Set ASS_SNAPSHOT_OUT to a file outside Git');
const compareWith = process.env.ASS_SNAPSHOT_COMPARE;
const lines = (await readFile(credentialsFile, 'utf8')).split(/\r?\n/);
const passwordFor = (name) => { const at = lines.indexOf(name); if (at < 0 || !lines[at + 1]) throw new Error(`Synthetic credential unavailable: ${name}`); return lines[at + 1]; };
const UI = process.env.ASS_FRONTEND_URL || 'http://localhost:3012/';
const API = process.env.ASS_API_URL || 'http://localhost:3011';
const PORT = Number(process.env.ASS_CDP_PORT || 9271);
const outDir = resolve(process.env.ASS_EVIDENCE_DIR || 'docs/migration/ui-stabilization');
const profileDir = resolve(process.env.ASS_EDGE_PROFILE || '../armada-single-system-be/database/private/ui-snapshot-edge-profile');
await mkdir(outDir, { recursive: true }); await mkdir(dirname(resolve(snapshotOut)), { recursive: true });
const health = await (await fetch(API + '/health')).json();
if (!/^armada_ass_uat[a-z0-9]+_dev$/.test(health.database?.name ?? '')) throw new Error('Snapshot check must run against a UAT clone');

// Both sides of every header breakpoint: 1250, 900/901 (bottom bar), 720/721, 600.
// ASS_SNAPSHOT_ROLES / ASS_SNAPSHOT_WIDTHS (comma lists) narrow a quick run.
const onlyWidths = process.env.ASS_SNAPSHOT_WIDTHS?.split(',').map(Number);
const onlyRoles = process.env.ASS_SNAPSHOT_ROLES?.split(',');
const WIDTHS = [1365, 1024, 900, 820, 721, 720, 390].filter((width) => !onlyWidths || onlyWidths.includes(width));
const heightFor = (width) => width < 600 ? 844 : width <= 900 ? 1024 : 768;
const sessions = [
  { role: 'H-admin', account: 'dev.hcga' },
  { role: 'E', account: 'dev.employee' },
  { role: 'D', account: 'dev.director' },
  { role: 'SA', account: 'dev.superadmin' },
].filter((session) => !onlyRoles || onlyRoles.includes(session.role));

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
const profileOpen = `Boolean(document.querySelector('.profile-dropdown'))`;
async function home() {
  if (await evaluate(`!document.querySelector('.context-backbar')`)) return;
  await click(`document.querySelector('.context-backbar button')`);
  await until(`!document.querySelector('.context-backbar')`, 8000);
}
async function clickOutside() { await click(BRAND); }
async function resetMenus() {
  if (await evaluate(profileOpen)) await click(PROFILE);
  const open = await evaluate(`[...document.querySelectorAll('header.topbar nav .nav-group > button')].findIndex((b) => b.getAttribute('aria-expanded') === 'true')`);
  if (open >= 0) await click(GROUP_BUTTON(open));
}

// Runs in the page: one hash per element over every standard computed property,
// the ::before/::after styles that render, and the box geometry. Direct children
// of <body> are keyed by tag and first class, because portaled panels and other
// body-level layers can appear at a different index from one run to the next.
const SNAPSHOT = `(() => {
  const hash = (s) => { let h1 = 0xdeadbeef, h2 = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36); };
  const style = (el, pseudo) => { const s = getComputedStyle(el, pseudo); let out = ''; for (let i = 0; i < s.length; i++) { const n = s[i]; if (!n.startsWith('--')) out += n + ':' + s.getPropertyValue(n) + ';'; } return out; };
  const path = (el) => { const parts = []; while (el && el.parentElement) { const name = el.tagName.toLowerCase(); const cls = typeof el.className === 'string' ? el.className.trim().split(/\\s+/)[0] : ''; const same = [...el.parentElement.children].filter((c) => c.tagName === el.tagName && (el.parentElement !== document.body || (typeof c.className === 'string' ? c.className.trim().split(/\\s+/)[0] : '') === cls)); parts.unshift(el.parentElement === document.body ? name + '.' + cls + ':' + same.indexOf(el) : name + ':' + [...el.parentElement.children].indexOf(el)); el = el.parentElement; } return parts.join('>'); };
  const out = {};
  for (const el of document.querySelectorAll('body, body *')) {
    if (['SCRIPT', 'STYLE', 'LINK', 'META', 'NOSCRIPT', 'TEMPLATE'].includes(el.tagName)) continue;
    const r = el.getBoundingClientRect();
    let text = style(el) + '|rect:' + [r.x, r.y, r.width, r.height].map((v) => v.toFixed(2)).join(',');
    for (const pseudo of ['::before', '::after']) { const p = getComputedStyle(el, pseudo); if (p.content && p.content !== 'none' && p.content !== 'normal') text += '|' + pseudo + style(el, pseudo); }
    out[path(el)] = hash(text);
  }
  return out;
})()`;
// Detail mode: the computed properties of given element paths (names and values only).
const DETAIL = (paths) => `(() => { const want = ${JSON.stringify(paths)}; const result = {};
  const path = (el) => { const parts = []; while (el && el.parentElement) { const name = el.tagName.toLowerCase(); const cls = typeof el.className === 'string' ? el.className.trim().split(/\\s+/)[0] : ''; const same = [...el.parentElement.children].filter((c) => c.tagName === el.tagName && (el.parentElement !== document.body || (typeof c.className === 'string' ? c.className.trim().split(/\\s+/)[0] : '') === cls)); parts.unshift(el.parentElement === document.body ? name + '.' + cls + ':' + same.indexOf(el) : name + ':' + [...el.parentElement.children].indexOf(el)); el = el.parentElement; } return parts.join('>'); };
  for (const el of document.querySelectorAll('body, body *')) { const p = path(el); if (!want.includes(p)) continue; const s = getComputedStyle(el); const props = {};
    for (let i = 0; i < s.length; i++) { const n = s[i]; if (!n.startsWith('--')) props[n] = s.getPropertyValue(n); }
    const r = el.getBoundingClientRect(); props.__rect = [r.x, r.y, r.width, r.height].map((v) => v.toFixed(2)).join(',');
    result[p] = { el: el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\\s+/).join('.') : ''), props }; }
  return result; })()`;

const previous = compareWith ? JSON.parse(await readFile(compareWith, 'utf8')) : null;
const details = {};
async function capture(snapshots, key) {
  await sleep(700);
  snapshots[key] = await evaluate(SNAPSHOT);
  if (previous && process.env.ASS_SNAPSHOT_DETAIL && previous.snapshots[key]) {
    const differing = Object.keys(snapshots[key]).filter((p) => previous.snapshots[key][p] !== undefined && previous.snapshots[key][p] !== snapshots[key][p]).slice(0, 12);
    if (differing.length) details[key] = await evaluate(DETAIL(differing));
  }
}
async function settle() { await until(`!document.body.innerText.includes('Memuat')`, 10000); await sleep(900); }

const snapshots = {};
try {
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  await send('Network.setBlockedURLs', { urls: ['*://*.supabase.co/*', '*://*.supabase.in/*'] });
  for (const session of sessions) {
    page = `${session.role} login`;
    await viewport(1365, 768);
    await signIn(session.account);
    for (const width of WIDTHS) {
      page = `${session.role} ${width}`;
      const key = (state) => `${session.role}|${width}|${state}`;
      await viewport(width, heightFor(width));
      await resetMenus(); await home(); await settle();
      await evaluate(`window.scrollTo(0, 0)`); await clickOutside();
      await capture(snapshots, key('home'));
      await click(GROUP_BUTTON(0)); await capture(snapshots, key('group-open'));
      await resetMenus(); await click(PROFILE); await capture(snapshots, key('profile-open'));
      await resetMenus(); await clickOutside(); await key('Tab'); await capture(snapshots, key('keyboard-focus'));
      await resetMenus(); await click(GROUP_BUTTON(0));
      await click(`document.querySelector('.nav-group-panel button')`); await settle(); await clickOutside();
      await capture(snapshots, key('first-screen'));
      await home(); await settle();
      const last = await evaluate(`document.querySelectorAll('header.topbar nav .nav-group > button').length - 1`);
      await click(GROUP_BUTTON(last));
      await click(`document.querySelector('.nav-group-panel button:not(.active)')`); await settle(); await clickOutside();
      await capture(snapshots, key('last-group-screen'));
      await home();
    }
  }
  await writeFile(resolve(snapshotOut), JSON.stringify({ generated_at: new Date().toISOString(), database: health.database.name, frontend: UI, snapshots }));
  const network = { supabase_requests: net.supabase.length, external_websockets: net.sockets.length, page_exceptions: net.exceptions.length, api_errors: net.apiErrors.length, not_found: net.notFound.length };
  const states = Object.keys(snapshots); const elements = states.reduce((n, k) => n + Object.keys(snapshots[k]).length, 0);
  let summary = { states: states.length, elements, network };
  if (previous) {
    const diff = {};
    for (const k of new Set([...states, ...Object.keys(previous.snapshots)])) {
      const a = previous.snapshots[k] ?? {}; const b = snapshots[k] ?? {};
      const changed = Object.keys(b).filter((p) => a[p] !== undefined && a[p] !== b[p]);
      const added = Object.keys(b).filter((p) => a[p] === undefined); const removed = Object.keys(a).filter((p) => b[p] === undefined);
      if (!previous.snapshots[k] || !snapshots[k] || changed.length || added.length || removed.length) diff[k] = { changed: changed.length, added: added.length, removed: removed.length, missing_state: !previous.snapshots[k] || !snapshots[k] };
    }
    summary = { ...summary, compared_with: compareWith.split(/[\\/]/).pop(), states_with_differences: Object.keys(diff).length,
      elements_with_differences: Object.values(diff).reduce((n, d) => n + d.changed + d.added + d.removed, 0), diff };
    if (Object.keys(details).length) await writeFile(resolve(snapshotOut).replace(/\.json$/, '-detail.json'), JSON.stringify(details, null, 1));
  }
  await writeFile(join(outDir, 'report.json'), JSON.stringify(summary, null, 1));
  console.log(JSON.stringify({ ...summary, diff: summary.diff ? Object.fromEntries(Object.entries(summary.diff).slice(0, 20)) : undefined }, null, 1));
} finally { socket.close(); edge.kill(); }
