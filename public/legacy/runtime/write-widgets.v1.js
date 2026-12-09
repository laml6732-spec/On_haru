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
    const excluded = Array.isArray(saved?.excluded) ? saved.excluded.filter(id=>typeof id==='string') : [];
    return {order, masks, excluded};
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
  const reviewLink = button(tr('돌아보기','Review')+' ›',()=>nav('records'));
  reviewLink.classList.add('write-review');
  $('page-capture').prepend(reviewLink);
  const edit = node('details', '', 'widget-editor');
  edit.append(node('summary', tr('위젯 편집','Edit widgets')));
  const options = node('div');
  edit.append(options);
  $('page-capture').append(edit);
  function change(updater, focusKey) {
    const prefs = preferences();
    updater(prefs);
    try { localStorage.setItem(key, JSON.stringify(prefs)); }
    catch { toast(tr('위젯 설정을 저장하지 못했어요.','Could not save widget settings.')); }
    drawOptions();
    layout();
    Array.from(options.querySelectorAll('[data-control]')).find(b=>b.dataset.control===focusKey)?.focus();
  }
  function drawOptions() {
    const {order,masks,excluded} = preferences();
    options.replaceChildren();
    for (const [i,id] of order.entries()) {
      const row = node('fieldset');
      row.append(node('legend',titles[id]));
      function control(label, name, action, pressed) {
        const b = button(label, () => change(action,id+name));
        b.dataset.control = id+name;
        if (pressed !== undefined) b.setAttribute('aria-pressed',String(pressed));
        row.append(b); return b;
      }
      for (const [dir,label] of [[-1,'↑'],[1,'↓']]) {
        const b = control(label,String(dir),p => {
          const j = p.order.indexOf(id), k = j+dir;
          if (k >= 0 && k < p.order.length) [p.order[j],p.order[k]] = [p.order[k],p.order[j]];
        });
        b.disabled = !order[i+dir];
        b.setAttribute('aria-label',titles[id]+' '+(dir<0?tr('위로','up'):tr('아래로','down')));
      }
      if (id !== 'capture') {
        control(tr('표시','Show'),'on',p=>{p.masks[id]=p.masks[id]?0:7;},!!masks[id]);
        if (masks[id]) {
          for (const [s,label] of slots.entries()) control(label,'s'+s,p=>{p.masks[id]^=1<<s;},!!(masks[id]&(1<<s)));
        }
      }
      if (id==='routine' && masks.routine) {
        for (const task of db.tasks.filter(isDailyRoutine)) {
          control(routineName(task),'item'+task.id,p=>{
            p.excluded=p.excluded.includes(task.id)?p.excluded.filter(v=>v!==task.id):[...p.excluded,task.id];
          },!excluded.includes(task.id));
        }
      }
      options.append(row);
    }
  }
  edit.ontoggle = () => { if (edit.open) drawOptions(); };
  function openBible() {
    if (page !== 'focus') nav('focus');
    readMorningScripture(date);
  }
  const bible = button(titles.bible+' ›',openBible);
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
  const evening = node('section','','card evening-anchor');
  evening.append(node('strong',titles.anchor),node('p')); $('checkFlowHeading').after(evening);
  function layout() {
    const practice = !!tutorialPractice;
    if (page === 'capture') {
      const {order,masks,excluded} = preferences(), time = mins(timeLocal());
      const bit = 1 << (time<720?0:time<1020?1:2);
      const ids = {capture:'qc-v2',anchor:'konaCarryToday',routine:'konaPriorityTask',bible:'writeBibleWidget'};
      for (const [i,id] of order.entries()) {
        const block = $(ids[id]);
        block.style.setProperty('order',String(i*2),'important');
        const required = id==='anchor' && morningPrayerAnchorDate===date;
        block.classList.toggle('widget-off',!(masks[id]&bit) && !practice && !required && !block.contains(document.activeElement));
      }
      for (const row of $('konaPriorityTask').querySelectorAll('[data-routine-id]')) {
        row.classList.toggle('widget-off',excluded.includes(row.dataset.routineId) && !practice);
      }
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
    if (page==='checkin') {
      const line=normalizeDailyHeadline(db.days[date]?.headline);
      evening.hidden=phase!=='evening'||!line;
      evening.lastChild.textContent=line;
    }
  }
  const previousCheck=renderCheck;
  renderCheck=function(){const result=previousCheck.apply(this,arguments);layout();return result;};
  const previous=render;
  render=function(){const result=previous.apply(this,arguments);layout();return result;};
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)layout();});
  window.addEventListener('storage',e=>{if(e.key===key||e.key===null){layout();if(edit.open)drawOptions();}});
  document.addEventListener('focusout',e=>{if($('page-capture').contains(e.target))setTimeout(layout,0);});
  setInterval(()=>{if(page==='capture'&&!document.hidden)layout();},60000);
  layout();
})();
