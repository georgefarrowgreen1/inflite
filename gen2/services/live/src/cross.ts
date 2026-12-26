// Day, once someone's mailbox has moved here or gone back: what the first generation's Mail found there is given by ours
// from now on, or the other way about, and nothing they've added to it is lost. Every step may be done twice, so a try
// that stopped anywhere is simply begun again.
import { TryLater, type Actor, type BodyOf, type CrossJob, type Touched } from '@inflite/contract';
import { apply } from './apply.ts';
import { dayThere } from './clock.ts';
import { quietOlder, wakeOlder } from './hush.ts';
import { tellAll } from './tell.ts';
import { actorOf, asking, broke, inside, type Deps, type Env } from './types.ts';

const OLD = 'gen1-day', LOT = 2000, hush = { quietOlder, wakeOlder };
/** They've pressed the other button since this was asked for, or this one again: that one's own request does the rest. */
class Overtaken extends Error { now: 'on' | 'back'; constructor(now: 'on' | 'back') { super('overtaken'); this.now = now; } }
/** The whole of it. Throws to be tried again. `last`: it won't be, by itself. `how`: what makes the older Mail quiet, for a test to stand in for. */
export async function cross(env: Env, d: Deps, j: CrossJob, last: boolean, how: typeof hush = hush): Promise<void> {
  const actor = await actorOf(env, j.account, 'connector'); if (!actor) return;
  try { await follows(env, d, j, actor, last, how); } catch (e) { if (!(e instanceof Overtaken)) throw e; }
}
type Part = BodyOf<'mail.crossed'> extends infer B ? B extends unknown ? Omit<B, 'way' | 'at'> : never : never;
async function follows(env: Env, d: Deps, j: CrossJob, actor: Actor, last: boolean, how: typeof hush): Promise<void> {
  const on = j.way === 'on', day = dayThere(actor.zone, Date.parse(j.at)), turn = (way: CrossJob['way']) => (way === 'on' ? how.quietOlder : how.wakeOlder)(env, d, actor, 'mail');
  // (mail says each time whether it's still so, and does nothing if it isn't. It's asked again just before anything's changed elsewhere, as one step can be a while after the last)
  const crossed = async (body: Part) => { const r = (await asking(env.MAIL!, actor, 'mail.crossed', { body: { ...body, way: j.way, at: j.at } as BodyOf<'mail.crossed'> })).body; if (r.over) throw new Overtaken(r.over); return r; }, still = () => crossed({ part: 'still' });
  // (which of the two tells them. It's first, so that nothing's told twice for long, but never holds up the rest: it's tried again with it)
  await still(); let told = false; try { told = await turn(j.way); if (told) await crossed({ part: 'quiet' }); } catch (e) {
    // (they pressed it in that very moment: it's as the other way has it)
    if (e instanceof Overtaken) { if (e.now !== j.way) await turn(e.now); throw e; } told = false; broke('cross:quiet', e);
  }
  if (on) { await still(); await inside(env, j.account, 'quiet', OLD); }
  // (everything the two would call by the same name, handed over as it is: ids, notes, links, and what they'd removed)
  const refs = new Set<string>(); for (let after: string | undefined;;) { const r = await crossed({ part: 'refs', ...after ? { after } : {} }); for (const x of r.refs ?? []) refs.add(x); if (!r.next || r.next === after) break; after = r.next; }
  const all = [...refs], moved: string[] = [], touched: Touched[] = []; let ahead: string[] = [];
  for (let i = 0; i < all.length || !i; i += LOT) { await still(); const r = await asking(env.CORE, actor, 'source.hand', { body: { from: on ? OLD : 'mail', to: on ? 'mail' : OLD, refs: all.slice(i, i + LOT), at: j.at, day } }); moved.push(...r.body.moved); ahead = r.body.ahead; touched.push(...r.touched); }
  // (what mail says of what it's been handed, and what it calls something else; or, going back, what the older one never had)
  for (let i = 0; i < moved.length || !i; i += LOT) { const { items = [], gone = [] } = await crossed({ part: 'items', refs: moved.slice(i, i + LOT) }); touched.push(...(await apply(env, { connector: 'mail', actor, items, gone })).touched); }
  if (on) {
    // What it had found once, and neither gives now. If it's still to come it goes as anything a source lets go of does,
    // with Undo. All the rest becomes theirs, with its words, its notes and its links: it's only ever kept.
    await still(); touched.push(...(await apply(env, { connector: OLD, actor, items: [], gone: ahead })).touched);
    await still(); touched.push(...(await asking(env.CORE, actor, 'source.end', { body: { connector: OLD, keep: true } })).touched);
  } else { await still(); await inside(env, j.account, 'wake', OLD); }
  await crossed({ part: 'done' });
  await tellAll(env, [...touched, { space: j.account, kind: 'items' }, { space: j.account, kind: 'mail' }], [], { now: d.now() });
  if (told) return; if (last) broke('cross:quiet', { name: 'given up' }); else throw new TryLater(300, 'the older one hasn’t been made quiet yet');
}
