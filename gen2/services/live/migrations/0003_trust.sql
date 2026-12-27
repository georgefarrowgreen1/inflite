-- sent: when a notification last reached it. failing: since when none has. why: 'refused' or 'unreachable'.
ALTER TABLE devices ADD COLUMN sent INTEGER;
ALTER TABLE devices ADD COLUMN failing INTEGER;
ALTER TABLE devices ADD COLUMN why TEXT;
-- Devices that stopped by themselves, so that someone can be told. Turning one off by hand puts nothing here.
CREATE TABLE lost (account TEXT NOT NULL, hash TEXT NOT NULL, name TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (account, hash)) WITHOUT ROWID;
-- What didn't come when it was meant to. note is locked at rest, with its kind, tag and `until` inside.
-- held: null if it reached no device; otherwise why it waited. waits: 1 until it has gone. The last 20 that aren't waiting, for seven days.
CREATE TABLE missed (id INTEGER PRIMARY KEY, account TEXT NOT NULL, at INTEGER NOT NULL, note TEXT NOT NULL, held TEXT CHECK (held IN ('quiet', 'ride')), waits INTEGER NOT NULL DEFAULT 0);
CREATE INDEX missed_account ON missed (account, waits, at);
-- Work that was given up on. job is locked at rest: it may hold someone's words.
CREATE TABLE given_up (id TEXT PRIMARY KEY, account TEXT, what TEXT NOT NULL, why TEXT NOT NULL, job TEXT NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID;
CREATE INDEX given_up_at ON given_up (at);
-- What's going wrong, one row for each kind. Never what anyone said or whose it was.
CREATE TABLE troubles (code TEXT PRIMARY KEY, what TEXT NOT NULL, service TEXT NOT NULL, first INTEGER NOT NULL, last INTEGER NOT NULL, times INTEGER NOT NULL DEFAULT 1, state TEXT NOT NULL CHECK (state IN ('watching', 'open', 'over')), told INTEGER) WITHOUT ROWID;
-- What a check of the site found. by: 'itself', 'release' or 'outside'.
CREATE TABLE checks (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, by TEXT NOT NULL, ok INTEGER NOT NULL, version TEXT, say TEXT);
CREATE INDEX checks_at ON checks (at);
