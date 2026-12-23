import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {handlePayroll} from './src/payroll.js';
function fixture(){
  const sql=new DatabaseSync(':memory:');sql.exec(readFileSync(new URL('./payroll.sql',import.meta.url),'utf8'));
  const stmt=(q,a=[])=>({bind:(...b)=>stmt(q,b),all:async()=>({results:sql.prepare(q).all(...a)}),first:async()=>sql.prepare(q).get(...a)||null,run:async()=>({meta:{changes:Number(sql.prepare(q).run(...a).changes)}})});
  return async(path='',body,profile={role:'admin',name:'مدير'})=>(await handlePayroll(new Request('https://t/admin/payroll'+path,body?{method:'POST',body:JSON.stringify(body)}:{}),{DB:{prepare:q=>stmt(q)}},{uid:'u',token:'t',profile},'/admin/payroll'+path,{firebaseRead:async()=>({k1:{role:'lecturer',username:'dr.a'},k2:{role:'admin',username:'boss'}})})).data;
}
let n=0;const pay=(more={})=>({id:'payment-id-000000'+(++n),lecturer:'dr.a',month:'2026-10',hours:10.5,amount:1000,paidOn:'2026-11-02',...more});
test('rates and payments are closed to everyone but the full administration',async()=>{
  const call=fixture();for(const p of [{role:'lecturer',username:'dr.a'},{role:'student'},{role:'admin',adminProfile:'assistant'},{role:'admin',adminProfile:'executive'}])for(const [path,body] of [['',undefined],['/rate',{lecturer:'dr.a',month:'2026-10',rate:1}],['/pay',pay()]])await assert.rejects(call(path,body,p),/FORBIDDEN/);
});
test('a rate applies from its month onward and never before it',async()=>{
  const call=fixture();await call('/rate',{lecturer:'dr.a',month:'2026-10',rate:150.5});await call('/rate',{lecturer:'dr.a',month:'2026-11',rate:200});
  await assert.rejects(call('/pay',pay({month:'2026-09'})),/RATE_MISSING/);
  await call('/pay',pay());const {payments}=await call('/pay',pay({month:'2026-11'}));assert.deepEqual(payments.map(p=>[p.month,p.rate]).sort(),[['2026-10',150.5],['2026-11',200]]);
  assert.equal((await call('/rate',{lecturer:'dr.a',month:'2026-11',rate:null})).rates.length,1);
});
test('never pays twice or more than is due; a cancelled payment stays on record',async()=>{
  const call=fixture();await call('/rate',{lecturer:'dr.a',month:'2026-10',rate:150});const first=pay();
  await call('/pay',first);assert.equal((await call('/pay',first)).payments.length,1);
  await assert.rejects(call('/pay',pay({amount:575.01})),/MORE_THAN_DUE/);await call('/pay',pay({amount:575}));await assert.rejects(call('/pay',pay({amount:.01})),/MORE_THAN_DUE/);
  await assert.rejects(call('/void',{id:first.id,reason:' '}),/INVALID_REASON/);
  const {payments}=await call('/void',{id:first.id,reason:'مبلغ خاطئ'});assert.equal(payments.length,2);assert(payments.find(p=>p.id===first.id).voided_at);
  await assert.rejects(call('/void',{id:first.id,reason:'مرة ثانية'}),/PAYMENT_NOT_FOUND/);assert.equal((await call('/pay',pay())).payments.length,3);
});
test('rejects bad input',async()=>{
  const call=fixture();for(const [body,code] of [[{rate:0},'INVALID_RATE'],[{rate:'12'},'INVALID_RATE'],[{lecturer:'boss'},'LECTURER_NOT_FOUND'],[{month:'2026-13'},'INVALID_MONTH']])await assert.rejects(call('/rate',{lecturer:'dr.a',month:'2026-10',rate:100,...body}),new RegExp(code));
  await call('/rate',{lecturer:'dr.a',month:'2026-10',rate:100});
  for(const [body,code] of [[{amount:-1},'INVALID_AMOUNT'],[{hours:0},'INVALID_HOURS'],[{paidOn:'2026-02-31'},'INVALID_DATE'],[{paidOn:'2999-01-01'},'INVALID_DATE'],[{month:'2999-01'},'INVALID_MONTH']])await assert.rejects(call('/pay',pay(body)),new RegExp(code));
});
