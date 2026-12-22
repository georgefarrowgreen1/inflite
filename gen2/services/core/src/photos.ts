// People's photos: one each, seen by whoever is in a space with them.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from './env.ts';

export const photoViews: Pick<Handlers<'core', Env>, 'photo.list' | 'photo.put' | 'photo.remove' | 'photo.get'> = { 'photo.list': notYet, 'photo.put': notYet, 'photo.remove': notYet, 'photo.get': notYet };
