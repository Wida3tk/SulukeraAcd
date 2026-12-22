import {combinedEvidenceAttendance} from './combined-evidence-attendance.js';
import '../../productivity-ledger.js';
import '../../student-account-policy.js';
import '../../academic-policy.js';
import {studentLessonDeadline} from './coursework-deadlines.js';
import {startAcademicRecording,checkpointAcademicRecording,ensureAcademicRecordingSchema} from './academic-recording-media.js';
import {discussionWithHistory,submitDiscussionImprovement,reviewDiscussionImprovement} from './discussion-improvements.js';
import {handleGradingReviewQueue} from './grading-review-queue.js';
const reject = (message, status = 400) => {
  const e = new Error(message);
  e.status = status;
  throw e;
};
const dbUrl = "https://sulukeraacd-default-rtdb.firebaseio.com";
const safeKey = (v) => String(v).replace(/[.#$\[\]]/g, "_");
const json = async (r) => {
  try {
    return await r.json();
  } catch {
    reject("INVALID_JSON");
  }
};
export function gradeHomework(questions, answers, max) {
  const correct = questions.reduce(
    (n, q, i) =>
      n + (Number.isInteger(answers[i]) && answers[i] === q.correct ? 1 : 0),
    0,
  );
  return Math.round((correct / questions.length) * max * 100) / 100;
}
export function attendanceGrade(percent, max, revised=true) {
  if(max===3)return revised?(percent>=50?3:percent>=20?2:percent>=10?1:0):(percent>=80?3:percent>=50?2:percent>0?1:0);
  return percent >= 80 ? max : null;
}
function recordingAttendanceGrade(percent,max){return percent>=80?max:percent>=50?Math.min(2,max):null;}
const usesRecordingWatch=lesson=>lesson?.personalRecordingAttendanceAuto===true||String(lesson?.opens_at||'').slice(0,10)>='2026-11-15';
export function revisedAttendancePolicy(lesson,max){return max===3&&String(lesson.opens_at||'').slice(0,10)>='2026-10-04';}
function isProfessional(s) {
  return (
    s?.planType === "PROFESSIONAL" ||
    String(s?.batch || "").startsWith("PRO-") ||
    String(s?.program || "").includes("السلوك التنظيمي")
  );
}
export function isCurrent(subject, semesters, key) {
  const todaySaudi = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Riyadh" });
  const currentTerms = Object.entries(semesters || {}).filter(([,t]) => t.startDate && t.endDate && t.startDate <= todaySaudi && t.endDate >= todaySaudi && !["inactive","finished","completed","archived"].includes(t.status));
  const matching = currentTerms.find(([k,t]) => (k === subject.semesterKey || (t.batches || []).includes(subject.batch)) && (t.subjects || []).includes(key));
  if (currentTerms.length && !matching) return false;
  const term = matching?.[1] || semesters?.[subject.semesterKey],
    today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Riyadh" }),
    start = term?.startDate || subject.startDate,
    end = term?.endDate || subject.endDate;
  return (
    !!start && !!end && (start <= today) &&
    (!end || end >= today) &&
    !["inactive", "finished", "completed", "archived"].includes(term?.status)
  );
}
// Lets the administration prepare a term's lectures and homework before it begins.
export function isUpcoming(subject,semesters,key,now=Date.now()){
  const term=subjectTerm(subject,semesters,key),start=term?.startDate||'',today=new Date(now).toLocaleDateString("en-CA",{timeZone:"Asia/Riyadh"});
  return start>today&&(Date.parse(start)-Date.parse(today))/86400000<=45&&!["inactive","finished","completed","archived"].includes(term.status);
}
const SAUDI_OFFSET_MS=3*60*60*1000;
export function saudiWeekEnd(value){
  const instant=Date.parse(value);
  if(!Number.isFinite(instant))return 0;
  const local=new Date(instant+SAUDI_OFFSET_MS),daysToSaturday=(6-local.getUTCDay()+7)%7;
  return Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate()+daysToSaturday,20,59,59,999);
}
export function subjectTerm(subject,semesters,key){
  return Object.entries(semesters||{}).find(([termKey,term])=>(termKey===subject.semesterKey||(term.batches||[]).includes(subject.batch))&&(term.subjects||[]).includes(key))?.[1]||semesters?.[subject.semesterKey]||null;
}
export function courseworkPeriod(subject,semesters,key,lessons,student,exams=[],now=Date.now()){
  const term=subjectTerm(subject,semesters,key),endDate=term?.endDate||subject.endDate;
  let accessThrough=endDate?saudiWeekEnd(`${endDate}T20:59:59.999Z`):0;
  for(const original of lessons){
    if(original.subject_key!==key||original.status!=='published')continue;
    const lesson=studentLessonDeadline(original,student);
    accessThrough=Math.max(accessThrough,saudiWeekEnd(lesson.closes_at));
  }
  for(const exam of exams){
    if(exam.subject_key!==key||exam.status!=='published'||(exam.batch&&subject.batch&&exam.batch!==subject.batch))continue;
    const closes=Number(exam.exception_active)===1&&exam.exception_closes_at?exam.exception_closes_at:exam.closes_at;
    accessThrough=Math.max(accessThrough,saudiWeekEnd(closes));
  }
  return {courseworkPeriod:accessThrough&&now<=accessThrough?'current':'previous',accessThrough:accessThrough?new Date(accessThrough).toISOString():null};
}
export function attendanceFromGrades(lesson,studentKey,grades,max){
  if(!(Number(max)>0))return null;
  const candidates=Object.values(grades||{}).filter(g=>g.studentKey===studentKey&&g.subjectKey===lesson.subject_key).sort((a,b)=>String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')));
  const grade=candidates[0];if(!grade)return null;
  const raw=grade[`w${lesson.week}_attend`]??grade[`w${lesson.week}`]?.attend;
  if(raw===null||raw===undefined||raw===''||Number(raw)===0&&grade[`w${lesson.week}_attendProvisional`]===true)return null;
  const score=Number(raw),recorded=grade[`w${lesson.week}_attendEntered`]===true;
  if(!Number.isFinite(score)||score<0||score>max||(!recorded&&score===0))return null;
  return {lesson_id:lesson.id,student_key:studentKey,percent:Math.round(score/max*10000)/100,source:'firebase_grade',score,provisional:grade[`w${lesson.week}_attendProvisional`]===true&&score===0};
}
export function componentsFromGrades(lesson,studentKey,grades,assessment){
 const grade=Object.values(grades||{}).filter(g=>g.studentKey===studentKey&&g.subjectKey===lesson.subject_key).sort((a,b)=>String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')))[0];
 const output={};
 for(const [field,max] of [['hw',assessment.homeworkMax],['disc',assessment.discussionMax]]){
  const raw=grade?.[`w${lesson.week}_${field}`]??grade?.[`w${lesson.week}`]?.[field],value=Number(raw);
  output[field]=raw!==undefined&&raw!==null&&raw!==''&&Number.isFinite(value)&&value>=0&&value<=max&&(value>0||grade?.[`w${lesson.week}_${field}Entered`]===true)?value:null;
 }
 return output;
}
function studentComponentsFromGrades(lesson,key,grades,assessment){const result=componentsFromGrades(lesson,key,grades,assessment),grade=Object.values(grades||{}).filter(g=>g.studentKey===key&&g.subjectKey===lesson.subject_key).sort((a,b)=>String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')))[0];if(grade?.[`w${lesson.week}_discApproved`]!==true)result.disc=null;for(const field of ['hwNote','attendNote','hwAutoMissed','attendProvisional'])if(grade?.[`w${lesson.week}_${field}`]!==undefined)result[field]=grade[`w${lesson.week}_${field}`];return result;}
export function studentReviewedRecord(record){return record&&record.reviewed_at?record:record?{...record,score:null,feedback:''}:null;}
async function scopedGrades(s,auth,ctx){return s.role==='student'?ctx.firebaseStudentGrades(auth.profile.studentKey,auth.token):ctx.firebaseRead('grades',auth.token);}
async function scope(auth, ctx) {
  const role = auth.profile.role;
  if (!["admin", "lecturer", "student"].includes(role))
    reject("FORBIDDEN", 403);
  const [subjects, settings, semesters] = await Promise.all([
    ctx.firebaseRead("subjects", auth.token),
    ctx.firebaseRead("settings", auth.token),
    ctx.firebaseRead("semesters", auth.token),
  ]);
  let allowed = [];
  let students = {};
  if (role === "student") {
    if (!auth.profile.studentKey) reject("STUDENT_LINK_MISSING", 403);
    const context = await ctx.studentContext(auth);
    if (isProfessional(context.student)) reject("ACADEMIC_ONLY", 403);
    if (!SulukeraStudentAccount.isActive(context.student)||!SulukeraStudentAccount.isActive(auth.profile))
      reject("ACCOUNT_INACTIVE", 403);
    allowed = [...context.subjectKeys];
    students = { [context.studentKey]: context.student };
  } else {
    const ids = new Set(
      [auth.uid, auth.profile.username, auth.profile.id, auth.profile.userId]
        .filter(Boolean)
        .map(String),
    );
    allowed = Object.entries(subjects || {})
      .filter(([, s]) => role === "admin" || ids.has(String(s.lecturerUserId)))
      .map(([k]) => k);
    students = (await ctx.firebaseRead("students", auth.token)) || {};
  }
  allowed = allowed.filter(
    (k) => subjects?.[k] && !String(k).startsWith("professional_"),
  );
  return {
    role,
    allowed,
    subjects: subjects || {},
    students,
    settings: settings || {},
    semesters: semesters || {},
  };
}
function allowed(scope, key) {
  if (!scope.allowed.includes(key)) reject("SUBJECT_ACCESS_DENIED", 403);
}
async function lessonFor(env, id, s) {
  const l = await env.DB.prepare("SELECT * FROM course_lessons WHERE id=?")
    .bind(id)
    .first();
  if (!l) reject("LESSON_NOT_FOUND", 404);
  allowed(s, l.subject_key);
  return s.role==='student'?studentLessonDeadline(l,Object.values(s.students)[0]):l;
}
async function serviceFetch(env, ctx, path, options = {}) {
  const token = await ctx.firebaseAdminToken(env),
    response = await fetch(`${dbUrl}/${path}.json`, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
    });
  if (!response.ok) reject(`GRADE_SYNC_READ_${response.status}`, 503);
  return response;
}
async function synchronize(env, ctx, l, studentKey, actor, attendanceOnly=false) {
  if(studentKey==='std_SUL_040'&&['off_5zwxxi_course_14','off_5zwxxi_course_15'].includes(l.subject_key)&&!l.personalRecordingAttendanceAuto){const student=await (await serviceFetch(env,ctx,'students/'+studentKey)).json();l=studentLessonDeadline(l,student);}
  const now = new Date().toISOString();
  await env.DB.prepare(
    "INSERT INTO coursework_sync VALUES (?,?,'pending',NULL,?) ON CONFLICT(lesson_id,student_key) DO UPDATE SET state='pending',updated_at=excluded.updated_at",
  )
    .bind(l.id, studentKey, now)
    .run();
  try {
    const [best, attendance, reflection] = await Promise.all([
      env.DB.prepare(
        "SELECT MAX(score) score FROM homework_attempts WHERE lesson_id=? AND student_key=?",
      )
        .bind(l.id, studentKey)
        .first(),
      env.DB.prepare(
        "SELECT percent,approved_by FROM course_attendance WHERE lesson_id=? AND student_key=?",
      )
        .bind(l.id, studentKey)
        .first(),
      env.DB.prepare(
        "SELECT score FROM attendance_reflections WHERE lesson_id=? AND student_key=?",
      )
        .bind(l.id, studentKey)
        .first(),
    ]);
    const settings = await (await serviceFetch(env, ctx, "settings")).json(),
      assessment = await assessmentFor(env,l,settings),
      maxAttend = assessment.attendanceMax;
    const fields = {};
    if (!attendanceOnly&&best?.score != null){fields[`w${l.week}_hw`] = best.score;fields[`w${l.week}_hwEntered`]=true;fields[`w${l.week}_hwNote`]='';fields[`w${l.week}_hwAutoMissed`]=false;}
    const discussion = await env.DB.prepare("SELECT score FROM academic_discussions WHERE lesson_id=? AND student_key=?").bind(l.id,studentKey).first();
    if(!attendanceOnly&&discussion?.score!=null){fields[`w${l.week}_disc`]=discussion.score;fields[`w${l.week}_discEntered`]=true;fields[`w${l.week}_discApproved`]=true;}
    const attend = attendance
      ? attendance.approved_by==='automatic-recording-watch'?recordingAttendanceGrade(attendance.percent,maxAttend):attendanceGrade(attendance.percent, maxAttend,revisedAttendancePolicy(l,maxAttend))
      : null;
    const attendanceFinal = reflection?.score != null || Number(attend)>0 || Date.now()>Date.parse(l.closes_at);
    if (best?.score != null && reflection?.score != null) fields[`w${l.week}_attend`]=revisedAttendancePolicy(l,maxAttend)?Math.max(attend??0,reflection.score):reflection.score;
    else if (attend != null&&attendanceFinal) fields[`w${l.week}_attend`]=attend;
    else if (attendance) fields[`w${l.week}_attend`] = null;
    if(fields[`w${l.week}_attend`]!=null)fields[`w${l.week}_attendEntered`]=true;
    const key = safeKey(`grade_${studentKey}_${l.subject_key}`),
      legacy = safeKey(`${studentKey}_${l.subject_key}`);
    // Preserve all existing components, including older grade-key formats. Use ETags to avoid clobbering parallel grading.
    let written = false;
    for (let attempt = 0; attempt < 5; attempt++) {
      const currentResponse = await serviceFetch(env, ctx, `grades/${key}`, {
          headers: { "X-Firebase-ETag": "true" },
        }),
        current = await currentResponse.json();
      const previous =
        current ||
        (await (await serviceFetch(env, ctx, `grades/${legacy}`)).json()) ||
        {};
      if(!l.personalRecordingAttendanceAuto&&!(l.subject_key==='off_5zwxxi_course_18'&&Number(l.week)===3)&&attendanceOnly&&['automatic-zoom-attendance','automatic-recording-watch'].includes(attendance?.approved_by)&&previous[`w${l.week}_attendProvisional`]!==true&&(previous[`w${l.week}_attendEntered`]===true||Number(previous[`w${l.week}_attend`])>0)){
        await env.DB.prepare("UPDATE coursework_sync SET state='synced',error='MANUAL_ATTENDANCE_PROTECTED',updated_at=? WHERE lesson_id=? AND student_key=?").bind(now,l.id,studentKey).run();return true;
      }
      let payload = {
        ...previous,
        ...fields,
        studentKey,
        subjectKey: l.subject_key,
        updatedAt: now,
        updatedBy: actor,
        updatedRole: "coursework",
      };
      if(fields[`w${l.week}_disc`]!=null){const prior=componentsFromGrades(l,studentKey,{previous},{homeworkMax:0,discussionMax:assessment.discussionMax}).disc;payload[`w${l.week}_disc`]=Math.max(fields[`w${l.week}_disc`],prior??0);}
      if((attendance||(best?.score!=null&&reflection?.score!=null))&&fields[`w${l.week}_attend`]!=null)payload[`w${l.week}_attendProvisional`]=false;
      const attendanceValue=payload[`w${l.week}_attend`];
      if(attendanceValue!=null)payload[`w${l.week}_attendNote`]=Number(attendanceValue)<maxAttend?(usesRecordingWatch(l)?'يمكنك متابعة التسجيل داخل المنصة حتى تصل إلى 80% للحصول على درجة الحضور الكاملة.':'يرجى استكمال متطلبات الحضور المسجل المعتمدة للفصل.') :'';
      if(l.personalRecordingAttendanceAuto){const bestAttendance=Math.max(Number(previous[`w${l.week}_attend`])||0,Number(payload[`w${l.week}_attend`])||0);payload[`w${l.week}_attend`]=bestAttendance;payload[`w${l.week}_attendEntered`]=true;payload[`w${l.week}_attendProvisional`]=false;payload[`w${l.week}_attendNote`]=bestAttendance>=maxAttend?'':'يمكنك متابعة التسجيل داخل المنصة حتى تصل إلى 80% للحصول على درجة الحضور الكاملة.';}
      payload=combinedEvidenceAttendance(l,previous,payload);
      const token = await ctx.firebaseAdminToken(env),
        write = await fetch(`${dbUrl}/grades/${key}.json`, {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            "If-Match": currentResponse.headers.get("etag"),
          },
          body: JSON.stringify(payload),
        });
      if (write.status === 412) continue;
      if (!write.ok) reject(`GRADE_SYNC_WRITE_${write.status}`, 503);
      written = true;
      break;
    }
    if (!written) reject("GRADE_SYNC_CONFLICT", 503);
    await env.DB.prepare(
      "UPDATE coursework_sync SET state='synced',error=NULL,updated_at=? WHERE lesson_id=? AND student_key=? AND updated_at=?",
    )
      .bind(now, l.id, studentKey,now)
      .run();
    return true;
  } catch (error) {
    await env.DB.prepare(
      "UPDATE coursework_sync SET state='pending',error=?,updated_at=? WHERE lesson_id=? AND student_key=?",
    )
      .bind((attendanceOnly?'attendance-policy-20261011:':'')+error.message + ":" + (()=>{try{return JSON.parse(env.FIREBASE_SERVICE_ACCOUNT).client_email||"unknown"}catch{return "unknown"}})(), now, l.id, studentKey)
      .run();
    return false;
  }
}
async function assessmentFor(env,l,settings){
  const a=await env.DB.prepare("SELECT * FROM lesson_assessment WHERE lesson_id=?").bind(l.id).first();
  return {homeworkMax:a?.homework_max??(Number(settings?.hw)||5),attendanceMax:a?.attendance_max??(Number(settings?.attend)||5),discussionMax:a?.discussion_max??(Number(settings?.disc)||5),discussionPrompt:a?.discussion_prompt||''};
}
export async function handleCoursework(request, env, auth, path, ctx) {
  if (!path.startsWith("/coursework")) return null;
  const s = await scope(auth, ctx),
    key = auth.profile.studentKey;
  const reviewQueue=await handleGradingReviewQueue(request,env,auth,path,ctx,s);if(reviewQueue)return reviewQueue;
  if(path==='/coursework/recording/start'&&request.method==='POST'){
    const b=await json(request),l=await lessonFor(env,b.lessonId,s);
    if(s.role==='student'&&l.status!=='published')reject('LESSON_NOT_AVAILABLE',403);
    return {data:await startAcademicRecording(env,l,s.role==='student'?key:null)};
  }
  if(path==='/coursework/recording/checkpoint'&&request.method==='POST'){
    if(s.role!=='student')reject('FORBIDDEN',403);const progress=await checkpointAcademicRecording(env,key,await json(request)),l=await lessonFor(env,progress.lessonId,s);
    if(usesRecordingWatch(l)){
      const current=await env.DB.prepare('SELECT * FROM course_attendance WHERE lesson_id=? AND student_key=?').bind(l.id,key).first(),automatic=!current||['automatic-recording-watch','automatic-zoom-attendance'].includes(current.approved_by);
      if(automatic&&Number(progress.percent)>Number(current?.percent??-1))await env.DB.prepare("INSERT INTO course_attendance VALUES(?,?,?,?,?,?) ON CONFLICT(lesson_id,student_key) DO UPDATE SET percent=excluded.percent,source_hash=excluded.source_hash,approved_by=excluded.approved_by,approved_at=excluded.approved_at WHERE course_attendance.approved_by IN ('automatic-recording-watch','automatic-zoom-attendance') AND excluded.percent>course_attendance.percent").bind(l.id,key,progress.percent,'recording-watch-'+l.id,'automatic-recording-watch',new Date().toISOString()).run();
      if(progress.percent>=50)await synchronize(env,ctx,l,key,'automatic-recording-watch',true);
    }
    return {data:progress};
  }
  if (path === "/coursework" && request.method === "GET") {
    await ensureAcademicRecordingSchema(env);
    const lessons = (
      await env.DB.prepare(
        "SELECT * FROM course_lessons ORDER BY subject_key,week",
      ).all()
    ).results.filter(
      (l) =>
        s.allowed.includes(l.subject_key) &&
        (s.role !== "student" || l.status === "published"),
    );
    let results = [],
      attendance = [],
      reflections = [],recordingProgress=[];
    if (s.role === "student") {
      results = (
        await env.DB.prepare(
          "SELECT lesson_id,MAX(score) score,COUNT(*) attempts,MAX(submitted_at) submittedAt FROM homework_attempts WHERE student_key=? GROUP BY lesson_id",
        )
          .bind(key)
          .all()
      ).results;
      attendance = (
        await env.DB.prepare(
          "SELECT a.*,m.duration_minutes meeting_minutes FROM course_attendance a LEFT JOIN attendance_meeting_imports m ON m.lesson_id=a.lesson_id AND m.source_hash=a.source_hash WHERE a.student_key=?",
        )
          .bind(key)
          .all()
      ).results;
      reflections = (
        await env.DB.prepare(
          "SELECT * FROM attendance_reflections WHERE student_key=?",
        )
          .bind(key)
          .all()
      ).results;
      recordingProgress=(await env.DB.prepare('SELECT lesson_id,ranges_json,duration_seconds,watched_seconds,last_position,updated_at FROM academic_recording_progress WHERE student_key=?').bind(key).all()).results;
    }
    const exams=s.role==='student'?(await env.DB.prepare(
      "SELECT e.*,x.closes_at exception_closes_at,x.active exception_active FROM exams e LEFT JOIN exam_exceptions x ON x.exam_id=e.id AND x.student_key=? WHERE e.status='published'",
    ).bind(key).all()).results:[];
    const gradeRecords=await scopedGrades(s,auth,ctx);
    const assessments = (await env.DB.prepare("SELECT * FROM lesson_assessment").all()).results;
    const uploadTimes = s.role === "admin"
      ? new Map((await env.DB.prepare("SELECT lesson_id,uploaded_at FROM coursework_upload_times").all()).results.map(row => [row.lesson_id, row.uploaded_at]))
      : null;
    const discussions = s.role === "student" ? (await env.DB.prepare("SELECT * FROM academic_discussions WHERE student_key=?").bind(key).all()).results : [];
    const discussionHistory=s.role==='student'?(await env.DB.prepare('SELECT * FROM academic_discussion_attempts WHERE student_key=?').bind(key).all()).results:[];
    return {
      data: {
        subjects: Object.entries(s.subjects)
          .filter(
            ([k]) => s.allowed.includes(k) && (s.role!=='student'||lessons.some(l=>l.subject_key===k&&l.status==='published')),
          )
          // Lecturers must retain access to every course explicitly assigned to
          // them so they can review discussions and attendance after a term
          // closes.  The current-term filter is only an admin catalogue filter;
          // scope.allowed already limits lecturers to their own courses.
          .filter(([k,v])=>s.role!=='admin'||isCurrent(v,s.semesters,k)||isUpcoming(v,s.semesters,k))
          .map(([subjectKey, v]) => ({ key:subjectKey, ...v, ...(s.role==='student'?courseworkPeriod(v,s.semesters,subjectKey,lessons,s.students[key],exams):{}) })),
        lessons: lessons.map((original) => {
          const l=s.role==='student'?studentLessonDeadline(original,s.students[key]):original;
          const qs = JSON.parse(l.questions_json);
          return {
            ...l,
            ...(uploadTimes ? { uploadedAt: uploadTimes.get(l.id) || null } : {}),
            homeworkMax:assessments.find(a=>a.lesson_id===l.id)?.homework_max??(Number(s.settings.hw)||5),
            attendanceMax:assessments.find(a=>a.lesson_id===l.id)?.attendance_max??(Number(s.settings.attend)||5),
            discussionMax:assessments.find(a=>a.lesson_id===l.id)?.discussion_max??(Number(s.settings.disc)||5),
            discussionPrompt:assessments.find(a=>a.lesson_id===l.id)?.discussion_prompt||'',
            discussion:discussionWithHistory(discussions.find(d=>d.lesson_id===l.id),discussionHistory,true),
            recordedGrades:studentComponentsFromGrades(l,key,gradeRecords,{homeworkMax:assessments.find(a=>a.lesson_id===l.id)?.homework_max??(Number(s.settings.hw)||5),discussionMax:assessments.find(a=>a.lesson_id===l.id)?.discussion_max??(Number(s.settings.disc)||5)}),
            questions_json: undefined,
            questions: s.role === "student" ? undefined : qs,
            questionCount: qs.length,
            result: results.find((r) => r.lesson_id === l.id) || null,
            attendance: attendance.find((r) => r.lesson_id === l.id) || attendanceFromGrades(l,key,gradeRecords,assessments.find(a=>a.lesson_id===l.id)?.attendance_max??(Number(s.settings.attend)||5)),
            reflection: studentReviewedRecord(reflections.find((r) => r.lesson_id === l.id)),
            recordingProgress:(()=>{const p=recordingProgress.find(r=>r.lesson_id===l.id);return p?{...globalThis.SulukeraWatch.summary(JSON.parse(p.ranges_json),p.duration_seconds),duration:p.duration_seconds,lastPosition:p.last_position,updatedAt:p.updated_at}:{seconds:0,percent:0,lastPosition:0,ranges:[]};})(),
            recordedAttendanceQuestionsRequired:!usesRecordingWatch(l),
          };
        }),
        maxHomework: Number(s.settings.hw) || 5,
        maxAttendance: Number(s.settings.attend) || 5,
        maxDiscussion: Number(s.settings.disc) || 5,
        assessmentTemplates: s.role === 'admin' ? (await env.DB.prepare('SELECT * FROM assessment_templates').all()).results : [],
        templates: s.role === "admin" ? (await env.DB.prepare("SELECT * FROM homework_templates").all()).results.map(t => ({courseKey:t.course_key,week:t.week,questions:JSON.parse(t.questions_json)})) : [],
      },
    };
  }
  if (path === "/coursework/lesson" && request.method === "POST") {
    if (s.role !== "admin") reject("FORBIDDEN", 403);
    const b = await json(request);
    allowed(s, b.subjectKey);
    if (!Number.isInteger(b.week) || b.week < 1 || b.week > 4)
      reject("INVALID_WEEK");
    const qs = (b.questions || []).map((q) => ({
      prompt: String(q.prompt || "").trim(),
      choices: (q.choices || []).map((v) => String(v).trim()),
      correct: q.correct,
    }));
    if (
      !qs.length ||
      qs.length > 100 ||
      qs.some(
        (q) =>
          !q.prompt ||
          q.choices.length !== 4 ||
          q.choices.some((v) => !v) ||
          !Number.isInteger(q.correct) ||
          q.correct < 0 ||
          q.correct > 3,
      )
    )
      reject("INVALID_QUESTIONS");
    const opens = new Date(b.opensAt),
      closes = new Date(b.closesAt);
    if (
      !Number.isFinite(opens.getTime()) ||
      !Number.isFinite(closes.getTime()) ||
      closes <= opens
    )
      reject("INVALID_WINDOW");
    const id = safeKey(`${b.subjectKey}_lesson_${b.week}`),
      existing = await env.DB.prepare(
        "SELECT id FROM homework_attempts WHERE lesson_id=? LIMIT 1",
      )
        .bind(id)
        .first();
    const old = await env.DB.prepare(
      "SELECT questions_json FROM course_lessons WHERE id=?",
    )
      .bind(id)
      .first();
    if (existing && old?.questions_json !== JSON.stringify(qs))
      reject("QUESTIONS_LOCKED_AFTER_SUBMISSION", 409);
    const previousAssessment=await env.DB.prepare("SELECT * FROM lesson_assessment WHERE lesson_id=?").bind(id).first();
    const discussionPrompt=b.discussionPrompt===undefined?undefined:String(b.discussionPrompt).trim();
    if(discussionPrompt!==undefined){
      if(discussionPrompt.length>10000)reject("INVALID_DISCUSSION_PROMPT");
      const submission=await env.DB.prepare("SELECT lesson_id FROM academic_discussions WHERE lesson_id=? LIMIT 1").bind(id).first();
      if(submission&&discussionPrompt!==(previousAssessment?.discussion_prompt||''))reject("DISCUSSION_LOCKED_AFTER_SUBMISSION",409);
    }
    const duration = Number(b.durationMinutes);
    if (!Number.isFinite(duration) || duration <= 0) reject("INVALID_DURATION");
    for (const url of [b.zoomUrl, b.recordingUrl, b.pdfUrl])
      if (url && !/^https:\/\//i.test(url)) reject("INVALID_RESOURCE_URL");
    await env.DB.prepare(
      "INSERT INTO course_lessons VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(subject_key,week) DO UPDATE SET title=excluded.title,opens_at=excluded.opens_at,closes_at=excluded.closes_at,questions_json=excluded.questions_json,status=excluded.status,zoom_url=excluded.zoom_url,recording_url=excluded.recording_url,pdf_url=excluded.pdf_url,duration_minutes=excluded.duration_minutes,updated_at=excluded.updated_at",
    )
      .bind(
        id,
        b.subjectKey,
        b.week,
        String(b.title || `المحاضرة ${b.week}`),
        opens.toISOString(),
        closes.toISOString(),
        JSON.stringify(qs),
        b.status === "published" ? "published" : "draft",
        b.zoomUrl || "",
        b.recordingUrl || "",
        b.pdfUrl || "",
        duration,
        new Date().toISOString(),
      )
      .run();
    const courseKey = s.subjects[b.subjectKey].courseKey;
    if (courseKey) await env.DB.prepare("INSERT INTO homework_templates VALUES (?,?,?,?) ON CONFLICT(course_key,week) DO UPDATE SET questions_json=excluded.questions_json,updated_at=excluded.updated_at").bind(courseKey,b.week,JSON.stringify(qs),new Date().toISOString()).run();
    if(courseKey){
      const template=await env.DB.prepare("SELECT * FROM assessment_templates WHERE course_key=? AND week=?").bind(courseKey,b.week).first();
      if(template)await env.DB.prepare("INSERT INTO lesson_assessment VALUES (?,?,?,?,?) ON CONFLICT(lesson_id) DO NOTHING").bind(id,template.homework_max,template.attendance_max,template.discussion_max,template.discussion_prompt).run();
    }
    await env.DB.prepare("INSERT INTO lesson_assessment VALUES (?,?,?,?,?) ON CONFLICT(lesson_id) DO NOTHING").bind(id,Number(s.settings.hw)||5,3,Number(s.settings.disc)||5,'').run();
    if(discussionPrompt!==undefined){
      await env.DB.prepare("UPDATE lesson_assessment SET discussion_prompt=? WHERE lesson_id=?").bind(discussionPrompt,id).run();
      if(courseKey){
        const assessment=await env.DB.prepare("SELECT * FROM lesson_assessment WHERE lesson_id=?").bind(id).first();
        await env.DB.prepare("INSERT INTO assessment_templates VALUES (?,?,?,?,?,?) ON CONFLICT(course_key,week) DO UPDATE SET discussion_prompt=excluded.discussion_prompt").bind(courseKey,b.week,assessment.homework_max,assessment.attendance_max,assessment.discussion_max,discussionPrompt).run();
      }
    }
    return { data: { saved: true, id } };
  }
  if(path === "/coursework/answers" && request.method === "POST"){
    if(s.role!=="student")reject("FORBIDDEN",403);
    const b=await json(request),l=await lessonFor(env,b.lessonId,s);
    if(l.status!=="published")reject("LESSON_NOT_PUBLISHED",403);
    const attempt=await env.DB.prepare("SELECT answers_json,score,submitted_at FROM homework_attempts WHERE lesson_id=? AND student_key=? ORDER BY score DESC,submitted_at DESC LIMIT 1").bind(l.id,key).first();
    if(!attempt)reject("HOMEWORK_NOT_SUBMITTED",404);
    const answers=JSON.parse(attempt.answers_json);
    return {data:{score:attempt.score,max:(await assessmentFor(env,l,s.settings)).homeworkMax,submittedAt:attempt.submitted_at,questions:JSON.parse(l.questions_json).map((q,i)=>({prompt:q.prompt,choices:q.choices,selected:answers[i],isCorrect:answers[i]===q.correct}))}};
  }
  if (path === "/coursework/questions" && request.method === "POST") {
    if (s.role !== "student") reject("FORBIDDEN", 403);
    const b = await json(request),
      l = await lessonFor(env, b.lessonId, s);
    if (
      l.status !== "published" ||
      Date.now() < Date.parse(l.opens_at) ||
      Date.now() > Date.parse(l.closes_at)
    )
      reject("HOMEWORK_NOT_OPEN", 403);
    return {
      data: {
        questions: JSON.parse(l.questions_json).map(({ correct, ...q }) => q),
        closesAt: l.closes_at,
      },
    };
  }
  if (path === "/coursework/submit" && request.method === "POST") {
    if (s.role !== "student") reject("FORBIDDEN", 403);
    const b = await json(request),
      l = await lessonFor(env, b.lessonId, s),
      qs = JSON.parse(l.questions_json);
    if (
      l.status !== "published" ||
      Date.now() < Date.parse(l.opens_at) ||
      Date.now() > Date.parse(l.closes_at)
    )
      reject("HOMEWORK_NOT_OPEN", 403);
    if (
      !Array.isArray(b.answers) ||
      b.answers.length !== qs.length ||
      b.answers.some((v) => !Number.isInteger(v) || v < 0 || v > 3) ||
      !String(b.requestId || "").trim()
    )
      reject("INCOMPLETE_ANSWERS");
    const score = gradeHomework(qs, b.answers, (await assessmentFor(env,l,s.settings)).homeworkMax);
    await env.DB.prepare(
      "INSERT OR IGNORE INTO homework_attempts VALUES (?,?,?,?,?,?,?)",
    )
      .bind(
        crypto.randomUUID(),
        l.id,
        key,
        b.requestId,
        JSON.stringify(b.answers),
        score,
        new Date().toISOString(),
      )
      .run();
    const savedAttempt = await env.DB.prepare(
      "SELECT score FROM homework_attempts WHERE lesson_id=? AND student_key=? AND request_id=?",
    ).bind(l.id, key, b.requestId).first();
    const best = await env.DB.prepare(
      "SELECT MAX(score) score FROM homework_attempts WHERE lesson_id=? AND student_key=?",
    )
      .bind(l.id, key)
      .first();
    return {
      data: {
        score: savedAttempt.score,
        bestScore: best.score,
        synced: await synchronize(env, ctx, l, key, auth.uid),
      },
    };
  }
  if (path === "/coursework/reflection" && request.method === "POST") {
    if (s.role !== "student") reject("FORBIDDEN", 403);
    const b = await json(request),
      l = await lessonFor(env, b.lessonId, s),
      recordedAttendance = await env.DB.prepare(
        "SELECT percent FROM course_attendance WHERE lesson_id=? AND student_key=?",
      )
        .bind(l.id, key)
        .first();
    if(usesRecordingWatch(l))reject('RECORDED_ATTENDANCE_QUESTIONS_REMOVED',403);
    const a=recordedAttendance||attendanceFromGrades(l,key,await scopedGrades(s,auth,ctx),(await assessmentFor(env,l,s.settings)).attendanceMax);
    const max=(await assessmentFor(env,l,s.settings)).attendanceMax;
    // Pending attendance must not block recording work; submission alone awards no credit.
    if (a && (a.source==='firebase_grade'?a.score>=max:a.percent >= (revisedAttendancePolicy(l,max)?50:80))) reject("REFLECTION_NOT_REQUIRED", 403);
    if (
      l.status !== "published" ||
      Date.now() < Date.parse(l.opens_at) ||
      Date.now() > Date.parse(l.closes_at)
    )
      reject("HOMEWORK_NOT_OPEN", 403);
    if (
      !Array.isArray(b.answers) ||
      b.answers.length !== 3 ||
      b.answers.some(
        (v) => typeof v !== "string" || !v.trim() || v.length > 12000,
      )
    )
      reject("INCOMPLETE_ANSWERS");
    const old = await env.DB.prepare(
      "SELECT reviewed_at FROM attendance_reflections WHERE lesson_id=? AND student_key=?",
    )
      .bind(l.id, key)
      .first();
    if (old?.reviewed_at) reject("REFLECTION_ALREADY_REVIEWED", 409);
    await env.DB.prepare(
      "INSERT INTO attendance_reflections (lesson_id,student_key,answers_json,submitted_at) VALUES (?,?,?,?) ON CONFLICT(lesson_id,student_key) DO UPDATE SET answers_json=excluded.answers_json,submitted_at=excluded.submitted_at",
    )
      .bind(
        l.id,
        key,
        JSON.stringify(b.answers.map((v) => v.trim())),
        new Date().toISOString(),
      )
      .run();
    return { data: { saved: true } };
  }
  if (path === "/coursework/review" && request.method === "POST") {
    if (s.role !== "admin") reject("FORBIDDEN", 403);
    const b = await json(request),
      l = await lessonFor(env, b.lessonId, s),
      score = Number(b.score);
    if (
      b.score === "" ||
      b.score == null ||
      !Number.isFinite(score) ||
      ((await assessmentFor(env,l,s.settings)).attendanceMax===3&&!Number.isInteger(score)) ||
      score < 0 ||
      score > (await assessmentFor(env,l,s.settings)).attendanceMax
    )
      reject("INVALID_SCORE");
    const result = await env.DB.prepare(
      "UPDATE attendance_reflections SET score=?,feedback=?,reviewed_by=?,reviewed_at=? WHERE lesson_id=? AND student_key=? AND (? IS NULL OR (submitted_at=? AND reviewed_at IS NULL))",
    )
      .bind(
        score,
        String(b.feedback || ""),
        auth.uid,
        new Date().toISOString(),
        l.id,
        b.studentKey,
        b.queueReview?String(b.sourceSubmittedAt||''):null,
        b.queueReview?String(b.sourceSubmittedAt||''):null,
      )
      .run();
    if (!result.meta.changes) reject("REFLECTION_NOT_FOUND", 404);
    return {
      data: {
        saved: true,
        synced: await synchronize(env, ctx, l, b.studentKey, auth.uid),
      },
    };
  }
  if (path === "/coursework/report" && request.method === "POST") {
    if (s.role === "student") reject("FORBIDDEN", 403);
    const b = await json(request),
      l = await lessonFor(env, b.lessonId, s),
      enrollments = await ctx.firebaseRead("enrollments", auth.token),
      packages = await ctx.firebaseRead("packages", auth.token),
      statusSources = s.role==='lecturer'?await Promise.all(['users','studentAdminSheets','professionalEnrollments'].map(p=>ctx.firebaseRead(p,auth.token))):[],
      rosterData = {students:s.students,users:statusSources[0]||{},studentAdminSheets:statusSources[1]||{},professionalEnrollments:statusSources[2]||{}},
      keys = [
        ...new Set(
          Object.values(enrollments || {})
            .filter(
              (e) =>
                e.subjectKey === l.subject_key &&
                s.students[e.studentKey] &&
                SulukeraAcademicPolicy.subjectAllowed(s.students[e.studentKey],s.subjects[l.subject_key],packages||{}) &&
                (s.role==='lecturer'?SulukeraStudentAccount.isActiveInRoot(e.studentKey,rosterData):SulukeraStudentAccount.isActive(s.students[e.studentKey])),
            )
            .map((e) => e.studentKey),
        ),
      ];
    const attempts = (
        await env.DB.prepare(
          "SELECT student_key,MAX(score) score,COUNT(*) attempts FROM homework_attempts WHERE lesson_id=? GROUP BY student_key",
        )
          .bind(l.id)
          .all()
      ).results,
      attendance = (
        await env.DB.prepare(
          "SELECT * FROM course_attendance WHERE lesson_id=?",
        )
          .bind(l.id)
          .all()
      ).results,
      reflections = (
        await env.DB.prepare(
          "SELECT * FROM attendance_reflections WHERE lesson_id=?",
        )
          .bind(l.id)
          .all()
      ).results;
    const gradeRecords=await scopedGrades(s,auth,ctx),assessment=await assessmentFor(env,l,s.settings);
    const homeworkAttempts=(await env.DB.prepare("SELECT id,student_key,answers_json,score,submitted_at FROM homework_attempts WHERE lesson_id=? ORDER BY submitted_at DESC,id DESC").bind(l.id).all()).results;
    const discussionHistory=(await env.DB.prepare('SELECT * FROM academic_discussion_attempts WHERE lesson_id=?').bind(l.id).all()).results;
    return {
      data: {
        students: keys.map((key) => ({
          key,
          ...s.students[key],
          recordedGrades:componentsFromGrades(l,key,gradeRecords,assessment),
          homeworkAttempts:homeworkAttempts.filter(attempt=>attempt.student_key===key),
          result: attempts.find((v) => v.student_key === key) || null,
          attendance: attendance.find((v) => v.student_key === key) || attendanceFromGrades(l,key,gradeRecords,assessment.attendanceMax),
          reflection: reflections.find((v) => v.student_key === key) || null,
        })),
        discussions: (await env.DB.prepare("SELECT * FROM academic_discussions WHERE lesson_id=?").bind(l.id).all()).results.filter(d=>keys.includes(d.student_key)).map(d=>discussionWithHistory(d,discussionHistory)),
        lesson: {...l,...await assessmentFor(env,l,s.settings)},
      },
    };
  }
  if(path === "/coursework/discussion" && request.method === "POST"){
    if(s.role!=="student")reject("FORBIDDEN",403);
    const b=await json(request),l=await lessonFor(env,b.lessonId,s),a=await assessmentFor(env,l,s.settings);
    if(!a.discussionPrompt||l.status!=="published"||Date.now()<Date.parse(l.opens_at)||Date.now()>Date.parse(l.closes_at))reject("DISCUSSION_NOT_OPEN",403);
    if(typeof b.answer!=="string"||!b.answer.trim()||b.answer.length>12000)reject("INVALID_DISCUSSION_ANSWER");
    const old=await env.DB.prepare("SELECT * FROM academic_discussions WHERE lesson_id=? AND student_key=?").bind(l.id,key).first();
    if(old?.reviewed_at){
      const grades=await scopedGrades(s,auth,ctx),prior=componentsFromGrades(l,key,grades,a).disc;
      const result=await submitDiscussionImprovement(env.DB,old,b.answer.trim(),a.discussionMax,prior);
      if(result.error)reject(result.error,409);
      return {data:result};
    }
    const saved=await env.DB.prepare("INSERT INTO academic_discussions (lesson_id,student_key,answer,submitted_at) VALUES (?,?,?,?) ON CONFLICT(lesson_id,student_key) DO UPDATE SET answer=excluded.answer,submitted_at=excluded.submitted_at WHERE academic_discussions.reviewed_at IS NULL").bind(l.id,key,b.answer.trim(),new Date().toISOString()).run();
    if(!saved.meta.changes)reject('DISCUSSION_CHANGED_RELOAD',409);
    return {data:{saved:true}};
  }
  if(path === "/coursework/discussion-review" && request.method === "POST"){
    if(s.role!=="admin")reject("FORBIDDEN",403);
    const b=await json(request),l=await lessonFor(env,b.lessonId,s),a=await assessmentFor(env,l,s.settings),score=Number(b.score);
    if(b.score==null||b.score===""||!Number.isFinite(score)||score<0||score>a.discussionMax)reject("INVALID_SCORE");
    if(b.attemptId){
      const saved=await reviewDiscussionImprovement(env.DB,{id:String(b.attemptId),lessonId:l.id,studentKey:b.studentKey,score,feedback:String(b.feedback||''),reviewer:auth.uid});
      if(!saved)reject('DISCUSSION_ATTEMPT_ALREADY_REVIEWED',409);
    }else{
      const pending=await env.DB.prepare('SELECT id FROM academic_discussion_attempts WHERE lesson_id=? AND student_key=? AND reviewed_at IS NULL').bind(l.id,b.studentKey).first();
      if(pending)reject('DISCUSSION_ATTEMPT_REQUIRED',409);
      const result=await env.DB.prepare("UPDATE academic_discussions SET score=CASE WHEN reviewed_at IS NULL THEN ? ELSE MAX(COALESCE(score,0),?) END,feedback=?,reviewed_by=?,reviewed_at=? WHERE lesson_id=? AND student_key=? AND (? IS NULL OR (submitted_at=? AND reviewed_at IS NULL))").bind(score,score,String(b.feedback||""),auth.uid,new Date().toISOString(),l.id,b.studentKey,b.queueReview?String(b.sourceSubmittedAt||''):null,b.queueReview?String(b.sourceSubmittedAt||''):null).run();
      if(!result.meta.changes)reject("DISCUSSION_NOT_FOUND",404);
    }
    return {data:{saved:true,synced:await synchronize(env,ctx,l,b.studentKey,auth.uid)}};
  }
  if (path === "/coursework/attendance" && request.method === "POST") {
    if (s.role !== "admin") reject("FORBIDDEN", 403);
    const b = await json(request),
      l = await lessonFor(env, b.lessonId, s),
      enrollments = await ctx.firebaseRead("enrollments", auth.token),
      packages = await ctx.firebaseRead("packages", auth.token),
      eligible = new Set(
        Object.values(enrollments || {})
          .filter((e) => e.subjectKey === l.subject_key && s.students[e.studentKey] && SulukeraAcademicPolicy.subjectAllowed(s.students[e.studentKey],s.subjects[l.subject_key],packages||{}))
          .map((e) => e.studentKey),
      );
    if (!Array.isArray(b.rows) || !b.sourceHash) reject("INVALID_IMPORT");
    if(b.meeting){
      const start=Date.parse(b.meeting.start),end=Date.parse(b.meeting.end);
      if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||end-start>86400000||b.meeting.source!=="zoom_meeting_summary")reject("INVALID_MEETING_PERIOD");
      b.meeting.durationMinutes=(end-start)/60000;
    }
    if(b.completeRoster===true){
      const present=new Set(b.rows.map(row=>row.studentKey));
      const missing=[...eligible].filter(studentKey=>!present.has(studentKey));
      b.rows.push(...missing.map(studentKey=>({studentKey,percent:0,kind:'confirmed_absence'})));
      b.confirmedAbsentKeys=[...new Set([...(b.confirmedAbsentKeys||[]),...missing])];
    }
    const seen = new Set();
    const confirmedAbsences=new Set(b.confirmedAbsentKeys||[]);
    for (const row of b.rows) {
      if(row.kind==='confirmed_absence'&&(!confirmedAbsences.has(row.studentKey)||row.percent!==0))reject("ABSENCE_CONFIRMATION_REQUIRED");
      if (
        !eligible.has(row.studentKey) ||
        seen.has(row.studentKey) ||
        !Number.isFinite(row.percent) ||
        row.percent < 0 ||
        row.percent > 100
      )
        reject("INVALID_ATTENDANCE_ROW");
      seen.add(row.studentKey);
    }
    if(b.meeting){
      await env.DB.prepare("INSERT INTO attendance_meeting_imports VALUES (?,?,?,?,?,?,?) ON CONFLICT(lesson_id,source_hash) DO UPDATE SET starts_at=excluded.starts_at,ends_at=excluded.ends_at,duration_minutes=excluded.duration_minutes,approved_by=excluded.approved_by,approved_at=excluded.approved_at").bind(l.id,b.sourceHash,b.meeting.start,b.meeting.end,b.meeting.durationMinutes,auth.uid,new Date().toISOString()).run();
      await env.DB.prepare("UPDATE course_lessons SET duration_minutes=? WHERE id=?").bind(b.meeting.durationMinutes,l.id).run();
    }
    let productivity=null;
    if(b.meeting){
      const lecturer=s.subjects[l.subject_key]?.lecturerUserId;
      if(lecturer){
        const item=globalThis.SulukeraProductivity.meetingRecord(lecturer,b.meeting,{subjectKey:l.subject_key,lessonId:l.id,sourceHash:b.sourceHash,approvedBy:auth.uid,approvedAt:new Date().toISOString()});
        try{await serviceFetch(env,ctx,item.path,{method:'PUT',body:JSON.stringify(item.record)});}
        catch{
          // This endpoint is admin-only. An authenticated admin can write the
          // same narrowly scoped ledger entry when the service credential fails.
          const response=await fetch(`${dbUrl}/${item.path}.json?auth=${encodeURIComponent(auth.token)}`,{
            method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(item.record),
          }).catch(()=>null);
          if(!response?.ok)reject('PRODUCTIVITY_SYNC_UNAVAILABLE',503);
        }
        productivity={recorded:true,...item};
      }else productivity={recorded:false,reason:'LECTURER_NOT_ASSIGNED'};
    }
    let pending = 0;
    for (const row of b.rows) {
      await env.DB.prepare(
        "INSERT INTO course_attendance VALUES (?,?,?,?,?,?) ON CONFLICT(lesson_id,student_key) DO UPDATE SET percent=excluded.percent,source_hash=excluded.source_hash,approved_by=excluded.approved_by,approved_at=excluded.approved_at",
      )
        .bind(
          l.id,
          row.studentKey,
          row.percent,
          b.sourceHash,
          auth.uid,
          new Date().toISOString(),
        )
        .run();
      if (!(await synchronize(env, ctx, l, row.studentKey, auth.uid)))
        pending++;
    }
    return { data: { saved: true, count: b.rows.length, pending,productivity } };
  }
  if (path === "/coursework/sync" && request.method === "POST") {
    const rows = (
      await env.DB.prepare(
        "SELECT * FROM coursework_sync WHERE state='pending'",
      ).all()
    ).results;
    let synced = 0;
    for (const row of rows) {
      if(s.role === "student" && row.student_key !== key) continue;
      const l = await env.DB.prepare("SELECT * FROM course_lessons WHERE id=?")
        .bind(row.lesson_id)
        .first();
      if (
        l &&
        s.allowed.includes(l.subject_key) &&
        (await synchronize(env, ctx, l, row.student_key, auth.uid,String(row.error||'').startsWith('attendance-policy-20261011')))
      )
        synced++;
    }
    return { data: { synced } };
  }
  reject("NOT_FOUND", 404);
}

export async function retryPendingCoursework(env,ctx){
 const rows=(await env.DB.prepare("SELECT c.* FROM coursework_sync c JOIN course_lessons l ON l.id=c.lesson_id WHERE c.state='pending' ORDER BY c.updated_at,c.lesson_id,c.student_key LIMIT 5").all()).results;
 let synced=0;
 for(const row of rows){
  const lesson=await env.DB.prepare("SELECT * FROM course_lessons WHERE id=?").bind(row.lesson_id).first();
  if(lesson&&await synchronize(env,ctx,lesson,row.student_key,'automatic-coursework-sync',String(row.error||'').startsWith('attendance-policy-20261011')))synced++;
 }
 return {attempted:rows.length,synced};
}
