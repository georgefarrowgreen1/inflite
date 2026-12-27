-- Chat. What's said is locked on people's devices: no body or box here can be opened by the service.
-- Times are milliseconds. `at` in a chat only goes up, so it's also the place in it.
CREATE TABLE guard (ok INTEGER NOT NULL CONSTRAINT stale CHECK (ok = 1));
CREATE TABLE once (account TEXT NOT NULL, key TEXT NOT NULL, route TEXT NOT NULL, hash TEXT NOT NULL, reply TEXT, at INTEGER NOT NULL, PRIMARY KEY (account, key)) WITHOUT ROWID;
-- home: which InFlite chats live in now, for everyone: 'gen1' or 'here'. told: the `home` everyone's devices have heard of. been: '1' once
-- it's been 'here', so that what was said can still be read after going back.
CREATE TABLE facts (k TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID;
INSERT INTO facts (k, v) VALUES ('home', 'gen1'), ('told', 'gen1'), ('been', '0');

-- `account` is acc_…, or old_<first-generation id> for a friend who hasn't come across. `seq` counts what's changed for them; a device behind `floor` starts again.
-- `hid`: since when `receipts` has been off.
CREATE TABLE people (
  account TEXT PRIMARY KEY, name TEXT NOT NULL, handle TEXT COLLATE NOCASE UNIQUE, key TEXT, gen1 TEXT UNIQUE,
  receipts INTEGER NOT NULL DEFAULT 1, hid INTEGER, about INTEGER NOT NULL DEFAULT 1, typing INTEGER NOT NULL DEFAULT 1, notices TEXT NOT NULL DEFAULT '{}',
  seen INTEGER, seq INTEGER NOT NULL DEFAULT 0, floor INTEGER NOT NULL DEFAULT 0, made INTEGER NOT NULL
) WITHOUT ROWID;
-- `list`: the number of a group's own list now (docs/keys.md); a pair's is 0. `pair`: the two accounts, sorted, with a space between, so two people only ever have one. `was`: a first-generation group's id. `ended`: by either of a pair.
CREATE TABLE chats (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('pair', 'group')), pair TEXT UNIQUE, name TEXT, picture TEXT, runs TEXT, list INTEGER NOT NULL DEFAULT 0, fade INTEGER, fade_by TEXT, was TEXT UNIQUE,
  made INTEGER NOT NULL, last INTEGER NOT NULL DEFAULT 0, ended INTEGER
) WITHOUT ROWID;
-- `joined`, `left`: the place in the chat of the note that says so, or where the chat had got to when it was made. `told`: the last notice.
-- `owed`: when a held one is due, and `held` how many it's for. `quiet`: until then.
-- `name`: what the group was called when they left, which is all they see of it since.
CREATE TABLE members (
  chat TEXT NOT NULL, account TEXT NOT NULL, joined INTEGER NOT NULL, left INTEGER, "read" INTEGER NOT NULL DEFAULT 0, read_on INTEGER, got INTEGER NOT NULL DEFAULT 0,
  pinned INTEGER, quiet INTEGER, only TEXT CHECK (only IN ('named', 'none')), again INTEGER NOT NULL DEFAULT 0, here INTEGER, told INTEGER, owed INTEGER, held INTEGER NOT NULL DEFAULT 0, name TEXT,
  PRIMARY KEY (chat, account)
) WITHOUT ROWID;
CREATE INDEX members_account ON members (account, chat);
CREATE INDEX members_owed ON members (owed) WHERE owed IS NOT NULL;
-- `named`: whom it's for, by name or because it answers something of theirs, and `answered` whichever of them is only the second.
-- `form` 2: said here. 3: locked to go later. 1: from the first generation, and `was` says how to open it. `note`: joined, left, out, key, named, fades. `size`: the body and every wrap.
CREATE TABLE said (
  id TEXT PRIMARY KEY, chat TEXT NOT NULL, "by" TEXT NOT NULL, "at" INTEGER NOT NULL, form INTEGER NOT NULL, "key" TEXT, n INTEGER NOT NULL DEFAULT 0, body TEXT, size INTEGER NOT NULL, hash TEXT NOT NULL,
  edited INTEGER, back INTEGER, fade INTEGER, named TEXT, answered TEXT, was TEXT, note TEXT
) WITHOUT ROWID;
CREATE UNIQUE INDEX said_chat ON said (chat, "at");
CREATE INDEX said_by ON said ("by");
CREATE INDEX said_fade ON said ("at") WHERE fade IS NOT NULL;
-- No wrap, no message: who may see one is exactly who has one. (A note without a body is for whoever was in the chat then.)
CREATE TABLE wraps (msg TEXT NOT NULL, account TEXT NOT NULL, "key" TEXT, box TEXT NOT NULL, read_on INTEGER, PRIMARY KEY (msg, account)) WITHOUT ROWID;
CREATE INDEX wraps_account ON wraps (account, msg);
-- One mark a person a message. An empty `body` is one taken off, kept so that devices hear of it. `wraps`: who may see it, as JSON; one taken off keeps their names.
CREATE TABLE marks (msg TEXT NOT NULL, "by" TEXT NOT NULL, chat TEXT NOT NULL, id TEXT NOT NULL UNIQUE, form INTEGER NOT NULL, "key" TEXT, body TEXT NOT NULL, wraps TEXT NOT NULL, was TEXT, "at" INTEGER NOT NULL, PRIMARY KEY (msg, "by")) WITHOUT ROWID;
CREATE INDEX marks_by ON marks ("by");
CREATE TABLE files (id TEXT PRIMARY KEY, chat TEXT NOT NULL, "by" TEXT NOT NULL, msg TEXT, size INTEGER NOT NULL, hash TEXT NOT NULL, once INTEGER NOT NULL DEFAULT 0, form INTEGER NOT NULL DEFAULT 2, "at" INTEGER NOT NULL, gone INTEGER) WITHOUT ROWID;
CREATE INDEX files_msg ON files (msg);
CREATE INDEX files_by ON files ("by");
CREATE INDEX files_loose ON files ("at") WHERE msg IS NULL;
CREATE TABLE opened (file TEXT NOT NULL, account TEXT NOT NULL, "at" INTEGER NOT NULL, PRIMARY KEY (file, account)) WITHOUT ROWID;
-- `stuck`: keys, people, ended, back (the first generation took over again before it was due) or missed (it was due while it had).
CREATE TABLE later (id TEXT PRIMARY KEY, chat TEXT NOT NULL, "by" TEXT NOT NULL, due INTEGER NOT NULL, "key" TEXT NOT NULL, body TEXT NOT NULL, wraps TEXT NOT NULL, files TEXT NOT NULL, named TEXT, hash TEXT NOT NULL, stuck TEXT, version INTEGER NOT NULL DEFAULT 1) WITHOUT ROWID;
CREATE INDEX later_by ON later ("by", due);
CREATE INDEX later_due ON later (due) WHERE stuck IS NULL;
CREATE TABLE asks (id TEXT PRIMARY KEY, "by" TEXT NOT NULL, "to" TEXT NOT NULL, "at" INTEGER NOT NULL, no INTEGER, UNIQUE ("by", "to")) WITHOUT ROWID;
CREATE INDEX asks_to ON asks ("to", "at");
-- `reads`: how far each had read as it was made, which is all the other sees of it since: for each chat they were both in, [read, got] of `by` and then of `who`, and then when each of them had read that far.
CREATE TABLE blocks ("by" TEXT NOT NULL, who TEXT NOT NULL, "at" INTEGER NOT NULL, reads TEXT, PRIMARY KEY ("by", who)) WITHOUT ROWID;
CREATE INDEX blocks_who ON blocks (who);
-- What someone did here that's still to be done in the first generation, as them. A block and lifting it take each other's place; an ending is by itself, or one would undo the other there.
CREATE TABLE to_gen1 ("by" TEXT NOT NULL, who TEXT NOT NULL, what TEXT NOT NULL CHECK (what IN ('block', 'unblock', 'end')), "at" INTEGER NOT NULL, PRIMARY KEY ("by", who, what)) WITHOUT ROWID;
CREATE TABLE links (hash TEXT PRIMARY KEY, "by" TEXT NOT NULL, until INTEGER NOT NULL) WITHOUT ROWID;
CREATE INDEX links_by ON links ("by");
CREATE TABLE reports (id TEXT PRIMARY KEY, "by" TEXT NOT NULL, who TEXT NOT NULL, why TEXT NOT NULL, note TEXT, said TEXT, "at" INTEGER NOT NULL, done INTEGER) WITHOUT ROWID;
CREATE TABLE kept (account TEXT NOT NULL, name TEXT NOT NULL, box TEXT NOT NULL, version INTEGER NOT NULL, "at" INTEGER NOT NULL, PRIMARY KEY (account, name)) WITHOUT ROWID;
-- What's changed for each person, once for each thing: `seq` is where it comes in their order, and no two share one. `at` is only on an `out` row, which goes after 90 days.
CREATE TABLE feed (account TEXT NOT NULL, kind TEXT NOT NULL, id TEXT NOT NULL, chat TEXT, seq INTEGER NOT NULL, "at" INTEGER, PRIMARY KEY (account, kind, id)) WITHOUT ROWID;
CREATE UNIQUE INDEX feed_seq ON feed (account, seq);
CREATE INDEX feed_thing ON feed (kind, id);
CREATE INDEX feed_out ON feed ("at") WHERE "at" IS NOT NULL;
CREATE TABLE counts (account TEXT NOT NULL, what TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (account, what, day)) WITHOUT ROWID;
CREATE INDEX counts_day ON counts (day);
-- What each account is keeping here, in bytes: `words` is said.size and marks, `files` is files.size. Changed in the same batch as what it counts. `looked`: the day it was last counted afresh.
CREATE TABLE room (account TEXT PRIMARY KEY, words INTEGER NOT NULL DEFAULT 0, files INTEGER NOT NULL DEFAULT 0, looked TEXT) WITHOUT ROWID;
-- What core has to know: who's friends, and who's blocked whom. `account` blocked `other`. One row each way. `told`: the `at` core has heard; any change empties it.
CREATE TABLE ties (account TEXT NOT NULL, other TEXT NOT NULL, friends INTEGER NOT NULL, blocked INTEGER NOT NULL, "at" INTEGER NOT NULL, told INTEGER, PRIMARY KEY (account, other)) WITHOUT ROWID;
CREATE INDEX ties_owed ON ties ("at") WHERE told IS NULL;
CREATE TABLE moved (account TEXT PRIMARY KEY, state TEXT NOT NULL CHECK (state IN ('new', 'copying', 'checked', 'failed')), place TEXT, there TEXT, here TEXT, tries INTEGER NOT NULL DEFAULT 0, "at" INTEGER NOT NULL, trouble TEXT) WITHOUT ROWID;
