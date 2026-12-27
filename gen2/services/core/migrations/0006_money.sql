-- What the price source last said. Nobody's name is in here. `at` is when it was got, `until` when to ask again.
-- `wait:<source>` holds how long to leave a source alone that has turned us away.
-- `held`: when it was last wanted for something somebody has written down; null for what was only looked at.
CREATE TABLE prices (key TEXT PRIMARY KEY, value TEXT NOT NULL, at INTEGER NOT NULL, until INTEGER NOT NULL, held INTEGER) WITHOUT ROWID;
CREATE INDEX prices_at ON prices (at);
-- What someone has chosen for looking ahead, and whether they're told each evening. `goal` and `adding` are pence a month.
CREATE TABLE money_plans (account TEXT PRIMARY KEY, goal INTEGER, adding INTEGER NOT NULL DEFAULT 0, reinvest INTEGER NOT NULL DEFAULT 1, growth REAL, evening INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL) WITHOUT ROWID;
-- For a holding or account that moved here: its `trades`, `interest`, `held`, `since` and its owner's `alerts` as the first generation last had them.
ALTER TABLE came ADD COLUMN there TEXT;
-- Payments by the bill they settled. (Money alone, so that one record of another kind that can't be read never stops a write.)
CREATE INDEX items_pays ON items (json_extract(data, '$.pays.bill')) WHERE type = 'money' AND json_extract(data, '$.pays.bill') IS NOT NULL;
