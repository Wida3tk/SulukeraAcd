/* واجهة المتدرب (السينما): عرض فقط. Presentation layer for academic trainees.
   Reads what student.html already loaded, plus GET /coursework. Never writes to the database.
   Lecturers keep the previous interface; the professional programme pages live in professional-cinema.js. Any error falls back to it. */
(function(root){
  'use strict';
  const P=root.SulukeraPosters,TERMS=['','الأول','الثاني','الثالث','الرابع','الخامس','السادس'],DAYS=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
  const has=id=>items.some(i=>i.id===id),joined=()=>has('ethraa');
  // Five places hold every page: [place, label, icon, [[page, its label inside the place]]]. The project and Ethraa join only for those who reached them.
  function places(){
    const known=professional?[['home','الرئيسية','home',[['professional','']]],['dates','المواعيد','schedule',[['pro-dates','']]],['exams','الاختبارات','exams',[['exams','']]],['help','المرشد','requests',[['requests','طلباتي'],['professional-guide','دليل البرنامج']]]]:[
      ['home','الرئيسية','home',[['home','']]],
      ...(has('graduation-project')&&!joined()?[['project','المشروع','graduation-project',[['graduation-project','']]]]:[]),
      ...(joined()?[['ethraa','إثراء','ethraa',[['ethraa','']]]]:[]),
      ['study','دراستي','courses',[['courses','المقررات'],['schedule','الجدول'],['exams','الاختبارات'],['professional','البرنامج المهني'],...(joined()?[['graduation-project','مشروع التخرج']]:[])]],
      ['results','درجاتي','grades',[['grades','الدرجات'],['transcript','كشف الدرجات'],['achievement','إنجازي']]],
      ['help','المرشد','requests',[['requests','طلباتي'],['inquiries','استفساراتي'],['policies','السياسات']]]];
    const own=id=>id==='achievement'||id==='pro-dates'||id==='inquiries'&&root.SulukeraInquiries,list=known.map(([id,label,name,pages])=>[id,label,name,pages.filter(([page])=>own(page)||has(page))]).filter(p=>p[3].length);
    // A page nobody placed yet stays reachable from the account.
    const rest=items.filter(i=>i.id!=='account'&&!list.some(p=>p[3].some(([page])=>page===i.id))).map(i=>[i.id,esc(text(i.label))]);
    return [...list,['me','حسابي','account',[['more',professional?'بطاقتي':'حسابي'],...(professional&&has('account')?[['account','بياناتي']]:[]),...rest]]];
  }
  const esc=v=>escapeHtml(v),host=()=>document.getElementById('mainContent');
  let active=false,professional=false,items=[],tab='home',cw=null,cwAt=0,cwUser=null,openCourse=null,openWeek=0,openGrade=null,pending=null,tower=null,month='',pickedDay='';

  /* ---------- time (Riyadh) ---------- */
  const iso=(date=new Date())=>date.toLocaleDateString('en-CA',{timeZone:'Asia/Riyadh'});
  const clean=v=>String(v||'').replace(/\//g,'-').slice(0,10);
  const addDays=(day,k)=>new Date(Date.parse(day+'T00:00:00Z')+k*86400000).toISOString().slice(0,10);
  const fmt=(day,o={day:'numeric',month:'long'})=>/^\d{4}-\d{2}-\d{2}$/.test(day)?new Intl.DateTimeFormat('ar-SA-u-nu-latn-ca-gregory',{...o,timeZone:'UTC'}).format(new Date(day+'T00:00:00Z')):'';
  const relative=day=>{const today=iso();return day===today?'اليوم':day===addDays(today,1)?'غدًا':`${DAYS[new Date(day+'T00:00:00Z').getUTCDay()]} ${fmt(day)}`;};
  const minutes=t=>{const [h,m]=String(t||'00:00').split(':').map(Number);return h*60+(m||0);};
  const nowMinutes=()=>minutes(new Date().toLocaleTimeString('en-GB',{timeZone:'Asia/Riyadh',hour:'2-digit',minute:'2-digit'}));
  const stamp=v=>{const date=new Date(v);if(Number.isNaN(date.getTime()))return '';const time=date.toLocaleTimeString('en-GB',{timeZone:'Asia/Riyadh',hour:'2-digit',minute:'2-digit'});return `${relative(iso(date))}، ${to12h(time)}`;};
  const url=v=>{try{const u=new URL(v);return ['https:','http:'].includes(u.protocol)?u.href:'';}catch{return '';}};
  const count=(k,one,two,few,many)=>k===1?one:k===2?two:`${k} ${k>10&&many?many:few}`;

  /* ---------- data (read only) ---------- */
  // Grades are merged with coursework exactly as the grades page does, without changing the shared copy.
  function withCoursework(run){if(!cw||typeof cwData==='undefined')return run();const before=cwData;cwData=cw;try{return run();}finally{cwData=before;}}
  function keep(data){cw=data;cwAt=Date.now();cwUser=currentUser;now();}
  async function loadCoursework(){
    if(cw&&cwUser===currentUser&&Date.now()-cwAt<120000)return cw;
    const user=currentUser,data=await cwApi('');if(currentUser===user)keep(data);return data;
  }
  const doneHomework=l=>l.result?.score!=null||l.recordedGrades?.hw!=null;
  function courses(){return withCoursework(()=>{
    const student=currentUser.data,today=iso(),currentNo=Number(getCurrentSemesterForBatch(student.batch)?.semesterNo)||0,list=getStudentSubjects(currentUser.fbKey),extra=(cw?.subjects||[]).filter(s=>!list.some(x=>x.key===s.key));
    return [...list,...extra].map(subject=>{
      const live=cw?.subjects?.find(s=>s.key===subject.key),grade=getGrade_data(currentUser.fbKey,subject.key),base=subject.cohortManaged&&typeof SulukeraCohortPlan!=='undefined'?SulukeraCohortPlan.stage(subject):{completed:'done',planned:'next',active:'now'}[getStudentSubjectStage(student,subject)];
      const term=SulukeraAcademicPolicy.subjectSemester(subject),lessons=(cw?.lessons||[]).filter(l=>l.subject_key===subject.key),art=P.find(subject.name,subject.courseKey);
      // A lecturer on a course does not make it current: its own term dates decide.
      const dates=getStudentCourseRecord(subject),start=dates.start||clean(subject.startDate),end=clean(subject.endDate)||dates.end,running=live?.courseworkPeriod==='current';
      const stage=base!=='now'?base:start>today&&!hasRecordedCourseGrade(grade)?'next':live?.courseworkPeriod==='previous'||!running&&(end?end<today:!start&&term&&term<currentNo)?'waiting':'now';
      return {key:subject.key,subject,name:subject.name||'مقرر',term,art,lessons,live,grade,display:getGradeDisplay(grade),recorded:hasRecordedCourseGrade(grade),total:grade?calcTotal(grade):null,
        stage,start,end,
        open:lessons.filter(l=>cwStudentLessonOpen(l)&&!doneHomework(l))};
    });
  });}
  function terms(list){
    const map=new Map();list.forEach(x=>{if(!map.has(x.term))map.set(x.term,[]);map.get(x.term).push(x);});
    const rank=t=>t.items.some(x=>x.stage==='now')?0:t.items.some(x=>x.stage==='waiting')?1:t.items.every(x=>x.stage==='done')?2:3;
    return [...map].map(([no,group])=>({no,items:group.sort((a,b)=>String(a.subject.courseKey||'').localeCompare(String(b.subject.courseKey||'')))})).map(t=>({...t,rank:rank(t)})).sort((a,b)=>a.rank-b.rank||(a.rank===2?b.no-a.no:a.no-b.no));
  }
  const termName=no=>no?`الفصل ${TERMS[no]||no}`:'مقررات أخرى';
  function termNote(t){
    if(t.rank===0)return 'الآن';if(t.rank===1)return 'بانتظار الدرجات';if(t.rank===2)return 'مكتمل';
    const start=t.items.map(x=>x.start).filter(Boolean).sort()[0];return start&&start>iso()?`يفتح ${fmt(start)}`:'لم يُفتح بعد';
  }
  const byNumber=list=>terms(list).sort((a,b)=>(a.no||99)-(b.no||99));
  // The term to show first: the running one, else the next to open, else the latest one.
  function currentTerm(list){const all=byNumber(list);return all.find(t=>t.items.some(x=>x.stage==='now'))||all.find(t=>t.items.some(x=>x.stage==='next'&&x.start))||all.filter(t=>t.rank<3).at(-1)||all[0];}
  // The terms of this trainee's own batch as the administration set them: four weeks of study, an exam week, then a break.
  function termDates(){
    const map=new Map();Object.values(dbData.semesters||{}).filter(s=>s.startDate&&(s.batches||[]).some(b=>sameBatchName(b,currentUser.data.batch))).forEach(s=>{
      const start=clean(s.startDate),no=Number(s.semesterNo)||Number((/الفصل\s*(\d)/.exec(s.name||'')||[])[1])||0,old=map.get(start);
      if(!old||no&&!old.no)map.set(start,{start,no,exam:clean(s.examWeekStart)||addDays(start,28)});});
    const all=[...map.values()].sort((a,b)=>a.start.localeCompare(b.start));
    return all.map((t,i)=>({...t,studyEnd:addDays(t.exam,-1),examEnd:addDays(t.exam,6),back:all[i+1]?.start||''}));
  }
  // The next real occurrence of each weekly lecture, respecting the term's start and end dates.
  function lectures(list){
    const today=iso(),now=nowMinutes();
    return getStudentScheduleSlots(currentUser.data).map(slot=>{
      const course=list.find(x=>x.key===slot.subjectKey)||list.find(x=>x.name===slot.subject),start=clean(slot.termStartDate||course?.start),end=clean(slot.termEndDate||course?.end),from=start>today?start:today,s=minutes(slot.timeStart||'18:00'),e=minutes(slot.timeEnd||'20:00');
      let day='';for(let k=0;k<8&&!day;k++){const at=addDays(from,k);if(DAYS[new Date(at+'T00:00:00Z').getUTCDay()]===slot.day&&(at!==today||now<e))day=at;}
      if(!day||end&&day>end)return null;
      return {slot,course,day,start:s,name:slot.subject||course?.name||'محاضرة',today:day===today,live:day===today&&now>=s&&now<e,link:url(slot.room)};
    }).filter(Boolean).sort((a,b)=>a.day.localeCompare(b.day)||a.start-b.start);
  }
  function exams(){const today=iso(),now=nowMinutes();return getStudentExamSchedules().filter(x=>{const day=clean(x.date);return day>today||day===today&&minutes(x.endTime||'23:59')>now;});}
  function status(x,nextLecture){
    if(x.stage==='done')return x.display.total!==null?`${x.display.total} من 100`:'بانتظار اكتمال الدرجات';
    if(x.stage==='waiting')return x.open.length?'واجب مفتوح':'بانتظار الدرجات';
    if(x.stage==='next')return x.start&&x.start>iso()?`يفتح ${fmt(x.start)}`:'لم يُفتح بعد';
    if(nextLecture?.live)return 'مباشر الآن';if(nextLecture?.today)return 'محاضرة اليوم';
    return x.open.length?count(x.open.length,'واجب مفتوح','واجبان مفتوحان','واجبات مفتوحة','واجبًا مفتوحًا'):'مفتوح الآن';
  }

  /* ---------- small pieces ---------- */
  const icon=p=>`<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const ICONS={ethraa:'<path d="M12 3l2.700 5.800 6.300.7-4.700 4.300 1.300 6.200-5.600-3.200L6.400 20l1.300-6.200L3 9.500l6.300-.7z"/>',inquiries:'<path d="M21 12a8 8 0 0 1-11.700 7.100L4 20l1-4.600A8 8 0 1 1 21 12M9.500 10a2.500 2.500 0 1 1 3.500 2.300c-.7.300-1 .7-1 1.200M12 16h.01"/>',home:'<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',courses:'<path d="M12 6C10 4.700 7 4.500 4 5v13c3-.5 6-.3 8 1 2-1.300 5-1.500 8-1V5c-3-.5-6-.3-8 1zM12 6v13"/>',grades:'<path d="M6 20v-7M12 20V5M18 20v-10"/>',schedule:'<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/>',achievement:'<path d="M7 21V4h10v17M4 21h16M10 8h.01M14 8h.01M10 12h.01M14 12h.01M10 16h.01M14 16h.01"/>',exams:'<path d="M6 3h9l4 4v14H6zM9 12l2 2 4-4M9 18h6"/>',transcript:'<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>',requests:'<path d="M4 5h16v11H9l-5 4z"/>',policies:'<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/>',account:'<path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-4 4-6 8-6s7 2 8 6"/>','graduation-project':'<path d="M2 9l10-5 10 5-10 5zM6 11v5c3 3 9 3 12 0v-5M22 9v6"/>',guide:'<path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.500 8.500l-2 5-5 2 2-5z"/>',professional:'<path d="M4 5h16v11H4zM9 20h6M10 8.500l4 2-4 2z"/>',password:'<path d="M5 11h14v10H5zM8 11V8a4 4 0 0 1 8 0v3"/>',logout:'<path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h9"/>',more:'<path d="M5 7h14M5 12h14M5 17h14"/>'};
  const chevron=icon('<path d="M15 5l-7 7 7 7"/>');
  const button=(text,call,cls='')=>`<button type="button" class="cin-btn ${cls}" onclick="${esc(call)}">${text}</button>`;
  const link=(text,href,cls='')=>`<a class="cin-btn ${cls}" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${text}</a>`;
  const arg=v=>`'${String(v??'').replace(/[\\']/g,'\\$&')}'`;
  // The whole drawing, never cropped; its own ground fills the sides.
  const scene=(art,term)=>P.scene(art,term).replace('xMidYMid slice','xMidYMax meet');
  const thumb=x=>P.thumb(x?x.art:-1,x?.term,'cin-thumb');
  const section=(title,body,note='',cls='')=>`<section class="cin-section ${cls}"><header><h2>${title}</h2>${note?`<span>${note}</span>`:''}</header>${body}</section>`;
  const row=({course,title,text,side,call,alert})=>`<button type="button" class="cin-row${alert?' is-alert':''}" onclick="${esc(call)}">${course===undefined?'':thumb(course)}<span class="cin-row-text"><strong>${title}</strong><small>${text}</small></span><span class="cin-row-side">${side||chevron}</span></button>`;
  const poster=(x,next)=>`<button type="button" class="cin-course is-${x.stage}" style="--ground:${P.colors(x.art,x.term)[0]}" onclick="${esc(`SulukeraCinema.course(${arg(x.key)})`)}" aria-label="${esc(x.name)}، ${esc(status(x,next))}">${scene(x.art,x.term)}<strong>${esc(x.name)}</strong><small>${esc(status(x,next))}</small></button>`;
  const joinButton=x=>x.link?link(x.today?'دخول المحاضرة':'رابط المحاضرة',x.link,'is-main'):'';
  function hero(x,eyebrow,title,actions,facts='',extra=''){return `<section class="cin-hero" style="--ground:${P.colors(x?x.art:-1,x?.term)[0]};--deep:${P.colors(x?x.art:-1,x?.term)[1]}"><div class="cin-hero-art">${scene(x?x.art:-1,x?.term)}</div><div class="cin-hero-text">${extra}${eyebrow?`<p>${eyebrow}</p>`:''}<h1>${title}</h1>${facts}<div class="cin-actions">${actions}</div></div></section>`;}

  // The average covers completed courses only; null when there are none.
  const mean=done=>done.length?Math.round(done.reduce((a,x)=>a+x.total,0)/done.length*10)/10:null;

  /* ---------- home ---------- */
  const licence=student=>getStudentPlanType(student)||'';
  const facts=pairs=>`<dl class="cin-facts">${pairs.filter(([,v])=>v).map(([k,v])=>`<div><dt>${k}</dt><dd><bdi>${esc(v)}</bdi></dd></div>`).join('')}</dl>`;
  function homeTop(list,next){
    const student=currentUser.data,term=currentTerm(list),project=isGraduationProjectStageStudent(student),graduate=joined()||project&&typeof graduationNoticeData!=='undefined'&&graduationCompleted(graduationNoticeData);
    const stage=graduate?'مبارك التخرج':project?'مشروع التخرج':term?termName(term.no):'';
    const main=joined()?button('دخول إثراء',"SulukeraCinema.go('ethraa')"):graduate?button('كشف الدرجات',"SulukeraCinema.go('transcript')"):project?button('فتح مشروع التخرج',"SulukeraCinema.go('graduation-project')"):'';
    const tile=(art,title,text,page)=>`<button type="button" class="cin-tile" onclick="SulukeraCinema.go('${page}')">${P.thumb(art,1,'cin-thumb')}<span><strong>${title}</strong><small>${text}</small></span></button>`;
    const first=next[0],exam=exams()[0],dates=project?undefined:termDates().find(t=>t.start>iso()||t.examEnd>=iso()),average=mean(list.filter(x=>isGradeComplete(x.grade)));
    return `<div class="cin-top"><section class="cin-id"><p>أهلًا بك</p><h1>${esc([student.firstName,student.lastName].filter(Boolean).join(' ')||getStudentDisplayName(student))}</h1>${facts([['الدفعة',student.batch],['الرخصة',licence(student)],['الرقم الطلابي',student.id],['المرحلة',stage]])}${main}</section><div class="cin-tiles">
      ${tile(13,'جدول الفصل',first?`${first.live?'محاضرتك الآن':'محاضرتك القادمة'} ${relative(first.day)}، ${to12h(first.slot.timeStart||'18:00').replace(' ','\u00a0')}`:dates?.start>iso()?`تبدأ الدراسة ${fmt(dates.start)}`:'المحاضرات والتقويم','schedule')}
      ${tile(2,'مقرراتي',`${list.filter(x=>x.stage==='done').length} من ${list.length} مكتملة`,'courses')}
      ${tile(5,'درجاتي',average===null?'الدرجات وكشف الدرجات':`المتوسط ${average} من 100`,'grades')}
      ${tile(17,'الاختبارات',exam?`القادم ${relative(clean(exam.date))}`:dates&&dates.exam>iso()?`تبدأ ${fmt(dates.exam)}`:'لا اختبارات قادمة','exams')}</div></div>`;
  }
  // The week of the nearest lecture or exam, Sunday to Thursday, and the weekend only when something is on it.
  function homeWeek(list,next){
    const today=iso(),events=dayEvents(list),of=day=>(events.get(day)||[]).filter(e=>e.kind==='lecture'||e.kind==='exam'),near=[...events.keys()].filter(day=>day>=today&&of(day).length).sort()[0];
    if(!near)return '';
    const sunday=day=>addDays(day,-new Date(day+'T00:00:00Z').getUTCDay()),start=sunday(near),days=[0,1,2,3,4,5,6].map(k=>addDays(start,k)).filter((day,k)=>k<5||of(day).length);
    const item=(day,e)=>{const s=e.slot,soon=s&&next.find(n=>n.day===day&&n.slot.subjectKey===s.subjectKey&&n.slot.timeStart===s.timeStart),course=s&&list.find(x=>x.key===s.subjectKey);
      return `<div class="cin-day-item${s?'':' is-exam'}"><button type="button" onclick="${esc(!s?"SulukeraCinema.go('exams')":course?`SulukeraCinema.course(${arg(course.key)})`:"SulukeraCinema.go('schedule')")}"><strong>${esc(e.title)}</strong><small>${soon?.live?'مباشر الآن':s?to12h(s.timeStart||'18:00'):e.note}</small>${s?.lecturer?`<small>${esc(s.lecturer)}</small>`:''}</button>${soon?.link?link(soon.today?'دخول المحاضرة':'رابط المحاضرة',soon.link,'is-small'):''}</div>`;};
    const title=termDates().some(t=>sunday(t.start)===start)?'أسبوعك الأول':start>today?'أسبوعك القادم':'أسبوعك';
    return section(title,`<div class="cin-days" style="--n:${days.length}">${days.map(day=>`<div class="cin-day${day===today?' is-today':''}${of(day).length?'':' is-free'}"><p><strong>${DAYS[new Date(day+'T00:00:00Z').getUTCDay()]}</strong> ${fmt(day)}</p>${of(day).map(e=>item(day,e)).join('')||'<small>لا محاضرات</small>'}</div>`).join('')}</div>`);
  }
  function watching(list){
    return list.filter(x=>x.live?.courseworkPeriod==='current').flatMap(x=>x.lessons.filter(l=>l.status==='published'&&url(l.recording_url)).map(l=>({x,l,percent:Math.max(0,Math.min(100,Number(l.recordingProgress?.percent)||0))}))).filter(({l,percent})=>{const a=cwRecordedAttendance(l.attendance),full=a&&(a.score??cwAttendancePoints(a.percent,l.attendanceMax,l))>=l.attendanceMax;return percent<80&&(percent>0||!full);}).sort((a,b)=>b.percent-a.percent||a.l.week-b.l.week).slice(0,8);
  }
  function homeRest(list,next){
    const requests=getStudentRequests().filter(r=>!r.status||r.status==='pending').length,failing=list.find(x=>x.stage!=='next'&&isFailingGrade(x.grade)),upcoming=exams().slice(0,4),watch=watching(list);
    const homework=list.flatMap(x=>x.open.map(l=>({x,l}))).sort((a,b)=>Date.parse(a.l.closes_at)-Date.parse(b.l.closes_at));
    const alerts=[
      ...(root.SulukeraInquiries?.alerts()||[]).map(q=>row({course:list.find(y=>y.key===q.subjectKey),title:'تم الرد على استفسارك',text:esc(q.subjectName),call:`SulukeraCinema.course(${arg(q.subjectKey)},0,true)`})),
      failing&&row({course:failing,title:'مقرر يحتاج متابعة',text:`${esc(failing.name)}: ${failing.total} من 100`,call:"SulukeraCinema.go('grades')",alert:true}),
      ...upcoming.map(x=>{const course=list.find(y=>y.key===x.subjectKey);return row({course,title:`اختبار ${esc(x.subjectName||course?.name||'المقرر')}`,text:`${relative(clean(x.date))}، ${to12h(x.startTime)} إلى ${to12h(x.endTime)}`,call:"SulukeraCinema.go('exams')"});}),
      ...homework.slice(0,5).map(({x,l})=>row({course:x,title:`واجب المحاضرة ${l.week}`,text:`${esc(x.name)}، التسليم ${stamp(l.closes_at)}`,call:`SulukeraCinema.course(${arg(x.key)},${Number(l.week)})`})),
    ].filter(Boolean).join('');
    const strip=watch.length?section('متابعة المشاهدة',`<div class="cin-strip">${watch.map(({x,l,percent})=>`<button type="button" class="cin-watch" onclick="${esc(`SulukeraCinema.watch(${arg(l.id)})`)}">${P.thumb(x.art,x.term)}<i><b style="width:${percent}%"></b></i><span><strong>${esc(x.name)}</strong><small>المحاضرة ${l.week}${percent?`، ${percent}%`:''}</small></span></button>`).join('')}</div>`):'';
    return `<div class="cin-rest">${homeWeek(list,next)}${section('المطلوب منك',alerts?`<div class="cin-box">${alerts}</div>`:'<p class="cin-box cin-free">لا يوجد شيء مطلوب منك الآن.</p>')}${strip}
      ${requests?section('طلباتك',row({title:count(requests,'طلب واحد قيد المراجعة','طلبان قيد المراجعة','طلبات قيد المراجعة','طلبًا قيد المراجعة'),text:'تتابعها الإدارة الأكاديمية',call:"SulukeraCinema.go('requests')"})):''}</div>`;
  }
  function home(){
    const draw=()=>{const list=courses(),next=lectures(list);return [homeTop(list,next),homeRest(list,next)];};
    host().innerHTML=draw().join('');
    const user=currentUser;let shown=host().querySelector('.cin-rest');
    const refresh=()=>{ // refresh in place so notices added by other scripts stay
      if(currentUser!==user||!active||currentAppTab!=='home'||!shown.isConnected)return;
      const [top,rest]=draw();host().querySelector('.cin-top').outerHTML=top;shown.outerHTML=rest;shown=host().querySelector('.cin-rest');
    };
    loadCoursework().then(refresh).catch(error=>console.warn('cinema home coursework',error.message));
    root.SulukeraInquiries?.load().then(items=>{if(items.some(q=>q.unread)){refresh();now();}}).catch(error=>console.warn('cinema home inquiries',error.message));
  }

  /* ---------- courses and course page ---------- */
  const fold=(t,body,open,note='')=>`<details class="cin-term${t.rank===0?' is-now':''}"${open?' open':''}><summary><strong>${termName(t.no)}</strong><small>${note||count(t.items.length,'مقرر واحد','مقرران','مقررات','مقررًا')}</small><span class="cin-chip">${termNote(t)}</span>${chevron}</summary><div>${body}</div></details>`;
  function coursesPage(){
    keep(cwData);
    const list=courses(),next=lectures(list),selected=openCourse&&list.find(x=>x.key===openCourse);
    if(selected)return coursePage(selected,next);
    const here=currentTerm(list);
    return `<div class="cin-page"><h1 class="cin-title">مقرراتي</h1><p class="cin-sub">اضغط على الفصل لتظهر مقرراته.</p>${byNumber(list).map(t=>fold(t,`<div class="cin-courses">${t.items.map(x=>poster(x,next.find(n=>n.course===x))).join('')}</div>`,t.no===here?.no)).join('')||'<p class="cin-empty">لا توجد مقررات مرتبطة بحسابك حاليًا.</p>'}</div>`;
  }
  function lessonAction(l){
    if(!l||l.status!=='published')return '';
    const zoom=url(l.zoom_url),rec=url(l.recording_url);
    if(cwStudentLessonOpen(l)&&!doneHomework(l))return button('حل الواجب',`cwSolve(${arg(l.id)})`,'is-main is-small');
    if(rec)return button('مشاهدة',`SulukeraCinema.watch(${arg(l.id)})`,'is-small');
    return zoom?link('دخول',zoom,'is-main is-small'):'';
  }
  function lessonRow(l,week){
    const ready=l&&l.status==='published';
    if(!ready)return `<article class="cin-lesson is-off"><div class="cin-lesson-head"><b>${week}</b><span class="cin-row-text"><strong>المحاضرة ${week}</strong><small>تظهر عند إتاحتها</small></span></div></article>`;
    const score=l.result?.score??l.recordedGrades?.hw,upcoming=Date.now()<Date.parse(l.opens_at),text=score!=null?`الواجب ${esc(score)} من ${esc(l.homeworkMax)}`:upcoming?`يفتح الواجب ${stamp(l.opens_at)}`:cwStudentLessonOpen(l)?`التسليم حتى ${stamp(l.closes_at)}`:'انتهى موعد تسليم الواجب';
    return `<article class="cin-lesson"><details ${openWeek===week?'open':''} ontoggle="SulukeraCinema.week(${week},this.open)"><summary class="cin-lesson-head"><b>${week}</b><span class="cin-row-text"><strong>المحاضرة ${week}</strong><small>${text}</small><em>الحضور والواجب والمناقشة</em></span></summary><div class="cin-lesson-body">${cwStudentLessonCard(l,week)}</div></details><div class="cin-lesson-quick">${lessonAction(l)}</div></article>`;
  }
  /* What is recorded so far, by week and by part. A missing grade is null, never zero, and counts neither for nor against the trainee.
     Lessons carry their own weights; older courses have none, so they use the general setting unless a recorded grade is above it (then 3, 6 and 6). */
  function gradeModel(x){
    const g=x.grade,keys=['attend','hw','disc'],num=v=>Math.round(v*100)/100,sum=a=>num(a.reduce((t,v)=>t+v,0)),val=(w,k)=>isCourseworkFieldEntered(g,w,k)?Number(g[w]?.[k]??g[w+'_'+k]):null;
    const names=['w1','w2','w3','w4'],wide=names.some(w=>val(w,'hw')>settings.hw||val(w,'disc')>settings.disc),general=wide?[3,6,6]:keys.map(k=>Number(settings[k]));
    const weeks=names.map((w,i)=>{const l=x.lessons.find(y=>Number(y.week)===i+1)||x.lessons[0],own=[l?.attendanceMax,l?.homeworkMax,l?.discussionMax];
      return {no:i+1,cells:keys.map((k,n)=>{const got=val(w,k);return {got,max:Math.max(Number(own[n]??general[n]),got??0)};}),
        notes:[g?.[w+'_attendNote']&&!g[w+'_attendProvisional']?`الحضور: ${g[w+'_attendNote']}`:'',g?.[w+'_hwNote']&&val(w,'hw')===0?`الواجب: ${g[w+'_hwNote']}`:''].filter(Boolean)};});
    const add=(name,cells)=>{const known=cells.filter(y=>y.got!==null);return {name,got:sum(known.map(y=>y.got)),of:sum(known.map(y=>y.max)),max:sum(cells.map(y=>y.max))};};
    const exam={got:isExamEntered(g)?Number(g.exam??g.exam_score):null,max:Number(settings.exam)},parts=[...['الحضور','الواجبات','المناقشات'].map((n,i)=>add(n,weeks.map(w=>w.cells[i]))),add('الاختبار النهائي',[exam])];
    return {weeks,parts,add,of:sum(parts.map(p=>p.of)),got:sum(parts.map(p=>p.got))};
  }
  const gradeStrip=m=>`<div class="cin-tally" role="img" aria-label="${m.of?`${m.got} من ${m.of} مرصودة، والمجموع الكامل ${sumMax(m)}`:'لم تُرصد أي درجة بعد'}">${m.parts.map(p=>[['',p.got],['is-lost',p.of-p.got],['is-wait',p.max-p.of]].map(([k,n])=>n>0?`<i class="${k}" style="flex-grow:${n}"></i>`:'').join('')).join('')}</div>`;
  const sumMax=m=>m.parts.reduce((t,p)=>t+p.max,0);
  function gradeDetail(x){
    const m=gradeModel(x),none='<i>لم يُرصد</i>',secure=x.grade?.secureExamScore20,weekName=['','الأول','الثاني','الثالث','الرابع'];
    return `${gradeStrip(m)}<p class="cin-legend"><span>حصلت عليها</span>${m.got<m.of?'<span class="is-lost">نقصت</span>':''}${m.of<sumMax(m)?'<span class="is-wait">لم تُرصد بعد</span>':''}</p>
      <dl class="cin-parts">${m.parts.map((p,i)=>`<div><dt>${p.name}</dt><dd>${p.of?`<b>${p.got}</b> من ${p.of}`:'لم يُرصد'}</dd>${i===3&&secure!=null&&p.of?`<dd class="cin-parts-note">في الاختبار ${esc(secure)} من 20</dd>`:''}</div>`).join('')}</dl>
      <table class="cin-marks" aria-label="درجات الأسابيع"><thead><tr><th scope="col">الأسبوع</th><th scope="col">الحضور</th><th scope="col">الواجب</th><th scope="col">المناقشة</th><th scope="col">المجموع</th></tr></thead><tbody>${m.weeks.map(w=>{const t=m.add('',w.cells),note=w.notes.length;return `<tr${note?' class="has-note"':''}><th scope="row">${weekName[w.no]}</th>${w.cells.map(y=>`<td${y.got!==null&&y.got<y.max?' class="is-low"':''}>${y.got===null?none:`${y.got}<small> من ${y.max}</small>`}</td>`).join('')}<td>${t.of?`${t.got}<small> من ${t.of}</small>`:''}</td></tr>${note?`<tr class="cin-marks-note"><td colspan="5">${w.notes.map(esc).join('<br>')}</td></tr>`:''}`;}).join('')}</tbody></table>`;
  }
  const gradeState=x=>isGradeComplete(x.grade)?esc(x.display.status):x.recorded?'لم يكتمل الرصد':'لم تبدأ الدرجات بعد';
  const gradeLow=x=>isGradeComplete(x.grade)&&x.total<settings.gradeFail?' class="is-low"':'';
  function gradePage(x){
    const m=gradeModel(x);
    return `<div class="cin-page"><button type="button" class="cin-crumb" onclick="SulukeraCinema.grade('')">${icon('<path d="M9 5l7 7-7 7"/>')}كل الدرجات</button><header class="cin-mark-head">${thumb(x)}<div><h1 class="cin-title">${esc(x.name)}</h1><p class="cin-sub">${termName(x.term)}، <span${gradeLow(x)}>${gradeState(x)}</span></p></div><p class="cin-mark-total">${x.recorded?`<strong>${isGradeComplete(x.grade)?x.total:m.got}</strong><span>من ${m.of}${m.of<sumMax(m)?' مرصودة':''}</span>`:'<strong>—</strong>'}</p></header>${gradeDetail(x)}${button('فتح المقرر',`SulukeraCinema.course(${arg(x.key)})`)}</div>`;
  }
  function coursePage(x,next){
    const lecturer=x.stage==='next'?'':getLecturerName(x.subject.lecturerUserId),solved=x.lessons.filter(doneHomework).length,lecture=next.find(n=>n.course===x),exam=exams().find(e=>e.subjectKey===x.key),foreign=x.subject.batch&&!x.subject._withinPlan&&!sameBatchName(x.subject.batch,currentUser.data.batch);
    const meta=[termName(x.term),lecturer&&lecturer!=='—'?esc(lecturer):'',x.lessons.length?`${solved} من 4 واجبات`:'',foreign?'تسجيل من دفعة أخرى':''].filter(Boolean).join('، ');
    const back=`<button type="button" class="cin-back" onclick="SulukeraCinema.list()" aria-label="رجوع إلى مقرراتي">${icon('<path d="M9 5l7 7-7 7"/>')}</button>`;
    return hero(x,lecture?(lecture.live?'مباشر الآن':`${relative(lecture.day)}، ${to12h(lecture.slot.timeStart||'18:00')}`):x.stage==='next'?esc(status(x)):'',esc(x.name),`<span class="cin-meta">${meta}</span>${lecture?joinButton(lecture):''}${x.stage!=='next'&&root.SulukeraInquiries?root.SulukeraInquiries.button(x.key):''}`,'',back)+`<div class="cin-rest cin-cols"><div>${x.live?section('المحاضرات',[1,2,3,4].map(w=>lessonRow(x.lessons.find(l=>l.week===w),w)).join('')):`<p class="cin-empty">${x.stage==='next'?'يفتح هذا المقرر تلقائيًا في موعده، وتظهر محاضراته وواجباته هنا.':'لا توجد محاضرات منشورة لهذا المقرر حاليًا.'}</p>`}</div><div>
      ${exam?section('الاختبار النهائي',row({course:x,title:relative(clean(exam.date)),text:`${to12h(exam.startTime)} إلى ${to12h(exam.endTime)}`,call:"SulukeraCinema.go('exams')"})):''}${x.recorded?section('درجاتك في المقرر',gradeDetail(x)):''}${root.SulukeraInquiries?root.SulukeraInquiries.section(x.key):''}</div></div>`;
  }

  /* ---------- grades ---------- */
  function gradesPage(){
    const list=courses().filter(x=>x.stage!=='next'),chosen=openGrade&&list.find(x=>x.key===openGrade);if(chosen)return gradePage(chosen);
    const done=list.filter(x=>isGradeComplete(x.grade)),average=mean(done);
    const card=x=>{const m=gradeModel(x),complete=isGradeComplete(x.grade);return `<button type="button" class="cin-grade" onclick="${esc(`SulukeraCinema.grade(${arg(x.key)})`)}"><span class="cin-grade-top">${thumb(x)}<strong>${esc(x.name)}</strong></span><span class="cin-score">${x.recorded?`${complete?x.total:m.got}<small>من ${m.of}</small>`:'—'}</span>${gradeStrip(m)}<small${gradeLow(x)}>${gradeState(x)}</small></button>`;};
    const all=courses(),passed=done.filter(x=>x.total>=settings.gradeFail).length,low=done.length-passed,box=(value,label,of='')=>`<div class="cin-stat"><dt>${label}</dt><dd><b>${value}</b>${of}</dd></div>`;
    const groups=byNumber(list),shown=groups.filter(t=>t.items.some(x=>x.recorded)).at(-1);
    return `<div class="cin-page"><header class="cin-page-head"><h1 class="cin-title">درجاتي</h1>${button('كشف الدرجات',"SulukeraCinema.go('transcript')",'is-main')}</header><dl class="cin-stats">${box(average??'—','المتوسط',average===null?'':' من 100')}${box(done.length,'مقررات مكتملة',` من ${all.length}`)}${box(passed,'مقررات مجتازة')}${box(low,'تحتاج متابعة')}</dl>${average===null?'<p class="cin-note">تظهر الدرجات هنا أولًا بأول بعد رصدها.</p>':''}${groups.map(t=>fold(t,`<div class="cin-cards">${t.items.map(card).join('')}</div>`,t===shown)).join('')||'<p class="cin-empty">تظهر درجاتك هنا مع بداية أول مقرر.</p>'}</div>`;
  }
  async function grades(){
    const user=currentUser;host().innerHTML='<div class="cin-page"><p class="cin-empty">جاري تحميل الدرجات…</p></div>';
    try{const data=await cwApi('');if(currentUser===user){cwData=data;keep(data);}}catch(error){console.error('coursework grades unavailable',error);}
    if(currentUser!==user||!active||currentAppTab!=='grades')return;
    host().innerHTML=gradesPage();
  }

  /* ---------- transcript: one printable sheet. The average covers completed courses only, the same rule as the grades page and the admin file. ---------- */
  function transcript(){
    const st=currentUser.data,user=currentUser;
    const draw=()=>{
      const all=courses(),list=all.filter(x=>x.stage!=='next'),done=list.filter(x=>isGradeComplete(x.grade)),passed=done.filter(x=>x.total>=settings.gradeFail).length,average=mean(done)??'—';
      const fact=(name,value)=>value?`<div><dt>${name}</dt><dd><bdi>${esc(value)}</bdi></dd></div>`:'';
      // A failed total can still fall inside a letter band, so the letter is printed only beside a pass.
      const line=x=>{const complete=isGradeComplete(x.grade),lecturer=getLecturerName(x.subject.lecturerUserId),info=getStudentCourseRecord(x.subject),date=day=>fmt(day,{day:'numeric',month:'long',year:'numeric'});return `<tr><th scope="row"><div><span>${esc(x.name)}${lecturer&&lecturer!=='—'?`<small>${esc(lecturer)}</small>`:''}</span><span lang="en" dir="ltr">${esc(info.english)}</span></div></th><td>${info.start?`<span>من ${date(info.start)}</span> <span>إلى ${date(info.end)}</span>`:'—'}</td><td>${info.hours}</td><td>${complete?x.total:'—'}</td><td>${complete&&x.total>=settings.gradeFail?esc(x.display.letter):'—'}</td><td${gradeLow(x)}>${gradeState(x)}</td></tr>`;};
      return `<div class="cin-page cin-doc"><header class="cin-doc-head"><h1 class="cin-title">كشف الدرجات</h1><div class="cin-doc-tools">${button('طباعة أو حفظ PDF','print()','is-main')}${button('تصدير ملف','exportStudentTranscriptCsv()')}</div><img src="assets/sulukera-logo.png" alt="سلوكيرا"></header>
        <dl class="cin-doc-facts">${fact('الاسم',getStudentDisplayName(st))}${fact('الرقم',st.id)}${fact('الدفعة',st.batch)}${fact('المسار',st.track||st.planType)}${fact('تاريخ الكشف',fmt(iso(),{day:'numeric',month:'long',year:'numeric'}))}</dl>
        <dl class="cin-doc-sum"><div><dt>المتوسط</dt><dd><b>${average}</b> من 100</dd></div><div><dt>مقررات مكتملة</dt><dd><b>${done.length}</b> من ${all.length}</dd></div><div><dt>مقررات مجتازة</dt><dd><b>${passed}</b></dd></div></dl>
        ${terms(list).sort((a,b)=>a.no-b.no).map(t=>`<table class="cin-marks cin-doc-term"><caption>${termName(t.no)}</caption><thead><tr><th scope="col">المقرر</th><th scope="col">الفترة</th><th scope="col">الساعات</th><th scope="col">المجموع</th><th scope="col">التقدير</th><th scope="col">الحالة</th></tr></thead><tbody>${t.items.map(line).join('')}</tbody></table>`).join('')||'<p class="cin-empty">تظهر مقرراتك هنا مع بداية أول مقرر.</p>'}
        <p class="cin-foot">المجموع من 100. يُحسب المتوسط من المقررات المكتملة فقط. درجة النجاح ${esc(settings.gradeFail)}.</p></div>`;
    };
    host().innerHTML=draw();
    loadCoursework().then(()=>{if(currentUser===user&&active&&currentAppTab==='transcript'&&host().querySelector('.cin-doc'))host().innerHTML=draw();}).catch(error=>console.warn('cinema transcript coursework',error.message));
  }

  /* ---------- schedule ---------- */
  function dayEvents(list){
    const map=new Map(),add=(day,kind,title,note='',slot)=>{if(!map.has(day))map.set(day,[]);map.get(day).push({kind,title,note,slot});};
    for(const s of getStudentScheduleSlots(currentUser.data)){const course=list.find(x=>x.key===s.subjectKey),from=clean(s.termStartDate||course?.start),to=clean(s.termEndDate||course?.end);if(!from||!to)continue;for(let d=from,k=0;d<=to&&k<200;d=addDays(d,1),k++)if(DAYS[new Date(d+'T00:00:00Z').getUTCDay()]===s.day)add(d,'lecture',s.subject||'محاضرة',`محاضرة، ${to12h(s.timeStart||'18:00')}`,s);}
    for(const e of getStudentExamSchedules())add(clean(e.date),'exam',`اختبار ${e.subjectName||'المقرر'}`,`${to12h(e.startTime)} إلى ${to12h(e.endTime)}`);
    for(const x of list)for(const l of x.open)add(iso(new Date(l.closes_at)),'task',`واجب المحاضرة ${l.week}`,`${x.name}، آخر موعد للتسليم`);
    for(const t of termDates())add(t.start,'term',`بداية ${termName(t.no)}`);
    return map;
  }
  function calendar(list=courses()){
    const today=iso(),plan=termDates(),soon=plan.find(t=>t.start>today&&t.start<=addDays(today,14)&&!plan.some(p=>p.start<=today&&p.examEnd>=today));
    if(!month)month=(soon?.start||today).slice(0,7);
    const events=dayEvents(list),first=month+'-01',lead=new Date(first+'T00:00:00Z').getUTCDay(),size=new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).getUTCDate();
    const band=day=>{const t=plan.find(p=>day>=p.start&&day<=p.examEnd);return t?day>=t.exam?'is-exam':'is-study':'';};
    const cells=Array.from({length:size},(_,i)=>{const day=addDays(first,i),all=events.get(day)||[],kinds=[...new Set(all.map(e=>e.kind))];
      return `<button type="button" class="${band(day)}${day===today?' is-today':''}" aria-pressed="${day===pickedDay}" aria-label="${fmt(day)}${band(day)==='is-exam'?'، أسبوع الاختبارات':''}${all.length?'، '+esc(all.map(e=>e.title).join('، ')):''}" onclick="SulukeraCinema.day('${day}')">${i+1}<span>${kinds.map(k=>`<i class="is-${k}"></i>`).join('')}</span></button>`;}).join('');
    const picked=pickedDay.startsWith(month)?pickedDay:'',info=picked?(events.get(picked)||[]).map(e=>`<li class="is-${e.kind}"><strong>${esc(e.title)}</strong>${e.note?`<small>${esc(e.note)}</small>`:''}</li>`).join('')||`<li>${band(picked)==='is-exam'?'أسبوع الاختبارات':band(picked)==='is-study'||!plan.some(p=>p.start<picked)?'لا توجد مواعيد في هذا اليوم':'إجازة'}</li>`:'';
    const move=(step,label,path)=>`<button type="button" class="cin-month-go" aria-label="${label}" onclick="SulukeraCinema.month(${step})">${icon(path)}</button>`;
    return `<section class="cin-month"><header>${move(-1,'الشهر السابق','<path d="M9 5l7 7-7 7"/>')}<h2>${fmt(first,{month:'long',year:'numeric'})}</h2>${move(1,'الشهر التالي','<path d="M15 5l-7 7 7 7"/>')}</header>
      <div class="cin-month-days" aria-hidden="true">${DAYS.map(d=>`<span>${d}</span>`).join('')}</div><div class="cin-month-grid" style="--lead:${lead+1}">${cells}</div>
      <p class="cin-month-key"><span class="is-study">دراسة</span><span class="is-exam">أسبوع الاختبارات</span><span class="is-dot is-lecture">محاضرة</span><span class="is-dot is-examday">اختبار</span><span class="is-dot is-task">تسليم</span></p>
      <div class="cin-month-info" aria-live="polite">${picked?`<h3>${relative(picked)}</h3><ul>${info}</ul>`:'<p>اضغط على أي يوم لتظهر مواعيده.</p>'}</div></section>`;
  }
  function drawMonth(){const box=document.getElementById('cinMonth');if(box)box.innerHTML=calendar();}
  function termPlan(){
    const today=iso(),t=termDates().find(p=>p.examEnd>=today);if(!t)return '';
    const span=(a,b)=>`${fmt(a)} إلى ${fmt(b)}`,item=(label,value,on)=>`<div class="cin-stat${on?' is-now':''}"><dt>${label}</dt><dd><b>${value}</b></dd></div>`;
    return section(`تقويم ${termName(t.no)}`,`<dl class="cin-stats is-dates">${item('الدراسة',span(t.start,t.studyEnd),today>=t.start&&today<t.exam)}${item('الاختبارات',span(t.exam,t.examEnd),today>=t.exam)}${item('الإجازة',t.back?`من ${fmt(addDays(t.examEnd,1))} إلى ${fmt(addDays(t.back,-1))}`:`تبدأ ${fmt(addDays(t.examEnd,1))}`)}</dl>`);
  }
  function schedule(){
    const el=document.getElementById('scheduleContent');
    const draw=()=>{
      const list=courses(),next=lectures(list),first=next[0],x=first?.course,lecturer=first?.slot.lecturer||'';
      const ticket=first?`<section class="cin-ticket"><div class="cin-ticket-art">${scene(x?x.art:-1,x?.term)}</div><div class="cin-ticket-body"><h2>${esc(first.name)}</h2><dl><div><dt>الموعد</dt><dd>${relative(first.day)}</dd></div><div><dt>الساعة</dt><dd>${to12h(first.slot.timeStart||'18:00')}</dd></div>${lecturer?`<div><dt>المحاضر</dt><dd>${esc(lecturer)}</dd></div>`:''}</dl>${first.link?link(first.live?'دخول المحاضرة الآن':first.today?'دخول المحاضرة':'رابط المحاضرة',first.link,'is-ink'):x?button('محاضرات المقرر',`SulukeraCinema.course(${arg(x.key)})`,'is-ink'):''}</div></section>`:'';
      const joinSlot=s=>{const url=next.find(n=>n!==first&&n.slot.day===s.day&&n.name===s.subject)?.link;return url?link('رابط المحاضرة',url,'is-small'):'';};
      const slots=getStudentScheduleSlots(currentUser.data),term=currentTerm(list),weekly=slots.length?`<div class="cin-week">${slots.map(s=>`<div><b>${esc(s.day)}</b><span class="cin-row-text"><strong>${esc(s.subject||'محاضرة')}</strong><small>${to12h(s.timeStart||'18:00')} إلى ${to12h(s.timeEnd||'20:00')}${s.lecturer?`، ${esc(s.lecturer)}`:''}</small></span>${joinSlot(s)}</div>`).join('')}</div>`:`<div class="cin-box">${(term?.items||[]).map(c=>`<div class="cin-row">${thumb(c)}<span class="cin-row-text"><strong>${esc(c.name)}</strong><small>${esc(status(c))}</small></span></div>`).join('')}<p class="cin-note">تظهر أيام المحاضرات وأوقاتها هنا فور اعتماد الجدول.</p></div>`;
      const dates=[...list.flatMap(c=>c.open.map(l=>({day:iso(new Date(l.closes_at)),at:1439,course:c,title:`واجب المحاضرة ${l.week}`,text:`${esc(c.name)}، آخر موعد للتسليم`,call:`SulukeraCinema.course(${arg(c.key)},${Number(l.week)})`}))),
        ...exams().map(e=>({day:clean(e.date),at:minutes(e.startTime),course:list.find(c=>c.key===e.subjectKey),title:`اختبار ${esc(e.subjectName||'المقرر')}`,text:`${to12h(e.startTime)} إلى ${to12h(e.endTime)}`,call:"SulukeraCinema.go('exams')"}))].sort((a,b)=>a.day.localeCompare(b.day)||a.at-b.at);
      const line=d=>row({...d,side:relative(d.day)});
      return `<div class="cin-page"><h1 class="cin-title">جدولي</h1><div class="cin-plan"><div>${section(term?`محاضرات ${termName(term.no)}`:'المحاضرات',weekly)}${ticket}</div><div id="cinMonth">${calendar(list)}</div></div>${termPlan()}${dates.length?section('القادم',`<div class="cin-box">${dates.map(line).join('')}</div>`):''}<p class="cin-foot">جميع المواعيد بتوقيت السعودية</p></div>`;
    };
    el.innerHTML=draw();const user=currentUser,page=el.firstElementChild;
    loadCoursework().then(()=>{if(currentUser===user&&active&&page.isConnected)el.innerHTML=draw();}).catch(error=>console.warn('cinema schedule coursework',error.message));
  }

  /* ---------- exams: the entry area keeps its id, so starting, attempts and the survey stay exactly as they were ---------- */
  function examsPage(before){
    if(getStudentProfessionalContext()&&!Object.values(dbData.enrollments||{}).some(e=>e?.studentKey===currentUser.fbKey))return before();
    const exception=getActiveExamException(currentUser.fbKey),blocked=exception?.active&&(!exception.secureOpensAt||!exception.secureClosesAt);
    const draw=()=>{
      const list=courses(),find=e=>list.find(c=>c.key===e.subjectKey),all=getStudentExamSchedules(),ahead=exams(),past=all.filter(e=>!ahead.some(a=>a.key===e.key)).reverse(),today=iso(),now=nowMinutes(),first=ahead[0];
      const name=e=>esc(e.subjectName||find(e)?.name||'اختبار المقرر'),time=e=>`${to12h(e.startTime)} إلى ${to12h(e.endTime)}`,left=day=>Math.round((Date.parse(day)-Date.parse(today))/86400000);
      const score=e=>{const g=find(e)?.grade,s=g?.secureExamScore20;return s!==undefined&&s!==null?`${esc(s)} من 20`:g?.exam!=null&&isExamEntered(g)?`${esc(g.exam)} من ${settings.exam}`:'بانتظار الدرجة';};
      const line=(e,side)=>`<div class="cin-row">${thumb(find(e))}<span class="cin-row-text"><strong>${name(e)}</strong><small>${relative(clean(e.date))}، ${time(e)}</small></span><span class="cin-row-side">${side}</span></div>`;
      const until=e=>{if(blocked&&getActiveExamException(currentUser.fbKey,e.subjectKey))return 'مؤجل لك';const day=clean(e.date),k=left(day);return k===0?(now>=minutes(e.startTime)?'مفتوح الآن':'اليوم'):k===1?'غدًا':count(k,'بعد يوم','بعد يومين','أيام','يومًا').replace(/^(\d)/,'بعد $1');};
      const ticket=first?(()=>{const x=find(first),lecturer=first.lecturerName||getLecturerName(x?.subject.lecturerUserId);return `<section class="cin-ticket"><div class="cin-ticket-art">${scene(x?x.art:-1,x?.term)}</div><div class="cin-ticket-body"><h2>${name(first)}</h2><dl><div><dt>الموعد</dt><dd>${relative(clean(first.date))}</dd></div><div><dt>الوقت</dt><dd>${time(first)}</dd></div>${lecturer&&lecturer!=='—'?`<div><dt>المحاضر</dt><dd>${esc(lecturer)}</dd></div>`:''}</dl><p class="cin-ticket-note">${until(first)}</p></div></section>`;})():`<section class="cin-section"><header><h2>الاختبارات القادمة</h2></header><p class="cin-empty">لا توجد اختبارات قادمة. عند نشر الجدول يظهر موعد كل مقرر هنا.</p></section>`;
      const rest=ahead.slice(1).map(e=>line(e,until(e))).join(''),done=past.map(e=>line(e,score(e))).join('');
      return `<div>${ticket}${rest?section('بعده',rest):''}</div>${done?section('اختبارات سابقة',done,'','cin-past'):''}`;
    };
    host().innerHTML=`<div class="cin-page"><h1 class="cin-title">الاختبارات</h1><div class="cin-two cin-exams"><div id="cinExamDates">${draw()}</div><section class="cin-section"><header><h2>الدخول إلى الاختبار</h2></header><div id="secureExamArea">${blocked?'<div class="empty">الاختبار مؤجل وفق الاستثناء المعتمد.</div>':'<div class="empty">جاري التحقق من الاختبارات المتاحة...</div>'}</div></section></div><p class="cin-foot">جميع المواعيد بتوقيت السعودية</p></div>`;
    if(blocked)secureExamList=[];
    const user=currentUser,redraw=()=>{const el=document.getElementById('cinExamDates');if(el&&active&&currentUser===user)el.innerHTML=draw();};
    Promise.allSettled([loadCoursework(),blocked?null:loadSecureStudentExams()]).then(redraw).catch(error=>console.warn('cinema exams',error));
  }

  /* ---------- achievement tower: one floor per term, one window per course ---------- */
  function floors(){
    const list=courses(),cohort=list.some(x=>x.subject.cohortManaged),limit=SulukeraAcademicPolicy.semesterLimit(getStudentPlanType(currentUser.data))||Math.max(1,...list.map(x=>x.term)),out=[];
    for(let no=1;no<=limit;no++){
      const items=list.filter(x=>x.term===no);
      if(!cohort)P.names.slice((no-1)*3,no*3).forEach((name,i)=>{const art=(no-1)*3+i;if(items.length<3&&!list.some(x=>x.art===art))items.push({key:'',name,art,term:no,stage:'next',start:'',open:[]});});
      // A window lights only for a passed course; a finished one with missing or failing marks stays dim and says why.
      out.push({no,items:items.slice(0,4).map(x=>x.stage==='done'&&!(x.display.total>=settings.gradeFail)?{...x,stage:'waiting',note:status(x)}:x)});
    }
    return {list,cohort,floors:out};
  }
  function achievementPage(){
    const {list,cohort,floors:levels}=floors(),all=levels.flatMap(f=>f.items),done=all.filter(x=>x.stage==='done').length,current=all.find(x=>x.stage==='now')||all.find(x=>x.stage==='waiting')||all.find(x=>x.stage==='next')||all[0],picked=all.find(x=>(x.key||x.name)===tower)||current;
    const H=66,left=92,wide=186,ground=580,top=ground-34-H*levels.length,rnd=(s=>()=>(s=s*16807%2147483647)/2147483647)(7);
    let o=`<defs><linearGradient id="cinSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0A1A4F"/><stop offset=".55" stop-color="#3F6FB5"/><stop offset="1" stop-color="#7A5F92"/></linearGradient><linearGradient id="cinWall" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1A3A9E"/><stop offset="1" stop-color="#12297A"/></linearGradient><radialGradient id="cinGlow"><stop offset="0" stop-color="#F3E2BE" stop-opacity=".5"/><stop offset="1" stop-color="#F3E2BE" stop-opacity="0"/></radialGradient></defs><rect x="-400" width="1200" height="600" fill="url(#cinSky)"/>`;
    for(let i=0;i<70;i++)o+=`<circle cx="${(rnd()*1000-300).toFixed(0)}" cy="${(rnd()*230+6).toFixed(0)}" r="${(rnd()+.6).toFixed(1)}" fill="#fff" opacity=".6"/>`;
    o+='<circle cx="58" cy="452" r="58" fill="#C9BEDA"/>';
    for(const [color,low,high] of [['#554F86',50,130],['#3E4378',30,92]])for(let x=-400;x<800;){const w=26+rnd()*22,h=low+rnd()*(high-low);o+=`<rect x="${x.toFixed(0)}" y="${(ground-h).toFixed(0)}" width="${w.toFixed(0)}" height="${h.toFixed(0)}" fill="${color}"/>`;x+=w+2;}
    o+=`<path d="M${left+wide} ${top} L${left+wide+34} ${top+20} V${ground} H${left+wide}Z" fill="#0A1A55"/><rect x="${left}" y="${top}" width="${wide}" height="${ground-top}" fill="url(#cinWall)"/><path d="M${left-8} ${top-10} H${left+wide} L${left+wide+38} ${top+12} V${top+22} L${left+wide} ${top} H${left-8}Z" fill="#2B51C4"/><path d="M${left+36} ${top-10} V${top-34} H${left+wide-36} V${top-10}Z" fill="#12297A"/><path d="M${left+wide/2} ${top-34} V${top-68}" stroke="#0A1A55" stroke-width="4"/><circle cx="${left+wide/2}" cy="${top-70}" r="6" fill="#F3E2BE"/>`;
    levels.forEach((f,i)=>{
      const y=ground-34-H*(i+1)+12,w=50,gap=4,row=f.items.length*(w+gap)-gap,x0=left+(wide-row)/2;
      o+=`<rect x="${left}" y="${ground-34-H*i-3}" width="${wide}" height="5" fill="#2B51C4"/>`;
      if(f.items.some(x=>x.stage==='done'))o+=`<ellipse cx="${left+wide/2}" cy="${y+22}" rx="140" ry="46" fill="url(#cinGlow)"/>`;
      f.items.forEach((x,k)=>{const wx=x0+(f.items.length-1-k)*(w+gap),on=x===picked,fill={done:'#F3E2BE',now:'#5468AE',waiting:'#5468AE',next:'#0B1D5C'}[x.stage],line=on?'#FFFFFF':x.stage==='now'||x.stage==='waiting'?'#F3E2BE':'none';
        o+=`<g class="cin-window" role="button" tabindex="0" aria-pressed="${on}" aria-label="${esc(x.name)}، ${esc(x.note||status(x))}" data-window="${esc(x.key||x.name)}"><path d="M${wx} ${y+44} V${y+22} A25 22 0 0 1 ${wx+w} ${y+22} V${y+44}Z" fill="${fill}" stroke="${line}" stroke-width="${on?3.5:2}"/>${x.stage==='done'?`<path d="M${wx+15} ${y+25} l7 7 13 -14" fill="none" stroke="#12297A" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`:''}</g>`;});
    });
    o+=`<path d="M${left+wide/2-18} ${ground} V${ground-26} H${left+wide/2+18} V${ground}Z" fill="#F3E2BE"/><rect x="-400" y="${ground}" width="1200" height="20" fill="#060E24"/>`;
    for(const [x,h] of [[-60,50],[18,44],[52,58],[340,60],[372,42],[450,54]])o+=`<path d="M${x} ${ground+4} V${ground-h*.5}" stroke="#060E24" stroke-width="4"/><ellipse cx="${x}" cy="${ground-h}" rx="${h*.36}" ry="${h*.55}" fill="#0B1D4A"/>`;
    const info=picked?`<p>${termName(picked.term)}</p><h2>${esc(picked.name)}</h2><p class="cin-tower-state">${picked.stage==='done'&&picked.display?.total!=null?`مكتمل، الدرجة ${picked.display.total} من 100`:esc(picked.note||status(picked))}</p>${picked.key?button('فتح المقرر',`SulukeraCinema.course(${arg(picked.key)})`,'is-main'):''}`:'';
    return `<div class="cin-page cin-tower"><header><h1 class="cin-title">إنجازي</h1><span>${cohort?`${done} من ${all.length} مقررًا`:done?count(done,'مقرر مكتمل','مقرران مكتملان','مقررات مكتملة','مقررًا مكتملًا'):'أول نافذة تضيء مع أول مقرر تكمله'}</span></header><div class="cin-two"><svg class="cin-tower-art" viewBox="0 0 390 600" preserveAspectRatio="xMidYMax meet" role="group" aria-label="برج المقررات">${o}</svg><section class="cin-tower-info" aria-live="polite">${info}</section></div></div>`;
  }
  function achievement(){
    host().innerHTML=achievementPage();
    const pick=event=>{const w=event.target.closest?.('[data-window]');if(!w||event.type==='keydown'&&!['Enter',' '].includes(event.key))return;event.preventDefault();tower=w.dataset.window;achievement();if(event.type==='keydown')[...host().querySelectorAll('[data-window]')].find(x=>x.dataset.window===tower)?.focus();};
    const art=host().querySelector('.cin-tower-art');art.onclick=pick;art.onkeydown=pick;
    if(!cw||cwUser!==currentUser)loadCoursework().then(()=>{if(active&&currentAppTab==='achievement')achievement();}).catch(()=>{});
  }

  /* ---------- the trainee's own card: the same tower, small ---------- */
  function personalCard(){
    const levels=floors().floors,all=levels.flatMap(f=>f.items),done=all.filter(x=>x.stage==='done').length,student=currentUser.data,ground=262,H=34,top=ground-14-H*levels.length;
    let o='<rect width="188" height="280" fill="#1733C4"/><circle cx="20" cy="30" r="11" fill="#F3EBDD"/>';
    for(const [x,h] of [[0,62],[24,40],[150,54],[172,82]])o+=`<rect x="${x}" y="${ground-h}" width="24" height="${h}" fill="#1029A0"/>`;
    o+=`<rect x="34" y="${top}" width="120" height="${ground-top}" fill="#0A1A55"/><rect x="29" y="${top-6}" width="130" height="7" fill="#3F5BE6"/>`;
    levels.forEach((f,i)=>f.items.forEach((x,k)=>{const step=f.items.length>3?28:36,left=94+(f.items.length*step-12)/2-24-k*step,y=ground-14-H*(i+1)+6;o+=`<path d="M${left} ${y+24}V${y+11}a12 11 0 0 1 24 0V${y+24}Z" fill="${{done:'#F3E2BE',now:'#5468AE',waiting:'#5468AE',next:'#142A7A'}[x.stage]}"/>`;}));
    const fact=(label,value)=>value?`<div><dt>${label}</dt><dd><bdi>${esc(value)}</bdi></dd></div>`:'';
    return `<section class="cin-card" aria-label="بطاقتي"><div class="cin-card-text"><img src="assets/sulukera-logo.png" alt="سلوكيرا"><h1>${esc(getStudentDisplayName(student))}</h1>${getStudentPlanType(student)?`<p>مسار <bdi>${esc(getStudentPlanType(student))}</bdi></p>`:''}<dl>${fact('الرقم',student.id)}${fact('الدفعة',student.batch)}${all.length?fact('المقررات',`${done} من ${all.length}`):''}</dl></div><svg viewBox="0 0 188 280" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${o}<rect y="${ground}" width="188" height="18" fill="#060E24"/></svg></section>`;
  }

  /* ---------- more ---------- */
  const text=label=>String(label).replace(/^[^\p{L}]+/u,'');
  function more(){
    const line=(id,label,call)=>`<button type="button" class="cin-row" onclick="${esc(call)}"><i class="cin-icon">${icon(ICONS[id]||ICONS.more)}</i><span class="cin-row-text"><strong>${label}</strong></span><span class="cin-row-side">${chevron}</span></button>`;
    if(!professional)return accountPage(line);
    host().innerHTML=`<div class="cin-page"><h1 class="cin-title">${esc(getStudentDisplayName(currentUser.data))}</h1><p class="cin-sub">${[currentUser.data.id,currentUser.data.program||'إدارة السلوك التنظيمي'].filter(Boolean).map(v=>`<bdi>${esc(v)}</bdi>`).join('، ')}</p><div class="cin-section">${line('password','تغيير كلمة المرور','changeMyPassword()')}${line('logout','تسجيل الخروج','doLogout()')}</div></div>`;
  }
  function accountPage(line){
    const st=currentUser.data,levels=floors().floors.filter(f=>f.items.length),list=levels.flatMap(f=>f.items),done=list.filter(x=>x.stage==='done').length,part=t=>t.items.filter(x=>x.stage==='done').length;
    const data=pairs=>`<dl class="cin-data">${pairs.map(([k,v])=>`<div><dt>${k}</dt><dd><bdi>${esc(v||'غير مسجل')}</bdi></dd></div>`).join('')}</dl>`;
    host().innerHTML=`<div class="cin-page"><h1 class="cin-title">حسابي</h1><div class="cin-me">${personalCard()}
      <section class="cin-box"><h2>تقدمك في البرنامج</h2><p class="cin-me-count"><b>${done}</b> من ${list.length} مقررًا مجتازًا</p>${levels.map(t=>`<div class="cin-me-term"><span>${termName(t.no)}</span><i><b style="width:${Math.round(part(t)/t.items.length*100)}%"></b></i><small>${part(t)} من ${t.items.length}</small></div>`).join('')}</section>
      <section class="cin-box"><h2>بياناتي</h2>${data([['الاسم الكامل',getStudentDisplayName(st)],['الرقم الطلابي',st.id],['البرنامج',st.program],['الرخصة',licence(st)],['الدفعة',st.batch],['البريد الإلكتروني',st.email],['رقم الجوال',st.phone]])}${has('requests')?button('طلب تحديث البيانات',"SulukeraCinema.go('requests')",'is-small'):''}</section>
      <section class="cin-box"><h2>الإعدادات</h2>${line('transcript','كشف الدرجات',"SulukeraCinema.go('transcript')")}${line('password','تغيير كلمة المرور','changeMyPassword()')}${line('logout','تسجيل الخروج','doLogout()')}</section></div></div>`;
  }

  /* ---------- appearance: day (default), night, or the device's own setting ---------- */
  const THEMES=[['day','نهاري','<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.3M12 19.2v2.3M2.5 12h2.3M19.2 12h2.3M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/>'],['night','ليلي','<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z"/>'],['auto','حسب الجهاز','<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M9 20h6"/>']];
  const deviceDay=root.matchMedia?.('(prefers-color-scheme: light)');
  let themeMemory='day';
  function themeChoice(){try{themeMemory=localStorage.getItem('sulukera-theme')||themeMemory;}catch{}return THEMES.some(t=>t[0]===themeMemory)?themeMemory:'day';}
  function paint(){
    const choice=themeChoice(),day=active&&(choice==='day'||choice==='auto'&&!!deviceDay?.matches);
    if(day)document.documentElement.dataset.theme='day';else delete document.documentElement.dataset.theme;
    const box=document.getElementById('cinTheme');if(!box)return;
    box.querySelector('summary').innerHTML=icon(THEMES[day?0:1][2]);
    box.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.theme===choice)));
  }
  function theme(choice){themeMemory=choice;try{localStorage.setItem('sulukera-theme',choice);}catch{}paint();const box=document.getElementById('cinTheme');if(box){box.open=false;box.querySelector('summary').focus();}}
  function themeMenu(){
    if(!document.getElementById('cinTheme')){
      const box=document.createElement('details');box.id='cinTheme';box.className='cin-theme';
      box.innerHTML=`<summary aria-label="المظهر" title="المظهر"></summary><div role="group" aria-label="المظهر">${THEMES.map(([id,label,path])=>`<button type="button" data-theme="${id}" onclick="SulukeraCinema.theme('${id}')">${icon(path)}${label}</button>`).join('')}</div>`;
      document.querySelector('#appScreen .topbar .topbar-user').append(box);
    }
    paint();
  }
  deviceDay?.addEventListener?.('change',paint);
  document.addEventListener('click',event=>{const box=document.getElementById('cinTheme');if(box?.open&&!box.contains(event.target))box.open=false;});
  document.addEventListener('keydown',event=>{const box=document.getElementById('cinTheme');if(event.key==='Escape'&&box?.open){box.open=false;box.querySelector('summary').focus();}});

  /* ---------- navigation ---------- */
  function nav(){
    let el=document.getElementById('cinNav');
    if(!el){el=document.createElement('nav');el.id='cinNav';el.setAttribute('aria-label','القائمة الرئيسية');document.querySelector('#appScreen .topbar .topbar-logo').after(el);}
    if(!document.getElementById('cinSub'))document.querySelector('#appScreen .topbar').insertAdjacentHTML('afterend','<nav id="cinSub" aria-label="أقسام الصفحة"></nav><div id="cinNow" role="region" aria-label="أقرب موعد"></div>');
    el.innerHTML=places().map(([id,label,name,pages])=>`<button type="button" data-place="${id}" onclick="SulukeraCinema.go('${pages[0][0]}')">${icon(ICONS[name]||ICONS.more)}<span>${label}</span></button>`).join('');
  }
  function mark(id){
    tab=id;document.body.dataset.cin=id;const nav=document.getElementById('cinNav'),sub=document.getElementById('cinSub');if(!nav||!sub)return;
    const place=places().find(p=>p[3].some(([page])=>page===id)),pages=place?.[3]||[];
    nav.querySelectorAll('button').forEach(b=>{if(b.dataset.place===place?.[0])b.setAttribute('aria-current',pages.length>1?'true':'page');else b.removeAttribute('aria-current');});
    sub.innerHTML=pages.length>1?pages.map(([page,label])=>`<button type="button" ${page===id?'aria-current="page"':''} onclick="SulukeraCinema.go('${page}')">${label}</button>`).join(''):'';
    now();
  }

  /* ---------- the "now" strip: the nearest thing to act on, from data already loaded. It never asks the server for anything. ---------- */
  function nearest(){
    if(professional)return null;
    const list=courses(),today=iso(),lecture=lectures(list)[0],exam=exams().find(e=>clean(e.date)===today&&!getActiveExamException(currentUser.fbKey,e.subjectKey)?.active);
    if(lecture?.live)return {page:'schedule',title:esc(lecture.name),text:'المحاضرة مباشرة الآن',action:lecture.link?link('دخول',lecture.link,'is-main is-small'):button('الجدول',"SulukeraCinema.go('schedule')",'is-small')};
    if(exam)return {page:'exams',title:`اختبار ${esc(exam.subjectName||'المقرر')}`,text:`اليوم، ${to12h(exam.startTime)} إلى ${to12h(exam.endTime)}`,action:button('الاختبارات',"SulukeraCinema.go('exams')",'is-main is-small')};
    if(lecture?.today)return {page:'schedule',title:esc(lecture.name),text:`محاضرتك اليوم، ${to12h(lecture.slot.timeStart||'18:00')}`,action:lecture.link?link('دخول',lecture.link,'is-main is-small'):button('الجدول',"SulukeraCinema.go('schedule')",'is-small')};
    const due=list.flatMap(x=>x.open.map(l=>({x,l,left:Date.parse(l.closes_at)-Date.now()}))).filter(d=>d.left>0&&d.left<172800000).sort((a,b)=>a.left-b.left)[0];
    return due?{title:`واجب المحاضرة ${due.l.week}`,text:`${esc(due.x.name)}، التسليم ${stamp(due.l.closes_at)}`,action:button('حل الواجب',`cwSolve(${arg(due.l.id)})`,'is-main is-small')}:null;
  }
  function now(){
    const box=document.getElementById('cinNow');if(!active||!box)return;
    try{
      // The home page already opens with the nearest lecture and tasks.
      const item=tab==='home'?null:nearest(),html=item&&item.page!==tab?`<span><strong>${item.title}</strong><small>${item.text}</small></span>${item.action}`:'';
      if(box.dataset.html!==html){box.dataset.html=html;box.innerHTML=html;}
      const badges=professional?{}:{study:courses().reduce((sum,x)=>sum+x.open.length,0),help:root.SulukeraInquiries?.alerts().length||0};
      document.querySelectorAll('#cinNav button').forEach(b=>{const k=badges[b.dataset.place]||0;b.querySelector('em')?.remove();if(k)b.insertAdjacentHTML('beforeend',`<em aria-label="${b.dataset.place==='study'?count(k,'واجب مفتوح','واجبان مفتوحان','واجبات مفتوحة','واجبًا مفتوحًا'):count(k,'رد جديد','ردان جديدان','ردود جديدة')}">${k}</em>`);});
    }catch(error){console.warn('cinema now',error.message);box.innerHTML='';delete box.dataset.html;}
  }
  setInterval(()=>{if(active&&!document.hidden)now();},60000);
  function go(id){
    if(!active)return;
    const own=id==='achievement'?achievement:id==='more'?more:id==='inquiries'&&root.SulukeraInquiries?root.SulukeraInquiries.all:root.SulukeraProgram?.pages[id];
    if(own){
      document.querySelectorAll('.app-tab').forEach(b=>b.classList.remove('active'));
      host().style.display='block';document.getElementById('scheduleContent').style.display='none';currentAppTab=id;mark(id);try{own();}catch(error){console.error('cinema fallback',id,error);const first=items[0]?.id;disable();switchAppTab(first,getAppTabButtonById(first));}
    }else switchAppTab(id,getAppTabButtonById(id));
    root.scrollTo(0,0);
  }
  function day(value){pickedDay=pickedDay===value?'':value;drawMonth();document.querySelector('.cin-month-grid [aria-label^="'+fmt(value)+'"]')?.focus();}
  function moveMonth(step){const d=new Date(month+'-01T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+step);month=d.toISOString().slice(0,7);pickedDay='';drawMonth();document.querySelector('.cin-month-go'+(step>0?':last-of-type':''))?.focus();}
  function grade(key){openGrade=key||null;if(tab==='grades')host().innerHTML=gradesPage();else{pending={grade:key};go('grades');}root.scrollTo(0,0);}
  function course(key,week=0,inquiries=false){
    if(tab==='courses'&&cw&&cwData===cw){openCourse=key;openWeek=week;host().innerHTML=cwStudentCoursesMarkup();root.scrollTo(0,0);}
    else{pending={key,week};go('courses');}
    if(week)focusWeek();
    if(inquiries)setTimeout(()=>host().querySelector('[data-inquiries]')?.scrollIntoView({block:'center'}),600);
  }
  function focusWeek(){const el=host().querySelector('.cin-lesson:has(details[open])');if(el)el.scrollIntoView({block:'start'});}
  function watch(id){
    const lesson=cw?.lessons.find(l=>l.id===id),href=url(lesson?.recording_url);if(!href)return;
    if(cwUsesRecordingWatch(lesson)||new URL(href).hostname==='drive.google.com')void cwOpenRecording(id);else root.open(href,'_blank','noopener');
  }
  function enable(list){items=list;active=true;professional=list[0]?.id==='professional';tower=null;month='';pickedDay='';openCourse=null;openGrade=null;openWeek=0;if(cwUser!==currentUser){cw=null;cwUser=null;}document.body.classList.add('cinema');nav();themeMenu();mark(list[0].id);}
  function join(item){if(!active||professional||items.some(i=>i.id===item.id))return;items=[...items,item];nav();mark(tab);if(currentAppTab==='home')home();}
  function disable(){if(!active)return;active=false;cw=null;cwUser=null;items=[];document.body.classList.remove('cinema');delete document.body.dataset.cin;for(const id of ['cinNav','cinSub','cinNow'])document.getElementById(id)?.remove();document.getElementById('cinTheme')?.remove();paint();}
  const ready=()=>active&&typeof currentUser!=='undefined'&&currentUser?.role==='student';

  /* ---------- hooks: every one falls back to the previous interface ---------- */
  function hook(name,mine){const before=root[name];if(typeof before!=='function')return;root[name]=function(...args){
    if(ready())try{return mine.call(this,()=>before.apply(this,args),...args);}catch(error){console.error('cinema fallback',name,error);disable();}
    return before.apply(this,args);};}
  if(!P)return;
  const configure=root.configureAppTabs;
  root.configureAppTabs=function(list){const out=configure(list);try{if(currentUser?.role==='student'&&(list.some(i=>i.id==='home')||list[0]?.id==='professional'&&root.SulukeraProgram))enable(list);else disable();}catch(error){console.error('cinema',error);disable();}return out;};
  const logout=root.doLogout;root.doLogout=async function(...args){try{return await logout.apply(this,args);}finally{if(!currentUser)disable();}};
  const change=root.switchAppTab;root.switchAppTab=function(id,...rest){if(ready())try{mark(id);}catch(error){console.error('cinema',error);}return change.call(this,id,...rest);};
  hook('renderStudentHomeTab',home);
  hook('renderStudentCoursesTab',before=>{openCourse=pending?.key||null;openWeek=pending?.week||0;pending=null;return Promise.resolve(before()).then(()=>{if(openWeek)focusWeek();});});
  hook('cwStudentCoursesMarkup',coursesPage);
  hook('renderStudentGradesTab',before=>{openGrade=pending?.grade||null;pending=null;return grades().catch(error=>{console.error('cinema fallback grades',error);disable();return before();});});
  hook('renderStudentTranscriptTab',transcript);
  hook('exportStudentTranscriptCsv',before=>withCoursework(before));
  hook('renderScheduleView',schedule);
  hook('renderStudentExamsTab',examsPage);
  // Dates and past results already have their own lists, so the entry area keeps only what the trainee can act on.
  hook('renderSecureExamCards',before=>{
    if(!document.querySelector('.cin-exams'))return before();
    const all=secureExamList,now=Date.now(),live=e=>now>=Date.parse(e.opensAt)&&now<=Date.parse(e.closesAt);
    const act=all.filter(e=>String(e.subjectKey||'').startsWith('professional_')||live(e)||studentExamNeedsEvaluation(e,now)||(e.attempts||[]).some(a=>a.status==='in_progress'));
    if(!act.length&&all.length){document.getElementById('secureExamArea').innerHTML='<div class="empty">لا يوجد اختبار مفتوح الآن. يظهر زر البدء هنا في موعد الاختبار.</div>';return;}
    secureExamList=act;try{return before();}finally{secureExamList=all;}
  });
  hook('renderStudentAccountTab',before=>{if(!professional)return more();const out=before(),card=host().querySelector('.card');if(card){card.querySelectorAll('div').forEach(d=>{if(!d.children.length&&d.textContent.includes('من الزر العلوي'))d.textContent=d.textContent.replace('من الزر العلوي','من الزر أدناه');});card.insertAdjacentHTML('beforeend',button('تغيير كلمة المرور','changeMyPassword()','is-ink'));}return out;});
  for(const name of ['cwSolve','cwReflection','cwViewAnswers'])hook(name,before=>Promise.resolve(before()).then(()=>{if(!host().querySelector('.cin-page,.cin-rest'))root.scrollTo(0,0);}));
  // Pieces reused by the professional programme pages (professional-cinema.js).
  const kit={P,hook,host,esc,arg,url,icon,chevron,button,link,section,row,relative,iso,clean,fmt,count,isProfessional:()=>professional};
  root.SulukeraCinema={kit,join,day,month:moveMonth,theme,go,course,grade,watch,list(){openCourse=null;openWeek=0;host().innerHTML=cwStudentCoursesMarkup();root.scrollTo(0,0);},week(no,open){if(open)openWeek=no;else if(openWeek===no)openWeek=0;}};
})(window);
