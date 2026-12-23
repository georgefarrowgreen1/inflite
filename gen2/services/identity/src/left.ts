// What the first generation left on someone's devices is kept there under its own id for them. This says which that was.
import type { Handlers } from '@inflite/server';
import type { Env } from './env.ts';
import { connected } from './gen1.ts';
import { accountOf } from './store.ts';

export const left: Pick<Handlers<'identity', Env>, 'left.look'> = {
  async 'left.look'(c) {
    // (told whether or not its way in is shut, and after it's gone there: the id opens nothing, it only names a store on the device. One that was never made there names none)
    const a = await accountOf(c.env.DB, c.mine), account = a.gen1_wanted ? null : a.gen1;
    return { account, on: !!account && !a.gen1_gone && connected(c.env) };
  },
};
