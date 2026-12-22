// Rain on its way, and warnings. Core works out what's worth saying (services/core/src/weather/notices.ts); this asks it,
// and hands on what it answers.
import type { Deps, Env } from './types.ts';

/** The timer `weather`. Says when to ask next, or null when nobody would be told. */
export async function weatherTime(_env: Env, _d: Deps, _account: string): Promise<number | null> { return null; }
