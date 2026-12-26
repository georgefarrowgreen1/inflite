-- What each account is connected to. `secret` is locked at rest: tokens, or what the person typed. `state` 'ending' is a
-- disconnection whose clearing up hasn't finished; people see it as off.
CREATE TABLE connections (
  account TEXT NOT NULL, id TEXT NOT NULL, state TEXT NOT NULL CHECK (state IN ('on', 'failing', 'signed-out', 'ending', 'off')), paused INTEGER NOT NULL DEFAULT 0,
  secret TEXT, key_hash TEXT, who TEXT, cursor TEXT, note TEXT, keep INTEGER NOT NULL DEFAULT 0,
  fails INTEGER NOT NULL DEFAULT 0, read INTEGER NOT NULL DEFAULT 0, changed INTEGER NOT NULL DEFAULT 0, last INTEGER, next INTEGER, made INTEGER NOT NULL,
  PRIMARY KEY (account, id)
) WITHOUT ROWID;
CREATE UNIQUE INDEX connections_key ON connections (key_hash) WHERE key_hash IS NOT NULL;
-- Someone on their way to a service to agree. Used once: reading a row deletes it.
CREATE TABLE oauth (hash TEXT PRIMARY KEY, account TEXT NOT NULL, connection TEXT NOT NULL, verifier TEXT NOT NULL, back TEXT NOT NULL, expires INTEGER NOT NULL) WITHOUT ROWID;
CREATE INDEX oauth_account ON oauth (account, connection);
CREATE TABLE log (id INTEGER PRIMARY KEY, account TEXT NOT NULL, connection TEXT NOT NULL, at INTEGER NOT NULL, did TEXT NOT NULL, say TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0);
CREATE INDEX log_connection ON log (account, connection, id);
-- Webhooks. `box` is the address and the signing secret, locked at rest. `since` is how far each space's history has been told, and `plans` the finished plans already told.
CREATE TABLE hooks (id TEXT PRIMARY KEY, account TEXT NOT NULL, box TEXT NOT NULL, events TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'on' CHECK (state IN ('on', 'failing', 'off')), since TEXT, plans TEXT NOT NULL DEFAULT '[]', checked INTEGER NOT NULL, bad INTEGER, last INTEGER, made INTEGER NOT NULL) WITHOUT ROWID;
CREATE INDEX hooks_account ON hooks (account);
-- Devices that want notifications. `sub` is the push subscription, locked at rest; `access` is the sign-in that asked, and they end together.
CREATE TABLE devices (hash TEXT PRIMARY KEY, account TEXT NOT NULL, access TEXT NOT NULL, name TEXT NOT NULL, sub TEXT NOT NULL, made INTEGER NOT NULL) WITHOUT ROWID;
CREATE INDEX devices_account ON devices (account);
CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID;
CREATE TABLE once (account TEXT NOT NULL, key TEXT NOT NULL, route TEXT NOT NULL, hash TEXT NOT NULL, reply TEXT, at INTEGER NOT NULL, PRIMARY KEY (account, key)) WITHOUT ROWID;
