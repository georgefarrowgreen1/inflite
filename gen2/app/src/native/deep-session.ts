// One session, for the app to draw from 14 on (../screens/fitness/session.tsx): its own shape as the picture, each part of it said as a finger comes to it, then what it comes to, why it's there and everything it asks of them. The words and the sums are the web's. Pure.
import type { AnswerOf, Fitness, Session as Planned } from '@inflite/contract';
import { flatten, timed } from '@inflite/fit';
import { minutesShort, zoneOf } from '@inflite/ui/more/written.ts';
import { drawnOf, hardSaid, levelsFor, readOf, usedOf, zonesFor, type Used } from '../parts/fit/workout.ts';
import { cap, dayName, timeAt } from '../parts/words.ts';
import { few } from '../screens/fitness/says.ts';
import { eating, kilojoules, zoneMinutes } from '../screens/fitness/week.ts';
import { list } from './bits.ts';
import { INK, shareOf, tell, timeHeard, timeShown } from './deep-bits.ts';
import { acts, type Page } from './page-bits.ts';
import type { Act, Part } from './paper.ts';
import { STOPS, type DeepFacts, type DeepInk, type DeepParts, type DeepStop } from './parts-deep.ts';
import { groupsOf } from './workout-paper.ts';

/** Its route: what it's called and where it goes, or how to give it one. `gone`: it had one that isn't here any more. `may`: it's theirs to change. */
export interface ItsRoute { title: string | null; says: string; line?: string; href: string | null; may: boolean; gone: boolean }
export type Press = { menu: number } | { put: string } | 'send' | 'pick';
type DeepFact = DeepFacts['items'][number];
export interface Shown {
  s: Planned; numbers: Fitness['numbers'] | undefined; /** their numbers are in, so that one that's missing is missing */ known: boolean; best: AnswerOf<'session.get'>['best'] | null; today: string; now: number; zone: string; /** it was changed with no connection, and hasn't gone yet */ waits: boolean;
  /** the web's own menu of it (change.tsx, menuOf) */ menu: { label: string; href?: string }[]; start: { label: string; href: string } | null; /** how sending it is said, or nothing where it can't be */ send: string | null;
  /** heavy strength goes well after it, this week */ after: boolean; /** Astra's the older one still, which has a plan of its own */ older: boolean; route: ItsRoute | null; notes: Part[];
}
const STATES = { done: 'Done', reduced: 'Done, and cut short', skipped: 'Skipped', missed: 'Not done', planned: '' } as const;
/** Each of the seven by its place on the one scale of colour: what's talked through is blue, and what can't be held for long is gold. */
const INKS: Record<number, DeepInk> = { 1: INK.easy, 2: INK.easy, 3: INK.middle, 4: INK.heart, 5: INK.hard, 6: INK.hard, 7: INK.gold }; export const inkOfLevel = (level: number | undefined): DeepInk => INKS[level ?? 1] ?? INK.easy;
const NTH = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'], nth = (n: number, of: number) => NTH[n] ? `${NTH[n]} of ${few(of)}` : `${n} of ${of}`, NAMED = { warmup: 'Warm up', work: 'Hard', steady: 'Steady', rest: 'Easy', cooldown: 'Cool down', free: 'As you like' } as const;
/** “125 to 188 W”, and only the one where it stays as it is. */
const between = (a: string, b: string) => a === b ? a : `${a.replace(/ ?(W|a km|a mile|for 100 m|%)$/, '')} to ${b}`;
/** “for 4 minutes”, with the seconds of one that's short. */
const lasts = (secs: number) => secs < 90 ? `${Math.round(secs)} seconds` : secs % 60 && secs < 600 ? `${Math.floor(secs / 60)} min ${Math.round(secs % 60)} s` : timeHeard(secs / 60);

/** The same, short enough to go beside a figure: “4 min”, “45 s”, “2 min 30”. */
const brief = (secs: number) => secs < 90 ? `${Math.round(secs)} s` : secs < 600 && Math.round(secs % 60) ? `${Math.floor(secs / 60)} min ${Math.round(secs % 60)}` : timeShown(secs / 60);
/** What's left of one as a finger goes through it: each minute of it, or as many as there's anything to tell apart. */
const leftOf = (secs: number): string[] => { const n = Math.min(30, Math.round(secs / 60)); return n < 2 ? [] : Array.from({ length: n }, (_, i) => `${timeShown(Math.round(secs * (1 - i / n) / 60))} left`); };

/** What it is, in a line that's always so: how many hard ones there are and how long, or that there are none. */
function shortly(steps: { kind: string; secs: number; from: number; to: number }[], level: (share: number) => number): string {
  const hard = steps.filter((s) => s.kind === 'work'), one = hard[0]?.secs ?? 0, all = hard.reduce((n, s) => n + s.secs, 0); if (!hard.length) { const top = Math.max(0, ...steps.map((s) => level((s.from + s.to) / 2))); return steps.every((s) => s.kind === 'free') ? 'However you like' : top <= 2 ? 'Easy, all the way' : 'Steady, all the way'; }
  const word = Math.max(...hard.map((s) => level((s.from + s.to) / 2))) > 3 ? ', hard' : ''; return hard.length > 1 && hard.every((s) => Math.abs(s.secs - one) < 2) ? `${cap(few(hard.length))} times ${lasts(one)}${word}` : `${cap(lasts(all))}${word || ' of work'}${hard.length > 1 ? ', in all' : ''}`;
}
/** Its shape as the picture. Null where it hasn't one. It's used by whatever else draws a session (./deep-write.ts). */
export function shapeOf(w: Planned['workout'], n: Used, o: { why?: string; about?: string; facts?: DeepFact[]; /** it isn't to come: nothing's left of it. “done”: it's what they did */ over?: 'done' | 'not' } = {}): Extract<DeepParts, { k: 'deep' }> | null {
  const { sport } = w, steps = flatten(timed(w, n)).filter((s) => s.secs > 0); if (sport === 'strength' || !steps.length || steps.length >= STOPS) return null; const drawn = drawnOf(w, n), whole = steps.reduce((t, s) => t + s.secs, 0), top = Math.max(1.15, ...steps.flatMap((s) => [s.from, s.to]).map((x) => x / .9)), hard = steps.filter((s) => s.kind === 'work').length, known = sport === 'ride' && !!n.ftp, zones = zonesFor(sport); let been = 0, nr = 0;
  const stops = steps.map((s, i): DeepStop => {
    const at = been / whole, wide = s.secs / whole; been += s.secs; const free = s.kind === 'free', work = s.kind === 'work' && hard > 1, name = work ? nth(++nr, hard) : s.name || NAMED[s.kind], fig = free || !s.from && !s.to ? '' : between(hardSaid(sport, s.from, n), hardSaid(sport, s.to, n)), long = lasts(s.secs), left = fig && !o.over ? leftOf(s.secs) : [], cad = s.cad && `${s.cad[0]} to ${s.cad[1]} rpm`, zone = levelsFor(sport)[drawn[i]!.level];
    return { id: String(i), at: Math.floor(at * 1e5) / 1e5, wide: Math.max(.0002, Math.floor((wide - .0015) * 1e5) / 1e5), ink: free ? INK.easy : inkOfLevel(drawn[i]!.level), values: [shareOf(free && !s.from ? .5 : s.from, top), shareOf(free && !s.to ? .5 : s.to, top)], figs: [fig || long], ...(fig ? { beside: `${o.over === 'done' ? 'for ' : ''}${brief(s.secs)}` } : {}), ...(left.length ? { left } : {}), ...(steps.length > 1 ? { top: name } : {}),
      title: work && s.name ? s.name : name, text: s.note ?? ([free ? 'However you feel' : zone, cad].filter(Boolean).join(', ') || long), said: `${name}, ${long}${fig ? ` at ${fig}` : ''}${cad ? `, ${cad}` : ''}` };
  });
  const rest = Math.max(0, steps.findIndex((s) => s.kind === 'work')); { const { title: _, text: __, ...at } = stops[rest]!; stops[rest] = at; }
  return { id: 'shape', k: 'deep', mark: 'blocks', name: `${w.name}, in ${steps.length === 1 ? 'one part' : `${few(steps.length)} parts`}`, inks: [], stops, rest: String(rest), tall: 290, axis: [], big: true, figs: [{ id: 'asks', label: hard > 1 ? 'Each effort' : 'What it asks', ink: stops[rest]!.ink! }], ...(o.facts?.length ? { facts: o.facts } : {}), ...(o.why ? { title: 'Why', text: o.why } : { title: shortly(steps, (x) => zoneOf(x, zones)), ...(o.about ? { text: o.about } : {}) }), scale: { low: 0, high: known ? Math.round(top * n.ftp!) : Math.round(top * 100), unit: known ? 'watts' : '%' } };
}
/** How long each of the zones has of it, as one bar. */
export function zonesPart(w: Planned['workout'], n: Used): DeepParts[] {
  const drawn = drawnOf(w, n), all = drawn.reduce((t, x) => t + x.minutes, 0), its = [...zoneMinutes(drawn, (x) => zoneOf(x, zonesFor(w.sport)))], free = drawn.reduce((t, x) => t + (x.open ? x.minutes : 0), 0), names = levelsFor(w.sport), level = (z: number) => zonesFor(w.sport).length === 5 ? [1, 2, 3, 5, 7][z - 1]! : z; if (w.sport === 'strength' || !all || its.length + (free > 0 ? 1 : 0) < 2) return [];
  return [{ id: 'zones', k: 'deepSplit', title: 'Time in each zone', items: [...its.map(([z, m]) => ({ id: `z${z}`, part: shareOf(m, all), ink: inkOfLevel(level(z)), value: minutesShort(Math.max(1, Math.round(m))), label: names[level(z) as 1] ?? `Zone ${z}` })), ...(free > 0 ? [{ id: 'free', part: shareOf(free, all), value: minutesShort(Math.round(free)), label: 'as you like' }] : [])] }];
}
/** What's under “A route for it”. */
function routePart(r: ItsRoute | null, id: string): { parts: Part[]; does: Record<string, Press> } {
  if (!r || !r.title && !r.may && !r.gone) return { parts: [], does: {} }; const ways: Act[] = r.may ? [{ id: 'route:plan', label: r.title ? 'Plan another' : 'Plan a route for it', glyph: 'route', href: `/fitness/routes/new?for=${encodeURIComponent(id)}` }, { id: 'route:pick', label: r.title ? 'Use a different one' : 'Use one you have' }] : [];
  return { does: r.may ? { 'route:pick': 'pick' } : {}, parts: r.title ? [...(r.line ? [{ id: 'route:map', k: 'map', line: r.line, says: `${r.title}${r.says ? `, ${r.says}` : ''}` } satisfies Part] : []), ...list('route', [{ id: 'route:is', title: r.title, detail: r.says || 'Nothing’s known of where it goes.', glyph: 'route', ...(r.href ? { href: r.href } : {}), ...(ways.length ? { acts: ways } : {}) }])] : list('route', [{ id: 'route:is', title: 'A route for it', detail: r.gone ? 'The route it had isn’t here any more.' : 'See where you’ll go, the hills and the wind before you set off.', glyph: 'route', ...(ways.length ? { acts: ways } : {}) }]) };
}
const UP = { href: '/fitness/plan', label: 'Your plan' };

export function sessionPaper(a: Shown): { paper: Page; does: Record<string, Press> } {
  const { s, today, zone } = a, n = usedOf(a.numbers), bare = s.sport === 'strength', ahead = s.state === 'planned' && s.day >= today, missed = !ahead && (s.state === 'missed' || s.state === 'planned'), state = missed ? STATES.missed : STATES[s.state], does: Record<string, Press> = {}, put = (id: string, p: Press) => { does[id] = p; return id; };
  const begins = s.starts ? timeAt(zone, s.starts) : null, lead = [cap(dayName(s.day, today)), begins, s.is.minutes > 0 && minutesShort(s.is.minutes)].filter(Boolean).join(', '), says = `${lead}${state && `. ${state}.`}${ahead && s.light ? '. Your plan may still change it.' : ''}${a.waits ? `${/\.$/.test(lead) || state || s.light ? '' : '.'} Waiting for a connection.` : ''}`;
  const steps = flatten(timed(s.workout, n)), kj = s.sport === 'ride' && n.ftp ? kilojoules(steps, n.ftp) : 0, mins = (of: (k: string) => boolean) => Math.round(steps.filter((x) => of(x.kind)).reduce((t, x) => t + x.secs, 0) / 60), hard = mins((k) => k === 'work'), less = mins((k) => k !== 'work'), easy = drawnOf(s.workout, n).filter((_, i) => steps[i]?.kind !== 'work').every((x) => x.level <= 2);
  // (how long it is is under its name)
  const facts: DeepFact[] = [...(!bare && hard > 0 ? [{ id: 'hard', value: minutesShort(hard), label: 'Hard', ink: INK.hard, said: `${timeHeard(hard)} of it hard` }, ...(less > 0 ? [{ id: 'easy', value: minutesShort(less), label: easy ? 'Easy' : 'The rest', ink: INK.easy, said: `${timeHeard(less)} ${easy ? 'easy' : 'besides'}` }] : [])] : []), ...(s.is.load > 0 ? [{ id: 'load', value: String(s.is.load), label: 'Load' }] : []), ...(!bare && s.is.intensity > 0 ? [{ id: 'intensity', value: s.is.intensity.toFixed(2), label: 'Intensity' }] : []), ...(kj > 0 ? [{ id: 'work', value: `${kj.toLocaleString('en-GB')} kJ`, label: 'Work' }] : [])];
  const shape = shapeOf(s.workout, n, { ...(s.why ? { why: s.why } : {}), ...(s.workout.about ? { about: s.workout.about } : {}), ...(ahead ? {} : { over: s.state === 'done' ? 'done' as const : 'not' as const }), facts }), food = ahead ? eating(s.is, s.sport) : null, best = ahead && s.day === today ? a.best : null, at = best && Date.parse(best.from) > a.now ? timeAt(zone, best.from) : null, groups = groupsOf(readOf(s.workout, n).flatMap((p) => p.steps));
  // (what the picture doesn't already say: why it's there, where there's no picture, and what it is, where the why has that place)
  const why: Part[] = shape ? (s.why && s.workout.about ? [tell('about', 'What it is', { text: s.workout.about, small: true })] : []) : [tell('why', s.why ? s.day === today ? 'Why today' : 'Why' : s.workout.name, { text: [s.why, s.workout.about].filter(Boolean).join(' ') })], route = routePart(a.route, s.id);
  return { does: { ...does, ...Object.fromEntries(a.menu.flatMap((m, i) => m.href ? [] : [[`more:${i}`, { menu: i }]])), ...(a.send ? { send: 'send' as const } : {}), ...(at && at !== begins ? { [put('put', { put: at })]: { put: at } } : {}), ...route.does }, paper: {
    title: s.workout.name, says, look: 'plain', up: UP, ...(a.menu.length ? { acts: [{ id: 'more', label: 'More', glyph: 'more', acts: a.menu.map((m, i): Act => ({ id: `more:${i}`, label: m.label, ...(m.href ? { href: m.href } : {}) })) }] } : {}),
    parts: [...a.notes, ...(shape ? [shape] : []), ...(s.eased ? [tell('eased', 'Made easier', { text: s.eased.say, small: true })] : []), ...(!shape && facts.length ? [{ id: 'facts', k: 'deepFacts', across: 3, items: facts } satisfies Part] : []), ...why,
      ...(best ? list('best', [{ id: 'best:is', title: at ? `Best at ${at}` : 'The best of today for it', detail: `${best.say.replace(/\.$/, '')}.`, ...(at && at !== begins ? { acts: [{ id: 'put', label: `Put it at ${at}` }] } : {}) }]) : []),
      ...(a.older ? list('older', [{ id: 'older:is', title: `Astra still uses your older plan. Choose “${s.workout.name.replace(/, indoors$/, '')}” there.`, glyph: 'bike', acts: [{ id: 'astra', label: 'Open Astra', href: '/astra' }] }]) : []),
      ...(groups.length ? [{ id: 'steps', k: 'steps', groups } satisfies Part] : []), ...(s.sport === 'ride' && a.known && !n.ftp ? list('lacks', [{ id: 'lacks:is', title: 'These are shares of what you could hold for an hour', detail: 'Say what that is, and they’re in watts.', acts: [{ id: 'numbers', label: 'Your numbers', href: '/fitness/numbers' }] }]) : []),
      ...zonesPart(s.workout, n), ...(food ? [tell('food', 'Eating and drinking', { text: [food.say, food.when.length ? `At ${food.when.map((w) => w.at).join(', ')}.` : ''].filter(Boolean).join(' '), small: true })] : []),
      ...(a.after ? list('after', [{ id: 'after:is', title: 'Heavy strength, 20 minutes', detail: 'Squats, Romanian deadlifts and step-ups: heavy, few, and never to failure. On a hard day, so that your easy days stay easy.', glyph: 'fitness', href: '/fitness/workouts/strength-heavy' }], { title: 'Afterwards' }) : []), ...route.parts,
      ...acts('do', ahead ? [!!a.send && { id: 'send', label: a.send, glyph: 'send' }, !!a.start && { id: 'start', label: a.start.label, glyph: 'play', kind: 'go', href: a.start.href }] : s.activity ? [{ id: 'did', label: 'Look at what you did', kind: 'go', href: `/fitness/activities/${s.activity}` }] : [])],
  } };
}
/** It's been taken out, here or somewhere else. */
export const goneSession = (): Page => ({ title: 'That session isn’t here', look: 'plain', up: UP, parts: [tell('gone', 'It isn’t in your plan now', { text: 'It may have been taken out, or your plan has changed since.', acts: [{ id: 'plan', label: 'Go to your plan', href: '/fitness/plan' }] })] });
