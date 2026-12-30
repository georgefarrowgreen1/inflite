// Their season, for the app to draw, as a way up: the race is the top, and what they've done is how far up they are (../screens/fitness/season.tsx). Two of the
// web's "what if"s can be tried at a press, by the same sums; the rest are its own page. Pure.
import type { Season, SeasonRace, Stretch } from '@inflite/contract';
import { addDays, cap, daysFrom } from '../parts/words.ts';
import { barsOf, comingIn, costSaid, figuresIn, mainNext, phaseSaid, racesAhead, wouldBe } from '../screens/fitness/season-words.ts';
import type { linesOf } from '../screens/fitness/week.ts';
import { list, quietly } from './bits.ts';
import { hillsOf } from './fit-bits.ts';
import { weekBars, yearLine } from './fitness-paper.ts';
import { acts, over, type Page } from './page-bits.ts';
import type { Act, Part, Row, Scene } from './paper.ts';

export type If = 'off' | 'ill';
export type Press = { is: 'race' | 'stretch'; id: string } | 'race' | 'away' | 'if' | 'real' | 'week';
export interface Asked { s: Season; /** what's being tried, and what it'd be once that's known */ trying: If | null; tried: { season: Season; says: string[] } | null; tryFailed?: string; week: ReturnType<typeof linesOf> | null; weekLost: boolean; race: { name: string; day: string } | null; today: string; online: boolean; busy: boolean; /** races have pages of their own */ owner: boolean; notes: Part[]; scene?: Scene; /** the app has the glass look (./here.ts) */ glass?: boolean; /** it's the new app: the way to the race is their own weeks, as hills */ whole?: boolean }

const part = (n: number) => Math.min(1, Math.max(0, Math.round(n * 100) / 100));
/** The race it's all for, or the next there is of any. */
const topOf = (s: Season): SeasonRace | null => mainNext(s) ?? racesAhead(s)[0] ?? null;
/** How far up they are, and how far they'd get. `done` is the time since they began on it, against all there is till the race: since the last one it was all for, or the first week that's known. `reach`
 *  is the top while it goes to plan, and short of it when InFlite says the race is sooner than their training would like. With something tried, it's how much of what they'd have gained by then is left. */
export function climbOf(s: Season, tried?: Season | null): Scene['climb'] {
  const r = topOf(s); if (!r) return undefined; const last = s.races.filter((x) => x.day < s.today && x.matters === 'main').at(-1)?.day, first = s.past[0]?.from ?? s.from, from = last && last > first ? last : first, done = part(daysFrom(from, s.today) / Math.max(1, daysFrom(from, r.day))), best = r.wants === 'time' ? .85 : 1;
  const then = tried?.races.find((x) => x.id === r.id); if (!then || then.fitness >= r.fitness) return { done, reach: Math.max(done, best) }; const gain = r.fitness - s.fitness, kept = gain > 3 ? part((then.fitness - s.fitness) / gain) : part(then.fitness / Math.max(1, r.fitness)); return { done, reach: part(Math.max(done, done + (best - done) * kept)) };
}

export function seasonPaper(a: Asked): { paper: Page; does: Record<string, Press> } {
  const { s } = a, does: Record<string, Press> = {}, row = (id: string, title: string, o: Partial<Row> = {}): Row => ({ id, title, ...o }), need = a.online && !a.busy ? {} : { off: true }, press = (id: string, label: string, p: Press, o: Partial<Act> = {}): Act => { does[id] = p; return { id, label, ...o }; };
  const top = topOf(s), now = a.trying && a.tried?.season || null, cost = now && costSaid(s, now), climb = climbOf(s, now); does.if = 'if';
  const what: Part[] = !top ? [] : [{ id: 'if', k: 'choose', label: 'What if?', items: [{ id: 'plan', label: 'It goes to plan' }, { id: 'off', label: 'Two weeks off' }, { id: 'ill', label: 'A week ill' }], on: a.trying ?? 'plan' },
    ...(!a.trying ? [] : now && a.tried ? [...list('then', [row('then', cost ?? now.say, { detail: a.tried.says.filter((x) => x !== cost).map((x) => /[.!?]$/.test(x) ? x : `${x}.`).join(' ') || undefined, glyph: a.trying === 'ill' ? 'ill' : 'trip' })]), { id: 'then:is', k: 'figures', items: wouldBe(s, now).map((x) => ({ label: cap(x.name), value: x.value, ...(x.was ? { detail: `Not ${x.was}` } : {}) })) } satisfies Part, ...(a.trying === 'off' ? acts('then:do', [press('real', a.busy ? 'Changing it' : 'Make it real', 'real', need)]) : [])]
      : quietly('then', !a.online ? 'Trying things needs a connection.' : a.tryFailed ?? 'Working it out.'))];
  const coming = comingIn(s).map(({ key, title, detail, day, race, stretch }) => row(`next:${key}`, title, { ...(detail ? { detail } : {}), ...(day ? { end: day } : {}), glyph: stretch ? stretch.kind === 'busy' ? 'clock' : stretch.kind === 'away' ? 'trip' : 'doctor' : 'flag', ...(race && a.owner ? { href: `/fitness/races/${encodeURIComponent(race.id)}` } : { acts: [press(`open:${key}`, race ? 'Look at it' : 'Change it', { is: race ? 'race' : 'stretch', id: key }, race ? need : {})] }) }));
  const week = !a.week ? a.weekLost ? list('week', [row('week', 'Your week couldn’t be opened', { glyph: 'cloud', tone: 'late', acts: [press('again:week', 'Try again', 'week')] })], { title: 'This week' }) : [] : ((): Part[] => { const b = barsOf(a.week, a.today, a.race); return [weekBars(b.days, a.today, a.glass), ...quietly('week:sum', [phaseSaid(s.weeks[0]), b.foot].filter(Boolean).map((x) => `${x}.`).join(' ')), ...(a.glass ? [] : acts('week:to', [{ id: 'week:open', label: 'Open your week', href: '/fitness/plan' }]))]; })();
  const year = yearLine(s, { title: 'Your year in fitness', now, glass: a.glass }), add = press('race', 'Add a race', 'race', need);
  const hills = a.whole ? hillsOf(s, { owner: a.owner, now }) : [];
  return { does, paper: {
    title: s.title, says: s.say, ...(a.whole ? { look: 'plain' as const } : over(a.scene && climb ? { ...a.scene, climb } : a.scene)), up: { href: '/fitness', label: 'Fitness' }, ...(a.glass && coming.length ? { acts: [{ ...add, glyph: 'plus' }] } : {}),
    parts: [...hills, ...a.notes.filter((x) => x.k === 'say'), ...(top && a.scene && !a.whole ? [{ id: 'peaks', k: 'peaks', top: top.name.length <= 24 ? top.name : 'Race day', you: 'You' } satisfies Part] : []), ...what, ...a.notes.filter((x) => x.k !== 'say'), ...(a.glass && !hills.length ? year : []),
      ...(coming.length ? list('coming', coming, { title: 'Coming up', end: press('away', 'I’ll be away', 'away', need) }) : list('coming', [row('coming', 'Nothing yet', { detail: 'Add a race and your plan builds to it. Say when you’re away and it goes round that.', glyph: 'flag', acts: [add, press('away', 'I’ll be away', 'away', need)] })], { title: 'Coming up' })), ...week,
      { id: 'figures', k: 'figures', items: figuresIn(s).map(({ value, name }) => { const [label, ...rest] = name.split(', '); return { label: cap(label!), value, ...(rest.length ? { detail: cap(rest.join(', ')) } : {}) }; }) },
      ...(a.glass ? [] : year),
      ...(a.online ? [] : quietly('needs', 'Changing your season needs a connection.')), ...(a.glass ? list('do', [row('plan', 'Your week', { glyph: 'calendar', href: '/fitness/plan' }), row('what-if', 'Try something else', { glyph: 'repeat', href: '/fitness/season/what-if' }), row('progress', 'Progress', { glyph: 'fitness', href: '/fitness/progress' })]) : acts('do', [...(coming.length ? [add] : []), { id: 'what-if', label: 'Try something else', href: '/fitness/season/what-if' }, { id: 'progress', label: 'Progress', href: '/fitness/progress' }]))],
  } };
}
/** What each of the two is, as it's asked: from tomorrow, or since this morning. */
export const askOf = (is: If, today: string): Omit<Stretch, 'id' | 'revision'> => is === 'off' ? { kind: 'away', from: addDays(today, 1), to: addDays(today, 14), share: 0 } : { kind: 'ill', from: today, to: addDays(today, 6) };
