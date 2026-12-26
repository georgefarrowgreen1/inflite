// What's changed in the forecast since about this time yesterday, when it's enough to change someone's plans. Pure.
import type { AnswerOf } from '@inflite/contract';
import { cap, dayName, weekdayName } from '../views/say.ts';
import { addDays, dayAt, daysFrom, timeAt } from '../views/when.ts';
import { tenth, type Forecast, type Then } from './forecast.ts';
import { chanceOf, fallen, warmth, type Reads } from './units.ts';

/** How far each has to move for a day to be worth saying: °C on its high, points on its chance of rain, and mm of it. */
export const ENOUGH = { high: 2, chance: 30, mm: 5 };
export function changedSince(then: Then, f: Pick<Forecast, 'days' | 'zone' | 'plain'>, now: number, o: Reads): AnswerOf<'weather.more'>['changed'] {
  // (further off than a week a forecast changes every day, which is no news)
  const today = dayAt(f.zone, now), from = dayAt(f.zone, then.at), all = f.days.filter((d) => d.date >= today && d.date < addDays(today, 7)).flatMap((d) => {
    const had = then.days.find((x) => x.date === d.date); if (!had) return []; const plain = f.plain?.[d.date], was = plain === undefined ? had : { ...had, high: tenth(had.high + d.high - plain) }; // (how it was is put right by as much as how it is, or that would be news)
    const warm = tenth(d.high - was.high), chance = d.chance === undefined || was.chance === undefined ? 0 : d.chance - was.chance, mm = tenth(d.mm - was.mm);
    const by = { high: Math.abs(warm) / ENOUGH.high, chance: Math.abs(chance) / ENOUGH.chance, mm: Math.abs(mm) / ENOUGH.mm }, most = Math.max(by.high, by.chance, by.mm); if (most < 1) return [];
    const [word, now, before, up] = by.chance === most ? [chance < 0 ? 'drier' : 'wetter', `${chanceOf(d.chance!)} of rain`, `${Math.round(was.chance!)}%`, chance > 0] as const : by.mm === most ? [mm < 0 ? 'drier' : 'wetter', d.mm < .1 ? 'no rain' : `${fallen(d.mm, o)} of rain`, fallen(was.mm, o), mm > 0] as const : [warm > 0 ? 'warmer' : 'colder', `a high of ${warmth(d.high, o)}`, warmth(was.high, o), warm > 0] as const;
    return [{ most, word, date: d.date, say: `${cap(word)}: ${now}, ${up ? 'up' : 'down'} from ${before}.` }];
  }).sort((a, b) => b.most - a.most || a.date.localeCompare(b.date)).slice(0, 3), top = all[0]; if (!top) return null;
  const since = from === today ? Number(timeAt(f.zone, then.at).slice(0, 2)) < 12 ? 'this morning' : 'earlier today' : daysFrom(from, today) === 1 ? 'yesterday' : weekdayName(from);
  return { since, say: `Since ${since}: ${dayName(top.date, today)} looks ${top.word}.`, days: all.map(({ date, say }) => ({ date, say })) };
}
