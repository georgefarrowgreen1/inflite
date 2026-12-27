// What the notifications page and Day's card say: how each device is doing, how a test went, and what didn't come. Pure.
import type { AnswerOf } from '@inflite/contract';
import { dateName, dayAt, dayShort, daysFrom, timeAt, weekdayName } from './words.ts';

export type Notices = AnswerOf<'push.list'>;
export type NoticeDevice = Notices['devices'][number];
export type Missed = Notices['missed'][number];
export type Went = AnswerOf<'push.test'>['devices'][number]['went'];
interface Clock { now: number; zone: string; today: string }

/** In a sentence about something past: "14:20", "yesterday", "Tuesday", "14 December". */
const past = (at: string, { zone, today }: Clock) => { const day = dayAt(zone, at), n = daysFrom(day, today); return n <= 0 ? timeAt(zone, at) : n === 1 ? 'yesterday' : n < 7 ? weekdayName(day) : dateName(day, today); };
const at = (x: string) => /^\d\d:/.test(x) ? `at ${x}` : x === 'yesterday' ? x : `on ${x}`;
/** What it's called in a list of them. */
export const deviceCalled = (d: Pick<NoticeDevice, 'name' | 'only'>) => d.only ? `Weather on ${d.name}` : d.name;
/** Whether another in the list has the same name. (An iPhone's Home Screen and an icon that's been taken off it both do.) */
export const hasTwin = (d: NoticeDevice, all: NoticeDevice[]) => all.some((x) => x.id !== d.id && deviceCalled(x) === deviceCalled(d));
/** "on since 10:40", "on since 14 December" */
export const onSince = (d: NoticeDevice, c: Clock) => `on since ${past(d.made, c)}`;
/** How a device is doing, for the line under its name. `twin`: how long it's been on is all there is to tell it from another by. */
export function deviceSaid(d: NoticeDevice, c: Clock, twin = false): string {
  if (d.state === 'lost') { const on = dayShort(dayAt(c.zone, d.made), c.today); return `Stopped ${at(on === 'today' ? timeAt(c.zone, d.made) : on)}`; }
  const said = d.state === 'failing' ? `${d.sent ? `Nothing’s got through since ${past(d.sent, c)}` : 'Nothing’s got through yet'}. Turn notifications off and on ${d.here ? 'here' : 'there'}.` : d.sent ? `The last one got through ${at(past(d.sent, c))}` : 'Nothing’s been sent to it yet';
  const wx = d.state !== 'ok' ? '' : d.weather === 'left' ? '. It leaves rain and warnings to Weather, on a device of the same name' : d.weather === 'also' ? '. Rain and warnings come here as well as to Weather' : ''; return `${d.here ? 'This device. ' : ''}${twin ? `O${onSince(d, c).slice(1)}. ` : ''}${said}${wx}`;
}
/** How a test went with it. `came`: this device has it, whatever it has done with it since. */
export const wentSaid = (went: Went, here: boolean, came = false): string => here && came ? 'It arrived here' : { sent: 'Sent', refused: `It refused it. Turn notifications off and on ${here ? 'here' : 'there'}.`, gone: `It has stopped them. Turn notifications on again ${here ? 'here' : 'there'}.`, later: 'It couldn’t be reached just now. Try again in a few minutes.' }[went];
/** What to do if nothing was seen, once a test has gone to anything at all. */
export const testSaid = (all: { went: Went }[], came: boolean): string => came ? 'It arrived here. If you didn’t see it, this device is silencing notifications.' : all.some((d) => d.went === 'sent') ? 'Sent. Nothing arrived? Check that the device isn’t silencing notifications.' : 'It didn’t go to any device.';

const WHY: [Missed['why'], string][] = [['lost', 'What you missed'], ['quiet', 'While it was quiet'], ['ride', 'While you were out']];
/** What didn't come when it was meant to, by why, as each has its own heading. */
export const groupsOf = (missed: Missed[]) => WHY.flatMap(([why, title]) => { const all = missed.filter((m) => m.why === why); return all.length ? [{ why, title, all }] : []; });

/** "Not now", on this device: when it was said, and what had been missed by then. */
export interface Shut { at: number; seen: string[] }
const REST = 30 * 864e5, nameOf = (m: Missed) => `${m.id} ${m.at}`, short = (s: string) => [...s].length > 60 ? `${[...s].slice(0, 60).join('').trimEnd()}…` : s;
/** For Day: null unless nothing reaches any of their devices and something was missed because of it. What only waited, for quiet hours or a ride, isn't that. */
export function unreached({ devices, missed }: Notices, shut: Shut | null | undefined, now: number): { said: string; many: boolean; shut: Shut } | null {
  // (Weather by itself is told only of the weather)
  devices = devices.filter((d) => !d.only); const lost = missed.filter((m) => m.why === 'lost'); if (!lost.length || !devices.length || devices.some((d) => d.state === 'ok')) return null;
  if (shut && now - shut.at < REST && lost.every((m) => shut.seen.includes(nameOf(m)))) return null;
  return { said: `“${short(lost[0]!.title)}”${lost.length > 1 ? ` and ${lost.length - 1} more` : ''} didn’t arrive.`, many: lost.length > 1, shut: { at: now, seen: lost.map(nameOf) } };
}

/** The kinds there are so far that can be turned off, in the order they're listed. (Messages comes with 2.2) */
export const KINDS = [
  { kind: 'mail', title: 'Mail', detail: 'Mail that’s worth it, and any of yours that couldn’t be sent' }, { kind: 'weather', title: 'Weather', detail: 'Rain on its way, and warnings, amber and red ones too' },
  { kind: 'money', title: 'Money', detail: 'A price you asked to hear about, and how your investments did, each evening you want it' }, { kind: 'fitness', title: 'Training', detail: 'A ride that a rule has moved' }, { kind: 'space', title: 'Things you share', detail: 'A vote that’s settled, a new space, and people joining' },
] as const;
export type Mutable = (typeof KINDS)[number]['kind'] | 'chat';

/** Quiet hours as they're kept, "22:00-07:00", and back. What's shown before anyone has chosen is what to begin with. */
export const hoursOf = (quiet: string | null | undefined) => { const [from = '', to = ''] = (quiet ?? '').split('-'); return from && to ? { on: true, from, to } : { on: false, from: '22:00', to: '07:00' }; };
