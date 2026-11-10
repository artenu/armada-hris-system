import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { StandaloneAuthClient, AuthApiError } from '../src/lib/api/client.ts';
import { recruitmentApi, candidatePublicApi } from '../src/features/recruitment/api/recruitment.ts';
import { PAULI_BASE, PAULI_ROWS, itemsForModule, pauliDigits } from '../src/features/recruitment/testModuleContent.ts';
import { hcgaApi } from '../src/lib/api/hcga.ts';
import { inventoryApi } from '../src/features/inventory/api/inventory.ts';
import { trainingApi } from '../src/lib/api/training.ts';
import { travelApi } from '../src/features/travel/api/travel.ts';
import { toResult, apiError } from '../src/lib/api/result.ts';
import { phase2Screens } from '../src/layouts/navigation/phase2Screens.ts';

const id = '00000000-0000-4000-8000-000000000001';
const token = 'a'.repeat(40);
function mocked(handler = () => ({ body: { ok: true } })) {
  const calls = [];
  const client = new StandaloneAuthClient('http://localhost:3001', async (url, init) => {
    calls.push({ url, init, path: new URL(url).pathname + new URL(url).search });
    const result = handler(url, init, calls);
    return new Response(JSON.stringify(result.body), { status: result.status ?? 200, headers: { 'Content-Type': 'application/json' } });
  });
  return { client, calls };
}
const json = call => call.init.body ? JSON.parse(call.init.body) : undefined;

test('Pauli runner uses the same 40 by 30 digit grid as the SQL scorer', () => {
  const sql = readFileSync(new URL('../../armada-single-system-be/database/migrations/034_recruitment_disc_pauli_tests.sql', import.meta.url), 'utf8');
  const source = sql.match(/v_pauli_base int\[\] := array\[([\d,\s]+)\]/);
  assert.ok(source);
  const base = source[1].split(',').map(value => Number(value.trim()));
  assert.deepEqual([...PAULI_BASE], base);
  const rows = itemsForModule('pauli');
  assert.equal(rows.length, PAULI_ROWS);
  assert.equal(rows.reduce((count, row) => count + row.digits.length - 1, 0), 1160);
  for (let row = 0; row < PAULI_ROWS; row++) {
    assert.deepEqual(pauliDigits(row), Array.from({ length: 30 }, (_, col) => base[(row * 7 + col * 3 + col) % base.length]));
  }
});

test('Recruitment uses purpose-built HCGA routes with explicit methods and no function names', async () => {
  const { client, calls } = mocked();
  const api = recruitmentApi(client);
  await api.workspace(); await api.reference('positions'); await api.regions('cities', '31');
  await api.saveRequisition(null, { position_title: 'DEV' }); await api.saveRequisition(id, { position_title: 'DEV' });
  await api.verifyRequisition(id); await api.closeRequisition(id, null);
  await api.saveCandidate(null, { candidate_name: 'DEV' }); await api.deleteCandidate(id);
  await api.startInterview(id, { interview_date: '2026-10-06' }); await api.saveScore(id, { score: 4 });
  await api.finalizeInterview(id, { recommendation: 'direkomendasikan' }); await api.respondOffer(id, 'menerima');
  await api.recruit(id, { employee_no: 'DEV-1' });
  assert.deepEqual(calls.map(call => `${call.init.method ?? 'GET'} ${call.path}`), [
    'GET /api/recruitment/workspace', 'GET /api/recruitment/reference/positions', 'GET /api/recruitment/regions/cities?parent=31',
    'POST /api/recruitment/requisitions', `PUT /api/recruitment/requisitions/${id}`, `POST /api/recruitment/requisitions/${id}/verify`,
    `POST /api/recruitment/requisitions/${id}/close`, 'POST /api/recruitment/candidates', `DELETE /api/recruitment/candidates/${id}`,
    `POST /api/recruitment/candidates/${id}/interviews`, `PUT /api/recruitment/interview-scores/${id}`, `POST /api/recruitment/interviews/${id}/finalize`,
    `POST /api/recruitment/offering-letters/${id}/response`, `POST /api/recruitment/candidates/${id}/recruit`]);
  assert.deepEqual(json(calls[6]), { note: null });
  for (const call of calls) {
    assert.doesNotMatch(call.url, /rpc|hcga_|get_|save_/);
    assert.equal(call.init.credentials, 'include');
  }
});

test('candidate links are anonymous: no bearer token, no cookies, token-scoped paths only', async () => {
  const { client, calls } = mocked(url => ({ body: url.endsWith('/api/auth/login') ? { access_token: 'access-1', user: {} } : { ok: true } }));
  await client.login('dev', 'password-is-irrelevant');
  assert.equal(client.hasAccessToken, true);
  calls.length = 0;
  const api = candidatePublicApi(token, client);
  await api.selfFillForm(); await api.submitSelfFill({ consent: true }); await api.regions('provinces');
  await api.testSession(); await api.testModule('eq'); await api.submitTestModule('eq', { 'eq-1': 4 });
  assert.deepEqual(calls.map(call => call.path), [
    `/api/public/candidate/self-fill/${token}`, `/api/public/candidate/self-fill/${token}`, `/api/public/candidate/self-fill/${token}/regions/provinces`,
    `/api/public/candidate/tests/${token}`, `/api/public/candidate/tests/${token}/modules/eq`, `/api/public/candidate/tests/${token}/modules/eq`]);
  for (const call of calls) {
    assert.equal(call.init.credentials, 'omit');
    assert.equal(call.init.headers.get('Authorization'), null);
  }
  assert.deepEqual(json(calls[5]), { answers: { 'eq-1': 4 } });
});

test('HCGA, Inventory, Training and Travel map to their domain namespaces', async () => {
  const { client, calls } = mocked();
  await hcgaApi(client).saveHandoverDraft(null, { kind: 'barang' }); await hcgaApi(client).finalizeHandover(id);
  await hcgaApi(client).cancelHandover(id, 'DEV reason'); await hcgaApi(client).deleteHandover(id);
  await inventoryApi(client).workspace(false); await inventoryApi(client).workspace(true);
  await inventoryApi(client).assign(id, id); await inventoryApi(client).verify(id, { note: null });
  await trainingApi(client).addParticipants(id, [id]); await trainingApi(client).updateAttendance(id, 'attended'); await trainingApi(client).materialLink(id);
  await travelApi(client).createTrip({ trip_type: 'LOKAL' }); await travelApi(client).decideTrip(id, 'approved', {});
  await travelApi(client).decideCashAdvance(id, 'disbursed'); await travelApi(client).decideReimbursement(id, 'rejected'); await travelApi(client).approveEntertain(id);
  assert.deepEqual(calls.map(call => `${call.init.method ?? 'GET'} ${call.path}`), [
    'POST /api/me/handover-notes', `POST /api/me/handover-notes/${id}/finalize`, `POST /api/handover-notes/${id}/cancel`, `DELETE /api/hcga/handover-notes/${id}`,
    'GET /api/me/inventory', 'GET /api/inventory/workspace', `POST /api/inventory/assets/${id}/assign`, `POST /api/me/inventory/handovers/${id}/verify`,
    `POST /api/training/sessions/${id}/participants`, `PUT /api/training/participants/${id}/attendance`, `POST /api/training/materials/${id}/link`,
    'POST /api/me/travel/trips', `POST /api/travel/trips/${id}/approve`, `POST /api/travel/cash-advances/${id}/disburse`,
    `POST /api/travel/reimbursements/${id}/reject`, `POST /api/travel/reimbursements/${id}/director-approve`]);
  assert.deepEqual(json(calls[6]), { employee_id: id });
});

test('uploads go to Node as raw bytes with an encoded name; never to Supabase Storage', async () => {
  const { client, calls } = mocked(() => ({ body: { id } }));
  const file = new File([new Uint8Array([37, 80, 68, 70])], 'Materi DEV #1.pdf', { type: 'application/pdf' });
  const result = await trainingApi(client).uploadMaterial(id, file);
  assert.deepEqual(result, { data: { id }, error: null });
  assert.equal(calls[0].path, `/api/training/sessions/${id}/materials`);
  assert.equal(calls[0].init.headers.get('Content-Type'), 'application/octet-stream');
  assert.equal(calls[0].init.headers.get('X-File-Name'), encodeURIComponent('Materi DEV #1.pdf'));
  assert.equal(calls[0].init.headers.get('X-File-Type'), 'application/pdf');
  const photo = new File([new Uint8Array([1])], 'foto.jpg', { type: 'image/jpeg' });
  await travelApi(client).uploadReportPhoto(id, photo);
  assert.equal(calls[1].path, `/api/me/travel/trips/${id}/files`);
});

test('results keep the legacy {data,error} shape with business messages and code fallbacks', async () => {
  const { client } = mocked(() => ({ status: 422, body: { error: 'BUSINESS_RULE', message: 'Nominal Cash Advance minimum Rp 500.000' } }));
  const result = await travelApi(client).requestCashAdvance(id, { amount_requested: 1 });
  assert.deepEqual(result, { data: null, error: { code: 'BUSINESS_RULE', message: 'Nominal Cash Advance minimum Rp 500.000' } });
  assert.equal(apiError(new AuthApiError('DATA_IN_USE', 409)).message, 'Data masih dipakai data lain sehingga tidak dapat dihapus.');
  assert.equal(apiError(new AuthApiError('SOMETHING_NEW', 500)).message, 'Layanan belum tersedia. Silakan coba lagi.');
  assert.deepEqual(await toResult(Promise.resolve(5)), { data: 5, error: null });
});

test('Phase 2 menus follow server capabilities (UI convenience only)', () => {
  const phase2 = ['recruitment', 'hcga', 'handover', 'inventory', 'inventoryAdmin', 'training', 'trainingSelf', 'travel'];
  const names = caps => phase2Screens(caps).map(([screen]) => screen).filter(screen => phase2.includes(screen));
  assert.deepEqual(names(null), []);
  assert.deepEqual(names({ hcga: false, director: false, employee_linked: true }), ['handover', 'inventory', 'training', 'travel']);
  assert.deepEqual(names({ hcga: true, director: false, employee_linked: true }),
    ['recruitment', 'hcga', 'handover', 'inventory', 'inventoryAdmin', 'training', 'trainingSelf', 'travel']);
  assert.ok(!names({ hcga: false, director: true, employee_linked: true }).includes('inventoryAdmin'));
});

test('all migrated Phase 2 folders and entry points have zero direct Supabase calls', () => {
  const pattern = /supabase\s*\.\s*(rpc|from|auth|storage)|from\s+["'][./]*supabase["']/i;
  for (const folder of ['src/lib/api', 'src/features/recruitment', 'src/features/hcga', 'src/features/inventory', 'src/features/training', 'src/features/travel', 'src/layouts', 'src/lib']) {
    const root = new URL(`../${folder}/`, import.meta.url);
    for (const file of readdirSync(root)) if (/\.tsx?$/.test(file)) assert.doesNotMatch(readFileSync(new URL(file, root), 'utf8'), pattern, `${folder}/${file}`);
  }
  assert.doesNotMatch(readFileSync(new URL('../src/layouts/StandaloneAuthShell.tsx', import.meta.url), 'utf8'), pattern);
  for (const entry of ['biodata', 'test']) {
    const source = readFileSync(new URL(`../cpanel/rekrutmen/${entry}/main.tsx`, import.meta.url), 'utf8');
    assert.match(source, /VITE_STANDALONE_AUTH === "true"\s*\n\s*\? import\("\.\.\/\.\.\/\.\.\/src\/features\/recruitment\//);
  }
});
