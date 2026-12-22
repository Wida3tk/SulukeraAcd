// Opening a cohort only adds records; term status follows dates; existing terms are never reinterpreted.
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const context={console,Date,Intl,Math,Number,String,Object,Array,Error,JSON,Map,Set,document:{getElementById:()=>null}};context.window=context;context.globalThis=context;vm.createContext(context);
vm.runInContext(fs.readFileSync('academic-policy.js','utf8'),context);
const html=fs.readFileSync('index.html','utf8'),pick=name=>html.match(new RegExp(`^function ${name}\\(.*?^}`,'ms'))?.[0]||html.match(new RegExp(`^function ${name}\\(.*$`,'m'))[0];
vm.runInContext(['normalizeBatchName','sameBatchName','stableToken','offeringKeyFor'].map(pick).join('\n'),context);
vm.runInContext(fs.readFileSync('cohorts-admin.js','utf8'),context);
const plain=value=>JSON.parse(JSON.stringify(value)),{planTerms,validateTerms,buildCohortUpdates,assertOnlyNew,nameUsed,lessonWindow}=context.SulukeraCohorts._test,policy=context.SulukeraAcademicPolicy;

const terms=plain(planTerms('2027-01-03'));
assert.equal(terms.length,6);assert.deepEqual(terms[0],{no:1,startDate:'2027-01-03',endDate:'2027-02-06'});assert.equal(terms[1].startDate,'2027-02-14');
assert.equal(validateTerms(terms),'');assert.ok(validateTerms(terms.map(t=>t.no===2?{...t,startDate:'2027-02-01'}:t)));

const courses=Array.from({length:18},(_,i)=>({key:'course_'+String(i+1).padStart(2,'0'),name:'مقرر '+(i+1),eligiblePlans:i<12?['QASP-S','QBA']:['QBA']}));
const updates=plain(buildCohortUpdates({name:'دفعة 13',terms,trackPaths:['p/tracks/a','p/tracks/b'],courses,template:{},at:'now'}));
assert.equal(Object.keys(updates).length,18+6+2);
assert.ok(Object.keys(updates).every(path=>/^(subjects|semesters|programs)\//.test(path)),'never touches students, enrollments or grades');
assert.ok(Object.values(updates).filter(v=>v.subjects).every(v=>v.subjects.length===3&&v.status==='scheduled'));
const existing=Object.keys(updates)[0].split('/');
assert.throws(()=>assertOnlyNew(updates,{[existing[0]]:{[existing[1]]:{name:'قديم'}}}));assertOnlyNew(updates,{programs:{p:{tracks:{a:{name:'QBA'}}}}});
assert.equal(nameUsed(' q3-26 ',{students:{x:{batch:'Q3-26'}}}),true);assert.equal(nameUsed('دفعة 13',{students:{x:{batch:'Q3-26'}}}),false);

const copied=plain(lessonWindow({opens_at:'2026-10-05T15:00:00.000Z',closes_at:'2026-10-11T15:00:00.000Z'},'2026-10-04','2027-01-03',1));
assert.deepEqual(copied,{opensAt:'2027-01-04T15:00:00.000Z',closesAt:'2027-01-10T15:00:00.000Z'});
assert.equal(lessonWindow({opens_at:'2025-01-01T00:00:00Z',closes_at:'2025-01-02T00:00:00Z'},'2026-10-04','2027-01-03',2).opensAt,'2027-01-09T21:00:00.000Z');

const old={a:{status:'active',startDate:'2026-01-01',endDate:'2026-02-01'},b:{status:'inactive'},c:{status:'current'}};
assert.deepEqual(plain(policy.effectiveSemesters(old,'2027-01-05')),old,'existing terms are returned unchanged');
const cohort=Object.fromEntries(Object.entries(updates).filter(([k])=>k.startsWith('semesters/'))),statuses=day=>Object.values(policy.effectiveSemesters(cohort,day)).map(t=>t.status);
assert.deepEqual(statuses('2026-12-01'),['active','scheduled','scheduled','scheduled','scheduled','scheduled']);
assert.deepEqual(statuses('2027-02-10'),['inactive','active','scheduled','scheduled','scheduled','scheduled']);
assert.equal(policy.termOpenForScheduling({status:'scheduled',startDate:'2027-02-14'},'2027-01-10'),true);assert.equal(policy.termOpenForScheduling({status:'inactive'}),false);
for(const name of ['saveSubjectToFirebase','saveStudentToFirebase'])assert.ok(!new RegExp(`function ${name}[\\s\\S]*?\\.set\\([\\s\\S]*?\\n}\\n`).exec(html)?.[0].split('\n}\n')[0].includes('.set('),name+' must not replace a whole record');
console.log('cohorts: ok');
