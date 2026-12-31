CREATE TABLE IF NOT EXISTS student_activations (
 token_hash TEXT PRIMARY KEY,
 student_key TEXT NOT NULL,
 created_by TEXT NOT NULL,
 created_at TEXT NOT NULL,
 expires_at TEXT NOT NULL,
 used_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_student_activations_student ON student_activations(student_key,created_at);
