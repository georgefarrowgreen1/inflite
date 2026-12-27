-- A mailbox of someone's own: a whole domain, how each address and sender is treated, asking a list to stop, keeping a
-- connected mailbox in step, and moving from the first generation. It only adds: what ran before it runs on after it.
-- A whole domain that's one person's: every address on it is theirs. `others`: mail to one they haven't made.
CREATE TABLE domains (domain TEXT PRIMARY KEY, account TEXT NOT NULL, others TEXT NOT NULL DEFAULT 'keep' CHECK (others IN ('keep', 'away')), at INTEGER NOT NULL) WITHOUT ROWID;
CREATE TABLE home_addresses (address TEXT PRIMARY KEY, domain TEXT NOT NULL, account TEXT NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID;
CREATE INDEX home_addresses_account ON home_addresses (account, at);
-- How someone wants one of their addresses treated: here, on their own domain, or in a connected mailbox. No row: as below.
CREATE TABLE manners (
  account TEXT NOT NULL, address TEXT NOT NULL, name TEXT, signature TEXT, sort TEXT CHECK (sort IN ('people', 'updates')),
  notify TEXT NOT NULL DEFAULT 'people' CHECK (notify IN ('people', 'all', 'none')), main INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (account, address)
) WITHOUT ROWID;
-- For the whole account. `asked`: when they were last asked about keeping a mailbox in step.
CREATE TABLE settings (account TEXT PRIMARY KEY, signature TEXT NOT NULL DEFAULT '', asked INTEGER) WITHOUT ROWID;
-- People mail has met: what's been decided about them, and how often they've been written to, for suggesting them.
CREATE TABLE senders (
  account TEXT NOT NULL, address TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', sort TEXT CHECK (sort IN ('people', 'updates')), pictures INTEGER NOT NULL DEFAULT 0,
  used INTEGER NOT NULL DEFAULT 0, last INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (account, address)
) WITHOUT ROWID;
CREATE INDEX senders_used ON senders (account, last) WHERE used > 0;
-- Asking a sender to stop. `list` is its List-Id, or its address.
CREATE TABLE stops (
  account TEXT NOT NULL, id TEXT NOT NULL, list TEXT NOT NULL, address TEXT NOT NULL, message TEXT NOT NULL, way TEXT NOT NULL CHECK (way IN ('press', 'mail')),
  url TEXT, state TEXT NOT NULL CHECK (state IN ('asked', 'done', 'failed')), said TEXT, at INTEGER NOT NULL, PRIMARY KEY (account, id)
) WITHOUT ROWID;
CREATE UNIQUE INDEX stops_list ON stops (account, list);
-- What a connected mailbox has still to be told. A newer wish replaces an older one: `n` says which was sent.
CREATE TABLE marks (account TEXT NOT NULL, mailbox TEXT NOT NULL, uid TEXT NOT NULL, seen INTEGER, box TEXT CHECK (box IN ('inbox', 'archive')), n INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL, PRIMARY KEY (account, mailbox, uid)) WITHOUT ROWID;
-- Kinds of finding someone has said a sender gets wrong.
CREATE TABLE misread (account TEXT NOT NULL, sender TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (account, sender, kind)) WITHOUT ROWID;
-- What each bill came to, to say when one is different.
CREATE TABLE paid (account TEXT NOT NULL, payee TEXT NOT NULL, at INTEGER NOT NULL, pence INTEGER NOT NULL, kind TEXT NOT NULL, per TEXT, category TEXT, PRIMARY KEY (account, payee, at, pence)) WITHOUT ROWID;
-- Moving from the first generation. `stamp`: its own mark of its last change. `direct`: when a message first came here by itself. `old`: when one last came by the old way.
-- `quiet`: when the first one was told to stop its notices, so that ours take over. `spare`: they've said its last devices are gone. `asked`: when they were last reminded of the rule.
CREATE TABLE crossings (
  account TEXT NOT NULL, area TEXT NOT NULL, state TEXT NOT NULL CHECK (state IN ('copying', 'copied', 'switching', 'on', 'going back', 'back')), counted TEXT, stamp TEXT, error TEXT,
  tries INTEGER NOT NULL DEFAULT 0, started INTEGER NOT NULL, looked INTEGER NOT NULL DEFAULT 0, switched INTEGER, direct INTEGER, old INTEGER, quiet INTEGER, spare INTEGER NOT NULL DEFAULT 0, asked INTEGER, told INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (account, area)
) WITHOUT ROWID;
-- Each thing there. `hash`: its row there, as last read. `raw`: what it becomes here, as JSON. `here`: a hash of what's here when that was last written.
CREATE TABLE carried (
  account TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL, hash TEXT NOT NULL, raw TEXT, size INTEGER NOT NULL DEFAULT 0, files INTEGER NOT NULL DEFAULT 0,
  state TEXT NOT NULL CHECK (state IN ('found', 'copied', 'here', 'gone', 'stuck', 'sent back', 'read back')), here TEXT, error TEXT, tries INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL, PRIMARY KEY (account, kind, ref)
) WITHOUT ROWID;
CREATE INDEX carried_left ON carried (account, state) WHERE state IN ('found', 'stuck');

-- `came`: which of your addresses. `also`: the others it came to, too. `news`: 1 Updates, 0 People, null not decided (then `bulk` says).
-- `stop`: how to unsubscribe, as JSON; '' for no way. `proved`: 1 when it's from who it says.
-- One being written or sent: `chase`: when to say that nobody has answered; `sign`: 0 when its signature is left off, or null.
ALTER TABLE messages ADD COLUMN came TEXT;
ALTER TABLE messages ADD COLUMN also TEXT;
ALTER TABLE messages ADD COLUMN news INTEGER;
ALTER TABLE messages ADD COLUMN stop TEXT;
ALTER TABLE messages ADD COLUMN proved INTEGER;
ALTER TABLE messages ADD COLUMN chase INTEGER;
ALTER TABLE messages ADD COLUMN sign INTEGER;
-- `flag`: when it was flagged. `chase`: when to say nobody has answered `chasing`; `quiet`: when that was said.
ALTER TABLE threads ADD COLUMN flag INTEGER;
ALTER TABLE threads ADD COLUMN chase INTEGER;
ALTER TABLE threads ADD COLUMN chasing TEXT;
ALTER TABLE threads ADD COLUMN quiet INTEGER;
ALTER TABLE parcels ADD COLUMN return_by INTEGER;
-- Whether reading and archiving here is done there too, and whether that mailbox can.
ALTER TABLE mailboxes ADD COLUMN mirror INTEGER NOT NULL DEFAULT 0;
ALTER TABLE mailboxes ADD COLUMN marks INTEGER NOT NULL DEFAULT 0;
CREATE INDEX threads_flag ON threads (account, flag) WHERE flag IS NOT NULL;
CREATE INDEX threads_chase ON threads (chase) WHERE chase IS NOT NULL;
CREATE INDEX messages_sender ON messages (account, from_address) WHERE state = 'received';
