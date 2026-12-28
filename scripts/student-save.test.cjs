// Editing a student or a course writes only what changed; it never erases fields or enrolments saved elsewhere.
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const html=fs.readFileSync('index.html','utf8').replace(/\r\n/g,'\n');
const pick=name=>{const m=html.match(new RegExp(`^(?:async )?function ${name}\\(.*?^}`,'ms')),one=html.match(new RegExp(`^(?:async )?function ${name}\\(.*}$`,'m'));return one&&one.index===m?.index?one[0]:m[0];};
const NAMES=['normalizeBatchName','sameBatchName','singleAcademicPlan','getExplicitStudentPlan','getStudentPackageDisplayName','inferPlanType','inferFinanceMode','isProfessionalStudentRecord','studentEligibleForOffering','getStudentFullName','studentRecordFields','saveStudentToFirebase','syncStudentEnrollments','saveSubjectToFirebase'];
const clone=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
function setup(){
  const course=(k,b,n)=>({_fbKey:k,name:k,batch:b,courseKey:n,semesterNo:1,eligiblePlans:['QBA','QASP-S'],students:[0],lecturerUserId:'l'});
  const student={_fbKey:'std_1',id:'1',firstName:'سارة',midName:'',lastName:'أ',phone:'1',email:'a@b.co',regDate:'2026-01-01',program:'ABA',track:'QBA',batch:'Q2-26',pkg:'',planType:'QBA',accountStatus:'active',totalAmount:5,installments:[],homeworkExtensions:null};
  const db={students:{std_1:{...clone(student),accountStatus:'withdrawn',homeworkExtensions:{l1:'2026-12-31'},pendingExamNotice:{x:1},courseworkReminder:'r',lastActivityAt:'now'}},
    enrollments:{e1:{studentKey:'std_1',subjectKey:'s1',sourceType:'batch_plan',status:'active',note:'keep'},old:{studentKey:'std_1',subjectKey:'deleted_course'},other:{studentKey:'std_2',subjectKey:'s1',note:'theirs'}},
    grades:{g:{studentKey:'std_1',subjectKey:'s1',w1:{attend:5,attendEntered:true}}},subjects:{s1:{name:'s1',startDate:'2026-01-01',gradeFollowUpVisible:true}},users:{}};
  const at=path=>path.split('/').filter(Boolean).reduce((v,k)=>v?.[k],db),writes=[];
  const ref=path=>({get:async()=>({exists:()=>at(path)!==undefined,val:()=>clone(at(path))??null}),update:async u=>{writes.push(clone(u));for(const [p,v] of Object.entries(u)){const ks=p.split('/').filter(Boolean),last=ks.pop(),o=ks.reduce((x,k)=>x[k]??={},db);if(v===null)delete o[last];else o[last]=clone(v);}}});
  const c={console,JSON,Object,Array,Set,Map,Promise,Date,String,Number,RegExp,firebase:{database:()=>({ref:(p='/')=>ref(p)})},fbRef:ref,packagesData:[],users:[],grades:{0:{0:{}}},students:[student],enrollmentsData:Object.entries(clone(db.enrollments)).map(([k,v])=>({_fbKey:k,...v})),
    subjects:[course('s1','Q2-26','course_01'),{...course('s2','Q2-26','course_02'),students:[]},{...course('n1','Q3-26','course_04'),students:[]}],makeEmptyGrade:()=>({}),isProfessionalProgramName:()=>false,randomPassword:()=>'zzz',SulukeraStudentAccount:{status:()=>'active'}};
  c.window=c.globalThis=c;vm.createContext(c);vm.runInContext(fs.readFileSync('academic-policy.js','utf8'),c);vm.runInContext(NAMES.map(pick).join('\n'),c);
  return {c,db,writes};
}
const edit=async(t,change,extra={})=>{const previous={...t.c.students[0]};t.c.students[0]={...previous,...change};await t.c.saveStudentToFirebase(0,'',previous);await t.c.syncStudentEnrollments(0,{previous,professionalStudent:false,chosenSubjs:[],chosenCrossBatchSubjs:[],previousCrossBatch:[],...extra});};
(async()=>{
  let t=setup(),before=clone(t.db);
  await edit(t,{phone:'2'});
  assert.deepEqual(t.writes[0],{'students/std_1/phone':'2'},'only the edited field is written');
  assert.deepEqual(t.db.students.std_1,{...before.students.std_1,phone:'2'},'extensions, notices and a newer status survive a stale page');
  for(const key of ['e1','old','other'])assert.deepEqual(t.db.enrollments[key],before.enrollments[key]);
  assert.equal(t.db.enrollments.enr_std_1_s2.sourceType,'default_plan','a missing planned course is still added');
  assert.deepEqual(t.db.grades,before.grades);

  t=setup();await edit(t,{});assert.ok(!t.writes.some(w=>Object.keys(w).some(k=>k.startsWith('students/'))),'no change writes no student field');

  t=setup();t.db.enrollments.e2={studentKey:'std_1',subjectKey:'s2'};await edit(t,{batch:'Q3-26'});
  assert.ok(t.db.enrollments.e1,'a graded course is kept when the student moves cohort');
  assert.equal(t.db.enrollments.e2,undefined,'an ungraded old-cohort course is removed');
  assert.ok(t.db.enrollments.enr_std_1_n1);assert.ok(t.db.enrollments.other);

  t=setup();t.c.students[0].planType='';t.c.students[0].track='';t.db.enrollments.e3={studentKey:'std_1',subjectKey:'n1'};
  await edit(t,{planType:'QBA'});assert.equal(t.db.students.std_1.planType,'QBA');assert.ok(t.db.enrollments.e3,'filling an empty licence is not a move');

  t=setup();await t.c.saveSubjectToFirebase(0);
  assert.deepEqual(t.db.subjects.s1,{name:'s1',startDate:'2026-01-01',gradeFollowUpVisible:true,lecturerUserId:'l'},'course dates survive an edit');
  assert.deepEqual(t.db.enrollments,before.enrollments,'saving a course rewrites no enrolment');
  await t.c.saveSubjectToFirebase(0,[0]);assert.equal(t.db.enrollments.e1,undefined);assert.ok(t.db.enrollments.other);

  t=setup();t.c.students.push({id:'9',firstName:'جديدة',batch:'Q2-26',planType:'QBA'});await t.c.saveStudentToFirebase(1,'');
  assert.equal(t.db.students.std_9.accountStatus,'active');assert.equal(t.db.students.std_9.financeMode,'local_manual','a new student gets the full record');
  console.log('student-save: ok');
})().catch(e=>{console.error(e);process.exit(1);});
