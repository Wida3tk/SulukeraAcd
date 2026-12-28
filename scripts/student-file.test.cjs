const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true}),page=await browser.newPage({viewport:{width:1360,height:950}});
 await page.route('**/*',route=>{const url=new URL(route.request().url());if(url.hostname==='admin.test'){const file=path.resolve(url.pathname==='/'?'index.html':url.pathname.slice(1));return fs.existsSync(file)?route.fulfill({body:fs.readFileSync(file),contentType:file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html'}):route.abort();}
  if(url.hostname==='www.gstatic.com')return route.fulfill({contentType:'text/javascript',body:'window.firebase=window.firebase||{initializeApp(){},auth(){return {currentUser:null}},database(){return {ref(){return {on(){},off(){},get:async()=>({exists:()=>false,val:()=>null})}}}}}'});return route.abort();});
 await page.goto('https://admin.test/',{waitUntil:'load'});
 await page.evaluate(()=>{
  currentUser={role:'admin',name:'فريق الإدارة',username:'fixture'};settings={attend:3,hw:6,disc:6,exam:40,gradeA:85,gradeB:70,gradeC:60,gradeFail:80};
  students=[{_fbKey:'s1',id:'SUL-900',firstName:'طالبة',midName:'',lastName:'تجريبية',batch:'T1',planType:'QASP-S',track:'QASP-S',program:'تحليل السلوك التطبيقي',phone:'00966501234567',email:'',regDate:'2026-01-10',accountStatus:'active',installments:[]}];
  subjects=Array.from({length:6},(_,i)=>({_fbKey:'c'+(i+1),courseKey:'course_0'+(i+1),name:'مقرر رقم '+(i+1),batch:'T1',students:[0]}));
  semestersData={old:{batches:['T1'],startDate:'2026-01-01',endDate:'2026-02-01',subjects:['c1','c2','c3','c4']},again:{batches:['T1'],startDate:'2026-01-01',endDate:'2099-01-01',subjects:['c4','c5']},later:{batches:['T1'],startDate:'2099-02-01',endDate:'2099-03-01',subjects:['c6']}};
  const full=exam=>Object.assign({exam,examEntered:true},...[1,2,3,4].map(w=>({[`w${w}_attend`]:3,[`w${w}_attendEntered`]:true,[`w${w}_hw`]:6,[`w${w}_hwEntered`]:true,[`w${w}_disc`]:6,[`w${w}_discEntered`]:true})));
  const missing=full(30);delete missing.exam;delete missing.examEntered;missing.w2_hw=null;missing.w2_hwEntered=false;
  grades={0:{0:full(36)},1:{0:full(10)},2:{0:missing}};
  studentRequestsData=[{_fbKey:'r1',studentKey:'s1',type:'leave',title:'<img src=x onerror=window.hacked=1>',status:'pending',createdAt:'2026-12-01'},{_fbKey:'r2',studentKey:'s1',type:'leave',title:'قديم',status:'closed',createdAt:'2026-11-01'}];
  document.getElementById('loginScreen').style.display='none';document.getElementById('appShell').style.display='block';renderNav();openStudentProfile(0);
 });
 const text=await page.locator('#studentProfileContent').innerText();
 // 96 and 70 are complete; four unfinished courses must not pull the average down to zero.
 assert.equal(await page.locator('.sf-summary b').first().innerText(),'83');assert.match(await page.locator('.sf-summary b').nth(1).innerText(),/^1\s*من 6$/);
 assert.deepEqual(await page.locator('.sf-state').allInnerTexts(),['اجتاز','لم يجتز','غير مكتمل','يدرسه الآن','يدرسه الآن','لم يبدأ']);
 assert.match(text,/مقرر رقم 3: ينقصه واجب الأسبوع الثاني، الاختبار النهائي/);assert.match(text,/لم يجتز مقرر رقم 2 \(70 من 100\)/);assert.match(text,/البريد الإلكتروني غير مسجل/);assert.match(text,/\+966 50 123 4567/);
 assert.equal(await page.locator('.sf-alerts li').count(),4,'a closed request is not an open item');assert.equal(await page.evaluate(()=>window.hacked),undefined);
 await page.locator('.sf-course summary').first().click();assert.equal(await page.locator('.sf-course[open] tfoot td').innerText(),'36');
 fs.mkdirSync('.tools',{recursive:true});await page.screenshot({path:'.tools/student-file-desktop.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});assert(await page.evaluate(()=>{const box=document.querySelector('.sf-page').getBoundingClientRect();return box.left>=0&&box.right<=innerWidth&&[...document.querySelectorAll('.sf-page *')].every(node=>{const r=node.getBoundingClientRect();return !r.width||r.left>=-1;});}),'mobile overflow');
 await page.evaluate(()=>{openStudentGradesPanel(0);});
 await page.evaluate(()=>{currentUser={role:'finance',name:'مالية',username:'f'};renderStudentProfile(0);});assert.equal(await page.locator('#studentFileFinance').getAttribute('open'),'');assert.equal(await page.getByRole('button',{name:'تعديل درجات المقرر'}).count(),0);
 await browser.close();console.log('PASS student file: honest average, plan states, missing items, latest offering, escaping, finance role, mobile');
})().catch(error=>{console.error(error);process.exit(1)});
