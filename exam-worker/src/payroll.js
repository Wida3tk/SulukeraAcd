// Supervisor pay: an hourly rate per supervisor that applies from a month onward, and what was paid. Full administration only.
// The system records payments; it never moves money.
const fail=(code,status=400)=>{throw Object.assign(new Error(code),{status});};
const rows=async statement=>(await statement.all()).results||[];
const MONTH=/^\d{4}-(0[1-9]|1[0-2])$/;
const riyadh=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Riyadh'});
const cents=(value,max,code)=>{const n=typeof value==='number'?value:NaN;if(!Number.isFinite(n)||n<=0||n>max)fail(code);return Math.round(n*100);};

export async function handlePayroll(request,env,auth,path,ctx){
  if(!/^\/admin\/payroll(\/|$)/.test(path))return null;
  if(auth.profile.role!=='admin'||(auth.profile.adminProfile||'full')!=='full')fail('FORBIDDEN',403);
  const db=env.DB,actor=auth.profile.name||auth.profile.username||auth.uid,now=new Date().toISOString();
  const state=async()=>({data:{
    rates:(await rows(db.prepare('SELECT lecturer,from_month,rate FROM payroll_rates ORDER BY lecturer,from_month'))).map(r=>({...r,rate:r.rate/100})),
    payments:(await rows(db.prepare('SELECT * FROM payroll_payments ORDER BY paid_on DESC,created_at DESC'))).map(p=>({...p,hours:p.hours/100,rate:p.rate/100,amount:p.amount/100})),
  }});
  if(path==='/admin/payroll'&&request.method==='GET')return state();
  if(request.method!=='POST')fail('NOT_FOUND',404);
  const body=await request.json().catch(()=>fail('INVALID_BODY')),lecturer=String(body.lecturer||''),month=String(body.month||'');

  if(path==='/admin/payroll/void'){
    const reason=String(body.reason||'').trim();if(!reason||reason.length>300)fail('INVALID_REASON');
    const done=await db.prepare('UPDATE payroll_payments SET voided_at=?,voided_by=?,void_reason=? WHERE id=? AND voided_at IS NULL').bind(now,actor,reason,String(body.id||'')).run();
    if(!done.meta.changes)fail('PAYMENT_NOT_FOUND',404);
    return state();
  }
  if(!MONTH.test(month))fail('INVALID_MONTH');
  const users=await ctx.firebaseRead('users',auth.token);
  if(!lecturer||!Object.entries(users||{}).some(([key,u])=>u?.role==='lecturer'&&(u.username||u.id||key)===lecturer))fail('LECTURER_NOT_FOUND',404);

  if(path==='/admin/payroll/rate'){
    if(body.rate===null)await db.prepare('DELETE FROM payroll_rates WHERE lecturer=? AND from_month=?').bind(lecturer,month).run();
    else await db.prepare('INSERT INTO payroll_rates (lecturer,from_month,rate,actor,updated_at) VALUES (?,?,?,?,?) ON CONFLICT(lecturer,from_month) DO UPDATE SET rate=excluded.rate,actor=excluded.actor,updated_at=excluded.updated_at').bind(lecturer,month,cents(body.rate,10000,'INVALID_RATE'),actor,now).run();
    return state();
  }
  if(path==='/admin/payroll/pay'){
    const id=String(body.id||''),hours=cents(body.hours,744,'INVALID_HOURS'),amount=cents(body.amount,1000000,'INVALID_AMOUNT'),paidOn=String(body.paidOn||''),note=String(body.note||'').trim();
    if(!/^[\w-]{16,64}$/.test(id))fail('INVALID_BODY');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(paidOn)||new Date(paidOn+'T00:00:00Z').toJSON()?.slice(0,10)!==paidOn||paidOn>riyadh())fail('INVALID_DATE');
    if(month>riyadh().slice(0,7))fail('INVALID_MONTH');
    if(note.length>300)fail('INVALID_NOTE');
    // A repeated click sends the same id and must not pay twice.
    if(await db.prepare('SELECT id FROM payroll_payments WHERE id=?').bind(id).first())return state();
    const rate=await db.prepare('SELECT rate FROM payroll_rates WHERE lecturer=? AND from_month<=? ORDER BY from_month DESC LIMIT 1').bind(lecturer,month).first();
    if(!rate)fail('RATE_MISSING',409);
    // One statement, so two people recording at the same time cannot pay more than is due.
    const saved=await db.prepare(`INSERT INTO payroll_payments (id,lecturer,month,hours,rate,amount,paid_on,note,actor,created_at) SELECT ?,?,?,?,?,?,?,?,?,?
      WHERE (SELECT COALESCE(SUM(amount),0) FROM payroll_payments WHERE lecturer=? AND month=? AND voided_at IS NULL)+?<=?`).bind(id,lecturer,month,hours,rate.rate,amount,paidOn,note,actor,now,lecturer,month,amount,Math.round(hours*rate.rate/100)).run();
    if(!saved.meta.changes)fail('MORE_THAN_DUE',409);
    return state();
  }
  fail('NOT_FOUND',404);
}
