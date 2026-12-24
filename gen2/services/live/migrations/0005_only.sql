-- only: 'weather' for a device that was turned on at Weather's own address, which is told of nothing else. Null for InFlite's.
ALTER TABLE devices ADD COLUMN only TEXT;
ALTER TABLE lost ADD COLUMN only TEXT;
-- also: 1 for one of InFlite's that's told of the weather even with Weather on a device of the same name, as it's another phone.
ALTER TABLE devices ADD COLUMN also INTEGER;
