import assert from 'node:assert/strict';
import { test } from 'node:test';
import { standaloneAuthClient, StandaloneAuthClient, AuthApiError, AuthConfigurationError, AuthNetworkError } from '../src/lib/api/apiClient.ts';
import { profileFacts, addressSummary } from '../src/features/profile/profileFacts.ts';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StandaloneProfileView } from '../src/features/profile/StandaloneProfileView.ts';
import { normalizeAddress } from '../src/features/profile/profileAddress.ts';
import { StandaloneEmployeeDirectory } from '../src/features/employee/StandaloneEmployeeDirectory.ts';
import { StandaloneNavigation, canViewDirectory } from '../src/layouts/navigation/StandaloneNavigation.ts';
import { AttendanceView, StandaloneAttendance, loadAttendance, attendanceLocation, attendanceMessage } from '../src/features/attendance/StandaloneAttendance.ts';

const profile = { id: 'test-user', full_name: 'Test User', email: 'test@example.test',
  status: 'active', employee_id: null, must_change_password: false,
  mfa_required: false, roles: [{ role: 'employee' }] };

test('profile address read model omits address_type from strict draft payload', () => {
  const address = normalizeAddress({ address_type: 'ktp', street_address: 'DEV Lane', province_code: 'DEV-PROVINCE-01' });
  assert.deepEqual(Object.keys(address), ['street_address', 'province_code', 'city_code', 'district_code', 'village_code', 'postal_code', 'same_as_ktp']);
  assert.equal(address.province_code, 'DEV-PROVINCE-01');
  assert.equal(address.same_as_ktp, false);
});

test('attendance loads today and own month history through Node only', async () => {
  const today = { date: '2026-10-06', timezone: 'Asia/Jakarta', first_in: null, last_out: null, status: null, shift_name: null };
  const { client, calls } = mockedClient({
    '/api/me/attendance/today': { body: today }, '/api/me/attendance/history': { body: { items: [] } },
  });
  assert.deepEqual(await loadAttendance(client), { today, items: [], start: '2026-10-01', end: '2026-10-06' });
  assert.deepEqual(calls.map(call => call.path), ['/api/me/attendance/today', '/api/me/attendance/history']);
  assert.match(calls[1].url, /start=2026-10-01&end=2026-10-06/);
  const view = renderToStaticMarkup(createElement(StandaloneAttendance, { onAuthError() {} }));
  assert.match(view, /Kehadiran Hari Ini/); assert.match(view, /Memuat kehadiran/);
});

test('attendance today/history/error render and action callbacks retain valid button states', () => {
  const props = { today: { date: '2026-10-06', timezone: 'Asia/Jakarta', first_in: '2026-10-06T01:00:00Z', last_out: null, status: 'present', shift_name: 'DEV Shift' },
    items: [{ attendance_date: '2026-10-06', first_in: '2026-10-06T01:00:00Z', last_out: null, status: 'present', shift_name: 'DEV Shift' }],
    loading: false, busy: false, error: '', start: '2026-10-01', end: '2026-10-06', onRange() {}, onReload() {}, onPunch() {} };
  const html = renderToStaticMarkup(createElement(AttendanceView, props));
  assert.match(html, /DEV Shift/); assert.match(html, /08[.:]00[.:]00/); assert.match(html, /Riwayat Kehadiran/);
  assert.match(html, /disabled="">Check In/); assert.doesNotMatch(html, /disabled="">Check Out/);
  const error = attendanceMessage(new AuthApiError('OUTSIDE_GEOFENCE', 422));
  assert.match(renderToStaticMarkup(createElement(AttendanceView, { ...props, error })), /role="alert"/);
  assert.match(error, /di luar radius/);
  assert.match(renderToStaticMarkup(createElement(AttendanceView, { ...props, today: { ...props.today, last_out: '2026-10-06T02:00:00Z' } })), /disabled="">Check Out/);
  // "Absensi Saya" already shows the V17 period summary and grid; the today-only view must not repeat them.
  const todayOnly = renderToStaticMarkup(createElement(AttendanceView, { ...props, todayOnly: true }));
  assert.match(todayOnly, /Kehadiran Hari Ini/); assert.match(todayOnly, /DEV Shift/); assert.match(todayOnly, />Check In</);
  assert.doesNotMatch(todayOnly, /Ringkasan kehadiran|Riwayat Kehadiran|Total kehadiran|attendance-horizontal/);
});

test('check-in/out send geolocation only and use protected Node requests', async () => {
  const { client, calls } = mockedClient({ '/api/auth/login': { body: { access_token: 'attendance-access', user: profile } },
    '/api/me/attendance/check-in': { body: { saved: true } }, '/api/me/attendance/check-out': { body: { saved: true } } });
  await client.login('dev.employee', 'test-only');
  let options;
  const location = await attendanceLocation({ getCurrentPosition(success, _failure, opts) { options = opts;
    success({ coords: { latitude: 0, longitude: 0, accuracy: 10 } }); } }, 'desktop');
  assert.deepEqual(options, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  await client.punchAttendance('check-in', location); await client.punchAttendance('check-out', location);
  for (const call of calls.slice(1)) {
    assert.equal(call.init.method, 'POST'); assert.equal(call.init.headers.get('Authorization'), 'Bearer attendance-access');
    assert.deepEqual(JSON.parse(call.init.body), { latitude: 0, longitude: 0, accuracy_m: 10, device_class: 'desktop' });
  }
  await assert.rejects(attendanceLocation(undefined, 'desktop'), /LOCATION_UNAVAILABLE/);
  await assert.rejects(attendanceLocation({ getCurrentPosition(_success, failure) { failure(); } }, 'mobile'), /LOCATION_DENIED/);
});

test('attendance 401 refreshes once and retries without losing the punch payload', async () => {
  let count = 0;
  const { client, calls } = mockedClient({ '/api/auth/refresh': { body: { access_token: 'fresh-attendance' } },
    '/api/me/attendance/check-in': () => ++count === 1 ? { status: 401, body: { error: 'UNAUTHORIZED' } } : { body: { saved: true } } });
  const location = { latitude: 0, longitude: 0, accuracy_m: 10, device_class: 'desktop' };
  assert.deepEqual(await client.punchAttendance('check-in', location), { saved: true });
  assert.deepEqual(calls.map(call => call.path), ['/api/me/attendance/check-in', '/api/auth/refresh', '/api/me/attendance/check-in']);
  assert.equal(calls[0].init.body, calls[2].init.body);
  assert.equal(calls[2].init.headers.get('Authorization'), 'Bearer fresh-attendance');
});

test('standalone attendance contains no Supabase calls and keeps the legacy feature flag', () => {
  const view = readFileSync(new URL('../src/features/attendance/StandaloneAttendance.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(view, /supabase|\.rpc\(|\.from\(/i);
  const page = readFileSync(new URL('../app/page.tsx', import.meta.url), 'utf8');
  assert.match(page, /VITE_STANDALONE_AUTH/);
  const nav = renderToStaticMarkup(createElement(StandaloneNavigation, { user: profile, current: 'attendance', onNavigate() {} }));
  assert.match(nav, /Profil Saya/); assert.match(nav, /Kehadiran/); assert.doesNotMatch(nav, /Karyawan/);
});

function mockedClient(handlers) {
  const calls = [];
  const fetcher = async (url, init) => {
    const path = new URL(url).pathname;
    calls.push({ path, url, init });
    const handler = handlers[path];
    const result = typeof handler === 'function' ? handler(calls, init) : handler;
    return new Response(result.body === undefined ? null : JSON.stringify(result.body),
      { status: result.status ?? 200, headers: { 'Content-Type': 'application/json' } });
  };
  return { client: new StandaloneAuthClient('http://localhost:3000', fetcher), calls };
}

test('login sends identifier and password, then /me uses in-memory Bearer token', async () => {
  const { client, calls } = mockedClient({
    '/api/auth/login': { body: { access_token: 'access-1', user: profile } },
    '/api/auth/me': { body: { user: profile } },
  });
  assert.deepEqual(await client.login('username', 'password'), profile);
  assert.deepEqual(await client.getMe(), profile);
  assert.deepEqual(JSON.parse(calls[0].init.body), { identifier: 'username', password: 'password' });
  assert.equal(calls[0].init.credentials, 'include');
  assert.equal(calls[1].init.headers.get('Authorization'), 'Bearer access-1');
  assert.equal(client.hasAccessToken, true);
});

test('successful DELETE with an empty 200 response does not report a client error', async () => {
  const { client, calls } = mockedClient({ '/api/recruitment/candidates/test-id': { status: 200 } });
  assert.equal(await client.requestOperation('/api/recruitment/candidates/test-id', 'DELETE'), undefined);
  assert.equal(calls[0].init.method, 'DELETE');
});

test('invalid credentials, MFA and invited errors retain server codes', async () => {
  for (const [code, status] of [['INVALID_CREDENTIALS', 401], ['MFA_REQUIRED', 403], ['INVITED_LOGIN_PENDING_REVIEW', 403]]) {
    const { client } = mockedClient({ '/api/auth/login': { status, body: { error: code } } });
    await assert.rejects(client.login('user', 'wrong'), (error) => error instanceof AuthApiError && error.code === code);
  }
});

test('restore refreshes via cookie then loads /me', async () => {
  const { client, calls } = mockedClient({
    '/api/auth/refresh': { body: { access_token: 'restored' } },
    '/api/auth/me': { body: { user: profile } },
  });
  assert.deepEqual(await client.restore(), profile);
  assert.deepEqual(calls.map(({ path }) => path), ['/api/auth/refresh', '/api/auth/me']);
  assert.equal(calls[1].init.headers.get('Authorization'), 'Bearer restored');
});

test('401 refreshes once and retries, then stops on another 401', async () => {
  let meCount = 0;
  const { client, calls } = mockedClient({
    '/api/auth/login': { body: { access_token: 'expired', user: profile } },
    '/api/auth/refresh': { body: { access_token: 'fresh' } },
    '/api/auth/me': () => ++meCount === 1
      ? { status: 401, body: { error: 'UNAUTHORIZED' } }
      : { body: { user: profile } },
  });
  await client.login('user', 'password');
  assert.deepEqual(await client.getMe(), profile);
  assert.deepEqual(calls.map(({ path }) => path), ['/api/auth/login', '/api/auth/me', '/api/auth/refresh', '/api/auth/me']);
  assert.equal(calls[3].init.headers.get('Authorization'), 'Bearer fresh');

  const failure = mockedClient({
    '/api/auth/login': { body: { access_token: 'expired', user: profile } },
    '/api/auth/refresh': { body: { access_token: 'also-expired' } },
    '/api/auth/me': { status: 401, body: { error: 'UNAUTHORIZED' } },
  });
  await failure.client.login('user', 'password');
  await assert.rejects(failure.client.getMe(), AuthApiError);
  assert.equal(failure.calls.filter(({ path }) => path === '/api/auth/refresh').length, 1);
});

test('failed refresh clears memory; logout calls API and clears memory', async () => {
  const { client } = mockedClient({ '/api/auth/refresh': { status: 401, body: { error: 'UNAUTHORIZED' } } });
  await assert.rejects(client.restore(), AuthApiError);
  assert.equal(client.hasAccessToken, false);
  const second = mockedClient({
    '/api/auth/login': { body: { access_token: 'temporary', user: profile } },
    '/api/auth/logout': { status: 204 },
  });
  await second.client.login('user', 'password');
  await second.client.logout();
  assert.equal(second.client.hasAccessToken, false);
  assert.equal(second.calls.at(-1).path, '/api/auth/logout');
});

test('required password completion clears token and returns to login contract', async () => {
  const { client, calls } = mockedClient({
    '/api/auth/login': { body: { access_token: 'temporary', user: { ...profile, must_change_password: true } } },
    '/api/auth/change-required-password': { body: { login_required: true } },
  });
  const user = await client.login('user', 'password');
  assert.equal(user.must_change_password, true);
  await client.changeRequiredPassword('NewStrongPassword1!');
  assert.equal(client.hasAccessToken, false);
  assert.deepEqual(JSON.parse(calls[1].init.body), { new_password: 'NewStrongPassword1!' });
});

test('client never uses browser storage', async () => {
  const priorLocal = globalThis.localStorage;
  const priorSession = globalThis.sessionStorage;
  globalThis.localStorage = { setItem: () => { throw Error('localStorage used'); } };
  globalThis.sessionStorage = { setItem: () => { throw Error('sessionStorage used'); } };
  try {
    const { client } = mockedClient({ '/api/auth/login': { body: { access_token: 'memory-only', user: profile } } });
    await client.login('user', 'password');
  } finally {
    globalThis.localStorage = priorLocal;
    globalThis.sessionStorage = priorSession;
  }
});

test('configuration failure stops before fetch and identifies the error', async () => {
  let calls = 0;
  const client = new StandaloneAuthClient('http://localhost:3001/extra', async () => {
    calls++;
    throw Error('unexpected fetch');
  });
  await assert.rejects(client.login('dummy', 'dummy'), AuthConfigurationError);
  assert.equal(calls, 0);
  assert.equal(client.apiOrigin, null);
});

test('empty API URL uses the browser origin for same-origin requests', async () => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {
    configurable: true, value: { location: { origin: 'https://ass.example.test:8443' } },
  });
  try {
    const calls = [];
    const client = new StandaloneAuthClient('', async (url, init) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ access_token: 'same-origin', user: profile }), {
        headers: { 'Content-Type': 'application/json' },
      });
    });
    assert.equal(client.apiOrigin, 'https://ass.example.test:8443');
    assert.equal(standaloneAuthClient.apiOrigin, 'https://ass.example.test:8443');
    assert.deepEqual(await client.login('user', 'password'), profile);
    assert.equal(calls[0].url, 'https://ass.example.test:8443/api/auth/login');
    assert.equal(calls[0].init.credentials, 'include');
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
    else delete globalThis.window;
  }
});

test('explicit API URL takes precedence over the browser origin', async () => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {
    configurable: true, value: { location: { origin: 'https://ass.example.test' } },
  });
  try {
    const calls = [];
    const client = new StandaloneAuthClient('https://api.example.test:9443', async (url) => {
      calls.push(url);
      return new Response(JSON.stringify({ ok: true }), {
        headers: { 'Content-Type': 'application/json' },
      });
    });
    assert.equal(client.apiOrigin, 'https://api.example.test:9443');
    assert.deepEqual(await client.requestPublic('/api/status'), { ok: true });
    assert.deepEqual(calls, ['https://api.example.test:9443/api/status']);
    assert.equal(new StandaloneAuthClient('/api').apiOrigin, null);
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
    else delete globalThis.window;
  }
});

test('network failure is distinct from HTTP errors', async () => {
  let calls = 0;
  const client = new StandaloneAuthClient('http://localhost:3001', async () => {
    calls++;
    throw new TypeError('Failed to fetch');
  });
  await assert.rejects(client.login('dummy', 'dummy'), AuthNetworkError);
  assert.equal(calls, 1);
  assert.equal(client.apiOrigin, 'http://localhost:3001');

  const backend = mockedClient({ '/api/auth/login': { status: 503, body: { error: 'AUTH_NOT_CONFIGURED' } } });
  await assert.rejects(backend.client.login('dummy', 'dummy'),
    (error) => error instanceof AuthApiError && error.status === 503 && error.code === 'AUTH_NOT_CONFIGURED');
});

test('default browser fetch retains its required global receiver', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = function (url, init) {
    assert.equal(this, globalThis);
    assert.equal(url, 'http://localhost:3001/api/auth/login');
    assert.equal(init.method, 'POST');
    calls++;
    return Promise.resolve(new Response(JSON.stringify({ error: 'INVALID_CREDENTIALS' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    }));
  };
  try {
    const client = new StandaloneAuthClient('http://localhost:3001');
    await assert.rejects(client.login('dummy', 'dummy'),
      (error) => error instanceof AuthApiError && error.status === 401);
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

const employeeProfile = { account: { user_id: profile.id, email: profile.email,
  status: 'active', roles: profile.roles }, employee: {
  employee_id: 'employee-id', employee_no: 'EMP-1', full_name: 'Test User',
  company: 'Company', department: 'Department', division: 'Division',
  position: 'Position', work_location: 'Office', work_email: 'work@example.test',
  phone: null, employment_status: 'active',
}, addresses: [{ address_type: 'domicile', street_address: 'Main Street',
  village: null, district: null, city: 'City', province: 'Province', postal_code: null }] };

test('loads the ESS profile from the Node API after authentication', async () => {
  const { client, calls } = mockedClient({
    '/api/auth/login': { body: { access_token: 'access-1', user: profile } },
    '/api/auth/me': { body: { user: profile } },
    '/api/me/profile': { body: employeeProfile },
  });
  await client.login('username', 'dummy');
  await client.getMe();
  assert.deepEqual(await client.getProfile(), employeeProfile);
  assert.deepEqual(calls.map(({ path }) => path),
    ['/api/auth/login', '/api/auth/me', '/api/me/profile']);
  assert.equal(calls[2].init.headers.get('Authorization'), 'Bearer access-1');
  const source = readFileSync(new URL('../src/layouts/StandaloneAuthShell.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /supabase/i);
});

test('profile facts render core fields and tolerate missing optional values', () => {
  const facts = profileFacts(employeeProfile);
  assert.ok(facts.some(({ label, value }) => label === 'Jabatan' && value === 'Position'));
  assert.ok(facts.some(({ label, value }) => label === 'Telepon' && value === 'Belum tersedia'));
  assert.equal(addressSummary(employeeProfile.addresses[0]), 'Main Street, City, Province');
  assert.equal(addressSummary({ address_type: 'ktp' }), 'Belum tersedia');
  assert.ok(profileFacts({ ...employeeProfile, employee: null })
    .every(({ value }) => value === 'Belum tersedia'));
  const html = renderToStaticMarkup(createElement(StandaloneProfileView, { profile: employeeProfile }));
  assert.match(html, /Data pribadi &amp; pekerjaan/);
  assert.match(html, /profile-identity-card/);
  assert.match(html, /profile-facts/);
  assert.match(html, /Jabatan/);
  assert.match(html, /Position/);
  assert.match(html, /Belum tersedia/);
  assert.match(html, /Main Street, City, Province/);
  assert.doesNotMatch(html, /bank_account|salary|npwp/i);
  const unlinked = renderToStaticMarkup(createElement(StandaloneProfileView, {
    profile: { ...employeeProfile, employee: null, addresses: [] },
  }));
  assert.match(unlinked, /belum terhubung/);
});

test('profile 401 refreshes and retries once, then logout still clears the session', async () => {
  let profileCalls = 0;
  const { client, calls } = mockedClient({
    '/api/auth/login': { body: { access_token: 'expired', user: profile } },
    '/api/auth/refresh': { body: { access_token: 'fresh' } },
    '/api/me/profile': () => ++profileCalls === 1
      ? { status: 401, body: { error: 'UNAUTHORIZED' } }
      : { body: employeeProfile },
    '/api/auth/logout': { status: 204 },
  });
  await client.login('username', 'dummy');
  assert.deepEqual(await client.getProfile(), employeeProfile);
  assert.equal(calls.filter(({ path }) => path === '/api/auth/refresh').length, 1);
  assert.equal(calls.at(-1).init.headers.get('Authorization'), 'Bearer fresh');
  await client.logout();
  assert.equal(client.hasAccessToken, false);
  assert.equal(calls.at(-1).path, '/api/auth/logout');
});

const directoryEmployee = { id: 'employee-id', employee_no: 'EMP-1', full_name: 'Test Person',
  status: 'active', company_id: 'company-id', company: 'Company', department_id: 'department-id',
  department: 'Department', division_id: 'division-id', division: 'Division',
  position_id: 'position-id', position: 'Position', work_location_id: null,
  work_location: null, employment_type_id: null, employment_type: null };
const references = { companies: [{ id: 'company-id', name: 'Company' }],
  departments: [{ id: 'department-id', company_id: 'company-id', name: 'Department' }],
  divisions: [{ id: 'division-id', department_id: 'department-id', name: 'Division' }],
  positions: [{ id: 'position-id', division_id: 'division-id', name: 'Position' }],
  'work-locations': [], 'employment-types': [] };

test('directory and references load from Node with validated filter parameters', async () => {
  const admin = { ...profile, roles: [{ role: 'function_admin', function_code: 'HCGA' }] };
  const { client, calls } = mockedClient({
    '/api/auth/login': { body: { access_token: 'access-1', user: admin } },
    '/api/employees': { body: { items: [directoryEmployee], total: 1, page: 2, page_size: 10 } },
    '/api/reference/companies': { body: { items: references.companies } },
  });
  await client.login('admin', 'dummy');
  const result = await client.getDirectory({ search: 'Test Person', company_id: 'company-id',
    status: 'active', page: 2, page_size: 10 });
  assert.equal(result.items[0].full_name, 'Test Person');
  const url = new URL(calls[1].url);
  assert.equal(url.origin, 'http://localhost:3000');
  assert.equal(url.pathname, '/api/employees');
  assert.equal(url.searchParams.get('search'), 'Test Person');
  assert.equal(url.searchParams.get('company_id'), 'company-id');
  assert.equal(url.searchParams.get('page'), '2');
  assert.equal(calls[1].init.headers.get('Authorization'), 'Bearer access-1');
  assert.deepEqual(await client.getReference('companies'), references.companies);
  assert.deepEqual(calls.map(({ path }) => path),
    ['/api/auth/login', '/api/employees', '/api/reference/companies']);
  const shell = readFileSync(new URL('../src/layouts/StandaloneAuthShell.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(shell, /supabase/i);
});

test('directory 401 refreshes once and 403 remains an authorization error', async () => {
  let reads = 0;
  const { client, calls } = mockedClient({
    '/api/auth/login': { body: { access_token: 'expired', user: profile } },
    '/api/auth/refresh': { body: { access_token: 'fresh' } },
    '/api/employees': () => ++reads === 1
      ? { status: 401, body: { error: 'UNAUTHORIZED' } }
      : { status: 403, body: { error: 'FORBIDDEN' } },
  });
  await client.login('user', 'dummy');
  await assert.rejects(client.getDirectory({ page: 1, page_size: 20 }),
    (error) => error instanceof AuthApiError && error.status === 403 && error.code === 'FORBIDDEN');
  assert.equal(calls.filter(({ path }) => path === '/api/auth/refresh').length, 1);
  assert.equal(calls.at(-1).init.headers.get('Authorization'), 'Bearer fresh');
});

test('directory renders rows and empty/error/denied states without private fields', () => {
  const base = { query: { page: 1, page_size: 20 }, references, loading: false,
    error: '', denied: false, onChange: () => {}, onPage: () => {}, onRetry: () => {} };
  const rowHtml = renderToStaticMarkup(createElement(StandaloneEmployeeDirectory, {
    ...base, data: { items: [directoryEmployee], total: 1, page: 1, page_size: 20 },
  }));
  assert.match(rowHtml, /Test Person/);
  assert.match(rowHtml, /Company/);
  assert.match(rowHtml, /Position/);
  assert.doesNotMatch(rowHtml, /bank|salary|npwp|bpjs|password/i);
  const emptyHtml = renderToStaticMarkup(createElement(StandaloneEmployeeDirectory, {
    ...base, data: { items: [], total: 0, page: 1, page_size: 20 },
  }));
  assert.match(emptyHtml, /Tidak ada karyawan/);
  const errorHtml = renderToStaticMarkup(createElement(StandaloneEmployeeDirectory,
    { ...base, data: null, error: 'Layanan gagal' }));
  assert.match(errorHtml, /Layanan gagal/);
  const deniedHtml = renderToStaticMarkup(createElement(StandaloneEmployeeDirectory,
    { ...base, data: null, denied: true }));
  assert.match(deniedHtml, /Akses direktori/);
});

test('navigation exposes Karyawan only for HCGA or Super Admin', () => {
  const admin = { ...profile, roles: [{ role: 'function_admin', function_code: 'HCGA' }] };
  const director = { ...profile, roles: [{ role: 'function_admin', function_code: 'DIRECTOR' }] };
  assert.equal(canViewDirectory(admin), true);
  assert.equal(canViewDirectory(director), false);
  assert.equal(canViewDirectory(profile), false);
  const adminHtml = renderToStaticMarkup(createElement(StandaloneNavigation,
    { user: admin, current: 'landing', onNavigate: () => {} }));
  assert.match(adminHtml, /Profil Saya/);
  assert.match(adminHtml, /Karyawan/);
  const employeeHtml = renderToStaticMarkup(createElement(StandaloneNavigation,
    { user: profile, current: 'landing', onNavigate: () => {} }));
  assert.doesNotMatch(employeeHtml, /Karyawan/);
});
