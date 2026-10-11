import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname, normalize } from 'node:path';

const files = directory => readdirSync(directory, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? files(join(directory, entry.name)) : [join(directory, entry.name)]);
const posix = path => path.split('\\').join('/');
const source = name => /\.(ts|tsx)$/.test(name);
const legacy = name => posix(name).startsWith('src/legacy/');

test('app/ holds only framework routes', () => {
  assert.deepEqual(files('app').map(posix).sort(), ['app/layout.tsx', 'app/page.tsx', 'app/rekrutmen/biodata/[token]/page.tsx', 'app/rekrutmen/test/[token]/page.tsx']);
});

test('feature-based src/ layout exists', () => {
  for (const folder of ['components', 'features', 'hooks', 'layouts', 'lib', 'styles']) assert.ok(readdirSync('src').includes(folder), folder);
  for (const feature of ['accounts', 'attendance', 'dashboard', 'employee', 'fleet', 'payroll', 'deposits', 'recruitment', 'profile']) assert.ok(readdirSync('src/features').includes(feature), feature);
});

test('standalone code has no Supabase access and never imports the V17 legacy snapshot', () => {
  const standalone = [...files('app'), ...files('src')].filter(name => source(name) && !legacy(name));
  for (const file of standalone) {
    const text = readFileSync(file, 'utf8');
    assert.doesNotMatch(text, /supabase\s*\.\s*(rpc|from|auth|storage|channel)|removeChannel|@supabase\/supabase-js|supabase\.co\b/i, file);
    for (const [, spec] of text.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)["'](\.{1,2}\/[^"']+)["']/g)) {
      const target = posix(normalize(join(dirname(file), spec)));
      // app/page.tsx (lazy, flag-gated) and the public recruitment entries are the only bridges.
      if (target.startsWith('src/legacy/')) assert.ok(/^app\/(page|rekrutmen\/(biodata|test)\/\[token\]\/page)\.tsx$/.test(posix(file)), `${file} imports ${spec}`);
    }
  }
});

test('Tailwind scans both the routes and src/ after the move', () => {
  const css = readFileSync('src/styles/globals.css', 'utf8');
  assert.match(css, /@import "tailwindcss" source\(none\)/);
  assert.match(css, /@source "\.\.\/\.\.\/app"/);
  assert.match(css, /@source "\.\.\/"/);
});
