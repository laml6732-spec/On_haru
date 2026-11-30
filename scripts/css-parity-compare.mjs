// Compare actual rendered geometry/styles and screenshot bytes, not selector inventories.
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
const dir=process.env.ONHARU_PARITY_DIR||'test-results/css-parity';
const read=async side=>JSON.parse(await fs.readFile(dir+'/'+side+'/report.json','utf8'));
const side=process.env.ONHARU_COMPARE_SIDE||'after';
if(!['after','control'].includes(side))throw Error('Invalid comparison side');
const before=await read('before'),after=await read(side);
const byName=new Map(after.map(r=>[r.name,r]));
const hash=async path=>createHash('sha256').update(await fs.readFile(path)).digest('hex');
const differences=[];let compared=0,identicalScreens=0,identicalGeometry=0,identicalTokens=0;
if(before.length!==8||after.length!==8)differences.push({reason:'unexpected matrix size',before:before.length,after:after.length});
for(const a of before){
 const b=byName.get(a.name);if(!b){differences.push({name:a.name,reason:'missing candidate'});continue;}
 for(const r of [a,b])if(r.errors.length||r.checks.some(c=>!c.ok)||Object.keys(r.screens).length!==7)differences.push({name:r.name,reason:'incomplete or failed baseline checks',errors:r.errors});
 for(const [tab,x] of Object.entries(a.screens)){
  const y=b.screens[tab];if(!y){differences.push({name:a.name,tab,reason:'missing screen'});continue;}
  compared++;
  const geometryEqual=JSON.stringify(x.geometry)===JSON.stringify(y.geometry);
  const screenshotEqual=await hash(dir+'/before/'+x.file)===await hash(dir+'/'+side+'/'+y.file);
  if(geometryEqual)identicalGeometry++;
  else differences.push({name:a.name,tab,reason:'computed geometry/style changed',before:x.geometry.filter((v,i)=>JSON.stringify(v)!==JSON.stringify(y.geometry[i])),after:y.geometry.filter((v,i)=>JSON.stringify(v)!==JSON.stringify(x.geometry[i]))});
  if(x.tokens&&y.tokens&&JSON.stringify(x.tokens)===JSON.stringify(y.tokens))identicalTokens++;
  else differences.push({name:a.name,tab,reason:'resolved custom properties changed or missing',before:x.tokens,after:y.tokens});
  if(screenshotEqual)identicalScreens++;
  else differences.push({name:a.name,tab,reason:'screenshot bytes differ; inspect actual image pair'});
 }
}
if(compared!==56)differences.push({reason:'expected 56 comparisons',compared});
const report={side,compared,identicalGeometry,identicalTokens,identicalScreens,differences};
await fs.writeFile(dir+'/parity-'+side+'-report.json',JSON.stringify(report,null,2));
console.log(JSON.stringify({side,compared,identicalGeometry,identicalTokens,identicalScreens,differences:differences.map(({name,tab,reason})=>({name,tab,reason}))}));
if(differences.length)process.exitCode=1;
