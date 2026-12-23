// Day, once someone's mailbox has moved here or gone back: what the first generation's Mail found there is given by ours
// from now on, or the other way about, and nothing they've added to it is lost. Every step may be done twice, so a try
// that stopped anywhere is simply begun again.
import { TryLater, type BodyOf, type CrossJob, type Touched } from '@inflite/contract';
import { apply } from './apply.ts';
import { dayThere } from './clock.ts';
import { quietOlder, wakeOlder } from './hush.ts';
import { tellAll } from './tell.ts';
import { actorOf, asking, broke, inside, type Deps, type Env } from './types.ts';

const OLD = 'gen1-day', LOT = 2000, hush = { quietOlder, wakeOlder };
/** The whole of it. Throws to be tried again. `last`: it won't be, by itself. `how`: what makes the older Mail quiet, for a test to stand in for. */
export async function cross(env: Env, d: Deps, j: CrossJob, last: boolean, how: typeof hush = hush): Promise<void> {
  const actor = await actorOf(env, j.account, 'connector'); if (!actor) return;
  const on = j.way === 'on', day = dayThere(actor.zone, Date.parse(j.at)), crossed = async (body: BodyOf<'mail.crossed'>) => (await asking(env.MAIL!, actor, 'mail.crossed', { body })).body;
  // (which of the two tells them. It's first, so that nothing's told twice for long, but never holds up the rest: it's tried again with it)
  let told = false; try { told = await (on ? how.quietOlder : how.wakeOlder)(env, d, actor, 'mail'); if (told) await crossed({ part: 'quiet', on }); } catch (e) { told = false; broke('cross:quiet', e); }
  if (on) await inside(env, j.account, 'quiet', OLD);
  // (everything the two would call by the same name, handed over as it is: ids, notes, links, and what they'd removed)
  const refs = new Set<string>(); for (let after: string | undefined;;) { const r = await crossed({ part: 'refs', ...after ? { after } : {} }); for (const x of r.refs ?? []) refs.add(x); if (!r.next || r.next === after) break; after = r.next; }
  const all = [...refs], moved: string[] = [], touched: Touched[] = []; let ahead: string[] = [];
  for (let i = 0; i < all.length || !i; i += LOT) { const r = await asking(env.CORE, actor, 'source.hand', { body: { from: on ? OLD : 'mail', to: on ? 'mail' : OLD, refs: all.slice(i, i + LOT), at: j.at, day } }); moved.push(...r.body.moved); ahead = r.body.ahead; touched.push(...r.touched); }
  // (what mail says of what it's been handed, and what it calls something else; or, going back, what the older one never had)
  for (let i = 0; i < moved.length || !i; i += LOT) { const { items = [], gone = [] } = await crossed({ part: 'items', refs: moved.slice(i, i + LOT) }); touched.push(...(await apply(env, { connector: 'mail', actor, items, gone })).touched); }
  if (on) {
    // What it had found once, and neither gives now. If it's still to come it goes as anything a source lets go of does,
    // with Undo. All the rest becomes theirs, with its words, its notes and its links: it's only ever kept.
    touched.push(...(await apply(env, { connector: OLD, actor, items: [], gone: ahead })).touched);
    touched.push(...(await asking(env.CORE, actor, 'source.end', { body: { connector: OLD, keep: true } })).touched);
  } else await inside(env, j.account, 'wake', OLD);
  await crossed({ part: 'done', way: j.way });
  await tellAll(env, [...touched, { space: j.account, kind: 'items' }, { space: j.account, kind: 'mail' }], [], { now: d.now() });
  if (told) return; if (last) broke('cross:quiet', { name: 'given up' }); else throw new TryLater(300, 'the older one hasn’t been made quiet yet');
}
