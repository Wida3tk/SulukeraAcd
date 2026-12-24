const assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{const b=await chromium.launch({headless:true,channel:'msedge'});try{
 const p=await b.newPage({viewport:{width:390,height:500}});await p.setContent('<html lang="ar" dir="rtl"><body style="font-family:Tahoma"><main id="mainContent"></main></body></html>');
 await p.evaluate(()=>{window.currentUser={role:'student'};window.stage=false;window.isGraduationProjectStageStudent=()=>stage;window.renderStudentHomeTab=()=>{};});
 await p.addStyleTag({path:'home-date-note.css'});await p.addScriptTag({path:'home-date-note.js'});await p.addScriptTag({path:'january-term-notice.js'});
 const run=(stage,at,role='student')=>p.evaluate(([s,t,r])=>{window.stage=s;currentUser.role=r;Date.now=()=>Date.parse(t);document.getElementById('mainContent').innerHTML='';renderStudentHomeTab();return document.getElementById('mainContent').innerText;},[stage,at,role]);
 assert.match(await run(false,'2026-12-24T12:00:00Z'),/نلتقي يوم[\s\S]*الأحد، 3 يناير/);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.notEqual(await run(false,'2027-01-03T18:00:00+03:00'),'');
 assert.equal(await run(true,'2026-12-24T12:00:00Z'),'');assert.equal(await run(false,'2027-01-04T00:00:01+03:00'),'');assert.equal(await run(false,'2026-12-24T12:00:00Z','lecturer'),'');
 console.log('PASS: the 3 January notice shows only to trainees with remaining courses and ends with the day.');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
