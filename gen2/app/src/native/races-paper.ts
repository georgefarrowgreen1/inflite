// Races, for the app to draw: the next one is the page, then the others to come and those that have been (../screens/fitness/races.tsx). Pure.
import type { Race } from '@inflite/contract'; import type { RouteWay } from '@inflite/fit/route/route.ts';
import { dayName, distance, height, monthName } from '../parts/words.ts'; import { RIDDEN, daysSaid, rangeSaid, sorted, timeSaid, whenSaid, type Paced } from '../screens/fitness/race.ts';
import { list, quietly } from './bits.ts'; import type { Page } from './page-bits.ts'; import type { Act, Part, Row } from './paper.ts'; import { figures, hrefOf, kindName, raceHero } from './race-paper.ts';

const UP = { href: '/fitness', label: 'Fitness' };
/** For everyone but whoever runs InFlite, until they say otherwise. */
export const notYet = (up = UP): Page => ({ title: 'Races', look: 'plain', up, parts: [{ id: 'none', k: 'none', glyph: 'flag', title: 'Races aren’t open yet', text: 'The race your plan is for is in your diary, and your plan builds for it.', acts: [{ id: 'plan', label: 'Go to your plan', href: '/fitness/plan' }] }] });
export interface Asked { races: readonly Race[]; today: string; zone: string; /** of the next one */ way: RouteWay | null; paced: Paced | null; /** how far a race's route is, in metres, once it's known */ far: (r: Race) => number | undefined; off: boolean; notes: Part[] }
/** Nobody's done that course quicker than this: them, that is, and only where they've done it more than once. */
export const isBest = (r: Race, all: readonly Race[]): boolean => { const same = r.route && r.result ? all.filter((x) => x.route === r.route && x.result) : []; return same.length > 1 && same.every((x) => x.id === r.id || x.result!.seconds > r.result!.seconds); };
export function racesPaper(a: Asked): Page {
  const { races, today, zone, way, paced } = a, { next, ahead, done } = sorted(races, today), add: Act = { id: 'add', label: 'Add a race', glyph: 'plus', ...(a.off ? { off: true } : {}) }, head = { title: 'Races', look: 'plain' as const, up: UP };
  if (!races.length) return { ...head, parts: [...a.notes, { id: 'none', k: 'none', glyph: 'flag', title: 'No races yet', text: 'Give it a day and your plan builds for it. Give it a course and InFlite works out how to pace it.', acts: [{ ...add, kind: 'go' }] }] };
  const sort = (r: Race): string => { const m = a.far(r); return [kindName(r.kind), m && distance(m)].filter(Boolean).join(', '); }, long = next && (way?.distance ?? a.far(next));
  const plan: Part[] = !next ? [] : list('plan', [paced ? { id: 'plan', title: 'How to pace it', detail: [timeSaid(paced.secs), rangeSaid(paced)].filter(Boolean).join(', at '), glyph: 'gauge', href: hrefOf(next) } : { id: 'plan', title: way ? 'All of it' : 'Give it a course', detail: way ? RIDDEN.has(next.kind) ? 'Its hills, the day, and how to pace it' : 'Its hills, and the day' : RIDDEN.has(next.kind) ? 'And InFlite works out how to pace it' : 'And you’ll see its hills, and the wind on the day', glyph: way ? 'flag' : 'route', href: hrefOf(next) }]);
  return { ...head, acts: [add], parts: [
    ...(next ? [raceHero(next, { today, zone, way, href: hrefOf(next) })] : []), ...a.notes, ...(next ? figures('figures', [long && { label: 'distance', value: distance(long) }, way && way.climb !== null && { label: 'climbing', value: height(way.climb) }, next.target ? { label: 'aiming for', value: timeSaid(next.target) } : { label: 'what it is', value: kindName(next.kind) }]) : quietly('nothing', 'Nothing to come yet.')), ...plan,
    ...(ahead.length ? [{ id: 'ahead', k: 'dates', title: 'After that', rows: ahead.map((r) => ({ id: r.id, day: String(Number(r.day.slice(8))), month: monthName(r.day).slice(0, 3), title: r.name, detail: [daysSaid(r.day, today), sort(r)].join('. '), says: `${r.name}, ${whenSaid(r, zone, today)}`, href: hrefOf(r) })) } satisfies Part] : []),
    ...list('done', done.map((r): Row => ({ id: r.id, title: r.name, detail: [dayName(r.day, today), isBest(r, races) ? 'your best' : sort(r).replace(/^./, (c) => c.toLowerCase())].join(', '), end: r.result ? timeSaid(r.result.seconds) : 'No time yet', glyph: 'flag', href: hrefOf(r) })), { title: 'Done' })] };
}
