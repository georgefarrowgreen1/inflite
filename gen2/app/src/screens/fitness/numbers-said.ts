// What Your numbers says (./numbers.tsx): each number in the units it's read in, how it's been, what changing it will do, and the zones that
// come of it. Pure.
import type { AnswerOf, NumberEntry, NumberName, Zones } from '@inflite/contract';
import type { ReadPoint } from '@inflite/ui';
import { cap, count, dateName, longWay } from '../../parts/words.ts';
import type { Held } from './numbers-wait.ts';

export type Known = AnswerOf<'fitness.numbers'>;
/** What's done again when one of them changes, as they'd call it, and whether that's every one of those there are, or only some. */
interface Kind { name: string; /** beginning a sentence in the middle of one */ mid?: string; from: number; to: number; field: () => string; /** what it's for, in a line */ why: string; redo?: { sport?: 'ride' | 'run' | 'swim'; one: string; many: string; some?: true } }
/** The ranges are InFlite's own (services/core/src/fitness/numbers.ts), so that a slip is said before anything's sent, connection or none. */
export const KINDS: Record<NumberName, Kind> = {
  ftp: { name: 'FTP', from: 50, to: 600, field: () => 'Watts', why: 'About the most you could hold for an hour. How hard each ride was, and your power zones, come from it.', redo: { sport: 'ride', one: 'ride', many: 'rides', some: true } },
  heart: { name: 'Threshold heart rate', mid: 'threshold heart rate', from: 80, to: 230, field: () => 'Beats a minute', why: 'What your heart does over a hard hour. It says how hard something was when there’s no power.', redo: { one: 'activity', many: 'activities', some: true } },
  max: { name: 'Highest heart rate', mid: 'highest heart rate', from: 90, to: 240, field: () => 'Beats a minute', why: 'The highest you’ve ever seen, on your hardest day.' },
  rest: { name: 'Resting heart rate', mid: 'resting heart rate', from: 25, to: 120, field: () => 'Beats a minute', why: 'What it is before you get up.' },
  weight: { name: 'Weight', mid: 'weight', from: 25, to: 250, field: () => 'Kilos', why: 'For watts a kilo, and for how fast you’d go up a hill.' },
  run: { name: 'Threshold pace', mid: 'threshold pace', from: 120, to: 900, field: () => `Minutes and seconds a ${longWay().one}`, why: 'What you could run for an hour. How hard each run was comes from it.', redo: { sport: 'run', one: 'run', many: 'runs' } },
  swim: { name: 'Swimming pace', mid: 'swimming pace', from: 40, to: 300, field: () => 'Minutes and seconds for 100 metres', why: 'What you could swim for an hour. How hard each swim was comes from it.', redo: { sport: 'swim', one: 'swim', many: 'swims' } },
  height: { name: 'Height', mid: 'height', from: 100, to: 235, field: () => 'Centimetres', why: 'For how much air you push out of the way.' },
};
export const ORDER = Object.keys(KINDS) as NumberName[];
export const nameOf = (what: NumberName) => KINDS[what].name, midOf = (what: NumberName) => KINDS[what].mid ?? KINDS[what].name, whyOf = (what: NumberName) => KINDS[what].why, fieldOf = (what: NumberName) => KINDS[what].field();
/** Which of what they've done goes by it: null when none does. */
export const redoneBy = (what: NumberName) => KINDS[what].redo ?? null;

const clock = (s: number) => { const n = Math.round(s); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; }, far = () => longWay().metres / 1000, paced = (what: NumberName): what is 'run' | 'swim' => what === 'run' || what === 'swim';
/** As it's typed, in the units they read: a run's is kept for a kilometre, whatever they go by. */
export const typedOf = (what: NumberName, v: number): string => what === 'run' ? clock(v * far()) : what === 'swim' ? clock(v) : String(Math.round(v * 10) / 10);
/** "245 W", "168", "4:20 a km" */
export const valueSaid = (what: NumberName, v: number): string => typedOf(what, v) + { ftp: ' W', heart: '', max: '', rest: '', weight: ' kg', height: ' cm', run: ` a ${longWay().one}`, swim: ' for 100 m' }[what];
/** What they typed, as it's kept: a run's to a tenth of a second, or a pace for a mile wouldn't come back as it was typed. Null when it isn't one. */
export function readNumber(what: NumberName, said: string): number | null {
  const t = said.trim().replace(',', '.'); if (paced(what)) { const m = /^(\d{1,2})(?:[:.](\d\d))?$/.exec(t); return !m || Number(m[2] ?? 0) > 59 ? null : Math.round((Number(m[1]) * 60 + Number(m[2] ?? 0)) / (what === 'run' ? far() : 1) * 10) / 10; }
  if (!/^\d+(\.\d+)?$/.test(t)) return null; return what === 'weight' ? Math.round(Number(t) * 10) / 10 : Math.round(Number(t));
}
/** Why it can't be kept, or null. */
export function wrongIn(what: NumberName, said: string): string | null {
  const k = KINDS[what], v = readNumber(what, said); if (v === null) return paced(what) ? 'Write it as minutes and seconds, such as 4:20.' : said.trim() ? 'Write it as a number.' : 'Write a number first.';
  return v < k.from || v > k.to ? `${k.name} is usually between ${typedOf(what, k.from)} and ${valueSaid(what, k.to)}.` : null;
}
export const wrongDay = (day: string, today: string): string | null => !/^\d{4}-\d\d-\d\d$/.test(day) ? 'Choose a day.' : day > today ? 'That day hasn’t come yet. Choose today, or one before it.' : null;

/* ---- as they stand ---- */
/** What InFlite last said, with what's been changed here since and hasn't gone yet laid over it. */
export function laid(entries: readonly NumberEntry[], waits: readonly Held[]): NumberEntry[] {
  const all = new Map(entries.map((e) => [`${e.what} ${e.day}`, e])); for (const { what, day, value } of waits) if (value === null) all.delete(`${what} ${day}`); else all.set(`${what} ${day}`, { what, day, value, how: 'you' }); return [...all.values()];
}
const inForce = (all: readonly NumberEntry[], what: NumberName, day: string) => all.reduce<NumberEntry | null>((a, e) => e.what !== what || e.day > day || a && a.day >= e.day ? a : e, null);
export interface Stands extends NumberEntry { /** changed here, and not worked out yet */ waits: boolean }
export function standing(entries: readonly NumberEntry[], waits: readonly Held[], today: string): { known: Stands[]; missing: NumberName[] } {
  const all = laid(entries, waits), known = ORDER.flatMap((what) => { const e = inForce(all, what, today); return e ? [{ ...e, waits: waits.some((w) => w.what === what) }] : []; }); return { known, missing: ORDER.filter((w) => !known.some((k) => k.what === w)) };
}
export const LATER = 'Worked out when you’re back online';
/** …or only on its way, when nothing's worked out from it. */
const laterSaid = (what: NumberName) => redoneBy(what) ? LATER : 'Goes to InFlite when you’re back online';
/** Whether what's still to go will move a zone. */
export const zonesWait = (waits: readonly Held[]) => waits.some((w) => w.what === 'ftp' || w.what === 'heart' || w.what === 'run');
const HOW = { you: '', seen: ', seen in what you did', older: ', from the older InFlite' }, dated = (day: string, today: string) => day === today ? 'today' : dateName(day, today);
/** "Since 14 December, seen in what you did" */
export const sinceSaid = (e: Stands, today: string): string => `Since ${dated(e.day, today)}${HOW[e.how]}${e.waits ? `. ${laterSaid(e.what)}` : ''}`;

/* ---- one of them ---- */
/** How it's been, the last first. */
export const historyOf = (all: readonly NumberEntry[], what: NumberName, today: string) => all.filter((e) => e.what === what).sort((a, b) => a.day < b.day ? 1 : -1).map((e) => ({ day: e.day, value: e.value, title: valueSaid(what, e.value), detail: `From ${dated(e.day, today)}${HOW[e.how]}`, name: `${valueSaid(what, e.value)} from ${dated(e.day, today)}` }));
/** …as a chart, oldest first: up is faster for a pace. Nothing to draw until it has changed. */
export function chartOf(all: readonly NumberEntry[], what: NumberName, today: string): { points: ReadPoint[]; summary: string; format: (n: number) => string } | null {
  const its = all.filter((e) => e.what === what && e.day <= today).sort((a, b) => a.day < b.day ? -1 : 1), first = its[0], last = its.at(-1); if (!first || !last || its.every((e) => e.value === first.value)) return null; const pace = paced(what), n = its.length, each = Math.max(1, Math.ceil(n / 5));
  return { points: its.map((e, i) => ({ at: cap(dated(e.day, today)), value: pace ? 1e5 / e.value : e.value, said: valueSaid(what, e.value), tick: i % each === 0 ? dateName(e.day, today).replace(/^(\d+ \w{3})\w*/, '$1') : undefined })), format: (v) => pace ? v > 0 ? typedOf(what, 1e5 / v) : '' : String(Math.round(v * 10) / 10), summary: `${valueSaid(what, last.value)} now${last.value === first.value ? ', as it was' : `, ${apartSaid(what, last.value, first.value)}`} on ${dateName(first.day, today)}.` };
}
function apartSaid(what: NumberName, now: number, was: number): string {
  if (paced(what)) { const s = Math.abs(Math.round((now - was) * (what === 'run' ? far() : 1))); return `${s < 60 ? count(s, 'second') : clock(s)} ${now < was ? 'quicker' : 'slower'} than`; }
  return `${valueSaid(what, Math.abs(Math.round((now - was) * 10) / 10))} ${now > was ? 'more' : 'less'} than`;
}
/** The day its next one begins, which is how far a change reaches. */
export const untilOf = (all: readonly NumberEntry[], what: NumberName, day: string): string | null => all.reduce<string | null>((a, e) => e.what === what && e.day > day && (!a || e.day < a) ? e.day : a, null);
/** What saving it will do. `n`: how many of what it touches there are in those days, once that's known. */
export function willSaid(what: NumberName, o: { day: string; until: string | null; today: string; n?: number; online: boolean }): string {
  const r = redoneBy(what); if (!r) return 'It counts from that day on. Nothing you’ve done is worked out again.'; if (!o.online) return `${LATER}.`; const when = o.day === o.today ? 'today' : o.until ? `from then to ${dateName(o.until, o.today)}` : 'since then';
  return o.n === undefined ? `What you’ve done ${when} will be worked out again.` : !o.n ? `Nothing you’ve done ${when} goes by it, so nothing’s worked out again.` : `${r.some && o.n > 1 ? 'Up to ' : ''}${count(o.n, r.one, r.many)} ${when} ${r.some && o.n === 1 ? 'may' : 'will'} be worked out again.`;
}
/** Once it's done. */
export function doneSaid(what: NumberName, value: number, day: string, today: string, redone: number | null): string { const r = redoneBy(what); return `${nameOf(what)} is ${valueSaid(what, value)} from ${dated(day, today)}${redone === null ? r ? '. The rest is worked out when you’re back online' : '. It goes to InFlite when you’re back online' : redone && r ? `, with ${count(redone, r.one, r.many)} worked out again` : ''}`; }

/** What their rides say, unless they've said not now to about the same (it's asked again once it has moved by 2%), or have just changed it themselves and InFlite hasn't heard. */
export const suggestedOf = (s: Known['suggest'], refused: number | null | undefined, waits: readonly Held[] = []): Known['suggest'] => !s || refused === undefined || waits.some((w) => w.what === s.what) || refused !== null && Math.abs(s.value - refused) / refused < .02 ? null : s;

/* ---- zones ---- */
const POWER = ['Recovery', 'Endurance', 'Tempo', 'Threshold', 'VO₂ max', 'Anaerobic', 'Sprint'], HEART = ['Recovery', 'Aerobic', 'Tempo', 'Threshold', 'Max'], RUN = ['Easy', 'Steady', 'Tempo', 'Threshold', 'Fast'];
export interface ZoneTable { caption: string; head: [string, string]; rows: [string, string][] }
export function zoneTables(z: Zones): ZoneTable[] {
  const up = (from: number[], names: string[], unit: string) => from.map((a, i): [string, string] => [`${i + 1}, ${names[i] ?? ''}`, i === 0 ? `Up to ${from[1]! - 1}${unit}` : i === from.length - 1 ? `${a}${unit} and over` : `${a} to ${from[i + 1]! - 1}${unit}`]), pace = (s: number) => typedOf('run', s);
  return [...(z.power ? [{ caption: 'Power', head: ['Zone', 'Watts'] as [string, string], rows: up(z.power, POWER, ' W') }] : []), ...(z.heart ? [{ caption: 'Heart rate', head: ['Zone', 'Beats a minute'] as [string, string], rows: up(z.heart, HEART, '') }] : []),
    ...(z.run ? [{ caption: 'Running pace', head: ['Zone', `Minutes a ${longWay().one}`] as [string, string], rows: z.run.map((a, i, all): [string, string] => [`${i + 1}, ${RUN[i] ?? ''}`, i === 0 ? `Slower than ${pace(all[1]!)}` : i === all.length - 1 ? `${pace(a)} and faster` : `${pace(a)} to ${pace(all[i + 1]!)}`]) }] : [])];
}
