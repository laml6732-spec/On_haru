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
    const repeat=$('taskRepeat').value,days=repeat==='weekly'?weekdayValues('taskWeekdays'):[],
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
    obj.routine=$('taskForm').dataset.taskType==='routine';if(obj.routine){obj.repeat='daily';obj.routineName=$('taskRoutineName').value.trim().slice(0,12)}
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
  function allPrayerRecords(){
    const records=[],prayersById=new Map(db.prayers.map(p=>[p.id,p]));
    // Include current response/gratitude entries AND legacy answer text, without duplicating
    // records that are already represented by responseLogs.
    for(const prayer of db.prayers){
      responseEntries(prayer).forEach((entry,index)=>records.push({
        type:'response',date:entry.date||prayer.since||'',time:'',
        title:prayerTitle(prayer),text:String(entry.text||''),prayer,
        identity:'response:'+prayer.id+':'+(entry.id||index)
      }));
    }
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
    const list=storedResponses(p).filter(x=>x&&typeof x==='object').map(x=>({date:x.date||'',text:x.text||'',id:x.id}));
    // Legacy answer notes remain visible even after a prayer is reopened.
    if(p.answered||p.note){
      const originalDate=p.legacyResponseDate||p.answered||p.since||'';
      const isDuplicate=list.some(x=>x.date===originalDate&&x.text===(p.note||''));
      if(!isDuplicate)list.push({date:originalDate,text:p.note||'',legacy:true});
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
    const editTitle=()=>{del.hidden=true;editor.hidden=false;titleInput.focus()};
    const toggleStatus=()=>{
      const wasClosed=Boolean(p.answered);
      if(write(()=>{if(wasClosed){p.legacyResponseDate??=p.answered;p.answered=null}else p.answered=nowLocal()},local('변경했어요','Updated'))){
        render();renderPrayerBox();
      }
    };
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
    root.append(editor,del);
    return ()=>openChoices(local('기도제목 관리','Manage prayer request'),[
      {label:local('제목 수정','Edit title'),fn:editTitle},
      {label:p.answered?local('다시 기도하기','Reopen'):local('기도 마무리','Close prayer'),fn:toggleStatus},
      {label:local('삭제','Delete'),danger:true,fn:()=>{editor.hidden=true;del.hidden=false;del.querySelector('button')?.focus()}},
      {label:local('취소','Cancel'),fn:()=>{}}
    ]);
  }
  function renderDetail(root,p){
    const back=action('‹ '+local('기도제목','Prayer requests'),'prayer-back',()=>{
      selectedId='';renderPrayerBox();
    });
    const top=modal.querySelector('.sheet > .top'),close=top.querySelector('.close');
    const summaryBlock=node('div','prayer-detail-overview');
    const status=node('span','prayer-detail-status'+(p.answered?' is-closed':''),p.answered?local('마무리됨','Closed'):local('기도 중','Praying'));
    const title=node('h3','prayer-detail-title',prayerTitle(p));
    const meta=node('p','prayer-detail-meta',
      when(p.since)+local(' 시작',' started')+' · '+(p.count||0)+local('회 기도',' prayers'));
    const summary=node('div','prayer-detail-summary',p.lastPrayed?local('마지막 기도 ','Last prayed ')+when(p.lastPrayed):local('아직 기도 기록이 없어요.','No prayer sessions yet.'));
    const manage=detailButtons(p,summaryBlock);
    const menu=action('···','prayer-detail-menu',manage);
    menu.setAttribute('aria-label',local('기도제목 관리','Manage prayer request'));
    back.setAttribute('aria-label',local('기도제목 목록으로 돌아가기','Back to prayer requests'));
    top.prepend(back);top.insertBefore(menu,close);
    summaryBlock.prepend(status,title,meta,summary);root.append(summaryBlock);
    const links=node('div','prayer-detail-links');
    // Preserve the existing shortcut from Capture-created prayer requests.
    if(p.sourceNote)links.append(action(local('원본 메모 보기 ↗','View source note ↗'),
      'prayer-go-task',()=>konaOpenSourceNote(p.sourceNote)));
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
        requestAnimationFrame(()=>{
          const row=[...document.querySelectorAll('#todayTaskList [data-task-id]')]
            .find(el=>el.dataset.taskId===task.id);
          row?.scrollIntoView({block:'center',behavior:'smooth'});
          if(!row)nav('schedule',{sub:'tasks'});
        });
      };
      ltasks.forEach((task,index)=>{
        const label=(isDailyRoutine(task)?local('연결된 루틴','Linked routine'):local('연결된 할 일','Linked task'))+(ltasks.length>1?' '+(index+1):'')+' ↗';
        links.append(action(label,'prayer-go-task',()=>goToTask(task)));
      });
    }
    if(links.childElementCount)summaryBlock.append(links);
    const history=Object.entries(db.days).flatMap(([d,v])=>
      (v.sessions||[]).filter(s=>s.kind==='prayer'&&s.prayerId===p.id).map(s=>({
        date:d,text:s.note||'',id:s.id
      }))).sort((a,b)=>b.date.localeCompare(a.date));
    const historyHead=node('div','prayer-timeline-head');
    historyHead.append(node('h4','prayer-timeline-heading',local('기도와 응답','Prayer and response')));
    const add=action('＋ '+local('응답·감사','Response / gratitude'),'prayer-add-response',()=>{
      responseForm.hidden=!responseForm.hidden;
      if(!responseForm.hidden)responseText.focus();
    });
    add.setAttribute('aria-label',local('응답·감사 기록','Add response / gratitude'));
    historyHead.append(add);root.append(historyHead);
    const responseForm=node('form','prayer-response-form');responseForm.hidden=true;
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
    const entries=[...responseEntries(p).map(x=>({...x,type:'response'})),
      ...history.map(x=>({...x,type:'prayer'}))]
      .sort((a,b)=>(b.date||'').localeCompare(a.date||''));
    if(!entries.length)root.append(node('p','prayer-empty',local('아직 기록이 없어요.','No records yet.')));
    else{
      const timeline=node('ol','prayer-detail-timeline');
      entries.forEach(x=>{
        const entry=node('li','prayer-record-row'+(x.type==='response'?' is-response':''));
        const stamp=node('div','prayer-timeline-meta');
        stamp.append(node('span','prayer-record-date',when(x.date)),node('span','prayer-timeline-kind',x.type==='response'?local('응답·감사','Response / gratitude'):local('기도','Prayer')));
        entry.append(stamp);
        if(x.text)entry.append(node('p','prayer-record-text',x.text));
        timeline.append(entry);
      });
      root.append(timeline);
    }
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
      const add=action(local('＋ 추가','＋ Add'),'task-overview-action',()=>{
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
    const p=db.prayers.find(x=>x.id===selectedId);
    modal.classList.toggle('prayer-detail-mode',Boolean(p));
    modal.querySelectorAll('.sheet > .top > :is(.prayer-back,.prayer-detail-menu)').forEach(n=>n.remove());
    $('focusLibraryTitle').textContent=p?local('기도제목 상세','Prayer details'):local('기도제목','Prayer requests')+' ('+db.prayers.length+')';
    root.replaceChildren();
    const add=$('togglePrayerAdd');
    add.hidden=Boolean(p)||filter==='records';
    if(p)renderDetail(root,p);
    else renderList(root);
    add.onclick=()=>{
      addOpen=!addOpen;renderPrayerBox();
    };
    add.setAttribute('aria-expanded',String(addOpen&&!p));
    const globalHistory=modal.querySelector('.focus-history');
    if(globalHistory)globalHistory.hidden=true; // Detail owns prayer history.
  };
  const oldOpenFocusLibrary=openFocusLibrary;
  openFocusLibrary=function(){
    selectedId='';addOpen=false;filter='all';search='';
    modal.classList.remove('prayer-detail-mode');
    modal.querySelectorAll('.sheet > .top > :is(.prayer-back,.prayer-detail-menu)').forEach(n=>n.remove());
    oldOpenFocusLibrary.apply(this,arguments);
    const kind=sess.started?sess.kind:sessKind;
    const globalHistory=modal.querySelector('.focus-history');
    if(globalHistory)globalHistory.hidden=kind==='prayer';
    if(kind==='prayer')renderPrayerBox();
  };
  // The legacy script renders Capture/Plan before this integration loads.
  // Populate the shortcut on the very first page load as well as later renders.
  if(document.querySelector('#page-today #pinRow .tasks-overview'))renderPins();
})();
