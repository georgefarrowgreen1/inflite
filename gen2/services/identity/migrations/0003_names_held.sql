-- How long they were called that. A name someone only tried on isn't taken for theirs while another person goes by it.
ALTER TABLE names ADD COLUMN held INTEGER NOT NULL DEFAULT 0;
