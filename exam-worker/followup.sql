-- Follow-up log: who contacted a trainee, when, and what was agreed. Never shown to the trainee.
CREATE TABLE IF NOT EXISTS trainee_followups (
  id TEXT PRIMARY KEY,
  student_key TEXT NOT NULL,
  note TEXT NOT NULL,
  actor TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_trainee_followups ON trainee_followups(student_key,created_at);
