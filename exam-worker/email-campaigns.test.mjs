import test from 'node:test';
import assert from 'node:assert/strict';
import {emailCampaignInternals,handleEmailCampaigns} from './src/email-campaigns.js';
test('draft validation and branded personalized template escape content',()=>{
 const draft=emailCampaignInternals.normalizeDraft({semesterStart:'2026-11-15',semesterEnd:'2026-12-17',subject:'فصل جديد',preheader:'الجدول جاهز',headline:'بداية جديدة',intro:'مرحبًا بكم',buttonLabel:'الاطلاع على جدولي'}),html=emailCampaignInternals.template(draft,{firstName:'مريم <script>',courses:[{name:'التصميم التجريبي <img>'}]});
 assert.match(html,/sulukera-logo\.png/);assert.match(html,/background:#fff;text-align:center;border-bottom/);assert.match(html,/direction:rtl;text-align:right/);assert.match(html,/15 نوفمبر 2026/);assert.match(html,/17 ديسمبر 2026/);assert(!html.includes('2026-11-15'));assert.match(html,/>سلوكيرا<\/strong>/);assert(!html.includes('فريق أكاديمية سلوكيرا'));assert.match(html,/https:\/\/acd\.sulukera\.com/);assert(!html.includes('<script>'));assert(!html.includes('<img>'));assert.match(html,/مريم &lt;script&gt;/);
});
test('professional enrollment exclusion only follows active-like records',()=>{assert.equal(emailCampaignInternals.activeProfessional({organizational_behavior:{status:'active'}}),true);assert.equal(emailCampaignInternals.activeProfessional({organizational_behavior:{status:'withdrawn'}}),false);assert.equal(emailCampaignInternals.activeProfessional(null),null);});
test('invalid or empty campaign copy is rejected',()=>{assert.throws(()=>emailCampaignInternals.normalizeDraft({semesterStart:'2026-12-17',semesterEnd:'2026-11-15'}),/INVALID_SEMESTER/);});
test('single-course restrictions prevent batch-wide course leakage',()=>{const student={planType:'QBA',allowedCourseKeys:['course_14']};assert.equal(SulukeraAcademicPolicy.subjectAllowed(student,{courseKey:'course_14',semesterNo:5}),true);assert.equal(SulukeraAcademicPolicy.subjectAllowed(student,{courseKey:'course_16',semesterNo:6}),false);});
test('personal email previews first, sends once to the address on file, and needs an admin',async t=>{
 const rows=new Map(),sent=[],original=globalThis.fetch;t.after(()=>{globalThis.fetch=original;});
 globalThis.fetch=async(url,init)=>{sent.push({url,headers:init.headers,...JSON.parse(init.body)});return Response.json({id:'re_1'});};
 const env={RESEND_API_KEY:'test',EMAIL_FROM:'a@b.co',DB:{prepare:sql=>({bind:(...v)=>({first:async()=>rows.get(v[0])||null,run:async()=>{assert.equal(sql.match(/\?/g).length,v.length);rows.set(v[0],{provider_id:v[4],detail:v[5]});}})})}};
 const people={'students/std_1':{firstName:'رفيف <b>',email:'S@x.co'},'students/std_2':{firstName:'س',email:'s2@x.co',accountStatus:'withdrawn'},'students/std_3':{firstName:'ص'}};
 const call=(body,role='admin')=>handleEmailCampaigns(new Request('https://w/admin/email-campaigns/personal',{method:'POST',body:JSON.stringify(body)}),env,{uid:'u1',profile:{role}},'/admin/email-campaigns/personal',{firebaseRead:async path=>people[path]||null});
 const draft={studentKey:'std_1',subject:'المتبقي',message:'سطر أول\n- بند <script>'};
 const preview=(await call(draft)).data;assert.equal(preview.sent,false);assert.equal(preview.to,'s@x.co');assert.equal(sent.length,0);assert(!preview.html.includes('<script>'));assert(!preview.html.includes('<b>'));assert.match(preview.html,/font-weight:700;line-height:1\.8">بند/);
 await assert.rejects(call({...draft,send:true}),/INVALID_REQUEST_ID/);
 const send={...draft,send:true,requestId:'request-0001',to:'attacker@x.co'};
 assert.equal((await call(send)).data.sent,true);assert.equal((await call(send)).data.duplicate,true);
 assert.equal(sent.length,1);assert.deepEqual(sent[0].to,['s@x.co']);assert.equal(sent[0].headers['Idempotency-Key'],'personal_request-0001');
 await assert.rejects(call(draft,'lecturer'),/FORBIDDEN/);await assert.rejects(call({...draft,studentKey:'std_2'}),/STUDENT_INACTIVE/);await assert.rejects(call({...draft,studentKey:'std_3'}),/STUDENT_EMAIL_MISSING/);await assert.rejects(call({...draft,studentKey:'../users'}),/INVALID_STUDENT/);await assert.rejects(call({...draft,message:' '}),/INVALID_MESSAGE/);
});
