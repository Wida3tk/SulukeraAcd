// Course grade page: recorded, lost and not-recorded marks stay apart, with the weights each course really has.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true}),page=await browser.newPage({viewport:{width:1280,height:820}}),errors=[];page.on('pageerror',error=>errors.push(error.message));
 page.on('console',m=>{if(/cinema fallback|^cinema /.test(m.text()))errors.push(m.text());});
 await page.route('**/*',route=>{const url=new URL(route.request().url());if(url.hostname==='app.test'){const file=path.resolve(url.pathname.slice(1));return fs.existsSync(file)?route.fulfill({body:fs.readFileSync(file),contentType:({'.js':'text/javascript','.css':'text/css','.png':'image/png','.woff2':'font/woff2'})[path.extname(file)]||'text/html'}):route.abort();}
  if(url.hostname==='www.gstatic.com')return route.fulfill({contentType:'text/javascript',body:'window.firebase=window.firebase||{initializeApp(){},auth(){return {currentUser:null,onAuthStateChanged(){}}},database(){return {ref(){return {on(){},off(){},once:async()=>({exists:()=>false,val:()=>null}),get:async()=>({exists:()=>false,val:()=>null})}}}}}'});return route.abort();});
 const at=time=>page.clock.setFixedTime(new Date(time));
 await at('2027-01-03T15:30:00Z');await page.goto('https://app.test/student.html',{waitUntil:'load'});
 await page.evaluate(()=>{
  const student={firstName:'سارة',midName:'أحمد',lastName:'المثال',id:'SUL-9002',batch:'T1',planType:'QBA',track:'QBA',accountStatus:'active'};
  settings.attend=3;settings.hw=settings.disc=6;settings.exam=40;
  const full=()=>Object.assign({studentKey:'s1',exam:36,examEntered:true},...[1,2,3,4].map(w=>({[`w${w}_attend`]:3,[`w${w}_attendEntered`]:true,[`w${w}_hw`]:6,[`w${w}_hwEntered`]:true,[`w${w}_disc`]:6,[`w${w}_discEntered`]:true})));
  dbData.students={s1:student};dbData.subjects={};dbData.grades={};dbData.semesters={};dbData.packages={};
  for(let i=1;i<=18;i++){const key='c'+i;dbData.subjects[key]={name:SulukeraPosters.names[i-1],courseKey:'course_'+String(i).padStart(2,'0'),batch:'T1',track:'QBA',...(i>12&&i<16?{lecturerUserId:'u1'}:{})};if(i<=12)dbData.grades['s1_'+key]={...full(),subjectKey:key};}
  window.requests=0;window.lessons=[];window.slots=[{day:'الأحد',timeStart:'18:00',timeEnd:'20:30',subject:SulukeraPosters.names[13],subjectKey:'c14',room:'https://zoom.example/x'}];window.exam=[];window.answers=[];
  cwApi=async()=>{requests++;return {subjects:[13,14,15].map(n=>({key:'c'+n,courseworkPeriod:'current',name:SulukeraPosters.names[n-1]})),lessons,submissions:[]};};
  secureExamRequest=async p=>p.startsWith('/inquiries')?{inquiries:answers}:{};getStudentScheduleSlots=()=>slots;getStudentExamSchedules=()=>exam;
  Object.assign(dbData.grades.s1_c12,{exam:33,secureExamScore20:16.5,w2_hw:4.5,w3_attend:0,w3_attendNote:'لم تحضر <b>المحاضرة</b>',w4_hw:0,w4_hwNote:'لم يُسلّم الواجب'});
  const old={studentKey:'s1',subjectKey:'c1',exam:36,examEntered:true};for(const w of [1,2,3,4])for(const f of ['attend','hw','disc']){old[`w${w}_${f}`]=5;old[`w${w}_${f}Entered`]=true;}dbData.grades.s1_c1=old;
  dbData.grades.s1_c13={studentKey:'s1',subjectKey:'c13',w1_attend:3,w1_attendEntered:true,w1_hw:6,w1_hwEntered:true,w1_disc:6,w1_discEntered:true,w2_attend:0,w2_attendProvisional:true,w2_hw:5,w2_hwEntered:true};
  dbData.grades.s1_c2={studentKey:'s1',subjectKey:'c2',exam:10,examEntered:true};for(const w of [1,2,3,4])for(const f of ['attend','hw','disc']){dbData.grades.s1_c2[`w${w}_${f}`]=3;dbData.grades.s1_c2[`w${w}_${f}Entered`]=true;}
  settings.attend=settings.hw=settings.disc=5;
  window.start=tabs=>{currentUser={role:'student',fbKey:'s1',data:student};document.getElementById('loginScreen').style.display='none';document.getElementById('appScreen').style.display='block';configureAppTabs(tabs.map(id=>({id,label:id})));switchAppTab(tabs[0]);};
  window.academic=['home','courses','grades','transcript','requests','policies','account','exams','schedule'];
  window.bar=()=>document.getElementById('cinNow').innerText.replace(/\s+/g,' ').trim();
  window.menu=()=>[...document.querySelectorAll('#cinNav button span')].map(x=>x.textContent);
  start(academic);
 });
 await page.waitForTimeout(150);
 const show=async key=>page.evaluate(async key=>{SulukeraCinema.go('home');SulukeraCinema.grade(key);await new Promise(r=>setTimeout(r,80));const q=s=>[...document.querySelectorAll(s)].map(n=>n.textContent.replace(/\s+/g,' ').trim()),flex=[...document.querySelectorAll('.cin-page>.cin-tally i')].map(n=>(n.className||'got')+Number(n.style.flexGrow));
  return {total:q('.cin-mark-total')[0],state:q('.cin-mark-head .cin-sub')[0],parts:q('.cin-parts dd'),rows:q('.cin-marks tbody tr'),low:document.querySelectorAll('.cin-marks .is-low').length,flex,sum:[...document.querySelectorAll('.cin-page>.cin-tally i')].reduce((t,n)=>t+Number(n.style.flexGrow),0),injected:document.querySelectorAll('.cin-marks b').length,label:document.querySelector('.cin-page>.cin-tally').getAttribute('aria-label'),place:document.querySelector('#cinNav [aria-current] span').textContent};},key);
 // Complete course with the 3/6/6 weights (no lessons attached, so they are read from the grades themselves).
 const full=await show('c12');console.log(JSON.stringify(full));
 assert.match(full.total,/^83 ?من 100$/);assert.deepEqual(full.parts,['9 من 12','16.5 من 24','24 من 24','33 من 40','في الاختبار 16.5 من 20']);assert.equal(full.sum,100);assert.equal(full.injected,0);assert.equal(full.low,3);assert(full.rows.includes('الحضور: لم تحضر <b>المحاضرة</b>')&&full.rows.includes('الواجب: لم يُسلّم الواجب'));assert.equal(full.place,'درجاتي');
 await page.evaluate(()=>{dbData.grades.s1_c12.w3_attendNote='لم تحضر المحاضرة';});await show('c12');
 await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(150);await page.screenshot({path:'.tools/built-mark.png',fullPage:true});
 // The strip is really visible: every piece has height, colour and a width in proportion to its marks.
 const strip=await page.evaluate(()=>[...document.querySelectorAll('.cin-page>.cin-tally i')].map(n=>{const r=n.getBoundingClientRect(),c=getComputedStyle(n);return {w:Math.round(r.width),h:Math.round(r.height),grow:Number(c.flexGrow),d:c.display,bg:c.backgroundColor,p:getComputedStyle(n.parentElement).display};}));
 assert(strip.every(i=>i.h>=20&&i.bg!=='rgba(0, 0, 0, 0)'&&Math.abs(i.w/strip[0].w-i.grow/strip[0].grow)<.15),'strip visible');
 // Older course with equal weights, and a failed one.
 const old=await show('c1');assert.deepEqual(old.parts,['20 من 20','20 من 20','20 من 20','36 من 40']);assert.equal(old.low,0);assert.equal(old.sum,100);
 const fail=await show('c2');assert.match(fail.total,/^46 ?من 100$/);assert.equal(await page.evaluate(()=>!!document.querySelector('.cin-mark-head .is-low')),true);
 // Running course: provisional absence and missing marks are "not recorded", never zero, and do not count against the trainee.
 await page.evaluate(()=>{lessons=[1,2].map(week=>({id:'l'+week,subject_key:'c13',week,status:'published',opens_at:'2027-01-03T00:00:00Z',closes_at:'2027-01-20T00:00:00Z',attendanceMax:3,homeworkMax:6,discussionMax:6,recordedGrades:week===1?{attend:3,hw:6,disc:6}:{hw:5},questions:[]}));start(academic);});await page.waitForTimeout(150);
 const live=await show('c13');console.log(JSON.stringify(live));
 assert.match(live.total,/^20 ?من 21 مرصودة$/);assert.match(live.state,/لم يكتمل الرصد/);assert.deepEqual(live.parts,['3 من 3','11 من 12','6 من 6','لم يُرصد']);assert.equal(live.rows[2],'الثالثلم يُرصدلم يُرصدلم يُرصد');assert.match(live.rows[1],/^الثانيلم يُرصد5 من 6لم يُرصد5 من 6$/);assert.equal(live.sum,100);assert.equal(live.label,'20 من 21 مرصودة، والمجموع الكامل 100');
 // Not started, back to the list, the menu always opens the list, and the course page shows the same details.
 const none=await show('c14');assert.equal(none.total,'—');assert.deepEqual(none.parts,Array(4).fill('لم يُرصد'));
 const back=await page.evaluate(async()=>{document.querySelector('.cin-crumb').click();const a=document.querySelectorAll('.cin-grade').length;document.querySelector('.cin-grade').click();const b=!!document.querySelector('.cin-mark-head');SulukeraCinema.go('grades');await new Promise(r=>setTimeout(r,80));const c=document.querySelectorAll('.cin-grade').length;SulukeraCinema.course('c13');await new Promise(r=>setTimeout(r,120));return {a,b,c,inCourse:!!document.querySelector('.cin-cols .cin-marks'),wide:document.documentElement.scrollWidth<=innerWidth};});
 assert.deepEqual(back,{a:15,b:true,c:15,inCourse:true,wide:true});
 await page.evaluate(()=>SulukeraCinema.go('grades'));await page.waitForTimeout(100);assert(await page.evaluate(()=>[...document.querySelectorAll('.cin-grade .cin-tally i')].every(n=>n.getBoundingClientRect().height>=7)),'list strip visible');await page.screenshot({path:'.tools/built-mark-list.png'});
 for(const [theme,width] of [['day',390],['night',390],['day',340]]){await page.setViewportSize({width,height:844});await page.evaluate(t=>{document.documentElement.dataset.theme=t;},theme);await show(theme==='night'?'c12':'c13');await page.evaluate(()=>scrollTo(0,0));await page.waitForTimeout(80);
  assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.cin-page *')].filter(n=>{const r=n.getBoundingClientRect();return !n.closest('svg')&&(r.left<-1||r.right>innerWidth+1);}).map(n=>n.tagName+'.'+n.className).concat(document.documentElement.scrollWidth>innerWidth?'page':[])),[],'fit '+width);
  if(width===390)await page.screenshot({path:`.tools/built-mark-${theme}.png`});}
 assert.deepEqual(errors,[]);await browser.close();console.log('PASS trainee marks');
})().catch(error=>{console.error(error);process.exit(1);});
