// Fitness: every activity with its recording, the numbers, nights and settings, and the plan. A planned route comes with it
// (route.ts), and outings still to come (outings.ts). Until the switch nothing of it is shown.
//
// How it goes: read all of it (fit-there.ts), copy it (fit-copy.ts), read the rest (fit-rest.ts), count both sides, see what they
// come to (fit-beside.ts), and stop.
// Then, when asked, the switch (fit-switch.ts), a look there each hour (fit-late.ts), and the way back (fit-back.ts).
// Each call goes as far as it can in some twenty seconds, and starts from what's written down (fit-rows.ts), never from memory.
import { Refused, type AnswerOf } from '@inflite/contract';
import { fitnessHome } from '../fitness/home.ts';
import { count, listOf } from '../views/say.ts';
import { zoneOr } from '../views/when.ts';
import { goBack } from './fit-back.ts';
import { formSaid, weekSaid } from './fit-beside.ts';
import { DIFFERS, GONE, copies, doAgain, look, lookAgain, reviewsAgain, sides, thrownAway, uncopy, type Go, type Sides } from './fit-copy.ts';
import { lookLate } from './fit-late.ts';
import { made, readRest, restOf, staying, type Made, type Rest } from './fit-rest.ts';
import { AREA, HOUR, MIN, crossing, freed, held, mark, type Counted, type Crossing, type Kept } from './fit-rows.ts';
import { chosenHere, ready, switchOver } from './fit-switch.ts';
import type { C } from './fit-there.ts';
import type { Mover } from './run.ts';

type Answer = AnswerOf<'carry.run'>;
const SOON = 1, NAMED = 5;
const NAMES = { activities: 'Activities', files: 'Files', plan: 'Plan and numbers', route: 'Planned route', outings: 'Outings' } as const;
const partsOf = (x: Crossing | null): Counted['parts'] => (x?.counted ? JSON.parse(x.counted) as Counted : null)?.parts ?? [{ id: 'activities', name: NAMES.activities, there: 0, here: 0 }, { id: 'files', name: NAMES.files, there: 0, here: 0 }];
const several = (names: string[]) => names.length > NAMED ? `${listOf([...names.slice(0, NAMED - 1), `${names.length - NAMED + 1} more`])}` : listOf(names);

/** Both sides beside each other, written down with the crossing. */
async function counted(g: Go, s: Sides, r: Rest, m: Made): Promise<Counted> {
  const routes = r.route.filter((x) => x.state !== 'left'), there = { parts: [
    { id: 'activities', name: NAMES.activities, there: s.activities[0], here: s.activities[1] }, { id: 'files', name: NAMES.files, there: s.files[0], here: s.files[1] }, { id: 'plan', name: NAMES.plan, there: m.there, here: m.here },
    ...routes.length ? [{ id: 'route', name: NAMES.route, there: 1, here: routes.some((x) => x.state === 'stuck') ? 0 : 1 }] : [], ...r.outings.length ? [{ id: 'outings', name: NAMES.outings, there: r.outings.length, here: r.outings.filter((x) => x.state !== 'stuck').length }] : [],
  ], by: s.by, bytes: s.bytes, at: g.now } satisfies Counted; g.x.counted = JSON.stringify(there); await mark(g.db, g.me, { counted: g.x.counted, kept: g.kept }).run(); return there;
}
/** Names for a few of them, as they'd know them: "Ditchling loop". */
async function called(g: Go, refs: string[]): Promise<string> { const { results } = await g.db.prepare(`SELECT coalesce(nullif(json_extract(raw, '$.name'), ''), ref) AS name FROM carried WHERE account = ?1 AND area = '${AREA}' AND kind = 'activity' AND ref IN (SELECT value FROM json_each(?2)) ORDER BY there DESC`).bind(g.me, JSON.stringify(refs)).all<{ name: string }>(); return several(results.map((r) => r.name.slice(0, 40))); }
const goneSaid = async (g: Go, refs: string[]) => `${count(refs.length, 'activity isn’t', 'activities aren’t')} in the older InFlite’s list any more: ${await called(g, refs)}`;
/** What isn't there on the other side, or isn't the same, or stays: a sentence each. `differs`: those of them that they should see before it's used here. (Not what's no different for them: files that can't be read there either, figures that stay as they were, what they took out themselves, and what was never going to come) */
async function leftOf(g: Go, s: Sides, r: Rest, m: Made): Promise<{ left: string[]; differs: string[] }> {
  const all: [string, boolean][] = [], say = (x: string) => { all.push([x.slice(0, 300), true]); }, stays = (x: string) => { all.push([x.slice(0, 300), false]); };
  const of = (error: string) => s.stuck.filter((x) => x.error === error), gone = of(GONE), differ = of(DIFFERS).length, other = s.stuck.filter((x) => x.error !== GONE && x.error !== DIFFERS); if (gone.length) say(`${await goneSaid(g, gone.map((x) => x.name))}.`);
  if (differ) say(`${count(differ, 'file')} came across differently each time.`); if (other.length) say(`${count(other.length, 'activity', 'activities')} couldn’t be brought: ${await called(g, other.map((x) => x.name))}.`);
  for (const x of r.route) if (x.state === 'stuck' && x.error) say(x.error);
  if (s.unread.length) stays(`${count(s.unread.length, 'file')} couldn’t be read in the older InFlite either. ${s.unread.length === 1 ? 'Its figures' : 'Their figures'} came across.`);
  if (s.off.length) stays(`${count(s.off.length, 'activity', 'activities')} come out a little differently when they’re worked out again: ${await called(g, s.off)}. The older InFlite’s figures are the ones shown.`);
  for (const x of [...await formSaid(g), ...await weekSaid(g, r, m)]) say(x);
  if (s.removed) stays(`${s.removed} you removed here ${s.removed === 1 ? 'stays' : 'stay'} removed.`); if (s.left) stays(`${count(s.left, 'activity', 'activities')} stayed behind in the older InFlite.`);
  for (const x of r.outings) if (x.error) say(x.error); for (const x of m.lost) say(x); for (const x of staying(r)) stays(x);
  return { left: all.map(([x]) => x), differs: all.flatMap(([x, yes]) => yes ? [x] : []) };
}
const answer = (state: Answer['state'], parts: Counted['parts'], o: { stuck?: number; left?: string[]; differs?: string[]; next: number | null; account?: Answer['account'] }): Answer => ({ state, parts, stuck: o.stuck ?? 0, left: o.left ?? [], ...(state === 'checked' ? { differs: o.differs ?? [] } : {}), next: o.next, ...(o.account ? { account: o.account } : {}) });

/** Reads, copies and counts, as far as there's time for. */
async function copy(g: Go, without: boolean): Promise<{ answer: Answer; ready: boolean; s?: Sides; r?: Rest; m?: Made }> {
  const { db, me, kept } = g, going = async (next: number, left: string[] = []) => { const n = await db.prepare(`SELECT count(*) AS there, coalesce(sum(state IN ('copied', 'here')), 0) AS here FROM carried WHERE account = ?1 AND area = '${AREA}' AND kind = 'activity' AND state <> 'left'`).bind(me).first<{ there: number; here: number }>(), parts = [{ id: 'activities', name: NAMES.activities, ...n! }, { id: 'files', name: NAMES.files, ...n! }]; if (g.x.state !== 'copying') await mark(db, me, { state: 'copying', kept }).run(); return { answer: answer('copying', parts, { left, next }), ready: false }; };
  if (without) await db.prepare(`UPDATE carried SET state = 'left' WHERE account = ?1 AND area = '${AREA}' AND state = 'stuck'`).bind(me).run();
  // (one that couldn't come is tried once more each time this is asked again, an hour or more later)
  await db.prepare(`UPDATE carried SET state = 'found', at = ?2 WHERE account = ?1 AND area = '${AREA}' AND kind = 'activity' AND state = 'stuck' AND at <= ?3`).bind(me, g.now, g.now - HOUR).run();
  if (!await look(g)) return going(SOON); if (await copies(g)) return going(SOON);
  // (at least once more before it's counted, however little there was to copy: it may have taken an hour)
  const { me: they, wait: until, asks, missing, unread } = await lookAgain(g); if (unread) { const soon = g.now - (kept.whole ?? 0) >= HOUR; Object.assign(kept, { page: undefined, whole: g.now }); await mark(db, me, { kept }).run(); return going(soon ? SOON : 10 * MIN / 1000); }
  if (without && asks.length) await uncopy(g, asks); await thrownAway(g, true); await readRest(g, they); if (await copies(g)) return going(SOON); await reviewsAgain(g);
  const wait = await db.prepare(`SELECT min(at) AS at FROM carried WHERE account = ?1 AND area = '${AREA}' AND kind = 'activity' AND state = 'found'`).bind(me).first<number>('at'); if (wait) return going(Math.max(SOON, Math.ceil((wait - g.now) / 1000)));
  if (until) return going(Math.max(SOON, Math.ceil((until - g.now) / 1000)), [`${await goneSaid(g, missing.map((x) => x.ref))}. It’s asked again in an hour, to be sure.`]);
  const s = await sides(g), r = await restOf(g); if (s.wrong.length) { await doAgain(g, s.wrong); return going(60); }
  const m = await made(r, { id: g.c.actor.gen1!.id, zone: g.zone, now: g.now, first: await firstDay(g), ...await chosenHere(g) }), n = await counted(g, s, r, m), stuck = s.stuck.length + r.route.filter((x) => x.state === 'stuck').length; await mark(db, me, { state: 'checked', error: null, tries: 0, looked: g.now }).run();
  return { answer: answer('checked', n.parts, { stuck, ...await leftOf(g, s, r, m), next: 3600, ...(m.units ? { account: { units: m.units } } : {}) }), ready: !stuck, s, r, m };
}
export const firstDay = (g: Pick<Go, 'db' | 'me'>) => g.db.prepare(`SELECT min(a.day) AS day FROM carried k JOIN fit_activities a ON a.item = k.item WHERE k.account = ?1 AND k.area = '${AREA}' AND k.kind = 'activity'`).bind(g.me).first<string>('day');

export const fitness: Mover = async (c: C) => {
  const db = c.env.DB, me = c.actor.account, now = +c.now, { to, without, agreed } = c.body, older = c.actor.gen1; let x = await crossing(db, me);
  // (Fitness began here, with nothing there: signed in to an older one since, what's in it can come, and until then there's nothing to go back to)
  const none = x?.state === 'on' && !(JSON.parse(x.kept) as Partial<Kept>).id; if (none && to === 'back') throw new Refused('cannot', 'Your Fitness began here, so there’s nothing in the older InFlite to go back to.');
  if (to === 'back') { if (!x || x.state === 'back') return answer('back', partsOf(x), { next: null }); if (!older && x.state === 'on') throw new Refused('source_signed_out'); }
  else {
    if (!older) throw new Refused('source_signed_out');
    // (starting again after going back, what was copied and hasn't changed needn't come a second time: the rows of it are still here)
    if (!x || x.state === 'back' || none) { const began = await fitnessHome(db, me) === 'here'; await db.prepare(`INSERT INTO crossings (account, area, state, kept, started) VALUES (?1, '${AREA}', 'copying', ?2, ?3) ON CONFLICT (account, area) DO UPDATE SET state = 'copying', counted = NULL, kept = json_patch(excluded.kept, json_object('busy', json_extract(crossings.kept, '$.busy'))), error = NULL, tries = 0, started = excluded.started, looked = 0, switched = NULL WHERE crossings.state = 'back' OR json_extract(crossings.kept, '$.id') IS NULL`).bind(me, JSON.stringify({ id: older.id, ...(began ? { began } : {}) } satisfies Partial<Kept>), now).run(); x = await crossing(db, me);
      // (what stayed behind the last time may come this time)
      await db.prepare(`UPDATE carried SET state = CASE kind WHEN 'activity' THEN 'found' ELSE 'copied' END, tries = 0, at = ?2 WHERE account = ?1 AND area = '${AREA}' AND kind IN ('activity', 'route') AND state IN ('left', 'stuck') AND error IS NOT NULL AND json_extract(more, '$.removed') IS NULL`).bind(me, now).run(); }
  }
  // (another of these is at it, and may be counting again: what was checked before isn't known to be so still)
  const lock = await held(db, me); if (!lock) return answer(x!.state === 'checked' ? 'copying' : x!.state, partsOf(x), { next: 30 });
  try {
    x = (await crossing(db, me))!; const kept = JSON.parse(x.kept) as Kept, g: Go = { c, db, me, x, kept, now, zone: zoneOr(c.actor.zone), began: Date.now() };
    // (they've another account there now than the one this was begun with: nothing of one may land in the other)
    if (older && kept.id !== older.id && x.state !== 'back') { if (x.state === 'on') throw new Refused('cannot', 'Your training came from another account in the older InFlite. Sign in to that one to go on.'); await goBack(g); return answer('copying', partsOf(null), { next: SOON }); }
    if (to === 'back') return await goBack(g);
    // (stopped part of the way back, and now wanted here after all: it goes back first, and begins again from there)
    if (x.state === 'on') { if (!kept.step) return await lookLate(g); await goBack(g); return answer('copying', partsOf(null), { next: SOON }); }
    // (their connections are stopped only when it's asked to switch, so that's when a switch that had begun goes on)
    if (kept.step) return to === 'copy' ? answer('checked', partsOf(x), { next: SOON }) : await switchOver(g);
    const done = await copy(g, without); if (to === 'copy' || !done.ready) return done.answer;
    // (they said yes before anybody had looked, and there's something to see. Counted just now, so nothing can come between this and the switch)
    if (agreed && (done.answer.differs?.length || done.answer.parts.some((p) => p.there !== p.here))) return done.answer;
    const say = await ready(g); if (say) { await mark(db, me, { error: say }).run(); return { ...done.answer, left: [say, ...done.answer.left], next: MIN / 1000 }; }
    return await switchOver(g);
  } catch (e) { if (e instanceof Refused) await mark(db, me, { error: e.message.slice(0, 300) }).run().catch(() => {}); throw e; } finally { await freed(db, me, lock).catch(() => {}); }
};
