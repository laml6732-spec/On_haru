/* On_HARU prayer library + task linking: additive compatibility layer.
   No data reset or schema replacement; legacy answered/note values remain intact. */
(function(){
  'use strict';
  const modal=document.getElementById('focusLibraryModal');
  const taskForm=document.getElementById('taskForm');
  const linkCheck=document.getElementById('taskAlsoPrayer');
  const linkTarget=document.getElementById('taskLinkedPrayerTarget');
  const linkOptions=document.getElementById('taskPrayerLinkOptions');
  if(!modal||!taskForm||!linkCheck||!linkTarget||!linkOptions)return;

  const local=(ko,en)=>KonaI18n.language==='ko'?ko:en;
  const action=(label,cls,handler)=>{
    const b=document.createElement('button');b.type='button';b.className=cls||'';b.textContent=label;
    b.addEventListener('click',handler);return b;
  };
  const node=(tag,cls,text)=>{
    const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;
    return n;
  };
  const storedResponses=p=>Array.isArray(p.responseLogs)?p.responseLogs:[];
  const hasResponse=p=>Boolean(p.answered)||storedResponses(p).length>0;
  const prayerTitle=p=>p.title||local('제목 없음','Untitled');
  const linkedTasks=p=>db.tasks.filter(t=>t.linkedPrayerId===p.id);
  const when=d=>d?short(d):'';
  const write=(mutate,success)=>{
    if(!guardedMutation(mutate,local('변경 사항을 저장하지 못했어요.','Could not save changes.')))return false;
    if(success)toast(success);
    return true;
  };
  let filter='all',search='',selectedId='',addOpen=false;
  let detailView='preview',detailObserver;
  const libraryTitle=$('focusLibraryTitle');
  const librarySheet=libraryTitle.closest('[role="dialog"]');
  const detailBack=action('', 'prayer-back',()=>{
    selectedId='';renderPrayerBox();
    modal.querySelector('.prayer-search')?.focus({preventScroll:true});
  });
  detailBack.hidden=true;
  libraryTitle.before(detailBack);
  // Display-only preferences. Persisted prayer requests, responses and timer notes stay untouched.
  const recordTypes={response:true,memo:true};
  const saveLabel=()=>local('저장','Save');

  function refreshLinkOptions(selected){
    const old=selected===undefined?linkTarget.value:selected;
    linkTarget.replaceChildren(new Option(local('새 기도제목 생성','Create new prayer request'),'new'));
    for(const p of db.prayers){
      if(p.answered&&old!==p.id)continue;
      linkTarget.add(new Option(p.title||local('제목 없음','Untitled'),p.id));
    }
    linkTarget.value=[...linkTarget.options].some(opt=>opt.value===old)?old:'new';
  }
  linkTarget.addEventListener('change',()=>{
    if (taskForm.dataset.taskType==='routine' && !editTask) {
      const prayer=db.prayers.find(p=>p.id===linkTarget.value);
      if (prayer) $('taskTitle').value=prayer.title;
    }
  });
  function syncLinkVisibility(){
    linkOptions.hidden=!linkCheck.checked;
    linkTarget.disabled=!linkCheck.checked;
    linkCheck.setAttribute('aria-expanded',String(linkCheck.checked));
  }
  linkCheck.addEventListener('change',()=>{refreshLinkOptions();syncLinkVisibility()});

  const oldClear=clearTaskForm,oldEdit=beginEditTask;
  clearTaskForm=function(){
    oldClear.apply(this,arguments);
    linkCheck.checked=false;refreshLinkOptions('new');syncLinkVisibility();
  };
  beginEditTask=function(t){
    oldEdit.apply(this,arguments);
    linkCheck.checked=Boolean(t.linkedPrayerId&&db.prayers.some(p=>p.id===t.linkedPrayerId));
    refreshLinkOptions(t.linkedPrayerId||'new');syncLinkVisibility();
  };
  const linkCaption=document.querySelector('#taskFormModal .prayer-toggle-label');
  const linkTargetCaption=document.querySelector('#taskPrayerLinkOptions .flabel');
  if(linkCaption)linkCaption.textContent=local('기도제목에도 추가','Add to prayer requests');
  if(linkTargetCaption)linkTargetCaption.textContent=local('연결할 기도제목','Prayer request');
  refreshLinkOptions('new');syncLinkVisibility();

  // Replace only the task submit handler. Task and optional prayer link are saved atomically.
  taskForm.onsubmit=function(e){
    e.preventDefault();
    const routineMode=taskForm.dataset.taskType==='routine',picked=weekdayValues('taskWeekdays'),repeat=routineMode?(picked.length===7?'daily':'weekly'):$('taskRepeat').value,days=repeat==='weekly'?picked:[],
      since=$('taskSince').value,until=repeat==='none'?'':$('taskUntil').value,
      due=repeat==='none'&&!$('taskDueNone').checked?$('taskDue').value:'';
    if(repeat==='weekly'&&!days.length){toast(KonaI18n.t('Choose at least one repeat day.'));return}
    if(until&&until<since){toast(KonaI18n.t('Check the end date.'));return}
    if(due&&due<since){toast(KonaI18n.t('Check the due date.'));return}
    if(repeat==='none'&&!$('taskDueNone').checked&&!due){toast(KonaI18n.t('A due date is required.'));return}
    const title=$('taskTitle').value.trim();if(!title)return;
    const prior=editTask?db.tasks.find(t=>t.id===editTask):null;
    const obj={...(prior||{}),id:editTask||uid(),title,kind:prior?.kind||'task',
      repeat,days,since,until,due,important:$('taskImportant').checked};
    obj.routine=$('taskForm').dataset.taskType==='routine';if(obj.routine){obj.routineName=$('taskRoutineName').value.trim().slice(0,12);if(prior&&(prior.repeat!==repeat||JSON.stringify(prior.days||[])!==JSON.stringify(days)||prior.since!==since||prior.until!==until)){const before=nowLocal(),history=(prior.routineScheduleHistory||[]).filter(r=>r.before<before);const old=(prior.routineScheduleHistory||[]).find(r=>r.before===before)||prior;obj.routineScheduleHistory=[...history,{before,repeat:old.repeat,days:old.days||[],since:old.since,until:old.until||''}]}}
    const linked=linkCheck.checked?linkTarget.value:'';
    if(linkCheck.checked&&linked!=='new'&&!db.prayers.some(p=>p.id===linked)){
      toast(local('연결할 기도제목을 다시 선택해 주세요.','Choose an existing prayer request.'));return;
    }
    const snapshot=JSON.stringify(db),isNew=!editTask;
    if(linkCheck.checked){
      if(linked==='new'){
        const prayer={id:uid(),title,note:'',since:nowLocal(),answered:null,
          lastPrayed:null,prevPrayed:null,count:0,responseLogs:[]};
        db.prayers.push(prayer);obj.linkedPrayerId=prayer.id;
      }else obj.linkedPrayerId=linked;
    }else obj.linkedPrayerId='';
    if(editTask)db.tasks=db.tasks.map(t=>t.id===editTask?obj:t);
    else db.tasks.push(obj);
    if(!save()&&!tutorialPractice){
      db=JSON.parse(snapshot);toast(local('저장되지 않았어요. 다시 시도해 주세요.','Task was not saved. Retry.'));return;
    }
    if(isNew){
      taskExpanded=true;lastAddedTaskId=obj.id;
      setTimeout(()=>{if(lastAddedTaskId===obj.id)lastAddedTaskId=''},2000);
    }
    clearTaskForm();closeSheet('taskFormModal');render();toast(KonaI18n.t('Saved'));
    if(isNew&&page==='today')requestAnimationFrame(()=>{
      const row=[...$('todayTaskList').querySelectorAll('[data-task-id]')].find(n=>n.dataset.taskId===obj.id);
      row?.scrollIntoView({block:'nearest',behavior:'smooth'});
    });
  };

  function rowsForFilter(){
    let list=db.prayers.filter(p=>{
      if(filter==='active'&&p.answered)return false;
      return !search||prayerTitle(p).toLocaleLowerCase().includes(search.toLocaleLowerCase());
    });
    list.sort((a,b)=>Number(Boolean(a.answered))-Number(Boolean(b.answered))
      ||(b.lastPrayed||b.since||'').localeCompare(a.lastPrayed||a.since||''));
    return list;
  }
  function makeRow(p){
    const row=node('div','prayer-item prayer-link-row');
    const main=action('', 'prayer-row-main',()=>{selectedId=p.id;addOpen=false;renderPrayerBox()});
    const heading=node('span','prayer-title',prayerTitle(p));heading.title=prayerTitle(p);
    let meta=p.answered?local('마무리됨','Closed'):
      (p.lastPrayed?local('마지막 기도 ','Last prayed ')+when(p.lastPrayed)+ ' · '+(p.count||0)+local('회',' times'):
      local('기도 기록 없음','No prayer records'));
    if(hasResponse(p))meta+=' · '+local('응답 기록','Response recorded');
    const text=node('span','prayer-copy');
    text.append(heading,node('span','meta-r',meta));
    main.append(text,node('span','prayer-chevron','›'));
    row.append(main);
    if(!p.answered){
      const today=nowLocal(),on=p.lastPrayed===today;
      const quick=action(on?'✓':'○','prayer-quick-mark'+(on?' is-done':''),()=>{
        if(write(()=>{if(on)unmarkPrayed(p,today);else markPrayed(p,today)})){
          render();renderPrayerBox();
        }
      });
      quick.setAttribute('aria-label',on?
        local('오늘 기도 기록 취소','Undo today\'s prayer'):local('오늘 기도했어요','Mark prayed today'));
      row.append(quick);
    }
    return row;
  }
  function addForm(){
    const form=node('form','prayer-add prayer-link-add');
    const fields=node('div','prayer-link-add-row');
    const input=node('input','field');
    input.maxLength=80;input.required=true;input.placeholder=local('새 기도제목','New prayer request');
    input.setAttribute('aria-label',local('새 기도제목','New prayer request'));
    const submit=node('button','mini-btn solid','＋');submit.type='submit';
    submit.setAttribute('aria-label',local('기도제목 추가','Add prayer request'));
    fields.append(input,submit);
    const taskOption=node('label','prayer-add-task-option');
    const alsoTask=node('input');alsoTask.type='checkbox';
    alsoTask.setAttribute('aria-label',local('할 일에도 추가','Also add to tasks'));
    taskOption.append(alsoTask,node('span','',local('할 일에도 추가','Also add to tasks')));
    form.append(fields,taskOption);
    form.addEventListener('submit',e=>{
      e.preventDefault();const title=input.value.trim();if(!title)return;
      const date=nowLocal();
      if(write(()=>{
        const prayer={id:uid(),title,note:'',since:date,answered:null,
          lastPrayed:null,prevPrayed:null,count:0,responseLogs:[]};
        db.prayers.push(prayer);
        if(alsoTask.checked){
          db.tasks.push({id:uid(),title,kind:'prayer',repeat:'none',days:[],
            since:date,until:'',due:'',important:false,linkedPrayerId:prayer.id});
        }
      },local('추가했어요','Added'))){
        addOpen=false;render();renderPrayerBox();
      }
    });
    return {form,input};
  }
  function heading(label){
    return node('div','prayer-list-caption',label);
  }
  function prayerResponseRecords(){
    return db.prayers.flatMap(prayer=>responseEntries(prayer).map(entry=>({
      type:'response',date:entry.date||prayer.since||'',time:'',
      title:prayerTitle(prayer),text:String(entry.text||''),prayer,
      identity:'response:'+prayer.id+':'+entry.identity
    })));
  }
  window.konaPrayerResponseRecords=prayerResponseRecords;

  function allPrayerRecords(){
    const records=prayerResponseRecords(),prayersById=new Map(db.prayers.map(p=>[p.id,p]));
    // Prayer-session notes are saved in day.sessions, including personal / morning
    // prayers with no prayerId. Never show unrelated Focus or Devotion memos here.
    for(const [date,value] of Object.entries(db.days||{})){
      (value.sessions||[]).forEach((session,index)=>{
        if(session?.kind!=='prayer'||!String(session.note||'').trim())return;
        const prayer=prayersById.get(session.prayerId);
        records.push({
          type:'memo',date,time:session.start||session.at||'',
          title:prayer?prayerTitle(prayer):(session.task||local('개인 기도','Personal prayer')),
          text:String(session.note),session,
          identity:'memo:'+date+':'+(session.id||index)
        });
      });
    }
    return records.sort((a,b)=>
      String(b.date).localeCompare(String(a.date))||
      String(b.time).localeCompare(String(a.time))||
      a.identity.localeCompare(b.identity));
  }
  function recordRow(item){
    const row=action('','prayer-record-feed-item',()=>{
      if(item.type==='response'){
        selectedId=item.prayer.id;addOpen=false;renderPrayerBox();
      }else{
        // The existing session note editor saves edits back into the original record.
        closeSheet('focusLibraryModal');
        openSessionNote(item.date,item.session);
      }
    });
    const meta=node('div','prayer-record-feed-meta');
    meta.append(
      node('span','prayer-record-feed-kind',item.type==='response'?
        local('응답·감사','Response / gratitude'):local('기도 메모','Prayer note')),
      node('span','prayer-record-feed-date',(item.date?when(item.date):'')+(item.time?' · '+item.time:''))
    );
    const title=node('span','prayer-record-feed-title',item.title);
    const body=node('span','prayer-record-feed-text',item.text.trim()||
      local('기도를 마무리했어요.','Prayer closed.'));
    row.append(meta,title,body);
    row.setAttribute('aria-label',[
      item.type==='response'?local('응답·감사','Response / gratitude'):local('기도 메모','Prayer note'),
      item.title,item.text.trim()
    ].filter(Boolean).join(' · '));
    return row;
  }
  function renderList(root){
    const ctl=node('div','prayer-library-controls');
    const input=node('input','field prayer-search');
    input.type='search';
    input.placeholder=filter==='records'?
      local('기도제목이나 기록 검색','Search topics and notes'):
      local('기도제목 검색','Search prayer requests');
    input.setAttribute('aria-label',input.placeholder);
    input.value=search;
    const filters=node('div','prayer-filters');
    for(const [id,ko,en] of [['all','전체','All'],['active','기도 중','Praying'],['records','기록 모아보기','Records']]){
      const b=action(local(ko,en),'prayer-filter'+(filter===id?' is-active':''),()=>{
        filter=id;addOpen=false;renderPrayerBox();
      });
      b.setAttribute('aria-pressed',String(filter===id));filters.append(b);
    }
    ctl.append(input,filters);
    const list=node('div','prayer-link-list');
    if(filter==='records'){
      const kinds=node('fieldset','prayer-record-types');
      kinds.append(node('legend','prayer-record-types-label',local('표시할 기록','Show records')));
      const all=allPrayerRecords();
      for(const [type,ko,en] of [['response','응답·감사','Response / gratitude'],['memo','기도 메모','Prayer notes']]){
        const count=all.filter(x=>x.type===type).length;
        const label=node('label','prayer-record-type'+(recordTypes[type]?' is-selected':''));
        const check=node('input');check.type='checkbox';check.checked=recordTypes[type];
        check.setAttribute('aria-label',local(ko,en));
        check.addEventListener('change',()=>{
          recordTypes[type]=check.checked;
          label.classList.toggle('is-selected',check.checked);
          fillRows(list);
        });
        label.append(check,node('span','prayer-record-type-name',local(ko,en)),
          node('span','prayer-record-type-count',String(count)));
        kinds.append(label);
      }
      ctl.append(kinds);
    }
    root.append(ctl);
    if(addOpen&&filter!=='records'){
      const f=addForm();root.append(f.form);requestAnimationFrame(()=>f.input.focus());
    }
    root.append(list);
    input.addEventListener('input',()=>{
      search=input.value;fillRows(list);
    });
    fillRows(list);
  }
  function fillRows(list){
    list.replaceChildren();
    if(filter==='records'){
      if(!recordTypes.response&&!recordTypes.memo){
        list.append(node('p','prayer-empty',local('표시할 기록을 선택해 주세요.','Select at least one record type.')));
        return;
      }
      const query=search.trim().toLocaleLowerCase();
      const rows=allPrayerRecords().filter(item=>
        recordTypes[item.type]&&(!query||
        (item.title+' '+item.text).toLocaleLowerCase().includes(query)));
      if(!rows.length){
        list.append(node('p','prayer-empty',query?
          local('검색 결과가 없어요.','No matching records.'):
          local('아직 기록된 기도응답이나 메모가 없어요.','No prayer responses or notes yet.')));
      }else rows.forEach(item=>list.append(recordRow(item)));
      return;
    }
    const rows=rowsForFilter();
    if(!rows.length)list.append(node('p','prayer-empty',search?
      local('검색 결과가 없어요.','No matching requests.'):
      local('표시할 기도제목이 없어요.','No prayer requests here.')));
    else rows.forEach(p=>list.append(makeRow(p)));
  }
  function responseEntries(p){
    const list=storedResponses(p).flatMap((entry,index)=>entry&&typeof entry==='object'? [{
      date:entry.date||'',text:entry.text||'',identity:entry.id?'log:'+entry.id:'index:'+index
    }]:[]);
    // Legacy answer notes remain visible even after a prayer is reopened.
    if(p.answered||p.note){
      const originalDate=p.legacyResponseDate||p.answered||p.since||'';
      const isDuplicate=list.some(x=>x.date===originalDate&&x.text===(p.note||''));
      if(!isDuplicate)list.push({date:originalDate,text:p.note||'',identity:'legacy'});
    }
    return list.sort((a,b)=>(b.date||'').localeCompare(a.date||''));
  }
  function detailButtons(p,root){
    const editor=node('div','prayer-inline-edit');editor.hidden=true;
    const titleInput=node('input','field');titleInput.maxLength=80;titleInput.value=prayerTitle(p);
    const editActions=node('div','prayer-detail-actions');
    editActions.append(action(local('취소','Cancel'),'mini-btn',()=>{editor.hidden=true}),
      action(saveLabel(),'mini-btn solid',()=>{
        const title=titleInput.value.trim();if(!title)return;
        if(write(()=>{p.title=title},local('저장했어요','Saved'))){selectedId=p.id;render();renderPrayerBox()}
      }));
    editor.append(titleInput,editActions);
    const actions=node('div','prayer-detail-actions');
    actions.append(action(local('제목 수정','Edit title'),'mini-btn',()=>{
      editor.hidden=false;titleInput.focus();
    }));
    actions.append(action(p.answered?local('다시 기도하기','Reopen'):local('기도 마무리','Close prayer'),'mini-btn',()=>{
      const wasClosed=Boolean(p.answered);
      if(write(()=>{if(wasClosed){p.legacyResponseDate??=p.answered;p.answered=null}else p.answered=nowLocal()},local('변경했어요','Updated'))){
        render();renderPrayerBox();
      }
    }));
    const del=node('div','prayer-inline-confirm');del.hidden=true;
    del.append(node('p','micro',local('이 기도제목을 삭제할까요? 연결된 할 일과 기도 기록은 유지돼요.',
      'Delete this request? Linked tasks and prayer sessions remain.')));
    const delBtns=node('div','prayer-detail-actions');
    delBtns.append(action(local('취소','Cancel'),'mini-btn',()=>{del.hidden=true}),
      action(local('삭제','Delete'),'mini-btn prayer-danger',()=>{
        const id=p.id;
        if(write(()=>{
          db.prayers=db.prayers.filter(item=>item.id!==id);
          // Keep task records, but prevent dangling prayer references.
          for(const t of db.tasks)if(t.linkedPrayerId===id)t.linkedPrayerId='';
        },local('삭제했어요','Deleted'))){
          selectedId='';render();renderPrayerBox();
        }
      }));
    del.append(delBtns);
    const more=node('details','prayer-detail-more');
    const deleteLink=action(local('삭제','Delete'),'mini-btn prayer-delete-link',()=>{
      more.open=false;del.hidden=false;delBtns.firstElementChild.focus();
    });
    more.append(node('summary','',local('더 보기','More')),deleteLink);
    actions.classList.add('prayer-detail-footer');
    actions.append(more);
    root.append(actions,editor,del);
  }
  function renderDetail(root,p){
    const title=node('h3','prayer-detail-title',prayerTitle(p));
    title.id='prayerDetailHeading';
    const summary=node('p','prayer-detail-meta');
    const status=node('span','prayer-detail-status',
      p.answered?local('마무리됨','Closed'):local('기도 중','Praying'));
    const count=p.count||0;
    summary.append(status,node('span','',local(count+'회 기도',count===1?'1 prayer':count+' prayers')));
    root.append(title,summary);
    // Preserve the existing shortcut from Capture-created prayer requests.
    if(p.sourceNote)root.append(action(local('원본 메모 보기 ↗','View source note ↗'),
      'prayer-add-response',()=>konaOpenSourceNote(p.sourceNote)));
    const ltasks=linkedTasks(p);
    if(ltasks.length){
      // Prayer and task generally share a title. Show navigation, not a duplicate list.
      const goToTask=task=>{
        const today=nowLocal(),completed=db.checks[task.id+'|single']?.date;
        let target=completed||(
          task.since>today?task.since:
          task.until&&task.until<today?task.until:today
        );
        if(!completed){
          const backwards=Boolean(task.until&&task.until<today);
          for(let i=0;i<8;i++){
            const candidate=dayAdd(target,backwards?-i:i);
            if(itemsDue(candidate).some(item=>item.id===task.id)){
              target=candidate;break;
            }
          }
        }
        closeSheet('focusLibraryModal');
        taskExpanded=true;
        changeDate(target);
        nav('today');
        if(isDailyRoutine(task)){
          document.querySelector('#page-today .widget-tabs [data-view="routine"]')?.click();
          requestAnimationFrame(()=>{
            const row=[...document.querySelectorAll('#page-today .plan-routines [data-routine-id]')].find(el=>el.dataset.routineId===task.id);
            row?.scrollIntoView({block:'center',behavior:'smooth'});
          });
          return;
        }
        document.querySelector('#page-today .widget-tabs [data-view="tasks"]')?.click();
        requestAnimationFrame(()=>{
          const row=[...document.querySelectorAll('#todayTaskList [data-task-id]')]
            .find(el=>el.dataset.taskId===task.id);
          row?.scrollIntoView({block:'center',behavior:'smooth'});
          if(!row)nav('schedule',{sub:'tasks'});
        });
      };
      ltasks.forEach((task,index)=>{
        const label=ltasks.length===1?local('할 일로 이동 →','Go to task →'):
          local('할 일 '+(index+1)+'로 이동 →','Go to task '+(index+1)+' →');
        root.append(action(label,'prayer-go-task',()=>goToTask(task)));
      });
    }
    const history=Object.entries(db.days).flatMap(([d,v])=>
      (v.sessions||[]).filter(s=>s.kind==='prayer'&&s.prayerId===p.id).map(s=>({
        date:d,time:s.start||'',text:s.note||'',type:'prayer'
      })));
    if(p.lastPrayed&&!history.some(item=>item.date===p.lastPrayed)){
      history.push({date:p.lastPrayed,type:'prayer'});
    }
    const records=[...history,...responseEntries(p).map(item=>({...item,type:'response'}))];
    const timeline=node('ol','prayer-detail-timeline');
    const toolbar=node('div','prayer-detail-toolbar');
    toolbar.append(node('h4','',local('기도와 응답 기록','Prayer & responses')));
    const controls=node('div','prayer-detail-controls');
    const view=node('select','prayer-detail-view');
    view.setAttribute('aria-label',local('기록 본문 보기 방식','Record text display'));
    view.add(new Option(local('3줄','3 lines'),'preview'));
    view.add(new Option(local('전체','Full'),'all'));
    view.value=detailView;
    const choice=node('span','prayer-detail-choice');
    choice.append(view);
    const field=node('label','prayer-detail-view-label',local('본문 표시','Text'));
    field.append(choice);
    if(records.some(record=>record.text))controls.append(field);
    const add=action(local('＋ 응답·감사','＋ Response'),'prayer-add-response',()=>{
      responseForm.hidden=!responseForm.hidden;
      add.setAttribute('aria-expanded',String(!responseForm.hidden));
      if(!responseForm.hidden)responseText.focus();
    });
    add.setAttribute('aria-expanded','false');
    add.setAttribute('aria-controls','prayerDetailResponseForm');
    controls.append(add);toolbar.append(controls);root.append(toolbar);
    const responseForm=node('form','prayer-response-form');responseForm.id='prayerDetailResponseForm';responseForm.hidden=true;
    const responseText=node('textarea','field');responseText.maxLength=3000;responseText.rows=3;
    responseText.placeholder=local('이 기도제목을 두고 기도한 뒤, 감사하거나 응답으로 느낀 일을 적어보세요.','What happened as you prayed for this request? Write down a response or something you’re grateful for.');
    responseText.setAttribute('aria-label',local('응답·감사 기록','Response or gratitude note'));
    responseText.required=true;
    const responseSubmit=node('button','mini-btn solid',saveLabel());responseSubmit.type='submit';
    responseForm.append(responseText,responseSubmit);
    responseForm.addEventListener('submit',e=>{
      e.preventDefault();const text=responseText.value.trim();if(!text)return;
      if(write(()=>{p.responseLogs??=[];p.responseLogs.push({
          id:uid(),date:nowLocal(),text
        })},local('기록했어요','Recorded'))){
        render();renderPrayerBox();
      }
    });
    root.append(responseForm);
    const entries=p.since?[{date:p.since,type:'start'},...records]:records;
    entries.sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||
      (a.type==='start'?-1:b.type==='start'?1:(a.time||'').localeCompare(b.time||'')));
    const labels={
      start:local('기도 시작','Prayer started'),
      prayer:local('기도','Prayer'),
      response:local('응답·감사','Response')
    };
    const previews=[];
    entries.forEach((item,index)=>{
      const entry=node('li','prayer-record-row is-'+item.type);
      const heading=node('div','prayer-record-date');
      const dayLabel=node(item.date?'time':'span','',item.date?when(item.date):local('날짜 없음','Undated'));
      if(item.date)dayLabel.dateTime=item.date;
      heading.append(dayLabel,node('span','prayer-record-kind',labels[item.type]));
      entry.append(heading);
      if(item.text){
        const body=node('p','prayer-record-text',item.text);
        body.id='prayerDetailRecord-'+index;
        const toggle=action('', 'prayer-record-expand',()=>{
          entry.classList.toggle('is-expanded');
          update();
        });
        toggle.setAttribute('aria-controls',body.id);
        toggle.hidden=true;
        heading.append(toggle);entry.append(body);
        const update=()=>{
          const preview=detailView==='preview';
          const expanded=entry.classList.contains('is-expanded');
          entry.classList.toggle('is-clamped',preview&&!expanded);
          // Keep the collapse control visible while this particular record is open.
          const overflow=preview&&(expanded||body.scrollHeight>body.clientHeight+1);
          toggle.hidden=!overflow;
          toggle.textContent=expanded?local('접기','Collapse'):local('더 읽기','Read more');
          toggle.setAttribute('aria-expanded',String(expanded));
        };
        previews.push({body,entry,update});
      }
      timeline.append(entry);
    });
    if(entries.length)root.append(timeline);
    if(!records.length)root.append(node('p','prayer-empty',
      local('이 제목으로 남긴 기도 기록이 아직 없어요.','No records for this prayer request yet.')));
    if(previews.length){
      const sync=()=>previews.forEach(({update})=>update());
      view.onchange=()=>{
        detailView=view.value;
        previews.forEach(({entry})=>entry.classList.remove('is-expanded'));
        sync();
      };
      detailObserver=new ResizeObserver(sync);
      previews.forEach(({body})=>detailObserver.observe(body));
      sync();
    }
    detailButtons(p,root);
  }
  // The existing task management view is reachable even when today's task list is collapsed.
  const originalRenderPins=renderPins;
  renderPins=function(){
    const result=originalRenderPins.apply(this,arguments);
    const controls=document.querySelector('#page-today #pinRow .tasks-overview');
    if(controls){
      // Keep both actions in the same place and style regardless of fold state.
      // The legacy row renders Add only when collapsed and duplicates it inside
      // the expanded task card; remove that visual inconsistency here.
      controls.querySelector('.task-add')?.remove();
      const fold=controls.querySelector('.task-fold');
      if(fold){
        fold.setAttribute('aria-expanded',String(taskExpanded));
        fold.setAttribute('aria-controls','todayTaskCard');
      }
      const actions=node('div','task-overview-actions');
      const add=action(local('＋ 할 일 추가','＋ Add task'),'task-overview-action task-overview-add',()=>{
        clearTaskForm();openSheet('taskFormModal');
      });
      add.setAttribute('aria-label',local('할 일 추가','Add task'));
      const manage=action(local('관리 ›','Manage ›'),'task-overview-action',()=>{
        nav('schedule',{sub:'tasks'});
      });
      manage.setAttribute('aria-label',local('할 일 관리 화면 열기','Open task management'));
      actions.append(add,manage);
      controls.append(actions);
    }
    return result;
  };
  renderPrayerBox=function(){
    const card=modal.querySelector('.prayer-card'),root=card.querySelector('.prayer-box');
    if(card.hidden)return;
    const act=activePrayers().length;
    $('prayerCount').textContent='('+act+')';
    const wasDetail=!detailBack.hidden,focusInLibrary=modal.contains(document.activeElement);
    detailObserver?.disconnect();
    detailObserver=undefined;
    libraryTitle.textContent=local('기도제목','Prayer requests')+' ('+db.prayers.length+')';
    root.replaceChildren();
    const p=db.prayers.find(x=>x.id===selectedId);
    modal.classList.toggle('is-prayer-detail',Boolean(p));
    libraryTitle.hidden=Boolean(p);
    detailBack.hidden=!p;
    detailBack.textContent=local('‹ 기도제목','‹ Prayer requests');
    librarySheet.setAttribute('aria-labelledby',p?'prayerDetailHeading':libraryTitle.id);
    const add=$('togglePrayerAdd');
    add.hidden=Boolean(p)||filter==='records';
    if(p){
      renderDetail(root,p);
      if(!wasDetail&&focusInLibrary)detailBack.focus({preventScroll:true});
    }else renderList(root);
    add.onclick=()=>{
      addOpen=!addOpen;renderPrayerBox();
    };
    add.setAttribute('aria-expanded',String(addOpen&&!p));
    const globalHistory=modal.querySelector('.focus-history');
    if(globalHistory)globalHistory.hidden=true; // Detail owns prayer history.
  };
  const oldOpenFocusLibrary=openFocusLibrary;
  openFocusLibrary=function({prayerId}={}){
    selectedId=prayerId??'';addOpen=false;filter='all';search='';detailView='preview';
    detailObserver?.disconnect();
    modal.classList.remove('is-prayer-detail');
    detailBack.hidden=true;
    libraryTitle.hidden=false;
    librarySheet.setAttribute('aria-labelledby',libraryTitle.id);
    const kind=prayerId?'prayer':sess.started?sess.kind:sessKind;
    oldOpenFocusLibrary(kind);
    const globalHistory=modal.querySelector('.focus-history');
    if(globalHistory)globalHistory.hidden=kind==='prayer';
    if(kind==='prayer')renderPrayerBox();
  };
  window.konaOpenPrayerRequest=prayerId=>openFocusLibrary({prayerId});
  // The legacy script renders Capture/Plan before this integration loads.
  // Populate the shortcut on the very first page load as well as later renders.
  if(document.querySelector('#page-today #pinRow .tasks-overview'))renderPins();
})();
