/* The real page and the real Firebase SDK, kept offline: the activity log must start by itself and every kind of write must carry a receipt. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true}),page=await browser.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',route=>{const url=new URL(route.request().url());if(url.hostname==='www.gstatic.com')return route.continue();
  if(url.hostname!=='admin.test')return route.abort();const file=path.resolve(url.pathname==='/'?'index.html':url.pathname.slice(1));
  return fs.existsSync(file)?route.fulfill({body:fs.readFileSync(file),contentType:file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html'}):route.abort();});
 await page.routeWebSocket(/.*/,socket=>socket.close());
 await page.goto('https://admin.test/',{waitUntil:'load'});
 assert.deepEqual(errors,[],'the page starts without errors');
 const result=await page.evaluate(async()=>{
  firebase.database().goOffline();
  const auth=firebase.auth();Object.defineProperty(auth,'currentUser',{configurable:true,get:()=>({uid:'u1'})});firebase.auth=()=>auth;
  // A local starting copy lets the SDK answer reads while offline.
  currentUser=null;void firebase.database().ref().set({settings:{exam:40}});
  currentUser={role:'admin',authUid:'u1',name:'موظفة',username:'staff'};
  const read=path=>new Promise(done=>{const ref=fbRef(path),stop=setTimeout(()=>done(undefined),1500);ref.on('value',snap=>{clearTimeout(stop);done(snap.val());});}),count=async()=>Object.keys(await read('staffActivityLogs')||{}).length,out={counts:[]};
  // Offline writes stay pending, but the SDK validates them and applies them locally at once.
  const kinds=[()=>fbRef('students/s').set({firstName:'سارة',email:'private@example.test'}),()=>fbRef('students/s').update({batch:'T1',email:'other@example.test'}),()=>firebase.database().ref().update({'grades/g/exam':0,'grades/g/examEntered':true}),()=>firebase.database().ref('/').update({'subjects/c/name':'مقرر'}),()=>fbRef('students/s/batch').remove()];
  for(const kind of kinds){void kind();out.counts.push(await count());}
  out.student=await read('students/s');out.exam=await read('grades/g/exam');out.subject=await read('subjects/c/name');const logs=Object.values(await read('staffActivityLogs'));out.sources=[...new Set(logs.map(log=>log.source+log.actorUid+typeof log.recordedAt))];out.leaked=JSON.stringify(logs).includes('example.test');
  currentUser={role:'student',authUid:'u1',name:'طالبة'};void fbRef('studentRequests/r').set({title:'طلب'});out.student2=await count();out.request=await read('studentRequests/r/title');return out;
 });
 assert.deepEqual(result.counts,[1,2,3,4,5]);assert.deepEqual(result.student,{firstName:'سارة',email:'other@example.test'});assert.equal(result.exam,0);assert.equal(result.subject,'مقرر');
 assert.deepEqual(result.sources,['firebaseu1number']);assert.equal(result.leaked,false,'private fields are named, never copied');assert.equal(result.student2,5,'student writes are untouched');assert.equal(result.request,'طلب');
 await browser.close();console.log('PASS staff audit starts on the real page: no start error, one receipt per write, data intact, private values hidden, students unaffected');
})().catch(error=>{console.error(error);process.exit(1);});
