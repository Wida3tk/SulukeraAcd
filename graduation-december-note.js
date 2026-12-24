// Home banner for the first graduation-project meeting. It reads the meeting saved in the project itself,
// so only trainees of a project see it, and it goes away by itself when the meeting ends.
function graduationMeetingForBanner(){
  if(typeof currentUser==='undefined'||currentUser?.role!=='student'||typeof graduationNoticeData==='undefined'||graduationNoticeData?.project?.status==='completed')return null;
  const meeting=graduationNoticeData?.project?.generalMeetings?.[0];
  return meeting?.at&&Date.now()<Date.parse(gpMeetingEnd(meeting))?meeting:null;
}
function renderGraduationMeetingBanner(){
  const host=document.getElementById('mainContent');if(!host)return;
  host.querySelector('[data-graduation-december-note]')?.remove();
  if(typeof graduationCompleted==='function'&&typeof currentUser!=='undefined'&&currentUser?.role==='student'&&typeof graduationNoticeData!=='undefined'&&graduationCompleted(graduationNoticeData)){
    // The stage welcome speaks to trainees who are starting the project; a graduate gets the closing words instead.
    const welcome=host.querySelector('[data-stage-welcome]'),set=(part,text)=>{const node=welcome?.querySelector(part);if(node)node.textContent=text;};
    set('[data-welcome-title]','مبارك التخرج');set('[data-welcome-body]','أتممت مشروع التخرج في سلوكيرا. درجاتك وكشف درجاتك وسجل مشروعك محفوظة هنا.');set('[data-open-project]','سجل مشروع التخرج');
    return;
  }
  const meeting=graduationMeetingForBanner();
  if(!meeting||typeof activeSecureAttempt!=='undefined'&&activeSecureAttempt)return;
  host.insertAdjacentHTML('afterbegin',`<aside data-graduation-december-note role="note" style="margin:0 0 20px;padding:22px 26px;border:2px solid #e4a400;border-right:7px solid #d98c00;border-radius:18px;background:#fff3c4;color:#533700;box-shadow:0 5px 18px rgba(153,100,0,.13);line-height:1.9"><strong style="font-size:18px">مشروع التخرج: موعد اللقاء الأول</strong><div style="margin-top:10px"><strong style="display:inline-block;padding:7px 18px;border-radius:12px;background:#713f12;color:#fff;font-size:22px">${escapeHtml(gpWeekday(meeting.at))} ${escapeHtml(gpDate(meeting.at))}، الساعة ${escapeHtml(gpTime(meeting.at))}</strong></div><div style="margin-top:8px;font-size:14px">بتوقيت السعودية، عبر Zoom. ${meeting.link?'رابط الدخول':'سيظهر رابط الدخول'} في صفحة «مشروع التخرج».</div></aside>`);
}
if(typeof renderStudentHomeTab==='function'){const previous=renderStudentHomeTab;renderStudentHomeTab=function(...args){const result=previous.apply(this,args);renderGraduationMeetingBanner();return result;};}
