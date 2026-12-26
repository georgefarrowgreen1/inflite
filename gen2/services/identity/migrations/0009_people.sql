-- waiting: brought here before they'd ever come themselves. Null once they have.
ALTER TABLE accounts ADD COLUMN waiting INTEGER;
-- leaves_by: 'owner' when the owner asked for it. Null when the person did.
ALTER TABLE accounts ADD COLUMN leaves_by TEXT;
-- First-generation accounts to bring. why: what stopped it, in a word.
CREATE TABLE found (gen1 TEXT PRIMARY KEY, at INTEGER NOT NULL, done INTEGER, why TEXT) WITHOUT ROWID;
-- What's needed from the first generation once it's gone: the name they went by, and their old Chat key as it was locked there by
-- their password (salt, vault) or a passkey (keys: {id, vault}[]). Locked again at rest. Only a device of theirs can open it.
CREATE TABLE older (account TEXT PRIMARY KEY REFERENCES accounts (id) ON DELETE CASCADE, handle TEXT, pub TEXT, kept TEXT NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID;
-- A way back for someone with no other. by: 'self' (a code to their proved address), 'owner' (a link) or 'key' (somebody back in who
-- wants a new account key). ready: not before then. stop: a hash; whoever has what it's of can stop it, and nothing else.
-- session: the sign-in it made, or for 'key' the one that asked. (No account: the answer to an address nobody has.)
CREATE TABLE backs (id TEXT PRIMARY KEY, account TEXT REFERENCES accounts (id) ON DELETE CASCADE, by TEXT NOT NULL CHECK (by IN ('self', 'owner', 'key')), hash TEXT NOT NULL, stop TEXT, session TEXT, tries INTEGER NOT NULL DEFAULT 0, ready INTEGER NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL, used INTEGER, stopped INTEGER) WITHOUT ROWID;
CREATE INDEX backs_account ON backs (account);
-- An account key somebody started again without, for 30 days. body: {box, sign, wraps, sealed} as they were, every part still locked
-- by its own way in. Moved aside, since `wraps` holds one of each kind and `sealed` one of each name.
CREATE TABLE old_keys (account TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE, epoch INTEGER NOT NULL, body TEXT NOT NULL, until INTEGER NOT NULL, PRIMARY KEY (account, epoch)) WITHOUT ROWID;
-- shut: a copy a trusted person can't open just now, because they started again with a new key. It isn't a way back in meanwhile (`OPENS`).
ALTER TABLE wraps ADD COLUMN shut INTEGER;
CREATE TABLE owner_log (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, say TEXT NOT NULL, about TEXT);
-- What's true of the whole of this InFlite. first: 'on' or 'shut', whether the first generation is joined to it. moved_at: when inflite.ai came here. salt: today's, for `senders`.
CREATE TABLE settings (k TEXT PRIMARY KEY, v TEXT NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID;
-- What an outside app or a token used, by the day. The route's name, and never what was in it.
CREATE TABLE uses (account TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE, access TEXT NOT NULL, day TEXT NOT NULL, route TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (account, access, day, route)) WITHOUT ROWID;
CREATE TABLE letters (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, words TEXT NOT NULL, at INTEGER NOT NULL, read INTEGER) WITHOUT ROWID;
CREATE INDEX letters_at ON letters (at);
-- How many letters one address has sent today. who: a hash with the day's own salt (`settings.salt`). Both go the next night.
CREATE TABLE senders (who TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (who, day)) WITHOUT ROWID;
-- site: which of our addresses an app was let in at, and which a sign-in was made at. (A cookie is only ever sent to its own.)
ALTER TABLE apps ADD COLUMN site TEXT;
ALTER TABLE sessions ADD COLUMN site TEXT;
