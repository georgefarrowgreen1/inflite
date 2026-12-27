-- Everything said goes thirty days after it was sent (src/env.ts, `sentOn`): what came from the older Chat by when it arrived there, whenever it was brought.
CREATE INDEX said_sent ON said (coalesce(was->>'landed', was->>'sentAt', "at"));
