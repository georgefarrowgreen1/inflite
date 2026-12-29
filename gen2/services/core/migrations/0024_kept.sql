-- What somebody other than its owner has changed about an event people were asked to by email, since its owner last changed
-- the same thing. The emails go from its owner's address, so these parts are left as whoever was asked last heard them. (./src/asked.ts)
CREATE TABLE asked_kept (item TEXT PRIMARY KEY, kept TEXT NOT NULL) WITHOUT ROWID;
CREATE TRIGGER asked_over AFTER UPDATE OF data ON items WHEN json_extract(old.data, '$.asked') = 1 AND json_extract(new.data, '$.asked') IS NOT 1
BEGIN DELETE FROM asked_kept WHERE item = new.id; END;
CREATE TRIGGER asked_gone AFTER DELETE ON items WHEN json_extract(old.data, '$.asked') = 1
BEGIN DELETE FROM asked_kept WHERE item = old.id; END;
