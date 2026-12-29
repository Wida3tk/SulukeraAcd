// Graduates: trainees of a graduation project that administration has completed (project status "completed").
// Display only. Accounts stay active and grades, transcripts and attendance are never touched from here.
const graduatesAdmin={keys:null,projects:null,loading:null};
function graduationCompleted(data){return !!data?.available&&data.project?.status==='completed';}
function graduateKeys(projects){return new Set((projects||[]).filter(item=>item.project?.status==='completed').flatMap(item=>(item.students||[]).filter(row=>Number(row.eligible)===1).map(row=>row.student_key)));}
function isGraduateStudent(student){return !!student?._fbKey&&!!graduatesAdmin.keys?.has(student._fbKey)&&SulukeraStudentAccount.isActive(student);}
function graduateBadge(student){return isGraduateStudent(student)?' <span class="badge badge-pass" data-graduate>متخرج</span>':'';}
function loadGraduates(){
  if(graduatesAdmin.keys||graduatesAdmin.loading||currentUser?.role!=='admin')return graduatesAdmin.loading;
  const user=currentUser;
  graduatesAdmin.loading=secureAdminExamRequest('/admin/graduation-projects')
    .then(result=>{if(currentUser===user){graduatesAdmin.projects=result.projects||[];graduatesAdmin.keys=graduateKeys(result.projects);filterStudents();}})
    .catch(error=>console.warn('Graduates unavailable',error)).finally(()=>{graduatesAdmin.loading=null;});
  return graduatesAdmin.loading;
}
