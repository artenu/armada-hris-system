import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { StandaloneAuthClient } from '../src/lib/api/client.ts';
import { endpoint, upsert } from '../src/lib/api/ops.ts';
import { fleetApi } from '../src/features/fleet/api/fleet.ts';
import { officeVehicleApi } from '../src/features/office-vehicle/api/officeVehicle.ts';
import { kpiApi } from '../src/lib/api/kpi.ts';
import { assessmentApi } from '../src/features/assessment/api/assessment.ts';
import { phase2Screens } from '../src/layouts/navigation/phase2Screens.ts';

const id = '00000000-0000-4000-8000-000000000001';
function mocked(handler = () => ({ body: { result: { ok: true } } })) {
  const calls = [];
  const client = new StandaloneAuthClient('http://localhost:3001', async (url, init) => {
    const parsed = new URL(url);
    calls.push({ url, init, path: parsed.pathname + parsed.search, method: init.method ?? 'GET', body: init.body && typeof init.body === 'string' ? JSON.parse(init.body) : undefined });
    const result = handler(url, init);
    return new Response(JSON.stringify(result.body), { status: result.status ?? 200, headers: { 'Content-Type': 'application/json' } });
  });
  return { client, calls };
}

test('operation endpoints fill path ids, strip p_ prefixes and unwrap { result }', async () => {
  const { client, calls } = mocked();
  const save = upsert(client, '/api/fleet/units');
  assert.deepEqual(await save({ p_id: null, p_unit: { plate_number: 'DEV 1' } }), { data: { ok: true }, error: null });
  await save({ p_id: id, p_unit: { plate_number: 'DEV 1' } });
  await endpoint(client, 'GET', '/api/fleet/service-workspace')({ p_unit_id: null, p_date_from: '2026-10-01', p_date_to: '' });
  await endpoint(client, 'GET', '/api/kpi/periods/:p_period_id/detail')({ p_period_id: id, p_employee_id: id });
  assert.deepEqual(calls.map(call => `${call.method} ${call.path}`), [
    'POST /api/fleet/units', `PUT /api/fleet/units/${id}`, 'GET /api/fleet/service-workspace?date_from=2026-10-01', `GET /api/kpi/periods/${id}/detail?employee_id=${id}`]);
  assert.deepEqual(calls[0].body, { unit: { plate_number: 'DEV 1' } });
  assert.deepEqual(calls[1].body, { unit: { plate_number: 'DEV 1' } });
  for (const call of calls) assert.doesNotMatch(call.url, /rpc|p_/);
});

test('KPI archive loads a locked period without an employee filter and creates periods via the HCGA route', async () => {
  const { client, calls } = mocked(() => ({ body: { result: { period: null, documents: [] } } }));
  // Locked periods are read whole; the SQL function narrows rows to what the caller may see.
  assert.deepEqual(await kpiApi(client).getKpiPeriodDetail({ p_period_id: id }), { data: { period: null, documents: [] }, error: null });
  await kpiApi(client).createKpiPeriod({ p_start: '2026-11-01', p_end: '2026-11-30', p_code: null });
  assert.deepEqual(calls.map(call => `${call.method} ${call.path}`), [`GET /api/kpi/periods/${id}/detail`, 'POST /api/kpi/periods']);
  assert.deepEqual(calls[1].body, { start: '2026-11-01', end: '2026-11-30', code: null });
});

test('domain clients map legacy calls to purpose-built routes', async () => {
  const { client, calls } = mocked();
  await fleetApi(client).setFleetAccessGrant({ p_employee_id: id, p_grant: true });
  await fleetApi(client).releaseUnitAssignment({ p_unit_id: id });
  await officeVehicleApi(client).endOfficeVehicleUsage({ p_usage_id: id, p_km_end: 10 });
  await kpiApi(client).saveKpiManagerScores({ p_review_id: id, p_scores: [], p_submit: true });
  await kpiApi(client).directorApproveKpi({ p_review_id: id, p_note: null });
  await assessmentApi(client).assessmentActionV2({ p_assessment_id: id, p_action: 'submit_setup', p_note: null });
  await assessmentApi(client).saveAssessmentFinding({ p_id: null, p_cycle_id: id, p_category: 'SOP' });
  assert.deepEqual(calls.map(call => `${call.method} ${call.path}`), [
    `PUT /api/fleet/access-grants/${id}`, `POST /api/fleet/units/${id}/release-assignment`, `POST /api/office-vehicles/usages/${id}/end`,
    `PUT /api/kpi/cycle-reviews/${id}/manager-scores`, `POST /api/kpi/reviews/${id}/director-approve`, `POST /api/assessments/${id}/actions`, 'POST /api/org-assessments/findings']);
  assert.deepEqual(calls[0].body, { grant: true });
  assert.deepEqual(calls[3].body, { scores: [], submit: true });
  assert.deepEqual(calls[6].body, { cycle_id: id, category: 'SOP' });
});

test('office photos upload through Node and drafts reuse the preview link once', async () => {
  const { client, calls } = mocked(url => ({ body: url.includes('/photos/link') ? { url: 'http://localhost:3001/api/files/x?token=link', expires_in: 300 }
    : { path: `${id}/body/pakai/depan/1_a.png`, url: 'http://localhost:3001/api/files/a?token=preview', expires_in: 300 } }));
  const api = officeVehicleApi(client);
  const file = new File([new Uint8Array([1])], 'a.png', { type: 'image/png' });
  const uploaded = await api.uploadPhoto(id, 'body/pakai/depan', file);
  assert.equal(calls[0].path, `/api/office-vehicles/${id}/photos/body.pakai.depan`);
  assert.equal(calls[0].init.headers.get('Content-Type'), 'application/octet-stream');
  assert.equal((await api.photoLink(uploaded.data.path)).data.url, 'http://localhost:3001/api/files/a?token=preview');
  assert.equal(calls.length, 1);
  assert.equal((await api.photoLink(uploaded.data.path)).data.url, 'http://localhost:3001/api/files/x?token=link');
  assert.deepEqual(calls[1].body, { path: uploaded.data.path });
  const fleet = fleetApi(client);
  await fleet.uploadDocument('UNIT', id, new File([new Uint8Array([37])], 'STNK.pdf', { type: 'application/pdf' }));
  await fleet.documentLink(id, true);
  assert.equal(calls[2].path, `/api/fleet/documents/files/UNIT/${id}`);
  assert.deepEqual(calls[3].body, { download: true });
});

test('Phase 3 menus follow fleet/HCGA/director capabilities', () => {
  const names = caps => phase2Screens(caps).map(([screen]) => screen);
  const employee = names({ hcga: false, director: false, employee_linked: true, fleet_view: false });
  assert.ok(employee.includes('kpiSelf') && employee.includes('officeVehicle') && !employee.includes('fleet') && !employee.includes('kpi'));
  assert.ok(names({ hcga: false, director: false, employee_linked: true, fleet_view: true }).includes('fleet'));
  const director = names({ hcga: false, director: true, employee_linked: true, fleet_view: true });
  assert.ok(director.includes('kpi') && director.includes('fleet') && !director.includes('kpiSelf'));
});

test('migrated Phase 3 folders have zero direct Supabase calls', () => {
  const pattern = /supabase\s*\.\s*(rpc|from|auth|storage)|from\s+["'][./]*supabase["']/i;
  for (const folder of ['src/features/fleet', 'src/features/office-vehicle', 'src/features/kpi', 'src/features/assessment', 'src/lib/api', 'src/layouts/navigation']) {
    const root = new URL(`../${folder}/`, import.meta.url);
    for (const file of readdirSync(root)) if (/\.tsx?$/.test(file)) assert.doesNotMatch(readFileSync(new URL(file, root), 'utf8'), pattern, `${folder}/${file}`);
  }
});
