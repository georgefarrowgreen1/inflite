// Training for something: the race found or asked for, their days, and every week from now until it laid out by InFlite's own plan and built round
// what's in the diary. One yes begins it, and one undo puts back all of what was there before.
import type { FitSettings, Fitness, Race } from '@inflite/contract';
import type { Block, MindPicture } from '../../../native/parts-mind.ts';
import { addDays, cap, count, dateName, dayAt, dayName, daysFrom, daysName, lengthName, listOf, weekday } from '../../../parts/words.ts';
import { AIMS, DAYS, KINDS, LEVELS, changing, daysSaid, newDraft, raceAs, raceBody, raceSaid, settingsOf, weeksOf, type PlanDraft, type Week } from '../../fitness/plan-draft.ts';
import { hrefOf } from '../../../parts/kinds.ts';
import { best } from '../records.ts';
import { helpFirst } from './coach-care.ts';
import { HERE, act, carried, clockOf, dayIn, daysOff, figures, find, gone, idPart, inDay, listIn, named, numberIn, oneIn, quiet, round2, soon, telling, told, waiting, weekdaysIn, wordIn, type Off } from './coach-reads.ts';
import type { Args, Ctx, Look, Telling } from './types.ts';

type Phase = NonNullable<Week['phase']>; type Ink = 'base' | 'build' | 'race' | 'taper'; const FAR = 365;
const NAMES: Record<Ink, string> = { base: 'Get the hours in', build: 'Harder work, and more of it', taper: 'Ease off, so you’re fresh', race: 'The week itself' };
const RACES = ['sportive', 'race', 'tt', 'run', 'tri', 'other'] as const;

/* ---- what it's for ---- */
export interface For { id: string; name: string; day: string; kind: Race['kind']; /** it's in Fitness already */ had?: Race; /** where the day was found */ from?: { title: string; href: string } }
/** What kind of a thing it is, from its name, when they haven't said. */
export const kindOf = (name: string): Race['kind'] => /\b(?:10k|5k|marathon|half|run|trail|parkrun)\b/i.test(name) ? 'run' : /\b(?:tri|triathlon|ironman)\b/i.test(name) ? 'tri' : /\b(?:tt|time trial|ten|25)\b/i.test(name) ? 'tt' : /\b(?:crit|road race|racing)\b/i.test(name) ? 'race' : 'sportive';
/** The race they mean: one that's in Fitness, one that's in the diary, or on the day they said. A day that's needed and isn't known is asked for, never guessed. */
async function raceFor(c: Ctx, a: Args, races: Race[]): Promise<{ is: For } | { ask: string } | null> {
  const k = clockOf(c), name = wordIn(a, 'race'), said = dayIn(wordIn(a, 'day'), k), kind = oneIn(a, 'kind', RACES), ahead = races.filter((r) => r.day >= k.today && !r.result); if (!name && !said) return null;
  const had = name ? best(name, ahead, (r) => r.name)[0] : ahead.find((r) => r.day === said); if (had) return { is: { id: had.id, name: had.name, day: said ?? had.day, kind: kind ?? had.kind, had } };
  const things = name ? (await c.r.things()).filter((i) => !i.sealed && (i.type === 'event' || i.type === 'activity' && (i.data as { planned?: boolean }).planned)) : [], at = (i: typeof things[number]) => i.allDay ?? (i.starts ? dayAt(k.zone, i.starts) : ''), its = name ? best(name, things.filter((i) => at(i) >= k.today), (i) => i.title)[0] : undefined, day = said ?? (its && at(its));
  return day ? { is: { id: `rac_${idPart()}`, name: cap(name || (its ? named(its.title) : 'Race')).slice(0, 80), day, kind: kind ?? kindOf(name), ...(its ? { from: { title: named(its.title), href: hrefOf(its) } } : {}) } } : { ask: `InFlite doesn’t know when ${named(name)} is: it isn’t in Fitness or the diary. Ask what day it’s on. Don’t guess.` };
}

/* ---- their days ---- */
const WEEKDAY = 60, WEEKEND = 120;
/** Minutes for each day of the week. What they've said wins, then what they've set already, then an hour, or two at a weekend. */
export function daysOf(a: Args, now: number[]): { days: number[]; guessed: boolean } {
  const on = weekdaysIn(listIn(a, 'days').filter((x): x is string => typeof x === 'string')), week = numberIn(a, 'weekday_minutes', 15, 360), end = numberIn(a, 'weekend_minutes', 15, 360), five = (n: number) => Math.round(n / 5) * 5, any = now.some(Boolean), use = on.length ? on : any ? now.flatMap((m, i) => m ? [i] : []) : [1, 3, 5, 6];
  let guessed = false; const days = Array.from({ length: 7 }, (_, i) => { if (!use.includes(i)) return 0; const said = i > 4 ? end : week; if (said) return five(said); if (now[i]) return now[i]!; guessed = true; return i > 4 ? WEEKEND : WEEKDAY; }); return { days, guessed };
}

/* ---- drawn ---- */
/** Each week with what's away in the diary taken out of it. */
export function around(weeks: Week[], off: Off[], days: number[]): (Week & { off?: string })[] {
  const all = days.reduce((n, m) => n + m, 0) || 1; return weeks.map((w) => { const its = off.filter((o) => o.from <= addDays(w.from, 6) && o.to >= w.from); if (!its.length) return w; let lost = 0; for (let i = 0; i < 7; i++) if (its.some((o) => o.from <= addDays(w.from, i) && o.to >= addDays(w.from, i))) lost += days[i]!; return { ...w, minutes: Math.round(w.minutes * (1 - lost / all) / 5) * 5, ...(lost ? { off: its[0]!.name } : {}) }; });
}
export function barsOf(weeks: (Week & { off?: string })[], race: For | null, today: string): Extract<MindPicture, { p: 'bars' }> {
  const top = Math.max(1, ...weeks.map((w) => w.minutes)); return { p: 'bars', items: weeks.map((w) => ({ part: round2(Math.max(.05, w.minutes / top)), ink: w.off && !w.minutes ? 'rest' : w.phase ?? 'base', ...(w.off ? { label: w.off } : {}) })), ...(race ? { flag: true as const } : {}), says: `${count(weeks.length, 'week')}${race ? ` to ${race.name} on ${dateName(race.day, today)}` : ''}, the longest about ${lengthName(top)}${weeks.some((w) => w.off) ? `, with room left for ${listOf([...new Set(weeks.flatMap((w) => w.off ? [w.off] : []))])}` : ''}.` };
}
/** What the colours are, in the order they come, and until when. A lighter week's inside whatever it's in the middle of. */
export function keysOf(weeks: Week[], today: string): { ink: Ink; name: string; end: string }[] {
  const out: { ink: Ink; name: string; to: string }[] = []; for (const w of weeks) { const ink: Ink | null = !w.phase || w.phase === 'easier' ? null : w.phase, last = out.at(-1); if (!ink || last?.ink === ink) { if (last) last.to = addDays(w.from, 6); } else out.push({ ink, name: NAMES[ink], to: addDays(w.from, 6) }); }
  return out.map(({ ink, name, to }) => ({ ink, name, end: `to ${dateName(to, today)}` }));
}
const PHASED: Record<Phase, string> = { base: 'getting the hours in', build: 'building', easier: 'a lighter week', taper: 'easing off', race: 'race week' };

/* ---- begun ---- */
type Kept = Pick<FitSettings, 'plan' | 'days' | 'level' | 'aim' | 'mode' | 'run' | 'swim'>; const keptOf = ({ plan, days, level, aim, mode, run, swim }: FitSettings): Kept => ({ plan, days, level, aim, mode, run, swim });
/** The race, then the time away, then the plan, as each goes by the one before it. If one can't be done those before it are put back. */
async function begin(t: Telling, d: PlanDraft, races: Race[], off: Off[], zone: string, today: string): Promise<() => Promise<void>> {
  const back: (() => Promise<unknown>)[] = [], undo = async () => { for (const b of back.splice(0).reverse()) await b(); t.fresh(); };
  try {
    const r = raceBody(d, races, zone), had = races.find((x) => x.id === d.race.id); if (r) { const { race } = await t.call('races.set', { params: { id: r.id }, body: r.body }); back.push(() => had ? t.call('races.set', { params: { id: r.id }, body: raceAs(had, race.revision) }) : gone(t, t.call('races.remove', { params: { id: r.id } }), 'not_found')); }
    for (const o of off) { const id = `brk_${idPart()}`; await t.call('breaks.set', { params: { id }, body: { revision: 0, kind: 'away', from: o.from, to: o.to, name: o.name } }); back.push(() => gone(t, t.call('breaks.remove', { params: { id } }), 'not_found')); }
    // (somebody may have changed it on another device since it was shown: what's put back is what was there a moment before)
    for (let tries = 0; ; tries++) { const { version, settings } = await t.call('fitness.get', {}), first = settings.plan.is === 'none', was = keptOf(settings); try { await t.call('fitness.set', { body: { version, settings: settingsOf(d, today) } }); back.push(async () => { const at = await t.call('fitness.get', {}); await t.call('fitness.set', { body: { version: at.version, settings: was, ...(first ? { clear: true as const } : {}) } }); }); break; } catch (e) { if (t.code(e) !== 'changed_elsewhere' || tries > 1) throw e; } }
    t.fresh(); return undo;
  } catch (e) { await undo().catch(() => {}); throw e; }
}

export const make_plan: Look = {
  name: 'make_plan', about: 'Lays out a training plan for a race, or to get fitter: finds the race and the diary’s holidays, and gives every week. Use it when they want a plan, or to change the days, time or race of the one that’s waiting.',
  takes: [{ name: 'race', about: 'what they’re training for, by name', is: 'text', may: true }, { name: 'day', about: 'its day, only if they said', is: 'text', may: true }, { name: 'kind', about: 'only if it’s clear', is: 'choice', of: RACES, may: true }, { name: 'days', about: 'days they can train: Tuesday, Thursday, weekends', is: 'list', most: 7, may: true }, { name: 'weekday_minutes', about: 'only if they said', is: 'number', may: true }, { name: 'weekend_minutes', about: 'only if they said', is: 'number', may: true }, { name: 'aim', about: 'endurance for long days, threshold for steady strength, topend for short and hard', is: 'choice', of: AIMS.map((x) => x.value), may: true }, { name: 'now', about: 'how much they train now, if they said', is: 'choice', of: LEVELS.map((x) => x.value), may: true }],
  busy: (a) => wordIn(a, 'race') ? `Planning for ${named(wordIn(a, 'race'))}` : 'Making a plan',
  async run(asked, c) {
    const help = helpFirst(c); if (help) return help; const on = carried(c, 'make_plan', asked), a = on.args, k = clockOf(c), { today, zone, now } = k, [fit, { races }] = await Promise.all([c.read('fitness.get', {}), c.read('races.list', {})]); if (fit.home !== 'here') return told([HERE], { no: HERE });
    const it = await raceFor(c, a, races), race = it && 'is' in it ? it.is : null; if (it && 'ask' in it) return told([it.ask, `Their days now: ${daysSaid(fit.settings.days)}`]); const away = race ? daysFrom(today, race.day) : null;
    if (away !== null && away < 0) return told([`${race!.name} was on ${dayName(race!.day, today)}, which has been. Ask which day they mean.`]); if (away !== null && away > FAR) return told([`${race!.name} is on ${dayName(race!.day, today)}, more than a year away. InFlite plans up to a year ahead: offer a plan to get fitter until then.`]);
    const s = fit.settings, { days, guessed } = daysOf(a, s.days), base = newDraft(fit, races, { today, now, id: race?.id ?? `rac_${idPart()}` }), aim = oneIn(a, 'aim', AIMS.map((x) => x.value)), level = oneIn(a, 'now', LEVELS.map((x) => x.value));
    const d: PlanDraft = { ...base, is: race ? 'event' : 'fitter', race: race ? { id: race.id, kind: race.kind, day: race.day, name: race.name } : base.race, days, aim: aim ?? (race?.kind === 'sportive' && s.plan.is === 'none' ? 'endurance' : base.aim), level: level ?? base.level, little: base.little || !!level };
    const until = race?.day ?? addDays(today, 55), [seen, clear, season, week] = await Promise.all([c.read('plan.preview', { body: { settings: settingsOf(d, today) } }), daysOff(c, today, until), soon(c.read('season.get', {})), soon(c.read('fitness.week', { query: { from: addDays(today, 1 - weekday(today)) } }))]);
    // (time away that's down already is worked round as it is, and the race's own day isn't time away)
    const known = season?.season.breaks ?? [], off = clear.filter((o) => !(race && o.from <= race.day && o.to >= race.day)), fresh = off.filter((o) => !known.some((b) => b.from <= o.to && (b.to ?? '9999') >= o.from)).slice(0, 6), rounds = [...off, ...known.filter((b) => b.kind === 'away' && b.to && b.from <= until && b.to >= today && !off.some((o) => o.from <= b.to! && o.to >= b.from)).map((b): Off => ({ from: b.from, to: b.to!, name: named(b.name ?? 'Away'), id: b.id }))].sort((x, y) => x.from < y.from ? -1 : 1);
    const weeks = around(weeksOf(d, seen, today, races), rounds, days), picture = barsOf(weeks, race, today), keys = keysOf(weeks, today), sum = days.reduce((n, m) => n + m, 0), top = weeks.reduce((m, w) => Math.max(m, w.minutes), 0), lately = week?.weeks.slice(-5, -1) ?? [], usual = lately.length ? Math.round(lately.reduce((n, w) => n + w.minutes, 0) / lately.length / 5) * 5 : null, going = changing(s, today), first = seen.sessions.find((x) => x.day >= today && x.state === 'planned'), limits = race ? raceSaid(d, today) : null, special = race && (race.kind === 'run' || race.kind === 'tri' || race.kind === 'other');
    const finds = [...(race?.from ? [find('plan-race', 'flag', 'sun', `${race.name}, ${dayName(race.day, today)}`, 'In your diary', race.from.href)] : race?.had ? [find('plan-race', 'flag', 'sun', `${race.name}, ${dayName(race.day, today)}`, 'In your races', '/fitness/races')] : []), ...rounds.slice(0, 3).map((o, i) => find(`plan-off${i}`, 'calendar', 'calm', `${/holiday|half[- ]?term/i.test(o.name) ? 'It leaves you' : 'It works round'} ${o.name}`, daysName(o.from, o.to, today), o.href)), ...(guessed ? [find('plan-days', 'clock', 'calm', 'How long each day is a guess', 'An hour on weekdays, and two at weekends. Say if that’s wrong')] : [])];
    const notes = [...(going ? ['It takes the place of the plan you have now. You can put that back.'] : []), ...(special && limits ? [limits] : []), ...(fit.numbers.ftp ? [] : ['InFlite doesn’t know your numbers yet, so it goes by how hard things feel until it does.'])], change = waiting(c, on, { steps: [], acts: [act(on.key, race ? `Start training for ${race.name}` : 'Start a plan to get fitter', async () => { const t = await telling(c); return { undo: await begin(t, d, races, fresh, zone, today) }; }, 'plan')], picture, keep: going ? 'Change my plan' : 'Start this plan', day: today, go: '/fitness/plan', notes,
      blocks: [{ id: `${on.key}-keys`, b: 'keys', items: keys } satisfies Block, figures(`${on.key}-figures`, [{ value: String(weeks.length), label: weeks.length === 1 ? 'week' : 'weeks' }, { value: lengthName(sum), label: 'free each week' }, { value: String(days.filter(Boolean).length), label: 'days a week' }]), ...(finds.length ? [{ id: `${on.key}-found`, b: 'finds', items: finds } satisfies Block] : []), ...notes.map((n, i) => quiet(`${on.key}-note${i}`, n))] });
    return told([race ? `${race.name}: ${dayName(race.day, today)}, ${away} days away, ${count(weeks.length, 'week')} counting this one. ${KINDS.find((x) => x.value === race.kind)!.one}.` : 'A plan to get fitter, with no race. These are its first eight weeks.', `Their days: ${listOf(days.flatMap((m, i) => m ? [`${DAYS[i]!} ${lengthName(m)}`] : []))}, ${lengthName(sum)} a week.${guessed ? ' How long each day is was guessed, so ask if it’s right.' : ''}`, ...keys.map((x) => `${x.name}: ${x.end}.`), `The longest week is about ${lengthName(top)}. ${usual ? `They’ve done about ${lengthName(usual)} a week lately.` : 'There’s little to say what they do now.'}`, weeks.some((w) => w.phase === 'easier') && `Every fourth week is lighter: ${listOf(weeks.filter((w) => w.phase === 'easier').slice(0, 4).map((w) => `from ${dateName(w.from, today)}`))}.`, ...rounds.map((o) => `Nothing planned for ${o.name}, ${daysName(o.from, o.to, today)}.`), `InFlite’s own words for the first two weeks: ${seen.say}`, first && `First: ${named(first.workout.name)}, ${inDay(first.day, today)}, ${lengthName(first.is.minutes)}.`, limits && special ? limits : away !== null && away < 14 ? 'It’s too close to build for. The plan only keeps them fresh for it.' : null, ...notes.slice(0, 1), 'It waits for their yes, and can be undone.', `Weeks: ${weeks.slice(0, 30).map((w) => `${dateName(w.from, today)} ${w.off && !w.minutes ? 'off' : `${w.minutes} min`}${w.phase ? ` ${PHASED[w.phase]}` : ''}`).join('; ')}`.slice(0, 420)], { finds, picture, change });
  },
};
