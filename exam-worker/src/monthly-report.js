import '../../student-account-policy.js';
import '../../lecturer-survey-model.js';
/* Read-only monthly totals for the administration's operational review. No trainee is named. */
const round=(n,d=1)=>Math.round((n+Number.EPSILON)*10**d)/10**d;
const list=value=>Object.entries(value||{}).filter(([,row])=>row&&typeof row==='object');
// Same day rule as the performance page: timestamps are read in Riyadh time.
const day=value=>{const s=String(value||'');if(!/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(s))return '';if(s.length===10)return s;const t=Date.parse(s);return Number.isFinite(t)?new Date(t+3*3600000).toISOString().slice(0,10):'';};
export const monthsBefore=(month,count)=>Array.from({length:count},(_,i)=>new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5))-count+i,1)).toISOString().slice(0,7));
const groups=[['abaLive','تحليل السلوك المباشر'],['abaRecorded','تحليل السلوك المسجل'],['abatRecorded','ABAT المسجل'],['obm','إدارة السلوك التنظيمي'],['management','إدارة السلوك'],['other','برامج أخرى']];
// Same grouping as meetingGroups() in performance-meeting.js.
export function programGroup(student){
 const text=[student.program,student.track,student.planType].join(' '),recorded=/مسجل|recorded/i.test(text),plain=text.normalize('NFKC').replace(/[\u064B-\u065F\u0670ـ]/g,'').replace(/[أإآ]/g,'ا');
 if(/ABAT/i.test(text)&&recorded)return 'abatRecorded';
 if(/OBM|ادارة السلوك التنظيمي|سلوك تنظيمي/i.test(plain))return 'obm';
 if(/تحليل السلوك|\bABA\b|QBA|QASP/i.test(text))return recorded?'abaRecorded':'abaLive';
 return /ادارة السلوك/.test(plain)?'management':'other';
}
function trainees(students,graduates,month,months){
 const end=month+'-31',done=new Map(graduates.filter(g=>day(g.at)<=end).map(g=>[g.key,day(g.at).slice(0,7)]));
 const count=()=>({total:0,active:0,graduated:0,frozen:0,suspended:0,withdrawn:0}),totals=count(),byGroup=new Map(groups.map(([id,name])=>[id,{name,...count()}])),byBatch=new Map();
 const trend=new Map(months.map(m=>[m,{month:m,registered:0,withdrawn:0,graduated:0}])),bump=(m,k)=>{if(trend.has(m))trend.get(m)[k]++;};
 let undated=0;
 for(const [key,s] of students){
  const joined=day(s.regDate),left=day(s.withdrawnAt);if(joined>end)continue;if(!joined)undated++;
  let status=SulukeraStudentAccount.status(s);
  if(status==='withdrawn'){if(left>end)status='active';else bump(left.slice(0,7),'withdrawn');}
  if(status==='active'&&done.has(key)){status='graduated';bump(done.get(key),'graduated');}
  bump(joined.slice(0,7),'registered');
  const batch=String(s.batch||'').trim();if(!byBatch.has(batch))byBatch.set(batch,{name:batch,...count()});
  for(const row of [totals,byGroup.get(programGroup(s)),byBatch.get(batch)]){row.total++;row[status]++;}
 }
 return {...totals,undated,programs:[...byGroup.values()].filter(row=>row.total),batches:[...byBatch.values()].sort((a,b)=>b.total-a.total),trend:[...trend.values()]};
}
// Same formula as lecturerHoursRows() in lecturer-hours.js.
function lecturers(users,productivity,month,months){
 const hours=v=>v!==null&&v!==''&&Number(v)>=0?Number(v):0,people=users.filter(([,u])=>u.role==='lecturer');
 const at=m=>people.map(([key,u])=>{const r=productivity?.[m]?.[u.username||u.id||key]||{};
  const direct=Object.values(r.meetings||{}).reduce((n,x)=>n+Math.max(0,Number(x?.durationMinutes)||0)/60,0)+hours(r.productiveHours)+Math.max(0,Number(r.extraHours)||0);
  return {name:u.name||u.username||key,direct,office:hours(r.officeHours)};}).filter(r=>r.direct||r.office);
 const sum=(rows,k)=>round(rows.reduce((n,r)=>n+r[k],0),2);
 return {rows:at(month).map(r=>({...r,direct:round(r.direct,2),office:round(r.office,2)})).sort((a,b)=>b.direct+b.office-a.direct-a.office),trend:months.map(m=>{const rows=at(m);return {month:m,direct:sum(rows,'direct'),office:sum(rows,'office')};})};
}
function rating(rows,from=5,to=15){let sum=0,count=0;for(const r of rows)for(let q=from;q<=to;q++){const v=Number(r.answers['q'+q]);if(v>=1&&v<=5){sum+=v;count++;}}return count?round(sum/count/5*100):null;}
function satisfaction(evaluations,surveys,month,months){
 const rows=evaluations.map(e=>{let answers={};try{answers=JSON.parse(e.responses_json)||{};}catch{}return {...e,answers,month:day(e.submitted_at).slice(0,7)};}),now=rows.filter(r=>r.month===month),courses=new Map();
 for(const r of now)courses.set(r.exam_id,[...(courses.get(r.exam_id)||[]),r]);
 const campaigns=new Map();
 for(const s of surveys){if(day(s.submitted_at).slice(0,7)>month)continue;let responses;try{responses=SulukeraLecturerSurvey.validate(JSON.parse(s.responses_json));}catch{continue;}campaigns.set(s.campaign_id,[...(campaigns.get(s.campaign_id)||[]),{responses}]);}
 return {percent:rating(now),lecturer:rating(now,7,10),responses:now.length,
  courses:[...courses.values()].map(c=>({name:c[0].subject_name,batch:c[0].batch,lecturerName:String(c[0].lecturer_name||'').trim(),percent:rating(c),lecturer:rating(c,7,10),responses:c.length})).sort((a,b)=>(b.percent??-1)-(a.percent??-1)),
  // What trainees wrote, without who wrote it.
  comments:now.flatMap(r=>[['improve','improvement'],['thanks','lecturerMessage'],['note','additionalNotes']].map(([kind,key])=>({kind,text:String(r.answers[key]||'').trim().slice(0,600),course:r.subject_name,batch:r.batch})).filter(c=>c.text.length>11)),
  trend:months.map(m=>{const at=rows.filter(r=>r.month===m);return {month:m,percent:rating(at),responses:at.length};}),
  lecturers:[...campaigns].sort(([a],[b])=>a.localeCompare(b)).map(([id,records])=>{const a=SulukeraLecturerSurvey.analytics(records);return {start:id.slice(9,19),end:id.slice(20,30),percent:a.overallPercent===null?null:round(a.overallPercent),responses:a.responseCount};})};
}
export function monthlyReport({month,students,users,productivity,graduates,evaluations,surveys}){
 const months=monthsBefore(month,12);
 return {month,trainees:trainees(list(students),graduates,month,months),lecturers:lecturers(list(users),productivity,month,months),satisfaction:satisfaction(evaluations,surveys,month,months)};
}
const digest=async text=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)));
export async function allowed(request,secret){
 const key=String(secret||'').trim();if(key.length<32)return false;
 const [a,b]=await Promise.all([digest(request.headers.get('Authorization')||''),digest('Bearer '+key)]);let diff=0;a.forEach((v,i)=>{diff|=v^b[i];});return diff===0;
}
export async function handleMonthlyReport(request,env,path,{firebaseAdminRead}){
 if(path!=='/reports/monthly')return null;
 const answer=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json;charset=UTF-8','Cache-Control':'private, no-store'}});
 if(request.method!=='GET')return answer({error:'METHOD_NOT_ALLOWED'},405);
 if(!await allowed(request,env.MONTHLY_REPORT_SECRET))return answer({error:'UNAUTHENTICATED'},401);
 const month=new URL(request.url).searchParams.get('month')||'';if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month))return answer({error:'INVALID_REPORT_MONTH'},400);
 try{
  const rows=async sql=>(await env.DB.prepare(sql).all()).results;
  const [students,users,productivity,graduates,evaluations,surveys]=await Promise.all([firebaseAdminRead('students'),firebaseAdminRead('users'),firebaseAdminRead('lecturerProductivity'),
   // A project has no completion date of its own; its last change is the closest record.
   rows("SELECT s.student_key AS key,p.updated_at AS at FROM graduation_projects p JOIN graduation_project_students s ON s.project_id=p.id WHERE p.status='completed' AND s.eligible=1"),
   rows('SELECT v.exam_id,e.subject_name,e.batch,s.lecturer_name,v.responses_json,v.submitted_at FROM evaluations v JOIN exams e ON e.id=v.exam_id LEFT JOIN exam_schedules_mirror s ON s.schedule_key=e.schedule_key'),
   rows('SELECT campaign_id,responses_json,submitted_at FROM lecturer_survey_responses')]);
  return answer(monthlyReport({month,students,users,productivity,graduates,evaluations,surveys}));
 }catch(error){console.error('Monthly report failed',error?.message);return answer({error:'REPORT_FAILED'},503);}
}
