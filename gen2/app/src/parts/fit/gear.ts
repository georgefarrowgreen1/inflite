// Bikes and shoes in words and numbers: what's sent when one is changed, how far it's been since something on it was last seen to, and what a new
// one's for before anyone has said. Pure.
import type { BodyOf, Gear, Sport } from '@inflite/contract';
import { LOCALE, count, distance, listOf, longWay, units } from '../words.ts';

export type Kind = Gear['kind']; export type Look = Gear['look'][number];
export const KINDS: { value: Kind; label: string }[] = [{ value: 'bike', label: 'Bike' }, { value: 'shoes', label: 'Shoes' }, { value: 'other', label: 'Something else' }];
export const GLYPH = { bike: 'bike', shoes: 'shoes', other: 'fitness' } as const;
/** All of one, as InFlite wants it: anything left out is taken off it. */
export const wholeOf = (g: Omit<Gear, 'id' | 'distance' | 'count' | 'last' | 'due'>): BodyOf<'gear.set'> => ({ kind: g.kind, name: g.name, ...(g.weight === undefined ? {} : { weight: g.weight }), ...(g.cda === undefined ? {} : { cda: g.cda }), ...(g.crr === undefined ? {} : { crr: g.crr }), usual: g.usual, began: g.began, look: g.look, ...(g.retired ? { retired: g.retired } : {}) });

/* ---- what it's for ---- */
export const SPORTS: { value: Sport; label: string }[] = [{ value: 'ride', label: 'Rides' }, { value: 'run', label: 'Runs' }, { value: 'walk', label: 'Walks' }, { value: 'swim', label: 'Swims' }, { value: 'row', label: 'Rowing' }, { value: 'strength', label: 'Strength' }, { value: 'other', label: 'Anything else' }];
/** Those anyone would use one of these for, and whatever else it's already for. */
export const sportsFor = (g: Pick<Gear, 'kind' | 'usual'>) => SPORTS.filter((s) => g.usual.includes(s.value) || (g.kind === 'bike' ? s.value === 'ride' : g.kind === 'shoes' ? ['run', 'walk'].includes(s.value) : true));
export const sportsSaid = (usual: Sport[]): string => usual.length ? `For ${listOf(SPORTS.filter((s) => usual.includes(s.value)).map((s) => s.label.toLowerCase()))}` : '';
/** What a new one is for when nothing else is yet. */
export const firstFor = (kind: Kind, all: Pick<Gear, 'usual' | 'retired'>[]): Sport[] => (kind === 'bike' ? ['ride'] as Sport[] : kind === 'shoes' ? ['run', 'walk'] as Sport[] : []).filter((s) => !all.some((g) => !g.retired && g.usual.includes(s)));
export const onIt = ({ kind, count: n }: Pick<Gear, 'kind' | 'count'>): string => !n ? 'Not used yet' : kind === 'bike' ? count(n, 'ride') : count(n, 'time out', 'times out');

/* ---- looking after it ---- */
const KM = 1000;
/** What wears out, and about how soon, in metres. A place to begin: they say how often. */
export const IDEAS: Record<Kind, { name: string; every: number }[]> = { bike: [{ name: 'Chain', every: 3000 * KM }, { name: 'Tyres', every: 5000 * KM }, { name: 'Brake pads', every: 2000 * KM }, { name: 'Service', every: 6000 * KM }], shoes: [{ name: 'A new pair', every: 700 * KM }], other: [] };
/** The same, in round numbers of what they read. */
export const ideasFor = (kind: Kind) => IDEAS[kind].map((i) => units.value.distance === 'mi' ? { ...i, every: Math.round(i.every / longWay().metres / 100) * 100 * longWay().metres } : i);
/** What was seen to, when how far it had been before InFlite is put right: that's in every distance it was seen to at. */
export const lookMoved = (look: Look[], was: number, now: number): Look[] => look.map((l) => l.done ? { ...l, done: Math.max(0, l.done - was + now) } : l);
const since = (l: Look, distance_: number) => Math.max(0, distance_ - l.done);
/** "2,840 km since it was new", "every 3,000 km" */
export const lookSaid = (l: Look, far: number): [since: string, every: string] => [`${distance(since(l, far))} since ${l.done ? 'you last saw to it' : 'it was new'}`, `every ${distance(l.every)}`];
/** How much of the way to the next time, 0 to 1. */
export const lookShare = (l: Look, far: number): number => l.every > 0 ? Math.min(1, since(l, far) / l.every) : 0;

/* ---- a distance, typed ---- */
/** Metres, from what was typed in what they read. Null: that isn't one. `none`: it may be nothing at all. */
export function everyMetres(typed: string, none = false): number | null { const s = typed.trim().replace(/,(?=\d{3}(?:\D|$))/g, '').replace(',', '.'); if (!s) return none ? 0 : null; const n = Number(s); return !Number.isFinite(n) || n < 0 || !n && !none ? null : Math.round(n * longWay().metres); }
export const away = (metres: number): string => String(Math.round(metres / longWay().metres * 10) / 10);
export const farther = (metres: number): string => Math.round(metres / longWay().metres).toLocaleString(LOCALE);
