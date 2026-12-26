-- How much each app is given, by the minute, so that one reading far too much can be stopped. what: 'mail' (an email opened), 'read' or 'change'. Nothing says what it was. Kept for a day.
CREATE TABLE paces (access TEXT NOT NULL REFERENCES apps (id) ON DELETE CASCADE, minute INTEGER NOT NULL, what TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (access, minute, what)) WITHOUT ROWID;
-- pause: why its person or InFlite has paused it: {why, at, from, changed}. An app with `held` and no `pause` is one that whoever runs InFlite doesn't allow (`settings.assistants`). It has `held` as well
-- so that a release from before that setting, which looks only there, gives it nothing either.
ALTER TABLE apps ADD COLUMN pause TEXT;
