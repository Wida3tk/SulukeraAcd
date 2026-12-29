/* A saved exam is not a complete course result while coursework is unrecorded. */
function isCourseworkFieldEntered(g,week,field){if(!g)return false;const key=week+'_'+field,flag=g[key+'Entered']??g[week]?.[field+'Entered'],value=g[week]?.[field]??g[key];if(flag===false||field==='attend'&&g[week+'_attendProvisional']===true&&Number(value)===0)return false;if(value===null||value===undefined||value===''||!Number.isFinite(Number(value)))return false;return flag===true||Number(value)>0;}
function isGradeComplete(g){return isExamEntered(g)&&['w1','w2','w3','w4'].every(w=>['attend','hw','disc'].every(f=>isCourseworkFieldEntered(g,w,f)));}
// Unfinished courses are left out, never counted as zero or as a partial total. Null means nothing is complete yet.
function completedAverage(grades){const totals=grades.filter(isGradeComplete).map(calcTotal);return totals.length?Math.round(totals.reduce((sum,total)=>sum+total,0)/totals.length):null;}
function gradeFieldDisplay(g,week,field){if(field==='attend'&&!isCourseworkFieldEntered(g,week,field))return 'لم يتم الرصد';return isCourseworkFieldEntered(g,week,field)?String(g[week]?.[field]??g[week+'_'+field]):'لم تُرصد';}
function hasRecordedCourseGrade(g){return isExamEntered(g)||['w1','w2','w3','w4'].some(w=>['attend','hw','disc'].some(f=>isCourseworkFieldEntered(g,w,f)));}
function normalizeCourseworkWeek(g,week){return {...g[week],...Object.fromEntries(['attend','hw','disc'].map(field=>[field,isCourseworkFieldEntered(g,week,field)?(g[week]?.[field]??g[week+'_'+field]):null]))};}
function gradeWeekDisplay(g,week){return ['attend','hw','disc'].every(f=>isCourseworkFieldEntered(g,week,f))?String(['attend','hw','disc'].reduce((sum,f)=>sum+Number(g[week]?.[f]??g[week+'_'+f]),0)):'لم تُرصد';}
