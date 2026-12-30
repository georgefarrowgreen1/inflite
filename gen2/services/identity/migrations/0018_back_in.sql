-- How many times a code has been typed wrong on the device that's asking to be let in with a phone
ALTER TABLE qr ADD COLUMN tries INTEGER NOT NULL DEFAULT 0;
-- What somebody who has left was: 'removed' if whoever runs InFlite took them out, 'guest' if they were one. Null: neither
ALTER TABLE found ADD COLUMN was TEXT;
