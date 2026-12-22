// Official letters. Staff prepare, only the full administration approves; approval numbers and stamps the letter, then emails its link.
const DB_URL='https://sulukeraacd-default-rtdb.firebaseio.com',SITE='https://acd.sulukera.com',CARE='Care@sulukera.com';
const sender=env=>env.LETTERS_FROM||`سلوكيرا <${CARE}>`;
const PLANS=['','QASP-S','QBA'];
const TYPES=['study','started','training','supervision','recommendation'],EDITABLE=['draft','returned'];
const REQUEST_STATUS={draft:'certificate_draft',returned:'certificate_draft',submitted:'awaiting_stamp',issued:'issued',rejected:'rejected',revoked:'revoked'};
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
const text=(value,max,name,required=true)=>{const result=String(value??'').replace(/\r/g,'').trim();if((required&&!result)||result.length>max)fail('INVALID_'+name);return result;};
const html=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const validEmail=v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),keyOk=v=>/^[\w-]{1,120}$/.test(String(v||''));
const fullName=s=>[s?.firstName,s?.midName||s?.fatherName,s?.lastName].map(x=>String(x||'').trim()).filter(Boolean).join(' ')||String(s?.name||'').trim();
const event=(env,id,action,auth,note='')=>env.DB.prepare('INSERT INTO letter_events (id,letter_id,action,actor,note,created_at) VALUES (?,?,?,?,?,?)').bind(crypto.randomUUID(),id,action,actor(auth),note,new Date().toISOString());
const actor=auth=>auth.profile.name||auth.profile.username||auth.uid;
const get=(env,id)=>env.DB.prepare('SELECT * FROM official_letters WHERE id=?').bind(String(id||'')).first();

// The trainee follows the request in Firebase; a failed write is retried the next time the page is opened.
async function syncRequest(env,ctx,letter){
  if(!letter?.request_id)return true;
  let ok=false;
  try{
    const token=await ctx.firebaseAdminToken(env),body={status:REQUEST_STATUS[letter.status],reviewedAt:letter.updated_at,certificateNumber:letter.number||null,letterToken:letter.status==='issued'?letter.token:null};
    if(letter.status==='rejected'||letter.status==='revoked')body.adminNote=letter.note;
    ok=(await fetch(`${DB_URL}/studentRequests/${letter.request_id}.json`,{method:'PATCH',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)})).ok;
  }catch(error){console.error('letter_request_sync',error.message);}
  await env.DB.prepare('UPDATE official_letters SET request_synced=? WHERE id=?').bind(ok?1:0,letter.id).run();
  return ok;
}
export function letterEmail(letter){
  const link=`${SITE}/verify.html?code=${letter.token}`;
  return {subject:`${letter.title} من سلوكيرا`,html:`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body style="margin:0;background:#f3f5fa;font-family:Tahoma,Arial,sans-serif;color:#14213d;direction:rtl;text-align:right"><table role="presentation" width="100%" style="padding:28px 12px"><tr><td align="center"><table role="presentation" width="100%" style="max-width:560px;background:#fff;border-radius:16px;direction:rtl;text-align:right"><tr><td style="padding:30px 32px"><img src="${SITE}/assets/sulukera-logo.png" alt="سلوكيرا" width="130" style="display:block;margin-bottom:26px"><p style="margin:0 0 14px;font-size:17px;line-height:1.9">${html(letter.student_name)}، السلام عليكم،</p><p style="margin:0 0 22px;font-size:16px;line-height:1.9">صدر لك من سلوكيرا: <strong>${html(letter.title)}</strong>، ورقمه <span dir="ltr">${html(letter.number)}</span>. افتح الرابط لعرضه وطباعته أو حفظه PDF.</p><a href="${link}" style="display:inline-block;padding:13px 26px;border-radius:10px;background:#0D40FC;color:#fff;font-size:16px;font-weight:700;text-decoration:none">عرض الخطاب</a><p style="margin:24px 0 0;font-size:14px;line-height:1.9;color:#55607c">الجهة المستلمة تتحقق منه من الرمز المطبوع عليه أو من الرابط نفسه.</p></td></tr></table></td></tr></table></body></html>`};
}
async function sendEmail(env,letter,auth){
  let status='failed',error='';
  if(!validEmail(letter.email_to))error='NO_EMAIL';
  else if(!env.RESEND_API_KEY)error='EMAIL_NOT_CONFIGURED';
  else try{
    const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${env.RESEND_API_KEY}`,'Content-Type':'application/json','Idempotency-Key':`letter-${letter.id}-${letter.email_at||'first'}-${letter.email_to}`.slice(0,250)},body:JSON.stringify({from:sender(env),reply_to:CARE,to:[letter.email_to],...letterEmail(letter)})});
    if(response.ok)status='sent';else error='EMAIL_REJECTED';
  }catch{error='EMAIL_UNREACHABLE';}
  await env.DB.batch([env.DB.prepare('UPDATE official_letters SET email_status=?,email_error=?,email_at=? WHERE id=?').bind(status,error,status==='sent'?new Date().toISOString():letter.email_at,letter.id),event(env,letter.id,status==='sent'?'emailed':'email_failed',auth,error||letter.email_to)]);
}
async function settings(env){
  const row=await env.DB.prepare('SELECT s.signatory,s.signatory_title,s.stamp_id,t.image FROM letter_settings s LEFT JOIN letter_stamps t ON t.id=s.stamp_id WHERE s.id=1').first();
  return {signatory:row?.signatory||'',signatoryTitle:row?.signatory_title||'',stampId:row?.stamp_id||null,stamp:row?.image||null};
}
// Public: whoever holds the printed letter or its link sees the original, so an altered copy shows at once.
export async function verifyLetter(env,code){
  if(!/^[a-f0-9]{36}$/.test(String(code||'')))fail('LETTER_NOT_FOUND',404);
  const row=await env.DB.prepare("SELECT l.*,s.image FROM official_letters l LEFT JOIN letter_stamps s ON s.id=l.stamp_id WHERE l.token=? AND l.status IN ('issued','revoked')").bind(code).first();
  if(!row)fail('LETTER_NOT_FOUND',404);
  if(row.status==='revoked')return {status:'revoked',number:row.number};
  return {status:'issued',number:row.number,issuedAt:row.issued_at,studentName:row.student_name,recipient:row.recipient,title:row.title,body:row.body,signatory:row.signatory,signatoryTitle:row.signatory_title,stamp:row.image};
}
export async function handleLetters(request,env,auth,path,ctx){
  if(!path.startsWith('/admin/letters'))return null;
  const profile=auth.profile.adminProfile||'full',full=profile==='full';
  if(auth.profile.role!=='admin'||!['full','assistant'].includes(profile))fail('FORBIDDEN',403);
  const now=new Date().toISOString();
  if(path==='/admin/letters'&&request.method==='GET'){
    const pending=(await env.DB.prepare('SELECT * FROM official_letters WHERE request_synced=0 LIMIT 5').all()).results||[];
    for(const letter of pending)await syncRequest(env,ctx,letter);
    const letters=(await env.DB.prepare('SELECT * FROM official_letters ORDER BY updated_at DESC LIMIT 500').all()).results||[],events=(await env.DB.prepare('SELECT letter_id,action,actor,note,created_at FROM letter_events ORDER BY created_at DESC LIMIT 2000').all()).results||[],current=await settings(env);
    return {data:{letters:letters.map(({request_synced,stamp_id,...row})=>row),events,canApprove:full,hasStamp:!!current.stamp,emailReady:!!env.RESEND_API_KEY,signatory:current.signatory,signatoryTitle:current.signatoryTitle,...(full?{stamp:current.stamp}:{})}};
  }
  if(request.method!=='POST')return null;
  const body=await request.json().catch(()=>fail('INVALID_BODY'));
  if(path==='/admin/letters/save'){
    const type=TYPES.includes(body.type)?body.type:fail('INVALID_TYPE'),wording=['m','f'].includes(body.wording)?body.wording:fail('INVALID_WORDING'),recipient=text(body.recipient,200,'RECIPIENT',false),title=text(body.title,120,'TITLE'),letterBody=text(body.body,4000,'TEXT'),emailTo=text(body.emailTo,200,'EMAIL',false).toLowerCase(),submit=body.submit===true;
    if(emailTo&&!validEmail(emailTo))fail('INVALID_EMAIL');
    if(submit&&/[[\]]/.test(letterBody+title+recipient))fail('INCOMPLETE_TEXT');
    // Someone with no academy account: staff type the name and choose the programme.
    const person=()=>({name:text(body.studentName,120,'NAME').replace(/\s+/g,' '),plan:PLANS.includes(body.plan||'')?body.plan||'':fail('INVALID_PLAN')});
    if(body.id){
      const old=await get(env,body.id);if(!old)fail('LETTER_NOT_FOUND',404);
      if(!EDITABLE.includes(old.status)&&!(old.status==='submitted'&&full))fail('LETTER_LOCKED',409);
      const who=old.student_key?{name:old.student_name,plan:old.plan}:person();
      const status=submit||old.status==='submitted'?'submitted':old.status;
      if(status==='submitted'&&/[[\]]/.test(letterBody+title+recipient))fail('INCOMPLETE_TEXT');
      const result=await env.DB.prepare('UPDATE official_letters SET student_name=?,plan=?,type=?,wording=?,recipient=?,title=?,body=?,email_to=?,status=?,version=version+1,updated_at=?,submitted_by=CASE WHEN ? THEN ? ELSE submitted_by END,submitted_at=CASE WHEN ? THEN ? ELSE submitted_at END WHERE id=? AND version=? AND status=?').bind(who.name,who.plan,type,wording,recipient,title,letterBody,emailTo,status,now,submit?1:0,actor(auth),submit?1:0,now,old.id,Number(body.version),old.status).run();
      if(!result.meta.changes)fail('LETTER_CHANGED',409);
      await event(env,old.id,submit&&old.status!=='submitted'?'submitted':'edited',auth).run();
      const saved=await get(env,old.id);await syncRequest(env,ctx,saved);return {data:{letter:saved}};
    }
    const external=body.external===true;if(external&&body.requestId)fail('REQUEST_NOT_FOUND',404);
    if(!external&&!keyOk(body.studentKey))fail('STUDENT_NOT_FOUND',404);
    const student=external?{}:await ctx.firebaseRead('students/'+body.studentKey,auth.token),{name,plan}=external?person():{name:fullName(student),plan:''};if(!name)fail('STUDENT_NOT_FOUND',404);
    if(body.requestId){
      if(!keyOk(body.requestId))fail('REQUEST_NOT_FOUND',404);
      const linked=await ctx.firebaseRead('studentRequests/'+body.requestId,auth.token);
      if(linked?.type!=='certificate_request'||linked.studentKey!==body.studentKey)fail('REQUEST_NOT_FOUND',404);
      if(['rejected','issued','completed'].includes(linked.status))fail('REQUEST_CLOSED',409);
      if(await env.DB.prepare('SELECT 1 AS x FROM official_letters WHERE request_id=?').bind(body.requestId).first())fail('LETTER_CHANGED',409);
    }
    const id=crypto.randomUUID(),status=submit?'submitted':'draft';
    await env.DB.batch([env.DB.prepare('INSERT INTO official_letters (id,request_id,student_key,student_name,student_id,plan,type,wording,recipient,title,body,status,email_to,created_by,created_at,updated_at,submitted_by,submitted_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(id,body.requestId||null,external?'':body.studentKey,name,String(student.id||''),plan,type,wording,recipient,title,letterBody,status,emailTo,actor(auth),now,now,submit?actor(auth):null,submit?now:null),event(env,id,submit?'submitted':'created',auth)]);
    const saved=await get(env,id);await syncRequest(env,ctx,saved);return {data:{letter:saved}};
  }
  if(path==='/admin/letters/reject'){
    const note=text(body.note,500,'NOTE'),letter=await get(env,body.id);if(!letter)fail('LETTER_NOT_FOUND',404);
    if(!EDITABLE.includes(letter.status)&&!(letter.status==='submitted'&&full))fail('LETTER_LOCKED',409);
    const result=await env.DB.prepare("UPDATE official_letters SET status='rejected',note=?,decided_by=?,decided_at=?,updated_at=?,version=version+1 WHERE id=? AND version=? AND status=?").bind(note,actor(auth),now,now,letter.id,Number(body.version),letter.status).run();
    if(!result.meta.changes)fail('LETTER_CHANGED',409);
    await event(env,letter.id,'rejected',auth,note).run();const saved=await get(env,letter.id);await syncRequest(env,ctx,saved);return {data:{letter:saved}};
  }
  if(path==='/admin/letters/email'){
    const letter=await get(env,body.id);if(letter?.status!=='issued')fail('LETTER_NOT_ISSUED',409);
    const to=text(body.emailTo||letter.email_to,200,'EMAIL').toLowerCase();if(!validEmail(to))fail('INVALID_EMAIL');
    await env.DB.prepare('UPDATE official_letters SET email_to=? WHERE id=?').bind(to,letter.id).run();
    await sendEmail(env,{...letter,email_to:to},auth);return {data:{letter:await get(env,letter.id)}};
  }
  if(!full)fail('FORBIDDEN',403);
  if(path==='/admin/letters/decide'){
    const letter=await get(env,body.id);if(!letter)fail('LETTER_NOT_FOUND',404);
    if(body.action==='return'||body.action==='revoke'){
      const note=text(body.note,500,'NOTE'),from=body.action==='return'?'submitted':'issued',to=body.action==='return'?'returned':'revoked';
      const result=await env.DB.prepare('UPDATE official_letters SET status=?,note=?,decided_by=?,decided_at=?,updated_at=?,version=version+1 WHERE id=? AND version=? AND status=?').bind(to,note,actor(auth),now,now,letter.id,Number(body.version),from).run();
      if(!result.meta.changes)fail('LETTER_CHANGED',409);
      await event(env,letter.id,to,auth,note).run();const saved=await get(env,letter.id);await syncRequest(env,ctx,saved);return {data:{letter:saved}};
    }
    if(body.action!=='approve')fail('INVALID_ACTION');
    if(letter.status!=='submitted'||letter.version!==Number(body.version))fail('LETTER_CHANGED',409);
    const current=await settings(env);if(!current.stamp)fail('STAMP_REQUIRED',409);
    const year=new Date(Date.now()+3*36e5).toISOString().slice(0,4),count=await env.DB.prepare('INSERT INTO letter_counters (year,last) VALUES (?,1) ON CONFLICT(year) DO UPDATE SET last=last+1 RETURNING last').bind(year).first();
    const number=`SUL-${year}-${String(count.last).padStart(4,'0')}`,token=Array.from(crypto.getRandomValues(new Uint8Array(18)),b=>b.toString(16).padStart(2,'0')).join('');
    const result=await env.DB.prepare("UPDATE official_letters SET status='issued',number=?,token=?,stamp_id=?,signatory=?,signatory_title=?,note='',decided_by=?,decided_at=?,issued_at=?,updated_at=?,version=version+1 WHERE id=? AND version=? AND status='submitted'").bind(number,token,current.stampId,current.signatory,current.signatoryTitle,actor(auth),now,now,now,letter.id,letter.version).run();
    if(!result.meta.changes)fail('LETTER_CHANGED',409);
    await event(env,letter.id,'issued',auth,number).run();
    const issued=await get(env,letter.id);await syncRequest(env,ctx,issued);await sendEmail(env,issued,auth);
    return {data:{letter:await get(env,letter.id)}};
  }
  if(path==='/admin/letters/settings'){
    const signatory=text(body.signatory,80,'SIGNATORY',false),title=text(body.signatoryTitle,80,'SIGNATORY',false);let stampId=(await settings(env)).stampId;
    if(body.stamp){
      const match=/^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+=*)$/.exec(String(body.stamp));if(!match||body.stamp.length>800000)fail('INVALID_STAMP');
      if(!(match[1]==='png'?match[2].startsWith('iVBORw0KGgo'):match[2].startsWith('/9j/')))fail('INVALID_STAMP');
      stampId=crypto.randomUUID();await env.DB.prepare('INSERT INTO letter_stamps (id,image,created_by,created_at) VALUES (?,?,?,?)').bind(stampId,body.stamp,actor(auth),now).run();
    }
    await env.DB.prepare('INSERT INTO letter_settings (id,stamp_id,signatory,signatory_title,updated_by,updated_at) VALUES (1,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET stamp_id=excluded.stamp_id,signatory=excluded.signatory,signatory_title=excluded.signatory_title,updated_by=excluded.updated_by,updated_at=excluded.updated_at').bind(stampId,signatory,title,actor(auth),now).run();
    return {data:{ok:true}};
  }
  return null;
}
