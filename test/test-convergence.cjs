'use strict';
/* Numerical mesh-independence and steady-flow regression.
   Real multi-grid solves (fine 1 mm, finer 0.5 mm, finest 0.25 mm) of the
   1-stage, 12 mm gap, 22 kV case, electrical problem only (flow disabled so the
   electrical sequence is cheap enough for a regression test), plus a steady-flow
   check on the fine grid. Thresholds are the task's acceptance criteria, not
   fitted to any measured thruster data. */
const assert=require('node:assert/strict'),fs=require('node:fs'),S=require('../src/solver.js');
const rel=(a,b)=>Math.abs(a-b)/Math.max(Math.abs(b),1e-30);
(async()=>{
 // 1. Embedded analytic near-tip model: coaxial unipolar corona drop vs independent RK4.
 assert.equal(typeof S.nearTip,'object','embedded near-tip model exported');
 const a=1e-4,E0=S.peek(a),rs=S.nearTip.samplingRadius,mu=2e-4;
 assert.ok(rs>=1.5e-3&&rs<=3e-3,'fixed physical sampling radius in mm range');
 for(const K of [0,1e10,1e11,5e11]){
  const n=20000,h=(rs-a)/n;let r=a,F=a*E0,v=0;const f=(r,F)=>K*r/F;
  for(let i=0;i<n;i++){const k1=f(r,F),k2=f(r+h/2,F+h*k1/2),k3=f(r+h/2,F+h*k2/2),k4=f(r+h,F+h*k3);v+=h/6*(F/r+2*(F+h*k1/2)/(r+h/2)+2*(F+h*k2/2)/(r+h/2)+(F+h*k3)/(r+h));F+=h/6*(k1+2*k2+2*k3+k4);r+=h;}
  assert.ok(rel(S.nearTip.drop(K,a,E0,rs),v)<1e-4,'analytic drop matches RK4 at K='+K);
  if(K>0)assert.ok(rel(S.nearTip.solveK(v,a,E0,rs),K)<1e-6,'inverse drop recovers K='+K);
 }
 assert.equal(S.nearTip.solveK(0.99*a*E0*Math.log(rs/a),a,E0,rs),0,'no emission below inner-model onset');
 // 2. Grid sequence and physical (grid-independent) source geometry.
 assert.deepEqual(S.grids,{coarse:2e-3,fine:1e-3,finer:5e-4,finest:2.5e-4});
 const one={...S.defaults,stages:1,gap:12,voltage:22};
 for(const q of ['fine','finer','finest']){const m=S.buildMesh(one,q);const exact=0.75*Math.PI*rs*rs;
  assert.ok(m.emit.length===1&&rel(m.emit[0].sourceArea,exact)<(q==='fine'?0.35:0.12),'source disk area physical on '+q+': '+m.emit[0].sourceArea);}
 // 3. Real multi-grid electrical convergence.
 const seq={};
 for(const q of ['fine','finer','finest']){const t=performance.now();const s=await S.solve(one,()=>{},q,{flow:'none'});seq[q]={...s.results,ms:performance.now()-t};
  const r=seq[q];console.log(q,'h',r.h,'I uA',(r.current*1e6).toFixed(3),'F mN',(r.thrust*1e3).toFixed(4),'kap',r.kaptzovResidual.toExponential(2),'cons',r.conservation.toExponential(2),'ms',r.ms.toFixed(0));
  assert.ok(r.current>0,'corona active on '+q);assert.ok(r.kaptzovResidual<0.01,'Kaptzov closed <1% on '+q);assert.ok(r.conservation<0.03,'charge balance <3% on '+q);assert.ok(r.electricalConverged,'electrical iteration converged on '+q);}
 assert.ok(rel(seq.finer.current,seq.finest.current)<0.10,'current: finer vs finest <10%');
 assert.ok(rel(seq.finer.thrust,seq.finest.thrust)<0.10,'axial gas force: finer vs finest <10%');
 assert.ok(rel(seq.fine.current,seq.finest.current)<0.15,'interactive fine current within 15% of finest');
 assert.ok(rel(seq.fine.thrust,seq.finest.thrust)<0.15,'interactive fine force within 15% of finest');
 // 4. Steady airflow judged over a physical time window, not a step count.
 const f=(await S.solve(one,()=>{},'fine',{flow:'steady',flowWallMs:0})).results; // physics check: no interactive wall-clock cap
 console.log('flow',{steady:f.flowSteady,t:f.fluidTime,change:f.flowWindowChange,u:f.meanSpeed,tau:f.flowTimeConstant,points:f.flowHistory.length});
 assert.ok(Array.isArray(f.flowHistory)&&f.flowHistory.length>20,'flow history retained');
 assert.equal(typeof f.flowSteady,'boolean');assert.ok(f.flowMinTime>=0.1,'minimum physical window');
 assert.ok(f.fluidTime>=f.flowMinTime,'not declared steady before the minimum physical time');
 if(f.flowSteady){assert.ok(f.flowWindowChange<0.02,'last-20% window change <2%');assert.ok(f.meanSpeed>0.05,'steady state is not the near-zero start');}
 else assert.ok(f.fluidTime>=f.flowMaxTime*0.999||f.flowStopReason,'transient only when the explicit cap is hit');
 // 5. UI: numerical error bound only for tested cases; flow label distinguishes steady/transient.
 const app=fs.readFileSync(__dirname+'/../src/app.html','utf8');
 assert.ok(!app.includes('Exploratory mesh; subgrid edge model'),'old exploratory warning removed');
 assert.ok(app.includes('function meshErrorBound('),'tested-case error bound lookup');
 assert.ok(app.includes('mesh error unknown'),'untested settings say unknown');
 assert.ok(!app.includes('>Flow snapshot time<'),'flow time label updated');
 assert.ok(app.includes('STEADY')&&app.includes('TRANSIENT'),'UI distinguishes steady and transient flow');
 console.log('PASS: near-tip model, physical source geometry, multi-grid convergence, steady-flow window and UI bounds.');
})().catch(e=>{console.error(e);process.exit(1);});
