/* Trainee home: what is still missing and personally reopened by the administration.
   It is rebuilt from live submissions on every visit, so an item leaves as soon as it is done. */
const remainingEscape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function remainingCourses({subjects=[],lessons=[],exams=[],gradeFor=()=>null,now=Date.now()}){
 const courses=new Map(),open=(from,to)=>now>=Date.parse(from)&&now<=Date.parse(to);
 const add=(key,name,task)=>{if(!courses.has(key))courses.set(key,{key,name,tasks:[]});courses.get(key).tasks.push(task);};
 for(const exam of exams){
  const attempts=exam.attempts||[],left=exam.unlimitedAttempts||attempts.length<exam.maxAttempts||attempts.some(a=>a.status==='in_progress');
  if(String(exam.subjectKey||'').startsWith('professional_')||!open(exam.opensAt,exam.closesAt)||!left||attempts.some(a=>a.status==='submitted')||Number(gradeFor(exam.subjectKey)?.exam)>0)continue;
  add(exam.subjectKey,exam.subjectName,{kind:'exam',id:exam.id,week:0,closesAt:exam.closesAt});
 }
 for(const lesson of [...lessons].sort((a,b)=>a.week-b.week)){
  if(!lesson.personalExtension||lesson.status!=='published'||!open(lesson.opens_at,lesson.closes_at))continue;
  const grade=gradeFor(lesson.subject_key)||{},score=field=>Number(grade['w'+lesson.week]?.[field]??grade['w'+lesson.week+'_'+field])||0;
  const task=(kind,extra)=>add(lesson.subject_key,subjects.find(s=>s.key===lesson.subject_key)?.name||'المقرر',{kind,id:lesson.id,week:lesson.week,closesAt:lesson.closes_at,...extra});
  if(!lesson.result&&!score('hw'))task('homework');
  if(lesson.discussionPrompt&&!lesson.discussion&&!score('disc'))task('discussion');
  const watched=Number(lesson.recordingProgress?.percent)||0,attended=score('attend');
  // Full attendance needs 80%; a partly watched recording stays listed until then.
  if(lesson.recording_url&&lesson.recordedAttendanceQuestionsRequired===false&&watched<80&&attended<lesson.attendanceMax&&(!attended||watched))task('attendance',{watched});
 }
 return [...courses.values()].sort((a,b)=>a.key.localeCompare(b.key));
}
function remainingCount(n){return n===1?'بند واحد':n===2?'بندان':n<=10?n+' بنود':n+' بندًا';}
function remainingMarkup(courses){
 const tasks=courses.flatMap(c=>c.tasks),deadline=tasks.map(t=>t.closesAt).sort((a,b)=>Date.parse(a)-Date.parse(b))[0];
 const format=(at,options)=>new Intl.DateTimeFormat('ar-SA-u-nu-latn',{calendar:'gregory',timeZone:'Asia/Riyadh',...options}).format(new Date(at));
 const day=at=>format(at,{weekday:'long',day:'numeric',month:'long'}),time=at=>format(at,{hour:'numeric',minute:'2-digit'});
 const label=t=>({exam:'بدء الاختبار',homework:'حل الواجب',discussion:'كتابة المناقشة',attendance:t.watched?`متابعة التسجيل (${Math.floor(t.watched)}%)`:'مشاهدة التسجيل للحضور'})[t.kind];
 const button=t=>`<button type="button" class="rm-task${t.kind==='exam'?' rm-exam':''}" data-remaining-kind="${t.kind}" data-remaining-id="${remainingEscape(t.id)}">${label(t)}</button>`;
 const course=(c,i)=>{
  const weeks=[...new Set(c.tasks.map(t=>t.week))].sort((a,b)=>a-b),closes=c.tasks.map(t=>t.closesAt).sort((a,b)=>Date.parse(a)-Date.parse(b))[0];
  return `<details class="rm-course"${i?'':' open'}><summary><strong>${remainingEscape(c.name)}</strong><span>${remainingCount(c.tasks.length)}${day(closes)!==day(deadline)?' · حتى '+day(closes):''}</span></summary>${weeks.map(w=>`<div class="rm-row"><b>${w?'المحاضرة '+w:'الاختبار النهائي'}</b><div>${c.tasks.filter(t=>t.week===w).map(button).join('')}</div></div>`).join('')}</details>`;
 };
 return `<div class="rm-head"><div class="home-note-leaf" aria-hidden="true"><b>${format(deadline,{month:'long'})}</b><i>${format(deadline,{day:'numeric'})}</i></div><div><h2>المتبقي لإكمال مقرراتك: ${remainingCount(tasks.length)}</h2><p>متاح حتى ${day(deadline)}، الساعة ${time(deadline)} بتوقيت السعودية. يختفي كل بند من هنا بعد إكماله.</p></div></div>${courses.map(course).join('')}`;
}
let remainingEpoch=0,remainingTarget=null;
function remainingExpected(user,now=Date.now()){
 return user?.role==='student'&&(user.data?.pendingExamNotice?.active===true||Object.values(user.data?.homeworkExtensions||{}).some(e=>Date.parse(e?.closesAt)>now));
}
async function renderStudentRemaining(){
 const epoch=++remainingEpoch,user=currentUser;
 document.querySelector('[data-student-remaining]')?.remove();
 if(!remainingExpected(user)||user.data?.planType==='PROFESSIONAL'||String(user.data?.batch||'').startsWith('PRO')||activeSecureAttempt)return;
 let html;
 try{
  const [coursework,exams]=await Promise.all([cwApi(''),secureExamRequest('/student/exams')]);
  const courses=remainingCourses({subjects:coursework.subjects,lessons:coursework.lessons,exams:exams.exams,gradeFor:key=>getGrade_data(user.fbKey,key)});
  if(!courses.length)return;
  html=remainingMarkup(courses);
 }catch(error){console.error('student remaining',error);html='<p class="rm-error">تعذر تحميل قائمة المتبقي. <button type="button" class="rm-task" data-remaining-retry>إعادة المحاولة</button></p>';}
 if(epoch!==remainingEpoch||currentUser!==user||currentAppTab!=='home'||activeSecureAttempt)return;
 const box=document.createElement('section');box.className='rm-panel';box.dataset.studentRemaining='';box.setAttribute('aria-label','المتبقي لإكمال المقررات');box.innerHTML=html;
 box.onclick=event=>{
  const button=event.target.closest('button');if(!button)return;
  if('remainingRetry' in button.dataset)return void renderStudentRemaining();
  const {remainingKind:kind,remainingId:id}=button.dataset;
  if(kind==='exam')return switchAppTab('exams',getAppTabButtonById('exams'));
  remainingTarget={kind,id};switchAppTab('courses',getAppTabButtonById('courses'));
 };
 document.getElementById('mainContent').prepend(box);
}
// The course page loads its own data first; only then is the chosen task opened there.
function openRemainingTarget(){
 const target=remainingTarget;remainingTarget=null;
 if(!target||currentAppTab!=='courses')return;
 const card=document.querySelector(`[data-lesson="${CSS.escape(target.id)}"]`);if(!card)return;
 card.closest('details')?.setAttribute('open','');
 if(target.kind==='homework')return void cwSolve(target.id);
 if(target.kind==='attendance'){card.scrollIntoView({block:'start'});return void cwOpenRecording(target.id);}
 const discussion=card.querySelector('.cw-student-discussion');discussion?.setAttribute('open','');
 (discussion||card).scrollIntoView({block:'center'});discussion?.querySelector('textarea')?.focus({preventScroll:true});
}
if(typeof renderStudentHomeTab==='function'){
 const homeBeforeRemaining=renderStudentHomeTab;renderStudentHomeTab=function(...args){const result=homeBeforeRemaining.apply(this,args);void renderStudentRemaining();return result;};
 const courseworkBeforeRemaining=renderAcademicCoursework;renderAcademicCoursework=async function(...args){const result=await courseworkBeforeRemaining.apply(this,args);openRemainingTarget();return result;};
}
