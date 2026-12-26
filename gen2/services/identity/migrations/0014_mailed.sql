-- mailed: this app has been able to read Mail at some time. Set when it's first let, and never cleared, as what it says afterwards could still have come from an email.
ALTER TABLE apps ADD COLUMN mailed INTEGER;
UPDATE apps SET mailed = 1 WHERE scopes LIKE '%"mail:read"%' OR reach LIKE '%"mail:read"%';
-- The names of those apps, whether or not they're still let in: one that's ended and connected again is a new one here, and may still say what it read before.
CREATE TABLE read_mail (account TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE, name TEXT NOT NULL COLLATE NOCASE, PRIMARY KEY (account, name));
INSERT OR IGNORE INTO read_mail (account, name) SELECT account, name FROM apps WHERE mailed = 1 ORDER BY created, rowid;
