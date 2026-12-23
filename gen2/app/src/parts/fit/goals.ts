// What someone's working towards, in words, and between what's typed and what's sent. Pure. (How far along they are is core's to say.)
import type { BodyOf, Goal, Sport } from '@inflite/contract';
import { LOCALE, addDays, count, dateName, dayShort, distance, height, lengthName, longWay, units } from '../words.ts';

type Kind = Goal['kind']; type Asked = Pick<Goal, 'kind' | 'value' | 'sport' | 'per' | 'by'>;
/** What's in the form. `sport`: '' for all of them. `per`: 'by' for a sum until one day. */
export interface Aim { kind: Kind; sport: Sport | ''; value: string; per: 'week' | 'month' | 'year' | 'by'; by: string }
/** What can be held for an hour, which isn't of a sport or over a time: a day to reach it by is theirs to give or not. */
export const held = (k: Kind) => k === 'ftp' || k === 'kilo';
/** `FAR`: ten years, in days, as in core's fitness/goals.ts */
const FAR = 3653, FEET = .3048, num = (s: string) => Number(s.trim().replace(/,(?=\d{3}(?:\D|$))/g, '').replace(',', '.')), feet = () => units.value.distance === 'mi';
/** What one of what's typed is, in what's kept: metres, minutes, or itself. */
const each = (k: Kind) => k === 'distance' ? longWay().metres : k === 'climb' ? feet() ? FEET : 1 : k === 'time' ? 60 : 1;
export const KINDS: { value: Kind; label: string }[] = [{ value: 'distance', label: 'How far' }, { value: 'time', label: 'How long' }, { value: 'count', label: 'How often' }, { value: 'climb', label: 'How much climbing' }, { value: 'ftp', label: 'Watts for an hour' }, { value: 'kilo', label: 'Watts for each kilo' }];
export const PER: { value: Aim['per']; label: string }[] = [{ value: 'week', label: 'A week' }, { value: 'month', label: 'A month' }, { value: 'year', label: 'A year' }, { value: 'by', label: 'By a day' }];
/** The field's own name. */
export const valueSaid = (k: Kind): string => ({ ftp: 'Watts, for an hour', kilo: 'Watts for each kilo', distance: longWay().many.replace(/^./, (c) => c.toUpperCase()), climb: feet() ? 'Feet of climbing' : 'Metres of climbing', time: 'Hours', count: 'How many' })[k];

const DONE: Record<Sport, [one: string, many: string, doing: string]> = { ride: ['ride', 'rides', 'riding'], run: ['run', 'runs', 'running'], swim: ['swim', 'swims', 'swimming'], walk: ['walk', 'walks', 'walking'], row: ['row', 'rows', 'rowing'], strength: ['strength session', 'strength sessions', 'strength work'], other: ['other activity', 'other activities', 'anything else'] };
export const SPORTS: { value: Sport | ''; label: string }[] = [{ value: '', label: 'Everything' }, { value: 'ride', label: 'Rides' }, { value: 'run', label: 'Runs' }, { value: 'walk', label: 'Walks' }, { value: 'swim', label: 'Swims' }, { value: 'row', label: 'Rowing' }, { value: 'strength', label: 'Strength' }, { value: 'other', label: 'Anything else' }];
const MOVES = new Set(['ride', 'run', 'walk', 'swim', 'row']);
/** The sports that kind of goal can be about. */
export const sportsIn = (k: Kind) => k === 'distance' ? SPORTS.filter((s) => !s.value || MOVES.has(s.value)) : k === 'climb' ? SPORTS.filter((s) => ['', 'ride', 'run', 'walk'].includes(s.value)) : SPORTS;

/** "Ride 100 km a week", "265 W by 1 May" */
export function goalSaid(g: Asked, today: string): string {
  const s = g.sport && DONE[g.sport], when = g.per ? ` a ${g.per}` : g.by ? ` by ${dateName(g.by, today)}` : '', n = g.value;
  switch (g.kind) {
    case 'ftp': return `${Math.round(n)} W${when}`; case 'kilo': return `${n} W/kg${when}`; case 'count': return `${s ? count(n, s[0], s[1]) : count(n, 'activity', 'activities')}${when}`;
    case 'time': return `${lengthName(n)}${s ? ` of ${s[2]}` : ''}${when}`; case 'climb': return `${height(n)} of climbing${when}${s ? `, on ${s[1]}` : ''}`;
    case 'distance': return s && g.sport && MOVES.has(g.sport) ? `${s[0][0]!.toUpperCase()}${s[0].slice(1)} ${distance(n)}${when}` : `${distance(n)}${when}`;
  }
}
/** How it's going: "15 watts to go. At this rate, 10 April." */
export function goalWent(g: Goal, today: string): string {
  if (g.reached) { const day = dayShort(g.reached, today); return `${g.say} That was ${/^\d/.test(day) ? `on ${day}` : day}.`; }
  return !g.expect ? g.say : `${g.say} At this rate, ${dateName(g.expect, today)}${g.by && g.expect > g.by ? ', which is after the day you chose' : ''}.`;
}
/** One just as it is, for putting it back. */
export const wholeOf = (g: Asked): BodyOf<'goals.set'> => ({ kind: g.kind, value: g.value, ...(g.sport ? { sport: g.sport } : {}), ...(g.per ? { per: g.per } : {}), ...(g.by ? { by: g.by } : {}) });
/** `was`: the one it's a change to. Nothing's lost to rounding by a number that wasn't touched. */
export function bodyOf(a: Aim, was?: Asked): BodyOf<'goals.set'> {
  const v = num(a.value) * each(a.kind), value = was && was.kind === a.kind && aimOf(was).value === a.value ? was.value : a.kind === 'kilo' ? Math.round(v * 100) / 100 : Math.round(v); if (held(a.kind)) return { kind: a.kind, value, ...(a.by ? { by: a.by } : {}) };
  return { kind: a.kind, ...(a.sport ? { sport: a.sport } : {}), value, ...(a.per === 'by' ? { by: a.by } : { per: a.per }) };
}
/** What's in the form for one there is already. */
export function aimOf(g: Asked): Aim { const v = g.value / each(g.kind); return { kind: g.kind, sport: g.sport ?? '', value: String(g.kind === 'climb' || g.kind === 'count' || g.kind === 'ftp' ? Math.round(v) : Math.round(v * 100) / 100), per: g.per ?? 'by', by: g.by ?? '' }; }
/** What's wrong with it, and with which field, or null. InFlite says the same, but not before it's asked. */
export function goalWrong(a: Aim, today: string, /** the day it had */ was?: string): { field: 'value' | 'by'; say: string } | null {
  const no = (say: string) => ({ field: 'value' as const, say }), v = num(a.value); if (!a.value.trim()) return no(a.kind === 'ftp' ? 'Say how many watts.' : a.kind === 'kilo' ? 'Say how many watts a kilo.' : 'Say how many.'); if (!Number.isFinite(v)) return no('That needs to be a number.'); if (v <= 0) return no('Choose something more than nothing.');
  if (a.kind === 'ftp' && (v < 50 || v > 600)) return no('FTP is usually between 50 and 600 W.'); if (a.kind === 'kilo' && (v < .5 || v > 10)) return no('Watts a kilo are usually between 0.5 and 10.');
  if (a.kind === 'count' && v % 1) return no('That needs to be a whole number.'); if (a.kind === 'count' && a.per === 'week' && v > 100) return no('That’s more than a hundred a week. Choose fewer.'); if (v * each(a.kind) > 1e9) return no(`That’s too many. Choose something under ${Math.floor(1e9 / each(a.kind)).toLocaleString(LOCALE)}.`); if (Math.round(v * each(a.kind)) < 1 && a.kind !== 'kilo') return no('Choose something more than nothing.');
  if (a.per !== 'by' && !held(a.kind)) return null; if (!a.by) return held(a.kind) ? null : { field: 'by', say: 'Choose the day.' }; if (a.by === was) return null;
  // (a year of five figures sorts before this one, so it's asked about first)
  return a.by.length > 10 || a.by > addDays(today, FAR) ? { field: 'by', say: 'That’s more than ten years away. Choose a sooner day.' } : a.by < today ? { field: 'by', say: 'That day has gone. Choose one that’s still to come.' } : null;
}
