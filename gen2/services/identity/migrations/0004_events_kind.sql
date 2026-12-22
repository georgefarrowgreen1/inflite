-- What sort of line it is, for those anyone signed in can add as often as they like: the list shows only the last few of each.
ALTER TABLE events ADD COLUMN kind TEXT;
