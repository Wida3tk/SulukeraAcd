/* Cohorts page: one place to open a cohort, follow its terms, and add trainees.
   Opening a cohort only ever ADDS records (see assertOnlyNew): existing cohorts, enrollments and grades are never written here. */
(function(root){
  const DAY=86400000,TERM_CYCLE_DAYS=42,TERM_SPAN_DAYS=34,TERMS=6;
  const KNOWN_LABELS={'Q1-26':'الدفعة العاشرة','Q2-26':'الدفعة الحادية عشرة','Q3-26':'الدفعة الثانية عشرة'};
  const TERM_NAMES=['','الأول','الثاني','الثالث','الرابع','الخامس','السادس'];
  let view={name:'list',batch:''},lessons=null,lessonTemplates=[],assessmentTemplates=[],lessonError='';

  const esc=value=>escapeHtml(value);
  const js=value=>esc(JSON.stringify(String(value)));
  const today=()=>getCurrentAcademicDateIso();
  const addDays=(iso,days)=>new Date(Date.parse(iso+'T00:00:00Z')+days*DAY).toISOString().slice(0,10);
  const fmt=iso=>iso?new Intl.DateTimeFormat('ar-SA-u-nu-latn-ca-gregory',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(iso+'T00:00:00Z')):'غير محدد';
  const weekday=iso=>new Intl.DateTimeFormat('ar',{weekday:'long',timeZone:'UTC'}).format(new Date(iso+'T00:00:00Z'));
  const host=()=>document.getElementById('cohortsHost');
  const slug=value=>stableToken(value);
  const count=(n,one,two,few,many)=>n===0?'لا يوجد متدربون':n===1?one:n===2?two:n<=10?`${n} ${few}`:`${n} ${many}`;
  const trainees=n=>count(n,'متدرب واحد','متدربان','متدربين','متدربًا');

  // ── pure planning helpers (unit tested)
  function courseTerm(template,course,index){return Number(template?.[course.key]?.semesterNo)||Math.floor(index/3)+1;}
  function planTerms(startDate){
    return Array.from({length:TERMS},(_,i)=>{const start=addDays(startDate,i*TERM_CYCLE_DAYS);return {no:i+1,startDate:start,endDate:addDays(start,TERM_SPAN_DAYS)};});
  }
  function validateTerms(terms){
    for(const [i,term] of terms.entries()){
      if(!term.startDate||!term.endDate)return `حددي تاريخ بداية ونهاية الفصل ${TERM_NAMES[term.no]}`;
      if(term.startDate>=term.endDate)return `نهاية الفصل ${TERM_NAMES[term.no]} يجب أن تكون بعد بدايته`;
      if(i&&term.startDate<=terms[i-1].endDate)return `الفصل ${TERM_NAMES[term.no]} يبدأ قبل انتهاء الفصل الذي قبله`;
    }
    return '';
  }
  function buildCohortUpdates({name,terms,trackPaths,courses,template,lecturers={},by='admin',at=new Date().toISOString()}){
    const token=slug(name),updates={},termKey=no=>`sem_cohort_${token}_${no}`,subjectsByTerm={};
    courses.forEach((course,index)=>{
      const no=courseTerm(template,course,index),term=terms[no-1],key=offeringKeyFor(name,course.key);
      (subjectsByTerm[no]=subjectsByTerm[no]||[]).push(key);
      updates['subjects/'+key]={name:course.name,courseKey:course.key,batch:name,semesterNo:no,semesterKey:termKey(no),startDate:term.startDate,endDate:term.endDate,eligiblePlans:course.eligiblePlans,lecturerUserId:lecturers[course.key]||null,sourceSubjectKey:'',cohortManaged:true};
    });
    terms.forEach(term=>{updates['semesters/'+termKey(term.no)]={name:`${name} — الفصل ${TERM_NAMES[term.no]}`,semesterNo:term.no,startDate:term.startDate,endDate:term.endDate,batches:[name],subjects:subjectsByTerm[term.no]||[],status:'scheduled',cohortManaged:true};});
    trackPaths.forEach(path=>{updates[`programs/${path}/batches/b_${token}`]={name,year:Number(terms[0].startDate.slice(0,4)),startDate:terms[0].startDate,cohortManaged:true,createdAt:at,createdBy:by};});
    return updates;
  }
  // Safety net: a cohort may only create paths that do not exist yet.
  function assertOnlyNew(updates,live){
    for(const path of Object.keys(updates)){
      const found=path.split('/').reduce((node,key)=>node==null?null:node[key],live);
      if(found!=null)throw Object.assign(new Error('COHORT_PATH_EXISTS'),{userMessage:'توجد بيانات سابقة بهذا الاسم. لم يتغير شيء؛ اختاري اسمًا آخر.'});
    }
  }
  function nameUsed(name,live){
    const names=[...Object.values(live.students||{}).map(s=>s.batch),...Object.values(live.subjects||{}).map(s=>s.batch),...Object.values(live.semesters||{}).flatMap(s=>s.batches||[]),...Object.values(live.programs||{}).flatMap(p=>Object.values(p.tracks||{}).flatMap(t=>Object.values(t.batches||{}).map(b=>b.name)))];
    return names.some(item=>sameBatchName(item,name));
  }
  // New lesson window keeps the source lesson's position inside its own term; otherwise it falls back to one week per lecture.
  function lessonWindow(source,sourceStart,targetStart,week){
    const base=Date.parse(targetStart+'T00:00:00+03:00'),from=sourceStart?Date.parse(sourceStart+'T00:00:00+03:00'):NaN;
    const opens=Date.parse(source?.opens_at)-from,closes=Date.parse(source?.closes_at)-from;
    if(opens>=0&&closes>opens&&closes<=TERM_CYCLE_DAYS*DAY)return {opensAt:new Date(base+opens).toISOString(),closesAt:new Date(base+closes).toISOString()};
    return {opensAt:new Date(base+(week-1)*7*DAY).toISOString(),closesAt:new Date(base+week*7*DAY-60000).toISOString()};
  }

  // ── weekly timetable: day, time and Zoom link are written once per course
  const DAYS=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
  const meetingId=url=>{try{return new URL(url).pathname.match(/\/j\/(\d+)/)?.[1]||'';}catch{return '';}};
  function lectureStart(termStart,day,time,week){
    const from=new Date(termStart+'T00:00:00Z').getUTCDay(),shift=(DAYS.indexOf(day)-from+7)%7+(week-1)*7;
    return new Date(addDays(termStart,shift)+'T'+time+':00+03:00').toISOString();
  }
  // Keeps the homework's own length and moves it to the lecture's real start.
  function timedWindow(window,termStart,slot,week){
    if(!slot?.day||!slot.timeStart)return window;
    const opensAt=lectureStart(termStart,slot.day,slot.timeStart,week);
    return {opensAt,closesAt:new Date(Date.parse(opensAt)+Date.parse(window.closesAt)-Date.parse(window.opensAt)).toISOString()};
  }
  const slotMinutes=slot=>{const n=v=>{const [h,m]=String(v||'').split(':').map(Number);return h*60+(m||0);};return Math.max(0,n(slot.timeEnd)-n(slot.timeStart));};
  function slotProblem(row){
    const filled=[row.day,row.timeStart,row.timeEnd].filter(Boolean).length;
    if(!filled&&!row.room)return '';
    if(filled<3)return `أكملي اليوم والوقت لمقرر «${row.name}»`;
    if(row.timeStart>=row.timeEnd)return `نهاية محاضرة «${row.name}» يجب أن تكون بعد بدايتها`;
    if(row.room&&(!/^https:\/\//i.test(row.room)||!meetingId(row.room)))return `رابط Zoom لمقرر «${row.name}» غير صحيح. انسخي رابط الدعوة كاملًا، وفيه /j/ ثم رقم الاجتماع`;
    return '';
  }
  const overlaps=(a,b)=>a.day===b.day&&a.timeStart<b.timeEnd&&b.timeStart<a.timeEnd;

  // ── reading the current state
  const offeringsOf=batch=>subjects.map((s,idx)=>({...s,idx})).filter(s=>s.courseKey&&sameBatchName(s.batch,batch));
  const activeStudentsOf=batch=>students.map((s,idx)=>({...s,idx})).filter(s=>sameBatchName(s.batch,batch)&&SulukeraStudentAccount.isActive(s));
  const isManaged=batch=>offeringsOf(batch).some(s=>s.cohortManaged);
  const slotOf=key=>{const found=Object.entries(scheduleData.weekly||{}).find(([,slot])=>slot.subjectKey===key&&slot.active!==false&&!slot.archivedAt);return found?{key:found[0],...found[1]}:null;};
  const lessonsOf=key=>(lessons||[]).filter(l=>l.subject_key===key);
  const cohortBatches=()=>getAllKnownBatches().filter(batch=>!normalizeBatchName(batch).startsWith('PRO-'));
  function termsOf(batch){
    const groups=new Map();
    offeringsOf(batch).forEach(offering=>{const no=Number(offering.semesterNo)||0;if(!groups.has(no))groups.set(no,[]);groups.get(no).push(offering);});
    return [...groups.entries()].sort(([a],[b])=>a-b).map(([no,items])=>{
      items.sort((a,b)=>a.courseKey.localeCompare(b.courseKey));
      const entry=Object.entries(semestersData||{}).find(([,t])=>(t.batches||[]).some(b=>sameBatchName(b,batch))&&(t.subjects||[]).some(key=>items.some(item=>item._fbKey===key)));
      const startDate=entry?.[1]?.startDate||items[0].startDate||'',endDate=entry?.[1]?.endDate||items[0].endDate||'';
      return {no,items,key:entry?.[0]||'',startDate,endDate,state:termState(startDate,endDate)};
    });
  }
  function termState(start,end,date=today()){return !start||!end?'unset':end<date?'done':start>date?'next':'now';}
  const STATE={now:['جارٍ الآن','is-now'],next:['قادم','is-next'],done:['انتهى','is-done'],unset:['بلا تواريخ','is-unset']};
  const badge=state=>`<span class="co-state ${STATE[state][1]}">${STATE[state][0]}</span>`;
  function missingEnrollments(batch){
    const pairs=new Set(enrollmentsData.map(e=>`${e.studentKey}|${e.subjectKey}`)),rows=[];
    if(!isManaged(batch))return rows;
    for(const student of activeStudentsOf(batch)){
      const courses=new Set(getStudentEnrollmentRecords(student.idx).map(r=>r.subject.courseKey));
      for(const subject of offeringsOf(batch))if(!pairs.has(`${student._fbKey}|${subject._fbKey}`)&&!courses.has(subject.courseKey)&&studentEligibleForOffering(student,subject))rows.push({student,subject});
    }
    return rows;
  }
  // Only the running term and the next one: later terms are not urgent.
  function needsOf(batch){
    const list=[],terms=termsOf(batch),focus=[...terms.filter(t=>t.state==='now'),...terms.filter(t=>t.state==='next').slice(0,1)];
    for(const term of focus){
      const title=`الفصل ${TERM_NAMES[term.no]||term.no}`;
      const noLecturer=term.items.filter(item=>!item.lecturerUserId);
      if(noLecturer.length)list.push(`${title}: ${noLecturer.map(item=>item.name).join('، ')} — بلا محاضر`);
      const slots=term.items.map(item=>({item,slot:slotOf(item._fbKey)})),names=rows=>rows.map(row=>row.item.name).join('، ');
      const noTime=slots.filter(row=>!row.slot),noLink=slots.filter(row=>row.slot&&!meetingId(row.slot.room));
      const exams=Object.values(examSchedulesData||{}),noExam=term.items.filter(item=>!exams.some(exam=>exam.subjectKey===item._fbKey));
      if(noExam.length)list.push(`${title}: ${noExam.map(item=>item.name).join('، ')} — بلا موعد اختبار`);
      if(noTime.length)list.push(`${title}: ${names(noTime)} — بلا موعد في الجدول`);
      if(noLink.length)list.push(`${title}: ${names(noLink)} — بلا رابط Zoom صحيح`);
      const renamed=slots.filter(row=>row.slot&&row.item.lecturerUserId&&row.slot.lecturer!==getLecturerName(row.item.lecturerUserId));
      if(renamed.length)list.push(`${title}: اسم المحاضر في الجدول يختلف عن محاضر المقرر في ${names(renamed)}`);
      slots.forEach((a,i)=>slots.slice(i+1).forEach(b=>{if(a.slot&&b.slot&&overlaps(a.slot,b.slot))list.push(`${title}: ${a.item.name} و${b.item.name} في الوقت نفسه`);}));
      slots.forEach(({item,slot})=>{
        if(!slot||!item.lecturerUserId)return;
        const clash=subjects.find(other=>other._fbKey!==item._fbKey&&other.lecturerUserId===item.lecturerUserId&&!sameBatchName(other.batch,batch)&&(other.startDate||'')<=term.endDate&&(other.endDate||'')>=term.startDate&&(s=>s&&overlaps(s,slot)&&(!meetingId(s.room)||meetingId(s.room)!==meetingId(slot.room)))(slotOf(other._fbKey)));
        if(clash)list.push(`${title}: ${getLecturerName(item.lecturerUserId)} لديه ${item.name} و${clash.name} (${clash.batch}) في الوقت نفسه`);
      });
      if(lessons){
        const incomplete=term.items.filter(item=>lessonsOf(item._fbKey).length<4),fresh=incomplete.filter(item=>!sourceFor(item.courseKey,batch)),ready=incomplete.filter(item=>!fresh.includes(item));
        if(ready.length)list.push(`${title}: محاضرات وواجبات غير مجهزة في ${ready.map(item=>item.name).join('، ')}`);
        if(fresh.length)list.push(`${title}: لا توجد أسئلة واجب محفوظة من قبل في ${fresh.map(item=>item.name).join('، ')}. تُضاف من «المحاضرات والواجبات»، وبدونها لا يُحسب حضور Zoom ولا ينزل التسجيل`);
        const wrong=slots.filter(row=>meetingId(row.slot?.room)&&lessonsOf(row.item._fbKey).some(l=>Date.parse(l.opens_at)>Date.now()&&meetingId(l.zoom_url)!==meetingId(row.slot.room)));
        // Attendance and recordings are matched by the lecture's own date, so the weekday must agree with the timetable.
        const shifted=slots.filter(row=>row.slot).flatMap(row=>lessonsOf(row.item._fbKey).filter(l=>Date.parse(l.opens_at)>Date.now()&&DAYS[new Date(Date.parse(l.opens_at)+3*3600000).getUTCDay()]!==row.slot.day).map(l=>`${row.item.name} (${l.week})`));
        if(shifted.length)list.push(`${title}: موعد المحاضرة لا يوافق يوم الجدول في ${shifted.join('، ')}`);
        if(wrong.length)list.push(`${title}: رابط Zoom في المحاضرات يختلف عن الجدول في ${names(wrong)}. اضغطي «حفظ الفصل» لتوحيده`);
        const past=term.items.flatMap(item=>lessonsOf(item._fbKey).filter(l=>!l.recording_url&&Date.parse(l.closes_at)<Date.now()).map(l=>`${item.name} (${l.week})`));
        if(past.length)list.push(`${title}: تسجيلات ناقصة — ${past.join('، ')}`);
      }
    }
    // A running cohort whose next term has no dates yet: its trainees have nothing open.
    const lastDone=terms.filter(t=>t.state==='done').at(-1),undated=lastDone&&!focus.length&&terms.find(t=>t.state==='unset'&&t.no>lastDone.no&&t.items.some(item=>getSubjectStudentIdxs(subjects[item.idx]).length));
    if(undated)list.push(`انتهى الفصل ${TERM_NAMES[lastDone.no]||lastDone.no}، والفصل ${TERM_NAMES[undated.no]||undated.no} بلا تواريخ`);
    const missing=missingEnrollments(batch);
    if(missing.length)list.push(`${trainees(new Set(missing.map(m=>m.student._fbKey)).size)} بلا بعض مقررات الدفعة`);
    const noPlan=activeStudentsOf(batch).filter(s=>!getExplicitStudentPlan(s));
    if(noPlan.length)list.push(`${trainees(noPlan.length)} بلا مسار محدد (QBA أو QASP-S)`);
    return list;
  }

  // ── list
  async function loadLessons(){
    try{const data=await cwApi('');lessons=data.lessons||[];lessonTemplates=data.templates||[];assessmentTemplates=data.assessmentTemplates||[];lessonError='';}
    catch(error){lessons=null;lessonError=error.message||'تعذر الاتصال';}
  }
  async function renderCohortsPage(){
    if(!host())return;
    draw();
    if(lessons===null){await loadLessons();if(document.getElementById('page-cohorts')?.classList.contains('active')&&view.name!=='new')draw();}
  }
  function draw(){
    if(view.name==='detail'&&offeringsOf(view.batch).length+activeStudentsOf(view.batch).length===0)view={name:'list',batch:''};
    host().innerHTML=view.name==='new'?newMarkup():view.name==='detail'?detailMarkup(view.batch):listMarkup();
    if(view.name==='new')refreshPreview();
  }
  function open(name,batch=''){view={name,batch};draw();window.scrollTo?.({top:0});}
  function listMarkup(){
    const order={now:0,next:1,unset:2,done:3};
    const rows=cohortBatches().map(batch=>{
      const terms=termsOf(batch),current=terms.find(t=>t.state==='now')||terms.find(t=>t.state==='next'),list=activeStudentsOf(batch);
      return {batch,terms,current,list,state:current?.state||(terms.some(t=>t.state==='done')?'done':'unset'),needs:needsOf(batch)};
    }).sort((a,b)=>order[a.state]-order[b.state]||String(b.batch).localeCompare(String(a.batch),'ar',{numeric:true}));
    return `<div class="co-head"><div><h2>الدفعات</h2><p>المقررات ثابتة. كل دفعة جديدة تأخذها كاملة، وكل متدرب تضيفينه ينزل له مقررات مساره.</p></div><button class="btn btn-primary" onclick="SulukeraCohorts.open('new')">دفعة جديدة</button></div>
    ${rows.length?`<div class="co-grid">${rows.map(row=>{
      const qba=row.list.filter(s=>getExplicitStudentPlan(s)==='QBA').length,qasp=row.list.filter(s=>getExplicitStudentPlan(s)==='QASP-S').length;
      return `<button type="button" class="co-card" onclick="SulukeraCohorts.open('detail',${js(row.batch)})">
        <span class="co-card-top"><strong>${esc(row.batch)}</strong>${badge(row.state)}</span>
        ${KNOWN_LABELS[String(row.batch).toUpperCase()]?`<small>${KNOWN_LABELS[String(row.batch).toUpperCase()]}</small>`:''}
        <span class="co-line">${row.current?`الفصل ${TERM_NAMES[row.current.no]||row.current.no}، ${row.current.state==='now'?`ينتهي ${fmt(row.current.endDate)}`:`يبدأ ${fmt(row.current.startDate)}`}`:row.state==='done'?'انتهت كل الفصول المحددة':'لم تُحدد تواريخ الفصول'}</span>
        <span class="co-line">${trainees(row.list.length)}${row.list.length?` (${[qba?`<bdi>QBA: ${qba}</bdi>`:'',qasp?`<bdi>QASP-S: ${qasp}</bdi>`:''].filter(Boolean).join('، ')||'بلا مسار'})`:''}</span>
        <span class="co-need ${row.needs.length?'':'is-ok'}">${row.needs.length?`${row.needs.length===1?'أمر واحد يحتاج':row.needs.length+' أمور تحتاج'} متابعة`:'لا شيء ناقص الآن'}</span>
      </button>`;}).join('')}</div>`:'<div class="co-empty">لا توجد دفعات بعد. ابدئي بـ«دفعة جديدة».</div>'}
    ${lessonError?`<p class="co-note">تعذر فحص المحاضرات والتسجيلات: ${esc(lessonError)}</p>`:''}`;
  }

  // ── new cohort
  const abaTracks=()=>programsData.flatMap(p=>p.tracks.map(t=>({program:p,track:t,plan:singleAcademicPlan(t.name)}))).filter(row=>row.plan&&!isProfessionalProgramName(row.program.name));
  function nextSunday(){let date=today();while(new Date(date+'T00:00:00Z').getUTCDay()!==0)date=addDays(date,1);return date;}
  function suggestedStart(){const jan='2027-01-03';return today()<=jan&&!cohortBatches().some(b=>offeringsOf(b).some(s=>s.cohortManaged&&s.startDate===jan))?jan:nextSunday();}
  function newMarkup(){
    const tracks=abaTracks(),start=suggestedStart(),withLecturers=cohortBatches().filter(b=>offeringsOf(b).some(s=>s.lecturerUserId));
    return `<div class="co-head"><div><button class="co-back" onclick="SulukeraCohorts.open('list')">الدفعات</button><h2>دفعة جديدة</h2><p>تُنشأ المقررات والفصول كلها مرة واحدة. لا يتغير شيء في الدفعات الموجودة.</p></div></div>
    <div class="co-form"><section class="co-panel">
      <label>اسم الدفعة<input id="coName" type="text" placeholder="دفعة 13" maxlength="40" autocomplete="off"></label>
      <label>بداية الفصل الأول<input id="coStart" type="date" value="${start}" onchange="SulukeraCohorts.resetTerms()"></label>
      <fieldset><legend>المسارات</legend>${tracks.length?tracks.map((row,i)=>`<label class="co-check"><input type="checkbox" class="co-track" value="${i}" checked> ${esc(row.track.name)}<small>${row.plan==='QBA'?'18 مقررًا في 6 فصول':'12 مقررًا في 4 فصول'}</small></label>`).join(''):'<p class="co-note">لا يوجد مسار QBA أو QASP-S. أضيفيه أولًا من «البرامج والمسارات».</p>'}</fieldset>
      <label>المحاضرون<select id="coLecturers" onchange="SulukeraCohorts.refreshPreview()"><option value="">أحددهم لاحقًا</option>${withLecturers.map(b=>`<option value="${esc(b)}">مثل ${esc(b)}</option>`).join('')}</select></label>
      <button class="btn btn-primary" id="coCreate" onclick="SulukeraCohorts.create()" ${tracks.length?'':'disabled'}>إنشاء الدفعة</button>
    </section><section class="co-panel"><h3>الفصول والمقررات</h3><p class="co-note">التواريخ مقترحة: 4 أسابيع دراسة، ثم أسبوع اختبارات، ثم أسبوع إجازة. يمكنك تغييرها.</p><div id="coPreview"></div></section></div>`;
  }
  function readTerms(){return [...document.querySelectorAll('.co-term-row')].map(row=>({no:Number(row.dataset.no),startDate:row.querySelector('.co-ts').value,endDate:row.querySelector('.co-te').value}));}
  function lecturersFrom(batch){return batch?Object.fromEntries(offeringsOf(batch).filter(s=>s.lecturerUserId).map(s=>[s.courseKey,s.lecturerUserId])):{};}
  function resetTerms(){const start=document.getElementById('coStart').value;if(start)refreshPreview(planTerms(start));}
  function refreshPreview(terms){
    const box=document.getElementById('coPreview');if(!box)return;
    const rows=terms||(readTerms().length?readTerms():planTerms(document.getElementById('coStart').value)),template=effectiveCurriculumTemplate(),lecturers=lecturersFrom(document.getElementById('coLecturers').value);
    box.innerHTML=rows.map(term=>`<div class="co-term-row" data-no="${term.no}"><div class="co-term-title"><strong>الفصل ${TERM_NAMES[term.no]}</strong>${FIXED_COURSES.some((c,i)=>courseTerm(template,c,i)===term.no&&c.eligiblePlans.includes('QASP-S'))?'':'<small>QBA فقط</small>'}</div>
      <div class="co-dates"><label>من<input type="date" class="co-ts" value="${term.startDate}"></label><label>إلى<input type="date" class="co-te" value="${term.endDate}"></label></div>
      <ul>${FIXED_COURSES.filter((c,i)=>courseTerm(template,c,i)===term.no).map(c=>`<li>${esc(c.name)}${lecturers[c.key]?` <small>${esc(getLecturerName(lecturers[c.key]))}</small>`:''}</li>`).join('')}</ul></div>`).join('');
  }
  async function create(){
    const name=document.getElementById('coName').value.trim().replace(/\s+/g,' '),terms=readTerms(),tracks=abaTracks(),chosen=[...document.querySelectorAll('.co-track:checked')].map(box=>tracks[Number(box.value)]);
    if(!name)return showToast('⚠️ اكتبي اسم الدفعة');
    if(!chosen.length)return showToast('⚠️ اختاري مسارًا واحدًا على الأقل');
    const problem=validateTerms(terms);if(problem)return showToast('⚠️ '+problem,4200);
    if(!confirm(`إنشاء «${name}»؟\n\nتبدأ ${weekday(terms[0].startDate)} ${fmt(terms[0].startDate)}\n${FIXED_COURSES.length} مقررًا في ${terms.length} فصول\nالمسارات: ${chosen.map(row=>row.track.name).join('، ')}`))return;
    const button=document.getElementById('coCreate');button.disabled=true;
    try{
      const snap=await fbRef('/').get(),live=snap.exists()?snap.val():{};
      if(nameUsed(name,live))throw Object.assign(new Error('COHORT_EXISTS'),{userMessage:`«${name}» موجودة مسبقًا. لم يتغير شيء.`});
      const updates=buildCohortUpdates({name,terms,trackPaths:chosen.map(row=>`${row.program.id}/tracks/${row.track.id}`),courses:FIXED_COURSES,template:{...defaultCurriculumTemplate(),...(live.curriculumTemplate||{})},lecturers:lecturersFrom(document.getElementById('coLecturers').value),by:currentUser?.username||'admin'});
      assertOnlyNew(updates,live);
      await fbRef('/').update(updates);
    }catch(error){console.error('Create cohort error:',error);button.disabled=false;return showToast('⚠️ '+(error.userMessage||'لم تُنشأ الدفعة، ولم يتغير شيء. حاولي مرة أخرى.'),5200);}
    await loadAllFromFirebase();
    open('detail',name);showToast(`✅ تم إنشاء «${name}» بمقرراتها وفصولها`,4200);
  }

  // ── cohort detail
  function lessonDots(item){
    if(!lessons)return '<span class="co-muted">—</span>';
    const list=lessonsOf(item._fbKey);
    return `<span class="co-dots">${[1,2,3,4].map(week=>{const l=list.find(x=>x.week===week),state=!l?'none':l.recording_url?'rec':'set',text=!l?'غير مجهزة':l.recording_url?'التسجيل موجود':'مجهزة، بلا تسجيل';return `<i class="is-${state}" title="المحاضرة ${week}: ${text}" aria-label="المحاضرة ${week}: ${text}">${week}</i>`;}).join('')}</span>`;
  }
  function sourceFor(courseKey,batch){
    return subjects.filter(s=>s.courseKey===courseKey&&!sameBatchName(s.batch,batch)&&lessonsOf(s._fbKey).length)
      .sort((a,b)=>Math.max(...lessonsOf(b._fbKey).map(l=>Date.parse(l.opens_at)||0))-Math.max(...lessonsOf(a._fbKey).map(l=>Date.parse(l.opens_at)||0)))[0]||null;
  }
  const examOf=subjectKey=>Object.entries(examSchedulesData||{}).map(([key,exam])=>({key,...exam})).filter(exam=>exam.subjectKey===subjectKey).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')))[0]||null;
  function examProblem(row,startDate,endDate,old){
    if(!row.examDate)return old?`لحذف موعد اختبار «${row.name}» استخدم صفحة «الاختبارات»`:'';
    if(old&&old.date===row.examDate&&String(old.startTime).slice(0,5)===row.examStart&&String(old.endTime).slice(0,5)===row.examEnd)return '';
    if(row.examDate<startDate||row.examDate>endDate)return `تاريخ اختبار «${row.name}» خارج تواريخ الفصل`;
    if(!row.examStart||!row.examEnd||row.examEnd<=row.examStart)return `وقت اختبار «${row.name}» غير مكتمل أو نهايته قبل بدايته`;
    return '';
  }
  // Writes only what changed; an exam that already has questions keeps its key, so they stay attached.
  function examUpdates(rows,batch,termNo,lecturerOf,now=new Date().toISOString()){
    const updates={};
    rows.filter(row=>row.examDate).forEach(row=>{
      const old=examOf(row.key);
      if(old&&old.date===row.examDate&&String(old.startTime).slice(0,5)===row.examStart&&String(old.endTime).slice(0,5)===row.examEnd)return;
      const path=`examSchedules/${old?.key||'exam_'+row.key}`,subject=subjects.find(s=>s._fbKey===row.key)||{};
      const values={date:row.examDate,startTime:row.examStart,endTime:row.examEnd,updatedAt:now,...(old?{}:{batch,subjectKey:row.key,courseKey:subject.courseKey||'',subjectName:row.name,lecturerName:lecturerOf(row.key)||'',termLabel:`الفصل ${TERM_NAMES[termNo]||termNo}`,published:true,source:'cohort',createdAt:now})};
      Object.entries(values).forEach(([field,value])=>{updates[`${path}/${field}`]=value;});
    });
    return updates;
  }
  function slotMarkup(item,managed){
    const slot=slotOf(item._fbKey)||{},exam=examOf(item._fbKey)||{},time=value=>String(value||'').slice(0,5);
    if(!managed)return `<span class="co-slot co-muted">${slot.day?`${esc(slot.day)}، ${esc(time(slot.timeStart))} إلى ${esc(time(slot.timeEnd))}${meetingId(slot.room)?'':'، بلا رابط Zoom'}`:'بلا موعد في الجدول'}</span>`;
    return `<div class="co-slot" data-key="${esc(item._fbKey)}" data-name="${esc(item.name)}"><label>اليوم<select data-f="day"><option value="">اختاري</option>${DAYS.slice(0,5).concat(slot.day&&!DAYS.slice(0,5).includes(slot.day)?[slot.day]:[]).map(d=>`<option ${d===slot.day?'selected':''}>${esc(d)}</option>`).join('')}</select></label>
      <label>من<input type="time" data-f="timeStart" value="${esc(time(slot.timeStart))}"></label><label>إلى<input type="time" data-f="timeEnd" value="${esc(time(slot.timeEnd))}"></label>
      <label class="co-slot-link">رابط Zoom<input type="url" dir="ltr" data-f="room" placeholder="https://us06web.zoom.us/j/..." value="${esc(slot.room||'')}"></label>
      <label class="co-exam">تاريخ الاختبار<input type="date" data-f="examDate" value="${esc(exam.date||'')}"></label><label>من<input type="time" data-f="examStart" value="${esc(time(exam.startTime)||'18:00')}"></label><label>إلى<input type="time" data-f="examEnd" value="${esc(time(exam.endTime)||'22:00')}"></label></div>`;
  }
  function detailMarkup(batch){
    const managed=isManaged(batch),terms=termsOf(batch),list=activeStudentsOf(batch),needs=needsOf(batch),missing=missingEnrollments(batch),lecturers=users.filter(u=>u.role==='lecturer');
    const focus=terms.find(t=>t.state==='now')||terms.find(t=>t.state==='next');
    return `<div class="co-head"><div><button class="co-back" onclick="SulukeraCohorts.open('list')">الدفعات</button><h2>${esc(batch)}</h2><p>${terms.length&&terms[0].startDate?`${terms[0].startDate<=today()?'بدأت':'تبدأ'} ${fmt(terms[0].startDate)}، `:''}${trainees(list.length)}</p></div>
      <div class="co-actions"><button class="btn btn-primary" onclick="SulukeraCohorts.addTrainee(${js(batch)},'QASP-S')">إضافة متدرب QASP-S</button><button class="btn btn-primary" onclick="SulukeraCohorts.addTrainee(${js(batch)},'QBA')">إضافة متدرب QBA</button></div></div>
    ${needs.length?`<section class="co-panel co-needs"><h3>يحتاج متابعة</h3><ul>${needs.map(n=>`<li>${esc(n)}</li>`).join('')}</ul>${missing.length?`<button class="btn btn-sm" onclick="SulukeraCohorts.fillEnrollments(${js(batch)})">إضافة المقررات الناقصة للمتدربين</button>`:''}</section>`:''}
    ${managed?'':'<p class="co-note">دفعة سابقة: تُعرض هنا للمتابعة فقط. تعديل المحاضرين والتواريخ من «الخطط الدراسية».</p>'}
    <section class="co-panel"><h3>الفصول والمقررات</h3>${terms.length?terms.map(term=>{
      const ready=term.items.every(item=>lessonsOf(item._fbKey).length>=4),canCopy=managed&&lessons&&!ready&&term.items.some(item=>lessonsOf(item._fbKey).length<4&&sourceFor(item.courseKey,batch));
      return `<details class="co-term" ${term===focus?'open':''}><summary><strong>الفصل ${TERM_NAMES[term.no]||'غير محدد'}</strong>${badge(term.state)}<span>${term.startDate?`${fmt(term.startDate)} إلى ${fmt(term.endDate)}`:''}</span></summary>
        <div class="co-courses"><div class="co-course co-course-head"><span>المقرر</span><span>المحاضر</span><span>المحاضرات</span><span>المتدربون</span></div>${term.items.map(item=>`<div class="co-course"><span class="co-course-name">${esc(item.name)}</span>
          <span data-label="المحاضر">${managed?`<select class="co-lecturer" data-key="${esc(item._fbKey)}" aria-label="محاضر ${esc(item.name)}"><option value="">بلا محاضر</option>${lecturers.map(u=>`<option value="${esc(u.username)}" ${u.username===item.lecturerUserId?'selected':''}>${esc(u.name)}</option>`).join('')}</select>`:esc(getLecturerName(item.lecturerUserId))}</span>
          <span data-label="المحاضرات">${lessonDots(item)}</span><span data-label="المتدربون">${getSubjectStudentIdxs(subjects[item.idx]).length}</span>${slotMarkup(item,managed)}</div>`).join('')}</div>
        ${managed?`<div class="co-term-foot" data-term="${esc(term.key)}"><label>من<input type="date" class="co-ts" value="${term.startDate}"></label><label>إلى<input type="date" class="co-te" value="${term.endDate}"></label><button class="btn btn-sm btn-primary" onclick="SulukeraCohorts.saveTerm(${js(batch)},${term.no},this)">حفظ الفصل</button>${canCopy?`<button class="btn btn-sm" onclick="SulukeraCohorts.copyLessons(${js(batch)},${term.no},this)">تجهيز المحاضرات والواجبات</button>`:''}</div>`:''}</details>`;}).join(''):'<p class="co-note">لا توجد مقررات لهذه الدفعة.</p>'}
      ${lessons?'<p class="co-legend"><i class="is-none">1</i> غير مجهزة <i class="is-set">1</i> مجهزة بلا تسجيل <i class="is-rec">1</i> التسجيل موجود</p>':lessonError?`<p class="co-note">تعذر فحص المحاضرات: ${esc(lessonError)}</p>`:'<p class="co-note">جاري فحص المحاضرات...</p>'}</section>
    <section class="co-panel"><h3>المتدربون</h3>${list.length?`<div class="co-people">${list.map(s=>`<button type="button" onclick="openStudentProfile(${s.idx})"><strong>${esc(getStudentFullName(s))}</strong><span>${esc(s.id)}</span><span>${esc(getExplicitStudentPlan(s)||'بلا مسار')}</span><span>${getStudentEnrollmentRecords(s.idx).length} مقررًا</span></button>`).join('')}</div>`:'<p class="co-note">لا يوجد متدربون بعد. أضيفي أول متدرب، وتنزل له مقررات مساره تلقائيًا.</p>'}</section>
    ${managed&&!students.some(s=>sameBatchName(s.batch,batch))?`<button class="co-danger" onclick="SulukeraCohorts.removeEmpty(${js(batch)})">حذف هذه الدفعة الفارغة</button>`:''}`;
  }
  function addTrainee(batch,plan){
    const candidates=abaTracks().filter(row=>row.plan===plan),row=candidates.find(r=>r.track.batches.some(b=>sameBatchName(b.name,batch)));
    if(!row)return showToast(`⚠️ «${batch}» غير مضافة لمسار ${plan}. أضيفيها من «البرامج والمسارات».`,4800);
    openStudentModal(-1);
    populateProgramSelect(row.program.name);updateTrackOptions(row.track.name);
    document.getElementById('stdTrack').value=row.track.name;
    updateBatchOptions(row.track.batches.find(b=>sameBatchName(b.name,batch)).name);
    document.getElementById('studentPlanType').value=plan;
    refreshStudentSubjectOptions(-1);refreshStudentCrossBatchOptions(-1);
  }
  async function saveTerm(batch,no,button){
    const term=termsOf(batch).find(t=>t.no===no),box=button.closest('.co-term'),startDate=box.querySelector('.co-ts').value,endDate=box.querySelector('.co-te').value;
    if(!isManaged(batch)||!term?.key)return;
    const problem=validateTerms(termsOf(batch).map(t=>t.no===no?{no,startDate,endDate}:t));if(problem)return showToast('⚠️ '+problem,4200);
    const rows=[...box.querySelectorAll('.co-slot[data-key]')].map(row=>({key:row.dataset.key,name:row.dataset.name,...Object.fromEntries([...row.querySelectorAll('[data-f]')].map(input=>[input.dataset.f,input.value.trim()]))}));
    const wrong=rows.map(slotProblem).find(Boolean);if(wrong)return showToast('⚠️ '+wrong,5200);
    const missing=rows.find(row=>!row.day&&slotOf(row.key));if(missing)return showToast(`⚠️ لحذف موعد «${missing.name}» استخدمي «الجدول الأكاديمي»`,4800);
    const badExam=rows.map(row=>examProblem(row,startDate,endDate,examOf(row.key))).find(Boolean);if(badExam)return showToast('⚠️ '+badExam,5200);
    const updates={[`semesters/${term.key}/startDate`]:startDate,[`semesters/${term.key}/endDate`]:endDate};
    term.items.forEach(item=>{updates[`subjects/${item._fbKey}/startDate`]=startDate;updates[`subjects/${item._fbKey}/endDate`]=endDate;});
    box.querySelectorAll('.co-lecturer').forEach(select=>{updates[`subjects/${select.dataset.key}/lecturerUserId`]=select.value||null;});
    // The weekly timetable keeps its own copy of the term dates.
    Object.entries(scheduleData.weekly||{}).forEach(([key,slot])=>{if(slot.semesterKey!==term.key)return;if(slot.termStartDate===term.startDate)updates[`schedule/weekly/${key}/termStartDate`]=startDate;updates[`schedule/weekly/${key}/termEndDate`]=endDate;});
    const lecturerOf=key=>box.querySelector(`.co-lecturer[data-key="${CSS.escape(key)}"]`)?.value||'',moved=new Set();
    rows.filter(row=>row.day).forEach((row,index)=>{
      const old=slotOf(row.key),path='schedule/weekly/'+(old?.key||'slot_'+row.key),values={day:row.day,timeStart:row.timeStart,timeEnd:row.timeEnd,subject:row.name,subjectKey:row.key,batch,lecturer:lecturerOf(row.key)?getLecturerName(lecturerOf(row.key)):'',room:row.room,active:true,semesterKey:term.key,termStartDate:old&&old.termStartDate!==term.startDate&&old.termStartDate>=startDate&&old.termStartDate<=endDate?old.termStartDate:startDate,termEndDate:endDate,...(old?.color?{}:{color:SLOT_COLORS[(Object.keys(scheduleData.weekly||{}).length+index)%SLOT_COLORS.length]})};
      Object.entries(values).forEach(([field,value])=>{updates[`${path}/${field}`]=value;});
      if(!old||old.day!==row.day||old.timeStart!==row.timeStart||startDate!==term.startDate)moved.add(row.key);
    });
    Object.assign(updates,examUpdates(rows,batch,no,key=>lecturerOf(key)?getLecturerName(lecturerOf(key)):''));
    button.disabled=true;
    try{await fbRef('/').update(updates);}catch(error){console.error(error);button.disabled=false;return showToast('⚠️ لم يتم الحفظ، ولم يتغير شيء.');}
    await loadAllFromFirebase();await loadLessons();
    const result=lessons?await alignLessons(rows,startDate,moved,button):{failed:lessonError};
    draw();showToast(result.failed?`⚠️ حُفظ الجدول، لكن لم تتحدث كل المحاضرات: ${result.failed}. اضغطي «حفظ الفصل» مرة أخرى.`:`✅ تم حفظ الفصل${result.done?`، وتحدثت مواعيد وروابط المحاضرات (${result.done})`:''}`,5200);
  }
  // Only lectures that have not started yet: past lectures, attempts and recordings stay as they are.
  function lessonChanges(rows,startDate,moved,now=Date.now()){
    return rows.filter(row=>row.day).flatMap(row=>lessonsOf(row.key).filter(l=>Date.parse(l.opens_at)>now&&!l.recording_url&&l.questions?.length).map(l=>{
      const window={opensAt:l.opens_at,closesAt:l.closes_at},next=moved.has(row.key)?timedWindow(window,startDate,row,l.week):window,zoomUrl=row.room||l.zoom_url||'';
      if(Date.parse(next.opensAt)===Date.parse(l.opens_at)&&zoomUrl===(l.zoom_url||''))return null;
      return {subjectKey:row.key,week:l.week,title:l.title,...next,zoomUrl,recordingUrl:'',pdfUrl:l.pdf_url||'',durationMinutes:Number(l.duration_minutes)||120,status:l.status,questions:l.questions};
    }).filter(Boolean));
  }
  async function alignLessons(rows,startDate,moved,button){
    const changes=lessonChanges(rows,startDate,moved);let done=0;
    for(const change of changes){try{button.textContent=`${done+1} من ${changes.length}`;await cwApi('/lesson',change);done++;}catch(error){return {done,failed:error.message};}}
    if(changes.length)await loadLessons();
    return {done};
  }
  async function fillEnrollments(batch){
    const missing=missingEnrollments(batch);if(!missing.length)return;
    try{
      const snap=await fbRef('enrollments').get(),pairs=new Set(Object.values(snap.exists()?snap.val():{}).map(e=>`${e.studentKey}|${e.subjectKey}`)),updates={};
      missing.forEach(({student,subject})=>{if(!pairs.has(`${student._fbKey}|${subject._fbKey}`))updates['enrollments/'+`enr_${student._fbKey}_${subject._fbKey}`.replace(/[.#$[\]]/g,'_')]={studentKey:student._fbKey,subjectKey:subject._fbKey,sourceType:'batch_plan',status:'active'};});
      if(Object.keys(updates).length)await fbRef('/').update(updates);
    }catch(error){console.error(error);return showToast('⚠️ لم يتم الحفظ، ولم يتغير شيء.');}
    await loadAllFromFirebase();draw();showToast('✅ أضيفت المقررات الناقصة');
  }
  // Homework, discussion prompt and file come from the previous cohort; day, time and Zoom come from this cohort's timetable; the recording stays empty.
  function lessonCopies(batch,no){
    const term=termsOf(batch).find(t=>t.no===no),result=[];
    for(const item of term?.items||[]){
      const source=sourceFor(item.courseKey,batch),slot=slotOf(item._fbKey);if(!source)continue;
      const sourceTerm=Object.values(semestersData||{}).find(t=>(t.subjects||[]).includes(source._fbKey)),sourceStart=source.startDate||sourceTerm?.startDate||'';
      for(const lesson of lessonsOf(source._fbKey)){
        if(lessonsOf(item._fbKey).some(l=>l.week===lesson.week))continue;
        const questions=lessonTemplates.find(t=>t.courseKey===item.courseKey&&t.week===lesson.week)?.questions||lesson.questions;
        if(!questions?.length)continue;
        const hasPrompt=assessmentTemplates.some(t=>t.course_key===item.courseKey&&t.week===lesson.week);
        result.push({subjectKey:item._fbKey,week:lesson.week,title:lesson.title,...timedWindow(lessonWindow(lesson,sourceStart,term.startDate,lesson.week),term.startDate,slot,lesson.week),zoomUrl:slot?.room||'',recordingUrl:'',pdfUrl:lesson.pdf_url||'',durationMinutes:slot&&slotMinutes(slot)||Number(lesson.duration_minutes)||120,status:'published',questions,...(hasPrompt?{}:{discussionPrompt:lesson.discussionPrompt||''})});
      }
    }
    return result;
  }
  async function copyLessons(batch,no,button){
    if(!isManaged(batch))return;
    button.disabled=true;await loadLessons();
    const copies=lessonCopies(batch,no);
    if(!lessons||!copies.length){button.disabled=false;return showToast(lessons?'لا توجد محاضرات سابقة لنسخها':'⚠️ تعذر قراءة المحاضرات. حاولي مرة أخرى.');}
    if(!confirm(`تجهيز ${copies.length} محاضرة لـ«${batch}»، الفصل ${TERM_NAMES[no]}؟\n\nتُنسخ: العنوان والواجب والمناقشة والملف من آخر دفعة، بمواعيد وروابط الجدول المحفوظ.\nيفتح كل واجب تلقائيًا في موعده.`)){button.disabled=false;return;}
    let done=0,failed='';
    for(const copy of copies){try{button.textContent=`${done+1} من ${copies.length}`;await cwApi('/lesson',copy);done++;}catch(error){failed=error.message;break;}}
    await loadLessons();draw();
    showToast(failed?`⚠️ جُهزت ${done} من ${copies.length}، ثم توقف: ${failed}`:`✅ جُهزت ${done} محاضرة`,5200);
  }
  async function removeEmpty(batch){
    if(!isManaged(batch)||!confirm(`حذف «${batch}»؟ لا يوجد فيها متدربون.`))return;
    try{
      const snap=await fbRef('/').get(),live=snap.exists()?snap.val():{},keys=new Set(Object.entries(live.subjects||{}).filter(([,s])=>s.cohortManaged===true&&sameBatchName(s.batch,batch)).map(([key])=>key));
      await loadLessons();
      const used=Object.values(live.students||{}).some(s=>sameBatchName(s.batch,batch))||[live.enrollments,live.grades].some(group=>Object.values(group||{}).some(item=>keys.has(item.subjectKey)))||!lessons||[...keys].some(key=>lessonsOf(key).length);
      if(used)return showToast('⚠️ لا يمكن الحذف: فيها متدربون أو درجات أو محاضرات مجهزة، أو تعذر التحقق من ذلك.',5200);
      const updates={};keys.forEach(key=>{updates['subjects/'+key]=null;});
      Object.entries(live.semesters||{}).forEach(([key,t])=>{if(t.cohortManaged===true&&(t.batches||[]).every(b=>sameBatchName(b,batch)))updates['semesters/'+key]=null;});
      Object.entries(live.programs||{}).forEach(([p,program])=>Object.entries(program.tracks||{}).forEach(([t,track])=>Object.entries(track.batches||{}).forEach(([b,item])=>{if(item.cohortManaged===true&&sameBatchName(item.name,batch))updates[`programs/${p}/tracks/${t}/batches/${b}`]=null;})));
      await fbRef('/').update(updates);
    }catch(error){console.error(error);return showToast('⚠️ تعذر الحذف، ولم يتغير شيء.');}
    await loadAllFromFirebase();open('list');showToast('✓ تم حذف الدفعة الفارغة');
  }

  if(typeof saveStudent==='function'){
    const save=saveStudent;
    root.saveStudent=async function(...args){const result=await save.apply(this,args);if(document.getElementById('page-cohorts')?.classList.contains('active'))draw();return result;};
  }
  root.renderCohortsPage=renderCohortsPage;
  // One line per cohort for the dashboard.
  const summary=()=>cohortBatches().map(batch=>{
    const needs=needsOf(batch),terms=termsOf(batch),current=terms.find(t=>t.state==='now')||terms.find(t=>t.state==='next');
    return {batch,state:current?.state||'',needs:needs.length,first:needs[0]||'',people:trainees(activeStudentsOf(batch).length),term:current?`الفصل ${TERM_NAMES[current.no]||current.no}، ${current.state==='now'?'ينتهي':'يبدأ'} ${fmt(current.state==='now'?current.endDate:current.startDate)}`:''};
  });
  // Fills the dashboard's cohort cards and follow-up rows; runs again once the lectures have been checked.
  function paintDashboard(data){
    if(data?.lessons){lessons=data.lessons;lessonTemplates=data.templates||[];assessmentTemplates=data.assessmentTemplates||[];lessonError='';}
    const page=document.getElementById('page-dashboard'),cards=page?.querySelector('[data-cohort-cards]'),tasks=page?.querySelector('[data-cohort-tasks]');if(!cards||!tasks)return;
    const rows=summary().filter(row=>row.state==='now'||row.state==='next'),go=row=>`onclick="navTo('cohorts',null);SulukeraCohorts.open('detail',${js(row.batch)})"`;
    cards.innerHTML=rows.length?`<div class="ah-cohorts">${rows.map(row=>`<button type="button" class="ah-cohort" ${go(row)}><span class="ah-cohort-name">${esc(row.batch)}</span><span>${esc(row.term)}</span><span>${esc(row.people)}</span></button>`).join('')}</div>`:'<p class="ah-empty">لا توجد دفعة جارية أو قادمة لها تواريخ محددة.</p>';
    tasks.innerHTML=rows.filter(row=>row.needs).map(row=>`<button type="button" class="ah-task is-warn" ${go(row)}><b>${row.needs}</b><span><strong>${esc(row.batch)}: ${row.state==='next'?'يلزم تجهيزها قبل البداية':'تحتاج متابعة'}</strong><small>${esc(row.first)}${row.needs>1?'، وغيرها':''}</small></span></button>`).join('');
  }
  // A new lecture starts from the timetable, so its date and link match what attendance and recordings look for.
  function lessonDefaults(subjectKey,week){
    const slot=slotOf(subjectKey),subject=subjects.find(s=>s._fbKey===subjectKey),startDate=Object.values(semestersData||{}).find(t=>(t.subjects||[]).includes(subjectKey))?.startDate||subject?.startDate;
    if(!slot?.day||!slot.timeStart||!startDate)return {};
    const opensAt=lectureStart(startDate,slot.day,String(slot.timeStart).slice(0,5),week);
    return {opensAt,closesAt:new Date(Date.parse(opensAt)+6*DAY).toISOString(),zoomUrl:meetingId(slot.room)?slot.room:''};
  }
  root.SulukeraCohorts={open,summary,lessonDefaults,paintDashboard,create,resetTerms,refreshPreview:()=>refreshPreview(),addTrainee,saveTerm,fillEnrollments,copyLessons,removeEmpty,_test:{planTerms,validateTerms,buildCohortUpdates,assertOnlyNew,nameUsed,lessonWindow,lessonCopies,lectureStart,timedWindow,slotProblem,lessonChanges,examProblem,examUpdates}};
})(window);
