// What the app's Fitness begins with, a part at a time: today's answer over the last six weeks, what they did, how fit against how tired, the week and their body. The sums and the words are the web's own. Pure.
import type { AnswerOf, FitBrief, Fitness, Session as Planned } from '@inflite/contract';
import type { Used } from '@inflite/fit';
import { minutesShort } from '@inflite/ui/more/written.ts';
import { cap, count, dateName, dayShort, height, lengthName, monthName, timeAt, weekdayName } from '../parts/words.ts';
import { whyOf } from '../screens/fitness/season-words.ts';
import { formSaid, loadOf, minutesOf, sinceSaid, unsaid, weekSums, type linesOf } from '../screens/fitness/week.ts';
import { cornersOf, outingOf, type Block } from './outings-paper.ts';
import type { Act, Part } from './paper.ts';
import type { Door, Mood } from './parts-front.ts';
import type { Bits } from './parts-plan.ts';
import { bitsOf, thin } from './plan-bits.ts';

type Days = AnswerOf<'fitness.progress'>['days']; type FullDay = ReturnType<typeof linesOf>[number];
/** What the doors say of what's behind them, each only once it's known. */
export interface Behind { routes?: { count: number; shape?: string }; out?: { says: string; faces: NonNullable<Door['faces']> }; bikes?: string; /** their most worn pair, for somebody with shoes and no bike: only an app at 12 says so */ shoes?: string }
const two = (n: number) => Math.round(n * 100) / 100, within = (n: number) => two(Math.min(1, Math.max(0, n)));
/** Under this they've done too much lately, as the web's own words have it (week.ts, formSaid). */
export const SPENT = -30;
export const isSpent = (f: Pick<Fitness, 'form'>) => !!f.form && f.form.form <= SPENT;

/** The last six weeks as land: as high as how much they'd in their legs, so that it climbs with a hard week and falls with an easy one, on ground that rises as they get fitter. */
export function landDays(form: Days, today: string): Extract<Part, { k: 'land' }>['days'] {
  const all = form.filter((d) => d.day <= today).slice(-42); if (all.length < 7) return [];
  const smooth = all.map((_, i) => { let sum = 0, of = 0; for (let j = -2; j <= 2; j++) { const d = all[i + j]; if (d) { const w = 3 - Math.abs(j); sum += d.fatigue * w; of += w; } } return sum / of; });
  const low = Math.min(...smooth), wide = Math.max(12, Math.max(...smooth) - low), most = Math.max(40, ...all.map((d) => d.load)), first = all[0]!.fitness, up = Math.max(10, ...all.map((d) => Math.abs(d.fitness - first)));
  return all.map((d, i) => ({ label: d.day === today ? 'Today' : `${weekdayName(d.day)} ${dateName(d.day, today)}`, value: d.load ? `Load ${Math.round(d.load)}` : 'Nothing recorded', part: within(.12 + .7 * (smooth[i]! - low) / wide + .09 + .09 * (d.fitness - first) / up), light: within(d.load / most) }));
}
export function landOf(o: { mood: Mood; title: string; says?: string; form: Days; today: string }): Part {
  const days = landDays(o.form, o.today); return { id: 'land', k: 'land', mood: o.mood, title: o.title, ...(o.says ? { says: o.says } : {}), about: [`${o.title}.`, o.says, days.length > 0 && 'Your last six weeks are drawn as hills, and today’s at the end.'].filter(Boolean).join(' '), href: '/fitness/season', days };
}
export function outsOf(all: FitBrief[], o: { id: string; title?: string; end?: Act; big?: true; today: string; zone: string; blocks: ReadonlyMap<string, Block[]> }): Part[] {
  return !all.length ? [] : [{ id: o.id, k: 'outs', ...(o.title ? { title: o.title } : {}), ...(o.end ? { end: o.end } : {}), ...(o.big ? { big: true } : {}), items: all.map((b) => {
    const blocks = o.blocks.get(b.id), its = outingOf(b, { today: o.today, zone: o.zone, shared: false, ...(blocks ? { blocks } : {}) }), when = o.big ? timeAt(o.zone, b.starts) : cap(dayShort(b.day, o.today)); return { ...its, time: minutesShort(b.minutes), detail: [when, o.big && b.climb && b.climb >= 20 && `${height(b.climb)} up`].filter(Boolean).join(', ') };
  }) }];
}
/** A thing that was done with no session to say its shape, as one piece: as hard as its load for how long it was. */
export function plainBit(minutes: number, load: number): Bits[number] { const hard = minutes > 0 ? load / minutes * 60 : 0, zone = !hard ? 0 : hard < 34 ? 1 : hard < 58 ? 2 : hard < 82 ? 3 : hard < 104 ? 4 : 5; return [Math.max(1, Math.round(minutes)), [.34, .3, .42, .58, .74, .92][zone]!, zone]; }
export function sevenOf(days: FullDay[], today: string, n: Used, race: { name: string; day: string } | null): Part[] {
  const s = weekSums(days), all = Math.max(s.asked.minutes, s.done.minutes); if (!days.some((d) => d.lines.length)) return [];
  return [{ id: 'week', k: 'seven', title: 'This week', ...(all ? { end: s.asked.minutes > s.done.minutes ? `${minutesShort(s.done.minutes)} of ${minutesShort(s.asked.minutes)}` : minutesShort(s.done.minutes) } : {}), href: '/fitness/plan', days: days.map(({ date, lines }) => {
    const its = lines.filter((l) => l.state !== 'skipped'), done = its.filter((l) => l.state === 'done'), shown = done.length ? done : its, bits = shown.flatMap((l): Bits => { const w = l.it?.workout, own = w ? bitsOf(w, n, 24) : []; return own.length ? own : [plainBit(minutesOf(l), loadOf(l))]; }), name = weekdayName(date), on = race?.day === date;
    const is = done.length ? 'done' : !its.length ? 'none' : date < today ? 'missed' : 'ahead', words = lines.map((l) => `${l.item.title}${minutesOf(l) ? `, ${lengthName(minutesOf(l))}` : ''}${{ done: ', done', missed: ', not done', skipped: ', skipped', ahead: '' }[l.state]}`);
    return { short: name.slice(0, 1), name, says: [on && race!.name, ...words].filter(Boolean).join('. ') || 'Nothing planned', href: shown.length === 1 ? hrefOf(shown[0]!) : '/fitness/plan', bits: thin(bits, 24, (b) => b[0], (b) => b[1], (b, wide): Bits[number] => [two(wide), b[1], b[2]]), is, ...(date === today ? { today: true as const } : {}) };
  }) }];
}
/** Where a thing on a day is opened: what was done, or what's planned. */
export const hrefOf = (l: FullDay['lines'][number]) => !l.item.data.planned ? `/fitness/activities/${l.item.id}` : l.it ? `/fitness/session/${l.it.id}` : '/fitness/plan';
export function balanceOf(f: Fitness, form: Days, today: string): Part[] {
  const x = f.form, all = form.filter((d) => d.day <= today); if (!x || all.length < 7) return []; const first = all[0]!, was = Math.round(first.fitness), up = x.fitness - was, most = Math.max(20, x.fitness, x.fatigue, ...all.flatMap((d) => [d.fitness, d.fatigue])) * 1.04, word = formSaid(x.form), month = monthName(first.day);
  return [{ id: 'form', k: 'balance', title: up > 0 ? `Fitter than in ${month}` : up < 0 ? `Less fit than in ${month}` : `As fit as in ${month}`, about: [`Fitness ${x.fitness}, ${sinceSaid(x.fitness, x.before)}. Tiredness ${x.fatigue}. ${word.word}. ${word.say}`, x.said < x.of && unsaid(x.said, x.of)].filter(Boolean).join(' '),
    a: { value: String(x.fitness), label: 'fitness' }, b: { value: String(x.fatigue), label: 'tired' }, days: all.map((d) => { const now = d.day === today, a = now ? x.fitness : Math.round(d.fitness), b = now ? x.fatigue : Math.round(d.fatigue); return { label: now ? 'Today' : dateName(d.day, today), value: `Fitness ${a}, tired ${b}`, a: within(a / most), b: within(b / most) }; }), ends: [dateName(first.day, today), 'Today'], at: within((25 - x.form) / 70), marks: ['Fresh', 'Building', 'Too much'], href: '/fitness/progress' }];
}
export function vitalsOf(f: Fitness): Part[] {
  const n = f.today.night, why = whyOf(f.today.why); if (!n) return []; type One = Extract<Part, { k: 'vitals' }>['items'][number];
  const one = (id: string, name: string, glyph: string, value: string | undefined, unit?: string): One[] => { const w = why.find((x) => x.key === id); return !value ? [] : [{ id, name, glyph, value, ...(unit ? { unit } : {}), says: [`${value}${unit ? ` ${unit}` : ''}`, w?.usual].filter(Boolean).join('. '), href: '/fitness/heart', ...(w && w.at !== undefined && w.lo !== undefined && w.hi !== undefined ? { at: two(w.at), low: two(w.lo), high: two(w.hi), ...(w.off ? { off: true as const } : {}) } : {}) }]; };
  const slept = n.minutes ? `${Math.floor(n.minutes / 60)}:${String(Math.round(n.minutes) % 60).padStart(2, '0')}` : undefined, items = [...one('rest', 'Resting', 'heart', n.rest ? String(Math.round(n.rest)) : undefined), ...one('sleep', 'Asleep', 'moon', slept).map((x) => ({ ...x, says: x.says.replace(slept!, minutesShort(n.minutes!)) })), ...one('hrv', 'HRV', 'gauge', n.hrv ? String(Math.round(n.hrv)) : undefined, 'ms')];
  return items.length ? [{ id: 'body', k: 'vitals', title: 'Your body', end: items.some((x) => x.at !== undefined) ? 'against your usual' : 'last night', items }] : [];
}
/** Each week's work of the last six, for the door to how it's going. */
const sixWeeks = (form: Days, today: string): number[] => { const all = form.filter((d) => d.day <= today).slice(-42), sums = Array.from({ length: 6 }, (_, i) => all.slice(Math.max(0, all.length - (6 - i) * 7), all.length - (5 - i) * 7).reduce((n, d) => n + d.load, 0)), most = Math.max(...sums); return most > 0 ? sums.map((n) => within(n / most)) : []; };
export function doorsOf(o: { f: Fitness; form: Days; today: string; astra: boolean; owner: boolean; race: { id: string; name: string; day: string; days: number } | null; behind: Behind }): Part {
  const { f, race, behind: b } = o, shape = b.routes?.shape, bars = sixWeeks(o.form, o.today), door = (id: Door['art'], title: string, href: string, x: Partial<Door> = {}): Door => ({ id, art: id, title, href, ...x });
  return { id: 'doors', k: 'doors', title: 'Next', items: [
    race ? door('race', race.name, o.owner ? `/fitness/races/${encodeURIComponent(race.id)}` : '/fitness/season', { says: race.days > 0 ? count(race.days, 'day') : 'Today. Go well' }) : door('season', 'Your season', '/fitness/season', { says: 'Races and time away' }),
    door('routes', 'Routes', '/fitness/routes', { says: b.routes?.count ? `${b.routes.count.toLocaleString('en-GB')} kept` : 'Plan one, or bring one in', ...(shape ? { shape: cornersOf(shape) ?? [] } : {}) }),
    ...(o.astra ? [door('astra', 'Astra', '/astra', { says: 'Ride indoors' })] : []), door('progress', 'Progress', '/fitness/progress', { says: f.form ? cap(sinceSaid(f.form.fitness, f.form.before)) : 'How it’s going', ...(bars.length ? { bars } : {}) }),
    door('friends', 'Friends', '/fitness/friends', b.out ? { says: b.out.says, faces: b.out.faces.slice(0, 3) } : { says: 'Ride together' }), door('bikes', 'Your bikes', '/fitness/gear', { says: b.bikes ?? 'And your shoes' })] };
}
/** What's next, drawn. `over` where it isn't today. */
export const nextOf = (s: Pick<Planned, 'id' | 'workout' | 'is'>, n: Used, o: { over?: string; says?: string; acts?: Act[] }): Part => ({ id: 'next', k: 'next', ...(o.over ? { over: o.over } : {}), title: s.workout.name, ...(o.says ? { says: o.says } : {}), time: minutesShort(s.is.minutes), href: `/fitness/session/${s.id}`, bits: bitsOf(s.workout, n, 48), ...(o.acts?.length ? { acts: o.acts } : {}) });
/** A line as the corners of its shape in a box of 100, as an activity's outline is kept. */
export function boxOf(line: readonly (readonly [number, number])[], most = 60): string | undefined {
  if (line.length < 4) return; const each = Math.ceil(line.length / most), some = line.filter((_, i) => i % each === 0 || i === line.length - 1), flat = Math.cos(some[0]![0] * Math.PI / 180), xs = some.map((p) => p[1] * flat), ys = some.map((p) => -p[0]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, by = Math.max(w, h); if (!by) return;
  const at = (v: number, from: number, wide: number) => Math.round(((v - from) / by * 92 + 50 - wide / by * 46) * 10) / 10; return some.map((_, i) => `${at(xs[i]!, x0, w)},${at(ys[i]!, y0, h)}`).join(' ');
}
