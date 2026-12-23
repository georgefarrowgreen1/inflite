// The ride someone usually does that day, put in when it's dry and nothing's planned: the rule "Add a usual ride" (rules.ts).
import type { Ctx } from '../env.ts';

/** After the plan has been made, never before it, and only for the next three days. */
export async function usualRide(_c: Ctx, _mode: 'do' | 'suggest'): Promise<{ did: number; suggested: number }> { return { did: 0, suggested: 0 }; }
