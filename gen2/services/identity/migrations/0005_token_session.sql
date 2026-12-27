-- A token made for one device, such as the phone app's for its widgets, belongs to the sign-in that made it, and goes when that does. Any other token has none.
ALTER TABLE tokens ADD COLUMN session TEXT REFERENCES sessions (id) ON DELETE CASCADE;
CREATE INDEX tokens_session ON tokens (session);
