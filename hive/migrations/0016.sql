-- Account confirms the Fitness and Calendar write before Hive stores its receipt.
CREATE TABLE IF NOT EXISTS hive_ride_receipts (
 owner TEXT NOT NULL, conversation_id TEXT NOT NULL, id TEXT NOT NULL,
 ride_id TEXT NOT NULL, revision INTEGER NOT NULL, calendar_id TEXT NOT NULL, calendar_version INTEGER NOT NULL,
 day TEXT NOT NULL, start_at INTEGER NOT NULL, end_at INTEGER NOT NULL, timezone TEXT NOT NULL,
 route_name TEXT NOT NULL, created_at INTEGER NOT NULL,
 PRIMARY KEY(owner,conversation_id,id),
 FOREIGN KEY(owner,conversation_id) REFERENCES atlas_conversations(owner,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS hive_ride_receipts_recent ON hive_ride_receipts(owner,conversation_id,created_at DESC,id DESC);

CREATE TRIGGER IF NOT EXISTS hive_conversation_ride_confirmed AFTER INSERT ON hive_ride_receipts
BEGIN
 INSERT INTO hive_conversation_events(owner,conversation_id,seq,kind,entry_id)
 VALUES(NEW.owner,NEW.conversation_id,1+COALESCE((SELECT MAX(seq) FROM hive_conversation_events
 WHERE owner=NEW.owner AND conversation_id=NEW.conversation_id),0),'ride_receipt',NEW.id);
END;

INSERT INTO atlas_schema(id,version,updated_at) VALUES(1,16,CAST(strftime('%s','now') AS INTEGER)*1000)
 ON CONFLICT(id) DO UPDATE SET version=MAX(version,excluded.version),updated_at=excluded.updated_at;
