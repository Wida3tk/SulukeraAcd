const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const index=fs.readFileSync('index.html','utf8').replace(/\r\n/g,'\n'),styles=index.match(/<style[^>]*>([\s\S]*?)<\/style>/)[1]; // The first block only: later ones belong to print templates.
const source=name=>{const start=index.search(new RegExp(`(async )?function ${name}\\(`));return index.slice(start,index.indexOf('\n}',start)+2);};
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true}),page=await browser.newPage({viewport:{width:1250,height:900}});
 page.on('pageerror',error=>{throw error});page.on('dialog',dialog=>dialog.accept());
 await page.setContent('<html lang="ar" dir="rtl"><body style="display:block;padding:20px"><div class="page active" id="page-alerts" style="display:block"><div id="studentRequestsAlertsContent"></div></div></body></html>');
 await page.addStyleTag({content:styles});await page.addStyleTag({path:'request-inbox.css'});
 await page.evaluate(()=>{
  window.isAdminRole=()=>true;window.escapeHtml=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
  window.getStudentFullName=s=>s.name;window.getProfessionalRequestAffectedExams=()=>[];window.PROFESSIONAL_PROGRAM_ID='organizational_behavior';
  window.currentUser={username:'admin'};window.showToast=()=>{};window.showLoader=()=>{};window.saveActivityLog=async()=>{};window.updateStudentRequestsNavBadge=()=>{};window.syncStudentExamExceptionToService=async()=>{};
  window.writes=[];window.fbRef=path=>({update:async value=>writes.push([path,value]),set:async value=>writes.push([path,value])});
  window.students=[{_fbKey:'s',name:'طالبة الاختبار',id:'S1',batch:'Q1'},{_fbKey:'t',name:'طالب آخر',id:'S2',batch:'Q2'}];window.subjects=[];window.lecturerFollowUpsData=[];
  window.lecturerLeaveRequestsData=[{_fbKey:'leave1',lecturerName:'محاضر الاختبار',reason:'ظرف عائلي',fromDate:'2099-01-01',toDate:'2099-01-03',status:'pending',createdAt:new Date().toISOString()}];
  window.examExceptionsData={t:{active:true,sourceRequestKey:'approved'}};
  const old=days=>new Date(Date.now()-days*864e5).toISOString();
  window.studentRequestsData=[{_fbKey:'ask',studentKey:'s',type:'inquiry',title:'استفسار عن الخطة <b>',details:'متى يبدأ الفصل القادم؟',status:'pending',createdAt:old(9)},{_fbKey:'cert',studentKey:'t',type:'certificate_request',title:'إفادة',details:'إفادة دراسة',recipientEntity:'مركز',status:'pending',createdAt:old(4)},{_fbKey:'post',studentKey:'t',type:'exam_postponement',title:'تأجيل اختبار',details:'ظرف صحي',status:'pending',createdAt:old(0)},{_fbKey:'approved',studentKey:'t',type:'exam_postponement',title:'تأجيل معتمد',details:'سفر',status:'approved',createdAt:old(20),reviewedAt:old(19)},{_fbKey:'done',studentKey:'s',type:'leave',title:'إجازة سابقة',status:'completed',adminNote:'بالتوفيق',createdAt:old(40),reviewedAt:old(39)}];
  window.renderAlertsPage=()=>{};
 });
 await page.addScriptTag({content:['getStudentRequestTypeLabel','getStudentRequestStatusMeta','getRequestAdminNoteInputId','updateStudentRequestStatus','markStudentRequestHandled'].map(source).join('\n')+index.match(/async function updateLecturerLeaveRequest.*\n/)[0]});
 await page.addScriptTag({path:'request-inbox.js'});await page.evaluate(()=>renderAlertsPage());
 const counts=()=>page.locator('.ad-tabs b').allInnerTexts(),state=key=>page.evaluate(k=>[...studentRequestsData,...lecturerLeaveRequestsData].find(r=>r._fbKey===k).status,key);
 const open=async(key,stage='new')=>{await page.locator(`[data-stage=${stage}]`).click();await page.locator(`[data-request=${key}]`).click();};
 assert.deepEqual(await counts(),['4','1','1']);
 assert.equal(await page.locator('.ad-row').first().getAttribute('data-request'),'ask');
 assert.equal(await page.locator('.ad-row').first().locator('.ad-urgent').count(),1);assert.equal(await page.locator('.ad-row-title b').count(),0);
 await open('ask');await page.screenshot({path:'.tools/advisor-desktop.png',fullPage:true});
 await page.locator('.ad-reply textarea').fill('يبدأ يوم الأحد');await page.getByRole('button',{name:'إرسال الرد وإنهاء الطلب'}).click();
 assert.equal(await state('ask'),'completed');assert.equal(await page.evaluate(()=>writes[0][1].adminNote),'يبدأ يوم الأحد');
 // Closing is neither an approval nor a rejection, and it can be undone.
 await open('cert');await page.getByRole('button',{name:'إغلاق الطلب'}).click();assert.equal(await state('cert'),'closed');assert.deepEqual(await counts(),['2','1','3']);
 await open('cert','done');assert.equal(await page.locator('.ad-detail .badge').first().innerText(),'مغلق');await page.getByRole('button',{name:'إعادة فتح الطلب'}).click();assert.equal(await state('cert'),'pending');
 await open('post');assert.equal(await page.getByRole('button',{name:'قبول التأجيل'}).count(),1);await page.getByRole('button',{name:'إغلاق الطلب'}).click();assert.equal(await state('post'),'closed');
 assert.equal(await page.evaluate(()=>examExceptionsData.t.active),true,'closing one request must not end another exception');
 await open('approved','follow');assert.equal(await page.getByRole('button',{name:'إغلاق الطلب'}).count(),0);await page.getByRole('button',{name:'فتح الاختبارات'}).click();assert.equal(await page.evaluate(()=>examExceptionsData.t.active),false);
 await open('leave1');await page.getByRole('button',{name:'إغلاق الطلب'}).click();assert.equal(await state('leave1'),'closed');
 await open('done','done');assert.equal(await page.locator('.ad-actions,.ad-reply textarea').count(),0);
 await page.locator('[data-kind=leave]').click();assert.deepEqual(await counts(),['0','0','1']);await page.locator('.ad-kinds button').first().click();
 await page.locator('#advisorDeskSearch').pressSequentially('سابقة');assert.equal(await page.locator('.ad-row').count(),1);await page.locator('#advisorDeskSearch').fill('');
 await page.setViewportSize({width:390,height:844});await open('cert');
 assert.equal(await page.locator('.ad-list').isVisible(),false);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:'.tools/advisor-mobile.png',fullPage:true});
 await page.locator('.ad-back').click();assert.equal(await page.locator('.ad-list').isVisible(),true);await page.screenshot({path:'.tools/advisor-mobile-list.png',fullPage:true});
 await browser.close();console.log('PASS advisor desk: stages, reply, close and reopen, exceptions, filters, mobile');
})().catch(error=>{console.error(error);process.exit(1)});
