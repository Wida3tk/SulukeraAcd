import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {handleEthraa} from './src/ethraa.js';
const E=globalThis.SulukeraEthraa;
function fixture(){
  const sql=new DatabaseSync(':memory:');
  for(const file of ['graduation_projects.sql','ethraa.sql'])sql.exec(readFileSync(new URL('./'+file,import.meta.url),'utf8'));
  const wrap=q=>{const s=sql.prepare(q);const bound=(...a)=>({first:async()=>s.get(...a)||null,all:async()=>({results:s.all(...a)}),run:async()=>s.run(...a)});return {...bound(),bind:bound};};
  return {sql,DB:{prepare:wrap,batch:async list=>{for(const st of list)await st.run();}}};
}
const students={grad:{id:'S1',firstName:'ريم',lastName:'القفاري',batch:'Q1'},old:{id:'S0',firstName:'مينه'},current:{id:'S2',firstName:'طالبة'}};
const deps={firebaseRead:async path=>path==='students'?students:path.startsWith('students/')?students[path.slice(9)]||null:null};
const auth=(role,key)=>({uid:'u-'+(key||role),token:'t',profile:{role,studentKey:key,username:role}});
const call=async(env,who,path,payload,now)=>{try{return (await handleEthraa(new Request('https://t.invalid'+path,{method:payload?'POST':'GET',...(payload?{body:JSON.stringify(payload)}:{})}),env,who,path,deps,now)).data;}catch(e){return {error:e.message,status:e.status};}};
const admin=auth('admin'),grad=auth('student','grad'),old=auth('student','old'),current=auth('student','current');
const exam={kind:'exam',title:'تجريبي 1',published:true,data:{minutes:10,questions:[{q:'س1',options:['أ','ب'],answer:1,explain:'لأن',domain:'القياس'},{q:'س2',options:['أ','ب','ج'],answer:0,domain:'الأخلاقيات'}]}};
function gradeGroup(env){env.sql.exec("INSERT INTO graduation_project_group_members VALUES ('g1','grad');INSERT INTO graduation_project_grades (group_id,total_score,graded_by,graded_at) VALUES ('g1',90,'x','2026-11-20');");}

test('membership is automatic after a graded project, and admin overrides add older graduates or close access',async()=>{
  const env=fixture();gradeGroup(env);
  assert.equal((await call(env,grad,'/student/ethraa/status')).member,true);
  assert.equal((await call(env,current,'/student/ethraa/status')).member,false);
  assert.equal((await call(env,current,'/student/ethraa')).status,403);
  assert.equal((await call(env,old,'/student/ethraa/status')).member,false);
  await call(env,admin,'/admin/ethraa/access',{studentKey:'old',mode:'granted'});
  assert.equal((await call(env,old,'/student/ethraa/status')).member,true);
  await call(env,admin,'/admin/ethraa/access',{studentKey:'grad',mode:'revoked'});
  assert.equal((await call(env,grad,'/student/ethraa/status')).member,false);
  await call(env,admin,'/admin/ethraa/access',{studentKey:'grad',mode:'auto'});
  assert.equal((await call(env,grad,'/student/ethraa/status')).member,true);
  assert.equal((await call(env,grad,'/admin/ethraa')).status,403);
});

test('content stays locked until the agreement is accepted; a reworded agreement asks again',async()=>{
  const env=fixture();gradeGroup(env);await call(env,admin,'/admin/ethraa/item',exam);
  const first=await call(env,grad,'/student/ethraa');
  assert.equal(first.agreement.accepted,false);assert.equal(first.items,undefined);
  const items=(await call(env,admin,'/admin/ethraa')).items;
  assert.equal((await call(env,grad,'/student/ethraa/exam/'+items[0].id)).status,403);
  assert.ok((await call(env,grad,'/student/ethraa/agreement',{accept:true,version:1})).items.length);
  await call(env,admin,'/admin/ethraa/agreement',{text:'نص جديد'});
  assert.equal((await call(env,grad,'/student/ethraa')).agreement.accepted,false);
});

test('exam answers never reach the student before submission, and scoring happens on the server',async()=>{
  const env=fixture();gradeGroup(env);await call(env,admin,'/admin/ethraa/item',exam);await call(env,admin,'/admin/ethraa/item',{...exam,title:'مسودة',published:false});
  await call(env,grad,'/student/ethraa/agreement',{accept:true,version:1});
  const home=await call(env,grad,'/student/ethraa');
  assert.equal(home.items.length,1,'drafts stay hidden');assert.ok(!JSON.stringify(home.items).includes('"answer"'));
  const id=home.items[0].id,paper=await call(env,grad,'/student/ethraa/exam/'+id);
  assert.ok(!JSON.stringify(paper).includes('answer')&&!JSON.stringify(paper).includes('لأن'));
  const result=await call(env,grad,'/student/ethraa/exam/'+id+'/submit',{answers:[1,2],seconds:99});
  assert.equal(result.correct,1);assert.equal(result.percent,50);assert.deepEqual(result.domains,{القياس:{correct:1,total:1},الأخلاقيات:{correct:0,total:1}});
  assert.equal(result.review[0].explain,'لأن');
  const after=await call(env,grad,'/student/ethraa');
  assert.equal(after.readiness,50);assert.equal(after.stats.streak,1);
});

test('cards follow Leitner boxes and the daily question is fixed per student per day',async()=>{
  const env=fixture();gradeGroup(env);await call(env,admin,'/admin/ethraa/item',exam);
  const {id:cardId}=await call(env,admin,'/admin/ethraa/item',{kind:'card',title:'الدقة',published:true,data:{front:'الدقة',back:'تعريف'}});
  await call(env,grad,'/student/ethraa/agreement',{accept:true,version:1});
  const now=Date.parse('2026-12-14T09:00:00Z');
  assert.equal((await call(env,grad,'/student/ethraa/card',{itemId:cardId,result:'good'},now)).box,1);
  assert.equal((await call(env,grad,'/student/ethraa/card',{itemId:cardId,result:'easy'},now)).box,3);
  const back=await call(env,grad,'/student/ethraa/card',{itemId:cardId,result:'again'},now);
  assert.equal(back.box,1);assert.equal(back.status,'review');assert.equal(back.next_review_at,new Date(now+10*60e3).toISOString());
  const home=await call(env,grad,'/student/ethraa',null,now);
  assert.equal(home.dose.dailyQuestion.answer,undefined);
  const answer=await call(env,grad,'/student/ethraa/daily',{choice:0},now);
  const again=await call(env,grad,'/student/ethraa/daily',{choice:1},now);
  assert.equal(again.choice,answer.choice,'first answer of the day is kept');
  assert.equal((await call(env,grad,'/student/ethraa',null,now)).dose.dailyQuestion.choice,0);
});

test('admin validation rejects unsafe links and broken questions',async()=>{
  const env=fixture();
  assert.equal((await call(env,admin,'/admin/ethraa/item',{kind:'session',title:'ج',data:{videoUrl:'http://x.com/v'}})).error,'HTTPS_LINK_REQUIRED');
  assert.equal((await call(env,admin,'/admin/ethraa/item',{kind:'session',title:'ج',data:{videoUrl:'javascript:alert(1)'}})).error,'HTTPS_LINK_REQUIRED');
  assert.equal((await call(env,admin,'/admin/ethraa/item',{kind:'exam',title:'ت',data:{minutes:5,questions:[{q:'س',options:['أ'],answer:0}]}})).error,'INVALID_QUESTION');
  const roster=(await call(env,admin,'/admin/ethraa')).directory;assert.equal(roster.length,3);
});

test('model helpers: paste import, readiness weights, streak and embeds',()=>{
  const {questions,errors}=E.parseQuestions('ما هو التعزيز؟\nأ) عقاب\n*ب) زيادة السلوك\nالتفسير: يزيد احتمال السلوك\nالمجال: المبادئ\n\nسؤال بلا إجابة\nأ) س\nب) ص');
  assert.equal(questions.length,1);assert.deepEqual(errors,[2]);
  assert.deepEqual(questions[0],{q:'ما هو التعزيز؟',options:['عقاب','زيادة السلوك'],answer:1,explain:'يزيد احتمال السلوك',domain:'المبادئ'});
  assert.equal(E.readiness({examPercents:[40,80,90,100],cardsMastered:5,cardTotal:10,sessionsDone:0,sessionTotal:4}),67);
  assert.equal(E.readiness(),0);
  const now=Date.parse('2026-12-14T09:00:00Z');
  assert.equal(E.streak(['2026-12-13','2026-12-12','2026-12-10'],now),2);
  assert.equal(E.streak(['2026-12-14','2026-12-13'],now),2);
  assert.equal(E.embedUrl('https://www.youtube.com/watch?v=abc'),'https://www.youtube-nocookie.com/embed/abc');
  assert.equal(E.embedUrl('https://drive.google.com/file/d/XYZ/view'),'https://drive.google.com/file/d/XYZ/preview');
  assert.equal(E.embedUrl('https://evil.example/x'),'');
});

test('daily dose: practice answers only for today\'s questions, completion recorded, weak domain first',async()=>{
  const env=fixture();gradeGroup(env);
  const big={...exam,data:{minutes:10,questions:[...exam.data.questions,{q:'س3',options:['أ','ب'],answer:0,domain:'الأخلاقيات'},{q:'س4',options:['أ','ب'],answer:1,domain:'الأخلاقيات'},{q:'س5',options:['أ','ب'],answer:0,domain:'القياس'}]}};
  const {id}=await call(env,admin,'/admin/ethraa/item',big);await call(env,admin,'/admin/ethraa/item',{kind:'announcement',title:'نصيحة',body:'راجعي يوميًا',published:true,data:{category:'tip'}});
  await call(env,grad,'/student/ethraa/agreement',{accept:true,version:1});
  await call(env,grad,'/student/ethraa/exam/'+id+'/submit',{answers:[1,0,1,0,0]});
  const home=await call(env,grad,'/student/ethraa');
  assert.equal(home.dose.focus,'الأخلاقيات');assert.ok(home.dose.questions.length>=1);assert.equal(home.dose.tip.title,'نصيحة');
  assert.ok(home.dose.questions.every(q=>q.answer===undefined));
  const q=home.dose.questions[0],res=await call(env,grad,'/student/ethraa/practice',{itemId:q.itemId,index:q.index,choice:0});
  assert.equal(typeof res.correct,'boolean');
  const other=[0,1,2,3,4].find(i=>!home.dose.questions.some(d=>d.index===i));
  assert.equal((await call(env,grad,'/student/ethraa/practice',{itemId:id,index:other,choice:0})).error,'NOT_IN_TODAYS_DOSE');
  await call(env,grad,'/student/ethraa/dose/complete',{});
  assert.equal((await call(env,grad,'/student/ethraa')).dose.completed,true);
  assert.equal((await call(env,admin,'/admin/ethraa')).overview.doseToday,1);
});

test('exam date countdown, levels, saved questions become personal cards, cohort average needs three others',async()=>{
  const env=fixture();gradeGroup(env);const {id}=await call(env,admin,'/admin/ethraa/item',exam);
  await call(env,grad,'/student/ethraa/agreement',{accept:true,version:1});
  const now=Date.parse('2026-12-14T09:00:00Z');
  assert.equal((await call(env,grad,'/student/ethraa/profile',{examDate:'2027-01-25',examType:'QASP-S'},now)).daysLeft,42);
  assert.equal((await call(env,grad,'/student/ethraa/profile',{examDate:'25/01/2027'},now)).error,'INVALID_DATE');
  assert.equal((await call(env,grad,'/student/ethraa/save-question',{itemId:id,index:1})).error,'ATTEMPT_REQUIRED');
  const r=await call(env,grad,'/student/ethraa/exam/'+id+'/submit',{answers:[0,0]},now);
  assert.equal(r.previous,null);assert.equal(r.cohortAvg,null);
  const saved=await call(env,grad,'/student/ethraa/save-question',{itemId:id,index:1},now);
  assert.equal(saved.back,'أ');
  const home=await call(env,grad,'/student/ethraa',null,now);
  assert.ok(home.dose.cards.some(c=>c.personal&&c.front==='س2'));
  assert.equal(home.profile.daysLeft,42);assert.equal(home.card.name,'ريم القفاري');assert.ok(home.stats.level.points>0);
  for(const k of ['a','b','c']){env.sql.exec(`INSERT INTO ethraa_attempts VALUES ('x${k}','${id}','${k}','exam',2,2,100,'[1,0]','{}',1,'2026-12-01')`);}
  const second=await call(env,grad,'/student/ethraa/exam/'+id+'/submit',{answers:[1,0]},now);
  assert.equal(second.previous,50);assert.equal(second.cohortAvg,100);
  const hardest=(await call(env,admin,'/admin/ethraa',null,now)).hardest;assert.equal(hardest[0].q,'س1');
});

test('scheduled items stay hidden until their time; success wall needs approval and shows a short name',async()=>{
  const env=fixture();gradeGroup(env);const now=Date.parse('2026-12-14T09:00:00Z');
  await call(env,admin,'/admin/ethraa/item',{kind:'resource',title:'لاحقًا',published:true,publishAt:'2026-12-20T05:00:00Z',data:{url:'https://example.com/a.pdf'}});
  await call(env,grad,'/student/ethraa/agreement',{accept:true,version:1});
  assert.equal((await call(env,grad,'/student/ethraa',null,now)).items.length,0);
  assert.equal((await call(env,grad,'/student/ethraa',null,Date.parse('2026-12-21T00:00:00Z'))).items.length,1);
  assert.equal((await call(env,grad,'/student/ethraa/win',{license:'QASP-S',year:2026,tip:'لا تؤجلي'},now)).status,'pending');
  assert.equal((await call(env,grad,'/student/ethraa',null,now)).wins.length,0);
  await call(env,admin,'/admin/ethraa/win',{studentKey:'grad',status:'approved'});
  const wins=(await call(env,grad,'/student/ethraa',null,now)).wins;
  assert.deepEqual(wins,[{name:'ريم ا.',license:'QASP-S',year:2026,tip:'لا تؤجلي'}]);
  assert.equal((await call(env,grad,'/student/ethraa/win',{license:'X',year:2026})).error,'INVALID_WIN');
});

test('the exam list shows a group average only after three other graduates sat the exam',async()=>{
  const env=fixture();gradeGroup(env);const {id}=await call(env,admin,'/admin/ethraa/item',exam);await call(env,grad,'/student/ethraa/agreement',{accept:true,version:1});
  const sit=(who,percent)=>env.sql.exec(`INSERT INTO ethraa_attempts VALUES ('${who}${percent}','${id}','${who}','exam',1,2,${percent},'[]','{}',60,'2026-12-01T09:00:00Z')`);
  const average=async()=>(await call(env,grad,'/student/ethraa')).items.find(i=>i.id===id).cohortAvg;
  sit('a',50);sit('b',100);sit('grad',0);assert.equal(await average(),null);
  sit('c',90);assert.equal(await average(),80);
});
