-- Whether the evening's notice may say how much someone's investments moved, which anyone can read on a locked phone: only once they've said so.
ALTER TABLE money_plans ADD COLUMN amounts INTEGER NOT NULL DEFAULT 0;
