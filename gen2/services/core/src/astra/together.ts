// Who may see whom, in one place: a road, a race, a board or a time to ride against all ask this and nothing else.
import { notYet } from '@inflite/server';
import type { Env } from '../env.ts';

/** Everyone who shares a space with them or is their friend in Chat, and has Astra here, less anyone either of the two has blocked. */
export async function together(_env: Env, _account: string): Promise<Set<string>> { return notYet(); }
