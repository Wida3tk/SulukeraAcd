import test from 'node:test';
import assert from 'node:assert/strict';
import {buildFollowup,handleFollowup} from './src/followup.js';
const day=n=>new Date(Date.now()+n*86400000),iso=n=>day(n).toISOString(),date=n=>iso(n).slice(0,10);
const student=(more={})=>({firstName:'ريم',batch:'B1',planType:'QBA',track:'QBA',...more});
function world(more={}){
  const lesson=(week,open,close,extra={})=>({id:'c_'+week,subject_key:'c',week,opens_at:iso(open),closes_at:iso(close),status:'published',question_count:5,attendance_max:5,homework_max:5,discussion_max:5,discussion_prompt:'س',...extra});
  return {settings:{attend:5,hw:5,disc:5,gradeFail:80},subjects:{c:{name:'مقرر',batch:'B1',semesterNo:1,courseKey:'course_01'}},semesters:{t:{startDate:date(-20),endDate:date(15),batches:['B1'],subjects:['c'],status:'active'}},
    students:{a:student(),b:student({firstName:'نور'})},enrollments:{1:{studentKey:'a',subjectKey:'c'},2:{studentKey:'b',subjectKey:'c'}},grades:{},packages:{},
    lessons:[lesson(1,-15,-9),lesson(2,-8,-2),lesson(3,-1,5),lesson(4,6,12)],attendance:[],homework:[],discussions:[],...more};
}
const of=(result,key)=>result.trainees.find(t=>t.key===key),week=(result,key,n)=>of(result,key).courses[0].weeks[n-1];
test('a gap in our own records is never counted against the trainee',()=>{
  const r=buildFollowup(world());assert.equal(of(r,'a').level,'ok');assert.equal(week(r,'a',1).attend.state,'unrecorded');
  assert.deepEqual(r.gaps.filter(g=>g.week===1).map(g=>g.field),['attend','hw','disc']);assert(!r.gaps.some(g=>g.week>2));
});
test('absence and missing work count once the class was recorded and the deadline passed',()=>{
  const r=buildFollowup(world({attendance:[1,2,3].map(n=>({lesson_id:'c_'+n,student_key:'b',percent:95})),homework:[1,2,3].map(n=>({lesson_id:'c_'+n,student_key:'b',score:5})),discussions:[{lesson_id:'c_1',student_key:'b',score:5,reviewed_at:'x'},{lesson_id:'c_2',student_key:'b'}]}));
  const a=of(r,'a'),b=of(r,'b');assert.deepEqual([a.absent,a.homework,a.discussions,a.level],[2,2,2,'high']);assert.equal(r.trainees[0].key,'a');
  assert.equal(week(r,'a',3).hw.state,'open');assert.equal(week(r,'a',4).hw.state,'upcoming');assert.equal(b.level,'ok');assert.equal(week(r,'b',2).disc.state,'review');
  assert.deepEqual(r.gaps,[{subjectKey:'c',subject:'مقرر',batch:'B1',week:2,field:'review',count:1}]);
});
test('personal extension, recorded grades and a zero that was really scored',()=>{
  const r=buildFollowup(world({students:{a:student({homeworkExtensions:{c_2:{closesAt:iso(3)}}}),b:student()},homework:[{lesson_id:'c_2',student_key:'b',score:0}],
    grades:{g:{studentKey:'a',subjectKey:'c',w1_attend:5,w1_hw:0,w1_hwEntered:true,w1_hwAutoMissed:true,w1_disc:4},h:{studentKey:'b',subjectKey:'c',w1_attend:0,w1_attendProvisional:true,w1_attendEntered:true}}}));
  assert.equal(week(r,'a',2).hw.state,'open');assert.equal(week(r,'a',1).attend.state,'full');assert.equal(week(r,'a',1).hw.state,'missed');assert.equal(week(r,'b',2).hw.state,'partial');assert.equal(week(r,'b',1).attend.state,'missed');assert.equal(week(r,'b',2).attend.state,'unrecorded');
});
test('missed exam, postponed exam, failed course and accounts that are not followed',()=>{
  const full=Object.fromEntries([1,2,3,4].flatMap(w=>[['w'+w+'_attend',2],['w'+w+'_hw',2],['w'+w+'_disc',2]])),examSchedules={e:{subjectKey:'c',batch:'B1',date:date(-3),endTime:'22:00'}},grades={h:{studentKey:'b',subjectKey:'c',...full,exam:30,examEntered:true}};
  let r=buildFollowup(world({examSchedules,grades}));assert.deepEqual(of(r,'a').exams,['مقرر']);assert.equal(of(r,'b').courses[0].percent,54);assert.deepEqual(of(r,'b').failing,['مقرر']);
  r=buildFollowup(world({examSchedules,grades,exceptions:{a:{active:true}}}));assert.deepEqual(of(r,'a').exams,[]);assert.equal(of(r,'a').courses[0].exam.state,'postponed');
  r=buildFollowup(world({students:{a:student({accountStatus:'withdrawn'}),b:student({batch:'PRO-1'})}}));assert.deepEqual(r.trainees,[]);
});
test('a finished course leaves after two weeks but a failed one stays listed',()=>{
  const full=Object.fromEntries([1,2,3,4].flatMap(w=>[['w'+w+'_attend',2],['w'+w+'_hw',2],['w'+w+'_disc',2]])),grades={h:{studentKey:'b',subjectKey:'c',...full,exam:30,examEntered:true}},semesters=n=>({t:{startDate:date(-60),endDate:date(n),batches:['B1'],subjects:['c']}});
  assert.equal(of(buildFollowup(world({grades,semesters:semesters(-5)})),'b').courses.length,1);
  const later=buildFollowup(world({grades,semesters:semesters(-30)}));assert.deepEqual(later.trainees.map(t=>[t.key,t.level,t.failed[0].total]),[['b','watch',54]]);
});
test('only the administration and its assistant may open it or write a note',async()=>{
  const call=(profile,method='GET',path='/admin/followup')=>handleFollowup(new Request('https://t'+path,{method,...(method==='POST'?{body:JSON.stringify({studentKey:'a',note:' '})}:{})}),{DB:{}},{uid:'u',token:'t',profile},path,{firebaseRead:async()=>({firstName:'x'})});
  for(const p of [{role:'student'},{role:'lecturer'},{role:'admin',adminProfile:'executive'}])await assert.rejects(call(p),/FORBIDDEN/);
  await assert.rejects(call({role:'admin'},'POST','/admin/followup/note'),/INVALID_NOTE/);assert.equal(await handleFollowup(new Request('https://t/x'),{},{profile:{}},'/admin/followups',{}),null);
});
