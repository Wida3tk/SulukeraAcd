export function combinedEvidenceAttendance(lesson,previous,payload){
 if(lesson.subject_key!=='off_5zwxxi_course_18'||Number(lesson.week)!==3)return payload;
 const score=Math.max(Number(previous.w3_attend)||0,Number(payload.w3_attend)||0);
 if(!(score>0)||score>3)return payload;
 const second=Math.max(Number(previous.w2_attend)||0,score);
 return {...payload,w3_attend:score,w3_attendEntered:true,w2_attend:second,w2_attendEntered:true,w2_attendProvisional:false,w2_attendNote:second===3?'':'احتُسب حضور المحاضرة الثانية من الثالثة لأنها تغطي الجزأين؛ تُحدّث الدرجة عند استكمال مشاهدة الثالثة.'};
}
