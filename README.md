# Crack growth with the material point method

A single HTML file that simulates a notched plate being loaded at its edges, using the material
point method (MPM). The crack path is not prescribed: it follows from the stress field.
No install, no server, no build step, no third-party libraries.

> ## ▶ [**Run the app in your browser**](https://jurassicteddy.github.io/mpm-crack-growth-viz/mpm_BC_viz.html)
> Nothing to install or download. Press **Run** to start loading.

![Fully cracked plate with its load curve](docs/desktop.png)

## What is the material point method?

The material point method (MPM) represents a body by a set of **material points** that carry its
mass, velocity, stress and damage, and moves them over a fixed **background grid** [1]. In every
time step the points pass mass and momentum to the grid nodes, the equations of motion are solved
on the grid, the result is passed back to move and update the points, and the grid is then reset.

The main difference from mesh-based methods is where the material and its history live. In the
finite element method (FEM) the mesh is attached to the material and deforms with it, so large
deformation or fragmentation can badly distort the elements and force remeshing. In grid-based
(Eulerian) finite difference or finite volume methods the mesh stays fixed and the material flows
through it, so history variables must be advected and tend to smear. MPM combines the two: history
travels with the points, while the undistorted grid does the solving. The price is extra cost per
step and, for small deformations, usually lower accuracy than FEM.

This demonstration uses small strains, so the points move very little and MPM's advantage at large
deformation is not on show here.

## Run it

- **Online:** open **https://jurassicteddy.github.io/mpm-crack-growth-viz/mpm_BC_viz.html**. It is served by GitHub Pages from the `main` branch, so it follows
  each push after a minute or so.
- **Offline:** download or clone this repository and open [`mpm_BC_viz.html`](mpm_BC_viz.html)
  in a web browser. GitHub's own file view shows the source and does not run it.

To host a copy from a fork: in *Settings → Pages* choose *Deploy from a branch*, branch `main`,
folder `/ (root)`. The site address opens `index.html`, which forwards to `mpm_BC_viz.html`.

## What you can change

Notch layout (edge, central, two offset), notch length and crack angle, material properties,
boundary conditions, loading speed, grid resolution and the magnification of the deformation.
The plate can be colored by vertical, horizontal or shear strain (in %, with an adjustable ±
range) or by vertical stress. The load curve can be saved as CSV and the plate as PNG.

The load–displacement curve sits under the plate, with a dot at its leading end, so both can be
watched together. On wide screens they stay in view while you scroll the settings.

## Crack angle and anisotropy

The **Crack angle** slider turns the crack from 0° to 90°, measured from the vertical loading
axis: 0° is a crack along the load, 90° is a crack across it (the default). Edge notches are
limited to 30°–90°, since a notch cannot run along the edge it starts from. Negative angles are
not needed: a mirrored crack gives the same result under this symmetric loading.

**Sweep crack angle** runs the current set-up at 0°, 15° … 90° (30°, 45° … for edge notches) and
an intact plate, one after the other. It plots the peak edge stress against angle with the intact
strength as a dashed line, and shows the final crack for each angle. The sweep uses at most 50
grid cells and can be cancelled; it takes roughly 75 s for tension on a laptop (measured in
headless Firefox on macOS) and much longer in compression.

![Crack angle sweep for a central crack in tension](docs/sweep.png)

Central crack, 30 % of the width, tension, 50 cells (peak edge stress, MPa; intact plate 4.97):

| Angle from vertical | 0° | 15° | 30° | 45° | 60° | 75° | 90° |
|---|---|---|---|---|---|---|---|
| Peak | 4.71 | 4.20 | 3.63 | 3.18 | 2.86 | 2.74 | 3.01 |

A crack across the load weakens the plate most, to about 55–60 % of the intact strength. A crack
along the load barely does: the plate then fails near the loaded edges instead, so the 0° peak is
close to intact. This is an effect of crack orientation in a uniform material, not of a material
with built-in directional properties.

## Crack-tip data

The **Load curve shows** block, under the boundary conditions, has a **Curve** row that chooses what
the curve under the plate plots against displacement, and a **Tip** row (Both, Tip 1, Tip 2) that
appears when the layout has two tips. Each tip is ringed on the plate in the colour of its curve
(blue for tip 1, orange for tip 2), and a readout under the curve lists every quantity for the
moment on screen, including saved moments during playback.

| Curve | What it is |
|---|---|
| Edge load | the load on the chosen edge, as before (the Edge and Force rows apply to this one only) |
| Tip stress | stress normal to the crack direction, averaged ahead of the tip (shear stress τ is in the readout) |
| Crack growth | distance the crack has grown beyond the notch, along the damaged path |
| Crack opening | relative displacement of the two crack faces near the notch mouth, across the original notch line |
| Tip strain | strain normal to the crack direction, averaged ahead of the tip |
| Estimated K | K<sub>I</sub> from the stress ahead of the tip, K = σ<sub>n</sub>√(2πr), with the input K<sub>Ic</sub> as a dashed line (K<sub>II</sub> is in the readout) |

How a tip is found: it is the far end of the damaged material that starts at the notch mouth,
followed particle by particle (damage above 0.5). The local crack direction comes from the last four
particles of that path. Stress, strain and K are averaged over undamaged material 4 to 14 particle
spacings ahead of the tip and within 1.5 spacings of its line. They are blank once there is no
such material, for example after the crack has reached the plate edge. The crack opening is the
mean displacement difference between particles on the two sides within 2.5 spacings of the mouth.
**Save curve (CSV)** writes these quantities for every tip after the first two columns.

![Estimated K at both tips of a central crack](docs/tips.png)

**How good is the estimated K?** Compared with textbook solutions for a plate in tension
(Tada, Paris and Irwin, *The Stress Analysis of Cracks Handbook*, 3rd ed., ASME Press, 2000,
ISBN 978-0-7918-0153-4), taken in the elastic stage at 1,200 steps with the default 30 % notch:

| Case | 50 cells | 70 cells |
|---|---|---|
| Central crack, estimated ÷ textbook K<sub>I</sub> | 1.01 | 0.81 |
| Single edge notch, estimated ÷ textbook K<sub>I</sub> | 0.47 | 0.37 |

The estimate scales with the load, and for a crack at 45° it gives K<sub>II</sub> ≈ K<sub>I</sub> as
theory says. But the smeared crack and the smoothing of the grid lower the stress close to the tip,
and the result depends on the sampling window and the grid. Treat it as a trend, not as a measurement
of toughness, and compare tips and cases with each other rather than with the input K<sub>Ic</sub>.

## Watching the material points

| Control | Effect |
|---|---|
| View | *Continuum* fills the plate; *Material points* draws one dot per point |
| Trails | paths of a sample of points since the start |
| Grid | the background grid, which does not move |
| Speed | slow, normal or fast, for both a live run and playback |
| Play history, time slider | replay or scrub through saved moments of the run |
| Click or tap the plate | track one point: its path, x and y displacement and strain |

![Material points with trails and one tracked point](docs/points.png)

Displacements are magnified on screen (the *Deformation shown* slider), so a point that appears to
cross a grid line may not really have done so. At most 150 moments are saved, fewer on fine grids;
on long runs the gaps between them grow.

## Material

| Input | Range | Default |
|---|---|---|
| Young's modulus E | 5–80 GPa | 20 GPa |
| Poisson's ratio ν | 0–0.45 | 0.2 |
| Tensile strength | 3–10 MPa | 5 MPa |
| Compressive strength (uniaxial) | 10–200 MPa | 50 MPa |
| Mode I toughness K_Ic | 0.6–2 MPa√m | 1.02 MPa√m |
| Mode II toughness K_IIc | 1.5–8 MPa√m | 3 MPa√m |

Each toughness sets a fracture energy through Irwin's relation in plane strain,
G = K²(1−ν²)/E [4]. K_Ic controls tensile cracking; K_IIc controls how quickly shear failure
softens.

| Deformation mode | What mainly acts |
|---|---|
| Tension, one end pulled | tensile strength, K_Ic |
| Shear, tension with shear | tensile strength, K_Ic; compressive strength and K_IIc only where compressed material fails in shear |
| Compression | compressive strength, K_IIc; tensile cracks can still form |

There is no combined mixed-mode criterion: the tensile and shear mechanisms act independently.

**The toughness you type is not necessarily the toughness the plate shows.** In a check against
linear elastic fracture mechanics for a central crack (breaking load, secant width correction,
E = 20 GPa, ν = 0.2), the recovered K_Ic was 0.55 to 1.62 times the input, depending on the
tensile strength, K_Ic itself and the notch length. The smeared process zone is often as long as
the notch. For quantitative fracture toughness use a sharp-crack method instead.

![Shear bands around a central crack in compression](docs/compression.png)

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
- Shear failure: Mohr–Coulomb plasticity with a fixed 35° friction angle and no dilation, only
  where the in-plane mean stress is compressive and there is no tensile damage. Cohesion follows
  from the compressive strength and softens to 10 % as plastic slip accumulates.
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
| Toughness to fracture energy | G = K²(1−ν²)/E |
| E = 60 GPa, ν = 0.35 | plane-strain stiffness within 2 % |
| Intact plate in compression, 50 and 100 MPa | peak within 3 % of the compressive strength |
| Compression with side rollers | shear failure starts within 3 % of the Mohr–Coulomb stress |
| Notched plate in compression | weaker than intact, and weaker with lower K_IIc |
| Crack angle from the vertical | 0° vertical, 90° horizontal, 45° at 45°; length and centre kept |
| Crack across the load against along it | across below 80 % of intact; along above 85 %, and 1.3 times the across peak |
| Sweep | gives the same peaks as single runs, in small time slices, and records each final crack |
| Crack tips | start at the notch ends for every layout and angle; crack growth never decreases and is zero while elastic |
| Estimated K | central crack within 0.8–1.25 of the textbook value; edge notch 0.3–0.7 (known low); K ∝ load; K<sub>II</sub> ≈ K<sub>I</sub> at 45° |
| Crack opening | grows with load, and by more than ten times after cracking |
| Saved history | keeps the tip data of every saved moment |
| Default tension with and without compressive strength | same peak |
| Saved history | keeps start and end, stays within its frame limit |

Measured for the default case:

| Grid cells | Peak nominal stress (MPa) | Work by the grips (J) | Fracture energy × ligament (J) |
|---|---|---|---|
| 50 | 2.81 | 3.93 | 3.50 |
| 70 | 2.81 | 3.98 | 3.50 |
| 100 | 2.79 | 3.95 | 3.50 |

(These use G = 50 J/m². The page's default slider value, K_Ic = 1.02 MPa√m, gives 49.9 J/m² and a
peak of 2.80 MPa at 70 cells.)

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
- A run stops when the load falls below 8 % of its peak, or at a travel limit set from the
  strength and modulus, so the curve does not reach zero.
- With ductile settings (high K_IIc) the compressive peak can exceed the compressive strength,
  by up to 16 % in one case tried (30 MPa), because the protected end strips restrain the plate.
- Compression runs take much longer than tension runs, about a minute or more.
- Tip stress, strain and K are averages over a window of a few particles, in a smeared crack on a grid.
  They vary with grid size, and the estimated K was 0.4–0.5 of the textbook value for an edge notch.
  Tip data are shown only as long as there is undamaged material ahead of the tip.
- A tip is found from damage, so it can jump when two cracks join, and it is blank for a plate that
  has fully parted. The two tips of a symmetric crack can differ because of small asymmetries.
- In the angle sweep, neighbouring angles can differ by about 6 % through small asymmetries, so
  the curve is not smooth; the sweep is one run per angle. Slanted cracks are stair-stepped by
  the grid, and a sweep at 50 cells can differ from a run at 70 cells (4.71 against 4.82 MPa at 0°).
  The angle trend was checked for a central crack in tension only.
- The peak is less certain than the grid table suggests. Driving one edge instead of both gave
  2.64 MPa against 2.81 MPa (roller bottom, 50 cells), because small asymmetries change how the
  crack runs. At 0.02 m/s the default peak was 2.60 MPa against 2.81 MPa at 0.06 m/s.
- The edge force includes damping and inertia: about 0.05 MPa at 0.06 m/s in one shear check,
  which matters when the load is small.
- The crack-band factor was calibrated in tension only. Energy under shear or mixed loading is
  unverified.
- Compressive failure is a simple shear law: no cap, no dilation, no crack-face contact and a
  fixed friction angle. It has been checked against hand solutions, not against experiments.
- Damage can appear along the border of the protected strip next to a held edge.
- The solver runs on the main browser thread; 100 cells is slow, especially on phones.
- Browser testing so far: Firefox on macOS. Chrome, Edge, Safari and real phones are untested.

## GitHub repositories referred to, and credits

The page has **no runtime dependencies** and no code is copied from another project.

| Repository | How this tool relates to it | License |
|---|---|---|
| [yuanming-hu/taichi_mpm](https://github.com/yuanming-hu/taichi_mpm) | Reference implementation of the MLS-MPM method [2]; not used as code | MIT |
| [geomechanics/mpm](https://github.com/geomechanics/mpm) | This is a side project of work on a fork of it; none of its code is used here | MIT |
| [nodejs/node](https://github.com/nodejs/node) | Runs the tests and tools (built-in `node:test`); not needed to use the page | MIT and others, see its `LICENSE` |
| [mozilla-firefox/firefox](https://github.com/mozilla-firefox/firefox) | Browser driven by `tools/screenshot.mjs` | MPL-2.0 and others |
| [actions/checkout](https://github.com/actions/checkout) (v7) | CI workflow | MIT |
| [actions/setup-node](https://github.com/actions/setup-node) (v7) | CI workflow | MIT |
| [actions/runner-images](https://github.com/actions/runner-images) | The `ubuntu-latest` machine the CI workflow runs on | MIT |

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
4. G.R. Irwin (1957). Analysis of stresses and strains near the end of a crack traversing a
   plate. *Journal of Applied Mechanics* 24(3), 361–364.
   [doi:10.1115/1.4011547](https://doi.org/10.1115/1.4011547)

## Author

[jurassicteddy](https://github.com/jurassicteddy), co-authored with Claude (Anthropic).

## License

[MIT](LICENSE)
