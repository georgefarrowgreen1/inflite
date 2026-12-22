import type { Handlers } from '@inflite/server';
import { access } from './access.ts';
import { email } from './email.ts';
import type { Env } from './env.ts';
import { health } from './health.ts';
import { keys, passkeys } from './keys.ts';
import { left } from './left.ts';
import { actors, me } from './me.ts';
import { recover } from './recover.ts';
import { reports } from './reports.ts';
import { invites, join, phone, signin } from './signin.ts';
export const handlers: Handlers<'identity', Env> = {
  ...invites, ...join, ...signin, ...phone, ...passkeys, ...keys, ...recover, ...access, ...me, ...actors, ...email, ...reports, ...health, ...left,
};
