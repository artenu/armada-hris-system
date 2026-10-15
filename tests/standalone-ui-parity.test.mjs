import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { adminPortalActive, canSwitchPortal, effectivePortal, portalItems, portalSwitchLabel } from '../src/layouts/navigation/portalMode.ts';
import { addressProgress, profileCompletion, profileSubmitBannerVisible } from '../src/features/profile/profileCompletion.ts';
import { APP_TITLE, documentTitle } from '../src/layouts/navigation/screenTitle.ts';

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
  const mobile = block('(max-width:720px)');
  const tablet = block('(min-width:721px) and (max-width:900px)');
  const rule = (text, selector) => text.split('\n').map((line) => line.trim()).find((line) => line.startsWith(`${selector} {`));
  for (const selector of ['.app-shell', '.topbar nav', '.topbar nav button', '.topbar nav .nav-group', '.topbar nav .nav-group>button', '.nav-group-panel']) {
    assert.ok(rule(mobile, selector), `mobile rule ${selector}`);
    assert.equal(rule(tablet, selector), rule(mobile, selector), `tablet ${selector} matches the mobile bottom bar`);
  }
  assert.match(tablet, /\.app-shell \.content \{ padding-bottom:92px !important; \}/, 'page end clears the bottom bar');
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
  const ring = css.match(/\n(:where\(button[^{]*\):where\(:focus-visible\)) \{\n  outline: 2px solid #c8102e;\n  outline-offset: 2px;\n\}/);
  assert.ok(ring, 'one 2px keyboard focus ring');
  assert.doesNotMatch(ring[1], /input|select|textarea/, 'text fields keep their own focus styles');
  assert.doesNotMatch(ring[1].replace(/:where\([^()]*(\([^()]*\)[^()]*)*\)/g, ''), /\S/, 'zero specificity: existing module focus styles still win');
  assert.match(css, /:where\(\.exec-hero, [^{]*\) :where\([^{]*\):where\(:focus-visible\) \{\n  outline-color: #fff;\n\}/, 'white ring on the dark hero cards');
});
