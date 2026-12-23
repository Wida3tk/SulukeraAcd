/* صفحات البرنامج المهني للمتدرب بواجهة السينما: الرئيسية، الوحدة، المواعيد، الاختبارات، الدليل.
   Presentation only: reads what student.html already loaded. Saving a discussion, opening a file or a recording and
   starting an exam all go through the existing functions. Any error falls back to the previous page. */
(function(root){
  'use strict';
  const K=root.SulukeraCinema?.kit;if(!K)return;
  const {P,hook,host,esc,arg,url,icon,chevron,button,link,section,row,relative,iso,fmt,count}=K;
  const TERM_OF={track_1:1,track_2:4,track_3:5},LETTERS=['','الأول','الثاني','الثالث','الرابع','الخامس'];
  const nav=[['professional','الرئيسية','home'],['pro-dates','المواعيد','schedule'],['exams','الاختبارات','exams'],['professional-guide','الدليل','guide']];
  let open=null,shownFor=null,recordingsFor=null;
  const drafts=new Map(),opened=new Set();

  /* ---------- data (read only) ---------- */
  const at=value=>professionalDate(value)?.getTime()||0;
  const clock=time=>to12h(new Date(time).toLocaleTimeString('en-GB',{timeZone:'Asia/Riyadh',hour:'2-digit',minute:'2-digit'}));
  const day=time=>iso(new Date(time));
  const when=(time,dated=false)=>`${relative(day(time))}${dated?'':`، ${clock(time)}`}`;
  const meetingName=s=>esc(s.title||`اللقاء ${LETTERS[s.order]||s.order}`);
  /* A meeting stays joinable until it really ends, so arriving late never hides the link. */
  function meeting(session,item){
    const value=professionalSessionValue(session),dated=String(value).length<=10,start=at(value),end=start?(dated?professionalDate(value,true).getTime():start+(Number(session.durationMinutes)||120)*60000):0,now=Date.now();
    const live=!!start&&!dated&&now>=start-15*60000&&now<end;
    return {...session,item,start,end,dated,live,past:!!start&&now>=end,today:!!start&&day(start)===iso(),zoom:url(session.zoomUrl),recording:url(session.recordingUrl),pdf:url(session.pdfUrl)};
  }
  function read(){
    const context=getStudentProfessionalContext();if(!context)return null;
    const {program,enrollment,progress,discussions}=context,selected=professionalSelectedTracks(enrollment);
    const tracks=Object.entries(program.tracks||{}).filter(([key])=>selected[key]).sort(([,a],[,b])=>a.order-b.order).map(([key,track])=>{
      const guide=PROFESSIONAL_TRACK_GUIDE.find(g=>g.key===key);
      const units=Object.entries(track.units||{}).sort(([,a],[,b])=>a.order-b.order).map(([unitKey,unit])=>{
        const item={trackKey:key,track,unitKey,unit,id:`${key}_${unitKey}`,ready:unit.status==='published',term:TERM_OF[key]||1,art:P.findUnit(unit.title)};
        item.state=professionalUnitState(item,progress,discussions);
        item.meetings=item.ready?professionalUnitSessions(unit).map(s=>meeting(s,item)):[];
        item.attended=item.meetings.filter(s=>attendedMeeting(item,s)).length;
        item.review=dbData.professionalDiscussionReviews?.[currentUser.fbKey]?.[PROFESSIONAL_PROGRAM_ID]?.[item.id]||{};
        item.questions=SulukeraPro.questionKeys(unit);
        return item;
      });
      return {key,track,guide,units,title:track.title||[guide?.title,guide?.code].filter(Boolean).join(' ')||'المسار'};
    });
    const units=tracks.flatMap(t=>t.units).filter(u=>u.ready),meetings=units.flatMap(u=>u.meetings).filter(s=>s.start).sort((a,b)=>a.start-b.start);
    const steps=units.reduce((n,u)=>n+u.state.steps,0),done=units.reduce((n,u)=>n+u.state.done,0);
    return {context,program,tracks,units,meetings,next:meetings.filter(s=>!s.past),steps,done,complete:units.filter(u=>u.state.complete).length,exams:exams(context,units),results:results(context)};
  }
  function attendedMeeting(item,s){
    const live=item.state.record.sessions?.[s.key]||{};
    return Number(live.attendancePercent)>=80||live.attended===true||(typeof recordingStudentData==='undefined'?[]:recordingStudentData.assignments).some(a=>a.unit_id===item.id&&a.session_key===s.key&&Number(a.approved)===1);
  }
  const results=context=>SulukeraPro.approved(context.progress?.examResults).map(([,r])=>r).filter(r=>Number.isFinite(r.score));
  function exams(context,units){
    const final=context.program.finalExam||{},ownFinal=professionalFinalExamFor(context),approved=context.progress?.examResults||{};
    const list=secureExamList.filter(e=>String(e.subjectKey||'').startsWith('professional_')).map(e=>({title:e.subjectName,opens:Date.parse(e.opensAt)||0,closes:Date.parse(e.closesAt)||0,submitted:(e.attempts||[]).some(a=>a.status==='submitted')||approved[e.id]?.approved===true,final:e===ownFinal}));
    if(!ownFinal&&final.enabled&&(final.opensAt||final.date))list.push({title:final.title||'الاختبار النهائي',opens:at(final.opensAt||`${final.date}T${final.startTime||'18:00'}:00+03:00`),closes:at(final.closesAt||`${final.endDate||final.date}T${final.endTime||'22:00'}:00+03:00`),submitted:!context.program.cohortId&&approved[professionalCertificateExamId]?.approved===true,final:true});
    units.forEach(u=>{const raw=u.unit.exam?.opensAt||u.unit.exam?.date||u.unit.examDate||'',opens=at(raw);if(opens&&!list.some(e=>day(e.opens)===day(opens)))list.push({title:`اختبار ${u.unit.title}`,opens,closes:0,dated:String(raw).length<=10,submitted:u.state.examRequired&&u.state.examPassed,item:u});});
    const now=Date.now();
    return list.filter(e=>e.opens).map(e=>({...e,past:e.closes?now>e.closes:e.dated?day(e.opens)<iso():now>e.opens+86400000,openNow:!!e.closes&&now>=e.opens&&now<=e.closes})).sort((a,b)=>a.opens-b.opens);
  }
  const lecturer=u=>{const name=getLecturerName(u.unit.lecturerUserId);return name&&name!=='—'?esc(name):'';};
  const talkOpen=u=>u.state.discussionRequired&&u.questions.length>0&&!u.state.discussion;
  function status(u){
    if(!u.ready)return 'لم تُفتح بعد';
    if(u.state.complete)return 'مكتملة';
    const next=u.meetings.filter(s=>s.start&&!s.past).sort((a,b)=>a.start-b.start)[0];
    if(next?.live)return 'مباشر الآن';if(next?.today)return 'لقاء اليوم';
    if(next&&u.meetings.every(s=>!s.past))return `تبدأ ${fmt(day(next.start))}`;
    if(talkOpen(u)&&u.state.material)return 'بانتظار مشاركتك';
    return u.attended?`حضور ${u.attended} من ${u.meetings.length} لقاءات`:u.meetings.some(s=>s.start)?'متاحة الآن':'يُعلن الموعد قريبًا';
  }

  /* ---------- pieces ---------- */
  const thumb=u=>P.thumb(u?.art??-1,u?.term||1,'cin-thumb');
  const line=(art,term,title,text,side='',call='')=>`<${call?'button type="button"':'div'} class="cin-row"${call?` onclick="${esc(call)}"`:''}>${P.thumb(art,term,'cin-thumb')}<span class="cin-row-text"><strong>${title}</strong><small>${text}</small></span><span class="cin-row-side">${side||(call?chevron:'')}</span></${call?'button':'div'}>`;
  const openUnit=(u,talk)=>`SulukeraProgram.unit(${arg(u.id)}${talk?',true':''})`;
  const poster=u=>u.ready?`<button type="button" class="cin-poster is-${u.state.complete?'done':'now'}" onclick="${esc(openUnit(u))}" aria-label="${esc(u.unit.title)}، ${esc(status(u))}">${P.poster(u.art,u.term,u.unit.title)}<span>${esc(status(u))}</span></button>`
    :`<div class="cin-poster is-next" role="img" aria-label="${esc(u.unit.title)}، ${esc(status(u))}">${P.poster(u.art,u.term,u.unit.title)}<span>${esc(status(u))}</span></div>`;
  function hero(art,term,eyebrow,title,sub,actions,extra=''){const [ground,deep]=P.colors(art,term);return `<section class="cin-hero" style="--ground:${ground};--deep:${deep}"><div class="cin-hero-art">${P.scene(art,term)}</div><div class="cin-hero-text">${extra}${eyebrow?`<p>${eyebrow}</p>`:''}<h1>${title}</h1>${sub?`<span class="cin-meta">${sub}</span>`:''}<div class="cin-actions">${actions}</div></div></section>`;}
  const join=s=>s.zoom?link(s.live?'دخول اللقاء الآن':s.today?'دخول اللقاء':'رابط اللقاء',s.zoom,'is-main'):'';
  const watch=(s,cls='is-small')=>!s.recording?'':professionalExternalRecording(s.recording)?link('مشاهدة',s.recording,cls):button('مشاهدة',`openProfessionalRecording(${arg(s.item.id)},${arg(s.key)},${arg(encodeURIComponent(s.recording))},${Number(s.durationMinutes)||120})`,cls);
  const examWhen=e=>e.openNow?`مفتوح حتى ${when(e.closes)}`:!e.closes||day(e.opens)===day(e.closes)?`${when(e.opens,e.dated)}${e.closes?` إلى ${clock(e.closes)}`:''}`:`من ${when(e.opens)} حتى ${when(e.closes)}`;
  const examArt=e=>e.item?[e.item.art,e.item.term]:[P.findUnit(e.final?'الاختبار النهائي':e.title),1];
  const progress=d=>d.steps?`<div class="cin-pro-progress"><div><strong>${d.complete===d.units.length?'اكتملت وحداتك':`${d.done} من ${count(d.steps,'خطوة واحدة','خطوتين','خطوات','خطوة')}`}</strong><span>${d.complete} من ${count(d.units.length,'وحدة واحدة','وحدتين','وحدات','وحدة')} مكتملة</span></div><i class="cin-bar" role="progressbar" aria-label="تقدمك في البرنامج" aria-valuemin="0" aria-valuemax="${d.steps}" aria-valuenow="${d.done}"><b style="width:${Math.round(d.done/d.steps*100)}%"></b></i><small>خطوات كل وحدة: حضور اللقاءات، والمشاركة في النقاش، والاختبار إن وُجد.</small></div>`:'';

  /* ---------- home ---------- */
  function homeHero(d){
    const s=d.next[0],final=d.exams.find(e=>e.final&&!e.submitted&&e.openNow);
    if(s&&(s.today||!final))return hero(s.item.art,s.item.term,s.live?'مباشر الآن':when(s.start,s.dated),esc(s.item.unit.title),meetingName(s),join(s)+button('محتوى الوحدة',openUnit(s.item),s.zoom?'':'is-main'));
    if(final)return hero(P.findUnit('الاختبار النهائي'),1,'مفتوح الآن',esc(final.title),`مطلوب لإكمال البرنامج، ويبقى مفتوحًا حتى ${when(final.closes)}`,button('الانتقال إلى الاختبار',"SulukeraCinema.go('exams')",'is-main'));
    const left=d.units.find(u=>!u.state.complete)||null;
    if(left)return hero(left.art,left.term,talkOpen(left)?'بانتظار مشاركتك في النقاش':'تابع من حيث وصلت',esc(left.unit.title),esc(status(left)),button('فتح الوحدة',openUnit(left,talkOpen(left)),'is-main')+button('المواعيد',"SulukeraCinema.go('pro-dates')"));
    if(d.units.length)return hero(P.find('إدارة السلوك التنظيمي'),1,'أكملت وحداتك',esc(d.program.title||'البرنامج المهني'),'تبقى الملفات والتسجيلات متاحة لك للمراجعة.',button('المواعيد والتسجيلات',"SulukeraCinema.go('pro-dates')",'is-main'));
    return hero(P.find('إدارة السلوك التنظيمي'),1,d.program.startDate?`تبدأ دفعتك ${relative(String(d.program.startDate).slice(0,10))}`:'',esc(d.program.title||'البرنامج المهني'),'تظهر اللقاءات هنا بعد نشر جدول دفعتك.',button('دليل البرنامج',"SulukeraCinema.go('professional-guide')",'is-main'));
  }
  function notices(d){
    const out=[],notice=d.program.scheduleNotice,now=Date.now(),missed=d.exams.find(e=>e.final&&!e.submitted&&e.past),own=professionalFinalExamFor(d.context);
    if(notice?.message&&now<Date.parse(notice.expiresAt))out.push(`<div class="cin-row is-alert" role="status"><span class="cin-row-text"><strong>تحديث موعد اللقاء</strong><small>${esc(notice.message)}</small></span></div>`);
    if(missed&&own)out.push(row({title:'انتهت فترة الاختبار النهائي',text:'لا يظهر لك تسليم، وهو مطلوب لإكمال البرنامج. أرسل طلبًا للإدارة لتحديد موعد بديل.',call:'openProfessionalAdvisorRequest()',alert:true}));
    return out;
  }
  function todo(d){
    return [...notices(d),
      ...d.units.filter(u=>u.review.comment&&u.review.status!=='passed').map(u=>line(u.art,u.term,'تعليق جديد على مشاركتك',esc(u.unit.title),'',openUnit(u,true))),
      ...d.exams.filter(e=>!e.submitted&&!e.past).map(e=>line(...examArt(e),esc(e.title),examWhen(e),'',"SulukeraCinema.go('exams')")),
      ...d.units.filter(u=>talkOpen(u)&&(u.attended||u.meetings.some(m=>m.past))).map(u=>line(u.art,u.term,'شارك في النقاش',esc(u.unit.title),'',openUnit(u,true))),
    ].filter(Boolean).join('');
  }
  const resultRows=d=>d.results.map(r=>`<div class="cin-row"><span class="cin-row-text"><strong>${esc(r.title||'اختبار البرنامج')}</strong><small>${r.passed?'تم الاجتياز':'يمكن تحسينها بمحاولة أخرى خلال فترة الإتاحة'}</small></span><span class="cin-score">${esc(r.score)}<small> من 20</small></span></div>`).join('');
  function project(t){
    if(!t.guide?.project)return '';const p=t.track.project||{},due=at(p.dueAt);
    return line(P.findUnit('مشروع'),TERM_OF[t.key]||1,esc(p.title||'المشروع التطبيقي'),esc(p.description||'تظهر التفاصيل وموعد التسليم بعد اعتمادها من الإدارة.'),p.status==='published'?due?`التسليم ${fmt(day(due))}`:'متاح':'قريبًا');
  }
  function homePage(d){
    const tasks=todo(d),grades=resultRows(d),coming=d.next.slice(1,4).map(m=>line(m.item.art,m.item.term,meetingName(m),`${esc(m.item.unit.title)}، ${when(m.start,m.dated)}`,'',"SulukeraCinema.go('pro-dates')")).join(''),side=(tasks?section('المطلوب منك',tasks):'')+(coming?section('اللقاءات القادمة',coming):''),tracks=d.tracks.map(t=>section(esc(t.title),(t.units.length?`<div class="cin-grid">${t.units.map(poster).join('')}</div>`:'<p class="cin-empty">تظهر لقاءات المسار هنا بعد نشر جدول دفعتك.</p>')+project(t),t.units.length&&t.units.every(u=>u.ready&&u.state.complete)?'مكتمل':'')).join('');
    return homeHero(d)+`<div class="cin-rest cin-pro${side||grades?'':' is-single'}">${side?`<div class="cin-pro-side">${side}</div>`:''}<div class="cin-pro-main">${progress(d)}${tracks}</div>${grades?`<div class="cin-pro-side">${section('نتائجك',grades)}</div>`:''}</div>`;
  }

  /* ---------- unit ---------- */
  function meetingRow(s){
    const item=s.item,live=item.state.record.sessions?.[s.key]||{},share=Number(live.attendancePercent),here=attendedMeeting(item,s);
    const text=!s.start?'يُعلن الموعد قريبًا':s.live?'مباشر الآن':when(s.start,s.dated),state=here?'تم الحضور':s.past&&share>0?`حضور ${Math.round(share)}%، والمطلوب 80%`:'';
    const quick=s.past?watch(s):s.zoom?link(s.live?'دخول الآن':'دخول',s.zoom,`is-small${s.live||s.today?' is-main':''}`):watch(s),key=`${item.id}/${s.key}`;
    const files=[s.pdf?button('عرض الملف',`openProfessionalPdf(${arg(encodeURIComponent(s.pdf))},${arg(encodeURIComponent(s.title||'ملف اللقاء'))})`,'is-ink is-small')+`<a class="cin-btn is-line is-small" href="${esc(s.pdf)}" target="_blank" rel="noopener noreferrer" download>تحميل الملف</a>`:'',watch(s,'is-ink is-small').replace('>مشاهدة<','>مشاهدة التسجيل<'),!s.past&&s.zoom?link('دخول اللقاء',s.zoom,'is-ink is-small'):''].join('');
    const missing=[!s.pdf&&'الملف يضاف قريبًا.',s.past&&!s.recording&&'التسجيل قيد التجهيز.',!s.past&&!s.zoom&&'رابط اللقاء يضاف قبل الموعد.'].filter(Boolean).join(' ');
    return `<article class="cin-lesson"><details ${opened.has(key)?'open':''} ontoggle="SulukeraProgram.toggle(${esc(arg(key))},this.open)"><summary class="cin-lesson-head"><b>${Number(s.order)||''}</b><span class="cin-row-text"><strong>${meetingName(s)}</strong><small>${text}${state?`<br>${state}`:''}</small><em>الملف والتسجيل</em></span></summary><div class="cin-lesson-body" data-recording-unit="${esc(item.id)}" data-recording-session="${esc(s.key)}">${files?`<div class="cin-pro-files">${files}</div>`:''}${missing?`<p>${missing}</p>`:''}${typeof professionalSheetResources==='function'?professionalSheetResources(s):''}</div></details><div class="cin-lesson-quick">${quick}</div></article>`;
  }
  function discussion(u){
    if(!u.state.discussionRequired)return '';
    if(!u.questions.length)return section('النقاش','<p class="cin-empty">تظهر أسئلة النقاش هنا بعد نشرها.</p>');
    const review=u.review.comment?`<div class="inq-said is-reply"><b>تعليق المحاضر${u.review.status==='passed'?'':'، يحتاج إلى متابعة'}</b><p>${esc(u.review.comment)}</p></div>`:'';
    const body=u.questions.map((key,n)=>{
      const id=`professional_${u.id}_${key}`,said=u.state.answers[key]||'',question=`<p class="cin-pro-question">${u.questions.length>1?`<b>${n+1}</b>`:''}<span id="${id}_label">${professionalQuestionHtml(u.unit.discussionQuestions[key])}</span></p>`;
      if(u.state.discussion)return `${question}<div class="inq-said"><b>مشاركتك</b><p>${esc(said)}</p></div>`;
      const value=drafts.get(id)??said;
      return `${question}<textarea id="${id}" rows="5" aria-labelledby="${id}_label" placeholder="اكتب مشاركتك هنا" oninput="SulukeraProgram.draft(this)">${esc(value)}</textarea>`;
    }).join('');
    return section('النقاش',`<div class="cin-pro-talk inq-form" id="cinProTalk">${body}${u.state.discussion?review:`${review}<small>تُرسل المشاركة مرة واحدة، فراجعها قبل الإرسال.</small><button type="button" id="professional_${esc(u.id)}_save" class="cin-btn is-main" onclick="saveProfessionalDiscussion(${esc(arg(u.id))},this)">إرسال المشاركة</button>`}</div>`,u.state.discussion?'تم الإرسال':'');
  }
  function unitExam(u){
    if(!u.state.examRequired)return '';const e=u.unit.exam||{},opens=at(e.opensAt),href=url(e.url),ready=href&&(!opens||Date.now()>=opens);
    return section('اختبار الوحدة',`<div class="cin-row">${thumb(u)}<span class="cin-row-text"><strong>${u.state.examPassed?'تم الاجتياز':opens?when(opens):'يُعلن الموعد قريبًا'}</strong><small>${ready||u.state.examPassed?'':'يظهر زر البدء هنا عند فتح الاختبار'}</small></span>${!u.state.examPassed&&ready?link('بدء الاختبار',href,'is-main is-small'):''}</div>`);
  }
  function unitPage(u){
    const next=u.meetings.filter(s=>s.start&&!s.past).sort((a,b)=>a.start-b.start)[0],who=lecturer(u);
    const back=`<button type="button" class="cin-back" onclick="SulukeraProgram.home()" aria-label="رجوع إلى الرئيسية">${icon('<path d="M9 5l7 7-7 7"/>')}</button>`;
    const step=(done,label,text)=>`<li class="${done?'is-done':''}"><i>${done?icon('<path d="M5 12.500l4.500 4.500L19 7.500"/>'):''}</i><span><strong>${label}</strong><small>${text}</small></span></li>`;
    const steps=`<ol class="cin-pro-steps">${step(u.state.material,'اللقاءات',u.state.material?'اكتمل الحضور':`حضور ${u.attended} من ${u.meetings.length}`)}${u.state.discussionRequired?step(u.state.discussion,'النقاش',u.state.discussion?'أرسلت مشاركتك':u.questions.length?'بانتظار مشاركتك':'لم تُنشر الأسئلة بعد'):''}${u.state.examRequired?step(u.state.examPassed,'الاختبار',u.state.examPassed?'تم الاجتياز':'لم يكتمل بعد'):''}</ol>`;
    return hero(u.art,u.term,next?(next.live?'مباشر الآن':when(next.start,next.dated)):u.state.complete?'وحدة مكتملة':'',esc(u.unit.title),[esc(u.track.title||''),who].filter(Boolean).join('، '),next?join(next):'',back)+
      `<div class="cin-rest cin-cols cin-pro-unit"><div>${u.unit.description?`<p class="cin-pro-about">${esc(u.unit.description)}</p>`:''}${section('اللقاءات',u.meetings.map(meetingRow).join(''))}</div><div>${section('خطوات الوحدة',steps)}${discussion(u)}${unitExam(u)}</div></div>`;
  }

  /* ---------- drawing ---------- */
  function draw(){
    if(shownFor!==currentUser){shownFor=currentUser;open=null;drafts.clear();opened.clear();}
    const d=read();if(!d){host().innerHTML='<div class="cin-page"><p class="cin-empty">البرنامج المهني غير متاح لهذا الحساب.</p></div>';return;}
    // Live updates redraw this page: what is being written, and where, must survive them.
    const box=document.activeElement,typing=box?.tagName==='TEXTAREA'&&host().contains(box)?[box.id,box.selectionStart,box.selectionEnd]:null;
    const unit=open&&d.units.find(u=>u.id===open);if(!unit)open=null;
    host().innerHTML=unit?unitPage(unit):homePage(d);
    if(typing){const again=document.getElementById(typing[0]);if(again){again.focus({preventScroll:true});again.setSelectionRange(typing[1],typing[2]);}}
    if(typeof recordingDecorateStudent==='function'&&recordingsFor===currentUser)recordingDecorateStudent();
    loadRecordings();
  }
  // Approved recording compensation counts as attendance, so it is read once per sign-in and the page is redrawn.
  function loadRecordings(){
    if(recordingsFor===currentUser||typeof recordingLoadStudent!=='function')return;const user=currentUser;recordingsFor=user;
    Promise.resolve(recordingLoadStudent()).then(()=>{if(currentUser===user&&currentAppTab==='professional'&&document.body.classList.contains('cinema')&&(recordingStudentData.assignments.length||recordingStudentData.progress.length))renderStudentProfessionalProgram();}).catch(error=>console.warn('professional recordings',error.message));
  }
  function show(id,talk=false){
    open=id;const again=()=>{root.scrollTo(0,0);if(talk)document.getElementById('cinProTalk')?.closest('.cin-section')?.scrollIntoView({block:'start'});};
    if(currentAppTab==='professional')renderStudentProfessionalProgram();else SulukeraCinema.go('professional');again();
  }

  /* ---------- dates ---------- */
  function dates(){
    const d=read();if(!d){host().innerHTML='<div class="cin-page"><p class="cin-empty">البرنامج المهني غير متاح لهذا الحساب.</p></div>';return;}
    const s=d.next[0],who=s?lecturer(s.item):'';
    const ticket=s?`<section class="cin-ticket"><div class="cin-ticket-art">${P.scene(s.item.art,s.item.term)}</div><div class="cin-ticket-body"><h2>${esc(s.item.unit.title)}</h2><dl><div><dt>${meetingName(s)}</dt><dd>${relative(day(s.start))}</dd></div>${s.dated?'':`<div><dt>الساعة</dt><dd>${clock(s.start)}</dd></div>`}${who?`<div><dt>المحاضر</dt><dd>${who}</dd></div>`:''}</dl>${s.zoom?link(s.live?'دخول اللقاء الآن':s.today?'دخول اللقاء':'رابط اللقاء',s.zoom,'is-ink'):'<p class="cin-ticket-note">يضاف رابط اللقاء قبل الموعد</p>'}</div></section>`:`<p class="cin-empty">${d.meetings.length?'انتهت لقاءات وحداتك. التسجيلات متاحة للمراجعة.':'تظهر المواعيد هنا بعد نشر جدول دفعتك.'}</p>`;
    const ahead=[...d.next.slice(1).map(m=>({t:m.start,html:line(m.item.art,m.item.term,`${meetingName(m)}، ${esc(m.item.unit.title)}`,when(m.start,m.dated),'',openUnit(m.item))})),...d.exams.filter(e=>!e.past&&!e.submitted).map(e=>({t:e.opens,html:line(...examArt(e),esc(e.title),examWhen(e),'',"SulukeraCinema.go('exams')")}))].sort((a,b)=>a.t-b.t).map(x=>x.html).join('');
    const past=d.meetings.filter(m=>m.past).reverse().map(m=>`<div class="cin-row">${thumb(m.item)}<span class="cin-row-text"><strong>${meetingName(m)}، ${esc(m.item.unit.title)}</strong><small>${fmt(day(m.start))}${attendedMeeting(m.item,m)?'، تم الحضور':''}</small></span>${watch(m)||'<span class="cin-row-side">التسجيل قيد التجهيز</span>'}</div>`).join('');
    host().innerHTML=`<div class="cin-page"><h1 class="cin-title">المواعيد</h1><div class="cin-two"><div>${ticket}</div><div>${ahead?section('القادم',ahead):''}${past?section('لقاءات سابقة',past):''}</div></div><p class="cin-foot">جميع المواعيد بتوقيت السعودية</p></div>`;
  }

  /* ---------- exams: the entry area keeps its id, so starting, attempts and the survey stay exactly as they were ---------- */
  function examsPage(before){
    if(!K.isProfessional())return before();
    const user=currentUser,part=()=>{
      const d=read();if(!d)return '';const ahead=d.exams.filter(e=>!e.past&&!e.submitted),first=ahead[0],rest=ahead.slice(1).map(e=>line(...examArt(e),esc(e.title),examWhen(e))).join(''),grades=resultRows(d),waiting=d.exams.filter(e=>e.submitted&&!d.results.some(r=>r.title===e.title)).map(e=>line(...examArt(e),esc(e.title),'تم التسليم، وتظهر النتيجة بعد اعتمادها')).join('');
      const ticket=first?`<section class="cin-ticket"><div class="cin-ticket-art">${P.scene(...examArt(first))}</div><div class="cin-ticket-body"><h2>${esc(first.title)}</h2><dl><div><dt>يفتح</dt><dd>${when(first.opens,first.dated)}</dd></div>${first.closes?`<div><dt>يغلق</dt><dd>${when(first.closes)}</dd></div>`:''}</dl><p class="cin-ticket-note">${first.openNow?'مفتوح الآن':first.final?'مطلوب لإكمال البرنامج':'يظهر زر البدء عند فتح الاختبار'}</p></div></section>`:'<p class="cin-empty">لا توجد اختبارات قادمة. عند تحديد موعد يظهر هنا.</p>';
      const gone=d.exams.filter(e=>e.past&&!e.submitted&&!d.results.some(r=>r.title===e.title)).map(e=>line(...examArt(e),esc(e.title),`أُغلق ${relative(day(e.closes||e.opens))}`)).join('');
      return ticket+(rest?section('بعده',rest):'')+(gone?section('اختبارات سابقة',gone):'')+(grades||waiting?section('نتائجك',grades+waiting):'');
    };
    const exception=getActiveExamException(user.fbKey),blocked=exception?.active&&(!exception.secureOpensAt||!exception.secureClosesAt);
    host().innerHTML=`<div class="cin-page"><h1 class="cin-title">الاختبارات</h1><div class="cin-two cin-exams"><div id="cinExamDates">${part()}</div><section class="cin-section"><header><h2>الدخول إلى الاختبار</h2></header><div id="secureExamArea">${blocked?'<div class="empty">الاختبار مؤجل وفق الاستثناء المعتمد.</div>':'<div class="empty">جاري التحقق من الاختبارات المتاحة...</div>'}</div></section></div><p class="cin-foot">جميع المواعيد بتوقيت السعودية</p></div>`;
    if(blocked){secureExamList=[];return;}
    Promise.resolve(loadSecureStudentExams()).then(()=>{const el=document.getElementById('cinExamDates');if(el&&currentUser===user)el.innerHTML=part();}).catch(error=>console.warn('professional exams',error.message));
  }

  /* ---------- guide ---------- */
  function guide(before){
    const d=read();if(!d)return before();
    const mine=new Set(d.tracks.map(t=>t.key)),art=t=>P.findUnit(t.units.at(-1));
    const tracks=PROFESSIONAL_TRACK_GUIDE.map(t=>`<article class="cin-pro-track"><div>${P.scene(art(t),TERM_OF[t.key])}</div><h3>${esc(t.title)} <bdi>${esc(t.code)}</bdi></h3><p>${esc(t.audience)}</p><ol>${t.units.map(u=>`<li>${esc(u)}</li>`).join('')}</ol><small>${mine.has(t.key)?'مسجل في حسابك':t.key==='track_1'?'المسار الأساسي':'يتطلب إتمام مسار الممارس'}${t.project?'، ويتضمن مشروعًا تطبيقيًا':''}</small></article>`).join('');
    const step=(title,text)=>`<div class="cin-pro-rule"><strong>${title}</strong><p>${text}</p></div>`;
    host().innerHTML=`<div class="cin-page"><h1 class="cin-title">دليل البرنامج</h1><p class="cin-sub">شهادة إدارة السلوك التنظيمي ثلاثة مسارات متدرجة، تبدأ بمسار الممارس.</p>${section('المسارات',`<div class="cin-pro-tracks">${tracks}</div>`)}${section('كيف تكتمل الوحدة',`<div class="cin-pro-rules">${step('اللقاءات','خمسة لقاءات مباشرة في كل وحدة. يُحتسب اللقاء عند حضور 80% من وقته، وتجد ملفه وتسجيله في صفحة الوحدة.')}${step('النقاش','في بعض الوحدات سؤالان تربط بهما المفاهيم ببيئة عملك، ثم يصلك تعليق المحاضر.')}${step('الاختبار','يظهر موعد كل اختبار في صفحة الاختبارات. والاختبار النهائي مطلوب لإكمال البرنامج، ولا تغني عنه اختبارات الوحدات.')}</div>`)}${section('تحتاج مساعدة؟',`<p class="cin-sub">أرسل طلبًا إلى إدارة البرنامج، وتابع الرد من صفحة طلباتي.</p><div class="cin-actions">${button('إرسال طلب','openProfessionalAdvisorRequest()','is-main')}</div>`)}</div>`;
  }

  hook('renderStudentProfessionalProgram',draw);
  hook('renderStudentProfessionalGuide',guide);
  hook('renderStudentExamsTab',examsPage);
  // The dates list already names what is coming, so an empty entry area only says when the button appears.
  hook('renderSecureExamCards',before=>{const area=document.getElementById('secureExamArea');if(!K.isProfessional()||secureExamList.length||!area?.closest('.cin-exams'))return before();area.innerHTML='<div class="empty">لا يوجد اختبار مفتوح الآن. يظهر زر البدء هنا في موعد الاختبار.</div>';});
  root.SulukeraProgram={nav,pages:{'pro-dates':dates},unit:show,home(){open=null;renderStudentProfessionalProgram();root.scrollTo(0,0);},toggle(key,on){if(on)opened.add(key);else opened.delete(key);},draft(input){drafts.set(input.id,input.value);}};
})(window);
