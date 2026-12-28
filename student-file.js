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
// A course can appear in several terms, so its latest offering decides whether it has started or ended.
function studentFileTermState(subject,today=getCurrentAcademicDateIso()){
  const latest=Object.entries(semestersData||{}).filter(([key,term])=>key===subject.semesterKey||(term.subjects||[]).includes(subject._fbKey)).map(([,term])=>term).sort((a,b)=>String(b.endDate||'').localeCompare(String(a.endDate||'')))[0]||subject;
  return latest.startDate>today?'next':latest.endDate<today?'finished':'current';
}
function studentFileCourse(subject,grade){
  const state=studentFileTermState(subject),total=calcTotal(grade);
  const base={subject,grade,total,term:SulukeraAcademicPolicy.subjectSemester(subject)};
  if(isGradeComplete(grade))return total>=settings.gradeFail?{...base,state:'pass',label:'اجتاز'}:{...base,state:'fail',label:'لم يجتز'};
  if(state==='finished')return {...base,state:'missing',label:'غير مكتمل',missing:studentFileMissing(grade)};
  return state==='current'?{...base,state:'current',label:'يدرسه الآن'}:{...base,state:'next',label:'لم يبدأ'};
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
  return {student,courses,terms,average,passed:courses.filter(course=>course.state==='pass').length,requests,alerts};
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
  return button('كشف الدرجات','openGradeReportModal','btn-primary')+(canEditStudentRecord()?button(isFinanceRole()?'تحديث المالية':'تعديل البيانات','openStudentModal'):'')+(canManageAcademicAdmin()?button('حالة الحساب','openStudentStatusModal')+button('كلمة المرور','changeStudentPassword'):'');
}
function renderStudentProfile(stdIdx){
  const model=studentFileModel(stdIdx),{student,courses,terms,average,passed,requests,alerts}=model;
  const staff=currentUser?.role!=='student',admin=canManageAcademicAdmin(),phone=studentFilePhone(student.phone),plan=SulukeraAcademicPolicy.resolvePlan(student);
  const fact=(label,value,ltr=false)=>`<div><dt>${label}</dt><dd${ltr?' dir="ltr"':''}>${escapeHtml(value||'غير مسجل')}</dd></div>`;
  const followUps=staff?courses.map(course=>({name:course.subject.name,record:getLecturerFollowUp(student._fbKey,course.subject._fbKey)})).filter(item=>item.record&&(item.record.lecturerNote||item.record.adminMessage)):[];
  const activity=staff?getStudentActivityLogs(student._fbKey,10):[];
  const date=value=>{const parsed=new Date(value);return value&&Number.isFinite(parsed.getTime())?parsed.toLocaleDateString('ar-SA-u-ca-gregory-nu-latn',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Riyadh'}):'';};
  document.getElementById('studentProfileContent').innerHTML=`<div class="sf-page">
    <header class="sf-head"><div><h2>${escapeHtml(getStudentFullName(student))}</h2><p>${[student.id,plan||student.track,student.batch].filter(Boolean).map(escapeHtml).join(' · ')}</p></div>${studentAccountBadge(student)}</header>
    <div class="sf-actions">${studentFileActions(stdIdx)}</div>
    ${courses.length?`<section class="sf-summary"><div><span>المعدل</span><b>${average??'—'}</b><small>${average===null?'لا يوجد مقرر مكتمل بعد':'للمقررات المكتملة فقط'}</small></div><div><span>المقررات المجتازة</span><b>${passed}<i> من ${courses.length}</i></b><div class="sf-bar" role="img" aria-label="اجتاز ${passed} من ${courses.length}">${courses.length?['pass','current','missing','fail','next'].map(state=>{const count=courses.filter(course=>course.state===state).length;return count?`<span class="is-${state}" style="flex:${count}"></span>`:'';}).join(''):''}</div></div></section>`:''}
    ${staff&&alerts.length?`<section class="sf-alerts"><h3>يحتاج متابعة</h3><ul>${alerts.map(alert=>`<li class="is-${alert.tone}"><span>${escapeHtml(alert.text)}</span>${alert.action&&admin?`<button type="button" onclick="${alert.action}">فتح</button>`:''}</li>`).join('')}</ul></section>`:''}
    ${courses.length?`<section id="studentFilePlan"><h3>الخطة الدراسية</h3><div class="sf-terms">${terms.map(term=>`<article class="sf-term"><h4>${term.number?`الفصل ${['الأول','الثاني','الثالث','الرابع','الخامس','السادس'][term.number-1]||term.number}`:'مقررات أخرى'}</h4>${term.courses.map(course=>studentFileCourseRow(course,stdIdx)).join('')}</article>`).join('')}</div></section>`:''}
    <div class="sf-pair"><section class="sf-card"><h3>البيانات الأساسية</h3><dl>${fact('الجوال',phone,true)}${fact('البريد الإلكتروني',student.email,true)}${fact('البرنامج',student.program)}${fact('المسار',plan||student.track)}${fact('الدفعة',student.batch,true)}${fact('تاريخ التسجيل',date(student.regDate)||student.regDate)}</dl>${student.notes?`<p class="sf-note">${escapeHtml(student.notes)}</p>`:''}</section>
    ${staff?`<section class="sf-card"><h3>الطلبات</h3>${requests.length?`<ul class="sf-list">${requests.map(request=>{const meta=getStudentRequestStatusMeta(request.status);return `<li><div><b>${escapeHtml(request.title||getStudentRequestTypeLabel(request.type))}</b><small>${escapeHtml(getStudentRequestTypeLabel(request.type))} · ${date(request.createdAt)}</small></div><span class="badge ${meta.className}">${escapeHtml(meta.label)}</span></li>`;}).join('')}</ul>`:'<p class="sf-empty">لم يرفع أي طلب.</p>'}</section>`:''}</div>
    ${followUps.length?`<section class="sf-card"><h3>ملاحظات المحاضرين</h3><ul class="sf-list">${followUps.map(item=>`<li><div><b>${escapeHtml(item.name)}</b><small>${escapeHtml([item.record.lecturerNote,item.record.adminMessage].filter(Boolean).join(' · '))}</small></div></li>`).join('')}</ul></section>`:''}
    ${admin||canManageFinancials()?`<details class="sf-more" id="studentFileAdmin"><summary>المتابعة الإدارية</summary>${renderStudentAdminSheet(stdIdx,student)}</details><details class="sf-more" id="studentFileFinance" ${isFinanceRole()?'open':''}><summary>البيانات المالية</summary>${renderFinancialPanel(student,{title:'البيانات المالية'})}</details>`:''}
    ${activity.length?`<details class="sf-more"><summary>آخر التعديلات على الملف</summary><ul class="sf-list sf-card">${activity.map(item=>`<li><div><b>${escapeHtml(item.action||'تعديل')}</b><small>${escapeHtml([item.details,item.actorName].filter(Boolean).join(' · ').slice(0,220))}</small></div><time>${date(item.createdAt)}</time></li>`).join('')}</ul></details>`:''}
  </div>`;
}
function showStudentFilePlan(){document.getElementById('studentFilePlan')?.scrollIntoView({block:'start'});}
