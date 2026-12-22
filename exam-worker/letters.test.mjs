import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {handleLetters,verifyLetter,letterEmail} from './src/letters.js';
const PNG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
function fixture({mail=true}={}){
  const sql=new DatabaseSync(':memory:');sql.exec(readFileSync(new URL('./letters.sql',import.meta.url),'utf8'));
  const stmt=(q,a=[])=>({bind:(...b)=>stmt(q,b),all:async()=>({results:sql.prepare(q).all(...a)}),first:async()=>sql.prepare(q).get(...a)||null,run:async()=>({meta:{changes:Number(sql.prepare(q).run(...a).changes)}})});
  const env={DB:{prepare:q=>stmt(q),batch:async list=>{const r=[];for(const s of list)r.push(await s.run());return r;}},...(mail?{RESEND_API_KEY:'k'}:{})};
  const db={students:{s:{id:'SUL-1',firstName:'ريم',midName:'خالد',lastName:'تجريبي'}},studentRequests:{r1:{type:'certificate_request',studentKey:'s',status:'pending'},other:{type:'leave',studentKey:'s',status:'pending'}}},patches=[],mails=[],state={patchOk:true,mailOk:true};
  globalThis.fetch=async(url,o)=>{if(String(url).includes('resend')){mails.push({...JSON.parse(o.body),key:o.headers['Idempotency-Key']});return new Response('{}',{status:state.mailOk?200:422});}patches.push([url,JSON.parse(o.body)]);return new Response('{}',{status:state.patchOk?200:500});};
  const profiles={manager:{role:'admin',name:'مدير'},staff:{role:'admin',name:'موظف',adminProfile:'assistant'},viewer:{role:'admin',adminProfile:'executive'},lecturer:{role:'lecturer'},student:{role:'student',studentKey:'s'}};
  const call=async(who,path='',body)=>(await handleLetters(new Request('https://t/admin/letters'+path,body?{method:'POST',body:JSON.stringify(body)}:{}),env,{uid:who,token:'t',profile:profiles[who]},'/admin/letters'+path,{firebaseAdminToken:async()=>'admin',firebaseRead:async p=>p.split('/').reduce((n,k)=>n?.[k],db)})).data;
  return {env,call,patches,mails,state,sql};
}
const draft=(more={})=>({studentKey:'s',type:'study',wording:'f',title:'إفادة دراسة',body:'نص الإفادة',recipient:'',emailTo:'r@example.com',...more});
const ready=async f=>f.call('manager','/settings',{stamp:PNG,signatory:'الاسم',signatoryTitle:'الصفة'});
test('full path: staff prepares, manager approves, stamp and number applied, email sent, public check works',async()=>{
  const f=fixture();await ready(f);
  const {letter}=await f.call('staff','/save',draft({requestId:'r1',submit:true}));
  assert.equal(letter.status,'submitted');assert.equal(letter.student_name,'ريم خالد تجريبي');assert.equal(letter.number,null);assert.equal(f.patches.at(-1)[1].status,'awaiting_stamp');assert.equal(f.patches.at(-1)[1].letterToken,null);
  const {letter:done}=await f.call('manager','/decide',{id:letter.id,version:letter.version,action:'approve'});
  assert.match(done.number,/^SUL-\d{4}-0001$/);assert.match(done.token,/^[a-f0-9]{36}$/);assert.equal(done.email_status,'sent');assert.equal(f.mails.length,1);assert(f.mails[0].from.includes('<Care@sulukera.com>'));assert.deepEqual(f.mails[0].to,['r@example.com']);assert(f.mails[0].html.includes(done.token));
  assert.deepEqual([f.patches.at(-1)[1].status,f.patches.at(-1)[1].letterToken],['issued',done.token]);
  const seen=await verifyLetter(f.env,done.token);assert.equal(seen.status,'issued');assert.equal(seen.stamp,PNG);assert.equal(seen.signatory,'الاسم');assert(!('email_to' in seen)&&!('student_key' in seen));
  await assert.rejects(verifyLetter(f.env,'0'.repeat(36)),/LETTER_NOT_FOUND/);await assert.rejects(verifyLetter(f.env,"x' OR 1=1"),/LETTER_NOT_FOUND/);
  const {letter:gone}=await f.call('manager','/decide',{id:letter.id,version:done.version,action:'revoke',note:'خطأ في الاسم'});assert.equal(gone.status,'revoked');assert.deepEqual(await verifyLetter(f.env,done.token),{status:'revoked',number:done.number});assert.equal(f.patches.at(-1)[1].letterToken,null);
});
test('only the full administration approves, sets the stamp or sees it',async()=>{
  const f=fixture();await ready(f);const {letter}=await f.call('staff','/save',draft({submit:true}));
  for(const who of ['viewer','lecturer','student'])await assert.rejects(f.call(who),/FORBIDDEN/);
  await assert.rejects(f.call('staff','/decide',{id:letter.id,version:1,action:'approve'}),/FORBIDDEN/);await assert.rejects(f.call('staff','/settings',{stamp:PNG}),/FORBIDDEN/);
  assert.equal((await f.call('staff')).stamp,undefined);assert.equal((await f.call('manager')).stamp,PNG);
  await assert.rejects(f.call('staff','/save',{...draft(),id:letter.id,version:letter.version}),/LETTER_LOCKED/);
});
test('approval covers exactly the version that was read, once',async()=>{
  const f=fixture();await ready(f);const {letter}=await f.call('staff','/save',draft({submit:true}));
  const {letter:edited}=await f.call('manager','/save',{...draft({body:'نص جديد'}),id:letter.id,version:letter.version});assert.equal(edited.status,'submitted');
  await assert.rejects(f.call('manager','/decide',{id:letter.id,version:letter.version,action:'approve'}),/LETTER_CHANGED/);
  await f.call('manager','/decide',{id:letter.id,version:edited.version,action:'approve'});
  await assert.rejects(f.call('manager','/decide',{id:letter.id,version:edited.version,action:'approve'}),/LETTER_CHANGED/);assert.equal(f.mails.length,1);
  await assert.rejects(f.call('manager','/save',{...draft(),id:letter.id,version:edited.version+1}),/LETTER_LOCKED/);
  const second=(await f.call('staff','/save',draft({submit:true}))).letter;assert.match((await f.call('manager','/decide',{id:second.id,version:1,action:'approve'})).letter.number,/0002$/);
});
test('no stamp, unfinished text, foreign or closed requests are refused',async()=>{
  const f=fixture(),{letter}=await f.call('staff','/save',draft({submit:true}));await assert.rejects(f.call('manager','/decide',{id:letter.id,version:1,action:'approve'}),/STAMP_REQUIRED/);
  await assert.rejects(f.call('staff','/save',draft({body:'[رأي الأكاديمية]',submit:true})),/INCOMPLETE_TEXT/);assert.equal((await f.call('staff','/save',draft({body:'[رأي الأكاديمية]'}))).letter.status,'draft');
  for(const requestId of ['other','none','../users'])await assert.rejects(f.call('staff','/save',draft({requestId})),/REQUEST_NOT_FOUND/);
  await f.call('staff','/save',draft({requestId:'r1'}));await assert.rejects(f.call('staff','/save',draft({requestId:'r1'})),/LETTER_CHANGED/);
  await assert.rejects(f.call('staff','/save',draft({wording:''})),/INVALID_WORDING/);await assert.rejects(f.call('manager','/settings',{stamp:'data:image/svg+xml;base64,AAAA'}),/INVALID_STAMP/);await assert.rejects(f.call('manager','/settings',{stamp:'data:image/png;base64,AAAA'}),/INVALID_STAMP/);
});
test('return with a reason, resubmit, reject',async()=>{
  const f=fixture(),{letter}=await f.call('staff','/save',draft({requestId:'r1',submit:true}));
  await assert.rejects(f.call('manager','/decide',{id:letter.id,version:1,action:'return',note:' '}),/INVALID_NOTE/);
  const back=(await f.call('manager','/decide',{id:letter.id,version:1,action:'return',note:'صحح الجهة'})).letter;assert.deepEqual([back.status,back.note],['returned','صحح الجهة']);
  const again=(await f.call('staff','/save',{...draft({recipient:'إلى المسؤول في: مركز'}),id:back.id,version:back.version,submit:true})).letter;assert.equal(again.status,'submitted');
  const no=(await f.call('manager','/reject',{id:again.id,version:again.version,note:'غير مستوفٍ'})).letter;assert.equal(no.status,'rejected');assert.deepEqual([f.patches.at(-1)[1].status,f.patches.at(-1)[1].adminNote],['rejected','غير مستوفٍ']);
});
test('email or Firebase trouble never loses an issued letter and can be retried',async()=>{
  const f=fixture({mail:false});await ready(f);f.state.patchOk=false;const {letter}=await f.call('staff','/save',draft({requestId:'r1',submit:true}));
  const done=(await f.call('manager','/decide',{id:letter.id,version:1,action:'approve'})).letter;assert.deepEqual([done.status,done.email_status,done.email_error],['issued','failed','EMAIL_NOT_CONFIGURED']);
  f.state.patchOk=true;const before=f.patches.length;await f.call('manager');assert.equal(f.patches.length,before+1);assert.equal(f.patches.at(-1)[1].status,'issued');await f.call('manager');assert.equal(f.patches.length,before+1);
  f.env.RESEND_API_KEY='k';assert.equal((await f.call('staff','/email',{id:done.id,emailTo:'n@example.com'})).letter.email_status,'sent');
  const x=letterEmail({title:'<b>',student_name:'<i>',number:'1',token:'t'}).html;assert(!x.includes('<i>')&&x.includes('&lt;i&gt;'));
});
test('a letter for someone with no academy account',async()=>{
  const f=fixture();await ready(f);const outside=draft({studentKey:'',external:true,studentName:'  هند   تجريبي ',plan:'QBA',submit:true});
  await assert.rejects(f.call('staff','/save',{...outside,studentName:' '}),/INVALID_NAME/);await assert.rejects(f.call('staff','/save',{...outside,plan:'X'}),/INVALID_PLAN/);
  await assert.rejects(f.call('staff','/save',{...outside,requestId:'r1'}),/REQUEST_NOT_FOUND/);await assert.rejects(f.call('staff','/save',draft({studentKey:''})),/STUDENT_NOT_FOUND/);
  const {letter}=await f.call('staff','/save',outside);assert.deepEqual([letter.student_key,letter.student_name,letter.plan],['','هند تجريبي','QBA']);
  const fixed=(await f.call('manager','/save',{...outside,id:letter.id,version:1,studentName:'هند سالم'})).letter;assert.equal(fixed.student_name,'هند سالم');
  const done=(await f.call('manager','/decide',{id:letter.id,version:fixed.version,action:'approve'})).letter;assert.equal(done.email_status,'sent');assert.equal(f.patches.length,0);assert.equal((await verifyLetter(f.env,done.token)).studentName,'هند سالم');
  const known=(await f.call('staff','/save',draft())).letter;assert.equal((await f.call('staff','/save',{...draft({studentName:'اسم آخر'}),id:known.id,version:1})).letter.student_name,'ريم خالد تجريبي');
});
