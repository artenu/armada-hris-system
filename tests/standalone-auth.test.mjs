import assert from 'node:assert/strict';
import { test } from 'node:test';
import { StandaloneAuthClient, AuthApiError } from '../app/auth/apiClient.ts';

const profile = { id: 'test-user', full_name: 'Test User', email: 'test@example.test',
  status: 'active', employee_id: null, must_change_password: false,
  mfa_required: false, roles: [{ role: 'employee' }] };

function mockedClient(handlers) {
  const calls = [];
  const fetcher = async (url, init) => {
    const path = new URL(url).pathname;
    calls.push({ path, init });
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
