-- The conversation keeps its original workspace. New clients can select a
-- separate mode and read-only repository for each answer.
ALTER TABLE atlas_turns ADD COLUMN turn_mode TEXT CHECK(turn_mode IN ('research','developer','personal','fitness','tasks'));
ALTER TABLE atlas_turns ADD COLUMN turn_repository TEXT;

INSERT INTO atlas_schema(id,version,updated_at) VALUES(1,14,CAST(strftime('%s','now') AS INTEGER)*1000)
 ON CONFLICT(id) DO UPDATE SET version=MAX(version,excluded.version),updated_at=excluded.updated_at;
