// What Astra has on this device that InFlite hasn't: a paused ride, and a career or garage that hasn't been sent. It's in a
// database of its own, inflite2-astra, by account. Only opened where there is one (../../session.ts).
import { forgetMine, openAstraDb } from './db.ts';
import { lost, onlyHere } from './here.ts';

/** How many things signing out would lose, once what can be sent has been. A finished ride isn't one of them: parts/rides.ts has it by then. */
export const left = (account: string): Promise<number> => onlyHere(account);
/** Takes everything of that account's off this device. Nobody else's is touched, nor the engine's own files, which are nobody's. A ride that's open closes, and can't be written down again. */
export const forget = async (account: string): Promise<void> => { await forgetMine(await openAstraDb(), account); lost(account); };
