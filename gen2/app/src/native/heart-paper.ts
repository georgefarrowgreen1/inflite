// Their heart, for the app to draw: beating at the rate it does at rest, two weeks of what says most about it, and what that does to today (../screens/fitness/heart.tsx, and Nights in progress.tsx). The web's own words and figures. Pure.
import type { AnswerOf, Fitness } from '@inflite/contract';
import { minutesShort } from '@inflite/ui/more/written.ts';
import { addDays } from '../parts/words.ts';
import { daySaid, heartRows, heartSaid, todaySaid, type Heart } from '../screens/fitness/heart-said.ts';
import { nightPoints, nightSaid } from '../screens/fitness/says.ts';
import { list, quietly } from './bits.ts';
import { acts, type Page } from './page-bits.ts';
import type { Part } from './paper.ts';

/** How many nights are drawn. */
export const NIGHTS = 14;
export interface Asked { d: Heart; nights: AnswerOf<'fitness.nights'> | null; fit: Pick<Fitness, 'today'> | null; today: string; online: boolean; busy: boolean; notes: Part[] }
const UP = { href: '/fitness', label: 'Fitness' }, two = (n: number) => Math.round(n * 100) / 100;
/** A night to a dot, between the least and the most there's been of them and of what's usual, with a little room over and under. */
export function dotsOf(id: string, what: 'rest' | 'hrv' | 'minutes', title: string, a: Pick<Asked, 'nights' | 'today'>, usual: [number, number] | undefined, /** how many nights it takes to be worth drawing */ least = 2): Extract<Part, { k: 'dots' }>[] {
  const all = (a.nights?.nights ?? []).filter((n) => typeof n[what] === 'number'), last = all.reduce((x, n) => !x || n.day > x.day ? n : x, all[0]); if (!last || all.length < least) return [];
  const points = nightPoints(all, what, addDays(a.today, 1 - NIGHTS), a.today), per = what === 'minutes' ? 60 : 1, known = points.flatMap((p) => typeof p.value === 'number' ? [p.value] : []), band = usual?.map((n) => n / per), ends = [...known, ...(band ?? [])]; if (!known.length) return [];
  const low = Math.min(...ends), high = Math.max(...ends), room = Math.max((high - low) * .15, high * .02), at = (n: number) => two((n - low + room) / (high - low + room * 2)), value = last[what]!;
  const now = points.findLastIndex((p) => typeof p.value === 'number'); return [{ id, k: 'dots', title, value: what === 'minutes' ? minutesShort(value) : what === 'hrv' ? `${Math.round(value)} ms` : String(Math.round(value)), ...(usual ? { detail: what === 'minutes' ? `Usually ${minutesShort(usual[0])} to ${minutesShort(usual[1])}` : `Usually ${Math.round(usual[0])} to ${Math.round(usual[1])}`, low: at(band![0]!), high: at(band![1]!) } : {}), says: `${title}. ${nightSaid(all, what, a.nights!.usual)}`,
    items: points.map((p, i) => ({ label: p.at as string, value: p.said ?? '', part: typeof p.value === 'number' ? at(p.value) : null, ...(i === now ? { on: true } : {}) })) }];
}
export function heartPaper(a: Asked): Page {
  const { d, today } = a, rows = heartRows(d), sleep = d.why.find((w) => w.what === 'sleep'), last = (a.nights?.nights ?? []).filter((n) => n.rest || n.asleep).sort((x, y) => x.day < y.day ? 1 : -1)[0], rest = d.night?.rest ?? last?.rest, asleep = d.night?.asleep ?? last?.asleep, rate = rest ?? asleep, said = heartSaid(rows, true), next = a.fit && todaySaid(a.fit);
  const dots = [...dotsOf('rest', 'rest', 'Resting', a, a.nights?.usual.rest ?? d.usual.rest), ...dotsOf('hrv', 'hrv', 'Variability', a, a.nights?.usual.hrv ?? d.usual.hrv), ...dotsOf('sleep', 'minutes', 'Sleep', a, sleep && [sleep.low, sleep.high])];
  if (!d.first && !rows.length && !dots.length) return { title: 'Nothing from your heart yet', says: 'Your iPhone can send what your watch reads, all through the day. InFlite learns what’s usual for you, and eases a hard session when your heart says you need it.', look: 'plain', up: UP, parts: [...a.notes, ...acts('begin', [{ id: 'set', label: 'Set it up', kind: 'go', href: '/settings/connections/apple-health' }])] };
  return { title: 'Heart', look: 'plain', up: UP, parts: [
    ...a.notes, ...(rate ? [{ id: 'beat', k: 'beat', rate, value: String(rate), label: rest ? 'Resting' : 'Asleep', ...(said ? { detail: said } : {}) } satisfies Part] : quietly('said', said)), ...dots,
    // (one that's only been read once has no two weeks to draw)
    ...(dots.length ? list('asleep', rows.filter((r) => r.name === 'Asleep' && rest).map((r) => ({ id: 'asleep', title: 'As you slept', detail: r.detail, end: r.value, glyph: 'moon', ...(r.is === 'off' ? { tone: 'late' as const } : {}) }))) : list('rows', rows.map((r) => ({ id: r.name, title: r.name, detail: r.detail, end: r.value, ...(r.is === 'off' ? { tone: 'late' as const } : {}) })))),
    ...(next ? list('today', [{ id: 'today', title: next.title, detail: next.detail, href: next.href, glyph: 'fitness' }], { title: 'Today' }) : []),
    ...list('day', [{ id: 'day', title: 'Through the day', detail: daySaid(d) || 'Nothing yet today', href: '/fitness/progress/heart', glyph: 'heart' }]),
    ...quietly('how', 'It takes two signs that agree before a session is eased, and nothing here ever makes one harder. This is a guide to training, not to your health.'),
    ...(d.first ? acts('forget', [{ id: 'forget', label: a.busy ? 'Taking them away' : 'Take these readings away', kind: 'danger', ...(a.online && !a.busy ? {} : { off: true }), sure: { title: 'Take your heart readings away?', detail: 'Everything your iPhone has sent of your heart through the day goes for good. Your nights stay, and new readings still come in until you disconnect Apple Health.', label: 'Take them away' } }]) : []),
  ] };
}
