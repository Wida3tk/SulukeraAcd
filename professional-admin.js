/* Professional programme for the administration: trainees and what each one still needs, attendance and recordings, and the
   shared programme editor. Presentation only: statuses, imports and saving stay in their existing functions. */
(root=>{'use strict';
  const PID=()=>PROFESSIONAL_PROGRAM_ID,esc=v=>escapeHtml(v),arg=v=>esc(`'${String(v??'').replace(/[\\']/g,'\\$&')}'`);
  const many=(n,one,two,few,lots)=>n===1?one:n===2?two:n<=10?`${n} ${few}`:`${n} ${lots}`;
  const by=([,a],[,b])=>(a.order||0)-(b.order||0),TRACK={track_1:'OBM-P',track_2:'OBM-E',track_3:'OBM-C'};
  const riyadh=(v,o)=>new Intl.DateTimeFormat('ar-SA-u-nu-latn-ca-gregory',{...o,timeZone:'Asia/Riyadh'}).format(v);
  const startOf=s=>{const v=String(s?.scheduledAt||'');return v.length>10?Date.parse(v.slice(0,16)+':00+03:00')||0:0;};
  const day=t=>riyadh(new Date(t),{weekday:'long',day:'numeric',month:'long'});
  const ended=s=>{const start=startOf(s);return !!start&&Date.now()>=start+(Number(s.durationMinutes)||120)*60000;};
  const opened=new Set();let shown=false;
  // Folded parts stay as they were when a page is drawn again.
  const keep=host=>host.querySelectorAll('details[data-key]').forEach(d=>{d.open=opened.has(d.dataset.key);d.ontoggle=()=>{opened[d.open?'add':'delete'](d.dataset.key);};});
  const number=v=>v!==undefined&&v!==null&&v!==''&&Number.isFinite(Number(v))?Number(v):null;
  const unitsOf=()=>professionalAttendanceUnits(getProfessionalProgram()).filter(item=>item.unit.status==='published');
  const record=(studentKey,unitId,key)=>professionalProgressData?.[studentKey]?.[PID()]?.units?.[unitId]?.sessions?.[key]||{};

  /* A meeting counts only once its attendance was recorded for this cohort, so future meetings never lower anybody. */
  function recordedMeetings(rows){
    const taken=new Set(Object.values(professionalAttendanceImportsData||{}).filter(r=>(r.cohortId||'main')===professionalCohortId).map(r=>`${r.unitId}/${r.sessionKey}`));
    for(const row of rows)for(const [unitId,unit] of Object.entries(professionalProgressData?.[row.studentKey]?.[PID()]?.units||{}))for(const [key,s] of Object.entries(unit.sessions||{}))if(number(s.attendancePercent)!==null||s.attended===true)taken.add(`${unitId}/${key}`);
    return taken;
  }
  function follow(row,taken){
    const key=row.studentKey,states=professionalUnitStates(key),reviews=professionalDiscussionReviewsData?.[key]?.[PID()]||{},exams=professionalExamTally(key),reasons=[];
    const assignments=recordingsReady()?recordingAdminData.assignments.filter(a=>a.student_key===key&&Number(a.approved)===1):[];
    const units=states.map(state=>{
      const {item}=state,held=Object.entries(item.unit.sessions||{}).sort(by).filter(([k])=>taken.has(`${item.unitId}/${k}`)).map(([k,s])=>{
        const live=record(key,item.unitId,k),percent=number(live.attendancePercent)??(live.attended===true?100:0),made=assignments.some(a=>a.unit_id===item.unitId&&a.session_key===k);
        return {percent,made,title:s.title||k.replace('session_','اللقاء '),full:made||percent>=80||live.attended===true};
      });
      const questions=SulukeraPro.questionKeys(item.unit).length,over=Object.values(item.unit.sessions||{}).some(s=>startOf(s))&&Object.values(item.unit.sessions||{}).every(s=>!startOf(s)||ended(s));
      return {state,item,held,questions,review:reviews[item.unitId]||{},late:questions>0&&!state.discussion&&over};
    });
    const held=units.flatMap(u=>u.held),missed=held.filter(h=>!h.full).length;
    if(missed)reasons.push(many(missed,'لقاء لم يكتمل حضوره','لقاءان لم يكتمل حضورهما','لقاءات لم يكتمل حضورها','لقاءً لم يكتمل حضوره'));
    units.filter(u=>u.late).forEach(u=>reasons.push(`لم تُكتب مناقشة ${u.item.unit.title}`));
    units.filter(u=>u.review.status==='needs_followup').forEach(u=>reasons.push(`طلب المحاضر متابعة ${u.item.unit.title}`));
const results=SulukeraPro.approved(professionalProgressData?.[key]?.[PID()]?.examResults),failed=results.filter(([,r])=>r.passed!==true).length,none=exams.total-results.length;
    if(failed)reasons.push(many(failed,'اختبار لم يُجتز','اختباران لم يُجتازا','اختبارات لم تُجتز','اختبارًا لم يُجتز'));
    if(none>0)reasons.push(many(none,'اختبار دون نتيجة','اختباران دون نتيجة','اختبارات دون نتيجة','اختبارًا دون نتيجة'));
    return {...row,units,exams,reasons,held:held.length,attendance:held.length?Math.round(held.reduce((n,h)=>n+h.percent,0)/held.length):null,done:states.filter(s=>s.complete).length,total:states.length,
      waiting:units.filter(u=>u.state.discussion&&!u.review.status&&!u.review.comment).length,talks:units.filter(u=>u.questions).length,written:units.filter(u=>u.questions&&u.state.discussion).length};
  }
  const recordingsReady=()=>typeof recordingAdminData!=='undefined'&&Array.isArray(recordingAdminData?.assignments);

  const REVIEW={passed:'تمت المراجعة',needs_followup:'بحاجة متابعة'};
  function traineeRow(t){
    const student=t.student,index=students.findIndex(s=>s._fbKey===t.studentKey),selected=t.selectedTracks||{track_1:true},requests=professionalStudentRequestCount(t.studentKey);
    const tracks=['track_1','track_2','track_3'].filter(k=>selected[k]??k==='track_1').map(k=>TRACK[k]).join('، '),live=t.accountStatus==='active';
    const cell=(label,value)=>`<span class="pa-num"><b>${value}</b><small>${label}</small></span>`;
    return `<details class="pa-row" data-key="t:${esc(t.studentKey)}"><summary><span class="pa-who"><strong>${esc(student?getStudentFullName(student):t.studentKey)}</strong><small>${esc([student?.id,tracks].filter(Boolean).join('، '))}</small>${live?'':studentAccountBadge(t.accountStatus)}${live&&t.reasons.length?`<small class="pa-why">${esc(t.reasons.slice(0,3).join('، '))}${t.reasons.length>3?'، وغيرها':''}</small>`:''}</span>
      <span class="pa-nums">${cell('الحضور',t.attendance===null?'—':`${t.attendance}%`)}${cell('المناقشات',t.talks?`${t.written}/${t.talks}`:'—')}${cell('الاختبارات',t.exams.total?`${t.exams.passed}/${t.exams.total}`:'—')}${cell('الوحدات',`${t.done}/${t.total}`)}</span></summary>
      <div class="pa-body">${t.units.map(u=>{const missed=u.held.filter(h=>!h.full);return `<div class="pa-unit"><strong>${esc(u.item.unit.title)}${u.state.complete?' <span class="badge badge-pass">مكتملة</span>':''}</strong><p>${[
        u.held.length?`حضور كامل في ${u.held.filter(h=>h.full).length} من ${u.held.length} لقاءات مرصودة`:'لم يُرصد حضور بعد',
        ...missed.map(h=>`${h.title}: ${h.percent?`حضر ${h.percent}%`:'غياب'}`),
        ...u.held.filter(h=>h.made).map(h=>`${h.title}: عُوّض بالتسجيل`),
        u.questions?(u.state.discussion?'كُتبت المناقشة':'لم تُكتب المناقشة'):'',
        u.state.discussion?(REVIEW[u.review.status]||'بانتظار تعليق المحاضر'):'',
        u.state.examRequired?(u.state.examPassed?'اجتاز الاختبار':'الاختبار لم يكتمل'):''].filter(Boolean).map(esc).join('، ')}</p>${u.review.comment?`<p class="pa-said">تعليق المحاضر: ${esc(u.review.comment)}</p>`:''}</div>`;}).join('')||'<p class="ah-empty">لا توجد وحدة متاحة في مساره بعد.</p>'}
      <div class="pa-actions">${index>=0?`<button class="btn btn-sm" onclick="openStudentProfile(${index})">ملف المتدرب</button>`:''}${requests?`<button class="btn btn-sm" onclick="navTo('alerts',null)">الطلبات المفتوحة (${requests})</button>`:''}${professionalMoveButton(t.studentKey)}<button class="btn btn-sm" onclick="toggleProfessionalStudentStatus(${arg(t.studentKey)})">حالة الحساب</button></div></div></details>`;
  }
  const TABS=[['active','كل النشطين',t=>t.accountStatus==='active'],['need','يحتاجون متابعة',t=>t.status==='active'&&t.reasons.length>0],['inactive','حسابات غير نشطة',t=>t.accountStatus!=='active']];
  function renderProfessionalStudentsAdmin(){
    const host=document.getElementById('professionalStudentsAdminContent');if(!host)return;
    const missing=students.filter(s=>s._fbKey&&SulukeraStudentAccount.isActive(s)&&isProfessionalStudentRecord(s)&&!professionalEnrollmentsData?.[s._fbKey]?.[PID()]);
    if(missing.length&&!professionalEnrollmentRepairRunning){host.innerHTML=`<section class="card"><p role="status">جاري ربط ${many(missing.length,'حساب واحد','حسابين','حسابات','حسابًا')} بقائمة البرنامج…</p></section>`;repairProfessionalStudentEnrollments().then(changed=>{if(changed)renderProfessionalStudentsAdmin();});return;}
    ensureProfessionalAssignments();
    const base=professionalCohortRows(),taken=recordedMeetings(base),name=t=>getStudentFullName(t.student||{});
    const list=base.map(row=>follow({...row,student:students.find(s=>s._fbKey===row.studentKey)},taken)).sort((a,b)=>name(a).localeCompare(name(b),'ar'));
    const tab=TABS.find(t=>t[0]===professionalStudentStatusFilter)||TABS[0],rows=list.filter(tab[2]);if(tab[0]==='need')rows.sort((a,b)=>b.reasons.length-a.reasons.length);
    const live=list.filter(t=>t.status==='active'),rated=live.filter(t=>t.attendance!==null),figure=(value,label)=>`<div><b>${value}</b><span>${label}</span></div>`;
    host.innerHTML=professionalCohortBar('professionalstudents')+`<section class="card pa-figs">${figure(live.length,'متدرب نشط')}${figure(rated.length?`${Math.round(rated.reduce((n,t)=>n+t.attendance,0)/rated.length)}%`:'—',`متوسط الحضور${taken.size?` في ${many(taken.size,'لقاء واحد','لقاءين','لقاءات','لقاءً')}`:''}`)}${figure(live.filter(t=>t.total&&t.done===t.total).length,'أكملوا وحداتهم')}${figure(live.reduce((n,t)=>n+t.waiting,0),'مناقشات بانتظار المحاضر')}</section>
      <div class="pa-tools"><nav class="lt-tabs" aria-label="قائمة المتدربين">${TABS.map(([id,label,test])=>`<button type="button" ${id===tab[0]?'aria-current="true"':''} onclick="professionalStudentStatusFilter='${id}';renderProfessionalStudentsAdmin()">${label}<b>${list.filter(test).length}</b></button>`).join('')}</nav><button class="btn btn-primary" onclick="openStudentModal()">إضافة متدرب</button></div>
      <section class="card pa-list">${rows.map(traineeRow).join('')||`<p class="ah-empty">${tab[0]==='need'?'لا أحد يحتاج متابعة الآن.':tab[0]==='inactive'?'لا توجد حسابات غير نشطة.':'لا يوجد متدربون في هذه الدفعة بعد.'}</p>`}</section>`;
    keep(host);
  }

  /* ---------- attendance and recordings ---------- */
  function unrecorded(){
    const taken=recordedMeetings(professionalCohortRows());
    return unitsOf().flatMap(item=>Object.entries(item.unit.sessions||{}).map(([key,s])=>({item,key,s,start:startOf(s)}))).filter(m=>ended(m.s)&&!taken.has(`${m.item.unitId}/${m.key}`)).sort((a,b)=>a.start-b.start);
  }
  function pickProfessionalAttendance(unit,session){
    const u=document.getElementById('pp_attendance_unit'),s=document.getElementById('pp_attendance_session');if(!u||!s)return;
    u.value=unit;s.value=session;professionalAttendancePreview=null;renderProfessionalAttendancePreview();const file=document.getElementById('pp_attendance_file');file.value='';file.scrollIntoView({block:'center'});file.focus({preventScroll:true});
  }
  function renderProfessionalProgressAdmin(){
    const host=document.getElementById('professionalProgressAdminContent');if(!host)return;
    try{
      const waiting=unrecorded();
      host.innerHTML=professionalCohortBar('professionalprogress')+`${waiting.length?`<details class="fu-gaps pa-gaps" data-key="gaps"><summary>${many(waiting.length,'لقاء انتهى ولم يُرصد حضوره','لقاءان انتهيا ولم يُرصد حضورهما','لقاءات انتهت ولم يُرصد حضورها','لقاءً انتهى ولم يُرصد حضوره')}</summary><ul>${waiting.map(m=>`<li><span>${esc(`${m.item.unit.title}، ${m.s.title||m.key.replace('session_','اللقاء ')}، ${day(m.start)}`)}</span><button type="button" class="btn btn-sm" onclick="pickProfessionalAttendance('${m.item.trackKey}|${m.item.unitKey}','${m.key}')">رصد الحضور</button></li>`).join('')}</ul></details>`:''}${renderProfessionalAttendanceImporter(getProfessionalProgram())}<details class="card pa-fold" data-key="recordings"><summary class="card-title">تعويض اللقاءات بالتسجيل</summary><section id="recordingCompensationAdmin"><p role="status">جاري تحميل متابعة التسجيلات…</p></section></details>`;
      keep(host);if(typeof recordingLoadAdmin==='function')void recordingLoadAdmin();
    }catch(error){console.error('professional progress render error',error);host.innerHTML='<section class="card"><p role="alert">تعذر عرض الحضور والتسجيلات. حدّث الصفحة ثم حاول مرة أخرى.</p></section>';}
  }

  /* ---------- the programme and its first cohort ---------- */
  function renderProfessionalProgramAdmin(){
    const host=document.getElementById('professionalProgramAdminContent');if(!host)return;
    try{
      const bar=professionalCohortBar('professionalprogram');
      if(professionalCohortId!==SulukeraPro.MAIN)return renderProfessionalCohortEditor(host);
      const program=getProfessionalProgram(),live=program.status==='published',exam=program.finalExam||{},problems=cohortProblems(program);
      const field=(label,id,value,type='text',extra='')=>`<label>${label}<input id="pp_${id}" type="${type}" value="${esc(value??'')}" ${extra}></label>`;
      const area=(label,id,value,extra='')=>`<label class="pa-wide">${label}<textarea id="pp_${id}" rows="3" ${extra}>${esc(value||'')}</textarea></label>`;
      const choice=(label,id,value,options)=>`<label>${label}<select id="pp_${id}">${options.map(([k,t])=>`<option value="${esc(k)}" ${String(k)===String(value)?'selected':''}>${esc(t)}</option>`).join('')}</select></label>`;
      const lecturers=users.filter(u=>u.role==='lecturer').map(u=>[getLecturerKey(u),u.name]);
      const unitMarkup=(trackKey,unitKey,unit)=>{
        const p=`${trackKey}_${unitKey}`,sessions=professionalAdminSessions(unit,trackKey,unitKey),first=sessions.map(([,s])=>startOf(s)).filter(Boolean).sort((a,b)=>a-b)[0],talk=professionalUnitHasDiscussion(trackKey,unitKey);
        const facts=[unit.status==='published'?'متاحة':'مخفية',first?`تبدأ ${day(first)}`:'دون موعد',`Zoom ${sessions.filter(([,s])=>s.zoomUrl).length}/5`,`الملفات ${sessions.filter(([,s])=>s.pdfUrl).length}/5`,`التسجيلات ${sessions.filter(([,s])=>s.recordingUrl).length}/5`,talk?`الأسئلة ${SulukeraPro.questionKeys(unit).length}/2`:''].filter(Boolean).join('، ');
        return `<details class="pc-unit" data-key="u:${p}"><summary><strong>${esc(unit.title||unitKey)}</strong><span>${esc(facts)}</span></summary>
          <div class="pc-row">${field('عنوان الوحدة',p+'_title',unit.title)}${choice('ظهور الوحدة',p+'_status',unit.status==='published'?'published':'draft',[['draft','مخفية'],['published','متاحة']])}${choice('محاضر الوحدة',p+'_lecturer',unit.lecturerUserId,[['','اختر المحاضر'],...lecturers])}${field('وصف مختصر',p+'_description',unit.description)}</div>
          <p class="pa-note">المواعيد بتوقيت السعودية.</p>
          ${sessions.map(([key,s])=>{const q=`${p}_${key}_`;return `<fieldset class="pa-session"><legend>اللقاء ${s.order}</legend>${field('العنوان',q+'title',s.title)}${field('الموعد',q+'scheduledAt',s.scheduledAt,'datetime-local')}${field('رابط Zoom',q+'zoomUrl',s.zoomUrl,'url')}${field('ملف PDF',q+'pdfUrl',s.pdfUrl,'url')}${field('رابط التسجيل',q+'recordingUrl',s.recordingUrl,'url')}<input type="hidden" id="pp_${q}duration" value="${Number(s.durationMinutes)||120}"><button type="button" class="btn btn-sm" onclick="saveProfessionalMeeting('${trackKey}','${unitKey}','${key}')">حفظ هذا اللقاء</button></fieldset>`;}).join('')}
          ${talk?`<div class="pc-row">${area('سؤال النقاش الأول',p+'_q1',unit.discussionQuestions?.q1)}${area('سؤال النقاش الثاني',p+'_q2',unit.discussionQuestions?.q2)}</div>`:'<p class="pa-note">هذه الوحدة دون أسئلة نقاش.</p>'}</details>`;
      };
      host.innerHTML=bar+`<section class="card pc-editor"><div class="pc-head"><div><div class="card-title">${esc(program.title||'البرنامج المهني')}</div><p>العناوين والملفات وأسئلة النقاش هنا مشتركة بين كل الدفعات. المواعيد والروابط والمحاضرون لهذه الدفعة.</p></div></div>
          <div class="pc-row">${field('اسم البرنامج','title',program.title)}${choice('حالة النشر','status',live?'published':'draft',[['draft','مسودة، لا تظهر للمتدربين'],['published','منشور للمتدربين المسجلين']])}${area('وصف البرنامج','description',program.description)}</div>
          <div class="pc-state ${problems.length?'pc-need':''}" role="status">${problems.length?`${live?'منشور، وينقصه':'ينقصه قبل النشر'}: ${problems.map(esc).join('، ')}`:live?'البرنامج منشور ومكتمل.':'البرنامج جاهز للنشر.'}</div></section>
        ${Object.entries(program.tracks||{}).sort(by).map(([trackKey,track])=>{const list=Object.entries(track.units||{}).sort(by),ready=list.filter(([,u])=>u.status==='published').length;return `<details class="card pc-track" data-key="k:${trackKey}"><summary><span class="card-title">${esc(track.title||trackKey)}</span><span class="pa-note">${track.order===1?'إلزامي':'اختياري'}، ${ready?`${ready} من ${list.length} وحدات متاحة`:'لم تُفتح وحداته بعد'}</span></summary>
          <div class="pc-row">${field('اسم المسار',trackKey+'_title',track.title)}${field('وصف المسار',trackKey+'_description',track.description)}</div>
          ${list.map(([unitKey,unit])=>unitMarkup(trackKey,unitKey,unit)).join('')}
          ${track.order>1?`<details class="pc-unit" data-key="p:${trackKey}"><summary><strong>المشروع التطبيقي</strong><span>${track.project?.status==='published'?'منشور':'غير منشور'}</span></summary><div class="pc-row">${field('عنوان المشروع',trackKey+'_project_title',track.project?.title||'المشروع التطبيقي')}${choice('حالة المشروع',trackKey+'_project_status',track.project?.status==='published'?'published':'draft',[['draft','غير منشور'],['published','منشور للمتدربين']])}${field('موعد التسليم',trackKey+'_project_due',track.project?.dueAt,'datetime-local')}</div><div class="pc-row">${area('وصف المشروع',trackKey+'_project_description',track.project?.description)}${area('التعليمات ومعايير التسليم',trackKey+'_project_instructions',track.project?.instructions)}</div></details>`:''}</details>`;}).join('')}
        <details class="card pc-track" data-key="final"><summary><span class="card-title">الاختبار النهائي</span><span class="pa-note">${exam.enabled?'مفعّل':'غير مفعّل'}${exam.date?`، ${esc(day(Date.parse(exam.date+'T12:00:00+03:00')))}`:''}</span></summary>
          <div class="pc-row">${choice('حالة الاختبار','final_enabled',exam.enabled===true,[['false','غير مفعّل'],['true','مفعّل ويظهر في بنك الأسئلة']])}${field('اسم الاختبار','final_title',exam.title||'الاختبار النهائي الشامل')}${field('تاريخ البداية','final_date',exam.date,'date')}${field('تاريخ النهاية','final_end_date',exam.endDate||exam.date,'date')}${field('وقت البداية','final_start',exam.startTime||'18:00','time')}${field('وقت النهاية','final_end',exam.endTime||'22:00','time')}${field('مدة المحاولة بالدقائق','final_duration',Number(exam.durationMinutes)||120,'number','min="1"')}${field('عدد المحاولات (0 غير محدود)','final_attempts',exam.maxAttempts===0?0:Number(exam.maxAttempts)||2,'number','min="0"')}${field('حد الاجتياز من 20','final_pass',Number(exam.passScore)||16,'number','min="1" max="20"')}</div>
          <p class="pa-note">بعد الحفظ يظهر في الاختبارات ← بنك الأسئلة باسم الدفعة PRO-OBM-P. النتيجة تظهر للمتدرب بعد إكمال التقييم، ولا تظهر له كلمة «راسب».</p></details>
        <div class="pa-save"><span role="status"></span><button class="btn btn-primary" onclick="submitProfessionalProgram(this)">حفظ التعديلات</button></div>`;
      if(!shown){shown=true;opened.add('k:track_1');}keep(host);
      host.oninput=()=>{const note=host.querySelector('.pa-save span');if(note)note.textContent='لديك تعديلات لم تُحفظ.';};
    }catch(error){console.error('professional program render error',error);host.innerHTML='<section class="card"><p role="alert">تعذر عرض إعدادات البرنامج. حدّث الصفحة، وإن تكرر الخطأ تواصل مع الدعم.</p></section>';}
  }
  async function submitProfessionalProgram(button){
    const note=button.parentElement.querySelector('span');button.disabled=true;
    try{await saveProfessionalProgram();}catch(error){console.error('save professional program',error);note.textContent='تعذر الحفظ، وتعديلاتك ما زالت في الصفحة. تحقق من الاتصال ثم حاول مرة أخرى.';button.disabled=false;}
  }
  Object.assign(root,{renderProfessionalStudentsAdmin,renderProfessionalProgressAdmin,renderProfessionalProgramAdmin,pickProfessionalAttendance,submitProfessionalProgram});
})(typeof window==='undefined'?globalThis:window);
