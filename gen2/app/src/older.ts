// When this browser can't use someone's passkey here because it's from the older InFlite's address, they sign in there once.
// Whatever asked for the passkey waits here meanwhile, then carries on by itself. The sheet is parts/older.tsx, and the shell
// shows it over any page, so nothing that asks has to draw it.
import { signal } from '@preact/signals';

export interface OlderAsk { /** their passkey is from the old address, they haven't one at all, or the phone only shows its own sheet for something that's pressed */ why: 'address' | 'none' | 'press'; /** the press is to make one */ making?: boolean; /** the sheet that one's over, which stays as it was */ over?: OlderAsk | null; /** they've signed in there, and here as the same person */ done(): void; /** not now, or it couldn't be opened */ no(): void }
/** What the sheet is open for, while it is. */
export const older = signal<OlderAsk | null>(null);
let going: Promise<void> | null = null;
/** Opens the sheet and waits for it. It fails, with nothing said, when they'd rather not: say what went wrong before it was asked.
 *  Two things asking at once wait for the same one. */
export function askOlder(why: 'address' | 'none' = 'address'): Promise<void> {
  return going ??= new Promise<void>((ok, no) => {
    const end = (then: () => void) => () => { if (older.peek() !== ask) return; older.value = going = null; then(); }, ask: OlderAsk = { why, done: end(ok), no: end(() => no(new Error('Not now'))) }; older.value = ask;
  });
}
