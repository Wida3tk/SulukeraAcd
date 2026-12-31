// Connection resets: reads repeat, writes are sent exactly once and only after the connection has been opened.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{execSync}=require('node:child_process');
(async()=>{
 const make=plan=>{const calls=[],box={URL,performance,setTimeout:done=>setTimeout(done,0),fetch:async(url,o={})=>{calls.push((o.method||'GET')+' '+new URL(url).pathname);if(plan.shift()==='drop')throw new TypeError('Failed to fetch');return {ok:true};}};vm.runInNewContext(fs.readFileSync('steady-fetch.js','utf8')+';this.go=steadyFetch',box);return {calls,go:(p,...r)=>box.go('https://w.test'+p,...r)};};
 const post={method:'POST'};
 let t=make(['drop','drop']);await t.go('/a');assert.deepEqual(t.calls,['GET /a','GET /a','GET /a']);
 t=make(['drop','drop']);await t.go('/submit',post);await t.go('/submit',post);assert.deepEqual(t.calls,['GET /health','GET /health','GET /health','POST /submit','POST /submit'],'an open connection is not checked again');
 t=make([null,'drop']);await assert.rejects(t.go('/submit',post));assert.deepEqual(t.calls,['GET /health','POST /submit'],'a write is never repeated');
 t=make(['drop']);await t.go('/forgot',post,true);assert.deepEqual(t.calls,['POST /forgot','POST /forgot']);
 t=make(Array(9).fill('drop'));await assert.rejects(t.go('/a'));assert.equal(t.calls.length,6);
 const raw=execSync('git ls-files "*.js" "*.html"',{encoding:'utf8'}).split('\n').filter(f=>f&&!/^(exam-worker|scripts|outputs|vendor)\//.test(f)&&/\bfetch\((`\$\{EXAM_API_BASE|EXAM_API_BASE|BASE\+)/.test(fs.readFileSync(f,'utf8')));
 assert.deepEqual(raw,[],'every request to the worker goes through steadyFetch');
 for(const page of fs.readdirSync('.').filter(f=>f.endsWith('.html'))){const html=fs.readFileSync(page,'utf8'),at=html.indexOf('src="steady-fetch.js'),uses=[html.search(/steadyFetch\(/),...['attendance-followup','coursework-ui','lecturer-grading-gate','lecturer-performance','zoom-attendance-admin'].map(n=>html.indexOf('src="'+n+'.js'))].filter(i=>i>=0);assert(!uses.length||at>=0&&uses.every(i=>i>at),page+' loads the connection file first');}
 console.log('PASS steady fetch');
})().catch(e=>{console.error(e);process.exit(1);});
