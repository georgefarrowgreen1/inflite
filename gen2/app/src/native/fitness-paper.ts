// Fitness, for the app to draw: today's one answer first, how they are, the week, and what's beside it (../screens/fitness/overview.tsx). The sums and the
// words are the web's own. What's a sheet there is said by name here, and ./fitness.tsx opens it. Pure.
import type { AnswerOf, Check, FitBrief, Fitness, Season, Session, Stretch } from '@inflite/contract';
import { minutesSaid, minutesShort } from '@inflite/ui/more/written.ts';
import { usedOf } from '../parts/fit/workout.ts';
import { cap, count, dateName, dayShort, daysFrom, distance, height, listOf, monthName, timeAt, weekdayName } from '../parts/words.ts';
import { FEEL, FELT, answerOf, barsOf, bestFor, feltAs, fromSaid, gainSaid, mainNext, movedTo, offSaid, pictureSaid, racesAhead, toldSaid, whyOf } from '../screens/fitness/season-words.ts';
import { ofLine, startOf, whenSize, type Of } from '../screens/fitness/starts.ts';
import { briefSaid, formSaid, linesOf, load, matchSaid, nextSaid, nightSaid, signed, sinceSaid, stateSaid, todayOf, weekSums, type Line } from '../screens/fitness/week.ts';
import { list, quietly } from './bits.ts';
import { blocksOf, hillsOf } from './fit-bits.ts';
import { acts, over, type Page } from './page-bits.ts';
import type { Act, Part, Row, Scene } from './paper.ts';

type After = AnswerOf<'fitness.after'>; type Connection = AnswerOf<'connections.list'>['connections'][number];
export type Press = { back: string } | { move: { of: Of; to: string } } | { change: Of } | { send: Of } | { felt: string } | { undo: string } | { over: Stretch } | { still: Stretch } | { tell: keyof Check } | 'ill' | 'hurt' | 'ask' | 'later' | 'save' | 'week';
export interface Asked {
  /** as it is by now (week.ts, asNow) */ f: Fitness; /** it's today's, and not from a day before */ fresh: boolean; today: string; now: number; zone: string; online: boolean; astra: boolean;
  week: ReturnType<typeof linesOf> | null; /** the plan's sessions still ahead */ ahead: Session[]; plan?: string; weekLost: boolean; done: FitBrief[] | null; after: After | null | undefined; /** what they did about it was put back */ kept: boolean;
  form: AnswerOf<'fitness.progress'>['days']; sources: { on: Connection[]; off: Connection[] } | null; stopped: { id: string; say: string; todo: string }[]; coming: string | null; sendSaid: string | null; /** it's waiting to be sent */ waits: boolean;
  /** what they're saying of themselves, while they are */ telling: Partial<Check> | null; later: boolean; busy: boolean; owner: boolean; guest: boolean; notes: Part[]; scene?: Scene;
  /** the app has the glass look (./here.ts) */ glass?: boolean; /** their year, for the way to the race. Only asked for with it */ season?: Season | null; /** it's the new app (./here.ts): it begins with their season, and it's one of the menu's places */ whole?: boolean;
}
interface Day { title: string; says?: string; parts: Part[] }
const HOW = [['sleep', 'Sleep'], ['legs', 'Legs'], ['mood', 'Mood']] as const;

/** A week as bars, each as long as what was asked of the day. Standing up, a day that's been done is as high as what was done, and one that hasn't is only its outline. */
export const weekBars = (days: ReturnType<typeof barsOf>['days'], today: string, glass = false): Part => { const most = Math.max(1, ...days.map((x) => x.todo)), title = 'This week'; if (glass) return { id: 'week', k: 'bars', title, stand: true, rows: days.map((x) => { const ahead = !x.done && x.todo > 0; return { name: x.name, value: `${cap(x.said.replace(/^[^:]*: /, ''))}${ahead && x.date >= today ? ', still to come' : ''}`, part: Math.min(1, (x.done || x.todo) / most), ...(ahead ? { ahead } : {}) }; }) };
  return { id: 'week', k: 'bars', title, rows: days.map((x) => ({ name: x.name, value: x.done && x.done >= x.todo ? `${x.word}, done` : x.word, part: x.todo / most })) }; };
/** How fit they've been, a week at a time, and how fit they'd get: up to `until`, or all of it. What's to come begins at now. */
export function yearLine(s: Season, o: { title: string; glass?: boolean; until?: string; now?: Season | null; value?: string; detail?: string }): Part[] {
  const next = s.weeks.slice(1).filter((w) => !o.until || w.from <= o.until), points = [...s.past.map((p) => p.fitness), s.fitness, ...next.map((w) => (o.now?.weeks.find((x) => x.from === w.from) ?? w).fitness)]; if (points.length <= 2) return [];
  return [{ id: 'year', k: 'line', title: o.title, ...(o.value ? { value: o.value } : {}), ...(o.detail ? { detail: o.detail } : {}), points, says: pictureSaid(s), ends: [monthName(s.past[0]?.from ?? s.from), o.until ? dateName(o.until, s.today) : monthName(s.weeks.at(-1)?.from ?? s.to)], ...(o.glass && next.length ? { ahead: s.past.length } : {}) }];
}
type Tiles = Extract<Part, { k: 'tiles' }>['items'];
/** Last night in three figures, each a way to their heart. */
function bodyOf(f: Fitness): Tiles {
  const n = f.today.night, why = whyOf(f.today.why); if (!n) return []; const one = (id: string, name: string, glyph: string, value: string | false | undefined | 0): Tiles => value ? [{ id, name, glyph, value, href: '/fitness/heart', ...((w) => w ? { detail: w.usual } : {})(why.find((w) => w.key === id)) }] : [];
  return [...one('rest', 'Resting', 'heart', n.rest && String(n.rest)), ...one('sleep', 'Asleep', 'moon', n.minutes && minutesShort(n.minutes)), ...one('hrv', 'HRV', 'gauge', n.hrv && `${Math.round(n.hrv)} ms`)];
}
/** What a tile says isn't said again under it, but for what's out of the ordinary (`off`). */
const besideBody = (are: Part[], body: Tiles, off: string[]): Part[] => !body.length ? are : are.flatMap((p): Part[] => { if (p.id === 'night') return []; if (p.id !== 'why' || p.k !== 'list') return [p]; const rows = p.rows.filter((r) => off.includes(r.id) || !body.some((b) => `why:${b.id}` === r.id)); return rows.length ? [{ ...p, rows }] : []; });
/** Today's answer, over what's next when there's something, and why under what can be done about it. `named`: what's next is their own, and says when for itself. */
function answered(day: Day, named: boolean): Part[] {
  if (!day.parts.some((p) => p.id === 'what')) return [{ id: 'answer', k: 'say', text: day.title, strong: true, size: 5 }, ...quietly('answer:why', day.says), ...day.parts];
  const at = day.parts.findIndex((p) => p.id === 'today') + 1 || 1; return day.parts.flatMap((p, i): Part[] => [p.id === 'what' && p.k === 'list' ? { ...p, title: named ? 'Today' : day.title } : p, ...(i === at - 1 && !named ? quietly('answer:why', day.says) : [])]);
}
const glyphOf = (sport: string | undefined) => sport === 'ride' ? 'bike' : sport === 'run' || sport === 'walk' ? 'shoes' : 'fitness';
export function fitnessPaper(a: Asked): { paper: Page; does: Record<string, Press> } {
  const { f, today, zone, now } = a, does: Record<string, Press> = {}, need = a.online && !a.busy ? {} : { off: true }, row = (id: string, title: string, o: Partial<Row> = {}): Row => ({ id, title, ...o }), press = (id: string, label: string, p: Press, o: Partial<Act> = {}): Act => { does[id] = p; return { id, label, ...o }; };
  const on = (a.sources?.on.length ?? 0) > 0, late = a.done?.slice(0, 3) ?? [], began = f.count > 0 || late.length > 0, plain = f.settings.plan.is === 'none', own = a.week?.find((x) => x.date === today)?.lines.filter((l: Line) => l.state === 'ahead' && !l.it) ?? [], head: Pick<Page, 'look' | 'scene'> = a.whole ? { look: 'plain' } : over(a.scene);
  // (what's wanted now and then is under one button in the corner, with the glass look)
  const aside: Act[] = [], corner = () => { const all: Act[] = [...(a.whole ? [{ id: 'heart', label: 'Your heart', glyph: 'heart', href: '/fitness/heart' }] : []), ...(aside.length ? [{ id: 'aside', label: 'More', glyph: 'more', acts: aside }] : [])]; return all.length ? { acts: all } : {}; };
  // (what's next, drawn: only where there's a session to draw)
  let drawn: Part[] = [];
  const places = a.glass ? list('to', [row('plan', 'Your week', { ...(a.plan ? { detail: a.plan } : {}), glyph: 'calendar', href: '/fitness/plan' }), row('season', 'Your season', { glyph: 'flag', href: '/fitness/season' }), row('routes', 'Routes', { glyph: 'route', href: '/fitness/routes' }), ...(a.astra ? [row('astra', 'Astra', { detail: 'Ride indoors', glyph: 'astra', href: '/astra' })] : []), row('progress', 'Progress', { glyph: 'fitness', href: '/fitness/progress' }), row('ride', 'Ride', { glyph: 'bike', href: '/fitness/ride' }), row('friends', 'Friends', { glyph: 'people', href: '/fitness/friends' }), row('you', 'You', { glyph: 'heart', href: '/fitness/you' })]) : acts('to', [{ id: 'season', label: 'Your season', href: '/fitness/season' }, { id: 'routes', label: 'Routes', href: '/fitness/routes' }, { id: 'progress', label: 'Progress', href: '/fitness/progress' }, { id: 'ride', label: 'Ride', href: '/fitness/ride' }, { id: 'friends', label: 'Friends', href: '/fitness/friends' }, { id: 'you', label: 'You', href: '/fitness/you' }]);
  const stopped = list('stopped', [...a.stopped.map((s) => row(`stopped:${s.id}`, s.say, { tone: 'late', glyph: 'cloud', acts: [{ id: `see:${s.id}`, label: s.todo, href: `/settings/connections/${s.id}` }] })), ...(a.coming ? [row('coming', a.coming, { glyph: 'clock' })] : [])]);
  const names = a.sources ? [...a.sources.on, ...a.sources.off].map((c) => c.name) : [], step = (id: string, title: string, detail: string, href: string, done = false) => row(id, title, { detail, href, glyph: done ? 'check' : 'next', ...(done ? { tone: 'past' as const } : {}) });
  const begin = began ? [] : list('begin', [step('bring', 'Bring in what you’ve done', a.guest ? 'From files you have' : `From ${names.length ? names.join(', ') : 'a watch or an app you use'}, or files you have`, '/fitness/sources', on), step('plan', 'Say when you can train', 'InFlite makes a plan that fits your week, and changes it as you go', '/fitness/plan/new', !plain), step('record', 'Record one now', 'With this phone or computer, and any sensors you have', '/fitness/record')]);
  const said = a.notes.filter((x) => x.k === 'say'), told = a.notes.filter((x) => x.k !== 'say');
  // (nothing connected, planned or recorded: the ways to begin are the whole of the page)
  if (!began && plain && !on && !f.next && !f.today.session && !own.length) return { does, paper: { title: 'Your training, in one place', says: 'Any of these is enough to begin with.', ...head, ...(a.whole ? corner() : {}), parts: [...said, ...begin, ...told, ...stopped, ...places] } };

  /* today */
  const t = todayOf(f), next = nextSaid(f.next, today), it = t.is === 'done' ? a.done?.find((x) => x.id === t.at) : undefined, n = usedOf(f.numbers);
  const day = ((): Day => {
    if (it) {
      const s = t.is === 'done' ? t.session : null, name = s?.workout.name ?? it.title, after = a.after, gain = after && gainSaid(after), its = [{ label: 'Time', value: minutesSaid(it.minutes) }, ...(it.distance ? [{ label: 'Distance', value: distance(it.distance) }] : []), ...(it.climb && it.climb >= 20 ? [{ label: 'Climbed', value: height(it.climb) }] : it.power ? [{ label: 'Average', value: `${it.power} W` }] : []), ...(it.load ? [{ label: 'Load', value: load(it.load) }] : [])];
      if (a.online) does.felt = { felt: it.id }; const words = [s && `Planned as ${s.workout.name}. ${matchSaid(s.is.minutes, it.minutes)}.`, next].filter(Boolean).join(' ');
      return { title: after?.best?.say ?? `${name}, done`, ...(after?.best ? { says: `${name}, done` } : {}), parts: [{ id: 'done', k: 'figures', items: its }, ...acts('look', [{ id: 'look', label: 'Look at it', kind: 'go', href: `/fitness/activities/${it.id}` }]),
        ...(a.online ? [{ id: 'felt', k: 'choose', label: 'How did it feel?', items: FELT.map((x) => ({ id: x.value, label: x.label })), on: feltAs(it.effort) } satisfies Part] : quietly('felt', 'Saying how it felt needs a connection.')),
        ...(gain ? list('gain', [row('gain', gain.say, { end: gain.by, glyph: 'gauge' })], { title: 'What it did' }) : []), ...(after?.changed && !a.kept ? list('changed', [row('changed', after.changed.say, { glyph: 'repeat', ...(after.changed.session ? { href: `/fitness/session/${after.changed.session}` } : {}), ...(after.changed.journal ? { acts: [press('undo', 'Keep it as it was', { undo: after.changed.journal }, need)] } : {}) })], { title: 'What changes' }) : []), ...quietly('planned', words)] };
    }
    if (t.is === 'done') return { title: `${t.session?.workout.name ?? 'Today’s activity'}, done`, says: [t.session?.state === 'reduced' && 'You cut it short.', !t.at && 'Nothing was recorded for it.', next].filter(Boolean).join(' '), parts: [] };
    const s = t.is === 'session' ? t.session : null, answer = (): Day => {
      const x = answerOf(f, s, { zone, today, n }), rest = x.is === 'rest', best = s && !rest ? bestFor(f, s, zone, now) : null, off = f.today.off, old = s && s.sport !== 'strength' && !rest && a.sendSaid;
      const can = s && rest ? [press('change', 'Change it', { change: s })] : s ? [{ id: 'start', ...startOf(s, a.astra), kind: 'go' as const }, s.eased ? press('hard', 'Do the hard one', { back: s.id }, need) : press('change', 'Change', { change: s }), ...(best?.at ? [press('move', `Put it at ${best.at}`, { move: { of: s, to: best.at } })] : []), ...(s.eased ? [press('change', 'Change it', { change: s })] : []), !!old && press('send', old, { send: s }, { glyph: 'computer' })]
        : x.word === 'Race day' ? [{ id: 'start', label: 'Record it', href: '/fitness/record', kind: 'go' as const }] : off?.kind === 'ill' || off?.kind === 'hurt' && off.worse ? [] : [{ id: 'walk', label: 'A short walk', href: '/fitness/record' }, { id: 'train', label: 'I want to train', href: '/fitness/workouts' }];
      // (what's next is the one thing on the glass: today's, or on a day of rest the next there is)
      const then = !a.glass || off?.kind === 'ill' || off?.kind === 'hurt' ? null : s && !rest ? s : rest && !s ? f.next : null, at = then?.starts ? timeAt(zone, then.starts) : '', more = can.filter((c) => !!c), what = then ? row('what', then.workout.name, { detail: [then === s ? at && `At ${at}.` : `${cap(dayShort(then.day, today))}${at ? ` at ${at}` : ''}`, best?.say].filter(Boolean).join(' ') || undefined, end: minutesShort(then.is.minutes), glyph: glyphOf(then.sport), href: `/fitness/session/${then.id}` }) : row('what', x.what, { glyph: rest ? 'moon' : glyphOf(s?.sport), ...(s ? { href: `/fitness/session/${s.id}` } : {}), ...(best ? { detail: best.say } : {}) });
      if (a.whole && then) drawn = blocksOf(then.workout, n);
      if (a.glass) aside.push(...more.filter((c, i) => i > 0 && (c.id === 'send' || c.id === 'change' && s?.eased)));
      return { title: x.word, ...(x.why ? { says: x.why } : {}), parts: [...list('what', [what]), ...acts('today', more.filter((c) => !aside.includes(c))), ...(a.waits ? quietly('waits', 'Waiting for a connection.') : [])] };
    };
    if (s || f.race?.day === today) return answer(); if (t.is === 'skipped') return { title: `${t.session.workout.name}, skipped`, says: next || 'What’s next is up to you.', parts: [] };
    if (own.length) { const all = own.map(ofLine), first = all[0]!; if (a.whole) drawn = blocksOf(first.workout, n); return { title: first.workout.name, says: whenSize(first, zone), parts: [...(a.whole ? list('what', [row('what', first.workout.name, { detail: whenSize(first, zone), glyph: glyphOf(first.sport), href: `/fitness/session/${first.id}` })]) : []), ...acts('today', [{ id: 'start', ...startOf(first, a.astra), kind: 'go' }, ...(a.whole ? [] : [{ id: 'open', label: 'Open it', href: `/fitness/session/${first.id}` }])]), ...list('own', all.slice(1).map((x) => row(`own:${x.id}`, x.workout.name, { detail: whenSize(x, zone), href: `/fitness/session/${x.id}`, acts: [{ id: `start:${x.id}`, ...startOf(x, a.astra) }] })), { title: 'Today' })] }; }
    if (t.is === 'rest' || f.today.off) return answer();
    return { title: 'Nothing planned today', says: next || 'InFlite can make a plan that fits your week, and change it as you go.', parts: acts('today', [{ id: 'plan', label: 'Make a plan', kind: 'go', href: '/fitness/plan/new' }, { id: 'choose', label: 'Choose a workout', href: '/fitness/workouts' }]) };
  })();

  /* how they are */
  const off = f.today.off, bad = off && offSaid(off, today), { night, check, ready } = f.today, wants = f.settings.ask && !check && !night && !a.later;
  const how = !(a.fresh && (began || !plain)) ? [] : off && bad ? list('off', [row('off', bad.title, { ...(bad.detail ? { detail: bad.detail } : {}), glyph: off.kind === 'ill' ? 'ill' : 'plaster', acts: [press('over', bad.better, { over: off }, need), ...(bad.still ? [press('still', bad.still, { still: off }, need)] : []), ...(bad.worse ? [press('worse', 'It’s got worse', off.kind === 'ill' ? 'ill' : 'hurt', need)] : [])] })]) : ((): Part[] => { const both = [press('ill', 'I’m ill', 'ill', { glyph: 'ill' }), press('hurt', 'Something hurts', 'hurt', { glyph: 'plaster' })]; if (!a.glass) return acts('off', both); aside.push(...both); return []; })();
  const asks = a.telling ?? (wants ? {} : null), are = ((): Part[] => {
    if (!a.fresh) return []; const c = asks;
    if (c) { const whole = HOW.every(([k]) => c[k] !== undefined); return [...list('ask', [row('ask', 'How are you today?', { glyph: 'heart', ...(a.online ? {} : { detail: 'Saving it needs a connection.' }) })]), ...HOW.map(([k, label]): Part => { does[k] = { tell: k }; return { id: k, k: 'choose', label, items: FEEL.map((x) => ({ id: x.value, label: x.label })), on: c[k] === undefined ? '' : String(c[k]) }; }), ...acts('told', [press('save', a.busy ? 'Saving it' : 'Save', 'save', whole && a.online && !a.busy ? {} : { off: true }), press('later', check ? 'Leave it' : 'Not today', 'later')])]; }
    const from = nightSaid(night), said = check && toldSaid(check); if (!ready && !from.length && !said) return []; const why = whyOf(f.today.why), end = a.online && (said || f.settings.ask) ? { end: press('say', said ? 'Change it' : 'Say how you feel', 'ask') } : {};
    return [...(why.length ? list('why', why.map((w) => row(`why:${w.key}`, w.name, { detail: w.usual, end: w.value, glyph: w.glyph, ...(w.off ? { tone: 'late' as const } : {}) })), { title: 'Why', ...end }) : [...list('are', [row('are', ready?.word ?? 'Not known yet', { ...(ready ? { detail: ready.say, end: `${ready.score} out of 100` } : {}), glyph: 'heart' })], { title: 'How you are', ...end }), ...(from.length ? [{ id: 'night', k: 'figures', items: from.map(([value, label]) => ({ label: cap(label), value })) } satisfies Part] : [])]),
      ...quietly('said', [said && `You said: ${said}.`, fromSaid(!!night, !!said)].filter(Boolean).join(' '))];
  })(), moved = a.fresh && t.is === 'session' && f.today.session?.eased ? movedTo(f.today.session, [...a.ahead, ...(f.next ? [f.next] : [])]) : null, moves = moved ? list('moves', [row('moves', moved.title, { detail: moved.detail, href: moved.href, glyph: 'repeat' })], { title: 'What it moves' }) : [];

  /* the week, and beside it */
  const week = ((): Part[] => {
    if (!a.week) return a.weekLost ? list('week', [row('week', 'Your week couldn’t be opened', { glyph: 'cloud', tone: 'late', acts: [press('again:week', 'Try again', 'week')] })], { title: 'This week' }) : []; const b = barsOf(a.week, today, f.race), s = weekSums(a.week);
    return [...(a.week.some((d) => d.lines.length) ? [weekBars(b.days, today, a.glass)] : quietly('week', 'Nothing planned or done this week yet.')), ...quietly('week:sum', [a.plan && `${a.plan}.`, s.asked.count > 0 && `${s.kept} of ${count(s.asked.count, 'session')} done.`].filter(Boolean).join(' ')), ...(a.glass ? [] : acts('week:to', [{ id: 'week:open', label: 'Open your week', href: '/fitness/plan' }]))];
  })(), s = a.glass && a.season || null, top = s && (mainNext(s) ?? racesAhead(s)[0]), way = s && top ? yearLine(s, { title: top.name, value: s.title, detail: s.say, glass: true, until: top.day }) : [], x = f.form, word = x && formSaid(x.form), points = a.form.map((d) => d.fitness);
  const form: Part[] = !x || !word ? f.count ? list('form', [row('form', 'Not enough to go on yet', { detail: 'Form comes from how hard each day was over the last six weeks. It’s here once there’s a little more to go by.', glyph: 'gauge' })], { title: 'Form' }) : [] : [...list('form', [row('form', word.word, { detail: word.say, glyph: 'gauge', href: '/fitness/progress' })], { title: 'Form' }), ...(points.length > 1 && !way.length ? [{ id: 'fit', k: 'line', title: 'Fitness, last six weeks', value: String(x.fitness), detail: cap(sinceSaid(x.fitness, x.before)), points, says: `Fitness ${sinceSaid(x.fitness, x.before)}`, ends: [dateName(a.form[0]!.day, today), 'Today'] } satisfies Part] : []),
    { id: 'form:now', k: 'figures', items: [{ label: 'Fitness', value: String(x.fitness) }, { label: 'Tiredness', value: String(x.fatigue) }, { label: 'Form', value: signed(x.form) }] }, ...quietly('form:not', x.said < x.of && `${x.of - x.said} of your last ${x.of} activities don’t say how hard they were, so they aren’t in this.`)];
  const race = way.length ? way : f.race && f.race.day >= today ? list('race', [row('race', f.race.name, { detail: f.race.day === today ? 'Today. Go well.' : `${count(daysFrom(today, f.race.day), 'day')} to go, on ${weekdayName(f.race.day)} ${dateName(f.race.day, today)}`, glyph: 'flag', ...(a.owner ? { href: `/fitness/races/${f.race.id}` } : {}) })], { title: 'Next race' }) : [];
  const lately = list('lately', late.map((b) => row(`did:${b.id}`, b.title, { detail: briefSaid(b, today), ...(b.load ? { end: `Load ${b.load}` } : {}), glyph: b.sport === 'ride' ? 'bike' : b.sport === 'run' || b.sport === 'walk' ? 'shoes' : 'fitness', href: `/fitness/activities/${b.id}` })), { title: 'Lately', end: { id: 'all', label: 'All of them', href: '/fitness/activities' } });
  const from = !a.sources || !a.sources.on.length && !a.sources.off.length ? [] : list('from', a.sources.on.length ? a.sources.on.map((c) => row(`from:${c.id}`, c.name, { detail: stateSaid(c, now, zone).say, href: `/settings/connections/${c.id}` })) : [row('from', 'Connect a watch or a service', { detail: cap(listOf(a.sources.off.slice(0, 4).map((c) => c.name), a.sources.off.length > 4 ? 'or' : 'and')) + (a.sources.off.length > 4 ? ' and more' : ''), href: '/fitness/sources' })], { title: 'Where it comes from', end: { id: 'sources', label: 'See all', href: '/fitness/sources' } });
  if (a.whole) {
    // (its title's the place, as the menu has it, so today's answer is over what's next, or by itself where nothing is)
    const hills = s ? hillsOf(s, { owner: a.owner, href: '/fitness/season' }) : [], body = asks || !a.fresh ? [] : bodyOf(f), feels = asks ? [] : besideBody(are, body, whyOf(f.today.why).filter((w) => w.off).map((w) => `why:${w.key}`));
    // (all that was there may be on the tiles, and its button's still wanted)
    const say = are.find((p) => p.id === 'why'); if (!asks && say?.k === 'list' && say.end && !feels.some((p) => p.id === 'why')) aside.push(say.end);
    return { does, paper: { title: 'Fitness', ...head, ...corner(), parts: [...hills, ...a.notes, ...drawn, ...answered(day, own.length > 0 && t.is !== 'session'), ...stopped, ...begin, ...how, ...(asks ? are : []), ...moves, ...week, ...(body.length ? [{ id: 'body', k: 'tiles', items: body } satisfies Part] : []), ...feels, ...(hills.length ? [] : race), ...form, ...lately, ...from, ...places] } };
  }
  if (a.glass) return { does, paper: { title: day.title, ...(day.says ? { says: day.says } : {}), ...head, ...corner(), parts: [...said, ...day.parts, ...told, ...stopped, ...begin, ...how, ...(asks ? are : []), ...moves, ...week, ...race, ...(asks ? [] : are), ...form, ...lately, ...from, ...places] } };
  return { does, paper: { title: day.title, ...(day.says ? { says: day.says } : {}), ...head, parts: [...said, ...day.parts, ...told, ...stopped, ...begin, ...how, ...are, ...moves, ...week, ...form, ...race, ...lately, ...from, ...places] } };
}
