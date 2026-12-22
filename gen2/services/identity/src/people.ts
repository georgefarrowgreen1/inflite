// Everyone here, for whoever runs InFlite: who they are, how they'd get back in, and nothing of what they have.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from './env.ts';

export const people: Pick<Handlers<'identity', Env>, 'people.all' | 'people.role' | 'people.end' | 'people.remove' | 'people.keep' | 'people.uninvite'> = { 'people.all': notYet, 'people.role': notYet, 'people.end': notYet, 'people.remove': notYet, 'people.keep': notYet, 'people.uninvite': notYet };
