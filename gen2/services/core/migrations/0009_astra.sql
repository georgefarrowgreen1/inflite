-- Astra: what's yours in it, one row for each. `body` is JSON that packages/astra/rules checks. A change says which version it's replacing.
CREATE TABLE astra_kept (account TEXT NOT NULL, what TEXT NOT NULL CHECK (what IN ('garage', 'career')), version INTEGER NOT NULL, body TEXT, at INTEGER NOT NULL, PRIMARY KEY (account, what));
-- One private road of your own. Its bytes are in FILES at `key`; null once it's been taken away. (`version` stays, so an old device can't bring it back.)
CREATE TABLE astra_roads (account TEXT PRIMARY KEY, version INTEGER NOT NULL, key TEXT, size INTEGER NOT NULL DEFAULT 0, hash TEXT, at INTEGER NOT NULL) WITHOUT ROWID;
-- Your best on each course, and how it went, for riding against. `trace` is [[tenths of a second from the start, metres], ...], both rising.
CREATE TABLE astra_times (account TEXT NOT NULL, course TEXT NOT NULL, seconds REAL NOT NULL, trace TEXT NOT NULL, scope TEXT NOT NULL CHECK (scope IN ('me', 'friends')), made INTEGER NOT NULL, PRIMARY KEY (account, course));
CREATE INDEX astra_times_course ON astra_times (course, seconds) WHERE scope = 'friends';
-- Events. For a space, or for the people named in astra_asked. A championship is four events that share `series`, the id of its first.
CREATE TABLE astra_events (
  id TEXT PRIMARY KEY, host TEXT NOT NULL, space TEXT, title TEXT NOT NULL, kind TEXT NOT NULL, course TEXT NOT NULL,
  starts INTEGER NOT NULL, series TEXT, round INTEGER, made INTEGER NOT NULL
) WITHOUT ROWID;
CREATE INDEX astra_events_space ON astra_events (space, starts);
CREATE INDEX astra_events_series ON astra_events (series, round) WHERE series IS NOT NULL;
CREATE INDEX astra_events_starts ON astra_events (starts);
CREATE TABLE astra_asked (event TEXT NOT NULL REFERENCES astra_events (id) ON DELETE CASCADE, account TEXT NOT NULL, PRIMARY KEY (event, account)) WITHOUT ROWID;
CREATE INDEX astra_asked_account ON astra_asked (account);
-- Who's riding. `stamp`: when we last heard how far. `sensor`: 1 if every reading said it was from a power meter or trainer. `ruling`: why a finish doesn't count.
CREATE TABLE astra_entries (
  event TEXT NOT NULL REFERENCES astra_events (id) ON DELETE CASCADE, account TEXT NOT NULL, name TEXT NOT NULL, team INTEGER NOT NULL CHECK (team IN (1, 2)), joined INTEGER NOT NULL,
  metres INTEGER NOT NULL DEFAULT 0, stamp INTEGER, sensor INTEGER, finish INTEGER, ruling TEXT, ruled INTEGER, PRIMARY KEY (event, account)
) WITHOUT ROWID;
CREATE INDEX astra_entries_account ON astra_entries (account);
CREATE TABLE astra_captains (series TEXT NOT NULL REFERENCES astra_events (id) ON DELETE CASCADE, team INTEGER NOT NULL, account TEXT NOT NULL, PRIMARY KEY (series, team)) WITHOUT ROWID;
CREATE TABLE astra_plans (event TEXT NOT NULL REFERENCES astra_events (id) ON DELETE CASCADE, team INTEGER NOT NULL, plan TEXT NOT NULL, PRIMARY KEY (event, team)) WITHOUT ROWID;
-- The café a space meets at.
CREATE TABLE astra_bases (space TEXT PRIMARY KEY REFERENCES spaces (id) ON DELETE CASCADE, cafe INTEGER NOT NULL) WITHOUT ROWID;
