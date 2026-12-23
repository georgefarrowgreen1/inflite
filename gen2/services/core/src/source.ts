// One source giving what another gave: the same things, by the same names, so what's there is handed over as it is, with
// its id, its words, its notes and its links. (homes.ts makes a source's things the person's own, which is something else.)
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from './env.ts';

export const sourceViews: Pick<Handlers<'core', Env>, 'source.hand'> = { 'source.hand': notYet };
