// Weather's notices on their way from core, which says what's so (services/core/src/weather/notices.ts), to notices.ts here,
// which says whether it's a good time to be told. This only carries them across: each once, and what's no longer so is let go of.
import { ms } from '@inflite/server';
import { drop, holds, tell } from './notices.ts';
import { actorOf, asking, type Deps, type Env } from './types.ts';

/** What their object remembers for this. `weather`: the ids core gave last time, which it's told have been taken. */
export interface Memory { recall(k: string): string | undefined; remember(k: string, v: string): void; wasDone(k: string): boolean; markDone(k: string): void }
/** The longest core is waited for, in ms: reminders share this clock, and one mustn't wait for the weather. It's asked again in a few minutes, and what it found by then is kept there. */
const PATIENCE = 20e3, MIN = 60e3, DAY = 864e5;
const inTime = <T>(p: Promise<T>): Promise<T> => { let t: ReturnType<typeof setTimeout>; p.catch(() => {}); return Promise.race([p, new Promise<never>((_, no) => { t = setTimeout(() => no(new Error('too slow')), PATIENCE); })]).finally(() => clearTimeout(t)); };

/** The timer `weather`: tells someone of rain on its way and new warnings where they asked to be told, and says when to look again. Null: not until something they've chosen changes. */
export async function weatherTime(env: Env, d: Deps, account: string, mine: Memory): Promise<number | null> {
  if (!mine.recall('devices')) return null;
  // (rain that's coming while a notice would wait is over by the time they'd have it, so it isn't even looked for. And while weather's turned off nothing is: they'd be told of none of it)
  const now = d.now(), held = await holds(env, d, account, 'weather'); if (held !== null && held - now >= DAY) return held;
  const actor = await actorOf(env, account, 'system'); if (!actor) return null;
  const { notices, over, next } = (await inTime(asking(env.CORE, actor, 'weather.notices', { body: { told: JSON.parse(mine.recall('weather') ?? '[]') as string[], rain: held === null } }))).body, fresh = notices.filter((n) => !mine.wasDone(`weather:${n.id}`));
  // (a yellow one that's waiting for the morning goes when it's lifted, and when it's made worse: an amber one doesn't wait, so it can't take its place there)
  await drop(env, account, [...over, ...fresh.map((n) => n.tag)]);
  for (const { id, title, body, url, tag, until, urgent } of fresh) { await tell(env, d, account, { title, body, url, tag }, { kind: 'weather', until, ...urgent && { urgent } }); mine.markDone(`weather:${id}`); }
  mine.remember('weather', JSON.stringify(notices.map((n) => n.id)));
  const soon = next === null ? null : Math.max(ms(next), now + MIN); return held === null ? soon : Math.min(soon ?? held, held);
}
