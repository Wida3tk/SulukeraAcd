// Ethraa in the shared design: page wiring, no outside icon library, no native dialogs.
const assert=require('assert'),fs=require('fs'),path=require('path'),read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
for(const [page,main] of [['student.html','ethraa-ui.js'],['index.html','ethraa-admin.js']]){
  const html=read(page),at=f=>html.indexOf(`src="${f}`);
  assert(at('ethraa-model.js')>0&&at('ethraa-model.js')<at('ethraa-kit.js')&&at('ethraa-kit.js')<at(main),page+' load order');
  assert(!/tabler-icons|webfont/i.test(html),page+' icon library');
}
const kit=read('ethraa-kit.js'),ui=read('ethraa-ui.js'),admin=read('ethraa-admin.js'),cinema=read('student-cinema.js');
for(const code of [ui,admin])assert(!/(?<![\w.])(confirm|prompt|alert)\(/.test(code),'native dialog');
const known=new Set([...kit.matchAll(/(?:^|[\s,{])'?([a-z][a-z-]*)'?:'</gm)].map(m=>m[1]));
for(const [,name] of ui.matchAll(/ethIcon\('([a-z-]+)'\)/g))assert(known.has(name),'icon '+name);
assert(/id:'ethraa'/.test(read('index.html'))&&/page-ethraa/.test(read('index.html')));
assert(/function join\(item\)/.test(cinema)&&/SulukeraCinema\?\.join/.test(ui));
console.log('ethraa pages ok');
