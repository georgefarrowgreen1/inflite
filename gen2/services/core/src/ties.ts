// Who's met and who's parted, as Chat has them: friends, and who has blocked whom. Core only keeps what it's told, the newest
// by `at`, so that late or twice does no harm. (`photo.some`, the list of friends' photos, is asked for with it.)
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from './env.ts';

export const tieViews: Pick<Handlers<'core', Env>, 'people.met' | 'people.parted' | 'photo.some'> = { 'people.met': notYet, 'people.parted': notYet, 'photo.some': notYet };
