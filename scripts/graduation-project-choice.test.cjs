const assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'msedge'});try{
  const page=await browser.newPage({viewport:{width:1100,height:760}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.clock.setFixedTime(new Date('2026-12-28T18:00:00Z'));
  await page.setContent('<html dir="rtl" lang="ar"><head><style>body{font-family:Tahoma,sans-serif;background:#f3f6fb;padding:24px;margin:0}*{box-sizing:border-box}</style></head><body><main id="mainContent"></main></body></html>');
  for(const path of ['graduation-project.css','home-date-note.css'])await page.addStyleTag({path});
  await page.addScriptTag({path:'graduation-project-model.js'});
  await page.evaluate(()=>{
   window.currentUser={role:'student'};window.currentAppTab='home';window.escapeHtml=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');window.toast=()=>{};window.isGraduationProjectStageStudent=()=>true;window.getAppTabButtonById=()=>null;
   window.renderStudentHomeTab=()=>{document.getElementById('mainContent').innerHTML='<p>home</p>';};window.switchAppTab=tab=>{currentAppTab=tab;return tab==='home'?renderStudentHomeTab():renderStudentGraduationProject();};
   window.fixture={available:true,project:{id:'p',status:'open',topics:['أ','ب','ج','د'],generalMeetings:[{at:'2026-12-28T18:00:00+03:00'}]},group:null,attendance:[],topicOptions:[['لوحة جمع البيانات',1],['دليل استراتيجية التشكيل',6],['دليل التعزيز في البيئة الطبيعية',1],['اللعبة التفاعلية',6]].map(([topic,memberCount])=>({topic,memberCount,capacity:6}))};
   window.secureExamRequest=async(path,options)=>{if(options){window.chosen=JSON.parse(options.body).topic;fixture.group={id:'g',name:'المجموعة 3',topic:chosen,memberProfiles:[{name:'عضو'}]};return {};}return structuredClone(fixture);};
  });
  for(const path of ['graduation-project-ui.js','home-date-note.js','graduation-december-note.js'])await page.addScriptTag({path});
  const note=page.locator('[data-project-choice-note]');
  await page.evaluate(async()=>{renderStudentHomeTab();await loadGraduationMeetingNotice();});
  assert.equal(await note.count(),1);await page.screenshot({path:'.tools/choice-home.png'});
  await page.setViewportSize({width:390,height:760});await page.screenshot({path:'.tools/choice-home-mobile.png'});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await note.getByRole('button').click();
  const titles=await page.locator('.gp-topic h3').allInnerTexts();
  assert.deepEqual(titles,['المجموعة 1: لوحة جمع البيانات','المجموعة 3: دليل التعزيز في البيئة الطبيعية','المجموعة 2: دليل استراتيجية التشكيل','المجموعة 4: اللعبة التفاعلية']);
  assert.deepEqual(await page.locator('.gp-topic button').evaluateAll(b=>b.map(x=>x.disabled)),[false,false,true,true]);
  await page.screenshot({path:'.tools/choice-topics-mobile.png',fullPage:true});await page.setViewportSize({width:1100,height:760});await page.screenshot({path:'.tools/choice-topics.png',fullPage:true});
  // The second card must still send its own topic after sorting.
  await page.locator('.gp-topic button').nth(1).click();await page.locator('.gp-team').waitFor();
  assert.equal(await page.evaluate(()=>chosen),'دليل التعزيز في البيئة الطبيعية');assert.match(await page.locator('#gp-panel h2').innerText(),/المجموعة 3: دليل التعزيز/);
  await page.evaluate(()=>switchAppTab('home'));assert.equal(await note.count(),0);
  const count=change=>page.evaluate(c=>{Object.assign(graduationNoticeData,{group:null},c);renderStudentHomeTab();return document.querySelectorAll('[data-project-choice-note]').length;},change);
  assert.equal(await count({}),1);assert.equal(await count({topicOptions:[]}),0);
  assert.equal(await count({topicOptions:[{topic:'أ',memberCount:6,capacity:6}]}),0);
  assert.deepEqual(errors,[]);console.log('PASS: open groups first, named groups, right topic sent, note only until a group is chosen.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
