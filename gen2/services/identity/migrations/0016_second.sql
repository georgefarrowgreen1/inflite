-- The second key (packages/crypto/docs/keys.md, "The second lock"). An account's own is a row of `sealed` like its others, called 'kem', with the public half in `pub`.
-- These are the ones a device makes for once, beside `key`: signing in with a phone, and asking someone they trust.
ALTER TABLE qr ADD COLUMN kem TEXT;
ALTER TABLE recoveries ADD COLUMN kem TEXT;
