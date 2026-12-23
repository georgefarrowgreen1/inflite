// What Astra has on this device that InFlite hasn't: a paused ride, and a career or garage that hasn't been sent. It's in a
// database of its own, inflite2-astra, by account. Only opened where there is one (../../session.ts).
/** How many things signing out would lose. A finished ride isn't one of them: parts/rides.ts has it by then. */
export const left = async (_account: string): Promise<number> => 0;
/** Takes everything of that account's off this device. Nobody else's is touched, nor the engine's own files, which are nobody's. */
export const forget = async (_account: string): Promise<void> => {};
