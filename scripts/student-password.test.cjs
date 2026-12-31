// The administrator's student password form: refuses short values, shows a refusal, never relies on prompt().
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true}),page=await browser.newPage({viewport:{width:390,height:800}}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>{errors.push('dialog '+d.message());d.dismiss();});
 await page.route('**/*',route=>{const url=new URL(route.request().url());if(url.hostname==='admin.test'){const file=path.resolve(url.pathname==='/'?'index.html':url.pathname.slice(1));return fs.existsSync(file)?route.fulfill({body:fs.readFileSync(file),contentType:file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html'}):route.abort();}
  if(url.hostname==='www.gstatic.com')return route.fulfill({contentType:'text/javascript',body:'window.firebase=window.firebase||{initializeApp(){},auth(){return {currentUser:null}},database(){return {ref(){return {on(){},off(){},get:async()=>({exists:()=>false,val:()=>null})}}}}}'});return route.abort();});
 await page.goto('https://admin.test/',{waitUntil:'load'});
 await page.evaluate(()=>{currentUser={role:'admin',name:'x',username:'x'};students=[{_fbKey:'s',id:'SUL-900',firstName:'<b>سارة',lastName:'تجريبية'}];window.sent=[];window.plan=[];saveActivityLog=async()=>{window.logged=(window.logged||0)+1;};
  secureAdminExamRequest=async(url,o)=>{sent.push([url,JSON.parse(o.body)]);const next=plan.shift();if(next)throw next==='drop'?new TypeError('Failed to fetch'):new Error(next);return {updated:true};};changeStudentPassword(0);});
 const input=page.locator('#newStudentPassword'),save=page.getByRole('button',{name:'حفظ',exact:true});
 await input.fill('short');await save.click();assert.equal(await page.evaluate(()=>sent.length),0);
 await page.evaluate(()=>{plan=['FORBIDDEN'];});await input.fill('long-enough');await save.click();await page.waitForFunction(()=>/FORBIDDEN/.test(document.querySelector('dialog [role=alert]').textContent));assert.equal(await page.evaluate(()=>sent.length),1,'a refusal is not repeated');
 fs.mkdirSync('.tools',{recursive:true});await page.screenshot({path:'.tools/password-form.png'});
 await page.evaluate(()=>{plan=[];});await input.press('Enter');await page.waitForFunction(()=>!document.querySelector('dialog'));
 assert.deepEqual(await page.evaluate(()=>[sent.length,sent.at(-1),logged]),[2,['/admin/student-password',{username:'SUL-900',password:'long-enough'}],1]);
 await page.evaluate(()=>changeStudentPassword(0));await page.getByRole('button',{name:'إلغاء',exact:true}).click();assert.equal(await page.locator('dialog').count(),0);
 assert.deepEqual(errors,[]);await browser.close();console.log('PASS student password form');
})().catch(e=>{console.error(e);process.exit(1);});
