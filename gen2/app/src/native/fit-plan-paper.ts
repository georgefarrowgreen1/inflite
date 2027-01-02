// Their plan, for the app to draw (../screens/fitness/plan.tsx): a week as a skyline, each day's session standing as the shape it is, and the weeks to come up to the race. The words and the sums are the web's own. Pure.
import type { AnswerOf, Fitness, Season } from '@inflite/contract';
import { minutesShort } from '@inflite/ui/more/written.ts';
import { sizeOf, usedOf } from '../parts/fit/workout.ts';
import { addDays, cap, count, dateName, dayAt, dayShort, daysFrom, timeAt, weekdayName } from '../parts/words.ts';
import { bestFor, lastsSaid, mainNext, offSaid, phaseSaid, racesAhead } from '../screens/fitness/season-words.ts';
import { indoors, ofLine, startOf, type Of } from '../screens/fitness/starts.ts';
import { PHASES, fitsSaid, hardSaid, headSaid, lightSaid, loadOf, matchSaid, minutesOf, mondayOf, saidOf, weekName, weekSums, type FullDay, type Line, type Phase, type PlanWeek, type Week } from '../screens/fitness/week.ts';
import { list, quietly } from './bits.ts';
import { weekName as farName } from './fit-bits.ts';
import { acts, type Page } from './page-bits.ts';
import type { Act, Part, Row } from './paper.ts';
import type { PlanBar, PlanCard, PlanDay } from './parts-plan.ts';
import { bitsOf } from './plan-bits.ts';

export type Press = { move: Of } | { menu: string; at: number } | { turn: -1 | 0 | 1 } | 'carry' | 'week' | 'ill' | 'hurt' | 'away' | 'end';
export interface Asked {
  f: Fitness; plan: Week['plan']; from: string; days: FullDay[]; /** the day they came here for */ day?: string; today: string; now: number; zone: string; astra: boolean; /** the app records a ride indoors (./here.ts, `insides`) */ inside?: boolean; owner: boolean;
  /** what can be done with each, by its id, as the web's own menu has it (change.tsx, menuOf): moving it first */ menus: Record<string, { label: string; href?: string }[]>; /** those that wait for a connection */ waits: string[];
  /** every week there is of it, or none while it isn't known */ weeks: PlanWeek[]; phase: Phase; season: Season | null; changed: AnswerOf<'plan.get'>['changed']; notes: Part[];
}
const glyphOf = (sport: string | undefined) => sport === 'ride' ? 'bike' : sport === 'run' || sport === 'walk' ? 'shoes' : 'fitness', two = (n: number) => Math.round(n * 100) / 100, NTH = ['', 'one', 'two', 'three'];

/* ---- the weeks to come ---- */
/** From two weeks ago up to the race, or three months of them. How long one is comes from the sessions there are of it, and from the season where it's too far off to have any. */
export function weeksPart(a: Pick<Asked, 'weeks' | 'season' | 'today' | 'from'> & { race: Fitness['race'] }): Part[] {
  const now = mondayOf(a.today), its = new Map(a.weeks.map((w) => [w.from, w])), s = a.season?.weeks.length ? a.season : null, main = s && (mainNext(s) ?? racesAhead(s)[0]), race = main ?? (a.race && a.race.day >= a.today ? a.race : null), to = race && mondayOf(race.day), long = (n: number) => n > 0 ? minutesShort(n) : 'Rest';
  const of = (from: string, minutes: number, detail: string | undefined): Omit<PlanBar, 'part'> & { minutes: number } => { const w = its.get(from), known = !!w?.minutes, m = known ? w.minutes : minutes, name = farName(from, now, a.today), flag = race && to === from ? race.name : undefined; return { from, minutes: m, label: w?.n ? `Week ${w.n}${from === now ? ', this week' : ''}` : name, value: known || !m || from < now ? long(m) : `About ${long(m)}`, ...(detail ? { detail } : {}), is: from < now ? 'past' : from === now ? 'now' : 'ahead', ...(flag ? { flag } : {}) }; };
  const more = (w: PlanWeek | undefined, phase: string | undefined) => [phase, w?.minutes && w.from >= now && w.hard ? hardSaid(w.hard) : ''].filter(Boolean).join(', ') || undefined, all = !s
    ? a.weeks.filter((w) => w.from >= addDays(now, -14) && (w.minutes || w.from >= now)).map((w) => of(w.from, 0, more(w, w.phase ? PHASES[w.phase] : undefined)))
    : [...s.past.filter((p) => p.from < now).slice(-2).map((p) => of(p.from, p.minutes, undefined)), ...s.weeks.filter((w) => w.from >= now).slice(0, Math.min(24, to && to >= now ? daysFrom(now, to) / 7 + 1 : 12)).map((w) => of(w.from, w.minutes, more(its.get(w.from), phaseSaid(w))))];
  if (all.filter((w) => w.is !== 'past').length < 2) return []; const most = Math.max(1, ...all.map((w) => w.minutes)), items = all.map(({ minutes, ...w }) => ({ ...w, part: two(minutes / most) })), left = race ? daysFrom(a.today, race.day) : 0;
  return [{ id: 'week', k: 'weeks', title: 'The weeks to come', ...(race ? { end: left === 0 ? `${race.name} today` : `${race.name} in ${left < 14 ? count(left, 'day') : lastsSaid(Math.round(left / 7) * 7)}` } : {}), says: `The weeks to come${race ? `, up to ${race.name}` : ''}`, on: Math.max(0, items.findIndex((w) => w.from === a.from) < 0 ? items.findIndex((w) => w.is === 'now') : items.findIndex((w) => w.from === a.from)), items }];
}

export function planPaper(a: Asked): { paper: Page; does: Record<string, Press> } {
  const { f, today, zone, from } = a, does: Record<string, Press> = {}, press = (id: string, label: string, p: Press, o: Partial<Act> = {}): Act => { does[id] = p; return { id, label, ...o }; }, row = (id: string, title: string, o: Partial<Row> = {}): Row => ({ id, title, ...o });
  const here = from === mondayOf(today), n = usedOf(f.numbers), off = f.today.off, bad = off && offSaid(off, today), first = a.days.find((d) => d.date === today)?.lines.find((l) => l.state === 'ahead')?.id;
  // (what isn't about the session itself: the same three the front page and the season have)
  const unwell = (): Act => ({ id: 'off', label: 'I’m not up to it', glyph: 'ill', small: true, acts: [...(bad ? [{ id: 'off:is', label: bad.title, glyph: 'heart', href: '/fitness' }] : [press('ill', 'I’m ill', 'ill', { glyph: 'ill' }), press('hurt', 'Something hurts', 'hurt', { glyph: 'plaster' })]), press('away', 'Time off', 'away', { glyph: 'trip' })] });
  const cardOf = (l: Line, day: string): PlanCard => {
    const { item: i, it, state } = l, time = i.starts && timeAt(zone, i.starts), size = [time, sizeOf({ minutes: minutesOf(l), load: Math.round(loadOf(l)) }, i.data.sport)].filter(Boolean).join(', '), own = it && bitsOf(it.workout, n, 48), bits = own?.length ? own : [[Math.max(1, minutesOf(l)), .34, 0]] satisfies PlanCard['bits'], base = { id: l.id, title: i.title, ...(size ? { says: size } : {}), glyph: glyphOf(i.data.sport), state, bits };
    if (state === 'done' && !i.data.planned) return { ...base, href: `/fitness/activities/${i.id}`, ...(it ? { note: `Planned as ${it.workout.name}. ${matchSaid(it.is.minutes, i.data.minutes ?? 0)}.` } : {}) };
    const href = `/fitness/session/${i.id}`; if (state === 'done' || state === 'skipped') return { ...base, href, note: state === 'skipped' ? 'Skipped' : it?.state === 'reduced' ? 'Done, and cut short' : 'Done, with nothing recorded' };
    const of = { ...ofLine(l), day }, start = l.id === first, best = start && f.today.session?.id === l.id && !indoors(of) ? bestFor(f, of, zone, a.now) : null, menu = a.menus[l.id] ?? [], begin = startOf(of, a.astra, a.inside), move = press(`move:${l.id}`, menu[0]?.label === 'Move' || !menu[0] ? 'Move it' : menu[0].label, { move: of }, { glyph: 'calendar', ...(start ? { small: true } : {}) });
    const note = a.waits.includes(l.id) ? 'Waiting for a connection' : state === 'missed' ? 'Not done' : it?.eased?.say ?? it?.why;
    return { ...base, href, ...(best ? { says: `${size}. ${best.say}` } : {}), ...(note ? { note } : {}), ...(state === 'ahead' ? { carry: true as const } : {}), acts: start ? [{ id: 'start', ...begin, kind: 'go', ...(begin.label === 'Start' ? { glyph: 'play' } : {}) }, move, unwell()] : [move],
      ...(menu.length > 1 ? { more: menu.slice(1).map((m, k): Act => m.href ? { id: `menu:${l.id}:${k + 1}`, label: m.label, href: m.href } : press(`menu:${l.id}:${k + 1}`, m.label, { menu: l.id, at: k + 1 })) } : {}) };
  };
  const days = a.days.map((d): PlanDay => {
    const cards = d.lines.map((l) => cardOf(l, d.date)), is = d.date === today, race = f.race?.day === d.date ? f.race.name : undefined, none = d.date < today ? 'Nothing recorded' : race ? 'Race day' : 'Rest', name = is ? 'Today' : weekdayName(d.date);
    return { day: d.date, short: weekdayName(d.date).slice(0, 1), name: `${name}, ${dateName(d.date, today)}`, says: `${name}: ${[race && `${race}, race day`, ...cards.map((c) => `${c.title}${{ ahead: '', done: ', done', missed: ', not done', skipped: ', skipped' }[c.state]}`)].filter(Boolean).join('; ') || none}`, ...(is ? { today: true as const } : {}), ...(d.date < today ? { past: true as const } : {}), ...(cards.some((c) => c.state === 'done') && cards.every((c) => c.state === 'done') ? { ticked: true as const } : {}), ...(race ? { race } : {}), cards, none, ...(is && !cards.length ? { acts: [{ id: 'train', label: race ? 'Record it' : 'I want to train', href: race ? '/fitness/record' : '/fitness/workouts' }, unwell()] } : {}) };
  });
  const sum = weekSums(a.days), any = days.some((d) => d.cards.length), nth = a.season?.weeks.find((w) => w.from === from), phase = a.phase ?? nth?.phase ?? null, head = here ? headSaid(a.plan, phase) : undefined, title = head ? !/,/.test(head) && nth?.nth && (phase === 'build' || phase === 'base') ? `${head}, week ${NTH[nth.nth] ?? nth.nth}` : head : weekName(from, today), said = any ? saidOf(sum.done.minutes, sum.left.minutes, minutesShort) : '';
  const on = days.find((d) => d.day === a.day) ?? days.find((d) => d.today) ?? days.find((d) => d.cards.length) ?? days[0]!, light = lightSaid(a.days), empty = any ? '' : from >= mondayOf(today) ? 'Nothing’s planned this far ahead yet. Your plan is made as you go, so that it can follow how you’re doing.' : 'Nothing was planned or recorded that week.';
  const begins = f.settings.plan.is === 'programme' && mondayOf(f.settings.plan.from) > today ? mondayOf(f.settings.plan.from) : '', name = a.plan?.name ?? 'Your plan', which = a.plan?.week && a.plan.of ? `Week ${a.plan.week} of ${a.plan.of}` : '';
  const its = list('plan', [row('plan:name', name, { ...(begins || which ? { detail: begins ? `It begins on ${weekdayName(begins)} ${dateName(begins, today)}.` : which } : {}), glyph: 'calendar' }), ...(f.race && f.race.day >= today ? [row('plan:race', f.race.name, { detail: `${weekdayName(f.race.day)} ${dateName(f.race.day, today)}, ${count(daysFrom(today, f.race.day), 'day')} to go`, glyph: 'flag', ...(a.owner ? { href: `/fitness/races/${encodeURIComponent(f.race.id)}` } : {}) })] : []), ...fitsSaid(f.settings).map(([label, value], i) => row(`plan:fits:${i}`, label, { detail: value }))], { title: 'This plan', end: { id: 'plan:change', label: 'Change your week', href: '/fitness/plan/new' } });
  const [last] = a.changed, turn = [press('before', 'The week before', { turn: -1 }, { glyph: 'back', small: true }), ...(here ? [] : [press('here', 'This week', { turn: 0 })]), press('after', 'The week after', { turn: 1 }, { glyph: 'next', small: true })]; does.carry = 'carry'; does.week = 'week';
  return { does, paper: { title, ...([here ? '' : phase && any ? PHASES[phase] : '', said].some(Boolean) ? { says: [here ? '' : phase && any ? PHASES[phase] : '', said].filter(Boolean).join('. ') } : {}), look: 'plain', up: { href: '/fitness', label: 'Fitness' },
    acts: [{ id: 'change', label: 'Change your plan', glyph: 'edit', acts: [{ id: 'change:week', label: 'Change your week', glyph: 'edit', href: '/fitness/plan/new' }, { id: 'month', label: 'See the month', glyph: 'calendar', href: '/fitness/plan?as=month' }, { id: 'workouts', label: 'Workouts', glyph: 'list', href: '/fitness/workouts' }, ...(bad ? [] : [press('ill', 'I’m ill', 'ill', { glyph: 'ill' }), press('hurt', 'Something hurts', 'hurt', { glyph: 'plaster' })]), press('away', 'Time off', 'away', { glyph: 'trip' }), press('end', 'End this plan', 'end', { glyph: 'stop' })] }],
    parts: [...a.notes.filter((x) => x.k === 'say'), { id: 'days', k: 'skyline', from, on: on.day, says: here ? 'Your week, a day at a time' : `${weekName(from, today)}, a day at a time`, days }, ...a.notes.filter((x) => x.k !== 'say'), ...quietly('light', empty || light), ...acts('turn', turn), ...weeksPart({ ...a, race: f.race }), ...its,
      ...(last ? list('changed', a.changed.slice(0, 3).map((x, i) => row(`changed:${i}`, x.say, { detail: cap(dayShort(dayAt(zone, x.at), today)), glyph: 'repeat' })), { title: 'What it has changed' }) : [])],
  } };
}
