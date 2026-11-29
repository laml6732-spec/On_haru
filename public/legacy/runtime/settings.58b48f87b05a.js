(function(){const panel=document.getElementById('kx-settings');if(panel&&!panel.querySelector('.settings-panel-body')){const body=document.createElement('div');body.className='settings-panel-body';for(const child of [...panel.children])if(child.tagName!=='SUMMARY')body.append(child);panel.append(body)}if(panel&&!document.getElementById('konaSettingsHeading')){const heading=document.createElement('h2');heading.id='konaSettingsHeading';heading.textContent=KonaI18n.t('Settings');panel.querySelector('.settings-panel-body').prepend(heading)}})();
const konaSettingsCopy=(ko,en)=>KonaI18n.language==='ko'?ko:en;
try{/* The language setting is separate from journal backups and saved records. */
(function(){
 const body=document.querySelector('#kx-settings .settings-panel-body');if(!body)return;
 const section=document.createElement('section');section.className='display-settings kona-language-settings';
 const row=document.createElement('label');row.className='display-setting-row';
 const words=document.createElement('span');words.textContent='언어 / Language';
 const select=document.createElement('select');select.id='konaLanguage';select.dataset.konaSetting='language';select.setAttribute('aria-label','언어 / Language');
 for(const [value,label] of [['en','English'],['ko','한국어']]){const option=document.createElement('option');option.value=value;option.textContent=label;select.append(option)}
 select.value=KonaI18n.language;
 const status=document.createElement('p');status.className='display-settings-status';status.setAttribute('role','status');
 select.onchange=()=>{if(window.konaCanChangeLanguage&&!window.konaCanChangeLanguage()){select.value=KonaI18n.language;return}if(!KonaI18n.setLanguage(select.value)){select.value=KonaI18n.language;status.textContent=KonaI18n.language==='ko'?'언어를 저장하지 못했어요. 다시 시도해 주세요.':'Language could not be saved. Please retry.'}};
 row.append(words,select);section.append(row,status);const heading=document.getElementById('konaSettingsHeading');if(heading)heading.after(section);else body.prepend(section);
})();

/* Android/browser Back closes the top UI layer before navigating away. */
(function(){
 let active=null,closing=false;
 function close(layer){closing=true;if(layer.matches('.archive-back'))layer.click();else layer.open=false;closing=false}
 window.konaNavigateAfterLayerClose=callback=>{
  if(active&&history.state?.konaUILayer){const layer=active;active=null;close(layer);window.addEventListener('popstate',()=>queueMicrotask(callback),{once:true});history.back()}else callback();
 };
 function arm(layer){if(closing||active===layer)return;if(active)close(active);active=layer;history.pushState({...history.state,konaUILayer:true},'',location.href)}
 document.addEventListener('toggle',e=>{const node=e.target;if(!node.matches?.('.rv-entry-menu,#kx-settings'))return;if(node.open)arm(node);else if(active===node){active=null;if(history.state?.konaUILayer)history.back()}},true);
 new MutationObserver(()=>{const back=document.querySelector('.archive-detail .archive-back');if(back&&active!==back)arm(back)}).observe(document.body,{childList:true,subtree:true});
 window.addEventListener('popstate',e=>{if(!active)return;const layer=active;active=null;close(layer);e.stopImmediatePropagation()},true);
 document.addEventListener('click',e=>{if(active?.matches('.rv-entry-menu')&&!active.contains(e.target)){const layer=active;active=null;close(layer);if(history.state?.konaUILayer)history.back()}},true);
})();
}catch(error){console.error("Settings initialization",error);const panel=document.querySelector("#kx-settings .settings-panel-body");if(panel){const message=document.createElement("p");message.setAttribute("role","alert");message.textContent="Settings: "+error.message;panel.append(message)}}
try{;/* Device-local display preferences: never rewrite journal records. */
(function(){
 const KEY='kona.display.v1',defaults={theme:'system',size:'13.5',spacing:'compact',motion:false};
 const validate=p=>({theme:['system','light','dark'].includes(p?.theme)?p.theme:'system',size:['13.5','15','17','19'].includes(p?.size)?p.size:'13.5',spacing:['compact','standard','relaxed'].includes(p?.spacing)?p.spacing:'compact',motion:p?.motion===true});
 let prefs;try{prefs=validate(JSON.parse(localStorage.getItem(KEY)||'{}'))}catch{prefs={...defaults}}
 const media=matchMedia('(prefers-color-scheme: dark)'),root=document.documentElement;
 function apply(){const dark=prefs.theme==='dark'||prefs.theme==='system'&&media.matches;root.dataset.appearance=dark?'dark':'light';root.dataset.reducedMotion=String(prefs.motion);root.style.colorScheme=dark?'dark':'light';root.style.setProperty('--reading-size','13.5px');root.style.setProperty('--kona-ui-scale',String(Number(prefs.size)/13.5));root.dataset.uiEnlarged=String(prefs.size!=='13.5');root.style.setProperty('--reading-line',String(({compact:1.225,standard:1.45,relaxed:1.7})[prefs.spacing]));document.querySelector('meta[name="theme-color"]')?.setAttribute('content',dark?'#18231f':'#faf8f3')}
 apply();media.addEventListener('change',apply);window.addEventListener('storage',e=>{if(e.key===KEY){try{prefs=validate(JSON.parse(e.newValue||'{}'));apply();sync()}catch{}}});
 const body=document.querySelector('#kx-settings .settings-panel-body');if(!body)return;
 const icon=document.querySelector('.app-settings-shortcut');if(icon){icon.replaceChildren();const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('width','22');svg.setAttribute('height','22');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','2');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('aria-hidden','true');for(const d of ['M12.22 2h-.44a2 2 0 0 0-2 1.72l-.12.87a2 2 0 0 1-1.18 1.52l-.27.12a2 2 0 0 1-1.9-.18l-.7-.54a2 2 0 0 0-2.64.65l-.22.38a2 2 0 0 0 .64 2.72l.7.53a2 2 0 0 1 .7 1.74v.32a2 2 0 0 1-.7 1.74l-.7.53a2 2 0 0 0-.64 2.72l.22.38a2 2 0 0 0 2.64.65l.7-.54a2 2 0 0 1 1.9-.18l.27.12a2 2 0 0 1 1.18 1.52l.12.87a2 2 0 0 0 2 1.72h.44a2 2 0 0 0 2-1.72l.12-.87a2 2 0 0 1 1.18-1.52l.27-.12a2 2 0 0 1 1.9.18l.7.54a2 2 0 0 0 2.64-.65l.22-.39a2 2 0 0 0-.64-2.72l-.7-.52a2 2 0 0 1-.7-1.74v-.32a2 2 0 0 1 .7-1.74l.7-.53a2 2 0 0 0 .64-2.72l-.22-.38a2 2 0 0 0-2.64-.65l-.7.54a2 2 0 0 1-1.9.18l-.27-.12a2 2 0 0 1-1.18-1.52l-.12-.87a2 2 0 0 0-2-1.72Z','M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0']){const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',d);svg.append(path)}icon.append(svg)}
 const section=document.createElement('section');section.className='display-settings';const heading=document.createElement('h2');heading.textContent=konaSettingsCopy("언어·화면","Language & display");section.append(heading);const hint=document.createElement('p');hint.textContent=KonaI18n.t("Personalize this device. Notes and saved records stay unchanged.");hint.className='display-settings-hint';section.append(hint);
 const controls={};function choice(key,label,options,help){const row=document.createElement('label');row.className='display-setting-row';const words=document.createElement('span');words.textContent=label;if(help){const small=document.createElement('small');small.textContent=help;words.append(small)}const field=document.createElement('select');field.setAttribute('aria-label',label);for(const [value,text] of options){const option=document.createElement('option');option.value=value;option.textContent=text;field.append(option)}field.onchange=()=>commit({...prefs,[key]:field.value});controls[key]=field;field.dataset.konaSetting=key;row.append(words,field);section.append(row)}
 const copy=konaSettingsCopy;
 choice('theme',copy('화면 모드','Theme'),[['system',copy('기기 설정','Device setting')],['light',copy('밝게','Light')],['dark',copy('어둡게','Dark')]]);
 choice('size',copy('글자 크기','Text size'),[['13.5',copy('기본','Default')],['15',copy('조금 크게','Medium')],['17',copy('크게','Large')],['19',copy('아주 크게','Extra large')]]);
 choice('spacing',KonaI18n.t("Line spacing"),[['compact',KonaI18n.t("Compact")],['standard',KonaI18n.t("Standard")],['relaxed',KonaI18n.t("Relaxed")]]);
 const motionRow=document.createElement('label');motionRow.className='display-setting-row';const motionLabel=document.createElement('span');motionLabel.textContent=KonaI18n.t("Reduce animation");const motion=document.createElement('input');motion.type='checkbox';motion.setAttribute('aria-label',KonaI18n.t("Reduce animation",true));motion.onchange=()=>commit({...prefs,motion:motion.checked});controls.motion=motion;motion.dataset.konaSetting="motion";motionRow.append(motionLabel,motion);section.append(motionRow);
 const preview=document.createElement('div');preview.className='display-reading-preview';preview.textContent=KonaI18n.t("A moment to remember.\n오늘의 생각을 편하게 읽어보세요.");const previewLabel=document.createElement('p');previewLabel.className='settings-preview-label';previewLabel.textContent=copy('글자 미리보기','Text preview');section.append(previewLabel,preview);const reset=document.createElement('button');reset.type='button';reset.textContent=copy("화면 설정을 기본값으로","Reset display settings");reset.className='display-settings-reset';reset.onclick=()=>commit({...defaults});section.append(reset);const status=document.createElement('p');status.className='display-settings-status';status.setAttribute('role','status');section.append(status);
 function sync(){for(const key of ['theme','size','spacing'])controls[key].value=prefs[key];motion.checked=prefs.motion}function commit(next){const old=prefs;prefs=validate(next);try{localStorage.setItem(KEY,JSON.stringify(prefs));apply();status.textContent=KonaI18n.t("Saved on this device")}catch{prefs=old;apply();status.textContent=KonaI18n.t("Not saved. Please retry.")}sync()}
 const settingsHeading=document.getElementById('konaSettingsHeading');if(settingsHeading)body.prepend(settingsHeading,section);else body.prepend(section);sync();
})();

}catch(error){console.error("Settings initialization",error);const panel=document.querySelector("#kx-settings .settings-panel-body");if(panel){const message=document.createElement("p");message.setAttribute("role","alert");message.textContent="Settings: "+error.message;panel.append(message)}}
try{;/* Settings: existing tools plus persisted Review preferences. */
(function(){
 const panel=document.getElementById('kx-settings'),body=panel?.querySelector('.settings-panel-body');if(!body)return;
 const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n};
 const copy=konaSettingsCopy;
 function section(title){const n=node('section',null,'kona-settings-section');n.append(node('h2',title));return n}
 function row(parent,label,field,help){
  const r=node(field.tagName==='BUTTON'?'div':'label',null,'kona-settings-row'),words=node('span',label);
  if(help)words.append(node('small',help));
  if(field.tagName!=='BUTTON')field.setAttribute('aria-label',label);
  r.append(words,field);parent.append(r);return r;
 }
 const schedule=section(KonaI18n.t("Schedule")),journal=section(copy('돌아보기','Review')),data=section(copy('백업과 복원','Backup & restore'));
 const zone=node('select');
 for(const z of ZONES)zone.append(new Option(z.label+' · '+z.utc,z.id));
 zone.dataset.konaSetting='zone';
 row(schedule,KonaI18n.t("Time zone"),zone,copy('앱 시계와 새 기록에 적용돼요.','Applies to the app clock and new records.')).classList.add('settings-full-value');
 const manage=node('button',copy('일정 관리 열기 ›','Open schedule manager ›'),'mini-btn');
 manage.type='button';manage.onclick=()=>window.konaNavigateFromSettings('schedule',{sub:'events'});
 row(schedule,copy('반복 일정','Repeating events'),manage,copy('계획에서 반복 일정을 수정할 수 있어요.','Edit repeating events in Plan.')).classList.add('settings-full-value');
 const reviewFields={};
 for(const [key,label] of [['reviewShowTimes',copy('일정 시작·종료 시각 표시','Show event start and end times')],['reviewShowEmpty',KonaI18n.t("Show events without notes")]]){
  const field=node('input');field.type='checkbox';field.dataset.reviewSetting=key;field.dataset.konaSetting=key;reviewFields[key]=field;row(journal,label,field);
 }
 const preview=node('select');
 for(const [v,label] of [[2,KonaI18n.t("2 lines")],[3,KonaI18n.t("3 lines")],[5,KonaI18n.t("5 lines")],[0,KonaI18n.t("Full text")]])preview.append(new Option(label,String(v)));
 preview.dataset.konaSetting='reviewPreviewLines';
 row(journal,copy('메모 미리보기 길이','Note preview length'),preview,copy('긴 메모는 기록 화면에서 펼쳐 읽을 수 있어요.','Expand longer notes on the Review screen.'));
 const weekday=node('select');
 weekday.dataset.konaSetting='weeklyReflectionDay';
 weekday.append(new Option(copy('일요일','Sunday'),'0'),new Option(copy('월요일','Monday'),'1'));
 row(journal,copy('한 주를 돌아볼 요일','Weekly reflection day'),weekday,copy('월요일을 고르면 지난주를 돌아봐요.','Choose Monday to reflect on the previous week.'));
 body.querySelector('.reflection-settings-open')?.remove();
 function describe(button,description){
  button.removeAttribute('aria-label');
  button.setAttribute('aria-describedby',description.id);
 }

 data.append(node('h3',KonaI18n.t("Records backup")));
 const recordsHelp=node('p',copy('메모, 기도, 일정 등이 포함돼요. 복원하면 이 브라우저의 현재 기록이 백업 파일의 내용으로 바뀌어요.','Includes notes, prayers, schedules and more. Restoring replaces this browser’s current records with the contents of the backup.'),'settings-help');
 recordsHelp.id='settingsRecordsBackupHelp';data.append(recordsHelp);
 const backup=document.getElementById('reviewBackupStatus');
 if(backup){
  data.append(backup);
  const exportRecords=backup.querySelector('#backupNow'),restoreRecords=backup.querySelector('#restoreNow');
  exportRecords.textContent=copy('기록 파일 다운로드','Download records');
  restoreRecords.textContent=copy('파일에서 기록 복원…','Restore records from file…');
  describe(exportRecords,recordsHelp);describe(restoreRecords,recordsHelp);
 }
 data.append(node('h3',copy('언어·화면 설정 백업','Language & display backup')));
 const deviceHelp=node('p',copy('언어, 화면 모드, 글자 크기 등 이 기기의 표시 설정이 포함돼요.','Includes this device’s language, theme, text size and other display settings.'),'settings-help');
 deviceHelp.id='settingsDeviceBackupHelp';
 const settingsActions=node('div',null,'review-entry-actions'),exportSettings=node('button',copy('설정 파일 다운로드','Download settings'),'mini-btn'),restoreSettings=node('button',copy('파일에서 설정 복원…','Restore settings from file…'),'mini-btn'),settingsFile=node('input');
 settingsFile.type='file';settingsFile.accept='.json,application/json';settingsFile.hidden=true;
 settingsFile.setAttribute('aria-label',KonaI18n.t("Settings backup file",true));
 exportSettings.type=restoreSettings.type='button';exportSettings.onclick=konaExportDeviceSettings;restoreSettings.onclick=()=>settingsFile.click();
 settingsFile.onchange=()=>{konaRestoreDeviceSettings(settingsFile.files?.[0]);settingsFile.value=''};
 describe(exportSettings,deviceHelp);describe(restoreSettings,deviceHelp);
 settingsActions.append(exportSettings,restoreSettings);
 data.append(deviceHelp,settingsActions,settingsFile,node('p',copy('기록은 이 브라우저에 자동 저장돼요. 내려받은 백업 파일은 다운로드 폴더에서 확인하세요.','Records are saved automatically in this browser. Find backup files in your Downloads folder.'),'settings-help'));

 const appearance=body.querySelector('.display-settings:not(.kona-language-settings)'),language=body.querySelector('.kona-language-settings');
 if(appearance&&language){appearance.querySelector('h2').after(...language.children);language.remove()}
 const header=node('div',null,'settings-panel-header'),heading=document.getElementById('konaSettingsHeading'),close=body.querySelector('.settings-close');
 if(heading&&close){header.append(heading,close);body.prepend(header)}
 const help=section(copy('도움말 및 초기화','Help & reset')),actions=body.querySelector('.review-reset-link');
 if(actions){
  const start=node('button',copy('시작 안내 다시 보기 ›','Reopen welcome guide ›'));start.type='button';start.onclick=()=>openTutorial();
  const about=actions.querySelector('#openAppHelp'),reset=actions.querySelector('#openAppReset');
  about.textContent=copy('앱 소개 ›','About the app ›');
  reset.textContent=copy('기록 삭제 및 앱 초기화…','Erase records and reset app…');
  actions.prepend(start);help.append(actions);
 }
 body.append(schedule,journal,data,help);
 const shortcut=document.getElementById('review-reflection-settings');
 if(shortcut){shortcut.hidden=true;shortcut.setAttribute('aria-hidden','true')}
 function sync(){
  zone.value=zoneInfo().id;
  const p=konaReviewPreferences();
  preview.value=String(p.previewLines);
  reviewFields.reviewShowTimes.checked=p.showTimes;
  reviewFields.reviewShowEmpty.checked=p.showEmpty;
  weekday.value=String(db.settings.weeklyReflectionDay===1?1:0);
 }
 panel.addEventListener('toggle',()=>{if(panel.open)sync()});
 sync();
 function apply(){const p=konaReviewPreferences();document.documentElement.style.setProperty('--review-preview-lines',String(p.previewLines||3))}
 apply();
})();

}catch(error){console.error("Settings initialization",error);const panel=document.querySelector("#kx-settings .settings-panel-body");if(panel){const message=document.createElement("p");message.setAttribute("role","alert");message.textContent="Settings: "+error.message;panel.append(message)}}
/* Stage settings together; explicit Apply persists them and reloads once. */
(function(){
 const panel=document.getElementById('kx-settings'),body=panel?.querySelector('.settings-panel-body');if(!body)return;
 const t=s=>KonaI18n.t(s),copy=konaSettingsCopy,fields=()=>[...body.querySelectorAll('[data-kona-setting]')];
 const actions=document.createElement('div');actions.className='settings-apply-actions';
 const status=document.createElement('p');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const apply=document.createElement('button');apply.type='button';apply.className='solid';apply.id='konaApplySettings';apply.textContent=copy('변경사항 적용','Apply changes');apply.disabled=true;
 actions.append(status,apply);body.append(actions);let baseline=new Map();
 const value=f=>f.type==='checkbox'?f.checked:f.value;
 const preview=body.querySelector('.display-reading-preview'),confirmation=document.createElement('p');
 confirmation.className='settings-apply-confirmation';confirmation.setAttribute('role','status');
 body.querySelector('.settings-panel-header')?.after(confirmation);
 function updatePreview(){
  const size=fields().find(f=>f.dataset.konaSetting==='size')?.value;
  const spacing=fields().find(f=>f.dataset.konaSetting==='spacing')?.value;
  if(preview){preview.style.setProperty('--settings-preview-size',size+'px');preview.style.lineHeight=({compact:1.225,standard:1.45,relaxed:1.7})[spacing]}
 }
 function capture(){baseline=new Map(fields().map(f=>[f,value(f)]));apply.disabled=true;actions.hidden=true;status.textContent='';updatePreview()}
 let lastChange='';
 function changed(){
  apply.disabled=!fields().some(f=>value(f)!==baseline.get(f));
  actions.hidden=apply.disabled;
  status.textContent=apply.disabled?'':copy('아직 적용 전이에요.','Changes haven’t been applied yet.');
  confirmation.textContent='';updatePreview();
 }
 panel.addEventListener('change',e=>{if(!e.target.matches('[data-kona-setting]'))return;e.stopImmediatePropagation();lastChange=e.target.dataset.konaSetting;changed()},true);
 // Reset changes the draft; Apply is still required.
 panel.addEventListener('click',e=>{if(!e.target.closest('.display-settings-reset'))return;e.preventDefault();e.stopImmediatePropagation();for(const f of fields()){const defaults={theme:'system',size:'13.5',spacing:'compact',motion:false};if(f.dataset.konaSetting in defaults){if(f.type==='checkbox')f.checked=defaults[f.dataset.konaSetting];else f.value=defaults[f.dataset.konaSetting]}}lastChange='theme';changed()},true);
 panel.addEventListener('toggle',()=>{if(panel.open){capture()}else{for(const [f,v]of baseline){if(f.type==='checkbox')f.checked=v;else f.value=v}apply.disabled=true;actions.hidden=true;status.textContent='';confirmation.textContent=''}});
 apply.onclick=()=>{
  if(tutorialPractice){status.textContent=t('Exit practice to change settings.');return}
  if(sess.started){status.textContent=t('End the timer before applying settings.');return}
  if(window.konaCanChangeLanguage&&!window.konaCanChangeLanguage())return;
  const selected=Object.fromEntries(fields().map(f=>[f.dataset.konaSetting,value(f)]));
  if(!['en','ko'].includes(selected.language)||!['13.5','15','17','19'].includes(selected.size)||!['system','light','dark'].includes(selected.theme)||!['compact','standard','relaxed'].includes(selected.spacing)||![0,2,3,5].includes(Number(selected.reviewPreviewLines))||!['0','1'].includes(selected.weeklyReflectionDay)||!ZONES.some(z=>z.id===selected.zone)){status.textContent=t('Settings could not be saved. Please retry.');return}
  const store=window.localStorage,keys=['kona.legacy.v1.dayframe','kona.legacy.v1.kona.display.v1',KonaI18n.key],oldSettings={...db.settings};let before;try{before=keys.map(k=>store.getItem(k))}catch{status.textContent=t('Settings could not be saved. Please retry.');return}
  try{
   db.settings={...db.settings,zone:selected.zone,reviewShowTimes:selected.reviewShowTimes,reviewShowEmpty:selected.reviewShowEmpty,reviewPreviewLines:Number(selected.reviewPreviewLines),weeklyReflectionDay:Number(selected.weeklyReflectionDay)};
   if(!save())throw Error('record settings');
   store.setItem(keys[1],JSON.stringify({theme:selected.theme,size:selected.size,spacing:selected.spacing,motion:selected.motion}));store.setItem(keys[2],selected.language);
   if(store.getItem(keys[1])!==JSON.stringify({theme:selected.theme,size:selected.size,spacing:selected.spacing,motion:selected.motion})||store.getItem(keys[2])!==selected.language)throw Error('verification');
  }catch{db.settings=oldSettings;for(let i=0;i<keys.length;i++)try{before[i]===null?store.removeItem(keys[i]):store.setItem(keys[i],before[i])}catch{}status.textContent=t('Settings could not be saved. Please retry.');return}
  try{sessionStorage.setItem('kona.settings.return',JSON.stringify({page,date,phase,scheduleSub,recView,lastChange}))}catch{}
  apply.disabled=true;window.location.reload();
 };
 capture();
 let restore;
 try{restore=JSON.parse(sessionStorage.getItem('kona.settings.return')||'null');sessionStorage.removeItem('kona.settings.return')}catch{}
 if(restore)requestAnimationFrame(()=>{
  if(restore.date!==date)changeDate(restore.date);
  nav(restore.page,{phase:restore.phase,sub:restore.scheduleSub,view:restore.recView,skipHistory:true});
  document.querySelector('.app-settings-shortcut')?.click();
  requestAnimationFrame(()=>{
   confirmation.textContent=copy('설정을 적용했어요.','Settings applied.');
   const field=fields().find(f=>f.dataset.konaSetting===restore.lastChange);
   field?.scrollIntoView({block:'nearest'});
   field?.focus({preventScroll:true});
  });
 });
})();

/* Inline styles and newly-created SVG labels use the same typography scale. */
(function(){
 function scaleNode(node){if(node.nodeType!==1)return;for(const property of ['font-size','line-height']){const raw=node.style?.getPropertyValue(property);if(raw&&/^\d+(\.\d+)?px$/.test(raw.trim()))node.style.setProperty(property,'calc('+raw+' * var(--kona-ui-scale,1))',node.style.getPropertyPriority(property));}if(node.namespaceURI==='http://www.w3.org/2000/svg'&&node.hasAttribute('font-size')&&!node.style.fontSize){const size=node.getAttribute('font-size');if(/^\d+(\.\d+)?(px)?$/.test(size))node.style.fontSize='calc('+parseFloat(size)+'px * var(--kona-ui-scale,1))'}}
 function scan(root){scaleNode(root);root.querySelectorAll?.('[style],[font-size]').forEach(scaleNode)}
 scan(document.documentElement);new MutationObserver(changes=>{for(const m of changes){if(m.type==='attributes')scaleNode(m.target);else for(const n of m.addedNodes)if(n.nodeType===1)scan(n)}}).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['style','font-size']});
 const dock=document.getElementById('dock');if(dock&&typeof ResizeObserver!=='undefined'){new ResizeObserver(()=>document.documentElement.style.setProperty('--dock-h',dock.getBoundingClientRect().height+'px')).observe(dock)}
})();
