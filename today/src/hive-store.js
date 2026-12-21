// Canonical schema is verified against hive/migrations by hive-store runtime tests.
export const SCHEMA_VERSION = 18;
const CHAT_SCHEMA_VERSION = 6;
export const SCHEMA_SQL = "CREATE TABLE IF NOT EXISTS atlas_messages (\n id INTEGER PRIMARY KEY AUTOINCREMENT,\n owner TEXT NOT NULL,\n mode TEXT NOT NULL,\n prompt TEXT NOT NULL,\n answer TEXT NOT NULL,\n created_at INTEGER NOT NULL\n);\nCREATE INDEX IF NOT EXISTS atlas_messages_owner_mode ON atlas_messages(owner,mode,id DESC);\nCREATE TABLE IF NOT EXISTS atlas_usage (\n owner TEXT NOT NULL,\n day TEXT NOT NULL,\n requests INTEGER NOT NULL DEFAULT 0,\n PRIMARY KEY(owner,day)\n);\n\nCREATE TABLE IF NOT EXISTS atlas_tasks (\n id TEXT PRIMARY KEY,\n owner TEXT NOT NULL,\n prompt TEXT NOT NULL,\n interval_minutes INTEGER NOT NULL CHECK(interval_minutes BETWEEN 60 AND 10080),\n enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),\n next_run INTEGER,\n created_at INTEGER NOT NULL\n);\nCREATE INDEX IF NOT EXISTS atlas_tasks_owner ON atlas_tasks(owner);\nCREATE TABLE IF NOT EXISTS atlas_task_runs (\n id TEXT PRIMARY KEY,\n task_id TEXT NOT NULL,\n owner TEXT NOT NULL,\n started_at INTEGER NOT NULL,\n finished_at INTEGER,\n status TEXT NOT NULL CHECK(status IN ('running','completed','failed','cancelled')),\n result TEXT,\n FOREIGN KEY(task_id) REFERENCES atlas_tasks(id)\n);\n\nCREATE TABLE IF NOT EXISTS atlas_controls (owner TEXT PRIMARY KEY, stopped INTEGER NOT NULL DEFAULT 1 CHECK(stopped IN (0,1)));\n\nCREATE TABLE IF NOT EXISTS atlas_improvements (\n id TEXT PRIMARY KEY,\n owner TEXT NOT NULL,\n title TEXT NOT NULL,\n hypothesis TEXT NOT NULL,\n metric TEXT NOT NULL,\n baseline TEXT NOT NULL,\n status TEXT NOT NULL DEFAULT 'proposed' CHECK(status IN ('proposed','archived')),\n created_at INTEGER NOT NULL\n);\nCREATE INDEX IF NOT EXISTS atlas_improvements_owner ON atlas_improvements(owner,created_at DESC);\nCREATE TABLE IF NOT EXISTS atlas_evaluations (\n id TEXT PRIMARY KEY,\n improvement_id TEXT NOT NULL REFERENCES atlas_improvements(id),\n owner TEXT NOT NULL,\n candidate_sha TEXT NOT NULL,\n baseline_sha TEXT NOT NULL,\n evidence_url TEXT NOT NULL,\n outcome TEXT NOT NULL CHECK(outcome IN ('pass','fail','inconclusive')),\n created_at INTEGER NOT NULL\n);\n\nCREATE TABLE IF NOT EXISTS atlas_credentials (owner TEXT PRIMARY KEY, iv TEXT NOT NULL, ciphertext TEXT NOT NULL, model TEXT NOT NULL, updated_at INTEGER NOT NULL);\n\n-- Atlas conversations and execution records. Additive and safe to reapply.\nCREATE TABLE IF NOT EXISTS atlas_schema (id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL, updated_at INTEGER NOT NULL);\nCREATE TABLE IF NOT EXISTS atlas_settings (\n owner TEXT PRIMARY KEY, memory_enabled INTEGER NOT NULL DEFAULT 0 CHECK(memory_enabled IN (0,1)), memory TEXT NOT NULL DEFAULT '',\n daily_request_limit INTEGER NOT NULL DEFAULT 20 CHECK(daily_request_limit BETWEEN 1 AND 100), daily_budget_usd REAL,\n timezone TEXT NOT NULL DEFAULT 'Europe/London', updated_at INTEGER NOT NULL\n);\nCREATE TABLE IF NOT EXISTS atlas_conversations (\n owner TEXT NOT NULL, id TEXT NOT NULL, title TEXT NOT NULL, mode TEXT NOT NULL, repository TEXT,\n archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)), summary TEXT NOT NULL DEFAULT '', summary_through_id TEXT,\n created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(owner,id)\n);\nCREATE INDEX IF NOT EXISTS atlas_conversations_owner_updated ON atlas_conversations(owner,archived,updated_at DESC);\nCREATE TABLE IF NOT EXISTS atlas_turns (\n owner TEXT NOT NULL, id TEXT NOT NULL, conversation_id TEXT NOT NULL, prompt TEXT NOT NULL, answer TEXT NOT NULL DEFAULT '',\n status TEXT NOT NULL CHECK(status IN ('running','completed','incomplete','cancelled','failed','uncertain')),\n sources_json TEXT NOT NULL DEFAULT '[]', context_json TEXT NOT NULL DEFAULT '[]', error_code TEXT,\n created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(owner,id),\n FOREIGN KEY(owner,conversation_id) REFERENCES atlas_conversations(owner,id) ON DELETE CASCADE\n);\nCREATE INDEX IF NOT EXISTS atlas_turns_conversation ON atlas_turns(owner,conversation_id,created_at,id);\nCREATE TABLE IF NOT EXISTS atlas_requests (\n owner TEXT NOT NULL, id TEXT NOT NULL, conversation_id TEXT, operation TEXT NOT NULL, model TEXT NOT NULL, day TEXT NOT NULL,\n status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','running','completed','failed','cancelled','incomplete','uncertain')),\n dispatched INTEGER NOT NULL DEFAULT 0 CHECK(dispatched IN (0,1)), cancel_requested INTEGER NOT NULL DEFAULT 0 CHECK(cancel_requested IN (0,1)),\n reserved_cost_usd REAL NOT NULL DEFAULT 0, estimated_cost_usd REAL, input_tokens INTEGER, output_tokens INTEGER, cached_tokens INTEGER,\n web_search_calls INTEGER, error_code TEXT, upstream_request_id TEXT, duration_ms INTEGER,\n created_at INTEGER NOT NULL, finished_at INTEGER, PRIMARY KEY(owner,id)\n);\nCREATE INDEX IF NOT EXISTS atlas_requests_owner_day ON atlas_requests(owner,day,created_at DESC);\nCREATE TABLE IF NOT EXISTS atlas_briefs (\n owner TEXT NOT NULL, id TEXT NOT NULL, conversation_id TEXT NOT NULL, message_id TEXT NOT NULL, title TEXT NOT NULL,\n answer TEXT NOT NULL, sources_json TEXT NOT NULL DEFAULT '[]', created_at INTEGER NOT NULL, PRIMARY KEY(owner,id),\n FOREIGN KEY(owner,conversation_id) REFERENCES atlas_conversations(owner,id) ON DELETE CASCADE\n);\nCREATE INDEX IF NOT EXISTS atlas_briefs_owner_created ON atlas_briefs(owner,created_at DESC);\nCREATE TABLE IF NOT EXISTS atlas_provider_health (\n owner TEXT PRIMARY KEY, model TEXT, last_checked_at INTEGER, last_success_at INTEGER, last_error_code TEXT, credential_updated_at INTEGER\n);\nCREATE TABLE IF NOT EXISTS atlas_schedules (\n owner TEXT NOT NULL, id TEXT NOT NULL, conversation_id TEXT, title TEXT NOT NULL, prompt TEXT NOT NULL, mode TEXT NOT NULL DEFAULT 'research', repository TEXT,\n enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)), schedule_kind TEXT NOT NULL CHECK(schedule_kind IN ('interval','daily','weekly')),\n interval_minutes INTEGER, local_time TEXT, timezone TEXT NOT NULL DEFAULT 'Europe/London', weekdays_json TEXT NOT NULL DEFAULT '[]', include_fitness INTEGER NOT NULL DEFAULT 0 CHECK(include_fitness IN (0,1)), context_json TEXT NOT NULL DEFAULT '[]',\n next_run INTEGER, lease_id TEXT, lease_until INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(owner,id),\n FOREIGN KEY(owner,conversation_id) REFERENCES atlas_conversations(owner,id)\n);\nCREATE INDEX IF NOT EXISTS atlas_schedules_due ON atlas_schedules(enabled,next_run,lease_until);\nCREATE TABLE IF NOT EXISTS atlas_schedule_runs (\n owner TEXT NOT NULL, id TEXT NOT NULL, task_id TEXT NOT NULL, request_id TEXT NOT NULL, occurrence_key TEXT NOT NULL, scheduled_for INTEGER,\n status TEXT NOT NULL CHECK(status IN ('queued','running','completed','incomplete','failed','cancelled','skipped','uncertain')),\n started_at INTEGER NOT NULL, finished_at INTEGER, result TEXT, prompt_snapshot TEXT, sources_json TEXT NOT NULL DEFAULT '[]', error_code TEXT,\n cancel_requested INTEGER NOT NULL DEFAULT 0 CHECK(cancel_requested IN (0,1)), manual INTEGER NOT NULL DEFAULT 0 CHECK(manual IN (0,1)),\n PRIMARY KEY(owner,id), UNIQUE(owner,task_id,occurrence_key), FOREIGN KEY(owner,task_id) REFERENCES atlas_schedules(owner,id) ON DELETE CASCADE\n);\nCREATE INDEX IF NOT EXISTS atlas_schedule_runs_task ON atlas_schedule_runs(owner,task_id,started_at DESC);\nCREATE TABLE IF NOT EXISTS atlas_integrations (\n owner TEXT NOT NULL, kind TEXT NOT NULL, iv TEXT NOT NULL, ciphertext TEXT NOT NULL, metadata TEXT NOT NULL DEFAULT '{}',\n updated_at INTEGER NOT NULL, PRIMARY KEY(owner,kind)\n);\nCREATE TABLE IF NOT EXISTS atlas_patches (\n id TEXT NOT NULL, owner TEXT NOT NULL, conversation_id TEXT, repository TEXT NOT NULL, base_sha TEXT NOT NULL,\n title TEXT NOT NULL, summary TEXT NOT NULL, files_json TEXT NOT NULL, test_plan TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft',\n url TEXT, number INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(owner,id)\n);\nCREATE INDEX IF NOT EXISTS atlas_patches_owner_created ON atlas_patches(owner,created_at DESC);\nCREATE TABLE IF NOT EXISTS atlas_imports (kind TEXT NOT NULL, owner TEXT NOT NULL, source_id TEXT NOT NULL, PRIMARY KEY(kind,owner,source_id));\n-- Import markers prevent deleted or renamed legacy content being resurrected.\nINSERT OR IGNORE INTO atlas_conversations(owner,id,title,mode,repository,created_at,updated_at)\n SELECT owner,'legacy-'||lower(hex(owner))||'-'||mode,'Imported '||mode||' history',mode,NULL,MIN(created_at),MAX(created_at) FROM atlas_messages m\n WHERE NOT EXISTS(SELECT 1 FROM atlas_imports i WHERE i.kind='message' AND i.owner=m.owner AND i.source_id=CAST(m.id AS TEXT)) GROUP BY owner,mode;\nINSERT OR IGNORE INTO atlas_turns(owner,id,conversation_id,prompt,answer,status,created_at,updated_at)\n SELECT owner,'legacy-'||id,'legacy-'||lower(hex(owner))||'-'||mode,prompt,answer,CASE WHEN length(trim(answer))>0 THEN 'completed' ELSE 'incomplete' END,created_at,created_at FROM atlas_messages m\n WHERE NOT EXISTS(SELECT 1 FROM atlas_imports i WHERE i.kind='message' AND i.owner=m.owner AND i.source_id=CAST(m.id AS TEXT));\nINSERT OR IGNORE INTO atlas_imports(kind,owner,source_id) SELECT 'message',owner,CAST(id AS TEXT) FROM atlas_messages;\nINSERT OR IGNORE INTO atlas_conversations(owner,id,title,mode,repository,created_at,updated_at)\n SELECT owner,'schedule-'||id,'Schedule: '||substr(prompt,1,80),'research',NULL,created_at,created_at FROM atlas_tasks t\n WHERE NOT EXISTS(SELECT 1 FROM atlas_imports i WHERE i.kind='task' AND i.owner=t.owner AND i.source_id=t.id);\nINSERT OR IGNORE INTO atlas_schedules(owner,id,conversation_id,title,prompt,mode,repository,enabled,schedule_kind,interval_minutes,timezone,created_at,updated_at)\n SELECT owner,id,'schedule-'||id,substr(prompt,1,80),prompt,'research',NULL,0,'interval',interval_minutes,'Europe/London',created_at,created_at FROM atlas_tasks t\n WHERE NOT EXISTS(SELECT 1 FROM atlas_imports i WHERE i.kind='task' AND i.owner=t.owner AND i.source_id=t.id);\nINSERT OR IGNORE INTO atlas_imports(kind,owner,source_id) SELECT 'task',owner,id FROM atlas_tasks;\nINSERT OR IGNORE INTO atlas_schedule_runs(owner,id,task_id,request_id,occurrence_key,status,started_at,finished_at,result,error_code)\n SELECT r.owner,'legacy-'||r.id,r.task_id,'legacy-'||r.id,'legacy-'||r.id,CASE WHEN r.status='running' THEN 'uncertain' ELSE r.status END,r.started_at,r.finished_at,r.result,CASE WHEN r.status='running' THEN 'legacy_interrupted' ELSE NULL END\n FROM atlas_task_runs r JOIN atlas_schedules s ON s.owner=r.owner AND s.id=r.task_id\n WHERE NOT EXISTS(SELECT 1 FROM atlas_imports i WHERE i.kind='run' AND i.owner=r.owner AND i.source_id=r.id);\nINSERT OR IGNORE INTO atlas_imports(kind,owner,source_id) SELECT 'run',owner,id FROM atlas_task_runs;\nINSERT INTO atlas_schema(id,version,updated_at) VALUES(1,6,CAST(strftime('%s','now') AS INTEGER)*1000)\n ON CONFLICT(id) DO UPDATE SET version=MAX(version,excluded.version),updated_at=excluded.updated_at;\n\n-- Persistent coding workspaces. Each changed file has its own bounded row.\nCREATE TABLE IF NOT EXISTS atlas_coding_runs (\n owner TEXT NOT NULL, id TEXT NOT NULL, conversation_id TEXT NOT NULL, request_id TEXT NOT NULL,\n prompt TEXT NOT NULL, model TEXT NOT NULL, credential_updated_at INTEGER NOT NULL,\n repository TEXT NOT NULL, base_branch TEXT, base_sha TEXT, base_tree_sha TEXT,\n status TEXT NOT NULL DEFAULT 'preparing', stage TEXT NOT NULL DEFAULT 'Preparing workspace', phase TEXT NOT NULL DEFAULT 'snapshot',\n revision INTEGER NOT NULL DEFAULT 1, manifest_json TEXT NOT NULL DEFAULT '{}',\n session_id TEXT, environment_id TEXT, input_file_id TEXT, turn_id TEXT,\n prior_turns_json TEXT NOT NULL DEFAULT '[]', input_key TEXT NOT NULL,\n budget_cents INTEGER NOT NULL DEFAULT 200, total_budget_cents INTEGER NOT NULL DEFAULT 200,\n consumed_before INTEGER NOT NULL DEFAULT 0, consumed_after INTEGER,\n summary TEXT NOT NULL DEFAULT '', checks_json TEXT NOT NULL DEFAULT '[]', activity_json TEXT NOT NULL DEFAULT '[]',\n changes_json TEXT NOT NULL DEFAULT '{\"added\":0,\"modified\":0,\"deleted\":0}',\n error_code TEXT, error_message TEXT, review_ready INTEGER NOT NULL DEFAULT 0, can_continue INTEGER NOT NULL DEFAULT 0,\n cancel_requested INTEGER NOT NULL DEFAULT 0, cancel_generation INTEGER NOT NULL DEFAULT 0, lease_id TEXT, lease_until INTEGER,\n publish_url TEXT, publish_number INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,\n finished_at INTEGER, dispatched_at INTEGER,\n PRIMARY KEY(owner,id), UNIQUE(owner,request_id),\n FOREIGN KEY(owner,conversation_id) REFERENCES atlas_conversations(owner,id) ON DELETE CASCADE\n);\nCREATE INDEX IF NOT EXISTS atlas_coding_runs_conversation ON atlas_coding_runs(owner,conversation_id,created_at DESC);\nCREATE UNIQUE INDEX IF NOT EXISTS atlas_coding_runs_active ON atlas_coding_runs(owner,conversation_id)\n WHERE status IN ('preparing','running','waiting','uncertain','publishing');\nCREATE TABLE IF NOT EXISTS atlas_coding_changes (\n owner TEXT NOT NULL, run_id TEXT NOT NULL, revision INTEGER NOT NULL, path TEXT NOT NULL,\n operation TEXT NOT NULL, before_sha TEXT, before_mode TEXT, after_sha TEXT, after_mode TEXT,\n content_base64 TEXT, binary INTEGER NOT NULL DEFAULT 0, diff TEXT NOT NULL DEFAULT '', diff_truncated INTEGER NOT NULL DEFAULT 0,\n added_lines INTEGER, removed_lines INTEGER, bytes INTEGER NOT NULL DEFAULT 0,\n PRIMARY KEY(owner,run_id,revision,path),\n FOREIGN KEY(owner,run_id) REFERENCES atlas_coding_runs(owner,id) ON DELETE CASCADE\n);\nINSERT INTO atlas_schema(id,version,updated_at) VALUES(1,7,CAST(strftime('%s','now') AS INTEGER)*1000)\n ON CONFLICT(id) DO UPDATE SET version=MAX(version,excluded.version),updated_at=excluded.updated_at;\n\n-- Reusable cloud environment recipes. A coding run keeps an immutable snapshot.\nCREATE TABLE IF NOT EXISTS atlas_environments (\n owner TEXT NOT NULL, id TEXT NOT NULL, name TEXT NOT NULL, repository TEXT NOT NULL,\n branch TEXT NOT NULL DEFAULT '', setup_command TEXT NOT NULL DEFAULT '', test_command TEXT NOT NULL DEFAULT '',\n machine TEXT NOT NULL DEFAULT 'medium' CHECK(machine IN ('small','medium','large')),\n network TEXT NOT NULL DEFAULT 'dependencies' CHECK(network IN ('dependencies','off')),\n revision INTEGER NOT NULL DEFAULT 1,\n archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)),\n created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,\n PRIMARY KEY(owner,id)\n);\nCREATE INDEX IF NOT EXISTS atlas_environments_owner ON atlas_environments(owner,archived,updated_at DESC);\nALTER TABLE atlas_coding_runs ADD COLUMN environment_profile_id TEXT;\nALTER TABLE atlas_coding_runs ADD COLUMN environment_config_json TEXT NOT NULL DEFAULT '{}';\nALTER TABLE atlas_coding_runs ADD COLUMN cloud_status TEXT;\nALTER TABLE atlas_coding_runs ADD COLUMN cloud_checked_at INTEGER;\nALTER TABLE atlas_coding_runs ADD COLUMN retry_from_run_id TEXT;\nINSERT INTO atlas_schema(id,version,updated_at) VALUES(1,8,CAST(strftime('%s','now') AS INTEGER)*1000)\n ON CONFLICT(id) DO UPDATE SET version=MAX(version,excluded.version),updated_at=excluded.updated_at;\n\n-- Persist selected cross-app references, never a copy of private message bodies.\nCREATE TABLE IF NOT EXISTS atlas_workspace_contexts (\n owner TEXT NOT NULL, conversation_id TEXT NOT NULL,\n source_json TEXT NOT NULL, metadata_json TEXT NOT NULL,\n updated_at INTEGER NOT NULL,\n PRIMARY KEY(owner,conversation_id),\n FOREIGN KEY(owner,conversation_id) REFERENCES atlas_conversations(owner,id) ON DELETE CASCADE\n);\nINSERT INTO atlas_schema(id,version,updated_at) VALUES(1,9,CAST(strftime('%s','now') AS INTEGER)*1000)\n ON CONFLICT(id) DO UPDATE SET version=MAX(version,excluded.version),updated_at=excluded.updated_at;\n"
  + '\n' + `-- Durable manual answers and a common timeline for existing Atlas executors.
CREATE TABLE IF NOT EXISTS atlas_answer_runs (
 owner TEXT NOT NULL, id TEXT NOT NULL, conversation_id TEXT NOT NULL,
 request_id TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1,
 input_json TEXT NOT NULL, connection_version INTEGER NOT NULL, resume_from TEXT,
 status TEXT NOT NULL CHECK(status IN ('queued','running','stopping','completed','incomplete','failed','cancelled','uncertain')),
 checkpoint TEXT NOT NULL, error_code TEXT,
 available_at INTEGER NOT NULL, lease_token TEXT, lease_until INTEGER,
 created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
 PRIMARY KEY(owner,id), UNIQUE(owner,request_id),
 FOREIGN KEY(owner,conversation_id) REFERENCES atlas_conversations(owner,id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS atlas_answer_runs_active ON atlas_answer_runs(owner,conversation_id)
 WHERE status IN ('queued','running','stopping');
CREATE INDEX IF NOT EXISTS atlas_answer_runs_due ON atlas_answer_runs(available_at,lease_until)
 WHERE status IN ('queued','running','stopping');
CREATE INDEX IF NOT EXISTS atlas_answer_runs_recent ON atlas_answer_runs(owner,updated_at DESC,id);

CREATE TABLE IF NOT EXISTS atlas_run_events (
 owner TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('background','coding','scheduled')), run_id TEXT NOT NULL,
 seq INTEGER NOT NULL CHECK(seq>0), revision INTEGER NOT NULL, attempt_id TEXT, status TEXT NOT NULL,
 checkpoint TEXT NOT NULL, stage TEXT, recorded_at INTEGER NOT NULL,
 PRIMARY KEY(owner,kind,run_id,seq)
);
CREATE INDEX IF NOT EXISTS atlas_run_events_attempt ON atlas_run_events(owner,attempt_id) WHERE kind='background';

-- Capture events in the same commit as their source state. Each run has its own cursor.
CREATE TRIGGER IF NOT EXISTS atlas_answer_run_created AFTER INSERT ON atlas_answer_runs
BEGIN
 INSERT INTO atlas_run_events(owner,kind,run_id,seq,revision,attempt_id,status,checkpoint,stage,recorded_at)
 VALUES(NEW.owner,'background',NEW.id,1,NEW.revision,NEW.request_id,NEW.status,NEW.checkpoint,NULL,NEW.updated_at);
END;
CREATE TRIGGER IF NOT EXISTS atlas_answer_run_changed AFTER UPDATE ON atlas_answer_runs
WHEN OLD.status<>NEW.status OR OLD.checkpoint<>NEW.checkpoint OR OLD.revision<>NEW.revision
BEGIN
 INSERT INTO atlas_run_events(owner,kind,run_id,seq,revision,attempt_id,status,checkpoint,stage,recorded_at)
 SELECT NEW.owner,'background',NEW.id,COALESCE(MAX(seq),0)+1,NEW.revision,NEW.request_id,NEW.status,NEW.checkpoint,NULL,NEW.updated_at
 FROM atlas_run_events WHERE owner=NEW.owner AND kind='background' AND run_id=NEW.id;
END;
CREATE TRIGGER IF NOT EXISTS atlas_answer_run_deleted AFTER DELETE ON atlas_answer_runs
BEGIN
 DELETE FROM atlas_run_events WHERE owner=OLD.owner AND kind='background' AND run_id=OLD.id;
END;
CREATE TRIGGER IF NOT EXISTS atlas_answer_run_stopping AFTER UPDATE OF status ON atlas_answer_runs
WHEN OLD.status='running' AND NEW.status='stopping'
BEGIN
 UPDATE atlas_requests SET cancel_requested=1,
 status=CASE WHEN dispatched=0 THEN 'cancelled' ELSE status END,
 error_code=CASE WHEN dispatched=0 THEN 'request_cancelled' ELSE error_code END,
 finished_at=CASE WHEN dispatched=0 THEN NEW.updated_at ELSE finished_at END
 WHERE owner=NEW.owner AND id=NEW.request_id AND status IN ('pending','running');
END;

CREATE TRIGGER IF NOT EXISTS atlas_coding_run_created AFTER INSERT ON atlas_coding_runs
BEGIN
 INSERT INTO atlas_run_events(owner,kind,run_id,seq,revision,attempt_id,status,checkpoint,stage,recorded_at)
 VALUES(NEW.owner,'coding',NEW.id,1,NEW.revision,NULL,NEW.status,NEW.phase,NEW.stage,NEW.created_at);
END;
CREATE TRIGGER IF NOT EXISTS atlas_coding_run_changed AFTER UPDATE ON atlas_coding_runs
WHEN OLD.status<>NEW.status OR OLD.phase<>NEW.phase OR OLD.stage<>NEW.stage OR OLD.revision<>NEW.revision OR OLD.cancel_requested<>NEW.cancel_requested OR OLD.review_ready<>NEW.review_ready
BEGIN
 INSERT INTO atlas_run_events(owner,kind,run_id,seq,revision,attempt_id,status,checkpoint,stage,recorded_at)
 SELECT NEW.owner,'coding',NEW.id,COALESCE(MAX(seq),0)+1,NEW.revision,NULL,NEW.status,
 CASE WHEN NEW.cancel_requested=1 AND OLD.cancel_requested=0 THEN 'stop_requested' ELSE NEW.phase END,NEW.stage,NEW.updated_at
 FROM atlas_run_events WHERE owner=NEW.owner AND kind='coding' AND run_id=NEW.id;
END;
CREATE TRIGGER IF NOT EXISTS atlas_coding_run_deleted AFTER DELETE ON atlas_coding_runs
BEGIN
 DELETE FROM atlas_run_events WHERE owner=OLD.owner AND kind='coding' AND run_id=OLD.id;
END;

CREATE TRIGGER IF NOT EXISTS atlas_schedule_run_created AFTER INSERT ON atlas_schedule_runs
BEGIN
 INSERT INTO atlas_run_events(owner,kind,run_id,seq,revision,attempt_id,status,checkpoint,stage,recorded_at)
 VALUES(NEW.owner,'scheduled',NEW.id,1,1,NULL,NEW.status,NEW.status,NULL,NEW.started_at);
END;
CREATE TRIGGER IF NOT EXISTS atlas_schedule_run_changed AFTER UPDATE ON atlas_schedule_runs
WHEN OLD.status<>NEW.status OR OLD.cancel_requested<>NEW.cancel_requested
BEGIN
 INSERT INTO atlas_run_events(owner,kind,run_id,seq,revision,attempt_id,status,checkpoint,stage,recorded_at)
 SELECT NEW.owner,'scheduled',NEW.id,COALESCE(MAX(seq),0)+1,1,NULL,NEW.status,
 CASE WHEN NEW.cancel_requested=1 AND OLD.cancel_requested=0 THEN 'stop_requested' ELSE NEW.status END,
 NULL,COALESCE(NEW.finished_at,MAX(NEW.started_at,CAST(strftime('%s','now') AS INTEGER)*1000))
 FROM atlas_run_events WHERE owner=NEW.owner AND kind='scheduled' AND run_id=NEW.id;
END;
CREATE TRIGGER IF NOT EXISTS atlas_schedule_run_deleted AFTER DELETE ON atlas_schedule_runs
BEGIN
 DELETE FROM atlas_run_events WHERE owner=OLD.owner AND kind='scheduled' AND run_id=OLD.id;
END;

INSERT INTO atlas_schema(id,version,updated_at) VALUES(1,10,CAST(strftime('%s','now') AS INTEGER)*1000)
 ON CONFLICT(id) DO UPDATE SET version=MAX(version,excluded.version),updated_at=excluded.updated_at;
`
  + '\n' + `-- Independent research and verification within an explicitly approved run.
CREATE TABLE IF NOT EXISTS atlas_run_subtasks (
 owner TEXT NOT NULL, run_id TEXT NOT NULL,
 step TEXT NOT NULL CHECK(step IN ('research','verification')),
 request_id TEXT,
 status TEXT NOT NULL CHECK(status IN ('queued','running','completed','incomplete','failed','cancelled','uncertain')),
 answer TEXT NOT NULL DEFAULT '', sources_json TEXT NOT NULL DEFAULT '[]', error_code TEXT, updated_at INTEGER NOT NULL,
 PRIMARY KEY(owner,run_id,step), UNIQUE(owner,request_id),
 FOREIGN KEY(owner,run_id) REFERENCES atlas_answer_runs(owner,id) ON DELETE CASCADE
);

CREATE TRIGGER IF NOT EXISTS atlas_parallel_run_created AFTER INSERT ON atlas_answer_runs
WHEN json_extract(NEW.input_json,'$.plan')='parallel_research'
BEGIN
 INSERT INTO atlas_run_subtasks(owner,run_id,step,status,updated_at)
 VALUES(NEW.owner,NEW.id,'research','queued',NEW.created_at),(NEW.owner,NEW.id,'verification','queued',NEW.created_at);
END;

CREATE TRIGGER IF NOT EXISTS atlas_parallel_run_retried AFTER UPDATE OF revision ON atlas_answer_runs
WHEN OLD.revision<>NEW.revision
BEGIN
 UPDATE atlas_run_subtasks SET status='queued',request_id=NULL,answer='',sources_json='[]',error_code=NULL,updated_at=NEW.updated_at
 WHERE owner=NEW.owner AND run_id=NEW.id AND status<>'completed';
END;

CREATE TRIGGER IF NOT EXISTS atlas_parallel_run_stopped AFTER UPDATE OF status ON atlas_answer_runs
WHEN OLD.status<>NEW.status AND NEW.status IN ('stopping','cancelled')
BEGIN
 UPDATE atlas_requests SET cancel_requested=1,status=CASE WHEN dispatched=0 THEN 'cancelled' ELSE status END,
 error_code=CASE WHEN dispatched=0 THEN 'request_cancelled' ELSE error_code END,
 finished_at=CASE WHEN dispatched=0 THEN NEW.updated_at ELSE finished_at END
 WHERE owner=NEW.owner AND id IN (SELECT request_id FROM atlas_run_subtasks WHERE owner=NEW.owner AND run_id=NEW.id AND status='running')
 AND status IN ('pending','running');
 UPDATE atlas_run_subtasks SET status='cancelled',updated_at=NEW.updated_at
 WHERE owner=NEW.owner AND run_id=NEW.id AND status='queued';
END;

CREATE TRIGGER IF NOT EXISTS atlas_subtask_changed AFTER UPDATE OF status ON atlas_run_subtasks
WHEN OLD.status<>NEW.status
BEGIN
 INSERT INTO atlas_run_events(owner,kind,run_id,seq,revision,attempt_id,status,checkpoint,stage,recorded_at)
 SELECT p.owner,'background',p.id,COALESCE((SELECT MAX(e.seq) FROM atlas_run_events e WHERE e.owner=p.owner AND e.kind='background' AND e.run_id=p.id),0)+1,
 p.revision,NULL,NEW.status,'subtask',NEW.step,NEW.updated_at
 FROM atlas_answer_runs p WHERE p.owner=NEW.owner AND p.id=NEW.run_id;
END;

INSERT INTO atlas_schema(id,version,updated_at) VALUES(1,11,CAST(strftime('%s','now') AS INTEGER)*1000)
 ON CONFLICT(id) DO UPDATE SET version=MAX(version,excluded.version),updated_at=excluded.updated_at;
`
  + '\n' + `-- One attempted repair per confirmed Status incident and Atlas owner.
CREATE TABLE IF NOT EXISTS atlas_incident_repairs (
 owner TEXT NOT NULL, incident_id TEXT NOT NULL,
 title TEXT NOT NULL, repository TEXT, branch TEXT, prompt TEXT, services_json TEXT NOT NULL,
 conversation_id TEXT NOT NULL, request_id TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('pending','started','stopped','attention')),
 message TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
 PRIMARY KEY(owner,incident_id), UNIQUE(owner,request_id)
);

INSERT INTO atlas_schema(id,version,updated_at) VALUES(1,12,CAST(strftime('%s','now') AS INTEGER)*1000)
 ON CONFLICT(id) DO UPDATE SET version=MAX(version,excluded.version),updated_at=excluded.updated_at;
`
  + '\n' + `-- Owner-selected sources and dated, bounded observations for a running project brief.
CREATE TABLE IF NOT EXISTS atlas_project_briefs (
 owner TEXT NOT NULL, id TEXT NOT NULL, title TEXT NOT NULL,
 revision INTEGER NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
 sources_json TEXT NOT NULL, snapshots_json TEXT NOT NULL,
 PRIMARY KEY(owner,id)
);
CREATE INDEX IF NOT EXISTS atlas_project_briefs_recent ON atlas_project_briefs(owner,updated_at DESC,id);

INSERT INTO atlas_schema(id,version,updated_at) VALUES(1,13,CAST(strftime('%s','now') AS INTEGER)*1000)
 ON CONFLICT(id) DO UPDATE SET version=MAX(version,excluded.version),updated_at=excluded.updated_at;
`
  + '\n' + `-- The conversation keeps its original workspace. New clients can select a
-- separate mode and read-only repository for each answer.
ALTER TABLE atlas_turns ADD COLUMN turn_mode TEXT CHECK(turn_mode IN ('research','developer','personal','fitness','tasks'));
ALTER TABLE atlas_turns ADD COLUMN turn_repository TEXT;

INSERT INTO atlas_schema(id,version,updated_at) VALUES(1,14,CAST(strftime('%s','now') AS INTEGER)*1000)
 ON CONFLICT(id) DO UPDATE SET version=MAX(version,excluded.version),updated_at=excluded.updated_at;
`
  + '\n' + `-- Durable conversation cursors share a commit with their underlying records.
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
`
  + '\n' + `-- Account confirms the Fitness and Calendar write before Hive stores its receipt.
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

-- Hive 10.0 sync (docs/hive-sync-keys.md). Only what can't open anything is kept: wrapped and sealed values, public
-- keys and the signed log. A claim holds the account for the first device while the person confirms the recovery key.
CREATE TABLE IF NOT EXISTS hive_sync_accounts (
 owner TEXT PRIMARY KEY, state TEXT NOT NULL CHECK(state IN ('claimed','on')),
 claim TEXT, claim_until INTEGER, salt TEXT, recovery_e TEXT, recovery_a TEXT, genesis TEXT,
 seq INTEGER NOT NULL DEFAULT 0, epoch INTEGER NOT NULL DEFAULT 0,
 created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS hive_sync_log (
 owner TEXT NOT NULL, seq INTEGER NOT NULL CHECK(seq >= 1), entry TEXT NOT NULL, created_at INTEGER NOT NULL,
 PRIMARY KEY(owner,seq)
);
CREATE TABLE IF NOT EXISTS hive_sync_grants (
 owner TEXT NOT NULL, member TEXT NOT NULL, epoch INTEGER NOT NULL CHECK(epoch >= 1), grant_value TEXT NOT NULL,
 PRIMARY KEY(owner,member,epoch)
);
CREATE TABLE IF NOT EXISTS hive_sync_heads (
 owner TEXT NOT NULL, member TEXT NOT NULL, head TEXT NOT NULL, at INTEGER NOT NULL,
 PRIMARY KEY(owner,member)
);
CREATE TABLE IF NOT EXISTS hive_sync_pairings (
 owner TEXT NOT NULL, id TEXT NOT NULL, device_commit TEXT NOT NULL, member_nonce TEXT, head TEXT,
 device_nonce TEXT, device_keys TEXT, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
 PRIMARY KEY(owner,id)
);

INSERT INTO atlas_schema(id,version,updated_at) VALUES(1,17,CAST(strftime('%s','now') AS INTEGER)*1000)
 ON CONFLICT(id) DO UPDATE SET version=MAX(version,excluded.version),updated_at=excluded.updated_at;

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
`;

const MODES = new Set(['research','developer','personal','fitness','tasks']);
export class HiveStoreError extends Error {
  constructor(code,message,status=400){super(message);this.name='HiveStoreError';this.code=code;this.status=status;}
}
const fail=(code,message,status)=>{throw new HiveStoreError(code,message,status);};
const missing=()=>fail('not_found','This Hive item is unavailable.',404);
const stamp=()=>Date.now();
const parse=(s,fallback)=>{try{return JSON.parse(s);}catch{return fallback;}};
const bool=v=>v===true||v===1;
function text(value,max,{empty=false,name='value'}={}){
  if(typeof value!=='string'||(!empty&&!value.trim())||value.length>max)fail('invalid_request','Invalid '+name+'.');
  return value;
}
function ownerId(owner){return text(owner,256,{name:'owner'});}
function itemId(id){if(typeof id!=='string'||!/^[A-Za-z0-9._:-]{1,600}$/.test(id))fail('invalid_id','Invalid Hive item identifier.');return id;}
function finite(value,min,max,name){if(!Number.isFinite(value)||value<min||value>max)fail('invalid_request','Invalid '+name+'.');return value;}
function repository(value){if(value==null||value==='')return null;if(typeof value!=='string'||!/^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/.test(value))fail('invalid_repository','Invalid repository.');return value;}
function workspaceMode(value){if(!MODES.has(value))fail('invalid_mode','Choose a valid Hive workspace.');return value;}
function database(env){if(!env?.HIVE_DB)fail('storage_missing','Hive storage is not configured.',503);return env.HIVE_DB;}
function statement(env,sql,...args){return database(env).prepare(sql).bind(...args);}
async function run(env,sql,...args){const r=await statement(env,sql,...args).run();if(r?.success===false)fail('storage_unavailable','Hive could not save this change.',503);return r;}
async function batch(env,commands){const r=await database(env).batch(commands.map(([sql,...args])=>statement(env,sql,...args)));if(r.some(x=>x?.success===false))fail('storage_unavailable','Hive could not save this change.',503);return r;}
async function first(env,sql,...args){return statement(env,sql,...args).first();}
async function all(env,sql,...args){const r=await statement(env,sql,...args).all();if(r?.success===false)fail('storage_unavailable','Hive could not read this data.',503);return r?.results||[];}
function conversationRow(row){return row?{...row,archived:bool(row.archived)}:null;}
export function messageRow(row){
  if(!row)return null;
  const {sources_json,context_json,turn_mode,turn_repository,...rest}=row;
  return {...rest,...(turn_mode ? {mode:turn_mode,repository:turn_repository||null} : {}),sources:parse(sources_json,[]),context:parse(context_json,[])};
}
function briefRow(row){if(!row)return null;const {sources_json,...rest}=row;return {...rest,sources:parse(sources_json,[])};}
export async function storageStatus(env){
  if(!env?.HIVE_DB)return {ready:false,schemaVersion:0,requiredVersion:SCHEMA_VERSION,code:'storage_missing'};
  try{
    const row=await first(env,"SELECT version,(SELECT COUNT(*) FROM sqlite_schema WHERE type='table' AND name IN ('atlas_credentials','atlas_conversations','atlas_turns','atlas_requests','atlas_settings','atlas_briefs','atlas_provider_health','atlas_schedules','atlas_schedule_runs','atlas_integrations','atlas_patches','atlas_imports')) AS tables_present FROM atlas_schema WHERE id=1");
    const ready=(row?.version||0)>=CHAT_SCHEMA_VERSION&&row.tables_present===12;
    return {ready,schemaVersion:row?.version||0,requiredVersion:SCHEMA_VERSION,...(ready?{}:{code:'storage_upgrade_required'})};
  }catch{return {ready:false,schemaVersion:0,requiredVersion:SCHEMA_VERSION,code:'storage_upgrade_required'};}
}
async function upgradedStorageStatus(env){
  const status=await storageStatus(env);
  if(!status.ready||status.schemaVersion<SCHEMA_VERSION)return null;
  const columns=await all(env,'PRAGMA table_info(atlas_coding_runs)');
  const turns=await all(env,'PRAGMA table_info(atlas_turns)');
  const tables=await all(env,"SELECT name FROM sqlite_schema WHERE type='table' AND name IN ('atlas_environments','atlas_workspace_contexts','atlas_answer_runs','atlas_run_events','atlas_run_subtasks','atlas_incident_repairs','atlas_project_briefs','hive_conversation_events','hive_ride_receipts')");
  return tables.length===9&&['turn_mode','turn_repository'].every(name=>turns.some(column=>column.name===name))&&['environment_profile_id','environment_config_json','cloud_status','cloud_checked_at','retry_from_run_id'].every(name=>columns.some(column=>column.name===name))?status:null;
}
function schemaStatements(sql){
  const statements=[];
  let pending=[], trigger=false;
  for(const line of sql.split('\n')){
    pending.push(line);
    if(/^CREATE TRIGGER\b/i.test(line.trim()))trigger=true;
    // Canonical migrations terminate ordinary statements at the end of a line
    // and trigger bodies on their own END; line.
    if(trigger ? line.trim()!=='END;' : !line.trimEnd().endsWith(';')||line.trimStart().startsWith('--'))continue;
    statements.push(pending.join('\n').trim());
    pending=[];trigger=false;
  }
  return statements;
}
export async function upgradeStorage(env){
  // SQLite's ADD COLUMN has no IF NOT EXISTS. Keep canonical migration SQL
  // unchanged, but skip already-applied additive columns on explicit re-runs.
  const [coding,turns]=await Promise.all([all(env,'PRAGMA table_info(atlas_coding_runs)'),all(env,'PRAGMA table_info(atlas_turns)')]);
  const columns={atlas_coding_runs:coding,atlas_turns:turns};
  const statements=schemaStatements(SCHEMA_SQL).filter(sql=>{
    const alter=/^ALTER TABLE (atlas_coding_runs|atlas_turns) ADD COLUMN ([a-z_]+)/i.exec(sql.replace(/^--[^\n]*(?:\n|$)/gm,'').trim());
    return !alter||!columns[alter[1]].some(column=>column.name===alter[2]);
  });
  try{await batch(env,statements.map(sql=>[sql]));}catch{
    // A concurrent explicit setup may have completed the same migration.
    const status=await upgradedStorageStatus(env).catch(()=>null);
    if(status)return status;
    fail('storage_upgrade_failed','Hive could not upgrade storage. Try again or check the database binding.',503);
  }
  const status=await upgradedStorageStatus(env);
  if(!status)fail('storage_upgrade_failed','Hive storage upgrade could not be verified.',503);
  return status;
}

export async function upgradeReleasedStorage(env){
  if(!env?.HIVE_DB||env.HIVE_RELEASE_SCHEMA!==String(SCHEMA_VERSION))return;
  // The deployed cron applies this release to an existing Hive database.
  // An empty binding still needs explicit administrator setup.
  const recorded=await first(env,'SELECT version FROM atlas_schema WHERE id=1');
  if(!recorded||recorded.version>=SCHEMA_VERSION||!(await storageStatus(env)).ready)return;
  await upgradeStorage(env);
}
export async function listConversations(env,owner,{archived=false}={}){
  return (await all(env,'SELECT * FROM atlas_conversations WHERE owner=? AND archived=? ORDER BY updated_at DESC,id LIMIT 200',ownerId(owner),Number(!!archived))).map(conversationRow);
}
export async function listConversationIndex(env,owner,{archived=false,before=null,query=''}={}){
  const args=[ownerId(owner),Number(!!archived)];
  let cursor='';
  if(before!==null){
    const match=/^(\d{1,16}):(.+)$/.exec(before);
    if(!match||!Number.isSafeInteger(Number(match[1])))fail('invalid_cursor','Invalid conversation history cursor.');
    cursor=' AND (updated_at<? OR (updated_at=? AND id>?))';
    args.push(Number(match[1]),Number(match[1]),itemId(match[2]));
  }
  const words=text(query,200,{empty:true,name:'conversation search'}).trim().toLowerCase().split(/\s+/).filter(Boolean);
  // The owner limit is 500. Search a bounded metadata window with the same
  // Unicode casing as the UI and retain a cursor for larger legacy histories.
  const size=words.length?500:200;
  const rows=await all(env,'SELECT id,title,mode,repository,archived,created_at,updated_at FROM atlas_conversations WHERE owner=? AND archived=?'+cursor+' ORDER BY updated_at DESC,id LIMIT ?',...args,size+1);
  const scanned=rows.slice(0,size),labels={fitness:'Cycling & fitness',tasks:'Task planning'};
  const matches=words.length?scanned.filter(row=>{
    const value=[row.title,row.repository,labels[row.mode]||row.mode].join(' ').toLowerCase();
    return words.every(word=>value.includes(word));
  }):scanned;
  const conversations=matches.slice(0,200).map(conversationRow);
  const next=matches.length>200?conversations.at(-1):rows.length>size?scanned.at(-1):null;
  return {conversations,nextCursor:next?next.updated_at+':'+next.id:null};
}
export async function createConversation(env,owner,{title='New conversation',mode:workspace='research',repository:repo=null}={}){
  ownerId(owner);const id=crypto.randomUUID(),now=stamp();text(title,160,{name:'conversation title'});workspaceMode(workspace);repo=repository(repo);
  if(repo&&workspace!=='developer')fail('invalid_repository','Repository context belongs to Developer conversations.');
  const row=await first(env,'INSERT INTO atlas_conversations(owner,id,title,mode,repository,created_at,updated_at) SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM atlas_conversations WHERE owner=?)<500 RETURNING *',owner,id,title.trim(),workspace,repo,now,now,owner);
  if(!row)fail('conversation_limit','Delete an old conversation before creating another.',409);
  return conversationRow(row);
}
export async function getConversation(env,owner,id){return conversationRow(await first(env,'SELECT * FROM atlas_conversations WHERE owner=? AND id=?',ownerId(owner),itemId(id)));}
export async function updateConversation(env,owner,id,patch){
  const row=await getConversation(env,owner,id);if(!row)missing();
  if(!patch||typeof patch!=='object')fail('invalid_request','Invalid conversation change.');
  const title=Object.hasOwn(patch,'title')?text(patch.title,160,{name:'title'}).trim():null;
  if(Object.hasOwn(patch,'archived')&&typeof patch.archived!=='boolean')fail('invalid_request','Invalid archive choice.');
  const archived=Object.hasOwn(patch,'archived')?Number(patch.archived):null;
  if((Object.hasOwn(patch,'mode')&&patch.mode!==row.mode)||(Object.hasOwn(patch,'repository')&&repository(patch.repository)!==row.repository))fail('conversation_context_fixed','Start a new conversation to change its workspace or repository.',409);
  const updated=await first(env,'UPDATE atlas_conversations SET title=COALESCE(?,title),archived=COALESCE(?,archived),updated_at=? WHERE owner=? AND id=? RETURNING *',title,archived,stamp(),owner,id);
  if(!updated)missing();
  return conversationRow(updated);
}
export async function deleteConversation(env,owner,id){
  if(!await getConversation(env,owner,id))missing();
  await batch(env,[
    ['UPDATE atlas_requests SET cancel_requested=1,conversation_id=NULL WHERE owner=? AND conversation_id=?',owner,id],
    ['UPDATE atlas_schedules SET enabled=0,next_run=NULL,conversation_id=NULL,updated_at=MAX(updated_at+1,?) WHERE owner=? AND conversation_id=?',stamp(),owner,id],
    ['DELETE FROM atlas_patches WHERE owner=? AND conversation_id=?',owner,id],
    // Migration preserves the originals, but an explicit conversation delete
    // also erases the imported source messages. Keep their import tombstones.
    ["DELETE FROM atlas_messages WHERE owner=? AND EXISTS(SELECT 1 FROM atlas_turns t JOIN atlas_imports i ON i.owner=t.owner AND i.kind='message' AND t.id='legacy-'||i.source_id WHERE t.owner=atlas_messages.owner AND t.conversation_id=? AND t.id='legacy-'||atlas_messages.id)",owner,id],
    ['DELETE FROM atlas_conversations WHERE owner=? AND id=?',owner,id]
  ]);return {deleted:true};
}
export async function getMessagePage(env,owner,conversationId,{limit=100,beforeId=null}={}){
  if(!await getConversation(env,owner,conversationId))missing();
  if(!Number.isInteger(limit)||limit<1||limit>1000)fail('invalid_request','Invalid history limit.');
  await recoverStaleRequests(env,owner);
  let cursor=null;
  if(beforeId!=null){cursor=await first(env,'SELECT created_at,id FROM atlas_turns WHERE owner=? AND conversation_id=? AND id=?',owner,conversationId,itemId(beforeId));if(!cursor)missing();}
  const predicate=cursor?' AND (created_at<? OR (created_at=? AND id<?))':'';
  const args=cursor?[cursor.created_at,cursor.created_at,cursor.id]:[];
  const rows=await all(env,'SELECT * FROM atlas_turns WHERE owner=? AND conversation_id=?'+predicate+' ORDER BY created_at DESC,id DESC LIMIT ?',owner,conversationId,...args,limit+1);
  const hasMore=rows.length>limit,messages=rows.slice(0,limit).reverse().map(messageRow);
  return {messages,hasMore,nextBeforeId:hasMore?messages[0].id:null};
}
export async function* iterateMessages(env,owner,conversationId,{pageSize=250}={}){
  if(!await getConversation(env,owner,conversationId))missing();
  if(!Number.isInteger(pageSize)||pageSize<1||pageSize>1000)fail('invalid_request','Invalid export page size.');
  await recoverStaleRequests(env,owner);
  // A stable upper bound prevents messages created during export from turning
  // a finite export into an unbounded stream. Each database read stays bounded.
  const upper=await first(env,'SELECT created_at,id FROM atlas_turns WHERE owner=? AND conversation_id=? ORDER BY created_at DESC,id DESC LIMIT 1',owner,conversationId);
  if(!upper)return;
  let cursor=null;
  while(true){
    const lower=cursor?' AND (created_at>? OR (created_at=? AND id>?))':'';
    const args=cursor?[cursor.created_at,cursor.created_at,cursor.id]:[];
    const rows=await all(env,'SELECT * FROM atlas_turns WHERE owner=? AND conversation_id=? AND (created_at<? OR (created_at=? AND id<=?))'+lower+' ORDER BY created_at,id LIMIT ?',owner,conversationId,upper.created_at,upper.created_at,upper.id,...args,pageSize);
    if(!rows.length)return;
    for(const row of rows)yield messageRow(row);
    cursor=rows[rows.length-1];
    if(rows.length<pageSize)return;
  }
}
export async function listBriefs(env,owner){return (await all(env,'SELECT owner,id,conversation_id,message_id,title,created_at FROM atlas_briefs WHERE owner=? ORDER BY created_at DESC LIMIT 200',ownerId(owner)));}
export async function getBrief(env,owner,id){return briefRow(await first(env,'SELECT * FROM atlas_briefs WHERE owner=? AND id=?',ownerId(owner),itemId(id)));}
export async function deleteBrief(env,owner,id){if(!await getBrief(env,owner,id))missing();await run(env,'DELETE FROM atlas_briefs WHERE owner=? AND id=?',owner,id);return {deleted:true};}

export async function recoverStaleRequests(env,owner,{now=stamp()}={}){
  ownerId(owner);finite(now,0,Number.MAX_SAFE_INTEGER,'recovery time');const cutoff=now-600000;
  // Hive no longer sends server requests. A turn an earlier release left
  // running is settled on read with its ledger row, retaining any partial
  // text. Nothing is replayed.
  const results=await batch(env,[
    ["UPDATE atlas_turns SET status=COALESCE((SELECT CASE WHEN r.status IN ('failed','cancelled','incomplete') THEN r.status WHEN r.dispatched=1 THEN 'uncertain' ELSE 'failed' END FROM atlas_requests r WHERE r.owner=atlas_turns.owner AND r.id=atlas_turns.id),'uncertain'),error_code=COALESCE((SELECT r.error_code FROM atlas_requests r WHERE r.owner=atlas_turns.owner AND r.id=atlas_turns.id),'request_interrupted'),updated_at=? WHERE owner=? AND status='running' AND created_at<? AND NOT EXISTS(SELECT 1 FROM atlas_requests r WHERE r.owner=atlas_turns.owner AND r.id=atlas_turns.id AND r.created_at>=?) RETURNING 1",now,owner,cutoff,cutoff],
    ["UPDATE atlas_requests SET status=CASE WHEN dispatched=1 THEN 'uncertain' ELSE 'failed' END,error_code='request_interrupted',finished_at=? WHERE owner=? AND status IN ('pending','running') AND (operation<>'coding' OR dispatched=0) AND created_at<?",now,owner,cutoff]
  ]);
  return {messagesRecovered:results[0]?.results?.length||0,requestsRecovered:results[1]?.meta?.changes||0};
}
