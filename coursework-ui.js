/* Academic coursework; all authorization and scoring are enforced by the worker. */
const CW_REFLECTION_QUESTIONS = [
  "اذكر ثلاثة موضوعات رئيسية تمت مناقشتها في المحاضرة",
  "اذكر أهم مفهوم أو معلومة جديدة تعلمتها من المحاضرة، واشرحها باختصار",
  "كيف يمكن تطبيق أحد المفاهيم التي تناولتها المحاضرة في الممارسة المهنية أو الحياة اليومية؟",
];
let cwData = null,
  cwSelectedSubject = "",
  cwReport = null,
  cwPreview = null,
  cwActiveLesson = null,
  cwQuestionCount = 0,
  cwRequestId = null;
const cwEscape = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const cwNotify = (v) =>
  typeof showToast === "function" ? showToast(v) : toast(v);
const cwHost = () =>
  document.getElementById("academicCourseworkContent") ||
  document.getElementById("mainContent");
const cwDate = (v) =>
  v
    ? new Date(v).toLocaleString("ar-SA-u-ca-gregory-nu-latn", { timeZone: "Asia/Riyadh", year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit' })
    : "لم يحدد";
const cwLocal = (v) =>
  v ? new Date(Date.parse(v) + 3 * 3600000).toISOString().slice(0, 16) : "";
const cwIso = (v) => (v ? `${v}:00+03:00` : "");
const cwName = (s) =>
  [s.firstName, s.midName, s.lastName].filter(Boolean).join(" ") ||
  s.name ||
  s.id ||
  s.key;
const cwLink = (url, label) =>
  /^https:\/\//i.test(url || "")
    ? `<a class="btn-out" style="display:inline-block" href="${cwEscape(url)}" target="_blank" rel="noopener">${label}</a>`
    : "";
// Drive stays private: open authorized course recordings inside the platform.
if(typeof document!=='undefined'&&typeof document.addEventListener==='function')document.addEventListener('click',event=>{
 const link=event.target.closest?.('a');if(!link||link.textContent.trim()!=='مشاهدة التسجيل')return;
 let url;try{url=new URL(link.href);}catch{return;}if(url.hostname!=='drive.google.com')return;
 const lesson=cwData?.lessons?.find(l=>l.recording_url===link.getAttribute('href'));if(!lesson)return;
 event.preventDefault();void cwOpenRecording(lesson.id);
});
async function cwOpenRecording(lessonId){
 try{
  const data=await cwApi('/recording/start',{lessonId}),overlay=document.createElement('dialog');let sequence=0,busy=false,timer=null,seeking=false;
  overlay.style.cssText='width:min(960px,94vw);border:1px solid #dae3f2;border-radius:20px;padding:24px;background:#fff;color:#14305b;';
  overlay.innerHTML='<header style="display:flex;justify-content:space-between;align-items:center;gap:16px"><h2 style="font-size:20px">'+cwEscape(data.title)+'</h2><button class="btn-out" type="button">إغلاق</button></header><video controls playsinline preload="metadata" style="display:block;width:100%;max-height:70vh;background:#071634;border-radius:14px" referrerpolicy="no-referrer"></video><section class="cw-watch-panel"><div><strong id="cwWatchPercent">'+Number(data.percent||0)+'%</strong><span id="cwWatchStatus">'+(Number(data.percent)>=80?'اكتملت مشاهدة الحضور':Number(data.percent)>=50?'حضور جزئي — تابع حتى 80%':'شاهد التسجيل ليُحتسب حضورك')+'</span></div><div class="cw-watch-progress"><i id="cwWatchBar" style="width:'+Number(data.percent||0)+'%"></i></div><small>80% حضور كامل · 50% حضور جزئي · يُحتسب الاستماع من تبويب آخر ما دام التسجيل قيد التشغيل · تحفظ النسبة تلقائيًا</small></section>';
  const video=overlay.querySelector('video'),update=progress=>{const percent=Number(progress.percent)||0;overlay.querySelector('#cwWatchPercent').textContent=percent+'%';overlay.querySelector('#cwWatchBar').style.width=percent+'%';overlay.querySelector('#cwWatchStatus').textContent=percent>=80?'اكتملت مشاهدة الحضور':percent>=50?'حضور جزئي — تابع حتى 80%':'شاهد التسجيل ليُحتسب حضورك';const lesson=cwData?.lessons?.find(l=>l.id===lessonId);if(lesson)lesson.recordingProgress={...(lesson.recordingProgress||{}),...progress};};
  const checkpoint=async()=>{if(busy||!data.runId||!overlay.isConnected)return;busy=true;try{update(await cwApi('/recording/checkpoint',{runId:data.runId,sequence:++sequence,position:video.currentTime||0,playing:!video.paused&&!video.ended,visible:document.visibilityState==='visible',seeking,rate:video.playbackRate||1}));}catch(error){console.error('recording checkpoint',error);}finally{busy=false;seeking=false;}};
  const onVisibility=()=>void checkpoint();document.addEventListener('visibilitychange',onVisibility);
  const close=()=>{void checkpoint();clearInterval(timer);document.removeEventListener('visibilitychange',onVisibility);video.pause();overlay.remove();};overlay.querySelector('button').onclick=close;overlay.addEventListener('cancel',event=>{event.preventDefault();close();});
  document.body.append(overlay);overlay.showModal();video.src=EXAM_API_BASE+data.mediaPath;video.addEventListener('loadedmetadata',()=>{if(Number(data.lastPosition)>0&&Number(data.lastPosition)<video.duration-2)video.currentTime=Number(data.lastPosition);});video.addEventListener('seeking',()=>{seeking=true;});video.addEventListener('play',()=>void checkpoint());video.addEventListener('pause',()=>void checkpoint());video.addEventListener('ended',()=>void checkpoint());video.addEventListener('error',()=>cwNotify('تعذر تشغيل التسجيل، يرجى إعادة فتحه أو التواصل مع الدعم.'));timer=setInterval(()=>void checkpoint(),2000);
 }catch(error){cwNotify(error.message);}
}
async function cwApi(path, body) {
  const user = firebase.auth().currentUser;
  if (!user) throw Error("انتهت جلسة الدخول");
  const response = await fetch(EXAM_API_BASE + "/coursework" + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + (await user.getIdToken()),
      "Content-Type": "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.error || "تعذر الاتصال");
  return data;
}
async function renderAcademicCoursework() {
  const host = cwHost();
  if (!host) return;
  host.innerHTML =
    '<div class="card"><div class="empty">جاري تحميل المحاضرات والواجبات...</div></div>';
  try {
    if(currentUser.role==='student'){try{await cwApi("/sync",{});}catch(error){console.error("coursework sync retry unavailable",error);}}
    cwData = await cwApi("");
    const role = currentUser.role,
      admin = role === "admin";
    if(role!=='student'){cwRenderCourseworkHome();return;}
    host.innerHTML = cwStudentCoursesMarkup();
  } catch (e) {
    host.innerHTML = `<div class="card"><div class="alert alert-warn">تعذر تحميل الواجبات. ${cwEscape(e.message)}</div><button class="btn" onclick="renderAcademicCoursework()">إعادة المحاولة</button></div>`;
  }
}
let cwHomeBatch='';
function cwRenderCourseworkHome(){
  const selected=cwData.subjects.find(s=>s.key===cwSelectedSubject);
  if(selected)cwHomeBatch=selected.batch;
  const batches=[...new Set(cwData.subjects.map(s=>s.batch))],options=cwData.subjects.filter(s=>s.batch===cwHomeBatch),lessons=selected?cwData.lessons.filter(l=>l.subject_key===selected.key):[],now=Date.now(),open=lessons.filter(l=>l.status==='published'&&Date.parse(l.opens_at)<=now&&Date.parse(l.closes_at)>=now).length;
  cwHost().innerHTML=`<div class="cw-report-shell cw-home-shell"><section class="cw-report-hero"><span class="cw-eyebrow">إدارة التعلّم</span><h2>المحاضرات والواجبات</h2><p>من إعداد المحاضرة إلى متابعة الحضور والتقييم، كل خطوة في مكانها.</p><div class="cw-report-selectors cw-home-selectors"><label>اختر الدفعة<select onchange="cwHomeBatch=this.value;cwSelectedSubject='';cwRenderCourseworkHome()"><option value="">— اختر الدفعة —</option>${batches.map(b=>`<option value="${cwEscape(b)}" ${b===cwHomeBatch?'selected':''}>${cwEscape(b)}</option>`).join('')}</select></label><label>اختر المقرر<select ${!cwHomeBatch?'disabled':''} onchange="cwSelectedSubject=this.value;cwRenderCourseworkHome()"><option value="">— اختر المقرر —</option>${options.map(s=>`<option value="${cwEscape(s.key)}" ${s.key===cwSelectedSubject?'selected':''}>${cwEscape(s.name)}</option>`).join('')}</select></label></div></section>${selected?`<div class="cw-report-kpis cw-home-kpis">${[[4,'محاضرات المقرر'],[lessons.length,'محاضرات معدّة'],[open,'واجبات متاحة الآن'],[lessons.filter(l=>l.status==='published'&&Date.parse(l.opens_at)>now).length,'واجبات قادمة']].map(([n,label])=>`<div><strong>${n}</strong><span>${label}</span></div>`).join('')}</div><section class="card"><div class="cw-home-heading"><div><span class="cw-eyebrow">${cwEscape(selected.batch)}</span><h3>${cwEscape(selected.name)}</h3><p class="cw-muted">اختَر المحاضرة لعرض بطاقات الطلاب والحضور والمناقشات والتعويضات.</p></div><span class="cw-home-tag">المواعيد بتوقيت السعودية</span></div><div class="cw-lesson-grid">${[1,2,3,4].map(week=>cwHomeLessonCard(selected,week)).join('')}</div></section>`:`<section class="cw-home-empty"><div class="cw-home-empty-icon">▦</div><h3>${cwHomeBatch?'اختَر المقرر لنبدأ':'اختَر الدفعة والمقرر'}</h3><p>${cwData.subjects.length?'ستظهر هنا محاضرات المقرر وأدوات الإعداد والمتابعة، دون فتح جميع المقررات معًا.':'لا توجد مقررات في فصل جارٍ أو يبدأ قريبًا.'}</p></section>`}<footer class="cw-home-footer"><span>المزامنة تعيد رصد النتائج المحفوظة فقط، ولا تغيّر إجابات الطلاب.</span><button class="btn-out" onclick="cwRetrySync()">مزامنة الدرجات المعلقة</button></footer></div>`;
}
function cwRecordedAttendance(attendance){return attendance?.provisional&&Number(attendance.score??attendance.percent)===0?null:attendance;}
function cwAttendanceMinutesMarkup(attendance){
  attendance=cwRecordedAttendance(attendance);
  if(!attendance)return '<p class="cw-muted">دقائق الحضور: بانتظار سجل Zoom.</p>';

  const total=Number(attendance.meeting_minutes),percent=Number(attendance.percent);
  if(attendance.source==='firebase_grade'||!Number.isFinite(total)||total<=0||!Number.isFinite(percent))return '<p class="cw-muted">دقائق الحضور غير متاحة في السجل الحالي.</p>';
  const format=n=>new Intl.NumberFormat('en-US',{maximumFractionDigits:1,useGrouping:false}).format(n);
  return '<p class="cw-attendance-minutes">حضرت <strong dir="ltr">'+format(Math.min(100,Math.max(0,percent))*total/100)+'</strong> دقيقة من أصل <strong dir="ltr">'+format(total)+'</strong> دقيقة <span class="cw-muted">(تقريبًا · الحضور المباشر)</span></p>';
}
function cwStudentCoursesMarkup(){
  const plan=typeof SulukeraCohortPlan==='undefined'?'':SulukeraCohortPlan.plan();
  const courseMarkup=(subject,period)=>{
    const lessons=cwData.lessons.filter(l=>l.subject_key===subject.key),completed=lessons.filter(l=>l.result?.score!=null||l.recordedGrades?.hw!=null).sort((a,b)=>a.week-b.week),openCount=lessons.filter(l=>cwStudentLessonOpen(l)&&l.result?.score==null&&l.recordedGrades?.hw==null).length;
    const completedMarkup=completed.map(l=>`<span class="cw-homework-complete">${l.result?.score!=null?'✓ واجب '+l.week+': تم الحل':'واجب '+l.week+': درجة مرصودة'} · <b>${cwEscape(l.result?.score??l.recordedGrades.hw)}/${cwEscape(l.homeworkMax)}</b></span>`).join('');
    return `<details class="cw-course-fold"><summary><span class="cw-course-icon">▤</span><span class="cw-course-title"><strong>${cwEscape(subject.name)}</strong><small>${cwEscape(subject.batch)} · ${period==='previous'?'مقرر سابق':'الفصل الحالي'}</small>${completedMarkup?`<span class="cw-homework-completions">${completedMarkup}</span>`:''}</span><span class="cw-course-badge">${openCount?`${openCount} واجب لم يُحل`:period==='previous'?'المحاضرات والتسجيلات متاحة':completed.length?'لا يوجد واجب متاح غير محلول':'متابعة المحاضرات'}</span><span class="cw-fold-arrow">⌄</span></summary><div class="cw-course-body"><div class="cw-student-lesson-grid">${[1,2,3,4].map(week=>cwStudentLessonCard(lessons.find(l=>l.week===week),week)).join('')}</div></div></details>`;
  },current=cwData.subjects.filter(s=>s.courseworkPeriod!=='previous'),previous=cwData.subjects.filter(s=>s.courseworkPeriod==='previous');
  const group=(title,items,period)=>items.length?`<section class="cw-course-period"><h3>${title}</h3>${period==='previous'?'<p class="cw-muted">تبقى المحاضرات والملفات والتسجيلات متاحة للمشاهدة. الواجبات والمناقشات المغلقة لا تُفتح إلا بتمديد معتمد.</p>':''}${items.map(s=>courseMarkup(s,period)).join('')}</section>`:'';
  return `<div class="cw-student-courses"><section class="cw-report-hero"><span class="cw-eyebrow">خطوتك التالية نحو الإنجاز</span><h2>مقرراتي ومحاضراتي</h2><p>محاضراتك، واجباتك ومناقشاتك في مكان واحد.</p><span class="cw-student-timezone">جميع المواعيد بتوقيت السعودية</span></section>${cwData.subjects.length?group('مقررات الفصل الحالي',current,'current')+group('المقررات السابقة',previous,'previous'):plan?'':'<div class="cw-home-empty">لا توجد مقررات مرتبطة بالحساب.</div>'}${plan}</div>`;
}
function cwStudentLessonOpen(l){return l.status==='published'&&Date.now()>=Date.parse(l.opens_at)&&Date.now()<=Date.parse(l.closes_at);}
function cwUsesRecordingWatch(l){return l?.recordedAttendanceQuestionsRequired===false||String(l?.opens_at||'').slice(0,10)>='2026-11-15';}
function cwStudentLessonCard(l,week){
  if(!l||l.status!=='published')return '<article class="cw-student-lesson cw-student-upcoming"><header><span class="cw-lesson-number">'+String(week).padStart(2,'0')+'</span><span class="cw-status">قريبًا</span></header><h3>المحاضرة '+week+'</h3><p class="cw-muted">ستظهر تفاصيل المحاضرة ومتطلباتها عند إتاحتها.</p></article>';
  const open=cwStudentLessonOpen(l),upcoming=Date.now()<Date.parse(l.opens_at),attendance=cwRecordedAttendance(l.attendance),watchMode=cwUsesRecordingWatch(l),reflection=watchMode?null:l.reflection,homeworkScore=l.result?.score??l.recordedGrades?.hw;
  const needsReflection=cwNeedsReflection(attendance,l),approved=reflection?.score!=null,applied=approved&&!!l.result;
  const originalAttendance=attendance?(attendance.score??cwAttendancePoints(attendance.percent,l.attendanceMax,l)):null;
  const fullAttendance=originalAttendance!=null&&originalAttendance>=l.attendanceMax;
  const attendanceScore=applied?(cwRevisedAttendance(l)?Math.max(originalAttendance??0,reflection.score):reflection.score):originalAttendance;
  const attendanceStatus=applied?'تم احتساب التعويض':!attendance?'لم يتم الرصد':fullAttendance?'تم الحضور':attendance.percent===0?'لم يتم الحضور':'حضور جزئي';
  const attendanceNote=watchMode?(fullAttendance?'احتُسبت درجة حضورك.':'تابع التسجيل داخل المنصة لاستكمال متطلبات المشاهدة. لا يوجد واجب إضافي للحضور المسجّل.'):applied?'تم اعتماد واجب الحضور المسجل واحتساب درجته في الحضور.':!attendance?'ستظهر درجة حضورك بعد اعتماد تقرير المحاضرة.':!cwNeedsReflection(attendance,l)?'احتُسبت درجة حضورك للقاء المباشر.':approved?'تم اعتماد التعويض؛ أكمل الواجب الأساسي ليتم احتساب درجة حضورك.':reflection?'تم تسليم واجب الحضور المسجل، ودرجته قيد المراجعة لدى المحاضر.':'يرجى مشاهدة المحاضرة بشكل مسجل وحل واجب الحضور المسجل في المربع أدناه، ليتم احتساب درجة حضورك بعد اعتماد المحاضر وإكمال الواجب الأساسي.';
  const hwStatus=l.recordedGrades?.hwAutoMissed===true&&!l.result?'لم يتم تسليم الواجب':homeworkScore!=null?(l.result?'تم تسليم الواجب':'درجة مرصودة يدويًا'):upcoming?'لم يفتح بعد':open?'بانتظار التسليم':'لم يتم التسليم';
  const hwAction=l.result?'<button class="btn-out" onclick="cwViewAnswers(\''+l.id+'\')">الاطلاع على إجاباتي</button>':'';
  const solveAction=homeworkScore>=l.homeworkMax?'<p class="cw-perfect-score">✓ اكتمل الواجب بالدرجة الكاملة</p>':open?'<button class="btn-primary" onclick="cwSolve(\''+l.id+'\')">'+(l.result?'تحسين الدرجة':'حل واجب المحاضرة')+' ←</button>':'<p class="cw-muted">'+(upcoming?'يُتاح الحل في الموعد الموضح أعلاه.':'انتهت فترة تسليم الواجب.')+'</p>';
  const reflectionStatus=approved?'تم الاعتماد':reflection?'قيد المراجعة':needsReflection?(attendance?'مطلوب لتعويض الحضور':'متاح لمتابعة الحضور'):'غير مطلوب';
  const reflectionAction=needsReflection&&!approved&&open?'<button class="btn-primary" onclick="cwReflection(\''+l.id+'\')">'+(reflection?'تعديل واجب الحضور المسجل':'حل واجب الحضور المسجل')+'</button>':'';
  const reflectionNote=approved?(applied?'احتُسبت الدرجة في الحضور.':'أكمل الواجب الأساسي لاحتساب درجة التعويض.'):reflection?'أرسلت إجاباتك بنجاح. تظهر الدرجة بعد اعتماد المحاضر.':needsReflection?(open?'شاهد التسجيل، ثم أجب عن الأسئلة الثلاثة.':upcoming?'يفتح هذا الواجب في موعد إتاحة المحاضرة.':'انتهت فترة التسليم؛ راجع المحاضر إذا احتجت متابعة.'):attendance?'حضورك المباشر مكتمل؛ لا يلزم تسليم هذا الواجب.':'يتحدد هذا المتطلب بعد اعتماد الحضور.';
  const watchPercent=Math.max(0,Math.min(100,Number(l.recordingProgress?.percent)||0)),watchStatus=watchPercent>=80?'اكتملت المشاهدة':watchPercent>=50?'حضور جزئي':'لم تكتمل المشاهدة';
  const recordedAttendanceCard=watchMode?'<section class="cw-task-box cw-task-reflection"><div class="cw-task-heading"><span class="cw-task-symbol" aria-hidden="true">▶</span><h4>مشاهدة التسجيل</h4></div><span class="cw-task-state '+(watchPercent>=80?'cw-state-done':watchPercent>=50?'cw-state-wait':'cw-state-action')+'">'+watchStatus+'</span><div class="cw-watch-summary"><div class="cw-watch-summary-head"><span>نسبة مشاهدتك</span><strong>'+watchPercent+'%</strong></div><div class="cw-watch-progress"><i style="width:'+watchPercent+'%"></i></div></div><div class="cw-student-actions">'+(l.recording_url?'<button class="btn-primary" onclick="cwOpenRecording(\''+l.id+'\')">مشاهدة التسجيل</button>':'<span class="cw-muted">سيظهر التسجيل بعد رفعه.</span>')+'</div></section>':'<section class="cw-task-box cw-task-reflection"><div class="cw-task-heading"><span class="cw-task-symbol" aria-hidden="true">▷</span><h4>واجب الحضور المسجل</h4></div><span class="cw-task-state '+(approved?'cw-state-done':reflection?'cw-state-wait':needsReflection?'cw-state-action':'cw-state-neutral')+'">'+reflectionStatus+'</span>'+(reflection?'<div class="cw-task-score"><span>درجة التعويض</span><strong>'+(approved?reflection.score+'/'+l.attendanceMax:'قيد المراجعة')+'</strong></div>':'')+'<p>'+reflectionNote+'</p>'+(reflection?.submitted_at?'<div class="cw-task-date"><span>تاريخ التسليم</span><strong>'+cwDate(reflection.submitted_at)+'</strong></div>':'')+'<div class="cw-student-actions">'+(needsReflection?cwLink(l.recording_url,'مشاهدة التسجيل'):'')+reflectionAction+'</div>'+(reflection?.feedback?'<p class="cw-task-feedback">ملاحظة المحاضر: '+cwEscape(reflection.feedback)+'</p>':'')+'</section>';
  return '<article class="cw-student-lesson '+(open?'cw-student-open':'cw-student-upcoming')+'"><header><span class="cw-lesson-number">'+String(week).padStart(2,'0')+'</span><span class="cw-status">'+(open?'متاح الآن':upcoming?'لم يفتح بعد':'انتهى التسليم')+'</span></header><h3>المحاضرة '+week+'</h3><div class="cw-lesson-resources">'+cwLink(l.zoom_url,'دخول اللقاء')+cwLink(l.pdf_url,'ملف المحاضرة')+cwLink(l.recording_url,'مشاهدة التسجيل')+'</div><div class="cw-student-deadline"><span>آخر موعد للتسليم</span><strong>'+cwDate(l.closes_at)+'</strong><small>يفتح الواجب: '+cwDate(l.opens_at)+'</small></div><div class="cw-task-grid">'+
  '<section class="cw-task-box cw-task-attendance"><div class="cw-task-heading"><span class="cw-task-symbol" aria-hidden="true">◷</span><h4>الحضور</h4></div><span class="cw-task-state '+(applied||fullAttendance?'cw-state-done':needsReflection?'cw-state-action':'cw-state-wait')+'">'+attendanceStatus+'</span><div class="cw-task-score"><span>درجة الحضور</span><strong>'+(attendanceScore!=null?attendanceScore+'/'+l.attendanceMax:'لم يتم الرصد')+'</strong></div>'+cwAttendanceMinutesMarkup(attendance)+'<p>'+attendanceNote+'</p></section>'+
  '<section class="cw-task-box cw-task-homework"><div class="cw-task-heading"><span class="cw-task-symbol" aria-hidden="true">✓</span><h4>الواجب الأساسي</h4></div><span class="cw-task-state '+(homeworkScore!=null?'cw-state-done':'cw-state-wait')+'">'+hwStatus+'</span><div class="cw-task-score"><span>درجة الواجب</span><strong>'+(homeworkScore!=null?homeworkScore+'/'+l.homeworkMax:'— / '+l.homeworkMax)+'</strong></div><div class="cw-task-date"><span>تاريخ تسليم الواجب</span><strong>'+(l.result?.submittedAt?cwDate(l.result.submittedAt):homeworkScore!=null?'لا يوجد تسليم إلكتروني':'لم يتم التسليم بعد')+'</strong></div><div class="cw-student-actions">'+hwAction+solveAction+'</div></section>'+
  recordedAttendanceCard+
  (l.discussionPrompt?'<section class="cw-task-box cw-task-discussion"><div class="cw-task-heading"><span class="cw-task-symbol" aria-hidden="true">≡</span><h4>مناقشة المحاضرة</h4></div>'+cwDiscussionCard(l,open).replace('<span>مناقشة المحاضرة</span>','<span>السؤال وإجابتي</span>')+'</section>':'')+'</div></article>';
}
function cwHomeworkUploadTime(lesson) {
  const value = lesson.uploadedAt ? cwDate(lesson.uploadedAt) : lesson.questionCount ? "غير مسجل" : "لم يُرفع بعد";
  return `<div><span>وقت رفع الواجب · السعودية</span><strong>${cwEscape(value)}</strong></div>`;
}
function cwHomeLessonCard(subject,week){
  const l=cwData.lessons.find(l=>l.subject_key===subject.key&&l.week===week),admin=currentUser.role==='admin',now=Date.now();
  const state=!l?'empty':l.status!=='published'?'draft':now<Date.parse(l.opens_at)?'upcoming':now>Date.parse(l.closes_at)?'closed':'open';
  const labels={empty:'لم تُعدّ بعد',draft:'مسودة',upcoming:'مجدول',closed:'انتهت فترة الواجب',open:'الواجب متاح الآن'};
return `<article class="cw-lesson-card cw-lesson-${state}"><header><div class="cw-lesson-number">${String(week).padStart(2,'0')}</div><span class="cw-status">${labels[state]}</span></header><h3>المحاضرة ${week}</h3><p class="cw-lesson-subtitle">${cwEscape(subject.name)}</p>${l?`<div class="cw-lesson-dates"><div><span>فتح الواجب</span><strong>${cwDate(l.opens_at)}</strong></div><div><span>إغلاق الواجب</span><strong>${cwDate(l.closes_at)}</strong></div>${admin ? cwHomeworkUploadTime(l) : ""}</div><div class="cw-lesson-weight"><span>الحضور <strong>${l.attendanceMax}</strong></span><span>الواجب <strong>${l.homeworkMax}</strong></span><span>المناقشة <strong>${l.discussionMax}</strong></span></div><section class="cw-discussion-preview"><h4>سؤال المناقشة · ${l.discussionMax} درجات</h4><p>${l.discussionPrompt?cwEscape(l.discussionPrompt):'لم يُضف سؤال المناقشة بعد.'}</p></section><div class="cw-lesson-resources">${cwLink(l.zoom_url,'دخول Zoom')}${cwLink(l.pdf_url,'مشاهدة الملف')}${cwLink(l.recording_url,'مشاهدة التسجيل')}</div><div class="cw-lesson-actions"><button class="btn-primary" onclick="cwOpenReport('${l.id}')">متابعة الطلاب والحضور ←</button><button class="btn-out" onclick="cwOpenDiscussions('${l.id}')">عرض المناقشات ورصدها</button>${admin?`<button class="btn-out" onclick="cwEditLesson('${subject.key}',${week})">تعديل الإعدادات</button>`:''}</div>`:`<p class="cw-muted cw-lesson-placeholder">أضف الأسئلة وروابط المحاضرة وحدّد موعد إتاحة الواجب، ثم انشره للطلاب.</p>${admin?`<button class="btn-primary" onclick="cwEditLesson('${subject.key}',${week})">إعداد المحاضرة والواجب</button>`:'<p class="cw-muted">بانتظار إعداد المحاضرة من الإدارة.</p>'}`}</article>`;
}
function cwEditLesson(subjectKey, week) {
  const l =
      cwData.lessons.find(
        (x) => x.subject_key === subjectKey && x.week === week,
      ) || {},
    planned = l.id || typeof SulukeraCohorts==='undefined' ? {} : SulukeraCohorts.lessonDefaults(subjectKey,week),
    qs = l.questions || cwData.templates?.find(t=>t.courseKey===cwData.subjects.find(s=>s.key===subjectKey)?.courseKey && t.week===week)?.questions || [{ prompt: "", choices: ["", "", "", ""], correct: 0 }];
  cwHost().innerHTML = `<section class="card"><h3>إعداد المحاضرة ${week} والواجب</h3><div class="field"><label>العنوان</label><input id="cwTitle" value="${cwEscape(l.title || `المحاضرة ${week}`)}"></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:12px"><div class="field"><label>فتح الواجب — السعودية</label><input id="cwOpens" type="datetime-local" value="${cwLocal(l.opens_at||planned.opensAt)}"></div><div class="field"><label>إغلاق الواجب — السعودية</label><input id="cwCloses" type="datetime-local" value="${cwLocal(l.closes_at||planned.closesAt)}"></div></div>${[
    ["Zoom", "رابط Zoom", l.zoom_url||planned.zoomUrl],
    ["Recording", "رابط التسجيل", l.recording_url],
    ["Pdf", "رابط الملف", l.pdf_url],
  ]
    .map(
      ([key, label, v]) =>
        `<div class="field"><label>${label}</label><input id="cw${key}" value="${cwEscape(v)}"></div>`,
    )
    .join(
      "",
    )}<div class="field"><label>مدة اللقاء الفعلية بالدقائق (لحساب الحضور)</label><input id="cwDuration" type="number" min="1" value="${l.duration_minutes || 120}"></div><div class="field"><label>حالة الواجب</label><select id="cwStatus"><option value="draft">مسودة</option><option value="published" ${l.status === "published" ? "selected" : ""}>منشور</option></select></div><p>درجة الواجب ${l.homeworkMax || (cwData.subjects.find(s=>s.key===subjectKey)?.courseKey==='course_07'?6:cwData.maxHomework)}، والمحاولات غير محدودة حتى الإغلاق. لا يمكن تغيير الأسئلة بعد وجود تسليمات.</p><div id="cwQuestions">${qs.map((q, i) => cwQuestionEditor(q, i)).join("")}</div><button class="btn" onclick="cwAddQuestion()">إضافة سؤال</button><button class="btn btn-primary" onclick="cwSaveLesson('${subjectKey}',${week},this)">حفظ المحاضرة والواجب</button><button class="btn" onclick="renderAcademicCoursework()">رجوع</button></section>`;
  cwQuestionCount = qs.length;
  const assessmentTemplate=cwData.assessmentTemplates?.find(t=>t.course_key===cwData.subjects.find(s=>s.key===subjectKey)?.courseKey&&t.week===week);
  document.getElementById('cwQuestions').insertAdjacentHTML('beforebegin',`<section class="cw-discussion-preview"><h4>سؤال المناقشة · ${l.discussionMax ?? assessmentTemplate?.discussion_max ?? cwData.maxDiscussion} درجات</h4><textarea id="cwDiscussionPrompt" placeholder="اكتب سؤال مناقشة المحاضرة هنا">${cwEscape(l.discussionPrompt ?? assessmentTemplate?.discussion_prompt ?? '')}</textarea><p class="cw-muted">يُحفظ السؤال كأساس للمقرر والمحاضرة للدفعات القادمة. لا يمكن تغييره بعد وصول مشاركات الطلاب.</p></section>`);
}
function cwQuestionEditor(q, i) {
  return `<fieldset class="cw-question-editor" style="border:1px solid #dbe5ff;border-radius:14px;margin:12px 0;padding:14px"><legend>السؤال ${i + 1}</legend><textarea class="cw-prompt" placeholder="نص السؤال" style="width:100%;font-family:inherit">${cwEscape(q.prompt)}</textarea>${q.choices.map((choice, j) => `<div style="display:flex;gap:8px;align-items:center;margin-top:8px"><input type="radio" name="cwCorrect${i}" value="${j}" ${q.correct === j ? "checked" : ""}><input class="cw-choice" value="${cwEscape(choice)}" placeholder="الإجابة ${j + 1}" style="flex:1"></div>`).join("")}</fieldset>`;
}
function cwAddQuestion() {
  document
    .getElementById("cwQuestions")
    .insertAdjacentHTML(
      "beforeend",
      cwQuestionEditor(
        { prompt: "", choices: ["", "", "", ""], correct: 0 },
        cwQuestionCount++,
      ),
    );
}
async function cwSaveLesson(subjectKey, week, button) {
  const questions = [...document.querySelectorAll(".cw-question-editor")].map(
    (el) => ({
      prompt: el.querySelector(".cw-prompt").value,
      choices: [...el.querySelectorAll(".cw-choice")].map((x) => x.value),
      correct: Number(el.querySelector("input[type=radio]:checked")?.value),
    }),
  );
  try {
    button.disabled = true;
    await cwApi("/lesson", {
      subjectKey,
      week,
      title: document.getElementById("cwTitle").value,
      opensAt: cwIso(document.getElementById("cwOpens").value),
      closesAt: cwIso(document.getElementById("cwCloses").value),
      zoomUrl: document.getElementById("cwZoom").value.trim(),
      recordingUrl: document.getElementById("cwRecording").value.trim(),
      pdfUrl: document.getElementById("cwPdf").value.trim(),
      durationMinutes: Number(document.getElementById("cwDuration").value),
      status: document.getElementById("cwStatus").value,
      questions,
      discussionPrompt: document.getElementById('cwDiscussionPrompt').value.trim(),
    });
    cwNotify("تم حفظ المحاضرة والواجب");
    await renderAcademicCoursework();
  } catch (e) {
    cwNotify(e.message);
    button.disabled = false;
  }
}
async function cwSolve(id) {
  try {
    const data = await cwApi("/questions", { lessonId: id });
    cwActiveLesson = id;
    cwQuestionCount = data.questions.length;
    cwRequestId = crypto.randomUUID();
    cwHost().innerHTML = `<div class="cw-assignment-page"><header class="cw-assignment-hero"><span>اختبر فهمك وواصل تقدّمك</span><h2>واجب المحاضرة</h2><div class="cw-assignment-meta"><span>${data.questions.length} أسئلة</span><span>محاولات غير محدودة · تُعتمد أعلى نتيجة</span></div><div class="cw-assignment-due">آخر موعد للتسليم <strong>${cwDate(data.closesAt)}</strong><small>بتوقيت السعودية</small></div></header><div class="cw-answer-progress" id="cwAnswerProgress">أجبت عن 0 من ${data.questions.length} أسئلة</div><div class="cw-question-stack">${data.questions.map((q,i)=>`<fieldset class="cw-mcq-card"><legend class="cw-question-tag">السؤال ${String(i+1).padStart(2,'0')}</legend><h3 class="cw-question-title">${cwEscape(q.prompt)}</h3><div class="cw-options">${q.choices.map((choice,j)=>`<label class="cw-option"><input type="radio" name="cwAnswer${i}" value="${j}" onchange="cwUpdateAnswerProgress()"><span class="cw-option-letter">${['A','B','C','D'][j]}</span><span dir="auto">${cwEscape(choice)}</span></label>`).join('')}</div></fieldset>`).join('')}</div><footer class="cw-assignment-footer"><button class="btn-primary" onclick="cwSubmit(this)">تسليم الواجب ←</button><button class="btn-out" onclick="renderAcademicCoursework()">العودة إلى مقرراتي</button></footer></div>`;
  } catch (e) {
    cwNotify(e.message);
  }
}
function cwUpdateAnswerProgress(){
  const count=document.querySelectorAll('.cw-options input:checked').length;
  document.getElementById('cwAnswerProgress').textContent=`أجبت عن ${count} من ${cwQuestionCount} أسئلة`;
}
function cwDiscussionCard(l,open){
  if(Date.now()<Date.parse(l.opens_at))return `<div class="cw-student-discussion"><div class="cw-student-discussion-coming"><strong>مناقشة المحاضرة</strong><span>تُتاح عند فتح الواجب · ${l.discussionMax} درجات</span></div></div>`;
  const d=l.discussion,best=cwDiscussionBest(d,l.recordedGrades?.disc),pending=d?.pendingAttempt,improve=d?.reviewed_at&&best<l.discussionMax&&!pending;
  const form=`<label for="cwDiscussion_${l.id}">${improve?'مناقشتك الجديدة':'مشاركتك'}</label><textarea id="cwDiscussion_${l.id}" placeholder="اكتب إجابتك بأسلوبك، مع مثال يوضح فكرتك…">${improve?'':cwEscape(d?.answer||'')}</textarea><button class="btn-primary" onclick="cwSendDiscussion('${l.id}',this)">${improve?'إرسال المناقشة للتحسين':d?'تحديث المشاركة':'إرسال المشاركة'}</button>`;
  return `<details class="cw-student-discussion"><summary><span>مناقشة المحاضرة</span><span class="cw-discussion-label">${best!=null?`${best}/${l.discussionMax}${pending?' · تحسين قيد المراجعة':''}`:d?'قيد المراجعة':`${l.discussionMax} درجات`}</span><span class="cw-fold-arrow">⌄</span></summary><div class="cw-student-discussion-body"><div class="cw-discussion-question"><strong>سؤال المناقشة</strong><p>${cwEscape(l.discussionPrompt)}</p></div>${d?.reviewed_at?`<p>أعلى درجة معتمدة: ${best}/${l.discussionMax}</p><p class="cw-saved-answer">${cwEscape(d.answer)}</p><p>${cwEscape(d.feedback)}</p>${pending?`<div class="cw-followup-note"><strong>مناقشتك الجديدة قيد المراجعة</strong><p class="cw-saved-answer">${cwEscape(pending.answer)}</p>تبقى درجتك السابقة معتمدة، وتُحتسب أعلى درجة بعد التقييم.</div>`:improve&&open?`<details class="cw-review-detail"><summary>إعادة المناقشة لتحسين الدرجة</summary><p class="cw-muted">تُحفظ مناقشاتك السابقة، وتُعتمد أعلى درجة بعد تقييم المحاضر.</p>${form}</details>`:improve?'<p class="cw-muted">انتهت فترة إعادة المناقشة.</p>':''}`:open?`${best!=null?`<p class="cw-muted">درجتك المرصودة: ${best}/${l.discussionMax}</p>`:''}${form}${d?'<p class="cw-muted">تم حفظ مشاركتك، قيد المراجعة.</p>':''}`:d?`<p class="cw-saved-answer">${cwEscape(d.answer)}</p><p class="cw-muted">تم حفظ مشاركتك، قيد المراجعة.</p>`:'<p class="cw-muted">انتهت فترة إرسال المناقشة.</p>'}${cwDiscussionHistory(d)}</div></details>`;
}
function cwDiscussionBest(d,recorded){const values=[d?.score,recorded].filter(v=>v!=null&&v!==''&&Number.isFinite(Number(v))).map(Number);return values.length?Math.max(...values):null;}
function cwDiscussionHistory(d){return d?.history?.length?`<details class="cw-review-detail"><summary>المناقشات السابقة والمحاولات (${d.history.length})</summary>${d.history.map((a,i)=>`<article class="cw-discussion-answer"><strong>المشاركة ${i+1} · ${a.reviewed_at?`${a.score} درجات`:'قيد المراجعة'}</strong><small> · ${cwDate(a.submitted_at)}</small><p class="cw-saved-answer">${cwEscape(a.answer)}</p>${a.reviewed_at?`<p>${cwEscape(a.feedback)}</p>`:''}</article>`).join('')}</details>`:'';}
async function cwSendDiscussion(id,button){
  try{button.disabled=true;await cwApi('/discussion',{lessonId:id,answer:document.getElementById('cwDiscussion_'+id).value});cwNotify('تم حفظ مشاركتك');await renderAcademicCoursework();}catch(e){cwNotify(e.message);button.disabled=false;}
}
function cwDiscussionReviewCard(s,i){
  const best=cwReport.discussions?.find(d=>d.student_key===s.key),d=best?.pendingAttempt||best;
  if(!d)return '';
  return `<section class="cw-discussion-review">${best?.pendingAttempt?`<p class="cw-followup-note">مشاركة جديدة لتحسين الدرجة · الأعلى المعتمد: ${cwDiscussionBest(best,s.recordedGrades?.disc)}/${cwReport.lesson.discussionMax}</p>`:''}<div class="cw-discussion-question"><strong>سؤال المناقشة</strong><p>${cwEscape(cwReport.lesson.discussionPrompt||'لم يُضف سؤال لهذه المناقشة.')}</p></div><div class="cw-discussion-answer"><strong>إجابة الطالب كاملة</strong><p dir="auto">${cwEscape(d.answer||'لم يكتب الطالب نصًا في هذه المشاركة.')}</p></div><div class="cw-discussion-marking"><label for="cwDiscScore${i}">درجة المناقشة من ${cwReport.lesson.discussionMax}<input id="cwDiscScore${i}" type="number" step="any" min="0" max="${cwReport.lesson.discussionMax}" value="${d.score??''}" placeholder="الدرجة"></label><label for="cwDiscFeedback${i}">ملاحظتك للطالب <span>اختياري</span><textarea id="cwDiscFeedback${i}" placeholder="اكتب ملاحظة موجزة تساعد الطالب على التطور">${cwEscape(d.feedback)}</textarea></label></div><div class="cw-discussion-save"><button class="btn-primary" onclick="cwReviewDiscussion('${s.key}',${i},this)">حفظ تقييم المناقشة</button>${d.reviewed_at?`<small>آخر تقييم: ${cwDate(d.reviewed_at)}</small>`:''}</div>${cwDiscussionHistory(best)}</section>`;
}
async function cwReviewDiscussion(key,i,button){
  try{button.disabled=true;const d=cwReport.discussions?.find(d=>d.student_key===key),r=await cwApi('/discussion-review',{lessonId:cwActiveLesson,studentKey:key,attemptId:d?.pendingAttempt?.id,score:document.getElementById('cwDiscScore'+i).value,feedback:document.getElementById('cwDiscFeedback'+i).value});cwNotify(r.synced?'تم رصد أعلى درجة للمناقشة':'تم حفظ التقييم؛ مزامنة الدرجة معلقة');await cwOpenReport(cwActiveLesson);}catch(e){cwNotify(e.message);button.disabled=false;}
}
async function cwSubmit(button) {
  const answers = Array.from({ length: cwQuestionCount }, (_, i) => {
    const checked = document.querySelector(`input[name=cwAnswer${i}]:checked`);
    return checked ? Number(checked.value) : null;
  });
  if (answers.includes(null)) return cwNotify("أجب عن جميع الأسئلة");
  try {
    button.disabled = true;
    const result = await cwApi("/submit", {
      lessonId: cwActiveLesson,
      answers,
      requestId: cwRequestId,
    });
    cwNotify(
      `نتيجتك ${result.score}/${(cwData.lessons.find(l=>l.id===cwActiveLesson)?.homeworkMax||cwData.maxHomework)} · المعتمد ${result.bestScore}/${(cwData.lessons.find(l=>l.id===cwActiveLesson)?.homeworkMax||cwData.maxHomework)}${result.synced ? "" : " · تم الحفظ والرصد بانتظار المزامنة"}`,
    );
    if(result.synced){
      try{const snapshot=await firebase.database().ref('grades').orderByChild('studentKey').equalTo(currentUser.fbKey).get();dbData.grades=snapshot.val()||{};}catch(error){console.warn('coursework grades refresh',error);}
    }
    await renderAcademicCoursework();
  } catch (e) {
    cwNotify(e.message);
    button.disabled = false;
  }
}
function cwLegacyReflectionLesson(id){
  const lesson=cwData?.lessons?.find(item=>item.id===id);
  if(!lesson){cwNotify('تعذر العثور على المحاضرة؛ ارجع إلى قائمة مقرراتك.');return null;}
  if(cwUsesRecordingWatch(lesson)){
    cwNotify('لا يوجد واجب إضافي للحضور المسجّل؛ تابع مشاهدة التسجيل داخل المنصة.');
    const host=cwHost();if(host&&cwData?.subjects)host.innerHTML=cwStudentCoursesMarkup();
    return null;
  }
  return lesson;
}
function cwReflection(id) {
  const l=cwLegacyReflectionLesson(id);
  if(!l)return;
  const answers = l.reflection ? JSON.parse(l.reflection.answers_json) : [];
  cwHost().innerHTML = `<div class="cw-assignment-page"><header class="cw-assignment-hero cw-recorded-hero"><span>شاهد · تأمل · طبّق</span><h2>واجب الحضور المسجل</h2><p>${cwEscape(l.title)}</p>${cwLink(l.recording_url,'مشاهدة التسجيل')}</header><section class="cw-recorded-intro"><p>أثناء الاستماع إلى محاضرة هذا الأسبوع المسجلة، يرجى إكمال الإجابة على الأسئلة أدناه.<br>يمكنك تقديم الواجب بصيغة نقاط أو في مقالة قصيرة، حسب ما تراه مناسبًا.</p><aside class="cw-recorded-notice"><strong>تنويه مهم:</strong><ul><li><strong>في حال كان حضورك للمحاضرة مسجلًا</strong>، فإن تعبئة هذا النموذج <strong>وإكمال الواجب الأساسي شرط أساسي لاحتساب درجة الحضور.</strong></li><li>عدم تسليم الواجب يعني أن الحضور المسجّل <strong>لن يُحتسب</strong> ضمن درجة الحضور.</li></ul></aside><p class="cw-recorded-deadline">آخر موعد للتسليم: <strong>${cwDate(l.closes_at)}</strong> · بتوقيت السعودية</p></section><div class="cw-question-stack">${CW_REFLECTION_QUESTIONS.map((q,i)=>`<section class="cw-written-card"><span class="cw-question-tag">السؤال ${String(i+1).padStart(2,'0')}</span><label class="cw-question-title" for="cwReflection${i}">${q}</label><textarea id="cwReflection${i}" placeholder="اكتب إجابتك هنا، بصيغة نقاط أو فقرة قصيرة…">${cwEscape(answers[i]||'')}</textarea></section>`).join('')}</div><footer class="cw-assignment-footer"><button class="btn-primary" onclick="cwSendReflection('${id}',this)">تسليم واجب الحضور المسجل ←</button><button class="btn-out" onclick="renderAcademicCoursework()">العودة إلى مقرراتي</button></footer></div>`;
}
function cwRevisedAttendance(l){return l.attendanceMax===3&&String(l.opens_at||'').slice(0,10)>='2026-10-04';}
function cwAttendanceThreshold(l){return cwRevisedAttendance(l)?50:80;}
function cwNeedsReflection(a,l){if(cwUsesRecordingWatch(l))return false;return !a||(a.score!=null?a.score<l.attendanceMax:a.percent<cwAttendanceThreshold(l));}
function cwAttendancePoints(percent,max,l){return max===3?(!l||cwRevisedAttendance(l)?(percent>=50?3:percent>=20?2:percent>=10?1:0):(percent>=80?3:percent>=50?2:percent>0?1:0)):percent>=80?max:0;}
async function cwSendReflection(id, button) {
  if(!cwLegacyReflectionLesson(id))return;
  try {
    button.disabled = true;
    await cwApi("/reflection", {
      lessonId: id,
      answers: [0, 1, 2].map(
        (i) => document.getElementById(`cwReflection${i}`).value,
      ),
    });
    cwNotify("تم تسليم واجب الحضور المسجل");
    await renderAcademicCoursework();
  } catch (e) {
    cwNotify(e.message);
    button.disabled = false;
  }
}
let cwReportFilter='all',cwReportOnlyActions=false,cwReportSearch='',cwDiscussionPage=1;
async function cwOpenReport(id) {
  try {
    cwReport = await cwApi("/report", { lessonId: id });
    if(cwActiveLesson!==id){cwReportSearch='';cwDiscussionPage=1;cwReportFilter='all';cwReportOnlyActions=false;}
    cwActiveLesson = id;
    cwRenderReport();
  } catch(e) {cwNotify(e.message);}
}
async function cwOpenDiscussions(id){
  await cwOpenReport(id);
  if(!cwReport||cwActiveLesson!==id)return;
  cwReportFilter='discussionPending';
  cwDiscussionPage=1;
  cwReportOnlyActions=false;
  cwRenderReport();
}
function cwStudentReportState(s){
  if(s.reflection?.score!=null&&s.result)return 'reviewed';
  if(!cwRecordedAttendance(s.attendance))return 'unrecorded';
  return !cwNeedsReflection(s.attendance,cwReport?.lesson||{attendanceMax:3})?'live':s.attendance.percent>0?'partial':'absent';
}
function cwStudentNeedsAction(s){
  const discussion=cwReport.discussions?.find(d=>d.student_key===s.key);
  return !!((s.reflection&&s.reflection.score==null)||(discussion&&(discussion.score==null||discussion.pendingAttempt)));
}
function cwDiscussionMatches(s,filter){
  const d=cwReport.discussions?.find(item=>item.student_key===s.key);
  return filter==='discussions'?!!d:filter==='discussionPending'?!!d&&(d.score==null||!!d.pendingAttempt):filter==='discussionGraded'?!!d&&d.score!=null&&!d.pendingAttempt:filter==='discussionMissing'?!d:false;
}
function cwReportSearchMatches(s){
  const normalize=value=>String(value||'').normalize('NFKC').replace(/[\u064B-\u065F\u0670ـ]/g,'').replace(/[أإآ]/g,'ا').toLowerCase();
  return normalize(`${cwName(s)} ${s.id||''}`).includes(normalize(cwReportSearch).trim());
}
function cwSetReportSearch(value){cwReportSearch=value;cwDiscussionPage=1;cwRenderReportCards();}
function cwDiscussionQueue(){
  const rows=cwReport.students.map((s,i)=>({s,i})).filter(({s})=>cwDiscussionMatches(s,cwReportFilter)&&cwReportSearchMatches(s)&&(!cwReportOnlyActions||cwStudentNeedsAction(s)));
  const pages=Math.max(1,Math.ceil(rows.length/20));cwDiscussionPage=Math.min(cwDiscussionPage,pages);
  const visible=rows.slice((cwDiscussionPage-1)*20,cwDiscussionPage*20);
  return `<section class="cw-discussion-queue"><div class="cw-queue-heading"><h3>${cwReportFilter==='discussionPending'?'مشاركات بانتظار التقييم':cwReportFilter==='discussionGraded'?'مشاركات تم تقييمها':cwReportFilter==='discussionMissing'?'طلاب لم يشاركوا بعد':'إجابات المناقشة'}</h3><span>${rows.length} طالب</span></div>${visible.map(({s,i})=>{
    const record=cwReport.discussions?.find(d=>d.student_key===s.key),d=record?.pendingAttempt?{...record.pendingAttempt,pendingAttempt:record.pendingAttempt}:record;
    const needsReview=!!d&&(d.score==null||!!d.pendingAttempt);
    return `<details class="cw-discussion-row" ${needsReview?'open':''}><summary><span class="cw-avatar">${cwEscape(cwName(s).trim().slice(0,1))}</span><span class="cw-discussion-student"><strong>${cwEscape(cwName(s))}</strong><small>${cwEscape(s.id||'')} · ${d?cwDate(d.submitted_at):'لم تصل مشاركة'}</small></span><span class="cw-discussion-status ${d?.score!=null?'graded':''}">${!d?'لم يشارك':d.pendingAttempt?'تحسين بانتظار التقييم':d.score==null?'بانتظار التقييم':`${d.score}/${cwReport.lesson.discussionMax}`}</span><span class="cw-fold-arrow">⌄</span></summary>${d?cwDiscussionReviewCard(s,i):'<div class="cw-discussion-empty">لم يرسل الطالب إجابته بعد. ستظهر هنا بعد إرسالها.</div>'}</details>`;
  }).join('')||'<div class="cw-empty-state">لا توجد مشاركات ضمن هذا الاختيار.</div>'}<div class="cw-queue-pagination"><button class="btn-out" ${cwDiscussionPage===1?'disabled':''} onclick="cwDiscussionPage--;cwRenderReportCards()">السابق</button><span>صفحة ${cwDiscussionPage} من ${pages}</span><button class="btn-out" ${cwDiscussionPage===pages?'disabled':''} onclick="cwDiscussionPage++;cwRenderReportCards()">التالي</button></div></section>`;
}
function cwReportDiscussionSummary(){
  const submissions=(cwReport.discussions||[]).filter(d=>cwReport.students.some(s=>s.key===d.student_key));
  const pending=submissions.filter(d=>d.score==null||d.pendingAttempt).length;
  return `<section class="card cw-discussion-hub"><details class="cw-student-discussion"><summary><span>سؤال مناقشة المحاضرة</span><span class="cw-discussion-label">${cwReport.lesson.discussionMax} درجات</span><span class="cw-fold-arrow">⌄</span></summary><div class="cw-student-discussion-body"><div class="cw-discussion-question"><p>${cwEscape(cwReport.lesson.discussionPrompt||'لم يُضف سؤال المناقشة لهذه المحاضرة بعد.')}</p></div></div></details><div class="cw-discussion-stats"><span>المشاركات المستلمة: <strong>${submissions.length}</strong></span><span>بانتظار التقييم: <strong>${pending}</strong></span><span>تم التقييم: <strong>${submissions.length-pending}</strong></span></div><div class="cw-discussion-hub-actions"><button class="btn-primary" onclick="cwReportFilter='discussions';cwDiscussionPage=1;cwReportOnlyActions=false;cwRenderReport()">عرض إجابات المناقشة</button><button class="btn-out" onclick="cwReportFilter='discussionPending';cwDiscussionPage=1;cwReportOnlyActions=false;cwRenderReport()">مناقشات تحتاج تقييمًا</button></div></section>`;
}
function cwReportTotals(s,l,discussion){
  const original=cwRecordedAttendance(s.attendance)?(s.attendance.score??cwAttendancePoints(s.attendance.percent,l.attendanceMax,l)):null;
  const attendance=s.result&&s.reflection?.score!=null?(cwRevisedAttendance(l)?Math.max(original??0,s.reflection.score):s.reflection.score):original,homework=s.result?.score??s.recordedGrades?.hw??null,disc=cwDiscussionBest(discussion,s.recordedGrades?.disc);
  return {original,attendance,homework,disc,total:attendance!=null&&homework!=null&&disc!=null?attendance+homework+disc:null};
}
function cwReportStudentCard(s,i){
  const l=cwReport.lesson,d=cwReport.discussions?.find(d=>d.student_key===s.key),points=cwReportTotals(s,l,d),state=cwStudentReportState(s);
  const statuses={live:'حضور مباشر مكتمل',partial:'حضور جزئي',absent:'غياب',unrecorded:'لم يُرصد الحضور',reviewed:'تعويض معتمد'};
  const value=(v,max)=>v==null?'<span class="cw-muted">بانتظار الرصد / التقييم</span>':`<strong>${v}<small> / ${max}</small></strong>`;
  const reflection=s.reflection?`<details class="cw-review-detail"><summary>تعويض الحضور · ${s.reflection.score==null?'بانتظار التصحيح':'تم الاعتماد'}</summary><div class="cw-review-body">${JSON.parse(s.reflection.answers_json).map((a,j)=>`<div class="cw-answer"><strong>${cwEscape(CW_REFLECTION_QUESTIONS[j])}</strong><p>${cwEscape(a)}</p></div>`).join('')}<div class="cw-review-fields"><label>درجة الحضور الجديدة (من ${l.attendanceMax})<input id="cwReviewScore${i}" type="number" step="1" min="0" max="${l.attendanceMax}" value="${s.reflection.score??''}"></label><label>تعليق المحاضر<textarea id="cwReviewFeedback${i}" placeholder="اكتب ملاحظتك للطالب">${cwEscape(s.reflection.feedback)}</textarea></label></div><button class="btn-primary" onclick="cwReview('${s.key}',${i},this)">حفظ درجة الحضور</button>${s.reflection.reviewed_at?`<p class="cw-muted">آخر اعتماد: ${cwDate(s.reflection.reviewed_at)}</p>`:''}</div></details>`:`${state==='absent'||state==='partial'?'<div class="cw-followup-note">لم يرسل تعويض الحضور بعد · يمكنه مشاهدة التسجيل والإجابة من مقرراتي.</div>':''}`;
  return `<article class="cw-student-card cw-state-${state}"><header><div class="cw-avatar">${cwEscape(cwName(s).trim().slice(0,1))}</div><div><h4>${cwEscape(cwName(s))}</h4><p class="cw-muted">${cwEscape(s.id||'')} · ${cwEscape(s.batch||'')}</p></div><span class="cw-status">${statuses[state]}</span></header><div class="cw-attendance-line"><span>الحضور المباشر</span><strong>${s.attendance&&!s.attendance.provisional?s.attendance.percent+'%':'لم يتم الرصد'}</strong></div><div class="cw-progress"><span style="width:${s.attendance?.percent??0}%"></span></div><div class="cw-grade-grid"><div><span>الحضور</span>${value(points.attendance,l.attendanceMax)}</div><div><span>الواجب</span>${value(points.homework,l.homeworkMax)}</div><div><span>المناقشة</span>${value(points.disc,l.discussionMax)}</div></div><div class="cw-total"><span>مجموع المحاضرة</span>${points.total==null?'<strong>بانتظار اكتمال التقييم</strong>':`<strong>${points.total}<small> / ${l.attendanceMax+l.homeworkMax+l.discussionMax}</small></strong>`}</div>${state==='reviewed'?`<div class="cw-followup-note">درجة الحضور الأصلية: ${points.original??'لم ترصد'} · الدرجة بعد التعويض: ${points.attendance}. لا تُجمع الدرجتان.</div>`:''}${cwHomeworkAnswers(s,l)}${cwGradingProgress(points)}${s.reflection?.score!=null&&!s.result?'<p class="cw-muted">تم تقييم التعويض؛ ينتظر إكمال الواجب الأساسي ليُحتسب في الحضور.</p>':''}${s.result?`<p class="cw-muted">الواجب: ${s.result.attempts} محاولات · أعلى نتيجة معتمدة</p>`:''}${d?`<details class="cw-review-detail" ${cwReportFilter==='discussions'||cwReportFilter==='discussionPending'?'open':''}><summary>مناقشة المحاضرة · ${d.pendingAttempt?'تحسين بانتظار التصحيح':d.score==null?'بانتظار التصحيح':'تم التقييم'}</summary>${cwDiscussionReviewCard(s,i)}</details>`:`<div class="cw-discussion-missing"><strong>مناقشة المحاضرة</strong>${s.recordedGrades?.disc!=null?`درجة مرصودة يدويًا: ${s.recordedGrades.disc}/${l.discussionMax} · لا يوجد سجل إجابة إلكترونية.`:'لم تصل مشاركة من الطالب بعد؛ تظهر الإجابة وخانة التقييم هنا بعد الإرسال.'}</div>`}${reflection}</article>`;
}
function cwRenderReport(){
  const l=cwReport.lesson,subject=cwData.subjects.find(s=>s.key===l.subject_key)||{},batches=[...new Set(cwData.subjects.map(s=>s.batch))],states=[['all','الكل'],['discussions','إجابات المناقشة'],['discussionPending','مناقشات للتقييم'],['discussionGraded','مناقشات مقيّمة'],['discussionMissing','لم يشاركوا'],['absent','الغياب'],['partial','الحضور الجزئي'],['live','الحضور المكتمل'],['pending','تعويضات تنتظر التصحيح'],['reviewed','تعويضات معتمدة'],['unrecorded','لم يُرصد']];
  const count=state=>cwReport.students.filter(s=>state==='all'?true:state.startsWith('discussion')?cwDiscussionMatches(s,state):state==='pending'?!!(s.reflection&&s.reflection.score==null):cwStudentReportState(s)===state).length;
  cwHost().innerHTML=`<div class="cw-report-shell"><section class="cw-report-hero"><span class="cw-eyebrow">متابعة المحاضرة</span><h2>${cwEscape(subject.name||l.title)}</h2><p>${cwEscape(subject.batch||'')} · ${cwEscape(l.title)}</p><div class="cw-report-selectors"><label>الدفعة<select onchange="cwSelectReportBatch(this.value)">${batches.map(b=>`<option value="${cwEscape(b)}" ${b===subject.batch?'selected':''}>${cwEscape(b)}</option>`).join('')}</select></label><label>المقرر<select onchange="cwSelectReportSubject(this.value)">${cwData.subjects.filter(s=>s.batch===subject.batch).map(s=>`<option value="${cwEscape(s.key)}" ${s.key===l.subject_key?'selected':''}>${cwEscape(s.name)}</option>`).join('')}</select></label><label>المحاضرة<select onchange="cwOpenReport(this.value)">${cwData.lessons.filter(x=>x.subject_key===l.subject_key).map(x=>`<option value="${cwEscape(x.id)}" ${x.id===l.id?'selected':''}>${cwEscape(x.title)}</option>`).join('')}</select></label></div></section><div class="cw-report-kpis">${[['all','طلاب المحاضرة'],['live','حضور مكتمل'],['absent','غياب'],['partial','حضور جزئي'],['pending','تعويضات للتصحيح'],['reviewed','تعويضات معتمدة']].map(([key,label])=>`<button onclick="cwReportFilter='${key}';cwRenderReport()"><strong>${count(key)}</strong><span>${label}</span></button>`).join('')}</div>${cwReportDiscussionSummary()}<section class="card"><div class="cw-report-toolbar"><div class="cw-report-tabs">${states.map(([key,label])=>`<button class="${cwReportFilter===key?'active':''}" onclick="cwReportFilter='${key}';cwRenderReport()">${label} <span>${count(key)}</span></button>`).join('')}</div><label class="cw-actions-filter"><input type="checkbox" ${cwReportOnlyActions?'checked':''} onchange="cwReportOnlyActions=this.checked;cwRenderReport()"> يحتاج تصحيحًا فقط</label></div>${currentUser.role==='admin'?'<details class="cw-review-detail"><summary>استيراد حضور هذه الدفعة من Zoom</summary><div class="cw-review-body"><input type="file" accept=".csv" onchange="cwPreviewZoom(this.files[0])"><div id="cwAttendancePreview"></div></div></details>':''}<label class="cw-report-search">بحث عن طالب<input id="cwReportSearch" value="${cwEscape(cwReportSearch)}" type="search" placeholder="الاسم أو رقم الطالب" oninput="cwSetReportSearch(this.value)"></label><div id="cwReportCards"></div><button class="btn-out" style="margin-top:20px" onclick="renderAcademicCoursework()">العودة إلى المحاضرات</button></section></div>`;
  cwRenderReportCards();
}
function cwRenderReportCards(){
  if(cwReportFilter.startsWith('discussion')){document.getElementById('cwReportCards').innerHTML=cwDiscussionQueue();return;}
  const groups=[['absent','الغياب — تعويض الحضور مطلوب'],['partial','الحضور الجزئي — يمكن استكمال الدرجة بالتعويض'],['live','الحضور المباشر المكتمل'],['reviewed','تعويض الحضور المعتمد'],['unrecorded','الحضور بانتظار الرصد']];
  document.getElementById('cwReportCards').innerHTML=groups.map(([state,title])=>{
    const selected=cwReport.students.map((s,i)=>({s,i})).filter(({s})=>cwReportSearchMatches(s)&&cwStudentReportState(s)===state&&(cwDiscussionMatches(s,cwReportFilter)||cwReportFilter==='all'||cwReportFilter===state||(cwReportFilter==='pending'&&s.reflection&&s.reflection.score==null))&&(!cwReportOnlyActions||cwStudentNeedsAction(s)));
    return selected.length?`<section class="cw-student-section"><h3>${title} <span>${selected.length}</span></h3><div class="cw-student-grid">${selected.map(({s,i})=>cwReportStudentCard(s,i)).join('')}</div></section>`:'';
  }).join('')||'<div class="cw-empty-state">لا توجد أسماء ضمن هذا الاختيار.</div>';
}
function cwSelectReportSubject(key){
  const lesson=cwData.lessons.find(l=>l.subject_key===key);
  if(!lesson){cwNotify('لم يتم إعداد محاضرات هذا المقرر بعد');cwRenderReport();return;}
  cwSelectedSubject=key;cwReportFilter='all';cwOpenReport(lesson.id);
}
function cwSelectReportBatch(batch){const subject=cwData.subjects.find(s=>s.batch===batch&&cwData.lessons.some(l=>l.subject_key===s.key));if(subject)cwSelectReportSubject(subject.key);else{cwNotify('لا توجد محاضرات معدة لهذه الدفعة');cwRenderReport();}}
async function cwReview(key, i, button) {
  try {
    button.disabled = true;
    const r = await cwApi("/review", {
      lessonId: cwActiveLesson,
      studentKey: key,
      score: document.getElementById(`cwReviewScore${i}`).value,
      feedback: document.getElementById(`cwReviewFeedback${i}`).value,
    });
    cwNotify(
      r.synced
        ? "تم اعتماد درجة الحضور"
        : "تم اعتماد التعويض؛ مزامنة الدرجة معلقة",
    );
    await cwOpenReport(cwActiveLesson);
  } catch (e) {
    cwNotify(e.message);
    button.disabled = false;
  }
}
async function cwRetrySync() {
  try {
    const r = await cwApi("/sync", {});
    cwNotify(`تمت مزامنة ${r.synced} سجل`);
  } catch (e) {
    cwNotify(e.message);
  }
}
function cwParseCsv(text) {
  const rows = [];
  let row = [],
    cell = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (c === "," && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((c === "\n" || c === "\r") && !quoted) {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}
const cwNormalize = (v) =>
  String(v || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u064b-\u065f\u0670]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/[^a-z0-9\u0600-\u06ff]/g, "");
async function cwPreviewZoom(file) {
  if (!file) return;
  cwPreview=null;
  document.getElementById('cwAttendancePreview').innerHTML='';
  try {
    const text = (await file.text()).replace(/^\uFEFF/, ""),
      rows = cwParseCsv(text),
      headerIndex = rows.findIndex((row) =>
        row.some((cell) => /^name(?: \(original name\))?$/i.test(cell.trim())),
      );
    if (headerIndex < 0) throw Error("لم يتم العثور على أعمدة سجل Zoom");
    const meeting=cwZoomMeetingPeriod(rows.slice(0,headerIndex));
    if(!meeting)throw Error('الملف يحتوي سجل المشاركين فقط، ولا يحدد مدة الاجتماع الفعلية. صدّري تقرير Zoom الذي يتضمن ملخص الاجتماع وبدايته ونهايته؛ لم يُعدّل أي حضور.');
    const headers = rows[headerIndex].map((x) => x.trim().toLowerCase()),
      col = (names) => names.map((x) => headers.indexOf(x)).find((i) => i >= 0),
      nameCol = col(["name (original name)", "name"]),
      emailCol = col(["email", "user email"]),
      joinCol = col(["join time"]),
      leaveCol = col(["leave time"]),waitingCol=col(['in waiting room']);
    if (joinCol == null || leaveCol == null)
      throw Error(
        "يلزم سجل Zoom المفصل الذي يحتوي وقت الدخول والخروج لحساب التداخل",
      );
    const people = new Map();
    for (const row of rows.slice(headerIndex + 1)) {
      if(waitingCol!=null&&/^(yes|نعم)$/i.test(String(row[waitingCol]||'').trim()))continue;
      const name = row[nameCol]?.trim();
      if (!name) continue;
      const email = row[emailCol]?.trim() || "",
        id = email.toLowerCase() || cwNormalize(name),
        start = cwZoomTimestamp(row[joinCol]),
        end = cwZoomTimestamp(row[leaveCol]);
      if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start)
        continue;
      const person = people.get(id) || { name, email, intervals: [] };
      person.intervals.push([start, end]);
      people.set(id, person);
    }
    if(!people.size)throw Error('لا توجد فترات حضور صالحة في الملف؛ لم يتم تعديل أي حضور');
    cwPreview = {
      meeting,
      sourceHash: Array.from(
        new Uint8Array(
          await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
        ),
        (v) => v.toString(16).padStart(2, "0"),
      ).join(""),
      rows: [...people.values()].map((person) => {
        const candidates = cwReport.students.filter(
          (s) =>
            (person.email &&
              String(s.email || "").toLowerCase() ===
                person.email.toLowerCase()) ||
            cwNormalize(cwName(s)) === cwNormalize(person.name) ||
            cwNormalize(s.id) === cwNormalize(person.name),
        );
        return {
          ...person,
          studentKey: candidates.length === 1 ? candidates[0].key : "",
        };
      }),
    };
    cwRenderAttendancePreview();
  } catch (e) {
    cwNotify(e.message);
  }
}
function cwUnionMinutes(intervals) {
  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
  let total = 0,
    last = null;
  for (const [start, end] of sorted) {
    if (!last) last = [start, end];
    else if (start <= last[1]) last[1] = Math.max(last[1], end);
    else {
      total += last[1] - last[0];
      last = [start, end];
    }
  }
  if (last) total += last[1] - last[0];
  return total / 60000;
}
function cwZoomTimestamp(value){
  const v=String(value||'').trim();
  if(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(v))return Date.parse(v);
  const us=v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if(us){let h=Number(us[4]);if(us[7])h=h%12+(/PM/i.test(us[7])?12:0);return Date.parse(`${us[3]}-${us[1].padStart(2,'0')}-${us[2].padStart(2,'0')}T${String(h).padStart(2,'0')}:${us[5]}:${us[6]||'00'}+03:00`);}
  if(/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2})?$/.test(v))return Date.parse(v.replace(' ','T')+(v.length===16?':00':'')+'+03:00');
  return NaN;
}
function cwZoomMeetingPeriod(rows){
  const norm=v=>String(v||'').trim().toLowerCase().replace(/[\s_-]+/g,'');
  const startNames=['starttime','meetingstarttime','actualstarttime','وقتالبداية','بدايةالاجتماع'],endNames=['endtime','meetingendtime','actualendtime','وقتالنهاية','نهايةالاجتماع'];
  for(let i=0;i<rows.length-1;i++){
    const header=rows[i].map(norm),startCol=header.findIndex(x=>startNames.includes(x)),endCol=header.findIndex(x=>endNames.includes(x));
    const durationCol=header.findIndex(x=>['duration','duration(minutes)','durationminutes','مدةالاجتماع'].includes(x));
    if(startCol<0||(endCol<0&&durationCol<0))continue;
    const start=cwZoomTimestamp(rows[i+1][startCol]);
    const minutes=Number(rows[i+1][durationCol]);
    const end=endCol>=0?cwZoomTimestamp(rows[i+1][endCol]):start+minutes*60000;
    if(Number.isFinite(start)&&Number.isFinite(end)&&end>start&&end-start<=86400000)return {start:new Date(start).toISOString(),end:new Date(end).toISOString(),durationMinutes:(end-start)/60000,source:'zoom_meeting_summary'};
  }
  return null;
}
function cwClipIntervals(intervals,meeting){
  const start=Date.parse(meeting.start),end=Date.parse(meeting.end);
  return intervals.map(([a,b])=>[Math.max(a,start),Math.min(b,end)]).filter(([a,b])=>b>a);
}
function cwRenderAttendancePreview() {
  const groups=cwAttendanceReviewGroups(cwPreview.rows,cwReport.students);
  const renderRows=list=>list.map(({row,i})=>`<div style="display:flex;gap:8px;margin:8px 0;flex-wrap:wrap"><span>${cwEscape(row.name)} (${Math.round(cwUnionMinutes(cwClipIntervals(row.intervals,cwPreview.meeting)))} دقيقة)</span><select onchange="cwSetAttendanceMatch(${i},this.value)"><option value="">بحاجة للمراجعة — دون تغيير درجات</option><option value="__exclude" ${row.excluded?'selected':''}>خارج الدفعة / استبعاد — لن يتأثر</option>${cwReport.students.map(s=>`<option value="${cwEscape(s.key)}" ${s.key===row.studentKey?'selected':''}>${cwEscape(cwName(s))}</option>`).join('')}</select></div>`).join('')||'<p>لا توجد أسماء.</p>';
  document.getElementById('cwAttendancePreview').innerHTML=`<section style="border:1px solid #dbe5ff;padding:14px;border-radius:14px"><h3>اعتماد حضور دفعة ${cwEscape(cwData.subjects.find(s=>s.key===cwReport.lesson.subject_key)?.batch||'المقرر المختار')}</h3><p>مدة الاجتماع: ${Math.round(cwPreview.meeting.durationMinutes*100)/100} دقيقة · من ${cwDate(cwPreview.meeting.start)} إلى ${cwDate(cwPreview.meeting.end)}</p><p>عند الاعتماد يُرصد حضور الأسماء المرتبطة، ويُرصد غياب 0 لبقية طلاب هذه الدفعة. راجع مطابقة الأسماء أولًا. يمكنك استيراد الملف نفسه للدفعة الأخرى.</p><h4>حضور مرتبط (${groups.linked.length})</h4>${renderRows(groups.linked)}<h4>أسماء بحاجة للمراجعة (${groups.review.length})</h4>${renderRows(groups.review)}<h4>أسماء خارج الدفعة / مستبعدة (${groups.excluded.length})</h4>${renderRows(groups.excluded)}<h4>طلاب سيُرصد لهم غياب 0 (${groups.missing.length})</h4><p>الأسماء غير المرتبطة بتقرير Zoom تُحسب غائبة عند اعتماد التقرير.</p>${groups.missing.map(s=>`<p>${cwEscape(cwName(s))} — غياب 0</p>`).join('')||'<p>جميع طلاب الدفعة مرتبطون بالسجل.</p>'}<button class="btn btn-primary" onclick="cwApproveAttendance(this)">اعتماد حضور الدفعة المختارة فقط</button></section>`;
}
function cwAttendanceReviewGroups(rows,students){
  const indexed=rows.map((row,i)=>({row,i})),linked=indexed.filter(x=>x.row.studentKey),review=indexed.filter(x=>!x.row.studentKey&&!x.row.excluded),excluded=indexed.filter(x=>!x.row.studentKey&&x.row.excluded),keys=new Set(linked.map(x=>x.row.studentKey));
  return {linked,review,excluded,missing:students.filter(s=>!keys.has(s.key))};
}
function cwSetAttendanceMatch(i,value){cwPreview.rows[i].studentKey=value==='__exclude'?'':value;cwPreview.rows[i].excluded=value==='__exclude';cwRenderAttendancePreview();}
async function cwApproveAttendance(button) {
  try {
    if(!cwPreview?.rows?.length)throw Error('استورد سجل الحضور وراجع المطابقة أولًا');
    if(!cwPreview.rows.some(row=>row.studentKey))throw Error('لم يتم ربط أي اسم بحساب طالب');
    button.disabled = true;
    const confirmedAbsentKeys=cwAttendanceReviewGroups(cwPreview.rows,cwReport.students).missing.map(s=>s.key);
    const groups = new Map();
    for (const row of cwPreview.rows)
      if (row.studentKey) {if(!groups.has(row.studentKey))groups.set(row.studentKey,[]);groups.get(row.studentKey).push(...row.intervals);}
    const rows = [...groups].map(([studentKey, intervals]) => ({
      studentKey,
      percent: Math.min(
        100,
        Math.round(
          (cwUnionMinutes(cwClipIntervals(intervals,cwPreview.meeting)) / cwPreview.meeting.durationMinutes) *
            10000,
        ) / 100,
      ),
    }));
    for(const studentKey of confirmedAbsentKeys)if(!groups.has(studentKey))rows.push({studentKey,percent:0,kind:'confirmed_absence'});
    const r = await cwApi("/attendance", {
      lessonId: cwActiveLesson,
      sourceHash: cwPreview.sourceHash,
      meeting:cwPreview.meeting,
      rows,
      confirmedAbsentKeys,
      completeRoster:true,
    });
    if(r.productivity?.recorded&&typeof applyImportedProductivity==='function')applyImportedProductivity(r.productivity);
    cwNotify(
      `تم اعتماد ${r.count} سجل${r.productivity?.recorded?' · احتُسبت مدة الاجتماع ضمن إنتاجية المحاضر':r.productivity?.reason==='LECTURER_NOT_ASSIGNED'?' · لم تُحتسب الإنتاجية: اربطي المحاضر بالمقرر ثم أعيدي الاعتماد':''}${r.pending ? ` · ${r.pending} درجات بانتظار المزامنة` : ""}`,
    );
    cwPreview = null;
    await cwOpenReport(cwActiveLesson);
  } catch (e) {
    cwNotify(e.message);
    button.disabled = false;
  }
}

function cwGradingProgress(points){const recorded=[points.attendance,points.homework,points.disc].filter(value=>value!=null).length;return `<div class="cw-grading-progress"><span>اكتمال رصد درجات المحاضرة: ${recorded}/3</span><progress max="3" value="${recorded}" aria-label="اكتمال رصد درجات المحاضرة"></progress></div>`;}
function cwHomeworkAnswers(student,lesson){
 const attempts=student.homeworkAttempts||[];if(!attempts.length)return '';
 let questions=[];try{questions=JSON.parse(lesson.questions_json||'[]');}catch{}
 return `<details class="cw-review-detail cw-homework-answers"><summary>إجابات الواجب — ${attempts.length} محاولات</summary><div class="cw-review-body">${attempts.map((attempt,index)=>{let answers=[];try{answers=JSON.parse(attempt.answers_json||'[]');}catch{}return `<section class="cw-answer"><strong>المحاولة ${index+1} · ${attempt.score}/${lesson.homeworkMax}</strong><p class="cw-muted">${cwDate(attempt.submitted_at)}</p>${questions.map((question,i)=>`<div><strong>${cwEscape(question.prompt||'السؤال '+(i+1))}</strong><p>إجابة الطالب: ${cwEscape(Number.isInteger(answers[i])?question.choices?.[answers[i]]??'إجابة غير متوفرة':'لم يُجب')} · ${answers[i]===question.correct?'صحيحة':'غير صحيحة'}</p></div>`).join('')}</section>`;}).join('')}</div></details>`;
}

// Display authoritative coursework results even while the grade ledger sync is pending.
function cwMergeStudentGrade(grade,subjectKey){
 if(typeof currentUser==='undefined'||currentUser?.role!=='student'||!cwData)return grade;
 const rows=cwData.lessons.filter(l=>l.subject_key===subjectKey);
 if(!rows.length)return grade;
 const merged={...grade};
 for(const l of rows){
  const week=`w${l.week}`,hw=l.result?.score??l.recordedGrades?.hw;
  if(hw!=null){merged[`${week}_hw`]=hw;merged[`${week}_hwEntered`]=true;}
  if(cwRecordedAttendance(l.attendance)){const a=l.attendance;const score=a.score??(l.attendanceMax===3?cwAttendancePoints(a.percent,l.attendanceMax,l):a.percent>=80?l.attendanceMax:null);if(score!=null)merged[`${week}_attend`]=score;}
  if(l.reflection?.score!=null&&l.result!=null)merged[`${week}_attend`]=cwRevisedAttendance(l)?Math.max(merged[`${week}_attend`]??0,l.reflection.score):l.reflection.score;
  if(merged[`${week}_attend`]!=null)merged[`${week}_attendEntered`]=true;
  for(const name of ['hwNote','attendNote','hwAutoMissed','attendProvisional'])if(l.recordedGrades?.[name]!=null)merged[`${week}_${name}`]=l.recordedGrades[name];
  merged[`${week}_disc`]=cwDiscussionBest(l.discussion,l.recordedGrades?.disc);
 }
 return merged;
}

async function cwViewAnswers(id){
 try{const data=await cwApi('/answers',{lessonId:id});cwHost().innerHTML=`<section class="card cw-answer-review"><button class="btn-out" onclick="renderAcademicCoursework()">العودة إلى مقرراتي</button><h2>إجاباتي في الواجب</h2><p>الدرجة: <strong>${cwEscape(data.score)}/${cwEscape(data.max)}</strong> · المحاولة المعروضة: ${cwDate(data.submittedAt)}</p>${data.questions.map((q,i)=>`<article class="cw-mcq-card"><h3>${i+1}. ${cwEscape(q.prompt)}</h3><p class="${q.isCorrect?'cw-answer-correct':'cw-answer-incorrect'}">${q.isCorrect?'✓ إجابتك صحيحة':'إجابتك غير صحيحة'}</p>${q.choices.map((choice,j)=>`<div class="cw-reviewed-choice ${j===q.selected?'cw-reviewed-selected':''}">${cwEscape(choice)}${j===q.selected?' <strong>← إجابتك</strong>':''}</div>`).join('')}</article>`).join('')}</section>`;}catch(error){cwNotify(error.message);}
}
