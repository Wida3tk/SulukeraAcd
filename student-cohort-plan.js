/* The trainee's full course plan: finished, running and upcoming (locked). Shown only for cohorts opened from the Cohorts page. */
(function(root){
  const TERMS=['','الأول','الثاني','الثالث','الرابع','الخامس','السادس'];
  const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Riyadh'});
  const fmt=iso=>new Intl.DateTimeFormat('ar-SA-u-nu-latn-ca-gregory',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(iso+'T00:00:00Z'));
  function courses(){
    if(typeof currentUser==='undefined'||currentUser?.role!=='student')return [];
    return getStudentSubjects(currentUser.fbKey).filter(s=>s.cohortManaged&&sameBatchName(s.batch,currentUser.data?.batch));
  }
  function stage(subject,date=today()){
    const grade=getGrade_data(currentUser.fbKey,subject.key);
    if(grade&&isExamEntered(grade))return 'done';
    return subject.startDate>date?'next':subject.endDate<date?'waiting':'now';
  }
  function terms(){
    const groups=new Map();
    courses().forEach(s=>{const no=Number(s.semesterNo)||0;if(!groups.has(no))groups.set(no,{no,startDate:s.startDate,endDate:s.endDate,items:[]});groups.get(no).items.push(s);});
    return [...groups.values()].sort((a,b)=>a.no-b.no);
  }
  const LABEL={done:'مكتمل',now:'مفتوح الآن',waiting:'بانتظار رصد الدرجة',next:'مقفل حتى موعده'};
  function plan(){
    const list=terms();if(!list.length)return '';
    return `<section class="co-plan"><h3>خطة مقرراتي</h3><p>كل مقررات برنامجك. يفتح كل فصل تلقائيًا في موعده.</p>${list.map(term=>`<div class="co-plan-term"><header><strong>الفصل ${TERMS[term.no]||term.no}</strong><span>${fmt(term.startDate)} إلى ${fmt(term.endDate)}</span></header><ul>${term.items.map(subject=>{const s=stage(subject),grade=s==='done'?getGradeDisplay(getGrade_data(currentUser.fbKey,subject.key)):null;return `<li class="is-${s}"><span>${escapeHtml(subject.name)}</span><small>${grade&&grade.total!==null?`${LABEL.done}: ${grade.total} من 100`:LABEL[s]}</small></li>`;}).join('')}</ul></div>`).join('')}</section>`;
  }
  function calendar(){
    const list=terms();if(!list.length)return '';
    const date=today();
    return `<div class="card"><div class="card-title">تقويم دفعتي</div><div class="program-calendar-grid">${list.map(term=>`<div class="program-calendar-item"><div class="program-calendar-order">${term.no}</div><div><div class="program-calendar-title">الفصل ${TERMS[term.no]||term.no}${term.startDate<=date&&term.endDate>=date?' (الحالي)':''}</div><div class="program-calendar-date">${fmt(term.startDate)} إلى ${fmt(term.endDate)}</div></div></div>`).join('')}</div></div>`;
  }
  // First-term trainees are new: no "welcome back" wording for them.
  function isNewTrainee(){const first=terms()[0];return !!first&&first.no===1&&first.endDate>=today();}
  root.SulukeraCohortPlan={plan,calendar,isNewTrainee,terms,stage};
})(window);
