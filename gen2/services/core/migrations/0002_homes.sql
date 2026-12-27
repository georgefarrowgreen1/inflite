-- Where a part of someone's life lives while two generations run. Here while `back` is null. `was`: what's needed to go back.
CREATE TABLE homes (account TEXT NOT NULL, part TEXT NOT NULL, at INTEGER NOT NULL, back INTEGER, was TEXT NOT NULL DEFAULT '{}', PRIMARY KEY (account, part)) WITHOUT ROWID;
-- What an item was known as somewhere it no longer lives, so that reading that place again never makes a second one.
-- `version` is the item's when it came; if the item is still at it, no person has changed it here since.
-- `readonly`: it only read there. `settled`: theirs for good, so nothing that place says of it is listened to, and going back leaves it.
-- `gone`: it had been removed here. `missing`: when that place said it had gone and it was kept until they've been asked.
CREATE TABLE came (account TEXT NOT NULL, source TEXT NOT NULL, ref TEXT NOT NULL, item TEXT NOT NULL, version INTEGER NOT NULL, mark TEXT, chip TEXT,
  readonly INTEGER NOT NULL DEFAULT 0, settled INTEGER NOT NULL DEFAULT 0, gone INTEGER NOT NULL DEFAULT 0, missing INTEGER, at INTEGER NOT NULL, PRIMARY KEY (account, source, ref)) WITHOUT ROWID;
CREATE INDEX came_item ON came (item);
