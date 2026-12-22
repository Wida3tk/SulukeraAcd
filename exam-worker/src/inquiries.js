// Trainee inquiries: the trainee asks, the administration answers or forwards to the course lecturer, and approves what the lecturer writes.
const KINDS=['content','homework','access','other'],MAX_OPEN=3,DAY=86400000,RIYADH=3*3600000;
const fail=(code,status=400)=>{throw Object.assign(new Error(code),{status});};
const text=(value,max,name,min=1)=>{const result=String(value??'').replace(/\r/g,'').trim();if(result.length<min||result.length>max)fail('INVALID_'+name);return result;};
const actor=auth=>auth.profile.name||auth.profile.username||auth.uid;
const fullName=s=>[s?.firstName,s?.midName||s?.fatherName,s?.lastName].map(x=>String(x||'').trim()).filter(Boolean).join(' ')||String(s?.name||'').trim();
const event=(env,id,action,auth,note,at)=>env.DB.prepare('INSERT INTO inquiry_events (id,inquiry_id,action,actor,note,created_at) VALUES (?,?,?,?,?,?)').bind(crypto.randomUUID(),id,action,actor(auth),note,at);
const get=(env,id)=>env.DB.prepare('SELECT * FROM inquiries WHERE id=?').bind(String(id||'')).first();
const rows=async statement=>(await statement.all()).results||[];

// The academy promises an answer within two working days, Sunday to Thursday in Riyadh.
export function dueAt(asked,days=2){
  let at=Date.parse(asked)+RIYADH;const off=()=>[5,6].includes(new Date(at).getUTCDay());
  // A question sent on the weekend counts from the start of Sunday.
  while(off())at=(Math.floor(at/DAY)+1)*DAY;
  for(let left=days;left>0;){at+=DAY;if(!off())left--;}
  return new Date(at-RIYADH).toISOString();
}
// What the trainee may know: the question, the approved answers, and only two states.
const forTrainee=q=>({id:q.id,subjectKey:q.subject_key,subjectName:q.subject_name,kind:q.kind,lecture:q.lecture,question:q.question,askedAt:q.created_at,reply:q.reply,repliedAt:q.replied_at,clarification:q.clarification,clarifiedAt:q.clarified_at,finalReply:q.final_reply,finalRepliedAt:q.final_replied_at,
  answered:q.status==='answered',unread:q.status==='answered'&&!q.seen_at,canClarify:q.status==='answered'&&!q.clarification});
const forLecturer=q=>({id:q.id,version:q.version,subjectKey:q.subject_key,subjectName:q.subject_name,batch:q.batch,studentName:q.student_name,kind:q.kind,lecture:q.lecture,question:q.question,reply:q.reply,clarification:q.clarification,note:q.forward_note,draft:q.draft,forwardedAt:q.held_at});

async function student(request,env,auth,path,ctx){
  const context=await ctx.studentContext(auth),key=context.studentKey;
  const list=async()=>({inquiries:(await rows(env.DB.prepare('SELECT * FROM inquiries WHERE student_key=? ORDER BY created_at DESC LIMIT 200').bind(key))).map(forTrainee)});
  if(request.method==='GET'){if(path!=='/inquiries')fail('NOT_FOUND',404);return list();}
  if(request.method!=='POST')fail('METHOD_NOT_ALLOWED',405);
  const body=await request.json().catch(()=>fail('INVALID_BODY')),now=new Date().toISOString();
  if(path==='/inquiries'){
    const subjectKey=String(body.subjectKey||'');
    if(!context.subjectKeys.has(subjectKey)||subjectKey.startsWith('professional_'))fail('SUBJECT_ACCESS_DENIED',403);
    if(!KINDS.includes(body.kind))fail('INVALID_KIND');
    const lecture=body.lecture?Number(body.lecture):null;if(lecture!==null&&![1,2,3,4].includes(lecture))fail('INVALID_LECTURE');
    const question=text(body.question,1500,'QUESTION',10),subject=await ctx.firebaseRead('subjects/'+subjectKey,auth.token);
    if(!subject)fail('SUBJECT_ACCESS_DENIED',403);
    const id=crypto.randomUUID();
    const added=await env.DB.prepare(`INSERT INTO inquiries (id,student_key,student_name,subject_key,subject_name,batch,kind,lecture,question,asked_at,held_at,created_at)
      SELECT ?,?,?,?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM inquiries WHERE student_key=? AND status!='answered')<${MAX_OPEN}
      AND NOT EXISTS (SELECT 1 FROM inquiries WHERE student_key=? AND subject_key=? AND question=? AND status!='answered')`)
      .bind(id,key,fullName(context.student)||key,subjectKey,String(subject.name||'المقرر'),String(context.student.batch||subject.batch||''),body.kind,lecture,question,now,now,now,key,key,subjectKey,question).run();
    if(!added.meta?.changes){
      const same=await env.DB.prepare("SELECT 1 FROM inquiries WHERE student_key=? AND subject_key=? AND question=? AND status!='answered'").bind(key,subjectKey,question).first();
      fail(same?'ALREADY_ASKED':'TOO_MANY_OPEN',409);
    }
    await event(env,id,'asked',auth,'',now).run();
    return list();
  }
  const own=await get(env,body.id);if(!own||own.student_key!==key)fail('INQUIRY_NOT_FOUND',404);
  if(path==='/inquiries/clarify'){
    const clarification=text(body.text,1500,'QUESTION',5);
    const done=await env.DB.prepare(`UPDATE inquiries SET clarification=?,clarified_at=?,asked_at=?,held_at=?,status='new',lecturer_id=NULL,forward_note='',draft=NULL,seen_at=?,version=version+1 WHERE id=? AND status='answered' AND clarification IS NULL`).bind(clarification,now,now,now,now,own.id).run();
    if(!done.meta?.changes)fail('CLARIFICATION_USED',409);
    await event(env,own.id,'clarified',auth,'',now).run();
    return list();
  }
  if(path==='/inquiries/seen'){await env.DB.prepare("UPDATE inquiries SET seen_at=? WHERE id=? AND status='answered' AND seen_at IS NULL").bind(now,own.id).run();return {seen:true};}
  fail('NOT_FOUND',404);
}

async function lecturer(request,env,auth,path){
  const ids=[...new Set([auth.uid,auth.profile.username,auth.profile.id,auth.profile.userId].filter(Boolean).map(String))],marks=ids.map(()=>'?').join(',');
  const list=async()=>({inquiries:(await rows(env.DB.prepare(`SELECT * FROM inquiries WHERE status='forwarded' AND lecturer_id IN (${marks}) ORDER BY held_at`).bind(...ids))).map(forLecturer)});
  if(path==='/inquiries'&&request.method==='GET')return list();
  if(path!=='/inquiries/draft'||request.method!=='POST')fail('NOT_FOUND',404);
  const body=await request.json().catch(()=>fail('INVALID_BODY')),draft=text(body.text,4000,'REPLY'),now=new Date().toISOString();
  const q=await get(env,body.id);if(!q||!ids.includes(String(q.lecturer_id)))fail('INQUIRY_NOT_FOUND',404);
  const done=await env.DB.prepare(`UPDATE inquiries SET draft=?,status='drafted',held_at=?,version=version+1 WHERE id=? AND version=? AND status='forwarded' AND lecturer_id=?`).bind(draft,now,q.id,Number(body.version)||0,q.lecturer_id).run();
  if(!done.meta?.changes)fail('INQUIRY_CHANGED',409);
  await event(env,q.id,'drafted',auth,draft,now).run();
  return list();
}

async function administration(request,env,auth,path,ctx){
  const list=async()=>{
    const inquiries=await rows(env.DB.prepare("SELECT * FROM inquiries WHERE status!='answered' UNION ALL SELECT * FROM (SELECT * FROM inquiries WHERE status='answered' ORDER BY COALESCE(final_replied_at,replied_at) DESC LIMIT 300)"));
    return {inquiries:inquiries.map(q=>({...q,due_at:dueAt(q.asked_at)}))};
  };
  if(path==='/admin/inquiries'&&request.method==='GET'){
    const id=new URL(request.url).searchParams.get('id');
    return id?{events:await rows(env.DB.prepare('SELECT action,actor,note,created_at FROM inquiry_events WHERE inquiry_id=? ORDER BY created_at').bind(id))}:list();
  }
  if(request.method!=='POST')fail('METHOD_NOT_ALLOWED',405);
  const body=await request.json().catch(()=>fail('INVALID_BODY')),now=new Date().toISOString(),q=await get(env,body.id),version=Number(body.version)||0;
  if(!q)fail('INQUIRY_NOT_FOUND',404);
  if(path==='/admin/inquiries/reply'){
    const reply=text(body.text,4000,'REPLY'),second=!!q.clarification;
    const done=await env.DB.prepare(`UPDATE inquiries SET ${second?'final_reply=?,final_replied_at=?':'reply=?,replied_at=?'},status='answered',held_at=?,seen_at=NULL,version=version+1 WHERE id=? AND version=? AND status!='answered'`).bind(reply,now,now,q.id,version).run();
    if(!done.meta?.changes)fail('INQUIRY_CHANGED',409);
    await event(env,q.id,q.status==='drafted'?(q.draft===reply?'approved':'approved_edited'):'replied',auth,'',now).run();
    return list();
  }
  if(path==='/admin/inquiries/forward'){
    const note=text(body.note,600,'NOTE',0),lecturerId=String((await ctx.firebaseRead('subjects/'+q.subject_key,auth.token))?.lecturerUserId||'');
    if(!lecturerId)fail('LECTURER_MISSING',409);
    const users=await ctx.firebaseRead('users',auth.token)||{},person=Object.entries(users).find(([k,u])=>[k,u?.username,u?.id,u?.userId].map(String).includes(lecturerId))?.[1];
    if(!person)fail('LECTURER_MISSING',409);
    const done=await env.DB.prepare(`UPDATE inquiries SET status='forwarded',lecturer_id=?,lecturer_name=?,forward_note=?,held_at=?,version=version+1 WHERE id=? AND version=? AND status IN ('new','drafted')`).bind(lecturerId,String(person.name||lecturerId),note,now,q.id,version).run();
    if(!done.meta?.changes)fail('INQUIRY_CHANGED',409);
    await event(env,q.id,q.status==='drafted'?'returned':'forwarded',auth,note,now).run();
    return list();
  }
  fail('NOT_FOUND',404);
}

export async function handleInquiries(request,env,auth,path,ctx){
  const role=auth.profile.role;
  if(/^\/admin\/inquiries(\/|$)/.test(path)){
    if(role!=='admin'||!['full','assistant'].includes(auth.profile.adminProfile||'full'))fail('FORBIDDEN',403);
    return {data:await administration(request,env,auth,path,ctx)};
  }
  if(!/^\/inquiries(\/|$)/.test(path))return null;
  if(role==='student')return {data:await student(request,env,auth,path,ctx)};
  if(role==='lecturer')return {data:await lecturer(request,env,auth,path)};
  fail('FORBIDDEN',403);
}
