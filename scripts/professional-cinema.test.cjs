// The professional trainee pages only draw: no database, network or grade access of their own.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const page=fs.readFileSync('student.html','utf8'),source=fs.readFileSync('professional-cinema.js','utf8');
assert.ok(!/firebase|fbRef|fetch\(|secureExamRequest|\.grades/.test(source),'presentation only');
const order=['professional-model.js','course-posters.js','student-cinema.js','professional-exam-results-ui.js','professional-cinema.js'].map(f=>page.indexOf(`src="${f}`));
assert.ok(order.every((at,i)=>at>0&&(!i||at>order[i-1])),'loaded after everything it wraps');
const ctx={};ctx.window=ctx;vm.createContext(ctx);vm.runInContext(fs.readFileSync('course-posters.js','utf8'),ctx);
const P=ctx.SulukeraPosters,units=['الأساسيات','إدارة الأداء','الثقافة التنظيمية','التدريب والتطوير','الأجر المبني على الأداء','تحليل النظم السلوكية','الاختبار النهائي الشامل','المشروع التطبيقي'].map(P.findUnit);
assert.equal(new Set(units).size,8,'each unit has its own drawing');assert.ok(units.every(i=>i>=100));
assert.equal(P.findUnit('وحدة أخرى'),-1);assert.equal(P.names.length,18,'academic courses unchanged');
for(const i of units)assert.ok(P.poster(i,1,'وحدة').includes('<svg')&&!/undefined|NaN/.test(P.poster(i,1,'وحدة')));
console.log('PASS: professional trainee pages');
