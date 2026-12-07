# Data sources

Retrieved from the public links below. The paper PDF and page crops are not redistributed in this repo (copyright); use the DOI/public link to check the readings.

## Selected experimental data

Kento Masuyama and Steven R. H. Barrett (2013), *On the performance of electrohydrodynamic propulsion*, Proceedings of the Royal Society A 469, 20120623. DOI: https://doi.org/10.1098/rspa.2012.0623

Public full-text PDF: https://fenix.tecnico.ulisboa.pt/downloadFile/3779579675493/hydrodynamicpinetrees.pdf

`experiment.csv` is hand-digitized, **not author-supplied raw data**. Figure 11(a): black open circles, single-stage d=1 cm, positive polarity, emitter current versus total voltage. Figure 11(b): same black open series, thrust versus V/d. Because d=1 cm, its numerical x-axis values in kV/cm equal applied kV. Source PDF page 12 (printed page 11), read from a 4x raster crop. We read the marker centers, not the connecting lines, at nominal 9,10,11,12,13 kV. Values rounded to 5–10 microamps / 0.1 mN; conservatively allow digitization errors ±0.15 kV, ±5 microamps, ±0.5 mN. Instrumental errors are additional: paper states typical relative voltage/current/thrust errors 3.0%/12.5%/0.004%; the balance resolution is 0.01 g (~0.098 mN). Use the larger digitization allowance for thrust, not the tiny stated relative error. Ion mobility varies ~±15% with humidity according to the paper.

Pixel calibration in the included crop: Fig11a x0=152px, x40kV=544px; y0mA=725px,y0.50mA=68px. Black marker centers approximately (240,646),(250,542),(260,422),(270,278),(279,121). Fig11b x0=645px,x15=1037px; y0mN=725px,y30mN=68px; centers approximately (880,634),(906,558),(932,460),(958,358),(984,248). Pixel readings are approximate and intentionally rounded. Plot bars combine the digitization allowance with the paper's typical voltage/current error in quadrature; these are illustrative uncertainty allowances, not independently established confidence intervals. Thrust bars use ±0.5 mN digitization allowance.

Experimental geometry (section 3, use this rather than abstract): 400 mm straight 32 AWG tinned-copper emitter, ~0.202 mm diameter; 6.35 mm OD aluminum tube collector; gap measured from wire position to collector top. Single stage. Suspended balance measures net device thrust, not gas body force. Humidity not specified point-by-point. Abstract mentions 35 SWG but methods explicitly say 32 AWG; our tip uses the methods value.

Solver has only concentric annular-sheet emitters/block collectors, not a straight wire and round tube. Closest perimeter-matched surrogate: bore diameter 400/pi=127.324 mm, tip radius0.101 mm, emitter thickness2 mm, wall6.35 mm, collector length6.35 mm, front gap10 mm, stages1, bellmouthfalse, mobility2e-4 SI. This is a geometry-transfer test, not matched-geometry validation. No empirical coefficient is fitted. Diameter exceeds the UI's 70 mm slider ceiling; the headless core accepts it. It must NOT be mistaken for a preset validated ring thruster.

## Other sources checked, not used as measured points

- Nguyen Tuan Dung, François Rogier & Konstantinos Kourtzanidis, *Electrohydrodynamic characteristics of a needle-to-ring positive corona discharges: self-consistent modeling and turbulence effects*, J Phys D 58 (2025)045210, DOI https://doi.org/10.1088/1361-6463/ad8c53 ; https://google.iopscience.iop.org/article/10.1088/1361-6463/ad8c53 . Needle-to-ring topology is axisymmetric but this app cannot represent its on-axis needle. Public search text gives experimental ignition7.1/7.4/8.0kV at20/25/30mm and fitted I-V coefficients, but extracted body loses formula units. Not converted into invented points or ring-thruster validation.
- https://link.springer.com/article/10.1007/s00348-026-04322-y : needle/cylinder EHD fan,22mm diameter,11mm spacing,positive4–14kV. Search text reports strong humidity/seeding bias; no author raw data obtained. Not treated as a ring-sheet dataset.
- A YouTube (Plasma Channel) exit-speed figure was not used as experimental validation: voltage, measurement plane, area/peak averaging and electrode profile were not independently established here.

No exact positive-DC annular-sheet-to-annular-block I-V/stand-thrust dataset was found in this search. No purchase, author contact, or account login was attempted.
