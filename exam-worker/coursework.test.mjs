import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import {
  handleCoursework,
  gradeHomework,
  attendanceGrade,
  attendanceFromGrades,
  courseworkPeriod,
  saudiWeekEnd,
  retryPendingCoursework,
} from "./src/coursework.js";
import vm from "node:vm";

test('course stays current through Saturday of its last extension and then becomes previous',()=>{
  const subject={batch:'Q2-26',semesterKey:'term'},semesters={term:{startDate:'2026-10-01',endDate:'2026-11-05',status:'active',batches:['Q2-26'],subjects:['course']}};
  const lessons=[{subject_key:'course',status:'published',opens_at:'2026-11-04T15:00:00.000Z',closes_at:'2026-11-12T20:59:59.000Z'}];
  assert.equal(saudiWeekEnd('2026-11-12T20:59:59.000Z'),Date.parse('2026-11-14T20:59:59.999Z'));
  assert.equal(courseworkPeriod(subject,semesters,'course',lessons,{},[],Date.parse('2026-11-14T20:59:59.000Z')).courseworkPeriod,'current');
  assert.equal(courseworkPeriod(subject,semesters,'course',lessons,{},[],Date.parse('2026-11-14T21:00:00.000Z')).courseworkPeriod,'previous');
});
test('a student exam exception keeps the course current through its exam week',()=>{
  const subject={batch:'Q2-26',endDate:'2026-11-05'},exam={subject_key:'course',batch:'Q2-26',status:'published',closes_at:'2026-11-05T20:59:59Z',exception_active:1,exception_closes_at:'2026-11-18T18:00:00Z'};
  assert.equal(courseworkPeriod(subject,{},'course',[],{},[exam],Date.parse('2026-11-21T20:59:59Z')).courseworkPeriod,'current');
  assert.equal(courseworkPeriod(subject,{},'course',[],{},[exam],Date.parse('2026-11-21T21:00:00Z')).courseworkPeriod,'previous');
});
const fixtures = () => {
  const sql = new DatabaseSync(":memory:");
  sql.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  sql.exec(readFileSync(new URL("./coursework.sql", import.meta.url), "utf8"));
  sql.exec(readFileSync(new URL("./coursework-upload-times.sql", import.meta.url), "utf8"));
  sql.exec(readFileSync(new URL("./coursework_sync_triggers.sql", import.meta.url), "utf8"));
  const DB = {
    batch:async statements=>{sql.exec('BEGIN');try{const result=[];for(const statement of statements)result.push(await statement.run());sql.exec('COMMIT');return result;}catch(error){sql.exec('ROLLBACK');throw error;}},
    prepare(query) {
      const stmt = sql.prepare(query);
      return {
        all: async () => ({ results: stmt.all() }),
        bind(...args) {
          return {
            first: async () => stmt.get(...args) || null,
            all: async () => ({ results: stmt.all(...args) }),
            run: async () => ({ meta: { changes: stmt.run(...args).changes } }),
          };
        },
      };
    },
  };
  const records = {
    subjects: {
      course: {
        name: "مقرر",
        batch: "Q2-26",
        lecturerUserId: "teacher",
        startDate: "2026-10-04",
        endDate: "2026-11-05",
      },
    },
    settings: { hw: 5, attend: 5 },
    semesters: {},
    students: {
      student: {
        id: "SUL-1",
        batch: "Q2-26",
        planType: "QBA",
        accountStatus: "active",
      },
    },
    enrollments: { one: { studentKey: "student", subjectKey: "course" } },
  };
  const ctx = {
    firebaseRead: async (path) => records[path] || {},
    firebaseStudentGrades: async () => records.grades||{},
    studentContext: async () => ({
      studentKey: "student",
      student: records.students.student,
      subjectKeys: new Set(["course"]),
    }),
    firebaseAdminToken: async () => {
      throw Error("TEST_SYNC_OFFLINE");
    },
  };
  const auth = {
    admin: { uid: "admin", token: "token", profile: { role: "admin" } },
    student: {
      uid: "student-auth",
      token: "token",
      profile: { role: "student", studentKey: "student" },
    },
    teacher: {
      uid: "teacher",
      token: "token",
      profile: { role: "lecturer", username: "teacher" },
    },
    outsider: {
      uid: "other",
      token: "token",
      profile: { role: "lecturer", username: "other" },
    },
  };
  const call = (who, path, payload) =>
    handleCoursework(
      new Request("https://test/coursework" + path, {
        method: payload ? "POST" : "GET",
        ...(payload
          ? {
              body: JSON.stringify(payload),
              headers: { "Content-Type": "application/json" },
            }
          : {}),
      }),
      { DB },
      auth[who],
      "/coursework" + path,
      ctx,
    );
  const config = {
    subjectKey: "course",
    week: 1,
    title: "محاضرة",
    // Historical attendance-question fixtures stay on the pre-November policy even when extended.
    opensAt: "2026-11-14T18:00:00.000Z",
    closesAt: new Date(Date.now() + 3600000).toISOString(),
    questions: [{ prompt: "سؤال", choices: ["أ", "ب", "ج", "د"], correct: 1 }],
    status: "published",
    durationMinutes: 120,
  };
  return { sql, DB, call, config, records, ctx };
};
test("current semester excludes unassigned courses and templates survive a new batch", async () => {
  const f = fixtures();
  f.records.subjects.course.courseKey = "shared-course";
  f.records.subjects.unassigned = {...f.records.subjects.course};
  const todaySaudi = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Riyadh" });
  f.records.semesters.current = {startDate:todaySaudi,endDate:todaySaudi,batches:["Q2-26"],subjects:["course"],status:"active"};
  const list = (await f.call("admin", "")).data;
  assert.deepEqual(list.subjects.map(s=>s.key), ["course"]);
  await f.call("admin", "/lesson", f.config);
  f.records.subjects.nextBatch = {...f.records.subjects.course,batch:"Q3-26"};
  f.records.semesters.current.batches.push("Q3-26");
  f.records.semesters.current.subjects.push("nextBatch");
  const next = (await f.call("admin", "")).data;
  assert.deepEqual(next.templates[0].questions,f.config.questions);
  assert.equal(next.lessons.some(l=>l.subject_key==="nextBatch"),false);
});
test('students retain published lectures after a course moves to previous courses',async()=>{
  const f=fixtures();
  await f.call('admin','/lesson',{...f.config,opensAt:'2026-10-01T15:00:00.000Z',closesAt:'2026-10-08T20:59:59.000Z',recordingUrl:'https://drive.google.com/file/d/recording/view'});
  const data=(await f.call('student','')).data;
  assert.equal(data.subjects.length,1);
  assert.equal(data.subjects[0].courseworkPeriod,'previous');
  assert.equal(data.lessons[0].recording_url,'https://drive.google.com/file/d/recording/view');
  assert.ok(Date.now()>Date.parse(data.lessons[0].closes_at));
});
test('lecturers retain assigned courses and student discussions after the term ends',async()=>{
  const f=fixtures();
  const id=(await f.call('admin','/lesson',{...f.config,opensAt:'2026-10-01T15:00:00.000Z',closesAt:'2026-11-05T20:59:59.000Z',discussionPrompt:'ناقش تطبيق المفهوم'})).data.id;
  f.sql.prepare('INSERT INTO academic_discussions (lesson_id,student_key,answer,submitted_at) VALUES (?,?,?,?)').run(id,'student','إجابة الطالب الكاملة','2026-11-04T12:00:00.000Z');
  const list=(await f.call('teacher','')).data;
  assert.deepEqual(list.subjects.map(subject=>subject.key),['course']);
  const report=(await f.call('teacher','/report',{lessonId:id})).data;
  assert.equal(report.discussions.length,1);
  assert.equal(report.discussions[0].answer,'إجابة الطالب الكاملة');
});
test('student UI separates previous courses while retaining lecture recording access',()=>{
  const context={Date,document:{getElementById:()=>({innerHTML:''})}};
  vm.createContext(context);vm.runInContext(readFileSync(new URL('../coursework-ui.js',import.meta.url),'utf8'),context);
  vm.runInContext(`cwData={maxHomework:5,subjects:[{key:'current',name:'حالي',batch:'Q2',courseworkPeriod:'current'},{key:'old',name:'سابق',batch:'Q1',courseworkPeriod:'previous'}],lessons:[{id:'old_lesson_1',subject_key:'old',week:1,title:'المحاضرة 1',status:'published',opens_at:'2026-01-01T00:00:00Z',closes_at:'2026-01-02T00:00:00Z',recording_url:'https://drive.google.com/file/d/video/view',attendanceMax:3,homeworkMax:5,discussionMax:5,recordedGrades:{}}]};`,context);
  const markup=context.cwStudentCoursesMarkup();
  assert.ok(markup.includes('مقررات الفصل الحالي'));
  assert.ok(markup.includes('المقررات السابقة'));
  assert.ok(markup.includes('المحاضرات والتسجيلات متاحة'));
  assert.ok(markup.includes('مشاهدة التسجيل'));
  assert.ok(markup.includes('انتهت فترة تسليم الواجب'));
});
test("admin discussion editor saves reusable prompt and protects existing submissions", async () => {
  const f=fixtures();
  f.records.subjects.course.courseKey='shared-course';
  await f.call('admin','/lesson',{...f.config,discussionPrompt:'ناقش تطبيق المفهوم'});
  const id='course_lesson_1';
  assert.equal(f.sql.prepare('SELECT discussion_prompt FROM lesson_assessment WHERE lesson_id=?').get(id).discussion_prompt,'ناقش تطبيق المفهوم');
  const list=(await f.call('admin','')).data;
  assert.equal(list.assessmentTemplates[0].discussion_prompt,'ناقش تطبيق المفهوم');
  f.records.subjects.nextBatch={...f.records.subjects.course,batch:'Q3-26'};
  await f.call('admin','/lesson',{...f.config,subjectKey:'nextBatch'});
  assert.equal(f.sql.prepare('SELECT discussion_prompt FROM lesson_assessment WHERE lesson_id=?').get('nextBatch_lesson_1').discussion_prompt,'ناقش تطبيق المفهوم');
  await f.call('student','/discussion',{lessonId:id,answer:'مشاركتي في المناقشة'});
  await assert.rejects(f.call('admin','/lesson',{...f.config,discussionPrompt:'سؤال مختلف'}),/DISCUSSION_LOCKED_AFTER_SUBMISSION/);
  await f.call('admin','/lesson',{...f.config,discussionPrompt:'ناقش تطبيق المفهوم',title:'عنوان محدث'});
  assert.equal(f.sql.prepare('SELECT answer FROM academic_discussions WHERE lesson_id=?').get(id).answer,'مشاركتي في المناقشة');
  await assert.rejects(f.call('teacher','/lesson',{...f.config,discussionPrompt:'تعديل'}),/FORBIDDEN/);
});
test("homework score and attendance boundaries", () => {
  assert.equal(gradeHomework([{ correct: 0 }, { correct: 1 }], [0, 2], 5), 2.5);
  assert.equal(attendanceGrade(79.99, 5), null);
  assert.equal(attendanceGrade(80, 5), 5);
  assert.equal(attendanceGrade(97, 5), 5);
  assert.equal(attendanceGrade(0,3),0);
  assert.equal(attendanceGrade(0.1,3),0);
  assert.equal(attendanceGrade(9.99,3),0);
  assert.equal(attendanceGrade(10,3),1);
  assert.equal(attendanceGrade(19.99,3),1);
  assert.equal(attendanceGrade(20,3),2);
  assert.equal(attendanceGrade(49.99,3),2);
  assert.equal(attendanceGrade(50,3),3);
  assert.equal(attendanceGrade(79.99,3),3);
  assert.equal(attendanceGrade(80,3),3);
  assert.equal(attendanceGrade(50,3,false),2);
  assert.equal(attendanceGrade(0.1,3,false),1);
});
test('automatic attendance queue cannot overwrite a zero manually entered after report matching',async()=>{
 const f=fixtures();await f.call('admin','/lesson',f.config);
 f.sql.prepare('INSERT INTO course_attendance VALUES(?,?,?,?,?,?)').run('course_lesson_1','student',100,'api-source','automatic-zoom-attendance','now');
 f.sql.prepare("UPDATE coursework_sync SET error='attendance-policy-20261011:automatic-zoom'").run();
 const original=globalThis.fetch;globalThis.fetch=async(url,options)=>{assert.notEqual(options?.method,'PUT');return Response.json(url.includes('/settings')?{attend:5}:{studentKey:'student',subjectKey:'course',w1_attend:0,w1_attendEntered:true});};
 try{const result=await retryPendingCoursework({DB:f.DB},{firebaseAdminToken:async()=> 'token'});assert.equal(result.synced,1);assert.equal(f.sql.prepare('SELECT error FROM coursework_sync').get().error,'MANUAL_ATTENDANCE_PROTECTED');}finally{globalThis.fetch=original;}
});
test('academic recording start rejects unrelated lecturers, inactive students, drafts and unassigned subjects before creating a ticket',async()=>{
 const f=fixtures();await f.call('admin','/lesson',{...f.config,recordingUrl:'https://drive.google.com/file/d/video/view'});
 await assert.rejects(f.call('outsider','/recording/start',{lessonId:'course_lesson_1'}),/SUBJECT_ACCESS_DENIED/);
 f.records.students.student.accountStatus='withdrawn';
 await assert.rejects(f.call('student','/recording/start',{lessonId:'course_lesson_1'}),/ACCOUNT_INACTIVE/);
 f.records.students.student.accountStatus='active';f.sql.prepare("UPDATE course_lessons SET status='draft'").run();
 await assert.rejects(f.call('student','/recording/start',{lessonId:'course_lesson_1'}),/LESSON_NOT_AVAILABLE/);
 assert.equal(f.sql.prepare("SELECT name FROM sqlite_master WHERE name='academic_recording_tickets'").get(),undefined);
});
test("coursework home isolates selected batch and exposes four lecture cards with clear actions", () => {
  const host={innerHTML:''},context={currentUser:{role:'admin'},document:{getElementById:()=>host}};
  vm.createContext(context);vm.runInContext(readFileSync(new URL('../coursework-ui.js',import.meta.url),'utf8'),context);
  vm.runInContext(`cwData={subjects:[{key:'one',name:'المقرر الأول',batch:'Q2'},{key:'two',name:'المقرر الثاني',batch:'Q3'}],lessons:[{id:'l1',subject_key:'one',week:1,title:'المحاضرة الأولى',status:'published',opens_at:'2020-01-01T00:00:00Z',closes_at:'2040-01-01T00:00:00Z',attendanceMax:3,homeworkMax:6,discussionMax:6}]};cwSelectedSubject='one';cwRenderCourseworkHome();`,context);
  assert.ok(host.innerHTML.includes('متابعة الطلاب والحضور'));
  assert.ok(host.innerHTML.includes('تعديل الإعدادات'));
  assert.ok(host.innerHTML.includes('الواجب متاح الآن'));
  assert.equal((host.innerHTML.match(/class="cw-lesson-card /g)||[]).length,4);
  assert.ok(!host.innerHTML.includes('المقرر الثاني'));
  vm.runInContext("cwSelectedSubject='';cwHomeBatch='';cwRenderCourseworkHome();",context);
  assert.ok(host.innerHTML.includes('اختَر الدفعة والمقرر'));
  assert.equal((host.innerHTML.match(/class="cw-lesson-card /g)||[]).length,0);
});
test("lecture cards separate absence, partial attendance and reviewed compensation without treating missing grades as zero", () => {
  const host={innerHTML:''},cards={innerHTML:''},context={currentUser:{role:'lecturer'},document:{getElementById:id=>id==='cwReportCards'?cards:host}};
  vm.createContext(context);vm.runInContext(readFileSync(new URL('../coursework-ui.js',import.meta.url),'utf8'),context);
  vm.runInContext(`cwData={subjects:[{key:'course',name:'مقرر',batch:'Q2'}],lessons:[{id:'one',subject_key:'course',title:'المحاضرة الأولى'}]};cwReport={lesson:{id:'one',subject_key:'course',title:'المحاضرة الأولى',attendanceMax:3,homeworkMax:6,discussionMax:6},discussions:[],students:[{key:'absent',name:'غائب',batch:'Q2',attendance:{percent:0}},{key:'partial',name:'جزئي',batch:'Q2',attendance:{percent:60}},{key:'live',name:'حاضر',batch:'Q2',attendance:{percent:90}},{key:'reviewed',name:'معتمد',batch:'Q2',attendance:{percent:0},result:{score:6,attempts:1},reflection:{score:3,answers_json:'["أ","ب","ج"]',reviewed_at:'2026-10-05T12:00:00Z'}}]};cwRenderReport();`,context);
  assert.ok(cards.innerHTML.includes('الغياب — تعويض الحضور مطلوب'));
  assert.ok(cards.innerHTML.includes('الحضور الجزئي'));
  assert.ok(cards.innerHTML.includes('درجة الحضور الأصلية: 0'));
  assert.ok(cards.innerHTML.includes('بانتظار اكتمال التقييم'));
  assert.ok(host.innerHTML.includes('يحتاج تصحيحًا فقط'));
  const totals=context.cwReportTotals({attendance:{percent:60},result:{score:6}},{attendanceMax:3,homeworkMax:6,discussionMax:6},null);
  assert.equal(totals.attendance,2);assert.equal(totals.total,null);
  assert.ok(host.innerHTML.includes('المشاركات المستلمة: <strong>0'));
  assert.ok(cards.innerHTML.includes('لم تصل مشاركة من الطالب بعد'));
  vm.runInContext(`currentUser.role='admin';cwReport.lesson.discussionPrompt='سؤال النقاش';cwReport.discussions=[{student_key:'partial',answer:'إجابة الطالب',score:null}];cwReportFilter='discussionPending';cwRenderReport();`,context);
  assert.ok(host.innerHTML.includes('سؤال النقاش'));
  assert.ok(host.innerHTML.includes('المشاركات المستلمة: <strong>1'));
  assert.ok(cards.innerHTML.includes('إجابة الطالب'));
  assert.ok(cards.innerHTML.includes('حفظ تقييم المناقشة'));
  assert.ok(cards.innerHTML.includes('class="cw-discussion-row"'));
  assert.equal(cards.innerHTML.includes('<details class="cw-discussion-row" open'),true);
  assert.equal(cards.innerHTML.includes('<h4>غائب</h4>'),false);
});
test("shared Zoom file is approved independently per batch without zeroing unmatched students", async () => {
  const f=fixtures();
  f.records.subjects.second={...f.records.subjects.course,batch:'Q3-26'};
  f.records.students.other={id:'SUL-2',batch:'Q3-26',planType:'QBA',accountStatus:'active'};
  f.records.students.missing={id:'SUL-3',batch:'Q2-26',planType:'QBA',accountStatus:'active'};
  f.records.enrollments.two={studentKey:'other',subjectKey:'second'};
  f.records.enrollments.three={studentKey:'missing',subjectKey:'course'};
  const one=(await f.call('admin','/lesson',f.config)).data.id;
  const two=(await f.call('admin','/lesson',{...f.config,subjectKey:'second'})).data.id;
  await f.call('admin','/attendance',{lessonId:one,sourceHash:'shared',rows:[{studentKey:'student',percent:90}],confirmedAbsentKeys:[]});
  assert.equal(f.sql.prepare('SELECT COUNT(*) count FROM course_attendance').get().count,1);
  await assert.rejects(f.call('admin','/attendance',{lessonId:one,sourceHash:'shared',rows:[{studentKey:'other',percent:0}]}),/INVALID_ATTENDANCE_ROW/);
  await assert.rejects(f.call('admin','/attendance',{lessonId:one,sourceHash:'shared',rows:[{studentKey:'missing',percent:0,kind:'confirmed_absence'}]}),/ABSENCE_CONFIRMATION_REQUIRED/);
  await f.call('admin','/attendance',{lessonId:two,sourceHash:'shared',rows:[{studentKey:'other',percent:80}],confirmedAbsentKeys:[]});
  assert.equal(f.sql.prepare('SELECT percent FROM course_attendance WHERE lesson_id=?').get(one).percent,90);
  assert.equal(f.sql.prepare('SELECT COUNT(*) count FROM course_attendance WHERE student_key=?').get('missing').count,0);
  const context={};vm.createContext(context);vm.runInContext(readFileSync(new URL('../coursework-ui.js',import.meta.url),'utf8'),context);
  const groups=context.cwAttendanceReviewGroups([{studentKey:'student'},{studentKey:'',name:'unresolved'},{studentKey:'',excluded:true}],[{key:'student'},{key:'missing'}]);
  assert.equal(groups.linked.length,1);assert.equal(groups.review.length,1);assert.equal(groups.excluded.length,1);assert.equal(groups.missing[0].key,'missing');
});
test("whole meeting productivity is idempotent across shared batches and retries", async () => {
  const f=fixtures(),saved=new Map(),originalFetch=globalThis.fetch;
  f.records.subjects.second={...f.records.subjects.course,batch:'Q3-26'};
  f.records.students.other={id:'SUL-2',batch:'Q3-26',planType:'QBA',accountStatus:'active'};
  f.records.enrollments.two={studentKey:'other',subjectKey:'second'};
  f.ctx.firebaseAdminToken=async()=> 'test-only';
  globalThis.fetch=async(url,options={})=>{if(options.method==='PUT')saved.set(String(url),JSON.parse(options.body));return new Response('{}',{status:200});};
  try{
    const one=(await f.call('admin','/lesson',f.config)).data.id,two=(await f.call('admin','/lesson',{...f.config,subjectKey:'second'})).data.id;
    const meeting={start:'2026-10-04T15:00:00Z',end:'2026-10-04T17:15:00Z',durationMinutes:135,source:'zoom_meeting_summary'};
    const approve=(id,key,hash)=>f.call('admin','/attendance',{lessonId:id,sourceHash:hash,meeting,rows:[{studentKey:key,percent:90}],confirmedAbsentKeys:[]});
    assert.equal((await approve(one,'student','file-one')).data.productivity.recorded,true);
    await approve(two,'other','file-two');await approve(one,'student','retry');
    const entries=[...saved].filter(([path])=>path.includes('/lecturerProductivity/'));
    assert.equal(entries.length,1);assert.equal(entries[0][1].durationMinutes,135);assert.match(entries[0][0],/2026-10\/teacher\/meetings\/meeting_/);
    assert.equal(f.sql.prepare('SELECT COUNT(*) count FROM course_attendance').get().count,2);
    globalThis.fetch=async()=>new Response('{}',{status:503});
    await assert.rejects(approve(one,'student','offline'),/SYNC_UNAVAILABLE/);
  }finally{globalThis.fetch=originalFetch;}
});
test("admin attendance uses authenticated ledger fallback when service credentials fail", async () => {
  const f=fixtures(),originalFetch=globalThis.fetch,requests=[];
  const id=(await f.call('admin','/lesson',f.config)).data.id;
  globalThis.fetch=async(url,options)=>{requests.push({url:String(url),options});return new Response('{}',{status:200});};
  try{
    const result=await f.call('admin','/attendance',{lessonId:id,sourceHash:'fallback',meeting:{start:'2026-10-06T15:00:00Z',end:'2026-10-06T17:30:00Z',source:'zoom_meeting_summary'},rows:[{studentKey:'student',percent:90}]});
    assert.equal(result.data.saved,true);assert.equal(result.data.productivity.recorded,true);
    assert.equal(f.sql.prepare('SELECT percent FROM course_attendance WHERE lesson_id=?').get(id).percent,90);
    assert.equal(requests.length,1);assert.match(requests[0].url,/lecturerProductivity\/2026-10\/teacher\/meetings\/meeting_\d+\.json\?auth=token$/);
    assert.equal(requests[0].options.method,'PUT');assert.equal(JSON.parse(requests[0].options.body).durationMinutes,150);
    globalThis.fetch=async()=>new Response('{}',{status:403});
    await assert.rejects(f.call('admin','/attendance',{lessonId:id,sourceHash:'denied',meeting:{start:'2026-10-06T15:00:00Z',end:'2026-10-06T17:30:00Z',source:'zoom_meeting_summary'},rows:[{studentKey:'student',percent:50}]}),/PRODUCTIVITY_SYNC_UNAVAILABLE/);
    assert.equal(f.sql.prepare('SELECT percent FROM course_attendance WHERE lesson_id=?').get(id).percent,90);
  }finally{globalThis.fetch=originalFetch;}
});
test("fifth semester roster and attendance exclude QASP-S even with stale enrollments", async () => {
  const f=fixtures(),id=(await f.call('admin','/lesson',f.config)).data.id;
  f.records.subjects.course.semesterNo=5;
  f.records.students.qasp={id:'SUL-2',batch:'Q1-26',planType:'QASP-S',accountStatus:'active'};
  f.records.enrollments.two={studentKey:'qasp',subjectKey:'course'};
  for(const role of ['admin','teacher']){
    const report=(await f.call(role,'/report',{lessonId:id})).data;
    assert.deepEqual(report.students.map(s=>s.key),['student']);
  }
  await assert.rejects(f.call('admin','/attendance',{lessonId:id,sourceHash:'wrong-plan',rows:[{studentKey:'qasp',percent:90}]}),/INVALID_ATTENDANCE_ROW/);
  assert.ok(f.records.enrollments.two);
  assert.equal(f.sql.prepare('SELECT COUNT(*) count FROM course_attendance').get().count,0);
});

test('student attendance minutes use the matching Zoom import and never infer time from grades',async()=>{
  const f=fixtures(),id=(await f.call('admin','/lesson',f.config)).data.id;
  f.sql.prepare('INSERT INTO attendance_meeting_imports VALUES (?,?,?,?,?,?,?)').run(id,'minutes-test','2026-10-06T15:00:00Z','2026-10-06T17:00:00Z',120,'admin','2026-10-06');
  f.sql.prepare('INSERT INTO course_attendance VALUES (?,?,?,?,?,?)').run(id,'student',100/6,'minutes-test','admin','2026-10-06');
  const lesson=(await f.call('student','')).data.lessons.find(l=>l.id===id);
  assert.equal(lesson.attendance.meeting_minutes,120);
  const context={Intl};vm.createContext(context);vm.runInContext(readFileSync(new URL('../coursework-ui.js',import.meta.url),'utf8'),context);
  const html=context.cwAttendanceMinutesMarkup(lesson.attendance);
  assert.match(html,/>20<\/strong>/);assert.match(html,/>120<\/strong>/);
  assert.match(context.cwAttendanceMinutesMarkup({score:3,percent:100,source:'firebase_grade',meeting_minutes:120}),/غير متاحة/);
  assert.match(context.cwAttendanceMinutesMarkup({percent:0,provisional:true}),/بانتظار سجل Zoom/);
  assert.match(context.cwAttendanceMinutesMarkup({...lesson.attendance,percent:0}),/>0<\/strong>/);
});

test("every inactive account state blocks coursework without removing academic records", async () => {
  for(const status of ['suspended','frozen','withdrawn','paused']){
    const f=fixtures(),id=(await f.call('admin','/lesson',f.config)).data.id;
    f.records.students.student.accountStatus=status;
    await assert.rejects(f.call('student','/subjects'),/ACCOUNT_INACTIVE/);
    await assert.rejects(f.call('student','/attempt',{lessonId:id,answers:[1]}),/ACCOUNT_INACTIVE/);
    assert.equal(f.sql.prepare('SELECT COUNT(*) count FROM homework_attempts').get().count,0);
    const report=(await f.call('admin','/report',{lessonId:id})).data;
    assert.equal(report.students.length,0);assert.ok(f.records.enrollments.one);
  }
});
test("Zoom meeting duration is automatic; participant-only duration is not meeting duration", () => {
  const context={Date};vm.createContext(context);
  vm.runInContext(readFileSync(new URL('../coursework-ui.js',import.meta.url),'utf8'),context);
  assert.equal(context.cwZoomMeetingPeriod([]),null);
  const shorter=context.cwZoomMeetingPeriod([['Start time','End time'],['10/04/2026 06:00:00 PM','10/04/2026 08:00:00 PM']]);
  assert.equal(shorter.durationMinutes,120);
  const longer=context.cwZoomMeetingPeriod([['Start Time','Duration (Minutes)'],['10/04/2026 06:00:00 PM','180']]);
  assert.equal(longer.durationMinutes,180);
  const start=Date.parse(shorter.start),end=Date.parse(shorter.end);
  const clipped=context.cwClipIntervals([[start-600000,start+3600000],[start+3000000,end+600000]],shorter);
  assert.equal(context.cwUnionMinutes(clipped),120);
  assert.equal(context.cwZoomTimestamp('10/04/2026 06:00:00 PM'),Date.parse('2026-10-04T18:00:00+03:00'));
});
test("grade sync preserves other weeks and exam while writing 6/6/3 components", async () => {
  const f=fixtures(),id=(await f.call('admin','/lesson',f.config)).data.id;
  f.sql.prepare('INSERT OR REPLACE INTO lesson_assessment VALUES (?,?,?,?,?)').run(id,6,3,6,'نقاش');
  f.ctx.firebaseAdminToken=async()=> 'test-token';
  const original=globalThis.fetch;
  let grade={exam:20,w2_hw:5},writes=0;
  globalThis.fetch=async(url,options={})=>{
    if(String(url).endsWith('/settings.json'))return Response.json({attend:5});
    if(options.method==='PUT'){grade=JSON.parse(options.body);writes++;return Response.json(grade);}
    return new Response(JSON.stringify(grade),{headers:{etag:'"test"','Content-Type':'application/json'}});
  };
  try{
    assert.equal((await f.call('student','/submit',{lessonId:id,answers:[1],requestId:'sync'})).data.synced,true);
    await f.call('student','/discussion',{lessonId:id,answer:'إجابة'});
    await f.call('admin','/discussion-review',{lessonId:id,studentKey:'student',score:6});
    await f.call('admin','/attendance',{lessonId:id,sourceHash:'file',rows:[{studentKey:'student',percent:97}]});
    assert.equal(grade.w1_hw,6);assert.equal(grade.w1_disc,6);assert.equal(grade.w1_attend,3);
    assert.equal(grade.exam,20);assert.equal(grade.w2_hw,5);assert.equal(writes,3);
    await f.call('admin','/attendance',{lessonId:id,sourceHash:'partial',rows:[{studentKey:'student',percent:60}]});
    assert.equal(grade.w1_attend,3);
    await assert.rejects(f.call('student','/reflection',{lessonId:id,answers:['أ','ب','ج']}),/REFLECTION_NOT_REQUIRED/);
    await f.call('admin','/attendance',{lessonId:id,sourceHash:'partial-15',rows:[{studentKey:'student',percent:15}]});
    await f.call('student','/reflection',{lessonId:id,answers:['الأول','الثاني','الثالث']});
    await assert.rejects(f.call('admin','/review',{lessonId:id,studentKey:'student',score:1.5}),/INVALID_SCORE/);
    await f.call('admin','/review',{lessonId:id,studentKey:'student',score:1});
    assert.equal(grade.w1_attend,1);
    grade.w1_hw=4;grade.w1_disc=5;
    f.sql.prepare("UPDATE coursework_sync SET state='pending',error='attendance-policy-20261011' WHERE lesson_id=?").run(id);
    await f.call('admin','/sync',{});
    assert.equal(grade.w1_hw,4);assert.equal(grade.w1_disc,5);assert.equal(grade.w1_attend,1);assert.equal(grade.exam,20);
  }finally{globalThis.fetch=original;}
});
test("recorded attendance credit waits for completion of the basic homework without changing live attendance", async () => {
  const f=fixtures(),id=(await f.call('admin','/lesson',f.config)).data.id;
  f.ctx.firebaseAdminToken=async()=> 'test-token';
  const original=globalThis.fetch;let grade={exam:20};
  globalThis.fetch=async(url,options={})=>{
    if(String(url).endsWith('/settings.json'))return Response.json({attend:3});
    if(options.method==='PUT'){grade=JSON.parse(options.body);return Response.json(grade);}
    return new Response(JSON.stringify(grade),{headers:{etag:'"test"','Content-Type':'application/json'}});
  };
  try{
    await f.call('admin','/attendance',{lessonId:id,sourceHash:'recorded',rows:[{studentKey:'student',percent:0}]});
    await f.call('student','/reflection',{lessonId:id,answers:['الفكرة','المفهوم','التطبيق']});
    await f.call('admin','/review',{lessonId:id,studentKey:'student',score:3});
    assert.equal(grade.w1_attend,0);
    await f.call('student','/submit',{lessonId:id,answers:[0],requestId:'completed-with-zero'});
    assert.equal(grade.w1_hw,0);assert.equal(grade.w1_attend,3);assert.equal(grade.exam,20);
    const second=(await f.call('admin','/lesson',{...f.config,week:2})).data.id;
    await f.call('admin','/attendance',{lessonId:second,sourceHash:'live',rows:[{studentKey:'student',percent:90}]});
    assert.equal(grade.w2_attend,3);
  }finally{globalThis.fetch=original;}
});
test("six-point homework and discussion are independent; discussion review is scoped and bounded", async () => {
  const f=fixtures(),id=(await f.call('admin','/lesson',f.config)).data.id;
  f.sql.prepare('INSERT OR REPLACE INTO lesson_assessment VALUES (?,?,?,?,?)').run(id,6,3,6,'سؤال نقاش');
  const attempt=(await f.call('student','/submit',{lessonId:id,answers:[1],requestId:'six'})).data;
  assert.equal(attempt.score,6);
  await f.call('student','/discussion',{lessonId:id,answer:'مشاركة الطالب'});
  await assert.rejects(f.call('outsider','/discussion-review',{lessonId:id,studentKey:'student',score:6}),/FORBIDDEN/);
  await assert.rejects(f.call('admin','/discussion-review',{lessonId:id,studentKey:'student',score:7}),/INVALID_SCORE/);
  await f.call('admin','/discussion-review',{lessonId:id,studentKey:'student',score:6,feedback:'ممتاز'});
  const list=(await f.call('student','')).data;
  assert.equal(list.lessons[0].discussion.score,6);
  assert.equal(list.lessons[0].attendanceMax,3);
  assert.equal(list.lessons[0].result.score,6);
  await assert.rejects(f.call('student','/discussion',{lessonId:id,answer:'تعديل'}),/DISCUSSION_ALREADY_REVIEWED/);
  f.sql.prepare('UPDATE course_lessons SET closes_at=? WHERE id=?').run('2020-01-01T00:00:00Z',id);
  await assert.rejects(f.call('student','/discussion',{lessonId:id,answer:'تعديل'}),/DISCUSSION_NOT_OPEN/);
});
test('discussion improvements retain answers, keep highest score, and require scoped review',async()=>{
 const f=fixtures(),id=(await f.call('admin','/lesson',f.config)).data.id;
 f.sql.prepare('INSERT OR REPLACE INTO lesson_assessment VALUES (?,?,?,?,?)').run(id,6,3,6,'سؤال نقاش');
 await f.call('student','/discussion',{lessonId:id,answer:'الإجابة الأصلية'});
 await f.call('admin','/discussion-review',{lessonId:id,studentKey:'student',score:4,feedback:'الأولى'});
 const retry=(await f.call('student','/discussion',{lessonId:id,answer:'إجابة التحسين'})).data;
 let d=(await f.call('student','')).data.lessons[0].discussion;
 assert.equal(d.score,4);assert.equal(d.answer,'الإجابة الأصلية');assert.equal(d.history.length,2);assert.equal(d.pendingAttempt.answer,'إجابة التحسين');
 await assert.rejects(f.call('student','/discussion',{lessonId:id,answer:'تكرار'}),/DISCUSSION_IMPROVEMENT_PENDING/);
 await assert.rejects(f.call('outsider','/discussion-review',{lessonId:id,studentKey:'student',attemptId:retry.attemptId,score:5}),/FORBIDDEN/);
 await assert.rejects(f.call('admin','/discussion-review',{lessonId:id,studentKey:'other',attemptId:retry.attemptId,score:5}),/DISCUSSION_ATTEMPT_ALREADY_REVIEWED/);
 await f.call('admin','/discussion-review',{lessonId:id,studentKey:'student',attemptId:retry.attemptId,score:3,feedback:'أقل'});
 d=(await f.call('student','')).data.lessons[0].discussion;assert.equal(d.score,4);assert.equal(d.pendingAttempt,null);assert.equal(d.history[1].score,3);
 await assert.rejects(f.call('admin','/discussion-review',{lessonId:id,studentKey:'student',attemptId:retry.attemptId,score:6}),/DISCUSSION_ATTEMPT_ALREADY_REVIEWED/);
 const second=(await f.call('student','/discussion',{lessonId:id,answer:'تحسين أعلى'})).data;
 await f.call('admin','/discussion-review',{lessonId:id,studentKey:'student',attemptId:second.attemptId,score:6});
 d=(await f.call('student','')).data.lessons[0].discussion;assert.equal(d.score,6);assert.equal(d.answer,'تحسين أعلى');assert.equal(d.history.length,3);assert.equal(d.history[0].answer,'الإجابة الأصلية');
 await assert.rejects(f.call('student','/discussion',{lessonId:id,answer:'درجة كاملة'}),/DISCUSSION_ALREADY_REVIEWED/);
});

test('discussion sync retains a higher recorded grade and improvement UI preserves prior answers',async()=>{
 const f=fixtures(),id=(await f.call('admin','/lesson',f.config)).data.id;
 f.sql.prepare('INSERT OR REPLACE INTO lesson_assessment VALUES (?,?,?,?,?)').run(id,6,3,6,'سؤال');
 f.ctx.firebaseAdminToken=async()=> 'test-token';const original=globalThis.fetch;let grade={studentKey:'student',subjectKey:'course',w1_disc:5,w1_discApproved:true,w2_hw:6,exam:40};
 globalThis.fetch=async(url,options={})=>{if(String(url).endsWith('/settings.json'))return Response.json({disc:6});if(options.method==='PUT'){grade=JSON.parse(options.body);return Response.json(grade);}return new Response(JSON.stringify(grade),{headers:{etag:'test'}});};
 try{
  await f.call('student','/discussion',{lessonId:id,answer:'الأصلية'});await f.call('admin','/discussion-review',{lessonId:id,studentKey:'student',score:3});
  assert.equal(grade.w1_disc,5);assert.equal(grade.exam,40);assert.equal(grade.w2_hw,6);
  const retry=(await f.call('student','/discussion',{lessonId:id,answer:'الجديدة'})).data;
  const lesson=(await f.call('student','')).data.lessons[0],context={};vm.createContext(context);vm.runInContext(readFileSync(new URL('../coursework-ui.js',import.meta.url),'utf8'),context);
  const card=context.cwDiscussionCard(lesson,true);assert.match(card,/الأصلية/);assert.match(card,/الجديدة/);assert.match(card,/تحسين قيد المراجعة/);assert.equal(card.includes('إرسال المناقشة للتحسين'),false);
  await f.call('admin','/discussion-review',{lessonId:id,studentKey:'student',attemptId:retry.attemptId,score:4});assert.equal(grade.w1_disc,5);
  const next=(await f.call('student','/discussion',{lessonId:id,answer:'الأفضل'})).data;await f.call('admin','/discussion-review',{lessonId:id,studentKey:'student',attemptId:next.attemptId,score:6});assert.equal(grade.w1_disc,6);
 }finally{globalThis.fetch=original;}
});

test('queue reviews reject stale submissions and cannot overwrite a completed review',async()=>{
 const f=fixtures(),id=(await f.call('admin','/lesson',{...f.config,discussionPrompt:'سؤال'})).data.id;
 await f.call('student','/discussion',{lessonId:id,answer:'إجابة'});const row=f.sql.prepare('SELECT * FROM academic_discussions').get();
 await assert.rejects(f.call('admin','/discussion-review',{lessonId:id,studentKey:'student',score:2,queueReview:true,sourceSubmittedAt:'stale'}),/DISCUSSION_NOT_FOUND/);
 assert.equal(f.sql.prepare('SELECT score FROM academic_discussions').get().score,null);
 await f.call('admin','/discussion-review',{lessonId:id,studentKey:'student',score:2,queueReview:true,sourceSubmittedAt:row.submitted_at});
 await assert.rejects(f.call('admin','/discussion-review',{lessonId:id,studentKey:'student',score:1,queueReview:true,sourceSubmittedAt:row.submitted_at}),/DISCUSSION_NOT_FOUND/);
 await f.call('student','/reflection',{lessonId:id,answers:['أ','ب','ج']});const reflection=f.sql.prepare('SELECT * FROM attendance_reflections').get();
 await assert.rejects(f.call('admin','/review',{lessonId:id,studentKey:'student',score:1,queueReview:true,sourceSubmittedAt:'stale'}),/REFLECTION_NOT_FOUND/);
 assert.equal(f.sql.prepare('SELECT score FROM attendance_reflections').get().score,null);
 await f.call('admin','/review',{lessonId:id,studentKey:'student',score:1,queueReview:true,sourceSubmittedAt:reflection.submitted_at});
 await assert.rejects(f.call('admin','/review',{lessonId:id,studentKey:'student',score:2,queueReview:true,sourceSubmittedAt:reflection.submitted_at}),/REFLECTION_NOT_FOUND/);
});

test("unlimited attempts retain best score, retries are idempotent, sync failure stays pending", async () => {
  const f = fixtures();
  const l = (await f.call("admin", "/lesson", f.config)).data.id;
  for (let i = 0; i < 4; i++)
    await f.call("student", "/submit", {
      lessonId: l,
      answers: [i === 1 ? 1 : 0],
      requestId: "attempt" + i,
    });
  await f.call("student", "/submit", {
    lessonId: l,
    answers: [0],
    requestId: "attempt3",
  });
  assert.equal(
    f.sql
      .prepare("SELECT COUNT(*) n,MAX(score) score FROM homework_attempts")
      .get().n,
    4,
  );
  assert.equal(
    f.sql.prepare("SELECT MAX(score) score FROM homework_attempts").get().score,
    5,
  );
  assert.equal(
    f.sql.prepare("SELECT state FROM coursework_sync").get().state,
    "pending",
  );
  const qs = (await f.call("student", "/questions", { lessonId: l })).data
    .questions;
  assert.equal("correct" in qs[0], false);
  const view = (await f.call("student", "")).data.lessons[0];
  assert.equal(view.questions, undefined);
  assert.equal(view.result.score, 5);
});
test("closed homework is blocked and a lecturer cannot access another lecturer course", async () => {
  const f = fixtures(),
    id = (
      await f.call("admin", "/lesson", {
        ...f.config,
        opensAt: new Date(Date.now() - 7200000).toISOString(),
        closesAt: new Date(Date.now() - 3600000).toISOString(),
      })
    ).data.id;
  await assert.rejects(
    f.call("student", "/submit", {
      lessonId: id,
      answers: [1],
      requestId: "one",
    }),
    /HOMEWORK_NOT_OPEN/,
  );
  await assert.rejects(
    f.call("outsider", "/report", { lessonId: id }),
    /SUBJECT_ACCESS_DENIED/,
  );
  await assert.rejects(
    f.call("student", "/review", {
      lessonId: id,
      studentKey: "student",
      score: 5,
    }),
    /FORBIDDEN/,
  );
});
test("pending or low attendance permits reflection; lecturer reviews and attendance imports do not duplicate", async () => {
  const f = fixtures(),
    id = (await f.call("admin", "/lesson", f.config)).data.id;
  await f.call("student", "/reflection", {
      lessonId: id,
      answers: ["a", "b", "c"],
    });
  assert.equal(f.sql.prepare('SELECT score FROM attendance_reflections').get().score,null);
  const input = {
    lessonId: id,
    sourceHash: "hash",
    rows: [{ studentKey: "student", percent: 35 }],
  };
  await f.call("admin", "/attendance", input);
  await f.call("admin", "/attendance", input);
  assert.equal(
    f.sql.prepare("SELECT COUNT(*) n FROM course_attendance").get().n,
    1,
  );
  await f.call("student", "/reflection", {
    lessonId: id,
    answers: ["الفكرة", "التطبيق", "سؤال"],
  });
  await f.call('admin','/review', {
    lessonId: id,
    studentKey: "student",
    score: 3,
    feedback: "جيد",
  });
  assert.equal(
    f.sql.prepare("SELECT score FROM attendance_reflections").get().score,
    3,
  );
  await assert.rejects(
    f.call("student", "/reflection", {
      lessonId: id,
      answers: ["a", "b", "c"],
    }),
    /REFLECTION_ALREADY_REVIEWED/,
  );
  await assert.rejects(
    f.call("admin", "/lesson", { ...f.config, week: 5 }),
    /INVALID_WEEK/,
  );
});
test("Zoom CSV parser handles quotes; overlapping reconnects are counted once", () => {
  const sandbox = {};
  vm.createContext(sandbox);
  vm.runInContext(
    readFileSync(new URL("../coursework-ui.js", import.meta.url), "utf8"),
    sandbox,
  );
  const csv = sandbox.cwParseCsv('Name,Email\r\n"A, B",a@example.com\r\n');
  assert.equal(csv[1][0], "A, B");
  assert.equal(
    sandbox.cwUnionMinutes([
      [0, 60000],
      [30000, 90000],
      [120000, 180000],
    ]),
    2.5,
  );
});
test('zero, provisional zero, and pending attendance allow reflection without awarding or changing grades',async()=>{
 for(const extra of [{},{w1_attendEntered:true},{w1_attendEntered:true,w1_attendProvisional:true}]){
  const f=fixtures(),id=(await f.call('admin','/lesson',f.config)).data.id;
  f.records.grades={g:{studentKey:'student',subjectKey:'course',w1_attend:0,...extra}};
  const before=structuredClone(f.records.grades);
  await f.call('student','/reflection',{lessonId:id,answers:['one','two','three']});
  assert.equal(f.sql.prepare('SELECT score FROM attendance_reflections').get().score,null);
  assert.deepEqual(f.records.grades,before);
  await assert.rejects(f.call('outsider','/reflection',{lessonId:id,answers:['one','two','three']}),/FORBIDDEN|SUBJECT_ACCESS_DENIED/);
 }
});

test('manual Firebase attendance unlocks reflection and agrees with lecturer report',async()=>{
 const f=fixtures();const id=(await f.call('admin','/lesson',f.config)).data.id;
 f.records.grades={g:{studentKey:'student',subjectKey:'course',w1_attend:2,updatedAt:'2026-10-06'}};
 const list=(await f.call('student','')).data;assert.equal(list.lessons[0].attendance.percent,66.67);
 const report=(await f.call('teacher','/report',{lessonId:id})).data;assert.equal(report.students[0].attendance.percent,66.67);
 await f.call('student','/reflection',{lessonId:id,answers:['one','two','three']});
 assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM attendance_reflections').get().n,1);
 f.sql.prepare('INSERT INTO course_attendance VALUES (?,?,?,?,?,?)').run(id,'student',95,'zoom','admin',new Date().toISOString());
 assert.equal((await f.call('student','')).data.lessons[0].attendance.percent,95);
 await assert.rejects(f.call('student','/reflection',{lessonId:id,answers:['one','two','three']}),/REFLECTION_NOT_REQUIRED/);
});
test('zero attendance needs explicit recording and stays isolated by student subject and week',()=>{
 const lesson={id:'one',subject_key:'course',week:1};
 const grade={studentKey:'student',subjectKey:'course',w1_attend:0};
 assert.equal(attendanceFromGrades(lesson,'student',{g:grade},5),null);
 assert.equal(attendanceFromGrades(lesson,'student',{g:{...grade,w1_attendEntered:true,w1_attendProvisional:true}},5),null);
 assert.equal(attendanceFromGrades(lesson,'student',{g:{...grade,w1_attend:5,w1_attendEntered:true,w1_attendProvisional:true}},5).percent,100);
 assert.equal(attendanceFromGrades(lesson,'student',{g:{...grade,w1_attendEntered:true}},5).percent,0);
 assert.equal(attendanceFromGrades(lesson,'other',{g:{...grade,w1_attendEntered:true}},5),null);
 assert.equal(attendanceFromGrades({...lesson,week:2},'student',{g:{...grade,w1_attendEntered:true}},5),null);
 assert.equal(attendanceFromGrades(lesson,'student',{g:{...grade,subjectKey:'other',w1_attend:2}},5),null);
 assert.equal(attendanceFromGrades(lesson,'student',{g:{...grade,w1_attend:7}},5),null);
});
test('manual homework and discussion grades display without fabricating electronic submissions',async()=>{
 const f=fixtures(),id=(await f.call('admin','/lesson',f.config)).data.id;
 f.records.grades={g:{studentKey:'student',subjectKey:'course',w1_attend:2,w1_hw:4,w1_disc:3}};
 const lesson=(await f.call('student','')).data.lessons[0];
 assert.deepEqual(lesson.recordedGrades,{hw:4,disc:null});assert.equal(lesson.result,null);assert.equal(lesson.discussion,null);
 const report=(await f.call('teacher','/report',{lessonId:id})).data;
 assert.deepEqual(report.students[0].recordedGrades,{hw:4,disc:3});assert.equal(report.students[0].result,null);assert.equal(report.discussions.length,0);
 const context={};vm.createContext(context);vm.runInContext(readFileSync(new URL('../coursework-ui.js',import.meta.url),'utf8'),context);
 const totals=context.cwReportTotals({recordedGrades:{hw:4,disc:3},attendance:{score:2,percent:66.67}},report.lesson,null);
 assert.equal(totals.total,9);
 const rendered=context.cwStudentLessonCard({...lesson,discussionPrompt:'discussion prompt'},1);assert.match(rendered,/مرصودة يدويًا/);assert.equal(rendered.includes('درجة المناقشة المرصودة يدويًا'),false);
 f.records.grades.g={studentKey:'student',subjectKey:'course',w1_hw:0,w1_disc:0};
 assert.deepEqual((await f.call('student','')).data.lessons[0].recordedGrades,{hw:null,disc:null});
 f.records.grades.g.w1_hwEntered=true;f.records.grades.g.w1_discEntered=true;
 assert.deepEqual((await f.call('student','')).data.lessons[0].recordedGrades,{hw:0,disc:null});
});
test('lecturer sees the enrolled student answers, grading progress, and scoped identities',async()=>{
 const f=fixtures(),id=(await f.call('admin','/lesson',{...f.config,discussionPrompt:'وضح المفهوم'})).data.id;
 await f.call('student','/submit',{lessonId:id,answers:[1],requestId:'answer-visible'});
 await f.call('student','/discussion',{lessonId:id,answer:'إجابة مناقشة تخص الطالب'});
 await f.call('admin','/discussion-review',{lessonId:id,studentKey:'student',score:0,feedback:'ملاحظات المحاضر'});
 f.records.grades={g:{studentKey:'student',subjectKey:'course',w1_attend:2}};
 f.sql.prepare('INSERT INTO homework_attempts VALUES (?,?,?,?,?,?,?)').run('unrelated',id,'other','unrelated','[0]',0,new Date().toISOString());
 f.sql.prepare('INSERT INTO academic_discussions (lesson_id,student_key,answer,submitted_at) VALUES (?,?,?,?)').run(id,'other','إجابة خارج قائمة الطلاب',new Date().toISOString());
 const report=(await f.call('teacher','/report',{lessonId:id})).data;
 assert.equal(report.students.length,1);assert.equal(report.students[0].homeworkAttempts.length,1);assert.deepEqual(JSON.parse(report.students[0].homeworkAttempts[0].answers_json),[1]);assert.equal(report.discussions.length,1);assert.equal(report.discussions[0].answer,'إجابة مناقشة تخص الطالب');assert.equal(report.discussions[0].score,0);
 const student=(await f.call('student','')).data.lessons[0];assert.equal(student.discussion.feedback,'ملاحظات المحاضر');assert.equal(student.discussion.score,0);assert.equal(student.result.score,report.students[0].result.score);
 const context={cwReport:report};vm.createContext(context);vm.runInContext(readFileSync(new URL('../coursework-ui.js',import.meta.url),'utf8'),context);
 const rendered=context.cwHomeworkAnswers(report.students[0],report.lesson);assert.match(rendered,/إجابة الطالب: ب/);assert.match(rendered,/صحيحة/);assert.match(context.cwGradingProgress(context.cwReportTotals(report.students[0],report.lesson,report.discussions[0])),/3\/3/);
 assert.equal(context.cwStudentReportState({reflection:{score:3},attendance:{percent:0}}),'absent');assert.equal(context.cwStudentReportState({reflection:{score:3},result:{score:0},attendance:{percent:0}}),'reviewed');
 await assert.rejects(f.call('outsider','/report',{lessonId:id}),/SUBJECT_ACCESS_DENIED/);
 await assert.rejects(f.call('outsider','/discussion-review',{lessonId:id,studentKey:'student',score:3}),/FORBIDDEN/);
});
test('student sees attendance and homework immediately but reviewed components wait for approval',async()=>{
 const f=fixtures(),id=(await f.call('admin','/lesson',{...f.config,discussionPrompt:'السؤال'})).data.id;
 f.records.grades={g:{studentKey:'student',subjectKey:'course',w1_attend:2,w1_hw:4,w1_disc:5,w1_discEntered:true}};
 await f.call('student','/discussion',{lessonId:id,answer:'إجابة للمراجعة'});
 await f.call('student','/reflection',{lessonId:id,answers:['أ','ب','ج']});
 f.sql.prepare('UPDATE academic_discussions SET score=5,feedback=? WHERE lesson_id=?').run('غير معتمد',id);
 f.sql.prepare('UPDATE attendance_reflections SET score=3,feedback=? WHERE lesson_id=?').run('غير معتمد',id);
 let lesson=(await f.call('student','')).data.lessons[0];assert.equal(lesson.attendance.score,2);assert.equal(lesson.recordedGrades.hw,4);assert.equal(lesson.recordedGrades.disc,null);assert.equal(lesson.discussion.score,null);assert.equal(lesson.reflection.score,null);assert.equal(lesson.reflection.feedback,'');
 const context={};vm.createContext(context);vm.runInContext(readFileSync(new URL('../coursework-ui.js',import.meta.url),'utf8'),context);const card=context.cwStudentLessonCard(lesson,1);assert.match(card,/4\/5/);assert.match(card,/<span>درجة الحضور<\/span><strong>2\/3<\/strong>/);assert.match(card,/قيد المراجعة/);assert.equal(card.includes('غير معتمد'),false);
 await f.call('admin','/discussion-review',{lessonId:id,studentKey:'student',score:0,feedback:'معتمد'});await f.call('admin','/review',{lessonId:id,studentKey:'student',score:0,feedback:'معتمد'});
 lesson=(await f.call('student','')).data.lessons[0];assert.equal(lesson.discussion.score,0);assert.equal(lesson.reflection.score,0);assert.equal(lesson.discussion.feedback,'معتمد');assert.equal(lesson.result,null);
 assert.match(context.cwStudentLessonCard(lesson,1),/أكمل الواجب الأساسي/);
});
test('student retry cannot synchronize another student and ledger display retains actual coursework scores',async()=>{
 const f=fixtures(),id=(await f.call('admin','/lesson',f.config)).data.id;
 f.sql.prepare("INSERT INTO coursework_sync VALUES (?,?,'pending',NULL,?)").run(id,'student','now');
 f.sql.prepare("INSERT INTO coursework_sync VALUES (?,?,'pending',NULL,?)").run(id,'other','unchanged');
 await f.call('student','/sync',{});
 assert.equal(f.sql.prepare('SELECT updated_at FROM coursework_sync WHERE student_key=?').get('other').updated_at,'unchanged');
 const context={currentUser:{role:'student'}};vm.createContext(context);vm.runInContext(readFileSync(new URL('../coursework-ui.js',import.meta.url),'utf8'),context);
 vm.runInContext("cwData={lessons:[{subject_key:'course',week:1,attendanceMax:3,result:{score:6},attendance:{score:2},discussion:{score:null},recordedGrades:{disc:null}}]}",context);
 const original={exam:20,w1_hw:0,w1_disc:6,w2_hw:4};
 const merged=context.cwMergeStudentGrade(original,'course');assert.equal(merged.w1_hw,6);assert.equal(merged.w1_attend,2);assert.equal(merged.w1_disc,null);assert.equal(merged.exam,20);assert.equal(merged.w2_hw,4);assert.equal(original.w1_hw,0);assert.equal(context.cwMergeStudentGrade(original,'other'),original);
});
test('automatic retry recovers pending grades without a student session and preserves unrelated components',async()=>{
 const {retryPendingCoursework}=await import('./src/coursework.js');const f=fixtures(),id=(await f.call('admin','/lesson',f.config)).data.id;
 await f.call('student','/submit',{lessonId:id,answers:[1],requestId:'retry-automatic'});
 assert.equal((await retryPendingCoursework({DB:f.DB},{firebaseAdminToken:async()=>{throw Error('offline')}})).synced,0);
 const previousFetch=globalThis.fetch;let saved=null;
 globalThis.fetch=async(url,options={})=>{if(url.endsWith('/settings.json'))return new Response(JSON.stringify(f.records.settings));if(options.method==='PUT'){saved=JSON.parse(options.body);return new Response('{}');}return new Response(JSON.stringify({exam:35,examEntered:true,w2_attend:3,w1_disc:4}),{headers:{etag:'test-etag'}})};
 try{const result=await retryPendingCoursework({DB:f.DB},{firebaseAdminToken:async()=>'test-service'});assert.equal(result.synced,1);assert.equal(saved.w1_hw,5);assert.equal(saved.w1_hwEntered,true);assert.equal(saved.exam,35);assert.equal(saved.w2_attend,3);assert.equal(saved.w1_disc,4);assert.equal(f.sql.prepare('SELECT state FROM coursework_sync').get().state,'synced');assert.equal((await retryPendingCoursework({DB:f.DB},{firebaseAdminToken:async()=>'test-service'})).attempted,0);}finally{globalThis.fetch=previousFetch;}
});


test('saved homework is atomically queued even when the request stops before synchronization',async()=>{
 const f=fixtures(),id=(await f.call('admin','/lesson',f.config)).data.id;
 f.sql.prepare('INSERT INTO homework_attempts VALUES (?,?,?,?,?,?,?)').run('crashed-request',id,'student','crashed-request','[1]',5,new Date().toISOString());
 assert.equal(f.sql.prepare('SELECT state FROM coursework_sync WHERE lesson_id=? AND student_key=?').get(id,'student').state,'pending');
});

test('students review only their submitted answers, including after closing',async()=>{
 const f=fixtures();await f.call('admin','/lesson',f.config);const id='course_lesson_1';
 await assert.rejects(f.call('student','/answers',{lessonId:id}),/HOMEWORK_NOT_SUBMITTED/);
 await f.call('student','/submit',{lessonId:id,answers:[1],requestId:'review-own'});
 f.sql.prepare('UPDATE course_lessons SET closes_at=? WHERE id=?').run(new Date(Date.now()-1000).toISOString(),id);
 const result=(await f.call('student','/answers',{lessonId:id})).data;
 assert.equal(result.score,5);assert.equal(result.questions[0].selected,1);assert.equal(result.questions[0].isCorrect,true);assert.equal('correct' in result.questions[0],false);assert.ok(result.submittedAt);
 await assert.rejects(f.call('teacher','/answers',{lessonId:id}),/FORBIDDEN/);
 f.sql.prepare('DELETE FROM homework_attempts WHERE student_key=?').run('student');
 await assert.rejects(f.call('student','/answers',{lessonId:id}),/HOMEWORK_NOT_SUBMITTED/);
});

test('complete Zoom report records unlinked students absent only in the chosen course',async()=>{const f=fixtures();f.records.students.missing={...f.records.students.student,id:'SUL-2'};f.records.enrollments.missing={studentKey:'missing',subjectKey:'course'};f.records.enrollments.outside={studentKey:'outside',subjectKey:'different'};const id=(await f.call('admin','/lesson',f.config)).data.id;await f.call('admin','/attendance',{lessonId:id,sourceHash:'full-roster',completeRoster:true,rows:[{studentKey:'student',percent:90}]});assert.equal(f.sql.prepare('SELECT percent FROM course_attendance WHERE student_key=?').get('missing').percent,0);assert.equal(f.sql.prepare('SELECT percent FROM course_attendance WHERE student_key=?').get('student').percent,90);assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM course_attendance WHERE student_key=?').get('outside').n,0);});

test('personal recording recovery credits Walaa without lecturer review and preserves higher scores',async()=>{
 for(const [percent,prior,expected] of [[50,0,2],[80,0,3],[50,3,3]]){
  const f=fixtures(),id='off_5zwxxi_course_14_lesson_1',key='std_SUL_040';
  await f.call('admin','/lesson',f.config);
  f.sql.prepare('INSERT INTO course_lessons SELECT ?,?,week,title,opens_at,closes_at,questions_json,status,zoom_url,recording_url,pdf_url,duration_minutes,updated_at FROM course_lessons WHERE id=?').run(id,'off_5zwxxi_course_14','course_lesson_1');
  f.sql.prepare('INSERT OR REPLACE INTO lesson_assessment VALUES(?,?,?,?,?)').run(id,6,3,6,'discussion');
  f.sql.prepare('INSERT INTO course_attendance VALUES(?,?,?,?,?,?)').run(id,key,percent,'watch-test','automatic-recording-watch',new Date().toISOString());
  f.sql.prepare("INSERT INTO coursework_sync VALUES(?,?,'pending','attendance-policy-20261011',?) ON CONFLICT(lesson_id,student_key) DO UPDATE SET state='pending',error='attendance-policy-20261011'").run(id,key,new Date().toISOString());
  const original=globalThis.fetch;let saved;
  globalThis.fetch=async(url,options={})=>{if(url.endsWith('/settings.json'))return new Response(JSON.stringify({attend:3,hw:6,disc:6}));if(url.includes('/students/'))return new Response(JSON.stringify({homeworkExtensions:{[id]:{recordingAttendanceAuto:true,closesAt:'2026-12-17T20:59:59Z'}}}));if(options.method==='PUT'){saved=JSON.parse(options.body);return new Response('{}');}return new Response(JSON.stringify({w1_attend:prior,w1_attendEntered:true,w1_hw:6,w1_disc:4,exam:40}),{headers:{etag:'test-etag'}});};
  try{await retryPendingCoursework({DB:f.DB},{firebaseAdminToken:async()=>'test'});assert.equal(saved.w1_attend,expected);assert.equal(saved.w1_hw,6);assert.equal(saved.w1_disc,4);assert.equal(saved.exam,40);assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM attendance_reflections').get().n,0);}finally{globalThis.fetch=original;}
 }
});

test('lecturers read their courses but never write a grade',async()=>{
  for(const path of ['/discussion-review','/review'])await assert.rejects(fixtures().call('teacher',path,{lessonId:'x',studentKey:'student',score:1}),/FORBIDDEN/);
});
