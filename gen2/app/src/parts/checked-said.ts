// What InFlite looked at to find a plan's times, and what it runs into, in words. The second is only ever for the person: an app is never told of it.
import type { AnswerOf } from '@inflite/contract';
import { cap, dateName, dayAt, daysFrom, listOf, timeAt, weekdayName } from './words.ts';

export type Checked = AnswerOf<'plans.checked'>; type Thing = Checked['things'][number]; export type Clash = AnswerOf<'plans.hidden'>['clashes'][number]; interface Clock { today: string; zone: string }
type Step = { id: string; item?: { type: string; title: string; data?: object; starts?: string } | undefined; patch?: { starts?: string | null } | undefined; args?: Record<string, unknown> | undefined };
/** "Tuesday", or "Tuesday 12 January" once there's another Tuesday before it. */
const dayOf = (at: string, { today, zone }: Clock) => { const day = dayAt(zone, at), n = daysFrom(today, day); return `${weekdayName(day)}${n >= 0 && n < 7 ? '' : ` ${dateName(day, today)}`}`; };
const whenOf = (at: string, c: Clock) => `${dayOf(at, c)} at ${timeAt(c.zone, at)}`;
const quoted = (all: { title: string }[]) => listOf(all.map((t) => `“${t.title}”`));

const YOURS: Record<string, string> = { ride: 'ride', run: 'run', walk: 'walk', swim: 'swim', row: 'row', strength: 'strength session', other: 'session' };
const sportOf = (s?: Step) => s?.item?.type === 'activity' ? YOURS[(s.item.data as { sport?: string } | undefined)?.sport ?? 'other'] ?? 'session' : null;
/** “Your ride on Tuesday runs into Birthday tea at Home. Claude can’t see that, and isn’t told.” */
export function clashSaid(x: Clash, steps: Step[], app: string, c: Clock): string {
  const s = steps.find((y) => y.id === x.step), sport = sportOf(s), at = s?.item?.starts ?? s?.patch?.starts ?? (typeof s?.args?.starts === 'string' ? s.args.starts : x.start), on = `on ${dayOf(at, c)}`;
  return `${sport ? `Your ${sport} ${on}` : s?.item?.title ? `“${s.item.title}” ${on}` : `One of these ${on}`} runs into “${x.title}”${x.space ? ` at ${x.space}` : ''}. ${x.since ? 'It’s been added since this was put forward.' : x.seen ? `${app} can see that.` : `${app} can’t see that, and isn’t told.`}`;
}
/** When that couldn't be found out: that nothing's said of a clash mustn't be taken to mean there's none. */
export const UNSURE = 'InFlite couldn’t check what this runs into.';
/** They choose, and nothing's unticked for them: what an app hears was approved is what they chose, and never a hint of why. */
export const untickSaid = (all: Clash[], steps: Step[], app: string): string => {
  if (steps.length < 2) return `If you’d rather not, throw it away. ${app} is told only that, and never why.`; const sport = all.length === 1 ? sportOf(steps.find((s) => s.id === all[0]!.step)) : null;
  return `Untick ${sport ? `the ${sport}` : all.length === 1 ? 'that one' : 'those'} if you’d rather not. ${app} is told only which ones you approved, and never why.`;
};

const WHY = { busy: 'something else on then', far: 'no time to get there and back', wet: 'rain', dark: 'dark for part of it', likes: 'not when you like things' } as const;
/** What an app had something at first, and what was wrong with that. */
export function hadSaid(t: Thing, by: string | undefined, c: Clock): string {
  const why = t.why.filter((w) => w !== 'busy' || !t.into).map((w) => WHY[w]), into = t.into ? `“${t.into.title}” is on at ${timeAt(c.zone, t.into.start)}.` : '', rest = why.length ? cap(`${why.length > 1 ? `${why.slice(0, -1).join(', ')}, and ${why.at(-1)!}` : why[0]!}.`) : '';
  return [`${by ?? 'It'} had ${whenOf(t.had!, c)}.`, into, rest].filter(Boolean).join(' ');
}
/** When it is now, and what was found out about that. */
export const nowSaid = (t: Thing, c: Clock): string => { const x = t.times[0]!; return `${whenOf(x.start, c)}.${x.sky ? ` ${cap(x.sky).replace(/\.$/, '')}.` : ''}${x.leave ? ` Leave at ${timeAt(c.zone, x.leave)}.` : ''}`; };
export const NONE = { full: 'The days it could be on are full.', wet: 'It’s wet whenever you’re free.', far: 'There’s no time to get there and back.', dark: 'It’s dark whenever you’re free.', never: 'Those days have gone, or it’s too long for one.' } as const;
/** What was looked at, and beside each what it couldn't be looked at for. */
export function lookedAt(w: Checked): { glyph: 'list' | 'clock' | 'sun' | 'edit'; title: string; not?: string }[] {
  const without = (...k: ('weather' | 'travel' | 'dark')[]) => w.things.filter((t) => t.times.length && t.unchecked?.some((u) => k.includes(u))), far = without('travel'), sky = without('weather', 'dark');
  return [{ glyph: 'list', title: 'What’s already in your day', ...(w.unseen ? { not: `Only what ${w.by ?? 'it'} can see` } : {}) }, { glyph: 'clock', title: 'Time to get there', ...(far.length ? { not: `Not for ${quoted(far)}: it isn’t a place you’ve saved` } : {}) },
    { glyph: 'sun', title: 'Weather and daylight', ...(sky.length ? { not: `Not all of it for ${quoted(sky)}: there’s no forecast for then or there` } : {}) }, { glyph: 'edit', title: 'How you like things' }];
}
