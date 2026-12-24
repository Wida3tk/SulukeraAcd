const assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'msedge'});try{
  const page=await browser.newPage({viewport:{width:1100,height:800},deviceScaleFactor:2}),errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.clock.setFixedTime(new Date('2026-12-24T12:00:00Z'));
  await page.setContent('<html dir="rtl" lang="ar"><head><style>body{font-family:Tahoma,sans-serif;background:#f3f6fb;padding:24px;margin:0}*{box-sizing:border-box}</style></head><body><main id="mainContent"></main></body></html>');
  await page.addStyleTag({path:'graduation-project.css'});await page.addScriptTag({path:'graduation-project-model.js'});
  await page.evaluate(()=>{
   window.currentUser={role:'student',data:{batch:'Q2-26',planType:'QASP-S'}};window.currentAppTab='home';window.stage=true;window.escapeHtml=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');window.toast=()=>{};window.isGraduationProjectStageStudent=()=>window.stage;window.getAppTabButtonById=()=>null;window.switchAppTab=()=>{};window.renderStudentHomeTab=()=>{document.getElementById('mainContent').innerHTML='<p>home</p>';};
   window.project=meetings=>({available:true,project:{id:'p',topics:[],generalMeetings:meetings},group:null,attendance:[]});
   window.fixture=window.project([{at:'2026-12-28T18:00:00+03:00',link:'https://zoom.us/j/1'}]);window.secureExamRequest=async()=>window.fixture;
  });
  await page.addScriptTag({path:'graduation-project-ui.js'});await page.addScriptTag({path:'home-date-note.js'});await page.addScriptTag({path:'graduation-december-note.js'});
  const banner=page.locator('[data-graduation-december-note]'),home=async meetings=>page.evaluate(async m=>{gpCloseMeetingNotice(true);if(m)window.fixture=window.project(m);renderStudentHomeTab();await loadGraduationMeetingNotice();},meetings);
  await home();assert.equal(await banner.count(),1);
  assert.match(await banner.innerText(),/الاثنين 28 ديسمبر، الساعة 6:00 م/);
  const dialog=await page.locator('#graduationMeetingNotice').innerText();assert.match(dialog,/الاثنين 28 ديسمبر/);assert.match(dialog,/6:00 م – 7:00 م/);assert.doesNotMatch(dialog,/الأربعاء|أسبوعية/);
  await page.screenshot({path:'.tools/gm-dialog.png'});await page.evaluate(()=>gpCloseMeetingNotice());await page.screenshot({path:'.tools/gm-banner.png'});
  await page.evaluate(()=>{window.currentAppTab='graduation-project';return renderStudentGraduationProject();});
  const panel=await page.locator('#gp-panel').innerText();assert.match(panel,/اللقاء الأول يوم الاثنين 28 ديسمبر، من الساعة 6:00 م إلى 7:00 م/);assert.doesNotMatch(panel,/أربعاء/);
  await page.screenshot({path:'.tools/gm-tab.png'});
  // The older project keeps its Wednesday rhythm and gets no banner once its first meeting is over.
  const older=[{at:'2026-10-14T19:00:00+03:00'},{at:'2026-10-21T19:00:00+03:00'},{at:''},{at:''}];
  await page.evaluate(m=>{window.fixture=window.project(m);return renderStudentGraduationProject();},older);
  const old=await page.locator('#gp-panel').innerText();assert.match(old,/نلتقي كل أربعاء من الساعة 7:00 م إلى 8:00 م/);assert.equal((old.match(/الأربعاء · 7:00 م – 8:00 م/g)||[]).length,4);
  await page.evaluate(()=>{window.currentAppTab='home';});
  await home(older);assert.equal(await banner.count(),0);assert.equal(await page.locator('#graduationMeetingNotice').count(),0);
  await home([]);assert.equal(await banner.count(),0);
  // A trainee who is not in the project stage sees nothing.
  await page.evaluate(()=>{window.stage=false;});await home([{at:'2026-12-28T18:00:00+03:00'}]);assert.equal(await banner.count(),0);await page.evaluate(()=>{window.stage=true;});
  await home([{at:'2026-12-28T18:00:00+03:00'}]);assert.match(await banner.innerText(),/سيظهر رابط الدخول/);
  await page.clock.setFixedTime(new Date('2026-12-28T16:00:01Z'));await home();assert.equal(await banner.count(),0);
  assert.deepEqual(errors,[]);console.log('PASS: first meeting day and time come from the project; older project and other trainees unaffected.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
