import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { phase4Screens } from '../src/features/payroll/navigation.ts';
import { groupNavigation } from '../src/layouts/navigation/legacyNavigation.ts';
import { periodActions } from '../src/features/payroll/components/periodActionRules.ts';

const caps = { hcga: false, director: false, employee_linked: true };
test('financial menu follows legacy roles and explicit report grants', () => {
  assert.deepEqual(phase4Screens(caps), [['payslip', 'Slip Gaji']]);
  assert.deepEqual(phase4Screens(caps, ['PPH21']), [['payslip', 'Slip Gaji'], ['payrollReport', 'Laporan Payroll']]);
  assert.deepEqual(phase4Screens({ ...caps, hcga: true }).map(([, label]) => label), ['Payroll', 'Kasbon & Deposit', 'Slip Gaji', 'Laporan Payroll']);
  assert.deepEqual(phase4Screens({ ...caps, director: true }).map(([, label]) => label), ['Slip Gaji', 'Laporan Eksekutif']);
  const menu = groupNavigation(phase4Screens({ ...caps, hcga: true }).map(([, label]) => label), true);
  assert.deepEqual(menu.groups.find((group) => group.key === 'keu')?.items, ['Payroll', 'Kasbon & Deposit', 'Slip Gaji', 'Laporan Payroll']);
});

test('Phase 4 standalone modules contain no direct Supabase access', () => {
  const roots = ['src/features/payroll', 'src/features/deposits'];
  function files(directory) { return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => entry.isDirectory() ? files(join(directory, entry.name)) : [join(directory, entry.name)]); }
  for (const root of roots) for (const file of files(root).filter((name) => /\.(ts|tsx)$/.test(name))) {
    const source = readFileSync(file, 'utf8');
    assert.doesNotMatch(source, /supabase\.(rpc|from|auth|storage)/i, file);
    assert.doesNotMatch(source, /@supabase\/supabase-js/i, file);
  }
});

test('period actions are hidden outside their valid payroll states', () => {
  assert.deepEqual(periodActions('draft', 'reviewing'), { cancelValidation: false, revise: true, deleteDraft: true, clone: true });
  assert.deepEqual(periodActions('calculated', 'reviewing'), { cancelValidation: true, revise: false, deleteDraft: false, clone: true });
  assert.deepEqual(periodActions('paid', 'reviewing'), { cancelValidation: false, revise: false, deleteDraft: false, clone: true });
  assert.equal(periodActions('cancelled', 'reviewing').clone, false);
  assert.equal(periodActions('revision', 'copied').revise, false);
});

test('financial and interview actions use fixed Node routes from the standalone UI', () => {
  const api = readFileSync('src/features/payroll/api/payroll.ts', 'utf8');
  const payroll = readFileSync('src/features/payroll/components/PayrollWorkspace.tsx', 'utf8');
  const recruitment = readFileSync('src/features/recruitment/InterviewEditDialog.tsx', 'utf8');
  for (const route of ['/api/payroll/runs/:p_run_id/draft', '/api/payroll/runs/:p_run_id/remove-employee',
    '/api/payroll/runs/:p_run_id/validation-choices', '/api/payroll/report-grants', '/api/payroll/director/accountability']) assert.ok(api.includes(route), route);
  assert.match(payroll, /PayrollPeriodActions/);
  assert.match(payroll, /PayrollEmployeeActions/);
  assert.match(payroll, /PayrollReportGrants/);
  assert.match(recruitment, /recruitment\.updateInterview/);
  assert.doesNotMatch(recruitment, /supabase\.(rpc|from|auth|storage|channel)/i);
});
