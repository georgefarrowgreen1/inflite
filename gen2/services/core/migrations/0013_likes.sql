-- How someone likes things: lines in their words, and the three InFlite checks itself.
-- by: '' for one they wrote, or the name of the assistant that suggested it. state: waiting, for a yes; kept; or turned down, which keeps only `mark`.
-- mark: the words' SHA-256, in small letters and without punctuation, so that what was turned down isn't suggested again.
-- known, mailed: of the assistant, as it was suggested: it's who it says it is, and it had been able to read Mail by then.
CREATE TABLE likes (id TEXT PRIMARY KEY, account TEXT NOT NULL, say TEXT NOT NULL, by TEXT NOT NULL, state TEXT NOT NULL, mark TEXT NOT NULL, at INTEGER NOT NULL, known INTEGER, mailed INTEGER);
CREATE INDEX likes_account ON likes (account, state);
-- likes: only what they've chosen, as JSON. What's left out is as it is for everyone.
CREATE TABLE like_times (account TEXT PRIMARY KEY, likes TEXT NOT NULL);
