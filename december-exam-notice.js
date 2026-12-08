
function decemberExamScheduleNotice(){
 if(currentUser?.role!=='student')return;
 const rows=getStudentExamSchedules().filter(e=>e.termLabel==='اختبارات الفصل الدراسي — ديسمبر 2026');
 const host=document.getElementById('mainContent');if(!host||!rows.length)return;
 host.querySelector('[data-december-exam-notice]')?.remove();
 const table=rows.map(e=>'<tr><td>'+escapeHtml(e.subjectName)+'</td><td>'+escapeHtml(formatExamDate(e.date).day)+' '+escapeHtml(e.date)+'</td><td>6–10 مساءً</td></tr>').join('');
 host.insertAdjacentHTML('afterbegin','<section class="card" data-december-exam-notice style="border:2px solid #2453ef"><h2>تم رفع جدول الاختبارات</h2><p>مواعيد اختبارات مقرراتك بتوقيت السعودية · ساعتان للمحاولة · محاولتان كحد أقصى.</p><div style="overflow-x:auto"><table style="width:100%"><thead><tr><th>المقرر</th><th>اليوم والتاريخ</th><th>الإتاحة</th></tr></thead><tbody>'+table+'</tbody></table></div><p>تظهر إمكانية بدء كل اختبار في موعده بعد نشر أسئلته.</p><button class="btn btn-primary" onclick="openProfessionalUnitExam()">عرض الاختبارات</button></section>');
}
for(const name of ['renderStudentHomeTab','renderStudentExamsTab']){const previous=window[name];if(typeof previous==='function')window[name]=function(...args){const result=previous.apply(this,args);decemberExamScheduleNotice();return result;};}
setInterval(()=>{if(!document.hidden)decemberExamScheduleNotice();},30000);
