// The weather along a way, for a day: every hour of it at up to six places, so that the device can try each start itself.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const alongViews: Pick<Handlers<'core', Env>, 'routes.along'> = { 'routes.along': notYet };
