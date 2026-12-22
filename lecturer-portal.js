/* Lecturer portal, view only: timetable and Zoom, lecture files, own trainees and their grades. Grades are entered by the administration. */
(()=>{'use strict';
  const isLecturer=()=>currentUser?.role==='lecturer',host=()=>document.getElementById('mainContent');
  const esc=v=>escapeHtml(v),safe=v=>{try{const u=new URL(String(v||''));return ['http:','https:'].includes(u.protocol)?esc(u.href):'';}catch{return '';}};
  const link=(label,url,cls='')=>safe(url)?`<a class="lp-link ${cls}" href="${safe(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`:'';
  const riyadh=(v,o)=>new Intl.DateTimeFormat('ar-SA-u-nu-latn-ca-gregory',{...o,timeZone:'Asia/Riyadh'}).format(new Date(v));
  const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Riyadh'}),clean=v=>String(v||'').slice(0,10).replace(/\//g,'-');
  const count=n=>n===0?'لا يوجد متدربون':n===1?'متدرب واحد':n===2?'متدربان':n<=10?`${n} متدربين`:`${n} متدربًا`;
  const P=window.SulukeraPosters;
  let asked=[],answers={};
  let view='',lessons=null,failed=false,loadedFor=null;
  function period(s){const term=Object.values(dbData.semesters||{}).find(t=>(t.subjects||[]).includes(s.key));return {start:clean(s.startDate||term?.startDate),end:clean(s.endDate||term?.endDate)};}
  function mine(){
    return getLecturerSubjects(true).map(s=>{const p=period(s),t=today();return {...s,...p,rank:p.end&&p.end<t?2:p.start&&p.start>t?1:0};}).sort((a,b)=>a.rank-b.rank||(a.rank===2?b.end.localeCompare(a.end):a.start.localeCompare(b.start))||String(a.name).localeCompare(String(b.name),'ar'));
  }
  const status=s=>s.rank===2?'انتهى':s.rank===1?`يبدأ ${riyadh(s.start+'T12:00:00Z',{day:'numeric',month:'long'})}`:'جارٍ الآن';
  function card(s){
    return `<button type="button" class="lp-course" data-course="${esc(s.key)}" aria-label="${esc(`${s.name}، ${s.batch||''}، ${status(s)}`)}">${P?P.poster(P.find(s.name,s.courseKey),SulukeraAcademicPolicy.subjectSemester(s),s.name):`<strong>${esc(s.name)}</strong>`}<span>${esc([s.batch,count(getSubjectStudents(s.key).length)].filter(Boolean).join('، '))}</span><span>${status(s)}</span></button>`;
  }
  function slotRow(slot){return `<div class="lp-row"><div><strong>${esc(slot.subject||'')}</strong><span>${esc([slot.day,slot.timeStart&&`${to12h(slot.timeStart)} إلى ${to12h(slot.timeEnd||'')}`,slot.batch].filter(Boolean).join('، '))}</span></div>${link('دخول Zoom',slot.room,'is-main')||'<span class="lp-muted">لم يُضف الرابط بعد</span>'}</div>`;}
  function home(){
    const list=mine(),slots=getLecturerScheduleSlots(),next=getNextUpcomingSlot(slots.filter(s=>clean(s.termStartDate)<=today()))||slots[0],now=list.filter(s=>s.rank===0),shown=now.length?now:list.filter(s=>s.rank===1);
    host().innerHTML=`<div class="lp"><h1>أهلًا، ${esc(currentUser.data?.name||'')}</h1>
      <section class="lp-next"><div><span>المحاضرة القادمة</span><h2>${next?esc(next.subject):'لا توجد محاضرة في الجدول'}</h2>${next?`<p>${esc([next.day,to12h(next.timeStart||''),next.batch].filter(Boolean).join('، '))}</p>`:'<p>تظهر هنا بعد أن تعتمد الإدارة الجدول.</p>'}</div>${next?link('دخول Zoom',next.room,'is-main')||'<span>لم يُضف الرابط بعد</span>':''}</section>
      <section data-asked hidden></section>
      <section><h2>${now.length?'المقررات الجارية':'المقررات القادمة'}</h2>${shown.length?`<div class="lp-courses">${shown.map(card).join('')}</div>`:'<p class="lp-muted">لا توجد مقررات جارية أو قادمة.</p>'}</section>
      <section><h2>جدولي الأسبوعي</h2>${slots.length?slots.map(slotRow).join(''):'<p class="lp-muted">لا يوجد جدول معتمد حاليًا.</p>'}</section></div>`;
    bind();void questions();
  }
  // Questions the administration forwarded. The answer goes back to the administration, which sends it to the trainee.
  const KINDS={content:'المحتوى العلمي',homework:'الواجب',access:'الرابط أو التسجيل',other:'أمر آخر'};
  async function questions(){
    const owner=currentUser;
    try{const data=await secureExamRequest('/inquiries');if(owner!==currentUser)return;asked=data.inquiries||[];paintQuestions();}catch(e){console.warn('inquiries',e.message);}
  }
  function paintQuestions(){
    const box=host().querySelector('[data-asked]');if(!box)return;box.hidden=!asked.length;
    box.innerHTML=!asked.length?'':`<h2>أسئلة بانتظار ردك</h2>${asked.map(q=>`<form class="lp-ask" data-ask="${esc(q.id)}"><p class="lp-muted">${esc([q.studentName,q.subjectName,q.lecture?`المحاضرة ${q.lecture}`:'',q.batch,KINDS[q.kind]].filter(Boolean).join('، '))}</p><p class="lp-question">${esc(q.question)}</p>${q.clarification?`<p class="lp-muted">الرد السابق</p><p class="lp-question">${esc(q.reply)}</p><p class="lp-muted">يحتاج المتدرب توضيحًا</p><p class="lp-question">${esc(q.clarification)}</p>`:''}${q.note?`<p class="lp-note">ملاحظة الإدارة: ${esc(q.note)}</p>`:''}<label>ردك<textarea rows="5" maxlength="4000" required>${esc(answers[q.id]??q.draft??'')}</textarea></label><p class="lp-error" role="alert"></p><button class="lp-link is-main">إرسال الرد إلى الإدارة</button></form>`).join('')}<p class="lp-muted">تراجع الإدارة الرد ثم ترسله إلى المتدرب.</p>`;
    box.querySelectorAll('[data-ask]').forEach(form=>{const q=asked.find(x=>x.id===form.dataset.ask),area=form.querySelector('textarea'),send=form.querySelector('button'),error=form.querySelector('.lp-error');area.oninput=()=>{answers[q.id]=area.value;};form.onsubmit=async event=>{
      event.preventDefault();if(send.disabled)return;send.disabled=true;error.textContent='';const owner=currentUser;
      try{const data=await secureExamRequest('/inquiries/draft',{method:'POST',body:JSON.stringify({id:q.id,version:q.version,text:area.value})});if(owner!==currentUser)return;delete answers[q.id];asked=data.inquiries||[];paintQuestions();toast('وصل ردك إلى الإدارة');}
      catch(e){console.error(e);if(['INQUIRY_CHANGED','INQUIRY_NOT_FOUND'].includes(e.message))error.textContent='لم يعد هذا السؤال بانتظار ردك. حدّث الصفحة.';else error.textContent='تعذر الإرسال. تحقق من الاتصال ثم حاول مرة أخرى.';send.disabled=false;}
    };});
  }
  function courses(){
    if(view)return course();
    const list=mine(),groups=[['الجارية',0],['القادمة',1],['المنتهية',2]].map(([t,r])=>[t,list.filter(s=>s.rank===r)]).filter(([,l])=>l.length);
    host().innerHTML=`<div class="lp"><h1>مقرراتي</h1>${groups.map(([t,l])=>`<section><h2>${t}</h2><div class="lp-courses">${l.map(card).join('')}</div></section>`).join('')||'<p class="lp-muted">لا توجد مقررات مسندة إلى حسابك بعد.</p>'}</div>`;
    bind();
  }
  function bind(){host().querySelectorAll('[data-course]').forEach(b=>b.onclick=()=>{view=b.dataset.course;switchAppTab('courses',getAppTabButtonById('courses'));scrollTo({top:0});});}
  const part=(g,w,k)=>{const v=g?.[w]?.[k]??g?.[`${w}_${k}`];return v===undefined||v===null||v===''?null:Number(v);};
  function gradeTable(s){
    const people=getSubjectStudents(s.key).sort((a,b)=>getStudentDisplayName(a).localeCompare(getStudentDisplayName(b),'ar'));if(!people.length)return '<p class="lp-muted">لا يوجد متدربون في هذا المقرر بعد.</p>';
    const total=(g,k)=>{const v=['w1','w2','w3','w4'].map(w=>part(g,w,k)).filter(v=>v!==null);return v.length?Math.round(v.reduce((a,b)=>a+b,0)*100)/100:null;},show=v=>v===null?'<span class="lp-muted">لم تُرصد</span>':v;
    return `<div class="lp-scroll"><table class="lp-table"><thead><tr><th>المتدرب</th><th>الحضور<small>من ${settings.attend*4}</small></th><th>الواجبات<small>من ${settings.hw*4}</small></th><th>المناقشات<small>من ${settings.disc*4}</small></th><th>الاختبار<small>من ${settings.exam}</small></th><th>المجموع<small>من 100</small></th></tr></thead><tbody>${people.map(p=>{const g=getGrade_data(p.fbKey,s.key);return `<tr><th scope="row">${esc(getStudentDisplayName(p))}</th><td>${show(total(g,'attend'))}</td><td>${show(total(g,'hw'))}</td><td>${show(total(g,'disc'))}</td><td>${show(isExamEntered(g)?Number(g.exam??g.exam_score):null)}</td><td><strong>${g?calcTotal(g):'—'}</strong></td></tr>`;}).join('')}</tbody></table></div>`;
  }
  function lectures(s){
    if(failed)return '<p class="lp-muted" role="alert">تعذر تحميل المحاضرات.</p><button type="button" class="lp-link" data-retry>إعادة المحاولة</button>';
    if(!lessons)return '<p class="lp-muted" role="status">جاري تحميل المحاضرات…</p>';
    const list=lessons.filter(l=>l.subject_key===s.key).sort((a,b)=>a.week-b.week);
    return list.length?list.map(l=>`<div class="lp-row"><div><strong>المحاضرة ${Number(l.week)}: ${esc(l.title||s.name)}</strong><span>${riyadh(l.opens_at,{weekday:'long',day:'numeric',month:'long',hour:'numeric',minute:'2-digit'})}</span></div><div class="lp-links">${[Date.parse(l.closes_at)>Date.now()&&!l.recording_url?link('دخول Zoom',l.zoom_url,'is-main'):'',link('السلايدز',l.pdf_url),link('التسجيل',l.recording_url)].join('')||'<span class="lp-muted">لم تُضف الملفات بعد</span>'}</div></div>`).join(''):'<p class="lp-muted">لم تُجهز محاضرات هذا المقرر بعد.</p>';
  }
  async function load(){
    if(lessons&&loadedFor===currentUser)return;
    const owner=currentUser;lessons=null;failed=false;
    try{const data=await cwApi('');if(owner!==currentUser)return;lessons=data.lessons||[];loadedFor=owner;}catch(e){console.error(e);if(owner!==currentUser)return;failed=true;}
    const box=host().querySelector('[data-lectures]');if(box&&currentAppTab==='courses')paintLectures(box);
  }
  function paintLectures(box){const s=mine().find(x=>x.key===view);if(!s)return;box.innerHTML=lectures(s);const again=box.querySelector('[data-retry]');if(again)again.onclick=()=>{loadedFor=null;lessons=null;failed=false;box.innerHTML=lectures(s);load();};}
  function course(){
    const s=mine().find(x=>x.key===view);if(!s){view='';return courses();}
    host().innerHTML=`<div class="lp"><button type="button" class="lp-back">كل المقررات</button><h1>${esc(s.name)}</h1><p class="lp-muted">${esc([s.batch,count(getSubjectStudents(s.key).length),status(s)].filter(Boolean).join('، '))}</p>
      <section><h2>المحاضرات والسلايدز</h2><div data-lectures>${lectures(s)}</div></section>
      <section><h2>المتدربون ودرجاتهم</h2>${gradeTable(s)}<p class="lp-muted">الدرجات للاطلاع، وتعديلها من الإدارة.</p></section></div>`;
    host().querySelector('.lp-back').onclick=()=>{view='';courses();scrollTo({top:0});};load();
  }
  const wrap=(name,fn)=>{const old=window[name];window[name]=function(...args){return isLecturer()?fn.apply(this,args):old?.apply(this,args);};};
  wrap('renderLecturerHomeTab',home);
  wrap('renderLecturerCoursesTab',courses);
  wrap('renderLecDashboard',courses);
  const readOnly=()=>toast('الدرجات للاطلاع فقط، وتعديلها من الإدارة.');
  ['saveGrades','approveStudentGradeReview','returnStudentGradeReview'].forEach(name=>wrap(name,readOnly));
  const tab=window.switchAppTab;
  window.switchAppTab=function(id,btn){if(isLecturer()){if(['grades','coursework'].includes(id)){id='courses';btn=getAppTabButtonById('courses');}if(id==='courses'&&btn&&currentAppTab==='courses')view='';else if(id!=='courses')view='';}return tab.call(this,id,btn);};
})();
