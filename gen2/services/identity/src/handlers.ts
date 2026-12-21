import type { Handlers } from '@inflite/server';
import { access } from './access.ts';
import type { Env } from './env.ts';
import { keys, passkeys } from './keys.ts';
import { actors, me } from './me.ts';
import { recover } from './recover.ts';
import { invites, join, phone, signin } from './signin.ts';
export const handlers: Handlers<'identity', Env> = {
  ...invites, ...join, ...signin, ...phone, ...passkeys, ...keys, ...recover, ...access, ...me, ...actors,
};
