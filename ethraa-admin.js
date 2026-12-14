/* Ethraa administration: overview, content by kind, members, success wall and agreement. */
const ethAdmin={data:null,view:'overview',kind:'exam',editing:null,original:'',search:''};
const ETH_KIND_LABELS={exam:['اختبار تجريبي','الاختبارات'],card:['بطاقة مراجعة','البطاقات'],session:['جلسة مسجلة','الجلسات'],roadmap:['محطة في طريق الرخصة','طريق الرخصة'],announcement:['إعلان أو نصيحة','الإعلانات والنصائح'],resource:['مصدر','المصادر']};
const ethA=value=>escapeHtml(value);
const ethErrors={TITLE_REQUIRED:'العنوان مطلوب',INVALID_MINUTES:'مدة الاختبار بين 1 و300 دقيقة',INVALID_QUESTIONS:'أضف سؤالًا واحدًا على الأقل (حتى 200)',INVALID_QUESTION:'كل سؤال يحتاج نصًا وخيارين على الأقل وإجابة صحيحة',CARD_SIDES_REQUIRED:'وجه البطاقة وخلفها مطلوبان',HTTPS_LINK_REQUIRED:'الروابط يجب أن تبدأ بـ https://',INVALID_PUBLISH_AT:'موعد النشر غير صحيح'};
const ethADate=value=>value?new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit',timeZone:'Asia/Riyadh'}).format(new Date(value)):'';
const ethADay=value=>value?new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn',{day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(value+'T00:00:00Z')):'';
const ethPost=(path,body)=>secureAdminExamRequest(path,{method:'POST',body:JSON.stringify(body)});

async function renderEthraaAdmin(){
  const host=document.getElementById('ethraaAdminContent');if(!host)return;
  if(document.getElementById('ethTitle'))ethAdminSyncForm();
  if(!ethAdmin.data)host.innerHTML='<div class="card"><div class="alert alert-info">جاري تحميل إثراء…</div></div>';
  try{ethAdmin.data=await secureAdminExamRequest('/admin/ethraa');ethAdminRender();}
  catch(error){host.innerHTML=`<div class="card"><div class="alert alert-danger">تعذر تحميل إثراء: ${ethA(error.message)}</div><button class="btn btn-primary btn-sm" onclick="renderEthraaAdmin()">إعادة المحاولة</button></div>`;}
}
function ethAdminRender(){
  const host=document.getElementById('ethraaAdminContent'),d=ethAdmin.data;if(!host||!d)return;
  if(ethAdmin.editing){host.innerHTML=`<div class="eth-admin">${ethAdminEditor()}</div>`;return;}
  const pending=d.wins.filter(w=>w.status==='pending').length,view=ethAdmin.view;
  const nav=[['overview','نظرة عامة'],['content','المحتوى',d.items.length],['members','الأعضاء',d.overview.members],['wins','جدار الناجحين',pending],['agreement','الاتفاقية']];
  const body={overview:ethAdminOverview,content:ethAdminContent,members:ethAdminMembers,wins:ethAdminWins,agreement:ethAdminAgreement}[view]();
  host.innerHTML=`<div class="eth-admin"><nav class="lt-tabs" aria-label="أقسام إثراء">${nav.map(([id,label,n])=>`<button type="button" ${view===id?'aria-current="true"':''} onclick="ethAdmin.view='${id}';ethAdminRender()">${label}${n?`<b>${n}</b>`:''}</button>`).join('')}</nav>${body}</div>`;
}
const ethAdminStatus=i=>!i.published?'<span class="eth-st draft">مسودة</span>':i.publish_at&&Date.parse(i.publish_at)>Date.now()?`<span class="eth-st sched">يُنشر ${ethADate(i.publish_at)}</span>`:'<span class="eth-st on">منشور</span>';
const ethCount=(n,one,two,few,many)=>n===1?one:n===2?two:`${n} ${n%100>=3&&n%100<=10?few:many}`;
function ethAdminUsage(i){
  if(i.kind==='card')return '';
  if(i.kind==='exam')return i.stats.attempts?`${ethCount(i.stats.attempts,'محاولة واحدة','محاولتان','محاولات','محاولة')}، المتوسط ${i.stats.avg}%`:'بلا محاولات بعد';
  return i.stats.views?`${{session:'المشاهدات',roadmap:'أنجزها'}[i.kind]||'القراءات'}: ${i.stats.views}`:'';
}
const ethClip=(v,n)=>{const t=String(v||'').replace(/\s+/g,' ').trim();return ethA(t.length>n?t.slice(0,n).trim()+'…':t);};
const ethRowItem=(i,actions)=>`<div class="eth-line"><button type="button" class="eth-line-main" onclick="ethAdminEdit('${ethA(i.id)}')"><strong>${ethA(i.title)}</strong><small>${[actions||i.kind==='announcement'?'':ETH_KIND_LABELS[i.kind][0],ethAdminSummary(i),ethAdminUsage(i),i.pinned?'مثبّت':''].filter(Boolean).join('، ')}</small></button>${ethAdminStatus(i)}${actions?`<div class="eth-line-actions"><button class="btn btn-sm" onclick="ethAdminToggle('${ethA(i.id)}')">${i.published?'إخفاء':'نشر'}</button><button class="btn btn-sm" onclick="ethAdminDelete('${ethA(i.id)}')">حذف</button></div>`:''}</div>`;

function ethAdminOverview(){
  const d=ethAdmin.data,o=d.overview,recent=[...d.items].sort((a,b)=>String(b.updated_at).localeCompare(String(a.updated_at))).slice(0,6),pending=d.wins.filter(w=>w.status==='pending').length,waiting=d.roster.filter(r=>r.member&&!r.acceptedAt).length,exams=d.items.filter(i=>i.kind==='exam'&&i.published).length;
  const needs=[!exams&&['لا يوجد اختبار منشور للأعضاء','إضافة اختبار',"ethAdminEdit(null,'exam')"],pending&&[ethCount(pending,'مشاركة نجاح واحدة بانتظار موافقتك','مشاركتا نجاح بانتظار موافقتك','مشاركات نجاح بانتظار موافقتك','مشاركة نجاح بانتظار موافقتك'),'مراجعة',"ethAdmin.view='wins';ethAdminRender()"],waiting&&[ethCount(waiting,'عضو واحد لم يوافق على الاتفاقية بعد','عضوان لم يوافقا على الاتفاقية بعد','أعضاء لم يوافقوا على الاتفاقية بعد','عضوًا لم يوافقوا على الاتفاقية بعد'),'عرض الأعضاء',"ethAdmin.view='members';ethAdminRender()"]].filter(Boolean);
  return `<section class="card pa-figs">${[[o.members,'عضو'],[o.active7,'نشط هذا الأسبوع'],[o.doseToday,'أكمل جرعة اليوم'],[o.licensed,'نجاح منشور في الرخصة']].map(([n,l])=>`<div><b>${n}</b><span>${l}</span></div>`).join('')}</section>
  ${needs.length?`<section class="card eth-needs"><div class="card-title">يحتاج متابعة</div>${needs.map(([t,b,call])=>`<div class="eth-line"><span>${t}</span><button class="btn btn-sm" onclick="${call}">${b}</button></div>`).join('')}</section>`:''}
  <div class="eth-admin-two"><section class="card"><div class="card-title">آخر المحتوى</div>${recent.length?recent.map(i=>ethRowItem(i)).join(''):'<p class="pa-note">لا يوجد محتوى بعد. ابدأ من تبويب «المحتوى».</p>'}</section>
    <section class="card"><div class="card-title">أصعب الأسئلة على الأعضاء</div>${d.hardest.length?d.hardest.map(h=>`<div class="eth-line"><span><strong>${ethA(h.q.length>90?h.q.slice(0,90)+'…':h.q)}</strong><small>${ethA(h.exam)}، ${ethA(h.domain)}، ${ethCount(h.seen,'محاولة واحدة','محاولتان','محاولات','محاولة')}</small></span><b class="eth-rate${h.rate<50?' low':''}">${h.rate}%</b></div>`).join('')+'<p class="pa-note">النسبة هي عدد من أجاب صحيحًا.</p>':'<p class="pa-note">تظهر هنا بعد أول محاولات للأعضاء، وتفيد في اختيار موضوع الجلسة القادمة.</p>'}</section></div>`;
}
function ethAdminContent(){
  const d=ethAdmin.data,kind=ethAdmin.kind,[label,plural]=ETH_KIND_LABELS[kind],items=d.items.filter(i=>i.kind===kind);
  const hint={exam:'الإجابات لا تصل للخريج قبل التسليم. يمكن لصق الأسئلة دفعة واحدة من Word أو Google Forms.',card:'تظهر في الجرعة اليومية على فترات متباعدة. يمكن إضافة عدة بطاقات دفعة واحدة.',session:'روابط YouTube وGoogle Drive وVimeo تُعرض داخل المنصة.',roadmap:'المحطات التي يمر بها الخريج من التخرج إلى الرخصة، ويعلّمها بنفسه عند إنجازها.',announcement:'التصنيف «نصيحة» يدخل في الجرعة اليومية.',resource:'روابط وملفات تفيد الخريج في المذاكرة.'}[kind];
  return `<div class="pa-tools"><nav class="eth-kinds" aria-label="نوع المحتوى">${Object.entries(ETH_KIND_LABELS).map(([k,[,l]])=>`<button type="button" ${k===kind?'aria-current="true"':''} onclick="ethAdmin.kind='${k}';ethAdminRender()">${l} <span>${d.items.filter(i=>i.kind===k).length}</span></button>`).join('')}</nav><button class="btn btn-primary" onclick="ethAdminEdit(null,'${kind}')">إضافة ${label}</button></div>
  <section class="card"><div class="card-title">${plural}</div><p class="pa-note">${hint}</p>${items.length?items.map(i=>ethRowItem(i,true)).join(''):'<p class="eth-none">لا يوجد شيء هنا بعد.</p>'}</section>`;
}
function ethAdminSummary(i){
  const x=i.data||{},minutes=n=>ethCount(n,'دقيقة','دقيقتان','دقائق','دقيقة');
  if(i.kind==='exam')return `${ethCount((x.questions||[]).length,'سؤال واحد','سؤالان','أسئلة','سؤالًا')}، ${minutes(x.minutes)}`;
  if(i.kind==='card')return ethClip(x.back,70);
  if(i.kind==='session')return [ethA(x.group||''),x.minutes&&minutes(x.minutes)].filter(Boolean).join('، ');
  if(i.kind==='resource')return ethA(x.url);
  if(i.kind==='announcement')return {tip:'نصيحة',event:'فعالية',policy:'سياسة'}[x.category]||'إعلان';
  return ethClip(i.body,70);
}

function ethAdminMembers(){
  const d=ethAdmin.data,q=ethAdmin.search.trim(),rows=d.roster.filter(r=>!q||(r.name+' '+r.id+' '+r.batch).includes(q));
  const status=r=>r.override==='revoked'?'<span class="eth-st off">موقوف</span>':r.member&&!r.acceptedAt?'<span class="eth-st sched">لم يوافق على الاتفاقية</span>':'<span class="eth-st on">مفعّل</span>';
  const facts=r=>[r.batch,r.override==='granted'?'إضافة يدوية':r.automatic?'عبر مشروع التخرج':'',r.lastDay?`آخر نشاط ${ethADay(r.lastDay)}`:''].filter(Boolean).map(ethA).join('، ');
  return `<section class="card"><div class="card-title">إضافة خريج سابق</div><p class="pa-note">العضوية تفتح وحدها لمن رُصدت درجة مشروع تخرجه. من تخرج قبل ذلك يُضاف من هنا.</p><div class="eth-grant"><input list="ethDirectory" id="ethGrantInput" aria-label="اسم الخريج أو رقمه" placeholder="الاسم أو الرقم"><datalist id="ethDirectory">${d.directory.filter(s=>!d.roster.some(r=>r.studentKey===s.studentKey&&r.member)).map(s=>`<option value="${ethA(s.name)}، ${ethA(s.id)}" data-key="${ethA(s.studentKey)}"></option>`).join('')}</datalist><button class="btn btn-primary" onclick="ethAdminGrantFromInput()">إضافة لإثراء</button></div></section>
  <section class="card"><div class="pa-tools"><div class="card-title">الأعضاء</div><input type="search" class="eth-admin-search" placeholder="بحث بالاسم أو الرقم أو الدفعة" aria-label="بحث في الأعضاء" value="${ethA(ethAdmin.search)}" oninput="ethAdmin.search=this.value;clearTimeout(ethAdminMembers.t);ethAdminMembers.t=setTimeout(()=>{if(ethAdmin.view!=='members'||ethAdmin.editing)return;ethAdminRender();const el=document.querySelector('.eth-admin-search');el?.focus();el?.setSelectionRange(el.value.length,el.value.length);},250)"></div>
    ${rows.length?rows.map(r=>`<div class="eth-line eth-person${r.member?'':' is-off'}"><span class="eth-who"><strong>${ethA(r.name)}</strong><small>${facts(r)}</small></span><dl><div><dd>${r.exams?r.avgPercent+'%':'—'}</dd><dt>متوسط الاختبارات</dt></div><div><dd>${r.cardsMastered}</dd><dt>بطاقات متقنة</dt></div><div><dd>${r.activeDays}</dd><dt>أيام نشاط</dt></div></dl>${status(r)}<div class="eth-line-actions">${r.member?`<button class="btn btn-sm" onclick="ethAdminAccess('${ethA(r.studentKey)}','revoked')">إيقاف</button>`:`<button class="btn btn-sm" onclick="ethAdminAccess('${ethA(r.studentKey)}','granted')">تفعيل</button>`}${r.override&&r.automatic?`<button class="btn btn-sm" onclick="ethAdminAccess('${ethA(r.studentKey)}','auto')">إلغاء التعديل اليدوي</button>`:''}</div></div>`).join(''):`<p class="eth-none">${q?'لا توجد نتائج لهذا البحث.':'لا يوجد أعضاء بعد.'}</p>`}
  </section>`;
}
function ethAdminGrantFromInput(){
  const value=document.getElementById('ethGrantInput')?.value||'',option=[...document.querySelectorAll('#ethDirectory option')].find(o=>o.value===value);
  if(!option)return showToast('اختر الاسم من القائمة المقترحة');
  ethAdminAccess(option.dataset.key,'granted');
}
async function ethAdminAccess(studentKey,mode){
  if(mode==='revoked'&&!await EthraaKit.ask('إيقاف العضوية يغلق إثراء عند هذا العضو. تقدمه يبقى محفوظًا ويمكن تفعيله لاحقًا.','إيقاف العضوية'))return;
  try{await ethPost('/admin/ethraa/access',{studentKey,mode});showToast(mode==='granted'?'تمت الإضافة لإثراء':mode==='revoked'?'تم إيقاف العضوية':'عاد للقاعدة التلقائية');await renderEthraaAdmin();}
  catch(error){showToast(error.message);}
}

function ethAdminWins(){
  const order={pending:0,approved:1,rejected:2},list=[...ethAdmin.data.wins].sort((a,b)=>order[a.status]-order[b.status]),label={pending:['sched','بانتظار المراجعة'],approved:['on','منشور'],rejected:['off','غير منشور']};
  return `<section class="card"><div class="card-title">جدار الناجحين</div><p class="pa-note">يرسل الخريج نجاحه ونصيحته من حسابه، ولا يظهر للأعضاء إلا بعد موافقتك، وبالاسم الأول والحرف الأول من اسم العائلة فقط.</p>${list.length?list.map(w=>`<div class="eth-line"><span class="eth-who"><strong>${ethA(w.fullName)}</strong><small>يظهر باسم ${ethA(w.display_name)}، ${ethA(w.license)} ${w.year}، أُرسل ${ethADate(w.created_at)}</small>${w.tip?`<p>«${ethA(w.tip)}»</p>`:''}</span><span class="eth-st ${label[w.status][0]}">${label[w.status][1]}</span><div class="eth-line-actions">${w.status!=='approved'?`<button class="btn btn-primary btn-sm" onclick="ethAdminWin('${ethA(w.student_key)}','approved')">نشر</button>`:''}${w.status!=='rejected'?`<button class="btn btn-sm" onclick="ethAdminWin('${ethA(w.student_key)}','rejected')">${w.status==='approved'?'إخفاء':'عدم النشر'}</button>`:''}</div></div>`).join(''):'<p class="eth-none">لا توجد مشاركات بعد.</p>'}</section>`;
}
async function ethAdminWin(studentKey,status){
  try{await ethPost('/admin/ethraa/win',{studentKey,status});showToast(status==='approved'?'نُشر على الجدار':'تم التحديث');await renderEthraaAdmin();}
  catch(error){showToast(error.message);}
}

function ethAdminAgreement(){
  const a=ethAdmin.data.agreement;
  return `<section class="card"><div class="card-title">اتفاقية العضوية، الإصدار ${a.version}</div><p class="pa-note">يوافق كل عضو على هذا النص قبل فتح المحتوى. أي تعديل يُنشئ إصدارًا جديدًا ويطلب الموافقة من الجميع مرة أخرى.</p><textarea id="ethAgreementText" rows="14" class="eth-admin-textarea" aria-label="نص الاتفاقية">${ethA(a.text)}</textarea><div class="pc-foot"><button class="btn btn-primary" onclick="ethAdminSaveAgreement(this)">حفظ الاتفاقية</button></div></section>`;
}
async function ethAdminSaveAgreement(button){
  const text=document.getElementById('ethAgreementText').value;if(text.trim()!==ethAdmin.data.agreement.text&&!await EthraaKit.ask('سيُطلب من جميع الأعضاء الموافقة على النص الجديد قبل متابعة استخدام إثراء.','حفظ النص الجديد'))return;
  button.disabled=true;try{ethAdmin.data.agreement=await ethPost('/admin/ethraa/agreement',{text});showToast('تم حفظ الاتفاقية');ethAdminRender();}catch(error){showToast(error.message);button.disabled=false;}
}

/* ---------- Editor ---------- */
function ethAdminEdit(id,kind){
  const existing=id&&ethAdmin.data.items.find(i=>i.id===id);
  ethAdmin.editing=existing?JSON.parse(JSON.stringify(existing)):{kind,title:'',body:'',published:false,pinned:false,sort_order:0,publish_at:null,data:kind==='exam'?{minutes:30,questions:[]}:kind==='announcement'?{category:'announcement'}:{}};
  ethAdmin.original=JSON.stringify(ethAdmin.editing);ethAdminRender();document.getElementById('ethTitle')?.focus({preventScroll:true});document.getElementById('ethraaAdminContent').scrollIntoView({block:'start'});
}
function ethAdminEditor(){
  const e=ethAdmin.editing,x=e.data||{},[label]=ETH_KIND_LABELS[e.kind];
  const localTime=v=>{if(!v)return '';const t=new Date(Date.parse(v)+3*36e5);return t.toISOString().slice(0,16);};
  const field=(id,lbl,value,attrs='')=>`<div class="form-group"><label for="${id}">${lbl}</label><input id="${id}" value="${ethA(value??'')}" ${attrs}></div>`;
  let specific='';
  if(e.kind==='announcement')specific=`<div class="form-group"><label for="ethCategory">التصنيف</label><select id="ethCategory">${[['announcement','إعلان'],['tip','نصيحة (تدخل في جرعة اليوم)'],['event','فعالية'],['policy','سياسة']].map(([v,l])=>`<option value="${v}" ${x.category===v?'selected':''}>${l}</option>`).join('')}</select></div>`;
  if(e.kind==='card')specific=`${field('ethFront','وجه البطاقة (المصطلح)',x.front,'maxlength="300"')}<div class="form-group"><label for="ethBack">خلف البطاقة (التعريف أو المثال)</label><textarea id="ethBack" rows="5" maxlength="2000">${ethA(x.back||'')}</textarea></div><div class="form-group"><label for="ethExample">مثال (اختياري)</label><textarea id="ethExample" rows="2" maxlength="600">${ethA(x.example||'')}</textarea></div>${field('ethDomain','المجال (اختياري)',x.domain,'maxlength="60"')}
    ${e.id?'':`<details class="eth-admin-bulk"><summary>إضافة عدة بطاقات دفعة واحدة</summary><p class="muted">سطر لكل بطاقة: المصطلح | التعريف | المجال (اختياري)</p><textarea id="ethBulkCards" rows="6" placeholder="الدقة | مدى تطابق القياس مع القيمة الحقيقية | القياس"></textarea><button class="btn btn-sm btn-primary" onclick="ethAdminBulkCards(this)">إضافة البطاقات</button></details>`}`;
  if(e.kind==='session')specific=`${field('ethGroup','المجموعة (مثل: المجموعة الدراسية مع د. رحاب)',x.group,'maxlength="80"')}${field('ethVideo','رابط الفيديو (YouTube أو Google Drive أو Vimeo أو أي رابط https)',x.videoUrl,'type="url" dir="ltr"')}${field('ethSlides','رابط العرض (اختياري)',x.slidesUrl,'type="url" dir="ltr"')}${field('ethMinutes','المدة بالدقائق (اختياري)',x.minutes||'','type="number" min="0"')}`;
  if(e.kind==='resource')specific=`${field('ethUrl','رابط المصدر',x.url,'type="url" dir="ltr"')}${field('ethType','النوع (مثل PDF)',x.type,'maxlength="30"')}`;
  if(e.kind==='exam')specific=`${field('ethExamMinutes','مدة الاختبار بالدقائق',x.minutes,'type="number" min="1" max="300"')}
    <div class="eth-admin-questions"><div class="eth-admin-qhead"><strong>الأسئلة (${(x.questions||[]).length})</strong><button class="btn btn-sm" onclick="ethAdminAddQuestion()">إضافة سؤال</button></div>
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
  return `<section class="card eth-editor"><div class="pc-head"><div class="card-title">${e.id?'تعديل':'إضافة'} ${label}</div><button class="btn btn-sm" onclick="ethAdminClose()">رجوع بلا حفظ</button></div>
    ${field('ethTitle','العنوان',e.title,'maxlength="160"')}
    <div class="form-group"><label for="ethBody">${e.kind==='announcement'?'نص الإعلان':e.kind==='roadmap'?'شرح المحطة':'وصف (اختياري)'}</label><textarea id="ethBody" rows="${e.kind==='announcement'?7:3}" maxlength="8000">${ethA(e.body||'')}</textarea></div>
    ${specific}
    <div class="pc-row"><label>موعد النشر بتوقيت الرياض (اختياري)<input type="datetime-local" id="ethPublishAt" value="${localTime(e.publish_at)}"></label><label>الترتيب<input type="number" id="ethOrder" value="${Number(e.sort_order)||0}"></label></div>
    <div class="eth-flags"><label><input type="checkbox" id="ethPublished" ${e.published?'checked':''}> منشور للأعضاء</label><label><input type="checkbox" id="ethPinned" ${e.pinned?'checked':''}> تثبيت في الأعلى</label></div></section>
    <div class="pa-save"><span role="status"></span><button class="btn btn-primary" onclick="ethAdminSave(this)">حفظ</button></div>`;
}
async function ethAdminClose(){
  ethAdminSyncForm();
  if(JSON.stringify(ethAdmin.editing)!==ethAdmin.original&&!await EthraaKit.ask('لديك تعديلات لم تُحفظ.','الخروج بلا حفظ','متابعة التعديل'))return;
  ethAdmin.editing=null;ethAdminRender();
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
  showToast(`الأسئلة المضافة: ${questions.length}${errors.length?`، وتعذرت قراءة السؤال رقم ${errors.join('، ')} (تأكد من * قبل الإجابة الصحيحة)`:''}`,errors.length?6000:2800);
}
async function ethAdminSave(button){
  ethAdminSyncForm();const e=ethAdmin.editing;button.disabled=true;
  try{
    await secureAdminExamRequest('/admin/ethraa/item',{method:'POST',body:JSON.stringify({id:e.id,kind:e.kind,title:e.title,body:e.body,published:e.published,pinned:e.pinned,sortOrder:e.sort_order,publishAt:e.publish_at,data:e.data})});
    ethAdmin.editing=null;showToast(e.published&&e.publish_at&&Date.parse(e.publish_at)>Date.now()?'تم الحفظ، وسيُنشر في موعده':'تم الحفظ');await renderEthraaAdmin();
  }catch(error){showToast(ethErrors[error.message]||error.message,4500);button.disabled=false;}
}
async function ethAdminBulkCards(button){
  ethAdminSyncForm();const lines=ethVal('ethBulkCards').split('\n').map(l=>l.trim()).filter(Boolean),failed=[];let saved=0;
  if(!lines.length)return showToast('اكتب بطاقة واحدة على الأقل: المصطلح | التعريف');
  button.disabled=true;const published=!!document.getElementById('ethPublished')?.checked;
  for(const line of lines){
    const [front,back,domain]=line.split('|').map(x=>x.trim());
    try{if(!front||!back)throw Error('CARD_SIDES_REQUIRED');await ethPost('/admin/ethraa/item',{kind:'card',title:front.slice(0,160),published,data:{front,back,domain:domain||''}});saved++;}catch{failed.push(line);}
  }
  // Lines that were not saved stay in the box so nothing typed is lost.
  if(failed.length){button.disabled=false;document.getElementById('ethBulkCards').value=failed.join('\n');return showToast(`أُضيف ${saved} من ${lines.length}، والباقي في المربع يحتاج تصحيحًا`,6000);}
  ethAdmin.editing=null;ethAdmin.view='content';ethAdmin.kind='card';showToast(`عدد البطاقات المضافة: ${saved}`);await renderEthraaAdmin();
}
async function ethAdminToggle(id){
  const i=ethAdmin.data.items.find(x=>x.id===id);if(!i)return;
  try{await secureAdminExamRequest('/admin/ethraa/item',{method:'POST',body:JSON.stringify({id,kind:i.kind,title:i.title,body:i.body,published:!i.published,pinned:i.pinned,sortOrder:i.sort_order,publishAt:i.publish_at,data:i.data})});await renderEthraaAdmin();}
  catch(error){showToast(ethErrors[error.message]||error.message);}
}
async function ethAdminDelete(id){
  const i=ethAdmin.data.items.find(x=>x.id===id);if(!i||!await EthraaKit.ask(`حذف «${i.title}» نهائي، ويحذف معه تقدم الأعضاء فيه. للإخفاء فقط استخدم زر «إخفاء».`,'حذف نهائي'))return;
  try{await secureAdminExamRequest('/admin/ethraa/item/delete',{method:'POST',body:JSON.stringify({id})});showToast('تم الحذف');await renderEthraaAdmin();}
  catch(error){showToast(error.message);}
}
