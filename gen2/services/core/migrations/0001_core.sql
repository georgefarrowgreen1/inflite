-- Items: everything that shows in Day, People, Library and Ask. `space` is an account id for a private space, spc_… for a shared one.
-- `n` ties an item to its row in `found`. `chip` is where at the source it came from (Home calendar). `mark` is what the source last said, hashed.
-- `gone`: its source removed it, so its source may bring it back; something removed here never comes back by itself.
CREATE TABLE items (
  n INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, type TEXT NOT NULL, title TEXT NOT NULL, space TEXT NOT NULL, owner TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'inflite', ref TEXT, sealed INTEGER NOT NULL DEFAULT 0, readonly INTEGER NOT NULL DEFAULT 0,
  starts INTEGER, ends INTEGER, all_day TEXT, all_day_until TEXT, repeats INTEGER NOT NULL DEFAULT 0,
  links TEXT NOT NULL DEFAULT '[]', data TEXT NOT NULL, because TEXT, mark TEXT, chip TEXT,
  version INTEGER NOT NULL DEFAULT 1, seq INTEGER NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL, deleted INTEGER, gone INTEGER
);
CREATE UNIQUE INDEX items_ref ON items (owner, source, ref) WHERE ref IS NOT NULL;
CREATE INDEX items_owner ON items (owner, source);
CREATE INDEX items_seq ON items (space, seq);
CREATE INDEX items_starts ON items (space, starts) WHERE deleted IS NULL AND starts IS NOT NULL;
CREATE INDEX items_day ON items (space, all_day) WHERE deleted IS NULL AND all_day IS NOT NULL;
CREATE INDEX items_type ON items (space, type, updated) WHERE deleted IS NULL;
CREATE INDEX items_repeats ON items (space) WHERE deleted IS NULL AND repeats = 1;
CREATE INDEX items_gone ON items (deleted) WHERE deleted IS NOT NULL;
-- An item that left a space: whoever is still in that space is told it's gone. (Removed items stay as empty rows for the same reason.)
CREATE TABLE moved (space TEXT NOT NULL, item TEXT NOT NULL, seq INTEGER NOT NULL, PRIMARY KEY (space, item)) WITHOUT ROWID;
CREATE INDEX moved_seq ON moved (space, seq);
-- Which way links point, so an item can find what points at it: its `links`, and the items its `data` names (a task's list, a file's folder).
CREATE TABLE links (item TEXT NOT NULL REFERENCES items (id) ON DELETE CASCADE, other TEXT NOT NULL, PRIMARY KEY (item, other)) WITHOUT ROWID;
CREATE INDEX links_other ON links (other);
-- One ordered history per space.
CREATE TABLE spaces_seq (space TEXT PRIMARY KEY, seq INTEGER NOT NULL) WITHOUT ROWID;
-- A write says which versions it's replacing; if any has moved on, this check fails and nothing in the batch happens.
CREATE TABLE guard (ok INTEGER NOT NULL CONSTRAINT stale CHECK (ok = 1));
CREATE TABLE spaces (id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('household', 'group')), version INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL) WITHOUT ROWID;
CREATE TABLE members (space TEXT NOT NULL REFERENCES spaces (id) ON DELETE CASCADE, account TEXT NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('owner', 'edit', 'view')), joined INTEGER NOT NULL, PRIMARY KEY (space, account)) WITHOUT ROWID;
CREATE INDEX members_account ON members (account);
-- Every change: who, why, and what was there before. `before`/`after` are whole items as JSON; undo writes `before` back if nothing has changed since.
CREATE TABLE journal (
  id TEXT PRIMARY KEY, at INTEGER NOT NULL, account TEXT NOT NULL, space TEXT NOT NULL, item TEXT, by TEXT NOT NULL, who TEXT NOT NULL, why TEXT, say TEXT NOT NULL,
  did TEXT NOT NULL CHECK (did IN ('made', 'changed', 'removed', 'said')),
  before TEXT, after TEXT, version INTEGER, plan TEXT, undone INTEGER, undoes TEXT
);
CREATE INDEX journal_space ON journal (space, at); CREATE INDEX journal_item ON journal (item, at); CREATE INDEX journal_plan ON journal (plan) WHERE plan IS NOT NULL;
-- `said`: what an app called it. `title`, and each step's line, are InFlite's own, from what the steps do.
CREATE TABLE plans (id TEXT PRIMARY KEY, account TEXT NOT NULL, title TEXT NOT NULL, asked TEXT, said TEXT, steps TEXT NOT NULL, state TEXT NOT NULL, results TEXT NOT NULL DEFAULT '[]', by TEXT NOT NULL, mark TEXT, created INTEGER NOT NULL, updated INTEGER NOT NULL);
CREATE INDEX plans_account ON plans (account, created);
CREATE UNIQUE INDEX plans_mark ON plans (account, mark) WHERE mark IS NOT NULL;
CREATE TABLE rules (account TEXT NOT NULL, id TEXT NOT NULL, mode TEXT NOT NULL, last INTEGER, PRIMARY KEY (account, id)) WITHOUT ROWID;
-- Changes made here that a connector still has to make at its source. `before` is the item as the source last had it; `took` is the version handed over.
CREATE TABLE outbox (id TEXT PRIMARY KEY, account TEXT NOT NULL, connector TEXT NOT NULL, item TEXT NOT NULL, did TEXT NOT NULL, before TEXT, version INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0, due INTEGER NOT NULL, held INTEGER, took INTEGER, error TEXT, at INTEGER NOT NULL);
CREATE INDEX outbox_due ON outbox (account, connector, due);
CREATE UNIQUE INDEX outbox_item ON outbox (item, connector);
-- The refs a whole-set sync has named so far, while its batches arrive.
CREATE TABLE wholes (account TEXT NOT NULL, connector TEXT NOT NULL, batch TEXT NOT NULL, part TEXT NOT NULL, refs TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (account, connector, batch, part)) WITHOUT ROWID;
CREATE TABLE uploads (id TEXT PRIMARY KEY, account TEXT NOT NULL, space TEXT NOT NULL, folder TEXT, name TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, key TEXT NOT NULL, upload TEXT NOT NULL, parts INTEGER NOT NULL, at INTEGER NOT NULL);
CREATE TABLE cache (key TEXT PRIMARY KEY, value TEXT NOT NULL, until INTEGER NOT NULL) WITHOUT ROWID;
-- Words of everything that isn't sealed. `rowid` is items.n, so finding and replacing an item's words is quick: join on it, not on id.
CREATE VIRTUAL TABLE found USING fts5 (id UNINDEXED, space UNINDEXED, title, body, tokenize = "unicode61 remove_diacritics 2", prefix = '2 3');
CREATE TABLE once (account TEXT NOT NULL, key TEXT NOT NULL, route TEXT NOT NULL, hash TEXT NOT NULL, reply TEXT, at INTEGER NOT NULL, PRIMARY KEY (account, key)) WITHOUT ROWID;
