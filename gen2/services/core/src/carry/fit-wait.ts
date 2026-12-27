// Once Fitness is here, what Garmin and Strava go on giving the older one. It only fetches their files: a page of its own reads each
// and keeps it, so for somebody who never opens it again they'd wait there for good. So they're read here, as they are, and their
// nights with them. It's what brings the rides of anybody whose service isn't connected here, or can't be yet.
import { Refused, type Night } from '@inflite/contract';
import { unpack, type Worked } from '@inflite/fit';
import { broke } from '../env.ts';
import { arrive, follow, inAlready } from '../fitness/arrive.ts';
import { LIMITS, inTurn, kindOf, packed, read, shaOf } from '../fitness/bytes.ts';
import { keepNights } from '../fitness/nights.ts';
import { numbersFor } from '../fitness/work.ts';
import { MIN, blank, drop, keep, rawOf, rowsOf, type ActMore } from './fit-rows.ts';
import { inside, late, nameOf, type Go } from './fit-copy.ts';
import { handThere, waitingThere, type Act, type Me, type OldNight, type Waits } from './fit-there.ts';
import type { Carried } from './run.ts';

const DAY = 864e5, /** as many as it names at a time, the oldest first: with that many waiting, a new one isn't named at all */ FULL = 50, /** handed over in one go */ SOME = 8, SPORTS = ['ride', 'run', 'swim', 'walk', 'row', 'strength', 'other'];
const SERVICES = [['garmin', 'g'], ['strava', 's']] as const, num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined, whole = (v: unknown) => num(v) === undefined ? undefined : Math.round(num(v)!);
export type Waiting = Pick<Act, 'id' | 'start' | 'sport' | 'indoor' | 'name' | 'device'> & { waits: 'garmin' | 'strava' };
const named = (me: Me): Waiting[] => SERVICES.flatMap(([by, letter]) => ((me[by] as { waiting?: Waits[] } | null | undefined)?.waiting ?? []).filter((w) => /^\d{1,20}$/.test(w.id)).map((w) => ({ id: `${letter}${w.id}`, start: num(w.start) ?? 0, sport: w.sport && SPORTS.includes(w.sport) ? w.sport : 'other', indoor: !!w.indoor, name: w.name ?? null, device: w.device ?? null, waits: by })));

/** Writes down what's waiting there, to be read as its turn comes. What it has let go of since is let go of here too, unless it had come: it's read there now, and is in its list, or it was one it had already. */
export async function noteWaiting(g: Go, me: Me): Promise<D1PreparedStatement[]> {
  const all = named(me), had = new Map((await rowsOf(g.db, g.me, ['activity', 'waiting'])).map((r) => [r.ref, r])), ids = new Set(all.map((w) => w.id)), full = new Set(SERVICES.filter(([by]) => all.filter((w) => w.waits === by).length >= FULL).map(([, letter]) => letter as string));
  return [...keep(g.db, g.me, all.filter((w) => !had.has(w.id)).map((w) => blank(g.c, 'waiting', w.id, w, { there: w.start, state: 'found', more: JSON.stringify({ src: nameOf(w.id) } satisfies ActMore) }))),
    ...drop(g.db, [...had.values()].filter((r) => r.kind === 'waiting' && r.state !== 'here' && r.state !== 'left' && !ids.has(r.ref) && !full.has(r.ref[0]!)))];
}
/** One of them, taken in as the service's own recording is. */
export async function takeWaiting(g: Go, r: Carried): Promise<Carried> {
  const { c } = g, w = rawOf<Waiting>(r), [source, ref] = nameOf(w.id), more: ActMore = { src: [source, ref] }, here = (id: string, o: Partial<Carried> = {}): Carried => ({ ...r, item: id, state: 'here', error: null, tries: 0, at: g.now, more: JSON.stringify(more), ...o });
  const had = await inAlready(c, source, ref); if (had) return here(had); const bytes = await waitingThere(c, w.waits, ref), size = bytes.length, sha = await shaOf(bytes); if (await shaOf(await waitingThere(c, w.waits, ref)) !== sha) throw new Error('differs');
  // (Garmin's says what sport it was itself, and Strava's was written there from what Strava said)
  const { leg, kind } = await inTurn(() => inside(c, { ...w, type: null, size, sum: null } as Act, bytes), 2 * MIN), sport = (w.sport !== 'other' ? w.sport : leg?.sport ?? 'other') as Worked['sport'], start = w.start || leg?.start; if (!start) throw new Error('nothing says when it was');
  const { came } = await arrive(c, [{ source, ref, recording: { bytes, kind: leg ? 'zip' : kind }, listed: { type: 'activity', ref, title: w.name?.trim() || 'Ride', starts: new Date(start).toISOString(), ...(leg ? { ends: new Date(start + leg.seconds * 1000).toISOString() } : {}), data: { sport, planned: false, done: true, ...(w.indoor ? { indoor: true } : {}) } } as never }], { quiet: true });
  const it = came.find((x) => x.ref === ref) ?? came[0]; if (!it?.id) throw new Error(it?.say ?? 'nothing came of it'); if (it.how === 'removed') return { ...r, item: it.id, state: 'left', error: null, more: JSON.stringify({ ...more, removed: true }) };
  await follow(c, [...new Set(came.flatMap((x) => x.id ?? []))]); return here(it.id, { size, sha });
}

/** What's in a file, each with the bytes it was read from, as the older one's page keeps it. */
async function legs(g: Go, w: Waiting, bytes: Uint8Array): Promise<{ w: Worked; bytes: Uint8Array; kind: NonNullable<Act['type']> }[]> {
  const nums = await numbersFor(g.c, g.me), out: { w: Worked; bytes: Uint8Array; kind: NonNullable<Act['type']> }[] = []; for await (const f of unpack(bytes, { ...LIMITS, name: '' })) { if ('why' in f) continue; const kind = kindOf(f.bytes), own = f.bytes.slice(); if (!kind || kind === 'streams') continue; for (const x of await read(g.c, nums, { bytes: f.bytes, name: f.name }, kind, w.sport === 'other' ? null : w.sport as Worked['sport'])) out.push({ w: x, bytes: own, kind }); } return out;
}
/** With as many waiting as it will name, the next ones aren't said at all. So the first of them that are here already are put in its own list, just as its page does with each, which is all that stops one waiting without it being lost there. True: there's room again, and more may be named. */
export async function makeRoom(g: Go, me: Me): Promise<boolean> {
  const all = named(me); let done = 0; for (const [by] of SERVICES) {
    const mine = all.filter((w) => w.waits === by); if (mine.length < FULL) continue; const here = new Set((await rowsOf(g.db, g.me, ['waiting'], "AND state IN ('here', 'left') AND ref IN (SELECT value FROM json_each(?3))", JSON.stringify(mine.map((w) => w.id)))).map((r) => r.ref));
    for (const w of mine.filter((x) => here.has(x.id)).slice(0, SOME)) {
      if (late(g)) return true; try {
        const bytes = await waitingThere(g.c, by, w.id.slice(1)), of = await inTurn(() => legs(g, w, bytes), 2 * MIN); if (!of.length) continue;
        for (const [i, x] of of.entries()) await handThere(g.c, { id: `${w.id}${i ? `-${i + 1}` : ''}`, start: x.w.start, sport: x.w.sport, indoor: w.indoor || x.w.indoor, name: of.length === 1 && w.name || x.w.name || 'Ride', device: w.device ?? x.w.device, file: `${w.id}.${x.kind}`, type: x.kind, sum: { secs: x.w.seconds, ...x.w.sums, tss: x.w.load } }, await packed(x.bytes)); done++;
      } catch (e) { if (e instanceof Refused && ['source_down', 'source_signed_out', 'slow_down'].includes(e.code)) throw e; broke('carry.fitness.room', e); }
    }
  }
  return done > 0;
}
/** The nights its Garmin and its Apple Health have given it, the last fortnight of them: a watch may be late. */
export async function nightsSince(g: Go, me: Me): Promise<void> {
  const from = new Date(g.now - 15 * DAY).toISOString().slice(0, 10), as = (source: string, n: OldNight): Night => JSON.parse(JSON.stringify({ day: n.day, source, hrv: num(n.hrv), low: num(n.hrv_lo), high: num(n.hrv_hi), rest: whole(n.rhr), minutes: num(n.sleep) === undefined ? undefined : Math.round(n.sleep! / 60), score: whole(n.score) })) as Night;
  for (const [source, all] of [['garmin', me.garmin?.well], ['apple-health', me.health?.well]] as const) { const some = (all ?? []).filter((n) => /^\d{4}-\d\d-\d\d$/.test(n.day) && n.day >= from).map((n) => as(source, n)); if (some.length) await keepNights(g.c, source, some); }
}
