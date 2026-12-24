// What's been looked for in Search, on this device.
import { effect, signal } from '@preact/signals';
import { kept, me, state } from '../../data.ts';

/** What was last looked for, so that coming back to it from what was found finds it again. It's never in the address. */
export const last = signal('');
/** What's been looked for lately, as every search here has it: null until it's been read. */
export const lately = signal<string[] | null>(null);
const NAME = 'searches', who = () => me.peek()?.account;
// (nor is it for whoever signs in here next)
effect(() => { if (state.value === 'out') { last.value = ''; lately.value = null; } });
export async function latelyKept(): Promise<string[]> { if (!lately.peek()) { const mine = who(), x = await kept.get<string[]>(NAME).catch(() => undefined); if (mine !== who()) return []; lately.value ??= x ?? []; } return lately.peek()!; }
export const putLately = (to: string[]) => { lately.value = to; void kept.set(NAME, to.length ? to : undefined); };
