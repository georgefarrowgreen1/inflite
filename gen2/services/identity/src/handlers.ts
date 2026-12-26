import type { Handlers } from '@inflite/server';
import { access } from './access.ts';
import { wants } from './wants.ts';
import { back } from './back.ts';
import { earlier } from './earlier.ts';
import { email } from './email.ts';
import type { Env } from './env.ts';
import { first } from './first.ts';
import { holds } from './holds.ts';
import { health } from './health.ts';
import { keys, passkeys } from './keys.ts';
import { left } from './left.ts';
import { letters } from './letters.ts';
import { actors, me } from './me.ts';
import { olderLeft } from './older-left.ts';
import { people } from './people.ts';
import { recover } from './recover.ts';
import { reports } from './reports.ts';
import { invites, join, phone, signin } from './signin.ts';
export const handlers: Handlers<'identity', Env> = {
  ...invites, ...join, ...signin, ...phone, ...passkeys, ...keys, ...recover, ...access, ...wants, ...me, ...actors, ...email, ...reports, ...health, ...left,
  ...holds, ...back, ...earlier, ...first, ...letters, ...olderLeft, ...people,
};
