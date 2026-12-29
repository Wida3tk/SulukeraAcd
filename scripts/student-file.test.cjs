const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true}),page=await browser.newPage({viewport:{width:1360,height:950}});
 await page.route('**/*',route=>{const url=new URL(route.request().url());if(url.hostname==='admin.test'){const file=path.resolve(url.pathname==='/'?'index.html':url.pathname.slice(1));return fs.existsSync(file)?route.fulfill({body:fs.readFileSync(file),contentType:file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html'}):route.abort();}
  if(url.hostname==='www.gstatic.com')return route.fulfill({contentType:'text/javascript',body:'window.firebase=window.firebase||{initializeApp(){},auth(){return {currentUser:null}},database(){return {ref(){return {on(){},off(){},get:async()=>({exists:()=>false,val:()=>null})}}}}}'});return route.abort();});
 await page.goto('https://admin.test/',{waitUntil:'load'});
await page.evaluate(()=>{
  getCurrentAcademicDateIso=()=>'2026-12-29';
  currentUser={role:'admin',name:'فريق الإدارة',username:'fixture'};settings={attend:3,hw:6,disc:6,exam:40,gradeA:85,gradeB:70,gradeC:60,gradeFail:80};
  const person=(key,plan,extra={})=>({_fbKey:key,id:'SUL-900',firstName:'طالبة',midName:'',lastName:'تجريبية',batch:'T1',planType:plan,track:plan,program:'تحليل السلوك التطبيقي',phone:'00966501234567',email:'',regDate:'2026-09-12',accountStatus:'active',installments:[{label:'قسط 1',amount:0,status:'pending'}],...extra});
  students=[person('s1','QASP-S',{notes:'تفضل التواصل مساءً'}),person('s2','QBA'),person('s3','QASP-S',{accountStatus:'withdrawn',withdrawnAt:'2026-11-01'})];
  programsData=[{id:'p',name:'برنامج',tracks:[{id:'a',name:'QBA',batches:[{id:'b1',name:'T1',year:2026}]},{id:'c',name:'QASP-S',batches:[{id:'b2',name:'T1',year:2026,startDate:'2026-08-23'}]}]}];
  graduatesAdmin.keys=new Set();graduatesAdmin.projects=[];
  // The cohort took term two first and takes term one in January, as Q3-26 does.
  const course=(n,who)=>({_fbKey:'c'+n,idx:n-1,courseKey:'course_'+String(n).padStart(2,'0'),name:'مقرر رقم '+n,batch:'T1',students:who});
  subjects=Array.from({length:18},(_,i)=>course(i+1,i<12?[0,1,2]:[1]));
  const term=(startDate,endDate,...n)=>({batches:['T1'],startDate,endDate,subjects:n.map(x=>'c'+x)});
  semestersData={aug:term('2026-08-23','2026-09-24',4,5,6),oct:term('2026-10-04','2026-11-05',7,8,9),nov:term('2026-11-15','2026-12-17',10,11,12),jan:term('2027-01-03','2027-02-04',1,2,3)};
  const full=exam=>Object.assign({exam,examEntered:true},...[1,2,3,4].map(w=>({[`w${w}_attend`]:3,[`w${w}_attendEntered`]:true,[`w${w}_hw`]:6,[`w${w}_hwEntered`]:true,[`w${w}_disc`]:6,[`w${w}_discEntered`]:true})));
  window.full=full;const missing=full(30);delete missing.exam;delete missing.examEntered;missing.w2_hw=null;missing.w2_hwEntered=false;missing.w1_hwNote='سلمته متأخرًا';
  grades=Object.fromEntries(subjects.map((_,i)=>[i,i>=3&&i<12?{0:full(36),1:full(36)}:{}]));grades[7][0]=full(10);grades[10][0]=missing;
  studentRequestsData=[{_fbKey:'r1',studentKey:'s1',type:'leave',title:'<img src=x onerror=window.hacked=1>',status:'pending',createdAt:'2026-12-01'},{_fbKey:'r2',studentKey:'s1',type:'leave',title:'قديم',status:'closed',createdAt:'2026-11-01'}];
  document.getElementById('loginScreen').style.display='none';document.getElementById('appShell').style.display='block';renderNav();openStudentProfile(0);
 });
 const text=await page.locator('#studentProfileContent').innerText(),figures=()=>page.locator('.sf-figures dd').allInnerTexts();
 // Seven courses at 96 and one at 70 are complete; unfinished courses must not pull the average down to zero.
 assert.deepEqual(await figures(),['23 أغسطس 2026','أبريل 2027','93','7 من 12']);
 assert.deepEqual(await page.locator('.sf-path li').evaluateAll(items=>items.map(item=>item.className.slice(3)+':'+item.querySelector('strong,button').textContent)),['pass:البداية','pass:الفصل الثاني','fail:الفصل الثالث','missing:الفصل الرابع','next:الفصل الأول','next:مشروع التخرج','next:التخرج'],'the path follows the calendar');
 assert.match(text,/مشروط بإكمال النواقص/);assert.match(text,/مقرر رقم 11: ينقصه واجب الأسبوع الثاني، الاختبار النهائي/);assert.match(text,/لم يجتز مقرر رقم 8 \(70 من 100\)/);assert.match(text,/\+966 50 123 4567/);
 assert.match(text,/تفضل التواصل مساءً/);assert.match(text,/سلمته متأخرًا/);
 assert.equal(await page.locator('.sf-alerts li').count(),4,'a closed request is not an open item');assert.equal(await page.evaluate(()=>window.hacked),undefined);
 const logic=await page.evaluate(()=>{
  const checks=(student,states,project)=>studentCertificateChecks(student,states.map(state=>({state})),project).map(item=>item.ok),pay=(paymentPlan,extra={})=>({financeSnapshot:{paymentPlan,totalAmount:100,paidAmount:100,...extra}}),qba=studentFileModel(1).journey,undated=studentFileModel(1).courses.slice(12).map(c=>c.state);
  const out={qba:qba.expected,forecast:qba.steps.map(s=>[s.number,s.start,!!s.forecast]),undated,withdrawn:studentFileModel(2).journey.expected,
   types:['سداد كامل مقدم','أقساط','دفعة مقدمة و3 أقساط','full','installments',''].map(plan=>studentPaymentType(pay(plan))),placeholder:studentPaymentType(students[0]),
   full:checks(pay('سداد كامل مقدم'),['pass'],'done'),owing:checks(pay('سداد كامل مقدم',{paidAmount:40}),['pass'],'done'),parts:checks(pay('أقساط'),['pass'],'done'),cleared:checks(pay('أقساط',{clearanceStatus:'issued'}),['pass'],'done'),unknown:checks(students[0],['pass'],'done'),early:checks(pay('full'),['pass','missing'],'current')};
  semestersData.mar={batches:['T1'],startDate:'2027-03-21',endDate:'2027-04-22',subjects:['c13']};out.replaced=studentFileNextSlot('2027-02-04').start;out.after=studentFileNextSlot('2027-04-22').start;delete semestersData.mar;
  graduatesAdmin.projects=[{project:{status:'completed'},students:[{student_key:'s1',eligible:1}]}];renderStudentProfile(0);out.graduate=document.querySelectorAll('.sf-figures dd')[1].textContent;graduatesAdmin.projects=[];renderStudentProfile(0);return out;
 });
 assert.deepEqual(logic.undated,Array(6).fill('next'),'a course nobody took yet is not incomplete');
 assert.deepEqual(logic.forecast,[[2,'2026-08-23',false],[3,'2026-10-04',false],[4,'2026-11-15',false],[1,'2027-01-03',false],[5,'2027-03-14',true],[6,'2027-04-25',true]]);
 assert.equal(logic.qba,'2027-07-08');assert.equal(logic.withdrawn,'');assert.equal(logic.replaced,'2027-03-21','a real term replaces the estimate');assert.equal(logic.after,'2027-05-02');assert.equal(logic.graduate,'متخرج');
 assert.deepEqual(logic.types,['full','installments','installments','full','installments','']);assert.equal(logic.placeholder,'','a placeholder instalment proves nothing');
 assert.deepEqual([logic.full,logic.owing,logic.parts,logic.cleared,logic.unknown,logic.early],[[true,true,true],[true,true,false],[true,true,false],[true,true,true],[true,true,false],[false,false,true]]);
 // The cohort date is saved on every track that carries the cohort and survives other program saves.
 const saved=await page.evaluate(async()=>{let data;const real=fbRef;fbRef=path=>path==='programs'?{set:async value=>{data=value;}}:real(path);openCohortDates('T1');const input=document.querySelector('#batchesList input[type=date]');const track=document.getElementById('batchTrackFilter').value;input.value='2026-09-01';await saveCohortStartDate(0,0,0,input);const dates=[data.p.tracks.a.batches.b1.startDate,data.p.tracks.c.batches.b2.startDate];programsData[0].tracks.forEach(t=>{t.batches[0].startDate='2026-08-23';});fbRef=real;openStudentProfile(0);return {track,dates};});
 assert.deepEqual(saved,{track:'0_0',dates:['2026-09-01','2026-09-01']});
 await page.locator('.sf-course summary').first().click();assert.equal(await page.locator('.sf-course[open] tfoot td').innerText(),'36');await page.locator('.sf-course summary').first().click();
 await page.evaluate(()=>{studentRequestsData[0].title='طلب إجازة أسبوع';renderStudentProfile(0);document.getElementById('toast')?.remove();});
 fs.mkdirSync('.tools',{recursive:true});await page.setViewportSize({width:1440,height:1950});await page.evaluate(()=>{renderNav();document.querySelectorAll('*').forEach(node=>{if(node.scrollTop)node.scrollTop=0;});scrollTo(0,0);});await page.waitForTimeout(300);await page.screenshot({path:'.tools/student-file-desktop.png'});
 await page.setViewportSize({width:390,height:844});assert(await page.evaluate(()=>{const box=document.querySelector('.sf-page').getBoundingClientRect();return box.left>=0&&box.right<=innerWidth&&[...document.querySelectorAll('.sf-page *')].every(node=>{const r=node.getBoundingClientRect();return !r.width||r.left>=-1;});}),'mobile overflow');
 await page.setViewportSize({width:390,height:3600});await page.waitForTimeout(400);await page.screenshot({path:'.tools/student-file-mobile.png',clip:{x:0,y:0,width:390,height:1700}});
 // Trainee cards show the same journey and average as the file.
 await page.setViewportSize({width:1360,height:760});
 const cards=await page.evaluate(()=>{
  const keep=students[1];students[1]={...keep,firstName:'<b>طالبة</b>'};graduatesAdmin.keys=new Set();navTo('cards',null);
  const read=()=>[...document.querySelectorAll('.sc')].map(card=>({need:card.classList.contains('is-need'),average:card.querySelector('.sc-average b')?.textContent,windows:[...card.querySelectorAll('.sc-windows i')].map(i=>i.className.slice(3)).join(' '),groups:card.querySelectorAll('.sc-windows>span').length,status:[...card.querySelectorAll('.sc-status>*')].map(x=>x.textContent)})),out={active:read(),injected:document.querySelectorAll('.sc strong b').length};
  students[1]=keep;graduatesAdmin.projects=[{project:{status:'completed'},students:[{student_key:'s2',eligible:1}]}];out.graduate=studentCard(1).includes('متخرج');graduatesAdmin.projects=[];
  document.getElementById('cardStatusFilter').value='inactive';renderCards('all');out.inactive=read().map(card=>card.status[0]);document.getElementById('cardStatusFilter').value='active';renderCards('all');return out;});
 assert.deepEqual(cards.active[0],{need:true,average:'93',windows:'pass pass pass pass fail pass pass missing pass next next next',groups:6,status:['مقرران غير مكتملين','مقرر رقم 8، مقرر رقم 11']});
 assert.deepEqual([cards.active[1].need,cards.active[1].average,cards.active[1].status],[false,'96',['يبدأ الفصل الأول 3 يناير','التخرج المتوقع يوليو 2027']]);
 assert.deepEqual([cards.active.length,cards.injected,cards.graduate,cards.inactive.length],[2,0,true,1]);
 await page.screenshot({path:'.tools/trainee-cards.png'});await page.setViewportSize({width:390,height:844});assert(await page.evaluate(()=>[...document.querySelectorAll('.sc,.sc *')].every(node=>{const r=node.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth;})),'cards mobile overflow');await page.screenshot({path:'.tools/trainee-cards-mobile.png'});
 await page.setViewportSize({width:1360,height:950});await page.locator('.sc').first().click();assert.equal(await page.locator('.sf-page').count(),1,'a card opens the file');
 await page.evaluate(()=>{openStudentGradesPanel(0);});
 await page.evaluate(()=>{currentUser={role:'finance',name:'مالية',username:'f'};renderStudentProfile(0);});assert.equal(await page.locator('#studentFileFinance').getAttribute('open'),'');assert.equal(await page.getByRole('button',{name:'تعديل درجات المقرر'}).count(),0);
 await page.evaluate(()=>{currentUser={role:'student',name:'طالبة',username:'s'};renderStudentProfile(0);});assert.equal(await page.locator('.sf-path,.sf-checks').count(),0);assert.doesNotMatch(await page.locator('#studentProfileContent').innerText(),/التخرج المتوقع|نوع السداد|تفضل التواصل/);
 await browser.close();console.log('PASS student file: journey order, start and expected graduation, certificate conditions, honest average, notes, escaping, roles, mobile');
})().catch(error=>{console.error(error);process.exit(1)});
