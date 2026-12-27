-- Their second key's public half, as identity has it (packages/crypto/docs/keys.md, "The second lock"). Null: they haven't one yet.
ALTER TABLE people ADD COLUMN kem TEXT;
