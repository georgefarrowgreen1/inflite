// Blocking someone, and telling whoever runs InFlite about them. Nothing in a chat is sent but what's ticked, and it says so first.
import type { Report as What } from '../../chat/index.ts';

/** `chat`: where the messages to choose from are. `why`: chosen already. `line`: ticked already, when it was that one they pressed. */
export function Report(_: { account: string; chat?: string; why?: What['why']; line?: string; onClose(): void }) { return null; }
export function Block(_: { account: string; name: string; onClose(): void }) { return null; }
