'use strict';
/* Headless options.prescribedFlow: a fixed physical velocity field (cell-centred, uniform
   grid) interpolated onto each electrical mesh so a grid study can use identical gas drift.
   flow:'none' skips Navier-Stokes; transport uses the prescribed field. */
const assert=require('node:assert/strict'),S=require('../src/solver.js');
(async()=>{
 const p={...S.defaults,stages:1};
 const ref=S.buildMesh(p,'fine'),{nz,nr,dz,dr,z0}=ref;
 const field=(fz,fr=()=>0)=>{const uz=new Array(nz*nr),ur=new Array(nz*nr);for(let j=0;j<nr;j++)for(let i=0;i<nz;i++){const z=z0+(i+0.5)*dz,r=(j+0.5)*dr;uz[j*nz+i]=fz(z,r);ur[j*nz+i]=fr(z,r);}return {z0,dz,dr,nz,nr,uz,ur};};
 // Validation: dimensions, finiteness and domain coverage.
 await assert.rejects(S.solve(p,()=>{},'coarse',{flow:'none',prescribedFlow:{...field(()=>0),uz:[1,2,3]}}),RangeError,'array length must equal nz*nr');
 await assert.rejects(S.solve(p,()=>{},'coarse',{flow:'none',prescribedFlow:{...field(()=>0),nz:nz-20,uz:new Array((nz-20)*nr).fill(0),ur:new Array((nz-20)*nr).fill(0)}}),RangeError,'field must cover the mesh domain');
 const bad=field(()=>0);bad.uz[5]=NaN;await assert.rejects(S.solve(p,()=>{},'coarse',{flow:'none',prescribedFlow:bad}),RangeError,'non-finite velocity rejected');
 // Zero field reproduces flow:'none' exactly.
 const none=(await S.solve(p,()=>{},'fine',{flow:'none'})).results;
 const zero=await S.solve(p,()=>{},'fine',{flow:'none',prescribedFlow:field(()=>0)});
 assert.ok(Math.abs(zero.results.current/none.current-1)<1e-9,'zero prescribed flow = no flow');
 assert.equal(zero.results.flowStopReason,'prescribed');assert.equal(zero.results.flowSteady,false);assert.equal(zero.results.fluidTime,0);assert.equal(zero.results.prescribedFlow,true);
 // Linear field is reproduced exactly at gas cells of a finer mesh (bilinear interpolation); solids get zero.
 const lin=await S.solve(p,()=>{},'finer',{flow:'none',prescribedFlow:field((z,r)=>2+10*z,(z,r)=>-3*r)});let maxErr=0,solidMax=0;
 for(let j=2;j<lin.nr-2;j++)for(let i=2;i<lin.nz-2;i++){const k=j*lin.nz+i,z=lin.z0+(i+0.5)*lin.dz,r=(j+0.5)*lin.dr;if(lin.solid[k]){solidMax=Math.max(solidMax,Math.abs(lin.uz[k])+Math.abs(lin.ur[k]));continue;}maxErr=Math.max(maxErr,Math.abs(lin.uz[k]-(2+10*z)),Math.abs(lin.ur[k]+3*r));}
 assert.ok(maxErr<1e-9,'linear field interpolated exactly: '+maxErr);assert.equal(solidMax,0,'no velocity inside solids');
 // A realistic 5 m/s axial flow measurably changes the charge transport (gas drift is really used).
 // (A uniform field is not divergence-free at walls; much larger synthetic speeds break the
 //  div u = 0 assumption of the transport form, so the study uses real Navier-Stokes fields.)
 const fast=(await S.solve(p,()=>{},'fine',{flow:'none',prescribedFlow:field(()=>5)})).results;
 assert.ok(Math.abs(fast.current/none.current-1)>1e-3,'prescribed drift affects current');
 assert.ok(fast.kaptzovResidual<0.01&&fast.conservation<0.03,'closed with prescribed flow');
 console.log('PASS: prescribed-flow validation, exact interpolation, zero-flow identity and drift coupling.',{none:none.current,fast:fast.current});
})().catch(e=>{console.error(e);process.exit(1);});
