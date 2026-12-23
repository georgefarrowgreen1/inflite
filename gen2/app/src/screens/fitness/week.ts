// The training week, as the screen says it. Pure.
import type { AnswerOf, FitBrief, Fitness, Item, ItemOf, Session as Planned } from '@inflite/contract';
import type { LoadDay, ReadPoint, StripDay } from '@inflite/ui'; import { minutesSaid, minutesShort } from '@inflite/ui/more/written.ts';
import { DAY, addDays, ago, cap, count, dateName, dayAt, dayName, dayShort, daysFrom, daysName, degrees, distance, height, inHeight, inSpeed, instantOn, isDay, lengthName, listOf, longWay, speed, timeAt, weekday, weekdayName } from '../../parts/words.ts';
import { worthSaying } from '../../parts/said.ts';

export type Session = ItemOf<'activity'>; export type Week = AnswerOf<'fitness.week'>; type Hour = AnswerOf<'weather.get'>['hours'][number];
export interface Day { date: string; planned: Session[]; done: { of: Session; /** what was planned for it, when something was */ was?: Session }[] }
export const mondayOf = (day: string) => addDays(day, 1 - weekday(day));
export function weekName(from: string, today: string): string { const n = daysFrom(mondayOf(today), from) / 7; return n === 0 ? 'This week' : n === 1 ? 'Next week' : n === -1 ? 'Last week' : cap(daysName(from, addDays(from, 6), today)); }
const dayOf = (i: Session, zone: string) => i.allDay ?? (i.starts ? dayAt(zone, i.starts) : '');
const when = (i: Session) => i.starts ? Date.parse(i.starts) : 0;
/** Each day's, by where each session is now: one moved on this device a moment ago is on its new day. A session that was done is said once, with what was done. */
export function daysOf(w: Week, zone: string): Day[] {
  const all = [...new Map(w.days.flatMap((d) => [...d.planned, ...d.done]).filter((i): i is Session => i.type === 'activity').map((i) => [i.id, i])).values()].sort((a, b) => when(a) - when(b));
  return Array.from({ length: 7 }, (_, n) => addDays(w.from, n)).map((date) => {
    const here = all.filter((i) => dayOf(i, zone) === date), left = here.filter((i) => i.data.planned && !i.data.done), done = here.filter((i) => !i.data.planned || i.data.done).map((of) => { const n = of.data.planned ? -1 : left.findIndex((p) => p.data.sport === of.data.sport); return n < 0 ? { of } : { of, was: left.splice(n, 1)[0]! }; }); return { date, planned: left, done };
  });
}
export interface Sum { minutes: number; load: number; count: number }
/** What's been done, and what's still to come: one that was missed is in neither. */
export function sumsOf(days: Day[], zone: string, today: string, now: number): { done: Sum; left: Sum } {
  const add = (all: Session[]): Sum => ({ minutes: Math.round(all.reduce((n, i) => n + (i.data.minutes ?? 0), 0)), load: Math.round(all.reduce((n, i) => n + (i.data.load ?? 0), 0)), count: all.length });
  return { done: add(days.flatMap((d) => d.done.map((x) => x.of))), left: add(days.flatMap((d) => d.planned.filter((i) => !missed(i, zone, today, now)))) };
}
/** Its day has gone, or it should have finished three hours ago. */
export const missed = (i: Session, zone: string, today: string, now: number) => dayOf(i, zone) < today || !!i.starts && (i.ends ? Date.parse(i.ends) : when(i) + (i.data.minutes ?? 60) * 6e4) + 3 * 36e5 < now;
/** "3 h done, 1 h 15 min to come" */
export const saidOf = (done: number, left: number, name: (n: number) => string) => !done && !left ? 'Nothing yet' : [done > 0 && `${name(done)} done`, left > 0 && `${name(left)} to come`].filter(Boolean).join(', ');
export const load = (n: number) => String(Math.round(n));

/** What a line says under its name: how long, how far, how hard. */
export const figuresOf = (i: Session) => { const d = i.data; return [d.minutes ? lengthName(d.minutes) : '', d.distance ? distance(d.distance) : '', d.climb ? `${height(d.climb)} climbing` : ''].filter(Boolean).join(', '); };
/** Why it's there: who or what moved it, or what the plan says it's for. */
export function reasonOf(i: Session): string { if (worthSaying(i.because)) return [i.because.title, i.because.text].filter(Boolean).map((s) => /[.!?”]$/.test(s!) ? s : `${s}.`).join(' '); return firstOf(i.data.notes); }
const firstOf = (s: string | undefined) => { const t = (s ?? '').split(/\n+/).map((x) => x.trim()).find(Boolean) ?? ''; return t.length > 160 ? `${t.slice(0, 157).trimEnd()}…` : t; };
/** Only what someone can work out from its numbers: "24.7 km/h", and minutes a kilometre on foot, or a mile. */
export function paceOf(i: Session): [string, string] | null {
  const { distance: d, minutes: m, sport } = i.data; if (!d || !m || d < 200) return null; const { metres, one, fast } = longWay(); if (sport === 'run' || sport === 'walk') { const s = Math.round(m * 60 / (d / metres)); return ['Pace', `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} a ${one}`]; }
  if (sport === 'swim') { const s = Math.round(m * 60 / (d / 100)); return ['Pace', `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} for 100 m`]; } return ['Speed', `${(d / metres / (m / 60)).toFixed(1)} ${fast}`];
}
const SPORTS: Record<Session['data']['sport'], [string, string]> = { ride: ['Ride', 'rides'], run: ['Run', 'runs'], swim: ['Swim', 'swims'], walk: ['Walk', 'walks'], row: ['Row', 'rows'], strength: ['Strength', 'strength sessions'], other: ['Activity', 'activities'] };
export const sportName = (s: Session['data']['sport']) => SPORTS[s][0], sportMany = (s: Session['data']['sport']) => SPORTS[s][1];

/* ---- form ---- */
export function formSaid(form: number): { word: string; say: string } {
  if (form > 15) return { word: 'Fresh', say: 'You’re rested: a good day for something hard, or a race.' }; if (form > -10) return { word: 'Steady', say: 'You’re neither fresh nor tired, so steady training suits today.' };
  if (form > -30) return { word: 'Building', say: 'You’re tired in the way training should leave you, and getting fitter.' }; return { word: 'Overdoing it', say: 'You’re very tired. An easy day or two will do more than another hard one.' };
}
export const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}`;
/** "up 6 in four weeks" */
export const sinceSaid = (now: number, before: number) => now === before ? 'the same as four weeks ago' : `${now > before ? 'up' : 'down'} ${Math.abs(now - before)} in four weeks`;
export type Measure = 'minutes' | 'distance' | 'climb' | 'load';
export const MEASURES: { value: Measure; label: string; name: (n: number) => string; /** how many of its units make one on a chart */ per: number; axis: (n: number) => string }[] = [{ value: 'minutes', label: 'Time', name: lengthName, per: 60, axis: (n) => `${+n.toFixed(1)} h` }, { value: 'distance', label: 'Distance', name: distance, get per() { return longWay().metres; }, axis: (n) => `${+n.toFixed(1)} ${longWay().one === 'km' ? 'km' : 'mi'}` }, { value: 'climb', label: 'Climb', name: height, get per() { return 1 / inHeight(1); }, axis: (n) => height(n / inHeight(1)) }, { value: 'load', label: 'Load', name: load, per: 1, axis: load }];
/** The weeks as points to read, oldest first. */
export function weeksOf(w: Pick<Week, 'weeks'>, by: Measure, today: string): { at: string; said: string; value: number; tick?: string }[] {
  const m = MEASURES.find((x) => x.value === by)!; return w.weeks.map((x, n) => ({ at: weekName(x.from, today), said: x.count ? `${cap(m.name(x[by]))}, ${count(x.count, 'activity', 'activities')}` : 'Nothing recorded', value: x[by] / m.per, tick: n % 4 === 3 || n === 0 ? n === w.weeks.length - 1 ? 'Now' : `${Number(x.from.slice(8))}/${Number(x.from.slice(5, 7))}` : undefined }));
}
/** One beside the ones like it before it: up to a dozen, oldest first, itself last. */
export function besideOf(i: Session, all: Session[], zone: string, today: string): { by: Measure; points: { at: string; said: string; value: number }[]; summary: string } | null {
  const by: Measure = i.data.distance ? 'distance' : 'minutes', m = MEASURES.find((x) => x.value === by)!, mine = i.data[by]; if (!mine || !i.starts) return null;
  const others = all.filter((x) => x.id !== i.id && !x.data.planned && x.data.sport === i.data.sport && !!x.data[by] && when(x) < when(i)).sort((a, b) => when(b) - when(a)).slice(0, 11).reverse(); if (others.length < 2) return null;
  const mean = others.reduce((n, x) => n + x.data[by]!, 0) / others.length, off = Math.round((mine / mean - 1) * 100);
  return { by, points: [...others, i].map((x) => ({ at: `${cap(dayShort(dayAt(zone, x.starts!), today))}${x.id === i.id ? ', this one' : ''}`, said: `${x.title}, ${m.name(x.data[by]!)}`, value: x.data[by]! / m.per })), summary: `${Math.abs(off) < 5 ? 'About as' : `${Math.abs(off)}%`} ${by === 'distance' ? Math.abs(off) < 5 ? 'far' : off > 0 ? 'further' : 'shorter' : Math.abs(off) < 5 ? 'long' : off > 0 ? 'longer' : 'shorter'} ${Math.abs(off) < 5 ? 'as' : 'than'} your last ${others.length} ${sportMany(i.data.sport)}, on average` };
}

/* ---- moving one ---- */
/** The days it can go to. The first generation plans a week at a time, one session to a day, so a day is taken by any
 *  other session of its own, in whichever week that is. */
export const takenIn = (all: Item[], besides: string, zone: string): string[] => all.flatMap((i) => i.type === 'activity' && i.source === 'gen1-fitness' && i.data.planned && i.id !== besides ? [i.starts ? dayAt(zone, i.starts) : i.allDay ?? ''] : []);
export function daysFor(i: Session, today: string, taken: string[]): { value: string; label: string }[] {
  const own = i.source === 'gen1-fitness'; return Array.from({ length: own ? 7 : 28 }, (_, n) => addDays(today, n)).filter((d) => !own || !taken.includes(d)).map((d) => ({ value: d, label: dayName(d, today) }));
}
/** The first generation keeps a time to the nearest five minutes, so that's what is said and sent. */
export const toFive = (time: string) => { const m = /^(\d\d):(\d\d)$/.exec(time); if (!m) return time; const n = Math.min(1435, Math.round((Number(m[1]) * 60 + Number(m[2])) / 5) * 5); return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`; };
/** Why it can't start then, or null. */
export const badStart = (day: string, time: string, zone: string, now: number) => !/^\d\d:\d\d$/.test(time) ? 'Choose a time.' : Date.parse(instantOn(zone, day, time)) < now - 5 * 6e4 ? 'That time has passed. Choose a later one.' : null;
const hoursIn = (hours: Hour[], from: number, minutes: number) => hours.filter((h) => { const t = Date.parse(h.at); return t + 36e5 > from && t < from + Math.max(30, minutes) * 6e4; });
export interface Out { say: string; wet: boolean; cost: number }
/** What it would be like out then: "Dry, 7 to 9°, wind up to 24 km/h". Null when the forecast doesn't reach. */
export function outThen(hours: Hour[], from: number, minutes: number): Out | null {
  const all = hoursIn(hours, from, minutes); if (!all.length || Date.parse(all[0]!.at) > from) return null; const mm = all.reduce((n, h) => n + h.mm, 0), wet = all.filter((h) => h.rain), lo = degrees(Math.min(...all.map((h) => h.temp))), hi = degrees(Math.max(...all.map((h) => h.temp))), wind = Math.max(...all.map((h) => h.wind)), gust = Math.max(...all.map((h) => h.gust ?? 0));
  return { wet: wet.length > 0, cost: mm * 4 + wet.length * 2 + all.reduce((n, h) => n + Math.max(0, h.wind - 18) / 6 + Math.max(0, 3 - h.temp), 0), say: `${!wet.length ? 'Dry' : wet.length === all.length ? 'Rain throughout' : `Rain from ${wet[0]!.time}`}, ${lo === hi ? lo : `${lo.slice(0, -1)} to ${hi}`}, wind up to ${speed(wind)}${gust > wind * 1.3 ? `, gusts of ${Math.round(inSpeed(gust))}` : ''}` };
}
/** A clearly better time that day, between seven and eight, or null when there isn't one. */
export function betterTime(hours: Hour[], day: string, time: string, minutes: number, zone: string, now: number): { time: string; say: string } | null {
  const at = (t: string) => Date.parse(instantOn(zone, day, t)), mine = outThen(hours, at(time), minutes); if (!mine) return null;
  const best = Array.from({ length: 14 }, (_, h) => `${String(h + 7).padStart(2, '0')}:00`).filter((t) => t !== time && at(t) > now && at(t) + minutes * 6e4 <= at('20:00')).flatMap((t) => { const o = outThen(hours, at(t), minutes); return o ? [{ t, o }] : []; }).sort((a, b) => a.o.cost - b.o.cost || Math.abs(at(a.t) - at(time)) - Math.abs(at(b.t) - at(time)))[0];
  return best && best.o.cost + 3 < mine.cost ? { time: best.t, say: best.o.say } : null;
}
/** Where a session is put when it's opened to be moved. */
export function firstSlot(i: Session, days: { value: string }[], zone: string, now: number): { day: string; time: string } { const day = dayOf(i, zone), time = i.starts ? timeAt(zone, i.starts) : '09:00', here = days.some((d) => d.value === day) ? day : days[0]?.value ?? day; return { day: here, time: badStart(here, time, zone, now) && here === dayAt(zone, now) ? nextHour(zone, now) : time }; }
const nextHour = (zone: string, now: number) => dayAt(zone, now + 36e5) === dayAt(zone, now) ? `${timeAt(zone, now + 36e5).slice(0, 2)}:00` : timeAt(zone, now);

/* ---- what it's connected to ---- */
type Connection = AnswerOf<'connections.list'>['connections'][number];
/** The ones that bring training in: any that's been connected, whatever's wrong with it, then what else there is. */
export function trainers(all: Connection[]): { on: Connection[]; off: Connection[] } { const of = all.filter((c) => c.reads.includes('activity')); return { on: of.filter((c) => c.state !== 'off' && c.state !== 'soon'), off: of.filter((c) => c.state === 'off') }; }
export function stateSaid(c: Connection, now: number, zone: string): { say: string; wrong: boolean } {
  if (c.state === 'signed-out') return { say: c.note ?? 'Signed out, so nothing new comes from it.', wrong: true }; if (c.state === 'failing') return { say: c.note ?? 'It isn’t answering. InFlite keeps trying.', wrong: true }; if (c.state === 'paused') return { say: 'Paused', wrong: false };
  return { say: c.lastSync ? `Read ${now - Date.parse(c.lastSync) < DAY && /^\d\d:/.test(ago(c.lastSync, now, zone)) ? 'at ' : ''}${ago(c.lastSync, now, zone).replace(/^[JY]/, (x) => x.toLowerCase())}` : 'Connected. Its first read is on its way.', wrong: false };
}

/* ---- the first generation's addresses ---- */
/** /fitness/act/s123 and #act=s123 are the same place: the one is ours, the other its own. */
export function toHash(rest: string): string { const [key, ...arg] = rest.split('/').filter(Boolean); return !key ? '#today' : `#${encodeURIComponent(key)}${arg.length ? `=${encodeURIComponent(arg.join('/'))}` : ''}`; }
export function fromHash(hash: string): string { const m = /^#([^=]+)(?:=(.*))?$/.exec(hash); if (!m) return '/fitness/today'; const plain = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } }; return `/fitness/${encodeURIComponent(plain(m[1]!))}${m[2] ? `/${encodeURIComponent(plain(m[2]))}` : ''}`; }

/* ---- Fitness once it's here: sessions with their workouts, and what became of each ---- */
export type { Planned }; export type Phase = AnswerOf<'plan.get'>['weeks'][number]['phase'];
/** A change made on this device that InFlite hasn't answered for yet, as data.ts has them. */
type Changed = ReadonlyMap<string, { item: Item | null }>;
/** A session as it is on this device: on the day it was moved to here (the plan leaves it there, so it's no longer `light`), done if it was ticked off here, and null once it's taken out. */
export function placed(s: Planned, changes: Changed, zone: string): Planned | null {
  const c = changes.get(s.id), i = c?.item; if (!c) return s; if (i?.type !== 'activity') return null; const { light: _, ...its } = s; return { ...its, starts: i.starts ?? null, day: dayOf(i, zone) || s.day, state: s.state === 'planned' && i.data.done ? 'done' : s.state };
}
/** One thing on a day, once: `it` is the session, whether that's to come or what `item` was done for. */
export interface Line { id: string; item: Session; it?: Planned; state: 'ahead' | 'missed' | 'done' | 'skipped' }
export interface FullDay { date: string; lines: Line[] }
/** `changes`: one moved here from another week isn't in this one's answer until InFlite has heard. */
export function linesOf(w: Pick<Week, 'from' | 'days'>, zone: string, today: string, changes: Changed = new Map()): FullDay[] {
  const moved = [...changes.values()].flatMap(({ item: i }) => i?.type === 'activity' && i.data.planned && i.space === 'me' ? [i] : []), all = [...new Map([...w.days.flatMap((d) => [...d.planned, ...d.done]), ...moved].filter((i): i is Session => i.type === 'activity').map((i) => [i.id, i])).values()], its = new Map(w.days.flatMap((d) => d.sessions).map((s) => [s.id, s])), for_ = new Map([...its.values()].flatMap((s) => s.activity ? [[s.activity, s] as const] : []));
  return Array.from({ length: 7 }, (_, n) => addDays(w.from, n)).map((date) => {
    const here = all.filter((i) => dayOf(i, zone) === date), rides = here.filter((i) => !i.data.planned);
    return { date, lines: here.flatMap((item): Line[] => {
      if (!item.data.planned) return [{ id: item.id, item, it: for_.get(item.id), state: 'done' }]; const it = its.get(item.id), over = item.data.done || it?.state === 'done' || it?.state === 'reduced';
      // (what was done stands for it. One ticked off by itself is said by itself)
      if (over && (it?.activity ? all.some((i) => i.id === it.activity) : rides.some((r) => r.data.sport === item.data.sport))) return [];
      return [{ id: item.id, item, it, state: over ? 'done' : it?.state === 'skipped' ? 'skipped' : date < today ? 'missed' : 'ahead' }];
    }).sort((a, b) => Number(!a.item.starts) - Number(!b.item.starts) || when(a.item) - when(b.item)) };
  });
}
// (what's planned is as its session has it: that's worked out again when a number of theirs changes, and the diary's own isn't)
export const minutesOf = ({ item: { data: d }, it }: Line) => (d.planned ? it?.is.minutes ?? d.minutes : d.minutes ?? it?.is.minutes) ?? 0, loadOf = ({ item: { data: d }, it }: Line) => (d.planned ? it?.is.load ?? d.load : d.load ?? it?.is.load) ?? 0;
const asked = (l: Line) => l.state === 'done' && !l.item.data.planned ? l.it?.is : { minutes: minutesOf(l), load: loadOf(l) };
const total = (all: { minutes: number; load: number }[]): Sum => ({ minutes: Math.round(all.reduce((n, x) => n + x.minutes, 0)), load: Math.round(all.reduce((n, x) => n + x.load, 0)), count: all.length }), both = (l: Line) => ({ minutes: minutesOf(l), load: loadOf(l) });
/** What's done, what's still to come, and all that was asked for. `kept`: how many sessions were done. */
export function weekSums(days: FullDay[]): { done: Sum; left: Sum; asked: Sum; kept: number } {
  const all = days.flatMap((d) => d.lines), of = all.filter((l) => l.it || l.item.data.planned); return { done: total(all.filter((l) => l.state === 'done').map(both)), left: total(all.filter((l) => l.state === 'ahead').map(both)), asked: total(of.flatMap((l) => asked(l) ?? [])), kept: of.filter((l) => l.state === 'done').length };
}
const lineSaid = (l: Line) => `${l.item.title}, ${minutesOf(l) ? minutesSaid(minutesOf(l)) : 'no length said'}${{ ahead: ' planned', missed: ', not done', done: ' done', skipped: ', skipped' }[l.state]}`;
const longDay = (day: string, today: string) => `${weekdayName(day)} ${dateName(day, today)}`;
/** Which of a week the plan hasn't settled yet, since it's made again as they go; nothing when it has. */
export function lightSaid(days: FullDay[]): string | null {
  const [first] = days.flatMap((d) => d.lines.filter((l) => l.state === 'ahead' && l.it?.light && l.it.day === d.date).map(() => d.date)); if (!first) return null;
  return `${days.some((d) => d.date < first && d.lines.some((l) => l.state === 'ahead')) ? `From ${weekdayName(first)} on, this` : 'This'} may still change, so that your plan can follow how you’re doing.`;
}
/** A day in an address, when it's one that a week or a month can be shown around: InFlite answers for 1900 to 9900, and a month asks for days either side of it. */
export const askedDay = (d: string | undefined): string | undefined => d && isDay(d) && d >= '1901' && d < '9899' ? d : undefined;
/** The week's seven cells. `race`: a day with a name of its own. */
export function stripOf(days: FullDay[], today: string, race: { name: string; day: string } | null, hrefOf: (day: string) => string): StripDay[] {
  return days.map(({ date, lines }) => { const sum = (all: Line[], f: (l: Line) => number) => Math.round(all.reduce((n, l) => n + f(l), 0)), done = sum(lines.filter((l) => l.state === 'done'), minutesOf), planned = sum(lines.filter((l) => l.state !== 'skipped' && (l.it || l.item.data.planned)), (l) => asked(l)?.minutes ?? 0), on = race?.day === date;
    return { name: weekdayName(date).slice(0, 3), date, href: hrefOf(date), planned, done, said: `${longDay(date, today)}, ${[on && race!.name, ...lines.map(lineSaid)].filter(Boolean).join('; ') || 'nothing planned'}`, ...(on ? { word: 'Race', mark: true } : {}) }; });
}

/* ---- today ---- */
/** What InFlite last said of today, as it is on this device now. What's been moved or taken out here is where it was put, and what was said on another day isn't said of this one: with no
 *  connection since, only the sessions are known. `sessions`: this week's, which may have the one that's today's or next instead. */
export function asNow<F extends Pick<Fitness, 'today' | 'next'>>(f: F, sessions: Planned[], changes: Changed, zone: string, today: string): F {
  const { session: s, best } = f.today, old = f.today.day !== today, all = [...new Map([...sessions, f.next, s].flatMap((x) => x ? [[x.id, x] as const] : [])).values()]; if (!old && !all.some((x) => changes.has(x.id))) return f;
  const its = all.flatMap((x) => placed(x, changes, zone) ?? []).sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : (a.starts ? Date.parse(a.starts) : 0) - (b.starts ? Date.parse(b.starts) : 0)), to = its.filter((x) => x.state === 'planned'), same = !old && its.find((x) => x.id === s?.id && x.day === today);
  // (one InFlite says nothing of today is only today's if it was put there here)
  const session = same || to.find((x) => x.day === today && (old || !!s || changes.has(x.id))) || null;
  return { ...f, today: { ...f.today, ...(old ? { done: [], night: null, check: null, ready: null } : {}), day: today, session, best: same ? best : null }, next: to.find((x) => x.day > today) ?? null };
}
/** What today is, of all it might be. `at`: which activity it was done with. */
export type Today = { is: 'session'; session: Planned } | { is: 'done'; session: Planned | null; at: string | null } | { is: 'skipped'; session: Planned } | { is: 'rest' | 'open' };
export function todayOf(f: Pick<Fitness, 'today' | 'settings'>): Today {
  const { session, done } = f.today; if (session?.state === 'planned') return { is: 'session', session };
  if (done.length || session && session.state !== 'skipped') return { is: 'done', session: session?.activity || !done.length ? session : null, at: session?.activity ?? done.at(-1) ?? null }; if (session) return { is: 'skipped', session };
  return { is: f.settings.plan.is === 'none' ? 'open' : 'rest' };
}
/** "Tomorrow: Sweet spot, 1 h." */
export const nextSaid = (s: Planned | null, today: string): string => { if (!s) return ''; const n = daysFrom(today, s.day), d = dayShort(s.day, today); return `${n === 1 ? 'Tomorrow' : 'Next'}: ${s.workout.name}, ${minutesSaid(s.is.minutes)}${n > 1 ? `, on ${d}` : ''}.`; };
/** How long it was beside what was asked. A few minutes either way is what was asked. */
export function matchSaid(asked: number, was: number): string { const off = Math.round(was - asked), n = Math.abs(off); return n <= Math.max(5, asked * .1) ? 'Matches what was planned' : `${n < 60 ? count(n, 'minute') : minutesSaid(n)} ${off > 0 ? 'longer' : 'shorter'} than planned`; }
const clock = (s: number) => { const n = Math.round(s), h = Math.floor(n / 3600), m = Math.floor(n / 60) % 60, two = (x: number) => String(x).padStart(2, '0'); return h ? `${h}:${two(m)}:${two(n % 60)}` : `${m}:${two(n % 60)}`; };
const long = (secs: number) => secs < 60 ? count(secs, 'second') : secs === 3600 ? 'hour' : secs < 3600 ? secs === 60 ? 'minute' : `${secs / 60} minutes` : minutesSaid(secs / 60);
type Best = AnswerOf<'fitness.records'>['bests'][number];
/** The one of an activity's new bests most worth saying: twenty minutes before the rest, and the longest run. Nothing without one to beat. */
export function bestSaid(id: string, bests: Best[]): string | null {
  const mine = bests.filter((b) => b.id === id && b.before !== undefined), watts = mine.filter((b) => b.kind === 'power').sort((a, b) => Math.abs(Math.log(a.at / 1200)) - Math.abs(Math.log(b.at / 1200)))[0], run = mine.filter((b) => b.kind !== 'power').sort((a, b) => b.at - a.at)[0];
  if (watts && watts.value > watts.before!) return `Your best ${long(watts.at)} yet: ${Math.round(watts.value)} W, ${Math.max(1, Math.round(watts.value - watts.before!))} W more`;
  return run && run.value < run.before! ? `Your fastest ${run.name} yet: ${clock(run.value)}, ${((n) => n < 60 ? `${count(n, 'second')} quicker` : `${clock(n)} quicker`)(Math.max(1, Math.round(run.before! - run.value)))}` : null;
}
/** What the readiness is from, in figures: only those there are. */
export function nightSaid(n: Fitness['today']['night']): [string, string][] { return !n ? [] : [...(n.minutes ? [[minutesSaid(n.minutes), 'asleep'] as [string, string]] : []), ...(n.rest ? [[String(n.rest), 'resting heart rate'] as [string, string]] : []), ...(n.hrv ? [[`${Math.round(n.hrv)} ms`, `heart rate variability${n.low && n.high ? n.hrv < n.low ? ', under your usual' : n.hrv > n.high ? ', over your usual' : ', normal for you' : ''}`] as [string, string]] : [])]; }

/* ---- what brings it in ---- */
/** Those that have stopped, each with what to do about it. */
export const stoppedOf = (all: Connection[]): { id: string; say: string; todo: string }[] => trainers(all).on.flatMap((c) => c.state === 'signed-out' ? [{ id: c.id, say: `${c.name} has stopped sending.`, todo: 'Sign in again' }] : c.state === 'failing' ? [{ id: c.id, say: `${c.name} isn’t answering, so what’s new there isn’t here yet. InFlite keeps trying.`, todo: 'Look' }] : []);
/** "Garmin is connected. Your activities are coming in: 140 so far." Null once they've come. */
export function comingSaid(all: Connection[], here: number, waiting: number): string | null {
  const on = trainers(all).on.filter((c) => c.state === 'on'); if (!on.length || here && !waiting) return null; const names = listOf(on.map((c) => c.name)), are = on.length > 1 ? 'are' : 'is', read = on.every((c) => c.lastSync);
  return here || !read ? `${names} ${are} connected. Your activities are coming in${here ? `: ${here.toLocaleString('en-GB')} so far` : ''}.` : `${names} ${are} connected, with nothing there yet. What you record next comes here by itself.`;
}

/* ---- the plan ---- */
export const PHASES: Record<NonNullable<Phase>, string> = { base: 'Base', build: 'Build', race: 'Race', taper: 'Taper', easier: 'Easier week' };
/** "Build, week 6 of 16" */
export const headSaid = (plan: Week['plan'], phase: Phase): string | undefined => { const week = plan?.week && plan.of ? `week ${plan.week} of ${plan.of}` : ''; return cap([phase && PHASES[phase], week].filter(Boolean).join(', ')) || undefined; };
/** A session as the sums of a week need it: where it is now. */
export interface Spot { id: string; day: string; name: string; sport: Planned['sport']; minutes: number; load: number; hard: boolean; state: Planned['state']; kind: string }
/** Every session, with what's been changed on this device laid over it. */
export function spotsOf(sessions: Planned[], changes: Changed, zone: string): Spot[] {
  return sessions.flatMap((x) => { const s = placed(x, changes, zone); return s ? [{ id: s.id, day: s.day, name: s.workout.name, sport: s.sport, minutes: s.is.minutes, load: s.is.load, hard: s.is.hard, state: s.state, kind: s.workout.kind }] : []; });
}
const stands = (s: Spot) => s.state !== 'skipped' && s.state !== 'missed';
/** What's to be asked before a hard one goes beside another, or null. The words are the question. */
export function clashOf(spots: Spot[], id: string, to: string): string | null {
  const me = spots.find((s) => s.id === id); if (!me?.hard) return null; const by = new Set(spots.filter((s) => s.id !== id && s.hard && stands(s)).map((s) => daysFrom(to, s.day)).filter((n) => Math.abs(n) <= 1));
  return !by.size ? null : `That puts ${by.has(0) ? 'two hard sessions on one day' : by.size > 1 ? 'three hard days together' : 'two hard days together'}. Move it anyway?`;
}
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];
export const hardSaid = (n: number) => n === 1 ? 'a hard day' : `${NUMBERS[n] ?? n} hard days`;
/** The week a session would be in, as bars and a sentence. */
export function weekAfter(spots: Spot[], id: string, to: string): { points: ReadPoint[]; summary: string } {
  const now = spots.map((s) => s.id === id ? { ...s, day: to } : s).filter(stands), days = Array.from({ length: 7 }, (_, n) => addDays(mondayOf(to), n)).map((day) => { const on = now.filter((s) => s.day === day), minutes = on.reduce((n, s) => n + s.minutes, 0), hard = on.some((s) => s.hard); return { day, on, minutes, hard }; });
  const hard = days.filter((d) => d.hard).map((d) => weekdayName(d.day)), rest = days.filter((d) => !d.on.length).map((d) => weekdayName(d.day));
  return { points: days.map((d) => ({ at: weekdayName(d.day), value: d.minutes / 60, said: d.on.length ? `${listOf(d.on.map((s) => s.name))}, ${minutesSaid(d.minutes)}${d.hard ? ', hard' : ''}` : 'Rest', tick: weekdayName(d.day).slice(0, 3), level: d.hard ? 5 : 2 })), summary: `${hard.length ? `Hard on ${listOf(hard)}` : 'Nothing hard'}, ${rest.length ? `rest on ${listOf(rest)}` : 'and no day of rest'}. ${minutesSaid(days.reduce((n, d) => n + d.minutes, 0))} in all.` };
}
export const LEVELS = { 2: 'Easier', 5: 'Hard' } as const;
const GLYPHS: Partial<Record<Planned['sport'], LoadDay['glyph']>> = { ride: 'bike' };
/** Six weeks, from the Monday before the month's first day. `on`: the day that's been chosen. */
export function monthLoad(month: string, o: { spots: Spot[]; done: FitBrief[]; weeks: { from: string; phase: Phase }[]; race: { name: string; day: string } | null; today: string; on?: string; hrefOf: (day: string) => string }): { days: LoadDay[]; total: string; phase: string }[] {
  const first = mondayOf(`${month}-01`), phases = new Map(o.weeks.map((w) => [w.from, w.phase]));
  return Array.from({ length: 6 }, (_, w) => {
    const from = addDays(first, w * 7), days = Array.from({ length: 7 }, (_, d) => addDays(from, d)).map((date) => ({ date, did: o.done.filter((a) => a.day === date), left: o.spots.filter((s) => s.day === date && s.state === 'planned' && date >= o.today), lost: o.spots.filter((s) => s.day === date && (s.state === 'missed' || s.state === 'planned' && date < o.today)) })), all = days.flatMap((d) => [...d.did, ...d.left]), phase = phases.get(from); const minutes = all.reduce((n, x) => n + x.minutes, 0);
    return { total: minutes ? minutesSaid(minutes) : 'Nothing', phase: phase ? PHASES[phase] : '', days: days.map(({ date, did, left, lost }): LoadDay => {
      const race = o.race?.day === date ? o.race : null, has = [...did, ...left], long = has.reduce((n, x) => n + x.minutes, 0), said = [race && `${race.name}, race day`, ...did.map((a) => `${a.title}, ${minutesSaid(a.minutes)} done, load ${a.load}`), ...left.map((s) => `${s.name}, ${minutesSaid(s.minutes)} planned, load ${s.load}`), ...(did.length ? [] : lost.map((s) => `${s.name}, not done`))].filter(Boolean).join('; ');
      return { date, number: Number(date.slice(8)), href: o.hrefOf(date), out: date.slice(0, 7) !== month, today: date === o.today, on: date === o.on, load: has.reduce((n, x) => n + x.load, 0) || undefined, ahead: !did.length && left.length > 0, glyph: has[0] ? GLYPHS[has[0].sport] ?? 'fitness' : undefined, word: race ? race.name : long ? minutesShort(long) : lost.length ? 'Not done' : undefined, mark: !!race || undefined, said: `${longDay(date, o.today)}, ${said || 'nothing'}` };
    }) };
  });
}
export interface PlanWeek { from: string; /** which week of the plan it is, where it's counted */ n: number | null; minutes: number; load: number; hard: number; phase: Phase; is: 'past' | 'now' | 'ahead' }
/** Every week of the plan: what was done in those that have been, and what's to come in the rest. In this one, both. */
export function planWeeks(o: { from: string; to: string; done: { from: string; minutes: number; load: number }[]; spots: Spot[]; phases: { from: string; phase: Phase }[]; counted?: string; today: string }): PlanWeek[] {
  const out: PlanWeek[] = [], now = mondayOf(o.today), was = new Map(o.done.map((w) => [w.from, w])), phase = new Map(o.phases.map((w) => [w.from, w.phase]));
  for (let from = mondayOf(o.from); from <= o.to; from = addDays(from, 7)) { const its = o.spots.filter((s) => mondayOf(s.day) === from), left = its.filter((s) => s.state === 'planned' && s.day >= o.today), d = from <= now ? was.get(from) : undefined, n = o.counted ? daysFrom(mondayOf(o.counted), from) / 7 + 1 : 0;
    out.push({ from, n: n > 0 ? n : null, minutes: Math.round((d?.minutes ?? 0) + left.reduce((n, s) => n + s.minutes, 0)), load: Math.round((d?.load ?? 0) + left.reduce((n, s) => n + s.load, 0)), hard: new Set(its.filter((s) => s.hard && stands(s)).map((s) => s.day)).size, phase: phase.get(from) ?? null, is: from < now ? 'past' : from === now ? 'now' : 'ahead' }); }
  return out;
}
/** …as a chart, and a sentence about it. */
export function weeksChart(all: PlanWeek[], today: string, race: { name: string; day: string } | null): { points: ReadPoint[]; ahead: number; first: number; marks: { at: number; label: string }[]; summary: string } {
  const here = all.findIndex((w) => w.is === 'now'), now = Math.max(0, here), last = all.length - 1, day = race ? all.findIndex((w) => w.from === mondayOf(race.day)) : -1, next = all.findIndex((w) => w.is === 'ahead'), some = all.filter((w) => w.minutes), mean = some.length ? some.reduce((n, w) => n + w.minutes, 0) / some.length : 0, most = some.reduce<PlanWeek | null>((m, w) => !m || w.minutes > m.minutes ? w : m, null), name = (w: PlanWeek) => w.n ? `week ${w.n}` : weekName(w.from, today).replace(/^[TLN](?=his|ast|ext)/, (x) => x.toLowerCase());
  return { points: all.map((w, k) => ({ at: cap(w.n ? `week ${w.n}${w.is === 'now' ? ', this week' : ''}` : name(w)), value: w.minutes / 60, said: `${w.minutes ? minutesSaid(w.minutes) : 'Nothing'}${w.is === 'ahead' ? ' planned' : w.is === 'past' ? ' done' : ''}${w.phase ? `, ${PHASES[w.phase].toLowerCase()}` : ''}`, tick: k === now && here < 0 ? w.n ? `Week ${w.n}` : dateName(w.from, today) : k === now ? w.n ? `Now, week ${w.n}` : 'Now' : k === last && k - now > 2 ? day === last ? 'The day' : w.n ? `Week ${w.n}` : dateName(w.from, today) : k === 0 && now > 2 ? w.n ? 'Week 1' : dateName(w.from, today) : undefined })),
    ahead: next < 0 ? all.length : next, first: now, marks: day < 0 ? [] : [{ at: day, label: race!.name }], summary: !most ? 'Nothing yet.' : some.length < 3 ? `${cap(name(most))} is ${minutesSaid(most.minutes)}.` : `About ${minutesSaid(Math.round(mean / 15) * 15)} a week. The most is ${minutesSaid(most.minutes)}, ${/^(this|next|last)/.test(name(most)) ? name(most) : `in ${name(most).replace(/^(?=\d)/, 'the week of ')}`}.` };
}
/** "5 h 55 min, three hard days" */
export const weekDetail = (w: PlanWeek) => [w.minutes ? minutesSaid(w.minutes) : 'Nothing planned', ...(w.minutes ? [hardSaid(w.hard)] : []), ...(w.phase === 'easier' || w.phase === 'taper' || w.phase === 'race' ? [{ easier: 'an easier week', taper: 'tapering', race: 'race week' }[w.phase]] : [])].join(', ');
const AIMS: Record<Fitness['settings']['aim'], string> = { balanced: 'A bit of everything', endurance: 'Going further', threshold: 'Holding a hard pace', topend: 'Short and very hard' };
/** What they told it, for them to see that it's kept to. */
export function fitsSaid(s: Fitness['settings']): [string, string][] {
  const on = s.days.flatMap((m, i) => m ? [weekdayName(addDays('2024-01-01', i)).slice(0, 3)] : []), also = [s.run && 'running', s.swim && 'swimming'].filter((x): x is string => !!x);
  return [['Days you train', on.length === 7 ? 'Every day' : on.join(', ') || 'None yet'], ['Hours a week', s.days.some(Boolean) ? `Up to ${minutesSaid(s.days.reduce((a, b) => a + b, 0))}` : 'None yet'], ...(s.plan.is === 'rhythm' ? [['Aiming for', AIMS[s.aim]] as [string, string]] : []), ...(also.length && s.plan.is === 'rhythm' ? [['As well as rides', cap(listOf(also))] as [string, string]] : [])];
}

/* ---- one session ---- */
/** What it can be made instead, from what `session.get` offers. */
export type Swap = 'easier' | 'shorter' | 'indoors' | 'was'; type Instead = AnswerOf<'session.get'>['instead'][number];
const SAYS: Record<Swap, RegExp> = { easier: /^Easier\b/, shorter: /^Shorter\b/, indoors: /^Indoors\b/, was: /^What it was going to be\b/ };
export const swapOf = (all: Instead[], is: Swap): Instead | null => all.find((x) => SAYS[is].test(x.say)) ?? null;
/** Flat steps, each with how long and how hard: what's worked out of them is worked out here. */
export interface Flat { secs: number; from: number; to?: number }
export const kilojoules = (steps: Flat[], ftp: number): number => Math.round(steps.reduce((n, s) => n + s.secs * (s.from + (s.to ?? s.from)) / 2, 0) * ftp / 1000);
/** Eating for it, by the first generation's rule: nothing needed under 75 minutes, and more the longer and harder it is. Every twenty minutes, from twenty minutes in. */
export function eating(is: Pick<Planned['is'], 'minutes' | 'hard'>, sport: Planned['sport']): { say: string; when: { at: string; much: string }[] } | null {
  if (is.minutes <= 75 || sport === 'strength' || sport === 'swim') return null; const hour = is.minutes >= 150 && is.hard ? 90 : is.minutes >= 120 ? 70 : 50, each = Math.round(hour / 3 / 5) * 5, when: { at: string; much: string }[] = []; for (let m = 20; m < is.minutes - 10; m += 20) when.push({ at: `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`, much: `${each} g` });
  return { say: `About ${hour} g of carbohydrate an hour, so ${each} g every 20 minutes: a gel is about 25 g, a bar 40 g. Drink a bottle an hour, and more if it’s warm.`, when };
}
/** Heavy strength goes after a hard ride of the plan's, so that easy days stay easy: twice a week, once when it's all very short efforts, and not in a week that's meant to be lighter. */
export function strengthAfter(s: Planned, week: Spot[], phase: Phase, aim: Fitness['settings']['aim']): boolean {
  if (s.by !== 'plan' || s.sport !== 'ride' || !s.is.hard || s.workout.kind === 'Event' || phase === 'easier' || phase === 'taper' || phase === 'race') return false; const hard = week.filter((x) => x.hard && x.sport === 'ride' && stands(x)).sort((a, b) => a.day < b.day ? -1 : 1).map((x) => x.id); return hard.indexOf(s.id) >= 0 && hard.indexOf(s.id) < (aim === 'topend' ? 1 : 2);
}
/** "“Threshold” is on Wednesday at 16:00" */
export function movedSaid(name: string, day: string, today: string, time?: string): string { const d = dayShort(day, today); return `“${name}” is ${d === 'today' || d === 'tomorrow' ? d : `on ${d}`}${time ? ` at ${time}` : ''}`; }
export const REASONS = [{ value: 'none', label: 'Nothing in particular' }, { value: 'fatigue', label: 'I was tired' }, { value: 'time', label: 'I ran out of time' }, { value: 'traffic', label: 'Traffic, or the road' }, { value: 'equipment', label: 'Something with the kit' }, { value: 'other', label: 'Something else' }] as const;
/** A FitBrief's `shape`, "x,y x,y …" in a box of a hundred, as a RouteLine draws it. Null for one with nowhere to draw. */
export function markOf(shape: string | undefined): { d: string; w: number; h: number; from: [number, number] } | null { const at = (shape ?? '').split(' ').map((p) => p.split(',').map(Number)).filter((p): p is [number, number] => p.length === 2 && p.every(Number.isFinite)); if (at.length < 2) return null; return { d: `M${at.map((p) => p.join(' ')).join('L')}`, w: 100, h: 100, from: at[0]! }; }
/** An activity in a line: "Yesterday, 1 h 14 min, 28 km" */
export const briefSaid = (a: FitBrief, today: string): string => [cap(dayShort(a.day, today)), minutesSaid(a.minutes), a.distance ? distance(a.distance) : ''].filter(Boolean).join(', ');
/** "Send to your Garmin", for the one bike computer they've connected. */
export function sendSaid(all: Connection[]): string { const has = (n: string) => all.some((c) => c.id.startsWith(n) && c.state !== 'off' && c.state !== 'soon'), g = has('garmin'), w = has('wahoo'); return g !== w ? `Send to your ${g ? 'Garmin' : 'Wahoo'}` : 'Send to a bike computer'; }
/** What's in each zone, in minutes: one that builds up is in each for as long as it's there. `zoneOf` gives a share's zone, from one. */
export function zoneMinutes(steps: { minutes: number; from: number; to: number; open?: boolean }[], zoneOf: (share: number) => number): Map<number, number> {
  const out = new Map<number, number>(); for (const s of steps) { if (s.open) continue; const parts = s.from === s.to ? 1 : 20; for (let i = 0; i < parts; i++) { const z = zoneOf(s.from + (s.to - s.from) * (i + .5) / parts); out.set(z, (out.get(z) ?? 0) + s.minutes / parts); } } return new Map([...out].sort((a, b) => a[0] - b[0]));
}
/** The last few they did: InFlite's list, and any of this week's that aren't in it yet, such as one put in by hand before Fitness was opened. */
export function lateOf(list: FitBrief[], days: FullDay[], zone: string, most = 3): FitBrief[] {
  const had = new Set(list.map((a) => a.id)), more = days.flatMap((d) => d.lines).filter((l) => l.state === 'done' && !l.item.data.planned && !had.has(l.id) && !!l.item.starts).map(({ item: { id, title, starts, data: x } }): FitBrief => ({ id, title, sport: (x.sport ?? 'other') as FitBrief['sport'], starts: starts!, day: dayAt(zone, starts!), minutes: x.minutes ?? 0, distance: x.distance, climb: x.climb, load: Math.round(x.load ?? 0), how: x.load ? 'given' : 'time', indoor: false, from: [], records: [], recorded: false }));
  return more.length ? [...list, ...more].sort((a, b) => Date.parse(b.starts) - Date.parse(a.starts)).slice(0, most) : list;
}
/** "1 h 5 min, load 74" */
export const sizeSaid = (is: { minutes: number; load: number }, sport?: string): string => [is.minutes > 0 && minutesSaid(is.minutes), is.load > 0 && sport !== 'strength' && `load ${is.load}`].filter(Boolean).join(', ');
