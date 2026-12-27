// The numbers sums are done with. Each counts from its day until the next one, so changing one touches what was done between
// the two and nothing before: its load straight away, and its zones from its samples after that.
import { Refused, type AnswerOf, type NumberEntry, type NumberName, type Sum, type Zones } from '@inflite/contract';
import { HR_ZONES, ZONES, bestsOf, criticalPower, ftpSeen, loadOf, numbersOn, wallOf, type Act, type How, type Numbers, type Used } from '@inflite/fit';
import type { Handlers } from '@inflite/server';
import { broke, type Ctx, type Env } from '../env.ts';
import { said } from '../journal.ts';
import { Stale, byOf, commit, dataOf, journalled, settled as checkedRow, type Entry } from '../store.ts';
import { count, dateName } from '../views/say.ts';
import { DAY, addDays, dayAt, zoneOr } from '../views/when.ts';
import { outside, unbinned, unsaid } from './alone.ts';
import { again, numbersSaid, planDue, type Asking } from './form.ts';
import { known, numbersFor, save, settle, steadily, workOut, wroteOf, type Known, type Nums, type Settled } from './work.ts';

const clock = (s: number) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
/** What each is called, what it usually lies between, and what's done again when it changes: which activities (none: no load goes by it), and what to call them. */
export const NUMBERS: Record<NumberName, { name: string; from: number; to: number; say: (v: number) => string; of?: string; what?: string }> = {
  ftp: { name: 'FTP', from: 50, to: 600, say: (v) => `${v}`, of: "a.sport IN ('ride', 'row') AND (a.how = 'power' OR json_extract(a.sums, '$.np') > 0 OR json_extract(a.sums, '$.avgPwr') > 0)", what: 'ride' },
  heart: { name: 'threshold heart rate', from: 80, to: 230, say: String, of: "(a.how = 'heart' OR json_extract(a.sums, '$.avgHr') > 0)", what: 'activity' },
  max: { name: 'highest heart rate', from: 90, to: 240, say: String }, rest: { name: 'resting heart rate', from: 25, to: 120, say: String }, weight: { name: 'weight', from: 25, to: 250, say: String }, height: { name: 'height', from: 100, to: 235, say: String },
  run: { name: 'threshold pace', from: 120, to: 900, say: clock, of: "a.sport = 'run' AND a.metres > 0", what: 'run' }, swim: { name: 'swimming pace', from: 40, to: 300, say: clock, of: "a.sport = 'swim' AND a.metres > 0", what: 'swim' },
};
export const UNIT: Record<NumberName, string> = { ftp: ' W', heart: '', max: '', rest: '', weight: ' kg', height: ' cm', run: ' a km', swim: ' for 100 m' }, many = (n: number, what: string) => count(n, what, what === 'activity' ? 'activities' : undefined);
/** A run's five, as shares of threshold pace: slower than the second is all the first. */
const PACES = [1.4, 1.2, 1.1, 1, .95];
/** Where each zone begins. Nothing for a number they haven't said: a zone nobody can place isn't a guess to show. */
export function zonesOf(on: Numbers): Zones {
  const from = (all: { top: number }[], of: number) => [0, ...all.slice(0, -1).map((z) => Math.round(z.top * of))]; return { power: on.ftp ? from(ZONES, on.ftp.value) : null, heart: on.heart ? from(HR_ZONES, on.heart.value) : null, run: on.run ? PACES.map((p) => Math.round(p * on.run!.value)) : null };
}
/** The best of each of their rides' lengths that say what they can hold, for the engines that ask. */
export async function ridden(c: Asking, from: string, to: string, lengths = [120, 300, 600, 1200]): Promise<Act[]> {
  const { results } = await c.env.DB.prepare(`SELECT b.item, b.at, b.value, b.day FROM fit_bests b WHERE b.account = ?1 AND b.sport = 'ride' AND b.kind = 'power' AND b.at IN (SELECT value FROM json_each(?4)) AND b.day >= ?2 AND b.day < ?3 AND ${unbinned('b.item')}${unsaid(c.actor, 'b.item')} ORDER BY b.at, b.value, b.item`).bind(c.actor.account, from, to, JSON.stringify(lengths)).all<{ item: string; at: number; value: number; day: string }>(), by = new Map<string, Act & { sum: { curve: Record<number, number> } }>();
  for (const r of results) { let a = by.get(r.item); if (!a) by.set(r.item, a = { id: r.item, start: wallOf(r.day), sport: 'ride', sum: { curve: {} } }); a.sum.curve[r.at] = r.value; } return [...by.values()];
}
/** An FTP that their rides say and they haven't: 3% or more from the one that counts today, or any when they've given none. */
export async function suggestOf(c: Asking, entries: NumberEntry[], today: string): Promise<AnswerOf<'fitness.numbers'>['suggest']> {
  const acts = await ridden(c, addDays(today, -84), addDays(today, 1)), wall = wallOf(today), best = bestsOf(acts, wall - 84 * DAY, wall + DAY), guess = (best[1200]?.raw ?? 0) * .95; if (!acts.length) return null; const ftp = numbersOn(entries, today).ftp?.value, seen = ftpSeen(acts, wall, ftp ?? 1, criticalPower(best, ftp ?? guess));
  return seen && seen.ftp >= NUMBERS.ftp.from && seen.ftp <= NUMBERS.ftp.to ? { what: 'ftp', value: seen.ftp, say: `Your last ${seen.from === 'cp' ? 'twelve' : 'six'} weeks say your FTP is about ${seen.ftp} W.` } : null;
}
async function answer(c: Asking): Promise<AnswerOf<'fitness.numbers'>> { const entries = await numbersSaid(c), today = dayAt(zoneOr(c.actor.zone), +c.now); return { entries, zones: zonesOf(numbersOn(entries, today)), suggest: await suggestOf(c, entries, today) }; }

/* ---- done again ---- */
const LOT = 100, SOON = 20, KIND: Partial<Record<How, Sum['kind']>> = { power: 'power', heart: 'hr', pace: 'pace' }, BUSY = () => new Refused('busy', 'Your activities are changing just now. Try again in a moment.', { retry: 5 });
/** The figures of one with other numbers, without its samples. What was found from its samples second by second is scaled, as 1.0 did, and its time in zones that have moved goes until it's opened again. */
async function rescaled(nums: Nums, s: Settled, sampled: boolean): Promise<Settled> {
  const f = s.fit, a = JSON.parse(f.sums) as Sum, wheels = f.sport === 'ride' || f.sport === 'row', was: Used = { ftp: a.ftp ?? a.by?.ftp, heart: a.lthr ?? a.by?.heart }, by = { ...nums.on(f.day) }; if (!by.ftp && f.sport === 'ride' && (a.np || a.avgPwr)) { const ftp = await nums.seen(f.day, a.curve); if (ftp) by.ftp = ftp; }
  const k = a.kind === 'power' && was.ftp && by.ftp ? was.ftp / by.ftp : a.kind === 'hr' && was.heart && by.heart ? was.heart / by.heart : 0, first = loadOf({ secs: a.secs ?? f.seconds, moving: a.moving ?? f.seconds, dist: a.dist, avgPwr: a.avgPwr, np: a.np, avgHr: a.avgHr, hrZones: a.hrZones, ...(k && a.tss ? { kind: a.kind, tss: a.tss * k * k } : {}) }, f.sport, by);
  // (a service that said its own load goes on being believed where there's still nothing better)
  const { load, how } = f.how === 'given' && first.how === 'time' ? { load: f.load, how: f.how } : first, watts = a.np || a.avgPwr, sums: Sum = { ...a, ftp: by.ftp, lthr: by.heart, runPace: by.run, css: by.swim, kind: KIND[how], tss: how === 'time' ? undefined : load, iF: wheels && by.ftp && watts ? Math.round(watts / by.ftp * 1000) / 1000 : undefined, by }; if (was.ftp !== by.ftp) delete sums.zones; if (was.heart !== by.heart) delete sums.hrZones;
  const d = dataOf<'activity'>(s.row), wrote = wroteOf(f), theirs = JSON.stringify(d.load) !== JSON.stringify(wrote.load);
  // (the first generation's figures are put back whenever one of its is worked out again, so they change too, and what it first said is kept beside them)
  const old = f.was && !sampled ? JSON.parse(f.was) as Record<string, unknown> | null : null, had = old && ((old.sum && typeof old.sum === 'object' ? old.sum : old) as Record<string, unknown>);
  return { ...s, bests: null, row: theirs || d.load === load ? s.row : checkedRow({ ...s.row, data: JSON.stringify({ ...d, load }) }), fit: { ...f, ...(theirs ? {} : { load, how, wrote: JSON.stringify({ ...wrote, load }) }), sums: JSON.stringify(sums), ...(!old || had?.tss === undefined ? {} : { was: JSON.stringify({ ...(had === old ? {} : old), sum: { ...had, kind: sums.kind, tss: load, iF: sums.iF, ftp: sums.ftp ?? had.ftp, lthr: sums.lthr ?? had.lthr, zones: null, hrZones: null }, first: old.first ?? had }) }), ...(sampled ? { worked: 0 } : {}), updated: Math.max(s.fit.updated, (s.before?.updated ?? 0) + 1) } };
}
/** These, with the numbers as they are now (and if one's changed again meanwhile, as they are then), a hundred at a time. One with a recording is opened for its zones after this, by `workOut`. */
async function redo(c: Ctx, me: string, items: string[]): Promise<void> {
  const nums = await numbersFor(c, me);
  for (let i = 0; i < items.length; i += LOT) await steadily(async () => {
    const steps: Settled[] = []; for (const k of (await known(c.env.DB, items.slice(i, i + LOT))).values()) if (k.fit && k.row.deleted === null) steps.push(await one(c, me, nums, k as Known & { fit: object }));
    await save(c, me, { nums, steps });
  }, BUSY);
}
async function one(c: Ctx, me: string, nums: Nums, { row, fit, sources }: Known): Promise<Settled> {
  const sampled = !!fit!.streams, as: Settled = sampled ? { was: row, row, before: fit, fit: { ...fit!, updated: Math.max(+c.now, fit!.updated + 1) }, bests: null, sources } : await settle(c, me, nums, { id: row.id, was: row, fit, sources }); return sampled || as.fit.was ? rescaled(nums, as, sampled) : as;
}

/** What a line of the history keeps so that a number can be put back: which, and what it was. */
interface Moved { what: NumberName; day: string; was: Pick<NumberEntry, 'value' | 'how'> | null; now: number | null }
/** A line that says a number changed. For journal.ts, which puts one back with `numberBack`. */
export const movedIn = (e: Pick<Entry, 'did' | 'before'>): Moved | null => e.did === 'said' && e.before ? (JSON.parse(e.before) as { number?: Moved }).number ?? null : null;
const SINCE = 'It’s been changed since.';
/** One number on one day, and all that goes with it: what was done since worked out again, the plan told, and a line in the history. Answers how many were done again. `was`: what it has to be now for `undoes` to be undone. */
async function setTo(c: Ctx, { what, day, was, now: to }: { what: NumberName; day: string; was?: number | null; now: number | null }, how: NumberEntry['how'], undoes: string | null = null): Promise<{ redone: number; journal?: string }> {
  const db = c.env.DB, me = c.actor.account, n = NUMBERS[what], today = dayAt(zoneOr(c.actor.zone), +c.now);
  for (let turn = 0; ; turn++) {
    const entries = await numbersSaid(c), had = entries.find((e) => e.what === what && e.day === day) ?? null, until = entries.findLast((e) => e.what === what && e.day > day)?.day ?? null, same = (had?.value ?? null) === to; if (undoes && (had?.value ?? null) !== was) throw new Refused('cannot', SINCE);
    // (one in the Bin is done again if it's put back)
    const { results: all } = n.of ? await db.prepare(`SELECT a.item, a.streams IS NOT NULL AS sampled, i.deleted IS NOT NULL AS binned, a.worked FROM fit_activities a JOIN items i ON i.id = a.item WHERE a.account = ?1 AND a.day >= ?2 AND (?3 IS NULL OR a.day < ?3) AND ${n.of} ORDER BY a.start DESC`).bind(me, day, until).all<{ item: string; sampled: number; binned: number; worked: number }>() : { results: [] }, results = all.filter((r) => !r.binned), items = results.map((r) => r.item);
    // (the same number, sent again or now said by themselves: nothing's any different, but for what was left if it stopped half way)
    if (same && (to === null || had!.how === how)) { const left = results.filter((r) => !r.worked && !r.sampled).map((r) => r.item); if (left.length) await redo(c, me, left); return { redone: left.length }; }
    const say = `${undoes ? `Put your ${n.name} back` : to === null ? `Took out your ${n.name}` : `${had || entries.some((e) => e.what === what) ? 'Changed' : 'Set'} your ${n.name}`} from ${day === today ? 'today' : dateName(day, today)}${items.length ? `: ${many(items.length, n.what!)} worked out again` : ''}`, line: Entry = { ...said(c, me, say, byOf(c.actor), c.actor.name), before: JSON.stringify({ type: 'activity', number: { what, day, was: had && { value: had.value, how: had.how }, now: to } }), undoes };
    try {
      await commit(db, [], [
        db.prepare('INSERT INTO guard (ok) SELECT (SELECT value FROM fit_numbers WHERE account = ?1 AND what = ?2 AND day = ?3) IS ?4').bind(me, what, day, had?.value ?? null),
        to === null ? db.prepare('DELETE FROM fit_numbers WHERE account = ?1 AND what = ?2 AND day = ?3').bind(me, what, day) : db.prepare('INSERT INTO fit_numbers (account, what, day, value, how, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (account, what, day) DO UPDATE SET value = excluded.value, how = excluded.how, at = excluded.at').bind(me, what, day, to, how, +c.now),
        // (marked as still to do before any is, so that if this stops part way the tick finishes it. So is one that came in since they were read)
        ...(n.of && !same ? [db.prepare(`UPDATE fit_activities AS a SET worked = 0, updated = updated + 1 WHERE a.account = ?1 AND a.day >= ?2 AND (?3 IS NULL OR a.day < ?3) AND ${n.of}`).bind(me, day, until)] : []),
        planDue(db, me, +c.now), ...(undoes ? [db.prepare('UPDATE journal SET undone = ?2 WHERE id = ?1').bind(undoes, +c.now)] : []), ...journalled(db, same ? [] : [line])]);
    } catch (e) { if (!(e instanceof Stale) || turn > 3) throw e instanceof Stale ? BUSY() : e; continue; }
    c.touch(me, 'fitness'); if (same) return { redone: 0 }; await redo(c, me, items); await again(c, today); const first = results.filter((r) => r.sampled).slice(0, SOON).map((r) => r.item); if (first.length) c.later(workOut(c, first).catch((e) => broke('work out', e))); return { redone: items.length, journal: line.id };
  }
}
/** Puts a number back to what it was before a line of the history, when nobody has changed it since. It marks that line undone and writes its own. */
export async function numberBack(c: Ctx, e: Pick<Entry, 'id' | 'account' | 'did' | 'before'>): Promise<void> {
  const m = movedIn(e); if (!m || e.account !== c.actor.account) throw new Refused('cannot', 'There’s nothing to put back.'); if (outside(c.actor)) throw new Refused('not_allowed', 'That key isn’t allowed to do this.');
  await setTo(c, { what: m.what, day: m.day, was: m.now, now: m.was?.value ?? null }, m.was?.how ?? 'you', e.id);
}

/** One as it's kept, or why it can't be. */
export function checkNumber<V extends number | null>(what: NumberName, v: V, day: string, today: string): V {
  const n = NUMBERS[what], value = v === null ? null : what === 'weight' || what === 'run' ? Math.round(v * 10) / 10 : Math.round(v);
  if (value !== null && (value < n.from || value > n.to)) throw new Refused('bad_request', `${n.name.charAt(0).toUpperCase()}${n.name.slice(1)} is usually between ${n.say(n.from)} and ${n.say(n.to)}${UNIT[what]}.`, { field: 'value' });
  if (day > today) throw new Refused('cannot', 'That day hasn’t come yet. Choose today, or one before it.', { field: 'day' }); return value as V;
}
export const numberViews: Pick<Handlers<'core', Env>, 'fitness.numbers' | 'fitness.number.set'> = {
  async 'fitness.numbers'(c) { return answer(c); },
  async 'fitness.number.set'(c) {
    const { what, day } = c.params, value = checkNumber(what, c.body.value, day, dayAt(zoneOr(c.actor.zone), +c.now));
    const put = await setTo(c, { what, day, now: value }, 'you'); return { ...await answer(c), ...put };
  },
};
