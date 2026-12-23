// What still lives only in the first generation, asked of every service at once: for the owner's page, and every ten minutes
// for the tools, which can't ask as the owner but can read a database. A service that doesn't answer counts as everything left.
import { notYet } from '@inflite/server';
import type { stillThere } from '@inflite/contract';
import { itself, send } from './calls.ts';
import type { World } from './env.ts';

export type Older = ReturnType<typeof stillThere>;
/** Asks identity for the accounts, then each service about them. Afresh every time: nothing here is remembered. */
export async function stillOlder(_w: World): Promise<Older> { return notYet(); }
/** What it said is kept by live, where the tools can read it. Nothing's kept when it couldn't be asked, so the last answer grows old, and they stop at an old one. */
export async function keepOlder(w: World, ask = stillOlder): Promise<void> { await send(w, 'older.keep', itself('acc_inflite'), { body: { parts: await ask(w) } }); }
