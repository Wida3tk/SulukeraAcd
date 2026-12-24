// Day and night appearance: same tokens on both sides, night stays the default, only the trainee pages change.
const assert=require('assert'),fs=require('fs'),path=require('path'),read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const names=block=>new Set([...block.matchAll(/(--(?:cin|e)-[a-z-]+):/g)].map(m=>m[1])),rule=(css,at)=>{const i=css.indexOf(at);assert(i>=0,at);return names(css.slice(i,css.indexOf('}',i)));};
const cin=read('student-cinema.css'),eth=read('ethraa.css'),js=read('student-cinema.js');
for(const n of rule(cin,'body.cinema{'))if(!['--cin-ink','--cin-pad'].includes(n))assert(rule(cin,'html[data-theme=day] body.cinema{').has(n),'day '+n);
for(const n of rule(eth,'.eth,.eth-modal'))assert(rule(eth,'html[data-theme=day] :is(.eth,.eth-modal){').has(n),'day '+n);
const used=[...(cin+eth).matchAll(/var\((--(?:cin|e)-[a-z-]+)/g)].map(m=>m[1]),known=new Set([...rule(cin,'body.cinema{'),...rule(eth,'.eth,.eth-modal')]);
for(const n of used)assert(known.has(n),'unknown '+n);
assert(/themeMemory='night'/.test(js)&&/day=active&&/.test(js));
console.log('cinema theme ok');
