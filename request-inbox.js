/* Academic advisor desk: every student and lecturer request in one list, with one clear state each. Existing update handlers are reused. */
const ADVISOR_KINDS={support:{label:'استفسارات ودعم',types:['inquiry','academic_support','professional_support']},postpone:{label:'تأجيل',types:['postpone','exam_postponement']},leave:{label:'إجازات',types:['leave']},certificate:{label:'إفادات',types:['certificate_request']},grades:{label:'مراجعة درجات',types:['grade_review']},lecturer:{label:'إجازات المحاضرين',types:['lecturer_leave']}};
const ADVISOR_STAGES={new:{label:'تنتظر ردك',empty:'لا يوجد طلب ينتظر ردك.'},follow:{label:'قيد المتابعة',empty:'لا يوجد طلب قيد المتابعة.'},done:{label:'منتهية',empty:'لا توجد طلبات منتهية.'}};
const advisorDesk={stage:'',kind:'',search:'',selected:''};
function requestInboxAge(createdAt,now=Date.now()){
  if(!createdAt)return {days:null,level:'unknown',label:''};
  const text=String(createdAt),stamp=Date.parse(/[zZ]|[+-]\d{2}:?\d{2}$/.test(text)?text:`${text}${text.length===10?'T00:00:00':''}+03:00`);
  if(!Number.isFinite(stamp))return {days:null,level:'unknown',label:''};
  const days=Math.floor(Math.max(0,now-stamp)/86400000);
  return {days,level:days>=7?'urgent':days>=3?'delayed':'normal',label:days===0?'اليوم':days===1?'منذ يوم':days===2?'منذ يومين':days<=10?`منذ ${days} أيام`:`منذ ${days} يومًا`};
}
function advisorRequestStage(request,today=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Riyadh'})){
  const status=request.status||'pending';
  if(['pending','returned_to_admin'].includes(status))return 'new';
  if(['certificate_draft','awaiting_stamp','awaiting_lecturer_review'].includes(status))return 'follow';
  // An approved exception stays open until its exams are opened again.
  if(status==='approved'&&request.type==='lecturer_leave')return String(request.toDate||'')>=today?'follow':'done';
  if(status==='approved'){const exception=examExceptionsData[request.studentKey];return exception?.active&&exception.sourceRequestKey===request._fbKey?'follow':'done';}
  return 'done';
}
function advisorRequestKind(type){return Object.keys(ADVISOR_KINDS).find(key=>ADVISOR_KINDS[key].types.includes(type))||'support';}
function advisorDeskItems(){
  const byKey=new Map(students.map((student,index)=>[student._fbKey,{student,index}]));
  const own=studentRequestsData.filter(request=>!request.standaloneTrial).map(request=>{const found=byKey.get(request.studentKey);return {request,studentIdx:found?.index??-1,name:found?getStudentFullName(found.student):'طالب غير مرتبط',sub:[found?.student.id,found?.student.batch].filter(Boolean).join(' · ')};});
  const leaves=lecturerLeaveRequestsData.map(item=>({request:{...item,type:'lecturer_leave',title:item.reason||'إجازة محاضر',details:item.reason,leaveStartDate:item.fromDate,leaveEndDate:item.toDate},studentIdx:-1,name:item.lecturerName||item.lecturerKey||'محاضر',sub:'محاضر'}));
  return [...own,...leaves].map(item=>({...item,key:item.request._fbKey,stage:advisorRequestStage(item.request),kind:advisorRequestKind(item.request.type)}));
}
function advisorStatusMeta(request){
  if(request.status==='closed')return {label:'مغلق',className:'badge-student'};
  if(!request.status||request.status==='pending')return {label:'جديد',className:'badge-warn'};
  return getStudentRequestStatusMeta(request.status);
}
function advisorTypeLabel(type){return type==='lecturer_leave'?'إجازة محاضر':getStudentRequestTypeLabel(type);}
function advisorDate(value){const date=new Date(value);return value&&Number.isFinite(date.getTime())?date.toLocaleDateString('ar-SA-u-ca-gregory-nu-latn',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Riyadh'}):'';}
function advisorActions(item){
  const {request,stage}=item,key=escapeHtml(request._fbKey),lecturer=request.type==='lecturer_leave',fn=lecturer?'updateLecturerLeaveRequest':'updateStudentRequestStatus';
  const set=(status,label,tone='')=>`<button type="button" class="btn ${tone}" onclick="${fn}('${key}','${status}')">${label}</button>`;
  const handled=label=>`<button type="button" class="btn btn-primary" onclick="markStudentRequestHandled('${key}')">${label}</button>`;
  const close=set('closed','إغلاق الطلب'),reject=set('rejected','رفض','ad-reject');
  if(request.status==='closed')return set('pending','إعادة فتح الطلب');
  if(stage==='done')return '';
  if(lecturer)return stage==='follow'?set('completed','إنهاء الإجازة','btn-primary'):set('approved','اعتماد الإجازة','btn-primary')+reject+close;
  if(request.status==='approved')return set('completed',request.type==='leave'?'إنهاء الإجازة وفتح الاختبارات':'فتح الاختبارات','btn-primary')+set('rejected','إلغاء الاستثناء','ad-reject');
  if(request.type==='certificate_request')return handled('تم تسليم الإفادة')+`<button type="button" class="btn" onclick="openCertificateStudio('${key}')">تجهيز الإفادة</button>`+reject+close;
  if(request.type==='grade_review')return handled('تمت المراجعة')+(request.status==='awaiting_lecturer_review'?'':set('awaiting_lecturer_review','إحالة للمحاضر')+reject)+close;
  if(item.kind==='support')return handled('إرسال الرد وإنهاء الطلب')+close;
  return set('approved',request.type==='leave'?'اعتماد الإجازة':'قبول التأجيل','btn-primary')+reject+close;
}
function advisorDetail(item){
  if(!item)return '<div class="ad-empty">اختاري طلبًا من القائمة لعرض تفاصيله.</div>';
  const {request,stage}=item,meta=advisorStatusMeta(request),lecturer=request.type==='lecturer_leave',noteId=lecturer?`lecturer_leave_note_${request._fbKey}`:getRequestAdminNoteInputId(request._fbKey);
  const facts=[['المقرر أو الاختبار',request.subjectName],['مدة الإجازة',request.leaveStartDate&&`${advisorDate(request.leaveStartDate)} إلى ${advisorDate(request.leaveEndDate||request.leaveStartDate)}`],['تاريخ العودة',!request.leaveStartDate&&advisorDate(request.returnDate)],['الجهة الموجهة لها',request.recipientEntity],['الغرض',request.certificatePurpose]].filter(([,value])=>value);
  const affected=request.professionalProgramId&&stage==='new'?getProfessionalRequestAffectedExams(request):[];
  const steps=[['رُفع الطلب',advisorDate(request.createdAt)],request.assignedToLecturerAt&&['أُحيل للمحاضر',advisorDate(request.assignedToLecturerAt)],request.reviewedAt&&[['pending',undefined].includes(request.status)?'أُعيد فتحه':meta.label,advisorDate(request.reviewedAt)]].filter(Boolean);
  const actions=advisorActions(item),editable=stage!=='done'||request.status==='closed';
  return `<button type="button" class="ad-back" onclick="advisorSelect('')">العودة إلى القائمة</button>
    <header class="ad-detail-head"><div><h3>${escapeHtml(item.name)}</h3><p>${escapeHtml(item.sub)}</p></div><span class="badge ${meta.className}">${escapeHtml(meta.label)}</span></header>
    <div class="ad-message"><small>${escapeHtml(advisorTypeLabel(request.type))}</small><h4>${escapeHtml(request.title||advisorTypeLabel(request.type))}</h4>${request.details&&request.details!==request.title?`<p>${escapeHtml(request.details)}</p>`:''}</div>
    ${facts.length?`<dl class="ad-facts">${facts.map(([label,value])=>`<div><dt>${label}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}</dl>`:''}
    ${affected.length?`<p class="ad-warn">يتقاطع مع: ${affected.map(exam=>`${escapeHtml(exam.title)} (${escapeHtml(exam.date)})`).join('، ')}</p>`:''}
    ${request.lecturerNote?`<p class="ad-warn">ملاحظة المحاضر: ${escapeHtml(request.lecturerNote)}</p>`:''}
    <ol class="ad-steps">${steps.map(([label,date])=>`<li><b>${escapeHtml(label)}</b><span>${date}</span></li>`).join('')}</ol>
    ${editable?`<label class="ad-reply"><span>${lecturer?'ردك على المحاضر':'ردك على الطالب'}</span><textarea id="${noteId}" rows="4" placeholder="يظهر هذا الرد في حساب صاحب الطلب">${escapeHtml(request.adminNote||'')}</textarea></label>`:request.adminNote?`<div class="ad-reply"><span>رد الإدارة</span><p>${escapeHtml(request.adminNote)}</p></div>`:''}
    ${actions?`<div class="ad-actions">${actions}</div>`:''}
    <footer class="ad-foot">${lecturer||typeof requestAssignControl!=='function'?'':requestAssignControl(request)}${item.studentIdx>=0?`<button type="button" class="btn btn-sm" onclick="openStudentProfile(${item.studentIdx})">فتح ملف الطالب</button>`:''}</footer>`;
}
function advisorRow(item){
  const {request}=item,meta=advisorStatusMeta(request),age=requestInboxAge(request.createdAt),late=item.stage==='new'&&age.level!=='normal'&&age.level!=='unknown';
  return `<li><button type="button" class="ad-row" data-request="${escapeHtml(item.key)}" aria-current="${item.key===advisorDesk.selected}" onclick="advisorSelect('${escapeHtml(item.key)}')"><span class="ad-row-top"><b>${escapeHtml(item.name)}</b><span class="badge ${meta.className}">${escapeHtml(meta.label)}</span></span><span class="ad-row-title">${escapeHtml(request.title||advisorTypeLabel(request.type))}</span><span class="ad-row-meta"><span>${escapeHtml(advisorTypeLabel(request.type))}</span><span class="${late?`ad-${age.level}`:''}">${item.stage==='new'?age.label:advisorDate(request.reviewedAt||request.createdAt)}</span></span></button></li>`;
}
function renderAdvisorDesk(){
  const host=document.getElementById('studentRequestsAlertsContent');if(!host||!isAdminRole())return;
  const all=advisorDeskItems(),query=advisorDesk.search.trim().toLowerCase();
  const matches=all.filter(item=>(!advisorDesk.kind||item.kind===advisorDesk.kind)&&(!query||[item.name,item.sub,item.request.title,item.request.details,advisorTypeLabel(item.request.type)].join(' ').toLowerCase().includes(query)));
  const count=stage=>matches.filter(item=>item.stage===stage).length;
  if(!advisorDesk.stage)advisorDesk.stage=['new','follow','done'].find(count)||'new';
  const stamp=item=>String(item.request.createdAt||''),done=item=>String(item.request.reviewedAt||item.request.createdAt||'');
  const rows=matches.filter(item=>item.stage===advisorDesk.stage).sort((a,b)=>advisorDesk.stage==='done'?done(b).localeCompare(done(a)):stamp(a).localeCompare(stamp(b)));
  const selected=rows.find(item=>item.key===advisorDesk.selected);
  const kinds=Object.entries(ADVISOR_KINDS).filter(([key])=>all.some(item=>item.kind===key));
  host.innerHTML=`<div class="ad-desk ${selected?'has-selection':''}">
    <div class="ad-tabs">${Object.entries(ADVISOR_STAGES).map(([key,stage])=>`<button type="button" data-stage="${key}" aria-pressed="${key===advisorDesk.stage}" onclick="advisorFilter('stage','${key}')"><b>${count(key)}</b><span>${stage.label}</span></button>`).join('')}</div>
    <div class="ad-tools"><input type="search" id="advisorDeskSearch" value="${escapeHtml(advisorDesk.search)}" aria-label="بحث في الطلبات" placeholder="بحث بالاسم أو الرقم أو نص الطلب" oninput="advisorFilter('search',this.value)"><div class="ad-kinds"><button type="button" aria-pressed="${!advisorDesk.kind}" onclick="advisorFilter('kind','')">الكل</button>${kinds.map(([key,kind])=>`<button type="button" data-kind="${key}" aria-pressed="${key===advisorDesk.kind}" onclick="advisorFilter('kind','${key}')">${kind.label}</button>`).join('')}</div></div>
    <div class="ad-board"><ul class="ad-list">${rows.map(advisorRow).join('')||`<li class="ad-empty">${ADVISOR_STAGES[advisorDesk.stage].empty}</li>`}</ul><section class="ad-detail" aria-live="polite">${advisorDetail(selected)}</section></div></div>`;
}
function advisorFilter(name,value){
  advisorDesk[name]=value;if(name!=='search')advisorDesk.selected='';
  renderAdvisorDesk();
  if(name==='search'){const input=document.getElementById('advisorDeskSearch');input.focus();input.setSelectionRange(value.length,value.length);}
}
function advisorSelect(key){advisorDesk.selected=key;renderAdvisorDesk();if(key&&matchMedia('(max-width:900px)').matches)document.querySelector('.ad-detail').scrollIntoView({block:'start'});}
const requestInboxOriginalRender=renderAlertsPage;
renderAlertsPage=function(){const result=requestInboxOriginalRender.apply(this,arguments);renderAdvisorDesk();return result;};
