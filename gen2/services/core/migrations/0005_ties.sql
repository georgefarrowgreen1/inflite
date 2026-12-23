-- Who's friends with whom in Chat, and who has blocked whom, as Chat last said. One row each way: `account` blocked `other`.
-- `at`: when that became so there, in ms. The newest stands, so hearing of it late or twice does no harm.
CREATE TABLE ties (
  account TEXT NOT NULL,
  other   TEXT NOT NULL,
  friends INTEGER NOT NULL DEFAULT 0,
  blocked INTEGER NOT NULL DEFAULT 0,
  at      INTEGER NOT NULL,
  PRIMARY KEY (account, other)
) STRICT, WITHOUT ROWID;
-- (a block counts whichever of the two made it)
CREATE INDEX ties_other ON ties (other, account);
