# Validation results

The app is numerically checked, but it is **not experimentally validated for the ring thruster**. Do not use these numbers to size hardware.

## Grid refinement

The source has a fixed physical size, not one cell. Electrical cells are refined independently: 1, 0.5 and 0.25 mm. All 12 runs use the SAME temporally settled 1 mm gas velocity field for that case, interpolated onto each electrical grid. Thus gas drift is retained, without comparing different flow times. The repeated speed/time columns describe that prescribed input, NOT independent refined-grid flow solves. This verifies electrical current and gas-force convergence, NOT spatial airflow convergence. Full refined-grid Navier–Stokes runs were cancelled because of cost; partial runs are supplemental evidence, not called complete.

|Stages|kV|Grid|h / mm|Current / µA|Gas force / mN|Prescribed mean / m/s|Source time / s|Source change|Flow input|
|---:|---:|---|---:|---:|---:|---:|---:|---:|---|
|3|22|fine|1.00|566.04|25.712|2.539|0.290|0.04%|steady|
|3|22|finer|0.50|531.00|24.777|2.539|0.290|0.04%|steady|
|3|22|finest|0.25|515.42|24.542|2.539|0.290|0.04%|steady|
|3|30|fine|1.00|2028.43|90.497|4.378|0.251|0.52%|steady|
|3|30|finer|0.50|1991.43|91.822|4.378|0.251|0.52%|steady|
|3|30|finest|0.25|1976.84|92.666|4.378|0.251|0.52%|steady|
|1|22|fine|1.00|145.22|7.346|1.605|0.250|0.22%|steady|
|1|22|finer|0.50|136.86|6.969|1.605|0.250|0.22%|steady|
|1|22|finest|0.25|132.29|6.821|1.605|0.250|0.22%|steady|
|1|30|fine|1.00|536.95|28.683|2.947|0.251|0.04%|steady|
|1|30|finer|0.50|532.98|28.723|2.947|0.251|0.04%|steady|
|1|30|finest|0.25|529.86|28.700|2.947|0.251|0.04%|steady|

### Two finest levels and Richardson estimate

|Stages|kV|Current change|Force change|Fine vs finest current / force|Richardson current estimate|Richardson force estimate|
|---:|---:|---:|---:|---|---|---|
|3|22|2.93%|0.95%|9.82% / 4.77%|p=1.17; limit 502.94 µA; fine error ≈12.5%|p=1.99; limit 24.46 mN; fine error ≈5.1%|
|3|30|0.73%|0.92%|2.61% / 2.34%|p=1.34; limit 1967.33 µA; fine error ≈3.1%|p=0.65; limit 94.15 mN; fine error ≈3.9%|
|1|22|3.34%|2.13%|9.77% / 7.71%|p=0.87; limit 126.80 µA; fine error ≈14.5%|p=1.35; limit 6.72 mN; fine error ≈9.2%|
|1|30|0.59%|0.08%|1.34% / 0.06%|No reliable estimate: observed order outside [0.5, 4]: not asymptotic, no reliable Richardson estimate|No reliable estimate: oscillatory convergence (differences change sign): no reliable Richardson estimate|

A three-grid Richardson extrapolation is a discretization estimate, not a measured accuracy guarantee. It assumes the observed order continues on finer grids. Staircase geometry and the source approximation can violate that assumption. Grid-study data: `data/convergence.csv`; full residuals, runtimes and flags in `data/numerical-results.json`.

## The source approximation still matters

Peek onset is matched to an analytic cylindrical corona model inside a fixed **3 mm** gas-side disk around the annular leading edge (270° gas sector). The outer field supplies an arc-averaged potential; charge injection is closed against the analytic current. The disk is an assumed model, not resolved 0.1 mm metal curvature. No measured current, force or velocity was used to fit a multiplier. Changing the matching radius changes the model, not just the mesh.

|Matching radius / mm|kV|Finest current / µA|Finest gas force / mN|Flow feedback|
|---:|---:|---:|---:|---|
|2|22|40.95|2.835|no|
|2|30|403.69|23.970|no|
|4|22|191.12|9.569|no|
|4|30|586.17|32.002|no|
|3|22|132.29|6.821|prescribed 1 mm|
|3|30|529.86|28.700|prescribed 1 mm|

That spread is model-form uncertainty. It is **not** covered by the smaller grid-error percentages. The 2/4 mm rows omit gas feedback, so they are a sensitivity comparison, not a pure one-parameter experiment. The original one-cell formulation and its mesh drift are preserved in the numerical JSON.

## Experiment comparison — failed transfer test

Masuyama & Barrett (2013), DOI [10.1098/rspa.2012.0623](https://doi.org/10.1098/rspa.2012.0623), Fig.11(a,b), positive corona, one stage, 10 mm gap. Five marker readings were hand-digitized, not supplied by the authors. Digitization allowances: ±0.15 kV, ±5 µA and ±0.5 mN; the paper also gives typical 3% voltage and 12.5% current measurement uncertainty.

The experiment used a **400 mm straight wire and 6.35 mm round tube**. This app cannot represent those profiles exactly. The comparison uses an annular surrogate with the same emitting perimeter (bore 400/π mm), tip 0.101 mm, 10 mm gap, 6.35 mm wall/collector, 2 mm sheet emitter, no inlet lip, mobility 2e-4 m²/Vs. Its block collector, sheet emitter and curved topology differ. This mismatch is a limit, not an excuse to claim agreement. Emitter current is compared to solver injected current; measured stand thrust is compared to gas force with the observable mismatch stated.

|kV|Measured emitter µA|Sim injected µA|Current error|Measured thrust mN|Sim gas force mN|Force error|
|---:|---:|---:|---:|---:|---:|---:|
|9|60|0.00|-100.0%|4.1|0.000|-100.0%|
|10|140|0.00|-100.0%|7.6|0.000|-100.0%|
|11|230|0.00|-100.0%|12.1|0.000|-100.0%|
|12|340|0.00|-100.0%|16.7|0.000|-100.0%|
|13|460|0.00|-100.0%|21.8|0.000|-100.0%|

This comparison does **not** validate the ring geometry. An onset/geometry mismatch can produce zero current over the measured range; zero is reported rather than fitted away. See `images/sim-vs-experiment-*.png`, `data/experiment.csv`, and `SOURCES.md` for the readings and uncertainty. No exact positive-DC annular-sheet/block dataset was located. Needle-to-ring datasets exist, but the current app has no on-axis needle.

## Steady airflow

The UI labels the result STEADY or TRANSIENT using the area-mean exit-speed history. A steady label means less than 2% variation over the last 20% of elapsed physical time after a minimum settling window; it does not mean every part of the flow is steady or mesh-converged. Caps and final window changes are retained, not hidden. `images/airflow-settling.png` shows the histories. The saved 63%-rise time is descriptive, not an independently fitted exponential time constant. Gas forcing is frozen during the flow run, then electrical drift is re-closed once; full two-way steady coupling and turbulence validation remain open.

## Remaining limits

Gas force is not stand thrust. Humidity, true teeth, ion chemistry, diffusion, opposite-polarity collector corona, heat, 3D supports, supply limits and arcs are absent. Electrical far boundaries represent a grounded enclosure. Numerical convergence cannot fix those omissions. High-voltage operation requires qualified supervised-lab review, current limiting and stored-energy/discharge controls. No spark-over screen here is a safe hardware rating.

## Released fine results and remaining numerical error

|Stages|kV|Current µA|Gas force mN|Mean / peak m/s|Time s|Final20% variation|Conservative mesh current / force|
|---:|---:|---:|---:|---|---:|---:|---|
|3|22|566.04|25.712|2.539 / 3.495|0.290|0.035%|15.6% / 5.5%|
|3|30|2028.40|90.496|4.378 / 6.148|0.251|0.520%|3.7% / 5.9%|
|1|22|145.28|7.350|1.605 / 2.266|0.250|0.223%|19.8% / 11.0%|
|1|30|536.92|28.682|2.947 / 4.357|0.251|0.041%|1.3% / 0.1%|

All four cases pass the requested <10% change between the two finest electrical levels; released fine values are within 15% of the finest. Richardson point estimates put fine current within about 15% of the inferred limit where extrapolation is supported, but conservative GCI-inclusive current bounds reach about 20% at one stage/22 kV. These are numerical estimates, not total physical accuracy. The UI quotes the conservative figure and says unknown for untested settings. All four fine-flow runs meet the <2% temporal criterion after max(0.25 s, 8 through-flow times). The study disabled the wall-clock cap; interactive flow can stop as TRANSIENT at 45 seconds.

The experiment transfer test underpredicts BOTH current and force by 100% at every measured point: the surrogate predicts no corona at 9–13 kV. No factor was fitted to conceal that failure. The source matching radius was raised from 2 to 3 mm for numerical resolvability, not to hit data; this changes model-form predictions substantially.

The old test demanding I·d/µ agreement within 20% was inappropriate for curved/escaping/reverse-stage ion paths. It now checks an independent cell-centred cylindrical gas-force integral against the face-upwind integral within 5%. The 1D ratio stays visible; no physical constant was changed to satisfy that check.
