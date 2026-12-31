/* The student file: one page that answers who the student is, where they stand in the plan and what is missing. */
const STUDENT_FILE_FIELDS=[['attend','حضور'],['hw','واجب'],['disc','مناقشة']],STUDENT_FILE_WEEKS=['الأول','الثاني','الثالث','الرابع'];
function studentFilePhone(value){
  const digits=String(value||'').replace(/\D/g,'').replace(/^00/,'').replace(/^(966)?0?(?=5\d{8}$)/,'966');
  return digits?'+'+digits.replace(/^966(\d{2})(\d{3})(\d{4})$/,'966 $1 $2 $3'):'';
}
function studentFileMissing(grade){
  const missing=STUDENT_FILE_WEEKS.flatMap((week,index)=>{const names=STUDENT_FILE_FIELDS.filter(([field])=>!isCourseworkFieldEntered(grade||{},`w${index+1}`,field)).map(([,label])=>label);return names.length?[`${names.join(' و')} الأسبوع ${week}`]:[];});
  return isExamEntered(grade)?missing:[...missing,'الاختبار النهائي'];
}
// A course can appear in several terms, so its latest offering decides its dates and state.
function studentFileOffering(subject){
  return Object.entries(semestersData||{}).filter(([key,term])=>key===subject.semesterKey||(term.subjects||[]).includes(subject._fbKey)).map(([,term])=>term).sort((a,b)=>String(b.endDate||'').localeCompare(String(a.endDate||'')))[0]||subject;
}
function studentFileTermState(subject,today=getCurrentAcademicDateIso()){
  const {startDate,endDate}=studentFileOffering(subject);
  // Early terms were taught before dates were kept: grades in the class prove the course already ran.
  if(!endDate)return startDate?(startDate>today?'next':'current'):Object.values(grades[subject.idx]||{}).some(hasRecordedCourseGrade)?'finished':'next';
  return startDate>today?'next':endDate<today?'finished':'current';
}
function studentFileCourse(subject,grade){
  const state=studentFileTermState(subject),total=calcTotal(grade);
  const base={subject,grade,total,term:SulukeraAcademicPolicy.subjectSemester(subject)};
  if(isGradeComplete(grade))return total>=settings.gradeFail?{...base,state:'pass',label:'اجتاز'}:{...base,state:'fail',label:'لم يجتز'};
  if(state==='finished')return {...base,state:'missing',label:'غير مكتمل',missing:studentFileMissing(grade)};
  return state==='current'?{...base,state:'current',label:'يدرسه الآن'}:{...base,state:'next',label:'لم يبدأ'};
}
// shortcut: only the restart after Eid and the six-week cycle are assumed; terms entered in the system always replace them. Update the date when the calendar after Eid is approved.
const STUDENT_FILE_CALENDAR={resume:'2027-03-14',cycleDays:42,lengthDays:32};
function studentFileAddDays(iso,days){const date=new Date(`${iso}T12:00:00Z`);date.setUTCDate(date.getUTCDate()+days);return date.toISOString().slice(0,10);}
function studentFileNextSlot(after){
  const known=Object.values(semestersData||{}).filter(term=>term.startDate&&term.endDate).sort((a,b)=>a.startDate.localeCompare(b.startDate)),slot=known.find(term=>term.startDate>after);
  if(slot)return {start:slot.startDate,end:slot.endDate};
  const last=known.at(-1)?.startDate||'',{resume,cycleDays,lengthDays}=STUDENT_FILE_CALENDAR;
  let start=last<resume?resume:studentFileAddDays(last,cycleDays);
  while(start<=after)start=studentFileAddDays(start,cycleDays);
  return {start,end:studentFileAddDays(start,lengthDays)};
}
function cohortStartDate(batch){return programsData.flatMap(program=>program.tracks||[]).flatMap(track=>track.batches||[]).find(item=>item.startDate&&sameBatchName(item.name,batch))?.startDate||'';}
function studentFileProject(student){
  if(!graduatesAdmin.projects)return 'unknown';
  const own=graduatesAdmin.projects.filter(item=>(item.students||[]).some(row=>row.student_key===student._fbKey&&Number(row.eligible)===1));
  return own.some(item=>item.project?.status==='completed')?'done':own.length?'current':'next';
}
function studentFileJourney(student,terms){
  const steps=terms.filter(term=>term.number).map(term=>{
    const has=state=>term.courses.some(course=>course.state===state),dates=term.courses.map(course=>studentFileOffering(course.subject));
    const state=['fail','missing','current','next'].find(has)||'pass';
    return {...term,state,start:dates.map(item=>item.startDate).filter(Boolean).sort()[0]||'',end:dates.map(item=>item.endDate).filter(Boolean).sort().at(-1)||''};
  });
  // Cohorts do not all take the terms in number order, so the path follows the calendar.
  const rank=step=>step.end?1:step.state==='next'?2:0;
  steps.sort((a,b)=>rank(a)-rank(b)||a.start.localeCompare(b.start)||a.number-b.number);
  let last=steps.filter(step=>step.end).at(-1)?.end||getCurrentAcademicDateIso();
  steps.filter(step=>rank(step)===2).forEach(step=>{const slot=studentFileNextSlot(last);Object.assign(step,slot,{forecast:true});last=slot.end;});
  const project=studentFileProject(student),studying=SulukeraStudentAccount.isActive(student),wholePlan=!!SulukeraAcademicPolicy.resolvePlan(student)&&!student.allowedCourseKeys?.length;
  return {steps,project,studying,expected:steps.length&&studying&&wholePlan&&project!=='done'?studentFileNextSlot(last).end:''};
}
// The payment type comes only from the operations system. Local amounts are placeholders and never count as proof.
function studentPaymentType(student){
  const text=normalizeFinanceSnapshot(student?.financeSnapshot)?.paymentPlan||'';
  return /قسط|قساط|install/i.test(text)?'installments':/كامل|full/i.test(text)?'full':'';
}
function studentCertificateChecks(student,courses,project){
  const passed=courses.filter(course=>course.state==='pass').length,finance=normalizeFinanceSnapshot(student.financeSnapshot),type=studentPaymentType(student),due=finance?.remainingAmount>0;
  return [
    {label:'المقررات',ok:courses.length>0&&passed===courses.length,text:`اجتاز ${passed} من ${courses.length}`},
    {label:'مشروع التخرج',ok:project==='done',text:{done:'مكتمل',current:'مسجل في المشروع ولم يكتمل',next:'لم يبدأ',unknown:'لم تصل حالة المشروع'}[project]},
    {label:'الوضع المالي',ok:type==='full'?!due:type==='installments'&&finance.clearanceStatus==='issued',text:type==='full'?(due?'سداد كامل مقدم، وعليه مبلغ متبقٍ':'سداد كامل مقدم، لا يحتاج مخالصة'):type==='installments'?(finance.clearanceStatus==='issued'?'أقساط، والمخالصة صادرة':'أقساط، يحتاج مخالصة مالية'):'نوع السداد غير معروف حتى يُربط نظام العمليات'}
  ];
}
function studentFileModel(stdIdx){
  const student=students[stdIdx],courses=getCanonicalStudentSubjects(stdIdx).map(subject=>studentFileCourse(subject,grades[subject.idx]?.[stdIdx]));
  // Unfinished courses never count as zero: the average covers completed courses only.
  const done=courses.filter(course=>['pass','fail'].includes(course.state)),average=done.length?Math.round(done.reduce((sum,course)=>sum+course.total,0)/done.length):null;
  const terms=[...new Set(courses.map(course=>course.term))].sort((a,b)=>(a||99)-(b||99)).map(number=>({number,courses:courses.filter(course=>course.term===number).sort((a,b)=>String(a.subject.courseKey||a.subject.name).localeCompare(String(b.subject.courseKey||b.subject.name),'en',{numeric:true}))}));
  const requests=studentRequestsData.filter(request=>request.studentKey===student._fbKey&&!request.standaloneTrial).sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
  const alerts=[...courses.filter(course=>course.state==='fail').map(course=>({tone:'bad',text:`لم يجتز ${course.subject.name} (${course.total} من 100)`})),
    ...courses.filter(course=>course.state==='missing').map(course=>({tone:'warn',text:`${course.subject.name}: ينقصه ${course.missing.length>3?`${course.missing.length} عناصر`:course.missing.join('، ')}`})),
    ...courses.filter(course=>course.subject._duplicateGradeReview).map(course=>({tone:'warn',text:`${course.subject.name}: له أكثر من سجل درجات`})),
    ...requests.filter(isOpenStudentRequest).map(request=>({tone:'info',text:`طلب ينتظر الرد: ${request.title||getStudentRequestTypeLabel(request.type)}`,action:"navTo('alerts',null)"})),
    ...[['email','البريد الإلكتروني'],['phone','رقم الجوال']].filter(([field])=>!student[field]).map(([,label])=>({tone:'info',text:`${label} غير مسجل`,action:`openStudentModal(${stdIdx})`}))];
  return {student,courses,terms,journey:studentFileJourney(student,terms),average,passed:courses.filter(course=>course.state==='pass').length,requests,alerts};
}
function studentFileCourseRow(course,stdIdx){
  const {subject,grade}=course,score=['pass','fail'].includes(course.state)?`<b>${course.total}</b>`:hasRecordedCourseGrade(grade)?`<b class="sf-partial">${course.total}</b>`:'<b class="sf-none">—</b>';
  const head=`<span class="sf-course-name">${escapeHtml(subject.name)}${subject._withinPlan?'':'<small>تسجيل من دفعة أخرى</small>'}</span>${score}<span class="sf-state is-${course.state}">${course.label}</span>`;
  if(course.state==='next')return `<div class="sf-course is-flat">${head}</div>`;
  const cell=(week,field)=>{const entered=isCourseworkFieldEntered(grade||{},week,field);return `<td class="${entered?'':'sf-none'}">${entered?escapeHtml(gradeFieldDisplay(grade,week,field)):'—'}</td>`;};
  const notes=['w1','w2','w3','w4'].flatMap((week,index)=>['hw','attend'].map(field=>grade?.[`${week}_${field}Note`]).filter(Boolean).map(note=>`الأسبوع ${STUDENT_FILE_WEEKS[index]}: ${note}`));
  return `<details class="sf-course"><summary>${head}</summary><div class="sf-grades"><p>${escapeHtml(getLecturerName(subject.lecturerUserId))}</p>
    <table><thead><tr><th scope="col">الأسبوع</th>${STUDENT_FILE_FIELDS.map(([field,label])=>`<th scope="col">${label} <small>من ${settings[field]}</small></th>`).join('')}</tr></thead><tbody>${STUDENT_FILE_WEEKS.map((label,index)=>`<tr><th scope="row">${label}</th>${STUDENT_FILE_FIELDS.map(([field])=>cell(`w${index+1}`,field)).join('')}</tr>`).join('')}</tbody><tfoot><tr><th scope="row" colspan="3">الاختبار النهائي <small>من ${settings.exam}</small></th><td class="${isExamEntered(grade)?'':'sf-none'}">${isExamEntered(grade)?Number(grade.exam??0):'—'}</td></tr></tfoot></table>
    ${notes.map(note=>`<p class="sf-note">${escapeHtml(note)}</p>`).join('')}${canManageAcademicAdmin()?`<button type="button" class="btn btn-sm" onclick="openStudentGradeEditor(${stdIdx},${subject.idx})">تعديل درجات المقرر</button>`:''}</div></details>`;
}
function studentFileActions(stdIdx){
  const button=(label,action,tone='')=>`<button type="button" class="btn btn-sm ${tone}" onclick="${action}(${stdIdx})">${label}</button>`;
  return button('كشف الدرجات','openGradeReportModal','btn-primary')+(canEditStudentRecord()?button(isFinanceRole()?'تحديث المالية':'تعديل البيانات','openStudentModal'):'')+(canManageAcademicAdmin()?button('حالة الحساب','openStudentStatusModal')+button('كلمة المرور','changeStudentPassword')+(currentUser?.role==='admin'?button('رابط التفعيل','sendStudentActivation'):''):'');
}
async function sendStudentActivation(stdIdx){
  const student=students[stdIdx],call=send=>secureAdminExamRequest('/admin/student-activation',{method:'POST',body:JSON.stringify({studentKey:student._fbKey,send})});
  try{
    const info=await call(false),before=info.activatedAt?`\nفُعّل الحساب سابقًا في ${studentFileDate(info.activatedAt)}، والرابط الجديد يغيّر كلمة المرور.`:info.lastSentAt?`\nأُرسل رابط سابق في ${studentFileDate(info.lastSentAt)} وسيتوقف عن العمل.`:'';
    if(!confirm(`إرسال رابط التفعيل إلى ${info.name} على ${info.to}؟${before}`))return;
    await call(true);showToast('✅ أُرسل رابط التفعيل');
  }catch(error){const known={STUDENT_INACTIVE:'حساب الطالب غير فعّال',STUDENT_EMAIL_MISSING:'لا يوجد بريد صحيح في ملف الطالب',FORBIDDEN:'لا تملكين صلاحية الإرسال'};showToast('⚠️ '+(known[error.message]||'تعذر إرسال رابط التفعيل'));}
}
const STUDENT_FILE_TERMS=['الأول','الثاني','الثالث','الرابع','الخامس','السادس'];
function studentFileDate(value,options={day:'numeric',month:'long',year:'numeric'}){const parsed=new Date(/^\d{4}-\d\d-\d\d$/.test(value||'')?`${value}T12:00:00Z`:value);return value&&Number.isFinite(parsed.getTime())?parsed.toLocaleDateString('ar-SA-u-ca-gregory-nu-latn',{...options,timeZone:'Asia/Riyadh'}):'';}
const studentFileMonth=value=>studentFileDate(value,{month:'long',year:'numeric'});
function studentFilePath(journey,start,notes){
  const step=(state,mark,title,when,detail,target='')=>`<li class="is-${state}"><span class="sf-node" aria-hidden="true">${mark}</span><div>${target?`<button type="button" onclick="document.getElementById('${target}').scrollIntoView({block:'center'})">${title}</button>`:`<strong>${title}</strong>`}<time>${when}</time>${detail?`<small>${detail}</small>`:''}</div></li>`;
  const count=(courses,state)=>courses.filter(course=>course.state===state).length,plural=number=>number===1?'مقرر واحد':number===2?'مقرران':`${number} مقررات`;
  const terms=journey.steps.map(item=>{
    const failed=count(item.courses,'fail'),missing=count(item.courses,'missing'),noted=item.courses.some(course=>notes.some(note=>note.key===course.subject._fbKey));
    const detail=[failed?`لم يجتز ${plural(failed)}`:'',missing?`غير مكتمل: ${plural(missing)}`:'',!failed&&!missing?({pass:'اجتازه',current:'يدرسه الآن'}[item.state]||''):'',noted?'عليه ملاحظة':''].filter(Boolean).join('<br>');
    return step(item.state,{pass:'✓',fail:'!',missing:'!'}[item.state]||item.number,`الفصل ${STUDENT_FILE_TERMS[item.number-1]||item.number}`,item.forecast?`${studentFileMonth(item.start)} تقريبًا`:item.start?studentFileMonth(item.start):'',detail,`sfTerm${item.number}`);
  }).join('');
  const project={done:['pass','✓','اكتمل'],current:['current','●','مسجل فيه'],next:['next','○',''],unknown:['next','○','']}[journey.project];
  return `<ol class="sf-path">${step(start?'pass':'next',start?'✓':'○','البداية',start?studentFileDate(start):'غير مسجلة','')}${terms}${step(...project.slice(0,2),'مشروع التخرج','',project[2])}${step(journey.project==='done'?'pass':'next',journey.project==='done'?'✓':'○','التخرج',journey.expected?`${studentFileMonth(journey.expected)} تقريبًا`:'','')}</ol>`;
}
function renderStudentProfile(stdIdx){
  const model=studentFileModel(stdIdx),{student,courses,terms,journey,average,passed,requests,alerts}=model;
  const staff=currentUser?.role!=='student',admin=canManageAcademicAdmin(),phone=studentFilePhone(student.phone),plan=SulukeraAcademicPolicy.resolvePlan(student),start=cohortStartDate(student.batch);
  if(admin&&!graduatesAdmin.keys)void loadGraduates()?.then(()=>{if(graduatesAdmin.keys&&students[stdIdx]===student&&document.querySelector(`.sf-page[data-student="${CSS.escape(student._fbKey||'')}"]`))renderStudentProfile(stdIdx);});
  const fact=(label,value,ltr=false)=>`<div><dt>${label}</dt><dd${ltr?' dir="ltr"':''}>${escapeHtml(value||'غير مسجل')}</dd></div>`;
  const notes=staff?[...(student.notes?[{title:'ملاحظة إدارية',text:student.notes}]:[]),
    ...courses.flatMap(course=>{const record=getLecturerFollowUp(student._fbKey,course.subject._fbKey)||{};return [record.lecturerNote,record.adminMessage].filter(Boolean).map(text=>({title:course.subject.name,text,key:course.subject._fbKey}));}),
    ...courses.flatMap(course=>['w1','w2','w3','w4'].flatMap((week,index)=>['hw','attend'].map(field=>course.grade?.[`${week}_${field}Note`]).filter(Boolean).map(text=>({title:`${course.subject.name}، الأسبوع ${STUDENT_FILE_WEEKS[index]}`,text,key:course.subject._fbKey}))))]:[];
  const activity=staff?getStudentActivityLogs(student._fbKey,10):[],date=studentFileDate;
  const checks=staff&&courses.length?studentCertificateChecks(student,courses,journey.project):[],waiting=checks.filter(check=>!check.ok).length;
  const held=courses.some(course=>['fail','missing'].includes(course.state)),left=journey.studying?'':[student.accountStatus==='withdrawn'?'منسحب':'الحساب موقوف',date(student.withdrawnAt||student.statusUpdatedAt)].filter(Boolean).join(' منذ ');
  const graduation=journey.project==='done'?['متخرج',held?'وعليه مقررات لم تكتمل':'أنهى مشروع التخرج']:left?['متوقف',left]:journey.expected?[studentFileMonth(journey.expected),held?'تقديري، ومشروط بإكمال النواقص':'تقديري حسب التقويم']:['غير محدد','لا توجد خطة كاملة للحساب'];
  document.getElementById('studentProfileContent').innerHTML=`<div class="sf-page" data-student="${escapeHtml(student._fbKey||'')}">
    <header class="sf-hero"><div class="sf-head"><div><h2>${escapeHtml(getStudentFullName(student))}</h2><p>${[student.id,plan||student.track,student.batch].filter(Boolean).map(value=>`<bdi>${escapeHtml(value)}</bdi>`).join(' · ')}</p></div>${studentAccountBadge(student)}</div>
      <dl class="sf-figures"><div><dt>بدأ الدراسة</dt><dd>${start?date(start):'غير مسجل'}</dd>${!start&&admin?'<button type="button" onclick="openCohortDates(students[${stdIdx}].batch)">تحديد تاريخ الدفعة</button>':'<small>تاريخ بدء الدفعة</small>'}</div>
      ${staff&&courses.length?`<div><dt>التخرج المتوقع</dt><dd>${graduation[0]}</dd><small>${escapeHtml(graduation[1])}</small></div>`:''}
      ${courses.length?`<div><dt>المعدل</dt><dd>${average??'—'}</dd><small>${average===null?'لا يوجد مقرر مكتمل بعد':'للمقررات المكتملة فقط'}</small></div><div><dt>المقررات المجتازة</dt><dd>${passed} من ${courses.length}</dd><small>${passed===courses.length?'أنهى كل المقررات':`بقي ${courses.length-passed}`}</small></div>`:''}</dl></header>
    <div class="sf-actions">${studentFileActions(stdIdx)}</div>
    ${journey.steps.length&&staff?`<section class="sf-card"><h3>مسار الرحلة</h3>${studentFilePath(journey,start,notes)}</section>`:''}
    ${staff&&(alerts.length||notes.length)?`<div class="sf-pair">${alerts.length?`<section class="sf-card sf-alerts"><h3>يحتاج متابعة</h3><ul>${alerts.map(alert=>`<li class="is-${alert.tone}"><span>${escapeHtml(alert.text)}</span>${alert.action&&admin?`<button type="button" onclick="${alert.action}">فتح</button>`:''}</li>`).join('')}</ul></section>`:''}
      ${notes.length?`<section class="sf-card"><h3>الملاحظات</h3><ul class="sf-list">${notes.map(note=>`<li><div><b>${escapeHtml(note.title)}</b><small>${escapeHtml(note.text)}</small></div></li>`).join('')}</ul></section>`:''}</div>`:''}
    ${courses.length?`<section id="studentFilePlan"><h3>الخطة الدراسية</h3><div class="sf-terms">${terms.map(term=>`<article class="sf-term" id="sfTerm${term.number}"><h4>${term.number?`الفصل ${STUDENT_FILE_TERMS[term.number-1]||term.number}`:'مقررات أخرى'}</h4>${term.courses.map(course=>studentFileCourseRow(course,stdIdx)).join('')}</article>`).join('')}</div></section>`:''}
    <section class="sf-card"><h3>بيانات الطالب</h3><dl>${fact('الاسم الكامل',getStudentFullName(student))}${fact('الرقم الطلابي',student.id,true)}${fact('الجوال',phone,true)}${fact('البريد الإلكتروني',student.email,true)}${fact('البرنامج',student.program)}${fact('الرخصة',plan||student.track)}${fact('الدفعة',student.batch,true)}${fact('تاريخ البدء',date(start))}${fact('تاريخ التسجيل في النظام',date(student.regDate)||student.regDate)}${staff?fact('نوع السداد',{full:'سداد كامل مقدم',installments:'أقساط'}[studentPaymentType(student)]):''}${left?fact('حالة الدراسة',left):''}</dl></section>
    <div class="sf-pair">${checks.length?`<section class="sf-card"><h3>جاهزية الشهادة</h3><p class="sf-ready ${waiting?'':'is-ready'}">${waiting?`بقي ${waiting===1?'شرط واحد':waiting===2?'شرطان':`${waiting} شروط`} قبل إصدار الشهادة`:'اكتملت الشروط، والشهادة جاهزة للإصدار'}</p><ul class="sf-list sf-checks">${checks.map(check=>`<li class="${check.ok?'is-ok':''}"><div><b>${check.label}</b><small>${check.text}</small></div><span>${check.ok?'مكتمل':'لم يكتمل'}</span></li>`).join('')}</ul></section>`:''}
    ${staff?`<section class="sf-card"><h3>الطلبات</h3>${requests.length?`<ul class="sf-list">${requests.map(request=>{const meta=getStudentRequestStatusMeta(request.status);return `<li><div><b>${escapeHtml(request.title||getStudentRequestTypeLabel(request.type))}</b><small>${escapeHtml(getStudentRequestTypeLabel(request.type))} · ${date(request.createdAt)}</small></div><span class="badge ${meta.className}">${escapeHtml(meta.label)}</span></li>`;}).join('')}</ul>`:'<p class="sf-empty">لم يرفع أي طلب.</p>'}</section>`:''}</div>
    ${admin||canManageFinancials()?`<details class="sf-more" id="studentFileAdmin"><summary>المتابعة الإدارية</summary>${renderStudentAdminSheet(stdIdx,student)}</details><details class="sf-more" id="studentFileFinance" ${isFinanceRole()?'open':''}><summary>البيانات المالية</summary>${renderFinancialPanel(student,{title:'البيانات المالية'})}</details>`:''}
    ${activity.length?`<details class="sf-more"><summary>آخر التعديلات على الملف</summary><ul class="sf-list sf-card">${activity.map(item=>`<li><div><b>${escapeHtml(item.action||'تعديل')}</b><small>${escapeHtml([item.details,item.actorName].filter(Boolean).join(' · ').slice(0,220))}</small></div><time>${date(item.createdAt)}</time></li>`).join('')}</ul></details>`:''}
  </div>`;
}
function showStudentFilePlan(){document.getElementById('studentFilePlan')?.scrollIntoView({block:'start'});}
// The card in the trainee list: the same journey as the file, one window per course and one group per term.
function studentCardStatus({student,courses,journey,passed}){
  const held=courses.filter(course=>['fail','missing'].includes(course.state)),termName=step=>`الفصل ${STUDENT_FILE_TERMS[step.number-1]||step.number}`;
  const expected=journey.expected?`التخرج المتوقع ${studentFileMonth(journey.expected)}`:'';
  if(!journey.studying)return {title:SulukeraStudentAccount.labels[SulukeraStudentAccount.status(student)]||'الحساب غير نشط',text:studentFileDate(student.withdrawnAt||student.statusUpdatedAt)};
  if(held.length){const failed=held.every(course=>course.state==='fail'),one=held.length===1,two=held.length===2;
    return {tone:'need',title:failed?`لم يجتز ${one?'مقررًا واحدًا':two?'مقررين':`${held.length} مقررات`}`:one?'مقرر واحد غير مكتمل':two?'مقرران غير مكتملين':`${held.length} مقررات غير مكتملة`,text:held.slice(0,2).map(course=>course.subject.name).join('، ')+(held.length>2?` و${held.length-2===1?'مقرر آخر':`${held.length-2} غيرها`}`:'')};}
  if(journey.project==='done')return {title:'متخرج',text:'أنهى المقررات ومشروع التخرج'};
  if(journey.project==='current')return {title:'في مشروع التخرج',text:expected};
  if(!courses.length)return {title:student.program||'لا توجد مقررات مسجلة',text:student.track||''};
  if(passed===courses.length)return {title:'أنهى كل المقررات',text:expected};
  const current=journey.steps.find(step=>step.state==='current'),next=journey.steps.find(step=>step.state==='next');
  return {title:current?`في ${termName(current)}`:next?`يبدأ ${termName(next)}${next.start?` ${next.forecast?`في ${studentFileMonth(next.start)} تقريبًا`:studentFileDate(next.start,{day:'numeric',month:'long'})}`:''}`:'',text:expected};
}
function studentCard(stdIdx){
  const model=studentFileModel(stdIdx),{student,courses,journey,average,passed}=model,status=studentCardStatus(model),plan=SulukeraAcademicPolicy.resolvePlan(student)||student.track;
  const terms=[...journey.steps,...model.terms.filter(term=>!term.number)],empty=Math.max(0,6-terms.length);
  const windows=terms.map(term=>`<span>${term.courses.map(course=>`<i class="is-${course.state}" title="${escapeHtml(`${course.subject.name}: ${course.label}`)}"></i>`).join('')}</span>`).join('')+'<span></span>'.repeat(empty);
  return `<button type="button" class="sc${status.tone?' is-need':''}" onclick="openStudentProfile(${stdIdx})">
    <span class="sc-top"><span><strong>${escapeHtml(getStudentFullName(student))}</strong><small>${[student.id,student.batch,plan].filter(Boolean).map(value=>`<bdi>${escapeHtml(value)}</bdi>`).join('، ')}</small></span>${average===null?'':`<span class="sc-average"><b>${average}</b><small>المعدل</small></span>`}</span>
    ${courses.length?`<span class="sc-windows" role="img" aria-label="اجتاز ${passed} من ${courses.length} مقررًا">${windows}</span>`:''}
    <span class="sc-status"><b>${escapeHtml(status.title)}</b>${status.text?`<small>${escapeHtml(status.text)}</small>`:''}</span></button>`;
}
