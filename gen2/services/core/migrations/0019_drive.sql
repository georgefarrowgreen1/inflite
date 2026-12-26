-- Where a file's bytes are, when they aren't here: in the Google Drive of whoever's it is.
-- place: its id there. holder: whose Drive. md5: what Google says is in it. called, old: its name there, and whether it's with the earlier versions.
ALTER TABLE stored ADD COLUMN place TEXT;
ALTER TABLE stored ADD COLUMN holder TEXT;
ALTER TABLE stored ADD COLUMN md5 TEXT;
ALTER TABLE stored ADD COLUMN called TEXT;
ALTER TABLE stored ADD COLUMN old INTEGER;
-- trashed: when it was seen to be in Google's own bin. lost: when it was seen not to be there any more. spare: it has moved, and what was here is still to be deleted. wait: not tried again before this.
ALTER TABLE stored ADD COLUMN trashed INTEGER;
ALTER TABLE stored ADD COLUMN lost INTEGER;
ALTER TABLE stored ADD COLUMN spare INTEGER;
ALTER TABLE stored ADD COLUMN wait INTEGER;
CREATE INDEX stored_holder ON stored (holder) WHERE holder IS NOT NULL;
-- Someone's Drive. state: on, back (everything's being brought back, and then it's let go of) or off. after: files added since this go there.
-- folder, older: InFlite's folder there, and the one inside it for earlier versions. used, most: Google's own count of that Drive. many: how many there were to move when they asked.
CREATE TABLE drives (account TEXT PRIMARY KEY, who TEXT NOT NULL, state TEXT NOT NULL, after INTEGER NOT NULL, folder TEXT, older TEXT, used INTEGER, most INTEGER, full INTEGER, many INTEGER, at INTEGER NOT NULL) WITHOUT ROWID;
