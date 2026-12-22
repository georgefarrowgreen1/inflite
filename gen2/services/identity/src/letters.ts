// What people write on the contact page. It goes to whoever runs InFlite and nowhere else, and only so much of it is taken in a day.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from './env.ts';

export const letters: Pick<Handlers<'identity', Env>, 'letter.take' | 'letter.list' | 'letter.read' | 'letter.remove'> = { 'letter.take': notYet, 'letter.list': notYet, 'letter.read': notYet, 'letter.remove': notYet };
