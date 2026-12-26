-- Which app put a plan forward, by its access, and what it's called to whoever let it in. `same`: what it asked for, so that asking twice is asking once.
ALTER TABLE plans ADD COLUMN app TEXT;
ALTER TABLE plans ADD COLUMN app_name TEXT;
ALTER TABLE plans ADD COLUMN same TEXT;
-- It was done without a yes in InFlite itself. 1: at once, as they'd said it may. 2: by a yes in the app. `own`: it was all theirs alone, as it was approved.
ALTER TABLE plans ADD COLUMN once INTEGER;
ALTER TABLE plans ADD COLUMN own INTEGER;
-- How it's been shown to them in the app, and when it was done.
ALTER TABLE plans ADD COLUMN shown TEXT;
ALTER TABLE plans ADD COLUMN done INTEGER;
-- A plan never changes. `next` is the one made in its place, and `theirs` is one a person has changed, whose words are never the app's to hear.
ALTER TABLE plans ADD COLUMN next TEXT;
ALTER TABLE plans ADD COLUMN theirs INTEGER;
CREATE INDEX plans_app ON plans (app, created) WHERE app IS NOT NULL;
CREATE INDEX plans_next ON plans (next) WHERE next IS NOT NULL;
-- The app behind a change, for the person whose app it is and nobody else.
ALTER TABLE journal ADD COLUMN app TEXT;
