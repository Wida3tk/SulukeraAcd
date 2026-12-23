import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {attendanceTargets,attendanceEligibleStudents} from './src/zoom-attendance-sync.js';
import {professionalRecordingKey} from './src/recording-professional-target.js';
import {planNightlyRecording} from './src/nightly-recording-sync.js';
const session=(date,id)=>({scheduledDate:date,scheduledAt:date+'T18:00',zoomUrl:'https://zoom.us/j/'+id});
const program={tracks:{track_1:{units:{unit_1:{status:'published',title:'A',sessions:{session_1:session('2026-10-05','86410858243')}}}}},cohorts:{c2:{name:'ثانية',status:'published',tracks:{track_1:{units:{unit_1:{status:'published',sessions:{session_1:session('2027-02-07','86410858243')}}}}}},c3:{name:'مسودة',status:'draft',tracks:{track_1:{units:{unit_1:{status:'published',sessions:{session_1:session('2027-03-07','86410858243')}}}}}}}};
const root={students:{a:{name:'أ',accountStatus:'active',planType:'PROFESSIONAL',batch:'PRO-OBM-P'},b:{name:'ب',accountStatus:'active',planType:'PROFESSIONAL',batch:'PRO-OBM-P-D2'}},professionalEnrollments:{a:{organizational_behavior:{status:'active'}},b:{organizational_behavior:{status:'active',cohortId:'c2'}}},subjects:{},enrollments:{}};
test('zoom attendance goes to the cohort that met, and drafts are ignored',()=>{
 const main=attendanceTargets({starts_at:'2026-10-05T15:00Z',meeting_id:'86410858243'},[],{},program),second=attendanceTargets({starts_at:'2027-02-07T15:00Z',meeting_id:'86410858243'},[],{},program);
 assert.deepEqual(main.professional.map(t=>t.cohort),['main']);assert.deepEqual(second.professional.map(t=>t.cohort),['c2']);
 assert.equal(attendanceTargets({starts_at:'2027-03-07T15:00Z',meeting_id:'86410858243'},[],{},program).professional.length,0);
 assert.deepEqual(attendanceEligibleStudents('track_1_unit_1/session_1',root,[]).map(s=>s.key),['a']);
 assert.deepEqual(attendanceEligibleStudents('track_1_unit_1/session_1@c2',root,[]).map(s=>s.key),['b']);
});
test('recordings are written inside the right cohort',()=>{
 assert(professionalRecordingKey('pro:track_1:unit_1:session_1').path.endsWith('/organizational_behavior/tracks/track_1/units/unit_1/sessions/session_1'));
 assert(professionalRecordingKey('pro:track_1:unit_1:session_1:c2').path.endsWith('/organizational_behavior/cohorts/c2/tracks/track_1/units/unit_1/sessions/session_1'));
 assert.throws(()=>professionalRecordingKey('pro:track_1:unit_1:session_1:main'),/INVALID/);
 const plan=planNightlyRecording('RushdABAT@gmail.com',{meetingId:'86410858243',topic:'A',id:'m'},{id:'f',start:'2027-02-07T15:00Z',end:'2027-02-07T17:00Z',size:9e8,type:'MP4'},[],program);
 if(plan.manifest)assert.equal(plan.manifest.lessonIds[0],'pro:track_1:unit_1:session_1:c2');else assert.fail(plan.reason);
});
test('exam lists and attempts compare cohorts for professional exams',()=>{
 const source=readFileSync(new URL('./src/index.js',import.meta.url),'utf8');
 assert.match(source,/SulukeraPro\.idOfBatch\(exam\.batch\) === cohortId/);assert.match(source,/SulukeraPro\.idOfBatch\(exam\.batch\) !== cohortId/);assert.match(source,/SulukeraPro\.idFor\(enrollment, student\) === SulukeraPro\.idOfBatch\(batch\)/);
});
