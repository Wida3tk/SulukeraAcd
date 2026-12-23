// The shared admin look must never reach trainee or lecturer pages, and the trainee list must keep its columns aligned.
const fs=require('fs'),assert=require('assert'),path=require('path'),read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const css=read('admin-unify.css').replace(/\/\*[\s\S]*?\*\//g,''),html=read('index.html');
for(const [,selector] of css.matchAll(/([^{}]+)\{/g)){
  if(selector.trim().startsWith('@'))continue;
  let flat=selector;while(/\([^()]*\)/.test(flat))flat=flat.replace(/\([^()]*\)/g,''); // drop nested :is()/:not() lists
  for(const part of flat.split(','))assert(/^\s*(\.admin-shell|\.tc|\.sp-)/.test(part),`unscoped selector: ${part.trim()}`);
}
assert(!read('student.html').includes('admin-unify.css'));
const head=html.match(/<table class="st-table"><thead><tr>(.*?)<\/tr>/)[1].match(/<th>/g).length;
const list=html.slice(html.indexOf('function renderStudentsTableFiltered'),html.indexOf('function populateProgramFilterDropdown'));
for(const [,n] of list.matchAll(/colspan="(\d+)"/g))assert.equal(Number(n),head);
for(const action of ['openStudentProfile','openStudentGradesPanel','openStudentModal','openStudentStatusModal','deleteStudent'])assert(list.includes(action+'('),action);
console.log('PASS: admin look is scoped and the trainee list keeps every action');
