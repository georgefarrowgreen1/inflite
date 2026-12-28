-- What people were asked to in a message, and what each has said. (`until`: when it's over, and its links with it)
CREATE TABLE asks (account TEXT NOT NULL, id TEXT NOT NULL, message TEXT NOT NULL, thread TEXT NOT NULL, item TEXT, title TEXT NOT NULL, place TEXT, starts INTEGER, ends INTEGER, all_day TEXT, all_day_until TEXT, zone TEXT NOT NULL, times TEXT, until INTEGER NOT NULL, mailbox TEXT NOT NULL, from_name TEXT NOT NULL, from_address TEXT NOT NULL, seq INTEGER NOT NULL DEFAULT 0, off INTEGER NOT NULL DEFAULT 0, made INTEGER NOT NULL, PRIMARY KEY (account, id)) WITHOUT ROWID;
CREATE INDEX asks_item ON asks (account, item);
CREATE INDEX asks_thread ON asks (account, thread);
CREATE INDEX asks_until ON asks (until);
-- (`shown` 0: they were in Bcc, so nobody else asked is told of them)
CREATE TABLE guests (account TEXT NOT NULL, ask TEXT NOT NULL, id TEXT NOT NULL, address TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', shown INTEGER NOT NULL DEFAULT 1, answer TEXT, note TEXT NOT NULL DEFAULT '', said INTEGER, by TEXT, changes INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (account, ask, id)) WITHOUT ROWID;
CREATE UNIQUE INDEX guests_id ON guests (id);
-- Each one's own copy of a message that asks, or that says it's moved: waiting, going, sent or failed.
CREATE TABLE copies (account TEXT NOT NULL, message TEXT NOT NULL, guest TEXT NOT NULL, pos INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'waiting', message_id TEXT, problem TEXT, at INTEGER NOT NULL, PRIMARY KEY (account, message, guest)) WITHOUT ROWID;
CREATE INDEX copies_guest ON copies (account, guest);
CREATE INDEX copies_id ON copies (account, message_id) WHERE message_id IS NOT NULL;
