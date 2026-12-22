// "Notifications aren't reaching any device", on Day, when something was missed because of it.
import type { ComponentChildren } from 'preact';

/** Its card, or what it's given when there's nothing to say, so that Day never has two at once: <Reaching><Setup on="day" /></Reaching>. */
export function Reaching({ children }: { children?: ComponentChildren }) { return <>{children}</>; }
