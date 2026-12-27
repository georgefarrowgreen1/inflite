-- What an app or a key was given, a line each time, so whoever let it in can look back over it. `about` is which things, which days and how many: never a word of theirs, or of what was asked. Kept for thirty days.
CREATE TABLE did (id INTEGER PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE, access TEXT NOT NULL, at INTEGER NOT NULL, route TEXT NOT NULL, about TEXT NOT NULL);
CREATE INDEX did_access ON did (access, at);
