const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync(__dirname+'/../src/app.html','utf8'),start=app.indexOf('function draw(now)'),end=app.indexOf("$('viewMode').onchange=",start),source=app.slice(start,end);
let scheduled=0;
const context={nextRender:0,requestAnimationFrame:()=>scheduled++,updateMetricAnimation:()=>{},lastFrame:0,frames:0,window:{},layout:()=>{},canvas:{clientWidth:0,clientHeight:0},ctx:{set fillStyle(x){},fillRect:()=>{}},model:{},sceneMode:'3d',draw3D:()=>{throw Error('zero-size canvas must not render or cache');}};
vm.createContext(context);vm.runInContext(source,context);
assert.doesNotThrow(()=>context.draw(100));assert.equal(scheduled,1,'zero-size view must retry next frame');
assert.ok(app.includes('<div class="sweepTableScroll"'),'sweep table needs its own horizontal scroll container');
console.log('PASS: zero-size/hidden canvas defers rendering without killing animation.');
