# Ion Thruster Simulator

[![tests](https://github.com/codingwken/ion-thruster-simulator/actions/workflows/test.yml/badge.svg)](https://github.com/codingwken/ion-thruster-simulator/actions/workflows/test.yml)

**▶ Live demo: https://codingwken.github.io/ion-thruster-simulator/** (runs in your browser, no install)

An offline, interactive simulator for **electrohydrodynamic (EHD) "ion-wind" ring thrusters**: no propeller, no moving parts. High voltage on a sharp ring emitter creates a corona; the ions drift to a grounded collector and drag air with them.

Change the voltage or geometry and the app re-solves the physics: electric field, space charge, current, gas force and the resulting airflow, then shows it as a rotatable 3D view.

![Simulator HUD](docs/images/HUD-desktop-1600x1000.png)

## Run it

**No install needed.** Download [`dist/Ion-Thruster-Simulator.html`](dist/Ion-Thruster-Simulator.html) and open it in Chrome or Edge. It runs fully offline, including on a phone browser.

Developers (Node 18+, no dependencies):

```bash
npm run build   # inlines src/ into dist/Ion-Thruster-Simulator.html
npm test        # builds, then runs every test in test/
```

## What it does

- **Sliders:** voltage (5–60 kV), emitter-collector gap, stage spacing, number of stages, bore diameter, emitter tip radius, ion mobility.
- **Outputs:** current, power, axial gas force (mN and grams), mN/W, mean and peak exit air speed, intake speed, flow rate, corona onset.
- **Voltage sweep:** 12 fine-grid solves from 5 to 60 kV, with I-V and force-V plots and a results table.
- **Spark-over screen:** each gap is checked against an air-breakdown fit and flagged OK / CAUTION / LIKELY SPARK.
- **Views:** a 3D revolved view with ion-drift particles and air tracers, plus a 2D cross-section of potential, charge, field and air speed.
- **Export:** PNG of the view and CSV of results and sweeps.

## How the model works

A finite-volume, **2D axisymmetric (r, z)** solver written in plain JavaScript (Float64 arrays, runs in a Web Worker):

| Piece | Method |
|---|---|
| Electric potential | Poisson equation with space charge, `div(eps0 grad V) = -rho`, red-black SOR |
| Ion transport | Unipolar drift, `div[rho(mu E + u)] = 0`, nonlinear upwind (Gummel-style) update |
| Corona injection | Kaptzov condition with Peek onset field, applied through an analytic near-tip model (the 0.1 mm tip can't be meshed) |
| Airflow | Incompressible axisymmetric Navier-Stokes, staggered grid, pressure projection, body force `rho E` |
| Coupling | Air velocity is fed back into ion drift and the electrical solve is re-closed |

Current comes from collector flux, power from V x I, and force from a volume integral of `rho E`. **No constants are fitted to make outputs match a target.**

## Testing and verification

`test/` contains regression and physics tests:

- **Analytic benchmarks:** coaxial Laplace field and coaxial unipolar corona (charge conservation, voltage and current against the analytic solution, within 1–2%).
- **Independent force check:** the solver's force is compared with a separate cell-centred volume integral.
- **Grid convergence:** 1 / 0.5 / 0.25 mm electrical grids with Richardson extrapolation. Current and force change 0.1–3.3% between the two finest grids.
- **Spark screen:** units, thresholds, limiting-gap selection.
- **UI/rendering:** built-artifact checks, HUD, hidden-canvas startup, slider ranges.

![Grid convergence](docs/images/grid-convergence.png)

## Validation status: read this

The solver is **numerically checked, not experimentally validated** for ring thrusters.

I ran a transfer test against published data (Masuyama & Barrett 2013, [doi:10.1098/rspa.2012.0623](https://doi.org/10.1098/rspa.2012.0623)), a wire-to-tube thruster at 9–13 kV. The model **predicted no corona where the experiment drew 60–460 µA**. The geometry differs (the app can only represent annular rings), but the result shows the onset model is too conservative. I report the failure as-is instead of tuning constants to hide it.

![Sim vs experiment](docs/images/sim-vs-experiment-current.png)

Other known limits: gas force is not measured stand thrust; airflow isn't grid-refined; results move about ±40% with the assumed near-tip model radius; humidity, ion chemistry, true serrated teeth and arcs are not modeled.

Full details: [`docs/VALIDATION.md`](docs/VALIDATION.md) and [`docs/SOURCES.md`](docs/SOURCES.md). Raw grid-study data: [`docs/data/`](docs/data).

**Use it to compare designs, not to size hardware.** A bench test sets the real numbers.

## Why I built it

I'm interested in whether ion-wind propulsion can be a quiet alternative to propellers for small drones, and in how detectable it is compared with a propeller. Before building hardware, I wanted a tool to see how voltage, gap and stage count trade off against current, thrust and spark-over risk. This is the first step toward supervised bench testing with faculty at West Point.

## Safety

5–60 kV hardware can kill. The spark-over screen is an engineering estimate, **not** a safe operating rating. Any hardware testing needs qualified supervised-lab review, current limiting, and stored-energy/discharge controls. Ozone and arcs are not simulated.

## Project layout

```
src/        solver.js (physics core), hud.js (3D/HUD rendering), app.html (UI)
test/       physics + UI regression tests
dist/       built single-file offline app
docs/       validation report, numerical notes, sources, plots, data
```

## Author

Keneth-Ryan De Souza, Cadet, U.S. Military Academy (Class of 2030).
Developed with AI coding assistants; design decisions, testing criteria and validation review are mine.

Not an official U.S. Army or USMA product. Views and results are my own.

## License

MIT. See [LICENSE](LICENSE).
