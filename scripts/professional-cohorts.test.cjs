const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const ctx={console,PROFESSIONAL_PROGRAM_ID:'organizational_behavior',escapeHtml:s=>String(s??''),Intl,Date};ctx.window=ctx;vm.createContext(ctx);
vm.runInContext(fs.readFileSync('professional-model.js','utf8'),ctx);const P=ctx.SulukeraPro,same=(a,b)=>assert.deepEqual(JSON.parse(JSON.stringify(a)),b);
const sessions=start=>Object.fromEntries([1,2,3,4,5].map(n=>[`session_${n}`,{order:n,title:'t'+n,scheduledAt:`2026-11-0${n+start}T19:00`,zoomUrl:'https://zoom.us/j/1',recordingUrl:'https://drive.google.com/file/d/old/view',pdfUrl:'https://x/p.pdf'}]));
const program={title:'OBM',status:'published',version:1,finalExam:{enabled:true,title:'F',date:'2026-11-30',endDate:'2026-12-03',startTime:'18:00',endTime:'22:00',maxAttempts:0},attendanceImports:{x:{}},tracks:{track_1:{order:1,title:'P',units:{unit_1:{order:1,title:'A',status:'published',lecturerUserId:'dr.a',discussionQuestions:{q1:'س',q2:''},sessions:sessions(1),exam:{enabled:true,date:'2026-11-09'}},unit_2:{order:2,title:'B',status:'published',lecturerUserId:'dr.b',sessions:{}}}}}};
const frozen=JSON.stringify(program);
// the current cohort is the same object, untouched
assert.equal(P.view(program,'main'),program);assert.equal(P.view(program,undefined),program);
for(const batch of ['PRO-OBM-P','PRO-2026','دفعة 13','',undefined])assert.equal(P.idFor({status:'active'},{batch}),'main');
assert.equal(P.idFor(null,{batch:'PRO-OBM-P-D2'}),'c2');assert.equal(P.idFor({cohortId:'main'},{batch:'PRO-OBM-P-D2'}),'main');assert.equal(P.batchOf('c12'),'PRO-OBM-P-D12');assert.equal(P.idOfBatch(P.batchOf('c12')),'c12');
assert.equal(P.nextId(program),'c2');assert.equal(P.nextId({cohorts:{c2:{},c10:{}}}),'c11');
// planning
vm.runInContext(fs.readFileSync('professional-cohorts-admin.js','utf8'),ctx);
const plan=ctx.planCohort(program,{name:'الثانية',startDate:'2027-02-07',by:'a',at:'now'}),first=plan.tracks.track_1.units.unit_1;
assert.equal(first.sessions.session_1.scheduledAt,'2027-02-07T19:00');assert.equal(first.sessions.session_5.scheduledAt,'2027-02-11T19:00');assert.equal(first.sessions.session_1.zoomUrl,'');assert.equal(first.sessions.session_1.recordingUrl,'');
assert.equal(plan.finalExam.date,'2027-03-07');assert.equal(plan.finalExam.enabled,false);assert.equal(plan.finalExam.maxAttempts,0);assert.equal(plan.status,'draft');assert.equal(JSON.stringify(program),frozen);
assert.equal(ctx.planCohort({tracks:{track_1:{units:{unit_1:{}}}}},{name:'x',startDate:'2027-02-07'}).tracks.track_1.units.unit_1.sessions.session_1.scheduledAt,'');
// view: shared content, own schedule
program.cohorts={c2:plan};let view=P.view(program,'c2'),unit=view.tracks.track_1.units.unit_1;
assert.equal(unit.status,'draft');plan.status='published';view=P.view(program,'c2');unit=view.tracks.track_1.units.unit_1;
assert.equal(unit.status,'published');assert.equal(unit.title,'A');assert.equal(unit.sessions.session_2.pdfUrl,'https://x/p.pdf');assert.equal(unit.sessions.session_2.recordingUrl,'');assert.equal(unit.exam,undefined);assert.equal(view.attendanceImports,undefined);
assert(!JSON.stringify(view).includes('zoom.us')&&!JSON.stringify(view).includes('/old/'));
same(P.list(program).map(c=>c.id),['main','c2']);
const {exam,schedule}=ctx.finalExamRecords('c2',{...plan.finalExam,enabled:true});assert.equal(schedule.batch,'PRO-OBM-P-D2');assert.notEqual(exam.scheduleKey,'professional_organizational_behavior_final');assert.equal(schedule.subjectKey,'professional_organizational_behavior_final');assert.equal(schedule.opensAt,'2027-03-07T18:00:00+03:00');
assert(ctx.cohortProblems(plan).some(text=>text.includes('دون رابط')));
// completion: a unit designed without a discussion can finish; an unpublished discussion still waits
const attended={sessions:Object.fromEntries([1,2,3,4,5].map(n=>[`session_${n}`,{attendancePercent:90}]))};
let s=P.unitState({trackKey:'track_1',unitKey:'unit_2',unit:{},record:attended});assert.equal(s.complete,true);assert.equal(s.steps,1);assert.equal(s.done,1);
s=P.unitState({trackKey:'track_1',unitKey:'unit_1',unit:{},record:attended});assert.equal(s.complete,false);assert.equal(s.discussionRequired,true);
s=P.unitState({trackKey:'track_1',unitKey:'unit_1',unit:{discussionQuestions:{q1:'س'}},record:attended,answers:{q1:'ج'}});assert.equal(s.complete,true);
s=P.unitState({trackKey:'track_1',unitKey:'unit_2',unit:{exam:{enabled:true}},record:attended});assert.equal(s.complete,false);
same(P.examTally({a:{approved:true,evaluated:true,passed:true},b:{approved:false,passed:true}},['a','c']),{passed:1,total:2});same(P.examTally(null,[]),{passed:0,total:0});
// admin save goes field by field and never writes cohorts or imported attendance
const html=fs.readFileSync('index.html','utf8'),start=html.indexOf('async function saveProfessionalProgram('),save=html.slice(start,html.indexOf('\n}\n',start));
assert(!save.includes('[`professionalPrograms/${PROFESSIONAL_PROGRAM_ID}`]:next'));assert(!/forEach\(key=>[^\n]*cohorts/.test(save));assert(!html.includes("'PRO-OBM-P'")||(html.match(/'PRO-OBM-P'/g)||[]).length===1);
// final exam notice
const notice=(finalExam,list,results={},cohortId)=>{const c={secureExamList:list,getStudentProfessionalContext:()=>({program:{finalExam,cohortId},progress:{examResults:results}}),renderSecureExamCards(){},renderSecureAttempt(){},document:{querySelector:()=>null,getElementById:()=>null},Intl,Date,window:{}};vm.createContext(c);const src=fs.readFileSync('professional-exam-experience.js','utf8');const a=src.indexOf('const professionalCertificateExamId'),b=src.indexOf('const professionalFinalCardsRender=');assert(a>=0);vm.runInContext(src.slice(a,b),c);return now=>c.professionalFinalRequiredMarkup(Date.parse(now));};
const final={enabled:true,opensAt:'2026-11-30T18:00:00+03:00',closesAt:'2026-12-03T22:00:00+03:00',title:'F'},id='exam_professional_obm_certificate_20261130',mainExam={id,subjectKey:'professional_organizational_behavior_final',subjectName:'F',opensAt:final.opensAt,closesAt:final.closesAt,attempts:[]};
assert.match(notice(final,[mainExam])('2026-12-01T10:00:00Z'),/3 ديسمبر 2026/);assert.match(notice(final,[mainExam])('2026-12-22T10:00:00Z'),/انتهت فترة/);assert.doesNotMatch(notice(final,[mainExam])('2026-12-22T10:00:00Z'),/الانتقال إلى/);
assert.match(notice(final,[{...mainExam,closesAt:'2026-12-25T22:00:00+03:00'}])('2026-12-22T10:00:00Z'),/25 ديسمبر/);
assert.equal(notice(final,[])('2026-12-22T10:00:00Z'),'');assert.equal(notice(final,[{...mainExam,attempts:[{status:'submitted'}]}])('2026-12-01T10:00:00Z'),'');assert.equal(notice(final,[],{[id]:{approved:true}})('2026-12-01T10:00:00Z'),'');
assert.equal(notice({},[],{},'c2')('2026-12-01T10:00:00Z'),'');
assert(!/ديسمبر/.test(fs.readFileSync('professional-exam-experience.js','utf8')));
console.log('PASS professional cohorts: current cohort untouched, isolated schedules and links, safe planning, completion without discussion, exam notice from real dates');
