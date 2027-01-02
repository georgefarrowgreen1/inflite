// How much training there's been and how hard (../screens/fitness/training.tsx), as the app draws it from 14 on: half a year of weeks that a finger goes along, how it was shared, weeks in a row and what came of the plan. Everything in it
// is by the web's own sums (says.ts). Pure.
import type { Session } from '@inflite/contract';
import { addDays, cap, count, distance, listOf, monthName } from '../parts/words.ts';
import { mixOf, mixSaid, partsOf, planDone, planMarks, planSaid, rowSaid, trainedSaid, unsaidOf, usualWeek, type Got, type Week } from '../screens/fitness/says.ts';
import { mondayOf } from '../screens/fitness/week.ts';
import { INK, dayFoot, monthsAlong, shareOf, tell, timeAbout, timeHeard, timeShown, weekOf } from './deep-bits.ts';
import type { Page } from './page-bits.ts';
import type { Part } from './paper.ts';
import type { Deep, DeepFacts, DeepStop } from './parts-deep.ts';

export const WEEKS = 26, PLAN = 84;
export interface Trained { got: Pick<Got, 'weeks'>; /** weeks in a row, or null where it isn't known */ row: number | null; /** the last twelve weeks of it. Left out: on its way. `lost`: it couldn't be had */ plan?: Session[] | 'lost'; today: string; /** what's said over it */ notes: Part[] }
const KINDS = ['easy', 'middle', 'hard'] as const, HEARD = { easy: 'easy', middle: 'in the middle', hard: 'hard' }, NEW = 'A few more weeks and this fills in.', /** with this many weeks off at the start of it, the picture's from when they began again */ OFF = 4;
const SAID = 'Easy is when you can still talk. Hard is about as much as you could hold for an hour, and above.', percent = (n: number) => `${Math.round(n * 100)}%`, NAMES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];

/** One week: how long it was, what of it was easy, and what there was in it. */
function stopOf(w: Week, at: number, most: number, known: boolean, today: string): DeepStop {
  const p = partsOf(w), now = w.from === mondayOf(today), name = weekOf(w.from, today), rest = p ? Math.max(0, w.minutes - p.easy - p.middle - p.hard) : w.minutes, scale = p ? Math.min(1, w.minutes / (p.easy + p.middle + p.hard)) : 1, did = w.count > 0 || w.minutes > 0;
  const unsaid = p && unsaidOf(w, rest), heard = p ? listOf([...KINDS.filter((k) => Math.round(p[k]) > 0).map((k) => `${timeHeard(p[k])} ${HEARD[k]}`), ...(unsaid ? [`${timeHeard(rest)} ${unsaid}`] : [])]) : known ? 'without power or heart rate' : '';
  return { id: w.from, at, values: known ? [...KINDS.map((k) => shareOf((p?.[k] ?? 0) * scale, most)), shareOf(rest, most)] : [shareOf(w.minutes, most)], top: did ? timeShown(w.minutes) : 'None', foot: dayFoot(w.from), figs: known ? KINDS.map((k) => p ? timeShown(p[k]) : did ? '' : '0 min') : [timeShown(w.minutes)],
    title: now ? 'This week so far' : name, text: did ? `${NAMES[w.count] ?? w.count.toLocaleString('en-GB')} ${w.count === 1 ? 'activity' : 'activities'}${w.distance > 0 ? `, ${distance(w.distance)}` : ''}` : 'Nothing recorded', said: `${name}. ${did ? `${timeHeard(w.minutes)}${heard ? `: ${heard}` : ''}` : 'Nothing recorded'}` };
}
/** From the first week there was anything in, so that somebody who's had months off isn't shown them. The weeks begin at the first they ever did: any with nothing in them at the start of these mean there was something before (`back`). A week or two's left in, so that what's usual is what the web says it is. */
const begun = (all: Week[]): { weeks: Week[]; back: boolean } => { const i = all.findIndex((w) => w.count > 0 || w.minutes > 0); return i < 0 ? { weeks: [], back: false } : i < OFF ? { weeks: all, back: false } : { weeks: all.slice(i), back: true }; };
/** What the mix comes to, for somebody who can't tell us how they feel: going easier's put to them, and going harder never is, as it may only be a reading that says so. */
function gently(said: string): string { return said.startsWith('Mostly easy') ? 'Mostly easy, which is how it should be.' : said.startsWith('Nearly all') ? 'Nearly all of it’s easy.' : said.replace('More of it easy, and a little of it harder, would do more.', 'More of it easy would leave you fresher.'); }
function chart(weeks: Week[], today: string, back: boolean): Deep {
  const mix = mixOf(weeks), most = Math.max(...weeks.map((w) => w.minutes), 1), n = weeks.length, at = (i: number) => n > 1 ? Math.round(i / (n - 1) * 1e4) / 1e4 : 0, over = weeks.filter((w) => w.from < mondayOf(today)), usual = usualWeek(weeks, today), known = !!mix, few = over.length < 4;
  const stops = weeks.map((w, i) => stopOf(w, at(i), most, known, today)), rest = stops[over.length ? over.length - 1 : n - 1]!, month = monthName(weeks[0]!.from), since = back && over.length ? `Since you started again in ${month}.` : '', text = [since, few ? since ? '' : NEW : mix && gently(mixSaid(mix))].filter(Boolean).join(' ');
  // (it opens on the page's own words, and a week's own are only said once a finger's been to another)
  delete rest.title; delete rest.text;
  return { mark: 'bars', name: `Training, ${count(n, 'week')}`, inks: known ? [INK.easy, INK.middle, INK.hard, null] : [null], stops, rest: rest.id, axis: monthsAlong(weeks.map((w) => w.from), at), figs: known ? KINDS.map((k, i) => ({ id: k, label: cap(k), ink: INK[k], part: i })) : [{ id: 'all', label: 'Time' }],
    title: usual === null ? back ? 'Your first week back' : 'This is your first week' : usual ? `About ${timeAbout(usual)} a week` : trainedSaid(weeks, today), ...(text ? { text } : {}), scale: { low: 0, high: Math.round(most / 6) / 10 || .1, unit: 'hours' } };
}
function shared(weeks: Week[]): Part[] {
  const m = mixOf(weeks); if (!m) return [tell('strap', 'How hard it’s been', { small: true, text: 'Wear a heart-rate strap or ride with power, and how hard your training was is here.' })];
  const all = weeks.reduce((n, w) => n + w.minutes, 0), rest = all - m.minutes, hours = (n: number) => n >= 600 ? `${Math.round(n / 60)} h` : timeShown(n), ink = { easy: INK.easy, middle: INK.middle, hard: INK.hard };
  return [{ id: 'mix', k: 'deepSplit', title: weeks.length >= WEEKS ? 'The last half year' : weeks.length === 1 ? 'This week' : `The last ${count(weeks.length, 'week')}`, end: hours(m.minutes), items: KINDS.map((k) => ({ id: k, part: Math.round(m[k] * 1e4) / 1e4, ink: ink[k], value: `${hours(m[k] * m.minutes)} ${k}`, label: percent(m[k]) })),
    text: rest > Math.max(5, all * .1) ? `${SAID} Another ${hours(rest)} had no power or heart rate.` : SAID }];
}
/** What came of the plan: a square each while there's room for them, and a bar past that. */
function facts(o: Trained): Part[] {
  const plan = Array.isArray(o.plan) ? o.plan : [], d = planDone(plan, o.today), items: DeepFacts['items'] = [];
  if (o.row) { const said = rowSaid(o.row, o.got.weeks), best = /Your longest .*$/.exec(said)?.[0]; items.push({ id: 'row', value: String(o.row), label: `${o.row === 1 ? 'week' : 'weeks'} in a row`, text: ['Two or more in each.', best].filter(Boolean).join(' '), said }); }
  if (d) { const marks = planMarks(plan, o.today), less = [d.less && `${d.less} shorter or easier`, d.not && `${d.not} not done`].filter(Boolean).join(', '); items.push({ id: 'plan', value: percent((d.done + d.less) / d.of), label: 'of your plan done', ...(marks.length <= 72 ? { marks } : { part: shareOf(d.done + d.less, d.of) }), text: less || 'All as planned', said: planSaid(d) }); }
  return [...(items.length ? [{ id: 'row', k: 'deepFacts' as const, items }] : []), ...(o.row === 0 ? [tell('run', 'Weeks in a row', { small: true, text: rowSaid(0, o.got.weeks) })] : []), ...(o.plan === 'lost' ? [tell('plan', 'Your plan couldn’t be opened', { small: true, acts: [{ id: 'again', label: 'Try again' }] })] : !o.plan || d ? [] : plan.length ? [tell('plan', 'Your plan', { small: true, text: 'Your plan has only just begun. How much of it you do is here from tomorrow.' })]
    : [tell('plan', 'Your plan', { small: true, text: 'With a plan, how much of it you’ve done is here.', acts: [{ id: 'make', label: 'Make a plan', href: '/fitness/plan/new' }] })])];
}
export function trainingPaper(o: Trained): Page {
  const last = o.got.weeks.slice(-WEEKS), { weeks, back } = begun(last.some((w) => w.count) ? last : []);
  return { title: 'Training', look: 'plain', up: { href: '/fitness/progress', label: 'Progress' }, parts: [...o.notes, ...(weeks.length ? [{ id: 'training', k: 'deep' as const, ...chart(weeks, o.today, back) }, ...shared(weeks)] : [tell('none', 'Nothing in the last half a year', { text: 'Once you’ve recorded something, how much you do and how hard are here.' })]), ...facts(weeks.length ? o : { ...o, row: null })] };
}
/** The twelve weeks of a plan that are looked back on. */
export const planAsked = (today: string): { from: string; to: string } => ({ from: addDays(today, 1 - PLAN), to: addDays(today, 1) });
