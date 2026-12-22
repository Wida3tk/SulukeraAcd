// Trainee follow-up: attendance, homework, discussions and exams of the running courses. Reads grades and never writes them.
import '../../student-account-policy.js';
import '../../academic-policy.js';
import {isCurrent,subjectTerm,attendanceGrade,revisedAttendancePolicy} from './coursework.js';
import {studentLessonDeadline} from './coursework-deadlines.js';
const DAY=86400000,GRACE=14;
const fail=(code,status=400)=>{throw Object.assign(new Error(code),{status});};
const riyadh=now=>new Date(now).toLocaleDateString('en-CA',{timeZone:'Asia/Riyadh'});
const rows=async statement=>(await statement.all()).results||[];
const professional=s=>s?.planType==='PROFESSIONAL'||String(s?.batch||'').startsWith('PRO-')||String(s?.program||'').includes('السلوك التنظيمي');
const fullName=s=>[s?.firstName,s?.midName||s?.fatherName,s?.lastName].map(x=>String(x||'').trim()).filter(Boolean).join(' ')||String(s?.name||s?.id||'').trim();

// Same rule as grade-result-policy.js: a zero counts only when someone recorded it.
export function recorded(g,week,field){
  const w='w'+week,value=g?.[w]?.[field]??g?.[w+'_'+field],flag=g?.[w+'_'+field+'Entered']??g?.[w]?.[field+'Entered'],n=Number(value);
  if(!g||flag===false||value===null||value===undefined||value===''||!Number.isFinite(n))return null;
  if(field==='attend'&&g[w+'_attendProvisional']===true&&n===0)return null;
  return flag===true||n>0?n:null;
}
const examScore=g=>{const v=g?.exam??g?.exam_score;return g&&(g.examEntered===true||v!==undefined&&v!==null&&v!==''&&Number(v)>0)?Number(v)||0:null;};
const complete=g=>examScore(g)!==null&&[1,2,3,4].every(w=>['attend','hw','disc'].every(f=>recorded(g,w,f)!==null));
const total=g=>Math.round([1,2,3,4].reduce((t,w)=>t+['attend','hw','disc'].reduce((n,f)=>n+(recorded(g,w,f)||0),0),0)+(examScore(g)||0));

export function buildFollowup(data,now=Date.now()){
  const {subjects={},semesters={},students={},enrollments={},grades={},packages={},settings={},examSchedules={},exceptions={}}=data,today=riyadh(now),policy=globalThis.SulukeraAcademicPolicy,passing=Number(settings.gradeFail)||80;
  const pair=(a,b)=>a+'|'+b,index=(list,a,b)=>new Map(list.map(r=>[pair(r[a],r[b]),r]));
  const gradeOf=new Map();
  for(const g of Object.values(grades||{})){if(!g?.studentKey||!g.subjectKey)continue;const k=pair(g.studentKey,g.subjectKey),old=gradeOf.get(k);if(!old||String(g.updatedAt||'')>String(old.updatedAt||''))gradeOf.set(k,g);}
  const running=new Map();
  for(const [key,s] of Object.entries(subjects||{})){
    if(!s||key.startsWith('professional_'))continue;
    const term=subjectTerm(s,semesters,key),end=String(term?.endDate||s.endDate||'').slice(0,10);
    // A course stays here two weeks after its term, while the last marks and exams are completed.
    const ended=end&&end<today&&Date.parse(today)-Date.parse(end)<=GRACE*DAY;
    if(isCurrent(s,semesters,key)||ended)running.set(key,{key,name:s.name||'مقرر',ended:!!ended});
  }
  const people={},members=new Map();
  for(const e of Object.values(enrollments||{})){
    const s=students?.[e?.studentKey],subject=subjects?.[e?.subjectKey];
    if(!s||!subject||professional(s)||!SulukeraStudentAccount.isActive(s)||!policy.subjectAllowed(s,subject,packages||{}))continue;
    const p=people[e.studentKey]||(people[e.studentKey]={key:e.studentKey,name:fullName(s),batch:s.batch||'',courses:[],failed:[]}),g=gradeOf.get(pair(e.studentKey,e.subjectKey));
    if(running.has(e.subjectKey)){if(!members.has(e.subjectKey))members.set(e.subjectKey,new Set());members.get(e.subjectKey).add(e.studentKey);}
    else if(complete(g)&&total(g)<passing&&!p.failed.some(x=>x.key===e.subjectKey))p.failed.push({key:e.subjectKey,name:subject.name||'مقرر',total:total(g)});
  }
  const attendance=index(data.attendance||[],'lesson_id','student_key'),homework=index(data.homework||[],'lesson_id','student_key'),discussions=index(data.discussions||[],'lesson_id','student_key');
  const pendingAttempts=new Set((data.discussionAttempts||[]).map(r=>pair(r.lesson_id,r.student_key))),postponed=new Set((data.examExceptions||[]).map(r=>pair(r.subject_key,r.student_key)));
  const gaps=[];
  for(const [subjectKey,keys] of members){
    const course=running.get(subjectKey),batch=subjects[subjectKey].batch||'',lessons=(data.lessons||[]).filter(l=>l.subject_key===subjectKey&&l.status==='published').sort((a,b)=>a.week-b.week);
    const cells=new Map([...keys].map(k=>[k,[]]));
    for(const l of lessons){
      const max={attend:Number(l.attendance_max??settings.attend??5),hw:Number(l.homework_max??settings.hw??5),disc:Number(l.discussion_max??settings.disc??5)},open=now>=Date.parse(l.opens_at);
      const facts=new Map([...keys].map(k=>{
        const g=gradeOf.get(pair(k,subjectKey)),a=attendance.get(pair(l.id,k)),h=homework.get(pair(l.id,k)),d=discussions.get(pair(l.id,k)),auto=g?.[`w${l.week}_hwAutoMissed`]===true;
        const attend=recorded(g,l.week,'attend')??(a?attendanceGrade(Number(a.percent),max.attend,revisedAttendancePolicy(l,max.attend))??0:null);
        let hw=recorded(g,l.week,'hw');if(h&&(hw===null||auto&&!hw))hw=Number(h.score);
        const disc=d&&d.reviewed_at?Number(d.score):recorded(g,l.week,'disc');
        return [k,{attend,hw,disc,submitted:!!h,unread:!!d&&!d.reviewed_at&&disc===null||pendingAttempts.has(pair(l.id,k)),auto}];
      }));
      const known=f=>[...facts.values()].some(x=>x[f]!==null||f==='disc'&&x.unread);
      const knows={attend:known('attend'),hw:known('hw'),disc:known('disc')},due=now>Date.parse(l.closes_at);
      if(open&&due)for(const [f,used] of [['attend',max.attend>0],['hw',max.hw>0&&Number(l.question_count)>0],['disc',max.disc>0&&!!l.discussion_prompt]])if(used&&!knows[f])gaps.push({subjectKey,subject:course.name,batch,week:l.week,field:f});
      const unread=[...facts.values()].filter(x=>x.unread).length;if(unread)gaps.push({subjectKey,subject:course.name,batch,week:l.week,field:'review',count:unread});
      for(const k of keys){
        const own=studentLessonDeadline(l,students[k]),closed=now>Date.parse(own.closes_at),x=facts.get(k),cell={week:l.week,closesAt:own.closes_at};
        const settle=(f,used,zeroIsMiss)=>{
          const score=x[f],value={max:max[f]};
          if(!used&&score===null)value.state='none';
          else if(!open)value.state='upcoming';
          else if(score!==null&&!(zeroIsMiss&&score===0))Object.assign(value,{state:score>=max[f]?'full':'partial',score,max:Math.max(max[f],score)}); // older courses were marked on another scale
          else if(!closed)value.state='open';
          else if(score===null&&!knows[f])value.state='unrecorded';
          else Object.assign(value,{state:'missed',score:0});
          return value;
        };
        cell.attend=settle('attend',max.attend>0,true);
        cell.hw=settle('hw',max.hw>0&&Number(l.question_count)>0,!x.submitted);
        cell.disc=x.unread&&x.disc===null?{state:'review',max:max.disc}:settle('disc',max.disc>0&&!!l.discussion_prompt,!discussions.has(pair(l.id,k)));
        cells.get(k).push(cell);
      }
    }
    const slot=Object.values(examSchedules||{}).filter(e=>e?.subjectKey===subjectKey&&e.published!==false&&e.date).sort((a,b)=>String(b.date).localeCompare(String(a.date)))[0];
    const examEnd=slot?Date.parse(`${String(slot.date).slice(0,10)}T${String(slot.endTime||'23:59').slice(0,5)}:00+03:00`):NaN,taken=[...keys].some(k=>examScore(gradeOf.get(pair(k,subjectKey)))!==null);
    for(const k of keys){
      const g=gradeOf.get(pair(k,subjectKey)),score=examScore(g),weeks=cells.get(k);
      const exam=score!==null?{state:'done',score}:exceptions?.[k]?.active||postponed.has(pair(subjectKey,k))?{state:'postponed'}:Number.isFinite(examEnd)&&now>examEnd+DAY&&taken?{state:'missed',at:new Date(examEnd).toISOString()}:{state:'none',date:slot?.date||''};
      const settled=weeks.flatMap(w=>[w.attend,w.hw,w.disc]).filter(c=>['full','partial','missed'].includes(c.state)),possible=settled.reduce((n,c)=>n+c.max,0),earned=settled.reduce((n,c)=>n+c.score,0);
      const done=complete(g);
      people[k].courses.push({key:subjectKey,name:course.name,ended:course.ended,weeks,exam,percent:done?total(g):settled.length>=3&&possible?Math.round(earned/possible*100):null,failed:done&&total(g)<passing});
    }
  }
  const trainees=Object.values(people).filter(p=>p.courses.length||p.failed.length).map(p=>{
    const missed=f=>p.courses.flatMap(c=>c.weeks.filter(w=>w[f].state==='missed').map(w=>w.closesAt)),absent=missed('attend'),hw=missed('hw'),disc=missed('disc'),exams=p.courses.filter(c=>c.exam.state==='missed'),failing=p.courses.filter(c=>c.failed),low=p.courses.filter(c=>!c.failed&&c.percent!==null&&c.percent<passing);
    const at=[...absent,...hw,...disc,...exams.map(c=>c.exam.at)].sort().at(-1)||'';
    // Order of concern: a missed exam or failed course, then absence, then homework, discussions and marks.
    const weight=exams.length*6+failing.length*6+absent.length*3+hw.length*2+disc.length+low.length*2+p.failed.length*2;
    const level=!weight?'ok':exams.length||failing.length||absent.length>=2||hw.length>=3?'high':'watch';
    return {...p,absent:absent.length,homework:hw.length,discussions:disc.length,exams:exams.map(c=>c.name),failing:failing.map(c=>c.name),low:low.map(c=>({name:c.name,percent:c.percent})),lastIssueAt:at,weight,level};
  }).sort((a,b)=>b.weight-a.weight||a.name.localeCompare(b.name,'ar'));
  return {trainees,gaps,passing,today};
}

export async function handleFollowup(request,env,auth,path,ctx){
  if(!/^\/admin\/followup(\/|$)/.test(path))return null;
  if(auth.profile.role!=='admin'||!['full','assistant'].includes(auth.profile.adminProfile||'full'))fail('FORBIDDEN',403);
  const read=p=>ctx.firebaseRead(p,auth.token);
  if(path==='/admin/followup'&&request.method==='GET'){
    const names=['subjects','semesters','students','enrollments','grades','packages','settings','examSchedules','studentExamExceptions'],values=await Promise.all(names.map(read)),data=Object.fromEntries(names.map((n,i)=>[n,values[i]||{}]));
    data.exceptions=data.studentExamExceptions;
    data.lessons=await rows(env.DB.prepare(`SELECT l.id,l.subject_key,l.week,l.opens_at,l.closes_at,l.status,json_array_length(l.questions_json) question_count,a.attendance_max,a.homework_max,a.discussion_max,a.discussion_prompt FROM course_lessons l LEFT JOIN lesson_assessment a ON a.lesson_id=l.id WHERE l.status='published' AND l.opens_at>?`).bind(new Date(Date.now()-120*DAY).toISOString()));
    const ids=JSON.stringify(data.lessons.map(l=>l.id)),among='lesson_id IN (SELECT value FROM json_each(?))';
    [data.attendance,data.homework,data.discussions,data.discussionAttempts,data.examExceptions,data.notes]=await Promise.all([
      rows(env.DB.prepare(`SELECT lesson_id,student_key,percent FROM course_attendance WHERE ${among}`).bind(ids)),
      rows(env.DB.prepare(`SELECT lesson_id,student_key,MAX(score) score FROM homework_attempts WHERE ${among} GROUP BY lesson_id,student_key`).bind(ids)),
      rows(env.DB.prepare(`SELECT lesson_id,student_key,score,reviewed_at FROM academic_discussions WHERE ${among}`).bind(ids)),
      rows(env.DB.prepare(`SELECT lesson_id,student_key FROM academic_discussion_attempts WHERE reviewed_at IS NULL AND ${among}`).bind(ids)),
      rows(env.DB.prepare('SELECT e.subject_key,x.student_key FROM exam_exceptions x JOIN exams e ON e.id=x.exam_id WHERE x.active=1')),
      rows(env.DB.prepare('SELECT student_key,note,actor,created_at FROM trainee_followups ORDER BY created_at DESC LIMIT 2000')),
    ]);
    const result=buildFollowup(data);
    for(const t of result.trainees){t.notes=data.notes.filter(n=>n.student_key===t.key).map(({student_key,...n})=>n);t.handled=t.level!=='ok'&&!!t.notes[0]&&t.notes[0].created_at>t.lastIssueAt;}
    return {data:result};
  }
  if(path==='/admin/followup/note'&&request.method==='POST'){
    const body=await request.json().catch(()=>fail('INVALID_BODY')),key=String(body.studentKey||''),note=String(body.note??'').trim();
    if(!/^[\w-]{1,120}$/.test(key)||!await read('students/'+key))fail('STUDENT_NOT_FOUND',404);
    if(!note||note.length>600)fail('INVALID_NOTE');
    const saved={note,actor:auth.profile.name||auth.profile.username||auth.uid,created_at:new Date().toISOString()};
    await env.DB.prepare('INSERT INTO trainee_followups (id,student_key,note,actor,created_at) VALUES (?,?,?,?,?)').bind(crypto.randomUUID(),key,saved.note,saved.actor,saved.created_at).run();
    return {data:{note:saved}};
  }
  fail('NOT_FOUND',404);
}
