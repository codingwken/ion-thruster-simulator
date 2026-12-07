// Inlines src/solver.js and src/hud.js into src/app.html -> dist/Ion-Thruster-Simulator.html (single offline file).
const fs=require('node:fs'),path=require('node:path');
const r=p=>fs.readFileSync(path.join(__dirname,'src',p),'utf8');
const html=r('app.html').replace('/*__SOLVER__*/',()=>r('solver.js')).replace('/*__HUD__*/',()=>r('hud.js'));
fs.mkdirSync(path.join(__dirname,'dist'),{recursive:true});
fs.writeFileSync(path.join(__dirname,'dist','Ion-Thruster-Simulator.html'),html);
console.log('Built dist/Ion-Thruster-Simulator.html',Buffer.byteLength(html),'bytes');
