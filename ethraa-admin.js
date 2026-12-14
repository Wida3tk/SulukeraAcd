/* Ethraa administration: overview, content by kind, members, success wall and agreement. */
const ethAdmin={data:null,view:'overview',editing:null,search:''};
const ETH_KIND_LABELS={exam:['ti-target-arrow','اختبار تجريبي','الاختبارات'],card:['ti-cards','بطاقة مراجعة','البطاقات'],session:['ti-player-play','جلسة مسجلة','الجلسات'],roadmap:['ti-map-2','محطة في طريق الرخصة','طريق الرخصة'],announcement:['ti-speakerphone','إعلان أو نصيحة','الإعلانات'],resource:['ti-books','مصدر','المصادر']};
const ethA=value=>escapeHtml(value);
const ethAI=name=>`<i class="ti ${name}" aria-hidden="true"></i>`;
const ethErrors={TITLE_REQUIRED:'العنوان مطلوب',INVALID_MINUTES:'مدة الاختبار بين 1 و300 دقيقة',INVALID_QUESTIONS:'أضف سؤالًا واحدًا على الأقل (حتى 200)',INVALID_QUESTION:'كل سؤال يحتاج نصًا وخيارين على الأقل وإجابة صحيحة',CARD_SIDES_REQUIRED:'وجه البطاقة وخلفها مطلوبان',HTTPS_LINK_REQUIRED:'الروابط يجب أن تبدأ بـ https://',INVALID_PUBLISH_AT:'موعد النشر غير صحيح'};
const ethADate=value=>value?new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit',timeZone:'Asia/Riyadh'}).format(new Date(value)):'';
const ethPost=(path,body)=>secureAdminExamRequest(path,{method:'POST',body:JSON.stringify(body)});

async function renderEthraaAdmin(){
  const host=document.getElementById('ethraaAdminContent');if(!host)return;
  if(!ethAdmin.data)host.innerHTML='<div class="card"><div class="alert alert-info">جاري تحميل إثراء…</div></div>';
  try{ethAdmin.data=await secureAdminExamRequest('/admin/ethraa');ethAdminRender();}
  catch(error){host.innerHTML=`<div class="card"><div class="alert alert-danger">تعذر تحميل إثراء: ${ethA(error.message)}</div><button class="btn btn-primary btn-sm" onclick="renderEthraaAdmin()">إعادة المحاولة</button></div>`;}
}
function ethAdminRender(){
  const host=document.getElementById('ethraaAdminContent'),d=ethAdmin.data;if(!host||!d)return;
  const count=k=>d.items.filter(i=>i.kind===k).length,pending=d.wins.filter(w=>w.status==='pending').length;
  const nav=[['overview','ti-layout-dashboard','نظرة عامة',''],...Object.entries(ETH_KIND_LABELS).map(([k,[icon,,plural]])=>[k,icon,plural,count(k)]),['members','ti-users','الأعضاء',d.overview.members],['wins','ti-trophy','جدار الناجحين',pending?`${pending} بانتظار`:''],['agreement','ti-file-certificate','الاتفاقية','']];
  const view=ethAdmin.view,body=view==='overview'?ethAdminOverview():view==='members'?ethAdminMembers():view==='wins'?ethAdminWins():view==='agreement'?ethAdminAgreement():ethAdminContent(view);
  host.innerHTML=`<div class="eth-admin" dir="rtl"><nav class="eth-admin-side" aria-label="أقسام إثراء">${nav.map(([id,icon,label,n])=>`<button aria-current="${view===id?'page':'false'}" class="${id==='wins'&&pending?'alert':''}" onclick="ethAdmin.view='${id}';ethAdminRender()">${ethAI(icon)}<span>${label}</span>${n!==''&&n!==0?`<small>${n}</small>`:''}</button>`).join('')}</nav>
    <div class="eth-admin-main">${body}</div></div>${ethAdmin.editing?ethAdminEditor():''}`;
}
const ethAdminStatus=i=>!i.published?'<span class="eth-st draft">مسودة</span>':i.publish_at&&Date.parse(i.publish_at)>Date.now()?`<span class="eth-st sched">${ethAI('ti-clock')} يُنشر ${ethADate(i.publish_at)}</span>`:'<span class="eth-st on">منشور</span>';
const ethAdminUsage=i=>i.kind==='exam'?(i.stats.attempts?`${i.stats.attempts} محاولة · متوسط ${i.stats.avg}%`:'—'):['session','roadmap','announcement','resource'].includes(i.kind)?(i.stats.views?`${i.stats.views} ${i.kind==='session'?'مشاهدة':i.kind==='roadmap'?'أنجزها':'قراءة'}`:'—'):'—';

function ethAdminOverview(){
  const d=ethAdmin.data,o=d.overview,recent=[...d.items].sort((a,b)=>String(b.updated_at).localeCompare(String(a.updated_at))).slice(0,6);
  const kpi=(label,value,note,icon)=>`<div class="eth-kpi"><span>${ethAI(icon)}${label}</span><b>${value}</b><small>${note}</small></div>`;
  return `<div class="eth-admin-head"><div><h2>إثراء للخريجين</h2><p class="muted">تفتح العضوية تلقائيًا لكل طالب رُصدت درجة مشروع تخرجه، ويمكنك إضافة الخريجين السابقين من «الأعضاء».</p></div><div class="eth-admin-add"><button class="btn btn-primary btn-sm" onclick="ethAdminEdit(null,'exam')">${ethAI('ti-plus')} اختبار</button><button class="btn btn-sm" onclick="ethAdminEdit(null,'announcement')">${ethAI('ti-plus')} إعلان</button></div></div>
  <div class="eth-kpis">${kpi('الأعضاء',o.members,`${o.newFromProjects} تلقائيًا من مشاريع التخرج`,'ti-users')}${kpi('نشطون هذا الأسبوع',o.active7,o.members?`${Math.round(o.active7/o.members*100)}% من الأعضاء`:'—','ti-activity')}${kpi('أكملوا جرعة اليوم',o.doseToday,'اليوم بتوقيت الرياض','ti-sun')}${kpi('حصلوا على الرخصة',o.licensed,'منشورون على الجدار','ti-trophy')}</div>
  <div class="eth-admin-two">
    <section class="card"><div class="eth-admin-cardhead"><h3>آخر المحتوى</h3><span class="muted small">اضغط على أي عنصر لتعديله</span></div>${ethAdminTable(recent,true)}</section>
    <section class="card"><div class="eth-admin-cardhead"><h3>الأسئلة الأصعب على الأعضاء</h3></div><p class="muted small">من محاولات وضع الاختبار، مفيدة لاختيار موضوع الجلسة القادمة.</p>
      ${d.hardest.length?`<ol class="eth-hard">${d.hardest.map(h=>`<li><span><b>${ethA(h.q.length>90?h.q.slice(0,90)+'…':h.q)}</b><small>${ethA(h.exam)} · ${ethA(h.domain)} · ${h.seen} محاولة</small></span><em class="${h.rate<50?'low':''}">${h.rate}%</em></li>`).join('')}</ol>`:'<p class="muted">ستظهر هنا بعد أول محاولات للأعضاء.</p>'}</section>
  </div>`;
}
function ethAdminTable(items,compact){
  if(!items.length)return '<p class="muted">لا يوجد محتوى بعد.</p>';
  if(compact)return `<table class="eth-admin-table"><thead><tr><th>العنوان</th><th>النوع</th><th>التفاعل</th><th>الحالة</th></tr></thead><tbody>${items.map(i=>`<tr class="eth-admin-click" tabindex="0" onclick="ethAdminEdit('${ethA(i.id)}')" onkeydown="if(event.key==='Enter')ethAdminEdit('${ethA(i.id)}')"><td><strong>${ethA(i.title)}</strong></td><td class="eth-nowrap">${ethAI(ETH_KIND_LABELS[i.kind][0])} ${ETH_KIND_LABELS[i.kind][1]}</td><td class="eth-nowrap">${ethAdminUsage(i)}</td><td>${ethAdminStatus(i)}</td></tr>`).join('')}</tbody></table>`;
  return `<table class="eth-admin-table"><thead><tr><th>العنوان</th><th>التفاصيل</th><th>التفاعل</th><th>الحالة</th><th></th></tr></thead><tbody>${items.map(i=>`<tr><td><strong>${ethA(i.title)}</strong>${i.pinned?' '+ethAI('ti-pin'):''}</td><td class="muted">${ethAdminSummary(i)}</td><td class="eth-nowrap">${ethAdminUsage(i)}</td><td>${ethAdminStatus(i)}</td><td class="eth-admin-row-actions"><button class="btn btn-sm" onclick="ethAdminEdit('${ethA(i.id)}')">تعديل</button><button class="btn btn-sm" onclick="ethAdminToggle('${ethA(i.id)}')">${i.published?'إخفاء':'نشر'}</button><button class="btn btn-danger btn-sm" aria-label="حذف" onclick="ethAdminDelete('${ethA(i.id)}')">${ethAI('ti-trash')}</button></td></tr>`).join('')}</tbody></table>`;
}
function ethAdminContent(kind){
  const d=ethAdmin.data,[icon,label,plural]=ETH_KIND_LABELS[kind],items=d.items.filter(i=>i.kind===kind);
  const hint={exam:'الأسئلة والإجابات لا تصل للطالب قبل التسليم. يمكنك لصق الأسئلة دفعة واحدة من Word أو Google Forms.',card:'تظهر في جرعة اليوم حسب التكرار المتباعد. يمكنك إضافة عدة بطاقات دفعة واحدة.',session:'روابط YouTube وGoogle Drive وVimeo تُعرض داخل المنصة.',roadmap:'المحطات بالترتيب تظهر خريطةً على الصفحة الرئيسية للعضو.',announcement:'النصائح تدخل في جرعة اليوم. اختر «نصيحة» كتصنيف.',resource:'روابط https فقط.'}[kind];
  return `<div class="eth-admin-head"><div><h2>${ethAI(icon)} ${plural}</h2><p class="muted">${hint}</p></div><button class="btn btn-primary btn-sm" onclick="ethAdminEdit(null,'${kind}')">${ethAI('ti-plus')} ${label}</button></div>
  <section class="card">${items.length?ethAdminTable(items,false):`<div class="eth-admin-empty">${ethAI(icon)}<b>لا يوجد ${plural} بعد</b><button class="btn btn-primary btn-sm" onclick="ethAdminEdit(null,'${kind}')">إضافة أول ${label}</button></div>`}</section>`;
}
function ethAdminSummary(i){
  const x=i.data||{};
  if(i.kind==='exam')return `${(x.questions||[]).length} سؤالًا · ${x.minutes} دقيقة`;
  if(i.kind==='card')return ethA(String(x.back||'').slice(0,70));
  if(i.kind==='session')return `${ethA(x.group||'')}${x.minutes?' · '+x.minutes+' د':''}`;
  if(i.kind==='resource')return ethA(x.url);
  if(i.kind==='announcement')return ({tip:'نصيحة',event:'فعالية',policy:'سياسة'}[x.category]||'إعلان')+' · '+ethA(String(i.body||'').slice(0,50));
  return ethA(String(i.body||'').slice(0,70));
}

function ethAdminMembers(){
  const d=ethAdmin.data,q=ethAdmin.search.trim(),rows=d.roster.filter(r=>!q||(r.name+' '+r.id+' '+r.batch).includes(q));
  const status=r=>r.override==='revoked'?'<span class="eth-st off">موقوف</span>':r.override==='granted'?'<span class="eth-st on">مضاف يدويًا</span>':'<span class="eth-st on">تلقائي · مشروع التخرج</span>';
  return `<div class="eth-admin-head"><div><h2>${ethAI('ti-users')} الأعضاء</h2><p class="muted">${d.overview.members} عضو · الإيقاف يحفظ تقدم العضو ويمكن التراجع عنه.</p></div></div>
  <section class="card"><div class="eth-admin-toolbar"><input class="eth-admin-search" placeholder="ابحث بالاسم أو الرقم أو الدفعة" aria-label="بحث في الأعضاء" value="${ethA(ethAdmin.search)}" oninput="ethAdmin.search=this.value;clearTimeout(ethAdminMembers.t);ethAdminMembers.t=setTimeout(()=>{ethAdminRender();const el=document.querySelector('.eth-admin-search');el?.focus();el?.setSelectionRange(el.value.length,el.value.length);},250)">
    <div class="eth-admin-grant"><input list="ethDirectory" id="ethGrantInput" aria-label="إضافة خريج سابق" placeholder="إضافة خريج سابق: اكتب الاسم أو الرقم"><datalist id="ethDirectory">${d.directory.filter(s=>!d.roster.some(r=>r.studentKey===s.studentKey&&r.member)).map(s=>`<option value="${ethA(s.name)} · ${ethA(s.id)}" data-key="${ethA(s.studentKey)}"></option>`).join('')}</datalist><button class="btn btn-primary btn-sm" onclick="ethAdminGrantFromInput()">إضافة لإثراء</button></div></div>
    ${rows.length?`<table class="eth-admin-table"><thead><tr><th>العضو</th><th>الدفعة</th><th>الحالة</th><th>الاتفاقية</th><th>الاختبارات</th><th>بطاقات متقنة</th><th>أيام النشاط</th><th>آخر نشاط</th><th></th></tr></thead><tbody>${rows.map(r=>`<tr class="${r.member?'':'muted'}"><td><strong>${ethA(r.name)}</strong><br><small>${ethA(r.id)}</small></td><td>${ethA(r.batch)}</td><td>${status(r)}</td><td>${r.acceptedAt?ethAI('ti-check'):'—'}</td><td>${r.exams?`${r.exams} · ${r.avgPercent}%`:'—'}</td><td>${r.cardsMastered||'—'}</td><td>${r.activeDays||'—'}</td><td>${ethA(r.lastDay||'—')}</td><td class="eth-admin-row-actions">${r.member?`<button class="btn btn-danger btn-sm" onclick="ethAdminAccess('${ethA(r.studentKey)}','revoked')">إيقاف</button>`:`<button class="btn btn-success btn-sm" onclick="ethAdminAccess('${ethA(r.studentKey)}','granted')">تفعيل</button>`}${r.override?`<button class="btn btn-sm" title="العودة للقاعدة التلقائية" onclick="ethAdminAccess('${ethA(r.studentKey)}','auto')">تلقائي</button>`:''}</td></tr>`).join('')}</tbody></table>`:'<div class="eth-admin-empty">'+ethAI('ti-users')+'<b>لا يوجد أعضاء بعد</b><span class="muted">سيظهر هنا كل طالب تُرصد درجة مشروع تخرجه، ويمكنك إضافة الخريجين السابقين من الحقل أعلاه.</span></div>'}
  </section>`;
}
function ethAdminGrantFromInput(){
  const value=document.getElementById('ethGrantInput')?.value||'',option=[...document.querySelectorAll('#ethDirectory option')].find(o=>o.value===value);
  if(!option)return showToast('اختر الطالب من القائمة المقترحة');
  ethAdminAccess(option.dataset.key,'granted');
}
async function ethAdminAccess(studentKey,mode){
  if(mode==='revoked'&&!confirm('إيقاف عضوية هذا الطالب في إثراء؟ يبقى تقدمه محفوظًا ويمكن إعادة تفعيله.'))return;
  try{await ethPost('/admin/ethraa/access',{studentKey,mode});showToast(mode==='granted'?'تمت الإضافة لإثراء':mode==='revoked'?'تم إيقاف العضوية':'عاد للقاعدة التلقائية');await renderEthraaAdmin();}
  catch(error){showToast(error.message);}
}

function ethAdminWins(){
  const wins=ethAdmin.data.wins,order={pending:0,approved:1,rejected:2},list=[...wins].sort((a,b)=>order[a.status]-order[b.status]);
  const label={pending:['sched','بانتظار المراجعة'],approved:['on','منشور'],rejected:['off','مرفوض']};
  return `<div class="eth-admin-head"><div><h2>${ethAI('ti-trophy')} جدار الناجحين</h2><p class="muted">يرسل الخريج نجاحه ونصيحته من حسابه، ولا يظهر للأعضاء إلا بعد موافقتك. يظهر الاسم الأول والحرف الأول من اسم العائلة فقط.</p></div></div>
  <section class="card">${list.length?`<div class="eth-admin-wins">${list.map(w=>`<article class="eth-admin-win ${w.status}"><div><b>${ethA(w.fullName)}</b> <small class="muted">يظهر باسم: ${ethA(w.display_name)}</small><div class="muted small">${ethA(w.license)} · ${w.year} · أُرسل ${ethADate(w.created_at)}</div>${w.tip?`<p>«${ethA(w.tip)}»</p>`:''}</div><div class="eth-admin-row-actions"><span class="eth-st ${label[w.status][0]}">${label[w.status][1]}</span>${w.status!=='approved'?`<button class="btn btn-success btn-sm" onclick="ethAdminWin('${ethA(w.student_key)}','approved')">نشر</button>`:''}${w.status!=='rejected'?`<button class="btn btn-sm" onclick="ethAdminWin('${ethA(w.student_key)}','rejected')">${w.status==='approved'?'إخفاء':'رفض'}</button>`:''}</div></article>`).join('')}</div>`:`<div class="eth-admin-empty">${ethAI('ti-trophy')}<b>لا توجد مشاركات بعد</b><span class="muted">تظهر هنا عندما يرسل خريج نجاحه في الرخصة.</span></div>`}</section>`;
}
async function ethAdminWin(studentKey,status){
  try{await ethPost('/admin/ethraa/win',{studentKey,status});showToast(status==='approved'?'نُشر على الجدار':'تم التحديث');await renderEthraaAdmin();}
  catch(error){showToast(error.message);}
}

function ethAdminAgreement(){
  const a=ethAdmin.data.agreement;
  return `<div class="eth-admin-head"><div><h2>${ethAI('ti-file-certificate')} اتفاقية العضوية · الإصدار ${a.version}</h2><p class="muted">يوافق كل عضو على الاتفاقية قبل فتح المحتوى. أي تعديل على النص يُنشئ إصدارًا جديدًا ويطلب الموافقة من الجميع مرة أخرى.</p></div></div>
    <section class="card"><textarea id="ethAgreementText" rows="14" class="eth-admin-textarea" aria-label="نص الاتفاقية">${ethA(a.text)}</textarea><div class="eth-admin-actions"><button class="btn btn-primary" onclick="ethAdminSaveAgreement(this)">حفظ الاتفاقية</button></div></section>`;
}
async function ethAdminSaveAgreement(button){
  const text=document.getElementById('ethAgreementText').value;if(text.trim()!==ethAdmin.data.agreement.text&&!confirm('سيُطلب من جميع الأعضاء الموافقة على النص الجديد. متابعة؟'))return;
  button.disabled=true;try{ethAdmin.data.agreement=await ethPost('/admin/ethraa/agreement',{text});showToast('تم حفظ الاتفاقية');ethAdminRender();}catch(error){showToast(error.message);button.disabled=false;}
}

/* ---------- Editor ---------- */
function ethAdminEdit(id,kind){
  const existing=id&&ethAdmin.data.items.find(i=>i.id===id);
  ethAdmin.editing=existing?JSON.parse(JSON.stringify(existing)):{kind,title:'',body:'',published:false,pinned:false,sort_order:0,publish_at:null,data:kind==='exam'?{minutes:30,questions:[]}:kind==='announcement'?{category:'announcement'}:{}};
  ethAdminRender();setTimeout(()=>document.getElementById('ethTitle')?.focus(),30);
}
function ethAdminEditor(){
  const e=ethAdmin.editing,x=e.data||{},[icon,label]=ETH_KIND_LABELS[e.kind];
  const localTime=v=>{if(!v)return '';const t=new Date(Date.parse(v)+3*36e5);return t.toISOString().slice(0,16);};
  const field=(id,lbl,value,attrs='')=>`<div class="form-group"><label for="${id}">${lbl}</label><input id="${id}" value="${ethA(value??'')}" ${attrs}></div>`;
  let specific='';
  if(e.kind==='announcement')specific=`<div class="form-group"><label for="ethCategory">التصنيف</label><select id="ethCategory">${[['announcement','إعلان'],['tip','نصيحة (تدخل في جرعة اليوم)'],['event','فعالية'],['policy','سياسة']].map(([v,l])=>`<option value="${v}" ${x.category===v?'selected':''}>${l}</option>`).join('')}</select></div>`;
  if(e.kind==='card')specific=`${field('ethFront','وجه البطاقة (المصطلح)',x.front,'maxlength="300"')}<div class="form-group"><label for="ethBack">خلف البطاقة (التعريف أو المثال)</label><textarea id="ethBack" rows="5" maxlength="2000">${ethA(x.back||'')}</textarea></div><div class="form-group"><label for="ethExample">مثال (اختياري)</label><textarea id="ethExample" rows="2" maxlength="600">${ethA(x.example||'')}</textarea></div>${field('ethDomain','المجال (اختياري)',x.domain,'maxlength="60"')}
    ${e.id?'':`<details class="eth-admin-bulk"><summary>إضافة عدة بطاقات دفعة واحدة</summary><p class="muted">سطر لكل بطاقة: المصطلح | التعريف | المجال (اختياري)</p><textarea id="ethBulkCards" rows="6" placeholder="الدقة | مدى تطابق القياس مع القيمة الحقيقية | القياس"></textarea><button class="btn btn-sm btn-primary" onclick="ethAdminBulkCards(this)">إضافة البطاقات</button></details>`}`;
  if(e.kind==='session')specific=`${field('ethGroup','المجموعة (مثل: المجموعة الدراسية مع د. رحاب)',x.group,'maxlength="80"')}${field('ethVideo','رابط الفيديو (YouTube أو Google Drive أو Vimeo أو أي رابط https)',x.videoUrl,'type="url" dir="ltr"')}${field('ethSlides','رابط العرض (اختياري)',x.slidesUrl,'type="url" dir="ltr"')}${field('ethMinutes','المدة بالدقائق (اختياري)',x.minutes||'','type="number" min="0"')}`;
  if(e.kind==='resource')specific=`${field('ethUrl','رابط المصدر',x.url,'type="url" dir="ltr"')}${field('ethType','النوع (مثل PDF)',x.type,'maxlength="30"')}`;
  if(e.kind==='exam')specific=`${field('ethExamMinutes','مدة الاختبار بالدقائق',x.minutes,'type="number" min="1" max="300"')}
    <div class="eth-admin-questions"><div class="eth-admin-qhead"><strong>الأسئلة (${(x.questions||[]).length})</strong><button class="btn btn-sm" onclick="ethAdminAddQuestion()">${ethAI('ti-plus')} سؤال</button></div>
      <details class="eth-admin-bulk" ${(x.questions||[]).length?'':'open'}><summary>لصق أسئلة دفعة واحدة (من Word أو Google Forms)</summary><p class="muted">افصل بين الأسئلة بسطر فارغ، وضع * قبل الخيار الصحيح:</p><pre dir="rtl">ما المقصود بالتعزيز؟
أ) تقليل السلوك
*ب) زيادة احتمال تكرار السلوك
التفسير: التعزيز يزيد احتمال السلوك مستقبلًا
المجال: المبادئ</pre><textarea id="ethPaste" rows="8"></textarea><button class="btn btn-sm btn-primary" onclick="ethAdminPaste()">تحويل وإضافة</button><span id="ethPasteResult" class="muted"></span></details>
      ${(x.questions||[]).map((q,i)=>`<div class="eth-admin-q"><div class="eth-admin-qhead"><b>${i+1}</b><input value="${ethA(q.domain||'')}" placeholder="المجال" oninput="ethAdmin.editing.data.questions[${i}].domain=this.value" class="eth-admin-domain"><button class="btn btn-sm" ${i===0?'disabled':''} onclick="ethAdminMoveQ(${i},-1)">↑</button><button class="btn btn-sm" ${i===x.questions.length-1?'disabled':''} onclick="ethAdminMoveQ(${i},1)">↓</button><button class="btn btn-danger btn-sm" onclick="ethAdminSyncForm();ethAdmin.editing.data.questions.splice(${i},1);ethAdminRender()">حذف</button></div>
        <textarea rows="2" placeholder="نص السؤال" oninput="ethAdmin.editing.data.questions[${i}].q=this.value">${ethA(q.q)}</textarea>
        ${q.options.map((o,k)=>`<label class="eth-admin-opt"><input type="radio" name="ethAns${i}" ${q.answer===k?'checked':''} onchange="ethAdmin.editing.data.questions[${i}].answer=${k}" aria-label="الإجابة الصحيحة"><input value="${ethA(o)}" oninput="ethAdmin.editing.data.questions[${i}].options[${k}]=this.value"><button class="btn btn-sm" ${q.options.length<=2?'disabled':''} onclick="ethAdminSyncForm();const qq=ethAdmin.editing.data.questions[${i}];qq.options.splice(${k},1);if(qq.answer>=qq.options.length)qq.answer=0;ethAdminRender()" aria-label="حذف الخيار">✕</button></label>`).join('')}
        ${q.options.length<6?`<button class="btn btn-sm" onclick="ethAdminSyncForm();ethAdmin.editing.data.questions[${i}].options.push('');ethAdminRender()">+ خيار</button>`:''}
        <textarea rows="2" placeholder="التفسير (يظهر بعد التسليم)" oninput="ethAdmin.editing.data.questions[${i}].explain=this.value">${ethA(q.explain||'')}</textarea></div>`).join('')}
    </div>`;
  return `<div class="eth-admin-modal" role="dialog" aria-modal="true" aria-label="${label}"><div class="eth-admin-modal-box">
    <header><h3>${ethAI(icon)} ${e.id?'تعديل':'إضافة'} ${label}</h3><button class="btn btn-sm" aria-label="إغلاق" onclick="ethAdmin.editing=null;ethAdminRender()">${ethAI('ti-x')}</button></header>
    ${field('ethTitle','العنوان',e.title,'maxlength="160"')}
    <div class="form-group"><label for="ethBody">${e.kind==='announcement'?'نص الإعلان':e.kind==='roadmap'?'شرح الخطوة':'وصف (اختياري)'}</label><textarea id="ethBody" rows="${e.kind==='announcement'?7:3}" maxlength="8000">${ethA(e.body||'')}</textarea></div>
    ${specific}
    <div class="eth-admin-flags"><label><input type="checkbox" id="ethPublished" ${e.published?'checked':''}> منشور للأعضاء</label><label><input type="checkbox" id="ethPinned" ${e.pinned?'checked':''}> تثبيت في الأعلى</label><label>الترتيب <input type="number" id="ethOrder" value="${Number(e.sort_order)||0}" style="width:80px"></label><label>موعد النشر (اختياري، بتوقيت الرياض) <input type="datetime-local" id="ethPublishAt" value="${localTime(e.publish_at)}"></label></div>
    <div class="eth-admin-actions"><button class="btn btn-primary" onclick="ethAdminSave(this)">حفظ</button><button class="btn" onclick="ethAdmin.editing=null;ethAdminRender()">إلغاء</button></div>
  </div></div>`;
}
const ethVal=id=>document.getElementById(id)?.value??'';
// Copy the form's plain fields into state before any re-render, so typing is never lost.
function ethAdminSyncForm(){
  const e=ethAdmin.editing;if(!e)return;
  e.title=ethVal('ethTitle');e.body=ethVal('ethBody');e.published=!!document.getElementById('ethPublished')?.checked;e.pinned=!!document.getElementById('ethPinned')?.checked;e.sort_order=Number(ethVal('ethOrder'))||0;
  const when=ethVal('ethPublishAt');e.publish_at=when?new Date(when+':00+03:00').toISOString():null;
  const x=e.data;
  if(e.kind==='announcement')x.category=ethVal('ethCategory');
  if(e.kind==='card')Object.assign(x,{front:ethVal('ethFront'),back:ethVal('ethBack'),example:ethVal('ethExample'),domain:ethVal('ethDomain')});
  if(e.kind==='session')Object.assign(x,{group:ethVal('ethGroup'),videoUrl:ethVal('ethVideo').trim(),slidesUrl:ethVal('ethSlides').trim(),minutes:Number(ethVal('ethMinutes'))||0});
  if(e.kind==='resource')Object.assign(x,{url:ethVal('ethUrl').trim(),type:ethVal('ethType')});
  if(e.kind==='exam')x.minutes=Number(ethVal('ethExamMinutes'))||0;
}
function ethAdminAddQuestion(){ethAdminSyncForm();ethAdmin.editing.data.questions.push({q:'',options:['',''],answer:0,explain:'',domain:''});ethAdminRender();}
function ethAdminMoveQ(i,dir){ethAdminSyncForm();const list=ethAdmin.editing.data.questions;[list[i],list[i+dir]]=[list[i+dir],list[i]];ethAdminRender();}
function ethAdminPaste(){
  ethAdminSyncForm();const {questions,errors}=SulukeraEthraa.parseQuestions(ethVal('ethPaste'));
  ethAdmin.editing.data.questions.push(...questions);ethAdminRender();
  showToast(`أُضيف ${questions.length} سؤالًا${errors.length?` · تعذر قراءة الكتل: ${errors.join('، ')} (تأكد من * قبل الإجابة الصحيحة)`:''}`,errors.length?6000:2800);
}
async function ethAdminSave(button){
  ethAdminSyncForm();const e=ethAdmin.editing;button.disabled=true;
  try{
    await secureAdminExamRequest('/admin/ethraa/item',{method:'POST',body:JSON.stringify({id:e.id,kind:e.kind,title:e.title,body:e.body,published:e.published,pinned:e.pinned,sortOrder:e.sort_order,publishAt:e.publish_at,data:e.data})});
    ethAdmin.editing=null;showToast(e.published&&e.publish_at&&Date.parse(e.publish_at)>Date.now()?'تم الحفظ، وسيُنشر في موعده':'تم الحفظ');await renderEthraaAdmin();
  }catch(error){showToast(ethErrors[error.message]||error.message,4500);button.disabled=false;}
}
async function ethAdminBulkCards(button){
  ethAdminSyncForm();const lines=ethVal('ethBulkCards').split('\n').map(l=>l.split('|').map(s=>s.trim())).filter(p=>p[0]&&p[1]);
  if(!lines.length)return showToast('اكتب بطاقة واحدة على الأقل: المصطلح | التعريف');
  button.disabled=true;const published=!!document.getElementById('ethPublished')?.checked;let saved=0;
  for(const [front,back,domain] of lines){try{await secureAdminExamRequest('/admin/ethraa/item',{method:'POST',body:JSON.stringify({kind:'card',title:front,published,data:{front,back,domain:domain||''}})});saved++;}catch{}}
  ethAdmin.editing=null;showToast(`أُضيفت ${saved} من ${lines.length} بطاقة`);ethAdmin.view='card';await renderEthraaAdmin();
}
async function ethAdminToggle(id){
  const i=ethAdmin.data.items.find(x=>x.id===id);if(!i)return;
  try{await secureAdminExamRequest('/admin/ethraa/item',{method:'POST',body:JSON.stringify({id,kind:i.kind,title:i.title,body:i.body,published:!i.published,pinned:i.pinned,sortOrder:i.sort_order,publishAt:i.publish_at,data:i.data})});await renderEthraaAdmin();}
  catch(error){showToast(ethErrors[error.message]||error.message);}
}
async function ethAdminDelete(id){
  const i=ethAdmin.data.items.find(x=>x.id===id);if(!i||!confirm(`حذف "${i.title}" نهائيًا؟ سيُحذف معه تقدم الأعضاء في هذا العنصر.`))return;
  try{await secureAdminExamRequest('/admin/ethraa/item/delete',{method:'POST',body:JSON.stringify({id})});showToast('تم الحذف');await renderEthraaAdmin();}
  catch(error){showToast(error.message);}
}
