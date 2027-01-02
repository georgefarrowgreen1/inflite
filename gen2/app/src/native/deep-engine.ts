// What they can hold for an hour, for the app to draw from 14 on (../screens/fitness/engine.tsx): each time it changed as a step, a goal ahead of it, and under that the watts at one heartbeat and what's left after two hours. The sums and the words are the web's. Pure.
import type { AnswerOf, FitActivity, FitBrief, Goal, NumberEntry } from '@inflite/contract';
import { goalSaid } from '../parts/fit/goals.ts';
import { cap, count, dateName, dayShort, daysFrom } from '../parts/words.ts';
import { ENOUGH, afterTwoHours, beatPoints, beatSaid, beatsBy, beatsFor, drawnAt, ftpSaid, goalOf, hourName, inForce, moreNeeded, perKilo, whichHour, type Got, type Hour } from '../screens/fitness/says.ts';
import { list, quietly } from './bits.ts';
import { dayFoot, monthsAlong, shareOf, tell } from './deep-bits.ts';
import type { Page } from './page-bits.ts';
import type { Part } from './paper.ts';
import type { Deep, DeepFacts, DeepStop } from './parts-deep.ts';

export type Press = 'use' | 'goal' | { goal: string } | 'again';
export interface Held {
  got: Got; /** they run and swim, and don't ride */ feet: boolean; goals: Goal[] | undefined; /** what's written down of them now */ ftp?: number; weight?: number; threshold?: number; /** what their rides say, from the same answer as the goals */ seen?: number;
  suggest: AnswerOf<'fitness.numbers'>['suggest'] | null; /** their longest ride with power */ long: { is: 'waits' | 'lost' | 'none' } | { is: 'here'; brief: FitBrief; one: FitActivity }; today: string; online: boolean; busy: boolean; notes: Part[];
}
const UP = { href: '/fitness/progress', label: 'Progress' }, HOW: Record<NumberEntry['how'], string> = { you: 'Set by you', seen: 'Seen in your training', older: 'From before' }, /** the changes a picture has room for: the newest of them */ MOST = 60;
const rate = (what: Hour, n: number) => hourName(what, n).replace(/^(\S+) (.*)$/, (_, v: string, per: string) => what === 'ftp' ? `${v} ${per}` : v), per = (what: Hour, n: number) => what === 'ftp' ? 'for an hour' : `${hourName(what, n).replace(/^\S+ /, '')}, for an hour`;
/** How much it's changed by, in words: “6 more than before”. */
const changed = (what: Hour, now: number, was: number) => { const by = Math.round(now - was); return !by ? 'The same as before.' : what === 'ftp' ? `${Math.abs(by)} ${by > 0 ? 'more' : 'less'} than before.` : `${count(Math.abs(by), 'second')} ${by < 0 ? 'quicker' : 'slower'} than before.`; };

/** The picture: a step for each time it was another number. */
function stepsOf(a: Held, what: Hour): Deep {
  const { today } = a, all = a.got.numbers.filter((e) => e.what === what && e.day <= today).sort((x, y) => x.day < y.day ? -1 : 1), its = all.filter((e, i) => !i || e.value !== all[i - 1]!.value).slice(-MOST), now = inForce(a.got.numbers, what, today)!, said = ftpSaid(a.got.numbers, what, today), goals = what === 'ftp' ? (a.goals ?? []).filter((g) => !g.reached && (g.kind === 'ftp' || g.kind === 'kilo' && !!a.weight)) : [];
  const g = goals.find((x) => x.kind === 'ftp') ?? goals[0], aim = g && (g.kind === 'kilo' ? Math.round(g.value * a.weight!) : g.value), to = aim && aim > now.value && !(g!.by && g!.by < today) ? aim : undefined, drawn = its.map((e) => drawnAt(what, e.value)), least = { ftp: 24, run: .3, swim: .1 }[what], low0 = Math.min(...drawn), high0 = Math.max(...drawn, to ?? 0), room = Math.max(least, high0 - low0) * .16, low = low0 - room, high = Math.max(high0, low0 + least) + room, y = (n: number) => shareOf(n - low, high - low);
  // (there's room to the right of today for what's ahead of it, and only the edge where nothing is)
  const end = to ? .66 : .94, first = its[0]!.day, span = Math.max(1, daysFrom(first, today)), x = (day: string) => Math.round(daysFrom(first, day) / span * end * 1000) / 1000, month = its.map((e) => e.day);
  const stops = its.map((e, i): DeepStop => { const was = its[i - 1], on = i === its.length - 1, when = dateName(e.day, today); return { id: e.day, at: its.length > 1 ? x(e.day) : end / 2, values: [y(drawnAt(what, e.value))], top: rate(what, e.value), foot: dayFoot(e.day), figs: [], ...(on ? {} : { title: `${hourName(what, e.value)}, from ${when}`, text: `${HOW[e.how]}.${was ? ` ${changed(what, e.value, was.value)}` : ''}` }), said: `${hourName(what, e.value)} from ${when}. ${HOW[e.how]}${was ? `. ${changed(what, e.value, was.value).replace(/\.$/, '')}` : ''}` }; });
  const kilo = what === 'ftp' ? perKilo(a.got.numbers, today) : null, weighs = inForce(a.got.numbers, 'weight', today)?.value, left = to && Math.round(to - now.value);
  return { mark: 'steps', name: what === 'ftp' ? 'What you can hold for an hour' : 'Your pace for an hour', inks: [1], stops, rest: stops.at(-1)!.id, tall: 308, runs: 'before', lead: { value: rate(what, now.value), unit: per(what, now.value), ...(kilo && weighs ? { text: `${kilo} W a kilo, at ${Math.round(weighs * 10) / 10} kg` } : {}) },
    axis: its.length > 1 && span > 45 ? monthsAlong(month, (i) => stops[i]!.at) : [], figs: [], title: left ? `${count(left, 'watt')} to go` : its.length === 1 && first === today ? `${hourName(what, now.value)}, from today` : said.replace(/\.$/, ''), text: left ? said : what === 'ftp' ? 'It’s about what you could hold for an hour, on a day when you’re fresh.' : 'How hard everything was is worked out from it.', ...(to ? { ahead: { at: .97, value: y(to), label: String(Math.round(to)) } } : {}), scale: what === 'ftp' ? { low: Math.floor(low), high: Math.ceil(high), unit: 'watts' } : { low: Math.round(low * 100) / 100, high: Math.round(high * 100) / 100, unit: 'metres a second' } };
}

export function enginePaper(a: Held): { paper: Page; does: Record<string, Press> } {
  const { got, today } = a, does: Record<string, Press> = {}, what = whichHour(got.numbers, today), parts: Part[] = [...a.notes], off = !a.online || a.busy;
  if (what) parts.push({ id: 'hold', k: 'deep', ...stepsOf(a, what) }); else parts.push(a.feet ? tell('none', 'No pace yet', { text: 'It’s about how fast you could go for an hour, and how hard everything was is worked out from it. Say what yours is.', acts: [{ id: 'numbers', label: 'Your numbers', href: '/fitness/numbers' }] })
    : tell('none', 'No FTP yet', { text: 'It’s about what you could hold for an hour, and everything here is worked out from it. Say what yours is, or let InFlite see it in your rides.', acts: [{ id: 'numbers', label: 'Your numbers', href: '/fitness/numbers' }] }));
  const s = a.suggest; if (what && s && (s.what === 'ftp' || s.what === 'run')) { does.use = 'use'; parts.push(tell('suggest', `It may be ${s.value < (inForce(got.numbers, s.what, today)?.value ?? 0) === (s.what === 'ftp') ? 'less' : 'more'} by now`, { text: s.say, small: true, acts: [{ id: 'use', label: `Use ${hourName(s.what, s.value)}`, ...(off ? { off: true } : {}) }] })); }
  // (a goal: what it is, whether it'll be met in time, and how much of the way's behind them)
  const its = (a.goals ?? []).filter((g) => g.kind === 'ftp' || g.kind === 'kilo'), first = its.find((g) => !g.reached); if (what && first && first.share > 0) parts.push({ id: 'way', k: 'deepSplit', items: [{ id: 'been', part: Math.min(1, first.share), ink: 1, value: `${Math.round(first.share * 100)}%`, label: 'of the way there' }] });
  // (somebody who only runs is told nothing of watts)
  if (got.curve.length || got.efficiency.length || what === 'ftp' || !what && !a.feet) {
    const all = got.efficiency, beats = beatsFor(a.threshold), by = all.length >= ENOUGH ? beatsBy(all, beats) : null, l = a.long, after = l.is === 'here' ? afterTwoHours(l.one, got.curve.find((c) => c.at === 1200)?.value ?? 0, today) : null, facts: DeepFacts['items'] = [];
    if (by) facts.push({ id: 'same', value: by.by ? `${Math.abs(by.by)} W ${by.by > 0 ? 'more' : 'less'}` : 'The same', label: `at ${beats} beats a minute`, text: `${by.now} W now`, said: beatSaid(all, beats) }); if (after && after.share !== null) facts.push({ id: 'after', value: `${Math.round(after.share * 100)}%`, label: 'kept after two hours', part: Math.min(1, after.share), said: after.say });
    if (facts.length) parts.push({ id: 'more', k: 'deepFacts', items: facts });
    if (by) { const points = beatPoints(all, beats, today), said = beatSaid(all, beats); parts.push({ id: 'beats', k: 'line', title: 'Watts at the same heartbeat', value: `${by.now} W`, points: points.map((p) => p.value), says: `Watts at ${beats} beats a minute. ${said}`, ends: [cap(dayShort(all[0]!.day, today)), cap(dayShort(all.at(-1)!.day, today))] }, ...list('beats:each', all.map((p, i) => ({ id: `beat:${i}`, title: cap(dayShort(p.day, today)), end: `${Math.round(p.value * beats)} W` })).reverse().slice(0, 60), { fold: 'Each ride' }), ...quietly('beats:what', 'More watts for the same heartbeat is a stronger engine. Heat, tiredness and hills move it about, so look at the way it’s going and not at one ride.')); }
    else parts.push(tell('beats', 'Watts at the same heartbeat', { text: moreNeeded(all.length) || beatSaid(all, beats), small: true }));
    if (l.is === 'lost') { does.again = 'again'; parts.push(...list('after', [{ id: 'after:lost', title: 'Your long rides couldn’t be opened', glyph: 'cloud', tone: 'late', acts: [{ id: 'again', label: 'Try again' }] }], { title: 'After two hours' })); } else if (l.is !== 'waits') parts.push(tell('after', 'After two hours', { text: after ? [after.say, after.more].filter(Boolean).join(' ') : 'A ride of two and a half hours or longer, with power, and how well you hold on is here.', small: true }));
    if (after && l.is === 'here') parts.push(...list('after:ride', [{ id: 'after:is', title: l.brief.title, detail: cap(dayShort(l.brief.day, today)), glyph: 'bike', href: `/fitness/activities/${encodeURIComponent(l.brief.id)}` }]));
  }
  if (a.goals && (a.ftp || its.length)) {
    for (const g of its) does[`aim:${g.id}`] = { goal: g.id }; const more = its.length < 2; if (more) does['aim:new'] = 'goal';
    parts.push(...list('aims', [...its.map((g) => ({ id: `aim:${g.id}:row`, title: goalSaid(g, today), detail: goalOf(g, today, { ftp: a.seen, weight: a.weight }), end: `${Math.round(g.share * 100)}%`, glyph: 'flag', press: `aim:${g.id}` })), ...(more ? [{ id: 'aim:add', title: its.length ? 'Add another goal' : 'Set a goal', ...(its.length ? {} : { detail: 'Say what you’re working towards, and by when, and this says whether you’ll be there in time.' }), glyph: 'plus', ...(a.online ? { press: 'aim:new' } : { off: true, detail: 'That needs a connection.' }) }] : [])], { title: its.length > 1 ? 'Your goals' : 'A goal' }));
  }
  if (what) parts.push(...list('to', [{ id: 'to:numbers', title: 'Your numbers', detail: 'What it was on any day, your weight and your heart', glyph: 'edit', href: '/fitness/numbers' }]));
  return { does, paper: { title: 'What you can hold', look: 'plain', up: UP, parts } };
}
