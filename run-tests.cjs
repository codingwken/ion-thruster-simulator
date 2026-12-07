// Runs every test/test-*.cjs in its own Node process and reports PASS/FAIL.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const dir=path.join(__dirname,'test');let failed=0;
for(const n of fs.readdirSync(dir).filter(n=>/^test-.*\.cjs$/.test(n)).sort()){
  const t=Date.now(),r=cp.spawnSync(process.execPath,[path.join(dir,n)],{encoding:'utf8',timeout:600000});
  const ok=r.status===0;if(!ok){failed++;console.log(r.stdout,r.stderr);}
  console.log(`${ok?'PASS':'FAIL'}  ${n}  ${((Date.now()-t)/1000).toFixed(1)}s`);
}
process.exit(failed?1:0);
