/* Cohorts of the professional programme: pick, open, schedule, publish, and move a trainee.
   Nothing here writes to the first cohort's schedule, or to any trainee's progress, answers or results. */
(function(root){
  const base=()=>`professionalPrograms/${PROFESSIONAL_PROGRAM_ID}`,actor=()=>currentUser.username||currentUser.id||'admin';
  const program=()=>getProfessionalProgram(SulukeraPro.MAIN),cohorts=()=>SulukeraPro.list(program());
  const canEdit=()=>isAdminRole()&&!(typeof isExecutiveAdmin==='function'&&isExecutiveAdmin());
  const canOpen=()=>canEdit()&&!(typeof isAssistantAdmin==='function'&&isAssistantAdmin());
  const today=()=>getCurrentAcademicDateIso(),esc=value=>escapeHtml(value);
  let creating='',moving='',message='';
  const pages={professionalstudents:()=>renderProfessionalStudentsAdmin(),professionalprogress:()=>renderProfessionalProgressAdmin(),professionalprogram:()=>renderProfessionalProgramAdmin()};
  const rerender=page=>pages[page]();

  /* Pure planning: every meeting keeps its distance from the first one; links and recordings start empty. */
  const dayOf=value=>String(value||'').slice(0,10);
  const shift=(value,days)=>{const day=dayOf(value);return /^\d{4}-\d\d-\d\d$/.test(day)?new Date(Date.parse(day+'T00:00:00Z')+days*86400000).toISOString().slice(0,10)+String(value).slice(10,16):'';};
  function planCohort(source,{name,startDate,by,at}){
    const units=Object.entries(source.tracks||{}).flatMap(([track,t])=>Object.entries(t.units||{}).map(([unit,u])=>({track,unit,u})));
    const days=units.filter(x=>x.track==='track_1').flatMap(x=>Object.values(x.u.sessions||{}).map(s=>dayOf(s.scheduledAt||s.scheduledDate))).filter(Boolean).sort();
    const delta=days.length?Math.round((Date.parse(startDate)-Date.parse(days[0]))/86400000):null,tracks={};
    for(const {track,unit,u} of units){
      const sessions={};
      for(let n=1;n<=5;n++){const s=u.sessions?.[`session_${n}`]||{},when=delta===null?'':shift(s.scheduledAt||s.scheduledDate,delta);sessions[`session_${n}`]={scheduledAt:when.length>10?when:'',scheduledDate:dayOf(when),zoomUrl:'',recordingUrl:''};}
      ((tracks[track]??={units:{}}).units)[unit]={status:u.status==='published'?'published':'draft',lecturerUserId:u.lecturerUserId||'',sessions};
    }
    const final=source.finalExam||{},date=delta===null?'':shift(final.date,delta),endDate=delta===null?'':shift(final.endDate||final.date,delta);
    return {name,startDate,status:'draft',tracks,finalExam:{enabled:false,title:final.title||'الاختبار النهائي الشامل',date,endDate,startTime:final.startTime||'18:00',endTime:final.endTime||'22:00',durationMinutes:Number(final.durationMinutes)||120,maxAttempts:final.maxAttempts===0?0:Number(final.maxAttempts)||2,passScore:Number(final.passScore)||16},createdAt:at,createdBy:by};
  }
  function finalExamRecords(id,final){
    const scheduleKey='professional_organizational_behavior_final_'+id,subjectKey='professional_organizational_behavior_final';
    const exam={...final,evaluationRequired:true,subjectKey,scheduleKey,opensAt:final.date?`${final.date}T${final.startTime}:00+03:00`:'',closesAt:final.date?`${final.endDate||final.date}T${final.endTime}:00+03:00`:''};
    const schedule={batch:SulukeraPro.batchOf(id),endDate:exam.endDate||exam.date,opensAt:exam.opensAt,closesAt:exam.closesAt,subjectKey,subjectName:exam.title,date:exam.date,startTime:exam.startTime,endTime:exam.endTime,lecturerName:'محاضرو البرنامج المهني',termLabel:'الاختبار النهائي للبرنامج المهني',published:exam.enabled===true,professionalProgramId:'organizational_behavior',passScore:exam.passScore,durationMinutes:exam.durationMinutes,maxAttempts:exam.maxAttempts,evaluationRequired:true};
    return {exam,schedule};
  }
  function cohortProblems(c){
    const list=[],units=Object.values(c.tracks||{}).flatMap(t=>Object.values(t.units||{})).filter(u=>u.status==='published'),sessions=units.flatMap(u=>Object.values(u.sessions||{}));
    if(!units.length)list.push('لا توجد وحدة متاحة');
    const count=(rows,text)=>{if(rows.length)list.push(`${text} (${rows.length})`);};
    count(units.filter(u=>!u.lecturerUserId),'وحدات دون محاضر');count(sessions.filter(s=>!s.scheduledAt),'لقاءات دون موعد');count(sessions.filter(s=>!s.zoomUrl),'لقاءات دون رابط زووم');
    if(!c.finalExam?.enabled)list.push('الاختبار النهائي غير مفعّل');
    return list;
  }

  function professionalCohortBar(page){
    const items=cohorts();if(!items.some(c=>c.id===professionalCohortId))professionalCohortId=SulukeraPro.MAIN;
    if(items.length<2&&!canOpen())return '';
    const counts=Object.fromEntries(items.map(c=>[c.id,professionalCohortRows(c.id).filter(row=>row.status==='active').length]));
    return `<div class="pc-bar"><div class="pc-tabs" role="group" aria-label="دفعات البرنامج المهني">${items.map(c=>`<button type="button" class="week-tab ${c.id===professionalCohortId?'active':''}" aria-pressed="${c.id===professionalCohortId}" onclick="selectProfessionalCohort('${c.id}','${page}')">${esc(c.name)} <span class="pc-count">${counts[c.id]}</span>${c.published?'':' <span class="badge badge-warn">مسودة</span>'}</button>`).join('')}</div>${canOpen()&&creating!==page?`<button type="button" class="btn" onclick="openProfessionalCohortForm('${page}')">دفعة جديدة</button>`:''}</div>
    ${creating===page&&canOpen()?`<form class="card pc-new" onsubmit="createProfessionalCohort(event,'${page}')"><div class="card-title">دفعة جديدة للبرنامج المهني</div><p>يُنسخ ترتيب اللقاءات من الدفعة الأولى مع نقل التواريخ إلى الموعد الجديد. العناوين والملفات وأسئلة النقاش مشتركة، وروابط Zoom والتسجيلات تبدأ فارغة. لا يتغير شيء على الدفعات الحالية.</p><div class="pc-row"><label>اسم الدفعة<input name="cohortName" required maxlength="60" placeholder="الدفعة الثانية"></label><label>تاريخ أول لقاء<input name="cohortStart" type="date" required></label><div class="pc-actions"><button class="btn btn-primary">إنشاء كمسودة</button><button type="button" class="btn" onclick="closeProfessionalCohortForm('${page}')">إلغاء</button></div></div><div class="pc-error" role="alert"></div></form>`:''}`;
  }
  function selectProfessionalCohort(id,page){professionalCohortId=id;professionalAttendancePreview=null;creating='';moving='';message='';rerender(page);}
  function openProfessionalCohortForm(page){creating=page;rerender(page);document.querySelector(`#page-${page} .pc-new input`)?.focus();}
  function closeProfessionalCohortForm(page){creating='';rerender(page);}
  async function createProfessionalCohort(event,page){
    event.preventDefault();if(!canOpen())return;
    const form=event.target,name=form.elements.cohortName.value.trim(),startDate=form.elements.cohortStart.value,error=form.querySelector('.pc-error'),button=form.querySelector('.btn-primary');
    if(!name||!startDate){error.textContent='أدخل اسم الدفعة وتاريخ أول لقاء.';return;}
    button.disabled=true;
    try{
      // Read the live list so two people cannot open the same cohort number.
      const live=(await fbRef(base()+'/cohorts').once('value')).val()||{},id=SulukeraPro.nextId({cohorts:live});
      if(cohorts().some(c=>c.name===name)||Object.values(live).some(c=>c.name===name)){error.textContent='يوجد دفعة بهذا الاسم.';button.disabled=false;return;}
      const record=planCohort(program(),{name,startDate,by:actor(),at:new Date().toISOString()});
      await fbRef(`${base()}/cohorts/${id}`).set(record);
      const stored=professionalProgramsData[PROFESSIONAL_PROGRAM_ID]||(professionalProgramsData[PROFESSIONAL_PROGRAM_ID]=program());stored.cohorts={...live,[id]:record};
      creating='';professionalCohortId=id;message='';showToast('✅ أُنشئت الدفعة كمسودة');
      if(page==='professionalprogram')rerender(page);else navTo('professionalprogram',null);
    }catch(problem){console.error('create professional cohort',problem);error.textContent='تعذر إنشاء الدفعة، ولم يُحفظ شيء. أعد المحاولة.';button.disabled=false;}
  }

  // ── schedule of one later cohort
  const short=value=>value?new Intl.DateTimeFormat('ar-SA-u-nu-latn-ca-gregory',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(dayOf(value)+'T00:00:00Z')):'دون موعد';
  function renderProfessionalCohortEditor(host){
    const id=professionalCohortId,c=program().cohorts?.[id]||{},view=getProfessionalProgram(id),problems=cohortProblems(c),live=c.status==='published',off=canEdit()?'':'disabled';
    const lecturers=users.filter(user=>user.role==='lecturer').map(user=>[getLecturerKey(user),user.name]);
    const final=view.finalExam||{},field=(label,name,type,value,extra='')=>`<label>${label}<input id="pc_${name}" type="${type}" value="${esc(value??'')}" ${extra} ${off}></label>`;
    const choice=(label,name,value,options)=>`<label>${label}<select id="pc_${name}" ${off}>${options.map(([key,text])=>`<option value="${esc(key)}" ${String(key)===String(value)?'selected':''}>${esc(text)}</option>`).join('')}</select></label>`;
    host.innerHTML=professionalCohortBar('professionalprogram')+`<section class="card pc-editor"><div class="pc-head"><div><div class="card-title">${esc(c.name||id)}</div><p>المواعيد والمحاضرون والروابط هنا لهذه الدفعة وحدها. العناوين والملفات وأسئلة النقاش مشتركة، وتُعدّل من «${esc(cohorts()[0].name)}».</p></div>${canEdit()?`<button class="btn btn-primary" onclick="saveProfessionalCohort(this)">حفظ الدفعة</button>`:''}</div>
      <div class="pc-row">${field('اسم الدفعة','name','text',c.name,'maxlength="60"')}${choice('حالة الدفعة','status',c.status||'draft',[['draft','مسودة، لا تظهر للمتدربين'],['published','منشورة لمتدربي الدفعة']])}</div>
      <div class="pc-state ${problems.length?'pc-need':''}" role="status">${message?esc(message):problems.length?`${live?'منشورة، وينقصها':'ينقصها قبل النشر'} — ${problems.map(esc).join('، ')}`:live?'الدفعة منشورة ومكتملة.':'الدفعة جاهزة للنشر.'}</div></section>
    ${Object.entries(view.tracks||{}).sort(([,a],[,b])=>a.order-b.order).map(([trackKey,track],index)=>`<details class="card pc-track" ${index===0?'open':''}><summary class="card-title">${esc(track.title)}</summary>${Object.entries(track.units||{}).sort(([,a],[,b])=>a.order-b.order).map(([unitKey,unit])=>{const p=`${trackKey}_${unitKey}`,sessions=Object.entries(unit.sessions),own=c.tracks?.[trackKey]?.units?.[unitKey]||{};return `<details class="pc-unit"><summary><strong>${esc(unit.title)}</strong><span>${own.status==='published'?'متاحة':'مخفية'} · ${esc(short(sessions[0][1].scheduledAt))} · Zoom ${sessions.filter(([,s])=>s.zoomUrl).length}/5</span></summary><div class="pc-row">${choice('حالة الوحدة',p+'_status',own.status||'draft',[['draft','مخفية'],['published','متاحة']])}${choice('محاضر الوحدة',p+'_lecturer',unit.lecturerUserId,[['','غير محدد'],...lecturers])}</div>${sessions.map(([key,s])=>`<div class="pc-session"><strong>${esc(s.title)}</strong>${field('الموعد بتوقيت السعودية',`${p}_${key}_at`,'datetime-local',s.scheduledAt)}${field('رابط Zoom',`${p}_${key}_zoom`,'url',s.zoomUrl,'dir="ltr"')}${field('رابط التسجيل',`${p}_${key}_rec`,'url',s.recordingUrl,'dir="ltr"')}</div>`).join('')}</details>`;}).join('')}${track.project?`<div class="pc-row">${field('موعد تسليم المشروع التطبيقي',trackKey+'_project','datetime-local',track.project.dueAt)}</div>`:''}</details>`).join('')}
    <section class="card"><div class="card-title">الاختبار النهائي لهذه الدفعة</div><div class="pc-row">${choice('حالة الاختبار','f_enabled',final.enabled===true,[['false','غير مفعّل'],['true','مفعّل ويظهر في بنك الأسئلة']])}${field('اسم الاختبار','f_title','text',final.title)}${field('تاريخ البداية','f_date','date',final.date)}${field('تاريخ النهاية','f_endDate','date',final.endDate)}${field('وقت البداية','f_startTime','time',final.startTime||'18:00')}${field('وقت النهاية','f_endTime','time',final.endTime||'22:00')}${field('مدة المحاولة بالدقائق','f_durationMinutes','number',final.durationMinutes||120,'min="1"')}${field('عدد المحاولات (0 = غير محدود)','f_maxAttempts','number',final.maxAttempts??2,'min="0"')}${field('حد الاجتياز من 20','f_passScore','number',final.passScore||16,'min="1" max="20"')}</div><p>بعد التفعيل والحفظ يظهر في الاختبارات ← بنك الأسئلة باسم <bdi>${esc(SulukeraPro.batchOf(id))}</bdi>، وتُضاف أسئلته من هناك.</p></section>
    ${canEdit()?'<div class="pc-foot"><button class="btn btn-primary" onclick="saveProfessionalCohort(this)">حفظ الدفعة</button></div>':''}`;
  }
  async function saveProfessionalCohort(button){
    if(!canEdit())return;
    const id=professionalCohortId,old=program().cohorts?.[id];if(!old)return;
    const value=name=>document.getElementById('pc_'+name)?.value.trim()||'',tracks={};
    for(const [trackKey,track] of Object.entries(getProfessionalProgram(id).tracks||{})){
      const units={};
      for(const unitKey of Object.keys(track.units||{})){const p=`${trackKey}_${unitKey}`,sessions={};
        for(let n=1;n<=5;n++){const key=`session_${n}`,at=value(`${p}_${key}_at`);sessions[key]={scheduledAt:at,scheduledDate:at.slice(0,10),zoomUrl:value(`${p}_${key}_zoom`),recordingUrl:value(`${p}_${key}_rec`)};}
        units[unitKey]={...old.tracks?.[trackKey]?.units?.[unitKey],status:value(p+'_status')||'draft',lecturerUserId:value(p+'_lecturer'),sessions};}
      tracks[trackKey]={units,...(track.project?{projectDueAt:value(trackKey+'_project')}:{})};
    }
    const final={enabled:value('f_enabled')==='true',title:value('f_title')||'الاختبار النهائي الشامل',date:value('f_date'),endDate:value('f_endDate')||value('f_date'),startTime:value('f_startTime')||'18:00',endTime:value('f_endTime')||'22:00',durationMinutes:Number(value('f_durationMinutes'))||120,maxAttempts:value('f_maxAttempts')==='0'?0:Number(value('f_maxAttempts'))||2,passScore:Number(value('f_passScore'))||16};
    const name=value('name'),status=value('status')==='published'?'published':'draft';
    if(!name)return showToast('⚠️ أدخل اسم الدفعة');
    if(cohorts().some(c=>c.id!==id&&c.name===name))return showToast('⚠️ يوجد دفعة أخرى بهذا الاسم');
    const {exam,schedule}=finalExamRecords(id,final);
    if(final.enabled&&!final.date)return showToast('⚠️ حدد تاريخ الاختبار النهائي قبل تفعيله');
    if(final.date&&Date.parse(exam.closesAt)<=Date.parse(exam.opensAt))return showToast('⚠️ نهاية الاختبار يجب أن تكون بعد بدايته');
    const next={...old,name,status,tracks,finalExam:exam,updatedAt:new Date().toISOString(),updatedBy:actor()},updates={};
    // One field at a time, so nothing outside this cohort's own schedule can be replaced.
    for(const key of ['name','status','tracks','finalExam','updatedAt','updatedBy'])updates[`${base()}/cohorts/${id}/${key}`]=next[key];
    if(final.enabled||examSchedulesData[exam.scheduleKey])updates['examSchedules/'+exam.scheduleKey]=schedule;
    button.disabled=true;
    try{
      await fbRef().update(updates);
      program().cohorts[id]=next;if(updates['examSchedules/'+exam.scheduleKey])examSchedulesData[exam.scheduleKey]=schedule;
      showToast('✅ حُفظت الدفعة');renderProfessionalProgramAdmin();
    }catch(problem){console.error('save professional cohort',problem);showToast('⚠️ تعذر الحفظ، لم يتغير شيء');button.disabled=false;}
  }

  // ── trainee's cohort
  function professionalMoveButton(studentKey){
    if(!canEdit()||cohorts().length<2)return '';
    if(moving!==studentKey)return `<button class="btn btn-sm" onclick="startProfessionalMove('${esc(studentKey)}')">نقل لدفعة</button>`;
    return `<span class="pc-move"><select id="pcMoveTo" aria-label="الدفعة الجديدة">${cohorts().filter(c=>c.id!==professionalCohortOf(studentKey)).map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select><button class="btn btn-sm btn-primary" onclick="moveProfessionalStudent('${esc(studentKey)}',this)">تأكيد النقل</button><button class="btn btn-sm" onclick="startProfessionalMove('')">إلغاء</button><small>ينتقل جدوله واختباراته، ويبقى تقدمه ونتائجه كما هي.</small></span>`;
  }
  function startProfessionalMove(studentKey){moving=studentKey;renderProfessionalStudentsAdmin();document.getElementById('pcMoveTo')?.focus();}
  async function moveProfessionalStudent(studentKey,button){
    if(!canEdit())return;
    const id=document.getElementById('pcMoveTo').value,target=cohorts().find(c=>c.id===id),student=students.find(s=>s._fbKey===studentKey);if(!target||!student)return;
    button.disabled=true;const at=new Date().toISOString(),path=`professionalEnrollments/${studentKey}/${PROFESSIONAL_PROGRAM_ID}`;
    try{
      await fbRef().update({[path+'/cohortId']:id,[path+'/updatedAt']:at,[path+'/updatedBy']:actor(),[`students/${studentKey}/batch`]:target.batch});
      const row=(professionalEnrollmentsData[studentKey]??={})[PROFESSIONAL_PROGRAM_ID]??={};Object.assign(row,{cohortId:id,updatedAt:at,updatedBy:actor()});student.batch=target.batch;
      moving='';showToast(`✅ نُقل المتدرب إلى ${target.name}`);renderProfessionalStudentsAdmin();
      await saveActivityLog({action:'نقل متدرب مهني لدفعة',targetType:'student',targetKey:studentKey,targetLabel:getStudentFullName(student),studentKey,details:target.name});
    }catch(problem){console.error('move professional trainee',problem);showToast('⚠️ تعذر النقل، حدّث الصفحة وتحقق');button.disabled=false;}
  }
  /* Student form: the professional programme shows its own cohorts instead of the licence batches. */
  function fillProfessionalBatchSelect(select,student){
    const items=cohorts(),current=student?SulukeraPro.batchOf(professionalCohortOf(student._fbKey)):SulukeraPro.batchOf(professionalCohortId);
    select.innerHTML=items.map(c=>`<option value="${c.batch}">${esc(c.name)}</option>`).join('');select.value=current;select.disabled=items.length<2;
  }
  /* Completion depends on approved recordings, so fetch them once before counting. */
  let assignmentsAsked=false;
  function ensureProfessionalAssignments(){
    if(assignmentsAsked||recordingAdminData.assignments.length)return;assignmentsAsked=true;
    secureAdminExamRequest('/admin/professional-recordings').then(data=>{if(!data?.assignments)return;recordingAdminData=data;if(!moving&&!creating&&document.getElementById('page-professionalstudents')?.classList.contains('active'))renderProfessionalStudentsAdmin();}).catch(()=>{});
  }
  Object.assign(root,{planCohort,finalExamRecords,cohortProblems,professionalCohortBar,selectProfessionalCohort,openProfessionalCohortForm,closeProfessionalCohortForm,createProfessionalCohort,renderProfessionalCohortEditor,saveProfessionalCohort,professionalMoveButton,startProfessionalMove,moveProfessionalStudent,fillProfessionalBatchSelect,ensureProfessionalAssignments});
})(typeof window==='undefined'?globalThis:window);
