// Shape: how fit they are against how tired, over eight weeks, six months and a year, and what's to come where they've a plan. What's been is a day's own two figures wherever it's drawn, and
// today's are the ones every other page says. What's to come is the plan's days over eight weeks and the season's weeks over the other two: those two are reckoned differently, so they're never joined. Pure.
import type { Fitness, Season } from '@inflite/contract';
import { addDays, dateName, daysFrom, monthName } from '../parts/words.ts';
import { mainNext } from '../screens/fitness/season-words.ts';
import { formSaid, signed, unsaid } from '../screens/fitness/week.ts';
import type { Load } from '../screens/fitness/says.ts';
import type { FitsAsk, FitsMade } from './fits-paper.ts';
import type { FitsShape, FitsSpan } from './parts-fits.ts';

/** Whether there's a plan they've made, and enough known to go by: only then is anything that's still to come drawn, on any of the seven. `season.get` always answers with weeks, plan or not. */
export const agreed = (f: Fitness, season: Season | null): boolean => f.settings.plan.is !== 'none' && !!season && !season.guessed;

/** A place on the lines. `tired` is null where nobody has said */ interface Place { day: string; fit: number; tired: number | null }
const FEW = 6, /** the most there is room for past today */ AHEAD = 180, one = (n: number) => Math.round(n * 10) / 10, three = (n: number) => Math.round(n * 1000) / 1000, whole = (n: number | null) => n === null ? '' : String(Math.round(n));
/** How they stand, as a fact: what suits today is All's to say. */
function stands(form: number): string { const { word, say } = formSaid(form); return word === 'Fresh' ? 'You’re rested.' : word === 'Steady' ? 'You’re neither fresh nor tired.' : say; }
const COLOURS = 'Pink is when you’re more tired than fit, and blue is when you’re fresh.';

export function shapeOf(o: FitsAsk): FitsMade {
  const { f, today } = o.a, x = f.form, base = { id: 'shape', k: 'fitsShape' as const, label: 'Shape' }, made = (part: FitsMade['part']): FitsMade => ({ part, does: {} });
  if (!x || x.of < FEW) return made({ ...base, says: 'Shape, not known yet', none: { title: 'Not enough to go on yet', text: 'It’s here once there’s a little more to go by.' } });
  // (they're as they were on the day that was reckoned: with no connection for some days it isn't today, and nothing's known of any since)
  const as = x.on < today ? x.on : today;
  // (each day once, whichever answer it's from; and none from before they began)
  const by = new Map<string, Load>([...o.year?.days ?? [], ...o.six?.days ?? []].filter((d) => d.day < as && (!f.first || d.day >= f.first)).map((d) => [d.day, d])), load = o.six?.days.find((d) => d.day === as)?.load ?? o.year?.days.find((d) => d.day === as)?.load ?? 0; if (!by.size) return made({ ...base, says: 'Shape, not here yet', waits: true });
  const first = [...by.keys()].reduce((a, b) => a < b ? a : b), now: Place = { day: as, fit: x.fitness, tired: x.fatigue }, was = (day: string): Place[] => { const d = by.get(day); return d ? [{ day, fit: one(d.fitness), tired: one(d.fatigue) }] : []; };
  const on = agreed(f, o.season), days: Place[] = on ? (o.six?.ahead ?? []).filter((d) => d.day > today).map((d) => ({ day: d.day, fit: one(d.fitness), tired: one(d.fatigue) })) : [], weeks: (Place & { from: string })[] = on ? o.season!.weeks.map((w) => ({ from: w.from, day: addDays(w.from, 6), fit: w.fitness, tired: w.fatigue ?? null })).filter((w) => w.day > today) : [], race = on ? mainNext(o.season!, today) : null;
  /** Back from then by so many days at a time; or, where they began since, from the day they did. */
  const back = (long: number, each: number): Place[] => { const from = addDays(as, -long), out = Array.from({ length: long / each }, (_, i) => addDays(from, i * each)).flatMap(was); return first > from && first < (out[0]?.day ?? as) ? [...was(first), ...out] : out; };
  // (with nothing to come, the length is filled with what's been, as far as that's in)
  const eight = days.length || !o.year ? 41 : 56, half = weeks.length ? 126 : 182, spans = [spanFor('8w', back(eight, 1), days), ...(o.year ? [spanFor('6m', back(half, 7), weeks.slice(0, 8)), spanFor('1y', back(357, 7), (race ? weeks.filter((w) => w.from <= race.day) : weeks.slice(0, 12)).slice(0, AHEAD))] : [])].filter((s) => !!s);
  if (!spans.length) return made({ ...base, says: 'Shape, not here yet', waits: true });
  // (one that would only be the one before it again says nothing more)
  const shown = spans.filter((s, i) => !i || s.at[0] !== spans[i - 1]!.at[0] || s.at.at(-1) !== spans[i - 1]!.at.at(-1));
  return made({ ...base, says: `Shape, fitness ${x.fitness}, tired ${x.fatigue}${as < today ? `, on ${dateName(as, today)}` : ''}`, got: { names: ['Fitness', 'Tired'], spans: shown } satisfies FitsShape, parts: [{ id: 'shape:to', k: 'list', rows: [{ id: 'shape:progress', title: 'Progress', glyph: 'fitness', href: '/fitness/progress' }, { id: 'shape:season', title: 'Your season', glyph: 'flag', href: '/fitness/season' }] }] });

  function spanFor(id: FitsSpan['id'], been: Place[], to: Place[]): FitsSpan | null {
    const all = [...been, now, ...to], start = been[0]; if (!start) return null; const last = all.at(-1)!, long = daysFrom(start.day, last.day), at = been.length, daily = id === '8w', a = Math.round(start.fit), up = x!.fitness - a, gone = daysFrom(start.day, as), day = (d: string) => d === today ? 'Today' : dateName(d, today);
    // (a month they're still in is no month to be fitter than)
    const year = id === '1y' && gone > 340, month = start.day.slice(0, 7) !== as.slice(0, 7), then = month ? `in ${monthName(start.day)}` : `on ${dateName(start.day, today)}`, since = month ? `since ${monthName(start.day)}` : `since ${dateName(start.day, today)}`, ago = year ? 'a year ago' : then, come = to.length > 0, end = `${daily ? '' : 'About '}${whole(last.fit)}`;
    const change = up ? `${up > 0 ? 'up' : 'down'} ${Math.abs(up)} ${year ? 'in a year' : `since ${dateName(start.day, today)}`}` : `the same as ${year ? 'a year ago' : `on ${dateName(start.day, today)}`}`;
    return {
      id, label: { '8w': '8 weeks', '6m': '6 months', '1y': 'Year' }[id], title: up > 0 ? `Fitter than ${ago}` : up < 0 ? `Less fit than ${ago}` : `As fit as ${ago}`, ...(daily ? { text: [as < today ? `As it was on ${dateName(as, today)}.` : stands(x!.form), COLOURS, x!.said < x!.of && unsaid(x!.said, x!.of)].filter(Boolean).join(' ') } : {}), ...(come ? { later: daily ? 'If you keep to your plan' : 'About, by the end of that week' } : {}),
      figures: [{ value: signed(up), label: year ? 'in a year' : since }, ...(come ? [{ value: end, label: `on ${day(last.day)}` }] : [])], says: `Fitness ${x!.fitness}${as < today ? ` on ${dateName(as, today)}` : ''}, ${change}.${daily ? ` Tired ${x!.fatigue}.` : ''}${come ? ` ${end} ${daily ? 'on' : 'by'} ${day(last.day)}${daily ? ' if you keep to your plan' : ''}` : ''}`.replace(/\.$/, ''),
      now: at, x: all.map((p) => three(daysFrom(start.day, p.day) / long)), fit: all.map((p) => p.fit), tired: all.map((p) => p.tired), at: all.map((p) => day(p.day)), said: all.map((p) => [whole(p.fit), whole(p.tired)]), ends: [day(start.day), day(last.day)], ...(daily ? { did: [...been.map((p) => didSaid(by.get(p.day)!.load)), didSaid(load)] } : {}),
    };
  }
}
/** What was done on a day, as the land under the front has it. */
const didSaid = (load: number): string => load ? `Load ${Math.round(load)}` : 'Nothing recorded';
