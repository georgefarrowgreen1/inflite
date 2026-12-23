// Every minute: what was to be said later is said, held notices are told, and what's had its time goes. Each part by itself, so
// that one failing leaves the rest.
import type { Env } from './env.ts';

export async function tick(_env: Env, _now: number): Promise<void> { /* nothing's kept to go by a clock yet */ }
