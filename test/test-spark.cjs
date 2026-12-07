const assert=require('node:assert/strict'),S=require('../src/solver.js');
assert.equal(typeof S.assessSpark,'function','pure spark assessment is exported');
const a=S.assessSpark({...S.defaults,stages:1,gap:16,voltage:40},0);
assert.equal(a.level,'CAUTION');
assert.ok(Math.abs(a.breakdownKVmm-2.967262646908288)<1e-9);
for(const [voltage,gap,level] of [[22,8.5,'CAUTION'],[40,16,'CAUTION'],[40,12,'LIKELY SPARK'],[22,12,'OK']]){const r=S.assessSpark({...S.defaults,voltage,gap,stages:1},0);assert.equal(r.level,level);console.log(JSON.stringify({voltage,gap,level:r.level,G:r.gradientKVmm,Eb:r.breakdownKVmm,maxClean:r.maxCleanVoltageKV}));}
const multi=S.assessSpark(S.defaults,0);assert.equal(multi.limitingGap,'stage-to-stage');assert.equal(multi.gapMM,10);assert.equal(multi.gaps.length,5);assert.equal(multi.level,'CAUTION');
assert.equal(S.assessSpark({...S.defaults,stages:1},3e6).level,'CAUTION');
assert.equal(S.assessSpark({...S.defaults,stages:1},3e6-1).level,'OK');
for(const threshold of [0.70,0.95]){const p={...S.defaults,stages:1,gap:16,voltage:threshold*a.breakdownKVmm*16};assert.equal(S.assessSpark(p).level,threshold===0.70?'CAUTION':'LIKELY SPARK');p.voltage-=1e-8;assert.equal(S.assessSpark(p).level,threshold===0.70?'OK':'CAUTION');}
assert.equal(S.assessSpark({...S.defaults,stages:1,spacing:1}).gaps.length,1);
assert.throws(()=>S.assessSpark({...S.defaults,spacing:20}),RangeError);
assert.throws(()=>S.assessSpark({...S.defaults,gap:0}),RangeError);
const fs=require('node:fs'),app=fs.readFileSync(__dirname+'/../src/app.html','utf8');
assert.ok(app.includes("'Emitter voltage',5,60"),'voltage slider extends to 60 kV');
assert.ok(app.includes('const sweepVoltages=[5,10,15,20,25,30,35,40,45,50,55,60]'),'12 sweep voltages');
assert.ok(!app.includes('/35*(r-l)'),'no hard-coded sweep axis span');
for(const id of ['sparkAlert','sparkGap','sparkGradient','sparkBreakdown','sparkClean'])assert.ok(app.includes('id="'+id+'"'));
console.log('PASS: spark formula, levels, boundary conditions, limiting gaps and UI range hooks.');
