import {readFileSync} from 'node:fs';

// Exercises the actual staged Apply handler and the actual controller save() in a deterministic
// storage mock. No live user records or browser storage are accessed.
function runSettingsSafetyTests(settingsSource, controllerSource, displaySource){
 const markerA="/* Settings storage safety: begin */",markerB="/* Settings storage safety: end */";
 const helperStart=settingsSource.indexOf(markerA),helperEnd=settingsSource.indexOf(markerB);
 const helper=helperStart<0?"":settingsSource.slice(helperStart+markerA.length,helperEnd);
 const start=settingsSource.indexOf(" apply.onclick=()=>{"),end=settingsSource.indexOf("\n };\n capture();",start);
 const saveStart=controllerSource.indexOf("function save(){"),saveEnd=controllerSource.indexOf("\nfunction guardedMutation(",saveStart);
 if(start<0||end<0||saveStart<0||saveEnd<0)throw Error("Settings or save source anchor missing");
 const handler=settingsSource.slice(start,end+4),saveFn=controllerSource.slice(saveStart,saveEnd);
 const compile=new Function("ctx",`
  const store=ctx.store,window={localStorage:store,location:{reload(){ctx.reloads++}}};
  const KEY='dayframe',localStorage={getItem:k=>store.getItem('kona.legacy.v1.'+k),setItem:(k,v)=>store.setItem('kona.legacy.v1.'+k,v)};
  let db=ctx.db,lastKnownSavedRaw=ctx.raw,storageConflict=ctx.conflict,saveFailShown=false;
  const storageRecovery={active:ctx.recovery},tutorialPractice=null,sess={started:false};
  const KonaI18n={language:'en',key:ctx.lang,t:s=>s},t=s=>s,toast=()=>{};
  const ZONES=[{id:'Asia/Seoul'}],fields=()=>Object.entries(ctx.selected).map(([key,v])=>({dataset:{konaSetting:key},value:v})),value=f=>f.value;
  const categoryEditor={value:()=>({mode:'outreach',custom:[{id:'user-keep',name:'Keep',emoji:'🌿'}]})};
  const status={textContent:''},apply={disabled:false};
  ${displaySource}
  ${saveFn}
  ${helper}
  ${handler}
  return ()=>{apply.onclick();return {db,lastKnownSavedRaw,storageConflict,status:status.textContent,reloads:ctx.reloads};};
 `);
 const R="kona.legacy.v1.dayframe",D="kona.legacy.v1.kona.display.v1",L="kona.legacy.v1.kona.language.v1";
 const oldDisplay=JSON.stringify({theme:"light",size:"13.5",spacing:"compact",motion:false,skin:"original",font:"pretendard"});
 const newDisplay=JSON.stringify({theme:"dark",size:"19",spacing:"relaxed",motion:true,skin:"sand",font:"batang"});
 const latest=JSON.stringify({version:61,settings:{zone:"Asia/Seoul",scheduleCategories:{mode:"dts",custom:[]}},events:[{id:"external",title:"New from another tab"}],days:{}});
 function check(condition,message){if(!condition)throw Error(message)}
 function setup(opts={}){
  const db={version:61,settings:{zone:"Asia/Seoul",scheduleCategories:{mode:"everyday",custom:[{id:"user-keep",name:"Keep",emoji:"🌿"}]}},events:[{id:"e1",title:"Class",category:"lecture"}],days:{"2026-12-01":{eventNotes:{e1:"Keep note"}}}};
  const raw=JSON.stringify(db),map=new Map([[R,raw],[D,oldDisplay],[L,"en"]]),writes=[],reads=new Map();
  const hooks={get:opts.get,set:opts.set,remove:opts.remove};
  if(opts.missingDisplay)map.delete(D);
  const store={
   getItem(key){const n=(reads.get(key)||0)+1;reads.set(key,n);hooks.get?.(key,n,map);return map.has(key)?map.get(key):null},
   setItem(key,val){writes.push({op:"set",key,val});hooks.set?.(key,val,map);map.set(key,String(val))},
   removeItem(key){writes.push({op:"remove",key});hooks.remove?.(key,map);map.delete(key)}
  };
  const ctx={db,raw,store,lang:L,reloads:0,conflict:!!opts.conflict,recovery:!!opts.recovery,selected:{language:"ko",size:"19",theme:"dark",spacing:"relaxed",motion:true,skin:"sand",font:"batang",reviewPreviewLines:"3",zone:"Asia/Seoul",reviewShowTimes:true,reviewShowEmpty:false}};
  const run=compile(ctx);
  return {map,writes,reads,hooks,ctx,raw,run,recordWrites:()=>writes.filter(w=>w.key===R)};
 }
 function intact(h,result){check(h.map.get(R)===h.raw,"record bytes changed");check(result.lastKnownSavedRaw===h.raw,"in-memory saved baseline diverged");check(result.db.settings.scheduleCategories.mode==="everyday","in-memory settings changed");check(result.reloads===0,"reloaded on failure")}
 const cases=[
  ["successful Apply preserves all linked records",()=>{const h=setup(),r=h.run(),db=JSON.parse(h.map.get(R));check(r.reloads===1,"no reload");check(db.settings.scheduleCategories.mode==="outreach","mode not saved");check(JSON.stringify(db.events)===JSON.stringify(h.ctx.db.events)&&db.days["2026-12-01"].eventNotes.e1==="Keep note","records lost");check(h.map.get(D)===newDisplay&&h.map.get(L)==="ko","preferences not saved");check(h.recordWrites().length===1,"record written more than once")}],
  ["other tab writes after initial snapshot",()=>{const h=setup({get:(k,n,m)=>{if(k===R&&n===2)m.set(R,latest)}}),r=h.run();check(h.map.get(R)===latest,"newer external record overwritten");check(h.recordWrites().length===0,"rejected save wrote record");check(r.storageConflict&&r.reloads===0,"conflict not retained")}],
  ["pre-existing stale-tab flag performs no writes",()=>{const h=setup({conflict:true}),r=h.run();check(h.writes.length===0,"stale tab wrote storage");intact(h,r)}],
  ["display failure leaves record baseline intact and retry works",()=>{const h=setup({set:(k,v)=>{if(k===D&&v===newDisplay)throw Error("quota")}}),r=h.run();intact(h,r);check(h.recordWrites().length===0,"record written before failed display");h.hooks.set=undefined;const retry=h.run();check(retry.reloads===1,"retry failed")}],
  ["language failure rolls back own display only",()=>{const h=setup({set:(k,v)=>{if(k===L&&v==="ko")throw Error("quota")}}),r=h.run();intact(h,r);check(h.map.get(D)===oldDisplay&&h.map.get(L)==="en","preferences not restored");check(h.recordWrites().length===0,"record touched")}],
  ["external preference change during failure is preserved",()=>{const external="external-display",h=setup({set:(k,v,m)=>{if(k===L&&v==="ko"){m.set(D,external);throw Error("quota")}}}),r=h.run();intact(h,r);check(h.map.get(D)===external,"external preference overwritten");check(r.status.includes("not fully saved"),"partial failure not disclosed")}],
  ["record quota failure rolls back preferences without record rewrite",()=>{const h=setup({set:(k)=>{if(k===R)throw Error("quota")}}),r=h.run();intact(h,r);check(h.recordWrites().length===1,"record rollback attempted");check(h.map.get(D)===oldDisplay&&h.map.get(L)==="en","preferences not restored")}],
  ["rollback failure is disclosed and record remains intact",()=>{const h=setup({set:(k,v)=>{if((k===L&&v==="ko")||(k===D&&v===oldDisplay))throw Error("quota")}}),r=h.run();intact(h,r);check(r.status.includes("not fully saved"),"partial rollback not disclosed");check(h.map.get(D)===newDisplay,"failure fixture did not retain display")}],
  ["recovery state blocks all writes",()=>{const h=setup({recovery:true}),r=h.run();intact(h,r);check(h.writes.length===0,"recovery path wrote storage")}],
  ["absent display key restored as absence",()=>{const h=setup({missingDisplay:true,set:(k,v)=>{if(k===L&&v==="ko")throw Error("quota")}}),r=h.run();intact(h,r);check(!h.map.has(D),"absent preference created");check(h.recordWrites().length===0,"record touched")}],
  ["unchanged preferences do not get rewritten",()=>{const h=setup();Object.assign(h.ctx.selected,{language:"en",theme:"light",size:"13.5",spacing:"compact",motion:false,skin:"original",font:"pretendard"});const r=h.run();check(r.reloads===1,"save failed");check(h.writes.every(w=>w.key===R),"unchanged preferences rewritten")}],
  ["other tab writes during final save check",()=>{const h=setup({get:(k,n,m)=>{if(k===R&&n===3)m.set(R,latest)}}),r=h.run();check(h.reads.get(R)>=3,"final save check not exercised");check(h.map.get(R)===latest,"newer record overwritten");check(h.recordWrites().length===0&&r.storageConflict&&r.reloads===0,"final save did not fail closed")}]
 ];
 return cases.map(([name,test])=>{try{test();return {name,pass:true}}catch(error){return {name,pass:false,error:error.message}}});
}

const settings=readFileSync(new URL('../public/legacy/runtime/settings.58b48f87b05a.js',import.meta.url),'utf8');
const controller=readFileSync(new URL('../public/legacy/runtime/legacy-controllers.9a6fbb5e22cc.js',import.meta.url),'utf8');
const display=readFileSync(new URL('../public/legacy/runtime/display-preferences.v1.js',import.meta.url),'utf8').split('\n\n(() => {')[0];
const results=runSettingsSafetyTests(settings,controller,display);
for(const test of results)console.log(`${test.pass?'PASS':'FAIL'} ${test.name}${test.error?' — '+test.error:''}`);
if(results.some(test=>!test.pass))process.exitCode=1;
console.log(`${results.filter(test=>test.pass).length}/${results.length} passed`);
