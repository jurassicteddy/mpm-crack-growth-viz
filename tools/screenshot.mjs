// SPDX-License-Identifier: MIT
// Drive index.html in headless Firefox (WebDriver BiDi): run it, check for errors, save screenshots.
// Usage: node tools/screenshot.mjs [output-directory]     FIREFOX=/path/to/firefox overrides the binary.
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const firefox = process.env.FIREFOX || '/Applications/Firefox.app/Contents/MacOS/firefox';
const out = resolve(process.argv[2] || 'shots');
mkdirSync(out, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const page = new URL('../index.html', import.meta.url).href;
const errors = [];

// One browser per window size: resizing a running one needs extra system access.
async function capture(name, width, height, layout, options = {}) {
  const profile = mkdtempSync(join(tmpdir(), 'crack-viz-'));
  const browser = spawn(firefox, ['--headless', '--no-remote', '--profile', profile,
    '-width', String(width), '-height', String(height), '--remote-debugging-port', '9333']);
  try {
    await new Promise((done, fail) => {
      const timer = setTimeout(() => fail(new Error('Firefox did not start')), 30000);
      browser.stderr.on('data', d => { if (String(d).includes('WebDriver BiDi listening')) { clearTimeout(timer); done(); } });
    });
    const socket = new WebSocket('ws://127.0.0.1:9333/session');
    await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail; });
    let id = 0;
    const pending = new Map();
    socket.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.method === 'log.entryAdded' && m.params.level === 'error') errors.push(m.params.text);
      if (pending.has(m.id)) pending.get(m.id)(m);
    };
    const send = (method, params = {}) => new Promise((done, fail) => {
      pending.set(++id, m => m.type === 'error' ? fail(new Error(`${method}: ${m.message}`)) : done(m.result));
      socket.send(JSON.stringify({ id, method, params }));
    });
    await send('session.new', { capabilities: {} });
    await send('session.subscribe', { events: ['log.entryAdded'] });
    const { contexts: [{ context }] } = await send('browsingContext.getTree');
    const evaluate = async expression =>
      (await send('script.evaluate', { expression, target: { context }, awaitPromise: true })).result.value;
    await send('browsingContext.navigate', { context, url: page, wait: 'complete' });
    const choose = (id, value) => evaluate(
      `{ const e = document.getElementById('${id}'); e.value = '${value}'; e.dispatchEvent(new Event('input')); }`);
    await choose('layout', layout);
    if (options.preset) await choose('preset', options.preset);
    if (options.open) await evaluate(`{ document.getElementById('edgePanel').open = true; }`);
    await evaluate(`{ document.getElementById('run').click(); }`);
    const start = Date.now();
    let status = '';
    while (status !== 'Finished.' && Date.now() - start < 180000) {
      await sleep(1000);
      status = await evaluate(`document.getElementById('status').textContent`);
    }
    const { data } = await send('browsingContext.captureScreenshot', { context, origin: 'document' });
    writeFileSync(join(out, name), Buffer.from(data, 'base64'));
    console.log(name, status, `${(Date.now() - start) / 1000} s`, await evaluate(
      `'width ' + innerWidth + ' px, horizontal overflow ' + (document.documentElement.scrollWidth - innerWidth) + ' px, peak ' + document.getElementById('sPeak').textContent`));
    socket.close();
  } finally {
    browser.kill();
    await sleep(2000);
    rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
  }
}

await capture('desktop.png', 1100, 960, 'edge');
await capture('shear.png', 1100, 960, 'center', { preset: 'shear' });
await capture('fixed.png', 1100, 960, 'edge', { preset: 'fixedEnd', open: true });
await capture('phone.png', 390, 800, 'double');
console.log('console errors:', errors.length ? errors : 'none');
