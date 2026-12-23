const professionalExamIntro='الاختبار مصمم ليقيس مستوى إلمامك بالمفاهيم الأساسية لإدارة السلوك التنظيمي، والغرض الرئيسي منه هو اختبار فهمك. بإمكانك إعادة المحاولات لضمان الوصول إلى الدرجة الأعلى من الإلمام المطلوب.';
function professionalExamIntroduction(){return `<section class="obm-exam-intro"><span class="obm-exam-eyebrow">إدارة السلوك التنظيمي · OBM-P</span><h3>عن الاختبار</h3><p>${professionalExamIntro}</p><div class="obm-exam-facts"><span>30 دقيقة لكل محاولة</span><span>محاولات غير محدودة</span><span>تُحفظ أعلى نتيجة</span></div></section>`;}
const originalProfessionalAttemptRender=renderSecureAttempt;
renderSecureAttempt=function(){originalProfessionalAttemptRender();if(activeSecureAttempt?.subjectKey!=='professional_organizational_behavior_final')return;const panel=document.getElementById('secureAttemptPanel');if(!panel)return;panel.classList.add('professional-obm-exam');panel.querySelector('.secure-exam-head').insertAdjacentHTML('afterend',professionalExamIntroduction());const timer=document.getElementById('secureExamCountdown');timer?.setAttribute('role','timer');timer?.setAttribute('aria-label','الوقت المتبقي للمحاولة');};
const originalProfessionalExamCards=renderSecureExamCards;
renderSecureExamCards=function(){originalProfessionalExamCards();if(!secureExamList.some(e=>e.subjectKey==='professional_organizational_behavior_final'))return;document.getElementById('secureExamArea')?.insertAdjacentHTML('afterbegin',professionalExamIntroduction());};

const professionalCertificateExamId='exam_professional_obm_certificate_20261130';
/* The date comes from the trainee's own exam (including an approved exception), then from the cohort's settings; never from this file. */
function professionalFinalExamFor(context){
 const program=context?.program||{},final=program.finalExam||{},own=secureExamList.filter(e=>e.subjectKey==='professional_organizational_behavior_final');
 if(!program.cohortId)return own.find(e=>e.id===professionalCertificateExamId)||null;
 return own.find(e=>final.opensAt&&Date.parse(e.opensAt)===Date.parse(final.opensAt))||own.find(e=>final.title&&e.subjectName===final.title)||null;
}
function professionalFinalRequiredMarkup(now=Date.now()){
 const context=getStudentProfessionalContext();if(!context)return '';
 const final=context.program.finalExam||{},main=!context.program.cohortId,exam=professionalFinalExamFor(context),results=context.progress?.examResults||{};
 if(exam?.attempts?.some(a=>a.status==='submitted')||results[exam?.id||(main?professionalCertificateExamId:'')]?.approved)return '';
 const closes=Date.parse(exam?.closesAt||(final.enabled?final.closesAt:'')||'');
 if(!Number.isFinite(closes))return '';
 const box=(title,body,button)=>'<section class="obm-exam-intro" role="status" style="border:2px solid #d97706;background:#fff7e6"><span class="obm-exam-eyebrow">الاختبار النهائي للبرنامج</span><h3>'+title+'</h3><p>'+body+'</p>'+button+'</section>';
 // Once closed, speak only when the exam list confirms that nothing was submitted.
 if(closes<now)return exam?box('انتهت فترة الاختبار النهائي','لا يظهر لك تسليم لهذا الاختبار، وهو مطلوب لإكمال البرنامج. لطلب موعد بديل تواصل مع الإدارة.','<button class="btn btn-primary" onclick="openProfessionalAdvisorRequest()">إرسال طلب للإدارة</button>'):'';
 const deadline=new Intl.DateTimeFormat('ar-SA-u-nu-latn-ca-gregory',{weekday:'long',day:'numeric',month:'long',year:'numeric',hour:'numeric',minute:'2-digit',timeZone:'Asia/Riyadh'}).format(new Date(closes));
 return box('الاختبار النهائي مطلوب لإكمال البرنامج','اختبارات الوحدات لا تغني عنه.</p><p><strong>آخر موعد: '+deadline+' بتوقيت السعودية</strong>','<button class="btn btn-primary" onclick="openProfessionalUnitExam()">الانتقال إلى الاختبار النهائي</button>');
}
const professionalFinalCardsRender=renderSecureExamCards;
renderSecureExamCards=function(){professionalFinalCardsRender();const host=document.getElementById('secureExamArea');if(!host)return;host.insertAdjacentHTML('afterbegin',professionalFinalRequiredMarkup());const exam=professionalFinalExamFor(getStudentProfessionalContext());if(exam){const button=Array.from(host.querySelectorAll('button')).find(b=>b.getAttribute('onclick')==="startSecureExam('"+exam.id+"')");if(button){button.textContent='بدء الاختبار النهائي للبرنامج';button.closest('div[style*="border:1px"]')?.setAttribute('style','border:3px solid #d97706;border-radius:14px;padding:20px;background:#fff7e6');}}};
for(const name of ['renderStudentHomeTab','renderStudentProfessionalProgram']){const previous=window[name];if(typeof previous==='function')window[name]=function(...args){const result=previous.apply(this,args);document.getElementById('mainContent')?.insertAdjacentHTML('afterbegin',professionalFinalRequiredMarkup());return result;};}
