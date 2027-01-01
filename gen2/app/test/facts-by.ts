// What's only for Ask's model to do, held with a question about a day: what it's given, what it says that isn't so, how it goes on from what it's read. InFlite answers those by itself now (app/src/screens/ask/next/page.ts), and the model's never asked, so these are run with that off, and every other question still goes by what they hold.
// What's asked in them is asked again with it on, in facts-beside.test.ts.
import { FACTS } from '../src/screens/ask/next/facts-on.ts';
export const byModel = (go: () => unknown) => async (): Promise<void> => { const was = FACTS.on; FACTS.on = false; try { await go(); } finally { FACTS.on = was; } };
