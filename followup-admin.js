/* Trainee follow-up page: who needs a call, why, and what was agreed. The worker decides the states; this page only shows them. */
(root=>{'use strict';
  const esc=v=>escapeHtml(v),host=()=>document.getElementById('traineeFollowupContent');
  const api=(path='',body)=>secureAdminExamRequest('/admin/followup'+path,body?{method:'POST',body:JSON.stringify(body)}:{});
  const ERRORS={FORBIDDEN:'هذه الصفحة ليست ضمن صلاحيات حسابك.',INVALID_NOTE:'اكتب ما تم في المتابعة، بحد أقصى 600 حرف.',STUDENT_NOT_FOUND:'لم يعد هذا المتدرب موجودًا.'};
  const when=v=>new Intl.DateTimeFormat('ar-SA-u-nu-latn-ca-gregory',{day:'numeric',month:'long',timeZone:'Asia/Riyadh'}).format(new Date(v));
  const many=(n,one,two,few,lots)=>n===1?one:n===2?two:n<=10?`${n} ${few}`:`${n} ${lots}`;
  let data=null,loadedAt=0,loading=null,tab='',batch='',search='',open=null,typed={},busy=false;
  const TABS=[['need','يحتاجون متابعة',t=>t.level!=='ok'&&!t.handled],['handled','تمت متابعتهم',t=>t.level!=='ok'&&t.handled],['ok','منتظمون',t=>t.level==='ok']];
  const all=()=>data?.trainees||[],inBatch=()=>all().filter(t=>!batch||t.batch===batch),find=()=>{const q=search.trim().toLowerCase();return inBatch().filter(t=>!q||[t.name,students.find(s=>s._fbKey===t.key)?.id].join(' ').toLowerCase().includes(q));};
  function load(force){
    if(!force&&data&&Date.now()-loadedAt<600000)return Promise.resolve();if(loading)return loading;
    return loading=api().then(result=>{data=result;loadedAt=Date.now();summary();}).finally(()=>{loading=null;});
  }
  const need=()=>all().filter(TABS[0][2]),count=()=>need().length;
  function tasks(){
    const list=need(),high=list.filter(t=>t.level==='high').length;
    return list.length?`<button type="button" class="ah-task is-${high?'danger':'warn'}" onclick="SulukeraFollowup.show()"><b>${list.length}</b><span><strong>متدربون يحتاجون متابعة</strong><small>${high?`${many(high,'واحد حالته عاجلة','اثنان حالتهما عاجلة','حالاتهم عاجلة','حالاتهم عاجلة')}: `:''}${esc(list.slice(0,3).map(t=>t.name).join('، '))}${list.length>3?'، وغيرهم':''}</small></span></button>`:'';
  }
  function summary(){document.querySelectorAll('[data-followup-tasks]').forEach(el=>{el.innerHTML=tasks();});root.paintInquiryBadge?.();}
  const reasons=t=>[...t.exams.map(n=>`لا توجد نتيجة لاختبار ${n}`),...t.failing.map(n=>`لم يُجتز ${n}`),
    t.absent&&many(t.absent,'غياب محاضرة','غياب محاضرتين','محاضرات غياب','محاضرة غياب'),t.homework&&many(t.homework,'واجب لم يُسلَّم','واجبان لم يُسلَّما','واجبات لم تُسلَّم','واجبًا لم يُسلَّم'),t.discussions&&many(t.discussions,'مناقشة لم تُكتب','مناقشتان لم تُكتبا','مناقشات لم تُكتب','مناقشة لم تُكتب'),
    ...t.low.map(c=>`مجموع ${c.name} حتى الآن ${c.percent}%`),t.failed.length&&`${t.failed.length===1?'مقرر سابق لم يُجتز':'مقررات سابقة لم تُجتز'}: ${t.failed.map(f=>f.name).join('، ')}`].filter(Boolean);
  async function render(){
    if(!host())return;if(open&&typed[open])return;
    open=null;host().innerHTML='<section class="ah-panel"><p role="status">جاري فحص الحضور والواجبات والدرجات…</p></section>';
    try{await load(true);}catch(e){console.error(e);host().innerHTML=`<section class="ah-panel"><p role="alert">تعذر تحميل المتابعة. ${esc(ERRORS[e.message]||'تحقق من الاتصال.')}</p><button type="button" class="btn" onclick="renderTraineeFollowup()">إعادة المحاولة</button></section>`;return;}
    if(batch&&!all().some(t=>t.batch===batch))batch='';if(!tab)tab='need';draw();
  }
  const FIELD={attend:'الحضور',hw:'الواجب',disc:'المناقشة'};
  function gapsMarkup(){
    const gaps=(data.gaps||[]).filter(g=>!batch||g.batch===batch);if(!gaps.length)return '';
    const missing=gaps.filter(g=>g.field!=='review'),review=gaps.filter(g=>g.field==='review'),waiting=review.reduce((n,g)=>n+g.count,0),groups=new Map();
    for(const g of missing){const k=`${g.subject}، ${g.batch}، المحاضرة ${g.week}`;groups.set(k,[...(groups.get(k)||[]),FIELD[g.field]]);}
    return `<details class="fu-gaps"><summary>${[missing.length?`${many(groups.size,'محاضرة لم يكتمل رصدها','محاضرتان لم يكتمل رصدهما','محاضرات لم يكتمل رصدها','محاضرة لم يكتمل رصدها')}`:'',waiting?many(waiting,'مناقشة تنتظر التصحيح','مناقشتان تنتظران التصحيح','مناقشات تنتظر التصحيح','مناقشة تنتظر التصحيح'):''].filter(Boolean).join('، و')}</summary>
      <p>هذا النقص من الرصد، فلا يُحسب على أي متدرب.</p><ul>${[...groups].map(([k,f])=>`<li>${esc(k)}: ${f.join('، ')}</li>`).join('')}${review.map(g=>`<li>${esc(g.subject)}، ${esc(g.batch)}، المحاضرة ${g.week}: ${many(g.count,'مناقشة تنتظر التصحيح','مناقشتان تنتظران التصحيح','مناقشات تنتظر التصحيح','مناقشة تنتظر التصحيح')}</li>`).join('')}</ul>
      <div class="lt-actions"><button type="button" class="btn" onclick="navTo('coursework',null)">المحاضرات والواجبات</button>${waiting?`<button type="button" class="btn" onclick="navTo('discussionreview',null)">رصد المناقشات</button>`:''}</div></details>`;
  }
  const rowMarkup=t=>{
    const why=reasons(t),note=t.notes[0];
    return `<button type="button" class="lt-row fu-row" data-open="${esc(t.key)}"><span><strong>${esc(t.name)}</strong><small>${esc(t.batch)}${t.courses.length?`، ${t.courses.map(c=>`${esc(c.name)}${c.percent===null?'':` ${c.percent}%`}`).join('، ')}`:''}</small>${why.length?`<small class="${t.level==='high'?'iq-late':'iq-state'}">${esc(why.slice(0,4).join('، '))}${why.length>4?'، وغيرها':''}</small>`:''}${note?`<small>آخر متابعة ${when(note.created_at)}، ${esc(note.actor)}: ${esc(note.note.length>90?note.note.slice(0,90)+'…':note.note)}</small>`:''}</span></button>`;
  };
  function listMarkup(){const rows=find().filter(TABS.find(t=>t[0]===tab)[2]);return rows.map(rowMarkup).join('')||`<p class="ah-empty">${search?'لا يوجد متدرب بهذا الاسم في هذه القائمة.':tab==='need'?'لا أحد يحتاج متابعة الآن.':'لا يوجد أحد هنا الآن.'}</p>`;}
  function draw(){
    open=null;const batches=[...new Set(all().map(t=>t.batch).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ar',{numeric:true}));
    host().innerHTML=`<div class="lt"><header class="lt-head"><p>الأهم أولًا. من تسجّل له متابعة ينتقل إلى «تمت متابعتهم»، ويعود إذا ظهر غياب أو تأخر جديد.</p></header>
      <div class="fu-tools"><label>الدفعة<select data-batch><option value="">كل الدفعات</option>${batches.map(b=>`<option ${b===batch?'selected':''} value="${esc(b)}">${esc(b)}</option>`).join('')}</select></label><label>بحث<input type="search" data-search placeholder="الاسم أو الرقم" value="${esc(search)}"></label></div>
      ${gapsMarkup()}
      <nav class="lt-tabs" aria-label="حالة المتابعة">${TABS.map(([id,label,test])=>`<button type="button" data-tab="${id}" ${id===tab?'aria-current="true"':''}>${label}<b>${inBatch().filter(test).length}</b></button>`).join('')}</nav>
      <section class="ah-panel lt-list" data-list>${listMarkup()}</section></div>`;
    const rows=()=>host().querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>view(all().find(t=>t.key===b.dataset.open)));
    host().querySelector('[data-batch]').onchange=e=>{batch=e.target.value;draw();};
    host().querySelector('[data-search]').oninput=e=>{search=e.target.value;host().querySelector('[data-list]').innerHTML=listMarkup();rows();};
    host().querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;draw();});rows();
  }
  const MISS={attend:'غياب',hw:'لم يُسلَّم',disc:'لم تُكتب'},STATE={none:'لا يوجد',upcoming:'لم يبدأ',open:'ما زال متاحًا',unrecorded:'لم يُرصد',review:'ينتظر التصحيح'};
  const cell=(f,c)=>c.state==='missed'?`<td class="is-miss">${MISS[f]}</td>`:c.state==='full'||c.state==='partial'?`<td>${c.score} من ${c.max}</td>`:`<td class="is-soft">${STATE[c.state]}</td>`;
  function courseMarkup(c){
    const exam={done:`الاختبار ${c.exam.score}`,missed:'لا توجد نتيجة اختبار بعد انتهاء موعده',postponed:'الاختبار مؤجل له',none:c.exam.date?`الاختبار ${when(c.exam.date+'T12:00:00+03:00')}`:'لم يُحدد موعد الاختبار'}[c.exam.state];
    return `<section class="fu-course"><h4>${esc(c.name)}</h4><p>${[c.percent===null?'لم تُرصد درجات كافية':`المجموع حتى الآن ${c.percent}%`,exam].map(esc).join('، ')}</p>${c.weeks.length?`<div class="fu-scroll"><table class="fu-table"><thead><tr><th>المحاضرة</th>${Object.values(FIELD).map(f=>`<th>${f}</th>`).join('')}</tr></thead><tbody>${c.weeks.map(w=>`<tr><th scope="row">${w.week}</th>${Object.keys(FIELD).map(f=>cell(f,w[f])).join('')}</tr>`).join('')}</tbody></table></div>`:'<p>لا توجد محاضرات منشورة لهذا المقرر.</p>'}</section>`;
  }
  function whatsapp(t,why){
    const phone=root.SulukeraWhatsApp?.phone(students.find(s=>s._fbKey===t.key)?.phone);if(!phone)return '';
    const text=`السلام عليكم ${t.name}، معكم إدارة أكاديمية سلوكيرا. نتواصل معكم للاطمئنان على سير المقررات ومساعدتكم في استكمال المطلوب${why.length?`: ${why.slice(0,4).join('، ')}`:''}.`;
    return `<a class="btn" href="https://wa.me/${phone}?text=${encodeURIComponent(text)}" target="_blank" rel="noopener noreferrer">فتح واتساب برسالة جاهزة</a>`;
  }
  function view(t){
    open=t.key;const why=reasons(t),index=students.findIndex(s=>s._fbKey===t.key);
    host().innerHTML=`<div class="lt fu-view"><button type="button" class="ah-link" data-back>كل المتدربين</button><section class="ah-panel lt-form"><h3>${esc(t.name)}</h3><p class="ov-note">${esc([t.batch,index>=0?students[index].id:''].filter(Boolean).join('، '))}</p>
      ${why.length?`<ul class="fu-why ${t.level==='high'?'iq-late':''}">${why.map(w=>`<li>${esc(w)}</li>`).join('')}</ul>`:'<p>لا يوجد غياب أو تأخر.</p>'}
      <div class="lt-actions">${whatsapp(t,why)}${index>=0?`<button type="button" class="btn" data-profile>سجل المتدرب</button>`:''}</div>
      ${t.courses.map(courseMarkup).join('')}
      <div class="form-group"><label for="fuNote">ماذا تم في المتابعة؟ لا يراه المتدرب</label><textarea id="fuNote" rows="3" maxlength="600" placeholder="مثال: تم الاتصال، وسيُسلَّم الواجب يوم الخميس">${esc(typed[t.key]||'')}</textarea></div><p class="lt-error" role="alert"></p><div class="lt-actions"><button type="button" class="btn btn-primary" data-save>حفظ المتابعة</button></div>
      ${t.notes.length?`<h4>المتابعات السابقة</h4><ol class="lt-log">${t.notes.map(n=>`<li><span>${esc(n.actor)}: ${esc(n.note)}</span><time>${when(n.created_at)}</time></li>`).join('')}</ol>`:''}</section></div>`;
    const el=x=>host().querySelector(x);el('[data-back]').onclick=draw;if(el('[data-profile]'))el('[data-profile]').onclick=()=>openStudentProfile(index);
    el('#fuNote').oninput=e=>{typed[t.key]=e.target.value;};
    el('[data-save]').onclick=async event=>{
      if(busy)return;busy=true;event.target.disabled=true;const error=el('.lt-error');error.textContent='';
      try{const {note}=await api('/note',{studentKey:t.key,note:el('#fuNote').value});delete typed[t.key];t.notes.unshift(note);t.handled=t.level!=='ok';summary();showToast('حُفظت المتابعة');if(open===t.key)draw();}
      catch(e){console.error(e);if(error.isConnected){error.textContent=ERRORS[e.message]||'تعذر الحفظ. تحقق من الاتصال ثم حاول مرة أخرى.';event.target.disabled=false;}}
      finally{busy=false;}
    };
    root.scrollTo(0,0);
  }
  root.renderTraineeFollowup=render;
  root.SulukeraFollowup={load,count,tasks,show(){tab='need';open=null;navTo('traineefollowup',null);}};
})(window);
