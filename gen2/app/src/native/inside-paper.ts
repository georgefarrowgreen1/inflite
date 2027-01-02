// A ride indoors, as the app's own page shows it (ios/Native/Ride/InsidePage.swift): which part they're in and how long's left of it, their watts against what to aim for,
// and the whole session with the line of what they've done over it. Only for an app that records one itself (./here.ts, `insides`). Pure, so that every state of it's tested without a ride.
import type { RideStep, TrainerNow } from '../native.ts';
import type { Now } from '../parts/ride/runner.ts';
import { clock, clockSaid, into } from '../parts/ride/say.ts';
import type { Act, InsideBit, RideShown, Sign } from './paper.ts';
import { between, bitsOf, fig, type Beat, type Near } from './record-paper.ts';

type Inside = NonNullable<RideShown['inside']>; export type More = NonNullable<RideShown['more']>;
const four = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 1e4) / 1e4, /** how far either way of the middle the bar goes: so many times as wide as the aim is, and at least so many watts */ WIDE = 2.1, LEAST = 40;
/** per cent: as easy and as hard as it can be made, which the app keeps to as well (InsideSums.swift) */ const EASIEST = 70, HARDEST = 110;
/** How many shares the line's in, at most. */ export const SHARES = 160;
/** Where the aim is along the bar, and where they are. It stops at its ends. */
export function barOf(low: number, high: number, now?: number): NonNullable<Inside['bar']> {
  const mid = (low + high) / 2, half = Math.max(LEAST, (high - low) * WIDE), at = (w: number) => four((w - mid + half) / half / 2); return { from: at(low), to: at(high), ...(now === undefined ? {} : { now: at(now) }) };
}
/** Each part as wide as it's long and as high as it's hard, in its colour. One the app says nothing of the colour of is in the middle. */
export const insideBits = (steps: readonly RideStep[], ftp?: number): InsideBit[] => { const plain = bitsOf(steps, ftp); return steps.map(({ tone, high }, i) => ({ wide: plain[i]!.wide, high: high ?? plain[i]!.high, tone: tone ?? 'mid' })); };
/** How many seconds the line goes over: the session's, or where there's none all there's been. */
export const spanOf = (steps: readonly RideStep[], ms: number): number => steps.length ? steps.reduce((n, s) => n + s.seconds, 0) : ms / 1000;

export interface InsideOf {
  v: Now; steps: readonly RideStep[]; ftp?: number; /** steadied over a few seconds */ watts?: number; /** watts, in even shares of the whole (`spanOf`) */ line?: readonly (number | null)[];
  /** ill or hurt: only ever easier */ easier: boolean; /** what there should be a reading from */ beats: readonly Beat[];
}
export function insideOf({ v, steps, ftp, watts, line, easier, beats }: InsideOf): Inside {
  const { trainer = 'none', percent = 100, waits } = v.inside ?? {}, on = v.state === 'on', step = v.step, over = !step && steps.length > 0, has = (k: Beat) => v[k] !== undefined || beats.includes(k), steered = trainer !== 'none' && trainer !== 'cannot', power = has('pwr') || steered;
  const aim = step && between(step, percent), left = step ? clock(Math.ceil(step.left / 1000) * 1000) : undefined, leftSaid = step && clockSaid(Math.ceil(step.left / 1000) * 1000), time = { ...fig('time', v), unit: 'so far', said: `${clockSaid(v.ms)} so far` };
  // (the big one is their watts, or with nothing to say them how long's left of the part, or how long it's been)
  const own = v.pwr === undefined ? undefined : Math.round(watts ?? v.pwr), main = power ? fig('pwr', { ...v, pwr: own }) : left ? { id: 'left', value: left, unit: 'to go', said: `${leftSaid} to go` } : time;
  const figures = [...(has('hr') ? [{ ...fig('hr', v), unit: 'beats' }] : []), ...(has('cad') ? [{ ...fig('cad', v), unit: 'turns a minute', said: v.cad === undefined ? 'No cadence' : `${Math.round(v.cad)} turns a minute` }] : []), ...(main === time ? [] : [time])];
  const bits = insideBits(steps, ftp), all = spanOf(steps, v.ms), high = Math.max(1, ...steps.map((s) => s.watts ? (s.watts[0] + s.watts[1]) / 2 : 0), ...(line ?? []).map((w) => w ?? 0)), drawn = power && line?.some((w) => w !== null);
  // (they can turn what has watts to hold. A part that hasn't any keeps the two where they are)
  const act = (id: string, label: string, off: boolean): Act => ({ id, label, ...(off ? { off: true } : {}) }), turns = on && step && power && trainer !== 'cannot' && steps.some((s) => s.watts) ? { less: act('easier', 'Easier', !aim || percent <= EASIEST), ...(easier ? {} : { more: act('harder', 'Harder', !aim || percent >= HARDEST) }), says: `${Math.round(percent)}% of the session` } : undefined;
  return {
    title: !on && v.state !== 'finished' ? 'Paused' : step ? step.is.name : over ? 'Done' : 'Indoors', tone: step?.is.tone ?? (step ? 'mid' : over ? 'easy' : 'rest'), ...(power && left ? { left: `${left} to go` } : {}), main,
    ...(waits && !on ? { aim: 'Pedal to carry on' } : !on ? {} : aim ? { aim: `Aim for ${aim[0]} to ${aim[1]}${power ? '' : ' watts'}` } : step?.is.cue ? { aim: step.is.cue } : over ? { aim: 'Ride on or finish' } : {}), ...(aim && power ? { bar: barOf(...aim, own) } : {}),
    figures, bits, at: steps.length ? four(into(steps, step) * 60 / (all || 1)) : 0, ...(drawn ? { line: line!.slice(0, SHARES).map((w) => w === null ? null : four(w / high)) } : {}), ...(steps.length ? { says: wholeSaid(steps, v) } : drawn ? { says: 'Your watts so far' } : {}), ...(turns ? { turns } : {}),
  };
}
/** "47 minutes in all, 25 minutes done. Then easy, 2 minutes" */
function wholeSaid(steps: readonly RideStep[], { step }: Pick<Now, 'step'>): string {
  const minutes = (n: number) => clockSaid(Math.max(1, Math.round(n)) * 60e3), done = into(steps, step), next = step?.next, plain = (n: string) => n.replace(/, \d+ of \d+$/, '').replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase());
  return `${minutes(spanOf(steps, 0) / 60)} in all${!step ? ', all done' : done >= 1 ? `, ${minutes(done)} done` : ''}.${step ? ` Then ${next ? `${plain(next.name)}, ${clockSaid(next.seconds * 1000)}` : 'you’re done'}` : ''}`;
}

/* ---- the trainer, before it starts and behind the corner's button ---- */
/** One of theirs, or one that's near: a trainer's asked for by words of its own, as many of them are a power meter too. */
export const trainerOf = (n: TrainerNow | null) => n?.found.find((t) => t.state === 'on') ?? n?.found.find((t) => t.state === 'away');
/** What says how the trainer is, under Start. One that's only near is offered. */
export function trainerSign(n: TrainerNow | null): Sign[] {
  const mine = trainerOf(n), near = mine ? undefined : n?.found.find((t) => t.state === 'found'), text = (t: string) => t.trim().slice(0, 18) || 'Trainer';
  return mine?.state === 'on' ? [{ id: 'trainer', glyph: 'gauge', text: text(mine.name) }] : mine ? [{ id: 'trainer', glyph: 'gauge', text: 'Finding your trainer', waits: true }] : near ? [{ id: 'trainer', glyph: 'gauge', text: `Use ${text(near.name)}`, press: `trainer:use:${near.id}` }] : [];
}
/** Its rows in the sheet of sensors, theirs first. */
/** `riding`: the ride has it, and there's nothing to press. */
export function trainerRows(n: TrainerNow | null, busy = '', riding = false): More['sensors'] {
  return (n?.found ?? []).filter((t) => !riding || t.state === 'on').sort((a, b) => Number(a.state === 'found') - Number(b.state === 'found')).map(({ id, name, state, steers }) => ({
    id: `trainer:${id}`, title: name.trim() || 'Trainer', glyph: 'gauge', ...(state === 'on' && n?.watts !== undefined ? { value: `${Math.round(n.watts)} W` } : {}),
    detail: busy === id ? 'Joining' : state === 'on' ? n?.range || !steers ? 'Trainer' : 'It can’t hold watts, so set it yourself' : state === 'found' ? 'Nearby. Trainer' : 'Finding it. Close any other app that’s using it',
    ...(riding ? {} : { act: state === 'found' ? { id: `trainer:use:${id}`, label: busy === id ? 'Joining' : 'Use it', off: !!busy } : { id: `trainer:forget:${id}`, label: 'Forget it', kind: 'danger' as const, off: busy === id } }),
  }));
}
/** The sensors without what's in the other list as well: most trainers are a power meter to Bluetooth too, by the same id, and one thing is shown once. */
export const besides = (near: Near | null, n: TrainerNow | null): Near | null => near && n?.found.length ? { ...near, sensors: near.sensors.filter((s) => !n.found.some((t) => t.id === s.id)) } : near;
