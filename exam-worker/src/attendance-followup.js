import {attendanceEligibleStudents} from './zoom-attendance-sync.js';

const PERIOD_DAYS = 70;

// One row per delivered lecture: whether Zoom's report arrived, and each enrolled student's live and recorded attendance.
export function attendanceLectures({lessons, reports, attendance, progress, root}, now = Date.now()) {
  const byStudent = rows => new Map(rows.map(row => [row.lesson_id + '|' + row.student_key, row]));
  const attended = byStudent(attendance), watched = byStudent(progress);
  return lessons
    .filter(l => l.status === 'published' && Date.parse(l.opens_at) <= now && Date.parse(l.opens_at) > now - PERIOD_DAYS * 86400000)
    .map(l => ({
      id: l.id,
      subjectKey: l.subject_key,
      subject: root.subjects?.[l.subject_key]?.name || l.subject_key,
      batch: root.subjects?.[l.subject_key]?.batch || '',
      week: l.week,
      opensAt: l.opens_at,
      closesAt: l.closes_at,
      hasRecording: !!l.recording_url,
      hasReport: reports.some(r => (JSON.parse(r.result_json || '{}').targets || []).includes(l.id)),
      students: attendanceEligibleStudents(l.id, root, lessons).map(({key}) => {
        const live = attended.get(l.id + '|' + key), seen = watched.get(l.id + '|' + key);
        return {
          key,
          percent: live?.percent ?? null,
          recorded: live?.approved_by === 'automatic-recording-watch',
          watched: seen?.duration_seconds > 0 ? Math.min(100, Math.round(seen.watched_seconds / seen.duration_seconds * 100)) : 0,
        };
      }),
    }));
}
