// The training week, as the screen says it. Pure.
import type { AnswerOf, Item, ItemOf } from '@inflite/contract';
import { DAY, addDays, ago, cap, count, dayAt, dayName, dayShort, daysFrom, daysName, degrees, distance, height, inHeight, inSpeed, instantOn, lengthName, longWay, speed, timeAt, weekday } from '../../parts/words.ts';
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
