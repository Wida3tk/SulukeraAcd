import test from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {readFileSync} from 'node:fs';
import {assistDiscussion,answeredInClass,similarity,parseNote,DAILY_NEURONS} from './src/discussion-assist.js';
import {handleGradingReviewQueue} from './src/grading-review-queue.js';
const good={summary:'ملخص',missing:['القياس'],error:'',coverage:2,accuracy:2,example:0,clarity:1,reason:'سبب',feedback:'ملاحظة'};
const LONG='أقارن بين الملاحظة المباشرة وتقارير الوالدين ثم أجمع بيانات إضافية في مواقف مختلفة وأتحقق من ثبات المهارة وتعميمها قبل تسجيلها';
function fixture(reply=good){
 const sql=new DatabaseSync(':memory:');for(const f of ['coursework.sql','discussion_improvements.sql','discussion-assist.sql'])sql.exec(readFileSync(new URL('./'+f,import.meta.url),'utf8'));
 const DB={prepare(q){const st=sql.prepare(q),build=args=>({bind:(...a)=>build(a),all:async()=>({results:st.all(...args)}),first:async()=>st.get(...args)||null,run:async()=>({meta:{changes:st.run(...args).changes}})});return build([]);}};
 const add=(lesson,student,answer,at='v1')=>{sql.prepare('INSERT OR IGNORE INTO course_lessons(id,subject_key,week,title,opens_at,closes_at,questions_json,status,updated_at) VALUES(?,?,?,?,?,?,?,?,?)').run(lesson,'c',2,'درس','2026','2027','[]','published','now');sql.prepare('INSERT OR IGNORE INTO lesson_assessment VALUES(?,?,?,?,?)').run(lesson,6,3,6,'كيف تجمع المعلومات؟');sql.prepare('INSERT INTO academic_discussions(lesson_id,student_key,answer,submitted_at) VALUES(?,?,?,?)').run(lesson,student,answer,at);};
 const calls=[],env={DB,AI:{run:async(model,input)=>{calls.push(input);if(reply instanceof Error)throw reply;return {choices:[{message:{content:typeof reply==='string'?reply:'```json\n'+JSON.stringify(reply)+'\n```'}}],usage:{prompt_tokens:800,completion_tokens:250}};}}};
 const scope={role:'admin',settings:{},students:{a:{firstName:'سارة',midName:'علي',lastName:'القحطاني'},b:{firstName:'نورة',lastName:'العتيبي'}}};
 return {sql,env,calls,scope,add,ask:(lessonId,studentKey,version='v1')=>assistDiscussion(env,scope,{lessonId,studentKey,version}).then(r=>r.data)};
}
const L='off_x_course_09_lesson_2',L2='off_y_course_09_lesson_2';
test('a note is suggested once, cached, and never writes a grade or sends the student name',async()=>{const f=fixture();f.add(L,'a','أنا سارة القحطاني. '+LONG);
 const r=await f.ask(L,'a');assert.equal(r.status,'ready');assert.equal(r.note.score,5);assert.equal(r.note.feedback,'ملاحظة');await f.ask(L,'a');assert.equal(f.calls.length,1);
 assert.doesNotMatch(JSON.stringify(f.calls),/سارة|القحطاني/);assert.deepEqual({...f.sql.prepare('SELECT score,feedback,reviewed_at FROM academic_discussions').get()},{score:null,feedback:'',reviewed_at:null});});
test('an answer is sent intact when the student record has no full name',async()=>{const f=fixture();for(const [i,student] of [{},{firstName:'أمل'}].entries()){f.scope.students['n'+i]=student;f.add(L,'n'+i,LONG);await f.ask(L,'n'+i);assert.ok(f.calls.at(-1).messages[1].content.includes(LONG));}});
test('a changed answer is refused, and only administrators may ask',async()=>{const f=fixture();f.add(L,'a',LONG);await assert.rejects(f.ask(L,'a','old'),/REVIEW_TASK_CHANGED/);
 const path='/coursework/review-queue/assist';for(const role of ['lecturer','student'])await assert.rejects(handleGradingReviewQueue(new Request('https://t'+path,{method:'POST',body:'{}'}),f.env,{},path,{},{...f.scope,role}),/FORBIDDEN/);
 const r=await handleGradingReviewQueue(new Request('https://t'+path,{method:'POST',body:JSON.stringify({lessonId:L,studentKey:'a',version:'v1'})}),f.env,{},path,{},f.scope);assert.equal(r.data.status,'ready');});
test('matching answers are flagged across cohorts, but not across courses',async()=>{const f=fixture();f.add(L,'a',LONG);f.add(L2,'b',LONG+' دائمًا');f.add('off_x_course_08_lesson_2','c',LONG);
 const r=await f.ask(L,'a');assert.equal(r.similar.length,1);assert.equal(r.similar[0].name,'نورة العتيبي');assert.equal(r.similar[0].percent,100);assert.equal(similarity('نعم','نعم'),0);});
test('the daily cap stops the model but still reports similarity',async()=>{const f=fixture();f.add(L,'a',LONG);f.add(L2,'b',LONG);const day=new Date().toISOString().slice(0,10);
 f.sql.prepare('INSERT INTO discussion_assist VALUES(?,?,?,?,?)').run('old','v','2020-01-01',DAILY_NEURONS,null);assert.equal((await f.ask(L2,'b')).status,'ready');
 f.sql.prepare('INSERT INTO discussion_assist VALUES(?,?,?,?,?)').run('x','v',day,DAILY_NEURONS,null);const r=await f.ask(L,'a');assert.equal(r.status,'limit');assert.equal(r.similar.length,1);assert.equal(f.calls.length,1);});
test('class-only answers skip the model; off-topic answers are suggested zero',async()=>{const f=fixture({...good,off_topic:true});f.add(L,'a','تمت الاجابه في المحاضره');assert.equal((await f.ask(L,'a')).status,'class');assert.equal(f.calls.length,0);
 assert.equal(answeredInClass('تمت المناقشه في الكلاس'),true);assert.equal(answeredInClass(LONG),false);f.add(L2,'b',LONG);const r=await f.ask(L2,'b');assert.equal(r.note.score,0);assert.equal(r.note.offTopic,true);assert.equal(parseNote(JSON.stringify({...good,coverage:0}),6).score,3);});
test('broken replies and outages stay retryable and failed usage is counted',async()=>{for(const reply of ['ليس JSON',{...good,coverage:null},Error('busy')]){const f=fixture(reply);f.add(L,'a',LONG);assert.equal((await f.ask(L,'a')).status,'unavailable');await f.ask(L,'a');assert.equal(f.calls.length,2);const n=f.sql.prepare('SELECT neurons FROM discussion_assist').get()?.neurons;if(!(reply instanceof Error))assert.ok(n>20&&n<40);}
 assert.equal(parseNote(JSON.stringify({...good,accuracy:99}),3).score,2.5);});
