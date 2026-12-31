// What they did over a stretch that's been: the riding and running as it was recorded, added up here, and what was in the diary and with
// whom. "What did I do last month?" is asked of this and nothing else, so that what's told is of those days and no others.
import type { FitBrief } from '@inflite/contract';
import type { Block, Find, MindPicture } from '../../../native/parts-mind.ts';
import { addDays, cap, count, dayShort, daysFrom, distance, height, lengthName, listOf, monthName } from '../../../parts/words.ts';
import { hrefTo } from '../../fitness/done.ts';
import { sportMany, sportName } from '../../fitness/week.ts';
import { fits, flat, momentsOf, type Placed, type Records } from '../records.ts';
import { keywords } from '../read.ts';
import { addMonths, monthEnd } from '../when.ts';
import { called, dated } from './change.ts';
import { clockOf, dayIn, figures, find, oneIn, round2, soon, told, wordIn } from './coach-reads.ts';
import { findOf, lineOf } from './looks-day.ts';
import { askedPast, endsIn, stretchIn, stretchSaid, withoutWhen, type Stretch } from './period.ts';
import type { Args, Ctx, Found, Look } from './types.ts';

const ONLY = ['everything', 'training', 'ride', 'run', 'swim', 'diary'] as const, YEARS = 3 * 366, MOST = 12;
type Sport = FitBrief['sport'];

/* ---- which days ---- */
/** The days it was asked for, or else those that they said themselves. The last month, when nobody has. */
export function daysOf(a: Args, c: Ctx): Stretch | { no: string } {
  const k = clockOf(c), from = wordIn(a, 'when'), to = wordIn(a, 'to'), theirs = askedPast(c.asked, c.before, k), own = from ? stretchIn(from, k, true) : null;
  // (what they said is what's meant: "last month" is read here, and never as a date that the model has worked out for itself)
  if (theirs && (!own || !to)) return theirs; if (own && !to) return own; const x = endsIn(from, to, k, true, dayIn); if (from && !x.from) return theirs ?? { no: `“${called(from)}” isn’t a day or a stretch that can be read: give it as they said it, or as a date` };
  const start = x.from ?? addDays(k.today, -29), end = x.to ?? (from ? start : k.today); if (start > k.today) return { no: 'Those days are still to come. Use read_day for them' }; const last = end < start ? start : end > k.today ? k.today : end; return { from: daysFrom(start, last) > YEARS ? addDays(last, -YEARS) : start, to: last, said: from ? '' : 'the last 30 days' };
}
/** The one just before it, of the same kind: the month before a month. */
export function before(s: Stretch): Stretch { const month = s.from.endsWith('-01') && s.to === monthEnd(s.from), year = s.from.endsWith('-01-01') && s.to.endsWith('-12-31'), long = daysFrom(s.from, s.to) + 1; return month ? { from: addMonths(s.from, -1), to: addDays(s.from, -1), said: 'the month before that' } : year ? { from: addMonths(s.from, -12), to: addDays(s.from, -1), said: 'the year before that' } : { from: addDays(s.from, -long), to: addDays(s.from, -1), said: long === 7 ? 'the week before that' : `the ${long} days before that` }; }

/* ---- what was done ---- */
/** Every one between two days, the newest first. Null when their training isn't here, or can't be read. */
export async function doneIn(c: Ctx, from: string, to: string, sport?: Sport): Promise<FitBrief[] | null> {
  const out: FitBrief[] = []; let cursor: string | undefined; for (let i = 0; i < MOST; i++) { const got = await soon(c.read('fitness.activities', { query: { from, to, limit: 100, ...(sport ? { sport } : {}), ...(cursor ? { cursor } : {}) } })); if (!got) return i ? out : null; out.push(...got.activities.filter((x) => x.day >= from && x.day <= to)); if (!got.next) break; cursor = got.next; } return out;
}
const sum = (all: FitBrief[], f: (x: FitBrief) => number | undefined) => all.reduce((n, x) => n + (f(x) ?? 0), 0);
const many = (n: number, sport: Sport) => `${n} ${(n === 1 ? sportName(sport) : sportMany(sport)).toLowerCase()}`;
/** "12 rides, 410 km, 4,300 m of climbing, 18 h in all" */
const totalOf = (all: FitBrief[], sport: Sport): string => { const far = sum(all, (x) => x.distance), up = sum(all, (x) => x.climb); return [many(all.length, sport), far > 0 && distance(far), up > 0 && `${height(up)} of climbing`, `${lengthName(sum(all, (x) => x.minutes))} in all`].filter(Boolean).join(', '); };
const rideLine = (x: FitBrief, today: string) => `${dated(x.day, today)}: ${called(x.title)}, ${[x.distance && distance(x.distance), lengthName(x.minutes), x.climb && `${height(x.climb)} of climbing`].filter(Boolean).join(', ')}`;
const rideFind = (x: FitBrief, today: string): Find => find(x.id, 'fitness', 'go', x.title, [cap(dayShort(x.day, today)), x.distance && distance(x.distance), lengthName(x.minutes)].filter(Boolean).join(', '), hrefTo(x.id));
/** How long was spent each day, week or month of it, whichever there's room for. */
export function barsOf(all: FitBrief[], s: Stretch, today: string): Extract<MindPicture, { p: 'bars' }> | undefined {
  if (!all.length) return undefined; const long = daysFrom(s.from, s.to) + 1, parts: { from: string; to: string; label?: string }[] = []; if (long < 3) return undefined;
  if (long <= 31) for (let d = s.from; d <= s.to; d = addDays(d, 1)) parts.push({ from: d, to: d }); else if (long <= 190) for (let d = s.from; d <= s.to; d = addDays(d, 7)) parts.push({ from: d, to: addDays(d, 6) }); else for (let d = `${s.from.slice(0, 7)}-01`; d <= s.to; d = addMonths(d, 1)) parts.push({ from: d, to: monthEnd(d), label: monthName(d).slice(0, 1) });
  const each = parts.map((p) => sum(all.filter((x) => x.day >= p.from && x.day <= p.to), (x) => x.minutes)), top = Math.max(1, ...each), at = parts[each.indexOf(top)]!; return { p: 'bars', items: parts.map((p, i) => ({ part: round2(Math.max(.05, each[i]! / top)), ink: each[i] ? 'build' as const : 'rest' as const, ...(p.label ? { label: p.label } : {}) })), says: `${count(all.length, 'session')} over ${stretchSaid(s, today)}. The most was ${long <= 31 ? `on ${dated(at.from, today)}` : long <= 190 ? `in the week from ${dated(at.from, today)}` : `in ${monthName(at.from)}`}, ${lengthName(top)}.` };
}

/* ---- the diary ---- */
interface Once { m: Placed; n: number }
/** Each thing once, with how many times it came round; what was only ever once, or took days, goes before what's always there. */
function folded(all: Placed[]): Once[] {
  const by = new Map<string, Once>(); for (const m of all) { const key = m.item ?? flat(m.title), had = by.get(key) ?? (m.slot === 'timed' ? [...by.values()].find((x) => x.m.slot === 'timed' && flat(x.m.title) === flat(m.title)) : undefined); if (had) had.n++; else by.set(key, { m, n: 1 }); }
  const worth = ({ m, n }: Once) => (m.type === 'trip' ? 4 : 0) + (m.with?.length ? 2 : 0) + (m.slot === 'all-day' ? 1 : 0) + (m.where ? 1 : 0) - (m.slot === 'timed' && n > 2 ? 3 : 0); return [...by.values()].map((x, i) => ({ x, i })).sort((a, b) => worth(b.x) - worth(a.x) || a.i - b.i).map(({ x }) => x);
}
const pastLine = ({ m, n }: Once, k: Ctx['r']['clock']) => n > 1 && m.slot === 'timed' ? `${called(m.title)}, ${count(n, 'time')}, first on ${dated(m.day, k.today)}` : lineOf(m, k);

export const what_they_did: Look = {
  name: 'what_they_did', about: 'What they did over a stretch that’s been: rides and runs added up, the longest, what was in the diary, who they saw. Use it for “what did I do last month?”, “how far did I ride in May?”, “who did I see last week?”.',
  takes: [{ name: 'when', about: 'the stretch as they said it: last month, in November, 2025', is: 'text' }, { name: 'to', about: 'its last day, if they gave two', is: 'text', may: true }, { name: 'only', about: 'left out: everything', is: 'choice', of: ONLY, may: true }, { name: 'about', about: 'only what has this name in it: Ada, yoga', is: 'text', may: true }],
  busy: (a) => { const w = wordIn(a, 'when').toLowerCase().replace(/^in /, '').slice(0, 24); return w && !/^\d{4}-/.test(w) ? `Looking back over ${/^(?:last|this|the|\d)/.test(w) ? w : cap(w)}` : 'Looking back'; },
  async run(a, c) {
    const s = daysOf(a, c), k = clockOf(c), { today } = k; if ('no' in s) return { text: s.no, facts: [s.no] };
    const only = oneIn(a, 'only', ONLY) ?? 'everything', q = keywords(withoutWhen(wordIn(a, 'about'))).join(' '), sport = only === 'ride' || only === 'run' || only === 'swim' ? only : undefined, trains = only !== 'diary', lives = only === 'everything' || only === 'diary', near = daysFrom(s.from, s.to) < 124, prior = before(s), r = c.r as Records;
    const [was, then, days] = await Promise.all([trains ? doneIn(c, s.from, s.to, sport) : null, trains && near && !q && s.to < addDays(today, 1) ? doneIn(c, prior.from, prior.to, sport) : null, lives ? soon(r.days(s.from, s.to)) : null]);
    const span = `${stretchSaid(s, today)}${s.to.slice(0, 4) === today.slice(0, 4) || / \d{4}$/.test(stretchSaid(s, today)) ? '' : ` ${s.to.slice(0, 4)}`}`, name = s.said ? `${cap(s.said)}: ${span}` : cap(span), hit = (t: string) => !q || fits(q, t) > 0;
    const did = (was ?? []).filter((x) => hit(x.title)), all = momentsOf(days ?? []).filter((m) => m.type !== 'message' && m.type !== 'money' && m.type !== 'activity' && (m.past || m.day < today) && (m.slot !== 'to-do') && (!q || !m.sealed && (hit(m.title) || !!m.where && hit(m.where) || !!m.with?.some((p) => hit(p.name))))), ticked = all.filter((m) => m.type === 'task'), booked = folded(all.filter((m) => m.type !== 'task' && !m.sealed));
    const failed = trains && !was ? 'Their training couldn’t be read, so nothing’s said of it.' : lives && !days ? 'Their diary couldn’t be read, so nothing’s said of it.' : null;
    if (!did.length && !booked.length && !ticked.length) return told([`${name}.`, failed ?? `Nothing ${q ? `with “${called(q)}” in it ` : ''}was ${only === 'diary' ? 'in the diary' : trains && !lives ? `recorded` : 'recorded or in the diary'} then. Say that InFlite has nothing for those days, and nothing else.`]);
    const sports = [...new Set(did.map((x) => x.sport))].map((sp) => ({ sp, its: did.filter((x) => x.sport === sp) })).sort((x, y) => y.its.length - x.its.length), top = sports[0], long = did.length > 1 ? [...did].sort((x, y) => (y.distance ?? 0) - (x.distance ?? 0) || y.minutes - x.minutes)[0]! : undefined;
    const met = new Map<string, Set<string>>(); for (const m of all) if (!m.sealed) for (const p of m.with ?? []) met.set(p.name, (met.get(p.name) ?? new Set()).add(m.day)); const seen = [...met].sort((x, y) => y[1].size - x[1].size).slice(0, 8);
    const rides = did.slice(0, 40).map((x) => rideLine(x, today)), diary = booked.slice(0, 40).map((x) => pastLine(x, k)), room = lives && booked.length ? 4 : 8;
    const lines = [`${name}.`, ...sports.map(({ sp, its }) => `${cap(totalOf(its, sp))}.`), then && top && then.length > 0 && `${cap(prior.said)}: ${totalOf(then.filter((x) => x.sport === top.sp), top.sp)}.`, long && `The longest: ${rideLine(long, today)}`, ...did.filter((x) => x.records.length).slice(0, 2).map((x) => `${dated(x.day, today)}, ${called(x.title)}: ${x.records.slice(0, 2).join(', ')}`), seen.length > 0 && `They saw ${listOf(seen.map(([n, d]) => `${called(n)} on ${count(d.size, 'day')}`))}.`, booked.length > 0 && `In the diary: ${count(booked.length, 'thing')}.`, ...diary.slice(0, 8), ticked.length > 0 && `${count(ticked.length, 'to-do')} done: ${ticked.slice(0, 6).map((m) => called(m.title)).join(', ')}.`, ...rides.slice(0, room), failed];
    const finds = [...(long ? [rideFind(long, today)] : did.slice(0, 1).map((x) => rideFind(x, today))), ...booked.slice(0, 3).map(({ m }) => findOf(m, k)), ...did.filter((x) => x !== long).slice(0, 4).map((x) => rideFind(x, today))].filter((x, i, l) => l.findIndex((y) => y.id === x.id) === i).slice(0, 5), picture = barsOf(did, s, today);
    const far = top ? sum(top.its, (x) => x.distance) : 0, up = top ? sum(top.its, (x) => x.climb) : 0, blocks: Block[] = [...(top ? [figures('past-sums', [{ value: String(top.its.length), label: (top.its.length === 1 ? sportName(top.sp) : sportMany(top.sp)).toLowerCase() }, ...(far > 0 ? [{ value: distance(far), label: 'in all' }] : []), ...(up > 0 ? [{ value: height(up), label: 'climbed' }] : []), { value: lengthName(sum(top.its, (x) => x.minutes)), label: 'moving' }])] : []), ...(finds.length ? [{ id: 'past-found', b: 'finds' as const, items: finds }] : [])];
    return told(lines, { finds, blocks, facts: [...rides, ...diary], ...(picture ? { picture } : {}) });
  },
};
