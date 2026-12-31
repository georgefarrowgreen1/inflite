// The shell's line while nothing can be reached: "InFlite isn't answering", when it isn't this device's connection, and otherwise when what's here is from.
import type { ComponentChildren, ComponentType } from 'preact';
import { Banner, Button } from '@inflite/ui';
import { asOf } from '../data.ts';
import { offlineSaid } from '../native/bits.ts';
import { line } from './known.ts';
import { useNow } from './now.ts';
import { useStanding } from './standing.ts';

/** `children` is the line for a device that's offline: it's shown while this one's on its way, and when there are changes waiting, which matter more than when it's from. `unsent`: how many
 *  changes are waiting. */
export type NotAnsweringLine = ComponentType<{ unsent: number; children?: ComponentChildren }>;
const NotAnswering: NotAnsweringLine = ({ unsent, children }) => {
  const { is, up } = useStanding(), { now, zone } = useNow(), at = asOf();
  return up && is ? <Banner action={<Button href="/status">See what’s happening</Button>}>{line(is, unsent, { now, zone })}</Banner> : unsent ? <>{children}</> : <Banner>{offlineSaid(at, { now, zone })}</Banner>;
};
export default NotAnswering;
