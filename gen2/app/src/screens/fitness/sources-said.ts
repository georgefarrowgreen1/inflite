// Where training comes from, in words: each service, how its history is coming in, and what of it couldn't be read. For ./sources.tsx, and for a
// connection's own page (parts/fit/from.tsx). Pure.
import type { AnswerOf, FitSettings, Fitness } from '@inflite/contract';
import { cap, count, dayAt, dayShort } from '../../parts/words.ts';
import { stateSaid } from './week.ts';

export type Connection = AnswerOf<'connections.list'>['connections'][number];
/** What one of them has given, as far as InFlite can say. */
export interface Told { source: string; count: number; last: string | null; /** recordings still to fetch */ waiting: number; /** …and those it didn't give, or that couldn't be read: the newest fifty, and how many in all */ unread: { id: string; title: string; day: string }[]; missed: number }

const FIRST = ['garmin', 'strava', 'apple-health', 'wahoo'], placed = (id: string) => { const i = FIRST.indexOf(id); return i < 0 ? FIRST.length : i; };
export interface Places { on: Connection[]; off: Connection[]; soon: Connection[] }
/** Those that bring training in: Garmin first, which has the recordings and sleep. */
export function placesOf(all: Connection[]): Places { const of = all.filter((c) => c.reads.includes('activity')).sort((a, b) => placed(a.id) - placed(b.id)); return { on: of.filter((c) => c.state !== 'off' && c.state !== 'soon'), off: of.filter((c) => c.state === 'off' && !c.id.startsWith('gen1-')), soon: of.filter((c) => c.state === 'soon') }; }

/** "Read at 14:20. 1,204 activities, the last one today. Rides, runs, swims and nights from your Garmin." */
export function placeSaid(c: Connection, told: Told | undefined, now: number, zone: string): string {
  const state = c.state === 'signed-out' ? 'Signed out' : c.state === 'failing' ? 'Not answering' : c.signIn === 'key' ? c.state === 'paused' ? 'Paused' : c.lastSync ? stateSaid(c, now, zone).say.replace(/^Read/, 'Last sent') : 'Connected. Nothing’s been sent yet' : stateSaid(c, now, zone).say;
  return [state, told && (told.count ? `${count(told.count, 'activity', 'activities')}${told.last ? `, the last one ${dayShort(dayAt(zone, told.last), dayAt(zone, now)).replace(/^(?=[\dA-Z])/, 'on ')}` : ''}` : c.lastSync ? 'No activities there yet' : ''), c.gives].filter((x): x is string => !!x).map((s) => `${s.replace(/\.$/, '')}.`).join(' ');
}
/** What's wrong with one, and what still works. Null when nothing is. */
export const wrongSaid = (c: Connection): { say: string; todo: string } | null => c.state === 'signed-out' ? { say: `${c.name} needs you to sign in again. Everything it gave is here.`, todo: 'Sign in again' } : c.state === 'failing' ? { say: `${(c.note ?? `${c.name} isn’t answering. InFlite keeps trying.`).replace(/\.?$/, '.')} Everything it gave is here.`, todo: 'Look at it' } : null;

/** Enough of them still to be read that it's their history, and not this morning's ride. */
const HISTORY = 10;
/** How years of it are coming in. Null once they've come. `value` missing: it isn't known yet how many there are. */
export function historyOf(on: Connection[], f: Pick<Fitness, 'count' | 'waiting'>): { label: string; value?: number; said?: string } | null {
  const going = on.filter((c) => c.state === 'on' && c.signIn !== 'key'); if (!going.length) return null; const left = Math.min(f.waiting, f.count);
  if (left >= HISTORY) return { label: 'Activities', value: (f.count - left) / f.count, said: `${(f.count - left).toLocaleString('en-GB')} of ${f.count.toLocaleString('en-GB')}` };
  return going.some((c) => !c.lastSync) ? { label: f.count ? `${count(f.count, 'activity', 'activities')} so far` : 'Finding what’s there' } : null;
}
export const NIGHTS: { value: FitSettings['nights']; label: string }[] = [{ value: 'auto', label: 'Whichever has most' }, { value: 'garmin', label: 'Garmin' }, { value: 'apple-health', label: 'Apple Health' }, { value: 'you', label: 'What I type' }];

/* ---- on a connection's own page ---- */
/** Which of them give a recording of each activity, and not only its figures. */
const RECORDS = new Set(['garmin', 'strava', 'wahoo']), records = (c: Connection) => RECORDS.has(c.id) && c.state !== 'off' && c.state !== 'soon';
/** How many of its recordings are still to come. Without a word of its own from InFlite, what's still to come is this one's only when nothing else gives any. Null: nobody can say, as before it has first been read. */
export const stillOf = (c: Connection, told: Told | undefined, all: Connection[], waiting: number): number | null => !records(c) || !c.lastSync && !(told?.waiting ?? waiting) ? null : told ? told.waiting : !waiting ? 0 : all.filter(records).length === 1 ? waiting : null;
export const stillSaid = (n: number, c: Pick<Connection, 'state'>): string => n ? `${n.toLocaleString('en-GB')} still to fetch${c.state === 'on' || c.state === 'failing' ? ', the newest first' : ', once it’s going again'}` : 'None left to fetch';
export const missedSaid = (n: number): string => cap(count(n, 'recording'));
