-- leaves: when an account its owner asked to delete goes. Until then it can be kept. gone: it's being removed now, and can't be.
ALTER TABLE accounts ADD COLUMN leaves INTEGER;
-- When they were told it's two days off. Nobody goes until 48 hours after this. Emptied whenever `leaves` moves.
ALTER TABLE accounts ADD COLUMN leaves_told INTEGER;
-- email_own: the address was proved here, so the first generation's never replaces it.
ALTER TABLE accounts ADD COLUMN email_own INTEGER NOT NULL DEFAULT 0;
-- When they put away "Finish setting up".
ALTER TABLE accounts ADD COLUMN setup_shut INTEGER;
-- When their address was last told that an invitation sent to it was opened. At most one a week.
ALTER TABLE accounts ADD COLUMN invited_told INTEGER;
-- What's held while they're out: 'all', 'apps' (all but messages), 'none'. Null: never chosen, which is 'all'.
ALTER TABLE accounts ADD COLUMN ride TEXT CHECK (ride IN ('all', 'apps', 'none'));
-- quiet: '22:00-07:00', '' for no quiet hours, null: never chosen. off: the kinds of notice turned off, as JSON. units: how they read a temperature, a distance and the rest, as JSON, or null: never chosen.
ALTER TABLE accounts ADD COLUMN quiet TEXT;
ALTER TABLE accounts ADD COLUMN off TEXT;
ALTER TABLE accounts ADD COLUMN units TEXT;
-- An address someone wants instead of the one they have, one at a time. code: the six digits sent there, hashed with the account, good until `expires` and for five tries.
-- sent and day: how many codes were sent, and the day that began. The row stays after it's used or put off, so that a day's five are five.
CREATE TABLE email_changes (account TEXT PRIMARY KEY REFERENCES accounts (id) ON DELETE CASCADE, email TEXT, code TEXT, tries INTEGER NOT NULL DEFAULT 0, expires INTEGER NOT NULL DEFAULT 0, sent INTEGER NOT NULL DEFAULT 0, day INTEGER NOT NULL) WITHOUT ROWID;
-- The way back to an address that was changed, for seven days: the link sent to it, hashed. One for each change, so a second change never takes the first one's way back.
CREATE TABLE email_undos (hash TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE, email TEXT NOT NULL, at INTEGER NOT NULL, expires INTEGER NOT NULL) WITHOUT ROWID;
CREATE INDEX email_undos_account ON email_undos (account);
-- What people told whoever runs InFlite, with nothing in it but what they chose to send. by, about: kept without the name once that account has gone.
CREATE TABLE reports (
  id TEXT PRIMARY KEY, code TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('problem', 'crash', 'person')), by TEXT REFERENCES accounts (id) ON DELETE SET NULL, about TEXT REFERENCES accounts (id) ON DELETE SET NULL,
  words TEXT NOT NULL, page TEXT, version TEXT, device TEXT, detail TEXT, state TEXT NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'closed')), answer TEXT, at INTEGER NOT NULL, closed INTEGER
) WITHOUT ROWID;
CREATE INDEX reports_state ON reports (state, at);
CREATE INDEX reports_by ON reports (by) WHERE by IS NOT NULL;
CREATE INDEX reports_about ON reports (about) WHERE about IS NOT NULL;
-- When a nightly job last finished, by name ('sweep'). A gap means that an older version was running.
CREATE TABLE ran (what TEXT PRIMARY KEY, at INTEGER NOT NULL) WITHOUT ROWID;
