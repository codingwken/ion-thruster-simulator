/* Axisymmetric unipolar EHD laboratory. SI units internally. No dependencies. */
(function (root) {
  "use strict";
  const EPS = 8.8541878128e-12,
    AIR = 1.204,
    NU = 1.5e-5;
  const defaults = {
    voltage: 22,
    gap: 12,
    spacing: 30,
    stages: 3,
    diameter: 40,
    wall: 4,
    emitter: 4,
    collector: 8,
    tip: 0.1,
    mobility: 2e-4,
    bellmouth: true,
    eddy: 0,
  };
  const peek = (a) => 3.1e6 * (1 + 0.0308 / Math.sqrt(a));
  // Schumann engineering fit at STP: Eb[kV/cm]=24.36+6.72/sqrt(d_cm).
  // This is a geometry screen, not a streamer/arc simulation or a safe supply rating.
  function assessSpark(p, collectorField = 0) {
    const gaps = [];
    const add = (kind, stage, d) => {
      if (!Number.isFinite(d) || d <= 0)
        throw new RangeError("Spark assessment requires positive " + kind + " clearance");
      const breakdownKVmm = (24.36 + 6.72 * Math.sqrt(10 / d)) / 10,
        gradientKVmm = p.voltage / d,
        ratio = gradientKVmm / breakdownKVmm;
      gaps.push({
        kind,
        stage,
        gapMM: d,
        gradientKVmm,
        breakdownKVmm,
        ratio,
        cleanVoltageKV: 0.7 * breakdownKVmm * d,
      });
    };
    if (
      !Number.isFinite(p.voltage) ||
      p.voltage < 0 ||
      !Number.isInteger(p.stages) ||
      p.stages < 1 ||
      !Number.isFinite(collectorField) ||
      collectorField < 0
    )
      throw new RangeError("Invalid spark assessment inputs");
    for (let s = 1; s <= p.stages; s++) {
      add("front gap", s, p.gap);
      if (s < p.stages) add("stage-to-stage", s, p.spacing - p.gap - p.collector);
    }
    const limiting = gaps.reduce((a, b) => (b.cleanVoltageKV < a.cleanVoltageKV ? b : a)),
      level =
        limiting.ratio >= 0.95
          ? "LIKELY SPARK"
          : limiting.ratio >= 0.7 || collectorField >= 3e6
            ? "CAUTION"
            : "OK";
    return {
      ...limiting,
      level,
      limitingGap: limiting.kind,
      collectorField,
      collectorFieldCaution: collectorField >= 3e6,
      maxCleanVoltageKV: limiting.cleanVoltageKV,
      gaps,
      message:
        level === "CAUTION"
          ? "near spark-over — find the real limit on the bench"
          : level === "LIKELY SPARK"
            ? "gap field approaches uniform-field breakdown; space charge cannot stabilize beyond that"
            : "below the screening thresholds — not a certified safe voltage",
    };
  }
  const pause = () => new Promise((r) => setTimeout(r, 0));
  const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

  /* Uniform square cells. Every spacing divides 1 mm, so integer-mm electrode edges lie
   exactly on cell faces (true for the v3 and 1-stage test geometries); other values
   are staircased to the nearest cell centre, an O(h) geometric error. */
  const grids = { coarse: 2e-3, fine: 1e-3, finer: 5e-4, finest: 2.5e-4 };

  /* Embedded analytic near-tip model (replaces the old one-cell source + h-dependent factor).
   ASSUMPTIONS (all constants listed here):
   - The emitter's inward leading edge (corner at r=R, z=stage position) is a ring edge of
     tip radius a = p.tip. Inside a FIXED PHYSICAL radius rs=SAMPLING_RADIUS around that
     edge the field is approximated by a 2D cylindrical (wire) unipolar corona: rs << R,
     so ring curvature is neglected inside rs; the corner's non-circular outer field is
     represented only through its arc-averaged potential at rs.
   - Ions are emitted into the gas sector of angle SECTOR = 3π/2 (gas side of a 90° metal
     corner); current per unit ring length I' = SECTOR·eps·mu·K, with K defined below.
   - Kaptzov: the tip surface field equals Peek's onset field E0 (delta=1).
   - Coaxial unipolar solution: (rE)^2 = (aE0)^2 + K (r^2 - a^2); rho = eps K /(r E).
   The outer finite-volume mesh supplies V_s = mean potential on the gas-side arc r=rs
   (ARC_POINTS points, conductor-aware bilinear interpolation). The inner model converts
   Vapp - V_s into the Kaptzov current; the gas cells inside rs carry the analytic charge
   profile scaled by a source factor q that is iterated until the mesh's net current out of
   that physical disk equals the inner-model current. No constant here was fitted to
   measured voltage, current, thrust or speed. rs is a modelling choice; its sensitivity
   is reported in numerical-results.json. */
  /* rs=3 mm: rs=2 mm was tried first and FAILED the mesh criterion (1-stage 22 kV current
   changed 16% from 0.5 to 0.25 mm; onset error from the re-entrant corner singularity,
   observed order ~1.3). rs is chosen for numerical resolvability (3 interactive cells), not
   fitted to data; predictions change strongly with rs (see numerical-results.json). */
  const SAMPLING_RADIUS = 3e-3,
    SECTOR = 1.5 * Math.PI,
    ARC_POINTS = 96;
  function drop(K, a, E0, rs) {
    if (!(K > 0)) return a * E0 * Math.log(rs / a);
    const B = a * a * (E0 * E0 - K);
    const P = (r) => {
      const s = Math.sqrt(K * r * r + B);
      if (B > 0) {
        const sb = Math.sqrt(B);
        return s - sb * Math.log((sb + s) / r);
      }
      if (B < 0) {
        const sb = Math.sqrt(-B);
        return s - sb * Math.atan(s / sb);
      }
      return s;
    };
    return P(rs) - P(a);
  }
  function solveK(dV, a, E0, rs) {
    if (!(dV > drop(0, a, E0, rs))) return 0;
    let lo = 0,
      hi = Math.max(1, 4 * (dV / rs) ** 2);
    while (drop(hi, a, E0, rs) < dV) hi *= 4;
    for (let it = 0; it < 200 && hi - lo > 1e-13 * hi; it++) {
      const mid = (lo + hi) / 2;
      if (drop(mid, a, E0, rs) < dV) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  }
  // Tip field implied by a given K and drop (used for the Kaptzov residual).
  function tipField(K, dV, a, rs) {
    if (drop(K, a, 0, rs) >= dV) return 0;
    let lo = 0,
      hi = 1e6;
    while (drop(K, a, hi, rs) < dV) hi *= 2;
    for (let it = 0; it < 200 && hi - lo > 1e-13 * hi; it++) {
      const mid = (lo + hi) / 2;
      if (drop(K, a, mid, rs) < dV) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  }
  const density = (K, a, E0, r) => {
    r = Math.max(r, a);
    const rE = Math.sqrt((a * E0) ** 2 + K * (r * r - a * a));
    return (EPS * K) / rE;
  };
  const nearTip = {
    samplingRadius: SAMPLING_RADIUS,
    sectorAngle: SECTOR,
    arcPoints: ARC_POINTS,
    drop,
    solveK,
    tipField,
    density,
  };

  function buildMesh(params, quality, opts = {}) {
    const p = { ...defaults, ...params },
      h = grids[quality];
    if (!h) throw new RangeError("Unknown grid quality " + quality);
    const rs = opts.samplingRadius || SAMPLING_RADIUS;
    const R = p.diameter / 2000,
      end = ((p.stages - 1) * p.spacing) / 1000 + p.gap / 1000 + p.collector / 1000,
      Lr = R + 0.04,
      Lz = end + 0.13;
    const nr = Math.ceil(Lr / h - 1e-6),
      nz = Math.ceil(Lz / h - 1e-6),
      dr = Lr / nr,
      dz = Lz / nz,
      z0 = -0.05,
      N = nr * nz;
    const V = new Float64Array(N),
      rho = new Float64Array(N),
      solid = new Uint8Array(N),
      stage = new Int8Array(N).fill(-1),
      source = new Int8Array(N).fill(-1),
      uz = new Float64Array(N),
      ur = new Float64Array(N),
      Ez = new Float64Array(N),
      Er = new Float64Array(N),
      srcRho = new Float64Array(N);
    for (let j = 0; j < nr; j++)
      for (let i = 0; i < nz; i++) {
        const k = j * nz + i,
          r = (j + 0.5) * dr,
          z = z0 + (i + 0.5) * dz;
        for (let s = 0; s < p.stages; s++) {
          const a = (s * p.spacing) / 1000;
          if (r >= R && r < R + p.wall / 1000) {
            if (z >= a - p.emitter / 1000 && z < a) {
              solid[k] = 1;
              stage[k] = s;
              V[k] = p.voltage * 1000;
            }
            if (z >= a + p.gap / 1000 && z < a + (p.gap + p.collector) / 1000) {
              solid[k] = 2;
              stage[k] = s;
              V[k] = 0;
            }
          }
        }
        if (p.bellmouth && z >= -0.012 && z < -0.004) {
          const ri = R + 0.008 - Math.sqrt(Math.max(0, 0.008 ** 2 - (z + 0.004) ** 2));
          if (r >= ri && r <= R + 0.008 + p.wall / 1000) solid[k] = 3;
        }
      }
    const emit = [];
    for (let s = 0; s < p.stages; s++) {
      const rc = R,
        zc = (s * p.spacing) / 1000,
        cells = [],
        dist = [];
      let gas = -1,
        metal = -1,
        best = 1e9;
      for (let j = 0; j < nr; j++)
        for (let i = 0; i < nz; i++) {
          const k = j * nz + i,
            d = Math.hypot((j + 0.5) * dr - rc, z0 + (i + 0.5) * dz - zc);
          if (d <= rs && !solid[k] && source[k] < 0) {
            cells.push(k);
            dist.push(d);
            source[k] = s;
            if (d < best) {
              best = d;
              gas = k;
            }
          }
        }
      if (gas < 0) continue;
      const jm = Math.floor(rc / dr + 0.5),
        im = Math.floor((zc - z0) / dz - 0.5);
      metal = jm * nz + im; // metal cell at the corner
      emit.push({
        s,
        rc,
        zc,
        gas,
        metal,
        cells: Int32Array.from(cells),
        dist: Float64Array.from(dist),
        sourceArea: cells.length * dr * dz,
      });
    }
    // Face tables. Conductors (1,2) and far boundaries are Dirichlet AT THE FACE (distance h/2);
    // the insulating lip (3) and the axis are zero-flux.
    const fN = new Int32Array(4 * N).fill(-2),
      fInv = new Float64Array(4 * N),
      fA = new Float64Array(4 * N),
      vol = new Float64Array(N);
    const diag = new Float64Array(N),
      bconst = new Float64Array(N),
      cw = new Float64Array(4 * N);
    for (let j = 0; j < nr; j++)
      for (let i = 0; i < nz; i++) {
        const k = j * nz + i;
        if (solid[k]) continue;
        vol[k] = (j + 0.5) * dr * dr * dz;
        const nb = [
            i < nz - 1 ? k + 1 : -1,
            i > 0 ? k - 1 : -1,
            j < nr - 1 ? k + nz : -1,
            j > 0 ? k - nz : -3,
          ],
          d = [dz, dz, dr, dr],
          A = [(j + 0.5) * dr * dr, (j + 0.5) * dr * dr, (j + 1) * dr * dz, j * dr * dz];
        for (let f = 0; f < 4; f++) {
          const n = nb[f],
            idx = 4 * k + f;
          if (n === -3) continue;
          if (n >= 0 && solid[n] === 3) continue;
          const dirichlet = n < 0 || solid[n] === 1 || solid[n] === 2,
            inv = dirichlet ? 2 / d[f] : 1 / d[f];
          fN[idx] = n;
          fInv[idx] = inv;
          fA[idx] = A[f];
          const w = (A[f] * inv) / vol[k];
          diag[k] += w;
          if (dirichlet) {
            if (n >= 0) bconst[k] += w * V[n];
          } else cw[idx] = w;
        }
      }
    const rJ =
        (Math.cos(Math.PI / nz) / dz ** 2 + Math.cos(Math.PI / nr) / dr ** 2) /
        (1 / dz ** 2 + 1 / dr ** 2),
      omega = 2 / (1 + Math.sqrt(1 - rJ * rJ));
    return {
      p,
      R,
      end,
      nr,
      nz,
      dr,
      dz,
      z0,
      N,
      h,
      V,
      rho,
      solid,
      stage,
      source,
      uz,
      ur,
      Ez,
      Er,
      emit,
      srcRho,
      fN,
      fInv,
      fA,
      vol,
      diag,
      bconst,
      cw,
      omega,
      rs,
    };
  }
  // Red-black SOR to a max-update tolerance [V]; returns {update,sweeps}.
  function poisson(m, maxSweeps, tol) {
    const { nr, nz, V, rho, solid, diag, bconst, cw, omega } = m;
    let change = 0,
      s = 0;
    for (s = 0; s < maxSweeps; s++) {
      change = 0;
      for (let parity = 0; parity < 2; parity++)
        for (let j = 0; j < nr; j++)
          for (let i = (j + parity) % 2; i < nz; i += 2) {
            const k = j * nz + i;
            if (solid[k]) continue;
            const b = 4 * k;
            let sum = rho[k] / EPS + bconst[k];
            if (cw[b]) sum += cw[b] * V[k + 1];
            if (cw[b + 1]) sum += cw[b + 1] * V[k - 1];
            if (cw[b + 2]) sum += cw[b + 2] * V[k + nz];
            if (cw[b + 3]) sum += cw[b + 3] * V[k - nz];
            const d = omega * (sum / diag[k] - V[k]);
            V[k] += d;
            const ad = d < 0 ? -d : d;
            if (ad > change) change = ad;
          }
      if (change < tol) {
        s++;
        break;
      }
    }
    return { update: change, sweeps: s };
  }
  function fields(m) {
    const { nr, nz, V, Er, Ez, solid, fN, fInv } = m;
    for (let k = 0; k < nr * nz; k++) {
      if (solid[k]) {
        Ez[k] = 0;
        Er[k] = 0;
        continue;
      }
      const g = (f) => {
        const n = fN[4 * k + f];
        return n === -2 ? NaN : (V[k] - (n >= 0 ? V[n] : 0)) * fInv[4 * k + f];
      };
      const zp = g(0),
        zm = -g(1),
        rp = g(2),
        rm = -g(3);
      const av = (x, y) =>
        Number.isNaN(x) ? (Number.isNaN(y) ? 0 : y) : Number.isNaN(y) ? x : (x + y) / 2;
      Ez[k] = av(zp, zm);
      Er[k] =
        4 * k + 3 < fN.length && fN[4 * k + 3] === -2 && Math.floor(k / nz) === 0 ? 0 : av(rp, rm);
    }
  }
  // Face normal drift + gas speed (positive = out of cell k).
  function faceSpeed(m, k, f) {
    const n = m.fN[4 * k + f];
    const ef = (m.V[k] - (n >= 0 ? m.V[n] : 0)) * m.fInv[4 * k + f];
    let air = 0;
    if (f < 2) {
      const u = 0.5 * (m.uz[k] + (n >= 0 ? m.uz[n] : m.uz[k]));
      air = f === 0 ? u : -u;
    } else {
      const u = 0.5 * (m.ur[k] + (n >= 0 ? m.ur[n] : m.ur[k]));
      air = f === 2 ? u : -u;
    }
    return { ef, v: m.p.mobility * ef + air };
  }
  /* Upwind nonlinear Gummel cell solve (div E = rho/eps): aq rho^2 + inSpeed rho = inflow.
   Gauss-Seidel over all four sweep orderings; returns max |Δrho| / max source rho. */
  function transport(m, cycles, tol = 0) {
    const { nr, nz, V, rho, solid, source, srcRho, uz, ur, p, fN, fInv, fA, vol } = m,
      mu = p.mobility;
    let err = 0,
      ref = 1e-30;
    for (let k = 0; k < m.N; k++)
      if (source[k] >= 0) {
        rho[k] = srcRho[k];
        if (srcRho[k] > ref) ref = srcRho[k];
      }
    for (let c = 0; c < cycles; c++) {
      err = 0;
      for (let o = 0; o < 4; o++) {
        const jr = o & 1,
          ir = o >> 1;
        for (let jj = 0; jj < nr; jj++) {
          const j = jr ? nr - 1 - jj : jj;
          for (let ii = 0; ii < nz; ii++) {
            const i = ir ? nz - 1 - ii : ii,
              k = j * nz + i;
            if (solid[k] || source[k] >= 0) continue;
            let inSpeed = 0,
              inc = 0;
            for (let f = 0; f < 4; f++) {
              const idx = 4 * k + f,
                n = fN[idx];
              if (n === -2) continue;
              let air;
              if (f < 2) {
                const u = 0.5 * (uz[k] + (n >= 0 ? uz[n] : uz[k]));
                air = f === 0 ? u : -u;
              } else {
                const u = 0.5 * (ur[k] + (n >= 0 ? ur[n] : ur[k]));
                air = f === 2 ? u : -u;
              }
              const sp = mu * (V[k] - (n >= 0 ? V[n] : 0)) * fInv[idx] + air;
              if (sp < 0) {
                const q = -sp * fA[idx];
                inSpeed += q;
                if (n >= 0 && !solid[n]) inc += q * rho[n];
              }
            }
            const aq = (mu / EPS) * vol[k],
              v = inc > 0 ? (2 * inc) / (inSpeed + Math.sqrt(inSpeed * inSpeed + 4 * aq * inc)) : 0,
              d = Math.abs(v - rho[k]);
            if (d > err) err = d;
            rho[k] = v;
          }
        }
      }
      err /= ref;
      if (err < tol) break;
    }
    return err;
  }
  // Net current (per radian) leaving the gas cells of one source disk.
  function sourceOutflow(m, e) {
    let net = 0;
    for (const k of e.cells) {
      for (let f = 0; f < 4; f++) {
        const n = m.fN[4 * k + f];
        if (n === -2 || (n >= 0 && m.source[n] === e.s)) continue;
        const { v } = faceSpeed(m, k, f);
        const rf = v >= 0 ? m.rho[k] : n >= 0 && !m.solid[n] ? m.rho[n] : 0;
        net += rf * v * m.fA[4 * k + f];
      }
    }
    return net;
  }
  // Conductor-aware bilinear interpolation of cell-centred V (ghost values put conductors at faces).
  function interpV(m, r, z) {
    const { nr, nz, dr, dz, z0, V, solid } = m;
    let x = (z - z0) / dz - 0.5,
      y = r / dr - 0.5;
    if (y < 0) y = 0;
    const i0 = Math.max(0, Math.min(nz - 2, Math.floor(x))),
      j0 = Math.max(0, Math.min(nr - 2, Math.floor(y))),
      fx = x - i0,
      fy = y - j0;
    const id = (j, i) => j * nz + i,
      cell = [
        [j0, i0],
        [j0, i0 + 1],
        [j0 + 1, i0],
        [j0 + 1, i0 + 1],
      ],
      val = [];
    for (let c = 0; c < 4; c++) {
      const [j, i] = cell[c],
        k = id(j, i);
      if (!solid[k]) {
        val.push(V[k]);
        continue;
      }
      const pr = id(c < 2 ? j0 + 1 : j0, i),
        pz = id(j, c % 2 ? i0 : i0 + 1),
        g = [];
      if (solid[k] === 3) {
        if (!solid[pr]) g.push(V[pr]);
        if (!solid[pz]) g.push(V[pz]);
        val.push(g.length ? g.reduce((a, b) => a + b) / g.length : V[k]);
        continue;
      }
      if (!solid[pr]) g.push(2 * V[k] - V[pr]);
      if (!solid[pz]) g.push(2 * V[k] - V[pz]);
      val.push(g.length ? g.reduce((a, b) => a + b) / g.length : V[k]);
    }
    return (1 - fy) * ((1 - fx) * val[0] + fx * val[1]) + fy * ((1 - fx) * val[2] + fx * val[3]);
  }
  function sampleArc(m, e) {
    let s = 0;
    for (let n = 0; n < ARC_POINTS; n++) {
      const ph = Math.PI + ((n + 0.5) * SECTOR) / ARC_POINTS;
      s += interpV(m, e.rc + m.rs * Math.sin(ph), e.zc + m.rs * Math.cos(ph));
    }
    return s / ARC_POINTS;
  }
  function electricalMetrics(m) {
    const { nr, nz, rho, solid, source, fN, fA, vol } = m;
    let collected = 0,
      escape = 0,
      injected = 0,
      force = 0,
      maxCollector = 0;
    for (let k = 0; k < nr * nz; k++) {
      if (solid[k]) continue;
      let net = 0;
      for (let f = 0; f < 4; f++) {
        const idx = 4 * k + f,
          n = fN[idx];
        if (n === -2) continue;
        const { ef, v } = faceSpeed(m, k, f);
        const rf = v >= 0 ? rho[k] : n >= 0 && !solid[n] ? rho[n] : 0,
          flux = 2 * Math.PI * rf * v * fA[idx];
        if (n >= 0 && solid[n] === 2) {
          collected += flux;
          maxCollector = Math.max(maxCollector, Math.abs(ef));
        }
        if (n < 0) escape += flux;
        if (n >= 0 && solid[n] === 1 && flux > 0) escape += flux;
        net += flux;
        if (f < 2) force += (2 * Math.PI * rf * ef * (f === 0 ? 1 : -1) * vol[k]) / 2; // face-upwind rho times face E_z, integral f_z
      }
      if (source[k] >= 0) injected += net;
    }
    return {
      current: collected,
      escape,
      injected,
      thrust: force,
      collectorField: maxCollector,
      conservation: Math.abs(injected - collected - escape) / Math.max(injected, 1e-30),
    };
  }
  /* Coupled Poisson / transport / near-tip Kaptzov iteration.
   Source charge in the physical disk: rho = q_s * rs/max(d,a) (fixed shape, the
   space-charge-limited coaxial 1/r form). The Kaptzov residual in volts,
   r_s = (Vapp - V_s) - drop(K_mesh), with K_mesh from the mesh's net current out of the
   disk, is smooth and decreases monotonically with q_s; it is driven to zero by a
   bracketed secant iteration on ln q_s. Inner Poisson/transport are warm-started. */
  async function electrical(m, st, progress, minOuter = 3) {
    const { p, emit } = m,
      Vapp = p.voltage * 1000,
      a = p.tip / 1000,
      E0 = peek(a),
      mu = p.mobility,
      tol = Math.max(1e-7 * Vapp, 1e-6),
      D0 = drop(0, a, E0, m.rs);
    const capP = Math.ceil(0.6 * Math.max(m.nr, m.nz)) + 50;
    let outer = 0,
      pres = { update: 0 },
      terr = 0;
    const setSrc = () => {
      for (const e of emit) {
        const s = e.s;
        for (let c = 0; c < e.cells.length; c++)
          m.srcRho[e.cells[c]] = (st.q[s] * m.rs) / Math.max(e.dist[c], a);
      }
    };
    const resid = (e) => {
      const dV = Vapp - sampleArc(m, e),
        Im = sourceOutflow(m, e),
        Km = Math.max(Im, 0) / (SECTOR * EPS * mu * e.rc);
      st.dV[e.s] = dV;
      st.Im[e.s] = Im;
      return dV - drop(Km, a, E0, m.rs);
    };
    let worst = Infinity,
      closings = 0;
    for (outer = 0; outer < st.maxOuter; outer++) {
      setSrc();
      terr = transport(m, 8, 1e-5);
      pres = poisson(m, capP, tol);
      worst = 0;
      for (const e of emit) {
        const s = e.s;
        st.r[s] = resid(e);
        if (st.q[s] > 0) worst = Math.max(worst, Math.abs(st.r[s]) / D0);
      }
      // Converged check BEFORE any update (a secant step on ~zero residuals is noise-driven).
      if (outer >= minOuter && worst < 1e-4 && pres.update < tol * 5 && terr < 1e-5) {
        // Tight closing solve with this q; accept only if the residual stays converged.
        setSrc();
        for (let n = 0; n < 3; n++) {
          terr = transport(m, 40, 1e-7);
          pres = poisson(m, 10 * capP, tol);
        }
        let w2 = 0;
        for (const e of emit) {
          const s = e.s;
          st.r[s] = resid(e);
          if (st.q[s] > 0) w2 = Math.max(w2, Math.abs(st.r[s]) / D0);
        }
        closings++;
        if (w2 < 3e-4 || closings >= 5) break;
        worst = w2;
      }
      for (const e of emit) {
        const s = e.s;
        const r = st.r[s];
        if (st.q[s] === 0) continue;
        const x = Math.log(st.q[s]);
        if (r > 0) st.lo[s] = x;
        else st.hi[s] = x;
        let xn =
          Number.isFinite(st.rPrev[s]) && r !== st.rPrev[s]
            ? x - (r * (x - st.xPrev[s])) / (r - st.rPrev[s])
            : x + (r > 0 ? 0.7 : -0.7);
        xn = Math.max(x - 1, Math.min(x + 1, xn));
        if (
          Number.isFinite(st.lo[s]) &&
          Number.isFinite(st.hi[s]) &&
          (xn <= Math.min(st.lo[s], st.hi[s]) || xn >= Math.max(st.lo[s], st.hi[s]))
        )
          xn = (st.lo[s] + st.hi[s]) / 2;
        st.lo[s] -= 0.01;
        st.hi[s] += 0.01; // brackets slowly widen: inner solves and other stages move
        st.xPrev[s] = x;
        st.rPrev[s] = r;
        st.q[s] = Math.exp(xn);
      }
      if (outer % 5 === 0) {
        progress(outer);
        await pause();
      }
    }
    // Report true residuals of the accepted q (no further update).
    setSrc();
    terr = transport(m, 40, 1e-7);
    fields(m);
    let kap = 0,
      rmax = 0;
    for (const e of emit) {
      const s = e.s;
      if (st.q[s] === 0) continue;
      const r = resid(e),
        Km = Math.max(st.Im[s], 0) / (SECTOR * EPS * mu * e.rc);
      rmax = Math.max(rmax, Math.abs(r) / D0);
      kap = Math.max(kap, Math.abs(tipField(Km, st.dV[s], a, m.rs) / E0 - 1));
      st.Ik[s] = SECTOR * EPS * mu * solveK(st.dV[s], a, E0, m.rs) * e.rc;
    }
    return {
      outer: outer + 1,
      poissonUpdate: pres.update,
      transportResidual: terr,
      kaptzov: kap,
      voltResidual: rmax,
      converged: outer < st.maxOuter && kap < 0.01 && pres.update < tol * 10 && terr < 1e-5,
    };
  }
  /* Staggered finite-volume axisymmetric pressure projection; open pressure=0 far boundaries.
   Runs in PHYSICAL time until the area-mean exit speed changes <2% over the last 20% of the
   elapsed time (and t >= minimum window), or until an explicit time / wall-clock cap. */
  async function fluid(m, opt, notify) {
    const { nz, nr, N, dr, dz, solid, rho, Ez, Er } = m,
      W = nz + 1,
      U = new Float64Array(nr * W),
      B = new Float64Array((nr + 1) * nz),
      u2 = new Float64Array(U.length),
      b2 = new Float64Array(B.length),
      P = new Float64Array(N),
      rhs = new Float64Array(N),
      rhoAir = AIR;
    const nu = NU + m.p.eddy,
      fluidCell = (k) => k >= 0 && k < N && !solid[k];
    let time = 0,
      maxDiv = 0,
      steps = 0;
    const iExit = Math.round((m.end + 0.002 - m.z0) / dz),
      flowLength = m.end + 0.012;
    const iIn = Math.max(1, Math.round((-m.p.emitter / 1000 - 0.001 - m.z0) / dz));
    const exitMean = () => {
      let s = 0,
        ar = 0;
      for (let j = 0; j < nr; j++) {
        if ((j + 0.5) * dr >= m.R) break;
        const da = (j + 0.5) * dr * dr;
        s += U[j * W + iExit] * da;
        ar += da;
      }
      return s / Math.max(ar, 1e-30);
    };
    const tMax = opt.flowMaxTime,
      minBase = opt.flowMinTime,
      wall0 = now(),
      hist = [];
    let tMin = minBase,
      change = Infinity,
      reason = "time cap",
      nextRec = 0,
      recDt = Math.max(5e-4, tMax / 4000);
    const pOmega = Math.min(1.9, m.omega),
      pSweeps = opt.pressureSweeps || 24;
    const fz = new Float64Array(N),
      fr = new Float64Array(N);
    for (let k = 0; k < N; k++) {
      fz[k] = rho[k] * Ez[k];
      fr[k] = rho[k] * Er[k];
    }
    while (time < tMax) {
      let vmax = 0.1;
      for (const v of U) vmax = Math.max(vmax, Math.abs(v));
      for (const v of B) vmax = Math.max(vmax, Math.abs(v));
      const dt = Math.min(
        0.0015,
        (0.24 * Math.min(dr, dz)) / vmax,
        (0.15 * Math.min(dr, dz) ** 2) / nu,
        tMax - time + 1e-12,
      );
      time += dt;
      steps++;
      const uc = (j, i) => U[Math.max(0, Math.min(nr - 1, j)) * W + Math.max(0, Math.min(nz, i))];
      const bc = (j, i) => B[Math.max(0, Math.min(nr, j)) * nz + Math.max(0, Math.min(nz - 1, i))];
      for (let j = 0; j < nr; j++)
        for (let i = 0; i <= nz; i++) {
          const k = j * W + i,
            l = j * nz + i - 1,
            r = j * nz + i;
          if ((i > 0 && !fluidCell(l)) || (i < nz && !fluidCell(r))) {
            u2[k] = 0;
            continue;
          }
          const u = U[k],
            v = (bc(j, i - 1) + bc(j + 1, i - 1) + bc(j, i) + bc(j + 1, i)) / 4,
            rad = (j + 0.5) * dr;
          const duz = u >= 0 ? (u - uc(j, i - 1)) / dz : (uc(j, i + 1) - u) / dz,
            dur = v >= 0 ? (u - uc(j - 1, i)) / dr : (uc(j + 1, i) - u) / dr;
          const lap =
            (uc(j, i + 1) - 2 * u + uc(j, i - 1)) / dz ** 2 +
            (uc(j + 1, i) - 2 * u + uc(j - 1, i)) / dr ** 2 +
            (uc(j + 1, i) - uc(j - 1, i)) / (2 * dr * rad);
          const f = i === 0 ? fz[r] : i === nz ? fz[l] : (fz[l] + fz[r]) / 2;
          u2[k] = u + dt * (-u * duz - v * dur + nu * lap + f / rhoAir);
        }
      for (let j = 0; j <= nr; j++)
        for (let i = 0; i < nz; i++) {
          const k = j * nz + i,
            l = k - nz,
            r = k;
          if (j === 0 || (j > 0 && !fluidCell(l)) || (j < nr && !fluidCell(r))) {
            b2[k] = 0;
            continue;
          }
          const v = B[k],
            u = (uc(j - 1, i) + uc(j - 1, i + 1) + uc(j, i) + uc(j, i + 1)) / 4,
            rad = j * dr;
          const dvz = u >= 0 ? (v - bc(j, i - 1)) / dz : (bc(j, i + 1) - v) / dz,
            dvr = v >= 0 ? (v - bc(j - 1, i)) / dr : (bc(j + 1, i) - v) / dr;
          const lap =
            (bc(j, i + 1) - 2 * v + bc(j, i - 1)) / dz ** 2 +
            (bc(j + 1, i) - 2 * v + bc(j - 1, i)) / dr ** 2 +
            (bc(j + 1, i) - bc(j - 1, i)) / (2 * dr * rad) -
            v / rad ** 2;
          const f = j === nr ? fr[l] : (fr[l] + fr[r]) / 2;
          b2[k] = v + dt * (-u * dvz - v * dvr + nu * lap + f / rhoAir);
        }
      for (let j = 0; j < nr; j++)
        for (let i = 0; i < nz; i++) {
          const k = j * nz + i;
          rhs[k] =
            (((u2[j * W + i + 1] - u2[j * W + i]) / dz +
              ((j + 1) * b2[(j + 1) * nz + i] - j * b2[j * nz + i]) / ((j + 0.5) * dr)) *
              rhoAir) /
            dt;
        }
      for (let it = 0; it < pSweeps; it++)
        for (let parity = 0; parity < 2; parity++)
          for (let j = 0; j < nr; j++) {
            const ap = (j + 1) / (j + 0.5) / dr ** 2,
              am = j / (j + 0.5) / dr ** 2,
              az = 1 / dz ** 2;
            for (let i = (j + parity) % 2; i < nz; i += 2) {
              const k = j * nz + i;
              if (solid[k]) {
                P[k] = 0;
                continue;
              }
              let sum = -rhs[k],
                den = 0,
                n;
              n = i < nz - 1 ? k + 1 : -1;
              if (n < 0 || !solid[n]) {
                if (n >= 0) sum += az * P[n];
                den += az;
              }
              n = i > 0 ? k - 1 : -1;
              if (n < 0 || !solid[n]) {
                if (n >= 0) sum += az * P[n];
                den += az;
              }
              n = j < nr - 1 ? k + nz : -1;
              if (n < 0 || !solid[n]) {
                if (n >= 0) sum += ap * P[n];
                den += ap;
              }
              if (j > 0) {
                n = k - nz;
                if (!solid[n]) {
                  sum += am * P[n];
                  den += am;
                }
              }
              P[k] += pOmega * (sum / den - P[k]);
            }
          }
      for (let j = 0; j < nr; j++)
        for (let i = 0; i <= nz; i++) {
          const k = j * W + i,
            l = j * nz + i - 1,
            r = j * nz + i;
          if ((i > 0 && solid[l]) || (i < nz && solid[r])) {
            U[k] = 0;
            continue;
          }
          U[k] = u2[k] - ((dt / rhoAir) * ((i < nz ? P[r] : 0) - (i > 0 ? P[l] : 0))) / dz;
        }
      for (let j = 0; j <= nr; j++)
        for (let i = 0; i < nz; i++) {
          const k = j * nz + i;
          if (j === 0 || (j > 0 && solid[k - nz]) || (j < nr && solid[k])) {
            B[k] = 0;
            continue;
          }
          B[k] = b2[k] - ((dt / rhoAir) * ((j < nr ? P[k] : 0) - (j > 0 ? P[k - nz] : 0))) / dr;
        }
      if (time >= nextRec) {
        nextRec = time + recDt;
        const u = exitMean();
        hist.push([time, u]);
        tMin = Math.max(minBase, Math.abs(u) > 1e-3 ? (8 * flowLength) / Math.abs(u) : minBase); // >=8 through-flow times
        if (time >= tMin && hist.length % 5 === 0) {
          let lo = Infinity,
            hi = -Infinity,
            s = 0,
            c = 0;
          for (let q = hist.length - 1; q >= 0 && hist[q][0] >= 0.8 * time; q--) {
            const x = hist[q][1];
            lo = Math.min(lo, x);
            hi = Math.max(hi, x);
            s += x;
            c++;
          }
          const mean = s / c;
          change = (hi - lo) / Math.max(Math.abs(mean), 1e-30);
          if (c >= 10 && Math.abs(mean) > 1e-3 && change < 0.02) {
            reason = "steady";
            break;
          }
        }
        if (opt.flowWallMs && now() - wall0 > opt.flowWallMs) {
          reason = "wall-clock cap";
          break;
        }
      }
      if (steps % 40 === 0) {
        notify(Math.min(1, time / tMax));
        await pause();
      }
    }
    // final window measure (also when capped)
    {
      let lo = Infinity,
        hi = -Infinity,
        s = 0,
        c = 0;
      for (let q = hist.length - 1; q >= 0 && hist[q][0] >= 0.8 * time; q--) {
        const x = hist[q][1];
        lo = Math.min(lo, x);
        hi = Math.max(hi, x);
        s += x;
        c++;
      }
      change = c ? (hi - lo) / Math.max(Math.abs(s / c), 1e-30) : Infinity;
    }
    for (let j = 0; j < nr; j++)
      for (let i = 0; i < nz; i++) {
        const k = j * nz + i;
        m.uz[k] = (U[j * W + i] + U[j * W + i + 1]) / 2;
        m.ur[k] = (B[j * nz + i] + B[(j + 1) * nz + i]) / 2;
        const div =
          (U[j * W + i + 1] - U[j * W + i]) / dz +
          ((j + 1) * B[(j + 1) * nz + i] - j * B[j * nz + i]) / ((j + 0.5) * dr);
        if (!solid[k]) maxDiv = Math.max(maxDiv, Math.abs(div));
      }
    let mean = 0,
      area = 0,
      peak = 0;
    for (let j = 0; j < nr; j++) {
      if ((j + 0.5) * dr >= m.R) break;
      const k = j * nz + iExit,
        da = (j + 0.5) * dr * dr;
      mean += U[j * W + iExit] * da;
      area += da;
      if (!solid[k]) peak = Math.max(peak, Math.hypot(U[j * W + iExit], m.ur[k]));
    }
    mean /= Math.max(area, 1e-30);
    let inMean = 0,
      inArea = 0;
    for (let j = 0; j < nr; j++) {
      if ((j + 0.5) * dr >= m.R) break;
      const da = (j + 0.5) * dr * dr;
      inMean += U[j * W + iIn] * da;
      inArea += da;
    }
    inMean /= Math.max(inArea, 1e-30);
    const boreArea = Math.PI * m.R * m.R;
    const uf = hist.length ? hist[hist.length - 1][1] : 0;
    let tau = null;
    if (Math.abs(uf) > 1e-6)
      for (const [t, u] of hist)
        if (u >= (1 - Math.exp(-1)) * uf) {
          tau = t;
          break;
        }
    const stride = Math.max(1, Math.ceil(hist.length / 400)),
      history = hist.filter((_, i) => i % stride === 0 || i === hist.length - 1);
    return {
      fluidTime: time,
      flowSteps: steps,
      maxDivergence: maxDiv,
      relativeDivergence: (maxDiv * Math.min(dr, dz)) / Math.max(Math.abs(mean), 1e-3),
      meanSpeed: mean,
      peakSpeed: Math.max(peak, Math.abs(mean)),
      inletSpeed: inMean,
      flowRate: mean * boreArea,
      inletFlowRate: inMean * boreArea,
      flowSteady: reason === "steady",
      flowStopReason: reason,
      flowWindowChange: change,
      flowMinTime: tMin,
      flowMaxTime: tMax,
      flowTimeConstant: tau,
      flowHistory: history,
      flowWallMs: now() - wall0,
    };
  }
  /* HEADLESS grid-study option: options.prescribedFlow = {z0,dz,dr,nz,nr,uz,ur}, a fixed physical
   cell-centred velocity field (index j*nz+i, r=(j+0.5)dr, z=z0+(i+0.5)dz) - e.g. the steady 1 mm
   Navier-Stokes field - bilinearly interpolated onto this electrical mesh (clamped within the half
   cell at the domain edge; zero inside solids). Lets every grid level see identical gas drift.
   It is NOT a refined flow solution. */
  function applyPrescribedFlow(m, f) {
    const bad = (msg) => {
      throw new RangeError("prescribedFlow: " + msg);
    };
    if (!f || typeof f !== "object") bad("object required");
    for (const k of ["z0", "dz", "dr"]) if (!Number.isFinite(f[k])) bad(k + " must be finite");
    if (!(f.dz > 0 && f.dr > 0)) bad("dz, dr must be positive");
    if (!Number.isInteger(f.nz) || !Number.isInteger(f.nr) || f.nz < 2 || f.nr < 2)
      bad("nz, nr must be integers >= 2");
    const N = f.nz * f.nr;
    if (!f.uz || !f.ur || f.uz.length !== N || f.ur.length !== N)
      bad("uz and ur length must equal nz*nr = " + N);
    for (let k = 0; k < N; k++)
      if (!Number.isFinite(f.uz[k]) || !Number.isFinite(f.ur[k]))
        bad("non-finite velocity at index " + k);
    const tolz = 1e-9 + 1e-6 * m.dz,
      tolr = 1e-9 + 1e-6 * m.dr;
    if (
      f.z0 > m.z0 + tolz ||
      f.z0 + f.nz * f.dz < m.z0 + m.nz * m.dz - tolz ||
      f.nr * f.dr < m.nr * m.dr - tolr
    )
      bad(
        "field domain z[" +
          f.z0 +
          ", " +
          (f.z0 + f.nz * f.dz) +
          "] r[0, " +
          f.nr * f.dr +
          "] does not cover mesh z[" +
          m.z0 +
          ", " +
          (m.z0 + m.nz * m.dz) +
          "] r[0, " +
          m.nr * m.dr +
          "]",
      );
    for (let j = 0; j < m.nr; j++)
      for (let i = 0; i < m.nz; i++) {
        const k = j * m.nz + i;
        if (m.solid[k]) {
          m.uz[k] = 0;
          m.ur[k] = 0;
          continue;
        }
        const x = Math.max(0, Math.min(f.nz - 1, (m.z0 + (i + 0.5) * m.dz - f.z0) / f.dz - 0.5)),
          y = Math.max(0, Math.min(f.nr - 1, ((j + 0.5) * m.dr) / f.dr - 0.5));
        const i0 = Math.min(f.nz - 2, Math.floor(x)),
          j0 = Math.min(f.nr - 2, Math.floor(y)),
          fx = x - i0,
          fy = y - j0,
          a = j0 * f.nz + i0,
          b = a + f.nz;
        const bil = (A) =>
          (1 - fy) * ((1 - fx) * A[a] + fx * A[a + 1]) + fy * ((1 - fx) * A[b] + fx * A[b + 1]);
        m.uz[k] = bil(f.uz);
        m.ur[k] = bil(f.ur);
      }
  }
  const flowDefaults = {
    coarse: { flowMaxTime: 0.4, flowWallMs: 3000 },
    fine: { flowMaxTime: 1.5, flowWallMs: 12000 },
    finer: { flowMaxTime: 2.5 },
    finest: { flowMaxTime: 2.5 },
  };
  async function solve(params = defaults, progress = () => {}, quality = "fine", options = {}) {
    const t0 = now(),
      opt = { flow: "steady", flowMinTime: 0.25, ...(flowDefaults[quality] || {}), ...options };
    const p = { ...defaults, ...params },
      m = buildMesh(p, quality, opt),
      Vapp = p.voltage * 1000,
      a = p.tip / 1000,
      E0 = peek(a);
    if (opt.prescribedFlow) {
      if (opt.flow !== "none") throw new RangeError("prescribedFlow requires options.flow:'none'");
      applyPrescribedFlow(m, opt.prescribedFlow);
    }
    progress({ fraction: 0.02, text: "Laplace field / onset" });
    const tol = Math.max(1e-7 * Vapp, 1e-6);
    let lap = { update: 0, sweeps: 0 };
    for (let n = 0; n < 200; n++) {
      const r = poisson(m, 200, tol);
      lap.update = r.update;
      lap.sweeps += r.sweeps;
      if (r.update < tol) break;
      if (n % 5 === 0) await pause();
    }
    const D0 = drop(0, a, E0, m.rs),
      dropL = m.emit.map((e) => Vapp - sampleArc(m, e)),
      onset = dropL.map((d) => (d > 0 ? (Vapp * D0) / d : Infinity));
    const S = p.stages,
      st = {
        q: new Float64Array(S),
        K: new Float64Array(S),
        dV: new Float64Array(S),
        Ik: new Float64Array(S),
        Im: new Float64Array(S),
        r: new Float64Array(S),
        lo: new Float64Array(S).fill(NaN),
        hi: new Float64Array(S).fill(NaN),
        xPrev: new Float64Array(S).fill(NaN),
        rPrev: new Float64Array(S).fill(NaN),
        maxOuter: opt.maxOuter || 300,
      };
    for (const e of m.emit) {
      st.K[e.s] = solveK(dropL[e.s], a, E0, m.rs);
      st.q[e.s] = st.K[e.s] > 0 ? 0.05 * density(st.K[e.s], a, E0, m.rs) : 0;
    }
    const el = await electrical(m, st, (o) =>
      progress({
        fraction: 0.05 + 0.4 * Math.min(1, o / 150),
        text: "Coupling V ↔ charge · " + (o + 1),
      }),
    );
    let fm = {
      fluidTime: 0,
      flowSteps: 0,
      maxDivergence: 0,
      relativeDivergence: 0,
      meanSpeed: 0,
      peakSpeed: 0,
      inletSpeed: 0,
      flowRate: 0,
      inletFlowRate: 0,
      flowSteady: false,
      flowStopReason: opt.prescribedFlow
        ? "prescribed"
        : opt.flow === "none"
          ? "disabled"
          : "no forcing",
      prescribedFlow: !!opt.prescribedFlow,
      flowWindowChange: null,
      flowMinTime: opt.flowMinTime,
      flowMaxTime: opt.flowMaxTime,
      flowTimeConstant: null,
      flowHistory: [],
      flowWallMs: 0,
    };
    let el2 = el;
    if (opt.flow !== "none" && st.q.some((v) => v > 0)) {
      fm = await fluid(m, opt, (x) =>
        progress({
          fraction: 0.5 + 0.42 * x,
          text: "Airflow (physical time) / pressure projection",
        }),
      );
      // One-way gas drift feedback (u << mu E): re-close charge, Poisson and near-tip Kaptzov with the flow.
      progress({ fraction: 0.93, text: "Re-closing charge with gas drift" });
      el2 = await electrical(m, st, () => {}, 1);
    }
    const out = electricalMetrics(m),
      estimate = (out.current * p.gap) / 1000 / p.mobility;
    const results = {
      ...out,
      power: Vapp * out.current,
      onset: Math.min(...onset),
      onsets: onset,
      peekField: E0,
      samplingRadius: m.rs,
      sourceArea: m.emit.map((e) => e.sourceArea),
      sourceFactor: [...st.q],
      nearTipDrop: [...st.dV],
      nearTipCurrent: m.emit.map((e) => 2 * Math.PI * st.Ik[e.s]),
      meshSourceCurrent: m.emit.map((e) => 2 * Math.PI * st.Im[e.s]),
      kaptzovVoltResidual: el2.voltResidual,
      kaptzovResidual: el2.kaptzov,
      poissonUpdate: el2.poissonUpdate,
      transportResidual: el2.transportResidual,
      iterations: el.outer,
      laplaceSweeps: lap.sweeps,
      electricalConverged: el.converged && el2.converged,
      thrustEstimate: estimate,
      thrustRatio: estimate ? out.thrust / estimate : 0,
      ...fm,
      h: m.h,
      quality,
      grid: m.nz + " × " + m.nr,
      runtimeMs: 0,
      converged: el.converged && el2.converged && el2.kaptzov < 0.01 && out.conservation < 0.03,
    };
    results.runtimeMs = now() - t0;
    progress({ fraction: 1, text: "Solved" });
    const { fN, fInv, fA, vol, diag, bconst, cw, srcRho, ...model } = m;
    model.emit = m.emit.map(({ cells, dist, ...e }) => e);
    return { ...model, results };
  }
  function coaxTest(n = 160) {
    const a = 0.002,
      b = 0.04,
      V0 = 1000,
      dr = (b - a) / n,
      v = new Float64Array(n + 1);
    v[0] = V0;
    for (let it = 0; it < 20000; it++)
      for (let i = 1; i < n; i++) {
        const r = a + i * dr,
          ap = r + dr / 2,
          am = r - dr / 2;
        v[i] += 1.9 * ((ap * v[i + 1] + am * v[i - 1]) / (ap + am) - v[i]);
      }
    let err = 0;
    for (let i = 2; i < n - 2; i++) {
      const r = a + i * dr,
        ef = (v[i - 1] - v[i + 1]) / (2 * dr),
        exact = V0 / (r * Math.log(b / a));
      err = Math.max(err, Math.abs(ef / exact - 1));
    }
    return { cells: n, fieldRelativeError: err };
  }
  function coaxCoronaTest() {
    const a = 0.0001,
      b = 0.02,
      E0 = peek(a),
      mu = 2e-4,
      IperLength = 0.001,
      C = IperLength / (2 * Math.PI * EPS * mu),
      B = a * a * (E0 * E0 - C),
      n = 4000,
      h = (b - a) / n;
    // Independent RK4 integration of d(rE)/dr = I' r / (2π eps mu rE), dV/dr=E.
    function integrate(current) {
      let r = a,
        F = a * E0,
        v = 0,
        curMin = Infinity,
        curMax = 0;
      const c = current / (2 * Math.PI * EPS * mu);
      for (let i = 0; i < n; i++) {
        const k1 = (c * r) / F,
          k2 = (c * (r + h / 2)) / (F + (h * k1) / 2),
          k3 = (c * (r + h / 2)) / (F + (h * k2) / 2),
          k4 = (c * (r + h)) / (F + h * k3);
        v +=
          (h / 6) *
          (F / r +
            (2 * (F + (h * k1) / 2)) / (r + h / 2) +
            (2 * (F + (h * k2) / 2)) / (r + h / 2) +
            (F + h * k3) / (r + h));
        F += (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
        r += h;
        const E = F / r,
          rho = current / (2 * Math.PI * mu * F),
          cur = 2 * Math.PI * r * rho * mu * E;
        curMin = Math.min(curMin, cur);
        curMax = Math.max(curMax, cur);
      }
      return { v, curMin, curMax };
    }
    const { v, curMin, curMax } = integrate(IperLength);
    const primitive = (r) => {
      const s = Math.sqrt(C * r * r + B),
        sb = Math.sqrt(B);
      return s + sb * Math.log((Math.sqrt(C) * r) / (sb + s));
    };
    const analytic = primitive(b) - primitive(a);
    let lo = 0,
      hi = 0.002;
    for (let k = 0; k < 35; k++) {
      const mid = (lo + hi) / 2;
      if (integrate(mid).v > analytic) hi = mid;
      else lo = mid;
    }
    return {
      currentPerMetre: IperLength,
      recoveredCurrentPerMetre: (lo + hi) / 2,
      currentError: Math.abs((lo + hi) / 2 / IperLength - 1),
      voltageNumerical: v,
      voltageAnalytic: analytic,
      voltageError: Math.abs(v / analytic - 1),
      conservationError: (curMax - curMin) / IperLength,
      onsetVoltage: a * E0 * Math.log(b / a),
    };
  }
  const api = {
    defaults,
    grids,
    nearTip,
    buildMesh,
    solve,
    coaxTest,
    coaxCoronaTest,
    peek,
    assessSpark,
  };
  if (typeof module !== "undefined") module.exports = api;
  else root.IonSolver = api;
})(typeof self !== "undefined" ? self : globalThis);
