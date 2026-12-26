-- One row for each stored file. What's stored under a key never changes. `account` is whose space it counts against.
-- `sha` is only known where it was worked out (what came from the first generation). `gone`: nothing names it any more, and it's to be deleted.
CREATE TABLE stored (key TEXT PRIMARY KEY, account TEXT NOT NULL, who TEXT NOT NULL DEFAULT '', size INTEGER NOT NULL, mime TEXT NOT NULL, sha TEXT, made INTEGER NOT NULL, gone INTEGER) WITHOUT ROWID;
CREATE INDEX stored_account ON stored (account, size) WHERE gone IS NULL;
CREATE INDEX stored_gone ON stored (gone) WHERE gone IS NOT NULL;
INSERT OR IGNORE INTO stored (key, account, size, mime, made)
  SELECT json_extract(data, '$.file'), owner, coalesce(json_extract(data, '$.size'), 0), coalesce(json_extract(data, '$.mime'), 'application/octet-stream'), created
  FROM items WHERE type = 'document' AND json_extract(data, '$.file') IS NOT NULL;
-- (documents alone, so that one record of another kind that can't be read never stops a write)
CREATE INDEX items_file ON items (json_extract(data, '$.file')) WHERE type = 'document' AND json_extract(data, '$.file') IS NOT NULL;
CREATE INDEX items_folder ON items (json_extract(data, '$.folder')) WHERE type = 'document' AND json_extract(data, '$.folder') IS NOT NULL;
CREATE INDEX items_bin ON items (space, deleted) WHERE deleted IS NOT NULL;
-- What a file was before it was replaced. The one in use isn't here: it's in the item.
CREATE TABLE versions (id TEXT PRIMARY KEY, item TEXT NOT NULL REFERENCES items (id) ON DELETE CASCADE, key TEXT NOT NULL, at INTEGER NOT NULL, UNIQUE (item, key)) WITHOUT ROWID;
CREATE INDEX versions_item ON versions (item, at);
CREATE INDEX versions_key ON versions (key);
ALTER TABLE uploads ADD COLUMN replaces TEXT;
-- Words found inside a text file, beside its item's own in `found`.
CREATE TABLE inside (item TEXT PRIMARY KEY REFERENCES items (id) ON DELETE CASCADE, key TEXT NOT NULL, words TEXT NOT NULL) WITHOUT ROWID;
-- What someone keeps at the top of their Library. Theirs alone, even for something shared.
CREATE TABLE pins (account TEXT NOT NULL, item TEXT NOT NULL REFERENCES items (id) ON DELETE CASCADE, at INTEGER NOT NULL, PRIMARY KEY (account, item)) WITHOUT ROWID;
-- Someone's photo. `key` NULL: they took it away. `v` is in its address, so a new one is seen at once. `gen1`: when the first
-- generation's was set, as it last said. `owed`: this one hasn't reached the first generation yet.
CREATE TABLE photos (account TEXT PRIMARY KEY, key TEXT, v TEXT NOT NULL, size INTEGER NOT NULL DEFAULT 0, sha TEXT, at INTEGER NOT NULL, gen1 INTEGER, owed INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID;
-- Copying across, a person and an area at a time, for every area core copies. `counted`: both sides, as JSON, when it was switched.
-- `kept`: what the first generation had that has no place of its own here, as JSON. `revision`: its own mark for "nothing's changed".
CREATE TABLE crossings (account TEXT NOT NULL, area TEXT NOT NULL, state TEXT NOT NULL CHECK (state IN ('copying', 'checked', 'on', 'back')), counted TEXT, kept TEXT NOT NULL DEFAULT '{}', revision INTEGER, error TEXT, tries INTEGER NOT NULL DEFAULT 0, started INTEGER NOT NULL, looked INTEGER NOT NULL DEFAULT 0, switched INTEGER, PRIMARY KEY (account, area)) WITHOUT ROWID;
-- Each thing copied. `ref` is its id there, `part` an earlier version's id or ''. `item` is what it became, or NULL where there was one here already.
-- `out`: going back put it in the Bin, and this is the item's version since. Only then may the next switch bring it back.
CREATE TABLE carried (account TEXT NOT NULL, area TEXT NOT NULL, ref TEXT NOT NULL, part TEXT NOT NULL DEFAULT '', item TEXT, kind TEXT NOT NULL, there INTEGER NOT NULL DEFAULT 0, key TEXT, size INTEGER NOT NULL DEFAULT 0, sha TEXT, raw TEXT NOT NULL DEFAULT '{}', more TEXT NOT NULL DEFAULT '{}', state TEXT NOT NULL CHECK (state IN ('found', 'copied', 'here', 'stuck', 'left')), here INTEGER, out INTEGER, error TEXT, tries INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL, PRIMARY KEY (account, area, ref, part)) WITHOUT ROWID;
CREATE INDEX carried_item ON carried (item) WHERE item IS NOT NULL;
CREATE INDEX carried_key ON carried (key) WHERE key IS NOT NULL;
