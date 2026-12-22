// What live still needs the first generation for, that isn't a part of anyone's: things on their way, connections to it, devices
// with something still to send. And what the front door last found of everyone's parts, kept where the tools can read it.
import { notYet, type Handlers } from '@inflite/server';
import type { Deps, Env } from './types.ts';

export const olderViews = (_d: Deps): Pick<Handlers<'live', Env>, 'live.older' | 'older.keep'> => ({ 'live.older': notYet, 'older.keep': notYet });
