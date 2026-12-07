const fs=require('node:fs'),assert=require('node:assert/strict');const s=fs.readFileSync(__dirname+'/../dist/Ion-Thruster-Simulator.html','utf8');
for(const name of ['view3D','view2D','currentSpark','thrustSpark','arcHelp','draw3D','wrapExportLines','drawOrbitRing','animateMetric','pointerdown','wheel'])assert.ok(s.includes(name),'HUD feature missing: '+name);
assert.ok(s.includes('globalCompositeOperation=\'lighter\''),'additive particle blending');
assert.ok(s.includes('requestAnimationFrame'),'animated renderer');
console.log('PASS: HUD/3D interaction, additive particle, sparkline and metric animation hooks embedded.');
