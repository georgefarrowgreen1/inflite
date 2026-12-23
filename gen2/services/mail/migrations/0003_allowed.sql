-- Who can use Mail. The owner always can, and turns it on and off for anyone else. Someone with no row here has Mail only if
-- they had something in it already: the version before this one let anyone begin.
-- `home`: the address they've been given at the owner's domain, which waits for them while Mail is off. `off`: since when it's been off.
CREATE TABLE allowed (account TEXT PRIMARY KEY, mail INTEGER NOT NULL CHECK (mail IN (0, 1)), home TEXT, at INTEGER NOT NULL, off INTEGER) WITHOUT ROWID;
-- Whoever has mail here keeps it.
INSERT INTO allowed (account, mail, at) SELECT account, 1, CAST(strftime('%s', 'now') AS INTEGER) * 1000 FROM (SELECT account FROM addresses UNION SELECT account FROM mailboxes UNION SELECT account FROM domains UNION SELECT account FROM threads);
