const assert=require('node:assert/strict');require('../letter-document.js');const L=globalThis.SulukeraLetters;
const base={name:'ليان تجريبي',plan:'QBA',entity:'مركز تجريبي',startDate:'2026-10-12'};
for(const type of Object.keys(L.TYPES)){
  const f=L.body(type,{...base,wording:'f'}),m=L.body(type,{...base,wording:'m'});assert.notEqual(f,m);assert(f.includes('الأستاذة ليان تجريبي'));
  assert(!/الأستاذة|للمتدربة|ملتحقة|طلبها|لديها|خبرتها|تدريبها|عملها|أدائها/.test(m),type+' masculine text');assert(!/undefined|null/.test(f+m));
  assert.equal(/\[/.test(f),type==='recommendation',type+' placeholders');
}
assert(L.body('study',{...base,wording:'f'}).includes('محلل سلوك (QBA)'));assert(L.body('study',{...base,plan:'QASP-S',wording:'f'}).includes('مساعد محلل سلوك (QASP-S)'));assert(/\[الرخصة\]/.test(L.body('study',{...base,plan:'',wording:'f'})));
assert(L.body('started',{...base,wording:'f'}).includes('12 أكتوبر 2026'));assert(/\[تاريخ البدء\]/.test(L.body('started',{...base,startDate:'',wording:'f'})));
assert.equal(L.recipient('training','مركز'),'إلى المسؤول في: مركز');assert.equal(L.recipient('training',''),'إلى من يهمه الأمر');assert.equal(L.recipient('study','إلى جامعة'),'إلى جامعة');
const page=L.page({studentName:'<x>',title:'<script>',body:'<x> نص',recipient:'<r>'},{draft:true});assert(!/<x>|<script>|<r>/.test(page));assert(page.includes('<b>&lt;x&gt;</b>'));console.log('PASS letter document');
