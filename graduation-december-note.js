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
  host.insertAdjacentHTML('afterbegin',homeDateNote({name:'graduation-december-note',at:meeting.at,title:`اللقاء الأول لمشروع التخرج: ${gpWeekday(meeting.at)} ${gpDate(meeting.at)}، الساعة ${gpTime(meeting.at)}`,text:`بتوقيت السعودية، عبر Zoom. ${meeting.link?'رابط الدخول':'سيظهر رابط الدخول'} في صفحة «مشروع التخرج».`}));
}
if(typeof renderStudentHomeTab==='function'){const previous=renderStudentHomeTab;renderStudentHomeTab=function(...args){const result=previous.apply(this,args);renderGraduationMeetingBanner();return result;};}
