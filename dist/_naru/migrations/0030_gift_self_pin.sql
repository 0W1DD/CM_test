-- The staff may pin a participant to give to themselves (the draw still
-- never does). SQLite cannot drop a CHECK, so the table is rebuilt without
-- the one against it; nothing points at gift_entries.
CREATE TABLE gift_entries_new (
  week TEXT NOT NULL,
  profile_id TEXT NOT NULL REFERENCES profiles (id),
  recipient_id TEXT REFERENCES profiles (id),
  pinned INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1)),
  content TEXT CHECK (content IS NULL OR length(content) <= 5000),
  submitted_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (week, profile_id)
);
INSERT INTO gift_entries_new (week, profile_id, recipient_id, pinned, content,
  submitted_at, created_at, updated_at)
SELECT week, profile_id, recipient_id, pinned, content, submitted_at,
  created_at, updated_at
FROM gift_entries;
DROP TABLE gift_entries;
ALTER TABLE gift_entries_new RENAME TO gift_entries;
CREATE INDEX gift_entries_recipient ON gift_entries (week, recipient_id);
