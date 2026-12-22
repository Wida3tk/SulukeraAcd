/* Trainee inquiries: a question about a course, one approved answer, and one clarification. The academy decides who prepares the answer. */
(root=>{'use strict';
  const KINDS={content:'المحتوى العلمي',homework:'الواجب',access:'الرابط أو التسجيل',other:'أمر آخر'};
  const ERRORS={INVALID_KIND:'اختر نوع الاستفسار.',INVALID_LECTURE:'اختر المحاضرة.',INVALID_QUESTION:'اكتب سؤالك بوضوح، بحد أقصى 1500 حرف.',ALREADY_ASKED:'أرسلت هذا السؤال من قبل، وهو قيد المتابعة.',TOO_MANY_OPEN:'لديك 3 استفسارات قيد المتابعة. يمكنك إرسال استفسار جديد بعد الرد على أحدها.',CLARIFICATION_USED:'طلبت توضيحًا على هذا الاستفسار من قبل. أرسل استفسارًا جديدًا إذا بقي لديك سؤال.',SUBJECT_ACCESS_DENIED:'هذا المقرر غير مرتبط بحسابك حاليًا.'};
  const esc=v=>escapeHtml(v),host=()=>document.getElementById('mainContent'),arg=v=>`'${String(v??'').replace(/[\\']/g,'\\$&')}'`;
  const when=v=>new Intl.DateTimeFormat('ar-SA-u-nu-latn-ca-gregory',{weekday:'long',day:'numeric',month:'long',timeZone:'Asia/Riyadh'}).format(new Date(v));
  const message=e=>ERRORS[e.message]||'تعذر الإرسال. تحقق من الاتصال ثم حاول مرة أخرى، ونصك محفوظ في الصفحة.';
  let owner=null,list=null,loadedAt=0,loading=null,typed={},opened=new Set();
  const own=()=>{if(owner!==currentUser){owner=currentUser;list=null;loadedAt=0;loading=null;typed={};opened=new Set();}return list||[];};
  const post=async(path,body)=>{const user=currentUser,data=await secureExamRequest('/inquiries'+path,{method:'POST',body:JSON.stringify(body)});own();if(user===currentUser&&data.inquiries){list=data.inquiries;loadedAt=Date.now();}return data;};
  function load(force){
    own();if(!force&&list&&Date.now()-loadedAt<60000)return Promise.resolve(list);if(loading)return loading;
    const user=currentUser,job=secureExamRequest('/inquiries').then(data=>{if(user===currentUser&&loading===job){list=data.inquiries||[];loadedAt=Date.now();}return list||[];}).finally(()=>{if(loading===job)loading=null;});
    return loading=job;
  }
  const button=(text,call,cls='')=>`<button type="button" class="cin-btn ${cls}" onclick="${esc(call)}">${text}</button>`;
  const said=(title,text,at,cls='')=>`<div class="inq-said ${cls}"><b>${title}</b><p>${esc(text)}</p><time>${when(at)}</time></div>`;
  function item(q,course){
    if(q.unread)opened.add(q.id);
    const about=[course?q.subjectName:'',KINDS[q.kind],q.lecture?`المحاضرة ${q.lecture}`:''].filter(Boolean).map(esc).join('، ');
    return `<details class="inq-item" data-inq="${esc(q.id)}" ${opened.has(q.id)?'open':''}><summary><span class="cin-row-text"><strong>${esc(q.question)}</strong><small>${about}</small></span><span class="inq-state${q.answered?' is-done':''}">${q.answered?'تم الرد':'قيد المتابعة'}</span></summary>
      ${said('سؤالك',q.question,q.askedAt)}${q.reply?said('الرد',q.reply,q.repliedAt,'is-reply'):''}${q.clarification?said('طلبت توضيحًا',q.clarification,q.clarifiedAt):''}${q.finalReply?said('التوضيح',q.finalReply,q.finalRepliedAt,'is-reply'):''}
      ${q.answered?'':'<p class="inq-wait">وصلنا سؤالك، ويظهر الرد هنا خلال يومي عمل.</p>'}
      ${q.canClarify?`<form class="inq-form" onsubmit="SulukeraInquiries.clarify(event,${esc(arg(q.id))})"><label>لم تتضح الإجابة؟ اكتب ما تحتاج توضيحه<textarea rows="3" maxlength="1500" required oninput="SulukeraInquiries.keep(${esc(arg(q.id))},this.value)">${esc(typed[q.id]||'')}</textarea></label><small>يمكنك طلب التوضيح مرة واحدة لكل استفسار.</small><p class="inq-error" role="alert"></p><button class="cin-btn is-small">أحتاج توضيحًا</button></form>`:''}</details>`;
  }
  const rows=(items,course)=>items.map(q=>item(q,course)).join('');
  // An answer counts as read once its text is on the screen.
  function markSeen(box){for(const q of own())if(q.unread&&box.querySelector(`[data-inq="${CSS.escape(q.id)}"]`)){q.unread=false;post('/seen',{id:q.id}).catch(error=>console.warn('inquiry seen',error.message));}}
  function paint(){const box=host()?.querySelector('[data-inquiries]');if(!box||!list)return;const key=box.dataset.inquiries,items=own().filter(q=>!key||q.subjectKey===key);box.innerHTML=items.length?`${key?'<header><h2>استفساراتك</h2></header>':''}${rows(items,!key)}`:key?'':'<p class="cin-empty">لا توجد استفسارات بعد. افتح المقرر واضغط «عندي استفسار».</p>';markSeen(box);}
  function section(key){load().then(paint).catch(error=>{console.warn('inquiries',error.message);const box=host()?.querySelector('[data-inquiries]');if(box&&!box.dataset.inquiries)box.innerHTML='<p class="cin-empty" role="alert">تعذر تحميل استفساراتك. حاول مرة أخرى بعد قليل.</p>';});if(list)queueMicrotask(paint);return `<section class="cin-section inq-list" data-inquiries="${esc(key)}"></section>`;}
  function ask(key){
    const subject=dbData.subjects?.[key]||{},t=typed['new:'+key]||{};own();
    host().innerHTML=`<div class="cin-page inq-page"><button type="button" class="inq-back" onclick="${esc(`SulukeraCinema.course(${arg(key)})`)}">رجوع إلى المقرر</button><h1 class="cin-title">عندي استفسار</h1><p class="cin-sub">${esc(subject.name||'')}</p>
      <div class="inq-guide"><h2>قبل أن تكتب</h2><ul><li>اكتب سؤالًا واحدًا في كل استفسار، واذكر المحاضرة والجزء الذي تسأل عنه.</li><li>يصل سؤالك إلى إدارة الأكاديمية، ونرد عليك هنا خلال يومي عمل، من الأحد إلى الخميس.</li><li>مراجعة الدرجة وتأجيل الاختبار لهما نموذج خاص في <button type="button" onclick="SulukeraCinema.go('requests')">الطلبات</button>.</li></ul></div>
      <form class="inq-form" onsubmit="SulukeraInquiries.send(event,${esc(arg(key))})"><div class="inq-two"><label>نوع الاستفسار<select name="kind" required><option value="">اختر النوع</option>${Object.entries(KINDS).map(([k,v])=>`<option value="${k}" ${t.kind===k?'selected':''}>${v}</option>`).join('')}</select></label>
      <label>المحاضرة<select name="lecture"><option value="">المقرر بشكل عام</option>${[1,2,3,4].map(n=>`<option ${String(t.lecture)===String(n)?'selected':''} value="${n}">المحاضرة ${n}</option>`).join('')}</select></label></div>
      <label>سؤالك<textarea name="question" rows="7" minlength="10" maxlength="1500" required placeholder="مثال: في المحاضرة الثانية، ما الفرق بين التعزيز السلبي والعقاب؟">${esc(t.question||'')}</textarea></label><p class="inq-error" role="alert"></p><button class="cin-btn is-main">إرسال الاستفسار</button></form></div>`;
    const form=host().querySelector('.inq-form');form.oninput=()=>{typed['new:'+key]=Object.fromEntries(new FormData(form));};
    root.scrollTo(0,0);
  }
  async function submit(event,task){
    event.preventDefault();const form=event.target,send=form.querySelector('button:last-of-type'),error=form.querySelector('.inq-error');if(send.disabled)return;send.disabled=true;error.textContent='';
    try{await task(form);}catch(e){console.error('inquiry',e.message);if(form.isConnected)error.textContent=message(e);}finally{send.disabled=false;}
  }
  const send=(event,key)=>submit(event,async form=>{
    const data=Object.fromEntries(new FormData(form));await post('',{subjectKey:key,...data});delete typed['new:'+key];
    if(!form.isConnected)return;if(list?.[0])opened.add(list[0].id);toast('وصلنا استفسارك، ويظهر الرد في صفحة المقرر');SulukeraCinema.course(key);setTimeout(()=>host()?.querySelector('[data-inquiries]')?.scrollIntoView({block:'center'}),60);
  });
  const clarify=(event,id)=>submit(event,async form=>{await post('/clarify',{id,text:form.querySelector('textarea').value});delete typed[id];opened.add(id);if(form.isConnected)paint();toast('وصلنا طلب التوضيح');});
  function all(){host().innerHTML=`<div class="cin-page inq-page"><h1 class="cin-title">استفساراتي</h1><p class="cin-sub">ترسل الاستفسار من صفحة المقرر، ويظهر الرد هنا وهناك.</p>${section('')}</div>`;root.scrollTo(0,0);}
  const alerts=()=>own().filter(q=>q.unread).slice(0,3);
  root.SulukeraInquiries={load,section,ask,send,clarify,all,alerts,button:key=>button('عندي استفسار',`SulukeraInquiries.ask(${arg(key)})`),keep:(id,value)=>{typed[id]=value;}};
})(window);
