// SPDX-License-Identifier: MIT
// Run one case headless and print a summary and a text picture of the damage.
// Usage: node tools/explore.mjs '{"cells":50,"layout":"edge"}'
import { loadSolver } from '../tests/load-solver.mjs';

const MPM = loadSolver();
const sim = MPM.create(JSON.parse(process.argv[2] || '{}'));
const curve = [];
let previous = 0, work = 0;
const t0 = Date.now();
while (!sim.finished() && sim.state.steps < 60000) {
  sim.step();
  const { opening, stress } = sim.state;
  work += stress * sim.p.width * (opening - previous);
  previous = opening;
  if (sim.state.steps % 200 === 0) curve.push([(opening * 1e6).toFixed(1), (stress / 1e6).toFixed(2)]);
}
const s = sim.state;
const ligament = sim.p.width * (1 - sim.p.length);
console.log({
  steps: s.steps, seconds: (Date.now() - t0) / 1000, peakMPa: s.peak / 1e6, endMPa: s.stress / 1e6,
  openingUm: s.opening * 1e6, cracked: s.newCracked, workJ: work, gfLigamentJ: sim.p.Gf * ligament
});
console.log(curve.map(c => c.join(':')).join('  '));
const R = 50, C = 50, picture = Array.from({ length: R }, () => Array(C).fill('.'));
for (let k = 0; k < sim.n; k++) {
  const col = Math.min(C - 1, Math.floor(sim.X0[k] / sim.p.width * C));
  const row = R - 1 - Math.min(R - 1, Math.floor(sim.Y0[k] / sim.p.width * R));
  if (sim.notch[k]) picture[row][col] = 'N';
  else if (sim.damage[k] > 0.95) picture[row][col] = '#';
  else if (sim.damage[k] > 0.5 && picture[row][col] === '.') picture[row][col] = '+';
}
console.log(picture.map(r => r.join('')).join('\n'));
