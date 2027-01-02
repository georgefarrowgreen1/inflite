// What there is to do on a day, as something to begin: its size, and where it's ridden. Pure.
import type { Session } from '@inflite/contract';
import { sizeOf } from '../../parts/fit/workout.ts'; import { timeAt } from '../../parts/words.ts';
import type { Line as Entry } from './week.ts';

export type Of = Pick<Session, 'id' | 'day' | 'starts' | 'sport' | 'workout' | 'is'>;
/** What's in the diary, as a session is. One they put there themselves has no workout, so it's only a name and a length. */
export const ofLine = ({ item: i, it }: Entry): Of => ({ id: i.id, day: i.allDay ?? it?.day ?? (i.starts ?? '').slice(0, 10), starts: i.starts ?? null, sport: i.data.sport as Of['sport'], workout: it?.workout ?? { id: i.id, sport: i.data.sport as Of['sport'], kind: '', name: i.title, about: '', steps: [] }, is: it?.is ?? { minutes: i.data.minutes ?? 60, load: i.data.load ?? 0, intensity: 0, hard: false } });
/** "18:00, 1 h 5 min, load 74" */
export const whenSize = (s: Of, zone: string) => [s.starts && timeAt(zone, s.starts), sizeOf(s.is, s.sport)].filter(Boolean).join(', ');
export const indoors = (of: Of) => of.sport === 'ride' && /-in$/.test(of.workout.id);
/** An indoor ride is ridden in Astra, once that's here for them. `inside`: in an app that records one itself it's begun there, with Astra a press away as its TV. */
export const startOf = (of: Of, astra: boolean, inside = false): { label: string; href: string } => indoors(of) && inside ? { label: 'Start', href: `/fitness/record?session=${of.id}&indoor=1` } : indoors(of) && astra ? { label: 'Ride it in Astra', href: `/astra/ride?session=${of.id}` } : { label: 'Start', href: `/fitness/record?session=${of.id}` };
