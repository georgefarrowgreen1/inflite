// Moved from the older InFlite: one block for each thing that moves, whatever moves later. Its words are in ../../parts/moved.ts.
import { Empty, Waiting } from '@inflite/ui';
import { online } from '../../data.ts';
import OnThisDevice, { useHere } from '../../left/here.tsx';
import { early, found } from '../../left/names.ts';
import { how } from '../../left/state.ts';
import { count } from '../../parts/words.ts';
import type { Section, Told } from '../settings.tsx';

/** What this device still had of it is above the rest. */
export const Moved: Section | null = () => {
  const here = useHere(), unknown = !early() && (found.value === undefined || !!found.value && !how.value); if (here) return <OnThisDevice />;
  if (unknown) return online.value ? <Waiting label="Looking at what’s on this device" /> : <Empty title="You’re offline">What the older InFlite left on this device is shown once you’re back online.</Empty>;
  return <Empty title="There’s nothing to move">Anything the older InFlite left on this device is shown here.</Empty>;
};
/** For its row in Settings. How it stands: 'Ready to move'. Null until it's known that there's something to move, as most people never have a row. */
export const useMoved = (on: boolean): Told => { const here = useHere(), h = how.value; return !on || !here || !h ? null : h.waiting ? `${count(h.waiting, 'thing')} still to send from this device` : h.open || h.unread ? `${count(h.open || h.unread, 'thing')} on this device couldn’t be ${h.open ? 'saved' : 'read'}` : h.found ? 'Everything on this device has come across' : 'Another person’s things are on this device'; };
