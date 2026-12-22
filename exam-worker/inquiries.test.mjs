import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {handleInquiries,dueAt} from './src/inquiries.js';
function fixture(){
  const sql=new DatabaseSync(':memory:');sql.exec(readFileSync(new URL('./inquiries.sql',import.meta.url),'utf8'));
  const stmt=(q,a=[])=>({bind:(...b)=>stmt(q,b),all:async()=>({results:sql.prepare(q).all(...a)}),first:async()=>sql.prepare(q).get(...a)||null,run:async()=>({meta:{changes:Number(sql.prepare(q).run(...a).changes)}})});
  const db={subjects:{c1:{name:'مقرر أول',batch:'B1',lecturerUserId:'dr.a'},c2:{name:'مقرر ثان',lecturerUserId:'dr.b'},c3:{name:'بلا محاضر'}},users:{u1:{username:'dr.a',name:'محاضر أول'},u2:{username:'dr.b',name:'محاضر ثان'}}};
  const students={s:{firstName:'ريم',lastName:'تجريبي',batch:'B1',phone:'0500000000'},x:{firstName:'سارة',batch:'B1'}};
  const profiles={manager:{role:'admin',name:'مدير'},staff:{role:'admin',name:'موظف',adminProfile:'assistant'},viewer:{role:'admin',adminProfile:'executive'},a:{role:'lecturer',username:'dr.a'},b:{role:'lecturer',username:'dr.b'},s:{role:'student',studentKey:'s'},x:{role:'student',studentKey:'x'}};
  const call=async(who,path,body)=>(await handleInquiries(new Request('https://t'+path,body?{method:'POST',body:JSON.stringify(body)}:{}),{DB:{prepare:q=>stmt(q)}},{uid:'uid-'+who,token:'t',profile:profiles[who]},path.split('?')[0],{firebaseRead:async p=>p.split('/').reduce((n,k)=>n?.[k],db),studentContext:async auth=>({studentKey:auth.profile.studentKey,student:students[auth.profile.studentKey],subjectKeys:new Set(['c1','c3','professional_x'])})}))?.data;
  return {call,sql,db};
}
const ask=(more={})=>({subjectKey:'c1',kind:'content',lecture:2,question:'ما الفرق بين المفهومين؟',...more});
test('question goes to the administration, then the lecturer, then back for approval, and the trainee never sees the route',async()=>{
  const f=fixture();const {inquiries:[mine]}=await f.call('s','/inquiries',ask());
  assert.equal(mine.answered,false);assert.deepEqual((await f.call('a','/inquiries')).inquiries,[]);
  let [q]=(await f.call('staff','/admin/inquiries')).inquiries;assert.equal(q.status,'new');assert.equal(q.student_name,'ريم تجريبي');
  [q]=(await f.call('staff','/admin/inquiries/forward',{id:q.id,version:q.version,note:'ملاحظة داخلية'})).inquiries;assert.equal(q.lecturer_name,'محاضر أول');
  const {inquiries:[held]}=await f.call('a','/inquiries');assert.equal(held.note,'ملاحظة داخلية');assert(!JSON.stringify(held).includes('0500000000'));assert(!('student_key' in held));
  assert.deepEqual((await f.call('b','/inquiries')).inquiries,[]);await assert.rejects(f.call('b','/inquiries/draft',{id:q.id,version:q.version,text:'رد'}),/INQUIRY_NOT_FOUND/);
  assert.deepEqual((await f.call('a','/inquiries/draft',{id:q.id,version:held.version,text:'رد المحاضر'})).inquiries,[]);
  const [hidden]=(await f.call('s','/inquiries')).inquiries;assert.deepEqual(hidden,mine);
  assert(!/محاضر أول|ملاحظة|رد المحاضر|dr\.a|version|forward|draft|lecturer/.test(JSON.stringify(hidden)));
  [q]=(await f.call('manager','/admin/inquiries')).inquiries;assert.equal(q.draft,'رد المحاضر');
  await f.call('manager','/admin/inquiries/reply',{id:q.id,version:q.version,text:q.draft});
  const [answered]=(await f.call('s','/inquiries')).inquiries;assert.equal(answered.reply,'رد المحاضر');assert(answered.answered&&answered.unread&&answered.canClarify);
  await f.call('s','/inquiries/seen',{id:q.id});assert.equal((await f.call('s','/inquiries')).inquiries[0].unread,false);
  assert.deepEqual((await f.call('manager','/admin/inquiries?id='+q.id)).events.map(e=>e.action),['asked','forwarded','drafted','approved']);
});
test('one clarification only, and it returns to the administration first',async()=>{
  const f=fixture();await f.call('s','/inquiries',ask());let [q]=(await f.call('staff','/admin/inquiries')).inquiries;
  await assert.rejects(f.call('s','/inquiries/clarify',{id:q.id,text:'توضيح مبكر'}),/CLARIFICATION_USED/);
  [q]=(await f.call('staff','/admin/inquiries/forward',{id:q.id,version:1})).inquiries;await f.call('a','/inquiries/draft',{id:q.id,version:2,text:'رد'});await f.call('staff','/admin/inquiries/reply',{id:q.id,version:3,text:'الرد الأول'});
  const [c]=(await f.call('s','/inquiries/clarify',{id:q.id,text:'أحتاج مثالًا'})).inquiries;assert.equal(c.answered,false);assert.equal(c.reply,'الرد الأول');
  assert.deepEqual((await f.call('a','/inquiries')).inquiries,[]);[q]=(await f.call('staff','/admin/inquiries')).inquiries;assert.equal(q.status,'new');assert.equal(q.draft,null);
  const [end]=(await f.call('staff','/admin/inquiries/reply',{id:q.id,version:q.version,text:'مثال'})).inquiries;assert.equal(end.reply,'الرد الأول');assert.equal(end.final_reply,'مثال');
  await assert.rejects(f.call('s','/inquiries/clarify',{id:q.id,text:'سؤال ثالث'}),/CLARIFICATION_USED/);
});
test('accounts reach only what is theirs',async()=>{
  const f=fixture();await f.call('s','/inquiries',ask());const [q]=(await f.call('staff','/admin/inquiries')).inquiries;
  for(const who of ['viewer','a','s'])await assert.rejects(f.call(who,'/admin/inquiries'),/FORBIDDEN/);
  for(const who of ['manager','viewer'])await assert.rejects(f.call(who,'/inquiries'),/FORBIDDEN/);
  assert.deepEqual((await f.call('x','/inquiries')).inquiries,[]);await assert.rejects(f.call('x','/inquiries/clarify',{id:q.id,text:'ليس سؤالي'}),/INQUIRY_NOT_FOUND/);
  await assert.rejects(f.call('a','/inquiries/draft',{id:q.id,version:1,text:'رد'}),/INQUIRY_NOT_FOUND/);
  for(const subjectKey of ['c2','professional_x','../users',''])await assert.rejects(f.call('s','/inquiries',ask({subjectKey})),/SUBJECT_ACCESS_DENIED/);
  assert.equal(await f.call('s','/inquiriesx'),undefined);
});
test('limits, bad input and stale screens are refused',async()=>{
  const f=fixture();await assert.rejects(f.call('s','/inquiries',ask({question:'قصير'})),/INVALID_QUESTION/);await assert.rejects(f.call('s','/inquiries',ask({question:'س'.repeat(1501)})),/INVALID_QUESTION/);await assert.rejects(f.call('s','/inquiries',ask({kind:'chat'})),/INVALID_KIND/);await assert.rejects(f.call('s','/inquiries',ask({lecture:9})),/INVALID_LECTURE/);
  await f.call('s','/inquiries',ask());await assert.rejects(f.call('s','/inquiries',ask()),/ALREADY_ASKED/);
  await f.call('s','/inquiries',ask({question:'سؤال ثان مختلف'}));await f.call('s','/inquiries',ask({subjectKey:'c3',question:'سؤال ثالث مختلف',lecture:null}));await assert.rejects(f.call('s','/inquiries',ask({question:'سؤال رابع مختلف'})),/TOO_MANY_OPEN/);
  const all=(await f.call('staff','/admin/inquiries')).inquiries,q=all.find(x=>x.lecture===2),none=all.find(x=>x.subject_key==='c3');
  await assert.rejects(f.call('staff','/admin/inquiries/forward',{id:none.id,version:1}),/LECTURER_MISSING/);
  await f.call('staff','/admin/inquiries/forward',{id:q.id,version:1});await assert.rejects(f.call('manager','/admin/inquiries/reply',{id:q.id,version:1,text:'رد'}),/INQUIRY_CHANGED/);
  // The administration may answer while the lecturer still holds it; the late answer is then refused.
  await f.call('manager','/admin/inquiries/reply',{id:q.id,version:2,text:'رد'});await assert.rejects(f.call('a','/inquiries/draft',{id:q.id,version:2,text:'متأخر'}),/INQUIRY_CHANGED/);await assert.rejects(f.call('staff','/admin/inquiries/reply',{id:q.id,version:3,text:'رد آخر'}),/INQUIRY_CHANGED/);
});
test('two working days skip Friday and Saturday',()=>{
  assert.equal(dueAt('2026-12-20T09:00:00.000Z'),'2026-12-22T09:00:00.000Z');
  assert.equal(dueAt('2026-12-23T09:00:00.000Z'),'2026-12-27T09:00:00.000Z');
  assert.equal(dueAt('2026-12-25T09:00:00.000Z'),'2026-12-28T21:00:00.000Z');
});
