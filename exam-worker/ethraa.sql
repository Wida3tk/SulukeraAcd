-- Ethraa graduates' membership. Additive only: no existing table changes.
CREATE TABLE IF NOT EXISTS ethraa_items (id TEXT PRIMARY KEY,kind TEXT NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL DEFAULT '',data TEXT NOT NULL DEFAULT '{}',published INTEGER NOT NULL DEFAULT 0,pinned INTEGER NOT NULL DEFAULT 0,sort_order INTEGER NOT NULL DEFAULT 0,publish_at TEXT,created_by TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS ethraa_items_kind ON ethraa_items(kind,published);
-- mode: granted (admin added an older graduate) or revoked (admin closed access). No row = automatic rule.
CREATE TABLE IF NOT EXISTS ethraa_access (student_key TEXT PRIMARY KEY,mode TEXT NOT NULL CHECK(mode IN ('granted','revoked')),note TEXT NOT NULL DEFAULT '',updated_by TEXT NOT NULL,updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ethraa_settings (key TEXT PRIMARY KEY,value TEXT NOT NULL,updated_by TEXT NOT NULL,updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ethraa_agreements (student_key TEXT NOT NULL,version INTEGER NOT NULL,accepted_at TEXT NOT NULL,PRIMARY KEY(student_key,version));
CREATE TABLE IF NOT EXISTS ethraa_attempts (id TEXT PRIMARY KEY,item_id TEXT NOT NULL,student_key TEXT NOT NULL,mode TEXT NOT NULL,correct INTEGER NOT NULL,total INTEGER NOT NULL,percent INTEGER NOT NULL,answers TEXT NOT NULL,domains TEXT NOT NULL,seconds INTEGER NOT NULL DEFAULT 0,submitted_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS ethraa_attempts_student ON ethraa_attempts(student_key,submitted_at);
CREATE TABLE IF NOT EXISTS ethraa_cards (student_key TEXT NOT NULL,item_id TEXT NOT NULL,status TEXT NOT NULL,box INTEGER NOT NULL,next_review_at TEXT NOT NULL,reviews INTEGER NOT NULL,updated_at TEXT NOT NULL,PRIMARY KEY(student_key,item_id));
-- Sessions watched, roadmap steps done, announcements read.
CREATE TABLE IF NOT EXISTS ethraa_done (student_key TEXT NOT NULL,item_id TEXT NOT NULL,updated_at TEXT NOT NULL,PRIMARY KEY(student_key,item_id));
CREATE TABLE IF NOT EXISTS ethraa_daily (student_key TEXT NOT NULL,day TEXT NOT NULL,item_id TEXT NOT NULL,question_index INTEGER NOT NULL,choice INTEGER NOT NULL,correct INTEGER NOT NULL,answered_at TEXT NOT NULL,PRIMARY KEY(student_key,day));
-- One row per student per Riyadh day with any activity; feeds the streak.
CREATE TABLE IF NOT EXISTS ethraa_activity (student_key TEXT NOT NULL,day TEXT NOT NULL,PRIMARY KEY(student_key,day));
-- The graduate's own licence exam date drives the countdown.
CREATE TABLE IF NOT EXISTS ethraa_profile (student_key TEXT PRIMARY KEY,exam_date TEXT,exam_type TEXT NOT NULL DEFAULT '',updated_at TEXT NOT NULL);
-- Daily dose finished (one row per student per Riyadh day).
CREATE TABLE IF NOT EXISTS ethraa_dose (student_key TEXT NOT NULL,day TEXT NOT NULL,completed_at TEXT NOT NULL,PRIMARY KEY(student_key,day));
-- Success wall: graduate submits, administration approves before anyone sees it.
CREATE TABLE IF NOT EXISTS ethraa_wins (student_key TEXT PRIMARY KEY,display_name TEXT NOT NULL,license TEXT NOT NULL,year INTEGER NOT NULL,tip TEXT NOT NULL DEFAULT '',status TEXT NOT NULL CHECK(status IN ('pending','approved','rejected')),created_at TEXT NOT NULL,reviewed_by TEXT NOT NULL DEFAULT '',reviewed_at TEXT);
