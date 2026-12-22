// One session: what to do and why, what to do instead, and how it went.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const sessionViews: Pick<Handlers<'core', Env>, 'session.get' | 'session.add' | 'session.change' | 'session.went'> = { 'session.get': notYet, 'session.add': notYet, 'session.change': notYet, 'session.went': notYet };
