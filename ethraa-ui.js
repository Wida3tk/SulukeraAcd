/* Ethraa student experience. Answers and scoring stay on the server; this file renders and records. */
const ethraaState={data:null,view:'home',flow:null,editDate:false,winForm:false,filter:'all',session:null};
const ETH_VIEWS=[['home','ti-home','الرئيسية'],['exams','ti-target-arrow','الاختبارات التجريبية'],['cards','ti-cards','بطاقات المراجعة'],['sessions','ti-player-play','الجلسات المسجلة'],['library','ti-books','الإعلانات والمصادر']];
const ETH_LETTERS='أبجدهو';
const ethEsc=value=>escapeHtml(value);
const ethText=value=>ethEsc(value).replace(/\n/g,'<br>');
const ethIcon=name=>`<i class="ti ${name}" aria-hidden="true"></i>`;
// Sessions and roadmap read in course order (oldest first); everything else arrives newest first.
const ethItems=kind=>{const list=(ethraaState.data?.items||[]).filter(item=>item.kind===kind);return ['session','roadmap'].includes(kind)?list.sort((x,y)=>(x.sortOrder||0)-(y.sortOrder||0)||String(x.createdAt).localeCompare(String(y.createdAt))):list;};
const ethDone=id=>(ethraaState.data?.progress?.done||[]).includes(id);
const ethCard=id=>(ethraaState.data?.progress?.cards||[]).find(card=>card.item_id===id);
const ethAttempts=id=>(ethraaState.data?.progress?.attempts||[]).filter(a=>!id||a.item_id===id);
const ethReduced=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const ethHost=()=>document.getElementById('mainContent');
const ethActive=()=>currentAppTab==='ethraa';
const ethDate=(value,opts={day:'numeric',month:'long',year:'numeric'})=>value?new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn',{...opts,timeZone:'Asia/Riyadh'}).format(new Date(value.length===10?value+'T12:00:00Z':value)):'';
const ethPlural=(n,one,two,few,many)=>n===1?one:n===2?two:n>=3&&n<=10?`${n} ${few}`:`${n} ${many}`;
const ethApi=(path,payload)=>secureExamRequest(path,payload===undefined?{}:{method:'POST',body:JSON.stringify(payload)});

// Called once after login: the tab appears only for members.
async function ethraaInitTab(){
  try{
    const {member}=await secureExamRequest('/student/ethraa/status');
    if(!member||document.querySelector('[data-ethraa-tab]'))return;
    const host=document.querySelector('#appTabs > div'),anchor=[...host.querySelectorAll('.app-tab')].find(b=>/'(requests|policies)'/.test(b.getAttribute('onclick')||''));
    const button=document.createElement('button');
    button.className='app-tab';button.dataset.ethraaTab='1';button.innerHTML='<i class="ti ti-diamond" aria-hidden="true"></i> إثراء';
    button.onclick=()=>switchAppTab('ethraa',button);
    host.insertBefore(button,anchor||null);
  }catch{}
}

async function renderStudentEthraa(){
  const host=ethHost(),user=currentUser;
  if(!ethraaState.data)host.innerHTML=`<div class="eth-state" role="status">${ethIcon('ti-diamond')}<span>جاري تجهيز مساحة إثراء…</span></div>`;
  try{
    const data=await ethApi('/student/ethraa');
    if(currentUser!==user||!ethActive())return;
    ethraaState.data=data;ethRender();
  }catch(error){
    if(currentUser===user&&ethActive()&&!ethraaState.data)host.innerHTML=`<div class="eth-state" role="alert">${ethIcon('ti-cloud-off')}<span>تعذر تحميل إثراء.</span><button class="eth-btn" onclick="renderStudentEthraa()">إعادة المحاولة</button></div>`;
  }
}
const ethRefresh=()=>ethApi('/student/ethraa').then(data=>{ethraaState.data=data;if(!ethraaState.flow)ethRender();}).catch(()=>{});

function ethRender(){
  const data=ethraaState.data;if(!data||!ethActive())return;
  if(!data.agreement.accepted)return ethRenderAgreement();
  const flow=ethraaState.flow;
  if(flow?.type==='dose')return ethRenderDose();
  if(flow?.type==='exam')return flow.result?ethRenderResult():ethRenderExam();
  if(flow?.type==='deck')return ethRenderDeck();
  const views={home:ethHome,exams:ethExams,cards:ethCards,sessions:ethSessions,library:ethLibrary};
  ethHost().innerHTML=`<div class="eth" dir="rtl">
    <nav class="eth-subnav" aria-label="أقسام إثراء">${ETH_VIEWS.map(([id,icon,label])=>`<button aria-current="${ethraaState.view===id?'page':'false'}" onclick="ethGoView('${id}')">${ethIcon(icon)}${label}${ethBadge(id)}</button>`).join('')}</nav>
    <div class="eth-view eth-in">${views[ethraaState.view]()}</div>
  </div>${ethraaState.session?ethSessionModal():''}`;
  if(ethraaState.session)document.getElementById('eth-modal-close')?.focus();
}
function ethGoView(view){if(!ETH_VIEWS.some(([id])=>id===view))return;ethraaState.view=view;ethraaState.flow=null;ethRender();window.scrollTo({top:0,behavior:ethReduced()?'auto':'smooth'});}
function ethBadge(view){
  const unread=ethItems('announcement').filter(a=>!ethDone(a.id)).length,due=(ethraaState.data.dose?.cards||[]).length;
  const n=view==='library'?unread:view==='cards'?due:0;
  return n?`<span class="eth-count">${n}</span>`:'';
}

/* ---------- Agreement ---------- */
function ethRenderAgreement(){
  const a=ethraaState.data.agreement;
  ethHost().innerHTML=`<div class="eth" dir="rtl"><section class="eth-agree eth-in">
    <span class="eth-agree-mark">${ethIcon('ti-diamond')}</span><span class="eth-eyebrow">مرحبًا بك في إثراء</span><h1>قبل أن نبدأ: اتفاقية العضوية</h1>
    <div class="eth-agree-text" tabindex="0">${ethText(a.text)}</div>
    <label class="eth-check"><input type="checkbox" onchange="document.getElementById('ethAgreeBtn').disabled=!this.checked"> قرأت الاتفاقية وأوافق على الالتزام بها</label>
    <button class="eth-btn primary lg" id="ethAgreeBtn" disabled onclick="ethAccept(this)">انضم إلى إثراء</button>
  </section></div>`;
}
async function ethAccept(button){
  button.disabled=true;button.textContent='جاري التفعيل…';
  try{ethraaState.data=await ethApi('/student/ethraa/agreement',{accept:true,version:ethraaState.data.agreement.version});ethCelebrate();ethRender();toast('أهلًا بك في إثراء');}
  catch(error){button.disabled=false;button.textContent='انضم إلى إثراء';toast(error.message||'تعذر الحفظ');}
}

/* ---------- Home ---------- */
function ethHome(){
  return `<div class="eth-row eth-r1">${ethMemberCard()}${ethCountdown()}</div>
    ${ethDoseCard()}
    ${ethJourney()}
    <div class="eth-row eth-r3">${ethContinueCard()}${ethExamsCard()}${ethNewsCard()}</div>
    ${ethWall()}`;
}
function ethMemberCard(){
  const d=ethraaState.data,c=d.card,s=d.stats,l=s.level,pct=l.to?Math.round((l.points-l.from)/(l.to-l.from)*100):100;
  return `<section class="eth-member" aria-label="بطاقة العضوية">
    <div class="eth-member-head"><span class="eth-badge">${ethIcon('ti-diamond')} عضو إثراء</span>${c.id?`<span class="eth-mono">ETH · ${ethEsc(c.id)}</span>`:''}</div>
    <div><h1>${ethEsc(c.name||'عضو إثراء')}</h1><div class="eth-member-sub">${[c.plan&&'خريج '+c.plan,c.batch&&'الدفعة '+c.batch,c.memberSince&&'عضو منذ '+ethDate(c.memberSince,{month:'long',year:'numeric'})].filter(Boolean).map(ethEsc).join(' · ')}</div></div>
    <div class="eth-member-foot">
      <div><small>أيام متتالية</small><b>${s.streak}</b></div><div><small>اختبارات تجريبية</small><b>${s.exams}</b></div><div><small>بطاقات متقنة</small><b>${s.mastered}</b></div>
      <div class="eth-level"><small><span>المستوى ${l.index} · ${ethEsc(l.name)}</span><span>${l.to?`${l.points} من ${l.to} نقطة`:'أعلى مستوى'}</span></small><div class="eth-meter" role="progressbar" aria-label="التقدم للمستوى التالي" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div></div>
    </div>
  </section>`;
}
function ethCountdown(){
  const d=ethraaState.data,p=d.profile;
  const date=ethraaState.editDate||!p.examDate?`<form class="eth-date-form" onsubmit="event.preventDefault();ethSaveDate(this)"><label for="ethExamDate">متى موعد اختبار الرخصة؟</label><div><input type="date" id="ethExamDate" value="${ethEsc(p.examDate)}" min="${d.day}" required><select id="ethExamType" aria-label="نوع الرخصة">${(d.licenses||[]).map(x=>`<option ${x===p.examType?'selected':''}>${ethEsc(x)}</option>`).join('')}</select></div><div class="eth-actions"><button class="eth-btn primary sm">حفظ الموعد</button>${p.examDate?'<button type="button" class="eth-btn ghost sm" onclick="ethraaState.editDate=false;ethRender()">إلغاء</button>':''}</div><small class="eth-muted">نستخدمه للعدّ التنازلي وترتيب جرعتك اليومية.</small></form>`
    :`<div class="eth-days"><b>${Math.max(0,p.daysLeft)}</b><span>${p.daysLeft>0?'يومًا على اختبارك':p.daysLeft===0?'اختبارك اليوم، بالتوفيق':'مرّ موعد اختبارك'} · ${ethDate(p.examDate,{day:'numeric',month:'long'})}${p.examType?' · '+ethEsc(p.examType):''}</span></div>`;
  return `<section class="eth-card eth-countdown">
    <div class="eth-head"><h2>اختبار الرخصة</h2>${p.examDate&&!ethraaState.editDate?'<button class="eth-link" onclick="ethraaState.editDate=true;ethRender()">تعديل الموعد</button>':''}</div>
    ${date}
    <div><div class="eth-ready-line"><strong>جاهزيتك ${d.readiness}%</strong><span>هدفك ${d.target}% · ${ethEsc(d.readinessLabel)}</span></div>
      <div class="eth-gauge" role="progressbar" aria-label="مؤشر الجاهزية" aria-valuenow="${d.readiness}" aria-valuemin="0" aria-valuemax="100"><i style="width:${d.readiness}%"></i><em style="right:${d.target}%" title="الهدف"></em></div></div>
    ${d.domains.length?`<div class="eth-domains">${d.domains.slice(0,4).map(x=>ethBar(x.domain,x.percent)).join('')}</div>`:'<p class="eth-muted">أكمل اختبارًا تجريبيًا لتظهر هنا قوتك في كل مجال.</p>'}
  </section>`;
}
async function ethSaveDate(form){
  const button=form.querySelector('button');button.disabled=true;
  try{const p=await ethApi('/student/ethraa/profile',{examDate:form.querySelector('#ethExamDate').value,examType:form.querySelector('#ethExamType').value});Object.assign(ethraaState.data.profile,p);ethraaState.editDate=false;ethRender();toast('تم حفظ موعد الاختبار');}
  catch(error){button.disabled=false;toast(error.message||'تعذر الحفظ');}
}
const ethBar=(label,percent)=>`<div class="eth-bar"><span>${ethEsc(label)}</span><div><i class="${percent<65?'low':''}" style="width:${percent}%"></i></div><b>${percent}%</b></div>`;

function ethDoseSteps(){
  const dose=ethraaState.data.dose,steps=[];
  if(dose.dailyQuestion)steps.push({id:'daily',icon:'ti-sun',label:'سؤال اليوم',done:Number.isInteger(dose.dailyQuestion.choice)});
  if(dose.cards.length)steps.push({id:'cards',icon:'ti-cards',label:ethPlural(dose.cards.length,'بطاقة للمراجعة','بطاقتان للمراجعة','بطاقات للمراجعة','بطاقة للمراجعة')});
  if(dose.questions.length)steps.push({id:'questions',icon:'ti-help-circle',label:`${dose.questions.length===1?'سؤال':'سؤالان'}${dose.focus?' في '+dose.focus:' للتدريب'}`});
  if(dose.tip)steps.push({id:'tip',icon:'ti-bulb',label:'نصيحة اليوم'});
  return steps;
}
function ethDoseCard(){
  const d=ethraaState.data,dose=d.dose,steps=ethDoseSteps(),minutes=Math.max(3,Math.round(dose.cards.length*.6+dose.questions.length+(dose.dailyQuestion?1:0)+(dose.tip?1:0)));
  if(!steps.length)return '';
  const week=[6,5,4,3,2,1,0].map(back=>{const t=Date.now()-back*864e5,key=SulukeraEthraa.riyadhDay(t);return {key,label:new Intl.DateTimeFormat('ar-SA',{weekday:'narrow',timeZone:'Asia/Riyadh'}).format(new Date(t)),on:d.week.includes(key),today:back===0};});
  return `<section class="eth-dose ${dose.completed?'done':''}">
    <div>
      <span class="eth-muted">${ethDate(d.day,{weekday:'long',day:'numeric',month:'long'})}</span>
      <h2>${dose.completed?'أنجزت جرعة اليوم':`جرعة اليوم · ${minutes} دقائق`}</h2>
      <div class="eth-muted">${dose.completed?'أحسنت، نراك غدًا. يمكنك مراجعة المزيد من البطاقات أو حل اختبار.':dose.focus?`مختارة لك لتقوية مجال ${ethEsc(dose.focus)}`:'خليط قصير يثبّت ما تعلمته'}</div>
      <div class="eth-steps">${steps.map(s=>`<span class="eth-step ${s.done||dose.completed?'ok':''}">${ethIcon(s.done||dose.completed?'ti-circle-check':s.icon)}${ethEsc(s.label)}</span>`).join('')}</div>
      <div class="eth-week" aria-label="نشاطك هذا الأسبوع">${week.map(w=>`<span class="${w.on?'on':''} ${w.today?'today':''}" title="${w.key}">${w.label}</span>`).join('')}<small>${d.stats.streak?`${ethPlural(d.stats.streak,'يوم متتالٍ','يومان متتاليان','أيام متتالية','يومًا متتاليًا')}، لا تقطع السلسلة`:'ابدأ سلسلتك اليوم'}</small></div>
    </div>
    <button class="eth-btn ${dose.completed?'':'primary'} lg" onclick="ethStartDose()">${dose.completed?'جرعة إضافية':'ابدأ الجرعة'} ${ethIcon('ti-arrow-left')}</button>
  </section>`;
}

function ethJourney(){
  const steps=ethItems('roadmap');if(!steps.length)return '';
  const doneCount=steps.filter(s=>ethDone(s.id)).length,current=steps.findIndex(s=>!ethDone(s.id));
  const W=1100,n=steps.length,x=i=>n===1?W/2:W-60-i*(W-120)/(n-1),y=i=>85+(n>2?(i%2?26:-26):0);
  const curve=pts=>pts.map((p,i)=>i?`C ${(pts[i-1][0]+p[0])/2} ${pts[i-1][1]}, ${(pts[i-1][0]+p[0])/2} ${p[1]}, ${p[0]} ${p[1]}`:`M ${p[0]} ${p[1]}`).join(' ');
  const pts=steps.map((_,i)=>[x(i),y(i)]),reached=current===-1?n-1:current;
  const wrap=t=>{const lines=[''];for(const w of String(t).split(' ')){if(lines.at(-1)&&(lines.at(-1)+' '+w).length>20)lines.push(w);else lines[lines.length-1]=(lines.at(-1)+' '+w).trim();}return lines.slice(0,2);};
  return `<section class="eth-card eth-journey">
    <div class="eth-head"><h2>طريقك إلى الرخصة</h2><span class="eth-muted">${doneCount===n?'أكملت كل المحطات':`المحطة ${reached+1} من ${n} · اضغط على المحطة عند إنجازها`}</span></div>
    <svg viewBox="0 0 ${W} 175" role="group" aria-label="خريطة الطريق: أنجزت ${doneCount} من ${n}">
      <path d="${curve(pts)}" class="eth-track"/>${reached>0?`<path d="${curve(pts.slice(0,reached+1))}" class="eth-track-done"/>`:''}
      ${steps.map((s,i)=>{const done=ethDone(s.id),now=i===current,X=x(i),Y=y(i),above=Y>85;return `<g class="eth-station ${done?'done':''} ${now?'now':''}" tabindex="0" role="button" aria-pressed="${done}" aria-label="${ethEsc(s.title)}${done?'، مكتملة':''}" onclick="ethToggleDone('${ethEsc(s.id)}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();ethToggleDone('${ethEsc(s.id)}')}">
        ${now?`<circle cx="${X}" cy="${Y}" r="22" class="ring"/><circle cx="${X}" cy="${Y}" r="9" class="core"/>`:`<circle cx="${X}" cy="${Y}" r="17" class="dot"/><text x="${X}" y="${Y+5}" class="mark">${done?'✓':i+1}</text>`}
        ${wrap(s.title).map((line,k)=>`<text x="${X}" y="${above?Y+44+k*16:Y-46+k*16}" class="lbl">${ethEsc(line)}</text>`).join('')}</g>`;}).join('')}
    </svg>
    ${current>=0&&steps[current].body?`<p class="eth-journey-note">${ethIcon('ti-map-pin')}<span><b>${ethEsc(steps[current].title)}:</b> ${ethEsc(steps[current].body)}</span></p>`:''}
  </section>`;
}

function ethContinueCard(){
  const sessions=ethItems('session'),next=sessions.filter(s=>!ethDone(s.id)).slice(0,2);
  return `<section class="eth-card"><div class="eth-head"><h2>${next.length?'تابع من حيث توقفت':'الجلسات المسجلة'}</h2><button class="eth-link" onclick="ethGoView('sessions')">كل الجلسات</button></div>
    ${next.length?next.map(s=>`<button class="eth-item" onclick="ethOpenSession('${ethEsc(s.id)}')"><span class="eth-thumb">${ethIcon('ti-player-play')}</span><span><b>${ethEsc(s.title)}</b><small>${ethEsc(s.data.group||'')}${s.data.minutes?` · ${s.data.minutes} دقيقة`:''}</small></span></button>`).join(''):`<p class="eth-muted">${sessions.length?'شاهدت كل الجلسات المتاحة.':'ستظهر الجلسات هنا فور نشرها.'}</p>`}
  </section>`;
}
const ethBest=id=>{const tries=ethAttempts(id).filter(a=>a.mode==='exam');return tries.length?Math.max(...tries.map(t=>t.percent)):null;};
function ethExamsCard(){
  const exams=ethItems('exam').slice(0,2);
  return `<section class="eth-card"><div class="eth-head"><h2>الاختبارات التجريبية</h2><button class="eth-link" onclick="ethGoView('exams')">الكل</button></div>
    ${exams.length?exams.map(e=>{const best=ethBest(e.id);return `<button class="eth-item" onclick="ethOpenExam('${ethEsc(e.id)}','exam')"><span class="eth-ic">${ethIcon('ti-target-arrow')}</span><span><b>${ethEsc(e.title)}</b><small>${best===null?`${e.data.count} سؤالًا · ${e.data.minutes} دقيقة`:`أفضل نتيجة ${best}%`}</small></span><span class="eth-pill ${best===null?'new':''}">${best===null?'جديد':'إعادة'}</span></button>`;}).join(''):'<p class="eth-muted">لا توجد اختبارات منشورة بعد.</p>'}
  </section>`;
}
function ethNewsCard(){
  const news=ethItems('announcement').slice(0,2);
  return `<section class="eth-card"><div class="eth-head"><h2>من فريق إثراء</h2><button class="eth-link" onclick="ethGoView('library')">كل الإعلانات</button></div>
    ${news.length?news.map(n=>`<button class="eth-item" onclick="ethraaState.filter='all';ethGoView('library')"><span class="eth-ic">${ethIcon(n.data.category==='tip'?'ti-bulb':n.data.category==='event'?'ti-calendar-event':'ti-speakerphone')}</span><span><b>${ethEsc(n.title)}</b><small>${ethDate(n.createdAt,{day:'numeric',month:'long'})}${ethDone(n.id)?'':' · جديد'}</small></span></button>`).join(''):'<p class="eth-muted">لا توجد إعلانات بعد.</p>'}
  </section>`;
}

function ethWall(){
  const d=ethraaState.data,wins=d.wins||[],mine=d.myWin,year=new Date().getFullYear();
  const form=ethraaState.winForm?`<form class="eth-win-form" onsubmit="event.preventDefault();ethSubmitWin(this)">
      <label>الرخصة<select name="license">${d.licenses.map(x=>`<option ${x===(mine?.license||d.profile.examType)?'selected':''}>${ethEsc(x)}</option>`).join('')}</select></label>
      <label>السنة<input name="year" type="number" min="2015" max="${year}" value="${mine?.year||year}" required></label>
      <label class="wide">نصيحتك لمن بعدك (اختياري)<textarea name="tip" maxlength="280" rows="2" placeholder="جملة قصيرة ساعدتك في النجاح">${ethEsc(mine?.tip||'')}</textarea></label>
      <div class="eth-actions wide"><button class="eth-btn primary sm">إرسال للمراجعة</button><button type="button" class="eth-btn ghost sm" onclick="ethraaState.winForm=false;ethRender()">إلغاء</button><small class="eth-muted">يظهر اسمك الأول والحرف الأول من اسم العائلة بعد موافقة فريق إثراء.</small></div></form>`:'';
  const status=mine?`<span class="eth-pill ${mine.status==='approved'?'ok':''}">${mine.status==='approved'?'نجاحك منشور على الجدار':mine.status==='pending'?'نجاحك بانتظار المراجعة':'لم يُنشر، تواصل مع فريق إثراء'}</span>`:'';
  return `<section class="eth-card eth-wall">
    <div class="eth-head"><div><h2>جدار الناجحين</h2><span class="eth-muted">خريجو سلوكيرا الذين حصلوا على الرخصة</span></div><div class="eth-actions">${status}${ethraaState.winForm?'':`<button class="eth-btn sm" onclick="ethraaState.winForm=true;ethRender()">${ethIcon('ti-confetti')} ${mine?'تعديل نجاحي':'نجحت في الرخصة؟ شاركنا'}</button>`}</div></div>
    ${form}
    ${wins.length?`<div class="eth-wins">${wins.map(w=>`<article class="eth-win"><div class="eth-win-who"><span class="eth-av">${ethEsc(w.name.slice(0,1))}</span><span><b>${ethEsc(w.name)}</b><small>${ethIcon('ti-rosette-discount-check')} ${ethEsc(w.license)} · ${w.year}</small></span></div>${w.tip?`<p>«${ethEsc(w.tip)}»</p>`:''}</article>`).join('')}</div>`:'<p class="eth-muted">كن أول من يزيّن الجدار.</p>'}
  </section>`;
}
async function ethSubmitWin(form){
  const f=new FormData(form),button=form.querySelector('button');button.disabled=true;
  try{ethraaState.data.myWin=await ethApi('/student/ethraa/win',{license:f.get('license'),year:Number(f.get('year')),tip:f.get('tip')});ethraaState.winForm=false;ethCelebrate();ethRender();toast('مبروك! أرسلنا نجاحك للمراجعة');}
  catch(error){button.disabled=false;toast(error.message||'تعذر الإرسال');}
}

/* ---------- Daily dose flow ---------- */
function ethStartDose(){
  const dose=ethraaState.data.dose,steps=ethDoseSteps();
  if(dose.completed)return ethStartDeck('due');
  const first=steps.find(s=>!s.done)||steps[0];
  ethraaState.flow={type:'dose',steps,step:first.id,cardIndex:0,flipped:false,qIndex:0,qResult:null,stats:{cards:0,correct:0}};
  ethRender();window.scrollTo({top:0});
}
function ethFlowBar(title,sub,{exit='ethExitFlow()',right='',exitLabel='إنهاء لاحقًا'}={}){
  return `<header class="eth-flowbar"><button class="eth-btn ghost sm" onclick="${exit}">${ethIcon('ti-x')} ${exitLabel}</button><div class="eth-flowtitle"><b>${title}</b><small>${sub}</small></div><span class="eth-flowright">${right}</span></header>`;
}
function ethExitFlow(){
  const flow=ethraaState.flow;
  if(flow?.type==='exam'&&!flow.result&&flow.answers.some(a=>a!==null)&&!confirm('ستفقد إجاباتك في هذه المحاولة. هل تريد الخروج؟'))return;
  clearInterval(ethTick.timer);ethraaState.flow=null;ethRender();ethRefresh();
}
function ethRenderDose(){
  const flow=ethraaState.flow,dose=ethraaState.data.dose,steps=flow.steps,stepIndex=steps.findIndex(s=>s.id===flow.step),finished=flow.step==='finish';
  const within=flow.step==='cards'?flow.cardIndex/Math.max(1,dose.cards.length):flow.step==='questions'?flow.qIndex/Math.max(1,dose.questions.length):0;
  const progress=finished?100:Math.round((stepIndex+within)/steps.length*100);
  let stage='';
  if(flow.step==='daily'){const q=dose.dailyQuestion,answered=Number.isInteger(q.choice);stage=ethQuestionStage('سؤال اليوم',q,answered?{choice:q.choice,answer:q.answer,correct:q.correct,explain:q.explain}:null,'ethDoseDaily');}
  if(flow.step==='cards')stage=ethFlipStage(dose.cards[flow.cardIndex],flow.flipped,`${flow.cardIndex+1} من ${dose.cards.length}`);
  if(flow.step==='questions')stage=ethQuestionStage(`سؤال ${flow.qIndex+1} من ${dose.questions.length}`,dose.questions[flow.qIndex],flow.qResult,'ethDosePractice');
  if(flow.step==='tip')stage=`<div class="eth-card eth-tip"><span class="eth-ic lg">${ethIcon('ti-bulb')}</span><span class="eth-eyebrow">نصيحة اليوم</span><h2>${ethEsc(dose.tip.title)}</h2><p>${ethText(dose.tip.body)}</p><button class="eth-btn primary lg" onclick="ethDoseFinish(this)">إنهاء الجرعة ${ethIcon('ti-check')}</button></div>`;
  if(finished)stage=`<div class="eth-card eth-finish"><span class="eth-ic lg ok">${ethIcon('ti-circle-check')}</span><h1>أنجزت جرعة اليوم</h1><p class="eth-muted">${[flow.stats.cards&&ethPlural(flow.stats.cards,'بطاقة','بطاقتان','بطاقات','بطاقة')+' راجعتها',flow.stats.correct&&`${flow.stats.correct} إجابة صحيحة`].filter(Boolean).join(' · ')||'خطوة اليوم محسوبة في سلسلتك'}</p><div class="eth-actions center"><button class="eth-btn primary" onclick="ethExitFlow()">العودة للرئيسية</button><button class="eth-btn" onclick="ethraaState.flow=null;ethGoView('exams')">حل اختبار تجريبي</button></div></div>`;
  ethHost().innerHTML=`<div class="eth" dir="rtl">${ethFlowBar('جرعة اليوم',finished?'اكتملت':`الخطوة ${stepIndex+1} من ${steps.length}`,{right:`<span class="eth-chip">${ethIcon('ti-flame')} ${ethraaState.data.stats.streak}</span>`,exitLabel:finished?'إغلاق':'إنهاء لاحقًا'})}
    <div class="eth-prog"><i style="width:${progress}%"></i></div>
    <div class="eth-dose-grid"><aside class="eth-rail">${steps.map((s,i)=>{const state=finished||i<stepIndex||(s.done&&i!==stepIndex)?'ok':i===stepIndex?'now':'';return `<div class="eth-rs ${state}">${ethIcon(state==='ok'?'ti-circle-check':s.icon)}<span>${ethEsc(s.label)}</span>${s.id==='cards'&&state==='now'?`<small>${flow.cardIndex} من ${dose.cards.length}</small>`:''}</div>`;}).join('')}
      ${flow.step==='cards'&&dose.cards.some(c=>c.status==='review')?'<div class="eth-why"><small>لماذا هذه البطاقات؟</small>موعد مراجعتها اليوم، ومنها بطاقات تعثّرت فيها سابقًا.</div>':''}</aside>
      <div class="eth-stage eth-in">${stage}</div></div></div>`;
  if(flow.step==='cards')ethBindFlip();
}
function ethQuestionStage(label,q,result,onPick){
  return `<div class="eth-card eth-qcard"><div class="eth-qmeta"><span>${label}</span><span class="eth-chip">${ethEsc(q.domain)}</span></div><p class="eth-q">${ethText(q.q)}</p>
    ${ethOptions(q.options,{chosen:result?.choice,answer:result?.answer,onPick:result?'':onPick})}
    ${result?ethFeedback(result.correct,result.explain)+`<div class="eth-actions end"><button class="eth-btn primary" onclick="ethDoseNext()">متابعة ${ethIcon('ti-arrow-left')}</button></div>`:''}</div>`;
}
function ethOptions(options,{chosen,answer,onPick}){
  const revealed=Number.isInteger(answer);
  return `<div class="eth-opts" role="radiogroup">${options.map((o,i)=>{const cls=revealed?(i===answer?'ok':i===chosen?'no':''):i===chosen?'sel':'';return `<button role="radio" aria-checked="${i===chosen}" class="eth-opt ${cls}" ${onPick?`onclick="${onPick}(${i},this)"`:'disabled'}><span class="eth-l">${ETH_LETTERS[i]}</span><span>${ethEsc(o)}</span>${revealed&&i===chosen?'<small>إجابتك</small>':''}</button>`;}).join('')}</div>`;
}
const ethFeedback=(correct,explain)=>`<div class="eth-fb ${correct?'ok':'no'}" role="status">${ethIcon(correct?'ti-circle-check':'ti-info-circle')}<div><b>${correct?'إجابة صحيحة':'ليست هذه المرة، والآن تعرفها'}</b>${explain?`<p>${ethText(explain)}</p>`:''}</div></div>`;
const ethLock=button=>button.closest('.eth-opts').querySelectorAll('button').forEach(b=>b.disabled=true);
async function ethDoseDaily(choice,button){
  ethLock(button);
  try{const r=await ethApi('/student/ethraa/daily',{choice});Object.assign(ethraaState.data.dose.dailyQuestion,r);if(r.correct)ethraaState.flow.stats.correct++;}
  catch(error){toast(error.message||'تعذر الحفظ');}
  ethRenderDose();
}
async function ethDosePractice(choice,button){
  const flow=ethraaState.flow,q=ethraaState.data.dose.questions[flow.qIndex];ethLock(button);
  try{const r=await ethApi('/student/ethraa/practice',{itemId:q.itemId,index:q.index,choice});flow.qResult={...r,choice};if(r.correct)flow.stats.correct++;}
  catch(error){toast(error.message||'تعذر الحفظ');}
  ethRenderDose();
}
function ethDoseNext(){
  const flow=ethraaState.flow,dose=ethraaState.data.dose;
  if(flow.step==='questions'&&flow.qIndex<dose.questions.length-1){flow.qIndex++;flow.qResult=null;return ethRenderDose();}
  const next=flow.steps[flow.steps.findIndex(s=>s.id===flow.step)+1];
  if(!next)return ethDoseFinish();
  Object.assign(flow,{step:next.id,cardIndex:0,flipped:false,qIndex:0,qResult:null});ethRenderDose();
}
async function ethDoseFinish(button){
  if(button)button.disabled=true;
  try{await ethApi('/student/ethraa/dose/complete',{});ethraaState.data.dose.completed=true;}catch{}
  ethraaState.flow.step='finish';ethCelebrate();ethRenderDose();
  ethApi('/student/ethraa').then(d=>{ethraaState.data=d;}).catch(()=>{});
}

/* ---------- Flip cards (dose and deck) ---------- */
function ethFlipStage(card,flipped,counter){
  if(!card)return '';
  const tab=flipped?'':'tabindex="-1"';
  return `<div class="eth-flip-wrap"><button class="eth-flip ${flipped?'flipped':''}" id="ethFlip" aria-label="${flipped?'الوجه الخلفي للبطاقة':'اضغط لقلب البطاقة'}" onclick="ethFlip()">
      <span class="eth-face front"><small>${ethEsc(card.domain||'مصطلح')} · ${counter}${card.personal?' · من أخطائك':''}</small><strong>${ethEsc(card.front)}</strong><em>اضغط أو مسافة لقلب البطاقة</em></span>
      <span class="eth-face back"><small>${ethEsc(card.front)}</small><span class="eth-back">${ethText(card.back)}</span>${card.example?`<span class="eth-ex">${ethText(card.example)}</span>`:''}</span>
    </button></div>
    <div class="eth-judge ${flipped?'show':''}" aria-hidden="${!flipped}">
      <button class="eth-btn again" ${tab} onclick="ethGrade('again')">${ethIcon('ti-rotate')} أعدها اليوم <kbd>1</kbd></button>
      <button class="eth-btn good" ${tab} onclick="ethGrade('good')">${ethIcon('ti-check')} عرفتها <kbd>2</kbd></button>
      <button class="eth-btn easy" ${tab} onclick="ethGrade('easy')">${ethIcon('ti-bolt')} سهلة جدًا <kbd>3</kbd></button>
    </div><p class="eth-muted center">«عرفتها» تعود بعد أيام · «سهلة جدًا» تبتعد أكثر · «أعدها اليوم» تعود بعد قليل</p>`;
}
function ethFlip(){
  const flow=ethraaState.flow;if(!flow)return;flow.flipped=!flow.flipped;
  document.getElementById('ethFlip')?.classList.toggle('flipped',flow.flipped);
  const judge=document.querySelector('.eth-judge');if(!judge)return;
  judge.classList.toggle('show',flow.flipped);judge.setAttribute('aria-hidden',String(!flow.flipped));judge.querySelectorAll('button').forEach(b=>b.tabIndex=flow.flipped?0:-1);
}
function ethBindFlip(){
  const el=document.getElementById('ethFlip');if(!el)return;let x0=null;
  el.addEventListener('pointerdown',e=>{x0=e.clientX;});
  el.addEventListener('pointerup',e=>{if(x0===null)return;const dx=e.clientX-x0;x0=null;if(Math.abs(dx)>70&&ethraaState.flow?.flipped){e.preventDefault();ethGrade(dx>0?'good':'again');}});
}
async function ethGrade(result){
  const flow=ethraaState.flow;if(!flow||!flow.flipped||flow.busy)return;
  const list=flow.type==='deck'?flow.list:ethraaState.data.dose.cards,card=list[flow.cardIndex];if(!card)return;
  flow.busy=true;document.getElementById('ethFlip')?.classList.add(result==='again'?'out-left':'out-right');
  try{
    const saved=await ethApi('/student/ethraa/card',{itemId:card.id,result}),cards=ethraaState.data.progress.cards,existing=cards.find(c=>c.item_id===card.id);
    existing?Object.assign(existing,saved):cards.push({item_id:card.id,...saved});
    flow.stats.cards++;if(result!=='again')flow.stats.known=(flow.stats.known||0)+1;flow.cardIndex++;flow.flipped=false;
  }catch(error){toast(error.message||'تعذر الحفظ');document.getElementById('ethFlip')?.classList.remove('out-left','out-right');}
  flow.busy=false;
  setTimeout(()=>{if(ethraaState.flow!==flow)return;if(flow.type==='dose'&&flow.cardIndex>=list.length)return ethDoseNext();flow.type==='deck'?ethRenderDeck():ethRenderDose();},ethReduced()?0:220);
}
// Published cards plus the student's own saved questions (those arrive in the dose payload when due).
function ethDeckCards(){
  const published=ethItems('card').map(c=>({id:c.id,...c.data}));
  return [...published,...(ethraaState.data.dose.cards||[]).filter(c=>c.personal)];
}
function ethStartDeck(mode,id){
  const cards=ethDeckCards();
  const list=mode==='due'?cards.filter(c=>SulukeraEthraa.isDue(ethCard(c.id))):mode==='weak'?cards.filter(c=>ethCard(c.id)?.status==='review'):mode==='one'?cards.filter(c=>c.id===id):[...cards];
  if(mode!=='one')list.sort(()=>Math.random()-.5);
  if(!list.length)return toast(mode==='due'?'لا توجد بطاقات مستحقة الآن، أحسنت':'لا توجد بطاقات هنا الآن');
  ethraaState.flow={type:'deck',list,cardIndex:0,flipped:false,stats:{cards:0,known:0}};ethRender();window.scrollTo({top:0});
}
function ethRenderDeck(){
  const flow=ethraaState.flow,card=flow.list[flow.cardIndex];
  if(!card){
    if(flow.stats.cards&&flow.stats.known>=flow.stats.cards/2)ethCelebrate(.5);
    ethHost().innerHTML=`<div class="eth" dir="rtl"><div class="eth-card eth-finish eth-in"><span class="eth-ic lg ok">${ethIcon('ti-cards')}</span><h1>راجعت ${ethPlural(flow.stats.cards,'بطاقة','بطاقتين','بطاقات','بطاقة')}</h1><p class="eth-muted">عرفت ${flow.stats.known||0}، والباقي يعود إليك قريبًا لتثبيته.</p><div class="eth-actions center"><button class="eth-btn primary" onclick="ethraaState.flow=null;ethGoView('cards')">العودة للبطاقات</button><button class="eth-btn" onclick="ethraaState.flow=null;ethGoView('home')">الرئيسية</button></div></div></div>`;
    return;
  }
  ethHost().innerHTML=`<div class="eth" dir="rtl">${ethFlowBar('بطاقات المراجعة',`${flow.cardIndex+1} من ${flow.list.length}`,{exit:"ethraaState.flow=null;ethGoView('cards')",exitLabel:'إغلاق',right:`<span class="eth-chip">${ethIcon('ti-check')} ${flow.stats.known||0}</span>`})}<div class="eth-prog"><i style="width:${flow.cardIndex/flow.list.length*100}%"></i></div><div class="eth-stage solo eth-in">${ethFlipStage(card,flow.flipped,`${flow.cardIndex+1} من ${flow.list.length}`)}</div></div>`;
  ethBindFlip();
}

/* ---------- Mock exams ---------- */
function ethExams(){
  const exams=ethItems('exam'),history=ethAttempts().filter(a=>a.mode==='exam');
  if(!exams.length)return ethEmpty('ti-target-arrow','لا توجد اختبارات تجريبية بعد','سننبهك فور نشر اختبار جديد.');
  return `${history.length>1?`<section class="eth-card"><div class="eth-head"><h2>تطور درجاتك</h2><span class="eth-muted">الخط المتقطع هو هدفك ${ethraaState.data.target}%</span></div>${ethSpark(history.map(a=>a.percent))}</section>`:''}
  <div class="eth-list">${exams.map(e=>{const tries=ethAttempts(e.id),best=ethBest(e.id);return `<article class="eth-card eth-exam-row">
    <span class="eth-score-sm ${best!==null&&best>=ethraaState.data.target?'ok':''}">${best===null?ethIcon('ti-target-arrow'):best+'%'}</span>
    <div><h3>${ethEsc(e.title)}</h3><p class="eth-muted">${e.data.count} سؤالًا · ${e.data.minutes} دقيقة${tries.length?` · ${ethPlural(tries.length,'محاولة','محاولتان','محاولات','محاولة')}`:''}${e.cohortAvg!=null?` · متوسط الدفعة ${e.cohortAvg}%`:''}</p>${e.body?`<p class="eth-muted">${ethEsc(e.body)}</p>`:''}<div class="eth-chips">${e.data.domains.map(d=>`<span class="eth-chip">${ethEsc(d)}</span>`).join('')}</div></div>
    <div class="eth-actions col"><button class="eth-btn primary" onclick="ethOpenExam('${ethEsc(e.id)}','exam')">${ethIcon('ti-clock')} وضع الاختبار</button><button class="eth-btn" onclick="ethOpenExam('${ethEsc(e.id)}','practice')">${ethIcon('ti-leaf')} تدريب بلا وقت</button></div>
  </article>`;}).join('')}</div>`;
}
function ethSpark(values){
  const w=600,h=110,step=values.length>1?w/(values.length-1):w,Y=v=>(h-v/100*h).toFixed(1),pts=values.map((v,i)=>`${(i*step).toFixed(1)},${Y(v)}`).join(' '),goal=Y(ethraaState.data.target);
  return `<svg class="eth-spark" viewBox="-8 -10 ${w+16} ${h+20}" preserveAspectRatio="none" role="img" aria-label="درجاتك: ${values.join('، ')}"><line x1="0" x2="${w}" y1="${goal}" y2="${goal}" class="goal"/><polyline points="${pts}"/>${values.map((v,i)=>`<circle cx="${(i*step).toFixed(1)}" cy="${Y(v)}" r="5"><title>${v}%</title></circle>`).join('')}</svg>`;
}
async function ethOpenExam(id,mode){
  try{
    const paper=await ethApi('/student/ethraa/exam/'+encodeURIComponent(id));
    ethraaState.flow={type:'exam',id,mode,item:paper.item,questions:paper.questions,answers:Array(paper.questions.length).fill(null),flags:new Set(),index:0,started:Date.now(),result:null};
    ethRender();window.scrollTo({top:0});
  }catch(error){toast(error.message||'تعذر فتح الاختبار');}
}
const ethLeft=f=>f.item.data.minutes*60-Math.floor((Date.now()-f.started)/1000);
const ethClock=left=>`${String(Math.floor(Math.max(0,left)/60)).padStart(2,'0')}:${String(Math.max(0,left)%60).padStart(2,'0')}`;
function ethTick(){
  clearInterval(ethTick.timer);const f=ethraaState.flow;if(f?.type!=='exam'||f.mode!=='exam'||f.result)return;
  ethTick.timer=setInterval(()=>{
    if(ethraaState.flow!==f||f.result||!ethActive()){clearInterval(ethTick.timer);return;}
    const left=ethLeft(f),el=document.getElementById('ethTimer');
    if(left<=0){clearInterval(ethTick.timer);toast('انتهى الوقت، تم تسليم إجاباتك');ethSubmitExam(true);return;}
    if(el){el.lastChild.textContent=' '+ethClock(left);el.classList.toggle('urgent',left<=60);}
  },1000);
}
function ethRenderExam(){
  const f=ethraaState.flow,q=f.questions[f.index],total=f.questions.length,answered=f.answers.filter(a=>a!==null).length,flagged=f.flags.has(f.index);
  const timer=f.mode==='exam'?`<span class="eth-timer ${ethLeft(f)<=60?'urgent':''}" id="ethTimer">${ethIcon('ti-clock')}<span> ${ethClock(ethLeft(f))}</span></span>`:`<span class="eth-chip">${ethIcon('ti-leaf')} بلا وقت</span>`;
  ethHost().innerHTML=`<div class="eth" dir="rtl">${ethFlowBar(ethEsc(f.item.title),`${f.mode==='exam'?'وضع الاختبار':'وضع التدريب'} · ${answered} من ${total} مُجاب`,{right:timer,exitLabel:'خروج'})}
    <div class="eth-prog"><i style="width:${answered/total*100}%"></i></div>
    <div class="eth-exam-grid">
      <section class="eth-card eth-qcard" aria-labelledby="ethQ">
        <div class="eth-qmeta"><span>سؤال ${f.index+1} من ${total}</span><span class="eth-chip">${ethEsc(q.domain)}</span><button class="eth-flag ${flagged?'on':''}" aria-pressed="${flagged}" onclick="ethToggleFlag()">${ethIcon('ti-flag')} ${flagged?'معلّم للمراجعة':'علّم للمراجعة'}</button></div>
        <p class="eth-q" id="ethQ">${ethText(q.q)}</p>
        <div class="eth-opts" role="radiogroup" aria-labelledby="ethQ">${q.options.map((o,i)=>`<button role="radio" aria-checked="${f.answers[f.index]===i}" class="eth-opt ${f.answers[f.index]===i?'sel':''}" onclick="ethChoose(${i})"><span class="eth-l">${ETH_LETTERS[i]}</span><span>${ethEsc(o)}</span><kbd>${i+1}</kbd></button>`).join('')}</div>
        <div class="eth-actions between"><button class="eth-btn" ${f.index===0?'disabled':''} onclick="ethGo(${f.index-1})">${ethIcon('ti-arrow-right')} السابق</button>${f.index<total-1?`<button class="eth-btn primary" onclick="ethGo(${f.index+1})">التالي ${ethIcon('ti-arrow-left')}</button>`:`<button class="eth-btn dark" onclick="ethSubmitExam()">تسليم الاختبار</button>`}</div>
      </section>
      <aside class="eth-card eth-map"><h3>خريطة الأسئلة</h3><div class="eth-map-grid">${f.questions.map((_,i)=>`<button class="${i===f.index?'cur':''} ${f.answers[i]!==null?'ans':''} ${f.flags.has(i)?'flag':''}" aria-label="سؤال ${i+1}${f.answers[i]!==null?'، مُجاب':''}${f.flags.has(i)?'، معلّم':''}" onclick="ethGo(${i})">${i+1}</button>`).join('')}</div>
        <div class="eth-legend"><span><i class="ans"></i> مُجاب</span><span><i></i> لم يُجب</span><span><i class="flag"></i> معلّم للمراجعة · ${f.flags.size}</span></div>
        <button class="eth-btn dark block" onclick="ethSubmitExam()">تسليم الاختبار</button><p class="eth-muted center small">الأرقام 1–6 للاختيار · الأسهم للتنقل · F للتعليم</p></aside>
    </div></div>`;
  ethTick();
}
function ethChoose(i){
  const f=ethraaState.flow;f.answers[f.index]=i;ethRenderExam();
  if(f.index<f.questions.length-1)setTimeout(()=>{if(ethraaState.flow===f&&!f.result&&f.answers[f.index]===i)ethGo(f.index+1);},ethReduced()?0:350);
}
function ethGo(i){const f=ethraaState.flow;if(f?.type!=='exam'||f.result||i<0||i>=f.questions.length)return;f.index=i;ethRenderExam();}
function ethToggleFlag(){const f=ethraaState.flow;f.flags.has(f.index)?f.flags.delete(f.index):f.flags.add(f.index);ethRenderExam();}
async function ethSubmitExam(force){
  const f=ethraaState.flow;if(f?.type!=='exam'||f.result||f.submitting)return;
  const blank=f.answers.filter(a=>a===null).length;
  if(!force&&blank&&!confirm(`لديك ${ethPlural(blank,'سؤال','سؤالان','أسئلة','سؤالًا')} بلا إجابة. هل تريد التسليم الآن؟`))return;
  f.submitting=true;clearInterval(ethTick.timer);
  try{
    f.result=await ethApi(`/student/ethraa/exam/${encodeURIComponent(f.id)}/submit`,{answers:f.answers,mode:f.mode,seconds:Math.round((Date.now()-f.started)/1000)});
    f.filter=f.result.correct<f.result.total?'wrong':'all';f.saved=new Set();ethRenderResult();window.scrollTo({top:0});
    if(f.result.percent>=ethraaState.data.target)ethCelebrate();
    ethApi('/student/ethraa').then(d=>{ethraaState.data=d;}).catch(()=>{});
  }catch(error){f.submitting=false;toast(error.message||'تعذر التسليم، حاول مرة أخرى');ethTick();}
}
function ethRenderResult(){
  const f=ethraaState.flow,r=f.result,target=ethraaState.data.target,diff=r.previous===null?null:r.percent-r.previous;
  const headline=r.percent>=target?(r.previous!==null&&r.previous<target?'تجاوزت الهدف لأول مرة':'فوق الهدف، استمر'):diff>0?'تحسّن واضح عن محاولتك السابقة':r.percent>=60?'قريب من الهدف، ركّز على المجال الأضعف':'كل محاولة تعلّمك شيئًا جديدًا';
  const rows=r.questions.map((q,i)=>({q,i,rv:r.review[i]})).filter(({rv})=>f.filter==='all'||(f.filter==='wrong'?!rv.correct:rv.correct));
  const wrongCount=r.review.filter(x=>!x.correct).length;
  ethHost().innerHTML=`<div class="eth" dir="rtl">${ethFlowBar(ethEsc(f.item.title),'النتيجة',{exit:"ethraaState.flow=null;ethGoView('exams')",exitLabel:'إغلاق'})}
  <section class="eth-card eth-result eth-in">
    <div class="eth-score" style="--p:${r.percent}"><div><b>${r.percent}%</b><small>${r.correct} من ${r.total}</small></div></div>
    <div><h1>${headline}</h1><p class="eth-muted">${r.percent>=target?'نتيجتك فوق الهدف. حافظ على هذا المستوى في الاختبارات القادمة.':`الهدف ${target}%. التفسيرات بالأسفل أسرع طريق للوصول إليه.`}</p>
      <div class="eth-domains">${Object.entries(r.domains).map(([d,v])=>ethBar(d,Math.round(v.correct/v.total*100))).join('')}</div></div>
    <dl class="eth-cmp"><div><dt>محاولتك السابقة</dt><dd>${r.previous===null?'—':r.previous+'%'}</dd></div><div><dt>الفرق</dt><dd class="${diff>0?'up':diff<0?'down':''}">${diff===null?'—':(diff>0?'+':'')+diff}</dd></div><div><dt>متوسط الدفعة</dt><dd>${r.cohortAvg===null?'—':r.cohortAvg+'%'}</dd></div><div><dt>الوقت</dt><dd>${Math.max(1,Math.round(r.seconds/60))} دقيقة</dd></div></dl>
  </section>
  <div class="eth-actions center"><button class="eth-btn primary" onclick="ethOpenExam('${ethEsc(f.id)}','${f.mode}')">${ethIcon('ti-refresh')} محاولة جديدة</button><button class="eth-btn" onclick="ethraaState.flow=null;ethGoView('exams')">العودة للاختبارات</button></div>
  <div class="eth-head mt"><h2>راجع إجاباتك</h2><div class="eth-seg">${[['wrong',`الخاطئة · ${wrongCount}`],['right','الصحيحة'],['all','الكل']].map(([id,l])=>`<button aria-pressed="${f.filter===id}" onclick="ethraaState.flow.filter='${id}';ethRenderResult()">${l}</button>`).join('')}</div></div>
  ${rows.map(({q,i,rv})=>`<article class="eth-card eth-rv ${rv.correct?'ok':'no'}">
    <div class="eth-rv-head"><span class="eth-pill ${rv.correct?'ok':'no'}">${ethIcon(rv.correct?'ti-check':'ti-x')} ${rv.correct?'صحيح':rv.chosen===null?'بلا إجابة':'خطأ'}</span><b>السؤال ${i+1} · ${ethEsc(q.domain)}</b>${rv.correct?'':`<button class="eth-btn sm" ${f.saved.has(i)?'disabled':''} onclick="ethSaveQuestion(${i},this)">${ethIcon(f.saved.has(i)?'ti-check':'ti-cards')} ${f.saved.has(i)?'أضيف لبطاقاتك':'أضفه لبطاقاتي'}</button>`}</div>
    <p>${ethText(q.q)}</p>
    <div class="eth-rv-opts">${q.options.map((o,k)=>k===rv.answer||k===rv.chosen?`<div class="eth-opt ${k===rv.answer?'ok':'no'}"><span class="eth-l">${ETH_LETTERS[k]}</span><span>${ethEsc(o)}${k===rv.chosen?' <small>(إجابتك)</small>':''}</span></div>`:'').join('')}</div>
    ${rv.explain?`<div class="eth-why-box">${ethIcon('ti-bulb')}<span>${ethText(rv.explain)}</span></div>`:''}
  </article>`).join('')||`<p class="eth-muted center">${f.filter==='wrong'?'لا أخطاء في هذه المحاولة':'لا توجد أسئلة هنا'}</p>`}</div>`;
}
async function ethSaveQuestion(index,button){
  const f=ethraaState.flow;button.disabled=true;
  try{await ethApi('/student/ethraa/save-question',{itemId:f.id,index});f.saved.add(index);ethRenderResult();toast('أضيف السؤال لبطاقاتك، وسيظهر في جرعتك');}
  catch(error){button.disabled=false;toast(error.message||'تعذر الحفظ');}
}

/* ---------- Cards view ---------- */
function ethCards(){
  const cards=ethDeckCards();if(!cards.length)return ethEmpty('ti-cards','لا توجد بطاقات مراجعة بعد','ستظهر البطاقات هنا فور نشرها، ويمكنك إضافة أخطائك من نتائج الاختبارات.');
  const prog=c=>ethCard(c.id),due=cards.filter(c=>SulukeraEthraa.isDue(prog(c))),weak=cards.filter(c=>prog(c)?.status==='review'),mastered=cards.filter(c=>SulukeraEthraa.mastered(prog(c))).length;
  const boxes=[0,1,2,3,4,5].map(b=>cards.filter(c=>(prog(c)?.box||0)===b).length),max=Math.max(1,...boxes),pct=Math.round(mastered/cards.length*100);
  return `<section class="eth-card eth-deckhead"><div class="eth-score sm" style="--p:${pct}"><div><b>${pct}%</b><small>إتقان</small></div></div>
    <div><h2>${mastered} من ${cards.length} بطاقة متقنة</h2><p class="eth-muted">التكرار المتباعد: كل بطاقة تعرفها تبتعد مراجعتها (يوم، 3، 7، 14، 30)، وما تتعثر فيه يعود إليك اليوم.</p>
      <div class="eth-boxes" aria-label="توزيع البطاقات حسب المستوى">${boxes.map((n,b)=>`<span><i style="height:${Math.max(4,n/max*48)}px" class="b${b}"></i><small>${b===0?'جديدة':'م'+b}</small><b>${n}</b></span>`).join('')}</div></div></section>
  <div class="eth-actions wrap"><button class="eth-btn primary lg" onclick="ethStartDeck('due')">${ethIcon('ti-sun')} مراجعة اليوم <b class="eth-n">${due.length}</b></button><button class="eth-btn lg" onclick="ethStartDeck('weak')">${ethIcon('ti-pin')} بطاقاتي الصعبة <b class="eth-n">${weak.length}</b></button><button class="eth-btn lg" onclick="ethStartDeck('all')">${ethIcon('ti-arrows-shuffle')} كل البطاقات <b class="eth-n">${cards.length}</b></button></div>
  <div class="eth-cardgrid">${cards.map(c=>{const p=prog(c);return `<button class="eth-mini b${p?.box||0}" onclick="ethStartDeck('one','${ethEsc(c.id)}')"><b>${ethEsc(c.front)}</b><small>${c.personal?ethIcon('ti-bookmark')+' من أخطائي · ':''}${!p||!p.reviews?'جديدة':SulukeraEthraa.mastered(p)?'متقنة':p.status==='review'?'للمراجعة':'المستوى '+p.box}</small></button>`;}).join('')}</div>`;
}

/* ---------- Sessions ---------- */
function ethSessions(){
  const sessions=ethItems('session');if(!sessions.length)return ethEmpty('ti-player-play','لا توجد جلسات مسجلة بعد','ستُضاف الجلسات الدراسية هنا.');
  const groups=[...new Set(sessions.map(s=>s.data.group||'جلسات'))],done=sessions.filter(s=>ethDone(s.id)).length;
  return `<section class="eth-card"><div class="eth-head"><h2>شاهدت ${done} من ${sessions.length} جلسة</h2></div><div class="eth-meter light"><i style="width:${done/sessions.length*100}%"></i></div></section>
  ${groups.map(g=>{const list=sessions.filter(s=>(s.data.group||'جلسات')===g);return `<section class="eth-group"><h3>${ethEsc(g)} <small>${list.filter(s=>ethDone(s.id)).length}/${list.length}</small></h3><div class="eth-sgrid">${list.map((s,i)=>`<article class="eth-card eth-session ${ethDone(s.id)?'seen':''}"><button class="eth-thumb lg" onclick="ethOpenSession('${ethEsc(s.id)}')" aria-label="تشغيل ${ethEsc(s.title)}">${ethIcon(ethDone(s.id)?'ti-check':'ti-player-play')}<small>${String(i+1).padStart(2,'0')}</small></button><div><b>${ethEsc(s.title)}</b><small class="eth-muted">${s.data.minutes?s.data.minutes+' دقيقة':''}${s.data.slidesUrl?' · مع العرض':''}</small></div><button class="eth-watch ${ethDone(s.id)?'on':''}" aria-pressed="${ethDone(s.id)}" onclick="ethToggleDone('${ethEsc(s.id)}',this)">${ethDone(s.id)?ethIcon('ti-check')+' شاهدتها':'علّمها كمشاهدة'}</button></article>`).join('')}</div></section>`;}).join('')}`;
}
function ethOpenSession(id){ethraaState.session=id;ethRender();}
function ethCloseSession(){ethraaState.session=null;ethRender();}
function ethSessionModal(){
  const s=ethItems('session').find(x=>x.id===ethraaState.session);if(!s)return '';
  const embed=SulukeraEthraa.embedUrl(s.data.videoUrl);
  return `<div class="eth-modal" role="dialog" aria-modal="true" aria-labelledby="ethModalTitle" onclick="if(event.target===this)ethCloseSession()"><div class="eth-modal-box">
    <header class="eth-head"><h2 id="ethModalTitle">${ethEsc(s.title)}</h2><button id="eth-modal-close" class="eth-btn ghost sm" onclick="ethCloseSession()" aria-label="إغلاق">${ethIcon('ti-x')}</button></header>
    ${embed?`<div class="eth-video"><iframe src="${ethEsc(embed)}" title="${ethEsc(s.title)}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`:`<a class="eth-btn primary lg" href="${ethEsc(s.data.videoUrl)}" target="_blank" rel="noopener noreferrer">${ethIcon('ti-player-play')} مشاهدة الجلسة</a>`}
    ${s.body?`<p>${ethText(s.body)}</p>`:''}
    <div class="eth-actions">${s.data.slidesUrl?`<a class="eth-btn" href="${ethEsc(s.data.slidesUrl)}" target="_blank" rel="noopener noreferrer">${ethIcon('ti-presentation')} عرض الجلسة</a>`:''}<button class="eth-btn ${ethDone(s.id)?'':'primary'}" onclick="ethToggleDone('${ethEsc(s.id)}',this)">${ethDone(s.id)?ethIcon('ti-check')+' شاهدتها':'أنهيت المشاهدة'}</button></div>
  </div></div>`;
}
async function ethToggleDone(id,button){
  const done=!ethDone(id);if(button)button.disabled=true;
  try{
    await ethApi('/student/ethraa/done',{itemId:id,done});
    const list=ethraaState.data.progress.done;done?list.push(id):list.splice(list.indexOf(id),1);
    const steps=ethItems('roadmap');if(done&&steps.some(s=>s.id===id)&&steps.every(s=>ethDone(s.id)))ethCelebrate();
    ethRender();
  }catch(error){toast(error.message||'تعذر الحفظ');if(button)button.disabled=false;}
}

/* ---------- Library ---------- */
function ethLibrary(){
  const news=ethItems('announcement'),resources=ethItems('resource'),filter=ethraaState.filter;
  const labels={announcement:['ti-speakerphone','إعلان'],tip:['ti-bulb','نصيحة'],event:['ti-calendar-event','فعالية'],policy:['ti-file-text','سياسة']};
  if(!news.length&&!resources.length)return ethEmpty('ti-books','المكتبة فارغة حاليًا','ستظهر الإعلانات والمصادر هنا.');
  const cat=n=>labels[n.data.category]?n.data.category:'announcement',shown=news.filter(n=>filter==='all'||cat(n)===filter);
  const segs=[['all','الكل'],...Object.entries(labels).filter(([k])=>news.some(n=>cat(n)===k)).map(([k,[,l]])=>[k,l])];
  return `${news.length?`<div class="eth-head"><h2>الإعلانات والنصائح</h2><div class="eth-seg">${segs.map(([id,l])=>`<button aria-pressed="${filter===id}" onclick="ethraaState.filter='${id}';ethRender()">${l}</button>`).join('')}</div></div>
  <div class="eth-feed">${shown.map(n=>{const [icon,label]=labels[cat(n)];return `<details class="eth-card eth-post ${ethDone(n.id)?'':'unread'}" ontoggle="if(this.open&&!ethDone('${ethEsc(n.id)}'))ethMarkRead('${ethEsc(n.id)}',this)"><summary><span class="eth-ic">${ethIcon(icon)}</span><span class="eth-post-t"><b>${n.pinned?ethIcon('ti-pin')+' ':''}${ethEsc(n.title)}</b><small>${label} · ${ethDate(n.createdAt,{day:'numeric',month:'long'})}</small></span>${ethDone(n.id)?'':'<span class="eth-pill new">جديد</span>'}</summary><div class="eth-post-body">${ethText(n.body)}</div></details>`;}).join('')}</div>`:''}
  ${resources.length?`<div class="eth-head mt"><h2>المصادر</h2></div><div class="eth-rgrid">${resources.map(r=>`<a class="eth-card eth-res" href="${ethEsc(r.data.url)}" target="_blank" rel="noopener noreferrer"><span class="eth-ic">${ethIcon(/pdf/i.test(r.data.type||r.data.url)?'ti-file-type-pdf':'ti-external-link')}</span><span><b>${ethEsc(r.title)}</b>${r.body?`<small>${ethEsc(r.body)}</small>`:''}</span></a>`).join('')}</div>`:''}`;
}
async function ethMarkRead(id,el){
  try{await ethApi('/student/ethraa/done',{itemId:id,done:true});ethraaState.data.progress.done.push(id);el.classList.remove('unread');el.querySelector('.eth-pill.new')?.remove();}catch{}
}
const ethEmpty=(icon,title,copy)=>`<div class="eth-state">${ethIcon(icon)}<b>${title}</b><span>${copy}</span></div>`;

document.addEventListener('keydown',event=>{
  if(!ethActive()||event.target.closest?.('input,textarea,select'))return;
  if(event.key==='Escape'&&ethraaState.session)return ethCloseSession();
  const f=ethraaState.flow;if(!f)return;
  if(f.type==='deck'||(f.type==='dose'&&f.step==='cards')){
    if(event.key===' '){event.preventDefault();ethFlip();}
    else if(['1','2','3'].includes(event.key))ethGrade(['again','good','easy'][Number(event.key)-1]);
    return;
  }
  if(f.type==='exam'&&!f.result){
    const n=Number(event.key);if(n>=1&&n<=f.questions[f.index].options.length){event.preventDefault();return ethChoose(n-1);}
    if(event.key==='ArrowLeft')ethGo(f.index+1);else if(event.key==='ArrowRight')ethGo(f.index-1);else if(event.key.toLowerCase()==='f')ethToggleFlag();
  }
});

// Confetti in Sulukera colours; skipped for reduced-motion users.
function ethCelebrate(scale=1){
  if(ethReduced())return;
  const layer=document.createElement('div');layer.className='eth-confetti';layer.setAttribute('aria-hidden','true');
  const colors=['#0D40FC','#55D7FF','#001442','#b9c9f5'];
  layer.innerHTML=Array.from({length:Math.round(60*scale)},()=>`<i style="left:${Math.random()*100}%;background:${colors[Math.floor(Math.random()*colors.length)]};animation-delay:${Math.random()*.4}s;animation-duration:${1.6+Math.random()*1.4}s"></i>`).join('');
  document.body.appendChild(layer);setTimeout(()=>layer.remove(),3400);
}
