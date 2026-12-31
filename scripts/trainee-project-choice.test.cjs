// Choosing a project and submitting it inside the trainee design, on the real student page, plus a shared offering for a new batch.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true}),page=await browser.newPage({viewport:{width:390,height:800}}),errors=[];page.on('console',m=>{if(/cinema fallback/.test(m.text()))errors.push(m.text());});page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(/cinema/.test(m.text()))errors.push(m.text());});
 await page.route('**/*',route=>{const url=new URL(route.request().url());if(url.hostname==='app.test'){const file=path.resolve(url.pathname.slice(1));return fs.existsSync(file)?route.fulfill({body:fs.readFileSync(file),contentType:({'.js':'text/javascript','.css':'text/css','.png':'image/png','.woff2':'font/woff2'})[path.extname(file)]||'text/html'}):route.abort();}
  if(url.hostname==='www.gstatic.com')return route.fulfill({contentType:'text/javascript',body:'window.firebase=window.firebase||{initializeApp(){},auth(){return {currentUser:null,onAuthStateChanged(){}}},database(){return {ref(){return {on(){},off(){},once:async()=>({exists:()=>false,val:()=>null}),get:async()=>({exists:()=>false,val:()=>null})}}}}}'});return route.abort();});
 await page.clock.setFixedTime(new Date('2026-12-31T10:00:00Z'));await page.goto('https://app.test/student.html',{waitUntil:'load'});fs.mkdirSync('.tools',{recursive:true});
 const shot=async name=>{await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(150);await page.screenshot({path:`.tools/${name}.png`,fullPage:true});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+name);};
 await page.evaluate(()=>{
  const names=SulukeraPosters.names;settings.attend=3;settings.hw=settings.disc=6;settings.exam=40;
  const full=()=>Object.assign({studentKey:'s1',exam:36,examEntered:true},...[1,2,3,4].map(w=>({[`w${w}_attend`]:3,[`w${w}_attendEntered`]:true,[`w${w}_hw`]:6,[`w${w}_hwEntered`]:true,[`w${w}_disc`]:6,[`w${w}_discEntered`]:true})));
  window.setup=(batch,done)=>{dbData={students:{},subjects:{},grades:{},packages:{},enrollments:{},examSchedules:{},studentRequests:{},schedule:{weekly:{}},semesters:{t1:{name:'x',batches:['Q3-26'],startDate:'2027-01-03',endDate:'2027-02-04',status:'active',semesterNo:1,subjects:['c1','c2','c3']},t2:{name:'y',batches:['Q1-27'],startDate:'2027-01-03',endDate:'2027-02-04',status:'active',semesterNo:1,subjects:['c1','c2','c3']}}};
   const student={firstName:'سارة',midName:'أحمد',lastName:'المثال',id:'SUL-9001',batch,planType:'QASP-S',track:'QASP-S',accountStatus:'active',regDate:'2026-12-31'};dbData.students.s1=student;
   for(let i=1;i<=(done||3);i++){const key='c'+i;dbData.subjects[key]={name:names[i-1],courseKey:'course_'+String(i).padStart(2,'0'),batch:done?batch:'Q3-26',semesterKey:'t1',semesterNo:Math.ceil(i/3),...(done?{}:{sharedBatches:['Q1-27']}),lecturerUserId:'u1'};dbData.enrollments['e'+i]={studentKey:'s1',subjectKey:key,status:'active'};if(done)dbData.grades['s1_'+key]={...full(),subjectKey:key};}
   currentUser={role:'student',fbKey:'s1',data:student};};
  const project={available:true,project:{id:'p',status:'open',topics:['أ','ب'],generalMeetings:[{at:'2027-01-06T19:00:00+03:00',link:'https://zoom.example/x'}]},group:null,attendance:[],topicOptions:[['لوحة جمع البيانات',6],['دليل التعزيز في البيئة الطبيعية',1]].map(([topic,memberCount])=>({topic,memberCount,capacity:6}))};
  cwApi=async()=>({subjects:[],lessons:[],submissions:[]});
  secureExamRequest=async(url,options)=>{if(url==='/student/graduation-project/topic'){window.chosen=JSON.parse(options.body).topic;project.group={id:'g',name:'المجموعة 2',topic:chosen,isLeader:true,memberProfiles:[{name:'سارة'}],submissions:[]};return {};}return url==='/student/graduation-project'?structuredClone(project):{exams:[]};};
  window.enter=stage=>{isGraduationProjectStageStudent=()=>stage;document.getElementById('loginScreen').style.display='none';document.getElementById('appScreen').style.display='block';configureAppTabs(['home','courses','grades','transcript','requests','policies','account','exams','schedule',...(stage?['graduation-project']:[])].map(id=>({id,label:id==='graduation-project'?'مشروع التخرج':id})));switchAppTab('home');};
 });
 // A project trainee who has not chosen yet.
 await page.evaluate(async()=>{setup('Q1-26',12);enter(true);await loadGraduationMeetingNotice();gpCloseMeetingNotice();});
 const note=page.locator('[data-project-choice-note]');assert.equal(await note.count(),1);assert(await page.evaluate(()=>document.body.classList.contains('cinema')));await shot('design-home-project');
 await note.getByRole('button').click();await page.locator('.gp-topic').first().waitFor();await shot('design-choice');
 const open=page.locator('.gp-topic button:not([disabled])');assert.equal(await open.count(),1);
 // The button must really be the thing under the finger, not covered by the bottom bar.
 await open.scrollIntoViewIfNeeded();await open.click({timeout:3000});await page.locator('.gp-team').waitFor();assert.equal(await page.evaluate(()=>chosen),'دليل التعزيز في البيئة الطبيعية');
 await page.evaluate(()=>gpSetTab('submission'));assert.equal(await page.locator('#graduationProjectFile').count(),1);assert(await page.locator('.gp-upload button').first().isVisible());await shot('design-submission');
 await page.evaluate(()=>switchAppTab('home'));assert.equal(await note.count(),0);
 // A new trainee sees the shared courses as their own, with the shared timetable.
 await page.evaluate(()=>{setup('Q1-27',0);dbData.schedule.weekly.a={batch:'Q3-26',subjectKey:'c3',subject:dbData.subjects.c3.name,semesterKey:'t1',day:'الأحد',timeStart:'18:00',timeEnd:'20:30'};graduationNoticeData=null;enter(false);});await shot('design-home-new');
 assert.match(await page.locator('#mainContent').innerText(),/التوحد/);
 for(const id of ['courses','schedule','grades','transcript','achievement','more','requests','account','exams','policies']){await page.evaluate(id=>SulukeraCinema.go(id),id);await page.waitForTimeout(60);const text=await page.evaluate(()=>document.getElementById('mainContent').innerText+document.getElementById('scheduleContent').innerText);assert(text.trim(),id);assert.doesNotMatch(text,/دفعة أخرى|undefined|NaN|راسب/,id);await shot('design-new-'+id);}
 await page.evaluate(()=>SulukeraCinema.go('schedule'));assert.match(await page.evaluate(()=>document.getElementById('scheduleContent').innerText+document.getElementById('mainContent').innerText),/التوحد/);
 assert.deepEqual(errors,[]);await browser.close();console.log('PASS project choice and new batch in the trainee design');
})().catch(error=>{console.error(error);process.exit(1);});
