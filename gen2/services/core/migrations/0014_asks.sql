-- A vote somebody's app or key wrote, once they've said who it's put to: which app it was, and what it asked, so that it can be told how many can come and nothing else.
CREATE TABLE asks (item TEXT PRIMARY KEY, account TEXT NOT NULL, app TEXT NOT NULL, wrote TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX asks_account ON asks (account, at);
