// What Fitness's own pages in the new app have in common: the season as hills, a session as its blocks. The web's own sums and words. Pure.
import type { Season, SeasonWeek, Workout } from '@inflite/contract';
import type { Used } from '@inflite/fit';
import { minutesSaid, minutesShort } from '@inflite/ui/more/written.ts';
import { shapeSaid } from '../parts/day-pictures.ts';
import { drawnOf, levelsFor } from '../parts/fit/workout.ts';
import { addDays, cap, dateName, dayShort, daysFrom } from '../parts/words.ts';
import { phaseSaid, pictureSaid } from '../screens/fitness/season-words.ts';
import type { Part } from './paper.ts';

const two = (n: number) => Math.round(n * 100) / 100;
/** How far a week is from this one, as somebody says it. */
export const weekName = (from: string, now: string, today: string): string => { const n = Math.round(daysFrom(now, from) / 7); return n === 0 ? 'This week' : n === -1 ? 'Last week' : n === 1 ? 'Next week' : n < 0 && n >= -8 ? `${-n} weeks ago` : n > 0 && n <= 8 ? `In ${n} weeks` : `Week of ${dateName(from, today)}`; };
/** A week to each, as high as its training is: what's been, this one, and what's still to come. `now` is the season with something tried, which what's to come is drawn from while there is one. A race is on the week it's in. */
export function hillsOf(s: Season, o: { owner: boolean; now?: Season | null; /** where the week they're in leads */ href?: string }): Part[] {
  const here = s.weeks[0]; if (!here || s.past.length + s.weeks.length < 3) return [];
  const next = s.weeks.map((w): SeasonWeek => o.now?.weeks.find((x) => x.from === w.from) ?? w), races = (o.now ?? s).races, most = Math.max(1, ...s.past.map((w) => w.load), ...s.weeks.map((w) => w.load), ...next.map((w) => w.load)), part = (load: number) => two(Math.min(1, load / most)), long = (n: number) => n > 0 ? minutesShort(n) : 'Rest';
  const past = s.past.map((w) => ({ label: weekName(w.from, here.from, s.today), value: long(w.minutes), detail: `Load ${w.load}`, part: part(w.load) }));
  const ahead = next.map((w, i) => {
    const end = addDays(w.from, 6), race = races.find((r) => r.day >= w.from && r.day <= end && (i > 0 || r.day >= s.today)), phase = phaseSaid(w), name = weekName(w.from, here.from, s.today), to = race && o.owner && race.id !== 'new' ? `/fitness/races/${encodeURIComponent(race.id)}` : !i ? o.href : undefined;
    return { label: race && i ? race.name : name, value: race && i ? cap(dayShort(race.day, s.today)) : long(w.minutes), ...(phase ? { detail: phase } : {}), part: part(w.load), ...(i ? { ahead: true } : {}), ...(race ? { flag: race.name } : {}), ...(to ? { href: to } : {}) };
  });
  return [{ id: 'hills', k: 'hills', title: s.title, detail: (o.now ?? s).say, says: pictureSaid(s), on: past.length, items: [...past, ...ahead] }];
}
/** What a session's made of, with how hard each part is against its hardest. Nothing for one that's only a name and a length. */
export function blocksOf(w: Pick<Workout, 'name' | 'sport' | 'steps'>, n: Used): Part[] {
  const steps = drawnOf(w, n), names = levelsFor(w.sport), hard = Math.max(.01, ...steps.map((s) => (s.from + s.to) / 2)); if (!steps.length) return [];
  return [{ id: 'blocks', k: 'blocks', says: shapeSaid(w.name, '', steps, names), items: steps.map((s) => ({ wide: two(s.minutes), high: two(Math.max(.1, (s.from + s.to) / 2 / hard)), zone: s.level, label: [s.open ? 'As you like' : names[s.level] ?? `Zone ${s.level}`, s.minutes < 1 ? `${Math.round(s.minutes * 60)} sec` : minutesSaid(Math.round(s.minutes))].join(', ') })) }];
}
