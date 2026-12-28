-- Someone who's never been written to, heard from or let in: 1 until they are. What's here already is from people who were
ALTER TABLE messages ADD COLUMN stranger INTEGER NOT NULL DEFAULT 0;
-- What's wrong with who it says it's from, and where its links go: ./src/guard.ts
ALTER TABLE messages ADD COLUMN wary TEXT;
-- 1 once they've said it's fine: neither of those is said of it any more, unless that's taken back
ALTER TABLE messages ADD COLUMN fine INTEGER NOT NULL DEFAULT 0;
-- Somebody they've let in
ALTER TABLE senders ADD COLUMN known INTEGER NOT NULL DEFAULT 0;
-- What a file really is, by what's inside it. Null: not looked at yet. Empty: nothing to say
ALTER TABLE files ADD COLUMN what TEXT;
