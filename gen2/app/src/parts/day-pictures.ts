// What a line of a day is drawn with: a session's shape and the route it's on, or who it's with. Which have a picture, where it comes from, and what it says to whoever can't see
// it. Pure, and small, as every list of days has it: what draws them (./day-pictures.tsx) is fetched once there's one to draw.
import type { AnswerOf, Item, ItemOf, Session } from '@inflite/contract';
import type { LevelNames, ShapeStep } from '@inflite/ui';
import { decode, type Line } from '@inflite/fit/route/line.ts'; import { minutesSaid } from '@inflite/ui/more/written.ts';
import type { Moment } from './kinds.ts'; import { asks } from './shows.ts';

type Trains = Pick<Moment, 'id' | 'item' | 'type' | 'space' | 'sealed' | 'past' | 'session'>;
/** Training of their own that's still to do, and has a shape. (In a space it's shown to others, and how hard somebody trains is theirs to say) */
export const draws = (m: Trains) => m.type === 'activity' && !!m.session && m.session.sport !== 'strength' && !!m.item && m.space === 'me' && !m.sealed && !m.past && !asks(m);
/** Whether room's kept for its shape before that's come. A session always says how long it is; a ride somebody only wrote down may not, and has none, so what's under it would move up again. */
export const expects = (m: Pick<Moment, 'title'>) => /\d\s?(?:min|h|hours?)\b/i.test(m.title);
/** What a day that's folded, or only a row, is drawn as: the first session on it. */
export const trainingIn = <M extends Trains>(d: { moments: M[] }): M | undefined => d.moments.find(draws);
/** A session in the week's answer, by the id it has in the diary. None, for one with no steps. */
export const sessionIn = (week: AnswerOf<'fitness.week'> | undefined, id: string): Session | null => { const s = week?.days.flatMap((d) => d.sessions ?? []).find((x) => x.id === id); return s?.workout.steps.length ? s : null; };
/** The route somebody's planned to do it on, or did. (The older InFlite's have names of their own, and aren't here) */
export const routeOf = (i: Item | null | undefined): string | null => { const r = i?.type === 'activity' ? i.data.route : undefined; return r && /^itm_/.test(r) ? r : null; };
/** A route with its line, when it has one that can be read. */
export function lineOf(i: Item | null | undefined): { line: Line; item: ItemOf<'document'> } | null { if (i?.type !== 'document' || i.data.kind !== 'route' || !i.data.line) return null; const line = decode(i.data.line); return line.length > 1 ? { line, item: i } : null; }

const FACES = 4;
/** Whose faces are on it: who it's with, or whose birthday it is. */
export function facesOf(m: Pick<Moment, 'item' | 'type' | 'title' | 'sealed' | 'past' | 'with'>): { id: string; name: string }[] { return m.sealed || m.past ? [] : m.type === 'person' ? m.item ? [{ id: m.item, name: m.title }] : [] : (m.with ?? []).slice(0, FACES); }

/** "Sweet spot: 1 h 8 min, load 72. Threshold at its hardest, for 36 min." `size` is how long and how hard it is, in words. */
export function shapeSaid(name: string, size: string, steps: ShapeStep[], names: LevelNames): string {
  const set = steps.filter((s) => !s.open), top = set.reduce((n, s) => Math.max(n, s.level), 0), at = set.filter((s) => s.level === top), called = names[top as keyof LevelNames];
  const sum = (all: ShapeStep[]) => all.reduce((n, s) => n + s.minutes, 0), share = sum(at) / sum(steps), said = !called ? '' : share > .99 ? ` ${called} all the way.` : share >= .75 ? ` Mostly ${called.replace(/^[A-Z](?=[a-z])/, (x) => x.toLowerCase())}.` : ` ${called} at its hardest, for ${minutesSaid(Math.max(1, Math.round(sum(at))))}.`; return `${name}${size && `: ${size}`}.${said}`;
}
