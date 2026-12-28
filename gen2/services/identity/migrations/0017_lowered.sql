-- Whoever runs this InFlite made them a guest: nobody else's invitation makes them a member again
ALTER TABLE accounts ADD COLUMN lowered INTEGER NOT NULL DEFAULT 0;
