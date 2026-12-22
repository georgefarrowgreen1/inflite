// Who's in InFlite and how they'd get back in, for whoever runs it: at /settings/people, with one person at ?person=<account>. Nothing of what anyone
// has put in is shown, and none of it is kept on this device.
import type { Section, Told } from '../settings.tsx';

export const People: Section | null = null;
/** For its row in Settings. How many there are: '4 people, 1 invited'. Null, and nothing's asked, for anyone but whoever runs InFlite (`on`). */
export const usePeople = (_on: boolean): Told => null;
