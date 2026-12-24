/* Student home notice approved by the administration: only for trainees who still have courses to study,
   so trainees of the graduation project (running or completed) do not see it. It ends with the day itself. */
const JANUARY_TERM_NOTICE_END='2027-01-04T00:00:00+03:00';
function renderJanuary2027TermNotice(){
 const host=document.getElementById('mainContent');if(!host)return;
 host.querySelector('[data-january-term-notice]')?.remove();
 if(typeof currentUser==='undefined'||currentUser?.role!=='student'||typeof SulukeraCohortPlan!=='undefined'&&SulukeraCohortPlan.isNewTrainee()||typeof activeSecureAttempt!=='undefined'&&activeSecureAttempt)return;
 if(Date.now()>=Date.parse(JANUARY_TERM_NOTICE_END)||typeof isGraduationProjectStageStudent==='function'&&isGraduationProjectStageStudent())return;
 host.insertAdjacentHTML('afterbegin',homeDateNote({name:'january-term-notice',at:'2027-01-03T12:00:00+03:00',title:'نلتقي يوم الأحد، 3 يناير',text:'نكمل معًا مقرراتك المتبقية في الفصل الجديد. نتمنى لك إجازة سعيدة.'}));
}
if(typeof renderStudentHomeTab==='function'){const beforeJanuaryNotice=renderStudentHomeTab;renderStudentHomeTab=function(...args){const result=beforeJanuaryNotice.apply(this,args);renderJanuary2027TermNotice();return result;};}
