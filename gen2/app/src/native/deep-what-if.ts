// What if, for the app to draw from 14 on (../screens/fitness/what-if.tsx): their fitness to race day as the plan has it, and in front of that as it'd be. What's asked, and every word of what it'd come to, is the web's own. Pure.
import type { Matters, Race, Season, Stretch } from '@inflite/contract';
import { addDays, cap, dateName, daysFrom, isDay, monthName, weekdayName } from '../parts/words.ts';
import { KINDS } from '../screens/fitness/plan-draft.ts';
import type { Ask, Tried } from '../screens/fitness/reads.ts';
import { ILLS, MATTERS, illOf, likelyDay, mainNext, racesAhead, alongIn, weeksIn, wouldBe, wrongDays, type Ill, type Off } from '../screens/fitness/season-words.ts';
import { mondayOf } from '../screens/fitness/week.ts';
import { list, quietly } from './bits.ts';
import { shareOf, tell, weekOf } from './deep-bits.ts';
import { acts, type Page } from './page-bits.ts';
import type { Part } from './paper.ts';
import type { Deep, DeepStop } from './parts-deep.ts';

export const DO = [{ id: 'lose', label: 'Lose a week' }, { id: 'away', label: 'Away' }, { id: 'more', label: 'More time' }, { id: 'ill', label: 'I’m ill' }, { id: 'race', label: 'A race' }] as const;
export type What = typeof DO[number]['id'];
/** What's being tried, all of it kept as they go from one to another. */
export interface Trying { is: What; /** the week that's lost, or the days away */ from: string; to: string; /** whether they'd train while they're away */ share: '0' | '.4'; ill: Ill; name: string; kind: Race['kind']; day: string; matters: Matters }
export type Press = 'is' | 'real' | 'again' | { turn: 1 | -1 } | { set: 'from' | 'to' | 'share' | 'ill' | 'name' | 'kind' | 'day' | 'matters' };
export const firstTry = (s: Season, today: string, is: What = 'lose'): Trying => ({ is, from: addDays(mondayOf(today), 14), to: addDays(mondayOf(today), 20), share: '0', ill: 'cold', name: '', kind: 'sportive', day: likelyDay(s), matters: 'main' });
/** What InFlite's asked, or what's wrong with it. `had`: they've said they're ill already, so it's that one that's tried. */
export function askedOf(t: Trying, today: string, s?: Season, had?: Stretch | null): { ask: Ask | null; wrong: { day?: string; from?: string; to?: string }; off?: Off } {
  if (t.is === 'more') return { ask: { do: 'day' }, wrong: {} }; if (t.is === 'ill') { const off = illOf(t.ill, had?.from ?? today, today); return { ask: { do: 'break', ...off.stretch }, wrong: {}, off }; }
  if (t.is === 'race') { const day = !isDay(t.day) ? 'Choose its day.' : t.day < today ? 'Choose a day that’s still to come.' : s && t.day > s.to ? 'Choose a day in the next ten months.' : undefined; return { ask: day ? null : { do: 'race', name: t.name.trim() || 'A new race', kind: t.kind, day: t.day, matters: t.matters }, wrong: day ? { day } : {} }; }
  const wrong = t.is === 'away' ? wrongDays(t.from, t.to, today) : {}; return { ask: wrong.from || wrong.to ? null : { do: 'break', kind: 'away', from: t.from, to: t.to, share: t.is === 'away' ? Number(t.share) : 0 }, wrong };
}
export interface Shown { was: Season; ask: Trying; of: Tried | null; /** it's of what's asked now */ ready: boolean; error: { message: string } | null; online: boolean; busy: boolean; today: string; had?: Stretch | null; notes: Part[] }
const IFS: Record<What, string> = { lose: 'If you lose it', away: 'If you’re away', more: 'With one more day', ill: 'If you’re ill', race: 'With it in' }, REAL: Record<What, string> = { lose: 'Say I’m away that week', away: 'Say I’m away then', more: 'Make it real', ill: 'Change my plan', race: 'Put it in my season' };
/** How high a line is there, between the two it's between. */
function heightAt(line: { at: number; value: number }[], at: number): number { const i = line.findIndex((p) => p.at >= at), b = line[i < 0 ? line.length - 1 : i]!, a = line[i - 1]; return !a || i < 0 || b.at === a.at ? b.value : a.value + (b.value - a.value) * (at - a.at) / (b.at - a.at); }

function hillsPart(a: Shown, off: Off | undefined): Deep {
  const { was, of, ask: t, today } = a, now = of?.season ?? was, race = (t.is === 'race' ? now.races.find((r) => r.id === 'new') : undefined) ?? mainNext(now, today) ?? racesAhead(now, today)[0], last = race && race.day <= now.to ? race.day : addDays(today, 91), from = alongIn(now, today), end = Math.max(from + .001, alongIn(now, last)), x = (at: number) => Math.round(Math.min(1, Math.max(0, (at - from) / (end - from))) * 1e4) / 1e4, old = weeksIn(was);
  const all = weeksIn(now).filter((w) => w.at >= from - 1e-9 && w.at <= end + 1e-9).map((w) => ({ ...w, was: heightAt(old, w.at) })), on = all.findLast((w) => race && w.title === race.name) ?? all.at(-1)!, its = all.slice(0, all.indexOf(on) + 1), top = Math.max(...its.flatMap((w) => [w.value, w.was])), least = Math.min(...its.flatMap((w) => [w.value, w.was])), high = Math.ceil(top + 2), low = Math.max(0, Math.floor(least - Math.max(3, (top - least) * .35)));
  const stops = its.map((w, i): DeepStop => { const a_ = Math.round(w.was), b = Math.round(w.value), atEnd = i === its.length - 1, name = i ? w.title : 'Now'; return { id: String(i), at: atEnd ? 1 : x(w.at), values: [shareOf(w.was - low, high - low), shareOf((of ? w.value : w.was) - low, high - low)], figs: of ? [String(a_), String(b)] : [String(a_)], top: of ? String(b) : String(a_), ...(atEnd ? {} : { title: name, text: i ? w.detail : `Fitness ${b} this morning.` }), said: `${name}. ${a_} with your plan${of ? `, ${b} ${IFS[t.is].charAt(0).toLowerCase()}${IFS[t.is].slice(1)}` : ''}` }; });
  const by = Math.round(on.was) - Math.round(on.value), when = race ? 'on the day' : 'in three months', fresh = !!race && race.id === 'new', day = race ? `${race.name} is ${weekdayName(race.day)} ${dateName(race.day, today)}.` : '', span = t.is === 'lose' || t.is === 'away' ? { from: x(alongIn(now, t.from)), to: x(alongIn(now, addDays(t.to, 1))), label: t.is === 'lose' ? weekOf(t.from, today) : 'Away' } : null;
  const title = !of ? was.title : off?.open ? off.title : fresh ? `About ${race!.fitness} on the day` : by ? `${Math.abs(by)} ${by > 0 ? 'less' : 'more'} ${when}` : `The same ${when}`, text = !of ? was.say : off?.open ? off.detail : [day, `${now.title.replace(/\.$/, '')}.`].filter(Boolean).join(' ');
  return { mark: 'hills', name: `Your fitness to ${race ? race.name : 'three months from now'}`, inks: [.33, 1], stops, rest: stops.at(-1)!.id, axis: [{ at: 0, label: 'Now' }, { at: 1, label: race ? fresh ? 'The day' : 'Race day' : cap(monthName(last)) }], figs: [{ id: 'plan', label: 'With your plan', ink: .33, part: 0 }, ...(of ? [{ id: 'then', label: IFS[t.is], ink: 1, part: 1 }] : [])], title, text, ...(span && span.to > span.from ? { spans: [span] } : {}), scale: { low, high, unit: 'fitness' },
    ...(t.is === 'lose' ? { turn: { label: weekOf(t.from, today), ...(t.from > mondayOf(today) ? { before: { id: 'turn:-1', label: 'The week before' } } : {}), ...(addDays(t.from, 7) < (race?.day ?? addDays(was.to, -14)) ? { after: { id: 'turn:1', label: 'The week after' } } : {}) } } : {}) };
}

export function whatIfPaper(a: Shown): { paper: Page; does: Record<string, Press> } {
  const { ask: t, of, today } = a, { wrong, off } = askedOf(t, today, a.was, a.had), hills = hillsPart(a, off), does: Record<string, Press> = { what: 'is', real: 'real' }; if (hills.turn?.before) does['turn:-1'] = { turn: -1 }; if (hills.turn?.after) does['turn:1'] = { turn: 1 };
  const date = (id: 'from' | 'to' | 'day', label: string, value: string, error?: string): Part => { does[id] = { set: id }; return { id, k: 'input', kind: 'date', label, value, min: today, ...(error ? { error } : {}) }; }, pick = (id: string, set: 'share' | 'ill' | 'matters', label: string, on: string, items: readonly { id: string; label: string }[]): Part => { does[id] = { set }; return { id, k: 'choose', label, title: label, on, items: [...items] }; };
  const fields: Part[] = t.is === 'away' ? [date('from', 'From', t.from, wrong.from), date('to', 'Until', t.to, wrong.to), pick('share', 'share', 'Would you train?', t.share, [{ id: '0', label: 'No' }, { id: '.4', label: 'A little' }])] : t.is === 'ill' ? [pick('illness', 'ill', 'What is it?', t.ill, ILLS.map((i) => ({ id: i.value, label: i.label })))]
    : t.is === 'race' ? [date('day', 'Day', t.day, wrong.day), { id: 'name', k: 'input', kind: 'text', label: 'What’s it called?', value: t.name, most: 80, holds: 'A new race' }, { id: 'kind', k: 'pick', label: 'What sort is it?', on: t.kind, items: KINDS.map((k) => ({ id: k.value, label: k.label })) }, pick('matters', 'matters', 'How much does it matter?', t.matters, MATTERS.map((m) => ({ id: m.value, label: m.label })))] : []; if (t.is === 'race') { does.name = { set: 'name' }; does.kind = { set: 'kind' }; }
  const facts = of && !off?.open ? wouldBe(a.was, of.season) : [], busy = a.busy || !a.ready || !a.online;
  return { does, paper: { title: 'What if?', look: 'plain', up: { href: '/fitness/season', label: 'Season' }, parts: [...a.notes, { id: 'what', k: 'choose', label: 'What if', on: t.is, items: [...DO] }, { id: 'hills', k: 'deep', ...hills }, ...fields, ...(off && !off.open ? [tell('care', off.title, { text: [off.detail, off.care].filter(Boolean).join(' '), small: true })] : off ? [tell('care', 'While it lasts', { text: off.care, small: true })] : []),
    ...(facts.length ? [{ id: 'then', k: 'deepFacts', items: facts.map((f, i) => ({ id: String(i), value: f.value, label: f.name, ...(f.was ? { text: `${f.was} with your plan` } : {}) })) } satisfies Part] : []), ...(of?.says.length ? [tell('moves', 'What else it moves', { text: `${of.says.map((s) => s.replace(/\.$/, '')).join('. ')}.`, small: true })] : []),
    ...(a.error ? list('wrong', [{ id: 'wrong:is', title: a.error.message, glyph: 'cloud', tone: 'late' }]) : []), ...quietly('needs', !a.online && 'Trying things needs a connection.'), ...acts('do', [{ id: 'keep', label: 'Keep my plan', href: '/fitness/season' }, { id: 'real', label: a.busy ? 'Changing it' : REAL[t.is], kind: 'go', ...(busy ? { off: true } : {}) }])] } };
}
/** How many weeks on they've turned to. */
export const turnedTo = (t: Trying, by: number, today: string): Trying => { const from = addDays(t.from, by * 7), now = mondayOf(today); return daysFrom(now, from) < 0 ? t : { ...t, from, to: addDays(from, 6) }; };
