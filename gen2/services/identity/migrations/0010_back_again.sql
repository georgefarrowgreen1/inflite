-- A way back in that was used, and whose answer never reached the page that used it. again: a hash of what that page alone knows,
-- so that the same page, asking the same again, is let in after all. (services/identity/src/back.ts)
ALTER TABLE backs ADD COLUMN again TEXT;
