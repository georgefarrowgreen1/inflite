// The words for being told of rain and warnings: where, when, and what the older InFlite still tells someone. Pure.
import type { AnswerOf } from '@inflite/contract';
import type { Fcast } from '../../parts/sky.ts';
import { HOUR, ago, dayAt, listOf, timeAt } from '../../parts/words.ts';

export type Chosen = AnswerOf<'weather.choices'>; type Place = Chosen['places'][number]; type Key = Place['key'];
export type Older = NonNullable<Chosen['older']>;
/** How many places each can be on at. */
export const MOST = 12;
/** What a place is called in a sentence: home is "Home", wherever that is. */
export const calledAt = (p: Place) => p.key === 'home' ? 'Home' : p.label;
/** What's over its switches: "Home, in Lewes". */
export const headed = (p: Place) => p.key === 'home' && p.label !== 'Home' ? `Home, in ${p.label}` : p.label;
/** Where either's on, for a row: "Home and Lewes", "Home, Lewes and 3 more", "Nowhere yet". One that isn't a place of theirs any more isn't counted. */
export function whereOn({ choices: { rain, warn, sun }, places }: Pick<Chosen, 'choices' | 'places'>): string {
  const on = places.filter((p) => rain.includes(p.key) || warn.includes(p.key)).map(calledAt), all = !on.length ? 'Nowhere yet' : on.length > 3 ? `${on.slice(0, 2).join(', ')} and ${on.length - 2} more` : listOf(on); return !sun ? all : on.length ? `${all}. Sun on your panels too` : 'Only sun on your panels';
}
/** One place's switch turned. What's no longer a place of theirs is let go at the same time, so it doesn't use up one of the twelve. */
export const turned = (on: Key[], key: Key, to: boolean, places: Place[]): Key[] => places.map((p) => p.key).filter((k) => k === key ? to : on.includes(k));
/** What quiet hours are now, for the row that leads to them. */
export const quietSays = (quiet: string | null | undefined) => quiet ? `${quiet.replace('-', ' to ')}, for everything` : quiet === '' ? 'None' : '22:00 to 07:00, for rain and yellow warnings only';
/** "rain at Home; warnings at Home and Lewes" */
export const both = (o: Pick<Older, 'rain' | 'warn'>) => [o.rain.length && `rain at ${listOf(o.rain)}`, o.warn.length && `warnings at ${listOf(o.warn)}`].filter(Boolean).join('; ');
/** What the older InFlite does, for the offer to do it from here. `sun`: it tells them of the sun on their panels as well, which comes with the rest. */
export const olderSays = (o: Older, sun = false) => `${still(o)}${sun ? ' It tells you when the sun’s coming out on your solar panels too, and that would come from here as well.' : ''}`;
const still = (o: Older) => both(o) ? `The older InFlite still tells you about the weather: ${both(o)}.${o.emails ? ' The emails would stop. InFlite sends notifications only.' : ''}` : 'The older InFlite still emails you official warnings. That would stop, as InFlite sends notifications only.';
/** The same where Weather has to be here: it's stopped there and comes from here by itself, as soon as something here can be reached. `state`: how this device's notifications are. */
export const olderComes = (o: Older, sun: boolean, state: string | null) => `The older InFlite still ${both(o) ? `tells you about the weather: ${both(o)}` : 'emails you official warnings'}.${sun ? ' It tells you when the sun’s coming out on your solar panels too. All of that' : ' That'} comes from here by itself${state === 'on' ? ' soon' : ', once notifications are on here'}.${o.emails ? ' Its emails stop then, as InFlite sends notifications only.' : ''}`;
/** At Weather's own address the older InFlite can't be seen telling this very device, which it does through inflite.ai's: so it's said what it's set to do, and this. It goes on once that address is InFlite 2's,
 *  until InFlite is opened there and signed in to (../../left/go.ts), and there's no page of the older one's by then to turn it off on. So nobody's sent to one. */
export const TWICE = 'If the older InFlite’s notifications are on here too, you’d be told twice.';
/** That, for a device that's told of the weather here, by this (`on`) or by the older Weather (`older`). Told by neither it isn't said: nothing would come twice, and stopping the older one would leave nobody telling it. `ready`: InFlite can stop it, at whichever address it has by now. */
const twice = (state: string | null, ready = false) => state === 'on' || state === 'older' ? ` ${TWICE}${ready ? ' To stop the older one on all your devices, open Weather in InFlite itself, and choose “Tell me about rain and warnings” there.' : ''}` : '';
/** The same while their places are still there, so that nobody turns on a second set without knowing. `alone`: at Weather's own address, where `state` is how this device's notifications are. (With its emails on and warnings alone, it may be set to tell no device at all) */
export const olderToo = (o: Older, alone = false, state: string | null = null) => both(o) ? alone ? `The older InFlite is still set to tell ${o.emails && !o.rain.length ? 'you' : 'your devices'}: ${both(o)}.${twice(state, o.ready)}` : `The older InFlite tells you about these places too: ${both(o)}.` : 'The older InFlite emails you official warnings too.';
/** The same of the sun on their panels, at Weather's own address. */
export const sunToo = (state: string | null) => `The older InFlite is still set to tell your devices as well.${twice(state)}`;
/** At Weather's own address, told from here: what InFlite does on this device. (That they're told once isn't promised: core can't tell an older one with nothing to say from one that didn't answer) */
export const LEFT = 'InFlite on this device leaves these to Weather.';

/* ---- a notice that's been opened ---- */
/** What's become of the warning a notice was about. `wait`: what's here is from before, and what's newer is on its way. `unsure`: they couldn't all be read, so it can't be called over. */
export function whatOf(f: Pick<Fcast, 'warnings' | 'checked'>, id: string, { stale, asking }: { stale: boolean; asking: boolean }): 'here' | 'wait' | 'unsure' | 'over' { return f.warnings.some((w) => w.id === id) ? 'here' : stale && asking ? 'wait' : stale || !f.checked ? 'unsure' : 'over'; }
/** What couldn't be checked, by its name when it's only some of them. `some`: there are others here to see. */
export const uncheckedSaid = (only: 'floods' | undefined, some: boolean): string => `${only ? 'Flood warnings' : some ? 'Some official warnings' : 'Official warnings'} couldn’t be checked just now, so there may be ${some ? 'others' : 'some in force'}.`;
/** Whose forecast it is, how old it is, and that there are no warnings where they've been looked for and there are none. */
export const creditSaid = (f: Fcast, now: number): string => `${f.credit}. Worked out ${ago(f.updated, now, f.zone).replace(/^(Just|Yesterday)/, (c) => c.toLowerCase()).replace(/^(\d\d:\d\d)$/, 'at $1')}.${f.covered && f.checked && !f.warnings.length ? ' No official warnings are in force here.' : ''}`;
/** A forecast's made again every half hour, so one from hours ago means that nothing newer is getting through. */
export const agedSaid = (f: Fcast, now: number): string => now - Date.parse(f.updated) > 3 * HOUR ? `This forecast is from ${dayAt(f.zone, f.updated) === dayAt(f.zone, now) ? '' : 'yesterday at '}${timeAt(f.zone, f.updated)}. A newer one isn’t coming through just now.` : '';
