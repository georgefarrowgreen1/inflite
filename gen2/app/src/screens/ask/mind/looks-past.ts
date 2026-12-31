// What they did over a stretch that's been: the riding and running as it was recorded, added up here, and what was in the diary and with
// whom. "What did I do last month?" is asked of this and nothing else, so that what's told is of those days and no others.
import type { FitBrief } from '@inflite/contract';
import type { Block, Find, MindPicture } from '../../../native/parts-mind.ts';
import { addDays, cap, count, dayAt, dayShort, daysFrom, distance, height, lengthName, listOf, monthName } from '../../../parts/words.ts';
import { hrefTo } from '../../fitness/done.ts';
import { sportMany, sportName } from '../../fitness/week.ts';
import { fits, flat, momentsOf, type Placed, type Records } from '../records.ts';
import { keywords } from '../read.ts';
import { addMonths, monthEnd } from '../when.ts';
import { called, dated } from './change.ts';
import { clockOf, dayIn, figures, find, oneIn, round2, soon, told, wordIn } from './coach-reads.ts';
import { daysPast, findOf, lineOf } from './looks-day.ts';
import { sumAsked } from './totals.ts';
import { askedPast, earlier, endsIn, goesOn, settled, stretchIn, stretchSaid, withoutWhen, type Stretch } from './period.ts';
import type { Args, Ctx, Found, Look } from './types.ts';

const ONLY = ['everything', 'training', 'ride', 'run', 'swim', 'diary'] as const, YEARS = 3 * 366, MOST = 12;
type Sport = FitBrief['sport'];

/* ---- which days ---- */
/** The days it was asked for, or else those that they said themselves. The last month, when nobody has. */
export function daysOf(a: Args, c: Ctx): Stretch | { no: string } {
  const k = clockOf(c), from = wordIn(a, 'when'), to = wordIn(a, 'to'), theirs = askedPast(c.asked, c.before, k), x = settled(from, to, theirs, k, dayIn), LATER = { no: 'Those days are still to come, or go on past today. Use read_day for them' }, on = !!c.before.length && goesOn(c.asked);
  // (nothing of what they asked is about what's been, so "this week" is what's on, and "in January" is the next one)
  if (!theirs && !daysPast(c) && !on) { const said = from || c.asked, coming = stretchIn(said, k), was = stretchIn(said, k, true); if (coming && coming.to > k.today && (coming.from <= k.today && daysFrom(coming.from, coming.to) < 8 && !/\bso far\b|\blast\b|\bpast\b/i.test(said) || !was || coming.from > k.today && was.to < k.today && !/\b(?:last|ago|since|\d{4})\b/i.test(said))) return LATER; }
  if (!x) { const e = endsIn(from, to, k, true, dayIn); if (e.unread) return { no: `“${called(from)}” isn’t a day or a stretch that can be read: give it as they said it, or as a date` }; if (e.from && e.from > k.today) return LATER; if (e.from) return { from: e.from, to: e.to && e.to >= e.from ? e.to : e.from, said: '' }; return { from: addDays(k.today, -29), to: k.today, said: 'the last 30 days' }; }
  if (x.from > k.today) return LATER; return { ...x, to: x.to > k.today ? k.today : x.to };
}

/* ---- what was done ---- */
interface Done { all: FitBrief[]; /** how many there are, when there are more than were read */ of?: number }
/** Every one between two days, the newest first. Null when their training isn't here, or some of it can't be read: a part of it is never told as the whole. */
export async function doneIn(c: Ctx, from: string, to: string, sport?: Sport): Promise<Done | null> {
  // (the last day that's sent is the one after, as it's asked for up to there and not with it)
  const out: FitBrief[] = []; let cursor: string | undefined, count = 0; for (let i = 0; i < MOST; i++) { const got = await soon(c.read('fitness.activities', { query: { from, to: addDays(to, 1), limit: 100, ...(sport ? { sport } : {}), ...(cursor ? { cursor } : {}) } })); if (!got) return null; count = got.count; out.push(...got.activities.filter((x) => x.day >= from && x.day <= to)); if (!got.next) return { all: out }; cursor = got.next; } return { all: out, of: Math.max(count, out.length) };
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
interface Once { m: Placed; n: number; /** the last day of it, when it took several */ to?: string }
/** It's only the rest of something that began on a day before: a night out that ends at one in the morning is once. */
const goesOver = (m: Placed, zone: string) => m.slot === 'all-day' && !!m.at && dayAt(zone, m.at) < m.day;
/** Each thing once, with how many times it came round; what was only ever once, or took days, goes before what's always there. */
function folded(all: Placed[], zone: string): Once[] {
  const by = new Map<string, Once>(), key = (m: Placed) => m.item ?? flat(m.title); for (const m of all) {
    const had = by.get(key(m)) ?? (m.slot === 'timed' ? [...by.values()].find((x) => x.m.slot === 'timed' && flat(x.m.title) === flat(m.title)) : undefined); if (!had) { by.set(key(m), { m, n: 1 }); continue; }
    // (a trip, or a night out, that goes on into the next day is still the one)
    if (goesOver(m, zone) || m.slot === 'all-day' && had.m.slot === 'all-day' && addDays(had.to ?? had.m.day, 1) === m.day) { if (!goesOver(m, zone) || !m.until || Date.parse(m.until) - Date.parse(m.at!) > 16 * 36e5) had.to = m.day; } else had.n++;
  }
  const worth = ({ m, n, to }: Once) => (m.type === 'trip' ? 4 : 0) + (m.with?.length ? 2 : 0) + (m.slot === 'all-day' || to ? 1 : 0) + (m.where ? 1 : 0) - (m.slot === 'timed' && n > 2 ? 3 : 0); return [...by.values()].map((x, i) => ({ x, i })).sort((a, b) => worth(b.x) - worth(a.x) || a.i - b.i).map(({ x }) => x);
}
const pastLine = ({ m, n, to }: Once, k: Ctx['r']['clock']) => { const l = to ? `${dated(m.day, k.today)} to ${dated(to, k.today)}: ${called(m.title)}, ${count(daysFrom(m.day, to) + 1, 'day')}, ${count(daysFrom(m.day, to), 'night')}${m.with?.length ? `, with ${listOf(m.with.map((p) => called(p.name)))}` : ''}` : n > 1 && m.slot === 'timed' ? `${called(m.title)}, ${count(n, 'time')}, first on ${dated(m.day, k.today)}` : lineOf(m, k); return l.length > 130 ? `${l.slice(0, 129).replace(/[\s,]+\S*$/, '')}…` : l; };
/** Who was seen and on how many days, by who they are and not by a name that two of them may have. */
function whoSeen(all: Placed[], zone: string, whole: ReadonlyMap<string, string>): { name: string; n: number }[] {
  const met = new Map<string, { name: string; days: Set<string> }>(); for (const m of all) if (!m.sealed && !goesOver(m, zone)) for (const p of m.with ?? []) { const x = met.get(p.id) ?? { name: p.name, days: new Set<string>() }; x.days.add(m.day); met.set(p.id, x); }
  const names = [...met.values()].map((x) => x.name); return [...met].map(([id, x]) => ({ name: names.filter((n) => n === x.name).length > 1 ? whole.get(id) ?? x.name : x.name, n: x.days.size })).sort((a, b) => b.n - a.n).slice(0, 8);
}

/* ---- what they want of it ---- */
const SPORT: [RegExp, Sport][] = [[/^(?:rides?|riding|rode|cycl\w*|bik(?:e|es|ed|ing)|spins?)$/, 'ride'], [/^(?:runs?|running|ran|jog\w*)$/, 'run'], [/^(?:swims?|swimming|swam)$/, 'swim'], [/^(?:walks?|walking|walked|hik\w*)$/, 'walk'], [/^(?:row|rows|rowing|rowed)$/, 'row'], [/^(?:strength|weights?|gym)$/, 'strength']];
/** Words that only say what sort of thing they're after, and aren't the name of any of it. */
const LOOSE = /^(?:did|done|doing|do|happen\w*|went|go|gone|been|see|saw|seen|met|meet|people|person|anyone|who|friends?|activit\w+|things?|stuff|everything|anything|all|train\w*|exercise\w*|workouts?|sessions?|longest|biggest|hardest|furthest|fastest|shortest|far|total|totals|distance|km|miles?|climb\w*|hours?|time|times|many|much|most|often|diary|calendar|events?|busy|plans?|summary|recap|how|what|when|where)$/;
/** Whether something has any of the names or words in it. */
const anyOf = (q: string[], t: string) => !q.length || q.some((w) => fits(w, t) > 0);

export const what_they_did: Look = {
  name: 'what_they_did', about: 'What they did over a stretch that’s been: rides and runs added up, the longest, what was in the diary, who they saw. Use it for “what did I do last month?”, “how far did I ride in May?”, “who did I see last week?”.',
  takes: [{ name: 'when', about: 'the stretch as they said it: last month, in November, 2025', is: 'text' }, { name: 'to', about: 'its last day, if they gave two', is: 'text', may: true }, { name: 'only', about: 'left out: everything', is: 'choice', of: ONLY, may: true }, { name: 'about', about: 'only what has this name in it: Ada, yoga', is: 'text', may: true }],
  busy: (a) => { const w = wordIn(a, 'when').toLowerCase().replace(/^in /, '').slice(0, 24); return w && !/^\d{4}-/.test(w) ? `Looking back over ${/^(?:last|this|the|\d)/.test(w) ? w : cap(w)}` : 'Looking back'; },
  async run(a, c) {
    const s = daysOf(a, c), k = clockOf(c), { today } = k; if ('no' in s) return { text: s.no, facts: [s.no] };
    const about = flat(withoutWhen(wordIn(a, 'about'))).split(' ').filter(Boolean), kind = about.map((w) => SPORT.find(([r]) => r.test(w))?.[1]).find(Boolean), q = keywords(about.filter((w) => !LOOSE.test(w) && !SPORT.some(([r]) => r.test(w))).join(' ')), given = oneIn(a, 'only', ONLY), meant = !given && !about.length ? sumAsked(c.asked)?.sport as Sport | undefined : undefined, only = given ?? ((kind || meant) && !q.length ? 'training' : 'everything'), sport = only === 'ride' || only === 'run' || only === 'swim' ? only : only === 'diary' || q.length ? undefined : kind ?? meant, trains = only !== 'diary', lives = only === 'everything' || only === 'diary', near = daysFrom(s.from, s.to) < 124, prior = earlier(s), r = c.r as Records;
    const [was, then, days, people] = await Promise.all([trains ? doneIn(c, s.from, s.to, sport) : null, trains && near && !q.length && !s.each && !s.open ? doneIn(c, prior.from, prior.to, sport) : null, lives ? soon(r.days(s.from, s.to)) : null, lives ? soon(r.people()) : null]), whole = new Map((people ?? []).map((p) => [p.id, p.name]));
    const span = `${stretchSaid(s, today)}${s.to.slice(0, 4) === today.slice(0, 4) || / \d{4}$/.test(stretchSaid(s, today)) ? '' : ` ${s.to.slice(0, 4)}`}`, name = s.said ? `${cap(s.said)}: ${span}` : cap(span), hit = (t: string) => anyOf(q, t);
    const every = momentsOf(days ?? []).filter((m) => m.type !== 'message' && m.type !== 'money' && m.type !== 'activity' && (m.past || m.day < today) && m.slot !== 'to-do'), hitRides = (was?.all ?? []).filter((x) => hit(x.title)), hits = every.filter((m) => !q.length || !m.sealed && (hit(m.title) || !!m.where && hit(m.where) || !!m.with?.some((p) => hit(p.name) || hit(whole.get(p.id) ?? '')))),
      // (none of it has that in it, and there's plenty else: that's said, and what there was is shown)
      nothing = q.length > 0 && !hitRides.length && !hits.length && (every.some((m) => !m.sealed) || !!was?.all.length), did = nothing ? was?.all ?? [] : hitRides, all = nothing ? every : hits, ticked = all.filter((m) => m.type === 'task'), booked = folded(all.filter((m) => m.type !== 'task' && !m.sealed), k.zone);
    const failed = trains && !was ? 'Their training couldn’t be read, so nothing’s said of it.' : lives && !days ? 'Their diary couldn’t be read, so nothing’s said of it.' : null;
    if (!did.length && !booked.length && !ticked.length) return told([`${name}.`, failed ?? `Nothing ${q.length ? `with “${called(q.join(' '))}” in it ` : ''}was ${only === 'diary' ? 'in the diary' : trains && !lives ? `recorded` : 'recorded or in the diary'} then. Say that InFlite has nothing ${q.length ? 'about that' : ''}${q.length ? ' ' : ''}for those days, and nothing else.`]);
    const sports = [...new Set(did.map((x) => x.sport))].map((sp) => ({ sp, its: did.filter((x) => x.sport === sp) })).sort((x, y) => y.its.length - x.its.length), top = sports[0], long = did.length > 1 ? [...did].sort((x, y) => (y.distance ?? 0) - (x.distance ?? 0) || y.minutes - x.minutes)[0]! : undefined;
    const parts = s.each && !nothing ? s.each : undefined, allOf = (p: Stretch) => sports.map(({ sp, its }) => ({ sp, its: its.filter((x) => x.day >= p.from && x.day <= p.to) })).filter((x) => x.its.length).map((x) => totalOf(x.its, x.sp)).join('; ');
    const seen = whoSeen(all, k.zone, whole);
    const rides = did.slice(0, 40).map((x) => rideLine(x, today)), diary = booked.slice(0, 40).map((x) => pastLine(x, k)), room = lives && booked.length ? 4 : 8, share = (all: string[], most: number) => { let n = 0; return all.filter((l) => (n += l.length + 1) <= most); };
    const lines = [`${name}.`, failed, nothing && `Nothing then has “${called(q.join(' '))}” in it. This is what there was:`, !!was?.of && `Only the newest ${did.length} of ${was.of} could be added up, back to ${dated(did.at(-1)?.day ?? s.from, today)}, so say “at least”.`, ...(parts ? parts.map((p) => `${cap(p.said)}: ${was ? allOf(p) || (trains && !lives ? 'nothing recorded' : 'no training recorded') : 'not known'}.`) : []), ...(!parts || !/\b(?:or|than|more|less|compar\w+|vs|versus|against|better|worse|harder|easier|between)\b/i.test(c.asked) ? sports.map(({ sp, its }) => `${cap(totalOf(its, sp))}${parts ? ' together' : ''}.`) : []), then && !then.of && top && then.all.some((x) => x.sport === top.sp) && `${cap(prior.said)}${prior.said.includes('month') ? `, ${monthName(prior.from)}` : ''}: ${totalOf(then.all.filter((x) => x.sport === top.sp), top.sp)}.`, long && `The longest: ${rideLine(long, today)}`, ...did.filter((x) => x.records.length).slice(0, 2).map((x) => `${dated(x.day, today)}, ${called(x.title)}: ${x.records.slice(0, 2).join(', ')}`), seen.length > 0 && `They saw ${listOf(seen.map((p) => `${called(p.name)} on ${count(p.n, 'day')}`))}.`, booked.length > 0 && `In the diary: ${count(booked.length, 'thing')}.`, ...share(diary.slice(0, 8), did.length ? 480 : 800), ticked.length > 0 && `${count(ticked.length, 'to-do')} done: ${ticked.slice(0, 6).map((m) => called(m.title)).join(', ')}.`, ...rides.slice(0, room)];
    const finds = [...(long ? [rideFind(long, today)] : did.slice(0, 1).map((x) => rideFind(x, today))), ...booked.slice(0, 3).map(({ m }) => findOf(m, k)), ...did.filter((x) => x !== long).slice(0, 4).map((x) => rideFind(x, today))].filter((x, i, l) => l.findIndex((y) => y.id === x.id) === i).slice(0, 5), picture = barsOf(did, s, today);
    const far = top ? sum(top.its, (x) => x.distance) : 0, up = top ? sum(top.its, (x) => x.climb) : 0, blocks: Block[] = [...(top && parts ? [figures('past-sums', parts.slice(0, 4).map((p) => { const its = top.its.filter((x) => x.day >= p.from && x.day <= p.to), km = sum(its, (x) => x.distance); return { value: km > 0 ? distance(km) : many(its.length, top.sp), label: p.said.replace(/^in /, '') }; }))] : top ? [figures('past-sums', [{ value: String(top.its.length), label: (top.its.length === 1 ? sportName(top.sp) : sportMany(top.sp)).toLowerCase() }, ...(far > 0 ? [{ value: distance(far), label: 'in all' }] : []), ...(up > 0 ? [{ value: height(up), label: 'climbed' }] : []), { value: lengthName(sum(top.its, (x) => x.minutes)), label: 'moving' }])] : []), ...(finds.length ? [{ id: 'past-found', b: 'finds' as const, items: finds }] : [])];
    return told(lines, { finds, blocks, facts: [...rides, ...diary], ...(picture ? { picture } : {}) });
  },
};
