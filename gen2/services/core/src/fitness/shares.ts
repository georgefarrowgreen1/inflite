// An activity shown to a space, on purpose and one at a time: never when it began, where, a heart rate, power or a file.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const shareViews: Pick<Handlers<'core', Env>, 'share.set' | 'share.remove' | 'share.list' | 'share.kudos' | 'share.words' | 'share.say' | 'share.unsay' | 'share.board' | 'share.board.set'> = { 'share.set': notYet, 'share.remove': notYet, 'share.list': notYet, 'share.kudos': notYet, 'share.words': notYet, 'share.say': notYet, 'share.unsay': notYet, 'share.board': notYet, 'share.board.set': notYet };
