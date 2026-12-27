-- A day of someone's heart, from a watch. beats: [[which quarter of an hour, how many readings, lowest, mean, highest], ...]. hrv: [[minute of the day, milliseconds], ...]. Both by their own clocks.
CREATE TABLE fit_heart (account TEXT NOT NULL, day TEXT NOT NULL, source TEXT NOT NULL, beats TEXT NOT NULL DEFAULT '[]', hrv TEXT NOT NULL DEFAULT '[]', at INTEGER NOT NULL, PRIMARY KEY (account, day, source)) WITHOUT ROWID;
-- How fast it beat as they slept: the middle of midnight to six.
ALTER TABLE fit_nights ADD COLUMN asleep INTEGER;
