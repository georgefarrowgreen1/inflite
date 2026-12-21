-- Hive 10.1 data sync (docs/hive-sync-keys.md). Each record is sealed under the account's sync key and signed by the
-- member that wrote it; the server keeps the newest version of each and a revision per account for the change feed.
CREATE TABLE IF NOT EXISTS hive_sync_records (
 owner TEXT NOT NULL, kind TEXT NOT NULL, id TEXT NOT NULL, version INTEGER NOT NULL CHECK(version >= 1),
 epoch INTEGER NOT NULL CHECK(epoch >= 1), sealed TEXT NOT NULL, writer TEXT NOT NULL, sig TEXT NOT NULL,
 rev INTEGER NOT NULL, updated_at INTEGER NOT NULL,
 PRIMARY KEY(owner,kind,id)
);
CREATE INDEX IF NOT EXISTS hive_sync_records_rev ON hive_sync_records(owner,rev);
CREATE TABLE IF NOT EXISTS hive_sync_revs (
 owner TEXT PRIMARY KEY, rev INTEGER NOT NULL DEFAULT 0
);

INSERT INTO atlas_schema(id,version,updated_at) VALUES(1,18,CAST(strftime('%s','now') AS INTEGER)*1000)
 ON CONFLICT(id) DO UPDATE SET version=MAX(version,excluded.version),updated_at=excluded.updated_at;
