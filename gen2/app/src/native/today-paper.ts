// What Today has on it, for the app to draw: the same one thing that matters now, the same order and the same words as the web's own (../parts/today-page.tsx), all of
// it from ../parts/today.ts. And what each thing pressed there does, by its id, which ./today.tsx sees to. Pure.
import type { DayShows } from '@inflite/contract';
import { over, type View } from '../parts/days.ts';
import { hrefOf, type Action, type Moment } from '../parts/kinds.ts';
import { asks, hidden, orderOf } from '../parts/shows.ts';
import { glyphFor } from '../parts/sky.ts';
import { actionOf, buttonsOf, comingSaid, comingUp, glyphOf, isLate, joinAt, kindIn, nowOf, partsOf, placeOf, rainSaid, saysOf, wayTo, type Do } from '../parts/today.ts';
import { addDays, cap, dayAt, degrees, instantOn, timeAt, weekdayName } from '../parts/words.ts';
import { addActs, sayAct } from './add-acts.ts';
import { bornOf, list, missing, type Away } from './bits.ts';
import { acts, hoursOf, over as stands, type Page } from './page-bits.ts';
import type { Act, Face, Part, Row, Scene } from './paper.ts';

export type Shown = View & { hid?: number };
export interface Asked {
  days: Shown[]; now: number; today: string; /** theirs, which their own events are changed by */ zone: string; /** next week's known, or can't be */ known: boolean; shows: DayShows; astra: boolean; connects: boolean; missing: Away[] | undefined;
  /** where somebody's written to */ write: (person: string) => string; /** ticked here already */ isOn: (m: Moment, a: Action) => boolean; /** every to-do shows */ every: boolean; face: (id: string, name: string) => Face;
  scene?: Scene; /** the shell's words, and an answer that's old */ notes: Part[]; /** what's to be seen to about the account, or is left to set up */ needs: Part[]; /** the calendar's still on its way from the older InFlite */ onWay?: { title: string; says: string } | null;
  /** the app has the glass look, and what came with it (./here.ts) */ glassy?: boolean; /** it's the app that was built from the ground up: the day is a wheel under the sun, so what's on that isn't listed again */ whole?: boolean;
}
/** What pressing something does. `out`: somewhere that isn't InFlite. */
export type Press = { act: Action; title: string } | { tick: Moment; act: Action } | { out: string } | 'add' | 'choose' | 'every';
/** How many to-dos show before the rest are asked for. */
const FEW = 4;

/** Everything today with a time, those that have been as well, for along the sun's way over the lake. (What's still being asked, voted on or carried by a bird isn't somewhere to be) */
export function arcOf(d: View, today: string, face: Asked['face'], tick?: (m: Moment) => Row['tick']): Extract<Part, { k: 'arc' }> {
  const its = d.moments.filter((m) => m.slot === 'timed' && m.at && dayAt(d.zone, m.at) === today && !asks(m) && m.type !== 'message' && !(m.type === 'event' && m.id.includes('#'))).toSorted((x, y) => Date.parse(x.at!) - Date.parse(y.at!));
  return { id: 'arc', k: 'arc', items: its.map((m) => { const time = timeAt(d.zone, m.at!), who = m.with?.[0], { title, detail } = saysOf(m), todo = tick?.(m); return { id: m.id, at: Math.round((Number(time.slice(0, 2)) + Number(time.slice(3, 5)) / 60) * 100) / 100, time, title, ...(detail ? { detail } : {}), ...(who ? { face: face(who.id, who.name) } : { glyph: m.sealed ? 'lock' : glyphOf(m) }), href: hrefOf(m), ...(todo ? { tick: { id: todo.id, on: todo.on } } : {}) }; }) };
}
/** What the wheel ends on: the day after, by its first thing where that's known. */
export function afterOf(next: Shown | undefined, date: string, day: string, today: string): Part[] {
  const first = next?.moments.filter((m) => m.slot === 'timed' && m.at && !asks(m) && m.type !== 'message' && !(m.type === 'event' && m.id.includes('#'))).toSorted((x, y) => Date.parse(x.at!) - Date.parse(y.at!))[0], on = /^To/.test(day) ? day.toLowerCase() : `on ${day}`;
  const detail = !next ? undefined : first ? `${day} starts at ${timeAt(next.zone, first.at!)}` : next.moments.length || next.hid ? `Nothing at a set time ${on}` : `Nothing planned ${on}`;
  return list('after', [{ id: 'after', title: 'That’s the day', ...(detail ? { detail } : {}), glyph: 'moon', href: date === today ? '/' : `/day/${date}` }]);
}
/** The hour it is there, to five minutes: with no weather there's no scene to say it (scene.ts), and a page that's the same isn't said again. */
export function hourNow(zone: string, now: number): number { const t = timeAt(zone, now); return Math.round(Math.floor((Number(t.slice(0, 2)) + Number(t.slice(3, 5)) / 60) * 12 + 1e-6) / 12 * 100) / 100; }
/** What's to do is pulled to a side as well as ticked: done, or for the day after. (One that comes round again has its own next day, and moving this one would move all of them, so it's only done) */
export function pullsOf(m: Moment, tick: Action | undefined, to: string, label: string, does: Record<string, Press>): Pick<Row, 'right' | 'left'> {
  if (!tick) return {}; const body = tick.body as { version?: number; data?: Record<string, unknown> } | undefined; does[`done:${m.id}`] = { tick: m, act: tick }; const right: Act = { id: `done:${m.id}`, label: tick.label, glyph: 'check' };
  if (m.type !== 'task' || m.slot !== 'to-do' || tick.route !== 'items.change' || body?.version === undefined || m.repeats) return { right };
  does[`later:${m.id}`] = { act: { kind: 'move', label: `Move to ${/^To/.test(label) ? label.toLowerCase() : label}`, route: 'items.change', params: tick.params, body: { version: body.version, data: { due: to } } }, title: m.title }; return { right, left: { id: `later:${m.id}`, label, glyph: 'clock' } };
}
export function todayPaper(a: Asked): { paper: Page; does: Record<string, Press> } | null {
  const { now, today } = a, d = a.days.find((x) => x.date === today); if (!d) return null; const zone = d.zone, does: Record<string, Press> = {};
  const p = partsOf(d.moments, now, today), tomorrow = a.days.find((x) => x.date === addDays(today, 1)), nothing = !a.days.some((x) => x.moments.length || x.hid);
  const is = nowOf(p, { now, today, zone, weather: d.weather, tomorrow, unsure: !tomorrow, astra: a.astra, reach: a.write, new_: nothing && a.known, connects: a.connects }), done = is.is === 'over' && (now >= Date.parse(instantOn(zone, today, '18:00')) || !p.todo.length);
  // (what's said at the top isn't said again under it)
  const told = is.m && is.is !== 'free' ? is.m.id : undefined, coming = p.next.filter((m) => m.id !== told), anytime = p.none.filter((m) => m.id !== told);
  // (in glass, the card under the lake is what the headline's about for as long as that's still to come, and the menu says the same on other pages)
  const glassy = !!a.glassy, about = glassy && told && is.m!.slot === 'timed' && is.m!.at && Date.parse(is.m!.at) > now ? is.m : undefined, first = about?.id ?? coming.find((m) => !asks(m))?.id;

  const button = (id: string, x: Action, title: string): Act => { if (x.href && !x.route) return x.href.startsWith('/') ? { id, label: x.label, href: x.href } : (does[id] = { out: x.href }, { id, label: x.label }); does[id] = { act: x, title }; return { id, label: x.label }; };
  const row = (m: Moment, plain = false): Row => {
    const tick = plain ? undefined : m.actions.find((x) => x.kind === 'done' || x.kind === 'pay'), late = isLate(m, now, today), some = plain ? m.actions.filter((x) => x.kind === 'undo') : buttonsOf(m, is, first), who = m.with?.[0], says = saysOf(m), said = late && m.slot === 'timed' ? `Was for ${timeAt(zone, m.at!)}` : says.detail;
    const time = m.slot === 'timed' && m.at && !late ? timeAt(zone, m.at) : undefined, end = time ?? (m.sealed ? 'Sealed' : m.session ? undefined : m.from), was = plain || over(m, now); if (tick) does[`tick:${m.id}`] = { tick: m, act: tick };
    return { id: m.id, title: says.title, ...(said ? { detail: said } : {}), ...(end ? { end } : {}), ...(late && !was ? { tone: 'late' } : was ? { tone: 'past' } : {}), href: hrefOf(m),
      ...(tick ? { tick: { id: `tick:${m.id}`, on: a.isOn(m, tick), todo: true } } : who ? { face: a.face(who.id, who.name) } : m.type === 'person' ? { face: a.face(m.item ?? m.id, bornOf(m.title)) } : { glyph: m.sealed && time ? 'lock' : glyphOf(m) }), ...(some.length ? { acts: some.map((x, i) => button(`${x.kind}${i}:${m.id}`, x, m.title)) } : {}) };
  };
  // (nothing more has a time, so in glass the card is the day after, which opens it)
  const alone = glassy && !about && (done || !coming.length) && !nothing && !!tomorrow;
  // the one or two things that can be done about it
  const press = (x: Do | undefined, main: boolean): Act | undefined => {
    if (!x) return; const id = `now:${x.does}`, kind = main ? { kind: 'go' as const } : {}, at = { id, label: x.label, ...kind }; if (x.does === 'add') { does[id] = 'add'; return at; } if (x.does === 'way' || x.does === 'join') { does[id] = { out: x.does === 'join' ? joinAt(is.m!)! : wayTo(is.m!.where!) }; return at; }
    const href = placeOf(x, is.m, today, a.write); if (href) return { ...at, href }; const act = actionOf(x, is.m, a); if (!act) return; does[id] = { act, title: is.m!.title }; return at;
  };
  const onWay = is.is === 'new' && a.onWay, can = onWay ? [{ id: 'now:bring', label: 'See how it’s going', href: '/settings/bring' }] : [press(is.go, !!is.go), !(alone && is.or?.does === 'tomorrow') && press(is.or, false), !!told && !about && is.go?.does !== 'open' && { id: 'now:open', label: 'Open it', href: hrefOf(is.m!) }];

  const whole4 = !!a.whole, arc = glassy ? arcOf(d, today, a.face, whole4 ? (m) => row(m).tick : undefined) : undefined, held = new Set(whole4 ? arc!.items.map((x) => x.id) : []);
  const pulled = (m: Moment): Row => whole4 ? { ...row(m), ...pullsOf(m, m.actions.find((x) => x.kind === 'done' || x.kind === 'pay'), addDays(today, 1), 'Tomorrow', does) } : row(m);
  const most = p.todo.length <= FEW + 1 ? p.todo.length : FEW, left = p.todo.filter((m) => { const t = m.actions.find((x) => x.kind === 'done' || x.kind === 'pay'); return !t || !a.isOn(m, t); }).length; if (most < p.todo.length) does['to-do'] = 'every';
  const todo = list('to-do', p.todo.slice(0, a.every ? p.todo.length : most).map(pulled), { title: left ? `${left} to do` : 'All done', ...(most < p.todo.length ? { end: { id: 'to-do', label: a.every ? 'Show fewer' : 'See all' } } : {}) });
  // the hours ahead, and what's on today at no time of it, in the order they've put them in
  const w = d.weather, hours = w?.hours.filter((h) => Date.parse(h.at) + 36e5 > now).slice(0, 12) ?? [], kinds = orderOf(a.shows), of = (k: string) => anytime.filter((m) => kindIn(m) === k), off = hidden(a.shows);
  const sky = w && hours.length > 2 ? [{ id: 'sky', k: 'list', rows: [{ id: 'sky', title: rainSaid(w.say), ...(w.old ? { detail: `As forecast at ${timeAt(zone, w.old)}` } : w.say.split(/(?<=\.)\s/)[1] ? { detail: w.say.split(/(?<=\.)\s/)[1] } : {}), glyph: glyphFor(hours[0]!.sky), end: degrees(hours[0]!.temp), href: '/weather' }] }, { id: 'hours', k: 'hours', items: hoursOf(hours, zone, today) }] satisfies Part[] : [];
  const born = list('birthdays', of('birthdays').map((m) => ({ id: m.id, title: m.title, ...(m.detail ? { detail: m.detail } : {}), href: hrefOf(m), face: a.face(m.item ?? m.id, bornOf(m.title)), ...(m.item ? { acts: [{ id: `write:${m.id}`, label: 'Send a message', href: a.write(m.item) }] } : {}) })));
  const tiled = (k: string) => k === 'weather' || k === 'birthdays', others = kinds.filter((k) => !tiled(k)).flatMap(of), whole = list('whole', others.map((m) => row(m)), { title: others.every((m) => m.session) ? 'Any time' : 'All day' }), tiles = kinds.filter(tiled).flatMap((k) => k === 'weather' ? sky : born);
  const top = kinds.find((k) => k === 'weather' ? sky.length : of(k).length), choose = off ? [{ id: 'hidden', k: 'list', rows: [{ id: 'hidden', title: off, glyph: 'eye', acts: [{ id: 'choose', label: 'Choose what shows' }] }] } satisfies Part] : []; does.choose = 'choose'; does.add = 'add';
  const also = [...(top && !tiled(top) ? [...whole, ...tiles] : [...tiles, ...whole]), ...choose], was = p.was.filter((m) => !held.has(m.id) || m.actions.some((x) => x.kind === 'undo')), before = list('early', was.map((m) => row(m, true)), { fold: `${was.length} earlier${done ? ' today' : ''}` });
  const next3 = nothing ? [] : list('coming', comingUp(a.days, today).map((x) => ({ id: x.date, title: x.date === addDays(today, 1) ? 'Tomorrow' : weekdayName(x.date), detail: comingSaid(x) || (x.hid ? 'Nothing else' : 'Nothing planned'), href: `/day/${x.date}`, ...(x.weather?.day ? { glyph: glyphFor(x.weather.day.sky), end: degrees(x.weather.day.high) } : { glyph: 'day' }) })), { title: 'Coming up', end: { id: 'week', label: 'Week', href: '/week' } });
  // (the first screen has what's next and what can be done now, so that's a line or two and no more; the rest of today is under it)
  const card = (m: Moment): Row => { const { tick, ...its } = row(m); return tick && m === about ? { ...its, glyph: glyphOf(m) } : row(m); }, top1 = about ?? coming[0], soon = done || !top1 ? [] : list('next', [glassy ? card(top1) : row(top1)], glassy ? {} : { title: 'Next' }), later = done ? [] : list('later', (about ? coming : coming.slice(1)).map((m) => row(m)), { title: 'Later today' });
  // (from the ground up: the wheel has all that's at a time, so under it is only what isn't on it. What can be done about the first of them is with what can be done now)
  if (whole4) {
    const its = coming.find((m) => m.id === first), about = (its ? row(its).acts ?? [] : []).filter((x) => !can.some((y) => y && y.label === x.label)), others = coming.filter((m) => !held.has(m.id));
    return { does, paper: {
      title: onWay ? onWay.title : is.title, ...(onWay ? { says: onWay.says } : is.says ? { says: cap(is.says) } : {}), look: 'full', ...(a.scene ? { scene: a.scene } : {}), up: { href: '/week', label: 'Week' },
      parts: [...a.notes.filter((x) => x.k === 'say'), a.scene ? arc! : { ...arc!, now: hourNow(zone, now) }, ...(held.size ? afterOf(tomorrow, addDays(today, 1), 'Tomorrow', today) : []), ...acts('now', [...can, ...(its && held.has(its.id) ? about : [])]), ...a.notes.filter((x) => x.k !== 'say'), ...missing(a.missing), ...a.needs, ...list('later', others.map((m) => row(m)), { title: 'Also today' }), ...todo, ...also, ...before, ...next3],
      acts: [...sayAct(), { id: 'settings', label: 'Settings', glyph: 'gear', href: '/settings' }],
    } };
  }
  return { does, paper: {
    title: onWay ? onWay.title : is.title, ...(onWay ? { says: onWay.says } : is.says ? { says: cap(is.says) } : {}), ...(glassy ? { look: 'full' as const, ...(a.scene ? { scene: a.scene } : {}) } : stands(a.scene)),
    parts: [...a.notes.filter((x) => x.k === 'say'), ...(arc ? [arc] : []), ...soon, ...acts('now', can), ...a.notes.filter((x) => x.k !== 'say'), ...missing(a.missing), ...a.needs, ...(done ? [...todo, ...also, ...before, ...next3] : [...later, ...todo, ...also, ...before, ...next3])],
    acts: [...addActs(glassy), { id: 'settings', label: 'Settings', glyph: 'gear', href: '/settings' }],
  } };
}
