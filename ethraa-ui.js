/* Ethraa student experience. Answers and scoring stay on the server; this file renders and records. */
const ethraaState={data:null,view:'home',flow:null,editDate:false,winForm:false,filter:'all',session:null};
const ETH_VIEWS=[['home','اليوم'],['exams','الاختبارات'],['cards','البطاقات'],['sessions','الجلسات'],['library','المكتبة']];
const ETH_LETTERS='أبجدهو';
const ethEsc=value=>escapeHtml(value);
const ethText=value=>ethEsc(value).replace(/\n/g,'<br>');
const ethIcon=EthraaKit.icon;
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
const ethMinutes=n=>ethPlural(n,'دقيقة','دقيقتان','دقائق','دقيقة'),ethQuestions=n=>ethPlural(n,'سؤال واحد','سؤالان','أسئلة','سؤالًا');
const ethApi=(path,payload)=>secureExamRequest(path,payload===undefined?{}:{method:'POST',body:JSON.stringify(payload)});

// Called once after login: the tab appears only for members.
async function ethraaInitTab(){
  try{
    const user=currentUser,{member}=await secureExamRequest('/student/ethraa/status');
    if(!member||currentUser!==user||document.querySelector('[data-ethraa-tab]'))return;
    const button=document.createElement('button');
    button.className='app-tab';button.dataset.ethraaTab='1';button.textContent='إثراء';button.setAttribute('onclick',"switchAppTab('ethraa',this)");
    const host=document.querySelector('#appTabs > div');host.insertBefore(button,[...host.children].find(b=>/'(requests|policies)'/.test(b.getAttribute('onclick')||''))||null);
    window.SulukeraCinema?.join?.({id:'ethraa',label:'إثراء'});
  }catch{}
}

async function renderStudentEthraa(){
  const host=ethHost(),user=currentUser;
  if(!ethraaState.data)host.innerHTML=`<div class="eth-state" role="status">${ethIcon('star')}<span>جاري تجهيز مساحة إثراء…</span></div>`;
  try{
    const data=await ethApi('/student/ethraa');
    if(currentUser!==user||!ethActive())return;
    ethraaState.data=data;ethRender();
  }catch(error){
    if(currentUser===user&&ethActive()&&!ethraaState.data)host.innerHTML=`<div class="eth-state" role="alert">${ethIcon('cloud-off')}<span>تعذر تحميل إثراء.</span><button class="eth-btn" onclick="renderStudentEthraa()">إعادة المحاولة</button></div>`;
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
    <nav class="eth-subnav" aria-label="أقسام إثراء">${ETH_VIEWS.map(([id,label])=>`<button aria-current="${ethraaState.view===id?'page':'false'}" onclick="ethGoView('${id}')">${label}${ethBadge(id)}</button>`).join('')}</nav>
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
    <span class="eth-agree-mark">${ethIcon('star')}</span><span class="eth-eyebrow">مرحبًا بك في إثراء</span><h1>قبل أن نبدأ: اتفاقية العضوية</h1>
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
  const news=ethNews(),exams=ethExamRows();
  return `${ethHero()}
    <div class="eth-pair">${ethReadiness()}${ethMember()}</div>
    ${ethJourney()}
    ${ethContinue()}
    ${exams||news?`<div class="eth-pair is-plain">${exams}${news}</div>`:''}
    ${ethWall()}`;
}
// The climb to the licence: the trail lights up with the roadmap steps already done.
function ethClimb(){
  const steps=ethItems('roadmap'),total=Math.max(3,Math.min(8,steps.length||5)),share=steps.length?steps.filter(s=>ethDone(s.id)).length/steps.length:ethraaState.data.readiness/100,lit=Math.round(share*total);
  const trail=[[96,398],[210,372],[292,330],[232,290],[318,250],[388,214],[348,176],[412,128]],at=k=>{const t=(k+1)/total*(trail.length-1),i=Math.min(trail.length-2,Math.floor(t)),f=t-i;return [trail[i][0]+(trail[i+1][0]-trail[i][0])*f,trail[i][1]+(trail[i+1][1]-trail[i][1])*f];};
  const stars=[[60,60],[130,34],[210,86],[290,44],[548,52],[600,104],[500,26],[82,132],[640,40],[170,142],[566,150]].map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${i%3?1.6:2.4}" fill="#F3EBDD" opacity=".6"/>`).join('');
  return `<svg viewBox="0 0 700 420" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${stars}
    <path d="M-200 420 L60 236 L150 292 L300 160 L420 270 L560 190 L900 420Z" fill="#1D3F86"/>
    <path d="M40 420 L228 262 L268 284 L412 112 L520 246 L562 232 L720 420Z" fill="#2B5BB8"/>
    <path d="M412 112 L520 246 L562 232 L720 420 H470 L438 300 L462 236Z" fill="#17326E"/>
    <path d="M412 112 L374 157 L392 172 L408 160 L424 182 L446 154Z" fill="#F3EBDD"/>
    <path d="M412 112 V58" stroke="#F3EBDD" stroke-width="5" stroke-linecap="round"/><path d="M414 60 L462 74 L414 90Z" fill="#D9A441"/>
    <polyline points="${trail.map(p=>p.join(' ')).join(' ')}" fill="none" stroke="#8FA9E0" stroke-width="3" stroke-dasharray="2 10" stroke-linecap="round"/>
    ${Array.from({length:total},(_,k)=>{const [x,y]=at(k);return `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${k<lit?9:7}" fill="${k<lit?'#D9A441':'#0E2350'}" stroke="${k<lit?'#F3EBDD':'#8FA9E0'}" stroke-width="2.5"/>`;}).join('')}
    <path d="M-200 420 V398 Q120 380 330 404 T900 396 V420Z" fill="#0B1D4A"/></svg>`;
}
function ethHero(){
  const d=ethraaState.data,dose=d.dose,steps=ethDoseSteps(),left=d.profile.daysLeft;
  const minutes=Math.max(3,Math.round(dose.cards.length*.6+dose.questions.length+(dose.dailyQuestion?1:0)+(dose.tip?1:0)));
  const eyebrow=left>0?`${ethPlural(left,'يوم واحد','يومان','أيام','يومًا')} على اختبار الرخصة`:left===0?'اختبارك اليوم، بالتوفيق':ethDate(d.day,{weekday:'long',day:'numeric',month:'long'});
  const [title,copy]=!steps.length?['أهلًا بك في إثراء','تبدأ جرعتك اليومية مع أول اختبار أو بطاقة تُنشر.']:dose.completed?['أنجزت جرعة اليوم','نراك غدًا. المراجعة الإضافية متاحة متى أردت.']:['جرعة اليوم',`${ethMinutes(minutes)}: ${steps.map(s=>s.label).join('، ')}`];
  const exam=ethItems('exam')[0],actions=[steps.length?`<button class="eth-btn primary" onclick="ethStartDose()">${dose.completed?'مراجعة إضافية':steps.some(s=>s.done)?'متابعة الجرعة':'ابدأ الجرعة'}</button>`:'',exam?`<button class="eth-btn" onclick="ethGoView('exams')">اختبار تجريبي</button>`:''].join('');
  return `<section class="eth-hero"><div class="eth-hero-art">${ethClimb()}</div><div class="eth-hero-text"><p>${eyebrow}</p><h1>${title}</h1><p class="eth-muted">${ethEsc(copy)}</p><div class="eth-actions">${actions}</div></div></section>`;
}
function ethReadiness(){
  const d=ethraaState.data,known=d.stats.exams>0;
  return `<section class="eth-sheet eth-ready"><h2>جاهزيتك للاختبار</h2>
    <div class="eth-big"><strong>${d.readiness}%</strong><span>${ethEsc(d.readinessLabel)}</span></div>
    <div class="eth-gauge" role="progressbar" aria-label="مؤشر الجاهزية" aria-valuenow="${d.readiness}" aria-valuemin="0" aria-valuemax="100"><i style="width:${d.readiness}%"></i><em style="right:${d.target}%"></em></div>
    <p class="eth-muted">العلامة على الخط هي الهدف: ${d.target}%.</p>
    ${known&&d.domains.length?`<div class="eth-domains">${[...d.domains].sort((a,b)=>a.percent-b.percent).slice(0,4).map(x=>ethBar(x.domain,x.percent)).join('')}</div>`:'<p class="eth-muted">بعد أول اختبار تجريبي يظهر هنا مستواك في كل مجال.</p>'}
  </section>`;
}
function ethMember(){
  const d=ethraaState.data,c=d.card,st=d.stats,l=st.level,p=d.profile,pct=l.to?Math.round((l.points-l.from)/(l.to-l.from)*100):100,editing=ethraaState.editDate||!p.examDate;
  const week=[6,5,4,3,2,1,0].map(back=>{const t=Date.now()-back*864e5,key=SulukeraEthraa.riyadhDay(t);return {label:new Intl.DateTimeFormat('ar-SA',{weekday:'short',timeZone:'Asia/Riyadh'}).format(new Date(t)),on:d.week.includes(key),today:!back};});
  const date=editing?`<form class="eth-date-form" onsubmit="event.preventDefault();ethSaveDate(this)"><label for="ethExamDate">موعد اختبار الرخصة</label><div><input type="date" id="ethExamDate" value="${ethEsc(p.examDate)}" min="${d.day}" required><select id="ethExamType" aria-label="نوع الرخصة">${(d.licenses||[]).map(x=>`<option ${x===p.examType?'selected':''}>${ethEsc(x)}</option>`).join('')}</select><button class="eth-btn primary sm">حفظ</button>${p.examDate?'<button type="button" class="eth-btn sm" onclick="ethraaState.editDate=false;ethRender()">إلغاء</button>':''}</div></form>`
    :`<div class="eth-line"><span>اختبار ${ethEsc(p.examType||'الرخصة')}</span><strong>${ethDate(p.examDate,{day:'numeric',month:'long',year:'numeric'})}</strong><button class="eth-link" onclick="ethraaState.editDate=true;ethRender()">تعديل</button></div>`;
  return `<section class="eth-card eth-member"><header><h2>${ethEsc(c.name||'عضو إثراء')}</h2><p class="eth-muted">${[c.plan&&'خريج '+c.plan,c.batch,c.memberSince&&'عضو منذ '+ethDate(c.memberSince,{month:'long',year:'numeric'})].filter(Boolean).map(v=>`<bdi>${ethEsc(v)}</bdi>`).join('، ')}</p></header>
    <dl class="eth-stats"><div><dd>${st.streak}</dd><dt>أيام متتالية</dt></div><div><dd>${st.exams}</dd><dt>اختبارات</dt></div><div><dd>${st.mastered}</dd><dt>بطاقات متقنة</dt></div></dl>
    <div class="eth-week" role="img" aria-label="نشاطك في آخر سبعة أيام: ${week.filter(w=>w.on).length} من 7">${week.map(w=>`<span class="${w.on?'on':''} ${w.today?'today':''}"><i></i>${w.label}</span>`).join('')}</div>
    <div class="eth-level"><p><span>المستوى ${l.index}: ${ethEsc(l.name)}</span><span>${l.to?`${l.points} من ${l.to} نقطة`:'أعلى مستوى'}</span></p><div class="eth-meter" role="progressbar" aria-label="التقدم للمستوى التالي" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div></div>
    ${date}</section>`;
}
async function ethSaveDate(form){
  const button=form.querySelector('button');button.disabled=true;
  try{const p=await ethApi('/student/ethraa/profile',{examDate:form.querySelector('#ethExamDate').value,examType:form.querySelector('#ethExamType').value});Object.assign(ethraaState.data.profile,p);ethraaState.editDate=false;ethRender();toast('تم حفظ موعد الاختبار');}
  catch(error){button.disabled=false;toast(error.message||'تعذر الحفظ');}
}
const ethBar=(label,percent)=>`<div class="eth-bar"><span>${ethEsc(label)}</span><div><i class="${percent<65?'low':''}" style="width:${percent}%"></i></div><b>${percent}%</b></div>`;

function ethDoseSteps(){
  const dose=ethraaState.data.dose,steps=[];
  if(dose.dailyQuestion)steps.push({id:'daily',icon:'sun',label:'سؤال اليوم',done:Number.isInteger(dose.dailyQuestion.choice)});
  if(dose.cards.length)steps.push({id:'cards',icon:'cards',label:ethPlural(dose.cards.length,'بطاقة للمراجعة','بطاقتان للمراجعة','بطاقات للمراجعة','بطاقة للمراجعة')});
  if(dose.questions.length)steps.push({id:'questions',icon:'help-circle',label:`${dose.questions.length===1?'سؤال':'سؤالان'}${dose.focus?' في '+dose.focus:' للتدريب'}`});
  if(dose.tip)steps.push({id:'tip',icon:'bulb',label:'نصيحة اليوم'});
  return steps;
}
function ethJourney(){
  const steps=ethItems('roadmap');if(!steps.length)return '';
  const done=steps.filter(s=>ethDone(s.id)).length,current=steps.findIndex(s=>!ethDone(s.id));
  return `<section class="eth-section"><header><h2>طريقك إلى الرخصة</h2><span>${done===steps.length?'أكملت كل المحطات':`${done} من ${steps.length}`}</span></header>
    <ol class="eth-path" style="--n:${steps.length}">${steps.map((s,i)=>{const ok=ethDone(s.id);return `<li class="${ok?'done':''} ${i===current?'now':''}"><button type="button" aria-pressed="${ok}" onclick="ethToggleDone('${ethEsc(s.id)}')"><b>${ok?ethIcon('check'):i+1}</b><span><strong>${ethEsc(s.title)}</strong>${s.body?`<small>${ethEsc(s.body)}</small>`:''}<em>${ok?'مكتملة':i===current?'اضغط بعد إنجازها':''}</em></span></button></li>`;}).join('')}</ol></section>`;
}
const ethRow=({icon,title,text,side='',call,seen=true})=>`<button type="button" class="eth-row${seen?'':' is-new'}" onclick="${call}"><span class="eth-ic">${ethIcon(icon)}</span><span class="eth-row-text"><strong>${title}</strong><small>${text}</small></span><span class="eth-row-side">${side}</span></button>`;
function ethTile(s,i){
  const done=ethDone(s.id);
  return `<button type="button" class="eth-tile${done?' seen':''}" onclick="ethOpenSession('${ethEsc(s.id)}')"><span class="eth-thumb"><b>${i+1}</b>${ethIcon(done?'check':'player-play')}</span><strong>${ethEsc(s.title)}</strong><small>${[s.data.minutes&&ethMinutes(s.data.minutes),done&&'تمت المشاهدة'].filter(Boolean).join('، ')}</small></button>`;
}
function ethContinue(){
  const sessions=ethItems('session'),next=sessions.filter(s=>!ethDone(s.id)).slice(0,8);if(!next.length)return '';
  return `<section class="eth-section"><header><h2>جلسات تنتظرك</h2><button class="eth-link" onclick="ethGoView('sessions')">كل الجلسات</button></header><div class="eth-strip">${next.map(s=>ethTile(s,sessions.indexOf(s))).join('')}</div></section>`;
}
const ethBest=id=>{const tries=ethAttempts(id).filter(a=>a.mode==='exam');return tries.length?Math.max(...tries.map(t=>t.percent)):null;};
function ethExamRows(){
  const exams=ethItems('exam').slice(0,3);if(!exams.length)return '';
  return `<section class="eth-section"><header><h2>الاختبارات التجريبية</h2><button class="eth-link" onclick="ethGoView('exams')">الكل</button></header>${exams.map(e=>{const best=ethBest(e.id);return ethRow({icon:'target-arrow',title:ethEsc(e.title),text:`${ethQuestions(e.data.count)}، ${ethMinutes(e.data.minutes)}`,side:best===null?'جديد':`أفضل نتيجة ${best}%`,call:"ethGoView('exams')"});}).join('')}</section>`;
}
function ethNews(){
  const news=ethItems('announcement').slice(0,3);if(!news.length)return '';
  return `<section class="eth-section"><header><h2>من فريق إثراء</h2><button class="eth-link" onclick="ethGoView('library')">الكل</button></header>${news.map(n=>ethRow({icon:{tip:'bulb',event:'calendar-event',policy:'file-text'}[n.data.category]||'speakerphone',title:ethEsc(n.title),text:ethDate(n.createdAt,{day:'numeric',month:'long'}),side:ethDone(n.id)?'':'جديد',seen:ethDone(n.id),call:"ethraaState.filter='all';ethGoView('library')"})).join('')}</section>`;
}

function ethWall(){
  const d=ethraaState.data,wins=d.wins||[],mine=d.myWin,year=new Date().getFullYear();
  const form=ethraaState.winForm?`<form class="eth-win-form" onsubmit="event.preventDefault();ethSubmitWin(this)">
      <label>الرخصة<select name="license">${d.licenses.map(x=>`<option ${x===(mine?.license||d.profile.examType)?'selected':''}>${ethEsc(x)}</option>`).join('')}</select></label>
      <label>السنة<input name="year" type="number" min="2015" max="${year}" value="${mine?.year||year}" required></label>
      <label class="wide">نصيحتك لمن بعدك (اختياري)<textarea name="tip" maxlength="280" rows="2" placeholder="جملة قصيرة ساعدتك في النجاح">${ethEsc(mine?.tip||'')}</textarea></label>
      <div class="eth-actions wide"><button class="eth-btn primary sm">إرسال للمراجعة</button><button type="button" class="eth-btn ghost sm" onclick="ethraaState.winForm=false;ethRender()">إلغاء</button><small class="eth-muted">يظهر اسمك الأول والحرف الأول من اسم العائلة بعد موافقة فريق إثراء.</small></div></form>`:'';
  const status=mine?`<span class="eth-pill ${mine.status==='approved'?'ok':''}">${mine.status==='approved'?'نجاحك منشور على الجدار':mine.status==='pending'?'نجاحك بانتظار المراجعة':'لم يُنشر، تواصل مع فريق إثراء'}</span>`:'';
  return `<section class="eth-section eth-wall">
    <div class="eth-head"><div><h2>جدار الناجحين</h2><span class="eth-muted">خريجو سلوكيرا الذين حصلوا على الرخصة</span></div><div class="eth-actions">${status}${ethraaState.winForm?'':`<button class="eth-btn sm" onclick="ethraaState.winForm=true;ethRender()">${mine?'تعديل نجاحي':'حصلت على الرخصة؟ شاركنا'}</button>`}</div></div>
    ${form}
    ${wins.length?`<div class="eth-wins">${wins.map(w=>`<article class="eth-win"><div class="eth-win-who"><span class="eth-av">${ethEsc(w.name.slice(0,1))}</span><span><b>${ethEsc(w.name)}</b><small>${ethIcon('circle-check')} ${ethEsc(w.license)}، ${w.year}</small></span></div>${w.tip?`<p>«${ethEsc(w.tip)}»</p>`:''}</article>`).join('')}</div>`:'<p class="eth-muted">لم تُنشر أسماء بعد.</p>'}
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
  return `<header class="eth-flowbar"><button class="eth-btn ghost sm" onclick="${exit}">${ethIcon('x')} ${exitLabel}</button><div class="eth-flowtitle"><b>${title}</b><small>${sub}</small></div><span class="eth-flowright">${right}</span></header>`;
}
async function ethExitFlow(){
  const flow=ethraaState.flow;
  if(flow?.type==='exam'&&!flow.result&&flow.answers.some(a=>a!==null)&&!await EthraaKit.ask('الخروج الآن يلغي إجاباتك في هذه المحاولة.','الخروج من الاختبار','متابعة الاختبار'))return;
  if(ethraaState.flow!==flow||flow?.submitting)return;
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
  if(flow.step==='tip')stage=`<div class="eth-card eth-tip"><span class="eth-ic lg">${ethIcon('bulb')}</span><span class="eth-eyebrow">نصيحة اليوم</span><h2>${ethEsc(dose.tip.title)}</h2><p>${ethText(dose.tip.body)}</p><button class="eth-btn primary lg" onclick="ethDoseFinish(this)">إنهاء الجرعة ${ethIcon('check')}</button></div>`;
  if(finished)stage=`<div class="eth-card eth-finish"><span class="eth-ic lg ok">${ethIcon('circle-check')}</span><h1>أنجزت جرعة اليوم</h1><p class="eth-muted">${[flow.stats.cards&&ethPlural(flow.stats.cards,'بطاقة','بطاقتان','بطاقات','بطاقة')+' راجعتها',flow.stats.correct&&ethPlural(flow.stats.correct,'إجابة صحيحة','إجابتان صحيحتان','إجابات صحيحة','إجابة صحيحة')].filter(Boolean).join('، ')||'خطوة اليوم محسوبة في سلسلتك'}</p><div class="eth-actions center"><button class="eth-btn primary" onclick="ethExitFlow()">العودة للرئيسية</button><button class="eth-btn" onclick="ethraaState.flow=null;ethGoView('exams')">حل اختبار تجريبي</button></div></div>`;
  ethHost().innerHTML=`<div class="eth" dir="rtl">${ethFlowBar('جرعة اليوم',finished?'اكتملت':`الخطوة ${stepIndex+1} من ${steps.length}`,{right:`<span class="eth-chip">${ethIcon('flame')} ${ethraaState.data.stats.streak}</span>`,exitLabel:finished?'إغلاق':'إنهاء لاحقًا'})}
    <div class="eth-prog"><i style="width:${progress}%"></i></div>
    <div class="eth-dose-grid"><aside class="eth-rail">${steps.map((s,i)=>{const state=finished||i<stepIndex||(s.done&&i!==stepIndex)?'ok':i===stepIndex?'now':'';return `<div class="eth-rs ${state}">${ethIcon(state==='ok'?'circle-check':s.icon)}<span>${ethEsc(s.label)}</span>${s.id==='cards'&&state==='now'?`<small>${flow.cardIndex} من ${dose.cards.length}</small>`:''}</div>`;}).join('')}
      ${flow.step==='cards'&&dose.cards.some(c=>c.status==='review')?'<div class="eth-why"><small>لماذا هذه البطاقات؟</small>موعد مراجعتها اليوم، ومنها بطاقات تعثّرت فيها سابقًا.</div>':''}</aside>
      <div class="eth-stage eth-in">${stage}</div></div></div>`;
  if(flow.step==='cards')ethBindFlip();
}
function ethQuestionStage(label,q,result,onPick){
  return `<div class="eth-card eth-qcard"><div class="eth-qmeta"><span>${label}</span><span class="eth-chip">${ethEsc(q.domain)}</span></div><p class="eth-q" dir="auto">${ethText(q.q)}</p>
    ${ethOptions(q.options,{chosen:result?.choice,answer:result?.answer,onPick:result?'':onPick})}
    ${result?ethFeedback(result.correct,result.explain)+`<div class="eth-actions end"><button class="eth-btn primary" onclick="ethDoseNext()">متابعة ${ethIcon('arrow-left')}</button></div>`:''}</div>`;
}
function ethOptions(options,{chosen,answer,onPick}){
  const revealed=Number.isInteger(answer);
  return `<div class="eth-opts" role="radiogroup">${options.map((o,i)=>{const cls=revealed?(i===answer?'ok':i===chosen?'no':''):i===chosen?'sel':'';return `<button role="radio" aria-checked="${i===chosen}" class="eth-opt ${cls}" ${onPick?`onclick="${onPick}(${i},this)"`:'disabled'}><span class="eth-l">${ETH_LETTERS[i]}</span><span dir="auto">${ethEsc(o)}</span>${revealed&&i===chosen?'<small>إجابتك</small>':''}</button>`;}).join('')}</div>`;
}
const ethFeedback=(correct,explain)=>`<div class="eth-fb ${correct?'ok':'no'}" role="status">${ethIcon(correct?'circle-check':'info-circle')}<div><b>${correct?'إجابة صحيحة':'ليست هذه المرة، والآن تعرفها'}</b>${explain?`<p dir="auto">${ethText(explain)}</p>`:''}</div></div>`;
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
      <span class="eth-face front"><small>${ethEsc(card.domain||'مصطلح')}، ${counter}${card.personal?'، من أخطائك':''}</small><strong>${ethEsc(card.front)}</strong><em>اضغط أو مسافة لقلب البطاقة</em></span>
      <span class="eth-face back"><small>${ethEsc(card.front)}</small><span class="eth-back">${ethText(card.back)}</span>${card.example?`<span class="eth-ex">${ethText(card.example)}</span>`:''}</span>
    </button></div>
    <div class="eth-judge ${flipped?'show':''}" aria-hidden="${!flipped}">
      <button class="eth-btn again" ${tab} onclick="ethGrade('again')">${ethIcon('rotate')} أعدها اليوم <kbd>1</kbd></button>
      <button class="eth-btn good" ${tab} onclick="ethGrade('good')">${ethIcon('check')} عرفتها <kbd>2</kbd></button>
      <button class="eth-btn easy" ${tab} onclick="ethGrade('easy')">${ethIcon('bolt')} سهلة جدًا <kbd>3</kbd></button>
    </div><p class="eth-muted center">«عرفتها» تعود بعد أيام، «سهلة جدًا» تبتعد أكثر، «أعدها اليوم» تعود بعد قليل</p>`;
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
    ethHost().innerHTML=`<div class="eth" dir="rtl"><div class="eth-card eth-finish eth-in"><span class="eth-ic lg ok">${ethIcon('cards')}</span><h1>راجعت ${ethPlural(flow.stats.cards,'بطاقة','بطاقتين','بطاقات','بطاقة')}</h1><p class="eth-muted">عرفت ${flow.stats.known||0}، والباقي يعود إليك قريبًا لتثبيته.</p><div class="eth-actions center"><button class="eth-btn primary" onclick="ethraaState.flow=null;ethGoView('cards')">العودة للبطاقات</button><button class="eth-btn" onclick="ethraaState.flow=null;ethGoView('home')">الرئيسية</button></div></div></div>`;
    return;
  }
  ethHost().innerHTML=`<div class="eth" dir="rtl">${ethFlowBar('بطاقات المراجعة',`${flow.cardIndex+1} من ${flow.list.length}`,{exit:"ethraaState.flow=null;ethGoView('cards')",exitLabel:'إغلاق',right:`<span class="eth-chip">${ethIcon('check')} ${flow.stats.known||0}</span>`})}<div class="eth-prog"><i style="width:${flow.cardIndex/flow.list.length*100}%"></i></div><div class="eth-stage solo eth-in">${ethFlipStage(card,flow.flipped,`${flow.cardIndex+1} من ${flow.list.length}`)}</div></div>`;
  ethBindFlip();
}

/* ---------- Mock exams ---------- */
function ethExams(){
  const exams=ethItems('exam'),history=ethAttempts().filter(a=>a.mode==='exam');
  if(!exams.length)return ethEmpty('target-arrow','لا توجد اختبارات تجريبية بعد','سننبهك فور نشر اختبار جديد.');
  return `${history.length>1?`<section class="eth-card"><div class="eth-head"><h2>تطور درجاتك</h2><span class="eth-muted">الخط الذهبي هو هدفك ${ethraaState.data.target}%</span></div>${ethProgress(history)}</section>`:''}
  <div class="eth-list">${exams.map(e=>{const tries=ethAttempts(e.id),best=ethBest(e.id);return `<article class="eth-card eth-exam-row">
    <span class="eth-score-sm ${best!==null&&best>=ethraaState.data.target?'ok':''}">${best===null?ethIcon('target-arrow'):best+'%'}</span>
    <div><h3>${ethEsc(e.title)}</h3><p class="eth-muted">${ethQuestions(e.data.count)}، ${ethMinutes(e.data.minutes)}${tries.length?`، ${ethPlural(tries.length,'محاولة','محاولتان','محاولات','محاولة')}`:''}${e.cohortAvg!=null?`، متوسط الدفعة ${e.cohortAvg}%`:''}</p>${e.body?`<p class="eth-muted">${ethEsc(e.body)}</p>`:''}<div class="eth-chips">${e.data.domains.map(d=>`<span class="eth-chip">${ethEsc(d)}</span>`).join('')}</div></div>
    <div class="eth-actions col"><button class="eth-btn primary" onclick="ethOpenExam('${ethEsc(e.id)}','exam')">${ethIcon('clock')} وضع الاختبار</button><button class="eth-btn" onclick="ethOpenExam('${ethEsc(e.id)}','practice')">${ethIcon('leaf')} تدريب بلا وقت</button></div>
  </article>`;}).join('')}</div>`;
}
function ethProgress(attempts){
  const goal=ethraaState.data.target;
  return `<ol class="eth-progress" style="--goal:${goal}%">${attempts.slice(-10).map(a=>`<li><b>${a.percent}%</b><span><i class="${a.percent>=goal?'ok':''}" style="height:${Math.max(3,a.percent)}%"></i></span><small>${ethDate(a.submitted_at,{day:'numeric',month:'short'})}</small></li>`).join('')}</ol>`;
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
  const timer=f.mode==='exam'?`<span class="eth-timer ${ethLeft(f)<=60?'urgent':''}" id="ethTimer">${ethIcon('clock')}<span> ${ethClock(ethLeft(f))}</span></span>`:`<span class="eth-chip">${ethIcon('leaf')} بلا وقت</span>`;
  ethHost().innerHTML=`<div class="eth" dir="rtl">${ethFlowBar(ethEsc(f.item.title),`${f.mode==='exam'?'وضع الاختبار':'وضع التدريب'}، ${answered} من ${total} مُجاب`,{right:timer,exitLabel:'خروج'})}
    <div class="eth-prog"><i style="width:${answered/total*100}%"></i></div>
    <div class="eth-exam-grid">
      <section class="eth-card eth-qcard" aria-labelledby="ethQ">
        <div class="eth-qmeta"><span>سؤال ${f.index+1} من ${total}</span><span class="eth-chip">${ethEsc(q.domain)}</span><button class="eth-flag ${flagged?'on':''}" aria-pressed="${flagged}" onclick="ethToggleFlag()">${ethIcon('flag')} ${flagged?'معلّم للمراجعة':'علّم للمراجعة'}</button></div>
        <p class="eth-q" id="ethQ" dir="auto">${ethText(q.q)}</p>
        <div class="eth-opts" role="radiogroup" aria-labelledby="ethQ">${q.options.map((o,i)=>`<button role="radio" aria-checked="${f.answers[f.index]===i}" class="eth-opt ${f.answers[f.index]===i?'sel':''}" onclick="ethChoose(${i})"><span class="eth-l">${ETH_LETTERS[i]}</span><span dir="auto">${ethEsc(o)}</span><kbd>${i+1}</kbd></button>`).join('')}</div>
        <div class="eth-actions between"><button class="eth-btn" ${f.index===0?'disabled':''} onclick="ethGo(${f.index-1})">${ethIcon('arrow-right')} السابق</button>${f.index<total-1?`<button class="eth-btn primary" onclick="ethGo(${f.index+1})">التالي ${ethIcon('arrow-left')}</button>`:`<button class="eth-btn dark" onclick="ethSubmitExam()">تسليم الاختبار</button>`}</div>
      </section>
      <aside class="eth-card eth-map"><h3>خريطة الأسئلة</h3><div class="eth-map-grid">${f.questions.map((_,i)=>`<button class="${i===f.index?'cur':''} ${f.answers[i]!==null?'ans':''} ${f.flags.has(i)?'flag':''}" aria-label="سؤال ${i+1}${f.answers[i]!==null?'، مُجاب':''}${f.flags.has(i)?'، معلّم':''}" onclick="ethGo(${i})">${i+1}</button>`).join('')}</div>
        <div class="eth-legend"><span><i class="ans"></i> مُجاب</span><span><i></i> لم يُجب</span><span><i class="flag"></i> معلّم للمراجعة، ${f.flags.size}</span></div>
        <button class="eth-btn dark block" onclick="ethSubmitExam()">تسليم الاختبار</button><p class="eth-muted center small">الأرقام 1–6 للاختيار، الأسهم للتنقل، F للتعليم</p></aside>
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
  if(!force&&blank&&!await EthraaKit.ask(`بقي ${ethPlural(blank,'سؤال واحد','سؤالان','أسئلة','سؤالًا')} بلا إجابة.`,'تسليم الاختبار','متابعة الحل'))return;
  if(ethraaState.flow!==f||f.result||f.submitting)return;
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
    <dl class="eth-cmp"><div><dt>محاولتك السابقة</dt><dd>${r.previous===null?'—':r.previous+'%'}</dd></div><div><dt>الفرق</dt><dd class="${diff>0?'up':diff<0?'down':''}">${diff===null?'—':(diff>0?'+':'')+diff}</dd></div><div><dt>متوسط الدفعة</dt><dd>${r.cohortAvg===null?'—':r.cohortAvg+'%'}</dd></div><div><dt>الوقت</dt><dd>${ethMinutes(Math.max(1,Math.round(r.seconds/60)))}</dd></div></dl>
  </section>
  <div class="eth-actions center"><button class="eth-btn primary" onclick="ethOpenExam('${ethEsc(f.id)}','${f.mode}')">${ethIcon('refresh')} محاولة جديدة</button><button class="eth-btn" onclick="ethraaState.flow=null;ethGoView('exams')">العودة للاختبارات</button></div>
  <div class="eth-head mt"><h2>راجع إجاباتك</h2><div class="eth-seg">${[['wrong',`الخاطئة، ${wrongCount}`],['right','الصحيحة'],['all','الكل']].map(([id,l])=>`<button aria-pressed="${f.filter===id}" onclick="ethraaState.flow.filter='${id}';ethRenderResult()">${l}</button>`).join('')}</div></div>
  ${rows.map(({q,i,rv})=>`<article class="eth-card eth-rv ${rv.correct?'ok':'no'}">
    <div class="eth-rv-head"><span class="eth-pill ${rv.correct?'ok':'no'}">${ethIcon(rv.correct?'check':'x')} ${rv.correct?'صحيح':rv.chosen===null?'بلا إجابة':'خطأ'}</span><b>السؤال ${i+1}، ${ethEsc(q.domain)}</b>${rv.correct?'':`<button class="eth-btn sm" ${f.saved.has(i)?'disabled':''} onclick="ethSaveQuestion(${i},this)">${ethIcon(f.saved.has(i)?'check':'cards')} ${f.saved.has(i)?'أضيف لبطاقاتك':'أضفه لبطاقاتي'}</button>`}</div>
    <p dir="auto">${ethText(q.q)}</p>
    <div class="eth-rv-opts">${q.options.map((o,k)=>k===rv.answer||k===rv.chosen?`<div class="eth-opt ${k===rv.answer?'ok':'no'}"><span class="eth-l">${ETH_LETTERS[k]}</span><span>${ethEsc(o)}${k===rv.chosen?' <small>(إجابتك)</small>':''}</span></div>`:'').join('')}</div>
    ${rv.explain?`<div class="eth-why-box">${ethIcon('bulb')}<span dir="auto">${ethText(rv.explain)}</span></div>`:''}
  </article>`).join('')||`<p class="eth-muted center">${f.filter==='wrong'?'لا أخطاء في هذه المحاولة':'لا توجد أسئلة هنا'}</p>`}</div>`;
}
async function ethSaveQuestion(index,button){
  const f=ethraaState.flow;button.disabled=true;
  try{await ethApi('/student/ethraa/save-question',{itemId:f.id,index});f.saved.add(index);ethRenderResult();toast('أضيف السؤال لبطاقاتك، وسيظهر في جرعتك');}
  catch(error){button.disabled=false;toast(error.message||'تعذر الحفظ');}
}

/* ---------- Cards view ---------- */
function ethCards(){
  const cards=ethDeckCards();if(!cards.length)return ethEmpty('cards','لا توجد بطاقات مراجعة بعد','ستظهر البطاقات هنا فور نشرها، ويمكنك إضافة أخطائك من نتائج الاختبارات.');
  const prog=c=>ethCard(c.id),due=cards.filter(c=>SulukeraEthraa.isDue(prog(c))),weak=cards.filter(c=>prog(c)?.status==='review'),mastered=cards.filter(c=>SulukeraEthraa.mastered(prog(c))).length;
  const boxes=[0,1,2,3,4,5].map(b=>cards.filter(c=>(prog(c)?.box||0)===b).length),max=Math.max(1,...boxes),pct=Math.round(mastered/cards.length*100);
  return `<section class="eth-card eth-deckhead"><div class="eth-score sm" style="--p:${pct}"><div><b>${pct}%</b><small>إتقان</small></div></div>
    <div><h2>${mastered} من ${cards.length} بطاقة متقنة</h2><p class="eth-muted">التكرار المتباعد: كل بطاقة تعرفها تبتعد مراجعتها (يوم، 3، 7، 14، 30)، وما تتعثر فيه يعود إليك اليوم.</p>
      <div class="eth-boxes" aria-label="توزيع البطاقات حسب المستوى">${boxes.map((n,b)=>`<span><i style="height:${Math.max(4,n/max*48)}px" class="b${b}"></i><small>${b===0?'جديدة':'م'+b}</small><b>${n}</b></span>`).join('')}</div></div></section>
  <div class="eth-actions wrap"><button class="eth-btn primary lg" onclick="ethStartDeck('due')">${ethIcon('sun')} مراجعة اليوم <b class="eth-n">${due.length}</b></button><button class="eth-btn lg" onclick="ethStartDeck('weak')">${ethIcon('pin')} بطاقاتي الصعبة <b class="eth-n">${weak.length}</b></button><button class="eth-btn lg" onclick="ethStartDeck('all')">${ethIcon('arrows-shuffle')} كل البطاقات <b class="eth-n">${cards.length}</b></button></div>
  <div class="eth-cardgrid">${cards.map(c=>{const p=prog(c);return `<button class="eth-mini b${p?.box||0}" onclick="ethStartDeck('one','${ethEsc(c.id)}')"><b>${ethEsc(c.front)}</b><small>${c.personal?ethIcon('bookmark')+' من أخطائي، ':''}${!p||!p.reviews?'جديدة':SulukeraEthraa.mastered(p)?'متقنة':p.status==='review'?'للمراجعة':'المستوى '+p.box}</small></button>`;}).join('')}</div>`;
}

/* ---------- Sessions ---------- */
function ethSessions(){
  const sessions=ethItems('session');if(!sessions.length)return ethEmpty('player-play','لا توجد جلسات مسجلة بعد','ستُضاف الجلسات الدراسية هنا.');
  const groups=[...new Set(sessions.map(s=>s.data.group||'جلسات'))];
  return groups.map(g=>{const list=sessions.filter(s=>(s.data.group||'جلسات')===g);return `<section class="eth-section"><header><h2>${ethEsc(g)}</h2><span>${list.filter(s=>ethDone(s.id)).length} من ${list.length}</span></header><div class="eth-tiles">${list.map(ethTile).join('')}</div></section>`;}).join('');
}
function ethOpenSession(id){ethraaState.session=id;ethRender();}
function ethCloseSession(){ethraaState.session=null;ethRender();}
function ethSessionModal(){
  const s=ethItems('session').find(x=>x.id===ethraaState.session);if(!s)return '';
  const embed=SulukeraEthraa.embedUrl(s.data.videoUrl);
  return `<div class="eth-modal" role="dialog" aria-modal="true" aria-labelledby="ethModalTitle" onclick="if(event.target===this)ethCloseSession()"><div class="eth-modal-box">
    <header class="eth-head"><h2 id="ethModalTitle">${ethEsc(s.title)}</h2><button id="eth-modal-close" class="eth-btn ghost sm" onclick="ethCloseSession()" aria-label="إغلاق">${ethIcon('x')}</button></header>
    ${embed?`<div class="eth-video"><iframe src="${ethEsc(embed)}" title="${ethEsc(s.title)}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`:`<a class="eth-btn primary lg" href="${ethEsc(s.data.videoUrl)}" target="_blank" rel="noopener noreferrer">${ethIcon('player-play')} مشاهدة الجلسة</a>`}
    ${s.body?`<p>${ethText(s.body)}</p>`:''}
    <div class="eth-actions">${s.data.slidesUrl?`<a class="eth-btn" href="${ethEsc(s.data.slidesUrl)}" target="_blank" rel="noopener noreferrer">${ethIcon('presentation')} عرض الجلسة</a>`:''}<button class="eth-btn ${ethDone(s.id)?'':'primary'}" onclick="ethToggleDone('${ethEsc(s.id)}',this)">${ethDone(s.id)?ethIcon('check')+' شاهدتها':'أنهيت المشاهدة'}</button></div>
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
  const labels={announcement:['speakerphone','إعلان'],tip:['bulb','نصيحة'],event:['calendar-event','فعالية'],policy:['file-text','سياسة']};
  if(!news.length&&!resources.length)return ethEmpty('books','المكتبة فارغة حاليًا','ستظهر الإعلانات والمصادر هنا.');
  const cat=n=>labels[n.data.category]?n.data.category:'announcement',shown=news.filter(n=>filter==='all'||cat(n)===filter);
  const segs=[['all','الكل'],...Object.entries(labels).filter(([k])=>news.some(n=>cat(n)===k)).map(([k,[,l]])=>[k,l])];
  return `${news.length?`<div class="eth-head"><h2>الإعلانات والنصائح</h2><div class="eth-seg">${segs.map(([id,l])=>`<button aria-pressed="${filter===id}" onclick="ethraaState.filter='${id}';ethRender()">${l}</button>`).join('')}</div></div>
  <div class="eth-feed">${shown.map(n=>{const [icon,label]=labels[cat(n)];return `<details class="eth-card eth-post ${ethDone(n.id)?'':'unread'}" ontoggle="if(this.open&&!ethDone('${ethEsc(n.id)}'))ethMarkRead('${ethEsc(n.id)}',this)"><summary><span class="eth-ic">${ethIcon(icon)}</span><span class="eth-post-t"><b>${n.pinned?ethIcon('pin')+' ':''}${ethEsc(n.title)}</b><small>${label}، ${ethDate(n.createdAt,{day:'numeric',month:'long'})}</small></span>${ethDone(n.id)?'':'<span class="eth-pill new">جديد</span>'}</summary><div class="eth-post-body">${ethText(n.body)}</div></details>`;}).join('')}</div>`:''}
  ${resources.length?`<div class="eth-head mt"><h2>المصادر</h2></div><div class="eth-rgrid">${resources.map(r=>`<a class="eth-card eth-res" href="${ethEsc(r.data.url)}" target="_blank" rel="noopener noreferrer"><span class="eth-ic">${ethIcon(/pdf/i.test(r.data.type||r.data.url)?'file-text':'external-link')}</span><span><b>${ethEsc(r.title)}</b>${r.body?`<small>${ethEsc(r.body)}</small>`:''}</span></a>`).join('')}</div>`:''}`;
}
async function ethMarkRead(id,el){
  try{await ethApi('/student/ethraa/done',{itemId:id,done:true});ethraaState.data.progress.done.push(id);el.classList.remove('unread');el.querySelector('.eth-pill.new')?.remove();const tab=document.querySelector('.eth-subnav [aria-current=page]'),n=tab?.querySelector('.eth-count');if(n){if(Number(n.textContent)>1)n.textContent=Number(n.textContent)-1;else n.remove();}}catch{}
}
const ethEmpty=(icon,title,copy)=>`<div class="eth-state">${ethIcon(icon)}<b>${title}</b><span>${copy}</span></div>`;

document.addEventListener('keydown',event=>{
  if(!ethActive()||document.querySelector('.eth-ask')||event.target.closest?.('input,textarea,select'))return;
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

// Confetti in the page colours; skipped for reduced-motion users.
function ethCelebrate(scale=1){
  if(ethReduced())return;
  const layer=document.createElement('div');layer.className='eth-confetti';layer.setAttribute('aria-hidden','true');
  const colors=['#F3EBDD','#D9A441','#2B5BB8','#8FA9E0'];
  layer.innerHTML=Array.from({length:Math.round(60*scale)},()=>`<i style="left:${Math.random()*100}%;background:${colors[Math.floor(Math.random()*colors.length)]};animation-delay:${Math.random()*.4}s;animation-duration:${1.6+Math.random()*1.4}s"></i>`).join('');
  document.body.appendChild(layer);setTimeout(()=>layer.remove(),3400);
}
