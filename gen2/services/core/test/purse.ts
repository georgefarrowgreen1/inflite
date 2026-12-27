// The forecast as these tests ask for it: out of the allowance of someone signed in, and as it is now unless they say when.
import type { Env } from '../src/env.ts';
import { forecast as asked } from '../src/views/weather.ts';

export const forecast = (env: Env, spot: { lat: number; lon: number }, now = Date.now()) => asked(env, spot, now, 'in');
