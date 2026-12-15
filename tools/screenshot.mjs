// SPDX-License-Identifier: MIT
// Drive mpm_BC_viz.html in headless Firefox (WebDriver BiDi): run it, check for errors, save screenshots.
// Usage: node tools/screenshot.mjs [output-directory]     FIREFOX=/path/to/firefox overrides the binary.
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const firefox = process.env.FIREFOX || '/Applications/Firefox.app/Contents/MacOS/firefox';
const out = resolve(process.argv[2] || 'shots');
mkdirSync(out, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const page = new URL('../mpm_BC_viz.html', import.meta.url).href;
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
    await evaluate(`{ const e = document.getElementById('layout'); e.value = '${layout}'; e.dispatchEvent(new Event('input')); }`);
    if (options.preset) await evaluate(`{ document.querySelector('input[name="preset"][value="${options.preset}"]').click(); }`);
    for (const [name, value] of options.buttons || []) await evaluate(`{ document.querySelector('input[name="${name}"][value="${value}"]').click(); }`);
    if (options.angle !== undefined) await evaluate(`{ const e = document.getElementById('angle'); e.value = '${options.angle}'; e.dispatchEvent(new Event('input')); }`);
    console.log('  ' + await evaluate(`'angle slider ' + document.getElementById('angle').min + '-' + document.getElementById('angle').max + ', value ' + document.getElementById('angle').value`));
    const start = Date.now();
    let status = '';
    if (options.sweep) {
      await evaluate(`{ document.getElementById('sweep').click(); }`);
      while (!status.startsWith('Done') && Date.now() - start < 400000) {
        await sleep(1000);
        status = await evaluate(`document.getElementById('sweepNote').textContent`);
      }
      console.log('  ' + status, '|', await evaluate(`[...document.querySelectorAll('#thumbs figcaption')].map(f => f.textContent).join('; ')`));
      await evaluate(`document.getElementById('sweepCard').scrollIntoView()`);
      await sleep(300);
    } else {
      await evaluate(`{ document.getElementById('run').click(); }`);
      while (status !== 'Finished.' && Date.now() - start < 400000) {
        await sleep(1000);
        status = await evaluate(`document.getElementById('status').textContent`);
      }
    }
    // Track the point nearest to a given fraction of the plate.
    if (options.track) await evaluate(`{ const c = document.getElementById('plate'), r = c.getBoundingClientRect();
      c.dispatchEvent(new MouseEvent('click', { clientX: r.left + ${options.track[0]} * r.width, clientY: r.top + ${options.track[1]} * r.height })); }`);
    if (options.csv) {
      const text = await evaluate(`new Promise(done => { URL.createObjectURL = b => { b.text().then(done); return 'blob:x'; }; document.getElementById('csv').click(); })`);
      const lines = text.trim().split('\n');
      console.log('  csv rows', lines.length - 1, 'columns', lines[0].split(',').length, '\n  ' + lines[0] + '\n  ' + lines[Math.floor(lines.length / 2)] + '\n  ' + lines[lines.length - 1]);
    }
    if (options.viewportOnly) console.log('  ' + await evaluate(
      `'viewport height ' + innerHeight + ', plate top ' + Math.round(document.getElementById('plate').getBoundingClientRect().top) + ', chart bottom ' + Math.round(document.getElementById('chart').getBoundingClientRect().bottom)`));
    const { data } = await send('browsingContext.captureScreenshot', { context, origin: options.viewportOnly || options.sweep ? 'viewport' : 'document' });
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

const only = process.argv[3];
const cases = {
  desktop: () => capture('desktop.png', 1100, 960, 'edge'),
  shear: () => capture('shear.png', 1100, 960, 'center', { preset: 'shear' }),
  fixed: () => capture('fixed.png', 1100, 960, 'edge', { preset: 'fixedEnd' }),
  compression: () => capture('compression.png', 1100, 960, 'center', { preset: 'compression' }),
  points: () => capture('points.png', 1100, 960, 'double', { buttons: [['view', 'points'], ['trails', 'on']], track: [0.62, 0.3] }),
  laptop: () => capture('laptop.png', 1280, 800, 'edge', { viewportOnly: true }),
  phone: () => capture('phone.png', 390, 800, 'double'),
  angle45: () => capture('angle45.png', 1100, 960, 'center', { angle: 45 }),
  angle0: () => capture('angle0.png', 1100, 960, 'center', { angle: 0 }),
  edgeLimits: () => capture('edge_limits.png', 1100, 960, 'edge', { angle: 10, sweep: true }),
  tipsK: () => capture('tips_k.png', 1100, 960, 'center', { buttons: [['mQuantity', 'K']] }),
  tipsGrowth: () => capture('tips_growth.png', 1100, 960, 'double', { buttons: [['mQuantity', 'growth']] }),
  csv: () => capture('csv.png', 1100, 960, 'center', { csv: true }),
  tipsOpening: () => capture('tips_opening.png', 1100, 960, 'edge', { buttons: [['mQuantity', 'opening']] }),
  sweep: () => capture('sweep.png', 1100, 960, 'center', { sweep: true }),
  sweepPhone: () => capture('sweep_phone.png', 390, 800, 'center', { sweep: true }),
};
for (const name of only ? only.split(',') : ['desktop', 'shear', 'fixed', 'compression', 'points', 'laptop', 'phone']) await cases[name]();
console.log('console errors:', errors.length ? errors : 'none');
