'use strict';
const assert = require('node:assert/strict');
const fs=require('node:fs');
const corePath=__dirname+'/../src/solver.js';
assert.ok(fs.existsSync(corePath),'solver core must exist');
const S=require(corePath);
(async()=>{
const lap=S.coaxTest(160); assert.ok(lap.fieldRelativeError<0.02,'coaxial Laplace field <2% error');
console.log('Laplace coaxial:',lap);
const corona=S.coaxCoronaTest(); assert.ok(corona.conservationError<0.02,'coaxial corona charge conservation <2%'); assert.ok(corona.voltageError<0.02,'coaxial corona analytic voltage <2%');
console.log('Coaxial corona:',corona);
let t=performance.now(); const a=await S.solve(S.defaults,()=>{},'fine');
assert.ok(Number.isFinite(a.results.current)); assert.ok(a.results.current>0,'default corona active'); assert.ok(a.results.power>0); assert.ok(a.results.peakSpeed>=Math.abs(a.results.meanSpeed));
assert.ok(a.results.conservation<0.03,'default charge balance <3%');
// I*d/mu assumes straight paths and no reverse-stage force; it is a diagnostic,
// not a validation identity for this open multi-stage ring geometry. Check the
// actual axisymmetric body-force integral independently using cell-centred rho,E.
let cellForce=0;for(let j=0;j<a.nr;j++)for(let i=0;i<a.nz;i++){const k=j*a.nz+i;if(!a.solid[k])cellForce+=a.rho[k]*a.Ez[k]*2*Math.PI*(j+0.5)*a.dr*a.dr*a.dz;}
assert.ok(Math.abs(a.results.thrust/cellForce-1)<0.05,'face-upwind force agrees with independent cell-centred volume integral within 5%');
console.log('Independent gas-force check:',{faceUpwind:a.results.thrust,cellCentred:cellForce,relativeDifference:Math.abs(a.results.thrust/cellForce-1),oneDimensionalRatio:a.results.thrustRatio});
assert.ok(Number.isFinite(a.results.thrustRatio),'1D force comparison is reported, not forced');
assert.ok(a.results.current>1e-5&&a.results.current<0.001,'default sanity: 10 microamps to 1 milliamp');
assert.ok(a.results.meanSpeed>0.5&&a.results.meanSpeed<8,'default speed sanity');
assert.ok(a.results.thrust>0.001&&a.results.thrust<0.05,'default force sanity');
assert.ok(corona.currentError<0.01,'coaxial current recovered within 1%');
console.log('Default:',a.results,'milliseconds',performance.now()-t);
const off=await S.solve({...S.defaults,voltage:1},()=>{},'coarse'); assert.equal(off.results.current,0,'below onset no current');
fs.writeFileSync(__dirname+'/verification.json',JSON.stringify({laplace:lap,coaxialCorona:corona,default:a.results,elapsedMs:performance.now()-t},null,2));
console.log('PASS: numerical checks; default conservation and thrust comparison reported, not silently forced.');
})();
