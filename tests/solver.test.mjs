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

// Stretch an intact plate and average the stress and strain in its central part.
function elastic(options, opening = 8e-6) {
  const sim = MPM.create({ cells: 40, layout: 'none', ft: 40e6, Gf: 1e5, ...options });
  while (sim.state.opening < opening) sim.step();
  const mean = { exx: 0, eyy: 0, sxx: 0, syy: 0, sxy: 0 };
  let count = 0;
  for (let k = 0; k < sim.n; k++) {
    if (Math.abs(sim.X0[k] / sim.p.width - 0.5) < 0.25 && Math.abs(sim.Y0[k] / sim.p.width - 0.5) < 0.25) {
      for (const key in mean) mean[key] += sim[key][k];
      count++;
    }
  }
  for (const key in mean) mean[key] /= count;
  return { sim, mean };
}

const close = (value, exact, tolerance, what) =>
  assert.ok(Math.abs(value / exact - 1) < tolerance, `${what}: ${value} against ${exact}`);

test('rollers on the sides give the uniaxial-strain solution', () => {
  const edges = MPM.presets.tension(0.06);
  edges.left = edges.right = { type: 'roller' };
  const { sim, mean } = elastic({ edges });
  const { E, nu } = sim.p;
  const modulus = E * (1 - nu) / ((1 + nu) * (1 - 2 * nu));
  close(mean.syy, modulus * mean.eyy, 0.02, 'stress');
  close(sim.state.stress, modulus * mean.eyy, 0.05, 'top reaction');
});

test('pulling left and right is the same as pulling top and bottom', () => {
  const upright = elastic({});
  const sideways = elastic({
    edges: { left: { type: 'moving', vx: -0.03 }, right: { type: 'moving', vx: 0.03 } },
    measure: { edge: 'right', component: 'normal' }
  });
  close(sideways.sim.state.stress, upright.sim.state.stress, 1e-6, 'reaction');
});

test('shear: the edge force balances the shear stress across the middle', () => {
  // Loaded further than the other elastic checks: damping and inertia add a small, roughly
  // constant force to the reaction, which would swamp a small shear load.
  const { sim, mean } = elastic({ edges: MPM.presets.shear(0.06), measure: { edge: 'top', component: 'shear' } }, 30e-6);
  const side = 2 * sim.p.cells;
  let section = 0;
  for (let i = 0; i < side; i++) section += (sim.sxy[i * side + side / 2 - 1] + sim.sxy[i * side + side / 2]) / 2;
  assert.ok(mean.sxy > 0);
  close(sim.state.stress, section / side, 0.05, 'top shear reaction');
});

test('a fixed edge stays put while the opposite edge moves', () => {
  const { sim } = elastic({ edges: MPM.presets.fixedEnd(0.06) });
  const side = 2 * sim.p.cells;
  let low = 0, high = 0;
  for (let i = 0; i < side; i++) {
    low += sim.y[i * side] - sim.Y0[i * side];
    high += sim.y[i * side + side - 1] - sim.Y0[i * side + side - 1];
  }
  assert.ok(Math.abs(low / high) < 0.02, `bottom ${low / side}, top ${high / side}`);
});

test('driving one edge matches driving both until the crack runs', () => {
  const edges = MPM.presets.fixedEnd(0.06);
  edges.bottom = { type: 'roller' };            // free to contract sideways, as in 'tension'
  const sims = [MPM.create({ cells: 50 }), MPM.create({ cells: 50, edges })];
  while (sims.every(s => s.state.newCracked === 0) && sims[0].state.steps < 30000) {
    sims.forEach(s => s.step());
    // The mean of the two reactions cancels the small damping force on the moving body.
    const [a, b] = sims.map(s => (s.reactions[0][1] - s.reactions[1][1]) / 2);
    if (sims[0].state.steps % 100 === 0) close(b, a, 0.01, 'load before cracking');
  }
  // Once the crack runs, small asymmetries change its history, so the peaks agree less closely.
  const peaks = [undefined, edges].map(e => run({ cells: 50, edges: e }).sim.state.peak);
  close(peaks[1], peaks[0], 0.08, 'peak');
});

test('boundary conditions that cannot load the plate are reported', () => {
  const still = MPM.create({ cells: 20, edges: { bottom: { type: 'fixed' } } });
  assert.match(still.warnings.join(), /No edge is moving/);
  const unloaded = MPM.create({ cells: 20, measure: { edge: 'left', component: 'normal' } });
  assert.match(unloaded.warnings.join(), /free in this direction/);
  assert.throws(() => MPM.create({ cells: 20, edges: { top: { type: 'glued' } } }), /Unknown boundary type/);
});

test('toughness sets the fracture energy', () => {
  const { p } = MPM.create({ cells: 50, E: 40e9, nu: 0.25, K1: 1.5e6, K2: 4e6 });
  close(p.Gf, 1.5e6 ** 2 * (1 - 0.25 ** 2) / 40e9, 1e-12, 'G_Ic');
  close(p.Gc, 4e6 ** 2 * (1 - 0.25 ** 2) / 40e9, 1e-12, 'G_IIc');
});

test('other elastic moduli give the matching plane-strain stiffness', () => {
  const { sim, mean } = elastic({ E: 60e9, nu: 0.35, ft: 120e6, fc: 0 });
  close(mean.syy, sim.p.E / (1 - sim.p.nu ** 2) * mean.eyy, 0.02, 'stress');
});

// Compress a plate until well past its strength.
function crush(options) {
  const sim = MPM.create({ cells: 40, layout: 'none', edges: MPM.presets.compression(0.2), ...options });
  while (sim.state.travel < 1.8 * sim.p.fc / sim.p.E * sim.p.width && sim.state.steps < 60000) sim.step();
  return sim;
}

test('an intact plate fails at the compressive strength', () => {
  for (const fc of [50e6, 100e6]) close(crush({ fc }).state.peak, fc, 0.03, 'peak');
});

test('under lateral restraint, shear failure starts at the Mohr-Coulomb stress', () => {
  const edges = MPM.presets.compression(0.2);
  edges.left = edges.right = { type: 'roller' };
  const sim = MPM.create({ cells: 40, layout: 'none', fc: 30e6, nu: 0.1, edges });
  while (sim.state.yielded === 0 && sim.state.steps < 60000) sim.step();
  const k = (1 + Math.sin(35 * Math.PI / 180)) / (1 - Math.sin(35 * Math.PI / 180));
  close(sim.state.stress, 30e6 / (1 - k * 0.1 / 0.9), 0.03, 'first yield');
});

test('a notch and a lower K_IIc both weaken the plate in compression', () => {
  const intact = crush({ fc: 50e6 }).state.peak;
  const notched = crush({ fc: 50e6, layout: 'center', angle: 45, length: 0.4 }).state.peak;
  const tough = crush({ fc: 50e6, layout: 'center', angle: 45, length: 0.4, K2: 6e6 }).state.peak;
  assert.ok(notched < 0.9 * intact, `notched ${notched}, intact ${intact}`);
  assert.ok(notched < tough, `K_IIc 3: ${notched}, K_IIc 6: ${tough}`);
});

test('compressive strength does not change the default tension result', () => {
  const [a, b] = [50e6, 0].map(fc => run({ cells: 50, fc }).sim.state.peak);
  close(a, b, 1e-9, 'peak');
});

test('the recorder keeps the start, the end and a bounded number of frames', () => {
  const sim = MPM.create({ cells: 20 });
  const history = MPM.recorder(sim, 1);          // tiny budget: the smallest frame limit
  assert.equal(history.limit, 40);
  for (let i = 0; i < 2000; i++) { sim.step(); history.afterStep(); }
  history.capture();
  const { frames } = history;
  assert.ok(frames.length > 20 && frames.length <= 40, `${frames.length} frames`);
  assert.equal(frames[0].steps, 0);
  assert.ok(frames[0].uy.every(v => v === 0));
  assert.ok(frames.every((f, i) => i === 0 || f.steps > frames[i - 1].steps), 'frames out of order');
  const last = frames[frames.length - 1];
  assert.equal(last.steps, sim.state.steps);
  for (let k = 0; k < sim.n; k += 37) close(last.uy[k] || 1, (sim.y[k] - sim.Y0[k]) || 1, 1e-6, 'displacement');
});

// ---- Crack angle (measured from the vertical loading axis) and the angle sweep ----

test('crack angle from the vertical: 0 is vertical, 90 horizontal, length is kept', () => {
  assert.equal(MPM.horizontalAngle(90), 0);
  assert.equal(MPM.horizontalAngle(0), 90);
  for (const [fromVertical, dx, dy] of [[0, 0, 1], [90, 1, 0], [45, Math.SQRT1_2, Math.SQRT1_2]]) {
    const sim = MPM.create({ cells: 20, layout: 'center', length: 0.4, angle: MPM.horizontalAngle(fromVertical) });
    const [x1, y1, x2, y2] = sim.segments[0], W = sim.p.width;
    assert.ok(Math.abs(Math.hypot(x2 - x1, y2 - y1) - 0.4 * W) < 1e-9, `length at ${fromVertical}°`);
    assert.ok(Math.abs(Math.abs(x2 - x1) / (0.4 * W) - dx) < 1e-9, `x extent at ${fromVertical}°`);
    assert.ok(Math.abs(Math.abs(y2 - y1) / (0.4 * W) - dy) < 1e-9, `y extent at ${fromVertical}°`);
    assert.ok(Math.abs((x1 + x2) / 2 - W / 2) < 1e-9 && Math.abs((y1 + y2) / 2 - W / 2) < 1e-9, 'stays centred');
  }
});

function peakOf(options) {
  const sim = MPM.create({ cells: 30, ...options });
  while (!sim.finished()) sim.step();
  return sim.state.peak;
}

test('a crack across the load is much weaker than one along it, which is close to the intact plate', () => {
  const intact = peakOf({ layout: 'none' });
  const along = peakOf({ layout: 'center', length: 0.3, angle: MPM.horizontalAngle(0) });
  const across = peakOf({ layout: 'center', length: 0.3, angle: MPM.horizontalAngle(90) });
  assert.ok(across < 0.8 * intact, `across ${across} vs intact ${intact}`);
  assert.ok(along > 0.85 * intact, `along ${along} vs intact ${intact}`);
  assert.ok(along > 1.3 * across, `along ${along} vs across ${across}`);
});

test('sweep: runs in small time slices and matches single runs exactly', () => {
  const base = { cells: 30, layout: 'center', length: 0.3 };
  const job = MPM.sweep(base, [0, 90]);
  assert.equal(job.total, 3);
  let calls = 0;
  while (!job.advance(5)) { calls++; assert.ok(calls < 100000, 'sweep did not finish'); }
  assert.ok(calls > 1, 'a short budget should need several calls');
  assert.deepEqual(job.results.map(r => r.angle), [null, 0, 90]);
  assert.equal(job.results[0].peak, peakOf({ layout: 'none' }));
  assert.equal(job.results[1].peak, peakOf({ ...base, angle: 90 }));
  assert.equal(job.results[2].peak, peakOf({ ...base, angle: 0 }));
  const shot = job.results[2].snapshot;
  assert.equal(shot.damage.length, shot.n);
  let grown = 0;
  for (let k = 0; k < shot.n; k++) if (shot.damage[k] > 128 && !shot.notch[k]) grown++;
  assert.ok(grown > 20, 'damage beyond the notch is recorded');
  assert.ok(job.advance(5), 'advancing a finished sweep stays finished');
  assert.equal(job.results.length, 3);
});

test('sweep: a notch drawn at the requested angle is recorded in the snapshot', () => {
  const job = MPM.sweep({ cells: 30, layout: 'center', length: 0.4 }, [0, 90]);
  while (!job.advance(50));
  const count = r => r.snapshot.notch.reduce((s, v) => s + v, 0);
  const [, along, across] = job.results;
  assert.ok(count(along) > 0 && count(across) > 0);
  const spread = (r, axis) => {
    let lo = Infinity, hi = -Infinity;
    for (let k = 0; k < r.snapshot.n; k++) if (r.snapshot.notch[k]) { const v = r.snapshot[axis][k]; lo = Math.min(lo, v); hi = Math.max(hi, v); }
    return hi - lo;
  };
  assert.ok(spread(along, 'Y0') > 5 * spread(along, 'X0'), '0° notch is vertical');
  assert.ok(spread(across, 'X0') > 5 * spread(across, 'Y0'), '90° notch is horizontal');
});

// ---- Crack-tip data ----

test('tips start at the ends of the notches', () => {
  const none = MPM.create({ cells: 30, layout: 'none' });
  assert.deepEqual(none.tipDefs, []);
  assert.deepEqual(none.tips(), []);
  for (const [layout, count] of [['edge', 1], ['center', 2], ['double', 2]]) {
    for (const angle of [0, 30, 60]) {
      const sim = MPM.create({ cells: 30, layout, length: 0.3, angle });
      assert.equal(sim.tipDefs.length, count, layout);
      const tips = sim.tips();
      sim.tipDefs.forEach((def, i) => {
        const miss = Math.hypot(tips[i].x - def.end[0], tips[i].y - def.end[1]);
        assert.ok(miss <= 1.5 * sim.spacing, `${layout} ${angle}°: tip ${i} is ${miss} from the notch end`);
        assert.equal(tips[i].growth, 0);
      });
    }
  }
});

test('a central crack has two tips on opposite sides of its centre', () => {
  const sim = MPM.create({ cells: 30, layout: 'center', length: 0.4, angle: 20 });
  const [a, b] = sim.tips(), W = sim.p.width;
  assert.ok(Math.abs(a.x + b.x - W) < 2 * sim.spacing && Math.abs(a.y + b.y - W) < 2 * sim.spacing);
});

function runTo(options, steps) {
  const sim = MPM.create({ cells: 50, length: 0.3, ...options });
  while (sim.state.steps < steps && !sim.finished()) sim.step();
  return sim;
}

test('crack growth: zero before cracking, then the crack crosses the plate, and the load falls', () => {
  const sim = MPM.create({ cells: 50, layout: 'edge', length: 0.3 });
  let previous = 0, early = null;
  while (!sim.finished()) {
    sim.step();
    if (sim.state.steps % 200 === 0) {
      const { growth } = sim.tips()[0];
      assert.ok(growth >= previous - 1e-12, `growth went back at step ${sim.state.steps}: ${previous} -> ${growth}`);
      previous = growth;
      if (early === null && sim.state.steps >= 1000) early = growth;
    }
  }
  assert.equal(early, 0, 'no growth while the plate is still elastic');
  assert.ok(previous > 0.4 * sim.p.width, `final growth ${previous}`);
});

// Textbook stress intensity factors for a plate in tension (Tada, Paris & Irwin, The Stress Analysis of Cracks Handbook, 2000, ISBN 978-0-7918-0153-4).
const exactK = (layout, sigma, W, length) => {
  const a = layout === 'center' ? length * W / 2 : length * W, r = a / W;
  const f = layout === 'center' ? Math.sqrt(1 / Math.cos(Math.PI * r))
    : 1.12 - 0.231 * r + 10.55 * r ** 2 - 21.72 * r ** 3 + 30.39 * r ** 4;
  return sigma * Math.sqrt(Math.PI * a) * f;
};

test('estimated K_I: close to the textbook value for a central crack, low for an edge notch (documented)', () => {
  const centre = runTo({ layout: 'center' }, 1200);
  const ratioCentre = centre.tips()[0].KI / exactK('center', centre.state.stress, centre.p.width, 0.3);
  assert.ok(ratioCentre > 0.8 && ratioCentre < 1.25, `central crack ratio ${ratioCentre}`);
  const edge = runTo({ layout: 'edge' }, 1200);
  const ratioEdge = edge.tips()[0].KI / exactK('edge', edge.state.stress, edge.p.width, 0.3);
  assert.ok(ratioEdge > 0.3 && ratioEdge < 0.7, `edge notch ratio ${ratioEdge}`);
  // Opening mode only: no shear intensity for a crack across the load.
  assert.ok(Math.abs(centre.tips()[0].KII) < 0.05 * centre.tips()[0].KI);
});

test('K grows in proportion to the load before cracking', () => {
  const a = runTo({ layout: 'center' }, 600), b = runTo({ layout: 'center' }, 1200);
  const ratio = (b.tips()[0].KI / a.tips()[0].KI) / (b.state.stress / a.state.stress);
  assert.ok(ratio > 0.9 && ratio < 1.1, `K/load ratio changed by ${ratio}`);
});

test('a crack at 45° to the load is loaded equally in modes I and II', () => {
  const sim = runTo({ layout: 'center', angle: 45 }, 1200);
  for (const tip of sim.tips()) {
    assert.ok(tip.KII !== null && tip.KI > 0);
    const r = Math.abs(tip.KII) / tip.KI;
    assert.ok(r > 0.7 && r < 1.3, `K_II/K_I = ${r}`);
  }
});

test('crack opening at the notch mouth grows with the load and after cracking', () => {
  const early = runTo({ layout: 'edge' }, 600).tips()[0].opening;
  const later = runTo({ layout: 'edge' }, 1200).tips()[0].opening;
  assert.ok(early > 0 && later > 1.5 * early, `${early} then ${later}`);
  const done = runTo({ layout: 'edge' }, 1e9).tips()[0].opening;
  assert.ok(done > 10 * later, `after cracking ${done}`);
});

test('saved history keeps the tip data of each moment', () => {
  const sim = MPM.create({ cells: 30, layout: 'center', length: 0.3 });
  const history = MPM.recorder(sim);
  while (sim.state.steps < 800) { sim.step(); history.afterStep(); }
  history.capture();
  assert.ok(history.frames.length > 2);
  for (const f of history.frames) assert.equal(f.tips.length, 2);
  const last = history.frames[history.frames.length - 1].tips[0];
  assert.equal(last.KI, sim.tips()[0].KI);
  assert.ok(history.frames[0].tips[0].KI < last.KI);
});
