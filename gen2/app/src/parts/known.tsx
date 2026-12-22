// "InFlite isn't answering": the shell's line while nothing can be reached, when it isn't this device's connection.
import type { ComponentChildren, ComponentType } from 'preact';

/** `children` is the line for a device that's offline: it's shown until it's known to be InFlite, and again if the connection goes too. `unsent`: how many
 *  changes are waiting. */
export type NotAnsweringLine = ComponentType<{ unsent: number; children?: ComponentChildren }>;
const NotAnswering: NotAnsweringLine | null = null;
export default NotAnswering;
