# Crack growth with the material point method

A single HTML file that simulates a notched plate being pulled apart, using the material point
method (MPM). The crack path is not prescribed: it follows from the stress field.
No install, no server, no build step, no third-party libraries.

![Fully cracked plate with its load curve](docs/desktop.png)

## Run it

Open `index.html` in a current web browser and press **Run**.

To host it with GitHub Pages: push this repository, then in *Settings → Pages* choose
*Deploy from a branch*, branch `main`, folder `/ (root)`.

## What you can change

Notch layout (edge, central, two offset), notch length and angle, tensile strength, fracture
energy, loading speed, grid resolution, coloring (damage or vertical stress) and the
magnification of the deformation. The load curve can be saved as CSV and the plate as PNG.

![Stress concentration at the notch tip before the crack runs](docs/stress.png)

## Method

- 100 mm square plate, 2D plane strain, small strain; E = 20 GPa, ν = 0.2, density 2500 kg/m³.
- MLS-MPM / APIC particle–grid transfer with quadratic B-splines, explicit time stepping,
  4 particles per cell [1, 2].
- Isotropic damage driven by the largest principal effective stress (Rankine), with
  exponential softening. The softening is scaled with the cell size (crack band model [3]).
  Damaged material keeps its resistance to volumetric compression only.
- The crack band is taken as 3 cells wide. This factor was calibrated here, so that the energy
  put into the default case is close to fracture energy × ligament length.
- The top and bottom edges move apart at a ramped speed. A strip next to each cannot damage.

## Checks

`node --test` (Node 22 or later) runs the solver outside the browser:

| Check | Criterion |
|---|---|
| Momentum of a free, undamped body | conserved to 1e-9 |
| Elastic stretching against the plane-strain uniaxial solution | stress within 2 %, grip reaction within 5 % |
| Where the crack starts | at the notch tip |
| Default case, 50 and 70 cells | crack crosses the plate; peak within 3 %, energy within 5 % of each other |
| Energy put in, default case | within 25 % of fracture energy × ligament |
| Too coarse a grid | rejected with a message |

Measured for the default case:

| Grid cells | Peak nominal stress (MPa) | Work by the grips (J) | Fracture energy × ligament (J) |
|---|---|---|---|
| 50 | 2.81 | 3.93 | 3.50 |
| 70 | 2.81 | 3.98 | 3.50 |
| 100 | 2.79 | 3.95 | 3.50 |

`node tools/explore.mjs '{"layout":"double"}'` prints a summary and a text picture of the damage.
`node tools/screenshot.mjs` drives the page in headless Firefox and saves screenshots.

## Limitations

- An illustration, not a validated research or design tool. It has not been compared with
  experiments or with a fracture-mechanics solution.
- The crack is a smeared band about 3 cells wide, not a sharp discontinuity, and its path is
  biased to some extent by the grid.
- No friction or contact on crack faces, no failure in compression, no large deformation.
- The energy agreement above holds for the default case only. With high strength and low
  fracture energy, or fast loading, the work done is several times fracture energy × ligament
  (one case tried: 6.4 J against 1.4 J).
- Fast loading or some settings add secondary damage next to the grips.
- A run stops when the load falls below 8 % of its peak, or at 150 µm opening, so the curve
  does not reach zero.
- The solver runs on the main browser thread; 100 cells is slow, especially on phones.
- Browser testing so far: Firefox on macOS. Chrome, Edge, Safari and real phones are untested.

## Third-party software and credits

The page has **no runtime dependencies** and no code is copied from another project.

| Repository | Used for | License |
|---|---|---|
| [actions/checkout](https://github.com/actions/checkout) (v7) | CI only | MIT |
| [actions/setup-node](https://github.com/actions/setup-node) (v7) | CI only | MIT |
| [yuanming-hu/taichi_mpm](https://github.com/yuanming-hu/taichi_mpm) | Reference implementation of the MLS-MPM method [2]; not used as code | MIT |

Tests use Node's built-in `node:test`; screenshots use a locally installed Firefox.

## References

1. D. Sulsky, Z. Chen, H.L. Schreyer (1994). A particle method for history-dependent materials.
   *Computer Methods in Applied Mechanics and Engineering* 118, 179–196.
   [doi:10.1016/0045-7825(94)90112-0](https://doi.org/10.1016/0045-7825(94)90112-0)
2. Y. Hu, Y. Fang, Z. Ge, Z. Qu, Y. Zhu, A. Pradhana, C. Jiang (2018). A moving least squares
   material point method with displacement discontinuity and two-way rigid body coupling.
   *ACM Transactions on Graphics* 37(4).
   [doi:10.1145/3197517.3201293](https://doi.org/10.1145/3197517.3201293)
3. Z.P. Bažant, B.H. Oh (1983). Crack band theory for fracture of concrete.
   *Matériaux et Constructions* 16, 155–177.
   [doi:10.1007/BF02486267](https://doi.org/10.1007/BF02486267)

## License

[MIT](LICENSE)
