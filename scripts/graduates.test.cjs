const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{chromium}=require('playwright');
const html=fs.readFileSync('index.html','utf8');
(async()=>{
 const projects=[{project:{id:'old',status:'completed'},students:[{student_key:'a',eligible:1},{student_key:'b',eligible:0},{student_key:'d',eligible:1}]},{project:{id:'new',status:'open'},students:[{student_key:'c',eligible:1}]}];
 let calls=0,refreshed=0;
 const ctx={currentUser:{role:'admin'},console,secureAdminExamRequest:async(path,options)=>{calls++;assert.equal(path,'/admin/graduation-projects');assert.equal(options,undefined,'reading only');return {projects};},filterStudents:()=>{refreshed++;}};
 vm.createContext(ctx);vm.runInContext(fs.readFileSync('student-account-policy.js','utf8')+fs.readFileSync('graduates.js','utf8'),ctx);
 const A={_fbKey:'a'},B={_fbKey:'b'},C={_fbKey:'c'},D={_fbKey:'d',accountStatus:'withdrawn'};
 assert.equal(ctx.graduateBadge(A),'');await ctx.loadGraduates();await ctx.loadGraduates();assert.equal(calls,1);assert.equal(refreshed,1);
 assert.match(ctx.graduateBadge(A),/متخرج/);for(const s of [B,C,D])assert.equal(ctx.graduateBadge(s),'');
 assert.deepEqual([A,B,C,D].map(s=>ctx.isGraduateStudent(s)),[true,false,false,false]);
 ctx.currentUser={role:'lecturer'};vm.runInContext('graduatesAdmin.keys=null',ctx);ctx.loadGraduates();assert.equal(calls,1);
 assert.match(html,/<option value="graduated">المتخرجون<\/option>/);assert.match(html,/\$\{graduateBadge\(st\)\}/);
 for(const file of ['index.html','student.html'])for(const m of fs.readFileSync(file,'utf8').matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))new vm.Script(m[1]);

 const browser=await chromium.launch({headless:true,channel:'msedge'});try{
  const page=await browser.newPage({viewport:{width:1000,height:700}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setContent('<html dir="rtl"><body style="font-family:Tahoma"><main id="mainContent"></main></body></html>');await page.addStyleTag({path:'graduation-project.css'});await page.addScriptTag({path:'graduation-project-model.js'});
  await page.evaluate(()=>{window.currentUser={role:'student'};window.currentAppTab='home';window.escapeHtml=v=>String(v??'');window.toast=()=>{};window.isGraduationProjectStageStudent=()=>true;window.getAppTabButtonById=()=>null;window.switchAppTab=()=>{};
   window.renderStudentHomeTab=()=>{document.getElementById('mainContent').innerHTML='<div data-stage-welcome><div data-welcome-title>وصلتم</div><div data-welcome-body>ابدؤوا</div><button data-open-project>الانتقال</button></div>';};
   window.fixture=status=>({available:true,project:{id:'p',status,topics:['x'],generalMeetings:[{at:'2099-01-05T18:00:00+03:00'}]},group:{id:'g',isLeader:true,topic:'x',memberProfiles:[],submissions:[],requests:[]},attendance:[]});});
  for(const path of ['graduates.js','graduation-project-ui.js','home-date-note.js','graduation-december-note.js'])await page.addScriptTag({path});
  const home=status=>page.evaluate(async s=>{gpCloseMeetingNotice(true);window.secureExamRequest=async()=>fixture(s);window.currentAppTab='home';renderStudentHomeTab();await loadGraduationMeetingNotice();return document.getElementById('mainContent').innerText;},status);
  const done=await home('completed');assert.match(done,/مبارك التخرج/);assert.doesNotMatch(done,/ابدؤوا|اللقاء الأول/);assert.equal(await page.locator('dialog').count(),0);
  await page.evaluate(()=>{window.currentAppTab='graduation-project';graduationStudentTab='submission';return renderStudentGraduationProject();});
  assert.equal(await page.getByRole('tab').count(),3);assert.equal(await page.locator('#graduationProjectFile').count(),0);assert.match(await page.locator('#mainContent').innerText(),/مبارك التخرج/);
  const open=await home('open');assert.match(open,/ابدؤوا/);assert.match(open,/اللقاء الأول/);assert.doesNotMatch(open,/مبارك/);
  await page.evaluate(()=>{gpCloseMeetingNotice();window.currentAppTab='graduation-project';return renderStudentGraduationProject();});assert.equal(await page.getByRole('tab').count(),5);
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
 console.log('PASS: completed project marks its trainees as graduates for administration and for themselves; running projects and other trainees unaffected.');
})().catch(e=>{console.error(e);process.exitCode=1;});
