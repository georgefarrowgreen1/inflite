-- Times are ms; `day` is a day in London. state: 0 fine, 1 slow, 2 down, 3 couldn't tell.
CREATE TABLE guard (ok INTEGER NOT NULL CONSTRAINT stale CHECK (ok = 1));
CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID;
-- Each part as last seen. bad, good: how many in a row.
CREATE TABLE parts (part TEXT PRIMARY KEY, state INTEGER NOT NULL, ms INTEGER, why TEXT, at INTEGER NOT NULL, bad INTEGER NOT NULL DEFAULT 0, good INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID;
-- Two days of them. Those in between the five minutes aren't counted, so a day's figures don't lean towards its bad hours.
CREATE TABLE checks (part TEXT NOT NULL, at INTEGER NOT NULL, state INTEGER NOT NULL, ms INTEGER, counted INTEGER NOT NULL, PRIMARY KEY (part, at)) WITHOUT ROWID;
CREATE INDEX checks_at ON checks (at);
CREATE TABLE days (part TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, slow INTEGER NOT NULL DEFAULT 0, down INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (part, day)) WITHOUT ROWID;
-- real: 0 once the owner says it wasn't one.
CREATE TABLE incidents (id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('auto', 'hand')), title TEXT NOT NULL, parts TEXT NOT NULL, started INTEGER NOT NULL, ended INTEGER, real INTEGER NOT NULL DEFAULT 1) WITHOUT ROWID;
CREATE INDEX incidents_started ON incidents (started);
CREATE TABLE updates (id INTEGER PRIMARY KEY, incident TEXT NOT NULL REFERENCES incidents (id) ON DELETE CASCADE, at INTEGER NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('spotted', 'looking', 'found', 'update', 'watching', 'over')), words TEXT NOT NULL, own INTEGER NOT NULL DEFAULT 0);
CREATE INDEX updates_incident ON updates (incident, at);
-- What each incident added to `days`, so that it can be left out again.
CREATE TABLE counted (incident TEXT NOT NULL REFERENCES incidents (id) ON DELETE CASCADE, part TEXT NOT NULL, day TEXT NOT NULL, down INTEGER NOT NULL, PRIMARY KEY (incident, part, day)) WITHOUT ROWID;
CREATE TABLE works (id TEXT PRIMARY KEY, title TEXT NOT NULL, words TEXT, parts TEXT NOT NULL, starts INTEGER NOT NULL, ends INTEGER NOT NULL, cancelled INTEGER) WITHOUT ROWID;
CREATE TABLE versions (version TEXT PRIMARY KEY, at INTEGER NOT NULL) WITHOUT ROWID;
-- sub: locked at rest. parts: '[]' is all of them. own: the owner's, told first and of everything. worked: when one last got there.
-- fails: refused since then.
CREATE TABLE subs (hash TEXT PRIMARY KEY, sub TEXT NOT NULL, parts TEXT NOT NULL DEFAULT '[]', works INTEGER NOT NULL DEFAULT 1, own INTEGER NOT NULL DEFAULT 0, made INTEGER NOT NULL, worked INTEGER, fails INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID;
-- Still to be told. One row for each thing said to each of 'own' (the owner's browsers), 'email' and 'subs' (everyone else's), done
-- when it's gone. after: how far it's got among the browsers it's for, so that the next turn goes on
-- from there, in JSON (Left, in ../src/tell.ts). 'email' has none.
CREATE TABLE tell (id TEXT NOT NULL, way TEXT NOT NULL CHECK (way IN ('own', 'email', 'subs')), note TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, next INTEGER NOT NULL, after TEXT, PRIMARY KEY (id, way)) WITHOUT ROWID;
-- How often one address has asked to be told, this hour. who: a hash with a salt that's thrown away each day (`meta.salt`), never the address.
CREATE TABLE turns (who TEXT NOT NULL, hour INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (who, hour)) WITHOUT ROWID;
-- The owner, by the public halves of their own passkeys. Nothing secret, and no name.
CREATE TABLE owners (id TEXT PRIMARY KEY, key TEXT NOT NULL, alg INTEGER NOT NULL, count INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID;
CREATE TABLE asked (challenge TEXT PRIMARY KEY, expires INTEGER NOT NULL) WITHOUT ROWID;
CREATE TABLE seats (hash TEXT PRIMARY KEY, expires INTEGER NOT NULL) WITHOUT ROWID;
