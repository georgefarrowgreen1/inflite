-- only: 'weather' for a device that was turned on at Weather's own address, which is told of nothing else. Null for InFlite's.
ALTER TABLE devices ADD COLUMN only TEXT;
ALTER TABLE lost ADD COLUMN only TEXT;
