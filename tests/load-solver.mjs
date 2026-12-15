// SPDX-License-Identifier: MIT
// Extract the solver script from mpm_BC_viz.html so it can run without a browser.
import { readFileSync } from 'node:fs';

export function loadSolver() {
  const html = readFileSync(new URL('../mpm_BC_viz.html', import.meta.url), 'utf8');
  const match = html.match(/<script id="solver">([\s\S]*?)<\/script>/);
  if (!match) throw new Error('solver script not found in mpm_BC_viz.html');
  return new Function(`${match[1]}\nreturn MPM;`)();
}
