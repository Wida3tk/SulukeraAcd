import '../../ethraa-model.js';
const E=globalThis.SulukeraEthraa;
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
const role=(auth,...allowed)=>{if(!allowed.includes(auth.profile.role))fail('FORBIDDEN',403);};
const body=async request=>{try{return await request.json();}catch{fail('INVALID_JSON');}};
const parse=(value,fallback)=>{try{return JSON.parse(value);}catch{return fallback;}};
const ADMIN=['admin','academic_admin'];
const LICENSES=['QBA','QASP-S','QAS','BCBA','RBT','أخرى'];
const iso=now=>new Date(now).toISOString();
const fullName=s=>[s?.firstName,s?.midName,s?.lastName].filter(Boolean).join(' ')||s?.name||'';
// Success wall shows first name and last initial only.
const shortName=s=>{const first=s?.firstName||String(s?.name||'').split(' ')[0]||'',last=s?.lastName||String(s?.name||'').split(' ').slice(-1)[0]||'';return last&&last!==first?`${first} ${last[0]}.`:first;};
export const DEFAULT_AGREEMENT={version:1,text:'عضوية إثراء مساحة خاصة بخريجي سلوكيرا لمواصلة التعلّم والاستعداد لاختبار الرخصة.\n\nبالانضمام أتعهد بما يلي:\n• الحفاظ على سرية الأسئلة والمواد والتسجيلات، وعدم نشرها أو مشاركتها خارج إثراء بأي شكل.\n• استخدام المحتوى لأغراض التعلّم الشخصي فقط.\n• الالتزام بقواعد السلوك والاحترام المتبادل في سلوكيرا.\n\nأي إخلال بهذه الالتزامات قد يؤدي إلى إيقاف العضوية.'};

async function agreement(env){const row=await env.DB.prepare("SELECT value FROM ethraa_settings WHERE key='agreement'").first();return row?parse(row.value,DEFAULT_AGREEMENT):DEFAULT_AGREEMENT;}
async function hasGradedProject(env,key){
  try{return !!await env.DB.prepare('SELECT 1 FROM graduation_project_group_members m JOIN graduation_project_grades g ON g.group_id=m.group_id WHERE m.student_key=? LIMIT 1').bind(key).first();}
  catch{return false;}
}
// Automatic membership: the graduation project group has a grade. Admin overrides win.
export async function isMember(env,key){
  const override=await env.DB.prepare('SELECT mode FROM ethraa_access WHERE student_key=?').bind(key).first();
  if(override)return override.mode==='granted';
  return hasGradedProject(env,key);
}
const touch=(env,key,now)=>env.DB.prepare('INSERT OR IGNORE INTO ethraa_activity VALUES (?,?)').bind(key,E.riyadhDay(now)).run();
const VISIBLE='published=1 AND (publish_at IS NULL OR publish_at<=?)';
async function visibleItem(env,id,kind,now){const row=await env.DB.prepare(`SELECT * FROM ethraa_items WHERE id=? AND ${VISIBLE}`).bind(String(id||''),iso(now)).first();if(!row||(kind&&row.kind!==kind))fail('ITEM_NOT_FOUND',404);return row;}
const visibleItems=(env,now)=>env.DB.prepare(`SELECT * FROM ethraa_items WHERE ${VISIBLE} ORDER BY pinned DESC,sort_order,coalesce(publish_at,created_at) DESC`).bind(iso(now)).all().then(r=>r.results||[]);
const questionPool=rows=>rows.filter(r=>r.kind==='exam').sort((a,b)=>a.id.localeCompare(b.id)).flatMap(row=>(parse(row.data,{}).questions||[]).map((question,index)=>({itemId:row.id,index,question})));
const questionCard=(row,index)=>{const q=(parse(row.data,{}).questions||[])[index];return q?{front:q.q,back:q.options[q.answer],example:q.explain||'',domain:q.domain||'عام'}:null;};

function domainTotals(attempts){
  const totals={};
  for(const a of attempts)for(const [domain,v] of Object.entries(a.domains||{})){totals[domain]=totals[domain]||{correct:0,total:0};totals[domain].correct+=v.correct;totals[domain].total+=v.total;}
  return Object.entries(totals).map(([domain,v])=>({domain,percent:Math.round(v.correct/v.total*100)})).sort((a,b)=>a.percent-b.percent);
}

// Today's dose: the daily question, up to five due cards (stumbles first), two questions from the weakest domain, and a tip.
function composeDose(key,day,rows,cards,attempts,now){
  const pool=questionPool(rows),daily=E.dailyPick(pool,key,day);
  const byId=Object.fromEntries(rows.map(r=>[r.id,r])),progress=Object.fromEntries(cards.map(c=>[c.item_id,c]));
  const deck=[...rows.filter(r=>r.kind==='card').map(r=>r.id),...cards.filter(c=>c.item_id.startsWith('q:')).map(c=>c.item_id)];
  const due=deck.filter(id=>E.isDue(progress[id],now)).sort((a,b)=>(progress[b]?.status==='review')-(progress[a]?.status==='review')||(progress[a]?.box||0)-(progress[b]?.box||0)).slice(0,5);
  const weakest=domainTotals(attempts)[0]?.domain;
  const rest=pool.filter(p=>!(daily&&p.itemId===daily.itemId&&p.index===daily.index));
  const focus=weakest?rest.filter(p=>(p.question.domain||'عام')===weakest):rest;
  const pickFrom=focus.length>=2?focus:rest,start=pickFrom.length?parseInt(day.replace(/-/g,''),10)%pickFrom.length:0;
  const questions=[0,1].map(i=>pickFrom[(start+i)%pickFrom.length]).filter((p,i,list)=>p&&list.indexOf(p)===i);
  const tips=rows.filter(r=>r.kind==='announcement'&&parse(r.data,{}).category==='tip');
  const tip=tips.length?tips[parseInt(day.replace(/-/g,''),10)%tips.length]:null;
  return {daily,cards:due.map(id=>({id,personal:id.startsWith('q:'),...(id.startsWith('q:')?questionCard(byId[id.split(':')[1]]||{},Number(id.split(':')[2])):parse(byId[id]?.data,{})),box:progress[id]?.box||0,status:progress[id]?.status||''})).filter(c=>c.front),questions,focus:weakest||'',tip:tip?{title:tip.title,body:tip.body}:null};
}

async function studentHome(env,deps,auth,key,now){
  const terms=await agreement(env),signed=await env.DB.prepare('SELECT accepted_at FROM ethraa_agreements WHERE student_key=? ORDER BY version LIMIT 1').bind(key).first();
  const accepted=!!await env.DB.prepare('SELECT 1 FROM ethraa_agreements WHERE student_key=? AND version=?').bind(key,terms.version).first();
  if(!accepted)return {member:true,agreement:{...terms,accepted:false}};
  const day=E.riyadhDay(now),q=sql=>env.DB.prepare(sql);
  const [rows,attemptsRaw,cards,done,activity,daily,dose,profile,dailyCorrect,wins,cohort,student]=await Promise.all([
    visibleItems(env,now),
    q('SELECT id,item_id,mode,correct,total,percent,domains,seconds,submitted_at FROM ethraa_attempts WHERE student_key=? ORDER BY submitted_at').bind(key).all(),
    q('SELECT item_id,status,box,next_review_at,reviews FROM ethraa_cards WHERE student_key=?').bind(key).all(),
    q('SELECT item_id FROM ethraa_done WHERE student_key=?').bind(key).all(),
    q('SELECT day FROM ethraa_activity WHERE student_key=? ORDER BY day DESC LIMIT 400').bind(key).all(),
    q('SELECT * FROM ethraa_daily WHERE student_key=? AND day=?').bind(key,day).first(),
    q('SELECT 1 FROM ethraa_dose WHERE student_key=? AND day=?').bind(key,day).first(),
    q('SELECT exam_date,exam_type FROM ethraa_profile WHERE student_key=?').bind(key).first(),
    q('SELECT count(*) n FROM ethraa_daily WHERE student_key=? AND correct=1').bind(key).first(),
    q("SELECT student_key,display_name,license,year,tip,status FROM ethraa_wins WHERE status='approved' OR student_key=? ORDER BY reviewed_at DESC LIMIT 30").bind(key).all(),
    q("SELECT item_id,round(avg(percent)) avg FROM ethraa_attempts WHERE mode='exam' AND student_key<>? GROUP BY item_id HAVING count(DISTINCT student_key)>=3").bind(key).all(),
    deps.firebaseRead('students/'+key,auth.token).catch(()=>null)
  ]);
  const attempts=(attemptsRaw.results||[]).map(a=>({...a,domains:parse(a.domains,{})})),examAttempts=attempts.filter(a=>a.mode==='exam');
  const cardRows=cards.results||[],doneIds=new Set((done.results||[]).map(d=>d.item_id)),days=(activity.results||[]).map(a=>a.day);
  const cardIds=new Set(rows.filter(r=>r.kind==='card').map(r=>r.id)),sessionIds=rows.filter(r=>r.kind==='session').map(r=>r.id);
  const mastered=cardRows.filter(c=>(cardIds.has(c.item_id)||c.item_id.startsWith('q:'))&&E.mastered(c)).length;
  const readiness=E.readiness({examPercents:examAttempts.map(a=>a.percent),cardsMastered:cardRows.filter(c=>cardIds.has(c.item_id)&&E.mastered(c)).length,cardTotal:cardIds.size,sessionsDone:sessionIds.filter(id=>doneIds.has(id)).length,sessionTotal:sessionIds.length});
  const level=E.level(E.points({activeDays:days.length,exams:examAttempts.length,mastered,done:doneIds.size,dailyCorrect:dailyCorrect?.n||0}));
  const composed=composeDose(key,day,rows,cardRows,attempts,now),pick=composed.daily;
  const answered=pick&&daily&&daily.item_id===pick.itemId&&daily.question_index===pick.index;
  const dailyQuestion=pick&&{itemId:pick.itemId,index:pick.index,q:pick.question.q,options:pick.question.options,domain:pick.question.domain||'عام',...(answered?{choice:daily.choice,answer:pick.question.answer,correct:!!daily.correct,explain:pick.question.explain||''}:{})};
  const cohortAvg=Object.fromEntries((cohort.results||[]).map(r=>[r.item_id,r.avg]));
  const own=(wins.results||[]).find(w=>w.student_key===key);
  return {
    member:true,agreement:{...terms,accepted:true},day,
    card:{name:fullName(student),firstName:student?.firstName||fullName(student).split(' ')[0]||'',id:student?.id||'',batch:student?.batch||'',plan:student?.planType||student?.program||'',memberSince:signed?.accepted_at||''},
    stats:{streak:E.streak(days,now),exams:examAttempts.length,mastered,level},
    profile:{examDate:profile?.exam_date||'',examType:profile?.exam_type||'',daysLeft:E.daysUntil(profile?.exam_date,now)},
    readiness,readinessLabel:E.readinessLabel(readiness),target:E.READY_TARGET,domains:domainTotals(examAttempts).sort((a,b)=>b.percent-a.percent),
    week:days.filter(d=>d>=E.riyadhDay(now-6*864e5)),
    dose:{completed:!!dose,dailyQuestion,cards:composed.cards,questions:composed.questions.map(p=>({itemId:p.itemId,index:p.index,q:p.question.q,options:p.question.options,domain:p.question.domain||'عام'})),focus:composed.focus,tip:composed.tip},
    items:rows.map(r=>({...E.publicItem(r),...(r.kind==='exam'?{cohortAvg:cohortAvg[r.id]??null}:{})})),
    progress:{attempts,cards:cardRows,done:[...doneIds]},
    wins:(wins.results||[]).filter(w=>w.status==='approved').map(({display_name,license,year,tip})=>({name:display_name,license,year,tip})),
    myWin:own?{license:own.license,year:own.year,tip:own.tip,status:own.status}:null,
    licenses:LICENSES
  };
}

async function adminView(env,deps,auth,now){
  const q=sql=>env.DB.prepare(sql),day=E.riyadhDay(now),weekAgo=E.riyadhDay(now-6*864e5);
  const [items,access,attempts,cards,done,activity,members,terms,doseToday,wins,examAnswers,views]=await Promise.all([
    q('SELECT * FROM ethraa_items ORDER BY kind,pinned DESC,sort_order,created_at DESC').all(),
    q('SELECT * FROM ethraa_access').all(),
    q("SELECT student_key,count(*) n,avg(percent) avg_percent FROM ethraa_attempts WHERE mode='exam' GROUP BY student_key").all(),
    q('SELECT student_key,sum(CASE WHEN box>=3 THEN 1 ELSE 0 END) mastered FROM ethraa_cards GROUP BY student_key').all(),
    q('SELECT student_key,count(*) n FROM ethraa_done GROUP BY student_key').all(),
    q('SELECT student_key,max(day) last_day,count(*) days FROM ethraa_activity GROUP BY student_key').all(),
    q('SELECT DISTINCT m.student_key FROM graduation_project_group_members m JOIN graduation_project_grades g ON g.group_id=m.group_id').all().catch(()=>({results:[]})),
    agreement(env),
    q('SELECT count(*) n FROM ethraa_dose WHERE day=?').bind(day).first(),
    q('SELECT * FROM ethraa_wins ORDER BY created_at DESC').all(),
    q("SELECT item_id,answers FROM ethraa_attempts WHERE mode='exam'").all(),
    q('SELECT item_id,count(*) n FROM ethraa_done GROUP BY item_id').all()
  ]);
  const accepted=(await q('SELECT student_key,accepted_at FROM ethraa_agreements WHERE version=?').bind(terms.version).all()).results||[];
  const students=await deps.firebaseRead('students',auth.token)||{};
  const by=rows=>Object.fromEntries((rows.results||rows||[]).map(r=>[r.student_key,r]));
  const overrides=by(access),graded=new Set((members.results||[]).map(r=>r.student_key)),stats={exams:by(attempts),cards:by(cards),done:by(done),activity:by(activity),accepted:by(accepted)};
  const roster=[...new Set([...graded,...Object.keys(overrides)])].map(key=>{const s=students[key]||{},o=overrides[key];return {studentKey:key,id:s.id||'',name:fullName(s)||key,batch:s.batch||'',automatic:graded.has(key),override:o?.mode||'',member:o?o.mode==='granted':graded.has(key),acceptedAt:stats.accepted[key]?.accepted_at||'',exams:stats.exams[key]?.n||0,avgPercent:Math.round(stats.exams[key]?.avg_percent||0),cardsMastered:stats.cards[key]?.mastered||0,done:stats.done[key]?.n||0,activeDays:stats.activity[key]?.days||0,lastDay:stats.activity[key]?.last_day||''};}).sort((a,b)=>Number(b.member)-Number(a.member)||a.name.localeCompare(b.name,'ar'));
  const answersByItem={};for(const a of examAnswers.results||[])(answersByItem[a.item_id]=answersByItem[a.item_id]||[]).push({answers:parse(a.answers,[])});
  const viewsByItem=Object.fromEntries((views.results||[]).map(v=>[v.item_id,v.n]));
  const itemRows=(items.results||[]).map(row=>{const data=parse(row.data,{}),tries=answersByItem[row.id]||[],percents=tries.map(t=>E.score(data.questions||[],t.answers).percent);return {...row,data,published:!!row.published,pinned:!!row.pinned,stats:row.kind==='exam'?{attempts:tries.length,avg:percents.length?Math.round(percents.reduce((a,b)=>a+b,0)/percents.length):null}:{views:viewsByItem[row.id]||0}};});
  const hardest=itemRows.filter(r=>r.kind==='exam').flatMap(r=>E.questionStats(r.data.questions,answersByItem[r.id]).map(s=>({...s,itemId:r.id,exam:r.title}))).filter(s=>s.seen).sort((a,b)=>a.rate-b.rate||b.seen-a.seen).slice(0,6);
  const memberRows=roster.filter(r=>r.member);
  return {
    overview:{members:memberRows.length,active7:memberRows.filter(r=>r.lastDay>=weekAgo).length,doseToday:doseToday?.n||0,licensed:(wins.results||[]).filter(w=>w.status==='approved').length,newFromProjects:memberRows.filter(r=>r.automatic&&!r.override).length},
    items:itemRows,hardest,roster,agreement:terms,
    wins:(wins.results||[]).map(w=>({...w,fullName:fullName(students[w.student_key])||w.display_name})),
    directory:Object.entries(students).map(([key,s])=>({studentKey:key,id:s.id||'',name:fullName(s),batch:s.batch||''})).filter(s=>s.name)
  };
}

export async function handleEthraa(request,env,auth,path,deps,now=Date.now()){
  if(!path.startsWith('/student/ethraa')&&!path.startsWith('/admin/ethraa'))return null;
  if(path.startsWith('/student/ethraa')){
    role(auth,'student');const key=auth.profile.studentKey;if(!key)fail('STUDENT_LINK_MISSING',403);
    const member=await isMember(env,key);
    if(path==='/student/ethraa/status'&&request.method==='GET')return {data:{member}};
    if(!member)fail('ETHRAA_MEMBERS_ONLY',403);
    if(path==='/student/ethraa'&&request.method==='GET'){const data=await studentHome(env,deps,auth,key,now);if(data.agreement.accepted)await touch(env,key,now);return {data};}
    if(path==='/student/ethraa/agreement'&&request.method==='POST'){
      const b=await body(request),terms=await agreement(env);if(b.accept!==true||Number(b.version)!==terms.version)fail('AGREEMENT_NOT_ACCEPTED');
      await env.DB.prepare('INSERT OR IGNORE INTO ethraa_agreements VALUES (?,?,?)').bind(key,terms.version,iso(now)).run();
      await touch(env,key,now);
      return {data:await studentHome(env,deps,auth,key,now)};
    }
    const terms=await agreement(env);
    if(!await env.DB.prepare('SELECT 1 FROM ethraa_agreements WHERE student_key=? AND version=?').bind(key,terms.version).first())fail('AGREEMENT_REQUIRED',403);
    const ok=async data=>{await touch(env,key,now);return {data};};
    const examMatch=path.match(/^\/student\/ethraa\/exam\/([\w-]+)(\/submit)?$/);
    if(examMatch&&!examMatch[2]&&request.method==='GET'){const row=await visibleItem(env,examMatch[1],'exam',now);return {data:{item:E.publicItem(row),questions:E.examQuestions(row)}};}
    if(examMatch&&examMatch[2]&&request.method==='POST'){
      const row=await visibleItem(env,examMatch[1],'exam',now),b=await body(request),data=parse(row.data,{}),questions=data.questions||[];
      if(!Array.isArray(b.answers)||b.answers.length>questions.length)fail('INVALID_ANSWERS');
      const answers=questions.map((_,i)=>Number.isInteger(b.answers[i])?b.answers[i]:null),mode=b.mode==='practice'?'practice':'exam',result=E.score(questions,answers);
      const seconds=Math.max(0,Math.min(Math.trunc(Number(b.seconds)||0),(data.minutes||300)*60+120));
      const [previous,cohort]=await Promise.all([
        env.DB.prepare('SELECT percent FROM ethraa_attempts WHERE student_key=? AND item_id=? AND mode=? ORDER BY submitted_at DESC LIMIT 1').bind(key,row.id,mode).first(),
        env.DB.prepare("SELECT round(avg(percent)) avg,count(DISTINCT student_key) n FROM ethraa_attempts WHERE item_id=? AND mode='exam' AND student_key<>?").bind(row.id,key).first()
      ]);
      const id=crypto.randomUUID();
      await env.DB.prepare('INSERT INTO ethraa_attempts VALUES (?,?,?,?,?,?,?,?,?,?,?)').bind(id,row.id,key,mode,result.correct,result.total,result.percent,JSON.stringify(answers),JSON.stringify(result.domains),seconds,iso(now)).run();
      // Cohort average only once three other graduates have sat the exam, so no single result can be inferred.
      return ok({attemptId:id,...result,seconds,previous:previous?.percent??null,cohortAvg:(cohort?.n||0)>=3?cohort.avg:null,questions:E.examQuestions(row)});
    }
    if(path==='/student/ethraa/card'&&request.method==='POST'){
      const b=await body(request);if(!E.CARD_RESULTS.includes(b.result))fail('INVALID_RESULT');
      const itemId=String(b.itemId||'');
      if(itemId.startsWith('q:')){if(!await env.DB.prepare('SELECT 1 FROM ethraa_cards WHERE student_key=? AND item_id=?').bind(key,itemId).first())fail('ITEM_NOT_FOUND',404);}
      else await visibleItem(env,itemId,'card',now);
      const prev=await env.DB.prepare('SELECT * FROM ethraa_cards WHERE student_key=? AND item_id=?').bind(key,itemId).first(),next=E.nextCard(prev,b.result,now);
      await env.DB.prepare('INSERT INTO ethraa_cards VALUES (?,?,?,?,?,?,?) ON CONFLICT(student_key,item_id) DO UPDATE SET status=excluded.status,box=excluded.box,next_review_at=excluded.next_review_at,reviews=excluded.reviews,updated_at=excluded.updated_at').bind(key,itemId,next.status,next.box,next.next_review_at,next.reviews,iso(now)).run();
      return ok({itemId,...next});
    }
    if(path==='/student/ethraa/save-question'&&request.method==='POST'){
      const b=await body(request),row=await visibleItem(env,b.itemId,'exam',now),index=Number(b.index);
      if(!Number.isInteger(index)||!questionCard(row,index))fail('INVALID_QUESTION');
      if(!await env.DB.prepare('SELECT 1 FROM ethraa_attempts WHERE student_key=? AND item_id=?').bind(key,row.id).first())fail('ATTEMPT_REQUIRED',403);
      const itemId=`q:${row.id}:${index}`;
      await env.DB.prepare('INSERT OR IGNORE INTO ethraa_cards VALUES (?,?,?,?,?,?,?)').bind(key,itemId,'review',0,iso(now),0,iso(now)).run();
      return ok({itemId,...questionCard(row,index)});
    }
    if(path==='/student/ethraa/done'&&request.method==='POST'){
      const b=await body(request),row=await visibleItem(env,b.itemId,null,now);if(!['session','roadmap','announcement','resource'].includes(row.kind))fail('INVALID_ITEM');
      if(b.done===false)await env.DB.prepare('DELETE FROM ethraa_done WHERE student_key=? AND item_id=?').bind(key,row.id).run();
      else await env.DB.prepare('INSERT OR IGNORE INTO ethraa_done VALUES (?,?,?)').bind(key,row.id,iso(now)).run();
      return ok({itemId:row.id,done:b.done!==false});
    }
    if(path==='/student/ethraa/daily'&&request.method==='POST'){
      const b=await body(request),day=E.riyadhDay(now),pick=E.dailyPick(questionPool(await visibleItems(env,now)),key,day);if(!pick)fail('NO_DAILY_QUESTION',404);
      const choice=Number(b.choice);if(!Number.isInteger(choice)||choice<0||choice>=pick.question.options.length)fail('INVALID_CHOICE');
      await env.DB.prepare('INSERT OR IGNORE INTO ethraa_daily VALUES (?,?,?,?,?,?,?)').bind(key,day,pick.itemId,pick.index,choice,choice===pick.question.answer?1:0,iso(now)).run();
      const saved=await env.DB.prepare('SELECT * FROM ethraa_daily WHERE student_key=? AND day=?').bind(key,day).first();
      return ok({choice:saved.choice,correct:!!saved.correct,answer:pick.question.answer,explain:pick.question.explain||''});
    }
    // Answers are revealed only for the questions in today's dose, so this cannot be used to harvest a mock exam.
    if(path==='/student/ethraa/practice'&&request.method==='POST'){
      const b=await body(request),rows=await visibleItems(env,now),[cards,attempts]=await Promise.all([
        env.DB.prepare('SELECT item_id,status,box,next_review_at FROM ethraa_cards WHERE student_key=?').bind(key).all(),
        env.DB.prepare('SELECT domains FROM ethraa_attempts WHERE student_key=?').bind(key).all()]);
      const dose=composeDose(key,E.riyadhDay(now),rows,cards.results||[],(attempts.results||[]).map(a=>({domains:parse(a.domains,{})})),now);
      const hit=dose.questions.find(p=>p.itemId===b.itemId&&p.index===Number(b.index));if(!hit)fail('NOT_IN_TODAYS_DOSE',403);
      const choice=Number(b.choice);if(!Number.isInteger(choice)||choice<0||choice>=hit.question.options.length)fail('INVALID_CHOICE');
      return ok({correct:choice===hit.question.answer,answer:hit.question.answer,explain:hit.question.explain||''});
    }
    if(path==='/student/ethraa/dose/complete'&&request.method==='POST'){await env.DB.prepare('INSERT OR IGNORE INTO ethraa_dose VALUES (?,?,?)').bind(key,E.riyadhDay(now),iso(now)).run();return ok({completed:true});}
    if(path==='/student/ethraa/profile'&&request.method==='POST'){
      const b=await body(request),date=String(b.examDate||'');
      if(date&&(!/^\d{4}-\d{2}-\d{2}$/.test(date)||isNaN(Date.parse(date))))fail('INVALID_DATE');
      const type=LICENSES.includes(b.examType)?b.examType:'';
      await env.DB.prepare('INSERT INTO ethraa_profile VALUES (?,?,?,?) ON CONFLICT(student_key) DO UPDATE SET exam_date=excluded.exam_date,exam_type=excluded.exam_type,updated_at=excluded.updated_at').bind(key,date||null,type,iso(now)).run();
      return ok({examDate:date,examType:type,daysLeft:E.daysUntil(date,now)});
    }
    if(path==='/student/ethraa/win'&&request.method==='POST'){
      const b=await body(request),license=String(b.license||''),year=Math.trunc(Number(b.year)),tip=String(b.tip||'').trim().slice(0,280);
      if(!LICENSES.includes(license)||year<2015||year>new Date(now).getUTCFullYear())fail('INVALID_WIN');
      const student=await deps.firebaseRead('students/'+key,auth.token);
      await env.DB.prepare("INSERT INTO ethraa_wins (student_key,display_name,license,year,tip,status,created_at) VALUES (?,?,?,?,?,'pending',?) ON CONFLICT(student_key) DO UPDATE SET display_name=excluded.display_name,license=excluded.license,year=excluded.year,tip=excluded.tip,status='pending',created_at=excluded.created_at,reviewed_by='',reviewed_at=NULL").bind(key,shortName(student)||'خريج سلوكيرا',license,year,tip,iso(now)).run();
      return ok({status:'pending',license,year,tip});
    }
    fail('NOT_FOUND',404);
  }
  role(auth,...ADMIN);const editor=auth.profile.username||auth.uid,stamp=iso(now);
  if(path==='/admin/ethraa'&&request.method==='GET')return {data:await adminView(env,deps,auth,now)};
  if(path==='/admin/ethraa/item'&&request.method==='POST'){
    const b=await body(request),{item,error}=E.validateItem(b);if(error)fail(error);
    const id=b.id?String(b.id):crypto.randomUUID();
    if(b.id){const existing=await env.DB.prepare('SELECT kind FROM ethraa_items WHERE id=?').bind(id).first();if(!existing)fail('ITEM_NOT_FOUND',404);if(existing.kind!==item.kind)fail('KIND_CHANGE_NOT_ALLOWED');}
    await env.DB.prepare('INSERT INTO ethraa_items VALUES (?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,body=excluded.body,data=excluded.data,published=excluded.published,pinned=excluded.pinned,sort_order=excluded.sort_order,publish_at=excluded.publish_at,updated_at=excluded.updated_at')
      .bind(id,item.kind,item.title,item.body,JSON.stringify(item.data),item.published,item.pinned,item.sort_order,item.publish_at,editor,stamp,stamp).run();
    return {data:{id}};
  }
  if(path==='/admin/ethraa/item/delete'&&request.method==='POST'){
    const id=String((await body(request)).id||'');
    await env.DB.batch([env.DB.prepare('DELETE FROM ethraa_items WHERE id=?').bind(id),env.DB.prepare('DELETE FROM ethraa_cards WHERE item_id=? OR item_id LIKE ?').bind(id,`q:${id}:%`),env.DB.prepare('DELETE FROM ethraa_done WHERE item_id=?').bind(id)]);
    return {data:{deleted:id}};
  }
  if(path==='/admin/ethraa/access'&&request.method==='POST'){
    const b=await body(request),key=String(b.studentKey||'');if(!/^[\w-]{1,80}$/.test(key))fail('INVALID_STUDENT');
    if(b.mode==='auto')await env.DB.prepare('DELETE FROM ethraa_access WHERE student_key=?').bind(key).run();
    else if(['granted','revoked'].includes(b.mode))await env.DB.prepare('INSERT INTO ethraa_access VALUES (?,?,?,?,?) ON CONFLICT(student_key) DO UPDATE SET mode=excluded.mode,note=excluded.note,updated_by=excluded.updated_by,updated_at=excluded.updated_at').bind(key,b.mode,String(b.note||'').slice(0,300),editor,stamp).run();
    else fail('INVALID_MODE');
    return {data:{studentKey:key,mode:b.mode}};
  }
  if(path==='/admin/ethraa/win'&&request.method==='POST'){
    const b=await body(request);if(!['approved','rejected','pending'].includes(b.status))fail('INVALID_STATUS');
    const res=await env.DB.prepare('UPDATE ethraa_wins SET status=?,reviewed_by=?,reviewed_at=? WHERE student_key=?').bind(b.status,editor,stamp,String(b.studentKey||'')).run();
    if(!(res.meta?.changes??res.changes))fail('WIN_NOT_FOUND',404);
    return {data:{studentKey:b.studentKey,status:b.status}};
  }
  if(path==='/admin/ethraa/agreement'&&request.method==='POST'){
    const b=await body(request),current=await agreement(env),text=String(b.text||'').trim().slice(0,12000);if(!text)fail('TEXT_REQUIRED');
    // Any change to the wording asks every member to accept again.
    const next={version:text===current.text?current.version:current.version+1,text};
    await env.DB.prepare("INSERT INTO ethraa_settings VALUES ('agreement',?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_by=excluded.updated_by,updated_at=excluded.updated_at").bind(JSON.stringify(next),editor,stamp).run();
    return {data:next};
  }
  fail('NOT_FOUND',404);
}
