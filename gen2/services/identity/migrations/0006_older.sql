-- gen1_gone: when the first-generation account behind this one was found deleted. Nothing here goes with it. gen1_told: they've been told.
ALTER TABLE accounts ADD COLUMN gen1_gone INTEGER;
ALTER TABLE accounts ADD COLUMN gen1_told INTEGER;
