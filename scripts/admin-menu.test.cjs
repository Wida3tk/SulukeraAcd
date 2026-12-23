// Grouping pages under tabs must not make any page unreachable, or open one to an account that may not see it.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8'),start=html.indexOf('const adminNavGroups=['),source=html.slice(start,html.indexOf('];\n',start)+2);
const ctx=vm.createContext({console});vm.runInContext(source+';globalThis.adminNavGroups=adminNavGroups;'+fs.readFileSync('admin-roles.js','utf8'),ctx);
const pages=()=>vm.runInContext('visibleAdminNavGroups().flatMap(g=>g.items.flatMap(i=>i.tabs?i.tabs.map(t=>t.id):[i.id]))',ctx);
const EVERY='alerts inquiries traineefollowup schedule productivity payroll cohorts coursework discussionreview exams graduationprojects students cards reports studentpreview certificates whatsappmessages emailcampaigns professionalstudents professionalprogress professionalprogram evaluations lecturerperformance performance revenue users programs settings semesters subjects batchplans grades'.split(' ');
ctx.currentUser={role:'admin'};assert.deepEqual([...pages()].sort(),[...EVERY].sort());
for(const id of EVERY)assert(id==='whatsappmessages'||html.includes(`id="page-${id}"`),id);
ctx.currentUser={role:'admin',adminProfile:'assistant'};
const allowed=vm.runInContext('ADMIN_ASSISTANT_PAGES',ctx);assert.deepEqual([...pages()].sort(),[...allowed].filter(id=>!['dashboard','student-profile'].includes(id)).sort());
for(const item of vm.runInContext('visibleAdminNavGroups().flatMap(g=>g.items)',ctx))assert(allowed.includes(item.id)&&(!item.tabs||item.tabs[0].id===item.id));
ctx.currentUser={role:'admin',adminProfile:'executive'};assert.equal(pages().length,0);
console.log('PASS: every page stays in the menu; assistant and executive see only their own');
