-- An invitation from a friend: the two of them can chat as soon as it's used.
ALTER TABLE invites ADD COLUMN friend INTEGER NOT NULL DEFAULT 0;
