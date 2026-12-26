-- mailed: this app has been able to read Mail at some time. Set when it's first let, and never cleared, as what it says afterwards could still have come from an email.
-- Null for one from before this, which goes by what's kept of its permissions.
ALTER TABLE apps ADD COLUMN mailed INTEGER;
