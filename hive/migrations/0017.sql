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
