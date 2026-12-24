-- So that years of training are quick to ask about, and one person's never keep anybody else waiting. Only indexes: what's read is
-- the same with or without them, and nothing's kept that could fall behind.

-- What's added up over everything someone has done (each day's load, goals, gear, room, the list's count), without opening a row, whose line and laps make it long.
CREATE INDEX fit_activities_sums ON fit_activities (account, day, sport, load, how, seconds, metres, climb, indoor, gear, start, size, streams_size);
-- The best at a length over some days. (`fit_bests_of` has them by how good they were, which finds the best there's ever been)
CREATE INDEX fit_bests_day ON fit_bests (account, sport, kind, at, day, value);
-- The few sources with bytes of their own.
CREATE INDEX fit_sources_size ON fit_sources (account, size) WHERE size > 0;
-- What's in the Bin, by its id: whether one of theirs is there is asked for each that's added up.
CREATE UNIQUE INDEX items_binned ON items (id) WHERE deleted IS NOT NULL;
-- Training by when it was or is for, for the week.
CREATE INDEX items_trained ON items (owner, starts) WHERE type = 'activity' AND deleted IS NULL;
CREATE INDEX items_training ON items (owner, all_day) WHERE type = 'activity' AND deleted IS NULL;
-- What couldn't be brought over, which is counted every ten minutes.
CREATE INDEX carried_stuck ON carried (account) WHERE state = 'stuck';
