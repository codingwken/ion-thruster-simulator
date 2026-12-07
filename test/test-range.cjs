const assert=require('node:assert/strict'),S=require('../src/solver.js');
(async()=>{for(const voltage of [22,30,40]){let a=await S.solve({...S.defaults,voltage},()=>{},'coarse');console.log(voltage,a.results);assert.ok(Number.isFinite(a.results.current),'current finite at '+voltage+' kV');assert.ok(a.results.conservation<0.03,'charge conservation <3% at '+voltage+' kV');}})();
