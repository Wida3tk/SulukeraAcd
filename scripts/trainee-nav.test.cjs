// Trainee navigation: every page has one place, the stage decides the extra place, and the "now" strip shows only what is near, without extra requests.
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
  window.start=tabs=>{currentUser={role:'student',fbKey:'s1',data:student};document.getElementById('loginScreen').style.display='none';document.getElementById('appScreen').style.display='block';configureAppTabs(tabs.map(id=>({id,label:id})));switchAppTab(tabs[0]);};
  window.academic=['home','courses','grades','transcript','requests','policies','account','exams','schedule'];
  window.bar=()=>document.getElementById('cinNow').innerText.replace(/\s+/g,' ').trim();
  window.menu=()=>[...document.querySelectorAll('#cinNav button span')].map(x=>x.textContent);
  start(academic);
 });
 await page.waitForTimeout(200);
 // Every page is reachable from its place, stays inside the new design, and highlights exactly one place and one section.
 const seen=await page.evaluate(async()=>{const out=[];for(const place of document.querySelectorAll('#cinNav button')){place.click();await new Promise(r=>setTimeout(r,30));const subs=[...document.querySelectorAll('#cinSub button')].map(b=>b.textContent);out.push([place.querySelector('span').textContent,...subs]);
  for(let i=0;i<subs.length;i++){document.querySelectorAll('#cinSub button')[i].click();await new Promise(r=>setTimeout(r,30));if(document.querySelectorAll('#cinNav [aria-current]').length!==1||document.querySelectorAll('#cinSub [aria-current]').length!==1||!document.body.classList.contains('cinema')||!(document.getElementById('mainContent').innerText+document.getElementById('scheduleContent').innerText).trim())out.push('BROKEN '+subs[i]);}}return out;});
 assert.deepEqual(seen,[['الرئيسية'],['دراستي','المقررات','الجدول','الاختبارات'],['درجاتي','الدرجات','كشف الدرجات','إنجازي'],['المرشد','طلباتي','السياسات'],['حسابي']]);
 // Home greets by name, batch and licence; courses open per term; the calendar is visible and answers a tap; the account holds the data.
 const pages=await page.evaluate(async()=>{const out={},text=()=>document.getElementById('mainContent').innerText;SulukeraCinema.go('home');out.home=text();SulukeraCinema.go('courses');await new Promise(r=>setTimeout(r,80));out.terms=document.querySelectorAll('.cin-term').length;out.open=document.querySelectorAll('.cin-term[open]').length;SulukeraCinema.go('schedule');out.days=document.querySelectorAll('.cin-month-grid button').length;const before=document.querySelector('.cin-month h2').textContent;SulukeraCinema.month(1);out.moved=before!==document.querySelector('.cin-month h2').textContent;SulukeraCinema.month(-1);SulukeraCinema.day('2027-01-10');out.day=document.querySelector('.cin-month-info').innerText;SulukeraCinema.go('more');out.me=text();return out;});
 assert.match(pages.home,/سارة المثال/);assert.match(pages.home,/T1/);assert.match(pages.home,/QBA/);assert.deepEqual([pages.terms,pages.open,pages.days,pages.moved],[6,1,31,true]);assert.match(pages.day,/10 يناير/);assert.match(pages.me,/SUL-9002/);assert.match(pages.me,/12 من 18/);
 // The home week: live lecture with its link, next week once this one is over, exams in their own week, and nothing for a trainee without lectures.
 const week=()=>page.evaluate(()=>{SulukeraCinema.go('home');return [...document.querySelectorAll('.cin-day')].map(d=>d.innerText.replace(/\s+/g,' ').trim());});
 await page.evaluate(()=>{window.kept=slots;slots=[{...slots[0],lecturer:'أ. مثال',termStartDate:'2027-01-03',termEndDate:'2027-01-28'}];});
 let days=await week();assert.equal(days.length,5);assert.match(days[0],/^الأحد 3 يناير إدارة السلوك التنظيمي مباشر الآن أ\. مثال دخول المحاضرة$/);assert.match(days[1],/لا محاضرات/);
 await at('2027-01-05T08:00:00Z');assert.match((await week())[0],/^الأحد 10 يناير/);
 await at('2027-01-29T08:00:00Z');await page.evaluate(()=>{exam=[{key:'e',subjectKey:'c13',subjectName:'مقرر',date:'2027-02-05',startTime:'16:00',endTime:'18:00'}];});days=await week();assert.equal(days.length,6);assert.match(days[5],/^الجمعة 5 فبراير اختبار مقرر/);
 await page.evaluate(()=>{exam=[];slots=[];});assert.deepEqual(await week(),[]);await at('2027-01-03T15:30:00Z');await page.evaluate(()=>{slots=kept;SulukeraCinema.go('home');});
 // The strip: live lecture, not repeated on home or on the page it points to.
 const strip=async(id)=>page.evaluate(async id=>{SulukeraCinema.go(id);await new Promise(r=>setTimeout(r,30));return bar();},id);
 assert.match(await strip('grades'),/إدارة السلوك التنظيمي المحاضرة مباشرة الآن دخول/);assert.equal(await strip('home'),'');assert.equal(await strip('schedule'),'');
 fs.mkdirSync('.tools',{recursive:true});await strip('courses');await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(200);await page.screenshot({path:'.tools/built-study.png'});
 await strip('grades');await page.screenshot({path:'.tools/built-grades.png'});
 // An exam today comes before a later lecture; a quiet day shows nothing; homework appears in its last two days.
 await at('2027-01-03T08:00:00Z');await page.evaluate(()=>{exam=[{key:'e',subjectKey:'c13',subjectName:'مقرر',date:'2027-01-03',startTime:'16:00',endTime:'18:00'}];});assert.match(await strip('grades'),/^اختبار مقرر اليوم/);
 await page.evaluate(()=>{exam=[];});assert.match(await strip('grades'),/محاضرتك اليوم/);
 await at('2027-01-05T08:00:00Z');assert.equal(await strip('grades'),'');
 await page.evaluate(()=>{const lesson=(id,closes)=>({id,subject_key:'c13',week:1,status:'published',opens_at:'2027-01-03T00:00:00Z',closes_at:closes,homeworkMax:6,recordedGrades:{},questions:[]});cwStudentLessonOpen=l=>Date.now()<Date.parse(l.closes_at);lessons=[lesson('late','2027-01-20T00:00:00Z'),lesson('soon','2027-01-06T20:00:00Z')];answers=[{id:'q',question:'سؤال',subjectKey:'c13',subjectName:'مقرر',kind:'content',askedAt:'2027-01-04T00:00:00Z',answered:true,unread:true,reply:'رد',repliedAt:'2027-01-05T00:00:00Z'}];});
 await page.evaluate(()=>{cwStudentCoursesMarkup;});await page.evaluate(async()=>{start(academic);await new Promise(r=>setTimeout(r,120));});
 assert.match(await strip('transcript'),/واجب المحاضرة 1 .*حل الواجب/);
 assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('#cinNav em')].map(x=>x.closest('button').innerText.replace(/\s+/g,' ').trim()+'|'+x.getAttribute('aria-label'))),['دراستي 2|واجبان مفتوحان']);
 // Moving around and redrawing the strip never loads anything by itself.
 assert.equal(await page.evaluate(async()=>{const before=requests;for(const id of ['transcript','policies','account','more','transcript'])SulukeraCinema.go(id);await new Promise(r=>setTimeout(r,60));return requests-before;}),0);
 // Stages: project, Ethraa member, and the professional programme.
 const stages=await page.evaluate(async()=>{const out={};start([...academic,'graduation-project']);out.project=menu();SulukeraCinema.join({id:'ethraa',label:'إثراء'});out.member=menu();SulukeraCinema.go('courses');out.memberStudy=[...document.querySelectorAll('#cinSub button')].map(b=>b.textContent);start([...academic,'something-new']);SulukeraCinema.go('more');out.unknown=[...document.querySelectorAll('#cinSub button')].map(b=>b.textContent);return out;});
 assert.deepEqual(stages.project,['الرئيسية','المشروع','دراستي','درجاتي','المرشد','حسابي']);assert.deepEqual(stages.member,['الرئيسية','إثراء','دراستي','درجاتي','المرشد','حسابي']);assert.equal(stages.memberStudy.at(-1),'مشروع التخرج');assert.equal(stages.unknown.at(-1),'something-new');
 // Phone: six places and the strip fit the smallest screen; an exam attempt hides them all.
 await page.setViewportSize({width:360,height:740});await page.evaluate(()=>{start([...academic,'graduation-project']);SulukeraCinema.go('grades');});await page.waitForTimeout(200);
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('#cinNav button,#cinNav span,#cinNow,#cinNow *,#cinSub button')].every(n=>{const r=n.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&(!n.matches('#cinNav button,#cinSub button')||r.height>=44);})),'mobile fit');
 await page.screenshot({path:'.tools/built-mobile.png'});await page.evaluate(()=>SulukeraCinema.go('courses'));await page.waitForTimeout(100);await page.screenshot({path:'.tools/built-mobile-study.png'});
 assert.deepEqual(await page.evaluate(()=>{document.getElementById('mainContent').innerHTML='<div id="secureAttemptPanel"></div>';return ['cinNav','cinSub','cinNow'].map(id=>getComputedStyle(document.getElementById(id)).display);}),['none','none','none']);
 // Professional programme trainees keep the previous interface.
 assert.deepEqual(await page.evaluate(()=>{renderStudentProfessionalProgram=()=>{};document.getElementById('appTabs').style.display='block';start(['professional','professional-guide','exams','requests','account']);return [document.body.classList.contains('cinema'),!!document.getElementById('cinNav'),getComputedStyle(document.getElementById('appTabs')).display!=='none'];}),[false,false,true]);
 assert.deepEqual(errors,[]);await browser.close();console.log('PASS trainee navigation');
})().catch(error=>{console.error(error);process.exit(1);});
