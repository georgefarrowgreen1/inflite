-- What each device found of the first generation's, for the count that says when it can close. Numbers only.
CREATE TABLE left_devices (account TEXT NOT NULL, device TEXT NOT NULL, found INTEGER NOT NULL, sent INTEGER NOT NULL, kept INTEGER NOT NULL, waiting INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (account, device)) WITHOUT ROWID;
-- What still lived only in the first generation when it was last looked at: one row for each part (packages/contract/src/older.ts). Numbers only.
CREATE TABLE older_seen (part TEXT PRIMARY KEY, n INTEGER NOT NULL, chose INTEGER NOT NULL DEFAULT 0, say TEXT NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID;
