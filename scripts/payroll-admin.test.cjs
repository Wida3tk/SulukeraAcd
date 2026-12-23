const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const ctx=vm.createContext({console,Intl});vm.runInContext(fs.readFileSync('payroll-admin.js','utf8'),ctx);const {account}=ctx.SulukeraPayroll._test;
const state={rates:[{lecturer:'a',from_month:'2026-10',rate:150.5},{lecturer:'a',from_month:'2026-12',rate:200}],payments:[{lecturer:'a',month:'2026-10',amount:1000},{lecturer:'a',month:'2026-10',amount:500,voided_at:'x'},{lecturer:'b',month:'2026-10',amount:9}]};
const row=total=>({id:'a',name:'x',total,office:0}),pick=(m,t)=>{const a=account(state,row(t),m);return [a.rate,a.due,a.paid,a.left];};
assert.deepEqual(pick('2026-09',10),[null,null,0,0]);assert.deepEqual(pick('2026-10',10.5),[150.5,1580.25,1000,580.25]);assert.deepEqual(pick('2026-11',1/3),[150.5,49.67,0,49.67]);assert.deepEqual(pick('2026-12',2),[200,400,0,400]);assert.deepEqual(pick('2026-10',2),[150.5,301,1000,-699]);
console.log('PASS: rates start at their month, voided payments are ignored, amounts match the server');
