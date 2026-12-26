-- A stretch that isn't like the rest of someone's training: away, busy, ill or hurt. last: its last day, or null while it isn't over. data: how much they can still do, which sports it stops, how bad, and what they call it.
CREATE TABLE fit_breaks (id TEXT PRIMARY KEY, account TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('away', 'busy', 'ill', 'hurt')), day TEXT NOT NULL, last TEXT, data TEXT NOT NULL DEFAULT '{}', revision INTEGER NOT NULL, updated INTEGER NOT NULL) WITHOUT ROWID;
CREATE INDEX fit_breaks_account ON fit_breaks (account, day);
