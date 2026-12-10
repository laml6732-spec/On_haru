/* Device layout preferences stay separate from journals, routines and prayers. */
(function () {
  'use strict';
  const tr = (ko, en) => KonaI18n.language === 'ko' ? ko : en;
  const titles = {
    capture: tr('캡처','Capture'), anchor: tr('오늘의 한 줄','Daily thought'),
    routine: tr('루틴','Routines'), bible: tr('성경읽기','Scripture')
  };
  const slots = [tr('아침','Morning'), tr('낮','Daytime'), tr('저녁','Evening')];
  const key = 'onharu.writeWidgets.v1';
  const cleanAnchorTitle=value=>typeof value==='string'?value.replace(/\s+/g,' ').trim().slice(0,40):'';
  const anchorTitle=style=>style.title||tr('오늘의 한 줄','Today’s thought');
  function preferences() {
    let saved;
    try { saved = JSON.parse(localStorage.getItem(key)); } catch {}
    const ids = Object.keys(titles);
    const order = [...new Set([...(Array.isArray(saved?.order) ? saved.order : []), ...ids])].filter(id => ids.includes(id));
    const masks = {};
    for (const id of ids) {
      const mask = saved?.masks?.[id];
      masks[id] = Number.isInteger(mask) && mask >= 0 && mask <= 7 ? mask : 0;
    }
    masks.capture = 7;
    // A daily thought is a day-long widget, not a time-slot widget.
    if(masks.anchor) masks.anchor=7;
    const excluded = Array.isArray(saved?.excluded) ? saved.excluded.filter(id=>typeof id==='string') : [];
    const style=saved?.anchorStyle;
    const anchorStyle={
      title:cleanAnchorTitle(style?.title),
      design:['card','accent','center','hawaii'].includes(style?.design)?style.design:'card',
      tone:['soft','deep','cream','plain','ocean'].includes(style?.tone)?style.tone:'soft',
      weight:['regular','medium','bold'].includes(style?.weight)?style.weight:'medium',
      size:['small','normal','large'].includes(style?.size)?style.size:'normal'
    };
    return {order, masks, excluded, anchorStyle};
  }
  function node(tag, label, cls) {
    const n = document.createElement(tag);
    if (label) n.textContent = label;
    if (cls) n.className = cls;
    return n;
  }
  function button(label, action) {
    const b = node('button', label, 'mini-btn');
    b.type = 'button'; b.onclick = action; return b;
  }
  const widgetIcons={capture:'<path d="m13.5 6.5 4 4M4 20l4.4-1 11-11a2.8 2.8 0 0 0-4-4l-11 11L4 20Z"/>',anchor:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',routine:'<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8 12 3 3 5-6"/>',bible:'<path d="M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Zm0 0v14"/>'};
  function widgetIcon(id){const icon=node('span','','widget-option-icon');icon.setAttribute('aria-hidden','true');icon.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+widgetIcons[id]+'</svg>';return icon}
  const edit=button('',()=>{drawOptions();openSheet('writeWidgetModal')});
  edit.className='widget-add-entry';
  $('page-capture').append(edit);
  const modal=node('div','','modal-under');modal.id='writeWidgetModal';modal.hidden=true;
  const sheet=node('div','','sheet widget-edit-sheet');sheet.setAttribute('role','dialog');sheet.setAttribute('aria-modal','true');sheet.setAttribute('aria-labelledby','writeWidgetHeading');
  const top=node('div','','top'),heading=node('strong',tr('쓰기 화면 꾸미기','Customize Write'));heading.id='writeWidgetHeading';
  const close=button(tr('완료','Done'),()=>closeSheet(modal.id));top.append(heading,close);
  const options=node('div','','widget-options');sheet.append(top,options);modal.append(sheet);document.body.append(modal);modal.onclick=e=>{if(e.target===modal)closeSheet(modal.id)};
  let expanded='',dragged='';
  function change(updater,focusKey,redraw=true) {
    const prefs=preferences();updater(prefs);
    try {localStorage.setItem(key,JSON.stringify(prefs));}
    catch {toast(tr('위젯 설정을 저장하지 못했어요.','Could not save widget settings.'));return false;}
    if(redraw)drawOptions();layout();if(focusKey)Array.from(options.querySelectorAll('[data-control]')).find(b=>b.dataset.control===focusKey)?.focus();return true;
  }
  function updateEntry(masks){const onlyCapture=Object.values(masks).filter(Boolean).length===1;const mode=onlyCapture?'add':'edit';if(edit.dataset.mode===mode&&edit.dataset.lang===KonaI18n.language)return;edit.dataset.mode=mode;edit.dataset.lang=KonaI18n.language;
    const icon=node('span','','widget-entry-icon');icon.setAttribute('aria-hidden','true');icon.innerHTML=onlyCapture?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M4 12h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="var(--bg)"/><circle cx="15" cy="12" r="2" fill="var(--bg)"/><circle cx="9" cy="17" r="2" fill="var(--bg)"/></svg>';edit.replaceChildren(icon,node('span',onlyCapture?tr('위젯 추가','Add widget'):tr('위젯 편집','Edit widgets')));
  }
  function drawOptions(){
    const {order,masks,excluded,anchorStyle}=preferences(),active=order.filter(id=>masks[id]),available=order.filter(id=>!masks[id]);
    updateEntry(masks);
    options.replaceChildren(node('h3',tr('내 화면','My screen')));
    const list=node('div','','widget-active-list');options.append(list);
    for(const [i,id] of active.entries()){
      const wrap=node('div','','widget-option-wrap'),row=node('div','','widget-option-row');
      const handle=node('span','⠿','widget-grip');handle.draggable=true;handle.setAttribute('aria-hidden','true');
      handle.ondragstart=e=>{dragged=id;e.dataTransfer.setData('text/plain',id);e.dataTransfer.effectAllowed='move'};
      row.ondragover=e=>e.preventDefault();row.ondrop=e=>{e.preventDefault();if(!active.includes(dragged)||dragged===id)return;change(p=>{p.order=p.order.filter(x=>x!==dragged);p.order.splice(p.order.indexOf(id),0,dragged)});dragged=''};
      const copy=node('div','','widget-option-copy');copy.append(node('strong',titles[id]));if(id!=='capture'&&id!=='anchor'&&masks[id]!==7)copy.append(node('small',slots.filter((_,n)=>masks[id]&(1<<n)).join(' · ')));
      const icon=widgetIcon(id);row.append(icon,copy);if(active.length>1){handle.title=tr('순서 변경','Reorder');row.append(handle)}
      function control(label,name,action,aria){const b=button(label,action);b.dataset.control=id+name;b.setAttribute('aria-label',aria);row.append(b);return b}
      if(active.length>1)for(const [delta,label] of [[-1,'↑'],[1,'↓']]){const b=control(label,'move'+delta,()=>change(p=>{const other=active[i+delta];if(!other)return;const a=p.order.indexOf(id),b=p.order.indexOf(other);[p.order[a],p.order[b]]=[p.order[b],p.order[a]]},id+'move'+delta),titles[id]+' '+(delta<0?tr('위로','Move up'):tr('아래로','Move down')));b.disabled=!active[i+delta]}
      if(id!=='capture'){
        control('⋯','settings',()=>{expanded=expanded===id?'':id;drawOptions()},titles[id]+' '+tr('설정','Settings'));
        control('−','remove',()=>{expanded='';change(p=>{p.masks[id]=0})},titles[id]+' '+tr('숨기기','Hide'));
      }
      wrap.append(row);
      if(expanded===id&&id!=='capture'){
        const detail=node('div','','widget-option-detail');if(id!=='anchor'){detail.append(node('small',tr('표시할 시간','Show at')));
        const chips=node('div','','widget-slot-chips');
        for(const [n,label] of slots.entries()){const b=button(label,()=>change(p=>{const next=p.masks[id]^(1<<n);if(next)p.masks[id]=next;else toast(tr('하나 이상의 시간을 선택해 주세요.','Choose at least one time.'))},id+'slot'+n));b.dataset.control=id+'slot'+n;b.setAttribute('aria-pressed',String(!!(masks[id]&(1<<n))));chips.append(b)}detail.append(chips);}
        if(id==='anchor'){
          const stylePanel=node('div','','widget-anchor-style');
          const preview=node('div','','widget-anchor-preview');
          Object.assign(preview.dataset,{tone:anchorStyle.tone,weight:anchorStyle.weight,size:anchorStyle.size,design:anchorStyle.design});
          const previewTitle=node('small',anchorTitle(anchorStyle));
          preview.append(previewTitle,node('div',normalizeDailyHeadline(db.days[date]?.headline)||tr('오늘도 사랑 안에서','Today, in love'),'widget-anchor-preview-text'));
          stylePanel.append(preview);
          const titleField=node('label','','widget-style-group'),titleInput=node('input','','field widget-anchor-title');
          titleInput.type='text';titleInput.maxLength=40;titleInput.value=anchorStyle.title;titleInput.placeholder=tr('오늘의 한 줄','Today’s thought');titleInput.dataset.control='anchor-style-title';
          titleField.append(node('small',tr('제목','Title')),titleInput);stylePanel.append(titleField);
          titleInput.addEventListener('input',()=>{const value=cleanAnchorTitle(titleInput.value);if(change(p=>{p.anchorStyle.title=value},undefined,false))previewTitle.textContent=anchorTitle({title:value})});
          titleInput.addEventListener('blur',()=>{titleInput.value=preferences().anchorStyle.title});
          const designField=node('div','','widget-style-group'),designLabel=node('small',tr('디자인','Design')),designChoices=node('div','','widget-design-choices');
          for(const [value,caption] of [['card',tr('말씀 카드','Quiet card')],['accent',tr('형광펜','Highlight')],['center',tr('묵상 노트','Devotion note')],['hawaii',tr('코나의 아침','Kona morning')]]){
            const b=button('',()=>change(p=>{p.anchorStyle.design=value;if(value==='hawaii')p.anchorStyle.tone='ocean'},'anchor-style-design-'+value));
            b.dataset.control='anchor-style-design-'+value;
            b.setAttribute('aria-pressed',String(anchorStyle.design===value));b.setAttribute('aria-label',tr('디자인','Design')+' · '+caption);
            const sample=node('span','','anchor-design-sample');
            sample.dataset.design=value;sample.dataset.tone=value==='hawaii'?'ocean':anchorStyle.tone;
            sample.setAttribute('aria-hidden','true');
            sample.append(node('span',tr('오늘의 한 줄','Today'),'anchor-sample-heading'),node('span','','anchor-sample-line'),node('span','','anchor-sample-line short'));
            b.append(sample,node('span',caption,'anchor-design-caption'));designChoices.append(b);
          }
          designField.append(designLabel,designChoices);stylePanel.append(designField);
          const colorRow=node('div','','widget-color-row'),colorLabel=node('small',tr('색상','Color')),colors=node('div','','widget-color-swatches');
          for(const [value,caption] of [['plain',tr('미색','Ivory')],['soft',tr('연녹색','Sage')],['deep',tr('숲색','Forest')],['cream',tr('모래빛','Sand')],['ocean',tr('바다색','Ocean')]]){
            const b=button('',()=>change(p=>{p.anchorStyle.tone=value},'anchor-style-tone-'+value));
            b.dataset.control='anchor-style-tone-'+value;b.dataset.tone=value;
            b.setAttribute('aria-pressed',String(anchorStyle.tone===value));b.setAttribute('aria-label',tr('색상','Color')+' · '+caption);b.title=caption;
            b.append(node('span','','anchor-color-dot'));colors.append(b);
          }
          colorRow.append(colorLabel,colors);stylePanel.append(colorRow);
          const typography=node('div','','widget-typography-row');
          const typographySelect=(key,label,choices)=>{
            const field=node('label','','widget-type-control'),select=node('select','','field widget-type-select');
            select.dataset.control='anchor-style-'+key;
            for(const [value,caption] of choices){const option=node('option',caption);option.value=value;select.append(option)}
            select.value=anchorStyle[key];
            select.addEventListener('change',()=>{const value=select.value;if(change(p=>{p.anchorStyle[key]=value},undefined,false))preview.dataset[key]=value;else select.value=preferences().anchorStyle[key]});
            field.append(node('span',label),select);typography.append(field);
          };
          typographySelect('weight',tr('굵기','Weight'),[['regular',tr('보통','Regular')],['medium',tr('중간','Medium')],['bold',tr('굵게','Bold')]]);
          typographySelect('size',tr('크기','Size'),[['small',tr('작게','Small')],['normal',tr('기본','Normal')],['large',tr('크게','Large')]]);
          stylePanel.append(typography);
          detail.append(stylePanel);
        }
        if(id==='routine'){detail.append(node('small',tr('표시할 루틴','Show routines')));for(const task of db.tasks.filter(isDailyRoutine)){const label=node('label','','widget-routine-option'),cb=node('input');cb.type='checkbox';cb.checked=!excluded.includes(task.id);cb.onchange=()=>change(p=>{p.excluded=cb.checked?p.excluded.filter(x=>x!==task.id):[...p.excluded,task.id]});label.append(cb,node('span',routineName(task)));detail.append(label)}}
        wrap.append(detail)
      }
      list.append(wrap);
    }
    if(available.length)options.append(node('h3',tr('위젯 추가','Add widgets')));const availableList=node('div','','widget-available-list');options.append(availableList);
    for(const id of available){
      const row=node('div','','widget-option-row'),icon=widgetIcon(id),copy=node('div','','widget-option-copy');copy.append(node('strong',titles[id]));const add=button('+',()=>{if(id==='anchor')expanded=id;change(p=>{p.masks[id]=7})});add.setAttribute('aria-label',titles[id]+' '+tr('추가','Add'));add.dataset.widgetAdd=id;row.append(icon,copy,add);availableList.append(row);
    }
  }
  drawOptions();
  function openBible() {
    if (page !== 'focus') nav('focus');
    readMorningScripture(date);
  }
  const bible = button('',openBible);bible.append(node('span',titles.bible),node('span','›'));bible.lastChild.setAttribute('aria-hidden','true');
  bible.id = 'writeBibleWidget'; $('page-capture').append(bible);
  const focusBar = node('div','','widget-tabs');
  focusBar.append(button(tr('집중','Focus'),()=>nav('focus')),button(titles.bible,openBible));
  focusBar.firstChild.setAttribute('aria-pressed','true'); $('page-focus').prepend(focusBar);
  const plan = $('page-today'), planBar = node('div','','widget-tabs'), routines = node('section','','card plan-routines');
  let planView = 'schedule';
  for (const [id,label] of [['schedule',tr('일정','Schedule')],['tasks',tr('할 일','Tasks')],['routine',titles.routine]]) {
    const b = button(label,()=>{
      planView=id;
      if (id==='tasks') taskExpanded=true;
      render();
    });
    b.dataset.view=id; planBar.append(b);
  }
  plan.prepend(planBar); plan.append(routines);
  function layout() {
    const practice = !!tutorialPractice;
    if (page === 'capture') {
      const {order,masks,excluded,anchorStyle} = preferences(), time = mins(timeLocal());
      updateEntry(masks);
      const bit = 1 << (time<720?0:time<1020?1:2);
      const ids = {capture:'qc-v2',anchor:'konaCarryToday',routine:'konaPriorityTask',bible:'writeBibleWidget'};
      for (const [i,id] of order.entries()) {
        const block = $(ids[id]);
        block.classList.add('write-widget-block');block.dataset.widgetId=id;
        block.style.setProperty('order',String(i*2),'important');
        const required = id==='anchor' && morningPrayerAnchorDate===date;
        block.classList.toggle('widget-off',!(masks[id]&bit) && !practice && !required && !block.contains(document.activeElement));
      }
      const anchorBlock=$('konaCarryToday');
      Object.assign(anchorBlock.dataset,{tone:anchorStyle.tone,weight:anchorStyle.weight,size:anchorStyle.size,design:anchorStyle.design});
      const label=anchorBlock.querySelector('.carry-label'),headingText=practice?tr('오늘의 한 줄','Today’s thought'):anchorTitle(anchorStyle);
      if(label&&label.textContent!==headingText)label.textContent=headingText;
      anchorBlock.setAttribute('aria-label',headingText);$('dayHeadline').setAttribute('aria-label',headingText);
      for (const row of $('konaPriorityTask').querySelectorAll('[data-routine-id]')) {
        row.classList.toggle('widget-off',excluded.includes(row.dataset.routineId) && !practice);
      }
      // The core renderer measures before the optional widget becomes visible.
      // Refit after visibility and font metrics have settled.
      const headline=$('dayHeadline');
      if(! $('konaCarryToday').classList.contains('widget-off')) requestAnimationFrame(()=>{
        if(page!=='capture'||!headline.getClientRects().length)return;
        headline.style.setProperty('height','auto','important');
        const style=getComputedStyle(headline),line=parseFloat(style.lineHeight)||19;
        headline.style.setProperty('height',Math.max(Math.ceil(line),headline.scrollHeight)+'px','important');
      });
      $('morningPrayerReadAfterAnchor').style.order=String(order.indexOf('anchor')*2+1);
      $('page-capture').classList.toggle('widget-practice',practice);
      $('qc-text').placeholder=tr('지금 남기고 싶은 말…','Write what’s on your mind…');
    }
    if (page==='today') {
      plan.dataset.widgetView=practice?'practice':planView;
      for (const b of planBar.children) b.setAttribute('aria-pressed',String(b.dataset.view===planView));
      if (planView==='routine') {
        routines.replaceChildren(button(tr('＋ 루틴 추가','＋ Add routine'),openRoutineForm));
        const list=db.tasks.filter(isDailyRoutine);
        if (list.length) routines.append(routineWeekHeader(),...list.map(routineWeekRow));
        else routines.append(node('p',tr('반복하고 싶은 기도제목이나 습관을 추가해 보세요.','Add a prayer request or habit to repeat.')));
      }
    }
  }
  const previousCheck=renderCheck;
  renderCheck=function(){const result=previousCheck.apply(this,arguments);layout();return result;};
  const previous=render;
  render=function(){const result=previous.apply(this,arguments);layout();return result;};
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)layout();});
  window.addEventListener('storage',e=>{if(e.key===key||e.key===null){layout();if(!modal.hidden)drawOptions();}});
  document.addEventListener('focusout',e=>{if($('page-capture').contains(e.target))setTimeout(layout,0);});
  setInterval(()=>{if(page==='capture'&&!document.hidden)layout();},60000);
  layout();
})();
