-- How many times a code has been typed wrong on the device that's asking to be let in with a phone
ALTER TABLE qr ADD COLUMN tries INTEGER NOT NULL DEFAULT 0;
-- What somebody who has left was: 'removed' if whoever runs InFlite took them out, 'guest' if they were one. Null: neither
ALTER TABLE found ADD COLUMN was TEXT;
-- Whether a new passkey took this one's place, as everybody's does when they come from the older InFlite, rather than being taken away.
-- Those from before this was kept count as swapped only for somebody who has swapped one, and never taken one away
ALTER TABLE removed ADD COLUMN swapped INTEGER NOT NULL DEFAULT 0;
UPDATE removed SET swapped = 1 WHERE EXISTS (SELECT 1 FROM events e WHERE e.account = removed.account AND e.say = 'Replaced a passkey')
  AND NOT EXISTS (SELECT 1 FROM events e WHERE e.account = removed.account AND (e.kind = 'ended' OR e.say IN ('Removed a passkey', 'Put your old email address back, and signed out everywhere')));
