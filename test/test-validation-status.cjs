const assert=require('node:assert/strict'),fs=require('node:fs');
const a=fs.readFileSync(__dirname+'/../src/app.html','utf8');
assert.ok(!/step up until crackle|back off about 10%/.test(a),'UI must not prescribe intentional spark-over');
assert.ok(a.includes('Not validated for this ring geometry'),'validation status visible independent of numerical convergence');
assert.ok(a.includes('stored-energy'),'HV warning must cover stored energy, not just current limiting');
console.log('PASS: honest geometry-validation status and no intentional arc test instruction.');
