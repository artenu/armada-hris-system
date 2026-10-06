import assert from 'node:assert/strict';
import { test } from 'node:test';
import { StandaloneAuthClient, AuthApiError, AuthConfigurationError, AuthNetworkError } from '../app/auth/apiClient.ts';
import { profileFacts, addressSummary } from '../app/auth/profileFacts.ts';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StandaloneProfileView } from '../app/auth/StandaloneProfileView.ts';
import { StandaloneEmployeeDirectory } from '../app/auth/StandaloneEmployeeDirectory.ts';
import { StandaloneNavigation, canViewDirectory } from '../app/auth/StandaloneNavigation.ts';

const profile = { id: 'test-user', full_name: 'Test User', email: 'test@example.test',
  status: 'active', employee_id: null, must_change_password: false,
  mfa_required: false, roles: [{ role: 'employee' }] };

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
  const source = readFileSync(new URL('../app/auth/StandaloneAuthShell.tsx', import.meta.url), 'utf8');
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
  const html = renderToStaticMarkup(createElement(StandaloneProfileView, {
    linked: true, facts, account: employeeProfile.account,
    addresses: [{ label: 'Domisili', summary: addressSummary(employeeProfile.addresses[0]) }],
  }));
  assert.match(html, /Jabatan/);
  assert.match(html, /Position/);
  assert.match(html, /Belum tersedia/);
  assert.match(html, /Main Street, City, Province/);
  assert.doesNotMatch(html, /bank_account|salary|npwp/i);
  const unlinked = renderToStaticMarkup(createElement(StandaloneProfileView, {
    linked: false, facts: [], addresses: [], account: employeeProfile.account,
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
  const shell = readFileSync(new URL('../app/auth/StandaloneAuthShell.tsx', import.meta.url), 'utf8');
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
