import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';

test('shared UI components render accessibly and protect unsaved input', async () => {
  const result = await build({ entryPoints: ['tests/shared-ui-harness.tsx'], absWorkingDir: process.cwd(), bundle: true,
    platform: 'browser', format: 'iife', outdir: 'out', write: false, logLevel: 'silent' });
  const assets = new Map(result.outputFiles.map((file) => [file.path.endsWith('.css') ? '/harness.css' : '/harness.js', file.contents]));
  const server = createServer((request, response) => {
    if (request.url === '/') {
      response.setHeader('content-type', 'text/html');
      response.end('<!doctype html><html><head><link rel="stylesheet" href="/harness.css"></head><body><button id="outside">Outside</button><div id="root"></div><script src="/harness.js"></script></body></html>');
      return;
    }
    const asset = assets.get(request.url);
    if (!asset) { response.writeHead(404).end(); return; }
    response.setHeader('content-type', request.url.endsWith('.css') ? 'text/css' : 'text/javascript');
    response.end(asset);
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const port = server.address().port;
  const profile = await mkdtemp(join(tmpdir(), 'ass-u4-components-'));
  const edge = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    ['--headless=new', '--no-first-run', '--disable-gpu', '--remote-debugging-port=9283', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
  let socket;
  try {
    let target;
    for (let i = 0; i < 60 && !target; i++) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      try { target = (await (await fetch('http://localhost:9283/json')).json()).find((entry) => entry.type === 'page'); } catch { /* starting */ }
    }
    assert.ok(target, 'Edge started');
    socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
    let id = 0;
    const pending = new Map();
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      if (!pending.has(message.id)) return;
      const entry = pending.get(message.id); pending.delete(message.id);
      message.error ? entry.reject(new Error(message.error.message)) : entry.resolve(message.result);
    };
    const send = (method, params = {}) => new Promise((resolve, reject) => {
      const key = ++id; pending.set(key, { resolve, reject }); socket.send(JSON.stringify({ id: key, method, params }));
    });
    const evaluate = async (expression) => {
      const value = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (value.exceptionDetails) throw new Error(value.exceptionDetails.text);
      return value.result?.value;
    };
    const until = async (expression) => {
      for (let i = 0; i < 80; i++) { if (await evaluate(expression)) return; await new Promise((resolve) => setTimeout(resolve, 100)); }
      throw new Error(`Timed out: ${expression}`);
    };
    const click = async (selector) => {
      const point = await evaluate(`(() => { const b = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return {x:b.x+b.width/2,y:b.y+b.height/2}; })()`);
      for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: point.x, y: point.y, button: 'left', clickCount: 1 });
    };
    const clickBackdrop = async () => {
      for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: 5, y: 5, button: 'left', clickCount: 1 });
    };
    const key = async (name, shift = false) => {
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: name, code: name, windowsVirtualKeyCode: name === 'Tab' ? 9 : 27, modifiers: shift ? 8 : 0 });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code: name, windowsVirtualKeyCode: name === 'Tab' ? 9 : 27, modifiers: shift ? 8 : 0 });
    };
    await send('Page.navigate', { url: `http://127.0.0.1:${port}/` });
    await until('Boolean(document.querySelector("#open-modal"))');
    assert.equal(await evaluate('document.querySelector("h1").textContent'), 'Judul Halaman');
    assert.equal(await evaluate('document.querySelector(".ass-ui-empty-state h2").textContent'), 'Belum ada data');
    assert.equal(await evaluate('document.querySelector(".ass-ui-status-success").textContent'), 'Aktif');
    await click('#open-modal');
    await until('Boolean(document.querySelector("[role=dialog]"))');
    assert.equal(await evaluate('document.querySelector("[role=dialog]").getAttribute("aria-modal")'), 'true');
    assert.equal(await evaluate('document.activeElement.getAttribute("aria-label")'), 'Tutup');
    await evaluate('document.querySelector("#outside").focus()');
    assert.equal(await evaluate('document.activeElement.getAttribute("role")'), 'dialog', 'focus cannot leave the dialog');
    await key('Escape');
    assert.equal(await evaluate('Boolean(document.querySelector("[role=dialog]"))'), true, 'Escape is opt in');
    await clickBackdrop();
    assert.equal(await evaluate('Boolean(document.querySelector("[role=dialog]"))'), true, 'backdrop close is opt in');
    await click('#draft-name');
    await send('Input.insertText', { text: 'belum disimpan' });
    await until('document.querySelector("#draft-name").value === "belum disimpan"');
    await click('.ass-ui-modal-close');
    assert.equal(await evaluate('Boolean(document.querySelector("[role=dialog]"))'), true, 'dirty form stays open');
    assert.deepEqual(await evaluate('window.uiEvents'), ['blocked:button']);
    await evaluate('document.querySelector("#escape-enabled").click()');
    await key('Escape');
    assert.deepEqual(await evaluate('window.uiEvents'), ['blocked:button', 'blocked:escape']);
    await evaluate('document.querySelector("#backdrop-enabled").click()');
    await clickBackdrop();
    assert.deepEqual(await evaluate('window.uiEvents'), ['blocked:button', 'blocked:escape', 'blocked:backdrop']);
    await click('#save-draft');
    await click('#last-modal-button');
    await key('Tab');
    assert.equal(await evaluate('document.activeElement.getAttribute("aria-label")'), 'Tutup', 'Tab wraps inside dialog');
    await key('Escape');
    await until('!document.querySelector("[role=dialog]")');
    assert.equal(await evaluate('document.activeElement.id'), 'open-modal', 'focus returns to opener');
    await click('#open-confirm');
    await until('Boolean(document.querySelector("[role=alertdialog]"))');
    assert.equal(await evaluate('document.querySelector("[role=alertdialog]").getAttribute("aria-describedby") === document.querySelector(".ass-ui-confirm-message").id'), true);
    assert.equal(await evaluate('document.activeElement.textContent'), 'Batal', 'cancel is the initial focus');
    await evaluate('document.querySelector("#toggle-pending").click()');
    assert.equal(await evaluate('[...document.querySelectorAll(".ass-ui-modal-actions button")].every(button => button.disabled)'), true);
    await key('Escape');
    assert.equal(await evaluate('Boolean(document.querySelector("[role=alertdialog]"))'), true, 'pending cannot cancel');
    await evaluate('document.querySelector("#toggle-pending").click()');
    await click('.ass-ui-button-danger');
    await until('!document.querySelector("[role=alertdialog]")');
    assert.equal((await evaluate('window.uiEvents')).at(-1), 'confirm');
    await click('#open-confirm');
    await click('.ass-ui-button-secondary');
    await until('!document.querySelector("[role=alertdialog]")');
    assert.equal((await evaluate('window.uiEvents')).at(-1), 'cancel');
    await click('#open-modal');
    await click('#nested-confirm');
    await until('Boolean(document.querySelector("[role=alertdialog]"))');
    assert.equal(await evaluate('document.activeElement.textContent'), 'Batal', 'top dialog owns focus');
    await key('Escape');
    await until('!document.querySelector("[role=alertdialog]")');
    assert.equal(await evaluate('Boolean(document.querySelector("[role=dialog]"))'), true, 'closing the top dialog keeps its parent open');
    assert.equal(await evaluate('document.activeElement.id'), 'nested-confirm', 'focus returns inside the parent');
    await clickBackdrop();
    await until('!document.querySelector("[role=dialog]")');
    assert.equal((await evaluate('window.uiEvents')).at(-1), 'closed:backdrop');
    await click('#open-modal');
    await click('.ass-ui-modal-close');
    await until('!document.querySelector("[role=dialog]")');
    assert.equal((await evaluate('window.uiEvents')).at(-1), 'closed:button');
  } finally {
    socket?.close();
    edge.kill();
    await new Promise((resolve) => server.close(resolve));
    const safeProfile = resolve(profile);
    if (safeProfile.startsWith(resolve(tmpdir()) + '\\') && safeProfile.includes('ass-u4-components-')) await rm(safeProfile, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 });
  }
});
