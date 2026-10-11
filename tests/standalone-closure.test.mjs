import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';
import { whatsappUrl } from '../src/lib/whatsappQr.ts';
import { presenceLabel, PRESENCE_HEARTBEAT_MS } from '../src/hooks/usePresenceHeartbeat.ts';

test('WhatsApp links normalize Indonesian numbers like V17', () => {
  assert.equal(whatsappUrl('0812-3456-7890'), 'https://wa.me/6281234567890');
  assert.equal(whatsappUrl('+62 812 3456 7890'), 'https://wa.me/6281234567890');
  assert.equal(whatsappUrl('6281234567890'), 'https://wa.me/6281234567890');
  assert.equal(whatsappUrl('81234567890'), 'https://wa.me/6281234567890');
  assert.equal(whatsappUrl(''), ''); assert.equal(whatsappUrl(null), ''); assert.equal(whatsappUrl('abc'), '');
});

test('the locally generated QR decodes to the WhatsApp destination', async () => {
  const url = whatsappUrl('0812-3456-7890');
  const png = PNG.sync.read(await QRCode.toBuffer(url, { width: 180, margin: 4, errorCorrectionLevel: 'M' }));
  const decoded = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
  assert.equal(decoded?.data, 'https://wa.me/6281234567890');
});

test('no standalone code sends phone numbers to a QR website', () => {
  function files(directory) { return readdirSync(directory, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? files(join(directory, entry.name)) : [join(directory, entry.name)]); }
  // Untouched V17 originals (src/legacy/v17) never run in standalone mode.
  const legacy = /^src[\\/]legacy[\\/]/;
  for (const file of [...files('app'), ...files('src')].filter(name => /\.(ts|tsx)$/.test(name) && !legacy.test(name))) {
    // URL literals only; comments describing the replaced V17 service are allowed.
    assert.doesNotMatch(readFileSync(file, 'utf8'), /https?:\/\/[^'"`\s]*(qrserver|chart\.googleapis|quickchart)/i, file);
  }
  assert.match(readFileSync('src/features/dashboard/StandaloneDashboard.tsx', 'utf8'), /whatsappQrDataUrl/);
});

test('presence: 60 s heartbeat and online/last-active labels', () => {
  assert.equal(PRESENCE_HEARTBEAT_MS, 60000);
  const now = Date.parse('2026-10-11T10:00:00Z');
  assert.equal(presenceLabel('2026-10-11T09:59:30Z', true, now), 'Online');
  assert.equal(presenceLabel('2026-10-11T09:55:00Z', false, now), 'Terakhir aktif 5 menit lalu');
  assert.equal(presenceLabel(null, false, now), 'Offline');
  assert.match(presenceLabel('2026-10-01T09:00:00Z', false, now), /^Terakhir aktif /);
  const shell = readFileSync('src/layouts/StandaloneAuthShell.tsx', 'utf8');
  assert.match(shell, /usePresenceHeartbeat\(/);
  assert.doesNotMatch(readFileSync('src/features/chat/EmployeeChat.tsx', 'utf8'), /supabase\.|new WebSocket|\.channel\(|removeChannel/i);
});

test('Akun links explicitly with identity confirmation and changes only the login email', () => {
  const source = readFileSync('src/features/accounts/AccountsModule.tsx', 'utf8');
  assert.match(source, /confirm_identity: !matched/);
  assert.match(source, /Email biodata karyawan tidak berubah/);
});
