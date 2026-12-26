-- What an account was called before, for a month after it's changed: whoever's locked out is still found by it.
CREATE TABLE names (account TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE, known TEXT NOT NULL, name TEXT NOT NULL, until INTEGER NOT NULL, PRIMARY KEY (account, known)) WITHOUT ROWID;
CREATE INDEX names_known ON names (known);
-- Whom they say they're asking. Only someone of that name is asked.
ALTER TABLE recoveries ADD COLUMN helping TEXT;
