-- Events people were asked to by email that have changed, until whoever was asked has been told. (./src/asked.ts)
CREATE TABLE asked (item TEXT PRIMARY KEY, due INTEGER NOT NULL) WITHOUT ROWID;
CREATE INDEX asked_due ON asked (due);
-- However it's changed, and by whatever: by hand, from another calendar, taken out or put back. A couple of minutes are
-- left after the last change, so that one that's made and thought better of tells nobody anything.
CREATE TRIGGER asked_moved AFTER UPDATE OF title, starts, ends, all_day, all_day_until, data, deleted ON items WHEN new.type = 'event' AND json_extract(new.data, '$.asked') = 1 AND (old.title IS NOT new.title OR old.starts IS NOT new.starts OR old.ends IS NOT new.ends OR old.all_day IS NOT new.all_day OR old.all_day_until IS NOT new.all_day_until OR (old.deleted IS NULL) <> (new.deleted IS NULL) OR json_extract(old.data, '$.location') IS NOT json_extract(new.data, '$.location'))
BEGIN INSERT INTO asked (item, due) VALUES (new.id, CAST(strftime('%s', 'now') AS INTEGER) * 1000 + 120000) ON CONFLICT (item) DO UPDATE SET due = excluded.due; END;
