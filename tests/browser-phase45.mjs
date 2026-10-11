// Local-only V17 standalone smoke check. Requires a synthetic credential file;
// no password or page content is written to the report.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const credentialsFile = process.env.ASS_DEV_CREDENTIALS_FILE;
if (!credentialsFile) throw new Error('Set ASS_DEV_CREDENTIALS_FILE to the ignored synthetic DEV credential file');
const lines = (await readFile(credentialsFile, 'utf8')).split(/\r?\n/);
const passwordFor = (name) => {
  const value = lines[lines.indexOf(name) + 1];
  if (!value || lines.indexOf(name) < 0) throw new Error(`Synthetic credential unavailable: ${name}`);
  return value;
};
const baseUrl = process.env.ASS_FRONTEND_URL || 'http://127.0.0.1:5174/';
const cdpPort = Number(process.env.ASS_CDP_PORT || 9224);
const screenshotDir = resolve(process.env.ASS_SCREENSHOT_DIR || 'docs/ui-v17-restore');
await mkdir(screenshotDir, { recursive: true });

const targets = await fetch(`http://127.0.0.1:${cdpPort}/json`).then((response) => response.json());
const target = targets.find((item) => item.type === 'page');
if (!target) throw new Error('No Edge page target');
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolveOpen, reject) => { socket.onopen = resolveOpen; socket.onerror = reject; });
const pending = new Map();
const requests = [];
const websockets = [];
const failures = [];
const apiResponses = [];
const loginPayloadLengths = [];
let commandId = 0;
socket.onmessage = ({ data }) => {
  const message = JSON.parse(data);
  if (message.id && pending.has(message.id)) {
    const { resolveResult, reject } = pending.get(message.id);
    pending.delete(message.id);
    message.error ? reject(new Error(message.error.message)) : resolveResult(message.result);
  }
  if (message.method === 'Network.requestWillBeSent') {
    requests.push(message.params.request.url);
    if (message.params.request.url.endsWith('/api/auth/login') && message.params.request.postData) {
      const body = JSON.parse(message.params.request.postData);
      loginPayloadLengths.push({ identifier: String(body.identifier || '').length, password: String(body.password || '').length });
    }
  }
  if (message.method === 'Network.webSocketCreated') websockets.push(message.params.url);
  if (message.method === 'Network.loadingFailed') failures.push(message.params.errorText);
  if (message.method === 'Network.responseReceived' && new URL(message.params.response.url).pathname.startsWith('/api/')) apiResponses.push({ path: new URL(message.params.response.url).pathname, status: message.params.response.status });
};
function send(method, params = {}) {
  return new Promise((resolveResult, reject) => {
    const id = ++commandId;
    pending.set(id, { resolveResult, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
  return result.result?.value;
}
async function until(expression, timeout = 12000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await evaluate(expression)) return;
    await new Promise((done) => setTimeout(done, 250));
  }
  const visibleError = await evaluate(`document.querySelector('[role=alert],.auth-message')?.textContent || ''`);
  throw new Error(`Browser condition timed out: ${expression}${visibleError ? ` (${visibleError})` : ''}; API ${JSON.stringify(apiResponses.slice(-5))}; login field lengths ${JSON.stringify(loginPayloadLengths.slice(-2))}; failures ${JSON.stringify(failures.slice(-5))}`);
}
async function viewport(width, height) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 });
  await new Promise((done) => setTimeout(done, 300));
}
async function screenshot(name) {
  const result = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  await writeFile(resolve(screenshotDir, name), Buffer.from(result.data, 'base64'));
}
async function fill(selector, value) {
  const expression = `(() => { const el=document.querySelector(${JSON.stringify(selector)}); if(!el) return false; const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; setter.call(el,${JSON.stringify(value)}); el.dispatchEvent(new Event('input',{bubbles:true})); return true; })()`;
  if (!(await evaluate(expression))) throw new Error(`Input missing: ${selector}`);
}
const groups = {
  'Karyawan': 'SDM & Kinerja', 'Rekrutmen': 'SDM & Kinerja', 'Pelatihan & Pengembangan': 'SDM & Kinerja',
  'Pelatihan Saya': 'SDM & Kinerja', 'HCGA Command Center': 'SDM & Kinerja', 'KPI': 'SDM & Kinerja',
  'Assessment': 'SDM & Kinerja', 'Assessment Organisasi': 'SDM & Kinerja',
  'KPI Saya': 'SDM & Kinerja', 'Assessment Saya': 'SDM & Kinerja', 'Assessment Organisasi Saya': 'SDM & Kinerja',
  'Absensi': 'Operasional', 'Absensi Saya': 'Operasional', 'Cuti / Izin': 'Operasional', 'Perjalanan Dinas': 'Operasional',
  'Payroll': 'Keuangan', 'Kasbon & Deposit': 'Keuangan', 'Slip Gaji': 'Keuangan', 'Laporan Payroll': 'Keuangan', 'Laporan Eksekutif': 'Lainnya',
  'Aset Management': 'Aset & Inventaris', 'Inventaris Kantor': 'Aset & Inventaris',
  'Inventaris Karyawan': 'Aset & Inventaris', 'Inventaris Saya': 'Aset & Inventaris', 'Tanda Terima': 'Aset & Inventaris',
  'Layanan Saya': 'Lainnya', 'Profil Saya': 'Lainnya',
};
async function navigate(label) {
  const group = groups[label];
  if (group) {
    await evaluate(`Array.from(document.querySelectorAll('header.topbar .nav-group > button')).find(x=>x.textContent.trim().startsWith(${JSON.stringify(group)}))?.click(); true`);
    await until(`Array.from(document.querySelectorAll('.nav-group-panel button')).some(x=>x.textContent.trim()===${JSON.stringify(label)})`);
  }
  const clicked = await evaluate(`(() => { const x=Array.from(document.querySelectorAll('header.topbar nav button,.nav-group-panel button')).find(x=>x.textContent.trim()===${JSON.stringify(label)}); if(!x) return false; x.click(); return true; })()`);
  if (!clicked) throw new Error(`Navigation missing: ${label}`);
  await new Promise((done) => setTimeout(done, 550));
  return evaluate(`({ heading:document.querySelector('.standalone-v17-content h1')?.textContent||'', overflow:document.documentElement.scrollWidth-innerWidth, dialogs:document.querySelectorAll('[role=dialog]').length })`);
}
async function logout() {
  await evaluate(`document.querySelector('[aria-label="Buka menu profil"]')?.click(); true`);
  await until(`!!document.querySelector('.profile-dropdown .logout-menu')`);
  await evaluate(`document.querySelector('.profile-dropdown .logout-menu').click(); true`);
  await until(`!!document.querySelector('input[autocomplete=username]')`);
}
const report = { roles: {}, supabase_http: [], supabase_websocket: [], origins: [], network_failures: [], api_errors: [] };
try {
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  await send('Network.setCacheDisabled', { cacheDisabled: true });
  await send('Network.clearBrowserCookies');
  await viewport(1365, 768);
  await send('Page.navigate', { url: baseUrl });
  await until(`!!document.querySelector('input[autocomplete=username]')`);
  const roleMenus = {
    'dev.employee': ['Profil Saya', 'Absensi Saya', 'Layanan Saya', 'Slip Gaji', 'Pelatihan & Pengembangan', 'Perjalanan Dinas'],
    'dev.hcga': ['Karyawan', 'Absensi', 'Persetujuan', 'Layanan Saya', 'Rekrutmen', 'HCGA Command Center', 'Inventaris Karyawan', 'Pelatihan & Pengembangan', 'Payroll', 'Kasbon & Deposit', 'Aset Management'],
    'dev.director': ['Perjalanan Dinas', 'KPI', 'Assessment', 'Laporan Eksekutif'],
  };
  for (const [role, labels] of Object.entries(roleMenus)) {
    await fill('input[autocomplete=username]', role);
    await fill('input[autocomplete=current-password]', passwordFor(role));
    await evaluate(`document.querySelector('.login-button').click(); true`);
    await until(`!!document.querySelector('header.topbar')`, 20000);
    await until(`Array.from(document.querySelectorAll('header.topbar nav button')).some(x=>x.textContent.includes('Keuangan'))`, 12000);
    await new Promise((done) => setTimeout(done, 900));
    const roleResult = { desktop: {}, mobile: {}, interactions: {} };
    roleResult.desktop.dashboard = await evaluate(`({ heading:document.querySelector('.standalone-v17-content h1,.exec-hero h2,.dashboard-id-card h2')?.textContent||'', overflow:document.documentElement.scrollWidth-innerWidth })`);
    if (role === 'dev.employee') await screenshot('phase45-employee-dashboard-desktop.png');
    if (role === 'dev.hcga') await screenshot('phase45-hcga-dashboard-desktop.png');
    if (role === 'dev.director') await screenshot('phase45-director-dashboard-desktop.png');
    for (const label of labels) {
      roleResult.desktop[label] = await navigate(label);
      if (role === 'dev.hcga' && label === 'Karyawan') {
        roleResult.interactions.employeeDetail = await evaluate(`(() => { const button=Array.from(document.querySelectorAll('.employee-table button')).find(x=>x.textContent.trim()==='Detail'); button?.click(); return !!button; })()`);
        if (roleResult.interactions.employeeDetail) {
          await until(`!!document.querySelector('.standalone-employee-detail[role=dialog]')`);
          await until(`document.querySelectorAll('.standalone-employee-detail .standalone-profile-grid > div').length > 15`);
          roleResult.interactions.employeeBiodata = true;
          await screenshot('phase45-employee-detail-desktop.png');
          await evaluate(`Array.from(document.querySelectorAll('.standalone-employee-detail button')).find(x=>x.textContent.trim()==='Edit karyawan')?.click(); true`);
          await until(`!!document.querySelector('[aria-label="Edit karyawan"]')`);
          roleResult.interactions.employeeEditForm = true;
          await screenshot('targeted-employee-edit-desktop.png');
          await evaluate(`document.querySelector('[aria-label="Edit karyawan"] [aria-label="Tutup"]')?.click(); true`);
          await evaluate(`Array.from(document.querySelectorAll('.employee-master-actions button')).find(x=>x.textContent.includes('Tambah Karyawan'))?.click(); true`);
          await until(`!!document.querySelector('[aria-label="Tambah karyawan"]')`);
          roleResult.interactions.employeeCreateForm = true;
          await screenshot('targeted-employee-create-desktop.png');
          await evaluate(`document.querySelector('[aria-label="Tambah karyawan"] [aria-label="Tutup"]')?.click(); true`);
        }
      }
      if (role === 'dev.hcga' && label === 'Payroll') await screenshot('phase45-payroll-desktop.png');
      if (role === 'dev.hcga' && label === 'Payroll') {
        await evaluate(`document.querySelector('.payroll-table-scroll')?.scrollIntoView({block:'start'}); true`);
        await screenshot('phase45-payroll-table-desktop.png');
        await evaluate(`window.scrollTo(0,0); Array.from(document.querySelectorAll('.payroll-tabs button')).find(x=>x.textContent.trim()==='PPh21')?.click(); true`);
        roleResult.interactions.payrollTax = await evaluate(`!!Array.from(document.querySelectorAll('.payroll-tabs button')).find(x=>x.textContent.trim()==='PPh21')?.classList.contains('active')`);
        await evaluate(`Array.from(document.querySelectorAll('.payroll-tabs button')).find(x=>x.textContent.trim()==='Rincian payroll')?.click(); Array.from(document.querySelectorAll('.title-actions button')).find(x=>x.textContent.includes('Ubah PIN'))?.click(); true`);
        await until(`!!document.querySelector('[aria-label="Ubah PIN Payroll"]')`);
        await screenshot('phase45-payroll-pin-modal-desktop.png');
        await evaluate(`document.querySelector('[aria-label="Ubah PIN Payroll"] [aria-label="Tutup"]')?.click(); true`);
      }
      if (role === 'dev.hcga' && label === 'Kasbon & Deposit') {
        await screenshot('phase45-deposit-desktop.png');
        await evaluate(`Array.from(document.querySelectorAll('.payroll-tabs button')).find(x=>x.textContent.trim()==='Kasbon')?.click(); true`);
        roleResult.interactions.depositLoanTab = await evaluate(`!!Array.from(document.querySelectorAll('.payroll-tabs button')).find(x=>x.textContent.trim()==='Kasbon')?.classList.contains('active')`);
        await screenshot('phase45-kasbon-desktop.png');
        await evaluate(`Array.from(document.querySelectorAll('.payroll-tabs button')).find(x=>x.textContent.trim()==='Pengembalian')?.click(); true`);
        roleResult.interactions.depositRefundTab = await evaluate(`!!Array.from(document.querySelectorAll('.payroll-tabs button')).find(x=>x.textContent.trim()==='Pengembalian')?.classList.contains('active')`);
      }
      if (role === 'dev.hcga' && label === 'Aset Management') await screenshot('phase45-fleet-desktop.png');
      if (role === 'dev.hcga' && label === 'Rekrutmen') await screenshot('phase45-recruitment-desktop.png');
    }
    await viewport(390, 844);
    const mobileLabels = role === 'dev.hcga' ? ['Karyawan', 'Absensi', 'Payroll', 'Kasbon & Deposit', 'Rekrutmen', 'Aset Management'] : role === 'dev.employee' ? ['Absensi Saya', 'Layanan Saya', 'Slip Gaji', 'Pelatihan & Pengembangan'] : ['KPI', 'Assessment'];
    for (const label of mobileLabels) {
      roleResult.mobile[label] = await navigate(label);
      if (role === 'dev.hcga' && label === 'Payroll') await screenshot('phase45-payroll-mobile.png');
      if (role === 'dev.hcga' && label === 'Kasbon & Deposit') await screenshot('phase45-deposit-mobile.png');
      if (role === 'dev.hcga' && label === 'Rekrutmen') await screenshot('phase45-recruitment-mobile.png');
      if (role === 'dev.hcga' && label === 'Aset Management') await screenshot('phase45-fleet-mobile.png');
    }
    report.roles[role] = roleResult;
    await viewport(1365, 768);
    await logout();
  }
  report.origins = [...new Set(requests.map((url) => new URL(url).origin))];
  report.supabase_http = requests.filter((url) => /supabase\.co|supabase\.in|realtime\.supabase/i.test(url));
  report.supabase_websocket = websockets.filter((url) => /supabase\.co|supabase\.in|realtime\.supabase/i.test(url));
  report.network_failures = [...new Set(failures)];
  report.api_errors = apiResponses.filter(({ status, path }) => status >= 400 && path !== '/api/auth/refresh');
  console.log(JSON.stringify(report));
  if (report.supabase_http.length || report.supabase_websocket.length) process.exitCode = 1;
} finally { socket.close(); }
