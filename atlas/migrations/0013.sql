-- Owner-selected sources and dated, bounded observations for a running project brief.
CREATE TABLE IF NOT EXISTS atlas_project_briefs (
 owner TEXT NOT NULL, id TEXT NOT NULL, title TEXT NOT NULL,
 revision INTEGER NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
 sources_json TEXT NOT NULL, snapshots_json TEXT NOT NULL,
 PRIMARY KEY(owner,id)
);
CREATE INDEX IF NOT EXISTS atlas_project_briefs_recent ON atlas_project_briefs(owner,updated_at DESC,id);

INSERT INTO atlas_schema(id,version,updated_at) VALUES(1,13,CAST(strftime('%s','now') AS INTEGER)*1000)
 ON CONFLICT(id) DO UPDATE SET version=MAX(version,excluded.version),updated_at=excluded.updated_at;
