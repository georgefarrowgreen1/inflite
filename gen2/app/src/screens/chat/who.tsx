// Who's in a group, and what's said when InFlite's list of them isn't the group's own.
import type { Chat, Line, WhoIsHere } from '../../chat/index.ts';

/** In the box's place while `who.state` isn't 'right': "Checking who's here" while it's looking, and what's wrong once it's known to be. */
export function NotMatching(_: { chat: Chat; who: WhoIsHere; onReport(account: string): void }) { return null; }
/** Everyone in it, those nobody added last, and taking someone out for whoever runs it. */
export function Everyone(_: { chat: Chat; who: WhoIsHere; onClose(): void }) { return null; }
/** Who's read something of yours. */
export function WhoRead(_: { of: Line; onClose(): void }) { return null; }
