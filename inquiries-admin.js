/* Inquiries page: every question arrives here; staff answer it or forward it to the lecturer, then approve the lecturer's answer. */
(root=>{'use strict';
  const esc=v=>escapeHtml(v),host=()=>document.getElementById('inquiriesContent');
  const KINDS={content:'المحتوى العلمي',homework:'الواجب',access:'الرابط أو التسجيل',other:'أمر آخر'};
  const ERRORS={FORBIDDEN:'هذه الصفحة ليست ضمن صلاحيات حسابك.',INVALID_REPLY:'اكتب الرد، بحد أقصى 4000 حرف.',INVALID_NOTE:'الملاحظة أطول من 600 حرف.',LECTURER_MISSING:'لا يوجد محاضر مسند لهذا المقرر. أسنده من المقررات أو أجب مباشرة.',INQUIRY_CHANGED:'تغيّر هذا الاستفسار من حساب آخر. ارجع إلى القائمة وافتحه من جديد.',INQUIRY_NOT_FOUND:'لم يعد هذا الاستفسار موجودًا.'};
  const ACTIONS={asked:'أرسل السؤال',clarified:'طلب توضيحًا',forwarded:'حوّله إلى المحاضر',returned:'أعاده إلى المحاضر',drafted:'كتب ردًا',approved:'اعتمد رد المحاضر',approved_edited:'عدّل رد المحاضر واعتمده',replied:'أجاب مباشرة'};
  const api=(path='',body)=>secureAdminExamRequest('/admin/inquiries'+path,body?{method:'POST',body:JSON.stringify(body)}:{});
  const when=v=>new Intl.DateTimeFormat('ar-SA-u-nu-latn-ca-gregory',{weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit',timeZone:'Asia/Riyadh'}).format(new Date(v));
  const since=v=>{const h=Math.floor((Date.now()-Date.parse(v))/3600000),d=Math.floor(h/24),n=(x,one,two,few,many)=>x===1?one:x===2?two:x<=10?`${x} ${few}`:`${x} ${many}`;return h<1?'منذ أقل من ساعة':'منذ '+(d<1?n(h,'ساعة','ساعتين','ساعات','ساعة'):n(d,'يوم','يومين','أيام','يومًا'));};
  let list=null,loadedAt=0,loading=null,tab='',open=null,typed={},busy=false;
  const late=q=>q.status!=='answered'&&Date.parse(q.due_at)<Date.now(),byDue=(a,b)=>String(a.due_at).localeCompare(String(b.due_at));
  const is=(...s)=>(list||[]).filter(q=>s.includes(q.status));
  const TABS=[['todo','تحتاج إجراء منك',()=>is('new','drafted').sort(byDue)],['lecturer','عند المحاضر',()=>is('forwarded').sort(byDue)],['done','تم الرد',()=>is('answered').sort((a,b)=>String(b.held_at).localeCompare(String(a.held_at)))]];
  const keep=data=>{list=data.inquiries||[];loadedAt=Date.now();summary();};
  function load(force){
    if(!force&&list&&Date.now()-loadedAt<120000)return Promise.resolve();if(loading)return loading;
    return loading=api().then(keep).finally(()=>{loading=null;});
  }
  // Dashboard row and sidebar number.
  const count=()=>is('new','drafted').length+is('forwarded').filter(late).length;
  function tasks(){
    const mine=is('new','drafted'),held=is('forwarded').filter(late),overdue=mine.filter(late).length,row=(n,title,detail,to,tone)=>n?`<button type="button" class="ah-task is-${tone}" onclick="SulukeraInquiriesAdmin.show('${to}')"><b>${n}</b><span><strong>${title}</strong><small>${detail}</small></span></button>`:'';
    const ready=is('drafted').length;
    return row(mine.length,'استفسارات متدربين بانتظارك',[overdue?`${overdue===1?'واحد تجاوز':overdue===2?'اثنان تجاوزا':`${overdue} تجاوزت`} موعد الرد`:'',ready?`${ready===1?'رد محاضر جاهز':`${ready} من ردود المحاضرين جاهزة`} للاعتماد`:''].filter(Boolean).join('، ')||'أجب مباشرة أو حوّل السؤال إلى المحاضر.','todo',overdue?'danger':'warn')+row(held.length,'استفسارات تأخرت عند المحاضر','تجاوزت موعد الرد على المتدرب.','lecturer','danger');
  }
  function summary(){document.querySelectorAll('[data-inquiry-tasks]').forEach(el=>{el.innerHTML=tasks();});root.paintInquiryBadge?.();}
  async function render(){
    if(!host())return;if(open&&typed[open])return;
    open=null;host().innerHTML='<section class="ah-panel"><p role="status">جاري تحميل الاستفسارات…</p></section>';
    try{await load(true);}catch(e){console.error(e);host().innerHTML=`<section class="ah-panel"><p role="alert">تعذر تحميل الاستفسارات. ${esc(ERRORS[e.message]||'تحقق من الاتصال.')}</p><button type="button" class="btn" onclick="renderInquiriesPage()">إعادة المحاولة</button></section>`;return;}
    if(!tab||!TABS.find(t=>t[0]===tab)[2]().length)tab=TABS.find(t=>t[2]().length)?.[0]||'todo';
    draw();
  }
  const about=q=>[q.subject_name,q.lecture?`المحاضرة ${q.lecture}`:'',KINDS[q.kind]].filter(Boolean).map(esc).join('، ');
  const state=q=>q.status==='drafted'?'رد المحاضر جاهز للاعتماد':q.status==='forwarded'?`عند ${esc(q.lecturer_name)} ${since(q.held_at)}`:q.status==='new'?q.clarification?'طلب توضيحًا على الرد':'سؤال جديد':'';
  function draw(){
    open=null;const rows=TABS.find(t=>t[0]===tab)[2]();
    host().innerHTML=`<div class="lt"><header class="lt-head"><p>يصل سؤال المتدرب إليك أولًا، فتجيب مباشرة أو تحوّله إلى المحاضر. رد المحاضر يعود إليك قبل أن يراه المتدرب.</p></header>
      <nav class="lt-tabs" aria-label="حالة الاستفسارات">${TABS.map(([id,label,get])=>`<button type="button" data-tab="${id}" ${id===tab?'aria-current="true"':''}>${label}<b>${get().length}</b></button>`).join('')}</nav>
      <section class="ah-panel lt-list">${rows.map(q=>`<button type="button" class="lt-row iq-row" data-open="${esc(q.id)}"><span><strong>${esc(q.clarification||q.question)}</strong><small>${esc(q.student_name)}${q.batch?`، ${esc(q.batch)}`:''}، ${about(q)}</small>${state(q)||late(q)?`<small class="${late(q)?'iq-late':'iq-state'}">${[state(q),late(q)?'تجاوز موعد الرد':''].filter(Boolean).join('، ')}</small>`:''}</span><time>${when(q.asked_at)}</time></button>`).join('')||'<p class="ah-empty">لا توجد استفسارات هنا الآن.</p>'}</section></div>`;
    host().querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;draw();});
    host().querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>view(list.find(q=>q.id===b.dataset.open)));
  }
  const said=(title,text,at,cls='')=>`<div class="iq-said ${cls}"><h4>${title}</h4><p>${esc(text)}</p>${at?`<time>${when(at)}</time>`:''}</div>`;
  function view(q){
    open=q.id;const lecturer=subjects.find(s=>s._fbKey===q.subject_key)?.lecturerUserId,name=lecturer?getLecturerName(lecturer):'',t=typed[q.id]||{},closed=q.status==='answered',drafted=q.status==='drafted';
    host().innerHTML=`<div class="lt iq-view"><button type="button" class="ah-link" data-back>كل الاستفسارات</button><section class="ah-panel lt-form">
      <h3>${esc(q.student_name)}</h3><p class="ov-note">${[esc(q.batch),about(q)].filter(Boolean).join('، ')}</p>
      ${closed?'':`<p class="${late(q)?'iq-late':'iq-state'}">${state(q)}، ${late(q)?'وكان موعد الرد':'وموعد الرد'} ${when(q.due_at)}</p>`}
      ${said('السؤال',q.question,q.created_at)}${q.reply?said('الرد الأول',q.reply,q.replied_at,'is-reply'):''}${q.clarification?said('ما يحتاج توضيحه',q.clarification,q.clarified_at):''}${q.final_reply?said('التوضيح',q.final_reply,q.final_replied_at,'is-reply'):''}
      ${closed?'':`${q.status==='forwarded'?`<div class="lt-note"><p>السؤال عند ${esc(q.lecturer_name)}. إذا أجبت من هنا يُسحب منه.</p>${q.forward_note?`<p>ملاحظتك له: ${esc(q.forward_note)}</p>`:''}</div>`:''}
      <div class="form-group"><label for="iqReply">${drafted?`رد ${esc(q.lecturer_name)}، ويمكنك تعديله قبل الإرسال`:'الرد على المتدرب'}</label><textarea id="iqReply" rows="7" maxlength="4000">${esc(t.reply??q.draft??'')}</textarea></div>
      <p class="lt-error" role="alert"></p><div class="lt-actions"><button type="button" class="btn btn-primary" data-reply>${drafted?'اعتماد الرد وإرساله':'إرسال الرد'}</button>${q.status==='forwarded'?'':`<button type="button" class="btn" data-forward aria-expanded="${!!t.forward}" ${name?'':'disabled'}>${drafted?'إعادة إلى المحاضر':name?`تحويل إلى ${esc(name)}`:'لا يوجد محاضر مسند للمقرر'}</button>`}</div>
      <div class="iq-forward" ${t.forward?'':'hidden'}><div class="form-group"><label for="iqNote">ملاحظة للمحاضر${drafted?'':' (اختيارية)'}، ولا يراها المتدرب</label><textarea id="iqNote" rows="3" maxlength="600">${esc(t.note||'')}</textarea></div><button type="button" class="btn btn-primary" data-confirm>${drafted?'إعادة':'تحويل'}</button></div>`}
      <h4>السجل</h4><ol class="lt-log" data-log><li><span>جاري التحميل…</span></li></ol></section></div>`;
    const el=x=>host().querySelector(x);el('[data-back]').onclick=draw;
    api('?id='+encodeURIComponent(q.id)).then(({events})=>{const log=el('[data-log]');if(open===q.id&&log)log.innerHTML=events.map(e=>`<li><span>${esc(e.actor)} ${ACTIONS[e.action]||esc(e.action)}${e.note?`: ${esc(e.note)}`:''}</span><time>${when(e.created_at)}</time></li>`).join('');}).catch(()=>{const log=el('[data-log]');if(open===q.id&&log)log.innerHTML='<li><span>تعذر تحميل السجل.</span></li>';});
    if(closed)return;
    const remember=()=>{typed[q.id]={reply:el('#iqReply').value,note:el('#iqNote')?.value||'',forward:!el('.iq-forward').hidden};};
    el('#iqReply').oninput=remember;el('#iqNote').oninput=remember;
    el('[data-reply]').onclick=()=>run(()=>api('/reply',{id:q.id,version:q.version,text:el('#iqReply').value}),q,'أُرسل الرد إلى المتدرب');
    if(el('[data-forward]'))el('[data-forward]').onclick=()=>{const box=el('.iq-forward');box.hidden=!box.hidden;el('[data-forward]').setAttribute('aria-expanded',String(!box.hidden));if(!box.hidden)el('#iqNote').focus();};
    el('[data-confirm]').onclick=()=>run(()=>api('/forward',{id:q.id,version:q.version,note:el('#iqNote').value}),q,drafted?'أُعيد السؤال إلى المحاضر':'حُوّل السؤال إلى المحاضر');
  }
  async function run(task,q,message){
    if(busy)return;busy=true;const error=host().querySelector('.lt-error'),buttons=[...host().querySelectorAll('.lt-actions button,[data-confirm]')],was=buttons.map(b=>b.disabled);error.textContent='';buttons.forEach(b=>b.disabled=true);
    try{keep(await task());delete typed[q.id];showToast(message);if(open===q.id){if(!TABS.find(t=>t[0]===tab)[2]().length)tab=TABS.find(t=>t[2]().length)?.[0]||'todo';draw();}}
    catch(e){console.error(e);if(error.isConnected){error.textContent=ERRORS[e.message]||'تعذر الحفظ. تحقق من الاتصال ثم حاول مرة أخرى.';buttons.forEach((b,i)=>b.disabled=was[i]);}}
    finally{busy=false;}
  }
  root.renderInquiriesPage=render;
  root.SulukeraInquiriesAdmin={load,count,tasks,show(id){tab=id;open=null;navTo('inquiries',null);}};
})(window);
