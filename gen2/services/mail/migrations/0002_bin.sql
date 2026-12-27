-- The Bin. `was`: the box a conversation was in when it went there; null for one that went before this was kept. `binned` says when,
-- and is 0 once it's been removed for good and only what's stored of it is left to go. In Spam, it's when it got there.
ALTER TABLE threads ADD COLUMN was TEXT;
-- The first generation doesn't say when anything went in its Trash, or from where. `at`: when it was put there from here, or first seen
-- there. `was` and `later`, when it had been put off to, are only known if it was put there from here.
CREATE TABLE older_bin (account TEXT NOT NULL, id TEXT NOT NULL, at INTEGER NOT NULL, was TEXT, later INTEGER, PRIMARY KEY (account, id)) WITHOUT ROWID;
