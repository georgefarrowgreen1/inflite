-- Whether what a booking was read from was proved to be from who it said: only something as sure changes it
ALTER TABLE bookings ADD COLUMN proved INTEGER NOT NULL DEFAULT 0;
-- How many have been sent from an InFlite address each day, whatever's been done with them since
CREATE TABLE sends (account TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (account, day)) WITHOUT ROWID;
