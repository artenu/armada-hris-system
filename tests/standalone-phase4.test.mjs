import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { phase4Screens } from '../app/modules/payroll/navigation.ts';
import { groupNavigation } from '../app/shared/legacyNavigation.ts';

const caps = { hcga: false, director: false, employee_linked: true };
test('financial menu follows legacy roles and explicit report grants', () => {
  assert.deepEqual(phase4Screens(caps), [['payslip', 'Slip Gaji']]);
  assert.deepEqual(phase4Screens(caps, ['PPH21']), [['payslip', 'Slip Gaji'], ['payrollReport', 'Laporan Payroll']]);
  assert.deepEqual(phase4Screens({ ...caps, hcga: true }).map(([, label]) => label), ['Payroll', 'Kasbon & Deposit', 'Slip Gaji', 'Laporan Payroll']);
  assert.deepEqual(phase4Screens({ ...caps, director: true }).map(([, label]) => label), ['Slip Gaji', 'Laporan Payroll']);
  const menu = groupNavigation(phase4Screens({ ...caps, hcga: true }).map(([, label]) => label), true);
  assert.deepEqual(menu.groups.find((group) => group.key === 'keu')?.items, ['Payroll', 'Kasbon & Deposit', 'Slip Gaji', 'Laporan Payroll']);
});

test('Phase 4 standalone modules contain no direct Supabase access', () => {
  const roots = ['app/modules/payroll', 'app/modules/deposits'];
  function files(directory) { return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => entry.isDirectory() ? files(join(directory, entry.name)) : [join(directory, entry.name)]); }
  for (const root of roots) for (const file of files(root).filter((name) => /\.(ts|tsx)$/.test(name))) {
    const source = readFileSync(file, 'utf8');
    assert.doesNotMatch(source, /supabase\.(rpc|from|auth|storage)/i, file);
    assert.doesNotMatch(source, /@supabase\/supabase-js/i, file);
  }
});
