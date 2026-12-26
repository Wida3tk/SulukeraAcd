import {test} from 'node:test';
import assert from 'node:assert/strict';
import {monthlyReport,monthsBefore,handleMonthlyReport,programGroup} from './src/monthly-report.js';
const secret='x'.repeat(40),answers=n=>JSON.stringify(Object.fromEntries(Array.from({length:11},(_,i)=>['q'+(i+5),n])));
const data={month:'2026-11',
 students:{a:{program:'تحليل السلوك التطبيقي',regDate:'2026-10-02'},b:{program:'تحليل السلوك التطبيقي',track:'مسجل',regDate:'2026-11-30T22:00:00Z'},
  c:{program:'إدارة السلوك التنظيمي',regDate:'2026-01-05',accountStatus:'withdrawn',withdrawnAt:'2026-12-02'},d:{program:'إدارة السلوك التنظيمي',accountStatus:'withdrawn',withdrawnAt:'2026-11-03'},e:{program:'ABAT مسجل',regDate:'2025-02-01'}},
 users:{l1:{role:'lecturer',username:'lec',name:'محاضر'},s1:{role:'student',username:'s'}},
 productivity:{'2026-11':{lec:{productiveHours:2,officeHours:'1.5',extraHours:1,meetings:{m:{durationMinutes:90}}}}},
 graduates:[{key:'e',at:'2026-11-20T10:00:00Z'},{key:'a',at:'2026-12-24T10:00:00Z'}],
 evaluations:[{exam_id:'x',subject_name:'مقرر',batch:'Q1',responses_json:answers(4),submitted_at:'2026-11-10T00:00:00Z'},{exam_id:'x',subject_name:'مقرر',batch:'Q1',responses_json:answers(1),submitted_at:'2026-12-10T00:00:00Z'}],surveys:[]};
test('counts trainees as they stood at the end of the month',()=>{
 const t=monthlyReport(data).trainees;
 assert.deepEqual([t.total,t.active,t.graduated,t.withdrawn,t.undated],[4,2,1,1,1],'b joined in December Riyadh time; c left later; a graduated later');
 assert.deepEqual(t.trend.at(-1),{month:'2026-11',registered:0,withdrawn:1,graduated:1});
 assert.equal(t.programs.reduce((n,p)=>n+p.total,0),t.total);
 assert.equal(programGroup(data.students.b),'abaRecorded');
});
test('lecturer hours and satisfaction use only the month',()=>{
 const r=monthlyReport(data);assert.deepEqual(r.lecturers.rows,[{name:'محاضر',direct:4.5,office:1.5}]);
 assert.equal(r.satisfaction.percent,80);assert.equal(r.satisfaction.responses,1);assert.equal(r.satisfaction.trend.length,12);assert.equal(r.satisfaction.trend[0].percent,null);
 assert.deepEqual(monthsBefore('2027-01',3),['2026-11','2026-12','2027-01']);
});
test('batches add up, and comments carry the course but not the writer',()=>{
 const say={...JSON.parse(answers(4)),improvement:'زيادة الأمثلة التطبيقية',lecturerMessage:'شكرا'};
 const r=monthlyReport({...data,students:{...data.students,a:{...data.students.a,batch:'Q1'}},evaluations:[{...data.evaluations[0],student_key:'sk',lecturer_name:' د. ريم ',responses_json:JSON.stringify(say)}]});
 assert.equal(r.trainees.batches.reduce((n,b)=>n+b.total,0),r.trainees.total);assert.deepEqual(r.trainees.batches.map(b=>[b.name,b.total]),[['',3],['Q1',1]]);
 assert.equal(r.satisfaction.courses[0].lecturerName,'د. ريم');
 assert.deepEqual(r.satisfaction.comments,[{kind:'improve',text:'زيادة الأمثلة التطبيقية',course:'مقرر',batch:'Q1'}]);
});
test('the report stays closed without its key and names no trainee',async()=>{
 const deps={firebaseAdminRead:async key=>({students:{a:{...data.students.a,name:'اسم متدرب'}},users:data.users,lecturerProductivity:data.productivity})[key]};
 const call=(env,headers={},query='?month=2026-11')=>handleMonthlyReport(new Request('https://x.test/reports/monthly'+query,{headers}),{DB:{prepare:()=>({all:async()=>({results:[]})})},...env},'/reports/monthly',deps);
 assert.equal((await call({},{Authorization:'Bearer '})).status,401);assert.equal((await call({MONTHLY_REPORT_SECRET:secret})).status,401);assert.equal((await call({MONTHLY_REPORT_SECRET:secret},{Authorization:'Bearer '+'y'.repeat(40)})).status,401);
 const key={Authorization:'Bearer '+secret};assert.equal((await call({MONTHLY_REPORT_SECRET:secret},key,'?month=2026-13')).status,400);
 const ok=await call({MONTHLY_REPORT_SECRET:secret},key);assert.equal(ok.status,200);assert.ok(!(await ok.text()).includes('اسم متدرب'));
 assert.equal(await handleMonthlyReport(new Request('https://x.test/admin/exams'),{},'/admin/exams',deps),null);
});
