// UI stabilization U5 check for Persetujuan: layout, readable buttons and status
// labels, and dialog behaviour (focus, stacking above chat and navigation,
// discard confirmation for a typed note, errors inside the dialog, detail close
// routes) for HCGA (both portals), Director and Super Admin at 1365, 820 and
// 390 px. Submits nothing: the error case answers the decision request inside
// the browser (DevTools Fetch), so no data changes. Local only, against a
// disposable UAT clone with pending items. Reads the ignored synthetic DEV
// credential file named in ASS_DEV_CREDENTIALS_FILE; writes no secrets.
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const credentialsFile = process.env.ASS_DEV_CREDENTIALS_FILE;
if (!credentialsFile) throw new Error('Set ASS_DEV_CREDENTIALS_FILE to the ignored synthetic DEV credential file');
const lines = (await readFile(credentialsFile, 'utf8')).split(/\r?\n/);
const passwordFor = (name) => { const at = lines.indexOf(name); if (at < 0 || !lines[at + 1]) throw new Error(`Synthetic credential unavailable: ${name}`); return lines[at + 1]; };
const UI = process.env.ASS_FRONTEND_URL || 'http://localhost:3012/';
const API = process.env.ASS_API_URL || 'http://localhost:3011';
const PORT = Number(process.env.ASS_CDP_PORT || 9291);
const outDir = resolve(process.env.ASS_EVIDENCE_DIR || 'docs/migration/ui-stabilization');
const shotDir = resolve(process.env.ASS_SCREENSHOT_DIR || outDir);
const profileDir = resolve(process.env.ASS_EDGE_PROFILE || '../armada-single-system-be/database/private/ui-persetujuan-edge-profile');
await mkdir(outDir, { recursive: true }); await mkdir(shotDir, { recursive: true });
const health = await (await fetch(API + '/health')).json();
if (!/^armada_ass_uat[a-z0-9]+_dev$/.test(health.database?.name ?? '')) throw new Error('Persetujuan check must run against a UAT clone');

const WIDTHS = [1365, 820, 390];
const heightFor = (width) => width < 600 ? 844 : width <= 900 ? 1024 : 768;
const sessions = [
  { role: 'H-admin', account: 'dev.hcga', decides: true },
  { role: 'H-employee', account: 'dev.hcga', portal: 'Portal Karyawan', decides: true },
  { role: 'D', account: 'dev.director' },
  { role: 'SA', account: 'dev.superadmin' },
];
const STATUS_LABELS = { submitted: 'Menunggu', in_review: 'Diproses', approved: 'Disetujui', rejected: 'Ditolak', cancelled: 'Dibatalkan' };

const edge = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', [`--remote-debugging-port=${PORT}`,
  `--user-data-dir=${profileDir}`, '--headless=new', '--window-size=1365,768', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
let target;
for (let i = 0; i < 60 && !target; i++) { await new Promise((r) => setTimeout(r, 300)); try { target = (await (await fetch(`http://localhost:${PORT}/json`)).json()).find((x) => x.type === 'page'); } catch { /* Edge still starting */ } }
if (!target) throw new Error('No Edge page target');
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((ok, fail) => { socket.onopen = ok; socket.onerror = fail; });
let id = 0; const pending = new Map();
const net = { supabase: [], apiErrors: [], exceptions: [], decisionPosts: 0 };
let page = 'init'; let interceptDecision = false;
socket.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result); }
  if (m.method === 'Network.requestWillBeSent' && /supabase\.(co|in)/i.test(m.params.request.url)) net.supabase.push(page);
  if (m.method === 'Network.requestWillBeSent' && m.params.request.method === 'POST' && /\/(approve|reject)$/.test(m.params.request.url)) net.decisionPosts++;
  if (m.method === 'Network.responseReceived') {
    const { url, status } = m.params.response; const path = new URL(url).pathname;
    if (url.startsWith(API) && status >= 400 && path !== '/api/auth/refresh' && !interceptDecision) net.apiErrors.push({ page, path: path.replace(/[0-9a-f-]{36}/g, ':id'), status });
  }
  if (m.method === 'Runtime.exceptionThrown') net.exceptions.push({ page, text: String(m.params.exceptionDetails?.exception?.description ?? m.params.exceptionDetails?.text).slice(0, 160) });
  // The simulated decision error: answered in the browser, never sent to the API.
  if (m.method === 'Fetch.requestPaused') void send('Fetch.fulfillRequest', { requestId: m.params.requestId, responseCode: 409,
    responseHeaders: [{ name: 'content-type', value: 'application/json' }, { name: 'access-control-allow-origin', value: new URL(UI).origin }, { name: 'access-control-allow-credentials', value: 'true' }],
    body: Buffer.from(JSON.stringify({ error: 'CONFLICT', message: 'Simulasi gagal' })).toString('base64') });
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
  const point = await evaluate(`(() => { const el=${selectorExpression}; if (!el) return null; el.scrollIntoView({ block:'center', inline:'nearest' });
    const b=el.getBoundingClientRect(); return { x:b.left+b.width/2, y:b.top+b.height/2 }; })()`);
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
async function openApprovals() {
  await closeMenus();
  const groups = await evaluate(`document.querySelectorAll('header.topbar nav .nav-group > button').length`);
  for (let i = 0; i < groups; i++) {
    await closeMenus(); await click(GROUP_BUTTON(i));
    if (await click(`[...document.querySelectorAll('.nav-group-panel button')].find((b) => b.textContent.trim().startsWith('Persetujuan'))`)) break;
  }
  await until(`document.querySelector('.persetujuan-page') && !document.body.innerText.includes('Memuat')`, 15000);
  await sleep(1200);
}

const LAYOUT = `(() => {
  const pageEl = document.querySelector('.persetujuan-page'); const all = (s) => [...document.querySelectorAll(s)];
  const buttons = all('.persetujuan-page .persetujuan-actions button, .persetujuan-page .profile-review-actions button');
  const statuses = all('.persetujuan-card-status').map((s) => ({ raw: s.dataset.status, label: s.textContent.trim() }));
  const h2 = all('.persetujuan-page h2').map((h) => h.textContent.trim());
  return {
    h1: all('main h1').map((h) => h.textContent.trim()), h2, duplicate_h2: h2.filter((t, i) => h2.indexOf(t) !== i),
    cards: all('.persetujuan-page .persetujuan-card').length, statuses,
    small_buttons: buttons.filter((b) => parseFloat(getComputedStyle(b).fontSize) < 12 || b.getBoundingClientRect().height < 39.5).map((b) => b.textContent.trim()),
    clipped_buttons: buttons.filter((b) => b.scrollWidth > b.clientWidth + 1 || b.getBoundingClientRect().right > innerWidth + 1).map((b) => b.textContent.trim()),
    setujui_width: Math.round(all('.persetujuan-actions button').find((b) => b.textContent.trim() === 'Setujui')?.getBoundingClientRect().width ?? 0),
    min_text_px: Math.min(...all('.persetujuan-page .persetujuan-card-body strong, .persetujuan-page .persetujuan-card-meta, .persetujuan-page .persetujuan-card-body > p, .persetujuan-summary span, .persetujuan-page .ass-ui-status-pill').map((e) => parseFloat(getComputedStyle(e).fontSize))),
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
  return { title: d.querySelector('h2')?.textContent.trim(), aria_modal: d.getAttribute('aria-modal'), focus_in_note: document.activeElement?.name === 'note',
    fits: r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1, fully_on_top: covers,
    chat_present: Boolean(chat), chat_covered: chat ? !chat.contains(chatTop) : null, header_covered: !header.contains(headerTop),
    small_buttons: [...d.querySelectorAll('button')].filter((b) => b.getAttribute('aria-label') !== 'Tutup' && parseFloat(getComputedStyle(b).fontSize) < 12).map((b) => b.textContent.trim()) };
})()`;
const decisionOpen = `Boolean([...document.querySelectorAll('[role=dialog]')].find((d) => d.querySelector('textarea[name=note]')))`;
const confirmOpen = `Boolean([...document.querySelectorAll('[role=alertdialog]')].find((d) => d.textContent.includes('Buang catatan keputusan?')))`;
const noteValue = `[...document.querySelectorAll('[role=dialog] textarea[name=note]')].at(-1)?.value ?? null`;
const typeNote = (text) => evaluate(`(() => { const t = [...document.querySelectorAll('[role=dialog] textarea[name=note]')].at(-1); t.focus(); const s = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; s.call(t, ${q(text)}); t.dispatchEvent(new Event('input', { bubbles: true })); })()`);
const keepEditing = () => click(`[...document.querySelectorAll('[role=alertdialog] button')].find((b) => b.textContent.trim() === 'Lanjutkan mengisi')`);
const decisionButton = (label) => `[...document.querySelectorAll('.persetujuan-actions button')].find((b) => b.textContent.trim() === ${q(label)})`;
const backdropPoint = async () => evaluate(`(() => { const d = [...document.querySelectorAll('[role=dialog]')].at(-1).getBoundingClientRect(); return { x: 6, y: Math.min(innerHeight - 6, d.bottom + 20) }; })()`);

async function decisionChecks(prefix) {
  const result = {};
  await click(decisionButton('Setujui'));
  result.opens = await until(decisionOpen, 5000);
  result.dialog = await evaluate(DIALOG);
  await shot(`${prefix}-decision.png`);
  await key('Escape'); result.escape_closes_empty = !(await evaluate(decisionOpen));
  // A typed note survives Escape, the backdrop, the close button and Batal until "Buang".
  await click(decisionButton('Setujui')); await until(decisionOpen, 5000); await typeNote('Catatan uji U5');
  const guard = async (action) => {
    await action();
    const asked = await until(confirmOpen, 3000);
    if (asked && prefix.endsWith('1365')) await shot(`${prefix}-discard-confirm.png`);
    await keepEditing();
    return asked && !(await evaluate(confirmOpen)) && await evaluate(decisionOpen) && await evaluate(noteValue) === 'Catatan uji U5';
  };
  result.escape_asks = await guard(() => key('Escape'));
  result.backdrop_asks = await guard(async () => { const p = await backdropPoint(); await clickAt(p.x, p.y); });
  result.close_button_asks = await guard(() => click(`[...document.querySelectorAll('[role=dialog] button[aria-label="Tutup"]')].at(-1)`));
  result.batal_asks = await guard(() => click(`[...document.querySelectorAll('[role=dialog] button')].find((b) => b.textContent.trim() === 'Batal')`));
  // The decision error is shown inside the dialog (request answered in the browser).
  interceptDecision = true;
  await send('Fetch.enable', { patterns: [{ urlPattern: '*/approve', requestStage: 'Request' }, { urlPattern: '*/reject', requestStage: 'Request' }] });
  await click(`[...document.querySelectorAll('[role=dialog] button')].find((b) => b.textContent.trim().startsWith('Konfirmasi'))`);
  result.error_in_dialog = await until(`Boolean([...document.querySelectorAll('[role=dialog]')].at(-1)?.querySelector('[role=alert]')?.textContent.trim())`, 8000)
    && await evaluate(decisionOpen) && await evaluate(noteValue) === 'Catatan uji U5';
  if (prefix.endsWith('1365')) await shot(`${prefix}-decision-error.png`);
  await send('Fetch.disable'); interceptDecision = false;
  // Batal with the note, then Buang: the dialog closes and the note is gone.
  await click(`[...document.querySelectorAll('[role=dialog] button')].find((b) => b.textContent.trim() === 'Batal')`);
  await until(confirmOpen, 3000);
  await click(`[...document.querySelectorAll('[role=alertdialog] button')].find((b) => b.textContent.trim() === 'Buang')`);
  result.discard_closes = await until(`!(${decisionOpen})`, 3000);
  await click(decisionButton('Tolak')); await until(decisionOpen, 5000);
  result.reopens_empty = await evaluate(noteValue) === '' && (await evaluate(`[...document.querySelectorAll('[role=dialog] h2')].at(-1)?.textContent.trim()`)) === 'Tolak pengajuan';
  await key('Escape'); await until(`!(${decisionOpen})`, 3000);
  // Read-only detail: Escape, backdrop and Tutup each close it.
  const detailOpen = `Boolean([...document.querySelectorAll('[role=dialog]')].find((d) => d.querySelector('h2')?.textContent.trim() === 'Detail Pengajuan'))`;
  const openDetail = async () => { await click(`[...document.querySelectorAll('.persetujuan-actions button')].find((b) => b.textContent.includes('Detail'))`); return until(detailOpen, 8000); };
  result.detail_escape = await openDetail() && (await key('Escape'), await until(`!(${detailOpen})`, 3000));
  result.detail_backdrop = await openDetail() && (await (async () => { const p = await backdropPoint(); await clickAt(p.x, p.y); })(), await until(`!(${detailOpen})`, 3000));
  result.detail_tutup = await openDetail() && (await click(`document.querySelector('[role=dialog] [aria-label="Tutup detail"]')`), await until(`!(${detailOpen})`, 3000));
  return result;
}

const report = { generated_at: new Date().toISOString(), database: health.database.name, widths: WIDTHS, sessions: {} };
try {
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  await send('Network.setBlockedURLs', { urls: ['*://*.supabase.co/*', '*://*.supabase.in/*'] });
  for (const session of sessions) {
    page = `${session.role} login`; await viewport(1365, 768); await signIn(session.account);
    if (session.portal) { await click(PROFILE); await sleep(400); await click(`[...document.querySelectorAll('.profile-dropdown button')].find((b) => b.textContent.includes(${q(session.portal)}))`); await sleep(2000); }
    report.sessions[session.role] = {};
    for (const width of WIDTHS) {
      page = `${session.role} ${width}`;
      await viewport(width, heightFor(width)); await openApprovals();
      const layout = await evaluate(LAYOUT);
      await shot(`${session.role}-${width}.png`);
      const entry = { layout };
      if (session.decides && layout.cards > 0) entry.dialogs = await decisionChecks(`${session.role}-${width}`);
      const d = entry.dialogs;
      const checks = {
        one_page_title: layout.h1.length === 1 && layout.h1[0] === 'Antrean Persetujuan',
        unique_section_headings: layout.duplicate_h2.length === 0,
        readable_buttons: layout.small_buttons.length === 0 && layout.clipped_buttons.length === 0 && (!layout.cards || !session.decides || layout.setujui_width >= 60),
        readable_text: layout.cards === 0 || layout.min_text_px >= 12,
        status_labels: layout.statuses.every((s) => s.label === (STATUS_LABELS[s.raw] ?? s.raw)),
        no_overflow: layout.overflow <= 0,
        ...(d ? {
          dialog_accessible: d.opens && d.dialog?.aria_modal === 'true' && d.dialog.focus_in_note && d.dialog.small_buttons.length === 0,
          dialog_on_top: d.dialog?.fits && d.dialog.fully_on_top && d.dialog.header_covered && (!d.dialog.chat_present || d.dialog.chat_covered),
          empty_note_closes: d.escape_closes_empty,
          typed_note_protected: d.escape_asks && d.backdrop_asks && d.close_button_asks && d.batal_asks && d.discard_closes && d.reopens_empty,
          error_inside_dialog: d.error_in_dialog,
          detail_closes: d.detail_escape && d.detail_backdrop && d.detail_tutup,
        } : {}),
      };
      report.sessions[session.role][width] = { ...entry, checks, pass: Object.values(checks).every(Boolean) };
      await closeMenus();
    }
  }
  report.network = { supabase_requests: net.supabase.length, page_exceptions: net.exceptions, api_errors: net.apiErrors, decision_posts_sent: net.decisionPosts };
  const runs = Object.entries(report.sessions).flatMap(([role, widths]) => Object.entries(widths).map(([width, r]) => ({ role, width, r })));
  report.summary = { runs: runs.length, passed: runs.filter((x) => x.r.pass).length,
    failures: runs.filter((x) => !x.r.pass).map((x) => `${x.role} ${x.width}: ${Object.entries(x.r.checks).filter(([, v]) => !v).map(([k]) => k).join(', ')}`),
    decision_dialog_runs: runs.filter((x) => x.r.dialogs).length };
  await writeFile(join(outDir, 'report.json'), JSON.stringify(report, null, 1));
  console.log(JSON.stringify({ summary: report.summary, network: { ...report.network, page_exceptions: net.exceptions.length, api_errors: net.apiErrors.length } }, null, 1));
} finally { socket.close(); edge.kill(); }
