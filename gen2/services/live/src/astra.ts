// The ways in to riding together: the road, the phone beside it, who's out now, and the route waiting for the next ride.
// The riding itself is in world.ts and pair.ts, each an object of its own, which aren't there yet.
import { notYet, type Handlers } from '@inflite/server';
import type { Deps, Env } from './types.ts';

type Mine = 'astra.riding' | 'astra.world' | 'astra.pair' | 'astra.next' | 'astra.next.send' | 'astra.next.take';
export const astraHandlers = (_d: Deps): Pick<Handlers<'live', Env>, Mine> => ({ 'astra.riding': notYet, 'astra.world': notYet, 'astra.pair': notYet, 'astra.next': notYet, 'astra.next.send': notYet, 'astra.next.take': notYet });
/** Sign-ins have ended, so what they had open on the road and beside it closes too: these, or with no list all of them but `keep`. Nothing to do while there's no road. */
export async function endRiding(_env: Env, _account: string, _access?: string[], _keep?: string): Promise<void> { /* no road yet */ }
/** Something of Astra's changed for them: someone met or blocked, a ride arranged, a route sent. Where they're riding looks again at once who they may see. Nothing to do while there's no road. */
export async function heedRiding(_env: Env, _account: string): Promise<void> { /* no road yet */ }
