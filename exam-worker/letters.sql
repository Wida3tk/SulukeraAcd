-- Official letters: request -> review -> approval (number, stamp) -> email.
-- An empty student_key is a person with no academy account; the plan is then chosen by staff.
CREATE TABLE IF NOT EXISTS official_letters (
  id TEXT PRIMARY KEY, request_id TEXT UNIQUE, student_key TEXT NOT NULL DEFAULT '', student_name TEXT NOT NULL, student_id TEXT NOT NULL DEFAULT '', plan TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL, wording TEXT NOT NULL CHECK(wording IN ('m','f')), recipient TEXT NOT NULL DEFAULT '', title TEXT NOT NULL, body TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('draft','submitted','returned','issued','rejected','revoked')), version INTEGER NOT NULL DEFAULT 1,
  number TEXT UNIQUE, token TEXT UNIQUE, stamp_id TEXT, signatory TEXT NOT NULL DEFAULT '', signatory_title TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '',
  email_to TEXT NOT NULL DEFAULT '', email_status TEXT NOT NULL DEFAULT '', email_error TEXT NOT NULL DEFAULT '', email_at TEXT,
  created_by TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, submitted_by TEXT, submitted_at TEXT, decided_by TEXT, decided_at TEXT, issued_at TEXT,
  request_synced INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS official_letters_status ON official_letters(status,updated_at);
CREATE TABLE IF NOT EXISTS letter_events (id TEXT PRIMARY KEY, letter_id TEXT NOT NULL, action TEXT NOT NULL, actor TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS letter_events_letter ON letter_events(letter_id,created_at);
CREATE TABLE IF NOT EXISTS letter_counters (year TEXT PRIMARY KEY, last INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS letter_stamps (id TEXT PRIMARY KEY, image TEXT NOT NULL, created_by TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS letter_settings (id INTEGER PRIMARY KEY CHECK(id=1), stamp_id TEXT, signatory TEXT NOT NULL DEFAULT '', signatory_title TEXT NOT NULL DEFAULT '', updated_by TEXT NOT NULL, updated_at TEXT NOT NULL);
