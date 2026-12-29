// Fitness, for the app to draw: today's one answer first, how they are, the week, and what's beside it (../screens/fitness/overview.tsx). The sums and the
// words are the web's own. What's a sheet there is said by name here, and ./fitness.tsx opens it. Pure.
import type { AnswerOf, Check, FitBrief, Fitness, Session, Stretch } from '@inflite/contract';
import { minutesSaid } from '@inflite/ui/more/written.ts';
import { usedOf } from '../parts/fit/workout.ts';
import { cap, count, dateName, daysFrom, distance, height, listOf, weekdayName } from '../parts/words.ts';
import { FEEL, FELT, answerOf, barsOf, bestFor, feltAs, fromSaid, gainSaid, movedTo, offSaid, toldSaid, whyOf } from '../screens/fitness/season-words.ts';
import { ofLine, startOf, whenSize, type Of } from '../screens/fitness/starts.ts';
import { briefSaid, formSaid, linesOf, load, matchSaid, nextSaid, nightSaid, signed, sinceSaid, stateSaid, todayOf, weekSums, type Line } from '../screens/fitness/week.ts';
import { list, quietly } from './bits.ts';
import { acts, over, type Page } from './page-bits.ts';
import type { Act, Part, Row, Scene } from './paper.ts';

type After = AnswerOf<'fitness.after'>; type Connection = AnswerOf<'connections.list'>['connections'][number];
export type Press = { back: string } | { move: { of: Of; to: string } } | { change: Of } | { send: Of } | { felt: string } | { undo: string } | { over: Stretch } | { still: Stretch } | { tell: keyof Check } | 'ill' | 'hurt' | 'ask' | 'later' | 'save' | 'week';
export interface Asked {
  /** as it is by now (week.ts, asNow) */ f: Fitness; /** it's today's, and not from a day before */ fresh: boolean; today: string; now: number; zone: string; online: boolean; astra: boolean;
  week: ReturnType<typeof linesOf> | null; /** the plan's sessions still ahead */ ahead: Session[]; plan?: string; weekLost: boolean; done: FitBrief[] | null; after: After | null | undefined; /** what they did about it was put back */ kept: boolean;
  form: AnswerOf<'fitness.progress'>['days']; sources: { on: Connection[]; off: Connection[] } | null; stopped: { id: string; say: string; todo: string }[]; coming: string | null; sendSaid: string | null; /** it's waiting to be sent */ waits: boolean;
  /** what they're saying of themselves, while they are */ telling: Partial<Check> | null; later: boolean; busy: boolean; owner: boolean; guest: boolean; notes: Part[]; scene?: Scene;
}
interface Day { title: string; says?: string; parts: Part[] }
const HOW = [['sleep', 'Sleep'], ['legs', 'Legs'], ['mood', 'Mood']] as const;

/** A week as bars, each as long as what was asked of the day. */
export const weekBars = (days: ReturnType<typeof barsOf>['days'], title = 'This week'): Part => { const most = Math.max(1, ...days.map((x) => x.todo)); return { id: 'week', k: 'bars', title, rows: days.map((x) => ({ name: x.name, value: x.done && x.done >= x.todo ? `${x.word}, done` : x.word, part: x.todo / most })) }; };
export function fitnessPaper(a: Asked): { paper: Page; does: Record<string, Press> } {
  const { f, today, zone, now } = a, does: Record<string, Press> = {}, need = a.online && !a.busy ? {} : { off: true }, row = (id: string, title: string, o: Partial<Row> = {}): Row => ({ id, title, ...o }), press = (id: string, label: string, p: Press, o: Partial<Act> = {}): Act => { does[id] = p; return { id, label, ...o }; };
  const on = (a.sources?.on.length ?? 0) > 0, late = a.done?.slice(0, 3) ?? [], began = f.count > 0 || late.length > 0, plain = f.settings.plan.is === 'none', own = a.week?.find((x) => x.date === today)?.lines.filter((l: Line) => l.state === 'ahead' && !l.it) ?? [], head = { ...over(a.scene) };
  const places = acts('to', [{ id: 'season', label: 'Your season', href: '/fitness/season' }, { id: 'routes', label: 'Routes', href: '/fitness/routes' }, { id: 'progress', label: 'Progress', href: '/fitness/progress' }, { id: 'ride', label: 'Ride', href: '/fitness/ride' }, { id: 'friends', label: 'Friends', href: '/fitness/friends' }, { id: 'you', label: 'You', href: '/fitness/you' }]);
  const stopped = list('stopped', [...a.stopped.map((s) => row(`stopped:${s.id}`, s.say, { tone: 'late', glyph: 'cloud', acts: [{ id: `see:${s.id}`, label: s.todo, href: `/settings/connections/${s.id}` }] })), ...(a.coming ? [row('coming', a.coming, { glyph: 'clock' })] : [])]);
  const names = a.sources ? [...a.sources.on, ...a.sources.off].map((c) => c.name) : [], step = (id: string, title: string, detail: string, href: string, done = false) => row(id, title, { detail, href, glyph: done ? 'check' : 'next', ...(done ? { tone: 'past' as const } : {}) });
  const begin = began ? [] : list('begin', [step('bring', 'Bring in what you’ve done', a.guest ? 'From files you have' : `From ${names.length ? names.join(', ') : 'a watch or an app you use'}, or files you have`, '/fitness/sources', on), step('plan', 'Say when you can train', 'InFlite makes a plan that fits your week, and changes it as you go', '/fitness/plan/new', !plain), step('record', 'Record one now', 'With this phone or computer, and any sensors you have', '/fitness/record')]);
  const said = a.notes.filter((x) => x.k === 'say'), told = a.notes.filter((x) => x.k !== 'say');
  // (nothing connected, planned or recorded: the ways to begin are the whole of the page)
  if (!began && plain && !on && !f.next && !f.today.session && !own.length) return { does, paper: { title: 'Your training, in one place', says: 'Any of these is enough to begin with.', ...head, parts: [...said, ...begin, ...told, ...stopped, ...places] } };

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
      return { title: x.word, ...(x.why ? { says: x.why } : {}), parts: [...list('what', [row('what', x.what, { glyph: rest ? 'moon' : s?.sport === 'ride' ? 'bike' : s?.sport === 'run' || s?.sport === 'walk' ? 'shoes' : 'fitness', ...(s ? { href: `/fitness/session/${s.id}` } : {}), ...(best ? { detail: best.say } : {}) })]), ...acts('today', can), ...(a.waits ? quietly('waits', 'Waiting for a connection.') : [])] };
    };
    if (s || f.race?.day === today) return answer(); if (t.is === 'skipped') return { title: `${t.session.workout.name}, skipped`, says: next || 'What’s next is up to you.', parts: [] };
    if (own.length) { const all = own.map(ofLine), first = all[0]!; return { title: first.workout.name, says: whenSize(first, zone), parts: [...acts('today', [{ id: 'start', ...startOf(first, a.astra), kind: 'go' }, { id: 'open', label: 'Open it', href: `/fitness/session/${first.id}` }]), ...list('own', all.slice(1).map((x) => row(`own:${x.id}`, x.workout.name, { detail: whenSize(x, zone), href: `/fitness/session/${x.id}`, acts: [{ id: `start:${x.id}`, ...startOf(x, a.astra) }] })), { title: 'Today' })] }; }
    if (t.is === 'rest' || f.today.off) return answer();
    return { title: 'Nothing planned today', says: next || 'InFlite can make a plan that fits your week, and change it as you go.', parts: acts('today', [{ id: 'plan', label: 'Make a plan', kind: 'go', href: '/fitness/plan/new' }, { id: 'choose', label: 'Choose a workout', href: '/fitness/workouts' }]) };
  })();

  /* how they are */
  const off = f.today.off, bad = off && offSaid(off, today), { night, check, ready } = f.today, wants = f.settings.ask && !check && !night && !a.later;
  const how = !(a.fresh && (began || !plain)) ? [] : off && bad ? list('off', [row('off', bad.title, { ...(bad.detail ? { detail: bad.detail } : {}), glyph: off.kind === 'ill' ? 'ill' : 'plaster', acts: [press('over', bad.better, { over: off }, need), ...(bad.still ? [press('still', bad.still, { still: off }, need)] : []), ...(bad.worse ? [press('worse', 'It’s got worse', off.kind === 'ill' ? 'ill' : 'hurt', need)] : [])] })]) : acts('off', [press('ill', 'I’m ill', 'ill', { glyph: 'ill' }), press('hurt', 'Something hurts', 'hurt', { glyph: 'plaster' })]);
  const are = ((): Part[] => {
    if (!a.fresh) return []; const c = a.telling ?? (wants ? {} : null);
    if (c) { const whole = HOW.every(([k]) => c[k] !== undefined); return [...list('ask', [row('ask', 'How are you today?', { glyph: 'heart', ...(a.online ? {} : { detail: 'Saving it needs a connection.' }) })]), ...HOW.map(([k, label]): Part => { does[k] = { tell: k }; return { id: k, k: 'choose', label, items: FEEL.map((x) => ({ id: x.value, label: x.label })), on: c[k] === undefined ? '' : String(c[k]) }; }), ...acts('told', [press('save', a.busy ? 'Saving it' : 'Save', 'save', whole && a.online && !a.busy ? {} : { off: true }), press('later', check ? 'Leave it' : 'Not today', 'later')])]; }
    const from = nightSaid(night), said = check && toldSaid(check); if (!ready && !from.length && !said) return []; const why = whyOf(f.today.why), end = a.online && (said || f.settings.ask) ? { end: press('say', said ? 'Change it' : 'Say how you feel', 'ask') } : {};
    return [...(why.length ? list('why', why.map((w) => row(`why:${w.key}`, w.name, { detail: w.usual, end: w.value, glyph: w.glyph, ...(w.off ? { tone: 'late' as const } : {}) })), { title: 'Why', ...end }) : [...list('are', [row('are', ready?.word ?? 'Not known yet', { ...(ready ? { detail: ready.say, end: `${ready.score} out of 100` } : {}), glyph: 'heart' })], { title: 'How you are', ...end }), ...(from.length ? [{ id: 'night', k: 'figures', items: from.map(([value, label]) => ({ label: cap(label), value })) } satisfies Part] : [])]),
      ...quietly('said', [said && `You said: ${said}.`, fromSaid(!!night, !!said)].filter(Boolean).join(' '))];
  })(), moved = a.fresh && t.is === 'session' && f.today.session?.eased ? movedTo(f.today.session, [...a.ahead, ...(f.next ? [f.next] : [])]) : null, moves = moved ? list('moves', [row('moves', moved.title, { detail: moved.detail, href: moved.href, glyph: 'repeat' })], { title: 'What it moves' }) : [];

  /* the week, and beside it */
  const week = ((): Part[] => {
    if (!a.week) return a.weekLost ? list('week', [row('week', 'Your week couldn’t be opened', { glyph: 'cloud', tone: 'late', acts: [press('again:week', 'Try again', 'week')] })], { title: 'This week' }) : []; const b = barsOf(a.week, today, f.race), s = weekSums(a.week);
    return [...(a.week.some((d) => d.lines.length) ? [weekBars(b.days)] : quietly('week', 'Nothing planned or done this week yet.')), ...quietly('week:sum', [a.plan && `${a.plan}.`, s.asked.count > 0 && `${s.kept} of ${count(s.asked.count, 'session')} done.`].filter(Boolean).join(' ')), ...acts('week:to', [{ id: 'week:open', label: 'Open your week', href: '/fitness/plan' }])];
  })(), x = f.form, word = x && formSaid(x.form), points = a.form.map((d) => d.fitness);
  const form: Part[] = !x || !word ? f.count ? list('form', [row('form', 'Not enough to go on yet', { detail: 'Form comes from how hard each day was over the last six weeks. It’s here once there’s a little more to go by.', glyph: 'gauge' })], { title: 'Form' }) : [] : [...list('form', [row('form', word.word, { detail: word.say, glyph: 'gauge', href: '/fitness/progress' })], { title: 'Form' }), ...(points.length > 1 ? [{ id: 'fit', k: 'line', title: 'Fitness, last six weeks', value: String(x.fitness), detail: cap(sinceSaid(x.fitness, x.before)), points, says: `Fitness ${sinceSaid(x.fitness, x.before)}`, ends: [dateName(a.form[0]!.day, today), 'Today'] } satisfies Part] : []),
    { id: 'form:now', k: 'figures', items: [{ label: 'Fitness', value: String(x.fitness) }, { label: 'Tiredness', value: String(x.fatigue) }, { label: 'Form', value: signed(x.form) }] }, ...quietly('form:not', x.said < x.of && `${x.of - x.said} of your last ${x.of} activities don’t say how hard they were, so they aren’t in this.`)];
  const race = f.race && f.race.day >= today ? list('race', [row('race', f.race.name, { detail: f.race.day === today ? 'Today. Go well.' : `${count(daysFrom(today, f.race.day), 'day')} to go, on ${weekdayName(f.race.day)} ${dateName(f.race.day, today)}`, glyph: 'flag', ...(a.owner ? { href: `/fitness/races/${f.race.id}` } : {}) })], { title: 'Next race' }) : [];
  const lately = list('lately', late.map((b) => row(`did:${b.id}`, b.title, { detail: briefSaid(b, today), ...(b.load ? { end: `Load ${b.load}` } : {}), glyph: b.sport === 'ride' ? 'bike' : b.sport === 'run' || b.sport === 'walk' ? 'shoes' : 'fitness', href: `/fitness/activities/${b.id}` })), { title: 'Lately', end: { id: 'all', label: 'All of them', href: '/fitness/activities' } });
  const from = !a.sources || !a.sources.on.length && !a.sources.off.length ? [] : list('from', a.sources.on.length ? a.sources.on.map((c) => row(`from:${c.id}`, c.name, { detail: stateSaid(c, now, zone).say, href: `/settings/connections/${c.id}` })) : [row('from', 'Connect a watch or a service', { detail: cap(listOf(a.sources.off.slice(0, 4).map((c) => c.name), a.sources.off.length > 4 ? 'or' : 'and')) + (a.sources.off.length > 4 ? ' and more' : ''), href: '/fitness/sources' })], { title: 'Where it comes from', end: { id: 'sources', label: 'See all', href: '/fitness/sources' } });
  return { does, paper: { title: day.title, ...(day.says ? { says: day.says } : {}), ...head, parts: [...said, ...day.parts, ...told, ...stopped, ...begin, ...how, ...are, ...moves, ...week, ...form, ...race, ...lately, ...from, ...places] } };
}
