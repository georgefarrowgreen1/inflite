// One notification to one browser. (How it's locked and signed is packages/server/src/webpush.ts, as InFlite's own are.)
import { fit, push, vapid, type Sent, type Sub } from '@inflite/server/webpush.ts';
import { broke, DAY, type Env } from './env.ts';
import { within, world, type World } from './out.ts';
import type { Told } from './tell.ts';

/** How long a notification service has to answer. */
const WAIT = 3e3;
/** Ready to be sent to however many. */
export const packed = (t: Told) => fit(t);
/** `tag` as in what's packed: one that's still on its way is replaced by a newer one with the same. */
export async function pushTo(env: Env, sub: Sub, text: Uint8Array, tag: string, now: number, w: World = world): Promise<Sent> {
  return push(sub, text, { key: await vapid(env, 'status'), contact: env.OWN, now, until: now + DAY, tag, post: (url, init) => within(WAIT, (signal) => w.get(url, { ...init, signal })), refused: (status) => broke('push', { name: 'refused', status }) });
}
