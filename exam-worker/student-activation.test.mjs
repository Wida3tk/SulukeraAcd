import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {handleAdminActivation,handlePublicActivation} from './src/student-activation.js';
import '../academic-policy.js';
function setup(t){
 const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('./student-activation.sql',import.meta.url),'utf8'));
 const sent=[],passwords=[],state={mail:true,auth:true},original=globalThis.fetch;t.after(()=>{globalThis.fetch=original;});
 globalThis.fetch=async(url,init)=>{sent.push(JSON.parse(init.body));return new Response('{}',{status:state.mail?200:500});};
 const env={RESEND_API_KEY:'k',EMAIL_FROM:'a@b.co',DB:{prepare:sql=>({bind:(...v)=>({first:async()=>db.prepare(sql).get(...v)||null,run:async()=>({meta:{changes:Number(db.prepare(sql).run(...v).changes)}})})})}};
 const people={'students/std_1':{id:'SUL-9001',firstName:'سارة <b>',email:'L@x.co'},'students/std_2':{id:'SUL-2',email:'z@x.co',accountStatus:'suspended'}};
 const read=async path=>people[path]||null;
 const admin=(body,profile={role:'admin'})=>handleAdminActivation(new Request('https://w/x',{method:'POST',body:JSON.stringify(body)}),env,{uid:'u',profile},'/admin/student-activation',{firebaseRead:read});
 const open=body=>handlePublicActivation(new Request('https://w/x',{method:'POST',body:JSON.stringify(body)}),env,'/student-activation',{firebaseAdminRead:read,setPassword:async(...a)=>{if(!state.auth)throw Error('DOWN');passwords.push(a);}});
 const forgot=body=>handlePublicActivation(new Request('https://w/x',{method:'POST',body:JSON.stringify(body)}),env,'/student-activation/forgot',{firebaseAdminRead:read});
 return {forgot,db,sent,passwords,state,people,admin,open,token:()=>sent.at(-1).html.match(/activate\.html#([a-f0-9]{64})/)[1]};
}
test('preview sends nothing and only a full administrator may send',async t=>{
 const s=setup(t),preview=await s.admin({studentKey:'std_1'});
 assert.equal(preview.sent,false);assert.equal(preview.to,'l@x.co');assert.match(preview.html,/SUL-9001/);assert(!preview.html.includes('<b>'));assert.equal(s.sent.length,0);
 for(const role of [{role:'student'},{role:'lecturer'},{role:'admin',adminProfile:'finance'}])await assert.rejects(s.admin({studentKey:'std_1',send:true},role),/FORBIDDEN/);
 await assert.rejects(s.admin({studentKey:'std_2',send:true}),/STUDENT_INACTIVE/);
});
test('a link sets the password of its own student exactly once',async t=>{
 const s=setup(t);await s.admin({studentKey:'std_1',send:true,to:'attacker@x.co'});assert.deepEqual(s.sent[0].to,['l@x.co']);
 const token=s.token();assert(!JSON.stringify(s.db.prepare('SELECT * FROM student_activations').all()).includes(token));
 assert.deepEqual(await s.open({token}),{firstName:'سارة <b>',username:'SUL-9001',reset:false});
 await assert.rejects(s.open({token,password:'short'}),/INVALID_PASSWORD/);
 s.state.auth=false;await assert.rejects(s.open({token,password:'long-enough'}),/DOWN/);s.state.auth=true;
 const both=await Promise.allSettled([s.open({token,password:'long-enough',username:'SUL-1'}),s.open({token,password:'other-value'})]);
 assert.equal(both.filter(r=>r.status==='fulfilled').length,1);assert.equal(s.passwords.length,1);assert.equal(s.passwords[0][0],'sul-9001');
 await assert.rejects(s.open({token}),/ACTIVATION_INVALID/);
});
test('expired, replaced, guessed and suspended links are refused; a failed email leaves the old link working',async t=>{
 const s=setup(t);await s.admin({studentKey:'std_1',send:true});const first=s.token();
 s.state.mail=false;await assert.rejects(s.admin({studentKey:'std_1',send:true}),/EMAIL_PROVIDER_FAILED/);assert(await s.open({token:first}));s.state.mail=true;
 await s.admin({studentKey:'std_1',send:true});const second=s.token();await assert.rejects(s.open({token:first}),/ACTIVATION_INVALID/);assert(await s.open({token:second}));
 for(const token of ['','x','a'.repeat(64),null])await assert.rejects(s.open({token}),/ACTIVATION_INVALID/);
 s.people['students/std_1'].accountStatus='withdrawn';await assert.rejects(s.open({token:second,password:'long-enough'}),/STUDENT_INACTIVE/);s.people['students/std_1'].accountStatus='active';
 s.db.exec("UPDATE student_activations SET expires_at='2020-01-01'");await assert.rejects(s.open({token:second}),/ACTIVATION_INVALID/);
});
test('a shared offering serves its own batch and the batches joined to it only',()=>{
 const p=SulukeraAcademicPolicy,subject={batch:'Q3-26',sharedBatches:['Q1-27']};
 assert(p.servesBatch(subject,'q3-26 '));assert(p.servesBatch(subject,'Q1-27'));assert(!p.servesBatch(subject,'Q2-26'));assert(!p.servesBatch({batch:''},''));assert(!p.servesBatch(undefined,'Q1-27'));
 assert.equal(p.canonicalSubjects({batch:'Q1-27'},[{key:'a',courseKey:'course_01',...subject}],()=>null)[0]._withinPlan,true);
 assert.equal(p.canonicalSubjects({batch:'Q2-26'},[{key:'a',courseKey:'course_01',...subject}],()=>null)[0]._withinPlan,false);
});
test('a forgotten password link goes only to the address on file, once, and says nothing to the visitor',async t=>{
 const s=setup(t);s.people['students/std_SUL_9001']={...s.people['students/std_1']};s.people['students/std_SUL_7']={id:'SUL-7',firstName:'x',email:'z@x.co',accountStatus:'withdrawn'};
 for(const username of ['SUL-404','SUL-7','../users','',null])assert.deepEqual(await s.forgot({username}),{accepted:true});assert.equal(s.sent.length,0);
 assert.deepEqual(await s.forgot({username:'sul-9001',email:'attacker@x.co'}),{accepted:true});assert.deepEqual(s.sent[0].to,['l@x.co']);const token=s.token();
 await s.forgot({username:'SUL-9001'});assert.equal(s.sent.length,1);
 assert.equal((await s.open({token})).reset,true);await s.open({token,password:'long-enough'});assert.equal(s.passwords[0][0],'sul-9001');
 for(let i=0;i<19;i++)s.db.prepare("INSERT INTO student_activations VALUES (?,?,'self',?,?,NULL)").run('h'+i,'k'+i,new Date().toISOString(),'2999');
 await s.forgot({username:'SUL-9001'});assert.equal(s.sent.length,1);
});
