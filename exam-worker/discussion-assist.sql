CREATE TABLE IF NOT EXISTS discussion_assist (
 task_key TEXT NOT NULL, source_version TEXT NOT NULL, day TEXT NOT NULL,
 neurons REAL NOT NULL DEFAULT 0, note_json TEXT,
 PRIMARY KEY(task_key,source_version)
);
CREATE INDEX IF NOT EXISTS discussion_assist_day ON discussion_assist(day);
