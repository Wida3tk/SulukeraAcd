/* Letters page: requests, preparation, approval, issued letters. The worker enforces who may do what; this page only shows it. */
(()=>{'use strict';
  const L=window.SulukeraLetters,esc=v=>escapeHtml(v),host=()=>document.getElementById('certificateLabContent');
  const api=(path='',body)=>secureAdminExamRequest('/admin/letters'+path,body?{method:'POST',body:JSON.stringify(body)}:{});
  const ERRORS={FORBIDDEN:'هذه الخطوة ليست ضمن صلاحيات حسابك.',INVALID_WORDING:'اختر صيغة النص: متدرب أو متدربة.',INVALID_NAME:'اكتب الاسم كما تريده في الخطاب.',INVALID_TITLE:'اكتب عنوان الخطاب.',INVALID_TEXT:'اكتب نص الخطاب، بحد أقصى 4000 حرف.',INVALID_RECIPIENT:'اسم الجهة طويل جدًا.',INVALID_EMAIL:'البريد الإلكتروني غير صحيح.',INVALID_NOTE:'اكتب السبب.',INCOMPLETE_TEXT:'أكمل ما بين الأقواس [ ] في النص قبل إرساله للاعتماد.',LETTER_CHANGED:'تغيّر هذا الخطاب من حساب آخر. حدّث الصفحة وراجعه من جديد.',LETTER_LOCKED:'الخطاب لدى مدير النظام، ولا يمكن تعديله الآن.',STAMP_REQUIRED:'ارفع صورة الختم من «الختم والتوقيع» قبل الاعتماد.',INVALID_STAMP:'صورة الختم يجب أن تكون PNG أو JPG وبحجم أقل من 500 كيلوبايت.',REQUEST_CLOSED:'هذا الطلب مغلق.',REQUEST_NOT_FOUND:'تعذر العثور على الطلب.',STUDENT_NOT_FOUND:'تعذر العثور على المتدرب.'};
  const MAIL={NO_EMAIL:'لا يوجد بريد مسجل للمتدرب',EMAIL_NOT_CONFIGURED:'خدمة البريد غير مفعلة بعد',EMAIL_REJECTED:'رفضت خدمة البريد الرسالة',EMAIL_UNREACHABLE:'تعذر الوصول إلى خدمة البريد'};
  const ACTIONS={created:'أنشأ المسودة',edited:'عدّل النص',submitted:'أرسله للاعتماد',returned:'أعاده للتعديل',issued:'اعتمد وختم',rejected:'رفض الطلب',revoked:'ألغى الخطاب',emailed:'أُرسل إلى',email_failed:'تعذر الإرسال'};
  const when=v=>new Intl.DateTimeFormat('ar-SA-u-nu-latn-ca-gregory',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit',timeZone:'Asia/Riyadh'}).format(new Date(v));
  let data=null,tab='',open=null,auto='',dirty=false,busy=false;
  const student=key=>students.find(s=>s._fbKey===key);
  const waiting=()=>{const used=new Set((data?.letters||[]).map(l=>l.request_id));return (studentRequestsData||[]).filter(r=>r.type==='certificate_request'&&!r.standaloneTrial&&!used.has(r._fbKey)&&!['rejected','issued','completed','revoked'].includes(r.status||'pending')).sort((a,b)=>String(a.createdAt).localeCompare(String(b.createdAt)));};
  const by=(...s)=>(data?.letters||[]).filter(l=>s.includes(l.status));
  const TABS=[['new','طلبات جديدة',()=>waiting()],['work','قيد التجهيز',()=>by('draft','returned')],['approve','بانتظار الاعتماد',()=>by('submitted')],['issued','صدرت',()=>by('issued')],['closed','مرفوضة وملغاة',()=>by('rejected','revoked')]];
  async function load(){try{data=await api();summary();return true;}catch(e){console.error(e);host().innerHTML='<section class="ah-panel"><p role="alert">تعذر تحميل الإفادات. '+esc(e.message)+'</p><button type="button" class="btn" onclick="renderCertificateLab()">إعادة المحاولة</button></section>';return false;}}
  async function render(){
    if(!host())return;if(open&&dirty)return;
    open=null;host().innerHTML='<section class="ah-panel"><p role="status">جاري تحميل الإفادات…</p></section>';
    if(!await load())return;
    if(!tab||!TABS.find(t=>t[0]===tab)[2]().length)tab=(data.canApprove&&by('submitted').length?'approve':TABS.find(t=>t[2]().length)?.[0])||'new';
    list();
  }
  function list(){
    open=null;dirty=false;const rows=TABS.find(t=>t[0]===tab)[2]();
    const missing=[!data.hasStamp&&'صورة الختم لم تُرفع بعد، ولا يمكن الاعتماد قبلها',!data.emailReady&&'خدمة البريد غير مفعلة، فالخطاب يصدر ويظهر للمتدرب داخل حسابه لكنه لا يُرسل بالبريد'].filter(Boolean);
    host().innerHTML=`<div class="lt"><header class="lt-head"><p>يصل الطلب من المتدرب أو تُنشئه من هنا. يجهزه الموظف، ثم يعتمده مدير النظام فيُختم ويُرسل.</p><div><button type="button" class="btn btn-primary" data-new>خطاب جديد</button>${data.canApprove?'<button type="button" class="btn" data-settings>الختم والتوقيع</button>':''}</div></header>
      ${missing.length?`<div class="lt-note">${missing.map(m=>`<p>${m}.</p>`).join('')}</div>`:''}
      <nav class="lt-tabs" aria-label="حالة الخطابات">${TABS.map(([id,label,get])=>`<button type="button" data-tab="${id}" ${id===tab?'aria-current="true"':''}>${label}<b>${get().length}</b></button>`).join('')}</nav>
      <section class="ah-panel lt-list">${rows.length?rows.map(r=>tab==='new'?requestRow(r):letterRow(r)).join(''):'<p class="ah-empty">لا يوجد شيء هنا الآن.</p>'}</section></div>`;
    host().querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;list();});
    host().querySelector('[data-new]').onclick=()=>edit({});
    host().querySelector('[data-settings]')?.addEventListener('click',settings);
    host().querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{if(tab==='new')return editRequest(b.dataset.open);const l=data.letters.find(x=>x.id===b.dataset.open);['draft','returned'].includes(l.status)?edit(l):view(l);});
  }
  const requestRow=r=>`<button type="button" class="lt-row" data-open="${esc(r._fbKey)}"><span><strong>${esc(getStudentFullName(student(r.studentKey)))}</strong><small>${esc(L.TYPES[r.certificateType]?.label||'إفادة')}${r.recipientEntity?`، إلى ${esc(r.recipientEntity)}`:''}</small></span><time>${r.createdAt?when(r.createdAt):''}</time></button>`;
  function letterRow(l){
    const mail=l.status!=='issued'?'':l.email_status==='sent'?`أُرسل إلى ${esc(l.email_to)}`:`لم يُرسل: ${MAIL[l.email_error]||'بانتظار الإرسال'}`;
    return `<button type="button" class="lt-row" data-open="${esc(l.id)}"><span><strong>${esc(l.student_name)}</strong><small>${l.student_key?'':'خارجي، '}${esc(L.TYPES[l.type]?.label||l.title)}${l.number?`، <bdi dir="ltr">${esc(l.number)}</bdi>`:''}</small>${l.status==='returned'?`<small class="lt-warn">أُعيد للتعديل: ${esc(l.note)}</small>`:mail?`<small class="${l.email_status==='sent'?'':'lt-warn'}">${mail}</small>`:['rejected','revoked'].includes(l.status)?`<small>${l.status==='revoked'?'أُلغي':'رُفض'}: ${esc(l.note)}</small>`:''}</span><time>${when(l.updated_at)}</time></button>`;
  }
  const studyStart=s=>{const term=SulukeraOverview.termsOf(s?.batch,semestersData,Object.fromEntries((subjects||[]).map(x=>[x._fbKey,x])),SulukeraAcademicPolicy).find(t=>t.no===1);return term?.start||'';};
  const plan=s=>s&&!isProfessionalStudentRecord(s)?SulukeraAcademicPolicy.resolvePlan(s,packagesData):'';
  function editRequest(key){
    const r=(studentRequestsData||[]).find(x=>x._fbKey===key),existing=data.letters.find(l=>l.request_id===key);
    if(existing)return ['draft','returned'].includes(existing.status)?edit(existing):view(existing);
    if(!r||!student(r.studentKey))return showToast('⚠️ الطلب غير مرتبط بمتدرب');
    edit({request:r,request_id:key,student_key:r.studentKey,type:L.TYPES[r.certificateType]?r.certificateType:'study',entity:r.recipientEntity||'',wording:r.letterForm||''});
  }
  const field=(label,control,cls='')=>`<div class="form-group ${cls}"><label>${label}</label>${control}</div>`;
  function edit(l){
    open={...l};dirty=false;const s=student(l.student_key),saved=!!l.id;open.external=saved&&!l.student_key;
    if(!saved&&l.student_key&&!l.wording)open.wording=data.letters.find(x=>x.student_key===l.student_key)?.wording||'';
    const people=saved||l.request_id?'':[...students].filter(x=>x.firstName).sort((a,b)=>getStudentFullName(a).localeCompare(getStudentFullName(b),'ar')).map(x=>`<option value="${esc(x._fbKey)}">${esc(getStudentFullName(x))}، ${esc(x.batch||x.id||'')}</option>`).join('');
    host().innerHTML=`<div class="lt"><button type="button" class="ah-link" data-back>كل الخطابات</button>
      <div class="lt-work"><form class="ah-panel lt-form">
        ${people?field('لمن الخطاب؟','<select id="ltStudent"><option value="">اختر المتدرب</option><option value="external">شخص غير مسجل في الأكاديمية</option>'+people+'</select>'):''}
        <div class="lt-two lt-external" ${open.external?'':'hidden'}>${field('الاسم كما يظهر في الخطاب',`<input id="ltName" maxlength="120" value="${esc(open.external?l.student_name:'')}">`)}${field('البرنامج',`<select id="ltPlan"><option value="">اختر البرنامج</option>${Object.entries(L.PLANS).map(([k,p])=>`<option value="${k}" ${l.plan===k?'selected':''}>${p.licence}</option>`).join('')}</select>`)}</div>
        ${people||open.external?'':`<h3>${esc(l.student_name||getStudentFullName(s))}</h3><p class="ov-note">${esc([s?.batch,plan(s)||'الرخصة غير محددة في ملف المتدرب'].filter(Boolean).join('، '))}</p>`}
        ${l.request?.certificatePurpose||l.request?.details?`<div class="lt-note"><p>طلب المتدرب: ${esc([l.request.certificatePurpose,l.request.details].filter(Boolean).join('. '))}</p></div>`:''}
        ${l.status==='returned'?`<div class="lt-note"><p>أُعيد للتعديل: ${esc(l.note)}</p></div>`:''}
        <div class="lt-two">${field('نوع الخطاب',`<select id="ltType">${Object.entries(L.TYPES).map(([k,t])=>`<option value="${k}" ${k===(l.type||'study')?'selected':''}>${t.label}</option>`).join('')}</select>`)}
        ${field('صيغة النص',`<select id="ltForm"><option value="">اختر الصيغة</option><option value="m" ${open.wording==='m'?'selected':''}>متدرب</option><option value="f" ${open.wording==='f'?'selected':''}>متدربة</option></select>`)}</div>
        ${field('الجهة المرسل إليها',`<input id="ltTo" maxlength="180" value="${esc(l.entity??l.recipient??'')}" placeholder="اتركه فارغًا إذا لم تُحدد جهة">`)}
        ${field('تاريخ بدء الدراسة',`<input type="date" id="ltStart" value="${esc(studyStart(s))}">`,'lt-start')}
        ${field('العنوان',`<input id="ltTitle" maxlength="120" value="${esc(l.title||'')}">`)}
        ${field('النص',`<textarea id="ltBody" rows="13" maxlength="4000">${esc(l.body||'')}</textarea>`)}
        ${field('البريد الذي يُرسل إليه',`<input type="email" id="ltEmail" dir="ltr" value="${esc(l.email_to||s?.email||'')}">`)}
        <p class="lt-error" role="alert"></p>
        <div class="lt-actions">${data.canApprove?'<button type="button" class="btn btn-primary" data-issue>اعتماد وختم وإرسال</button>':'<button type="button" class="btn btn-primary" data-submit>إرسال للاعتماد</button>'}<button type="button" class="btn" data-save>${l.status==='submitted'?'حفظ التعديل':'حفظ كمسودة'}</button>${l.request_id||saved?'<button type="button" class="btn btn-danger" data-reject>رفض الطلب</button>':''}</div>
      </form><div class="lt-paper" aria-label="معاينة الخطاب"></div></div></div>`;
    const q=x=>host().querySelector(x),val=x=>q(x)?.value.trim()||'';
    const name=()=>open.external?val('#ltName'):open.student_name||(open.student_key?getStudentFullName(student(open.student_key)):'');
    const suggested=()=>{const who=student(open.student_key);return name()&&val('#ltForm')&&(open.external||who)?L.body(val('#ltType'),{name:name(),wording:val('#ltForm'),plan:open.external?val('#ltPlan'):plan(who),entity:val('#ltTo'),startDate:val('#ltStart')}):'';};
    const draw=()=>{q('.lt-start').hidden=val('#ltType')!=='started';return paper(q('.lt-paper'),{studentName:name(),title:val('#ltTitle'),recipient:recipient(),body:val('#ltBody'),signatory:data.signatory,signatoryTitle:data.signatoryTitle,stamp:data.stamp});};
    const recipient=()=>val('#ltType')==='started'&&!saved?'':L.recipient(val('#ltType'),val('#ltTo'));
    // The wording follows the choices until someone edits it by hand.
    const refresh=()=>{const type=val('#ltType'),old=q('#ltTitle').value;if(!old||Object.values(L.TYPES).some(t=>t.title===old))q('#ltTitle').value=L.TYPES[type].title;const text=suggested();if(text&&(!val('#ltBody')||q('#ltBody').value===auto))q('#ltBody').value=auto=text;draw();};
    auto=saved?suggested():'';if(!saved)refresh();else draw();
    ['#ltType','#ltForm','#ltStart','#ltPlan'].forEach(x=>q(x).onchange=()=>{dirty=true;const custom=val('#ltBody')&&q('#ltBody').value!==auto;refresh();if(custom)showToast('بقي نصك المعدّل كما هو. امسحه ليظهر النص المقترح.');});
    ['#ltTo','#ltName'].forEach(x=>q(x).oninput=()=>{dirty=true;refresh();});['#ltTitle','#ltBody','#ltEmail'].forEach(x=>q(x).oninput=()=>{dirty=true;if(!val('#ltBody'))refresh();else draw();});
    if(q('#ltStudent'))q('#ltStudent').onchange=e=>{open.external=e.target.value==='external';open.student_key=open.external?'':e.target.value;q('.lt-external').hidden=!open.external;const who=student(e.target.value);q('#ltEmail').value=who?.email||'';q('#ltStart').value=studyStart(who);q('#ltForm').value=(open.student_key&&data.letters.find(x=>x.student_key===open.student_key)?.wording)||'';dirty=true;refresh();};
    q('[data-back]').onclick=()=>{if(dirty&&!confirm('الخروج بدون حفظ التعديل؟'))return;list();};
    const send=async submit=>{
      if(!open.student_key&&!open.external)throw new Error('اختر المتدرب.');
      if(submit&&!draw())throw new Error('النص أطول من صفحة واحدة. اختصره قبل الإرسال.');
      const {letter}=await api('/save',{id:open.id,version:open.version,requestId:open.request_id,studentKey:open.student_key,external:open.external,studentName:val('#ltName'),plan:val('#ltPlan'),type:val('#ltType'),wording:val('#ltForm'),recipient:recipient(),title:val('#ltTitle'),body:val('#ltBody'),emailTo:val('#ltEmail'),submit});
      // Keeps the saved copy, so a second press after a failed approval never creates another letter.
      Object.assign(open,{id:letter.id,version:letter.version,status:letter.status});return letter;
    };
    const save=submit=>run(async()=>{const letter=await send(submit);done(letter,letter.status==='submitted'?(submit?'أُرسل الخطاب لمدير النظام للاعتماد':'حُفظ التعديل'):'حُفظت المسودة');});
    if(q('[data-submit]'))q('[data-submit]').onclick=()=>save(true);q('[data-save]').onclick=()=>save(false);q('form').onsubmit=e=>e.preventDefault();
    if(q('[data-issue]'))q('[data-issue]').onclick=()=>{if(!data.hasStamp){q('.lt-error').textContent=ERRORS.STAMP_REQUIRED;return;}if(!confirm(`اعتماد خطاب ${name()} وختمه وإرساله إلى ${val('#ltEmail')||(open.external?'لا أحد، لأن البريد فارغ':'حساب المتدرب فقط')}؟`))return;run(async()=>{const letter=await send(true);await approve(letter);});};
    if(q('[data-reject]'))q('[data-reject]').onclick=()=>{const note=prompt('سبب الرفض، ويظهر للمتدرب:','');if(note===null)return;run(async()=>{
      if(!note.trim())throw new Error(ERRORS.INVALID_NOTE);
      if(open.id){const {letter}=await api('/reject',{id:open.id,version:open.version,note});return done(letter,'رُفض الطلب');}
      const patch={status:'rejected',adminNote:note.trim(),reviewedAt:new Date().toISOString(),reviewedBy:currentUser?.name||currentUser?.username||''};await fbRef('studentRequests/'+open.request_id).update(patch);Object.assign(open.request,patch);showToast('رُفض الطلب');await load();list();
    });};
  }
  async function done(letter,message){
    dirty=false;const r=(studentRequestsData||[]).find(x=>x._fbKey===letter.request_id);if(r)Object.assign(r,{status:{draft:'certificate_draft',returned:'certificate_draft',submitted:'awaiting_stamp'}[letter.status]||letter.status,certificateNumber:letter.number,...(['rejected','revoked'].includes(letter.status)?{adminNote:letter.note}:{})});
    showToast(message);if(!await load())return;tab={draft:'work',returned:'work',submitted:'approve',issued:'issued'}[letter.status]||'closed';
    letter.status==='issued'?view(data.letters.find(l=>l.id===letter.id)):list();
  }
  async function approve(l){const {letter}=await api('/decide',{id:l.id,version:l.version,action:'approve'});return done(letter,letter.email_status==='sent'?'اعتُمد الخطاب وأُرسل':'اعتُمد الخطاب، ولم يُرسل بالبريد: '+(MAIL[letter.email_error]||''));}
  async function run(task){
    if(busy)return;busy=true;const error=host().querySelector('.lt-error');if(error)error.textContent='';host().querySelectorAll('.lt-actions button').forEach(b=>b.disabled=true);
    try{await task();}catch(e){const text=ERRORS[e.message]||e.message;if(error?.isConnected)error.textContent=text;else showToast('⚠️ '+text);}
    finally{busy=false;host().querySelectorAll('.lt-actions button').forEach(b=>b.disabled=false);}
  }
  // Draws the printed page scaled to its column; false when the text does not fit on one page.
  function paper(box,l,options={draft:true}){box.innerHTML=L.page(l,options);const el=box.firstElementChild,fits=L.fit(box);el.style.zoom=Math.min(1,box.clientWidth/794);box.classList.toggle('is-long',!fits);return fits;}
  const link=l=>new URL('verify.html?code='+l.token,location.href).href;
  function view(l){
    open=l;dirty=false;const mine=data.canApprove&&l.status==='submitted',events=data.events.filter(e=>e.letter_id===l.id);
    host().innerHTML=`<div class="lt"><button type="button" class="ah-link" data-back>كل الخطابات</button><div class="lt-work"><section class="ah-panel lt-form"><h3>${esc(l.student_name)}</h3>
      <dl>${[['لمن',!l.student_key&&'شخص غير مسجل في الأكاديمية'],['النوع',esc(L.TYPES[l.type]?.label||l.title)],['الرقم',l.number&&`<bdi dir="ltr">${esc(l.number)}</bdi>`],['البريد',l.email_to?`<bdi dir="ltr">${esc(l.email_to)}</bdi>`:'غير مسجل'],['الإرسال',l.status==='issued'&&(l.email_status==='sent'?`أُرسل ${when(l.email_at)}`:MAIL[l.email_error]||'لم يُرسل')],['السبب',['rejected','revoked'].includes(l.status)&&esc(l.note)]].filter(x=>x[1]).map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
      <p class="lt-error" role="alert"></p><div class="lt-actions">${mine?`<button type="button" class="btn btn-primary" data-approve>اعتماد وختم وإرسال</button><button type="button" class="btn" data-return>إعادة للتعديل</button><button type="button" class="btn" data-edit>تعديل النص</button>`:l.status==='submitted'?'<p class="ov-note">بانتظار اعتماد مدير النظام.</p>':''}${l.status==='issued'?`<a class="btn btn-primary" href="${esc(link(l))}" target="_blank" rel="noopener">عرض وطباعة</a><button type="button" class="btn" data-mail>${l.email_status==='sent'?'إعادة الإرسال بالبريد':'إرسال بالبريد'}</button>${data.canApprove?'<button type="button" class="btn btn-danger" data-revoke>إلغاء الخطاب</button>':''}`:''}</div>
      <h4>السجل</h4><ol class="lt-log">${events.map(e=>`<li><span>${e.action.startsWith('email')?`${ACTIONS[e.action]} ${esc(MAIL[e.note]||e.note)}`:`${esc(e.actor)} ${ACTIONS[e.action]||e.action}${e.note&&e.action!=='issued'?`: ${esc(e.note)}`:''}`}</span><time>${when(e.created_at)}</time></li>`).join('')}</ol></section><div class="lt-paper" aria-label="الخطاب"></div></div></div>`;
    const q=x=>host().querySelector(x),issued=l.status==='issued';
    paper(q('.lt-paper'),{studentName:l.student_name,title:l.title,recipient:l.recipient,body:l.body,number:l.number,issuedAt:l.issued_at,signatory:issued?l.signatory:data.signatory,signatoryTitle:issued?l.signatory_title:data.signatoryTitle,stamp:data.canApprove&&(mine||issued)?data.stamp:''},issued?{qr:L.qr(link(l))}:{draft:true});
    q('[data-back]').onclick=list;
    const decide=(action,message,extra={})=>run(async()=>{const {letter}=await api('/decide',{id:l.id,version:l.version,action,...extra});done(letter,message);});
    const reason=(text,action,message)=>()=>{const note=prompt(text,'');if(note===null)return;decide(action,message,{note});};
    if(q('[data-approve]'))q('[data-approve]').onclick=()=>{if(confirm(`اعتماد خطاب ${l.student_name} وختمه وإرساله إلى ${l.email_to||(l.student_key?'حساب المتدرب فقط':'لا أحد، لأن البريد فارغ')}؟`))run(()=>approve(l));};
    if(q('[data-edit]'))q('[data-edit]').onclick=()=>edit(l);
    if(q('[data-return]'))q('[data-return]').onclick=reason('ما المطلوب تعديله؟','return','أُعيد الخطاب للموظف');
    if(q('[data-revoke]'))q('[data-revoke]').onclick=reason('سبب الإلغاء، ويظهر للمتدرب. بعد الإلغاء يظهر الخطاب ملغى لمن يتحقق منه:','revoke','أُلغي الخطاب');
    if(q('[data-mail]'))q('[data-mail]').onclick=()=>{const to=prompt('البريد الذي يُرسل إليه:',l.email_to||student(l.student_key)?.email||'');if(to===null)return;run(async()=>{const {letter}=await api('/email',{id:l.id,emailTo:to});await load();view(data.letters.find(x=>x.id===l.id));showToast(letter.email_status==='sent'?'أُرسل الخطاب':'⚠️ لم يُرسل: '+(MAIL[letter.email_error]||''));});};
  }
  function settings(){
    let image='';host().innerHTML=`<div class="lt"><button type="button" class="ah-link" data-back>كل الخطابات</button><section class="ah-panel lt-form lt-settings"><h3>الختم والتوقيع</h3><p class="ov-note">يُضاف الختم تلقائيًا لحظة الاعتماد، ويراه مدير النظام فقط. تغييره لا يؤثر على الخطابات الصادرة قبله.</p><div class="ltr-stamp">${data.stamp?`<img src="${esc(data.stamp)}" alt="الختم الحالي">`:'<i>لا يوجد ختم</i>'}</div>
      ${field('صورة الختم (PNG بخلفية شفافة أفضل)','<input type="file" id="ltStamp" accept="image/png,image/jpeg">')}<div class="lt-two">${field('اسم الموقّع (اختياري)',`<input id="ltSign" maxlength="80" value="${esc(data.signatory)}">`)}${field('صفته (اختياري)',`<input id="ltSignTitle" maxlength="80" value="${esc(data.signatoryTitle)}">`)}</div><p class="lt-error" role="alert"></p><div class="lt-actions"><button type="button" class="btn btn-primary" data-keep>حفظ</button></div></section></div>`;
    const q=x=>host().querySelector(x);q('[data-back]').onclick=list;
    q('#ltStamp').onchange=e=>{const file=e.target.files[0];if(!file)return;if(file.size>500000||!/^image\/(png|jpeg)$/.test(file.type)){e.target.value='';image='';q('.lt-error').textContent=ERRORS.INVALID_STAMP;return;}const r=new FileReader();r.onload=()=>{image=r.result;q('.lt-error').textContent='';q('.ltr-stamp').innerHTML=`<img src="${esc(image)}" alt="الختم الجديد">`;};r.readAsDataURL(file);};
    q('[data-keep]').onclick=()=>run(async()=>{await api('/settings',{stamp:image||undefined,signatory:q('#ltSign').value,signatoryTitle:q('#ltSignTitle').value});showToast('حُفظ الختم والتوقيع');await load();list();});
  }
  // Dashboard rows and sidebar number: what this account can act on.
  const pending=()=>data?{fresh:waiting(),back:by('returned'),ready:data.canApprove?by('submitted'):[]}:{fresh:[],back:[],ready:[]};
  function tasks(){
    const {fresh,back,ready}=pending(),row=(n,title,detail,to)=>n?`<button type="button" class="ah-task is-warn" onclick="SulukeraLettersAdmin.show('${to}')"><b>${n}</b><span><strong>${title}</strong><small>${esc(detail)}</small></span></button>`:'';
    const names=list=>list.slice(0,3).join('، ')+(list.length>3?'، وغيرهم':'');
    return row(ready.length,'خطابات بانتظار الاعتماد',names(ready.map(l=>l.student_name)),'approve')+row(back.length,'خطابات أُعيدت للتعديل',names(back.map(l=>l.student_name)),'work')+row(fresh.length,'طلبات إفادات جديدة',names(fresh.map(r=>getStudentFullName(student(r.studentKey)))),'new');
  }
  function summary(){document.querySelectorAll('[data-letter-tasks]').forEach(el=>{el.innerHTML=tasks();});window.paintInquiryBadge?.();}
  window.SulukeraLettersAdmin={async load(){if(!data){data=await api();summary();}},tasks,count(){const p=pending();return p.fresh.length+p.back.length+p.ready.length;},show(to){tab=to;dirty=false;navTo('certificates',null);}};
  window.renderCertificateLab=render;
  window.openLetterRequest=async key=>{dirty=false;navTo('certificates',null);if(await load())editRequest(key);};
  addEventListener('resize',()=>{const box=host()?.querySelector('.lt-paper');if(box?.firstElementChild)box.firstElementChild.style.zoom=Math.min(1,box.clientWidth/794);});
})();
