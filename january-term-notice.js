/* Student home notice approved by the administration. */
function renderJanuary2027TermNotice(){
 const host=document.getElementById('mainContent');if(!host)return;
 host.querySelector('[data-january-term-notice]')?.remove();
 if(typeof currentUser==='undefined'||currentUser?.role!=='student'||typeof activeSecureAttempt!=='undefined'&&activeSecureAttempt)return;
 host.insertAdjacentHTML('afterbegin',`<aside data-january-term-notice role="note" aria-label="موعد بداية الفصل الدراسي القادم" style="margin:0 0 22px;padding:24px;border:2px solid #0e7490;border-right:8px solid #0e7490;border-radius:18px;background:#cffafe;color:#164e63;box-shadow:0 5px 18px rgba(14,116,144,.15);line-height:1.9;text-align:right"><strong style="display:block;font-size:21px">إجازة سعيدة لطلابنا الأعزاء 💙</strong><div style="margin-top:8px">شكرًا لاجتهادكم وعطائكم خلال الفصل 💙<br>حان وقت الراحة وتجديد الطاقة! نتمنى لكم إجازة سعيدة، وننتظركم في فصل جديد يبدأ يوم</div><strong style="display:inline-block;margin:12px 0;padding:10px 20px;border-radius:12px;background:#155e75;color:#fff;font-size:clamp(23px,5vw,32px)">الأحد، <time datetime="2027-01-03">3 يناير 2027م</time></strong><div>نواصل فيه التعلّم ونحتفي بالمزيد من الإنجازات معًا.</div><strong style="display:block;margin-top:12px">فريق سلوكيرا 🌷</strong></aside>`);
}
if(typeof renderStudentHomeTab==='function'){const beforeJanuaryNotice=renderStudentHomeTab;renderStudentHomeTab=function(...args){const result=beforeJanuaryNotice.apply(this,args);renderJanuary2027TermNotice();return result;};}
