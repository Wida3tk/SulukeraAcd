const test=require('node:test'),assert=require('node:assert/strict');
const context=require('node:vm').createContext({});
require('node:vm').runInContext(require('node:fs').readFileSync(require('node:path').join(__dirname,'../student-remaining.js'),'utf8'),context);
const {remainingCourses,remainingMarkup,remainingExpected}=context;
const now=Date.parse('2026-12-28T09:00:00Z'),end='2026-12-31T20:59:59.000Z';
const lesson=(over={})=>({id:'l1',subject_key:'c13',week:1,status:'published',personalExtension:true,opens_at:'2026-10-07T17:30:00Z',closes_at:end,discussionPrompt:'سؤال',recording_url:'https://drive.google.com/x',recordedAttendanceQuestionsRequired:false,attendanceMax:3,recordingProgress:{percent:0},result:null,discussion:null,...over});
const kinds=(lessons,grade={},exams=[],at=now)=>Array.from(remainingCourses({subjects:[{key:'c13',name:'إدارة <b>'}],lessons,exams,gradeFor:()=>grade,now:at})).flatMap(c=>c.tasks.map(t=>t.kind));
test('each item leaves once it is done',()=>{
 assert.deepEqual(kinds([lesson()]),['homework','discussion','attendance']);
 assert.deepEqual(kinds([lesson({result:{score:0}})]),['discussion','attendance']);
 assert.deepEqual(kinds([lesson({result:{score:5},discussion:{answer:'x'}})]),['attendance']);
 assert.deepEqual(kinds([lesson({result:{score:5},discussion:{answer:'x'},recordingProgress:{percent:55}})],{w1_attend:2}),['attendance']);
 assert.deepEqual(kinds([lesson({result:{score:5},discussion:{answer:'x'},recordingProgress:{percent:80}})]),[]);
 assert.deepEqual(kinds([lesson()],{w1_hw:6,w1_disc:3,w1_attend:3}),[]);
 assert.deepEqual(kinds([lesson()],{w1_hw:6,w1_disc:3,w1_attend:2}),[]);
});
test('only open, personally reopened work the student can really do is listed',()=>{
 assert.deepEqual(kinds([lesson({personalExtension:false})]),[]);
 assert.deepEqual(kinds([lesson()],{},[],Date.parse(end)+1),[]);
 assert.deepEqual(kinds([lesson({discussionPrompt:'',recording_url:''})]),['homework']);
});
test('exams leave after submission and close with their window',()=>{
 const exam=(over={})=>({id:'e1',subjectKey:'c05',subjectName:'مفهوم القياس',opensAt:'2026-12-20T08:00:00Z',closesAt:end,maxAttempts:2,attempts:[],...over});
 assert.deepEqual(kinds([],{},[exam()]),['exam']);
 assert.deepEqual(kinds([],{},[exam({attempts:[{status:'in_progress'}]})]),['exam']);
 assert.deepEqual(kinds([],{},[exam({attempts:[{status:'submitted'}]})]),[]);
 assert.deepEqual(kinds([],{},[exam({closesAt:'2026-12-20T09:00:00Z'})]),[]);
 assert.deepEqual(kinds([],{},[exam({attempts:[{status:'expired'},{status:'expired'}]})]),[]);
});
test('markup shows the Saudi deadline and escapes names',()=>{
 const html=remainingMarkup(remainingCourses({subjects:[{key:'c13',name:'إدارة <b>'}],lessons:[lesson()],now}));
 assert.match(html,/3 بنود/);assert.match(html,/الخميس، 31 ديسمبر/);assert.match(html,/11:59/);assert(!html.includes('إدارة <b>'));
});
test('students without a personal opening cause no requests',()=>{
 assert.equal(remainingExpected({role:'student',data:{}},now),false);
 assert.equal(remainingExpected({role:'student',data:{homeworkExtensions:{a:{closesAt:end}}}},now),true);
 assert.equal(remainingExpected({role:'student',data:{homeworkExtensions:{a:{closesAt:'2026-12-17T00:00:00Z'}}}},now),false);
 assert.equal(remainingExpected({role:'admin',data:{homeworkExtensions:{a:{closesAt:end}}}},now),false);
});
