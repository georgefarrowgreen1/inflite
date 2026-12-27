// An answer to look at: a day, or a few, as their light goes, with the rain that's coming or what's free. Made from what the answer
// was made from and nothing else. Pure.
import type { RibbonDay } from '@inflite/ui';
import { wet, hoursOn, reaches } from '../../parts/sky.ts';
import { dayShort, daysFrom, degrees, timeAt, units, weekdayName } from '../../parts/words.ts';
import type { Clock } from './when.ts';
import { clockOf, minutesOf, type DayView, type Forecast } from './records.ts';

/** `brief`: what's said over it, when the whole of it in words is long. What's drawn has the whole as its name. */
export type Show = { is: 'day'; from: number; to: number; days: RibbonDay[]; foot?: string; brief?: string; /** what's in the day is in the picture, so it isn't a list as well */ whole?: boolean } | { is: 'way'; id: string; title: string };
type Light = { rise: number; set: number }; const SPRING: Light = { rise: 390, set: 1110 };
const lightOf = (zone: string, d?: { sunrise?: string; sunset?: string } | null): Light | null => d?.sunrise && d.sunset ? { rise: minutesOf(timeAt(zone, d.sunrise)), set: minutesOf(timeAt(zone, d.sunset)) } : null;
const named = (day: string, c: Clock) => daysFrom(c.today, day) === 0 ? 'Today' : weekdayName(day).slice(0, 3), nowOn = (day: string, c: Clock) => day === c.today ? { now: minutesOf(timeAt(c.zone, c.now)) } : {};

/** How hard it rains is against 3 mm an hour, which is heavy, or the most there is. */
function rains(f: Forecast, day: string, c: Clock): RibbonDay { const its = hoursOn(f, day), most = Math.max(3, ...its.map((h) => h.mm)); return { name: named(day, c), ...(lightOf(f.zone, f.days.find((d) => d.date === day)) ?? SPRING), ...nowOn(day, c), hours: its.map((h) => ({ at: minutesOf(h.time), tall: h.rain ? Math.max(.06, h.mm / most) : 0, say: `${h.time}, ${h.rain ? h.mm > 0 ? wet(h.mm, units.value) : 'some rain' : 'dry'}, ${degrees(h.temp)}` })) }; }
/** The rain on up to seven days. Null when the hours of one of them aren't here: a gap would look dry. */
export function rainShow(f: Forecast, days: string[], c: Clock, best?: { from: number; to: number; foot: string }): Show | null {
  const some = days.slice(0, 7); if (!some.length || some.some((d) => !reaches(f, d, '22:00') || hoursOn(f, d).length < (d === c.today ? 1 : 16))) return null; const all = some.map((d) => rains(f, d, c)), wets = hoursOn(f, some[0]!).filter((h) => h.rain && h.time >= '06:00' && h.time < '23:00' && (some[0] !== c.today || Date.parse(h.at) + 36e5 > c.now)), top = [...wets].sort((a, b) => b.mm - a.mm)[0];
  if (best) all[0]!.blocks = [{ from: best.from, to: best.to, title: '', is: 'best' }]; return { is: 'day', from: 360, to: 1380, days: all, ...(some.length > 1 ? {} : best ? { foot: best.foot } : { foot: top ? top.mm > 0 ? `Heaviest at ${top.time}, ${wet(top.mm, units.value)}` : `Some rain at ${top.time}` : `Dry, ${degrees(Math.min(...hoursOn(f, some[0]!).map((h) => h.temp)))} to ${degrees(Math.max(...hoursOn(f, some[0]!).map((h) => h.temp)))}` }) };
}
/** What's free on up to seven days, beside what isn't. */
export function freeShow(all: { d: DayView; busy: { from: number; to: number; title: string }[]; gaps: [number, number][] }[], c: Clock, brief?: string): Show {
  const some = all.slice(0, 7), known = some.map((x) => lightOf(c.zone, x.d.weather?.day)), any = known.find(Boolean) ?? SPRING, lo = Math.min(420, ...some.flatMap((x) => x.gaps.map((g) => g[0]))), hi = Math.max(1380, ...some.flatMap((x) => x.gaps.map((g) => g[1]))); let last = any;
  return { is: 'day', whole: true, from: lo, to: hi, ...(brief ? { brief } : {}), days: some.map((x, i) => { last = known[i] ?? last; return { name: named(x.d.date, c), ...last, ...nowOn(x.d.date, c), blocks: [...x.busy.map((b) => ({ from: b.from, to: b.to, title: b.title, is: 'busy' as const })), ...x.gaps.map(([from, to]) => ({ from, to, title: `${clockOf(from)} to ${clockOf(to)}`, is: 'free' as const }))].sort((a, b) => a.from - b.from) }; }) };
}
/** "Wednesday and Friday are the emptiest." */
export function emptiest(all: { d: DayView; gaps: [number, number][] }[], c: Clock): string {
  const room = all.map((x) => ({ day: x.d.date, n: x.gaps.reduce((n, [a, b]) => n + b - a, 0) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n), top = room[0]; if (!top) return 'You’ve no room at all.'; const like = room.filter((x) => x.n >= top.n - 30), say = (d: string) => { const s = dayShort(d, c.today); return s.charAt(0).toUpperCase() + s.slice(1); };
  return like.length === room.length && room.length > 2 ? 'You’ve about the same room every day.' : `${like.slice(0, 2).map((x) => say(x.day)).join(' and ')} ${like.length > 1 ? 'have' : 'has'} the most room.`;
}
