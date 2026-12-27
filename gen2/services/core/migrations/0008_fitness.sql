-- Fitness (2.4). What's done and what's planned are items, as they always were; here is what an item is too short to say.

-- What someone has chosen. `data`: FitSettings. `plan_due`: something changed since the plan was last made.
CREATE TABLE fit_people (account TEXT PRIMARY KEY, data TEXT NOT NULL, version INTEGER NOT NULL, planned TEXT, plan_due INTEGER, told TEXT NOT NULL DEFAULT '{}', updated INTEGER NOT NULL) WITHOUT ROWID;

-- One number, from a day on. how: 'you' set it, 'seen' in what they did, 'older' came across.
CREATE TABLE fit_numbers (account TEXT NOT NULL, what TEXT NOT NULL CHECK (what IN ('ftp', 'heart', 'max', 'rest', 'weight', 'height', 'run', 'swim')),
  day TEXT NOT NULL, value REAL NOT NULL, how TEXT NOT NULL CHECK (how IN ('you', 'seen', 'older')), at INTEGER NOT NULL, PRIMARY KEY (account, what, day)) WITHOUT ROWID;

-- What an activity's item is too short to say. `load` is on one scale for all; `how` it was found. `worked`: which version of the sums.
-- `sums`: `Sum`. `was`: the first generation's figures, whole. `wrote`: what a source or a recording last put in the item, field by field. Where the item now says something else, a person said it, wherever they did, and no source may write over it.
CREATE TABLE fit_activities (item TEXT PRIMARY KEY REFERENCES items (id) ON DELETE CASCADE, account TEXT NOT NULL, start INTEGER NOT NULL, day TEXT NOT NULL,
  sport TEXT NOT NULL, indoor INTEGER NOT NULL DEFAULT 0, seconds INTEGER NOT NULL DEFAULT 0, metres REAL, climb REAL,
  load REAL NOT NULL DEFAULT 0, how TEXT NOT NULL CHECK (how IN ('power', 'heart', 'pace', 'given', 'time')), sums TEXT NOT NULL DEFAULT '{}', laps TEXT, line TEXT, shape TEXT,
  device TEXT, effort INTEGER, gear TEXT, session TEXT, wrote TEXT NOT NULL DEFAULT '{}',
  file TEXT, name TEXT, kind TEXT, size INTEGER NOT NULL DEFAULT 0, sha TEXT, streams TEXT, streams_size INTEGER NOT NULL DEFAULT 0,
  was TEXT, worked INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL) WITHOUT ROWID;
CREATE INDEX fit_activities_start ON fit_activities (account, start);
CREATE INDEX fit_activities_day ON fit_activities (account, day, sport);
CREATE INDEX fit_activities_worked ON fit_activities (worked);
-- (before any bytes are deleted, whether a row names them)
CREATE INDEX fit_activities_file ON fit_activities (file) WHERE file IS NOT NULL;
CREATE INDEX fit_activities_streams ON fit_activities (streams) WHERE streams IS NOT NULL;

-- Everywhere it came from. `said`: what that place last said of it. `file`: whether its recording is wanted, had, or given up on.
-- These rows outlive the activity: when one has been removed for good they stay, with `said` and `mark` empty, so that no source brings it back.
-- `key` and the rest: a recording made here that isn't the one in use, kept because the device let go of its own on our word.
CREATE TABLE fit_sources (account TEXT NOT NULL, source TEXT NOT NULL, ref TEXT NOT NULL, item TEXT NOT NULL REFERENCES items (id) ON DELETE CASCADE, said TEXT NOT NULL, mark TEXT,
  gone INTEGER, file TEXT NOT NULL DEFAULT 'none' CHECK (file IN ('none', 'wanted', 'had', 'passed')), tries INTEGER NOT NULL DEFAULT 0, due INTEGER,
  key TEXT, kind TEXT, size INTEGER NOT NULL DEFAULT 0, sha TEXT, at INTEGER NOT NULL, PRIMARY KEY (account, source, ref)) WITHOUT ROWID;
CREATE INDEX fit_sources_item ON fit_sources (item);
CREATE INDEX fit_sources_wanted ON fit_sources (account, source, due) WHERE file = 'wanted';
CREATE INDEX fit_sources_key ON fit_sources (key) WHERE key IS NOT NULL;

-- The best of each activity. kind 'power': at = seconds, value = watts. kind 'distance': at = metres, value = seconds.
CREATE TABLE fit_bests (item TEXT NOT NULL REFERENCES items (id) ON DELETE CASCADE, kind TEXT NOT NULL, at INTEGER NOT NULL, value REAL NOT NULL, account TEXT NOT NULL, sport TEXT NOT NULL, day TEXT NOT NULL, PRIMARY KEY (item, kind, at)) WITHOUT ROWID;
CREATE INDEX fit_bests_of ON fit_bests (account, sport, kind, at, value);

CREATE TABLE fit_nights (account TEXT NOT NULL, day TEXT NOT NULL, source TEXT NOT NULL, hrv REAL, hrv_low REAL, hrv_high REAL, rest INTEGER, minutes INTEGER, score INTEGER, at INTEGER NOT NULL, PRIMARY KEY (account, day, source)) WITHOUT ROWID;
CREATE TABLE fit_checks (account TEXT NOT NULL, day TEXT NOT NULL, sleep INTEGER, legs INTEGER, mood INTEGER, at INTEGER NOT NULL, PRIMARY KEY (account, day)) WITHOUT ROWID;

-- A session: what to do, why, and how it went. `id` is its item's, while it has one. `given` is set once, when its day comes or it's done, and never changes.
-- `placed`: the item's version when the plan last wrote it. Another version means a person or a rule has moved it, and the plan leaves it there.
CREATE TABLE fit_sessions (id TEXT PRIMARY KEY, account TEXT NOT NULL, day TEXT NOT NULL, sport TEXT NOT NULL, workout TEXT NOT NULL, why TEXT, eased TEXT, by TEXT NOT NULL CHECK (by IN ('plan', 'you', 'rule', 'older')),
  held INTEGER NOT NULL DEFAULT 0, placed INTEGER, state TEXT NOT NULL DEFAULT 'planned' CHECK (state IN ('planned', 'done', 'reduced', 'skipped', 'missed')),
  given TEXT, activity TEXT, went TEXT, revision INTEGER NOT NULL DEFAULT 0, made INTEGER NOT NULL, updated INTEGER NOT NULL) WITHOUT ROWID;
CREATE INDEX fit_sessions_day ON fit_sessions (account, day);
CREATE INDEX fit_sessions_activity ON fit_sessions (activity) WHERE activity IS NOT NULL;

CREATE TABLE fit_workouts (id TEXT PRIMARY KEY, account TEXT NOT NULL, name TEXT NOT NULL, sport TEXT NOT NULL, workout TEXT NOT NULL, made INTEGER NOT NULL, updated INTEGER NOT NULL, gone INTEGER) WITHOUT ROWID;
CREATE INDEX fit_workouts_account ON fit_workouts (account, updated);
CREATE TABLE fit_goals (id TEXT PRIMARY KEY, account TEXT NOT NULL, kind TEXT NOT NULL, sport TEXT, value REAL NOT NULL, per TEXT, by TEXT, made INTEGER NOT NULL, reached INTEGER) WITHOUT ROWID;
CREATE INDEX fit_goals_account ON fit_goals (account);
-- `item`: the day in the diary, if it's there. `data`: course, prediction, result.
CREATE TABLE fit_races (id TEXT PRIMARY KEY, account TEXT NOT NULL, item TEXT, name TEXT NOT NULL, kind TEXT NOT NULL, day TEXT NOT NULL, data TEXT NOT NULL DEFAULT '{}', revision INTEGER NOT NULL, updated INTEGER NOT NULL, gone INTEGER) WITHOUT ROWID;
CREATE INDEX fit_races_account ON fit_races (account, day);
CREATE TABLE fit_gear (id TEXT PRIMARY KEY, account TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('bike', 'shoes', 'other')), name TEXT NOT NULL, data TEXT NOT NULL DEFAULT '{}', since TEXT, retired TEXT, updated INTEGER NOT NULL) WITHOUT ROWID;
CREATE INDEX fit_gear_account ON fit_gear (account);

-- Shown to a space. `shown` is all they ever get: never the start time or place, heart rate, power or the file.
CREATE TABLE fit_shares (item TEXT NOT NULL REFERENCES items (id) ON DELETE CASCADE, space TEXT NOT NULL REFERENCES spaces (id) ON DELETE CASCADE, account TEXT NOT NULL, words TEXT NOT NULL DEFAULT '', shown TEXT NOT NULL, day TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (item, space)) WITHOUT ROWID;
CREATE INDEX fit_shares_space ON fit_shares (space, at);
CREATE TABLE fit_kudos (item TEXT NOT NULL, space TEXT NOT NULL, account TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (item, space, account), FOREIGN KEY (item, space) REFERENCES fit_shares (item, space) ON DELETE CASCADE) WITHOUT ROWID;
CREATE TABLE fit_words (id TEXT PRIMARY KEY, item TEXT NOT NULL, space TEXT NOT NULL, account TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL, FOREIGN KEY (item, space) REFERENCES fit_shares (item, space) ON DELETE CASCADE) WITHOUT ROWID;
CREATE INDEX fit_words_item ON fit_words (item, space, at);
-- `every`: each new activity is shared here by itself. Off unless they ask.
CREATE TABLE fit_boards (space TEXT NOT NULL REFERENCES spaces (id) ON DELETE CASCADE, account TEXT NOT NULL, every INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL, PRIMARY KEY (space, account)) WITHOUT ROWID;

-- Recordings on their way to another service.
CREATE TABLE fit_sends (account TEXT NOT NULL, item TEXT NOT NULL REFERENCES items (id) ON DELETE CASCADE, dest TEXT NOT NULL, state TEXT NOT NULL CHECK (state IN ('waiting', 'sending', 'sent', 'had', 'failed')), ref TEXT, tries INTEGER NOT NULL DEFAULT 0, due INTEGER NOT NULL, error TEXT, at INTEGER NOT NULL, PRIMARY KEY (item, dest)) WITHOUT ROWID;
CREATE INDEX fit_sends_due ON fit_sends (account, dest, due);
-- Bytes put in the store and not yet named by a row, so that a failure between the two leaves nothing for good.
CREATE TABLE fit_loose (key TEXT PRIMARY KEY, at INTEGER NOT NULL) WITHOUT ROWID;
