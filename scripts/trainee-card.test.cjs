// The trainee's own card: lit windows are passed courses only, the count matches the tower, both appearances, mobile.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true}),page=await browser.newPage({viewport:{width:1200,height:800}}),errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',route=>{const url=new URL(route.request().url());if(url.hostname==='app.test'){const file=path.resolve(url.pathname.slice(1));return fs.existsSync(file)?route.fulfill({body:fs.readFileSync(file),contentType:({'.js':'text/javascript','.css':'text/css','.png':'image/png','.woff2':'font/woff2'})[path.extname(file)]||'text/html'}):route.abort();}
  if(url.hostname==='www.gstatic.com')return route.fulfill({contentType:'text/javascript',body:'window.firebase=window.firebase||{initializeApp(){},auth(){return {currentUser:null,onAuthStateChanged(){}}},database(){return {ref(){return {on(){},off(){},get:async()=>({exists:()=>false,val:()=>null})}}}}}'});return route.abort();});
 await page.goto('https://app.test/student.html',{waitUntil:'load'});
 const read=await page.evaluate(()=>{
  const full=exam=>Object.assign({studentKey:'s1',exam,examEntered:true},...[1,2,3,4].map(w=>({[`w${w}_attend`]:3,[`w${w}_attendEntered`]:true,[`w${w}_hw`]:6,[`w${w}_hwEntered`]:true,[`w${w}_disc`]:6,[`w${w}_discEntered`]:true})));
  const student={firstName:'سارة',midName:'أحمد',lastName:'<b>المثال</b>',id:'SUL-9002',batch:'T1',planType:'QBA',track:'QBA',accountStatus:'active'};
  settings.attend=3;settings.hw=settings.disc=6;settings.exam=40;
  dbData.students={s1:student};dbData.subjects={};dbData.grades={};dbData.semesters={};dbData.packages={};
  for(let i=1;i<=18;i++){const key='c'+i;dbData.subjects[key]={name:SulukeraPosters.names[i-1],courseKey:'course_'+String(i).padStart(2,'0'),batch:'T1',track:'QBA'};if(i<=12)dbData.grades['s1_'+key]={...full(i===5?5:36),subjectKey:key};}
  delete dbData.grades.s1_c8.w4_disc;delete dbData.grades.s1_c8.w4_discEntered;
  currentUser={role:'student',fbKey:'s1',data:student};document.getElementById('loginScreen').style.display='none';document.getElementById('appScreen').style.display='block';
  configureAppTabs([{id:'home',label:'الرئيسية'},{id:'courses',label:'مقرراتي'},{id:'grades',label:'درجاتي'}]);SulukeraCinema.go('more');
  const card=document.querySelector('.cin-card'),fills=[...card.querySelectorAll('svg path')].map(p=>p.getAttribute('fill')),out={text:card.innerText,lit:fills.filter(f=>f==='#F3E2BE').length,windows:fills.length,injected:card.querySelectorAll('h1 b').length};
  SulukeraCinema.go('achievement');out.tower=document.querySelector('.cin-tower header span').textContent;out.ticks=document.querySelectorAll('.cin-window path[stroke="#12297A"]').length;out.notes=[...document.querySelectorAll('.cin-window')].map(x=>x.getAttribute('aria-label'));SulukeraCinema.go('more');return out;
 });
 console.log(JSON.stringify(read));
 fs.mkdirSync('.tools',{recursive:true});
 await page.evaluate(()=>{currentUser.data.lastName='المثال';SulukeraCinema.go('more');return document.fonts.ready;});await page.waitForTimeout(300);await page.screenshot({path:'.tools/card-day.png'});
 await page.evaluate(()=>SulukeraCinema.theme('night'));await page.waitForTimeout(200);await page.screenshot({path:'.tools/card-night.png'});
 await page.evaluate(()=>SulukeraCinema.theme('day'));await page.setViewportSize({width:360,height:760});await page.waitForTimeout(200);await page.screenshot({path:'.tools/card-mobile.png'});
 assert(await page.evaluate(()=>[...document.querySelectorAll('.cin-card,.cin-card *:not(svg *)')].every(node=>{const r=node.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth;})),'mobile overflow');
 assert.deepEqual([read.lit,read.windows,read.ticks,read.injected],[10,18,10,0],'failed and unfinished courses stay dim');assert.match(read.text,/10 من 18/);assert.match(read.tower,/10/);
 assert.deepEqual(errors,[]);await browser.close();console.log('PASS trainee card');
})().catch(error=>{console.error(error);process.exit(1);});
