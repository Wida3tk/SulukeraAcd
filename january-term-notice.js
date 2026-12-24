/* Student home notice approved by the administration: only for trainees who still have courses to study,
   so trainees of the graduation project (running or completed) do not see it. It ends with the day itself. */
const JANUARY_TERM_NOTICE_END='2027-01-04T00:00:00+03:00';
function renderJanuary2027TermNotice(){
 const host=document.getElementById('mainContent');if(!host)return;
 host.querySelector('[data-january-term-notice]')?.remove();
 if(typeof currentUser==='undefined'||currentUser?.role!=='student'||typeof SulukeraCohortPlan!=='undefined'&&SulukeraCohortPlan.isNewTrainee()||typeof activeSecureAttempt!=='undefined'&&activeSecureAttempt)return;
 if(Date.now()>=Date.parse(JANUARY_TERM_NOTICE_END)||typeof isGraduationProjectStageStudent==='function'&&isGraduationProjectStageStudent())return;
 host.insertAdjacentHTML('afterbegin',`<aside data-january-term-notice role="note" aria-label="موعد بداية الفصل الدراسي القادم" style="margin:0 0 22px;padding:24px;border:2px solid #0e7490;border-right:8px solid #0e7490;border-radius:18px;background:#cffafe;color:#164e63;line-height:1.9;text-align:right"><strong style="display:block;font-size:21px">نلتقي يوم</strong><strong style="display:inline-block;margin:10px 0;padding:10px 20px;border-radius:12px;background:#155e75;color:#fff;font-size:clamp(23px,5vw,32px)">الأحد، <time datetime="2027-01-03">3 يناير 2027م</time></strong><div style="font-size:16px">نكمل معًا مقرراتك المتبقية في الفصل الجديد. نتمنى لك إجازة سعيدة.</div></aside>`);
}
if(typeof renderStudentHomeTab==='function'){const beforeJanuaryNotice=renderStudentHomeTab;renderStudentHomeTab=function(...args){const result=beforeJanuaryNotice.apply(this,args);renderJanuary2027TermNotice();return result;};}
