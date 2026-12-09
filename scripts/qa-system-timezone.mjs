import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// Exercise the production preference and clock helpers without browser storage.
const source=readFileSync(new URL('../public/legacy/runtime/legacy-controllers.9a6fbb5e22cc.js',import.meta.url),'utf8');
function extract(start,end){
  const a=source.indexOf(start),b=source.indexOf(end,a);
  assert.ok(a>=0&&b>a,'Missing clock helper boundaries');
  return source.slice(a,b);
}
let device='Pacific/Honolulu';
class FixedDate extends Date {
  constructor(...args){super(...(args.length?args:['2026-12-08T20:00:00Z']))}
}
const db={settings:{zone:'system'}};
const context=vm.createContext({
  db,Date:FixedDate,
  KonaI18n:{language:'ko',t:s=>s},
  Intl:{DateTimeFormat:function(locale,opts){
    return new Intl.DateTimeFormat(locale,{...opts,timeZone:opts?.timeZone??device});
  }}
});
const clock=vm.runInContext(extract('const ZONES=[','const KDAY=')+
  extract('function normalizeZonePreference(','/* ===== 상태 ===== */')+
  '({ZONES,normalizeZonePreference,zoneInfo,nowLocal,timeLocal})',context);
assert.equal(clock.ZONES[0].id,'system');
assert.equal(clock.normalizeZonePreference({zone:'Pacific/Honolulu'}),'system');
assert.equal(clock.normalizeZonePreference({zone:'Pacific/Honolulu',zoneExplicit:true}),'Pacific/Honolulu');
assert.equal(clock.normalizeZonePreference({zone:'Asia/Seoul'}),'Asia/Seoul');
assert.equal(clock.normalizeZonePreference({zone:'invalid'}),'system');
for(const [zone,date,time] of [
  ['Pacific/Honolulu','2026-12-08','10:00'],
  ['Asia/Seoul','2026-12-09','05:00'],
  ['Asia/Kolkata','2026-12-09','01:30'],
  ['Europe/Paris','2026-12-08','21:00']
]){
  device=zone;
  assert.equal(clock.nowLocal(),date,zone);
  assert.equal(clock.timeLocal(),time,zone);
}
db.settings.zone='Pacific/Honolulu';
assert.equal(clock.nowLocal(),'2026-12-08');
assert.equal(clock.timeLocal(),'10:00');
console.log('PASS: system timezone default, legacy preference, four device zones and manual override');
