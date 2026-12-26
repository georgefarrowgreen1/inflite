-- When they were last told that a job had left them something, so that they aren't told each time one's done over and over.
ALTER TABLE jobs ADD COLUMN told INTEGER;
