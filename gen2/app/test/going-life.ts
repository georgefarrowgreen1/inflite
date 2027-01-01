// Made-up months of training, kept in InFlite's own core as if they'd been lived: each session put in the plan the day before, and each ride, run and swim written in after it. Nobody in them is real, and nor is anywhere they go.
// They're lived up to a moment that a test names (a Monday morning, a Friday noon, a Sunday night), so what's asked there is asked of the same month whatever the day it is for whoever runs it.
import { clockAt } from './how-clock.ts';
import type { Session, Workout } from '@inflite/contract'; import { addDays, instantOn, weekday } from '../src/parts/words.ts'; import type { Press } from '../src/native/mind-paper.ts'; import type { MindShown } from '../src/native/parts-mind.ts'; import type { Minded } from '../src/screens/ask/mind/types.ts';
export const R = await import('./mind-rig.ts'), Y = await import('../src/screens/ask/next/how-you-are.ts'), { readAfresh } = await import('../src/screens/ask/next/how-read.ts'), P = await import('../src/native/mind-paper.ts');
type Sport = 'ride' | 'run' | 'swim'; const PER = { ride: 450, run: 180, swim: 40 }, NAMES: Record<Sport, string[]> = { ride: ['Mill lane', 'Ridge road', 'Abbey loop', 'Old railway'], run: ['Along the beck', 'Up to the cairn'], swim: ['At the baths'] };
const work = (name: string, sport: Sport, minutes: number, hard: boolean): Workout => ({ id: name.toLowerCase().replace(/\W/g, ''), sport, kind: hard ? 'Threshold' : 'Endurance', name, about: '', steps: [{ kind: 'warmup', secs: 600, from: .5 }, { kind: hard ? 'work' : 'steady', secs: (minutes - 15) * 60, from: hard ? .95 : .6 }, { kind: 'cooldown', secs: 300, from: .45 }] });
/** One thing in a week of theirs. `on`: Monday 0. `plan`: it was in their plan, by that name. `not`: and it wasn't done. */
interface Did { on: number; minutes: number; sport?: Sport; title?: string; /** how hard, beside its minutes: 1 is steady */ load?: number; plan?: string; hard?: true; not?: true }
/** What they did in one week: `back` is how many weeks ago it was, this one 0. */
type Weeks = (back: number) => Did[];
export interface Who { weeks: Weeks; /** how many weeks of it there are */ from: number; /** what's planned past the day it's asked */ ahead?: Did[]; /** whatever else is so of them */ more?: (today: string) => Promise<void> }
const usual = (back: number, m = 1): Did[] => [{ on: 1, minutes: Math.round(60 * m) }, { on: 3, minutes: Math.round(60 * m), load: 1.2 }, { on: 6, minutes: Math.round(120 * m), title: 'River loop' }].map((d) => ({ ...d, minutes: d.minutes + (back * 3) % 5 })), planned = (all: Did[], names = ['Steady ride', 'Hill reps', 'Long ride']): Did[] => all.map((d, i) => ({ ...d, plan: names[i % names.length]!, ...(i === 1 ? { hard: true as const } : {}) }));
/** Who they are. */
export const WHO: Record<string, Who> = {
  /** Steady for months, more of it lately, and then far too much. */
  'too much': { from: 16, weeks: (b) => { const all = planned(usual(b, b > 8 ? .8 : 1)); return b < 2 ? [...all, { on: 0, minutes: 90, load: 1.3 }, { on: 2, minutes: 100, load: 1.4 }, { on: 4, minutes: 80, load: 1.2 }, { on: 5, minutes: 174, title: 'River loop', load: 1.1 }] : all; }, ahead: [{ on: 1, minutes: 55, plan: 'Recovery spin' }, { on: 3, minutes: 60, plan: 'Hill reps', hard: true }] },
  /** Fitter, and not tired: a little more each week, all of it in the plan. */
  'steady builder': { from: 20, weeks: (b) => planned(usual(b, 1.15 - b * .035)), ahead: [{ on: 1, minutes: 60, plan: 'Coffee ride' }, { on: 3, minutes: 60, plan: 'Hill reps', hard: true }] },
  /** Rides when they like. */
  'no plan': { from: 16, weeks: (b) => usual(b) },
  /** Four a week in the plan, and the Tuesdays are never done: choir's on then. */
  'missed some': { from: 14, weeks: (b) => planned([{ on: 1, minutes: 60, ...(b < 4 ? { not: true as const } : {}) }, { on: 3, minutes: 60 }, { on: 5, minutes: 45, ...(b === 1 ? { not: true as const } : {}) }, { on: 6, minutes: 120, title: 'River loop' }]), ahead: [{ on: 3, minutes: 60, plan: 'Steady ride' }], more: async (today) => { for (let d = addDays(today, -27); d <= today; d = addDays(d, 1)) if (weekday(d) === 2) await R.make({ type: 'event', title: 'Choir', starts: `${d}T08:00:00.000Z`, ends: `${d}T12:00:00.000Z`, data: { zone: 'Europe/London' } } as never); } },
  /** Months of it, seven weeks of nothing, and two weeks back at it. */
  'coming back': { from: 24, weeks: (b) => b > 8 ? usual(b) : b > 1 ? [] : usual(b, .6) },
  /** Two rides, ever. */
  'just begun': { from: 2, weeks: (b) => b ? [{ on: 5, minutes: 40 }] : [{ on: 0, minutes: 45 }] },
  /** Rides, runs and swims, much the same each week. */
  'all three': { from: 16, weeks: (b) => [{ on: 0, minutes: 30, sport: 'swim' }, { on: 2, minutes: 45, sport: 'run' }, { on: 4, minutes: 45, sport: 'run', load: 1.2 }, ...usual(b).slice(1)] },
  nothing: { from: 0, weeks: () => [] },
};
/** When it's asked. The Friday's the first day of a year, the Sunday's in the week the clocks went back, and the Monday's in the summer. */
export const WHEN = { 'a Monday morning': ['2027-06-14', '07:00'], 'a Friday noon': ['2027-01-01', '12:00'], 'a Sunday night': ['2026-11-01', '20:00'] } as const;
/** Their life, lived up to then. */
export async function lived(who: Who, today: string, time: string): Promise<void> {
  clockAt(today, time); R.world.online.value = true; /* (Keswick's as good as anywhere) */ (R.me as { value: object }).value = { ...R.me.peek(), home: { label: 'Keswick', lat: 54.6, lon: -3.1 } }; for (let i = 0; i < 9; i++) { await R.clear(); if (!(await R.live('')).some((x) => x.type !== 'person')) break; } Y.fitnessAgain(); readAfresh(); R.world.fail = {}; for (const b of (await R.route<{ season: { breaks: { id: string }[] } }>('season.get')).season.breaks) await R.route('breaks.remove', { params: { id: b.id } }).catch(() => {});
  for (const d of (await R.route<{ sessions: Session[] }>('plan.get', { query: { from: addDays(today, -110), to: addDays(today, 40) } })).sessions) await R.route('items.remove', { params: { id: d.id }, query: { version: d.version } }).catch(() => {});
  const monday = addDays(today, 1 - weekday(today)), put = async (day: string, d: Did) => R.route('session.add', { body: { day, starts: `${day}T09:00:00.000Z`, workout: work(d.plan!, d.sport ?? 'ride', d.minutes, !!d.hard) } }); let n = 0;
  for (let b = who.from; b >= 0; b--) for (const d of [...who.weeks(b)].sort((x, y) => x.on - y.on)) {
    const day = addDays(monday, d.on - 7 * b), sport = d.sport ?? 'ride'; if (day > today) continue; if (d.plan) { clockAt(addDays(day, -1), '18:00'); await put(day, d); }
    // (today's is done by the evening, and not before)
    if (d.not || day === today && time < '15:00') continue; clockAt(day, '14:00'); const all = NAMES[sport], title = d.title ?? all[n++ % all.length]!; await R.route('items.make', { body: { type: 'activity', title, starts: `${day}T09:00:00.000Z`, ends: new Date(Date.parse(`${day}T09:00:00.000Z`) + d.minutes * 6e4).toISOString(), data: { sport, planned: false, done: true, minutes: d.minutes, load: Math.round(d.minutes * (d.load ?? .9)), distance: d.minutes * PER[sport] } } });
  }
  clockAt(today, time); for (const d of who.ahead ?? []) { const day = addDays(today, d.on); if (!(await R.route<{ sessions: Session[] }>('plan.get', { query: { from: day, to: addDays(day, 1) } })).sessions.length) await put(day, d); } await who.more?.(today); clockAt(today, time); await R.sync(); R.world.asked.length = 0;
}

/* ---- rain ---- */
const wet = (h: number) => h >= 10 && h < 13;
/** Ten days of it where they live, wet from ten until one on each. */
export const rain = (today: string) => () => ({ place: 'Keswick', lat: 54.6, lon: -3.1, zone: 'Europe/London', say: 'Rain from 10:00 to 13:00.', now: { temp: 6, feels: 4, wind: 12, sky: 'rain', label: 'Rain' }, updated: `${today}T05:00:00.000Z`, hours: Array.from({ length: 48 }, (_, i) => { const h = i % 24, time = `${String(h).padStart(2, '0')}:00`; return { at: instantOn('Europe/London', addDays(today, i > 23 ? 1 : 0), time), time, temp: 6, feels: 4, rain: wet(h), mm: wet(h) ? 1.2 : 0, chance: wet(h) ? 85 : 10, wind: 12, gust: 20, sky: wet(h) ? 'rain' : 'cloud', label: wet(h) ? 'Rain' : 'Cloudy' }; }), soon: [], days: Array.from({ length: 10 }, (_, i) => ({ date: addDays(today, i), high: 8, low: 4, mm: 3.6, chance: 85, wind: 14, sky: 'rain', say: 'Rain from 10:00 to 13:00.' })) });

/* ---- the page, as the iPhone has it ---- */
/** What the app would be told to draw, of one that's been asked. */
export const paper = (m: Minded, today: string): { shown: MindShown; does: Record<string, Press> } => { const all = R.M.minded.peek(), p = P.mindPaper({ of: m, others: all.filter((x) => x.id !== m.id), plans: [], past: false, shell: [], eyes: true, about: { is: 'none' }, talk: { all, rests: false, today, zone: 'Europe/London' } } as never); return { shown: p.paper.parts[0] as unknown as MindShown, does: p.does }; };
/** Every page there was of it on the way to the last, each once. */
export async function watched(go: () => Promise<Minded>, today: string): Promise<{ m: Minded; way: MindShown[] }> {
  const way: string[] = [], stop = R.M.minded.subscribe((all) => { const m = all.at(-1); if (!m || m.first) return; const s = JSON.stringify(paper(m, today).shown); if (way.at(-1) !== s) way.push(s); }); try { const m = await go(); return { m, way: way.map((s) => JSON.parse(s) as MindShown) }; } finally { stop(); }
}
