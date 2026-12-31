-- Where Apple takes word, for the widgets on one iPhone, that they should look again (src/glance.ts). `hash`: of the address, which is what's in `sub`, locked. `access`: the pass that gave it, and it goes when that ends.
-- `print`: a hash of what they'd have shown when they were last told, so that they're told only when it's different. `wait`: Apple isn't asked again before then. `since` and `n`: how often it has been, in the day that began then.
CREATE TABLE glances (hash TEXT PRIMARY KEY, account TEXT NOT NULL, access TEXT NOT NULL, sub TEXT NOT NULL, made INTEGER NOT NULL, print TEXT, wait INTEGER, since INTEGER, n INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID;
CREATE INDEX glances_account ON glances (account);
