// Transcript: average of completed courses only, live grades included, and a clean printed sheet in both themes.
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
  ['2026-03-15','2026-05-31','2026-08-23','2026-10-04','2027-01-03','2027-03-14'].forEach((startDate,i)=>{dbData.semesters['t'+i]={startDate,endDate:'2027-12-31',batches:['T1'],subjects:[1,2,3].map(n=>'c'+(i*3+n))};});
  start(academic);
 });
 await page.evaluate(()=>{lessons=[{id:'l1',subject_key:'c14',week:1,status:'published',opens_at:'2027-01-03T00:00:00Z',closes_at:'2027-01-20T00:00:00Z',attendanceMax:3,homeworkMax:6,discussionMax:6,recordedGrades:{hw:6},questions:[]}];dbData.students.s1.firstName='سارة <i>';getLecturerName=id=>id?'المحاضر <b>':'—';start(academic);SulukeraCinema.go('transcript');});await page.waitForTimeout(150);
 const read=()=>page.evaluate(()=>{const q=s=>[...document.querySelectorAll(s)].map(n=>n.textContent.replace(/\s+/g,' ').trim());return {sum:q('.cin-doc-sum dd'),terms:q('.cin-doc-term caption'),rows:q('.cin-doc-term tbody tr'),low:q('.cin-doc-term .is-low'),injected:document.querySelectorAll('.cin-doc-facts i,.cin-doc-term b').length,place:document.querySelector('#cinSub [aria-current]').textContent};});
 const d=await read();console.log(JSON.stringify(d));
 // 10 courses at 96, one at 46 and one at 83: the three running courses are listed but never lower the average.
 assert.deepEqual(d.sum,['90.8 من 100','12 من 18','11']);assert.deepEqual(d.terms,['الفصل الأول','الفصل الثاني','الفصل الثالث','الفصل الرابع','الفصل الخامس']);assert.equal(d.rows.length,15);assert.equal(d.injected,0);assert.equal(d.place,'كشف الدرجات');
 assert.deepEqual(d.low,['تعثر']);assert(d.rows.some(x=>/46—تعثر$/.test(x)),'no letter beside a fail');assert.equal(d.rows.filter(x=>/——لم يكتمل الرصد$/.test(x)).length,2,'grades from the live coursework count as recorded');
 // Dates come from the trainee's own term; other cohorts' terms are never guessed, and the end is the Thursday of week five.
 assert(d.rows.every(x=>/[A-Z]/.test(x)&&/15(—|\d+)/.test(x)),'English name and hours on every row');assert(d.rows.some(x=>/إدارة السلوك التنظيمي.*Organizational Behavior Management ?من 3 يناير 2027 إلى 4 فبراير 2027 ?15/.test(x)),'term dates');
 assert.deepEqual(await page.evaluate(()=>{const keep=dbData.semesters,r=(semesters,subject={})=>{dbData.semesters=semesters;const x=getStudentCourseRecord({key:'k',name:'مقرر',...subject});return x.start+'|'+x.end;};const s=(startDate,...batches)=>({startDate,batches,subjects:['k']});
  const out=[r({a:s('2026-10-04','T1'),b:s('2027-01-03','T9')}),r({a:s('2026-10-04','T8'),b:s('2027-01-03','T9')}),r({}),r({},{startDate:'2026-08-24'}),r({a:s('2026-10-04','T1'),b:s('2027-03-14','T1')})];dbData.semesters=keep;return out;}),['2026-10-04|2026-11-05','|','|','2026-08-24|2026-09-24','2026-10-04|2026-11-05']);
 // The export reads the same grades, and leaving the page stops a late redraw.
 assert.equal(await page.evaluate(async()=>{let csv='';const B=Blob;Blob=function(p,o){csv=p.join('');return new B(p,o);};const c=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=()=>{};exportStudentTranscriptCsv();HTMLAnchorElement.prototype.click=c;Blob=B;return csv.split('\n').filter(l=>/,96,/.test(l)).length;}),10);
 await page.evaluate(()=>{dbData.students.s1.firstName='سارة';getLecturerName=id=>id?'محاضر المقرر':'—';SulukeraCinema.go('transcript');});await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(150);await page.screenshot({path:'.tools/built-doc.png',fullPage:true});
 for(const theme of ['night','day']){await page.evaluate(t=>{document.documentElement.dataset.theme=t;},theme);await page.emulateMedia({media:'print'});
  const paper=await page.evaluate(()=>({text:getComputedStyle(document.querySelector('.cin-doc-term td')).color,bg:getComputedStyle(document.body).backgroundColor,shown:['.topbar','#cinNav','#cinSub','#cinNow','.cin-doc-tools'].filter(s=>document.querySelector(s)?.offsetParent),logo:document.querySelector('.cin-doc-head img').getBoundingClientRect().height}));
  assert.deepEqual(paper,{text:'rgb(10, 19, 48)',bg:'rgb(255, 255, 255)',shown:[],logo:30},theme+' print');
  if(theme==='day'){await page.evaluate(()=>{const t=[...document.querySelectorAll('.cin-doc-term')].at(-1);t.after(t.cloneNode(true));});await page.setViewportSize({width:688,height:1016});await page.screenshot({path:'.tools/built-doc-print.png',fullPage:true});await page.setViewportSize({width:1280,height:820});const pdf=await page.pdf({path:'.tools/built-doc.pdf',format:'A4',printBackground:true,margin:{top:'14mm',bottom:'14mm',left:'14mm',right:'14mm'}});assert.equal((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length,1,'one printed page');}
  await page.emulateMedia({media:'screen'});}
 await page.evaluate(()=>SulukeraCinema.go('transcript'));
 for(const width of [390,340]){await page.setViewportSize({width,height:844});await page.waitForTimeout(80);assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.cin-page *')].filter(n=>{const r=n.getBoundingClientRect();return r.left<-1||r.right>innerWidth+1;}).map(n=>n.tagName+'.'+n.className).concat(document.documentElement.scrollWidth>innerWidth?'page':[])),[],'fit '+width);if(width===390)await page.screenshot({path:'.tools/built-doc-mobile.png'});}
 assert.deepEqual(errors,[]);await browser.close();console.log('PASS trainee transcript');
})().catch(error=>{console.error(error);process.exit(1);});
