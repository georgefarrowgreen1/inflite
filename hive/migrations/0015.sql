-- Durable conversation cursors share a commit with their underlying records.
-- Only record identifiers are kept here. The read API hydrates current records.
CREATE TABLE IF NOT EXISTS hive_conversation_events (
 owner TEXT NOT NULL, conversation_id TEXT NOT NULL, seq INTEGER NOT NULL CHECK(seq>0),
 kind TEXT NOT NULL CHECK(kind IN ('answer','background','coding','scheduled','ride_receipt')), entry_id TEXT NOT NULL,
 PRIMARY KEY(owner,conversation_id,seq),
 FOREIGN KEY(owner,conversation_id) REFERENCES atlas_conversations(owner,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS hive_background_conversation ON atlas_answer_runs(owner,conversation_id,created_at DESC,id DESC);

CREATE TRIGGER IF NOT EXISTS hive_conversation_answer_created AFTER INSERT ON atlas_turns
BEGIN
 INSERT INTO hive_conversation_events(owner,conversation_id,seq,kind,entry_id)
 VALUES(NEW.owner,NEW.conversation_id,1+COALESCE((SELECT MAX(seq) FROM hive_conversation_events
 WHERE owner=NEW.owner AND conversation_id=NEW.conversation_id),0),'answer',NEW.id);
END;
CREATE TRIGGER IF NOT EXISTS hive_conversation_answer_changed AFTER UPDATE OF status,answer,sources_json,context_json,error_code,turn_mode,turn_repository ON atlas_turns
BEGIN
 INSERT INTO hive_conversation_events(owner,conversation_id,seq,kind,entry_id)
 VALUES(NEW.owner,NEW.conversation_id,1+COALESCE((SELECT MAX(seq) FROM hive_conversation_events
 WHERE owner=NEW.owner AND conversation_id=NEW.conversation_id),0),'answer',NEW.id);
END;

CREATE TRIGGER IF NOT EXISTS hive_conversation_run_event AFTER INSERT ON atlas_run_events
BEGIN
 INSERT INTO hive_conversation_events(owner,conversation_id,seq,kind,entry_id)
 SELECT NEW.owner,c.id,1+COALESCE((SELECT MAX(seq) FROM hive_conversation_events WHERE owner=c.owner AND conversation_id=c.id),0),NEW.kind,NEW.run_id
 FROM atlas_conversations c WHERE c.owner=NEW.owner AND c.id=CASE NEW.kind
 WHEN 'background' THEN (SELECT conversation_id FROM atlas_answer_runs WHERE owner=NEW.owner AND id=NEW.run_id)
 WHEN 'coding' THEN (SELECT conversation_id FROM atlas_coding_runs WHERE owner=NEW.owner AND id=NEW.run_id)
 WHEN 'scheduled' THEN (SELECT s.conversation_id FROM atlas_schedule_runs r JOIN atlas_schedules s
 ON s.owner=r.owner AND s.id=r.task_id WHERE r.owner=NEW.owner AND r.id=NEW.run_id)
 ELSE NULL END;
END;

-- Non-phase coding updates can change a visible summary, receipt, or check
-- result without creating a run event. Skip double entries for phase updates.
CREATE TRIGGER IF NOT EXISTS hive_conversation_coding_result AFTER UPDATE ON atlas_coding_runs
WHEN OLD.status=NEW.status AND OLD.phase=NEW.phase AND OLD.stage=NEW.stage AND OLD.revision=NEW.revision
 AND OLD.cancel_requested=NEW.cancel_requested AND OLD.review_ready=NEW.review_ready
 AND (OLD.summary IS NOT NEW.summary OR OLD.checks_json IS NOT NEW.checks_json
 OR OLD.activity_json IS NOT NEW.activity_json OR OLD.changes_json IS NOT NEW.changes_json
 OR OLD.error_code IS NOT NEW.error_code OR OLD.error_message IS NOT NEW.error_message
 OR OLD.publish_url IS NOT NEW.publish_url OR OLD.cloud_status IS NOT NEW.cloud_status
 OR OLD.can_continue IS NOT NEW.can_continue OR OLD.finished_at IS NOT NEW.finished_at
 OR OLD.manifest_json IS NOT NEW.manifest_json)
BEGIN
 INSERT INTO hive_conversation_events(owner,conversation_id,seq,kind,entry_id)
 VALUES(NEW.owner,NEW.conversation_id,1+COALESCE((SELECT MAX(seq) FROM hive_conversation_events
 WHERE owner=NEW.owner AND conversation_id=NEW.conversation_id),0),'coding',NEW.id);
END;

CREATE TRIGGER IF NOT EXISTS hive_conversation_schedule_removed BEFORE DELETE ON atlas_schedules
WHEN OLD.conversation_id IS NOT NULL AND EXISTS(SELECT 1 FROM atlas_conversations WHERE owner=OLD.owner AND id=OLD.conversation_id)
BEGIN
 INSERT INTO hive_conversation_events(owner,conversation_id,seq,kind,entry_id)
 SELECT OLD.owner,OLD.conversation_id,
 COALESCE((SELECT MAX(seq) FROM hive_conversation_events WHERE owner=OLD.owner AND conversation_id=OLD.conversation_id),0)
 + ROW_NUMBER() OVER (ORDER BY started_at,id),'scheduled',id
 FROM atlas_schedule_runs WHERE owner=OLD.owner AND task_id=OLD.id;
END;

INSERT INTO atlas_schema(id,version,updated_at) VALUES(1,15,CAST(strftime('%s','now') AS INTEGER)*1000)
 ON CONFLICT(id) DO UPDATE SET version=MAX(version,excluded.version),updated_at=excluded.updated_at;
