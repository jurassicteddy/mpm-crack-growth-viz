# Crack growth with the material point method

A single HTML file that simulates a notched plate being loaded at its edges, using the material
point method (MPM). The crack path is not prescribed: it follows from the stress field.
No install, no server, no build step, no third-party libraries.

![Fully cracked plate with its load curve](docs/desktop.png)

## Run it

Open `index.html` in a current web browser and press **Run**.

To host it with GitHub Pages: push this repository, then in *Settings → Pages* choose
*Deploy from a branch*, branch `main`, folder `/ (root)`.

## What you can change

Notch layout (edge, central, two offset), notch length and angle, tensile strength, fracture
energy, boundary conditions, loading speed, grid resolution, coloring (damage or vertical
stress) and the magnification of the deformation. The load curve can be saved as CSV and the
plate as PNG.

![Stress concentration at the notch tip before the crack runs](docs/stress.png)

## Boundary conditions

Pick a preset, or set the top, bottom, left and right edges yourself. All choices are shown as buttons.
Conditions apply to a whole edge.

| Type | Meaning |
|---|---|
| Free | no constraint |
| Roller | held perpendicular to the edge, free to slide along it |
| Fixed | held in both directions |
| Moving | x and y speeds in m/s (+x right, +y up, at most 0.3); an empty box leaves that direction free |

| Preset (V = loading speed) | Top | Bottom |
|---|---|---|
| Tension (default) | moving, y = +V/2 | moving, y = −V/2 |
| Shear | moving, x = V, y = 0 | fixed |
| Tension with shear | moving, x = y = V/√2 | fixed |
| Compression | moving, y = −V | roller |
| One end fixed, one pulled | moving, y = +V | fixed |

The left and right edges are free in every preset. Choose which edge, and which force (normal or
shear), the load curve shows. The value is the force divided by the plate width, positive when it
resists the drive; for an edge that is not driven, positive means outward (normal) or towards +x
or +y (shear). Changing any of these settings restarts the run.

Where edges with different conditions meet, a moving edge takes precedence at the corner.

![Shear loading of a central crack](docs/shear.png)

## Method

- 100 mm square plate, 2D plane strain, small strain; E = 20 GPa, ν = 0.2, density 2500 kg/m³.
- MLS-MPM / APIC particle–grid transfer with quadratic B-splines, explicit time stepping,
  4 particles per cell [1, 2].
- Isotropic damage driven by the largest principal effective stress (Rankine), with
  exponential softening. The softening is scaled with the cell size (crack band model [3]).
  Damaged material keeps its resistance to volumetric compression only.
- The crack band is taken as 3 cells wide. This factor was calibrated here, so that the energy
  put into the default case is close to fracture energy × ligament length.
- Edge speeds are ramped up from zero. A strip next to every held or moving edge cannot damage.
- A light damping acts relative to the mean imposed velocity.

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
| Rollers on both sides | uniaxial-strain stress within 2 % |
| Pulling left–right against top–bottom | same reaction |
| Shear preset | top force within 5 % of the shear stress summed across mid-height |
| Fixed edge | stays put while the opposite edge moves |
| One edge driven against both | same load within 1 % until first cracking; peak within 8 % |
| Conditions that cannot load the plate | reported |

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
- A run stops when the load falls below 8 % of its peak, or when the edges have moved 150 µm,
  so the curve does not reach zero.
- The peak is less certain than the grid table suggests. Driving one edge instead of both gave
  2.64 MPa against 2.81 MPa (roller bottom, 50 cells), because small asymmetries change how the
  crack runs. At 0.02 m/s the default peak was 2.60 MPa against 2.81 MPa at 0.06 m/s.
- The edge force includes damping and inertia: about 0.05 MPa at 0.06 m/s in one shear check,
  which matters when the load is small.
- The crack-band factor was calibrated in tension only. Energy under shear or mixed loading is
  unverified.
- The compression preset shows little of real compressive fracture: the model has no
  compressive failure or crack-face friction.
- Damage can appear along the border of the protected strip next to a held edge.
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
