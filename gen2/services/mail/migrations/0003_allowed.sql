-- Who can use Mail. The owner always can, and turns it on and off for anyone else. Someone with no row here has Mail only if
-- they had something in it already: the version before this one let anyone begin.
-- `by`: who turned it on. `off`: since when it's been off. `asked`: how many names they've asked about on `day`.
CREATE TABLE allowed (account TEXT PRIMARY KEY, mail INTEGER NOT NULL CHECK (mail IN (0, 1)), at INTEGER NOT NULL, by TEXT, off INTEGER, day TEXT, asked INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID;
-- Whoever has mail here keeps it.
INSERT INTO allowed (account, mail, at) SELECT account, 1, CAST(strftime('%s', 'now') AS INTEGER) * 1000 FROM (SELECT account FROM mailboxes UNION SELECT account FROM domains UNION SELECT account FROM threads);
-- An address someone chose at the name used before, which nothing ever came to: it's put away here once they've chosen another.
CREATE TABLE former (plain TEXT PRIMARY KEY, address TEXT NOT NULL, account TEXT NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID;
CREATE INDEX former_account ON former (account);
-- Names at the owner's domain that the owner has used, or has had mail at. Kept apart from the mail, which can be erased.
CREATE TABLE met (plain TEXT PRIMARY KEY) WITHOUT ROWID;
