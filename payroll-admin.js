/* Supervisor pay page: hours of the month × the supervisor's rate, what was paid and what is left. Hours come from the hours page unchanged. */
(root=>{'use strict';
  const V=f=>{try{return f();}catch{return undefined;}},esc=v=>escapeHtml(v),host=()=>document.getElementById('payrollContent');
  const api=(path='',body)=>secureAdminExamRequest('/admin/payroll'+path,body?{method:'POST',body:JSON.stringify(body)}:{});
  const ERRORS={FORBIDDEN:'المستحقات متاحة للإدارة الكاملة فقط.',INVALID_RATE:'اكتب سعر الساعة رقمًا أكبر من صفر.',INVALID_MONTH:'اختر شهرًا صحيحًا.',INVALID_AMOUNT:'اكتب مبلغًا أكبر من صفر.',INVALID_DATE:'اختر تاريخ سداد صحيحًا، وليس بعد اليوم.',INVALID_NOTE:'الملاحظة أطول من 300 حرف.',RATE_MISSING:'حدد سعر الساعة لهذا الشهر أولًا.',MORE_THAN_DUE:'المبلغ أكبر من المتبقي لهذا الشهر. قد يكون شخص آخر سجّل سدادًا، حدّث الصفحة.',INVALID_REASON:'اكتب سبب الإلغاء.',PAYMENT_NOT_FOUND:'هذا السداد ملغى أو غير موجود.',LECTURER_NOT_FOUND:'لم يعد حساب هذا المشرف موجودًا.'};
  const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Riyadh'}),thisMonth=()=>today().slice(0,7);
  const shift=(m,n)=>{const [y,k]=m.split('-').map(Number);return new Date(Date.UTC(y,k-1+n,1)).toISOString().slice(0,7);};
  const monthName=m=>new Intl.DateTimeFormat('ar-SA-u-nu-latn-ca-gregory',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(m+'-01T00:00:00Z'));
  const dayName=d=>new Intl.DateTimeFormat('ar-SA-u-nu-latn-ca-gregory',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z'));
  const num=n=>new Intl.NumberFormat('en-US',{maximumFractionDigits:2}).format(n),money=n=>`${num(n)} ريال`,round=n=>Math.round(n*100)/100;
  let data=null,loading=null,month='',open=null,busy=false;

  // ── calculation
  const rateFor=(rates,id,m)=>rates.filter(r=>r.lecturer===id&&r.from_month<=m).sort((a,b)=>b.from_month.localeCompare(a.from_month))[0]?.rate??null;
  function account(state,row,m){
    const hours=round(row.total),rate=rateFor(state.rates,row.id,m),due=rate===null?null:Math.round(Math.round(hours*100)*Math.round(rate*100)/100)/100;
    const paid=round(state.payments.filter(p=>p.lecturer===row.id&&p.month===m&&!p.voided_at).reduce((n,p)=>n+p.amount,0));
    return {id:row.id,name:row.name,month:m,hours,office:round(row.office),rate,due,paid,left:due===null?0:round(due-paid)};
  }
  const accounts=m=>lecturerHoursRows(m).map(r=>account(data,r,m));
  // Months count only from the first rate, so what was settled before this page never appears as a debt.
  function late(before=thisMonth()){
    const first=(data?.rates||[]).map(r=>r.from_month).sort()[0],out=[];if(!first)return out;
    for(let m=first;m<before;m=shift(m,1))out.push(...accounts(m).filter(a=>a.left>0));
    return out;
  }

  function load(force){
    if(typeof adminProfile==='function'&&adminProfile()!=='full')return Promise.resolve();
    if(data&&!force)return Promise.resolve();if(loading)return loading;
    return loading=api().then(keep).finally(()=>{loading=null;});
  }
  const keep=result=>{data=result;document.querySelectorAll('[data-payroll-tasks]').forEach(el=>{el.innerHTML=tasks();});root.paintInquiryBadge?.();};
  const count=()=>data?new Set(late().map(a=>a.id)).size:0;
  function tasks(){
    if(!data)return '';const list=late(),people=new Set(list.map(a=>a.id)).size;if(!people)return '';
    return `<button type="button" class="ah-task is-warn" onclick="SulukeraPayroll.show('${list[0].month}')"><b>${people}</b><span><strong>مستحقات مشرفين لم تُسدد</strong><small>المتبقي ${money(round(list.reduce((n,a)=>n+a.left,0)))} عن ${esc([...new Set(list.map(a=>a.month))].map(monthName).join('، '))}</small></span></button>`;
  }

  async function render(){
    if(!host())return;open=null;month=month||thisMonth();
    host().innerHTML='<section class="ah-panel"><p role="status">جاري تحميل المستحقات…</p></section>';
    try{await load(true);list();}catch(e){console.error(e);host().innerHTML=`<section class="ah-panel"><p role="alert">تعذر تحميل المستحقات. ${esc(ERRORS[e.message]||'تحقق من الاتصال.')}</p><button type="button" class="btn" onclick="renderPayroll()">إعادة المحاولة</button></section>`;}
  }
  const state=a=>a.rate===null?['حدد سعر الساعة','iq-late']:!a.hours&&!a.paid?['لا ساعات','']:a.left<0?[`مدفوع زيادة ${money(-a.left)}`,'iq-late']:a.left===0?['مسدد','py-ok']:a.paid?[`المتبقي ${money(a.left)}`,'iq-late']:['لم يُسدد','iq-late'];
  function list(){
    open=null;const all=accounts(month),shown=all.filter(a=>a.hours||a.paid).sort((a,b)=>(b.left>0)-(a.left>0)||(b.due||0)-(a.due||0)||a.name.localeCompare(b.name,'ar')),idle=all.filter(a=>!a.hours&&!a.paid),sum=k=>round(all.reduce((n,a)=>n+(a[k]||0),0)),noRate=shown.filter(a=>a.rate===null).length,old=late(month);
    const row=a=>{const [label,tone]=state(a);return `<button type="button" class="lt-row" data-open="${esc(a.id)}"><span><strong>${esc(a.name)}</strong><small>${num(a.hours)} ساعة${a.office?` (منها ${num(a.office)} مكتبية)`:''}${a.rate===null?'':` × ${money(a.rate)}`}</small></span><span class="py-sum"><strong>${a.due===null?'':money(a.due)}</strong><small class="${tone}">${label}</small></span></button>`;};
    host().innerHTML=`<div class="lt"><header class="lt-head"><p>ساعات الشهر من صفحة «ساعات المشرفين» مضروبة في سعر كل مشرف. الصفحة تسجّل السداد فقط ولا تحوّل أي مبلغ.</p><div><button type="button" class="btn" data-export>تنزيل كشف الشهر</button></div></header>
      <div class="ov-periods py-month"><div><strong>${monthName(month)}</strong><button type="button" data-step="-1">الشهر السابق</button><button type="button" data-step="1" ${month>=thisMonth()?'disabled':''}>الشهر التالي</button></div></div>
      ${month===thisMonth()?'<p class="ov-note py-plain">الشهر لم ينتهِ بعد، والمبالغ تزيد مع كل محاضرة جديدة.</p>':''}
      ${old.length?`<div class="lt-note"><p>متبقٍ من أشهر سابقة: ${esc(old.map(a=>`${a.name}، ${monthName(a.month)}، ${money(a.left)}`).join('؛ '))}.</p></div>`:''}
      <section class="ah-panel py-totals">${[['المستحق','due'],['المدفوع','paid']].map(([l,k])=>`<div><span>${l}</span><strong>${money(sum(k))}</strong></div>`).join('')}<div><span>المتبقي</span><strong>${money(round(all.reduce((n,a)=>n+Math.max(0,a.left),0)))}</strong></div></section>
      ${noRate?`<p class="ov-note py-plain">${noRate===1?'مشرف واحد بلا سعر، ولا يدخل':noRate===2?'مشرفان بلا سعر، ولا يدخلان':`${noRate} مشرفين بلا سعر، ولا يدخلون`} في المجموع.</p>`:''}
      <section class="ah-panel lt-list">${shown.map(row).join('')||'<p class="ah-empty">لا توجد ساعات مسجلة في هذا الشهر.</p>'}</section>
      ${idle.length?`<details class="py-idle"><summary>مشرفون بلا ساعات هذا الشهر (${idle.length})</summary><section class="ah-panel lt-list">${idle.map(row).join('')}</section></details>`:''}</div>`;
    host().querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>{month=shift(month,Number(b.dataset.step));list();});
    host().querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>view(b.dataset.open));
    host().querySelector('[data-export]').onclick=()=>exportMonth(shown);
  }
  function exportMonth(items){
    if(!items.length)return showToast('لا توجد ساعات في هذا الشهر');
    const csv=v=>typeof v==='number'?v:SulukeraOverview._test.csv(v),lines=[['المشرف','الساعات','سعر الساعة','المستحق','المدفوع','المتبقي'],...items.map(a=>[a.name,a.hours,a.rate??'بلا سعر',a.due??'',a.paid,a.due===null?'':a.left])];
    const url=URL.createObjectURL(new Blob(['\ufeff'+lines.map(l=>l.map(csv).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'})),link=document.createElement('a');link.href=url;link.download=`مستحقات-المشرفين-${month}.csv`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function view(id){
    const row=lecturerHoursRows(month).find(r=>r.id===id);if(!row)return list();
    open=id;const a=account(data,row,month),rates=data.rates.filter(r=>r.lecturer===id).sort((x,y)=>y.from_month.localeCompare(x.from_month)),payments=data.payments.filter(p=>p.lecturer===id),payId=crypto.randomUUID();
    const field=(label,input)=>`<div class="form-group"><label>${label}${input}</label></div>`;
    host().innerHTML=`<div class="lt fu-view"><button type="button" class="ah-link" data-back>كل المشرفين</button>
      <section class="ah-panel lt-form"><h3>${esc(a.name)}</h3><p class="ov-note">${monthName(month)}</p>
        <div class="py-totals"><div><span>الساعات</span><strong>${num(a.hours)}</strong></div><div><span>المستحق</span><strong>${a.due===null?'بلا سعر':money(a.due)}</strong></div><div><span>المدفوع</span><strong>${money(a.paid)}</strong></div><div><span>${a.left<0?'مدفوع زيادة':'المتبقي'}</span><strong>${money(Math.abs(a.left))}</strong></div></div>
        ${a.left<0?'<p class="ov-note">تغيّرت الساعات أو السعر بعد السداد، فصار المدفوع أكثر من المستحق.</p>':''}
        ${a.left>0?`<form data-pay><h4>تسجيل سداد</h4><div class="lt-two">${field('المبلغ (ريال)',`<input name="amount" type="number" inputmode="decimal" min="0.01" step="0.01" max="${a.left}" value="${a.left}" required>`)}${field('تاريخ السداد',`<input name="paidOn" type="date" max="${today()}" value="${today()}" required>`)}</div>${field('ملاحظة (اختياري)','<input name="note" maxlength="300" placeholder="مثال: رقم الحوالة">')}<p class="lt-error" role="alert"></p><div class="lt-actions"><button class="btn btn-primary">تسجيل السداد</button></div></form>`:''}
      </section>
      <section class="ah-panel lt-form"><form data-rate><h4>سعر الساعة</h4><p class="ov-note">السعر الجديد يبدأ من الشهر الذي تختاره، وما قبله يبقى على سعره.</p><div class="lt-two">${field('السعر (ريال)',`<input name="rate" type="number" inputmode="decimal" min="0.01" step="0.01" value="${a.rate??''}" required>`)}${field('يبدأ من شهر',`<input name="month" type="month" value="${month}" required>`)}</div><p class="lt-error" role="alert"></p><div class="lt-actions"><button class="btn ${a.rate===null?'btn-primary':''}">حفظ السعر</button></div></form>
        ${rates.length?`<ol class="lt-log">${rates.map(r=>`<li><span>${money(r.rate)} من ${monthName(r.from_month)}</span><button type="button" class="ah-link" data-unrate="${r.from_month}">حذف</button></li>`).join('')}</ol>`:''}</section>
      ${payments.length?`<section class="ah-panel lt-form"><h4>سجل السداد</h4><ol class="lt-log">${payments.map(p=>`<li><span class="${p.voided_at?'py-void':''}">${money(p.amount)} عن ${monthName(p.month)}<small>${dayName(p.paid_on)}، ${num(p.hours)} ساعة × ${money(p.rate)}، سجّله ${esc(p.actor)}${p.note?`، ${esc(p.note)}`:''}${p.voided_at?`، أُلغي: ${esc(p.void_reason)}`:''}</small></span>${p.voided_at?'':`<button type="button" class="ah-link" data-void="${esc(p.id)}">إلغاء</button>`}</li>`).join('')}</ol></section>`:''}</div>`;
    const el=x=>host().querySelector(x);el('[data-back]').onclick=list;
    async function send(path,body,message,box){
      if(busy)return;busy=true;if(box)box.textContent='';
      try{keep(await api(path,body));showToast(message);if(open===id)view(id);}
      catch(e){console.error(e);const text=ERRORS[e.message]||'تعذر الحفظ. تحقق من الاتصال ثم حاول مرة أخرى.';if(box?.isConnected)box.textContent=text;else showToast(text);}
      finally{busy=false;}
    }
    if(el('[data-pay]'))el('[data-pay]').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);send('/pay',{id:payId,lecturer:id,month:a.month,hours:a.hours,amount:Number(f.get('amount')),paidOn:f.get('paidOn'),note:f.get('note')},'سُجّل السداد',e.target.querySelector('.lt-error'));};
    el('[data-rate]').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);send('/rate',{lecturer:id,month:f.get('month'),rate:Number(f.get('rate'))},'حُفظ السعر',e.target.querySelector('.lt-error'));};
    // First press asks, second press deletes.
    host().querySelectorAll('[data-unrate]').forEach(b=>b.onclick=()=>{if(!b.dataset.sure){b.dataset.sure='1';b.textContent='تأكيد الحذف';return;}send('/rate',{lecturer:id,month:b.dataset.unrate,rate:null},'حُذف السعر');});
    host().querySelectorAll('[data-void]').forEach(b=>b.onclick=()=>{
      const form=document.createElement('form');form.className='py-voiding';form.innerHTML='<label>سبب إلغاء هذا السداد<input name="reason" maxlength="300" required></label><p class="lt-error" role="alert"></p><div class="lt-actions"><button class="btn btn-danger">إلغاء السداد</button><button type="button" class="btn" data-keep>تراجع</button></div>';
      b.hidden=true;b.closest('li').after(form);form.elements.reason.focus();
      form.querySelector('[data-keep]').onclick=()=>{form.remove();b.hidden=false;b.focus();};
      form.onsubmit=e=>{e.preventDefault();send('/void',{id:b.dataset.void,reason:form.elements.reason.value},'أُلغي السداد',form.querySelector('.lt-error'));};
    });
    root.scrollTo?.(0,0);
  }
  root.renderPayroll=render;
  root.SulukeraPayroll={load,count,tasks,show(m){month=m;navTo('payroll',null);},_test:{rateFor,account}};
})(typeof window==='undefined'?globalThis:window);
