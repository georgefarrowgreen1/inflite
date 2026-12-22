// An address from the first generation: a bookmark, or a link in an email or a notification from before. What each one is now is a table
// (packages/contract/src/old.ts), and this is what the app does about it. The router fetches it only for an address that looks like one.
import { effect } from '@preact/signals';
import { oldPlace, type Old } from '@inflite/contract/old.ts';
import { say } from '@inflite/ui';
import { call, failed, state } from './data.ts';
import { at, go, plain } from './router.ts';

type Find = Extract<Old, { find: unknown }>['find'];
/** Where to go instead. One thing among many has an id of its own here, which only InFlite can say: its list opens straight away, and it opens beside that when it's found. `wanted`: false once they've opened something else. */
export async function nowAt(url: string, wanted = () => true): Promise<string> {
  const u = new URL(url, location.origin), o = oldPlace('today', u.pathname, u.hash, u.search); if (!o) return plain(u.pathname) + u.search;
  if ('find' in o && wanted()) void openWhenFound(o.find, o.else); return 'to' in o ? o.to : 'left' in o ? `/stayed/${o.left}` : 'away' in o ? o.away : o.else;
}
let latest = 0;
/** Waits for them to be in, however long that takes, and gives up as soon as they've gone to look at something else, or for something else. */
async function openWhenFound(find: Find, list: string): Promise<void> {
  const from = at.peek(), mine = ++latest, still = () => mine === latest && at.peek().path === list;
  let stop = () => {}; await new Promise<void>((ok) => { stop = effect(() => { const w = at.value; if (w.path === list ? state.value === 'in' : w !== from && !w.bare) ok(); }); }); stop(); if (!still()) return;
  try { const { to } = await call('left.find', { query: find }); if (!still()) return; if (to) go(to); else say('What that link opened isn’t here any more.'); } catch (e) { if (still()) say(failed(e).code === 'offline' ? 'That link can’t be looked up without a connection. Open it again when you’re back.' : failed(e).message); }
}
