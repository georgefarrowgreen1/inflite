-- How many times each thing happened in a day, at each old address. No person, device or network address is ever kept.
CREATE TABLE seen (day TEXT NOT NULL, host TEXT NOT NULL, what TEXT NOT NULL CHECK (what IN ('opened', 'on', 'waiting', 'older', 'worker', 'call')), n INTEGER NOT NULL, PRIMARY KEY (day, host, what)) WITHOUT ROWID;
