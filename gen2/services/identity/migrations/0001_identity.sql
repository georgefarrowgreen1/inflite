-- Accounts, keys and permissions. Times are ms. Anything that signs someone in is kept as a hash; anything locked was locked on a device.
-- A write says what must still be so; if it isn't, this check fails and nothing in the batch happens.
CREATE TABLE guard (ok INTEGER NOT NULL CONSTRAINT stale CHECK (ok = 1));
-- epoch 0: no account key yet. box and sign are its public halves. gen1: the first-generation account behind this one.
-- gen1_made: made for them from here, so it goes with them. gen1_wanted: to be made, once the first generation answers.
-- gen1_kept: this account's own sign-in there, locked at rest. gone_seen, gone: deleted there, first and then surely.
-- gen1_shut: nothing signed in there gets anyone in here. gen1_since: only a sign-in there that's shown it's them since then does. used: when a sign-in that's since gone was last used.
-- renew: someone else may have had the account key, so it's to be replaced.
CREATE TABLE accounts (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, known TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('owner', 'member', 'guest')), email TEXT,
  zone TEXT NOT NULL, home TEXT, theme TEXT NOT NULL DEFAULT 'auto', morning TEXT, pinned TEXT NOT NULL DEFAULT '[]',
  epoch INTEGER NOT NULL DEFAULT 0, box TEXT, sign TEXT, password INTEGER NOT NULL DEFAULT 0,
  gen1 TEXT UNIQUE, gen1_made INTEGER NOT NULL DEFAULT 0, gen1_wanted INTEGER NOT NULL DEFAULT 0, gen1_kept TEXT, gen1_checked INTEGER NOT NULL DEFAULT 0, gen1_shut INTEGER NOT NULL DEFAULT 0, gen1_since INTEGER NOT NULL DEFAULT 0,
  used INTEGER NOT NULL DEFAULT 0, renew INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL, gone_seen INTEGER, gone INTEGER
);
CREATE INDEX accounts_known ON accounts (known);
CREATE INDEX accounts_email ON accounts (lower(email)) WHERE email IS NOT NULL;
-- key: the public half as base64url SPKI. carried: brought from the first generation, and gone when it's gone from there.
CREATE TABLE passkeys (
  id TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE, key TEXT NOT NULL, alg INTEGER NOT NULL, count INTEGER NOT NULL DEFAULT 0,
  rp TEXT NOT NULL, label TEXT, carried INTEGER NOT NULL DEFAULT 0, by TEXT, created INTEGER NOT NULL, used INTEGER
);
CREATE INDEX passkeys_account ON passkeys (account);
-- One taken off here stays off, though the first generation still has it.
CREATE TABLE removed (id TEXT NOT NULL, account TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE, PRIMARY KEY (id, account)) WITHOUT ROWID;
-- lone: rests on a first-generation sign-in alone, so it ends when that's ended there. passkey: the one it last showed.
CREATE TABLE sessions (
  id TEXT PRIMARY KEY, hash TEXT NOT NULL UNIQUE, account TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  created INTEGER NOT NULL, seen INTEGER NOT NULL, proved INTEGER NOT NULL DEFAULT 0, lone INTEGER NOT NULL DEFAULT 0, passkey TEXT, device TEXT NOT NULL, place TEXT
);
CREATE INDEX sessions_account ON sessions (account);
CREATE TABLE tokens (id TEXT PRIMARY KEY, hash TEXT NOT NULL UNIQUE, account TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE, name TEXT NOT NULL, scopes TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL, used INTEGER);
CREATE INDEX tokens_account ON tokens (account);
CREATE TABLE apps (id TEXT PRIMARY KEY, hash TEXT NOT NULL UNIQUE, account TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE, name TEXT NOT NULL, scopes TEXT NOT NULL, created INTEGER NOT NULL, used INTEGER);
CREATE INDEX apps_account ON apps (account);
-- Locked copies of the account key. whose: a credential id, a recovery key's hint, or an account. proof: a hash, for a recovery key. Without it, it gets nobody in,
-- and like a copy whose passkey has gone it's only kept while nothing else opens the key.
-- pub: the public key a trusted person had when it was locked for them.
CREATE TABLE wraps (
  id TEXT NOT NULL, account TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE, kind TEXT NOT NULL CHECK (kind IN ('passkey', 'device', 'recovery', 'trusted')), whose TEXT NOT NULL,
  alg TEXT NOT NULL, salt TEXT, iv TEXT, box TEXT NOT NULL, epoch INTEGER NOT NULL, proof TEXT, pub TEXT, created INTEGER NOT NULL, PRIMARY KEY (account, id)
) WITHOUT ROWID;
CREATE UNIQUE INDEX wraps_whose ON wraps (account, kind, whose);
CREATE INDEX wraps_kind ON wraps (kind, whose);
CREATE TABLE sealed (account TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE, name TEXT NOT NULL, iv TEXT NOT NULL, box TEXT NOT NULL, epoch INTEGER NOT NULL, pub TEXT, PRIMARY KEY (account, name)) WITHOUT ROWID;
-- by: null for the first invitation of all, made by whoever set this up.
CREATE TABLE invites (
  id TEXT PRIMARY KEY, hash TEXT NOT NULL UNIQUE, by TEXT REFERENCES accounts (id) ON DELETE CASCADE, name TEXT, email TEXT, role TEXT NOT NULL CHECK (role IN ('member', 'guest')),
  space TEXT, space_name TEXT, space_kind TEXT, space_role TEXT, created INTEGER NOT NULL, expires INTEGER NOT NULL, used INTEGER, used_by TEXT
);
CREATE INDEX invites_by ON invites (by);
-- A passkey asked for, good once. session: the sign-in it must come back from. data: what was said when it began.
CREATE TABLE ceremonies (id TEXT PRIMARY KEY, kind TEXT NOT NULL, challenge TEXT NOT NULL, account TEXT, session TEXT, data TEXT NOT NULL DEFAULT '{}', expires INTEGER NOT NULL) WITHOUT ROWID;
CREATE INDEX ceremonies_expires ON ceremonies (expires);
CREATE TABLE qr (
  id TEXT PRIMARY KEY, secret TEXT NOT NULL, device TEXT NOT NULL, place TEXT, key TEXT NOT NULL, number TEXT NOT NULL, numbers TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'waiting' CHECK (state IN ('waiting', 'seen', 'approved', 'refused', 'done')), account TEXT REFERENCES accounts (id) ON DELETE CASCADE, lone INTEGER NOT NULL DEFAULT 0, wrap TEXT, expires INTEGER NOT NULL
) WITHOUT ROWID;
-- who: what they said they're called, when someone they trust is to help. account: known from the recovery key, or once someone has answered.
-- no: accounts it was said not to be, by someone they trust. via: the locked key it rests on, and it ends when that's gone.
-- hash, then part, then key and nonce: how the two words come about (packages/crypto/docs/keys.md). helper: whose part it is.
-- helped: when they said yes. ready: when it can be finished. seen: when the device asking last looked.
CREATE TABLE recoveries (
  id TEXT PRIMARY KEY, secret TEXT NOT NULL, by TEXT NOT NULL CHECK (by IN ('recovery', 'trusted')), who TEXT, account TEXT REFERENCES accounts (id) ON DELETE CASCADE, no TEXT NOT NULL DEFAULT '[]', place TEXT,
  hash TEXT, part TEXT, key TEXT, nonce TEXT, helper TEXT REFERENCES accounts (id) ON DELETE CASCADE, wrap TEXT, via TEXT,
  state TEXT NOT NULL CHECK (state IN ('waiting', 'answered', 'ready', 'refused', 'done')), opened INTEGER NOT NULL DEFAULT 0, helped INTEGER, ready INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, seen INTEGER NOT NULL, expires INTEGER NOT NULL
) WITHOUT ROWID;
CREATE INDEX recoveries_who ON recoveries (who, state) WHERE who IS NOT NULL;
CREATE TABLE events (account TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE, at INTEGER NOT NULL, say TEXT NOT NULL, place TEXT);
CREATE INDEX events_account ON events (account, at);
-- Something to say to an account's devices, at a time. recovery: only if that's still going on by then.
CREATE TABLE notices (account TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE, at INTEGER NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, tag TEXT NOT NULL, recovery TEXT);
CREATE INDEX notices_at ON notices (at);
-- Things the first generation is still to be told, tried until it's heard them.
CREATE TABLE owed (gen1 TEXT NOT NULL, what TEXT NOT NULL CHECK (what IN ('rename', 'end', 'end-all', 'remove')), say TEXT, tries INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL, PRIMARY KEY (gen1, what)) WITHOUT ROWID;
CREATE TABLE once (account TEXT NOT NULL, key TEXT NOT NULL, route TEXT NOT NULL, hash TEXT NOT NULL, reply TEXT, at INTEGER NOT NULL, PRIMARY KEY (account, key)) WITHOUT ROWID;
