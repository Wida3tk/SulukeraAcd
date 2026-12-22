-- Trainee inquiries. Every question reaches the administration first; the trainee never sees who it was forwarded to.
CREATE TABLE IF NOT EXISTS inquiries (
  id TEXT PRIMARY KEY,
  student_key TEXT NOT NULL,
  student_name TEXT NOT NULL,
  subject_key TEXT NOT NULL,
  subject_name TEXT NOT NULL,
  batch TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL CHECK (kind IN ('content','homework','access','other')),
  lecture INTEGER CHECK (lecture BETWEEN 1 AND 4),
  question TEXT NOT NULL,
  reply TEXT,
  replied_at TEXT,
  clarification TEXT,
  clarified_at TEXT,
  final_reply TEXT,
  final_replied_at TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','forwarded','drafted','answered')),
  lecturer_id TEXT,
  lecturer_name TEXT NOT NULL DEFAULT '',
  forward_note TEXT NOT NULL DEFAULT '',
  draft TEXT,
  asked_at TEXT NOT NULL,
  held_at TEXT NOT NULL,
  seen_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_inquiries_student ON inquiries(student_key,created_at);
CREATE INDEX IF NOT EXISTS idx_inquiries_status ON inquiries(status,asked_at);
CREATE INDEX IF NOT EXISTS idx_inquiries_lecturer ON inquiries(lecturer_id,status);
CREATE TABLE IF NOT EXISTS inquiry_events (
  id TEXT PRIMARY KEY,
  inquiry_id TEXT NOT NULL REFERENCES inquiries(id),
  action TEXT NOT NULL,
  actor TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_inquiry_events ON inquiry_events(inquiry_id,created_at);
