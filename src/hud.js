/* Presentation only. Revolves the solved axisymmetric fields; does not modify physics. */
let nextRender = performance.now(),
  sceneMode = "3d",
  orbit = { yaw: 0.48, pitch: 0.22, zoom: 1.13 },
  pointer = null,
  hudHistory = [],
  metricAnimations = {},
  mesh3D = [],
  meshModel = null,
  ribbons = [],
  sceneCache = null,
  sceneCacheKey = "",
  meshRevision = 0,
  hudFPS = 60,
  hudFpsTime = performance.now(),
  hudFpsFrames = 0;
const purpleSprite = makeSprite("180,92,255"),
  tealSprite = makeSprite("46,230,214");
function makeSprite(rgb) {
  const c = document.createElement("canvas");
  c.width = c.height = 40;
  const g = c.getContext("2d"),
    gr = g.createRadialGradient(20, 20, 0, 20, 20, 20);
  gr.addColorStop(0, "rgba(255,255,255,.95)");
  gr.addColorStop(0.09, "rgba(" + rgb + ",.85)");
  gr.addColorStop(0.24, "rgba(" + rgb + ",.35)");
  gr.addColorStop(1, "rgba(" + rgb + ",0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 40, 40);
  return c;
}
function animateMetric(id, target, digits) {
  const old = Number.parseFloat($(id).textContent);
  metricAnimations[id] = {
    from: Number.isFinite(old) ? old : 0,
    target,
    digits,
    start: performance.now(),
  };
}
function updateMetricAnimation(now) {
  for (const [id, a] of Object.entries(metricAnimations)) {
    const t = Math.min(
        1,
        (now - a.start) / (matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 620),
      ),
      v = a.from + (a.target - a.from) * (1 - Math.pow(1 - t, 3));
    $(id).textContent = fmt(v, a.digits);
    if (t === 1) delete metricAnimations[id];
  }
}
function recordHistory(r) {
  hudHistory.push({ current: r.current, thrust: r.thrust });
  if (hudHistory.length > 28) hudHistory.shift();
  drawSpark("currentSpark", "current", "#b45cff");
  drawSpark("thrustSpark", "thrust", "#2ee6d6");
}
function drawSpark(id, key, col) {
  const c = $(id),
    w = c.clientWidth || 140,
    h = 21,
    dpr = Math.min(devicePixelRatio || 1, 2);
  c.width = w * dpr;
  c.height = h * dpr;
  const g = c.getContext("2d");
  g.scale(dpr, dpr);
  let values = hudHistory.map((x) => x[key]),
    lo = Math.min(...values),
    hi = Math.max(...values);
  if (hi === lo) {
    lo = 0;
    hi = Math.max(hi, 1e-10);
  }
  g.strokeStyle = col + "20";
  g.beginPath();
  g.moveTo(0, h - 3);
  g.lineTo(w, h - 3);
  g.stroke();
  g.strokeStyle = col;
  g.shadowColor = col;
  g.shadowBlur = 5;
  g.lineWidth = 1.3;
  g.beginPath();
  values.forEach((v, i) => {
    const x = values.length > 1 ? (i / (values.length - 1)) * (w - 6) + 3 : w - 4,
      y = h - 3 - ((v - lo) / (hi - lo)) * (h - 7);
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  });
  g.stroke();
  const y = h - 3 - ((values.at(-1) - lo) / (hi - lo)) * (h - 7);
  g.fillStyle = col;
  g.beginPath();
  g.arc(w - 4, y, 2, 0, Math.PI * 2);
  g.fill();
}
function setSceneMode(mode) {
  sceneMode = mode;
  for (const [id, m] of [
    ["view3D", "3d"],
    ["view2D", "2d"],
  ]) {
    $(id).classList.toggle("active", mode === m);
    $(id).setAttribute("aria-selected", String(mode === m));
  }
  $("viewMode").disabled = mode === "3d";
  $("cameraControls").hidden = mode !== "3d";
  if (mode === "3d") $("colorLegend").textContent = "DRAG / ORBIT · WHEEL OR +/− / ZOOM";
  else if (model) buildLayer();
  canvas.style.cursor = mode === "3d" ? "grab" : "default";
  $("scene").setAttribute(
    "aria-label",
    mode === "3d"
      ? "Rotatable 2.5D revolution of the axisymmetric solution. Drag to orbit, wheel to zoom."
      : "Mirrored axisymmetric section with speed, potential and field lines",
  );
}
$("zoomIn").onclick = () => (orbit.zoom = Math.min(2.7, orbit.zoom * 1.16));
$("zoomOut").onclick = () => (orbit.zoom = Math.max(0.55, orbit.zoom / 1.16));
$("cameraReset").onclick = () => (orbit = { yaw: 0.48, pitch: 0.22, zoom: 1.13 });
$("view3D").onclick = () => setSceneMode("3d");
$("view2D").onclick = () => setSceneMode("2d");
canvas.addEventListener("pointerdown", (e) => {
  if (sceneMode !== "3d") return;
  pointer = { x: e.clientX, y: e.clientY };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener("pointermove", (e) => {
  if (!pointer) return;
  orbit.yaw += (e.clientX - pointer.x) * 0.006;
  orbit.pitch = Math.max(-1.15, Math.min(1.15, orbit.pitch + (e.clientY - pointer.y) * 0.006));
  pointer = { x: e.clientX, y: e.clientY };
});
canvas.addEventListener("pointerup", () => (pointer = null));
canvas.addEventListener("pointercancel", () => (pointer = null));
canvas.addEventListener(
  "wheel",
  (e) => {
    if (sceneMode !== "3d") return;
    e.preventDefault();
    orbit.zoom = Math.max(0.55, Math.min(2.7, orbit.zoom * Math.exp(-e.deltaY * 0.001)));
  },
  { passive: false },
);
canvas.addEventListener("dblclick", () => (orbit = { yaw: 0.48, pitch: 0.22, zoom: 1.13 }));
$("arcHelp").onclick = () => {
  const hidden = !$("arcTooltip").hidden;
  $("arcTooltip").hidden = hidden;
  $("arcHelp").setAttribute("aria-expanded", String(!hidden));
};
$("arcHelp").onmouseenter = () => {
  $("arcTooltip").hidden = false;
};
$("arcHelp").onmouseleave = () => {
  if ($("arcHelp").getAttribute("aria-expanded") !== "true") $("arcTooltip").hidden = true;
};
$("arcHelp").onfocus = () => {
  $("arcTooltip").hidden = false;
};
$("arcHelp").onblur = () => {
  $("arcTooltip").hidden = true;
  $("arcHelp").setAttribute("aria-expanded", "false");
};
function drawOrbitRing(z, len, inner, outer, kind, serrated = false) {
  const faces = [],
    n = kind === 2 ? 24 : serrated ? 72 : 48,
    xyz = (zz, r, t) => [zz, r * Math.cos(t), r * Math.sin(t)],
    ri = (k) => inner - (serrated && k % 2 ? Math.min(0.0012, inner * 0.055) : 0);
  for (let k = 0; k < n; k++) {
    const t = (k / n) * Math.PI * 2,
      tt = ((k + 1) / n) * Math.PI * 2,
      a = xyz(z, ri(k), t),
      b = xyz(z, outer, t),
      c = xyz(z, outer, tt),
      d = xyz(z, ri(k + 1), tt),
      e = xyz(z + len, ri(k), t),
      f = xyz(z + len, outer, t),
      g = xyz(z + len, outer, tt),
      h = xyz(z + len, ri(k + 1), tt);
    const shade = 0.52 + 0.35 * Math.cos(t - 1);
    faces.push(
      { v: [a, b, c, d], kind, shade: shade * 0.9 },
      { v: [e, f, g, h], kind, shade: shade },
      { v: [a, d, h, e], kind, shade: shade * 0.6 },
      { v: [b, c, g, f], kind, shade: shade * 0.75 },
    );
  }
  return faces;
}
function prepare3D() {
  if (meshModel === model) return;
  meshModel = model;
  meshRevision++;
  mesh3D = [];
  ribbons = [];
  const m = model,
    p = m.p;
  for (let s = 0; s < p.stages; s++) {
    const z = (s * p.spacing) / 1000;
    mesh3D.push(
      ...drawOrbitRing(z - p.emitter / 1000, p.emitter / 1000, m.R, m.R + p.wall / 1000, 0, true),
    );
    mesh3D.push(
      ...drawOrbitRing(z + p.gap / 1000, p.collector / 1000, m.R, m.R + p.wall / 1000, 1),
    );
  }
  if (p.bellmouth) {
    for (let k = 0; k < 7; k++) {
      const z = -0.012 + (k * 0.008) / 7,
        zmid = z + 0.004 / 7,
        ri = m.R + 0.008 - Math.sqrt(Math.max(0, 0.008 ** 2 - (zmid + 0.004) ** 2));
      mesh3D.push(...drawOrbitRing(z, 0.008 / 7, ri, ri + p.wall / 1000, 2));
    }
  }
  for (const rr of [0.25, 0.52, 0.76, 0.93]) {
    let z = m.z0 + 0.004,
      r = m.R * rr,
      path = [];
    for (let k = 0; k < 200; k++) {
      const f = sample(z, r);
      if (!f || f.solid) break;
      path.push([z, r]);
      const speed = Math.hypot(f.uz, f.ur);
      if (speed < 0.002) break;
      z += (f.uz / speed) * 0.0012;
      r = Math.abs(r + (f.ur / speed) * 0.0012);
    }
    if (path.length > 4) ribbons.push(path);
  }
}
function project3D(z, y, depth) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    center = model.end * 0.5 + 0.008,
    cy = Math.cos(orbit.yaw),
    sy = Math.sin(orbit.yaw),
    cp = Math.cos(orbit.pitch),
    sp = Math.sin(orbit.pitch);
  const xx = (z - center) * cy + depth * sy,
    zz = -(z - center) * sy + depth * cy,
    yy = y * cp - zz * sp,
    dd = y * sp + zz * cp,
    scale = Math.min((w - 70) / (model.end + 0.075), (h - 100) / 0.105) * orbit.zoom,
    persp = 0.4 / (0.4 + dd);
  return {
    x: w * 0.49 + xx * scale * persp,
    y: h * 0.5 - yy * scale * persp,
    d: dd,
    k: scale * persp,
  };
}
function cyl3D(z, r, theta) {
  return project3D(z, Math.abs(r) * Math.cos(theta), Math.abs(r) * Math.sin(theta));
}
function path3D(points, close = false) {
  ctx.beginPath();
  points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  if (close) ctx.closePath();
}
function moveVisualParticles(dt) {
  const m = model;
  for (const a of airs) {
    const f = sample(a.z, a.r);
    if (!f || f.solid || a.life > 7) {
      a.z = m.z0 + Math.random() * m.nz * m.dz;
      a.r = (Math.random() * 2 - 1) * m.nr * m.dr;
      a.theta = Math.random() * Math.PI * 2;
      a.life = 0;
      continue;
    }
    a.pz = a.z;
    a.pr = a.r;
    if (playing) {
      a.z += f.uz * dt * 0.35;
      a.r += f.ur * dt * 0.35;
      a.life += dt;
    }
  }
  if (m.results.current <= 0) return;
  for (const a of ions) {
    if (a.life < 0) {
      if (playing) a.life += dt;
      continue;
    }
    let f = sample(a.z, a.r);
    if (!f || f.solid || a.life > 4) {
      spawnIon(a);
      continue;
    }
    a.pz = a.z;
    a.pr = a.r;
    if (playing) {
      let remain = dt * 0.00015;
      for (let n = 0; n < 100 && remain > 0; n++) {
        const f = sample(a.z, a.r);
        if (!f || f.solid) {
          a.life = 5;
          break;
        }
        const speed = Math.hypot(f.ez, f.er) * m.p.mobility,
          step = Math.min(remain, (0.25 * Math.min(m.dr, m.dz)) / Math.max(speed, 1));
        const old = a.r;
        a.z += (f.ez * m.p.mobility + f.uz) * step;
        a.r += (f.er * m.p.mobility + f.ur) * step;
        if (old * a.r < 0) a.theta += Math.PI;
        remain -= step;
      }
      a.life += dt;
    }
  }
}
function drawSectionCorona() {
  if (!model || model.results.current <= 0) return;
  const intensity = Math.min(1.5, Math.sqrt(model.results.current / 0.0001));
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const e of model.emit) {
    if (!model.rho[e.gas]) continue;
    const z = model.z0 + ((e.gas % model.nz) + 0.5) * model.dz,
      r = (Math.floor(e.gas / model.nz) + 0.5) * model.dr;
    for (const sign of [-1, 1]) {
      const p = point(z, r * sign),
        size = 18 + intensity * 11;
      ctx.globalAlpha = 0.35 + intensity * 0.2;
      ctx.drawImage(purpleSprite, p[0] - size / 2, p[1] - size / 2, size, size);
    }
  }
  ctx.restore();
}
function draw3D(dt, now) {
  prepare3D();
  moveVisualParticles(dt);
  const m = model,
    w = canvas.clientWidth,
    h = canvas.clientHeight,
    cacheKey = [meshRevision, w, h, canvas.width, orbit.yaw, orbit.pitch, orbit.zoom].join("|");
  if (sceneCache && sceneCacheKey === cacheKey) {
    ctx.drawImage(sceneCache, 0, 0, w, h);
  } else {
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.47, 10, w * 0.5, h * 0.47, w * 0.65);
    bg.addColorStop(0, "#10091e");
    bg.addColorStop(0.6, "#060710");
    bg.addColorStop(1, "#03040a");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#b45cff0c";
    ctx.lineWidth = 0.6;
    for (let x = 0; x < w; x += 38) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += 38) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    // A physical-scale reference floor; all moving marks use the computed E or u.
    ctx.globalAlpha = Math.min(1, Math.abs(orbit.pitch) * 3 + 0.15);
    ctx.strokeStyle = "#2ee6d61c";
    ctx.lineWidth = 0.65;
    for (let z = m.z0; z < m.end + 0.09; z += 0.01) {
      path3D([project3D(z, -m.R - 0.022, -0.065), project3D(z, -m.R - 0.022, 0.065)]);
      ctx.stroke();
    }
    for (let x = -0.06; x <= 0.06; x += 0.01) {
      path3D([project3D(m.z0, -m.R - 0.022, x), project3D(m.end + 0.08, -m.R - 0.022, x)]);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = "#2ee6d61a";
    ctx.lineWidth = 0.65;
    for (const path of ribbons)
      for (let t = 0; t < 8; t++) {
        path3D(path.map(([z, r]) => cyl3D(z, r, (t / 8) * Math.PI * 2)));
        ctx.stroke();
      }
    ctx.restore();
    const projected = mesh3D.map((f) => ({
      v: f.v.map((v) => project3D(...v)),
      kind: f.kind,
      shade: f.shade,
    }));
    projected.sort((a, b) => b.v.reduce((s, p) => s + p.d, 0) - a.v.reduce((s, p) => s + p.d, 0));
    for (const f of projected) {
      const base = f.kind === 0 ? [137, 70, 193] : f.kind === 1 ? [199, 125, 70] : [63, 65, 88],
        shade = f.shade;
      ctx.fillStyle = "rgb(" + base.map((v) => Math.round(v * shade)).join(",") + ")";
      ctx.strokeStyle = f.kind === 0 ? "#b45cff28" : f.kind === 1 ? "#f0a35e20" : "#88819b12";
      ctx.lineWidth = 0.5;
      path3D(f.v, true);
      ctx.fill();
      ctx.stroke();
    }
    // Emitter corona and serrations are visual hints; the solver remains axisymmetric.
    const intensity = Math.min(1.5, Math.sqrt(Math.max(0, m.results.current) / 0.0001));
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let s = 0; s < m.p.stages; s++) {
      const z = (s * m.p.spacing) / 1000,
        e = m.emit.find((x) => x.s === s),
        active = e && m.rho[e.gas] > 0;
      let pts = [];
      for (let k = 0; k <= 144; k++) {
        const r = m.R - (k % 2 ? 0.0012 : 0);
        pts.push(cyl3D(z, r, (k / 144) * Math.PI * 2));
      }
      if (active) {
        ctx.shadowColor = "#b45cff";
        ctx.shadowBlur = 15 * intensity;
        ctx.strokeStyle = "rgba(180,92,255," + 0.11 * intensity + ")";
        ctx.lineWidth = 9;
        path3D(pts);
        ctx.stroke();
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = "rgba(180,92,255," + 0.36 * intensity + ")";
        path3D(pts);
        ctx.stroke();
      }
      ctx.shadowBlur = 0;
      ctx.strokeStyle = active ? "#d6a0ff" : "#b45cff80";
      ctx.lineWidth = 1.0;
      path3D(pts);
      ctx.stroke();
      for (const end of [z + m.p.gap / 1000, z + (m.p.gap + m.p.collector) / 1000]) {
        const points = Array.from({ length: 73 }, (_, k) =>
          cyl3D(end, m.R, (k / 72) * Math.PI * 2),
        );
        ctx.lineWidth = 0.75;
        ctx.strokeStyle = "#f0a35e70";
        path3D(points);
        ctx.stroke();
      }
    }
    ctx.restore();
    sceneCache = document.createElement("canvas");
    sceneCache.width = canvas.width;
    sceneCache.height = canvas.height;
    sceneCache.getContext("2d").drawImage(canvas, 0, 0);
    sceneCacheKey = cacheKey;
  }
  // Sprite bloom avoids expensive per-particle blur; velocity streaks are field-driven.
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.lineWidth = 0.9;
  ctx.strokeStyle = "#2ee6d6b8";
  for (const a of airs) {
    const f = sample(a.z, a.r);
    if (!f || f.solid) continue;
    const p = cyl3D(a.z, a.r, a.theta),
      old = cyl3D(a.pz ?? a.z, a.pr ?? a.r, a.theta),
      speed = Math.hypot(f.uz, f.ur);
    if (p.x < 0 || p.x > w || p.y < 0 || p.y > h) continue;
    const back = cyl3D(a.z - f.uz * 0.0028, a.r - f.ur * 0.0028, a.theta);
    ctx.globalAlpha = 0.35 + Math.min(0.6, speed / 3.2);
    ctx.beginPath();
    ctx.moveTo(back.x, back.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    const sz = 4.8 + Math.min(3, speed);
    ctx.drawImage(tealSprite, p.x - sz / 2, p.y - sz / 2, sz, sz);
  }
  ctx.globalAlpha = 0.88;
  ctx.strokeStyle = "#bd74ffb8";
  ctx.lineWidth = 1;
  for (const a of ions) {
    if (a.life < 0 || a.life > 4 || m.results.current <= 0) continue;
    const f = sample(a.z, a.r);
    if (!f || f.solid) continue;
    const p = cyl3D(a.z, a.r, a.theta),
      back = cyl3D(a.pz ?? a.z, a.pr ?? a.r, a.theta);
    ctx.beginPath();
    ctx.moveTo(back.x, back.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    const sz = 9;
    ctx.drawImage(purpleSprite, p.x - sz / 2, p.y - sz / 2, sz, sz);
  }
  ctx.restore();
  // Compact instrumentation, not decorative pseudo-measurements.
  ctx.font = "10px Consolas,monospace";
  ctx.fillStyle = "#b99bda";
  ctx.fillText("AXISYMMETRIC FIELD / REVOLVED", 20, 25);
  ctx.font = "9px Consolas,monospace";
  ctx.fillStyle = "#746687";
  ctx.fillText("2.5D · SERRATIONS ILLUSTRATIVE", 20, 42);
  ctx.textAlign = "right";
  ctx.fillStyle = "#8c7e9d";
  ctx.fillText(
    w < 500 ? "DRAG / ORBIT" : "DRAG TO ORBIT · SCROLL TO ZOOM · DOUBLE-CLICK RESET",
    w - 20,
    25,
  );
  ctx.fillStyle = "#2ee6d6";
  ctx.textAlign = w < 500 ? "left" : "right";
  ctx.fillText(flowCaption(m.results), w < 500 ? 20 : w - 20, w < 500 ? 59 : 42);
  ctx.textAlign = "left";
  for (let s = 0; s < m.p.stages; s++) {
    const p = project3D((s * m.p.spacing) / 1000, -m.R - 0.011, 0);
    ctx.fillStyle = "#bca6d4";
    ctx.fillText("S" + (s + 1), p.x - 5, p.y);
  }
  ctx.strokeStyle = "#b45cff70";
  ctx.lineWidth = 1;
  for (const [x, y, sx, sy] of [
    [12, 12, 1, 1],
    [w - 12, 12, -1, 1],
    [12, h - 12, 1, -1],
    [w - 12, h - 12, -1, -1],
  ]) {
    ctx.beginPath();
    ctx.moveTo(x, y + 14 * sy);
    ctx.lineTo(x, y);
    ctx.lineTo(x + 14 * sx, y);
    ctx.stroke();
  }
  hudFpsFrames++;
  if (now - hudFpsTime > 700) {
    hudFPS = (hudFpsFrames * 1000) / (now - hudFpsTime);
    hudFpsFrames = 0;
    hudFpsTime = now;
  }
  ctx.font = "9px Consolas,monospace";
  ctx.fillStyle = "#766489";
  ctx.fillText(
    "BORE " + m.p.diameter + " mm / " + m.p.stages + " STAGES / " + m.p.voltage + " kV",
    21,
    h - 23,
  );
  ctx.textAlign = "right";
  ctx.fillText("ZOOM " + fmt(orbit.zoom, 2) + "× / " + Math.round(hudFPS) + " FPS", w - 21, h - 23);
  ctx.textAlign = "left";
}
function flowCaption(r) {
  return r.current > 0
    ? (r.flowSteady ? "STEADY" : "TRANSIENT") + " FLOW · " + fmt(r.fluidTime * 1000, 1) + " ms"
    : "NO CORONA / NO FLOW";
}
function wrapExportLines(g, text, width) {
  const words = text.split(" "),
    lines = [];
  let line = "";
  for (const word of words) {
    if (line && g.measureText(line + " " + word).width > width) {
      lines.push(line);
      line = word;
    } else line += (line ? " " : "") + word;
  }
  if (line) lines.push(line);
  return lines;
}
function exportHUDPNG() {
  if (!model) return;
  const out = document.createElement("canvas"),
    r = model.results,
    factor = canvas.width / canvas.clientWidth,
    w = canvas.clientWidth,
    viewHeight = canvas.clientHeight;
  out.width = canvas.width;
  let g = out.getContext("2d");
  const blocks = [
    {
      text:
        "ION / " +
        (sceneMode === "3d" ? "2.5D VIEW" : "2D SECTION") +
        " · " +
        model.p.voltage +
        " kV · " +
        model.p.stages +
        " STAGES · GAP " +
        model.p.gap +
        " mm",
      font: "14px Consolas",
      color: "#c69bec",
      line: 21,
    },
    {
      text:
        fmt(r.current * 1e6, 1) +
        " µA | " +
        fmt(r.thrust * 1000, 2) +
        " mN | " +
        fmt(r.power, 2) +
        " W",
      font: "14px Consolas",
      color: "#ecf8f5",
      line: 21,
    },
    {
      text: "MEAN " + fmt(r.meanSpeed, 2) + " m/s · " + flowCaption(r),
      font: "11px Consolas",
      color: "#2ee6d6",
      line: 18,
    },
    {
      text: "Axisymmetric exploratory model. Fixed 3 mm near-tip approximation. Not validated for this ring geometry.",
      font: "10px Consolas",
      color: "#a99ab7",
      line: 16,
    },
    {
      text: "Ions ×0.00015; air ×0.35. Gas body force, not measured net thrust.",
      font: "10px Consolas",
      color: "#a99ab7",
      line: 16,
    },
  ];
  let footer = 26;
  for (const b of blocks) {
    g.font = b.font;
    b.lines = wrapExportLines(g, b.text, w - 40);
    footer += b.lines.length * b.line + 7;
  }
  out.height = Math.ceil((viewHeight + footer) * factor);
  g = out.getContext("2d");
  g.setTransform(factor, 0, 0, factor, 0, 0);
  g.fillStyle = "#05040a";
  g.fillRect(0, 0, w, out.height / factor);
  g.drawImage(canvas, 0, 0, w, viewHeight);
  g.fillStyle = "#b45cff";
  g.fillRect(20, viewHeight + 12, Math.min(130, w - 40), 1);
  let y = viewHeight + 35;
  for (const b of blocks) {
    g.font = b.font;
    g.fillStyle = b.color;
    for (const line of b.lines) {
      g.fillText(line, 20, y);
      y += b.line;
    }
    y += 7;
  }
  out.toBlob((b) => download(b, "ion-thruster.png"));
  window.lastExportLayout = {
    width: w,
    lineWidths: blocks.flatMap((b) => {
      g.font = b.font;
      return b.lines.map((line) => g.measureText(line).width);
    }),
    maxWidth: w - 40,
  };
}
$("png").onclick = exportHUDPNG;
setSceneMode("3d");
window.hudDebug = {
  get mode() {
    return sceneMode;
  },
  get orbit() {
    return { ...orbit };
  },
  get history() {
    return hudHistory;
  },
  get fps() {
    return hudFPS;
  },
  get particleCount() {
    return ions.length + airs.length;
  },
};
