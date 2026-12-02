import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { adminPortalActive, canSwitchPortal, effectivePortal, portalItems, portalSwitchLabel } from '../src/layouts/navigation/portalMode.ts';
import { addressProgress, profileCompletion, profileSubmitBannerVisible } from '../src/features/profile/profileCompletion.ts';
import { APP_TITLE, documentTitle } from '../src/layouts/navigation/screenTitle.ts';
import { approvalStatus } from '../src/features/approvals/approvalStatus.ts';

const menu = [['landing', 'Beranda'], ['profile', 'Profil Saya'], ['directory', 'Karyawan'], ['attendanceAdmin', 'Absensi'], ['attendance', 'Absensi Saya'],
  ['leave', 'Cuti / Izin'], ['requests', 'Layanan Saya'], ['approvals', 'Persetujuan'], ['payroll', 'Payroll'], ['payslip', 'Slip Gaji'], ['payrollReport', 'Laporan Payroll'],
  ['kpi', 'KPI'], ['kpiSelf', 'KPI Saya'], ['tasks', 'Penugasan'], ['accounts', 'Akun'], ['settings', 'Pengaturan']];

test('V17 portal switch: HCGA admins with an employee record only; never Directors', () => {
  assert.equal(canSwitchPortal({ hcga: true, employee_linked: true, director: false }), true);
  assert.equal(canSwitchPortal({ hcga: true, employee_linked: false, director: false }), false);
  assert.equal(canSwitchPortal({ hcga: true, employee_linked: true, director: true }), false);
  assert.equal(canSwitchPortal({ hcga: false, employee_linked: true, director: false }), false);
  assert.equal(portalSwitchLabel('admin'), 'Portal Karyawan');
  assert.equal(portalSwitchLabel('employee'), 'Mode Admin');
});

test('V17 portal menus (LegacyHome.tsx:6070-6094)', () => {
  const screens = (mode, caps, grants) => portalItems(menu, mode, caps, grants).map(([screen]) => screen);
  const hcga = { hcga: true, employee_linked: true, director: false };
  assert.deepEqual(screens('admin', hcga), ['landing', 'directory', 'attendanceAdmin', 'requests', 'approvals', 'payroll', 'payrollReport', 'kpi', 'tasks', 'accounts']);
  assert.deepEqual(screens('employee', hcga), ['landing', 'profile', 'attendance', 'leave', 'requests', 'approvals', 'payslip', 'kpiSelf', 'tasks', 'settings'], 'Persetujuan visibility is decided by the shell');
  assert.ok(screens('employee', hcga, 1).includes('payrollReport'), 'granted payroll report stays in the employee portal');
  // A Super Admin without an employee record stays in the admin portal without own-record screens.
  assert.deepEqual(screens('employee', { hcga: true, employee_linked: false }), ['landing', 'directory', 'attendanceAdmin', 'approvals', 'payroll', 'payrollReport', 'kpi', 'tasks', 'accounts']);
  // Directors: executive workspace, no "Saya" screens, Pengaturan kept.
  assert.deepEqual(screens('employee', { director: true, employee_linked: true }), ['landing', 'directory', 'attendanceAdmin', 'requests', 'approvals', 'payroll', 'payrollReport', 'kpi', 'tasks', 'accounts', 'settings']);
  assert.deepEqual(portalItems(menu, 'admin', { employee_linked: true }), menu, 'employees: capability menu unchanged');
});

test('Shared modules follow V17 !isEmployeePortal (LegacyHome.tsx:6555-6571)', () => {
  const hcga = { hcga: true, employee_linked: true, director: false };
  assert.equal(adminPortalActive('admin', hcga), true);
  assert.equal(adminPortalActive('employee', hcga), false, 'HCGA in Portal Karyawan gets the self-service views');
  assert.equal(adminPortalActive('employee', { hcga: true, employee_linked: false }), true, 'unlinked Super Admin stays in the admin portal');
  assert.equal(adminPortalActive('employee', { director: true, employee_linked: true }), true, 'Directors never switch portal');
  assert.equal(effectivePortal('admin', { employee_linked: true }), null, 'employees have no portal switch');
  const withTraining = [['training', 'Pelatihan & Pengembangan'], ['trainingSelf', 'Pelatihan Saya']];
  assert.deepEqual(portalItems(withTraining, 'employee', hcga).map(([screen]) => screen), ['training'], 'one training item in Portal Karyawan');
  assert.deepEqual(portalItems(withTraining, 'admin', hcga).map(([screen]) => screen), ['training']);
  const workspace = readFileSync(new URL('../src/layouts/Phase2Workspace.tsx', import.meta.url), 'utf8');
  for (const module of ['TrainingModule', 'OfficeVehicleModule', 'TravelModule']) assert.match(workspace, new RegExp(`<${module} admin=\\{portalAdmin\\} director=\\{portalDirector\\}`));
  assert.match(workspace, /canManageAccess=\{caps\.hcga && adminPortal\}/);
  assert.match(readFileSync(new URL('../src/layouts/StandaloneAuthShell.tsx', import.meta.url), 'utf8'), /<Phase2Workspace screen=\{screen as Phase2Screen\} caps=\{caps\} portal=\{portalMode\} \/>/);
});

test('V17 profile completion formula and banner states', () => {
  const ktp = { street_address: 'Jl. A', province_code: '31', city_code: '3171', district_code: '317101', village_code: '3171011001', postal_code: '10110' };
  assert.equal(addressProgress(ktp, { same_as_ktp: true }), 100);
  assert.equal(addressProgress(ktp, {}), 100, 'blank domicile follows KTP');
  assert.equal(addressProgress({ street_address: 'Jl. A' }, { street_address: 'Jl. B' }), 17);
  const employee = { personal_email: 'a@example.test', mobile_phone: '0812', birth_place: 'Jakarta', birth_date: '1990-01-01', gender: 'male', marital_status: 'single',
    id_number: '3171010101900001', emergency_contact_name: 'B', emergency_contact_phone: '0813' };
  assert.equal(profileCompletion(employee, ktp, { same_as_ktp: true }), 100);
  assert.equal(profileCompletion({ ...employee, id_number: '123' }, ktp, { same_as_ktp: true }), 90, 'invalid NIK counts as missing');
  assert.equal(profileCompletion({}, undefined, undefined), 0);
  assert.equal(profileSubmitBannerVisible('draft'), true);
  assert.equal(profileSubmitBannerVisible('revision_requested'), true);
  assert.equal(profileSubmitBannerVisible('submitted'), false);
  assert.equal(profileSubmitBannerVisible('verified_complete'), false);
});

test('V17 header: nav badges, profile menu entries and approval queue are wired', () => {
  const topbar = readFileSync('src/layouts/StandaloneTopbar.tsx', 'utf8');
  assert.match(topbar, /nav-badge/);
  assert.match(topbar, /Ganti ruang kerja/);
  assert.match(topbar, /Akhiri sesi dengan aman/);
  assert.doesNotMatch(topbar, /onClick=\{\(\) => navigate\("profile"\)\}/, 'V17 profile menu has no Profil Saya entry');
  const shell = readFileSync('src/layouts/StandaloneAuthShell.tsx', 'utf8');
  assert.match(shell, /\["approvals", "Persetujuan"\]/);
  assert.match(shell, /const approvals = adminPortal \|\| Boolean\(caps\?\.director\) \|\| canApproveLeave/);
  assert.doesNotMatch(shell, /\["leave", "Cuti \/ Izin"\]/, 'V17 has no separate Cuti / Izin menu');
  const services = readFileSync('src/features/requests/RequestWorkflow.ts', 'utf8');
  assert.match(services, /chosen\?\.code === "LEAVE" \? h\(LeaveWorkflow, \{ onAuthError, embedded: true \}\)/);
  assert.match(services, /useState\("LEAVE"\)/);
  assert.doesNotMatch(shell, /"Verifikasi Profil"\]/, 'profile verification lives in Persetujuan as in V17');
  assert.match(shell, /portalItems\(primaryItems, portalMode, caps/);
  const queue = readFileSync('src/features/approvals/ApprovalQueue.tsx', 'utf8');
  assert.match(queue, /Antrean Persetujuan/);
  assert.match(queue, /workflow-summary/);
  assert.match(readFileSync('src/features/dashboard/StandaloneDashboard.tsx', 'utf8'), /ess-submit-banner/);
});

test('U1 header menus close on outside mousedown and Escape, one at a time (V17 LegacyHome.tsx:3366-3384)', () => {
  const topbar = readFileSync('src/layouts/StandaloneTopbar.tsx', 'utf8');
  assert.match(topbar, /document\.addEventListener\("mousedown", closeOutside\)/);
  assert.match(topbar, /if \(!target\?\.closest\("\.profile-menu-shell"\)\) setProfileOpen\(false\);/);
  assert.match(topbar, /if \(!target\?\.closest\("\.nav-group"\) && !target\?\.closest\("\.nav-group-panel"\)\) setOpenGroup\(null\);/,
    'the portaled mobile panel counts as inside, as in V17');
  assert.match(topbar, /if \(event\.key !== "Escape"\) return;/);
  assert.match(topbar, /trigger\?\.focus\(\)/, 'Escape returns focus to the menu button');
  // Keyboard activation fires no mousedown, so opening one menu closes the other explicitly.
  assert.match(topbar, /onClick=\{\(\) => \{ setProfileOpen\(false\); setOpenGroup\(\(current\) => current === group\.key \? null : group\.key\); \}\}/);
  assert.match(topbar, /onClick=\{\(\) => \{ setOpenGroup\(null\); setProfileOpen\(\(current\) => !current\); \}\}/);
});

test('U1 tablet widths (721-900px) use the V17 bottom menu bar instead of no menu', () => {
  const css = readFileSync('src/styles/globals.css', 'utf8').replace(/\r\n/g, '\n');
  assert.match(css, /@media \(max-width: 900px\) \{\n  nav \{\n    display: none;/, 'the V17 rule that hides the header menu up to 900px');
  const block = (query) => css.match(new RegExp(`@media ${query.replace(/[()]/g, '\\$&')} \\{\\n([\\s\\S]*?)\\n\\}`))?.[1] ?? '';
  // U3 merged the 720px rules and the U1 tablet rules into one bottom-bar block up to 900px.
  const blocks = (query) => [...css.matchAll(new RegExp(`@media ${query.replace(/[()]/g, '\\$&')} \\{\\n([\\s\\S]*?)\\n\\}`, 'g'))].map((m) => m[1]);
  const bars = blocks('(max-width:900px)').filter((text) => text.includes('.topbar nav {'));
  assert.equal(bars.length, 1, 'one bottom-bar block');
  const bar = bars[0];
  const rule = (text, selector) => text.split('\n').map((line) => line.trim()).find((line) => line.startsWith(`${selector} {`));
  assert.equal(rule(bar, '.topbar nav'), '.topbar nav { position:fixed; z-index:var(--z-bottom-nav); left:10px; right:10px; bottom:8px; display:flex; overflow-x:auto; gap:4px; padding:7px; border:1px solid var(--nav-bar-border); border-radius:17px; background:var(--nav-bar-background); box-shadow:var(--nav-bar-shadow); }');
  assert.equal(rule(bar, '.topbar nav button'), '.topbar nav button { flex:0 0 auto; min-width:76px; padding:9px 10px; font-size:10px; }');
  assert.equal(rule(bar, '.topbar nav .nav-group>button'), '.topbar nav .nav-group>button { min-width:76px; padding:9px 10px; font-size:10px; }');
  assert.match(rule(bar, '.nav-group-panel'), /position:fixed; z-index:var\(--z-bottom-nav-panel\); top:auto; bottom:var\(--bottom-nav-panel-bottom\);/);
  assert.equal(rule(bar, '.app-shell'), '.app-shell { padding-bottom:var(--bottom-nav-clearance); }');
  assert.equal(rule(bar, '.app-shell .content'), '.app-shell .content { padding-bottom:var(--bottom-nav-content-clearance) !important; }', 'page end clears the bottom bar');
  assert.equal(rule(block('(max-width:720px)'), '.topbar nav'), undefined, 'no second copy at 720px');
  assert.doesNotMatch(css, /@media \(min-width:721px\) and \(max-width:900px\)/, 'no separate tablet copy');
  assert.match(readFileSync('src/layouts/StandaloneTopbar.tsx', 'utf8'), /const BOTTOM_NAV_MAX_WIDTH = 900;[\s\S]*window\.innerWidth <= BOTTOM_NAV_MAX_WIDTH \? createPortal/,
    'group panels are portaled out of the scrolling bar up to the same width');
});

test('U2 browser tab titles follow the active screen', () => {
  assert.equal(APP_TITLE, 'ARMADA SINGLE SYSTEM');
  assert.match(readFileSync('app/layout.tsx', 'utf8'), /title: "ARMADA SINGLE SYSTEM"/, 'same base title as the page metadata');
  assert.equal(documentTitle('landing', 'Beranda'), 'Beranda · ARMADA SINGLE SYSTEM');
  assert.equal(documentTitle('payroll', 'Payroll'), 'Payroll · ARMADA SINGLE SYSTEM');
  assert.equal(documentTitle('login'), 'Masuk ke sistem · ARMADA SINGLE SYSTEM');
  assert.equal(documentTitle('password'), 'Buat password pribadi · ARMADA SINGLE SYSTEM');
  assert.equal(documentTitle('settings'), 'Pengaturan · ARMADA SINGLE SYSTEM', 'opened from the profile menu outside the portal menu');
  assert.equal(documentTitle('loading'), 'ARMADA SINGLE SYSTEM');
  const shell = readFileSync('src/layouts/StandaloneAuthShell.tsx', 'utf8');
  assert.match(shell, /const screenLabel = user \? visibleItems\.find\(\(\[item\]\) => item === screen\)\?\.\[1\] : undefined;/, 'label comes from the permitted menu');
  assert.match(shell, /useEffect\(\(\) => \{ document\.title = documentTitle\(screen, screenLabel\); \}, \[screen, screenLabel\]\);/);
});

test('U2 current navigation is announced and keyboard focus is clearly visible', () => {
  const topbar = readFileSync('src/layouts/StandaloneTopbar.tsx', 'utf8');
  assert.match(topbar, /aria-current=\{activeLabel === label \? "page" : undefined\}/, 'active screen is the current page');
  assert.match(topbar, /aria-current=\{group\.items\.includes\(activeLabel \|\| ""\) \? "true" : undefined\}/, 'its group contains the current page');
  const css = readFileSync('src/styles/globals.css', 'utf8').replace(/\r\n/g, '\n');
  const ring = css.match(/\n(:where\(button[^{]*\):where\(:focus-visible\)) \{\n  outline: 2px solid var\(--focus-ring\);\n  outline-offset: 2px;\n\}/);
  assert.ok(ring, 'one 2px keyboard focus ring');
  assert.match(css, /\n  --focus-ring: #c8102e;\n/);
  assert.doesNotMatch(ring[1], /input|select|textarea/, 'text fields keep their own focus styles');
  assert.doesNotMatch(ring[1].replace(/:where\([^()]*(\([^()]*\)[^()]*)*\)/g, ''), /\S/, 'zero specificity: existing module focus styles still win');
  assert.match(css, /:where\(\.exec-hero, [^{]*\) :where\([^{]*\):where\(:focus-visible\) \{\n  outline-color: var\(--focus-ring-on-dark\);\n\}/, 'white ring on the dark hero cards');
  assert.match(css, /\n  --focus-ring-on-dark: #fff;\n/);
});

test('U3 header and navigation CSS: shared values as variables, no ineffective rules', () => {
  const css = readFileSync('src/styles/globals.css', 'utf8').replace(/\r\n/g, '\n');
  const root = css.match(/\n:root \{\n([\s\S]*?)\n\}/)[1];
  // Variables carry the exact values the rules used before (zero computed-style change).
  const values = { '--header-offset': '72px', '--bottom-nav-clearance': '78px', '--bottom-nav-panel-bottom': '86px', '--bottom-nav-content-clearance': '92px',
    '--nav-panel-border': '#e1e6ed', '--nav-panel-shadow': '0 20px 55px rgba(17,35,61,.16)', '--nav-bar-border': '#dce3ed', '--nav-bar-background': 'rgba(255,255,255,.96)',
    '--nav-bar-shadow': '0 12px 35px rgba(12,31,58,.18)', '--z-bottom-nav': '20', '--z-nav-panel': '30', '--z-bottom-nav-panel': '45', '--z-topbar': '50', '--z-brand-line': '52',
    '--z-profile-menu': '120', '--muted': '#667085', '--focus-ring': '#c8102e', '--focus-ring-on-dark': '#fff' };
  for (const [name, value] of Object.entries(values)) assert.match(root, new RegExp(`\\n  ${name}: ${value.replace(/[().]/g, '\\$&')};`), name);
  assert.match(css, /\.app-shell \{ padding-top: var\(--header-offset\); \}\n\.brand-line \{[^}]*z-index: var\(--z-brand-line\); \}\n\.topbar \{ position: fixed !important;[^}]*z-index: var\(--z-topbar\); \}/);
  assert.match(css, /\.nav-group-panel\{position:absolute;z-index:var\(--z-nav-panel\);[^}]*border:1px solid var\(--nav-panel-border\);[^}]*box-shadow:var\(--nav-panel-shadow\);/);
  assert.match(css, /\.profile-dropdown\{position:absolute;z-index:var\(--z-profile-menu\);[^}]*border:1px solid var\(--nav-panel-border\);/);
  // Declarations a later rule for the same selector always overrode are gone;
  // fallbacks for newer CSS (clamp, dvh) stay.
  const first = (selector) => css.match(new RegExp(`\\n${selector.replace(/[.]/g, '\\.')} \\{\\n([^}]*)\\}`))[1];
  assert.doesNotMatch(first('.topbar'), /height|gap|position|top:|z-index/);
  assert.match(first('.topbar'), /padding: 0 5vw;/, 'fallback for the clamp() padding');
  assert.doesNotMatch(first('.content'), /width|padding/);
  assert.doesNotMatch(first('.brand'), /min-width/);
  assert.doesNotMatch(first('nav button'), /padding|font-size/);
  assert.match(first('.app-shell'), /min-height: 100vh;/, 'fallback for 100dvh');
  // Rules for markup that no longer exists.
  assert.doesNotMatch(readFileSync('src/styles/standalone-auth.css', 'utf8'), /standalone-mobile-|standalone-legacy-/);
});

test('U5 Persetujuan status labels are display-only', () => {
  assert.deepEqual(approvalStatus('submitted'), { label: 'Menunggu', tone: 'warning' });
  assert.deepEqual(approvalStatus('in_review'), { label: 'Diproses', tone: 'info' });
  assert.deepEqual(approvalStatus('approved'), { label: 'Disetujui', tone: 'success' });
  assert.deepEqual(approvalStatus('rejected'), { label: 'Ditolak', tone: 'danger' });
  assert.deepEqual(approvalStatus('cancelled'), { label: 'Dibatalkan', tone: 'neutral' });
  assert.deepEqual(approvalStatus('something_new'), { label: 'something_new', tone: 'neutral' }, 'unknown codes stay visible as-is');
  const list = readFileSync('src/features/approvals/ApprovalRequestList.tsx', 'utf8');
  assert.match(list, /data-status=\{request\.status\}/, 'the raw status stays on the element');
});

test('U5 Persetujuan keeps its data, decisions and conditions', () => {
  const queue = readFileSync('src/features/approvals/ApprovalQueue.tsx', 'utf8');
  assert.doesNotMatch(queue, /RequestList\.ts/, 'Persetujuan has its own list');
  for (const call of ['getRequests(true)', 'getLeaveRequests(true)', '"/api/profile-reviews"', 'leaveDetail(id, true)', 'requestDetail(id, true)',
    'state.run(() => decideLeave(id, action, body))', 'decideRequest(id, action, body)',
    // V17 listed attendance corrections in this inbox too; they use their own HCGA endpoints.
    'getCorrections(true)', 'correctionDetail(id, true)', 'isCorrection(id) ? decideCorrection(id, action, body) : decideRequest(id, action, body)']) assert.ok(queue.includes(call), call);
  for (const condition of ['actionableLeave.length > 0 &&', '{reviewer && <section', '{selected && <ApprovalRequestDetail', '{hcga && <ProfileReviewWorkspace embedded />}',
    '!state.busy && !actionableLeave.length && !requests.length && !hcga &&']) assert.ok(queue.includes(condition), condition);
  assert.match(queue, /<PageHeader eyebrow="WORKFLOW · TAHAP 1" title="Antrean Persetujuan"/);
  const list = readFileSync('src/features/approvals/ApprovalRequestList.tsx', 'utf8');
  // Same decision payload as the shared RequestList: the form fields via formValues.
  assert.match(list, /const values = formValues\(event\);/);
  assert.match(list, /onDecide\(request\.id, action, \{ note: values\.note, takeover_reason: values\.takeover_reason \}\)\s*\.then\(\(ok\) => \{ if \(ok\) onClose\(\); \}\)/);
  assert.match(list, /<textarea ref=\{noteRef\} name="note" maxLength=\{5000\} \/>/);
  assert.match(list, /\{request\.takeover_required && <label>Alasan ambil alih HCGA<textarea name="takeover_reason" required maxLength=\{5000\} \/><\/label>\}/);
  assert.match(list, /onDecide=\{request\.can_decide \?/, 'decision buttons only where the API allows a decision');
  // A typed note: Escape, backdrop and the close button are guarded by the Modal; Batal asks too.
  assert.match(list, /closeOnEscape closeOnBackdrop dirty=\{dirty\} onCloseBlocked=\{\(\) => setConfirmDiscard\(true\)\}/);
  assert.match(list, /const requestClose = \(\) => \{ if \(dirty\) setConfirmDiscard\(true\); else onClose\(\); \};/);
  assert.match(list, /onClick=\{requestClose\}>Batal</);
  assert.match(list, /title="Buang catatan keputusan\?"/);
  assert.match(list, /\{attempted && error && <p role="alert"/, 'decision errors inside the dialog');
  // The shared RequestList used by Absensi, Cuti / Izin and Layanan Saya keeps its decision flow.
  const shared = readFileSync('src/components/RequestList.ts', 'utf8');
  assert.match(shared, /onMouseDown: \(\) => setDecision\(null\)/);
  // The pill keeps the raw status as its CSS class (colour) and shows the Indonesian label.
  assert.match(shared, /h\("span", \{ className: `status-pill \$\{request\.status\}` \}, requestStatusLabel\(request\.status\)\)/);
});

test('U5 Persetujuan styles stay on Persetujuan', () => {
  const css = readFileSync('src/features/approvals/approvals.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const selectors = [...css.matchAll(/([^{}]+)\{[^{}]*\}/g)].map((m) => m[1].trim()).filter((s) => !s.startsWith('@'))
    .flatMap((s) => s.split(/,(?![^(]*\))/).map((part) => part.trim()));
  const outside = selectors.filter((s) => !/^(\.persetujuan-|\.ass-ui-button\.persetujuan-reject|\.ass-ui-modal\.persetujuan-dialog)/.test(s));
  assert.deepEqual(outside, []);
  const profile = readFileSync('src/features/profile/ProfileWorkflow.tsx', 'utf8');
  assert.match(profile, /export function ProfileReviewWorkspace\(\{ embedded = false \}/);
  assert.match(profile, /: <div className="employee-titlebar"><div>\s*<p className="eyebrow">HCGA<\/p><h1>Verifikasi Profil Karyawan<\/h1>/, 'the stand-alone page keeps its heading');
});

test('U5 Layanan Saya keeps its API contracts, validations, cancel reason rule and decisions', () => {
  const workflow = readFileSync('src/features/requests/RequestWorkflow.ts', 'utf8');
  assert.match(workflow, /Promise\.all\(\[getRequestTypes\(\), getRequests\(\), reviewer \? getRequests\(true\) : Promise\.resolve\(\{ items: \[\] \}\)\]\)/);
  assert.match(workflow, /submitRequest\(\{ type_code: chosen\?\.code \?\? values\.type_code, title: values\.title, details: values\.details \}\)/);
  assert.match(workflow, /onDecide: \(id, action, body\) => state\.run\(\(\) => decideRequest\(id, action, body\)\)/);
  const leave = readFileSync('src/features/leave/LeaveWorkflow.ts', 'utf8');
  assert.match(leave, /onCancel: \(id, reason\) => \{ void state\.run\(\(\) => cancelLeave\(id, reason\)\)/);
  assert.match(leave, /const ListComponent = embedded \? ServiceRequestList : RequestList/);
  const list = readFileSync('src/features/requests/ServiceRequestList.ts', 'utf8');
  assert.match(list, /import \{ approvalStatus \} from "\.\.\/approvals\/approvalStatus\.ts"/);
  assert.match(list, /onDecide\(request\.id, action, \{ note: values\.note, takeover_reason: values\.takeover_reason \}\)/);
  assert.match(list, /onCancel\(request\.id, values\.reason\)/);
  assert.match(list, /minLength: 5/);
  assert.match(list, /trimmed\.length < 5/);
  assert.match(list, /title: "Buang alasan pembatalan\?"/);
  assert.match(list, /title: "Buang catatan keputusan\?"/);
  // The shared RequestList and AttendanceWorkflow remain untouched.
  const shared = readFileSync('src/components/RequestList.ts', 'utf8');
  // The pill keeps the raw status as its CSS class (colour) and shows the Indonesian label.
  assert.match(shared, /h\("span", \{ className: `status-pill \$\{request\.status\}` \}, requestStatusLabel\(request\.status\)\)/);
});

test('U5 Layanan Saya styles stay scoped to Layanan Saya and its dialogs', () => {
  const css = readFileSync('src/features/requests/services.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const extractSelectors = (block) => {
    const out = [];
    for (const m of block.matchAll(/([^{}@]+)\{([^{}]*)\}/g)) {
      for (const part of m[1].split(/,(?![^(]*\))/)) out.push(part.trim());
    }
    return out;
  };
  const selectors = [
    ...extractSelectors(css.replace(/@media[^{]+\{(?:[^{}]+\{[^{}]*\})+\s*\}/g, '')),
    ...[...css.matchAll(/@media[^{]+\{((?:[^{}]+\{[^{}]*\})+\s*)\}/g)].flatMap((m) => extractSelectors(m[1])),
  ];
  const outside = selectors.filter((s) => !/^(\.layanan-saya-|\.standalone-v17-app \.standalone-services\.layanan-saya-page|\.standalone-v17-app \.layanan-saya-page|\.ass-ui-button\.layanan-saya-reject|\.ass-ui-modal\.layanan-saya-dialog)/.test(s));
  assert.deepEqual(outside, []);
});


test('HCGA manages attendance points and cancels approved leave through fixed routes', () => {
  const api = readFileSync(new URL('../src/features/attendance/api/attendanceAdmin.ts', import.meta.url), 'utf8');
  assert.match(api, /geofences: endpoint<GeofenceWorkspace>\(client, "GET", `\$\{b\}\/geofences`\)/);
  assert.match(api, /geofenceHistory: endpoint<GeofenceHistoryRow\[\]>\(client, "GET", `\$\{b\}\/geofences\/:p_id\/history`\)/);
  assert.match(api, /saveGeofence: endpoint<string>\(client, "POST", `\$\{b\}\/geofences`\)/);
  assert.match(api, /`\/api\/leave\/approved\?year=\$\{year\}`/);
  assert.match(api, /`\/api\/leave\/requests\/\$\{enc\(id\)\}\/hcga-cancel`, "POST", \{ reason \}/);
  const module = readFileSync(new URL('../src/features/attendance/AttendanceAdminModule.tsx', import.meta.url), 'utf8');
  assert.match(module, /\{attendanceSection === "settings" && <div className="settings-grid">\s*<GeofencePanel \/>/);
  assert.match(module, /<ApprovedLeavePanel year=\{leaveBalances\.year\} onChanged=\{\(\) => void loadLeaveBalances\(\)\} \/>/);
  const geofence = readFileSync(new URL('../src/features/attendance/GeofencePanel.tsx', import.meta.url), 'utf8');
  assert.match(geofence, /radius < 50 \|\| radius > 1000/);
  assert.match(geofence, /active_employees > 0 && location\.active_geofences === 0/);
  assert.doesNotMatch(geofence, /window\.(confirm|alert)/);
  const leave = readFileSync(new URL('../src/features/attendance/ApprovedLeavePanel.tsx', import.meta.url), 'utf8');
  assert.match(leave, /reason\.trim\(\)\.length < 5/);
  assert.match(leave, /payroll_recalc_needed/);
  assert.doesNotMatch(leave, /window\.(confirm|alert)/);
});

test('Kasbon & Deposit shows Indonesian labels, real installment history and confirms recalculation', () => {
  const source = readFileSync(new URL('../src/features/deposits/components/DepositsWorkspace.tsx', import.meta.url), 'utf8');
  assert.match(source, /refund_due: "Menunggu pengembalian", refunded: "Sudah dikembalikan"/);
  assert.match(source, /contribution: "Setoran", refund: "Pengembalian", adjustment: "Penyesuaian"/);
  assert.match(source, /Cicilan ke-\$\{row\.installment_no/);
  // The server divides the principal (create_employee_loan); the form sends that amount.
  assert.match(source, /p_installment_count: loanCount, p_installment_amount: loanInstallment/);
  assert.doesNotMatch(source, /placeholder="Nominal angsuran"/);
  // Recalculation is applied only from the confirmation dialog.
  assert.match(source, /onClick=\{\(\) => id && setSuggestionToApply\(\{ id, row: s \}\)\}>Terapkan</);
  assert.match(source, /bankLine\(r\)/);
  assert.doesNotMatch(source, /window\.(confirm|alert)/);
});

test('profile photo thumbnail has a fixed size so a full-resolution photo cannot stretch the page', () => {
  const css = readFileSync(new URL('../src/styles/globals.css', import.meta.url), 'utf8');
  const rule = css.match(/\.profile-editor-photo\{([^}]*)\}/);
  assert.ok(rule, 'missing .profile-editor-photo rule');
  assert.match(rule[1], /width:64px/);
  assert.match(rule[1], /height:64px/);
  assert.match(rule[1], /max-width:64px/);
  assert.match(rule[1], /object-fit:cover/);
});
