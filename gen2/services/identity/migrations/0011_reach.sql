-- reach: what a connection may reach, as the contract's `Reach`. Null for one from before there was any, which goes by its `scopes`. One that has it keeps
-- '[]' there, so that a release from before this, which knows nothing of `reach`, gives it nothing at all rather than all it was first allowed.
-- asked: all an app asked for, which it can never go past. known: let in at an address InFlite has looked at. held: it's been stopped for now.
ALTER TABLE apps ADD COLUMN reach TEXT;
ALTER TABLE apps ADD COLUMN asked TEXT;
ALTER TABLE apps ADD COLUMN known INTEGER;
ALTER TABLE apps ADD COLUMN held INTEGER;
ALTER TABLE tokens ADD COLUMN reach TEXT;
