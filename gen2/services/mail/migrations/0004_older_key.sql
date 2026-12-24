-- A draft that was waiting to be sent in the first generation's Mail: `older` is what that calls it. It's kept with the draft,
-- so that whichever device sends it, that Mail is asked first whether it has sent it since. Null for every other message.
ALTER TABLE messages ADD COLUMN older TEXT;
