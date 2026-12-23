/* Professional programme cohorts and unit completion, shared by the admin page, the trainee portal and the Worker.
   The first cohort ("main") is the programme record itself and is never rewritten here. Later cohorts live in
   professionalPrograms/<id>/cohorts/<cN> and hold only their own schedule; titles, files and questions stay shared. */
(function(root){
  const MAIN='main',MAIN_BATCH='PRO-OBM-P';
  const batchOf=id=>!id||id===MAIN?MAIN_BATCH:`${MAIN_BATCH}-D${String(id).slice(1)}`;
  const idOfBatch=batch=>{const match=String(batch||'').trim().match(/^PRO-OBM-P-D(\d{1,3})$/i);return match?'c'+Number(match[1]):MAIN;};
  const idFor=(enrollment,student)=>/^c\d{1,3}$/.test(enrollment?.cohortId||'')?enrollment.cohortId:enrollment?.cohortId===MAIN?MAIN:idOfBatch(student?.batch);
  const list=program=>[{id:MAIN,name:program?.mainCohortName||'الدفعة الأولى',batch:MAIN_BATCH,published:true},...Object.entries(program?.cohorts||{}).filter(([id])=>/^c\d+$/.test(id)).sort(([a],[b])=>Number(a.slice(1))-Number(b.slice(1))).map(([id,c])=>({id,name:c.name||id,batch:batchOf(id),startDate:c.startDate||'',published:c.status==='published'}))];
  const nextId=program=>'c'+Math.max(2,...Object.keys(program?.cohorts||{}).map(id=>Number(id.slice(1))+1).filter(Number.isFinite));
  /* The programme exactly as one cohort sees it. A cohort never inherits another cohort's dates, links, lecturers or exams. */
  function view(program,id){
    if(!program||!id||id===MAIN)return program;
    const cohort=program.cohorts?.[id]||{},open=cohort.status==='published',tracks={};
    for(const [trackKey,track] of Object.entries(program.tracks||{})){
      const units={};
      for(const [unitKey,unit] of Object.entries(track.units||{})){
        const mine=cohort.tracks?.[trackKey]?.units?.[unitKey]||{},sessions={};
        for(const key of ['session_1','session_2','session_3','session_4','session_5']){
          const base=unit.sessions?.[key]||{},s=mine.sessions?.[key]||{},order=Number(key.slice(8));
          sessions[key]={order,title:base.title||`اللقاء ${order}`,pdfUrl:base.pdfUrl||'',...(base.sheetResources?{sheetResources:base.sheetResources}:{}),durationMinutes:base.durationMinutes||120,scheduledAt:s.scheduledAt||'',scheduledDate:s.scheduledDate||'',zoomUrl:s.zoomUrl||'',recordingUrl:s.recordingUrl||''};
        }
        units[unitKey]={order:unit.order,title:unit.title,description:unit.description||'',discussionQuestions:unit.discussionQuestions||{},...(unit.standardDurationMinutes?{standardDurationMinutes:unit.standardDurationMinutes}:{}),status:open&&mine.status==='published'?'published':'draft',lecturerUserId:mine.lecturerUserId||'',...(mine.examDate?{examDate:mine.examDate}:{}),sessions};
      }
      tracks[trackKey]={...track,units};
      if(track.project)tracks[trackKey].project={...track.project,dueAt:cohort.tracks?.[trackKey]?.projectDueAt||''};
    }
    return {title:program.title,description:program.description,version:program.version,status:open?program.status:'draft',cohortId:id,cohortName:cohort.name||id,startDate:cohort.startDate||'',finalExam:cohort.finalExam||{},tracks};
  }
  const views=program=>program?list(program).map(c=>({...c,program:view(program,c.id)})):[];
  /* These two units were designed without a discussion; other units wait until their questions are published. */
  const hasDiscussion=(trackKey,unitKey)=>!(trackKey==='track_1'&&(unitKey==='unit_2'||unitKey==='unit_3'));
  const questionKeys=unit=>['q1','q2'].filter(key=>String(unit?.discussionQuestions?.[key]||'').trim());
  function unitState({trackKey,unitKey,unit,sessionKeys=['session_1','session_2','session_3','session_4','session_5'],record={},answers={},assignments=[]}){
    const id=`${trackKey}_${unitKey}`,required=questionKeys(unit),discussionRequired=required.length>0||hasDiscussion(trackKey,unitKey);
    const material=record.materialReviewed===true||record.completed===true||sessionKeys.length>0&&sessionKeys.every(key=>{
      const live=record.sessions?.[key]||{};
      return Number(live.attendancePercent)>=80||live.attended===true||assignments.some(a=>a.unit_id===id&&a.session_key===key&&Number(a.approved)===1);
    });
    const discussion=required.length>0&&required.every(key=>String(answers?.[key]||'').trim()),examRequired=unit?.exam?.enabled===true,examPassed=!examRequired||record.examPassed===true;
    return {record,answers,material,discussionRequired,discussion,examRequired,examPassed,complete:material&&(discussion||!discussionRequired)&&examPassed,
      steps:1+(discussionRequired?1:0)+(examRequired?1:0),done:(material?1:0)+(discussionRequired&&discussion?1:0)+(examRequired&&examPassed?1:0)};
  }
  /* Official results only; the exam list is what this cohort has actually sat. */
  const approved=results=>Object.entries(results||{}).filter(([,r])=>r?.approved===true&&r.evaluated===true);
  const examTally=(results,examIds)=>({passed:approved(results).filter(([,r])=>r.passed===true).length,total:new Set([...(examIds||[]),...approved(results).map(([id])=>id)]).size});
  root.SulukeraPro={MAIN,batchOf,idOfBatch,idFor,list,nextId,view,views,hasDiscussion,questionKeys,unitState,approved,examTally};
})(typeof globalThis!=='undefined'?globalThis:this);
