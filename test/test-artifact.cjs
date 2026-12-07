const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../dist/Ion-Thruster-Simulator.html','utf8');
assert.ok(html.includes('function solve('),'solver must be embedded');
assert.ok(!html.includes('/*__SOLVER__*/'),'no unfilled core placeholder');
assert.ok(!/<(?:script|link)[^>]+(?:src|href)=["']https?:/i.test(html),'no CDN');
for(const m of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))new vm.Script(m[1]);
for(const id of ['scene','voltageControl','gapControl','sweep','png','csv'])assert.ok(html.includes(id)||html.includes("'"+id.replace('Control','')+"'"),'UI control '+id);
console.log('PASS: single-file artifact; embedded scripts parse; offline; requested controls present.');
