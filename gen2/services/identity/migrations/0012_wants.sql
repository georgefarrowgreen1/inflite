-- wants: what an app has lately asked to see that's off, and when, and when its person last said no to each: {what, at, no}. Never which spaces.
ALTER TABLE apps ADD COLUMN wants TEXT;
