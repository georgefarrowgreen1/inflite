// What someone was to be told of their mail, and wasn't at once: they'd asked for quiet, or were out. Asked as it's about to be told.
import type { Handlers } from '@inflite/server';
import type { Env } from './env.ts';

/** A tag is the conversation's that something came in, which is there to be read still; or that of a message of theirs that couldn't be sent, and still hasn't been. (A conversation that was joined to another keeps its first message) */
const OVER = `SELECT t.value AS tag FROM json_each(?2) t WHERE NOT EXISTS (SELECT 1 FROM messages m JOIN threads h ON h.account = m.account AND h.id = m.thread WHERE m.account = ?1 AND (m.thread = t.value OR m.id = t.value) AND h.box NOT IN ('spam', 'bin')
  AND (m.state = 'received' AND m.unread = 1 OR m.state = 'failed' AND m.id = t.value))`;
export const stillViews: Pick<Handlers<'mail', Env>, 'mail.still'> = {
  'mail.still': async (c) => ({ over: (await c.env.DB.prepare(OVER).bind(c.actor.account, JSON.stringify(c.body.tags)).all<{ tag: string }>()).results.map((r) => r.tag) }),
};
