-- `there`: who they are at the service, by its own id, for one that says when it has something new. `takes`: what they've let InFlite put there, as JSON.
ALTER TABLE connections ADD COLUMN there TEXT;
ALTER TABLE connections ADD COLUMN takes TEXT;
CREATE INDEX connections_there ON connections (id, there) WHERE there IS NOT NULL;
