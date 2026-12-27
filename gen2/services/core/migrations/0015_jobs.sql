-- What an assistant does for someone while they're away. `app` is the connection it's given to, `client` the app that is, so that the same one connected again can be offered it.
-- `wrote`, `sure` and `mailed` are of the assistant that wrote the words, if one did: its name, whether it's known, and whether it could have read Mail.
-- `mark` is its name as it's looked for. `next` is when to see whether it ran, `missed` how many in a row it didn't, and `miss` the last of those. `looked` is when its connection was last looked at.
CREATE TABLE jobs (id TEXT PRIMARY KEY, account TEXT NOT NULL, name TEXT NOT NULL, mark TEXT NOT NULL, say TEXT NOT NULL, days TEXT NOT NULL, at TEXT NOT NULL, zone TEXT NOT NULL,
  app TEXT, app_name TEXT, known INTEGER, client TEXT, state TEXT NOT NULL, back INTEGER NOT NULL DEFAULT 0, wrote TEXT, sure INTEGER, mailed INTEGER, made INTEGER NOT NULL,
  next INTEGER, missed INTEGER NOT NULL DEFAULT 0, miss INTEGER, looked INTEGER NOT NULL DEFAULT 0);
CREATE INDEX jobs_whose ON jobs (account, made);
CREATE INDEX jobs_app ON jobs (app) WHERE app IS NOT NULL;
CREATE INDEX jobs_next ON jobs (next) WHERE state = 'on';
CREATE INDEX jobs_looked ON jobs (looked) WHERE state = 'on';
-- Each time one ran. Everything that connection does waits until `waits`. How much it left, and how much of it was kept, is counted from the plans themselves.
CREATE TABLE runs (id TEXT PRIMARY KEY, job TEXT NOT NULL, account TEXT NOT NULL, app TEXT NOT NULL, app_name TEXT, started INTEGER NOT NULL, ended INTEGER, waits INTEGER NOT NULL, note TEXT);
CREATE INDEX runs_job ON runs (job, started);
CREATE INDEX runs_waits ON runs (app, waits);
CREATE INDEX runs_open ON runs (started) WHERE ended IS NULL;
CREATE INDEX runs_old ON runs (started);
-- The run a plan was left by.
ALTER TABLE plans ADD COLUMN run TEXT;
CREATE INDEX plans_run ON plans (run) WHERE run IS NOT NULL;
