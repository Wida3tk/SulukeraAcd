/* The director's overview: cohorts by licence, coming graduates, next exams and payable hours. Reads only what is already loaded. */
(function(root){
  'use strict';
  const DAY=86400000,V=f=>{try{return f();}catch{return undefined;}};
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const js=v=>esc(JSON.stringify(String(v??'')));
  const iso=(d=new Date())=>d.toLocaleDateString('en-CA',{timeZone:'Asia/Riyadh'}),clean=v=>String(v||'').slice(0,10).replace(/\//g,'-');
  const add=(day,n)=>new Date(Date.parse(day+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
  const date=(day,o={day:'numeric',month:'long'})=>new Intl.DateTimeFormat('ar-SA-u-nu-latn-ca-gregory',{...o,timeZone:'UTC'}).format(new Date(day+'T00:00:00Z'));
  const hours=n=>new Intl.NumberFormat('en-US',{maximumFractionDigits:2}).format(Number(n)||0);
  const NAMES=['','الأول','الثاني','الثالث','الرابع','الخامس','السادس'],norm=v=>String(v||'').trim().toUpperCase();

  // ── trainees
  // One entry per term number, taken from the dated semesters of the cohort.
  function termsOf(batch,semesters,subjects,policy){
    const map=new Map();
    for(const term of Object.values(semesters||{})){
      const start=clean(term?.startDate),end=clean(term?.endDate);
      if(!start||!end||!(term.batches||[]).some(b=>norm(b)===norm(batch)))continue;
      const count={};(term.subjects||[]).forEach(key=>{const n=policy.subjectSemester(subjects?.[key]);if(n)count[n]=(count[n]||0)+1;});
      const no=Number(term.semesterNo)||Number(Object.entries(count).sort((a,b)=>b[1]-a[1])[0]?.[0])||0;
      if(no){const old=map.get(no);map.set(no,{no,start:old&&old.start<start?old.start:start,end:old&&old.end>end?old.end:end});}
    }
    return [...map.values()].sort((a,b)=>a.no-b.no);
  }
  // Where one licence stands inside its cohort: every trainee of that licence shares the cohort's terms.
  function stageOf(terms,limit,today){
    if(!limit)return {kind:'unknown',done:0,limit:0};
    const own=terms.filter(t=>t.no<=limit),done=own.filter(t=>t.end<today).length,now=own.filter(t=>t.start<=today&&t.end>=today).at(-1),next=own.filter(t=>t.start>today).sort((a,b)=>a.start.localeCompare(b.start))[0],last=own.find(t=>t.no===limit);
    if(last&&last.end<today&&!now)return {kind:'project',done:limit,limit,end:last.end};
    if(now)return {kind:now.no===limit?'last':'now',no:now.no,done,limit,end:now.end};
    if(next)return {kind:next.no===limit?'last':'next',no:next.no,done,limit,start:next.start,end:next.end};
    return {kind:'unknown',done,limit};
  }
  function cohortRows({students,semesters,subjects,packages,policy,active,professional,today}){
    const map=new Map();
    for(const student of students){
      const batch=String(student.batch||'').trim();if(!batch||!active(student))continue;
      if(!map.has(norm(batch)))map.set(norm(batch),{batch,total:0,direct:professional(student),QASP:0,QBA:0,other:0});
      const row=map.get(norm(batch)),plan=policy.resolvePlan(student,packages);row.total++;
      if(plan==='QASP-S')row.QASP++;else if(plan==='QBA')row.QBA++;else row.other++;
    }
    return [...map.values()].map(row=>{const terms=row.direct?[]:termsOf(row.batch,semesters,subjects,policy);return {...row,stages:{QASP:stageOf(terms,policy.semesterLimit('QASP-S'),today),QBA:stageOf(terms,policy.semesterLimit('QBA'),today)}};});
  }
  // Coming graduates: in (or about to enter) their last term, or past it and finishing the graduation project.
  const graduates=rows=>rows.filter(r=>!r.direct).flatMap(r=>[['QASP','مساعد محلل'],['QBA','محلل']].filter(([k])=>r[k]&&['last','project'].includes(r.stages[k].kind)).map(([k,label])=>({batch:r.batch,label,count:r[k],...r.stages[k]}))).sort((a,b)=>String(a.end).localeCompare(String(b.end)));

  // ── hours
  const sunday=day=>add(day,-new Date(day+'T00:00:00Z').getUTCDay());
  function weekHours(data,start){
    const end=add(start,7),out={};
    for(const month of Object.values(data||{}))for(const [id,record] of Object.entries(month||{}))for(const m of Object.values(record?.meetings||{})){
      if(!Number.isFinite(Date.parse(m?.startsAt)))continue;const day=iso(new Date(m.startsAt));
      if(day>=start&&day<end)out[id]=(out[id]||0)+Math.max(0,Number(m.durationMinutes)||0)/60;
    }
    return out;
  }
  const shiftMonth=(month,n)=>{const [y,m]=month.split('-').map(Number);return new Date(Date.UTC(y,m-1+n,1)).toISOString().slice(0,7);};
  let week='',month='';
  function hourRows(){
    const data=V(()=>lecturerProductivityData)||{},weekly=weekHours(data,week),before=new Map(lecturerHoursRows(shiftMonth(month,-1)).map(r=>[r.id,r.total]));
    return lecturerHoursRows(month).map(r=>({...r,week:weekly[r.id]||0,before:before.get(r.id)||0})).sort((a,b)=>b.total-a.total||b.week-a.week||a.name.localeCompare(b.name,'ar'));
  }
  function hoursMarkup(){
    if(typeof lecturerHoursRows!=='function')return '';
    const today=iso();week=week||sunday(today);month=month||today.slice(0,7);
    const rows=hourRows(),shown=rows.filter(r=>r.total||r.week||r.before),sum=k=>rows.reduce((n,r)=>n+(r[k]||0),0),cell=n=>n?hours(n):'<span class="ov-none">0</span>';
    const step=(kind,n,label,off)=>`<button type="button" aria-label="${label}" ${off?'disabled':''} onclick="SulukeraOverview.step('${kind}',${n})">${n<0?'السابق':'التالي'}</button>`;
    return `<header><h3>ساعات المشرفين</h3><button type="button" class="ah-link" onclick="SulukeraOverview.exportHours()">تنزيل كشف الشهر</button></header>
      <div class="ov-periods"><div><span>الأسبوع</span><strong>${date(week)} إلى ${date(add(week,6))}</strong>${step('week',-1,'الأسبوع السابق')}${step('week',1,'الأسبوع التالي',week>=sunday(today))}</div>
        <div><span>الشهر</span><strong>${date(month+'-01',{month:'long',year:'numeric'})}</strong>${step('month',-1,'الشهر السابق')}${step('month',1,'الشهر التالي',month>=today.slice(0,7))}</div></div>
      ${shown.length?`<div class="ov-scroll"><table class="ov-table"><thead><tr><th>المشرف</th><th>هذا الأسبوع</th><th>Zoom في الشهر</th><th>ساعات مضافة</th><th>مكتبية</th><th>إجمالي الشهر</th><th>الشهر السابق</th></tr></thead><tbody>${shown.map(r=>`<tr><th scope="row">${esc(r.name)}</th><td>${cell(r.week)}</td><td>${cell(r.automatic)}</td><td>${cell(r.manual+r.extra)}</td><td>${cell(r.office)}</td><td><strong>${cell(r.total)}</strong></td><td>${cell(r.before)}</td></tr>`).join('')}</tbody><tfoot><tr><th scope="row">المجموع</th><td>${hours(sum('week'))}</td><td>${hours(sum('automatic'))}</td><td>${hours(rows.reduce((n,r)=>n+r.manual+r.extra,0))}</td><td>${hours(sum('office'))}</td><td><strong>${hours(sum('total'))}</strong></td><td>${hours(sum('before'))}</td></tr></tfoot></table></div>`:'<p class="ah-empty">لا توجد ساعات مسجلة في هذه الفترة.</p>'}
      <p class="ov-note">عمود الأسبوع من اجتماعات Zoom فقط. الساعات المضافة والمكتبية تُدخل للشهر كاملًا من «ساعات المشرفين»${rows.length>shown.length?`، و${rows.length-shown.length} بلا ساعات في هذه الفترة`:''}.</p>`;
  }
  const paintHours=()=>document.querySelectorAll('[data-ov-hours]').forEach(host=>{host.innerHTML=hoursMarkup();});
  function step(kind,n){
    const today=iso();
    if(kind==='week'){const to=add(week,7*n);if(to<=sunday(today))week=to;}else{const to=shiftMonth(month,n);if(to<=today.slice(0,7))month=to;}
    paintHours();
  }
  // A leading =, +, - or @ in a name must stay text when the file is opened in Excel.
  const csv=v=>{const t=String(v??'');return `"${(/^[=+\-@]/.test(t)?"'"+t:t).replace(/"/g,'""')}"`;};
  function exportHours(){
    const rows=hourRows().filter(r=>r.total),lines=[['المشرف','ساعات Zoom','ساعات مضافة','ساعات مكتبية','إجمالي الشهر'],...rows.map(r=>[r.name,...[r.automatic,r.manual+r.extra,r.office,r.total].map(n=>Math.round(n*100)/100)])];
    if(!rows.length)return showToast('لا توجد ساعات في هذا الشهر');
    const url=URL.createObjectURL(new Blob(['\ufeff'+lines.map(l=>l.map(v=>typeof v==='number'?v:csv(v)).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=`ساعات-المشرفين-${month}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }

  // ── dashboard
  function data(){
    return cohortRows({students:V(()=>students)||[],semesters:V(()=>semestersData)||{},subjects:Object.fromEntries((V(()=>subjects)||[]).map(s=>[s._fbKey,s])),packages:V(()=>packagesData)||{},policy:SulukeraAcademicPolicy,active:s=>SulukeraStudentAccount.isActive(s),professional:s=>isProfessionalStudentRecord(s),today:iso()});
  }
  const stageText=s=>s.kind==='unknown'?'بلا تواريخ':s.kind==='project'?'مشروع التخرج':`الفصل ${NAMES[s.no]||s.no} من ${s.limit}${s.start?`، يبدأ ${date(s.start)}`:''}`;
  function licence(row,key){
    const s=row.stages[key];if(!row[key])return '<span class="ov-none">0</span>';
    return `<strong>${row[key]}</strong><small>${stageText(s)}</small>${s.limit&&s.kind!=='unknown'?`<span class="ov-bar" role="img" aria-label="أنهى ${s.done} من ${s.limit} فصول"><i style="width:${s.done/s.limit*100}%"></i></span>`:''}`;
  }
  function stats(rows=data()){
    const n=k=>rows.reduce((t,r)=>t+r[k],0);
    return [{label:'متدرب نشط',value:(V(()=>students)||[]).filter(s=>SulukeraStudentAccount.isActive(s)).length,page:'students'},{label:'رخصة مساعد محلل',value:n('QASP'),page:'cohorts'},{label:'رخصة محلل',value:n('QBA'),page:'cohorts'},{label:'خريج قادم',value:graduates(rows).reduce((t,g)=>t+g.count,0),page:'graduationprojects'}];
  }
  function markup(rows=data()){
    const academic=rows.filter(r=>!r.direct),direct=rows.filter(r=>r.direct),next=graduates(rows),today=iso();
    const soon=Object.values(V(()=>examSchedulesData)||{}).filter(e=>e.published!==false&&clean(e.date)>=today).sort((a,b)=>(clean(a.date)+a.startTime).localeCompare(clean(b.date)+b.startTime));
    const go=r=>`onclick="navTo('cohorts',null);SulukeraCohorts.open('detail',${js(r.batch)})"`;
    return `<section class="ah-panel"><header><h3>الدفعات والرخص</h3><button type="button" class="ah-link" onclick="navTo('cohorts',null)">كل الدفعات</button></header>
      ${academic.length?`<div class="ov-scroll"><table class="ov-table ov-cohorts"><thead><tr><th>الدفعة</th><th>المتدربون</th><th>مساعد محلل (QASP-S)</th><th>محلل (QBA)</th></tr></thead><tbody>${academic.map(r=>`<tr><th scope="row"><button type="button" class="ah-link" ${go(r)}>${esc(r.batch)}</button></th><td><strong>${r.total}</strong>${r.other?`<small>${r.other} بلا رخصة محددة</small>`:''}</td><td>${licence(r,'QASP')}</td><td>${licence(r,'QBA')}</td></tr>`).join('')}</tbody></table></div>`:'<p class="ah-empty">لا يوجد متدربون نشطون في الدفعات.</p>'}
      ${direct.length?`<p class="ov-note">البرامج المباشرة: ${direct.map(r=>`${esc(r.batch)} (${r.total})`).join('، ')}</p>`:''}</section>
    <div class="ov-two"><section class="ah-panel"><header><h3>الخريجون القادمون</h3><button type="button" class="ah-link" onclick="navTo('graduationprojects',null)">مشاريع التخرج</button></header>
      ${next.length?next.map(g=>`<div class="ov-line"><b>${g.count}</b><span><strong>${esc(g.batch)}، ${g.label}</strong><small>${g.kind==='project'?'أنهى المقررات وبقي مشروع التخرج':g.start?`يبدأ الفصل الأخير ${date(g.start)}`:`في الفصل الأخير، ينتهي ${date(g.end)}`}</small></span></div>`).join(''):'<p class="ah-empty">لا أحد في الفصل الأخير حاليًا.</p>'}</section>
    <section class="ah-panel"><header><h3>الاختبارات القادمة</h3><button type="button" class="ah-link" onclick="navTo('exams',null)">كل الاختبارات</button></header>
      ${soon.length?soon.slice(0,6).map(e=>`<div class="ov-line"><time>${date(clean(e.date))}</time><span><strong>${esc(e.subjectName||'اختبار')}</strong><small>${esc(e.batch||'')}${e.startTime?`، ${esc(String(e.startTime).slice(0,5))}`:''}</small></span></div>`).join('')+(soon.length>6?`<p class="ov-note">و${soon.length-6} بعدها</p>`:''):'<p class="ah-empty">لا يوجد اختبار مجدول.</p>'}</section></div>
    <section class="ah-panel" data-ov-hours>${hoursMarkup()}</section>`;
  }
  // The hours page opens with the same statement, above the monthly entry form.
  const original=root.renderLecturerProductivity;
  if(typeof original==='function')root.renderLecturerProductivity=function(...args){
    const result=original.apply(this,args),host=document.getElementById('lecturerProductivityContent');
    if(host&&V(()=>currentUser)?.role==='admin'&&!host.parentElement.querySelector(':scope>[data-ov-hours]'))host.insertAdjacentHTML('beforebegin','<section class="ah-panel ov-page" data-ov-hours></section>');
    paintHours();return result;
  };
  root.SulukeraOverview={termsOf,markup,stats,step,exportHours,_test:{termsOf,stageOf,cohortRows,graduates,weekHours,sunday,csv}};
})(typeof window==='undefined'?globalThis:window);
