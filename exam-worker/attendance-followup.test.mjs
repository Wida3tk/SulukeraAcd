import test from 'node:test';
import assert from 'node:assert/strict';
import {attendanceLectures} from './src/attendance-followup.js';

test('lectures list only delivered, published ones with their enrolled students and both kinds of attendance', () => {
  const now = Date.parse('2026-12-10T12:00Z'), lesson = (id, opens_at, status = 'published') => ({id, subject_key: 's', week: 1, opens_at, closes_at: opens_at, status, recording_url: ''});
  const root = {
    students: {a: {accountStatus: 'active', planType: 'QBA'}, b: {accountStatus: 'active', planType: 'QBA'}, other: {accountStatus: 'active', planType: 'QBA'}},
    subjects: {s: {name: 'مقرر', batch: 'Q2', courseKey: 'course_09'}},
    enrollments: {1: {studentKey: 'a', subjectKey: 's'}, 2: {studentKey: 'b', subjectKey: 's'}},
  };
  const result = attendanceLectures({
    root,
    lessons: [lesson('done', '2026-12-08T15:00Z'), lesson('draft', '2026-12-08T15:00Z', 'draft'), lesson('future', '2027-01-03T15:00Z'), lesson('old', '2026-06-01T15:00Z')],
    reports: [{result_json: '{"targets":["done"]}'}],
    attendance: [{lesson_id: 'done', student_key: 'a', percent: 62, approved_by: 'automatic-recording-watch'}],
    progress: [{lesson_id: 'done', student_key: 'b', watched_seconds: 30, duration_seconds: 60}],
  }, now);
  assert.deepEqual(result.map(l => l.id), ['done']);
  assert.equal(result[0].hasReport, true);
  assert.deepEqual(result[0].students, [{key: 'a', percent: 62, recorded: true, watched: 0}, {key: 'b', percent: null, recorded: false, watched: 50}]);
});
