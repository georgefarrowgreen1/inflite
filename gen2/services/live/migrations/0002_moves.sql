-- One row for each part someone is moving, has moved, or has gone back from. `note` is in words for them. `was`: what's needed to carry on or go back.
CREATE TABLE moves (
  account TEXT NOT NULL, area TEXT NOT NULL, part TEXT NOT NULL, state TEXT NOT NULL CHECK (state IN ('waiting', 'moving', 'moved', 'returning', 'back', 'stuck')),
  step TEXT NOT NULL DEFAULT 'send', there INTEGER, here INTEGER, late INTEGER NOT NULL DEFAULT 0, held INTEGER NOT NULL DEFAULT 0, left INTEGER NOT NULL DEFAULT 0,
  note TEXT, was TEXT NOT NULL DEFAULT '{}', started INTEGER NOT NULL, done INTEGER, PRIMARY KEY (account, area, part)
) WITHOUT ROWID;
