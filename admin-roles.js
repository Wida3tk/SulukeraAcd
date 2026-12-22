/* Admin profiles inside the existing admin role: full administration, administrative assistant, and executive (view only).
   Student-facing pages and data are not touched. */
(function(root){
  const PROFILES={full:'إدارة كاملة',assistant:'مساعد إداري',executive:'اطلاع فقط (المدير التنفيذي)'};
  // Pages the administrative assistant can open. Edit this list to widen or narrow her access.
  const ASSISTANT_PAGES=['dashboard','alerts','inquiries','traineefollowup','productivity','students','student-profile','cards','certificates','studentpreview','schedule','exams','coursework','discussionreview','professionalstudents','professionalprogress'];
  const EXECUTIVE_PAGES=['dashboard'];
  const RESOLVED=['completed','rejected','issued','revoked'];
  const FOLLOW_UP_TYPES=['exam_postponement','postpone','leave'];
  const DAY_NAMES=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
  const esc=value=>typeof escapeHtml==='function'?escapeHtml(value):String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const V=f=>{try{return f();}catch(error){return undefined;}};
  const ICONS={inbox:'M3 13h5l2 3h4l2-3h5M5 5h14l2 8v6H3v-6z',user:'M16 19v-1a4 4 0 0 0-8 0v1M12 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6M19 8v6M22 11h-6',card:'M3 6h18v12H3zM7 10h4M7 14h6M15 10h2',check:'M20 6 9 17l-5-5',calendar:'M4 6h16v14H4zM4 10h16M9 3v4M15 3v4',compass:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M15.5 8.5l-2 5-5 2 2-5z',clock:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7v5l3 2',users:'M17 20v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M21 20v-1a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',layers:'M12 3 2 8l10 5 10-5zM2 13l10 5 10-5',chart:'M4 20V10M10 20V4M16 20v-7M22 20H2',flag:'M5 21V4h11l-1 4 1 4H5',spark:'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6'};
  const ic=name=>`<span class="ar-ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${ICONS[name]||ICONS.spark}"/></svg></span>`;
  const sectionOpen=(tone,icon,title)=>`<section class="ops-card ar-card ar-tone-${tone}"><div class="ops-card-head"><div><div class="ops-card-title">${ic(icon)}${title}</div>`;
  const fmt=n=>new Intl.NumberFormat('en-US',{maximumFractionDigits:1}).format(Number(n)||0);

  function adminProfile(user=V(()=>currentUser)){
    if(user?.role!=='admin')return null;
    return PROFILES[user.adminProfile]?user.adminProfile:'full';
  }
  const isAssistant=()=>adminProfile()==='assistant';
  const isExecutive=()=>adminProfile()==='executive';
  function adminProfileLabel(user){return PROFILES[adminProfile(user)]||'';}
  function adminPageAllowed(pageId){
    const profile=adminProfile();
    if(!profile||profile==='full')return true;
    return (profile==='assistant'?ASSISTANT_PAGES:EXECUTIVE_PAGES).includes(pageId);
  }
  function visibleAdminNavGroups(){
    const profile=adminProfile();
    if(!profile||profile==='full')return adminNavGroups;
    return adminNavGroups.map(group=>({...group,items:group.items.flatMap(item=>{
      if(!item.tabs)return adminPageAllowed(item.id)?[item]:[];
      const tabs=item.tabs.filter(tab=>adminPageAllowed(tab.id));
      return tabs.length?[{...item,id:tabs[0].id,label:tabs.length===1?tabs[0].label:item.label,tabs}]:[];
    })})).filter(group=>group.items.length);
  }
  function adminDashboardLabel(){return isAssistant()?'مهامي اليوم':isExecutive()?'الوضع العام':'لوحة التحكم';}

  // ── time helpers (Riyadh, like the rest of the system)
  const riyadhDate=(d=new Date())=>d.toLocaleDateString('en-CA',{timeZone:'Asia/Riyadh'});
  const monthKey=(d=new Date())=>riyadhDate(d).slice(0,7);
  function shiftMonth(month,delta){const [y,m]=month.split('-').map(Number);const d=new Date(Date.UTC(y,m-1+delta,1));return `${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,'0')}`;}
  function monthLabel(month){const [y,m]=month.split('-').map(Number);return new Intl.DateTimeFormat('ar-SA-u-nu-latn',{month:'long',calendar:'gregory',timeZone:'UTC'}).format(new Date(Date.UTC(y,m-1,1)));}
  const dayOf=iso=>iso?riyadhDate(new Date(iso)):'';
  const daysAgo=iso=>{const t=Date.parse(iso||'');return Number.isFinite(t)?(Date.now()-t)/86400000:Infinity;};

  // ── requests
  function requestIsOpen(request){
    const status=request.status||'pending';
    if(RESOLVED.includes(status))return false;
    if(status==='approved'&&!FOLLOW_UP_TYPES.includes(request.type))return false;
    return true;
  }
  function staffAssignees(){
    return (V(()=>users)||[]).filter(user=>user.role==='admin'&&adminProfile(user)!=='executive'&&user.username);
  }
  function assigneeName(username){
    if(!username)return '';
    if(username===V(()=>currentUser)?.username)return 'أنت';
    return staffAssignees().find(user=>user.username===username)?.name||username;
  }
  function requestAssignControl(request){
    if(!requestIsOpen(request))return request.assignedTo?`<span class="badge badge-info">كان مسندًا إلى ${esc(assigneeName(request.assignedTo))}</span>`:'';
    if(adminProfile()==='full'){
      const options=[`<option value="">— غير مسند —</option>`,...staffAssignees().map(user=>`<option value="${esc(user.username)}" ${request.assignedTo===user.username?'selected':''}>${esc(user.username===V(()=>currentUser)?.username?`أنا (${user.name})`:user.name)}</option>`)];
      return `<label class="ar-assign"><span>المسؤول</span><select onchange="assignStudentRequest('${esc(request._fbKey)}',this.value)">${options.join('')}</select></label>`;
    }
    if(!request.assignedTo)return '<span class="badge badge-warn">غير مسند</span>';
    return request.assignedTo===V(()=>currentUser)?.username?'<span class="badge badge-admin">مسند إليك</span>':`<span class="badge badge-info">مسند إلى ${esc(assigneeName(request.assignedTo))}</span>`;
  }
  async function assignStudentRequest(requestKey,username){
    if(adminProfile()!=='full')return showToast('⚠️ الإسناد متاح للإدارة فقط');
    const request=(V(()=>studentRequestsData)||[]).find(item=>item._fbKey===requestKey);
    if(!request)return showToast('⚠️ لم يتم العثور على الطلب');
    const now=new Date().toISOString();
    const payload=username?{assignedTo:username,assignedAt:now,assignedBy:V(()=>currentUser)?.username||'admin'}:{assignedTo:null,assignedAt:null,assignedBy:null};
    try{
      await fbRef('studentRequests/'+requestKey).update(payload);
      Object.assign(request,username?payload:{assignedTo:'',assignedAt:'',assignedBy:''});
      await saveActivityLog({action:username?'إسناد طلب طالب':'إلغاء إسناد طلب طالب',targetType:'student_request',targetKey:requestKey,targetLabel:request.title||getStudentRequestTypeLabel(request.type),studentKey:request.studentKey||'',details:username?`المسؤول: ${assigneeName(username)}`:''});
      showToast(username?'✅ تم إسناد الطلب':'✅ تم إلغاء الإسناد');
    }catch(error){console.error('Assign request error',error);showToast('⚠️ تعذر إسناد الطلب');}
  }

  // ── lecturer productivity (existing lecturerProductivity data + weekly schedule)
  function scheduledHours(lecturerName,month,untilIso){
    const name=String(lecturerName||'').trim();if(!name)return 0;
    const slots=Object.values(V(()=>scheduleData)?.weekly||{}).filter(slot=>slot.active!==false&&!slot.archivedAt&&String(slot.lecturer||'').trim()===name);
    if(!slots.length)return 0;
    const [y,m]=month.split('-').map(Number),days=new Date(Date.UTC(y,m,0)).getUTCDate();let total=0;
    for(let d=1;d<=days;d++){
      const date=new Date(Date.UTC(y,m-1,d)),iso=date.toISOString().slice(0,10);
      if(untilIso&&iso>untilIso)break;
      const dayName=DAY_NAMES[date.getUTCDay()];
      for(const slot of slots){
        if(slot.day!==dayName)continue;
        if(slot.termStartDate&&iso<slot.termStartDate)continue;
        if(slot.termEndDate&&iso>slot.termEndDate)continue;
        total+=typeof getTimeRangeHours==='function'?getTimeRangeHours(slot.timeStart,slot.timeEnd):0;
      }
    }
    return total;
  }
  function productivityRows(month=monthKey()){
    if(typeof lecturerHoursRows!=='function')return [];
    const current=month===monthKey(),until=current?riyadhDate():null,previous=shiftMonth(month,-1);
    const prevById=new Map(lecturerHoursRows(previous).map(row=>[row.id,row]));
    return lecturerHoursRows(month).map(row=>{
      const planned=scheduledHours(row.name,month,until);
      return {...row,planned,delivery:planned>0?Math.round(row.automatic/planned*100):null,previousDirect:prevById.get(row.id)?.direct||0};
    }).filter(row=>row.direct>0||row.office>0||row.planned>0).sort((a,b)=>b.direct-a.direct);
  }
  const deliveryClass=pct=>pct===null?'':pct>=90?'ar-good':pct>=70?'ar-warn':'ar-bad';
  function productivityCard({detailed=true,month=monthKey()}={}){
    const rows=productivityRows(month),allLecturers=(V(()=>users)||[]).filter(user=>user.role==='lecturer').length;
    const recorded=typeof lecturerHoursRows==='function'?lecturerHoursRows(month).filter(row=>row.recorded).length:0;
    const max=Math.max(1,...rows.map(row=>Math.max(row.total,row.planned)));
    const legend=detailed?`<div class="ar-legend"><span><i style="background:#0C40FB"></i>Zoom (تلقائي)</span><span><i style="background:#6C8DFD"></i>إنتاجية يدوية</span><span><i style="background:#E39A2C"></i>إضافية</span><span><i style="background:#B9C6DC"></i>مكتبية</span><span><i class="ar-plan-key"></i>المجدول حتى اليوم</span></div>`:`<div class="ar-legend"><span><i style="background:#0C40FB"></i>الساعات المنجزة</span><span><i class="ar-plan-key"></i>المجدول حتى اليوم</span></div>`;
    const bar=row=>{
      const seg=(value,color)=>value>0?`<span style="width:${(value/max*100).toFixed(2)}%;background:${color}"></span>`:'';
      const inner=detailed?seg(row.automatic,'#0C40FB')+seg(row.manual,'#6C8DFD')+seg(row.extra,'#E39A2C')+seg(row.office,'#B9C6DC'):seg(row.direct,'#0C40FB');
      return `<div class="ar-bar">${inner}${row.planned>0?`<b class="ar-plan" style="right:${Math.min(100,row.planned/max*100).toFixed(2)}%"></b>`:''}</div>`;
    };
    const body=rows.length?`<div class="ar-table-wrap"><table class="ar-table"><thead><tr><th>المحاضر</th><th style="width:38%">الساعات</th><th>المنجز</th><th>المجدول حتى اليوم</th><th>Zoom مقابل المجدول</th><th>الشهر الماضي</th></tr></thead><tbody>${rows.map(row=>`<tr><td><strong>${esc(row.name)}</strong></td><td>${bar(row)}</td><td><strong>${fmt(detailed?row.total:row.direct)} س</strong></td><td>${row.planned?fmt(row.planned)+' س':'<span class="ar-muted">غير مربوط بالجدول</span>'}</td><td>${row.delivery===null?'<span class="ar-muted">—</span>':`<span class="ar-cell ${deliveryClass(row.delivery)}">${row.delivery}%</span>`}</td><td class="ar-muted">${fmt(row.previousDirect)} س</td></tr>`).join('')}</tbody></table></div>`:'<div class="ops-empty">لا توجد ساعات مسجلة أو محاضرات مجدولة لهذا الشهر بعد.</div>';
    return `${sectionOpen('indigo','clock',`إنتاجية المحاضرين — ${esc(monthLabel(month))}`)}<div class="ops-card-note">ساعات Zoom تُحسب تلقائيًا من الاجتماعات · المجدول محسوب من الجدول الأسبوعي حسب اسم المحاضر</div></div><div class="ar-head-actions"><span class="ar-pill ${recorded<allLecturers?'ar-warn':'ar-good'}">التغطية: ${recorded} من ${allLecturers} محاضر</span>${isExecutive()?'':`<button class="btn btn-sm" onclick="navTo('productivity',null)">فتح الساعات الإنتاجية</button>`}</div></div>${legend}${body}</section>`;
  }

  // ── shared data
  function todayContext(){
    const now=new Date(),todayIso=riyadhDate(now),todayName=new Intl.DateTimeFormat('ar-SA',{weekday:'long',timeZone:'Asia/Riyadh'}).format(now);
    const slots=Object.values(V(()=>scheduleData)?.weekly||{}).filter(slot=>typeof slotRunsOn==='function'?slotRunsOn(slot,todayIso):slot.active!==false&&!slot.archivedAt&&slot.day===todayName).sort((a,b)=>String(a.timeStart||'').localeCompare(String(b.timeStart||'')));
    const exams=Object.values(V(()=>examSchedulesData)||{}).filter(exam=>{if(exam.published===false||!exam.date||!exam.startTime||!exam.endTime)return false;const open=new Date(`${exam.date}T${String(exam.startTime).slice(0,5)}:00+03:00`),close=new Date(`${exam.date}T${String(exam.endTime).slice(0,5)}:00+03:00`);return now>=open&&now<=close;});
    return {todayIso,todayName,slots,exams};
  }
  function incompleteStudents(){
    return (V(()=>students)||[]).map((student,index)=>({student,index})).filter(item=>(typeof SulukeraStudentAccount==='undefined'||SulukeraStudentAccount.isActive(item.student))&&(!item.student.email||!item.student.phone||!item.student.program||!item.student.track||!item.student.batch));
  }
  function missingFields(student){return [['email','البريد'],['phone','الهاتف'],['program','البرنامج'],['track','المسار'],['batch','الدفعة']].filter(([key])=>!student[key]).map(([,label])=>label).join('، ');}
  const kpi=(label,value,sub,tone='blue',icon='spark',action='',extra='')=>`<${action?'button':'div'} class="ar-kpi ar-tone-${tone}" ${action?`onclick="${action}"`:''}><div class="ar-kpi-top">${ic(icon)}<span class="ar-kpi-label">${label}</span></div><div class="ar-kpi-value">${value}</div>${extra}<div class="ar-kpi-sub">${sub}</div></${action?'button':'div'}>`;
  function greeting(){const hour=Number(new Intl.DateTimeFormat('en-US',{hour:'numeric',hour12:false,timeZone:'Asia/Riyadh'}).format(new Date()));return hour<12?'صباح الخير':'مساء الخير';}

  // ── assistant dashboard: same calm surface as the director's, limited to her own work
  function assistantDashboardHtml(){
    const me=V(()=>currentUser)?.username,today=riyadhDate(),names=list=>list.slice(0,3).join('، ')+(list.length>3?'، وغيرهم':'');
    // Letter requests have their own row, filled by the letters page.
    const requests=(V(()=>studentRequestsData)||[]).filter(request=>requestIsOpen(request)&&request.type!=='certificate_request').sort((a,b)=>String(a.createdAt||'').localeCompare(String(b.createdAt||'')));
    const mine=requests.filter(request=>request.assignedTo===me),unassigned=requests.filter(request=>!request.assignedTo),old=mine.filter(request=>daysAgo(request.createdAt)>=3).length;
    const incomplete=incompleteStudents();
    const missingHours=typeof lecturerHoursRows==='function'?lecturerHoursRows(monthKey()).filter(row=>!row.recorded):[];
    const doneToday=(V(()=>activityLogsData)||[]).filter(item=>item.actorUsername===me&&dayOf(item.createdAt)===today).sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
    const {slots,exams}=todayContext();
    const studentName=request=>{const student=(V(()=>students)||[]).find(item=>item._fbKey===request.studentKey);return student?getStudentFullName(student):'متدرب';};
    const describe=request=>`${getStudentRequestTypeLabel(request.type)}: ${studentName(request)}`;
    const task=(tone,count,title,detail,page)=>count?`<button type="button" class="ah-task is-${tone}" onclick="navTo('${page}',null)"><b>${count}</b><span><strong>${title}</strong><small>${esc(detail)}</small></span></button>`:'';
    const clock=iso=>new Date(iso).toLocaleTimeString('ar-SA-u-nu-latn',{hour:'numeric',minute:'2-digit',timeZone:'Asia/Riyadh'});
    const quick=[['certificates','الإفادات والخطابات'],['inquiries','الاستفسارات'],['students','سجلات المتدربين'],['schedule','الجدول']];
    const slot=(name,source)=>`<div data-${name}-tasks>${source?source.tasks():''}</div>`;
    return `<div class="ops-dashboard ah">
      <header class="ah-head"><div><h2>${esc(new Intl.DateTimeFormat('ar-SA-u-nu-latn-ca-gregory',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Riyadh'}).format(new Date()))}</h2></div></header>
      <div class="ah-main">
        <div class="ah-side">
          <section class="ah-panel ah-attention"><header><h3>المطلوب الآن</h3></header>
            ${slot('inquiry',root.SulukeraInquiriesAdmin)}${slot('letter',root.SulukeraLettersAdmin)}
            ${task(old?'danger':'warn',mine.length,'طلبات متدربين مسندة إليك',`${old?`${old===1?'واحد ينتظر':old===2?'اثنان ينتظران':`${old} تنتظر`} منذ 3 أيام أو أكثر، `:''}${names(mine.map(describe))}`,'alerts')}
            ${slot('followup',root.SulukeraFollowup)}
            ${task('info',missingHours.length,`مشرفون بلا ساعات مسجلة في ${esc(monthLabel(monthKey()))}`,names(missingHours.map(row=>row.name)),'productivity')}
            ${task('info',unassigned.length,'طلبات متدربين تنتظر توزيع الإدارة',names(unassigned.map(describe)),'alerts')}
            <p class="ah-empty ah-clear">لا شيء ينتظرك الآن.</p>
          </section>
          ${incomplete.length?`<section class="ah-panel"><header><h3>سجلات ناقصة البيانات (${incomplete.length})</h3><button type="button" class="ah-link" onclick="navTo('students',null)">كل السجلات</button></header>${incomplete.slice(0,5).map(item=>`<button type="button" class="lt-row" onclick="openStudentProfile(${item.index})"><span><strong>${esc(getStudentFullName(item.student))}</strong><small>${esc(item.student.batch||'بلا دفعة')}، ينقص: ${esc(missingFields(item.student))}</small></span></button>`).join('')}</section>`:''}
        </div>
        <div class="ah-side">
          <section class="ah-panel"><header><h3>محاضرات اليوم</h3><button type="button" class="ah-link" onclick="navTo('schedule',null)">الجدول</button></header>
            ${slots.map(item=>`<div class="ah-slot"><time dir="ltr">${esc(String(item.timeStart||'').slice(0,5)||'—')}</time><span><strong>${esc(item.subject||'—')}</strong><small>${esc([item.lecturer,item.batch].filter(Boolean).join('، '))}</small></span></div>`).join('')||'<p class="ah-empty">لا توجد محاضرات اليوم.</p>'}
            ${exams.map(exam=>`<div class="ah-slot"><time>اختبار</time><span><strong>${esc(exam.subjectName||exam.title||'اختبار')}</strong><small>مفتوح حتى ${esc(String(exam.endTime).slice(0,5))}، ${esc(exam.batch||'')}</small></span></div>`).join('')}
          </section>
          <section class="ah-panel"><header><h3>ما أُنجز اليوم</h3></header>${doneToday.slice(0,8).map(item=>`<div class="ah-log"><strong>${esc(item.action||'تحديث')}</strong><small>${esc([item.targetLabel,clock(item.createdAt)].filter(Boolean).join('، '))}</small></div>`).join('')||'<p class="ah-empty">لم يُسجل إجراء باسمك اليوم بعد.</p>'}</section>
        </div>
      </div>
      <nav class="ah-block" aria-label="وصول سريع"><header><h3>وصول سريع</h3></header><div class="admin-quick-access">${quick.map(([id,label])=>`<button type="button" class="btn" onclick="navTo('${id}',null)">${label}</button>`).join('')}</div></nav>
    </div>`;
  }

  // ── executive dashboard (read only: no write actions are rendered)
  function batchHealthRows(){
    const known=typeof getAllKnownBatches==='function'?getAllKnownBatches():[...new Set((V(()=>students)||[]).map(s=>s.batch).filter(Boolean))];
    const same=(a,b)=>typeof sameBatchName==='function'?sameBatchName(a,b):a===b;
    const isActive=student=>typeof SulukeraStudentAccount==='undefined'||SulukeraStudentAccount.isActive(student);
    return known.map(batch=>{
      const batchStudents=(V(()=>students)||[]).filter(student=>same(student.batch,batch)&&isActive(student));
      const keys=new Set(batchStudents.map(student=>student._fbKey));
      const sections=(V(()=>subjects)||[]).filter(subject=>same(subject.batch,batch));
      const weekly=Object.values(V(()=>scheduleData)?.weekly||{}).filter(slot=>slot.active!==false&&!slot.archivedAt&&same(slot.batch,batch)).length;
      const open=(V(()=>studentRequestsData)||[]).filter(request=>requestIsOpen(request)&&keys.has(request.studentKey)).length;
      const professional=(typeof normalizeBatchName==='function'?normalizeBatchName(batch):String(batch)).startsWith('PRO-');
      return {batch,count:batchStudents.length,sections:sections.length,assigned:sections.filter(subject=>subject.lecturerUserId).length,weekly,open,professional};
    }).filter(row=>row.count>0);
  }
  function batchHealthCard(){
    const rows=batchHealthRows(),academic=rows.filter(row=>!row.professional),professional=rows.filter(row=>row.professional);
    const cell=(cls,text)=>`<span class="ar-cell ${cls}">${text}</span>`;
    const table=list=>`<div class="ar-table-wrap"><table class="ar-table"><thead><tr><th>الدفعة</th><th>الطلاب النشطون</th><th>الجدول الأسبوعي</th><th>إسناد المحاضرين</th><th>طلبات مفتوحة</th></tr></thead><tbody>${list.map(row=>`<tr><td><strong>${esc(row.batch)}</strong></td><td>${row.count}</td><td>${row.professional?'<span class="ar-muted">برنامج مباشر</span>':row.weekly?cell('ar-good',`${row.weekly} محاضرة`):cell('ar-bad','بلا جدول')}</td><td>${row.sections?cell(row.assigned===row.sections?'ar-good':row.assigned?'ar-warn':'ar-bad',`${row.assigned}/${row.sections}`):'<span class="ar-muted">—</span>'}</td><td>${cell(row.open===0?'ar-good':row.open<3?'ar-warn':'ar-bad',row.open)}</td></tr>`).join('')}</tbody></table></div>`;
    return `${sectionOpen('green','layers',`صحة الدفعات`)}<div class="ops-card-note">أخضر: مكتمل · أصفر: يحتاج متابعة · أحمر: ناقص</div></div></div>${academic.length?table(academic):'<div class="ops-empty">لا توجد دفعات أكاديمية نشطة.</div>'}${professional.length?`<div class="ar-subtitle">البرامج المباشرة</div>${table(professional)}`:''}</section>`;
  }
  function semesterCard(){
    const semester=Object.values(V(()=>semestersData)||{}).find(item=>item.status==='active');
    const today=riyadhDate();
    const upcoming=Object.values(V(()=>examSchedulesData)||{}).filter(exam=>exam.published!==false&&exam.date&&exam.date>=today).sort((a,b)=>String(a.date).localeCompare(String(b.date))).slice(0,4);
    let progress='';
    if(semester?.startDate&&semester?.endDate){
      const start=Date.parse(semester.startDate),end=Date.parse(semester.endDate),now=Date.parse(today);
      if(Number.isFinite(start)&&Number.isFinite(end)&&end>start){
        const totalWeeks=Math.max(1,Math.ceil((end-start)/604800000)),week=Math.min(totalWeeks,Math.max(0,Math.ceil((now-start+1)/604800000))),pct=Math.min(100,Math.max(0,Math.round((now-start)/(end-start)*100)));
        progress=`<div class="ar-note" style="margin:0 0 8px">الأسبوع ${week} من ${totalWeeks} · ${esc(semester.startDate)} — ${esc(semester.endDate)}</div><div class="ar-progress"><span style="width:${pct}%"></span></div>`;
      }
    }
    return `${sectionOpen('blue','flag',`الفصل الحالي`)}<div class="ops-card-note">${esc(semester?.name||'لا يوجد فصل نشط')}</div></div></div>${progress}<div class="ar-subtitle">الاختبارات القادمة</div>${upcoming.length?upcoming.map(exam=>`<div class="ar-row"><span class="ar-grow"><strong>${esc(exam.subjectName||exam.title||'اختبار')}</strong><small>${esc(exam.batch||'')}</small></span><span class="ar-muted">${esc(exam.date)}</span></div>`).join(''):'<div class="ops-empty">لا توجد اختبارات منشورة قادمة.</div>'}</section>`;
  }
  function sparkline(values,color){
    const max=Math.max(1,...values),w=120,h=30,step=values.length>1?w/(values.length-1):w;
    return `<svg class="ar-spark" viewBox="0 0 ${w} ${h+2}" aria-hidden="true"><polyline fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${values.map((v,i)=>`${(i*step).toFixed(1)},${(h+1-(v/max)*h).toFixed(1)}`).join(' ')}"/></svg>`;
  }
  function executiveDashboardHtml(){
    const month=monthKey(),months=[5,4,3,2,1,0].map(n=>shiftMonth(month,-n));
    const hours=months.map(m=>typeof lecturerHoursTotal==='function'?lecturerHoursTotal(m).direct:0);
    const activeStudents=(V(()=>students)||[]).filter(student=>typeof SulukeraStudentAccount==='undefined'||SulukeraStudentAccount.isActive(student)).length;
    const batches=batchHealthRows(),requests=V(()=>studentRequestsData)||[];
    const received=requests.filter(r=>daysAgo(r.createdAt)<=7).length,closed=requests.filter(r=>RESOLVED.concat('approved').includes(r.status)&&daysAgo(r.reviewedAt)<=7).length,open=requests.filter(requestIsOpen).length;
    const noSchedule=batches.filter(b=>!b.professional&&!b.weekly).map(b=>b.batch);
    const prodRows=productivityRows(month),totalLecturers=(V(()=>users)||[]).filter(u=>u.role==='lecturer').length,recorded=typeof lecturerHoursRows==='function'?lecturerHoursRows(month).filter(r=>r.recorded).length:0;
    const summary=[`${activeStudents} طالبًا نشطًا في ${batches.length} دفعة.`,`ساعات المحاضرين المسجلة في ${monthLabel(month)} حتى الآن ${fmt(hours[5])} ساعة (الشهر الماضي كاملًا: ${fmt(hours[4])} ساعة)، و${recorded} من ${totalLecturers} محاضرين لديهم ساعات مسجلة.`,`خلال آخر 7 أيام: ${received} طلبات طلاب جديدة و${closed} طلبات أُغلقت، و${open} مفتوحة حاليًا.`,noSchedule.length?`دفعات بلا جدول أسبوعي: ${noSchedule.join('، ')}.`:'جميع الدفعات الأكاديمية لها جدول أسبوعي.'].join(' ');
    const updated=new Date().toLocaleTimeString('ar-SA-u-nu-latn',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Riyadh'});
    return `<div class="ops-dashboard ar-dashboard">
      <header class="ar-hero ar-hero-exec"><div class="ar-hero-text"><div class="ar-hero-date">آخر تحديث: اليوم ${esc(updated)} · <span class="ar-hero-badge">اطلاع فقط</span></div><h2 class="ar-hero-title">${greeting()}، هذا وضع سلوكيرا في ${esc(monthLabel(month))}</h2><p class="ar-hero-line">${esc(summary)}</p></div><div class="ar-hero-art" aria-hidden="true"><i></i><i></i><i></i></div></header>
      <section class="ar-kpis">${kpi('الطلاب النشطون',activeStudents,'باستثناء الحسابات غير النشطة','blue','users')}${kpi('الدفعات النشطة',batches.length,`${batches.filter(b=>b.professional).length} منها برامج مباشرة`,'teal','layers')}${kpi(`ساعات المحاضرين — ${esc(monthLabel(month))}`,fmt(hours[5]),'آخر 6 أشهر · الشهر الحالي حتى اليوم','violet','clock','',sparkline(hours,'currentColor'))}${kpi('طلبات الطلاب المفتوحة',open,`آخر 7 أيام: ${received} جديدة، ${closed} أُغلقت`,'amber','inbox')}</section>
      ${productivityCard({detailed:false,month})}
      <section class="ar-grid">${batchHealthCard()}${semesterCard()}</section>
    </div>`;
  }

  function renderProfileDashboard(page){
    const profile=adminProfile();
    if(profile==='assistant'){page.innerHTML=assistantDashboardHtml();return true;}
    if(profile==='executive'){page.innerHTML=executiveDashboardHtml();return true;}
    return false;
  }

  // Assistant and executive cannot delete records, even if a delete button is reached.
  function guardDeletes(){
    ['deleteStudent','deleteUser','deleteSubject','deleteBatch','deleteProgram','deleteSemester','deleteSlot','deletePackage','deleteTrack','deleteUnit','removeProfessionalStudent','removeLegacyAcademicData'].forEach(name=>{
      const original=root[name];if(typeof original!=='function'||original.__adminGuarded)return;
      const guarded=function(...args){if(adminProfile()&&adminProfile()!=='full'){showToast('⚠️ الحذف متاح للإدارة الكاملة فقط');return;}return original.apply(this,args);};
      guarded.__adminGuarded=true;root[name]=guarded;
    });
  }

  Object.assign(root,{ADMIN_PROFILES:PROFILES,ADMIN_ASSISTANT_PAGES:ASSISTANT_PAGES,adminProfile,adminProfileLabel,adminPageAllowed,visibleAdminNavGroups,adminDashboardLabel,isAssistantAdmin:isAssistant,isExecutiveAdmin:isExecutive,requestIsOpen,requestAssignControl,assignStudentRequest,productivityRows,productivityCard,scheduledHours,assistantDashboardHtml,executiveDashboardHtml,renderProfileDashboard,guardDeletes});
  guardDeletes();
})(globalThis);
