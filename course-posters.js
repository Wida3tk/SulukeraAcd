/* رسومات المقررات (البوسترات). كل رسمة في دالة واحدة أدناه: لتغيير شكل مقرر عدّل دالته فقط، ولتغيير لون فصل عدّل TERM.
   Drawing only: no data access, no network. Canvas is 240x320; keep titles free above y=140. */
(function(root){
  'use strict';
  const IV='#F3EBDD';
  // لون واحد لكل فصل: [الأرضية، الغامق، المتوسط، الفاتح]
  const TERM=[['#1733C4','#0E1F86','#3F5BE6','#8FA2F5'],['#7C1D2C','#50101B','#A33A48','#D08A90'],['#0F5247','#083530','#2B7A6B','#8DBDAF'],['#4B2657','#301638','#74467F','#B596BD'],['#8C5A22','#5E3A12','#B07D3F','#DDBB8A'],['#23466B','#142C47','#426C95','#97B4CF']];
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const n=v=>String(Math.round(v*100)/100);
  const RL=' stroke-linecap="round" stroke-linejoin="round"';
  const c=(x,y,r,f)=>`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${f}"/>`;
  const q=(x,y,w,h,f)=>`<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${f}"/>`;
  const R=(x,y,w,h,f,r=4,e='')=>`<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(r)}" fill="${f}"${e}/>`;
  const d=(p,f)=>`<path d="${p}" fill="${f}"/>`;
  const l=(p,s,w,e='')=>`<path d="${p}" fill="none" stroke="${s}" stroke-width="${w}"${e}/>`;
  const bust=(x,y,z,f)=>`<g transform="translate(${n(x)} ${n(y)}) scale(${n(z)})"><circle cx="0" cy="-47" r="14" fill="${f}"/><path d="M-22 0 V-8 A22 21 0 0 1 22 -8 V0Z" fill="${f}"/></g>`;
  const star=(x,y,r,f)=>d('M'+Array.from({length:10},(_,m)=>{const k=m%2?r*.44:r;return `${(x+k*Math.sin(m*Math.PI/5)).toFixed(1)} ${(y-k*Math.cos(m*Math.PI/5)).toFixed(1)}`;}).join(' L')+'Z',f);
  const tick=(x,y,z,f,w)=>l(`M${n(x-z)} ${n(y)} L${n(x-z*.25)} ${n(y+z*.75)} L${n(x+z)} ${n(y-z*.7)}`,f,w,RL);
  const polar=(cx,cy,r,a)=>[cx+r*Math.cos(a*Math.PI/180),cy+r*Math.sin(a*Math.PI/180)].map(v=>v.toFixed(1)).join(' ');
  const hand=(x,y,z,f,sh)=>`<g transform="translate(${x} ${y}) scale(${z})"><rect x="-40" y="-3" width="36" height="46" fill="${sh}"/><rect x="-6" y="-6" width="40" height="50" rx="11" fill="${f}"/><rect x="8" y="-6" width="66" height="15" rx="7.5" fill="${f}"/><path d="M20 21 H34 M20 32 H33" stroke="${sh}" stroke-width="2.5" stroke-linecap="round"/><rect x="2" y="-13" width="30" height="13" rx="6.5" transform="rotate(-14 2 -13)" fill="${f}"/></g>`;
  const label=(x,y,size,f,t)=>`<text x="${x}" y="${y}" text-anchor="middle" fill="${f}" style="font-family:ThmanyahSans,Tahoma,sans-serif;font-size:${size}px;font-weight:700">${t}</text>`;

  // كل مقرر: اسمه، كلمة تميّزه، ورسمته. D غامق، M متوسط، T فاتح، G أرضية، g و h تدرجات.
  const COURSES=[
    {name:'فلسفة العلوم السلوكية',match:/فلسف/,draw({D,M,G,T}){ // عقل تُفتح أبوابه بابًا داخل باب
      let o=`<g transform="translate(36 154) scale(1.36)"><path d="M62 0 C28 0 10 22 10 48 C10 54 8 58 4 66 L-4 80 C-6 84 -3 86 2 87 L6 88 L5 97 L9 101 L7 106 C6 116 12 120 22 119 L36 117 L38 146 H104 C100 120 122 100 122 60 C122 24 96 0 62 0Z" fill="${T}"/>`;
      for(const [w,f] of [[76,M],[56,G],[36,D],[17,IV]])o+=d(`M${68-w/2} 88 V${n(88-w*.52-8)} A${w/2} ${w/2} 0 0 1 ${68+w/2} ${n(88-w*.52-8)} V88Z`,f);
      return o+'</g>';}},
    {name:'الأخلاق والاعتبارات المهنية',match:/[أا]خلاق/,draw({M,T,g,s}){ // ميزان
      let o=R(116,176,8,122,IV,2)+c(120,172,9,IV)+R(84,296,72,10,IV,3)+l('M46 190 H194',IV,6,RL);
      for(const x of [46,194])o+=l(`M${x} 192 L${x-30} 252 M${x} 192 L${x+30} 252`,T,2)+d(`M${x-36} 252 H${x+36} A36 26 0 0 1 ${x-36} 252Z`,g);
      return o+c(46,237,14,s)+R(181,224,26,27,M,2);}},
    {name:'اضطراب طيف التوحد',match:/توحد/,draw({M,T,tint}){ // رمز التنوع العصبي
      const p='M120 236 C94 182 32 186 32 236 C32 286 94 290 120 236 C146 182 208 186 208 236 C208 286 146 290 120 236Z';
      return [IV,tint[0],T,tint[1],M,tint[1],T,tint[0]].map((f,m)=>`<path d="${p}" pathLength="160" fill="none" stroke="${f}" stroke-width="25" stroke-dasharray="20.4 139.6" stroke-dashoffset="${-m*20}"/>`).join('');}},
    {name:'مبادئ تحليل السلوك التطبيقي',match:/مباد[ئى]/,draw({D,T,g}){ // سابق، سلوك، نتيجة: إصبع يدفع الصف
      return [9,14,20,28,38].map((a,j)=>{const x=76+j*31;return `<g transform="rotate(${a} ${x+15} 296)"><rect x="${x}" y="192" width="15" height="104" fill="${g}"/><rect x="${x+15}" y="192" width="6" height="104" fill="${D}"/></g>`;}).join('')+q(-200,296,640,24,D)+hand(6,190,1,IV,T);}},
    {name:'مفهوم القياس',match:/القياس/,draw({D,T}){ // ساعة إيقاف وعدّ التكرار
      let o=R(80,158,20,16,IV,3)+R(72,150,36,11,IV,4)+`<g transform="rotate(42 90 234)">${R(83,160,14,14,T,3)}</g>`+c(90,234,62,IV)+c(90,234,51,D);
      for(let a=0;a<360;a+=30)o+=l(`M${polar(90,234,45,a)}L${polar(90,234,a%90?40:36,a)}`,T,2.6);
      o+=d(`M90 234 V194 A40 40 0 0 1 ${polar(90,234,40,-30)}Z`,T)+c(90,234,5,IV);
      for(let m=0;m<4;m++)o+=l(`M${172+m*13} 262 V300`,IV,5,RL);
      return o+l('M164 294 L219 268',T,5,RL);}},
    {name:'التقييم في تحليل السلوك التطبيقي',match:/^التقييم(?! الوظيفي)/,draw({D,M,T}){ // قائمة فحص تحت عدسة
      let o=R(52,170,112,150,IV,6)+R(84,160,48,20,T,5);
      for(let m=0;m<4;m++){const y=204+m*28;o+=R(64,y-8,16,16,m<3?M:T,3)+(m<3?tick(72,y,5,IV,3):'')+R(90,y-3.5,m%2?46:60,7,T,3);}
      return o+l('M186 274 L214 308',IV,13,RL)+c(162,246,38,D)+c(162,246,30,M)+tick(162,246,14,IV,7);}},
    {name:'تدخلات تغيير السلوك',match:/تدخل|تغيير السلوك/,draw({D,M,T,G}){ // لوحة التعزيز بالنجوم
      let o=R(22,176,196,122,D,10)+R(22,176,196,122,'none',10,` stroke="${T}" stroke-width="2.5"`);
      for(let m=0;m<5;m++){const [x,y]=m<3?[56+m*64,210]:[88+(m-3)*64,262];o+=c(x,y,21,m<4?M:G)+(m<4?star(x,y,15,IV):`<circle cx="${x}" cy="${y}" r="20" fill="none" stroke="${T}" stroke-width="2" stroke-dasharray="4 5"/>`);}
      return o;}},
    {name:'برمجة اكتساب المهارات',match:/اكتساب/,draw({T,g,h}){ // متعلم يصعد درجات المهارة
      let o='';for(let j=0;j<5;j++)o+=q(j*48,304-j*25,48,60+j*25,j<4?h:g)+q(j*48,304-j*25,48,4,j<4?T:IV);
      return o+c(120,176,12,IV)+l('M120 194 L117 222',IV,17,RL)+l('M117 224 L110 252 M118 224 L139 222 L143 227',IV,8,RL)+l('M121 197 L140 206',IV,6,RL)+star(216,182,14,IV);}},
    {name:'بروتوكولات التقييم',match:/بروتوكول/,draw({D,T}){ // شبكة المهارات والمعالم
      let o='';[5,3,4,2,5,1].forEach((k,x)=>{for(let m=0;m<6;m++)o+=R(24+x*33,288-m*23,28,18,m<k?(m===k-1?IV:T):D,2);});
      return o+q(24,311,193,3,T);}},
    {name:'نهج تحليلات السلوك',match:/^(ال)?نهج/,draw({M,T}){ // جلسة تدريب فردية على طاولة
      return R(56,262,128,8,IV,3)+q(66,270,7,50,T)+q(167,270,7,50,T)+c(38,190,19,T)+d('M10 320 V250 A28 34 0 0 1 66 246 L92 252 V262 H62 V320Z',T)+c(204,210,16,IV)+d('M228 320 V260 A24 28 0 0 0 180 258 L158 254 V262 H182 V320Z',IV)+R(98,236,20,26,M,2)+R(124,236,20,26,IV,2)+star(134,249,7,M);}},
    {name:'تطبيقات خاصة',match:/تطبيقات خاصة/,draw({D,M,T}){ // التغذية، النوم، استخدام الحمام، السلامة
      return [[26,146],[124,146],[26,232],[124,232]].map(([x,y])=>R(x,y,90,78,D,8)).join('')+c(71,185,24,T)+c(71,185,15,M)+l('M37 166 V204',IV,5,RL)+l('M105 166 V204',IV,5,RL)+d('M176 162 A25 25 0 1 0 192 196 A21 21 0 0 1 176 162Z',IV)+c(186,170,2.6,T)+c(196,180,2,T)+d('M71 244 C84 262 90 270 90 280 A19 19 0 0 1 52 280 C52 270 58 262 71 244Z',T)+d('M169 245 L192 253 V272 C192 287 182 295 169 301 C156 295 146 287 146 272 V253Z',IV)+tick(169,272,10,M,6);}},
    {name:'التدريب والإشراف',match:/التدريب/,draw({D,M,T}){ // نمذجة أمام المتدربين
      return R(98,162,120,82,D,5)+R(98,162,120,82,'none',5,` stroke="${T}" stroke-width="2.5"`)+l('M114 226 L138 206 L158 214 L198 180',T,5,RL)+c(50,186,17,IV)+d('M24 320 V230 A26 24 0 0 1 72 218 L112 204 L115 213 L76 238 V320Z',IV)+bust(96,324,1.12,M)+bust(152,324,1.12,T)+bust(208,324,1.12,M);}},
    {name:'إدارة الفصول الدراسية',match:/الفصول|الصفوف/,draw({D,M,T}){ // صف دراسي
      return R(40,150,160,66,D,4)+R(40,150,160,66,'none',4,` stroke="${IV}" stroke-width="3"`)+l('M58 172 H122 M58 188 H104',T,4,RL)+star(172,183,14,IV)+[60,120,180].map(x=>bust(x,262,.78,M)).join('')+q(-200,262,640,4,D)+[32,120,208].map(x=>bust(x,318,1.05,x===120?IV:T)).join('');}},
    {name:'إدارة السلوك التنظيمي',match:/تنظيم/,draw({D,T}){ // هيكل فريق عمل
      return l('M120 196 V232 M44 262 V232 H196 V262 M120 232 V262',T,4)+[[120,216,1.1,IV],[44,304,.86,T],[120,304,.86,T],[196,304,.86,T]].map(([x,y,z,f])=>c(x,y-32*z,37*z,D)+`<g transform="translate(0 ${n(-6*z)})">${bust(x,y-1,.8*z,f)}</g>`).join('');}},
    {name:'إشراف متقدم',match:/[إا]شراف متقدم/,draw({D,M,T}){ // مشرف يتابع جلسة على الشاشة
      return R(24,120,192,122,D,6)+R(24,120,192,122,'none',6,` stroke="${T}" stroke-width="3"`)+bust(78,222,1.1,M)+bust(164,222,.86,T)+R(98,204,46,5,IV,2)+c(200,136,5,IV)+c(120,254,25,IV)+d('M66 320 A54 42 0 0 1 174 320Z',IV);}},
    {name:'التصميم التجريبي',match:/التجريبي/,draw({D,M,G}){ // تصميم الانعكاس ABAB
      let o=R(22,156,196,148,IV,5);
      for(const x of [74,122,170])o+=l(`M${x} 168 V280`,M,1.8,' stroke-dasharray="4 4"');
      o+=l('M36 168 V282 H208',D,3);
      for(const p of [[[42,262],[52,256],[64,260]],[[82,232],[94,206],[112,190]],[[130,240],[142,256],[160,262]],[[178,224],[188,200],[204,182]]])o+=l('M'+p.map(v=>v.join(' ')).join(' L'),G,3.5,RL)+p.map(([x,y])=>c(x,y,4.5,G)).join('');
      return o+[[55,'A'],[98,'B'],[146,'A'],[190,'B']].map(([x,t])=>label(x,299,13,G,t)).join('');}},
    {name:'التقييم الوظيفي',match:/الوظيفي/,draw({D,M,G,T}){ // ما تحت سطح السلوك: وظيفته
      return q(-200,204,640,116,D)+d('M84 204 L112 158 L130 178 L144 148 L170 204Z',IV)+d('M144 148 L170 204 H138Z',T)+d('M46 204 H200 L184 262 L136 318 L90 300 L56 256Z',M)+d('M138 204 H200 L184 262 L136 318Z',G)+l('M-200 204 H440',T,1.5)+l('M150 278 L176 306',IV,11,RL)+c(124,250,37,IV)+c(124,250,29,D)+label(124,265,42,IV,'؟');}},
    {name:'الممارسات القائمة على الأدلة',match:/الأدلة|الادلة/,draw({D,M,T,G}){ // مجلدات أبحاث موثقة
      return [[290,34,172,M],[264,48,150,T],[238,38,160,IV]].map(([y,x,w,f])=>R(x,y,w,23,f,3)+q(x+14,y,5,23,D)+q(x+w-26,y,5,23,D)).join('')+c(120,204,37,D)+c(120,204,31,IV)+tick(120,204,15,G,8);}},
  ];
  // وحدات البرنامج المهني (إدارة السلوك التنظيمي). أرقامها تبدأ من 100 حتى لا تختلط بأرقام المقررات.
  const UNITS=[
    {match:/[أا]ساسيات/,draw({D,M,T,G}){ // منشأة قائمة على طبقات الأساس
      let o=R(78,150,84,92,IV,3);
      for(let y=0;y<3;y++)for(let x=0;x<3;x++)o+=R(90+x*23,162+y*24,14,15,y===2&&x===1?D:M,2);
      return o+q(112,222,16,20,D)+q(-200,242,640,4,IV)+R(62,250,116,17,T,2)+R(42,271,156,17,M,2)+R(22,292,196,17,T,2)+l('M62 258.500 H178 M42 279.500 H198 M22 300.500 H218',D,1.6,' stroke-dasharray="26 5" opacity=".55"');}},
    {match:/[أا]داء التنظيمي|[إا]دارة ال[أا]داء/,draw({D,T,g,h}){ // أداء يرتفع حتى يتجاوز خط الهدف
      let o=l('M24 210 H216',IV,3,' stroke-dasharray="9 7"');
      [44,60,52,76,102].forEach((v,i)=>o+=R(30+i*38,304-v,26,v+20,i===4?g:h,3));
      return o+l('M43 250 L81 234 L119 242 L157 218 L195 192',T,4.5,RL)+[[43,250],[81,234],[119,242],[157,218]].map(([x,y])=>c(x,y,6,D)+c(x,y,3.6,T)).join('')+star(195,184,15,IV)+q(-200,304,640,20,D);}},
    {match:/ثقافة/,draw({D,M,T,s}){ // فريق حول طاولة واحدة
      let o='<g transform="translate(9.600 13) scale(.92)">'+c(120,236,92,D);
      for(let i=0;i<8;i++){const a=i*45+22.5;o+=`<g transform="rotate(${a} 120 236)"><ellipse cx="120" cy="164" rx="23" ry="12" fill="${i%2?M:T}"/><circle cx="120" cy="166" r="10" fill="${IV}"/></g>`;}
      return o+c(120,236,50,s)+c(120,236,34,D)+d('M120 256 C104 243 100 236 100 229 A10 10 0 0 1 120 226 A10 10 0 0 1 140 229 C140 236 136 243 120 256Z',IV)+'</g>';}},
    {match:/التدريب والتطوير|تطوير/,draw({D,M,T}){ // تعليمات، نمذجة، تطبيق، تغذية راجعة: دورة تتكرر
      let o='<g transform="translate(12 14) scale(.9)">';for(let i=0;i<4;i++)o+=`<g transform="rotate(${i*90} 120 234)">`+l('M150 162 A78 78 0 0 1 192 204',T,5,RL)+l('M193 190 L192 205 L178 202',T,5,RL)+'</g>';
      o+=[[120,156],[198,234],[120,312],[42,234]].map(([x,y])=>c(x,y,23,D)+c(x,y,19,M)).join('');
      return o+l('M111 149 H129 M111 156 H129 M111 163 H122',IV,3.4,RL)+c(198,234,8,IV)+l('M182 234 Q198 220 214 234 Q198 248 182 234Z',IV,3)+star(120,312,12,IV)+tick(42,234,9,IV,5)+bust(120,268,1.18,IV)+'</g>';}},
    {match:/ال[أا]جر|المبني على ال[أا]داء/,draw({D,M,T,g}){ // مكافأة تكبر مع كل إنجاز
      let o='';[2,4,7].forEach((k,i)=>{const x=52+i*68;for(let m=0;m<k;m++){const y=292-m*13;o+=`<ellipse cx="${x}" cy="${y+8}" rx="27" ry="9" fill="${D}"/><ellipse cx="${x}" cy="${y}" rx="27" ry="9" fill="${m===k-1?g:m%2?T:M}"/>`;}
        const top=292-(k-1)*13;o+=c(x,top-32,14,IV)+tick(x,top-32,6.5,M,4.5);});
      return o+q(-200,309,640,14,D);}},
    {match:/النظم/,draw({D,M,T}){ // مدخلات، عملية، مخرجات، وتغذية راجعة
      let o=l('M58 226 H182',T,5)+l('M196 254 V292 H44 V258',T,4,' stroke-dasharray="8 6"'+RL)+l('M35 267 L44 256 L53 267',T,4,RL);
      for(let a=0;a<360;a+=45)o+=`<rect x="112" y="179" width="16" height="94" rx="4" transform="rotate(${a} 120 226)" fill="${IV}"/>`;
      return o+c(120,226,37,IV)+c(120,226,17,D)+R(18,200,52,52,M,8)+l('M32 217 H56 M32 226 H56 M32 235 H48',IV,3.6,RL)+R(170,200,52,52,M,8)+tick(196,227,11,IV,6)+l('M74 220 L82 226 L74 232 M158 220 L166 226 L158 232',IV,4,RL);}},
    {match:/نهائي/,draw({D,M,T}){ // ورقة معتمدة بختم
      return R(48,156,130,160,IV,6)+l('M70 184 H156 M70 204 H156 M70 224 H132',T,5,RL)+l('M70 262 H110 M70 280 H100',T,4,RL)+d('M150 268 L140 316 L160 304 L178 316 L172 268Z',M)+c(160,258,32,D)+c(160,258,26,M)+star(160,258,16,IV);}},
    {match:/مشروع/,draw({D,M,T}){ // خطة تتحول إلى تنفيذ
      return R(28,164,184,136,D,8)+R(28,164,184,136,'none',8,` stroke="${T}" stroke-width="2.5"`)+[[44,3],[102,2],[160,1]].map(([x,k],j)=>R(x,178,46,8,T,3)+Array.from({length:k},(_,m)=>R(x,194+m*32,46,26,j===2?IV:M,4)).join('')).join('')+tick(183,207,8,M,5);}},
  ];
  // مقرر غير معروف: كتاب مفتوح
  const GENERIC={draw:({D,T})=>d('M120 200 C96 180 62 178 34 186 V290 C62 282 96 284 120 304Z',IV)+d('M120 200 C144 180 178 178 206 186 V290 C178 282 144 284 120 304Z',T)+l('M52 212 C68 208 86 210 102 218 M52 236 C68 232 86 234 102 242 M52 260 C68 256 86 258 102 266',T,4,RL)+l('M188 212 C172 208 154 210 138 218 M188 236 C172 232 154 234 138 242 M188 260 C172 256 154 258 138 266',D,4,RL)};

  // Official English names, in the order of COURSES (academy document: مقررات رخصة تحليل السلوك التطبيقي).
  const ENGLISH=['Philosophy of Behavioral Science','Ethics and Professional Considerations','Autism Spectrum Disorders','Principles of ABA','Concept of Measurement','Assessment in ABA','Behavior Change Interventions','Skill Acquisition Programming','Assessment Protocols','Behavior Analytics Approaches','Special Applications','Supervision and Training','Classroom and Session Control','Organizational Behavior Management','Advanced Supervision for Behavior Analysts','Experimental Design','PFA & SBT','Evidence Based Practices (EBP)'];
  function find(name,courseKey){
    const clean=String(name||'').trim(),byName=COURSES.findIndex(x=>x.name===clean);if(byName>=0)return byName;
    const near=COURSES.findIndex(x=>x.match.test(clean));if(near>=0)return near;
    const no=Number((/^course_(\d+)$/.exec(String(courseKey||''))||[])[1]);
    return no>=1&&no<=COURSES.length?no-1:-1;
  }
  function findUnit(title){const at=UNITS.findIndex(x=>x.match.test(String(title||'')));return at<0?-1:100+at;}
  let uid=0;
  function colors(index,term){return TERM[((Number(term)||(index>=0&&index<100?Math.floor(index/3)+1:1))-1)%TERM.length]||TERM[0];}
  function art(index,term){
    const [G,D,M,T]=colors(index,term),k='cp'+(++uid),u=v=>`url(#${k}${v})`;
    const lg=(id,a,b)=>`<linearGradient id="${k}${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
    return `<defs>${lg('g',IV,T)}${lg('h',M,D)}${lg('b',G,D)}<radialGradient id="${k}s" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="${IV}"/><stop offset="1" stop-color="${M}"/></radialGradient></defs><rect x="-400" y="0" width="1040" height="320" fill="${u('b')}"/>`+
      ((index>=100?UNITS[index-100]:COURSES[index])||GENERIC).draw({G,D,M,T,g:u('g'),h:u('h'),s:u('s'),tint:G==='#1733C4'?['#C9D0F0','#6C82EC']:[T,M]});
  }
  function lines(name){
    const out=[''];for(const w of String(name||'').trim().split(/\s+/)){const last=out[out.length-1];if(last&&(last+' '+w).length>13)out.push(w);else out[out.length-1]=(last+' '+w).trim();}
    return out;
  }
  function title(name){
    let rows=lines(name),size=34,step=37;if(rows.length>3||rows.some(r=>r.length>15)){size=26;step=29;}rows=rows.slice(0,4);
    return rows.map((t,j)=>`<text x="222" y="${46+j*step}" direction="rtl" text-anchor="start" fill="${IV}" style="font-family:ThmanyahDisplay,'IBM Plex Sans Arabic',Tahoma,sans-serif;font-size:${size}px;font-weight:500">${esc(t)}</text>`).join('');
  }
  const svg=(box,body,cls)=>`<svg class="${cls||''}" viewBox="${box}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${body}</svg>`;
  root.SulukeraPosters={
    TERM,names:COURSES.map(x=>x.name),english:ENGLISH,find,findUnit,colors,
    poster:(index,term,name,cls)=>svg('0 0 240 320',art(index,term)+title(name),cls),   // بوستر كامل مع الاسم
    thumb:(index,term,cls)=>svg('20 132 200 188',art(index,term),cls),                  // الرسمة فقط، للقوائم
    scene:(index,term,cls)=>svg('0 116 240 204',art(index,term),cls),                   // الرسمة عريضة، لأعلى الصفحة
  };
})(window);
