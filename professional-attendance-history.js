/* Remove only attendance owned by an import; retain learning progress and an audit copy. */
function professionalAttendanceRemovalPlan(root, hash, programId, actor, now) {
  const record=root.professionalPrograms?.[programId]?.attendanceImports?.[hash];
  if(!record)throw Error('IMPORT_NOT_FOUND');
  const updates={},removed={},base=`professionalPrograms/${programId}`;
  const fields=['attendancePercent','attendanceMinutes','meetingDurationMinutes','attendanceStatus','attended','present','zoomNames','attendanceImportedAt','attendanceSourceHash'];
  for(const [studentKey,programs] of Object.entries(root.professionalProgress||{})) {
    const unit=programs?.[programId]?.units?.[record.unitId],session=unit?.sessions?.[record.sessionKey];
    if(session?.attendanceSourceHash!==hash)continue;
    const path=`professionalProgress/${studentKey}/${programId}/units/${record.unitId}`;
    removed[studentKey]=Object.fromEntries(fields.filter(f=>session[f]!==undefined).map(f=>[f,session[f]]));
    fields.forEach(f=>updates[`${path}/sessions/${record.sessionKey}/${f}`]=null);
    const remaining=Object.entries(unit.sessions||{}).filter(([key,s])=>key!==record.sessionKey&&s.attendancePercent!==undefined&&s.attendancePercent!==null&&Number.isFinite(Number(s.attendancePercent)));
    updates[`${path}/attendancePercent`]=remaining.length?Math.round(remaining.reduce((n,[,s])=>n+Number(s.attendancePercent),0)/5):null;
    updates[`${path}/attendanceUpdatedAt`]=now;
  }
  const productivityRemoved=[];
  for(const [period,lecturers] of Object.entries(root.lecturerProductivity||{}))for(const [username,data] of Object.entries(lecturers))for(const [key,meeting] of Object.entries(data.meetings||{})) {
    if(meeting.programId!==programId||meeting.sourceHash!==hash)continue;
    // Keep a shared meeting if another imported register still supports it.
    const shared=Object.entries(root.professionalPrograms?.[programId]?.attendanceImports||{}).some(([h,r])=>h!==hash&&Date.parse(r.meetingStart)===Date.parse(meeting.startsAt)&&Date.parse(r.meetingEnd)===Date.parse(meeting.endsAt));
    if(shared)continue;
    const path=`lecturerProductivity/${period}/${username}/meetings/${key}`;
    productivityRemoved.push({path,record:meeting});updates[path]=null;
  }
  updates[`${base}/attendanceImportArchive/${hash}_${Date.parse(now)}`]={original:record,attendance:removed,productivity:productivityRemoved,removedAt:now,removedBy:actor};
  updates[`${base}/attendanceImports/${hash}`]=null;
  return {updates,count:Object.keys(removed).length};
}
const professionalAttendanceImporterOriginal=renderProfessionalAttendanceImporter;
const professionalAttendanceApproveOriginal=approveProfessionalAttendance;
approveProfessionalAttendance=async function(){
  if(!isAdminRole())return;
  const p=professionalAttendancePreview;if(!p)return;
  let imports;
  try{imports=(await fbRef(`professionalPrograms/${PROFESSIONAL_PROGRAM_ID}/attendanceImports`).once('value')).val()||{};}
  catch(error){showToast('⚠️ تعذر التحقق من السجلات السابقة. حاول مرة أخرى قبل الاعتماد.');return;}
  if(Object.values(imports).some(r=>(r.cohortId||'main')===professionalCohortId&&r.unitId===p.unitId&&r.sessionKey===p.sessionKey)){
    showToast('⚠️ لهذا اللقاء سجل معتمد. أزل السجل السابق من القائمة أولًا ثم ارفع الملف الصحيح.');return;
  }
  if(imports[p.hash]){showToast('⚠️ هذا الملف معتمد للقاء آخر؛ راجعه في قائمة السجلات قبل إعادة رفعه.');return;}
  return professionalAttendanceApproveOriginal();
};
renderProfessionalAttendanceImporter=function(program){
  const units=professionalAttendanceUnits(program);
  const rows=Object.entries(professionalAttendanceImportsData||{}).filter(([,r])=>(r.cohortId||'main')===professionalCohortId).sort(([,a],[,b])=>String(b.importedAt).localeCompare(String(a.importedAt)));
  return professionalAttendanceImporterOriginal(program)+`<details class="card pa-fold" data-key="registers"><summary class="card-title">سجلات الحضور المعتمدة (${rows.length})</summary>${rows.length?`<p class="pa-note">للتصحيح: أزل السجل الخاطئ، ثم ارفع الملف الصحيح واعتمده. تُحفظ نسخة أرشيفية قبل الإزالة، ولا تتغير المشاهدة أو المناقشات أو الاختبارات.</p><div class="table-wrap"><table><thead><tr><th>الوحدة</th><th>اللقاء</th><th>الملف</th><th>المتدربون</th><th></th></tr></thead><tbody>${rows.map(([hash,r])=>`<tr><td>${escapeHtml(units.find(u=>u.unitId===r.unitId)?.unit.title||r.unitId)}</td><td>${escapeHtml(String(r.sessionKey).replace('session_','اللقاء '))}</td><td>${escapeHtml(r.fileName||'سجل Zoom')}</td><td>${Number(r.studentsCount)||0}</td><td><button class="btn btn-sm btn-danger" data-attendance-hash="${escapeHtml(hash)}" onclick="removeProfessionalAttendanceImport(this.dataset.attendanceHash,this)">إزالة السجل</button></td></tr>`).join('')}</tbody></table></div>`:'<p class="ah-empty">لا توجد سجلات معتمدة.</p>'}</details>`;
};
async function removeProfessionalAttendanceImport(hash,button){
  if(!isAdminRole())return;
  // The first press asks; only the second one removes.
  if(button&&button.dataset.sure!=='1'){button.dataset.sure='1';button.textContent='تأكيد إزالة الحضور';return;}
  if(button)button.disabled=true;
  try{
    const root=(await fbRef().once('value')).val()||{};
    const plan=professionalAttendanceRemovalPlan(root,hash,PROFESSIONAL_PROGRAM_ID,currentUser.username||currentUser.id||'admin',new Date().toISOString());
    await fbRef().update(plan.updates);
    // Patch only affected fields locally too, including students omitted from a corrected file.
    for(const [path,value] of Object.entries(plan.updates)){
      const parts=path.split('/');let node;
      if(parts[0]==='professionalProgress')node=professionalProgressData;
      else if(parts[0]==='lecturerProductivity')node=lecturerProductivityData;
      else continue;
      parts.shift();const last=parts.pop();for(const part of parts){node[part]??={};node=node[part];}if(value===null)delete node[last];else node[last]=value;
    }
    delete professionalAttendanceImportsData[hash];professionalAttendancePreview=null;
    renderProfessionalProgressAdmin();showToast(`✅ تمت إزالة السجل وأثره عن ${plan.count} متدرب/ة. يمكنك رفع الصحيح الآن.`);
  }catch(error){console.error('remove attendance import',error);showToast('⚠️ تعذر إزالة السجل؛ لم يتم اعتماد الإزالة. حدّث الصفحة وحاول مرة أخرى.');}
  finally{if(button)button.disabled=false;}
}
