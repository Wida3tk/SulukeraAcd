// Unfinished courses must never pull an average down, on the trainee portal or in the admin pages.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true}),out=process.env.SHOTS;
 const open=async file=>{
  const page=await browser.newPage({viewport:{width:1200,height:820}});
  await page.route('**/*',route=>{const url=new URL(route.request().url());if(url.hostname==='app.test'){const target=path.resolve(url.pathname.slice(1));return fs.existsSync(target)?route.fulfill({body:fs.readFileSync(target),contentType:target.endsWith('.js')?'text/javascript':target.endsWith('.css')?'text/css':'text/html'}):route.abort();}
   if(url.hostname==='www.gstatic.com')return route.fulfill({contentType:'text/javascript',body:'window.firebase=window.firebase||{initializeApp(){},auth(){return {currentUser:null}},database(){return {ref(){return {on(){},off(){},once:async()=>({exists:()=>false,val:()=>null}),get:async()=>({exists:()=>false,val:()=>null})}}}}}'});return route.abort();});
  await page.goto('https://app.test/'+file,{waitUntil:'load'});
  await page.evaluate(()=>{
   Object.assign(settings,{attend:3,hw:6,disc:6,exam:40,gradeA:85,gradeB:70,gradeC:60,gradeFail:80});
   window.full=exam=>Object.assign({exam,examEntered:true},...[1,2,3,4].map(w=>({[`w${w}_attend`]:3,[`w${w}_attendEntered`]:true,[`w${w}_hw`]:6,[`w${w}_hwEntered`]:true,[`w${w}_disc`]:6,[`w${w}_discEntered`]:true})));
   // Same marks as full(), without the final exam: 60 so far, not a result.
   window.open60=()=>{const grade=full(0);delete grade.exam;delete grade.examEntered;return grade;};
  });
  return page;
 };
 const shot=(target,name)=>out?target.screenshot({path:path.join(out,name)}):null,seen={};

 const admin=await open('index.html');
 await admin.evaluate(()=>{
  currentUser={role:'admin',name:'فريق الإدارة',username:'fixture'};
  const nested=grade=>{for(const w of ['w1','w2','w3','w4'])grade[w]={attend:grade[w+'_attend'],hw:grade[w+'_hw'],disc:grade[w+'_disc']};return grade;};
  const person=(key,name)=>({_fbKey:key,id:'SUL-90'+key.slice(1),firstName:name,midName:'',lastName:'تجريبية',batch:'T1',planType:'QASP-S',track:'QASP-S',program:'تحليل السلوك التطبيقي',email:'sample@example.com',accountStatus:'active'});
  students=[person('s1','نورة'),person('s2','سارة'),person('s3','هند')];
  subjects=['المقرر الأول','المقرر الثاني','المقرر الثالث','المقرر الرابع'].map((name,i)=>({_fbKey:'c'+i,idx:i,courseKey:'course_0'+(i+1),name,batch:'T1',students:[0,1,2]}));
  // s1: 96, 96, 70 finished and one open. s2: two finished. s3: nothing finished yet.
  grades={0:{0:nested(full(36)),1:nested(full(30)),2:nested(open60())},1:{0:nested(full(36)),1:nested(full(32))},2:{0:nested(full(10))},3:{0:nested(open60())}};
  document.getElementById('loginScreen').style.display='none';document.getElementById('appShell').style.display='block';renderNav();
 });
 seen.admin=await admin.evaluate(()=>{
  const text=html=>{const box=document.createElement('div');box.innerHTML=html;return box.innerText;};
  renderStudentsTableFiltered(students.map((s,idx)=>({...s,idx})));renderSubjectsTable();
  return {list:[...document.querySelectorAll('#studentsTableBody tr')].map(row=>row.cells[7]?.innerText).filter(Boolean),courses:[...document.querySelectorAll('#subjectSectionsTableBody tr')].map(row=>row.cells[5]?.innerText),card:text(renderStudentTranscriptCard(0,students[0],getCanonicalStudentSubjects(0))).match(/المعدل الحالي\s*(\S+)/)?.[1]};
 });
 await admin.evaluate(()=>navTo('students',null));await admin.evaluate(()=>renderStudentsTableFiltered(students.map((s,idx)=>({...s,idx}))));await shot(admin,'admin-list.png');
 seen.report=await admin.evaluate(()=>{navTo('reports',null);const select=document.getElementById('reportStudentSelect');select.innerHTML='<option value="0">x</option>';select.value='0';generateReport();return document.querySelector('.report-summary-average').innerText;});
 await shot(admin,'admin-report.png');
 seen.sent=await admin.evaluate(()=>{openGradeReportModal(0);return document.getElementById('gradeReportPreview').innerText;});
 await admin.waitForTimeout(400);await shot(admin.locator('#gradeReportPreview'),'admin-sent.png');
 seen.none=await admin.evaluate(()=>buildGradeReportHTML(2));
 // The export must carry the same averages as the screen.
 seen.csv=await admin.evaluate(async()=>{let blob;const old=URL.createObjectURL;URL.createObjectURL=value=>{blob=value;return 'blob:x';};HTMLAnchorElement.prototype.click=()=>{};exportStudentsExcel();URL.createObjectURL=old;return (await blob.text()).trim().split('\n').slice(1).map(row=>row.split(',').at(-3));});
 seen.lecturer=await admin.evaluate(()=>{currentUser={role:'lecturer',id:'L',name:'محاضر'};subjects.forEach(s=>s.lecturerUserId='L');semestersData={};return getLecturerSubjectDashboardRows().map(row=>[row._fbKey,row.avg]).sort();});

 const student=await open('student.html');
 const setStudent=codes=>student.evaluate(codes=>{
  const data={firstName:'نورة',lastName:'تجريبية',id:'SUL-900',batch:'T1',planType:'QASP-S',track:'QASP-S',program:'تحليل السلوك التطبيقي'};
  currentUser={role:'student',fbKey:'s1',data};cwApi=async()=>null;
  dbData={students:{s1:data},users:{L:{name:'د. محاضر تجريبي'}},packages:{},semesters:{},schedule:{},subjects:{},enrollments:{},grades:{}};
  codes.forEach((exam,i)=>{const key='c'+i;dbData.subjects[key]={courseKey:'course_0'+(i+1),name:['المقرر الأول','المقرر الثاني','المقرر الثالث','المقرر الرابع'][i],batch:'T1',lecturerUserId:'L'};dbData.enrollments[key]={studentKey:'s1',subjectKey:key};dbData.grades['grade_s1_'+key]={studentKey:'s1',subjectKey:key,...(exam===null?open60():full(exam))};});
  document.getElementById('loginScreen').style.display='none';document.getElementById('appScreen').style.display='block';
 },codes);
 const read=async()=>{const result=[];await student.evaluate(()=>renderStudentHomeTab());result.push(await student.locator('.avg-num').innerText());await student.evaluate(()=>renderStudentGradesTab());result.push(await student.locator('.avg-num').innerText());return result;};
 await setStudent([36,36,10,null]);seen.student=await read();await shot(student,'student-grades.png');
 await student.evaluate(()=>renderStudentTranscriptTab());seen.transcript=await student.locator('#mainContent').innerText();
 await setStudent([null]);seen.fresh=await read();
 await browser.close();
 if(process.env.SHOW){console.log(JSON.stringify(seen,(key,value)=>['sent','none','transcript'].includes(key)?undefined:value));return;}

 // 96, 96 and 70 make 87. The open course would drag it to 81 as a partial total.
 assert.deepEqual(seen.student,['87','87']);assert.deepEqual(seen.fresh,['—','—'],'nothing finished is not a zero');
 assert.deepEqual(seen.admin.list,['87/100','91/100','—']);assert.equal(seen.admin.card,'87');assert.equal(seen.report,'87');assert.deepEqual(seen.csv,['"87"','"91"','"—"']);
 assert.deepEqual(seen.admin.courses,['93/100','94/100','70/100','—']);assert.deepEqual(seen.lecturer,[['c0',93],['c1',94],['c2',70],['c3',null]]);
 assert.match(seen.sent,/87\/100/);assert.doesNotMatch(seen.sent,/60\/100/,'a partial total is not sent as a result');assert.doesNotMatch(seen.none,/0\/100/);
 for(const text of [seen.sent,seen.transcript]){assert.match(text,/تعثر/);assert.doesNotMatch(text,/راسب/);}
 console.log('PASS: averages cover completed courses only on every page, export and sent report; no zero for a new trainee; تعثر replaces the old word.');
})().catch(error=>{console.error(error);process.exit(1);});
