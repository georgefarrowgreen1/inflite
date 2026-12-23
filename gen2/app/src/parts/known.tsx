// "InFlite isn't answering": the shell's line while nothing can be reached, when it isn't this device's connection.
import type { ComponentChildren, ComponentType } from 'preact';
import { Banner, Button } from '@inflite/ui';
import { line } from './known.ts';
import { useNow } from './now.ts';
import { useStanding } from './standing.ts';

/** `children` is the line for a device that's offline: it's shown until it's known to be InFlite, and again if the connection goes too. `unsent`: how many
 *  changes are waiting. */
export type NotAnsweringLine = ComponentType<{ unsent: number; children?: ComponentChildren }>;
const NotAnswering: NotAnsweringLine = ({ unsent, children }) => {
  const { is, up } = useStanding(), { now, zone } = useNow();
  return up && is ? <Banner action={<Button href="/status">See what’s happening</Button>}>{line(is, unsent, { now, zone })}</Banner> : <>{children}</>;
};
export default NotAnswering;
