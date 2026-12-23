/* Professional programme for its lecturers: next meeting, answers waiting for a comment, own units and trainees.
   A lecturer comments on discussions here; attendance and grades are for reading only. */
(root=>{'use strict';
  const esc=v=>escapeHtml(v),arg=v=>esc(`'${String(v??'').replace(/[\\']/g,'\\$&')}'`),host=()=>document.getElementById('mainContent');
  const riyadh=(v,o)=>new Intl.DateTimeFormat('ar-SA-u-nu-latn-ca-gregory',{...o,timeZone:'Asia/Riyadh'}).format(v);
  const count=n=>n===0?'لا يوجد متدربون':n===1?'متدرب واحد':n===2?'متدربان':n<=10?`${n} متدربين`:`${n} متدربًا`;
  const number=v=>v!==undefined&&v!==null&&v!==''&&Number.isFinite(Number(v))?Number(v):null;
  const REVIEW={passed:'تمت المراجعة',needs_followup:'بحاجة متابعة'};
  let view='',owner=null,results=null,resultsFailed=false,resultsFor=null,saving='';
  const typed=new Map();
  const own=()=>{if(owner!==currentUser){owner=currentUser;view='';results=null;resultsFailed=false;resultsFor=null;saving='';typed.clear();}};
  const node=(name,row)=>professionalStudentNode(dbData[name],row.studentKey,dbData.students?.[row.studentKey])?.[PROFESSIONAL_PROGRAM_ID]||{};
  const nameOf=row=>getStudentDisplayName(dbData.students?.[row.studentKey]||{});

  function meeting(s,unit){
    const value=professionalSessionValue(s),dated=String(value).length<=10,start=professionalDate(value)?.getTime()||0,end=start?(dated?professionalDate(value,true).getTime():start+(Number(s.durationMinutes)||120)*60000):0,now=Date.now();
    return {...s,unit,start,dated,past:!!start&&now>=end,live:!!start&&!dated&&now>=start-900000&&now<end,zoom:professionalSafeUrl(s.zoomUrl),pdf:professionalSafeUrl(s.pdfUrl),recording:professionalSafeUrl(s.recordingUrl)};
  }
  const when=m=>m.start?riyadh(new Date(m.start),{weekday:'long',day:'numeric',month:'long',...(m.dated?{}:{hour:'numeric',minute:'2-digit'})}):'لم يُحدد الموعد بعد';
  const meetingName=m=>m.title||`اللقاء ${m.order}`;
  function read(){
    return getProfessionalLecturerUnits().map(item=>{
      const key=`${item.cohortId}/${item.id}`,meetings=professionalUnitSessions(item.unit).map(s=>meeting(s,item)),questions=SulukeraPro.questionKeys(item.unit);
      const rows=getProfessionalEnrollmentRows(item.trackKey,item.cohortId).map(row=>({row,name:nameOf(row),progress:node('professionalProgress',row).units?.[item.id]||{},answers:node('professionalDiscussions',row)[item.id]||{},review:node('professionalDiscussionReviews',row)[item.id]||{}})).sort((a,b)=>a.name.localeCompare(b.name,'ar'));
      // Attendance counts only meetings that were actually recorded for someone in this unit.
      const held=meetings.filter(m=>rows.some(p=>{const s=p.progress.sessions?.[m.key]||{};return number(s.attendancePercent)!==null||s.attended===true||s.present===true;}));
      rows.forEach(p=>{const got=held.map(m=>{const s=p.progress.sessions?.[m.key]||{};return number(s.attendancePercent)??(s.attended===true||s.present===true?100:0);});p.attendance=got.length?Math.round(got.reduce((a,b)=>a+b,0)/got.length):null;p.answered=['q1','q2'].some(k=>String(p.answers[k]||'').trim());p.reviewed=!!(p.review.status||p.review.comment);});
      return {...item,key,meetings,questions,rows,held};
    }).filter(item=>item.unit.status==='published'||item.meetings.some(m=>m.start)||item.rows.some(p=>p.answered));
  }
  const place=u=>[u.track.title||'مسار الممارس OBM-P',u.cohortName].filter(Boolean).join('، ');
  const waiting=units=>units.flatMap(u=>u.rows.filter(p=>p.answered&&!p.reviewed).map(p=>({u,p})));

  function reviewForm(u,p){
    const id=`${p.row.studentKey}_${u.id}`,draft=typed.get(id)||{},status=draft.status??p.review.status??'passed';
    return `<form class="lp-ask" data-review="${esc(id)}" onsubmit="event.preventDefault();SulukeraLecturerProgram.save(${arg(p.row.studentKey)},${arg(u.id)},this)">
      ${['q1','q2'].filter(k=>String(p.answers[k]||'').trim()).map(k=>`<div class="lp-answer">${u.unit.discussionQuestions?.[k]?`<p class="lp-muted">${professionalQuestionHtml(u.unit.discussionQuestions[k])}</p>`:''}<p>${esc(p.answers[k])}</p></div>`).join('')}
      <label>تعليقك للمتدرب<textarea rows="3" maxlength="4000" id="professional_review_${esc(id)}">${esc(draft.comment??p.review.comment??'')}</textarea></label>
      <div class="lp-review"><label>الحالة<select id="professional_review_status_${esc(id)}">${Object.entries(REVIEW).map(([k,t])=>`<option value="${k}" ${k===status?'selected':''}>${t}</option>`).join('')}</select></label><button class="lp-link is-main" ${saving===id?'disabled':''}>${p.reviewed?'حفظ التعديل':'إرسال التعليق'}</button></div><p class="lp-error" role="alert"></p></form>`;
  }
  const file=(label,href,title)=>href?`<button type="button" class="lp-link" onclick="openProfessionalLecturerResource('${encodeURIComponent(href).replace(/'/g,'%27')}','${encodeURIComponent(title).replace(/'/g,'%27')}')">${label}</button>`:'';
  const join=(m,main=true)=>m.zoom?`<a class="lp-link${main?' is-main':''}" href="${esc(m.zoom)}" target="_blank" rel="noopener noreferrer">${m.live?'دخول اللقاء الآن':'دخول Zoom'}</a>`:'';
  function meetingRow(m){
    const session=m,files=[m.past?'':join(m,false),file('الملف',m.pdf,`${m.unit.unit.title}، ${meetingName(m)}`),file('التسجيل',m.recording,`${m.unit.unit.title}، ${meetingName(m)}`)].join('');
    return `<div class="lp-row"><div><strong>${esc(meetingName(m))}</strong><span>${esc(when(m))}</span></div><div class="lp-links">${files||`<span class="lp-muted">${m.past?'لا توجد ملفات':'لم تُضف الروابط بعد'}</span>`}</div></div>${professionalSheetResources(session)}`;
  }
  function home(units){
    const next=units.flatMap(u=>u.meetings).filter(m=>m.start&&!m.past).sort((a,b)=>a.start-b.start)[0],talks=waiting(units);
    const unitRow=u=>{const later=u.meetings.filter(m=>m.start&&!m.past).sort((a,b)=>a.start-b.start)[0],state=later?(u.meetings.some(m=>m.past)?`اللقاء القادم ${when(later)}`:`تبدأ ${when(later)}`):u.meetings.some(m=>m.start)?'انتهت لقاءاتها':'لم تُحدد مواعيدها بعد';return `<button type="button" class="lp-row lp-open" onclick="SulukeraLecturerProgram.open(${arg(u.key)})"><span><strong>${esc(u.unit.title)}</strong><span>${esc([place(u),count(u.rows.length)].join('، '))}</span></span><span>${esc(state)}</span></button>`;};
    return `<h1>البرنامج المهني</h1>
      <section class="lp-next"><div><span>${next?.live?'مباشر الآن':'اللقاء القادم'}</span><h2>${next?esc(next.unit.unit.title):'لا يوجد لقاء قادم'}</h2><p>${next?esc([meetingName(next),when(next),next.unit.cohortName].filter(Boolean).join('، ')):'تظهر المواعيد هنا بعد أن تعتمدها الإدارة.'}</p></div>${next?join(next)||'<span>لم يُضف الرابط بعد</span>':''}</section>
      ${talks.length?`<section><h2>مناقشات بانتظار تعليقك (${talks.length})</h2>${talks.map(({u,p})=>`<details class="lp-person" data-key="${esc(`w:${u.key}/${p.row.studentKey}`)}"><summary class="lp-row"><div><strong>${esc(p.name)}</strong><span>${esc([u.unit.title,u.cohortName].filter(Boolean).join('، '))}</span></div><span class="lp-more">قراءة والتعليق</span></summary>${reviewForm(u,p)}</details>`).join('')}</section>`:''}
      <section><h2>وحداتي</h2>${units.map(unitRow).join('')}</section>
      <section><h2>الاختبار النهائي</h2><div data-results>${resultsMarkup()}</div></section>`;
  }
  function trainee(u,p){
    const state=!u.questions.length?'':p.reviewed?REVIEW[p.review.status]||'تم التعليق':p.answered?'بانتظار تعليقك':'لم يكتب بعد',facts=[p.attendance===null?'لم يُرصد حضوره بعد':`الحضور ${p.attendance}%`,state].filter(Boolean).join('، ');
    return p.answered?`<details class="lp-person" data-key="${esc(`${u.key}/${p.row.studentKey}`)}"><summary class="lp-row"><div><strong>${esc(p.name)}</strong><span>${esc(facts)}</span></div><span class="lp-more">المناقشة</span></summary>${reviewForm(u,p)}</details>`:`<div class="lp-row"><div><strong>${esc(p.name)}</strong><span>${esc(facts)}</span></div></div>`;
  }
  function unit(u){
    const held=u.held.length;
    return `<button type="button" class="lp-back" onclick="SulukeraLecturerProgram.open('')">كل الوحدات</button><h1>${esc(u.unit.title)}</h1><p class="lp-muted">${esc([place(u),count(u.rows.length)].join('، '))}</p>
      <section><h2>اللقاءات</h2>${u.meetings.map(meetingRow).join('')}</section>
      ${u.questions.length?`<section><h2>أسئلة النقاش</h2><ol class="lp-list">${u.questions.map(k=>`<li>${professionalQuestionHtml(u.unit.discussionQuestions[k])}</li>`).join('')}</ol></section>`:''}
      <section><h2>المتدربون</h2>${u.rows.map(p=>trainee(u,p)).join('')||'<p class="lp-muted">لا يوجد متدربون في هذه الوحدة بعد.</p>'}<p class="lp-muted">${held?`الحضور محسوب من ${held===1?'لقاء واحد مرصود':held===2?'لقاءين مرصودين':`${held} لقاءات مرصودة`}. الرصد من الإدارة.`:'يظهر الحضور بعد أن ترصده الإدارة.'}</p></section>`;
  }

  function resultsMarkup(){
    if(resultsFailed)return '<p class="lp-muted" role="alert">تعذر تحميل نتائج الاختبار.</p><button type="button" class="lp-link" onclick="SulukeraLecturerProgram.retry()">إعادة المحاولة</button>';
    if(!results)return '<p class="lp-muted" role="status">جاري تحميل النتائج…</p>';
    const {rows,reports}=results;if(!rows.length&&!reports.length)return '<p class="lp-muted">لا توجد نتائج بعد.</p>';
    return `${rows.length?`<div class="lp-scroll"><table class="lp-table"><thead><tr><th>المتدرب</th><th>المحاولات</th><th>أعلى نتيجة<small>من 20</small></th><th>الحالة</th><th>تقييم البرنامج</th></tr></thead><tbody>${rows.map(r=>`<tr><th scope="row">${esc(getStudentDisplayName(dbData.students?.[r.student_key]||{}))}</th><td>${Number(r.attempt_count)||0}</td><td>${r.best_score==null?'—':Number(r.best_score)}</td><td>${r.best_score!=null&&Number(r.best_score)>=16?'مجتاز':'لم يجتز بعد'}</td><td>${Number(r.evaluated)?'مكتمل':'لم يكتمل'}</td></tr>`).join('')}</tbody></table></div>`:''}${reports.map(r=>`<p class="lp-muted">اعتمدت الإدارة تقرير رضا المتدربين (${Number(r.responseCount)||0} استجابة)، وتجده في صفحة التقييم.</p>`).join('')}`;
  }
  async function loadResults(){
    if(resultsFor===currentUser)return;const user=currentUser,final=r=>(r.subject_key||r.subjectKey)==='professional_organizational_behavior_final';resultsFor=user;resultsFailed=false;
    try{const [a,b]=await Promise.all([secureExamRequest('/lecturer/results'),secureExamRequest('/lecturer/evaluations')]);if(user!==currentUser)return;results={rows:(a.results||[]).filter(final),reports:(b.evaluations||[]).filter(final)};}
    catch(error){console.error(error);if(user!==currentUser)return;resultsFailed=true;resultsFor=null;}
    const box=currentAppTab==='professional-teaching'&&host().querySelector('[data-results]');if(box)box.innerHTML=resultsMarkup();
  }

  function render(){
    own();const box=host(),units=read();
    if(!units.length){box.innerHTML='<div class="lp"><h1>البرنامج المهني</h1><p class="lp-muted">لا توجد وحدة مهنية متاحة ومسندة إلى حسابك حاليًا.</p></div>';return;}
    // A live update must not take away what is being written, the cursor, or an opened trainee.
    const active=document.activeElement,held=active?.id&&box.contains(active)?{id:active.id,from:active.selectionStart,to:active.selectionEnd}:null,open=new Set([...box.querySelectorAll('details[open]')].map(d=>d.dataset.key));
    const current=units.find(u=>u.key===view);if(!current)view='';
    box.innerHTML=`<div class="lp">${current?unit(current):home(units)}</div>`;
    box.querySelectorAll('details').forEach(d=>{d.open=open.has(d.dataset.key);});
    box.querySelectorAll('[data-review]').forEach(form=>{const note=()=>typed.set(form.dataset.review,{comment:form.querySelector('textarea').value,status:form.querySelector('select').value});form.oninput=note;form.onchange=note;});
    if(held){const el=document.getElementById(held.id);el?.focus({preventScroll:true});if(el?.setSelectionRange&&held.from!==null)try{el.setSelectionRange(held.from,held.to);}catch{}}
    if(!current)void loadResults();
  }
  async function save(studentKey,unitId,form){
    const id=`${studentKey}_${unitId}`,area=form.querySelector('textarea'),error=form.querySelector('.lp-error'),button=form.querySelector('button');if(saving)return;
    const status=form.querySelector('select').value,comment=area.value.trim();
    if(status==='needs_followup'&&!comment){error.textContent='اكتب للمتدرب ما يحتاج متابعته.';area.focus();return;}
    saving=id;button.disabled=true;error.textContent='';
    const payload={comment,status,reviewedAt:new Date().toISOString(),reviewedBy:currentUser.data?.username||currentUser.fbKey,reviewedByName:currentUser.data?.name||''};
    try{
      await fbRef(`professionalDiscussionReviews/${studentKey}/${PROFESSIONAL_PROGRAM_ID}/${unitId}`).set(payload);
      const all=dbData.professionalDiscussionReviews??={};((all[studentKey]??={})[PROFESSIONAL_PROGRAM_ID]??={})[unitId]=payload;
      const later=typed.get(id);if(!later||later.comment.trim()===comment&&later.status===status)typed.delete(id);
      saving='';toast('حُفظ تعليقك ووصل للمتدرب');if(currentAppTab==='professional-teaching')render();
    }catch(problem){console.error(problem);saving='';const now=host().querySelector(`[data-review="${CSS.escape(id)}"]`);if(now){now.querySelector('.lp-error').textContent='تعذر الحفظ، وتعليقك ما زال مكتوبًا. حاول مرة أخرى.';now.querySelector('button').disabled=false;}}
  }
  root.renderProfessionalLecturerPortal=render;
  root.SulukeraLecturerProgram={save,open(key){view=key;render();scrollTo({top:0});},retry(){resultsFor=null;resultsFailed=false;const box=host().querySelector('[data-results]');if(box)box.innerHTML=resultsMarkup();void loadResults();}};
})(window);
