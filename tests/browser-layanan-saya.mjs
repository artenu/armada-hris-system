// UI stabilization U5 check for Layanan Saya: layout (3 columns >=1280px,
// 2 columns 761-1279px, 1 column <=760px), readable buttons and Indonesian
// status labels, catalog switching (LEAVE, ATT_CORR, generic request), leave
// cancellation dialog (min 5 characters validation, discard confirmation),
// detail dialog close routes (Escape, backdrop, Tutup), and HCGA inbox decision
// dialog (discard confirmation, simulated error inside dialog). Submits nothing
// to the database: uses DevTools Fetch to guarantee a cancellable leave item and
// a decidable inbox item when all clone items are already settled.
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const credentialsFile = process.env.ASS_DEV_CREDENTIALS_FILE;
if (!credentialsFile) throw new Error('Set ASS_DEV_CREDENTIALS_FILE to the ignored synthetic DEV credential file');
const lines = (await readFile(credentialsFile, 'utf8')).split(/\r?\n/);
const passwordFor = (name) => { const at = lines.indexOf(name); if (at < 0 || !lines[at + 1]) throw new Error(`Synthetic credential unavailable: ${name}`); return lines[at + 1]; };
const UI = process.env.ASS_FRONTEND_URL || 'http://localhost:3012/';
const API = process.env.ASS_API_URL || 'http://localhost:3011';
const PORT = Number(process.env.ASS_CDP_PORT || 9293);
const outDir = resolve(process.env.ASS_EVIDENCE_DIR || 'docs/migration/ui-stabilization');
const shotDir = resolve(process.env.ASS_SCREENSHOT_DIR || outDir);
const profileDir = resolve(process.env.ASS_EDGE_PROFILE || '../armada-single-system-be/database/private/ui-layanan-edge-profile');
await mkdir(outDir, { recursive: true }); await mkdir(shotDir, { recursive: true });
const health = await (await fetch(API + '/health')).json();
if (!/^armada_ass_uat[a-z0-9]+_dev$/.test(health.database?.name ?? '')) throw new Error('Layanan Saya check must run against a UAT clone');

const WIDTHS = [1365, 820, 390];
const heightFor = (width) => width < 600 ? 844 : width <= 900 ? 1024 : 768;
const sessions = [
  { role: 'E', account: 'dev.employee', reviewer: false },
  { role: 'H-admin', account: 'dev.hcga', reviewer: true },
  { role: 'H-employee', account: 'dev.hcga', portal: 'Portal Karyawan', reviewer: false },
  { role: 'D', account: 'dev.director', reviewer: false },
];
const STATUS_LABELS = { submitted: 'Menunggu', in_review: 'Diproses', approved: 'Disetujui', rejected: 'Ditolak', cancelled: 'Dibatalkan' };

const SYNTHETIC_LEAVE = {
  id: '00000000-0000-4000-8000-000000000501',
  request_no: 'DEV-U5-LEAVE-001',
  type_code: 'LEAVE',
  title: 'DEV Cuti Tahunan U5',
  requester_name: 'DEV Employee One',
  current_approver: 'Atasan Langsung',
  details: 'Simulasi pengajuan cuti menunggu persetujuan',
  status: 'submitted',
  can_cancel: true,
  can_decide: false,
  takeover_required: false,
  payload: { start_date: '2026-10-20', end_date: '2026-10-21', days: 2 },
  timeline: [{ at: '2026-10-16T08:00:00Z', event: 'submitted', note: 'Pengajuan dibuat' }],
};

const SYNTHETIC_INBOX = {
  id: '00000000-0000-4000-8000-000000000502',
  request_no: 'DEV-U5-SRV-001',
  type_code: 'DEV_SERVICE',
  title: 'DEV Layanan Umum U5',
  requester_name: 'DEV Employee One',
  current_approver: 'HCGA',
  details: 'Simulasi layanan menunggu keputusan HCGA',
  status: 'submitted',
  can_cancel: false,
  can_decide: true,
  takeover_required: false,
  payload: {},
  timeline: [{ at: '2026-10-16T08:05:00Z', event: 'submitted', note: 'Menunggu HCGA' }],
};

const edge = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', [`--remote-debugging-port=${PORT}`,
  `--user-data-dir=${profileDir}`, '--headless=new', '--window-size=1365,768', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
let target;
for (let i = 0; i < 60 && !target; i++) { await new Promise((r) => setTimeout(r, 300)); try { target = (await (await fetch(`http://localhost:${PORT}/json`)).json()).find((x) => x.type === 'page'); } catch { /* Edge still starting */ } }
if (!target) throw new Error('No Edge page target');
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((ok, fail) => { socket.onopen = ok; socket.onerror = fail; });
let id = 0; const pending = new Map();
const net = { supabase: [], apiErrors: [], exceptions: [], mutationPosts: 0 };
let page = 'init'; let fetchMode = null;
const corsHeaders = () => [
  { name: 'content-type', value: 'application/json' },
  { name: 'access-control-allow-origin', value: new URL(UI).origin },
  { name: 'access-control-allow-credentials', value: 'true' },
  { name: 'access-control-allow-methods', value: 'GET, POST, PUT, PATCH, DELETE, OPTIONS' },
  { name: 'access-control-allow-headers', value: 'Content-Type, Authorization' },
];
socket.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result); }
  if (m.method === 'Network.requestWillBeSent' && /supabase\.(co|in)/i.test(m.params.request.url)) net.supabase.push(page);
  if (m.method === 'Network.requestWillBeSent' && m.params.request.method === 'POST' && /\/(approve|reject|cancel)$/.test(m.params.request.url) && fetchMode !== 'decision-error') net.mutationPosts++;
  if (m.method === 'Network.responseReceived') {
    const { url, status } = m.params.response; const path = new URL(url).pathname;
    if (url.startsWith(API) && status >= 400 && path !== '/api/auth/refresh' && fetchMode !== 'decision-error') net.apiErrors.push({ page, path: path.replace(/[0-9a-f-]{36}/g, ':id'), status });
  }
  if (m.method === 'Runtime.exceptionThrown') net.exceptions.push({ page, text: String(m.params.exceptionDetails?.exception?.description ?? m.params.exceptionDetails?.text).slice(0, 160) });
  if (m.method === 'Fetch.requestPaused') {
    const reqUrl = m.params.request.url;
    if (m.params.request.method === 'OPTIONS') {
      void send('Fetch.fulfillRequest', { requestId: m.params.requestId, responseCode: 204, responseHeaders: corsHeaders() });
    } else if (reqUrl.includes(SYNTHETIC_LEAVE.id)) {
      void send('Fetch.fulfillRequest', { requestId: m.params.requestId, responseCode: 200, responseHeaders: corsHeaders(),
        body: Buffer.from(JSON.stringify({ request: SYNTHETIC_LEAVE })).toString('base64') });
    } else if (reqUrl.includes(SYNTHETIC_INBOX.id) && !/\/(approve|reject)$/.test(reqUrl)) {
      void send('Fetch.fulfillRequest', { requestId: m.params.requestId, responseCode: 200, responseHeaders: corsHeaders(),
        body: Buffer.from(JSON.stringify({ request: SYNTHETIC_INBOX })).toString('base64') });
    } else if (fetchMode === 'seed-cancellable' && reqUrl.endsWith('/api/me/leave/requests')) {
      void send('Fetch.fulfillRequest', { requestId: m.params.requestId, responseCode: 200, responseHeaders: corsHeaders(),
        body: Buffer.from(JSON.stringify({ items: [SYNTHETIC_LEAVE] })).toString('base64') });
    } else if (fetchMode === 'seed-decidable' && reqUrl.endsWith('/api/requests')) {
      void send('Fetch.fulfillRequest', { requestId: m.params.requestId, responseCode: 200, responseHeaders: corsHeaders(),
        body: Buffer.from(JSON.stringify({ items: [SYNTHETIC_INBOX] })).toString('base64') });
    } else if (fetchMode === 'decision-error' && /\/(approve|reject)$/.test(reqUrl)) {
      void send('Fetch.fulfillRequest', { requestId: m.params.requestId, responseCode: 409, responseHeaders: corsHeaders(),
        body: Buffer.from(JSON.stringify({ error: 'CONFLICT', message: 'Simulasi gagal' })).toString('base64') });
    } else {
      void send('Fetch.continueRequest', { requestId: m.params.requestId });
    }
  }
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
  await sleep(350);
}
async function click(selectorExpression) {
  const exists = await evaluate(`(() => { const el=${selectorExpression}; if (!el) return false; el.scrollIntoView({ block:'center', inline:'nearest' }); return true; })()`);
  if (!exists) return false;
  await sleep(250);
  const point = await evaluate(`(() => { const el=${selectorExpression}; if (!el) return null; const b=el.getBoundingClientRect(); return { x:b.left+b.width/2, y:b.top+b.height/2 }; })()`);
  if (!point) return false;
  await clickAt(point.x, point.y); return true;
}
async function key(name) {
  const code = { Escape: 27, Enter: 13, Tab: 9 }[name];
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: name, code: name, windowsVirtualKeyCode: code, nativeVirtualKeyCode: code });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code: name, windowsVirtualKeyCode: code, nativeVirtualKeyCode: code });
  await sleep(350);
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
const PROFILE = `document.querySelector('header.topbar .profile-menu-trigger')`;
async function closeMenus() {
  if (await evaluate(`Boolean(document.querySelector('.profile-dropdown'))`)) await click(PROFILE);
  const open = await evaluate(`[...document.querySelectorAll('header.topbar nav .nav-group > button')].findIndex((b) => b.getAttribute('aria-expanded') === 'true')`);
  if (open >= 0) await click(GROUP_BUTTON(open));
}
async function openLayananSaya() {
  await closeMenus();
  if (!(await evaluate(`Boolean(document.querySelector('.layanan-saya-page'))`))) {
    const groups = await evaluate(`document.querySelectorAll('header.topbar nav .nav-group > button').length`);
    for (let i = 0; i < groups; i++) {
      await closeMenus(); await click(GROUP_BUTTON(i));
      if (await click(`[...document.querySelectorAll('.nav-group-panel button')].find((b) => b.textContent.trim().startsWith('Layanan Saya'))`)) break;
    }
  }
  await until(`document.querySelector('.layanan-saya-page') && !document.body.innerText.includes('Memuat')`, 15000);
  await evaluate(`window.scrollTo(0, 0)`);
  await sleep(600);
}

const LAYOUT = `(() => {
  const all = (s) => [...document.querySelectorAll(s)];
  const layoutEl = document.querySelector('.layanan-saya-layout');
  const cols = layoutEl ? getComputedStyle(layoutEl).gridTemplateColumns.trim().split(/\\s+(?![^(]*\\))/).length : 0;
  const reloadButtons = all('.layanan-saya-page button').filter((b) => b.textContent.trim() === 'Muat / Coba lagi');
  const actionButtons = all('.layanan-saya-page .ass-ui-page-actions button, .layanan-saya-page .layanan-saya-actions button, .layanan-saya-page .standalone-operation-form button');
  const statuses = all('.layanan-saya-card-status').map((s) => ({ raw: s.dataset.status, label: s.textContent.trim() }));
  const catalogCodes = all('.layanan-saya-page .service-card small');
  const textEls = all('.layanan-saya-page .service-card b, .layanan-saya-page .service-card small, .layanan-saya-page .layanan-saya-card-body strong, .layanan-saya-page .layanan-saya-card-meta, .layanan-saya-page .layanan-saya-card-body > p, .layanan-saya-page .ass-ui-status-pill');
  return {
    h1: all('main h1').map((h) => h.textContent.trim()),
    columns: cols,
    reload_button_count: reloadButtons.length,
    cards: all('.layanan-saya-page .layanan-saya-card').length,
    cancellable_cards: all('.layanan-saya-page .layanan-saya-actions button').filter((b) => b.textContent.trim() === 'Batalkan').length,
    decidable_cards: all('.layanan-saya-page .layanan-saya-actions button').filter((b) => b.textContent.trim() === 'Setujui').length,
    statuses,
    small_buttons: actionButtons.filter((b) => parseFloat(getComputedStyle(b).fontSize) < 12 || b.getBoundingClientRect().height < 39.5).map((b) => b.textContent.trim()),
    clipped_buttons: actionButtons.filter((b) => b.scrollWidth > b.clientWidth + 1 || b.getBoundingClientRect().right > innerWidth + 1).map((b) => b.textContent.trim()),
    min_catalog_code_px: catalogCodes.length ? Math.min(...catalogCodes.map((e) => parseFloat(getComputedStyle(e).fontSize))) : 12,
    min_text_px: textEls.length ? Math.min(...textEls.map((e) => parseFloat(getComputedStyle(e).fontSize))) : 12,
    overflow: document.documentElement.scrollWidth - innerWidth,
  };
})()`;

const DIALOG = `(() => {
  const d = [...document.querySelectorAll('[role=dialog]')].at(-1); if (!d) return null;
  const r = d.getBoundingClientRect(); const top = (x, y) => document.elementFromPoint(x, y);
  const covers = [[r.left + 6, r.top + 6], [r.right - 6, r.bottom - 6], [r.left + r.width / 2, r.top + r.height / 2]].every(([x, y]) => d.contains(top(x, y)));
  const chat = document.querySelector('.employee-chat'); const c = chat?.getBoundingClientRect();
  const chatTop = c ? top(c.left + c.width / 2, c.top + c.height / 2) : null;
  const header = document.querySelector('header.topbar'); const h = header.getBoundingClientRect();
  const headerTop = top(h.left + 30, h.top + h.height / 2);
  return {
    title: d.querySelector('h2')?.textContent.trim(),
    aria_modal: d.getAttribute('aria-modal'),
    fits: r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1,
    fully_on_top: covers,
    chat_present: Boolean(chat),
    chat_covered: chat ? !chat.contains(chatTop) : null,
    header_covered: !header.contains(headerTop),
    small_buttons: [...d.querySelectorAll('button')].filter((b) => b.getAttribute('aria-label') !== 'Tutup' && parseFloat(getComputedStyle(b).fontSize) < 12).map((b) => b.textContent.trim()),
  };
})()`;

const backdropPoint = async () => evaluate(`(() => { const d = [...document.querySelectorAll('[role=dialog]')].at(-1).getBoundingClientRect(); return { x: 6, y: Math.min(innerHeight - 6, d.bottom + 20) }; })()`);

async function checkCatalogVariants(prefix, width) {
  const out = {};
  await click(`[...document.querySelectorAll('.layanan-saya-page .service-card')].find((b) => b.textContent.includes('ATT_CORR'))`);
  await until(`document.querySelector('.layanan-saya-page .standalone-attendance-workflow') && !document.body.innerText.includes('Memuat')`, 12000);
  await sleep(600);
  out.att_corr = await evaluate(`(() => {
    const g = document.querySelector('.layanan-saya-page .standalone-correction-grid');
    const cols = g ? getComputedStyle(g).gridTemplateColumns.trim().split(/\\s+(?![^(]*\\))/).length : 0;
    return { rendered: Boolean(g), grid_cols: cols, overflow: document.documentElement.scrollWidth - innerWidth };
  })()`);
  if (width === 1365) await shot(`${prefix}-att-corr.png`);

  const hasGeneric = await click(`[...document.querySelectorAll('.layanan-saya-page .service-card')].find((b) => !b.textContent.includes('LEAVE') && !b.textContent.includes('ATT_CORR'))`);
  if (hasGeneric) {
    await until(`Boolean(document.querySelector('.layanan-saya-page form input[name=title]'))`, 5000);
    out.generic = await evaluate(`({ rendered: Boolean(document.querySelector('.layanan-saya-page form input[name=title]')), overflow: document.documentElement.scrollWidth - innerWidth })`);
    if (width === 1365) await shot(`${prefix}-generic.png`);
  }

  await click(`[...document.querySelectorAll('.layanan-saya-page .service-card')].find((b) => b.textContent.includes('LEAVE'))`);
  await until(`document.querySelector('.layanan-saya-page .standalone-leave') && !document.body.innerText.includes('Memuat')`, 12000);
  await sleep(600);
  return out;
}

async function checkDetailModal(prefix) {
  const detailOpen = `Boolean([...document.querySelectorAll('[role=dialog]')].find((d) => d.querySelector('h2')?.textContent.trim().startsWith('Detail')))`;
  const openDetail = async () => {
    await click(`[...document.querySelectorAll('.layanan-saya-actions button')].find((b) => b.textContent.includes('Detail'))`);
    return until(detailOpen, 8000);
  };
  const opened = await openDetail();
  const dialog = opened ? await evaluate(DIALOG) : null;
  if (opened && prefix.endsWith('1365')) await shot(`${prefix}-detail-dialog.png`);
  const escape = opened && (await key('Escape'), await until(`!(${detailOpen})`, 3000));
  const backdrop = await openDetail() && (await (async () => { const p = await backdropPoint(); await clickAt(p.x, p.y); })(), await until(`!(${detailOpen})`, 3000));
  const tutup = await openDetail() && (await click(`document.querySelector('[role=dialog] [aria-label="Tutup detail"]')`), await until(`!(${detailOpen})`, 3000));
  return { opened, dialog, escape, backdrop, tutup };
}

async function domClick(selectorExpression) {
  const ok = await evaluate(`(() => { const el=${selectorExpression}; if (!el) return false; el.scrollIntoView({ block:'center', inline:'nearest' }); el.click(); return true; })()`);
  if (ok) await sleep(350);
  return Boolean(ok);
}

async function checkCancelDialog(prefix) {
  const cancelOpen = `Boolean([...document.querySelectorAll('[role=dialog]')].find((d) => d.querySelector('textarea[name=reason]')))`;
  const confirmOpen = `Boolean([...document.querySelectorAll('[role=alertdialog]')].find((d) => d.textContent.includes('Buang alasan pembatalan?')))`;
  const reasonValue = `[...document.querySelectorAll('[role=dialog] textarea[name=reason]')].at(-1)?.value ?? null`;
  const typeReason = (text) => evaluate(`(() => { const t = [...document.querySelectorAll('[role=dialog] textarea[name=reason]')].at(-1); if (!t) return; t.focus(); const s = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; s.call(t, ${q(text)}); t.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  const cancelBtn = `[...document.querySelectorAll('.layanan-saya-actions button')].find((b) => b.textContent.trim() === 'Batalkan')`;

  if (!(await evaluate(`Boolean(${cancelBtn})`))) {
    fetchMode = 'seed-cancellable';
    await domClick(`[...document.querySelectorAll('.layanan-saya-page .service-card')].find((b) => b.textContent.includes('ATT_CORR'))`);
    await sleep(400);
    await domClick(`[...document.querySelectorAll('.layanan-saya-page .service-card')].find((b) => b.textContent.includes('LEAVE'))`);
    await until(`Boolean(${cancelBtn})`, 8000);
    fetchMode = null;
  }

  const result = {};
  await domClick(cancelBtn);
  result.opens = await until(cancelOpen, 5000);
  if (!result.opens) return result;
  result.dialog = await evaluate(DIALOG);
  result.focus_in_reason = await evaluate(`document.activeElement?.name === 'reason'`);
  if (prefix.endsWith('1365')) await shot(`${prefix}-cancel-dialog.png`);

  await typeReason('abc');
  await domClick(`[...document.querySelectorAll('[role=dialog] button')].find((b) => b.textContent.trim() === 'Konfirmasi pembatalan')`);
  result.short_reason_blocked = await until(`Boolean([...document.querySelectorAll('[role=dialog] [role=alert]')].at(-1)?.textContent.includes('minimal 5 karakter'))`, 3000)
    && await evaluate(cancelOpen);

  await typeReason('Alasan pembatalan uji U5');
  await key('Escape');
  const askedEscape = await until(confirmOpen, 3000);
  await domClick(`[...document.querySelectorAll('[role=alertdialog] button')].find((b) => b.textContent.trim() === 'Lanjutkan mengisi')`);
  result.escape_asks = askedEscape && !(await evaluate(confirmOpen)) && await evaluate(cancelOpen) && await evaluate(reasonValue) === 'Alasan pembatalan uji U5';

  await domClick(`[...document.querySelectorAll('[role=dialog] button')].find((b) => b.textContent.trim() === 'Kembali')`);
  await until(confirmOpen, 3000);
  await domClick(`[...document.querySelectorAll('[role=alertdialog] button')].find((b) => b.textContent.trim() === 'Buang')`);
  result.discard_closes = await until(`!(${cancelOpen})`, 3000);
  await domClick(`[...document.querySelectorAll('.layanan-saya-page .service-card')].find((b) => b.textContent.includes('ATT_CORR'))`);
  await sleep(300);
  await domClick(`[...document.querySelectorAll('.layanan-saya-page .service-card')].find((b) => b.textContent.includes('LEAVE'))`);
  await until(`document.querySelector('.layanan-saya-page .standalone-leave') && !document.body.innerText.includes('Memuat')`, 8000);
  return result;
}

async function checkDecisionDialog(prefix) {
  const decisionOpen = `Boolean([...document.querySelectorAll('[role=dialog]')].find((d) => d.querySelector('textarea[name=note]')))`;
  const confirmOpen = `Boolean([...document.querySelectorAll('[role=alertdialog]')].find((d) => d.textContent.includes('Buang catatan keputusan?')))`;
  const noteValue = `[...document.querySelectorAll('[role=dialog] textarea[name=note]')].at(-1)?.value ?? null`;
  const typeNote = (text) => evaluate(`(() => { const t = [...document.querySelectorAll('[role=dialog] textarea[name=note]')].at(-1); if (!t) return; t.focus(); const s = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; s.call(t, ${q(text)}); t.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  const setujuiBtn = `[...document.querySelectorAll('.layanan-saya-actions button')].find((b) => b.textContent.trim() === 'Setujui')`;

  if (!(await evaluate(`Boolean(${setujuiBtn})`))) {
    fetchMode = 'seed-decidable';
    await domClick(`document.querySelector('.layanan-saya-page .ass-ui-page-actions button')`);
    await until(`Boolean(${setujuiBtn})`, 8000);
    fetchMode = null;
  }

  const result = {};
  await domClick(setujuiBtn);
  result.opens = await until(decisionOpen, 5000);
  if (!result.opens) return result;
  result.dialog = await evaluate(DIALOG);
  await typeNote('Catatan uji Layanan Saya');
  await key('Escape');
  const asked = await until(confirmOpen, 3000);
  await domClick(`[...document.querySelectorAll('[role=alertdialog] button')].find((b) => b.textContent.trim() === 'Lanjutkan mengisi')`);
  result.escape_asks = asked && !(await evaluate(confirmOpen)) && await evaluate(decisionOpen) && await evaluate(noteValue) === 'Catatan uji Layanan Saya';

  fetchMode = 'decision-error';
  await domClick(`[...document.querySelectorAll('[role=dialog] button')].find((b) => b.textContent.trim().startsWith('Konfirmasi'))`);
  result.error_in_dialog = await until(`Boolean([...document.querySelectorAll('[role=dialog]')].at(-1)?.querySelector('[role=alert]')?.textContent.trim())`, 8000)
    && await evaluate(decisionOpen);
  if (prefix.endsWith('1365')) await shot(`${prefix}-decision-error.png`);
  fetchMode = null;

  await domClick(`[...document.querySelectorAll('[role=dialog] button')].find((b) => b.textContent.trim() === 'Batal')`);
  await until(confirmOpen, 3000);
  await domClick(`[...document.querySelectorAll('[role=alertdialog] button')].find((b) => b.textContent.trim() === 'Buang')`);
  result.discard_closes = await until(`!(${decisionOpen})`, 3000);
  await domClick(`document.querySelector('.layanan-saya-page .ass-ui-page-actions button')`);
  await until(`!document.body.innerText.includes('Memuat')`, 8000);
  return result;
}

const report = { generated_at: new Date().toISOString(), database: health.database.name, widths: WIDTHS, sessions: {} };
try {
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  await send('Fetch.enable', { patterns: [{ urlPattern: `${API}/*`, requestStage: 'Request' }] });
  await send('Network.setBlockedURLs', { urls: ['*://*.supabase.co/*', '*://*.supabase.in/*'] });
  for (const session of sessions) {
    page = `${session.role} login`; await viewport(1365, 768); await signIn(session.account);
    if (session.portal) { await click(PROFILE); await sleep(400); await click(`[...document.querySelectorAll('.profile-dropdown button')].find((b) => b.textContent.includes(${q(session.portal)}))`); await sleep(2000); }
    report.sessions[session.role] = {};
    for (const width of WIDTHS) {
      page = `${session.role} ${width}`;
      await viewport(width, heightFor(width)); await openLayananSaya();
      const layout = await evaluate(LAYOUT);
      await shot(`${session.role}-${width}.png`);
      const variants = await checkCatalogVariants(`${session.role}-${width}`, width);
      const detail = layout.cards > 0 ? await checkDetailModal(`${session.role}-${width}`) : null;
      const cancel = session.role === 'E' ? await checkCancelDialog(`${session.role}-${width}`) : null;
      const decision = session.reviewer ? await checkDecisionDialog(`${session.role}-${width}`) : null;
      const expectedCols = width >= 1280 ? 3 : width >= 761 ? 2 : 1;
      const checks = {
        one_page_title: layout.h1.length === 1 && layout.h1[0] === 'Layanan Saya',
        single_reload_button: layout.reload_button_count === 1,
        responsive_columns: layout.columns === expectedCols,
        readable_buttons: layout.small_buttons.length === 0 && layout.clipped_buttons.length === 0,
        readable_text: layout.min_text_px >= 12 && layout.min_catalog_code_px >= 12,
        status_labels: layout.statuses.every((s) => s.label === (STATUS_LABELS[s.raw] ?? s.raw)),
        no_overflow: layout.overflow <= 0 && variants.att_corr.overflow <= 0 && (!variants.generic || variants.generic.overflow <= 0),
        att_corr_compact: variants.att_corr.rendered && variants.att_corr.grid_cols === (width <= 760 ? 1 : 2),
        ...(detail ? {
          detail_dialog_works: detail.opened && detail.dialog?.aria_modal === 'true' && detail.dialog?.fits && detail.dialog?.fully_on_top && detail.escape && detail.backdrop && detail.tutup,
        } : {}),
        ...(cancel ? {
          cancel_dialog_works: cancel.opens && cancel.focus_in_reason && cancel.short_reason_blocked && cancel.escape_asks && cancel.discard_closes,
        } : {}),
        ...(decision ? {
          decision_dialog_works: decision.opens && decision.escape_asks && decision.error_in_dialog && decision.discard_closes,
        } : {}),
      };
      report.sessions[session.role][width] = { layout, variants, detail, cancel, decision, checks, pass: Object.values(checks).every(Boolean) };
      await closeMenus();
    }
  }
  report.network = { supabase_requests: net.supabase.length, page_exceptions: net.exceptions, api_errors: net.apiErrors, mutation_posts_sent: net.mutationPosts };
  const runs = Object.entries(report.sessions).flatMap(([role, widths]) => Object.entries(widths).map(([width, r]) => ({ role, width, r })));
  report.summary = {
    runs: runs.length,
    passed: runs.filter((x) => x.r.pass).length,
    failures: runs.filter((x) => !x.r.pass).map((x) => `${x.role} ${x.width}: ${Object.entries(x.r.checks).filter(([, v]) => !v).map(([k]) => k).join(', ')}`),
  };
  await writeFile(join(outDir, 'report.json'), JSON.stringify(report, null, 1));
  console.log(JSON.stringify({ summary: report.summary, network: { ...report.network, page_exceptions: net.exceptions.length, api_errors: net.apiErrors.length } }, null, 1));
} finally { socket.close(); edge.kill(); }
