// How much somebody can hold and for how long, or how fast they go and how far, and their records (../screens/fitness/power.tsx), as the app draws them from 14 on: one line a finger goes along, over what it was in the time before.
// The sums are the web's own (says.ts). Pure.
import type { FitBrief } from '@inflite/contract';
import { addDays, cap, count, dateName, dayName, daysFrom, distance, height, longWay, within } from '../parts/words.ts';
import { LENGTHS, atLength, bestSaid, clock, curveOf, doneOf, forOne, hourOf, limitsOf, riderRows, wherePace, type Got, type Length, type Records, type Ridden } from '../screens/fitness/says.ts';
import { INK, shareOf, tell } from './deep-bits.ts';
import { list } from './bits.ts';
import type { Page } from './page-bits.ts';
import type { Act, Part, Row } from './paper.ts';
import type { Deep, DeepFacts, DeepStop } from './parts-deep.ts';

export const POWER = '/fitness/progress/power', UP = { href: '/fitness/progress', label: 'Progress' };
export const whereOf = (sport: Ridden, records: boolean): string => `${POWER}?${records ? 'show=records&' : ''}sport=${sport}`;
export interface Powered { sport: Ridden; /** those there's anything of */ sports: readonly Ridden[]; over: Length; got: Got; /** of all time. Left out: not known yet */ records?: Records; /** what each ride's called, by its id, as far as that's known */ names: ReadonlyMap<string, string>; today: string; /** what's said over it */ notes: Part[] }
const SPORT: Record<Ridden, string> = { ride: 'Ride', run: 'Run', swim: 'Swim' }, outing = (id: string) => `/fitness/activities/${encodeURIComponent(id)}`, USUAL = { ride: 1200, run: 5000, swim: 400 }, CRITICAL = 'Critical power is about the hardest you can go without slowly running out.', PRIME = ' What you can spend above it is W′ (say “W prime”): it empties while you’re over, and fills again while you’re under.', FROM = ' They’re worked out from your best rides of two to twenty minutes, so they’re only as good as the hardest of those.';
/** “20 minutes”, “5 km”, “a half marathon”: how long or how far, as it's said in the middle of a sentence. */
const overWhat = (at: number, sport: Ridden) => sport === 'ride' ? forOne(at) : atLength(at, sport).replace(/^(?:Half m|M)arathon$/, (x) => `a ${x.toLowerCase()}`).replace(/^A /, 'a ');
/** “Last 3 months” */
const lately = (over: Length) => over === '12m' ? 'last 12 months' : `last ${LENGTHS.find((l) => l.value === over)!.label}`;
const sportsIn = (sport: Ridden, all: readonly Ridden[]): Act[] => all.length > 1 ? all.map((s) => ({ id: `sport:${s}`, label: SPORT[s], on: s === sport })) : [];
/** What the corner says it's showing, and what else it could. */
function corner(o: Powered): Act[] { const some = sportsIn(o.sport, o.sports), far = lately(o.over); return [{ id: 'by', label: some.length ? `${SPORT[o.sport]}, ${far}` : cap(far), acts: [...some, ...LENGTHS.map((l) => ({ id: `back:${l.value}`, label: cap(lately(l.value)), on: l.value === o.over }))] }]; }

/** How much better or worse it is than it was, over that length, said as what's so and no more. */
function moved(sport: Ridden, at: number, now: number, was: number | undefined, value: string): string {
  const far = overWhat(at, sport), by = was === undefined ? 0 : Math.round(now) - Math.round(was); if (was === undefined) return sport === 'ride' ? `${value} for ${far}` : `${cap(far)} in ${value}`; if (!by) return `The same ${sport === 'ride' ? 'at' : 'over'} ${far}`;
  if (sport === 'ride') return `${by > 0 ? 'Up' : 'Down'} ${count(Math.abs(by), 'watt')} at ${far}`; const n = Math.abs(by); return `${n < 60 ? count(n, 'second') : clock(n)} ${by < 0 ? 'quicker' : 'slower'} over ${far}`;
}
function chart({ got, sport, over, names, today }: Powered): Deep {
  const c = curveOf(got.curve, got.before, sport, today), was = new Map(got.before.map((b) => [b.at, b.value])), both = got.before.length > 0 && c.points.some((p) => typeof p.second === 'number'), known = c.points.flatMap((p) => [p.value, p.second]).filter((v): v is number => typeof v === 'number' && v > 0), low = Math.min(...known) * .94, high = Math.max(...known) * 1.03;
  // (each length's so much longer than the last that they're evenly apart by how many times longer, and so's how hard)
  const first = got.curve[0]!.at, last = got.curve.at(-1)!.at, along = (at: number) => last > first ? Math.round(Math.log(at / first) / Math.log(last / first) * 1000) / 1000 : .5, up = (v: number | null | undefined) => typeof v !== 'number' || v <= 0 ? null : shareOf(Math.log(v / low), Math.log(high / low));
  const stops = got.curve.map((b, i): DeepStop => { const r = c.rows[i]!, p = c.points[i]!, name = names.get(b.id), then = was.get(b.at), day = dayName(b.day, today), pace = r.more; return { id: String(b.at), at: along(b.at), values: both ? [up(p.value), up(p.second)] : [up(p.value)], foot: p.tick ?? r.name, figs: both ? [r.value, then === undefined ? '' : bestSaid({ kind: sport === 'ride' ? 'power' : 'fast', at: b.at, value: then })] : [r.value],
    title: moved(sport, b.at, b.value, both ? then : undefined, r.value), text: `${pace ? `${pace}. ` : ''}${name ? `${name}, ${within(day)}` : day}.`, said: `${r.name}. ${p.said}. ${day}`, href: outing(b.id), open: name ?? `The ${sport} it was` }; });
  const rest = stops.find((s) => s.id === String(USUAL[sport])) ?? stops[stops.length >> 1]!, { title, text } = rest; delete rest.title; delete rest.text;
  // (their names are about as wide as an eighth of it, so any that'd run into the one before are left to the finger)
  const axis: Deep['axis'] = []; for (const s of stops) if (axis.length < 6 && (!axis.length || s.at - axis.at(-1)!.at >= .125)) axis.push({ at: s.at, label: s.foot! }); const fast = sport === 'ride' ? 1 : 3600 / longWay().metres;
  return { mark: 'curve', name: `${sport === 'ride' ? 'The most you’ve held, by how long' : 'The fastest you’ve been, by how far'}, ${lately(over)}`, inks: both ? [INK.middle, null] : [INK.middle], stops, rest: rest.id, runs: 'both', tall: 312, axis, figs: both ? [{ id: 'now', label: 'Now', ink: INK.middle, part: 0 }, { id: 'before', label: 'Before', part: 1 }] : [{ id: 'now', label: cap(lately(over)).replace(/^Last/, 'The last'), ink: INK.middle, part: 0 }],
    title: title!, text: text!, scale: { low: Math.round(low * fast * 10) / 10, high: Math.round(high * fast * 10) / 10, unit: sport === 'ride' ? 'watts' : longWay().fast } };
}
/** What an hour of it would be, what there is above that, and the figures people look those up by, each with how it's changed. */
function limits({ got, over, sport }: Powered): Part[] {
  const all = sport === 'ride' ? limitsOf(got, over) : []; if (!all.length || !got.model) return []; const g = { model: got.model, curve: got.curve }, hour = hourOf(g), done = /^(.+ W) for (.+)$/.exec(doneOf(g)), items: DeepFacts['items'] = [];
  if (hour) items.push({ id: 'hour', value: `${hour} W`, label: 'could hold for an hour', said: `About ${hour} watts, for an hour` }); else if (done) items.push({ id: 'hour', value: done[1]!, label: `held for ${done[2]}` });
  const tile = (id: string, like: RegExp, label?: string) => { const t = all.find((x) => like.test(x.label)); if (!t) return; const [name, ...rest] = t.label.split(', '), text = rest.join(', '); items.push({ id, value: t.value, label: label ?? name!, ...(text ? { text: cap(text) } : {}) }); };
  tile('above', /^W′/, hour ? 'to spend above that' : 'to spend above your critical power'); tile('critical', /^critical/); const held = all.find((x) => /^(held at|the longest)/.test(x.label)); if (held) items.push({ id: 'held', value: held.value, label: held.label });
  return [{ id: 'limits', k: 'deepFacts', items }, tell('mean', 'What these are', { small: true, text: `${CRITICAL}${items.some((x) => x.id === 'above') ? PRIME : ''}${FROM}` })];
}
/** What kind of rider they are: each length against what's usual for somebody with their FTP. */
function rider(r: Records['rider'] | undefined): Part[] { if (!r) return []; const rows = riderRows(r.scores); return [tell('rider', r.name, { text: r.says, small: true }), ...(rows.length ? [{ id: 'against', k: 'deepFacts' as const, items: rows.map((x) => ({ id: x.name, value: x.said, label: x.name, part: Math.round(x.share * 1000) / 1000, ink: INK.middle })) }, tell('usual', 'Against what’s usual', { small: true, text: 'Each length is set against what’s usual for somebody with your FTP, over the last three months.' })] : [])]; }
export function powerPaper(o: Powered): Page {
  const { sport, got, records, over, today } = o, ride = sport === 'ride', ever = !!records?.bests.length, rows: Row[] = [], base = { title: ride ? 'Power' : 'Pace', look: 'plain' as const, up: UP, acts: corner(o) }, all: Row = { id: 'records', title: 'Records', detail: 'Your best at every length', href: whereOf(sport, true) };
  if (!got.curve.length) return { ...base, parts: [...o.notes, ever ? tell('none', 'Nothing in this time', { text: over === '12m' ? 'Your records have the rest.' : 'Look further back, or at your records.', ...(over === '12m' ? {} : { acts: [{ id: 'back:12m', label: 'Look back a year' }] }) }) : ride ? tell('none', 'No power yet', { text: 'One ride with a power meter or a smart trainer, and how much you can hold is here.', acts: [{ id: 'sources', label: 'Where it comes from', href: '/fitness/sources' }] }) : tell('none', 'No times yet', { text: `One ${sport} that’s recorded with its distance, and how fast you go is here.` }), ...(ride ? rider(records?.rider) : []), ...list('more', ever ? [all] : [])] };
  const d = chart(o), c = curveOf(got.curve, got.before, sport, today), at = Number(d.rest), best = records?.bests.find((b) => b.at === at && (b.kind === 'power') === ride), before = LENGTHS.find((l) => l.value === over)!.before.replace(/^The/, 'the');
  if (best) rows.push({ id: 'best', title: `Best ever ${ride ? 'at' : 'over'} ${overWhat(at, sport)}`, detail: dateName(best.day, today), end: bestSaid(best), href: outing(best.id) }); if (ever) rows.push(all);
  return { ...base, parts: [...o.notes, { id: 'power', k: 'deep', ...d }, ...(c.said ? [tell('better', c.said.replace(/\.$/, '').replace(/ over (?:A mile|Half marathon|Marathon)$/, (x) => ` over ${x.endsWith('mile') ? '' : 'a '}${x.slice(6).toLowerCase()}`), { small: true, text: `Set against ${before}.` })] : []), ...limits(o), ...(ride ? rider(records?.rider) : []), ...list('more', rows)] };
}

/* ---- records ---- */
export type Since = 'all' | 'year' | '90';
export interface Kept { sport: Ridden; sports: readonly Ridden[]; since: Since; records: Records; today: string; notes: Part[] }
/** One that's this new is said to be. */
const FRESH = 14;
export function recordsPaper({ sport, sports, since, records: of, today, notes }: Kept): Page {
  const ride = sport === 'ride', bests = of.bests.filter((b) => (b.kind === 'power') === ride), some = sportsIn(sport, sports), big: [string, string, FitBrief | null, (b: FitBrief) => string][] = [['longest', 'Longest', of.longest, (b) => distance(b.distance ?? 0)], ['highest', 'Most climbing', of.highest, (b) => height(b.climb ?? 0)], ['hardest', 'Hardest', of.hardest, (b) => `Load ${b.load}`]];
  const none = !of.bests.length && !of.longest; return { title: 'Records', look: 'plain', up: UP, ...(some.length ? { acts: [{ id: 'by', label: SPORT[sport], acts: some }] } : {}), parts: [...notes, { id: 'since', k: 'choose', label: 'Since when', on: since, items: [{ id: 'all', label: 'All time' }, { id: 'year', label: 'This year' }, { id: '90', label: '90 days' }] },
    ...(none ? [tell('none', 'No records yet', { text: since !== 'all' && sports.includes(sport) ? 'Nothing’s been recorded in this time. All time has the rest.' : `They’re kept from your first ${sport} that’s recorded.` })] : []),
    ...(bests.length ? [{ id: 'bests', k: 'deepBests' as const, title: 'Your best, at every length', rows: bests.map((b) => {
      const was = b.before, line = was === undefined ? null : ride ? [was, b.value] : [b.at / was, b.at / b.value], top = line ? Math.max(...line) : 1, foot = line ? Math.min(...line) : 0;
      return { id: `${b.kind}:${b.at}`, label: atLength(b.at, sport), value: bestSaid(b), day: [!ride && wherePace(b.value, b.at, sport), dateName(b.day, today)].filter(Boolean).join(', '), href: outing(b.id), ...(line ? { line: line.map((v) => top > foot ? v === top ? 1 : .35 : .6) } : {}), was: was === undefined ? [] : [{ id: 'was', value: bestSaid({ ...b, value: was }), text: 'before that' }], ...(b.day > addDays(today, -FRESH) && daysFrom(b.day, today) >= 0 ? { fresh: true as const } : {}) };
    }) }] : []),
    ...list('big', big.flatMap(([id, title, b, end]): Row[] => b ? [{ id, title, detail: `${b.title}, ${dateName(b.day, today)}`, end: end(b), href: outing(b.id) }] : []), { title: ride ? 'Biggest rides' : sport === 'run' ? 'Biggest runs' : 'Biggest swims' }),
    ...list('more', [{ id: 'power', title: ride ? 'Power' : 'Pace', detail: ride ? 'What you can hold now, and for how long' : 'How fast you’ve been lately, by how far', href: whereOf(sport, false) }])] };
}
