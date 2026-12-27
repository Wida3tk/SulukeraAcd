let pendingExamNoticeEpoch=0;
async function renderPersonalPendingExamNotice(){
 const epoch=++pendingExamNoticeEpoch,user=typeof currentUser==='undefined'?null:currentUser,key=user?.fbKey||user?.studentKey,tab=typeof currentAppTab==='undefined'?'home':currentAppTab,host=document.getElementById('mainContent');
 host?.querySelector('[data-pending-exam-notice]')?.remove();
 if(!host||user?.role!=='student'||!key||user.data?.planType==='PROFESSIONAL'||String(user.data?.batch||'').startsWith('PRO')||typeof activeSecureAttempt!=='undefined'&&activeSecureAttempt)return;
 let notice=user.data?.pendingExamNotice;
 try{notice=(await firebase.database().ref('students/'+key+'/pendingExamNotice').once('value')).val();}catch(error){console.warn('pending_exam_notice_read',error.message);}
 if(!notice?.active||!Array.isArray(notice.exams)||!notice.exams.length)return;
 let pending=notice.exams;
 try{const response=await secureExamRequest('/student/exams'),live=response.exams||[];pending=pending.filter(item=>!live.find(e=>e.id===item.id)?.attempts?.some(a=>a.status==='submitted'));}catch(error){console.warn('pending_exam_notice_refresh',error.message);}
 if(epoch!==pendingExamNoticeEpoch||currentUser!==user||typeof currentAppTab!=='undefined'&&currentAppTab!==tab||typeof activeSecureAttempt!=='undefined'&&activeSecureAttempt||!pending.length)return;
 const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 host.insertAdjacentHTML('afterbegin',`<aside data-pending-exam-notice role="note" aria-label="تنبيه الاختبارات المتبقية" style="margin:0 0 22px;padding:24px;border:2px solid #ea580c;border-right:8px solid #c2410c;border-radius:18px;background:#fff1db;color:#7c2d12;box-shadow:0 5px 18px rgba(154,52,18,.15);line-height:1.9"><strong style="display:block;font-size:22px">تنبيه مهم: لديك اختبارات متبقية</strong><p style="margin:8px 0">يرجى إكمال الاختبارات التالية:</p><ul style="margin:8px 0 16px;padding-right:24px">${pending.map(e=>'<li><strong>'+escape(e.name)+'</strong></li>').join('')}</ul><div>آخر موعد للحل:</div><strong style="display:inline-block;margin:8px 0;padding:10px 18px;border-radius:12px;background:#9a3412;color:#fff;font-size:clamp(21px,4vw,28px)">31 ديسمبر 2026 — الساعة 12 ليلًا</strong><div style="font-size:14px">نهاية يوم الخميس، بتوقيت السعودية</div><button type="button" data-open-pending-exams class="btn btn-primary" style="margin-top:16px">الدخول إلى الاختبارات</button></aside>`);
 host.querySelector('[data-open-pending-exams]').onclick=()=>switchAppTab('exams',getAppTabButtonById('exams'));
}
// The home page lists pending exams in student-remaining.js.
for(const name of ['renderStudentExamsTab']){const previous=window[name];if(typeof previous==='function')window[name]=function(...args){const result=previous.apply(this,args);renderPersonalPendingExamNotice();return result;};}
