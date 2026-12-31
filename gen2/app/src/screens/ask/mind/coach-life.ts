// Life getting in the way of training: away, busy, ill, hurt, or several of them at once. What it'd do to the year is InFlite's own sum, tried
// and not kept; being ill or hurt only ever makes things easier, and always says when to get it looked at.
import type { Season, Session, Sport, Stretch } from '@inflite/contract';
import type { MindPicture } from '../../../native/parts-mind.ts';
import { addDays, cap, dateName, daysFrom, lengthName, listOf, weekdayName } from '../../../parts/words.ts';
import { heightsIn, hurtOf, illOf, lastsSaid, mainNext, type Ill, type Off as Told } from '../../fitness/season-words.ts';
import { mondayOf } from '../../fitness/week.ts';
import { badOf, illnessOf, helpFirst, partOf, type Part } from './coach-care.ts';
import { HERE, breakAct, carried, clockOf, dayIn, find, named, numberIn, oneIn, quiet, round2, soon, thingsIn, told, waiting, wordIn, type Body } from './coach-reads.ts';
import type { Look } from './types.ts';

const KINDS = ['away', 'busy', 'ill', 'hurt'] as const, SPORTS: Partial<Record<Sport, string>> = { run: 'running', swim: 'swimming', ride: 'riding', strength: 'weights' };
export interface Way { body: Body; /** what it means for training, and what's under that */ title: string; detail?: string; care?: string; had?: Stretch; glyph: string; /** what it's called: "Your knee" */ name: string }
const POINTS = 48;
/** It's less than it was, by their own word. */
const EASED = /\b(?:better|gone|cleared(?: up)?|recover(?:ed|ing)|eas(?:ed|ing)|on the mend|no longer|not as bad|passed|settled|(?:only|just) (?:a |the )?(?:slight |little |bit of a )?(?:cold|sniffles?|niggl\w*|twinge|sore)[^.]*\bnow|now (?:only|just|it[’']s (?:only|just)))\b/i;

/** Where along a stretch of days this one is, 0 to 1. */
const along = (from: string, to: string, day: string) => round2(Math.min(1, Math.max(0, daysFrom(from, day) / Math.max(1, daysFrom(from, to)))));
/** Fitness between two days, at evenly spaced places. */
export function heightsOf(s: Season, from: string, to: string): number[] {
  const whole = daysFrom(s.from, s.to) + 1, all = heightsIn(s), at = (day: number) => { const x = (daysFrom(s.from, from) + day) / whole; let i = all.findIndex((h) => h.at >= x); if (i < 0) i = all.length - 1; const b = all[i]!, a = all[Math.max(0, i - 1)]!; return a === b || b.at === a.at ? b.value : a.value + (b.value - a.value) * Math.min(1, Math.max(0, (x - a.at) / (b.at - a.at))); };
  return Array.from({ length: POINTS }, (_, i) => at(i / (POINTS - 1) * daysFrom(from, to)));
}
/** The year with all of these in it. InFlite tries one at a time, so what each costs is added up: a little more than it would be, and never less. */
export const together = (was: number, each: number[]): number => Math.max(0, was - each.reduce((n, x) => n + Math.max(0, was - x), 0));
/** From a month ago to just past the next race, as it was and as it would be. */
export function lineOf(was: Season, tries: Season[], ways: Pick<Body, 'from' | 'to' | 'asks'>[]): Extract<MindPicture, { p: 'line' }> {
  const race = mainNext(was), today = was.today, first = addDays(today, -28) < was.from ? was.from : addDays(today, -28), last = [race ? addDays(race.day, 7) : addDays(today, 84), ...ways.map((w) => addDays(w.to ?? w.asks ?? w.from, 21))].sort().at(-1)!, to = last > was.to ? was.to : last;
  const old = heightsOf(was, first, to), each = tries.map((s) => heightsOf(s, first, to)), now = old.map((v, i) => together(v, each.map((e) => e[i]!))), all = [...old, ...now], lo = Math.min(...all), wide = Math.max(4, Math.max(...all) - lo), high = (v: number) => round2(.08 + (v - lo) / wide * .84);
  const from = ways.map((w) => w.from).sort()[0]!, until = ways.map((w) => w.to ?? w.asks ?? addDays(w.from, 13)).sort().at(-1)!, end = (s: Season) => mainNext(s)?.fitness;
  return { p: 'line', points: now.map(high), was: old.map(high), now: along(first, to, today), dip: [along(first, to, from < today ? today : from), along(first, to, addDays(until, 1))], ...(race ? { flag: { at: along(first, to, race.day), label: race.name } } : {}), says: race ? `Your fitness from now to ${race.name}. It dips from ${dateName(from, today)} to ${dateName(until, today)}, and is about ${together(race.fitness, tries.map((s) => end(s) ?? race.fitness))} on the day, where it was going to be ${race.fitness}.` : `Your fitness from now to ${dateName(to, today)}, with a dip from ${dateName(from, today)} to ${dateName(until, today)}.` };
}
/** What stops because of it, for the title: "No running for now". */
function hurtWay(said: { part: Part; word?: string }, bad: 'some' | 'moves' | 'stops', today: string, s: Parameters<typeof hurtOf>[3]): Way {
  const o: Told = hurtOf(said.part, bad, today, s), name = said.word ? cap(said.word) : o.stretch.name, sports = o.stretch.sports?.map((x) => SPORTS[x] ?? x) ?? [];
  return { body: { ...o.stretch, ...(name ? { name } : {}) }, title: bad === 'moves' && sports.length ? `No ${sports[0]} for now` : o.title, detail: o.detail, care: o.care, glyph: 'plaster', name: name ? `Your ${name.toLowerCase()}` : 'What hurts' };
}

export const life_in_the_way: Look = {
  name: 'life_in_the_way', about: 'Fits training round time away, a busy spell, being ill or anything that hurts, and shows what it costs. Use it whenever they say life is getting in the way of training, with every one they mentioned.',
  takes: [{ name: 'ways', about: 'each thing in the way', is: 'list', most: 4, of: [
    { name: 'kind', about: 'which it is', is: 'choice', of: KINDS }, { name: 'from', about: 'first day, as they put it; left out: today', is: 'text', may: true }, { name: 'to', about: 'last day, as they put it', is: 'text', may: true },
    { name: 'what', about: 'in their words: my knee’s sore, a cold, work, Whitby', is: 'text' }, { name: 'hours', about: 'busy: hours a week they can still train, if they said', is: 'number', may: true }] }],
  busy: () => 'Fitting your training round it',
  async run(asked, c) {
    const first = helpFirst(c, ...thingsIn(asked, 'ways').map((w) => wordIn(w, 'what'))); if (first) return first;
    const on = carried(c, 'life_in_the_way', asked), clock = clockOf(c), { today } = clock, items = thingsIn(on.args, 'ways'); if (!items.length) return told(['Nothing was said to be in the way. Ask what it is, and until when.']);
    const [fit, was] = await Promise.all([c.read('fitness.get', {}), c.read('season.get', {}).then((x) => x.season)]); if (fit.home !== 'here') return told([HERE], { no: HERE });
    const usual = fit.settings.days.reduce((n, m) => n + m, 0), ways: Way[] = [], lacks: string[] = [], used = new Set<string>();
    for (const w of items) {
      const kind = oneIn(w, 'kind', KINDS), said = wordIn(w, 'what'), words = `${said} ${items.length === 1 ? c.asked : ''}`, a = dayIn(wordIn(w, 'from'), clock, kind === 'ill' || kind === 'hurt') ?? today, b = dayIn(wordIn(w, 'to'), clock); if (!kind) continue;
      let way: Way;
      if (kind === 'hurt') way = hurtWay(partOf(said || c.asked), badOf(words), today, fit.settings);
      else if (kind === 'ill') { const o = illOf(illnessOf(words.replace(/\b(?:the |my |a )?(?:fever|temperature|cough|chest)\b[^.,;]{0,24}\b(?:gone|better|cleared|passed)\b/gi, '')) as Ill, a > today || daysFrom(a, today) > 60 ? today : a, today); way = { body: o.stretch, title: o.title, detail: o.detail, care: o.care, glyph: 'ill', name: 'Being ill' }; }
      else {
        if (!b || b < today) { lacks.push(`${kind === 'away' ? 'Being away' : 'Being busy'}${said ? ` (${named(said)})` : ''}: ask until when.`); continue; }
        const from = a < today ? today : a > b ? today : a, days = daysFrom(from, b) + 1, hours = numberIn(w, 'hours', 0, 40), share = kind === 'busy' ? hours === undefined ? .5 : usual ? Math.min(1, round2(hours * 60 / usual)) : .5 : hours && usual ? Math.min(1, round2(hours * 60 / usual)) : undefined, name = said && said.length <= 40 && !/['’]/.test(said) ? cap(named(said)) : undefined; if (daysFrom(today, b) > 540) { lacks.push('That’s too far ahead to plan round.'); continue; }
        way = { body: { kind, from, to: b, ...(name ? { name } : {}), ...(share ? { share } : {}) }, glyph: kind === 'away' ? 'trip' : 'clock', name: name ?? (kind === 'away' ? 'Being away' : 'Being busy'), title: kind === 'away' && !share ? `Nothing planned for ${lastsSaid(days)}` : `Shorter sessions for ${lastsSaid(days)}`, detail: `${from > today ? `From ${dateName(from, today)}` : 'From now'} to ${dateName(b, today)}${kind === 'away' && days >= 4 ? ', then easy days when you’re back' : ''}` };
      }
      // (one that's down already is changed, so that nobody's ill twice. Something else that hurts is one of its own: a twinge in a shoulder doesn't mend a knee)
      const had = was.breaks.find((x): x is Stretch => x.id !== 'new' && x.kind === way.body.kind && !used.has(x.id) && (x.kind !== 'hurt' || !x.name || !way.body.name || x.name.toLowerCase() === way.body.name.toLowerCase()) && x.from <= (way.body.to ?? way.body.asks ?? '9999') && (x.to ?? '9999') >= way.body.from); if (had) {
        // (and a runny nose on top of a fever is still a fever, until they say that it's gone)
        if (had.worse && !had.asks && !way.body.worse && !EASED.test(words) && (kind === 'ill' || kind === 'hurt' && !way.body.name)) { const { asks: _, ...body } = way.body, o = kind === 'ill' ? illOf('chest', had.from, today) : null; way = { ...way, body: { ...body, ...(had.name ? { name: had.name } : {}), ...(had.sports ? { sports: had.sports } : {}), worse: true }, title: o?.title ?? 'Stop, and see somebody today', detail: o?.detail ?? 'Your plan’s on hold until you say you’re better.', care: o?.care ?? way.care! }; }
        used.add(had.id); way.had = had; if (had.from < way.body.from) way.body.from = had.from; } ways.push(way);
    }
    if (!ways.length) return told([...lacks, 'Nothing has been changed.']);
    // (one InFlite can't try is still kept: it only isn't in the picture)
    const tries = (await Promise.all(ways.map((w) => soon(c.read('season.try', { body: { do: 'break', ...w.body } }))))).flatMap((x) => x ? [x.season] : []), open = ways.some((w) => w.body.worse && !w.body.asks && !w.body.to), race = mainNext(was), ends = race && tries.length ? together(race.fitness, tries.map((s) => s.races.find((r) => r.id === race.id)?.fitness ?? race.fitness)) : null;
    const monday = mondayOf(today), hoursOf = (s: Season, from: string) => s.weeks.find((w) => w.from === from)?.minutes ?? 0, weekOf = ways.every((w) => w.body.from > addDays(monday, 6)) ? mondayOf(ways.map((w) => w.body.from).sort()[0]!) : monday, planned = hoursOf(was, weekOf), left = Math.round(together(planned, tries.map((s) => hoursOf(s, weekOf))) / 5) * 5, week = weekOf === monday ? 'this week' : `the week of ${dateName(weekOf, today)}`;
    const lost = race && ends !== null ? race.fitness - ends : 0, costs = !race || ends === null || open ? null : lost <= 0 ? `${race.name} is still on time` : lost <= 2 ? 'You’d lose very little' : lost <= 6 ? 'You’d lose a little' : `It costs you some of it`;
    const finds = [...(planned && left < planned && tries.length ? [find('life-hours', 'clock', 'sun', left ? `${lengthName(left)} ${week}, not ${lengthName(planned)}` : `Nothing ${week}, where ${lengthName(planned)} was planned`)] : []), ...ways.map((w, i) => find(`life-${i}`, w.glyph, w.body.kind === 'hurt' || w.body.kind === 'ill' ? 'heart' : 'calm', w.title, w.detail)), ...(costs ? [find('life-cost', 'fitness', 'go', costs, lost > 0 ? `Fitness of about ${ends} on the day of ${race!.name}, not ${race!.fitness}` : undefined, '/fitness/season')] : [])];
    const cares = [...new Set(ways.flatMap((w) => w.care ? [w.care] : []))], soonRace = was.races.find((r) => r.day >= today && ways.some((w) => (w.body.kind === 'ill' || w.body.kind === 'hurt') && r.day <= (w.body.asks ?? addDays(today, 6)))), notes = [...cares, ...(soonRace ? [`Don’t race ${soonRace.name} unless you’re better by then. There’ll be another one.`] : [])];
    const change = waiting(c, on, { steps: [], acts: ways.map((w) => breakAct(c, on.key, `${w.name}, ${w.body.to ? `to ${dateName(w.body.to, today)}` : 'until you say you’re better'}`, w.body, w.had)), picture: tries.length ? lineOf(was, tries, ways.map((w) => w.body)) : undefined, keep: ways.every((w) => w.body.worse && !w.body.asks) ? 'Hold my plan' : 'Change the plan', notes, day: today, go: '/fitness/plan',
      // (when to get it looked at is said in InFlite's words, whatever else is)
      blocks: [{ id: `${on.key}-found`, b: 'finds', items: finds }, ...notes.map((n, i) => quiet(`${on.key}-care${i}`, n))] });
    return told([...ways.map((w) => `${w.name}: ${w.title}. ${w.detail ?? ''} (${w.body.from === today ? 'from today' : `from ${weekdayName(w.body.from)} ${dateName(w.body.from, today)}`}${w.body.to ? ` to ${weekdayName(w.body.to)} ${dateName(w.body.to, today)}` : w.body.asks ? `, asked again on ${weekdayName(w.body.asks)} ${dateName(w.body.asks, today)}` : ', until they say they’re better'})`), finds.some((f) => f.id === 'life-hours') && `${finds[0]!.title}.`, costs && `${costs}. ${lost > 0 ? `Fitness of about ${ends} on the day of ${race!.name}, not ${race!.fitness}.` : ''}`, open && 'Nobody knows how long this will take, so what it costs isn’t said. Don’t guess.', race && `${race.name} is on ${dateName(race.day, today)}, ${race.days} days away.`, ways.length > 1 && `InFlite’s working round ${listOf(ways.map((w) => w.name.toLowerCase()))} at once.`, ...cares.map((x) => `They’re told: ${x}`), ...lacks, 'It waits for their yes. Never suggest training harder to catch up.'], { finds, picture: change.picture, change });
  },
};
/** Sessions that would still be there. (For anything that has to know what's stopped.) */
export const stopped = (off: Stretch | null, s: Pick<Session, 'sport' | 'is'>): boolean => !!off && (off.kind === 'ill' || off.kind === 'hurt') && (off.kind === 'ill' && (!!off.worse || s.is.hard) || off.kind === 'hurt' && (!off.sports?.length || off.sports.includes(s.sport)) && (!!off.worse || s.is.hard));
