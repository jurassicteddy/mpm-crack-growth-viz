// SPDX-License-Identifier: MIT
// Run with: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSolver } from './load-solver.mjs';

const MPM = loadSolver();

function run(options) {
  const sim = MPM.create(options);
  let previous = 0, work = 0;
  while (!sim.finished() && sim.state.steps < 30000) {
    sim.step();
    work += sim.state.stress * sim.p.width * (sim.state.opening - previous);
    previous = sim.state.opening;
  }
  return { sim, work };
}

const momentum = sim => {
  let px = 0, py = 0;
  for (let k = 0; k < sim.n; k++) { px += sim.mass * sim.vx[k]; py += sim.mass * sim.vy[k]; }
  return [px, py];
};

test('a free, undamped body conserves linear momentum', () => {
  const sim = MPM.create({ cells: 20, grips: false, damping: 0, layout: 'none' });
  for (let k = 0; k < sim.n; k++) {
    sim.vx[k] = 0.01 + 0.002 * Math.sin(300 * sim.X0[k]);
    sim.vy[k] = -0.02 + 0.002 * Math.cos(500 * sim.Y0[k]);
  }
  const before = momentum(sim);
  for (let i = 0; i < 200; i++) sim.step();
  const after = momentum(sim);
  for (const i of [0, 1]) assert.ok(Math.abs(after[i] / before[i] - 1) < 1e-9, `${before[i]} -> ${after[i]}`);
});

test('elastic stretching matches the plane-strain uniaxial solution', () => {
  const sim = MPM.create({ cells: 40, layout: 'none', ft: 40e6, Gf: 1e5 });
  while (sim.state.opening < 8e-6) sim.step();
  // Average the central part, away from the grips.
  let e = 0, s = 0, count = 0;
  for (let k = 0; k < sim.n; k++) {
    if (Math.abs(sim.X0[k] - sim.p.width / 2) < 0.25 * sim.p.width && Math.abs(sim.Y0[k] - sim.p.width / 2) < 0.25 * sim.p.width) {
      e += sim.eyy[k]; s += sim.syy[k]; count++;
    }
  }
  const exact = sim.p.E / (1 - sim.p.nu ** 2) * e / count;
  assert.ok(Math.abs(s / count / exact - 1) < 0.02, `stress ${s / count} against ${exact}`);
  assert.ok(Math.abs(sim.state.stress / exact - 1) < 0.05, `grip reaction ${sim.state.stress} against ${exact}`);
});

test('the crack grows out of the notch tip', () => {
  const sim = MPM.create({ cells: 50 });
  const tip = [sim.segments[0][2], sim.segments[0][3]];
  // Particles flanking the notch also damage, because an opening is smeared over about
  // three cells. Look for the first damage well away from the notch.
  const away = () => Array.from({ length: sim.n }, (_, k) => k).filter(k =>
    sim.damage[k] > 0.95 && MPM.segmentDistance(sim.X0[k], sim.Y0[k], sim.segments[0]) > 2 * sim.h);
  let found = [];
  while (!found.length && sim.state.steps < 30000) {
    sim.step();
    if (sim.state.steps % 10 === 0) found = away();
  }
  assert.ok(found.length > 0, 'no crack');
  for (const k of found) {
    assert.ok(Math.hypot(sim.X0[k] - tip[0], sim.Y0[k] - tip[1]) < 4 * sim.h, `first crack at ${sim.X0[k]}, ${sim.Y0[k]}`);
  }
});

test('the crack crosses the plate, with similar load and energy on two grids', () => {
  const results = [50, 70].map(cells => run({ cells }));
  for (const { sim, work } of results) {
    assert.ok(sim.state.stress < 0.1 * sim.state.peak, 'load was not lost');
    // Every part of the ligament has a fully damaged particle close to the notch line.
    for (let x = 0.32; x < 0.99; x += 0.02) {
      const broken = Array.from({ length: sim.n }, (_, k) => k).some(k =>
        sim.damage[k] > 0.95 && Math.abs(sim.X0[k] - x * sim.p.width) < sim.h && Math.abs(sim.Y0[k] - sim.p.width / 2) < 4 * sim.h);
      assert.ok(broken, `ligament intact at x/W = ${x.toFixed(2)}`);
    }
    const fracture = sim.p.Gf * sim.p.width * (1 - sim.p.length);
    assert.ok(Math.abs(work / fracture - 1) < 0.25, `work ${work} J against Gf x ligament ${fracture} J`);
  }
  const [a, b] = results;
  assert.ok(Math.abs(a.sim.state.peak / b.sim.state.peak - 1) < 0.03, 'peak load depends on the grid');
  assert.ok(Math.abs(a.work / b.work - 1) < 0.05, 'energy depends on the grid');
});

test('a grid too coarse for the material is rejected', () => {
  assert.throws(() => MPM.create({ cells: 10, ft: 40e6, Gf: 20 }), /Cell too large/);
});
