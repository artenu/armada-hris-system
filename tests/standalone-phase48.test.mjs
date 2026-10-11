import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { v17Screens } from '../src/layouts/navigation/v17Screens.ts';
import { groupNavigation } from '../src/layouts/navigation/legacyNavigation.ts';
import { attendanceAdminApi } from '../src/features/attendance/api/attendanceAdmin.ts';
import { accountsApi } from '../src/features/accounts/api/accounts.ts';
import { tasksApi } from '../src/lib/api/tasks.ts';
import { announcementsApi } from '../src/features/announcements/api/announcements.ts';
import { essApi } from '../src/lib/api/ess.ts';
import { summarizeAttendanceRows, groupAttendanceByCategory } from '../src/features/dashboard/attendanceSummary.ts';

const base = { hcga: false, director: false, employee_linked: true };
const user = (roles) => ({ id: 'u', full_name: 'DEV', email: 'dev@example.test', status: 'active', employee_id: 'e', must_change_password: false, mfa_required: false, roles });

test('Phase 4.8 V17 screens follow the V17 navigation per role', () => {
  const labels = (caps, roles = [{ role: 'employee' }]) => v17Screens(caps, user(roles)).map(([, label]) => label);
  assert.deepEqual(labels(base), ['Penugasan', 'Pengumuman', 'Pengaturan']);
  assert.deepEqual(labels({ ...base, hcga: true }, [{ role: 'function_admin', function_code: 'HCGA' }]), ['Absensi', 'Penugasan', 'Pengumuman', 'Pengaturan']);
  assert.deepEqual(labels({ ...base, director: true }, [{ role: 'function_admin', function_code: 'DIRECTOR' }]), ['Organisasi', 'Penugasan', 'Pengumuman', 'Pengaturan']);
  assert.deepEqual(labels({ hcga: true, director: false, employee_linked: false }, [{ role: 'super_admin' }]), ['Absensi', 'Organisasi', 'Penugasan', 'Pengumuman', 'Akun']);
  assert.deepEqual(v17Screens(null, null), []);
  const groups = groupNavigation(['Beranda', 'Absensi', 'Organisasi', 'Penugasan', 'Pengumuman', 'Akun', 'Pengaturan'], true).groups;
  assert.deepEqual(groups.find(group => group.key === 'lain')?.items, ['Pengumuman', 'Akun', 'Pengaturan']);
  assert.deepEqual(groups.find(group => group.key === 'ops')?.items, ['Absensi', 'Penugasan']);
});

function recordingClient() {
  const calls = [];
  return { calls, apiOrigin: 'http://localhost:3005',
    requestOperation: async (path, method = 'GET', body) => { calls.push([method, path, body]); return { result: null }; },
    uploadOperation: async (path, file, name) => { calls.push(['UPLOAD', path, name]); return { attachment_token: 't', path: 'p' }; } };
}

test('Phase 4.8 clients bind each action to one fixed Node route and strip p_ prefixes', async () => {
  const client = recordingClient();
  const attendance = attendanceAdminApi(client);
  await attendance.daily({ p_from: '2026-09-26', p_to: '2026-10-25' });
  await attendance.manual({ p_employee_id: 'e', p_date: '2026-10-01', p_first_in: '08:00', p_last_out: null, p_status: 'present', p_reason: 'Lupa', p_duty_in: false, p_duty_out: false });
  await attendance.importRows({ p_rows: [{ employee_no: 'DEV-1' }] });
  await attendance.updateShift({ p_id: 's1', name: 'Pagi' });
  await accountsApi(client).setRole({ p_id: 'u1', role: 'director' });
  await accountsApi(client).temporaryPassword({ p_id: 'e1' });
  await tasksApi(client).progress({ p_task_id: 't1', status: 'review', progress: 100, note: null });
  await announcementsApi(client).create({ title: 'T', attachment_token: 'tok' });
  await essApi(client).savePreferences({ theme: 'ocean', compact_mode: false });
  assert.deepEqual(client.calls.map(([method, path]) => `${method} ${path}`), [
    'GET /api/attendance/admin/daily?from=2026-09-26&to=2026-10-25', 'POST /api/attendance/admin/manual', 'POST /api/attendance/admin/import',
    'PUT /api/attendance/admin/shifts/s1', 'PUT /api/accounts/u1/role', 'POST /api/accounts/employees/e1/temporary-password',
    'POST /api/me/tasks/t1/progress', 'POST /api/announcements', 'PUT /api/me/portal-preferences']);
  assert.deepEqual(client.calls[1][2], { employee_id: 'e', date: '2026-10-01', first_in: '08:00', last_out: null, status: 'present', reason: 'Lupa', duty_in: false, duty_out: false });
  assert.deepEqual(client.calls[2][2], { rows: [{ employee_no: 'DEV-1' }] });
  assert.equal(client.calls[5][2], undefined);
  assert.ok(!JSON.stringify(client.calls).includes('"p_'));
});

test('V17 attendance summaries use the official status, not raw late minutes (V17.30)', () => {
  const rows = [{ attendance_date: '2026-10-01', status: 'present', late_minutes: 4, early_leave_minutes: 0, employee_id: 'a', full_name: 'A' },
    { attendance_date: '2026-10-02', status: 'late', late_minutes: 15, early_leave_minutes: 10, employee_id: 'a', full_name: 'A' },
    { attendance_date: '2026-10-03', status: 'duty_outside', late_minutes: 0, early_leave_minutes: 0, employee_id: 'a', full_name: 'A' },
    { attendance_date: '2026-10-03', status: 'sick', late_minutes: 0, early_leave_minutes: 0, employee_id: 'b', full_name: 'B' }];
  assert.deepEqual(summarizeAttendanceRows(rows), { present: 1, late: 1, duty: 1, leave: 1, absent: 0, total: 3 });
  const groups = groupAttendanceByCategory(rows);
  assert.equal(groups.late[0].total_minutes, 15);
  assert.equal(groups.early[0].total_minutes, 10);
  assert.equal(groups.leave[0].employee_id, 'b');
});

test('Phase 4.8 standalone modules contain no direct Supabase access or realtime channels', () => {
  const roots = ['src/features/attendance', 'src/features/accounts', 'src/features/organization', 'src/features/tasks', 'src/features/announcements', 'src/features/settings', 'src/features/chat', 'src/features/employee', 'src/features/dashboard', 'src/hooks', 'src/layouts'];
  const singles = ['src/features/attendance/api/attendanceAdmin.ts', 'src/features/accounts/api/accounts.ts', 'src/lib/api/tasks.ts', 'src/features/announcements/api/announcements.ts', 'src/lib/api/ess.ts', 'src/features/employee/api/employeeProfile.ts', 'src/lib/legacyPrint.ts', 'src/layouts/navigation/v17Screens.ts'];
  function files(directory) { return readdirSync(directory, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? files(join(directory, entry.name)) : [join(directory, entry.name)]); }
  for (const file of [...roots.flatMap(root => files(root)), ...singles].filter(name => /\.(ts|tsx)$/.test(name))) {
    const source = readFileSync(file, 'utf8');
    assert.doesNotMatch(source, /supabase\.(rpc|from|auth|storage|channel)|removeChannel|@supabase\/supabase-js|supabase\.co/i, file);
  }
});

test('V17 sensitive identity fields stay in the HCGA full-profile client only', () => {
  const general = readFileSync('src/features/employee/api/employeeApi.ts', 'utf8');
  for (const field of ['npwp_number', 'bank_account_no', 'bpjs_health']) assert.doesNotMatch(general, new RegExp(field), field);
  const full = readFileSync('src/features/employee/api/employeeProfile.ts', 'utf8');
  assert.match(full, /\/api\/employees\/\$\{enc\(id\)\}\/full-profile/);
  for (const field of ['npwp_number', 'bank_account_no', 'bpjs_health']) assert.match(full, new RegExp(field), field);
});
