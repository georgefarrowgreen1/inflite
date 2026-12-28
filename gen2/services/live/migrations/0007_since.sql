-- When a device was first told of here. One that's only just come may be whoever a safety notice is about, so that's emailed as well. (0: from before this was kept)
ALTER TABLE devices ADD COLUMN since INTEGER NOT NULL DEFAULT 0;
-- When a connection's sign-in or key was last put in: whoever has just got into an account may point one that's there already somewhere else
ALTER TABLE connections ADD COLUMN since INTEGER;
