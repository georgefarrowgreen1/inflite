// The words inside a text file, so that search finds them. They're kept beside the item's own, which are written again
// whenever it's renamed.
import type { Env } from './env.ts';
import type { Row } from './store.ts';

/** What's inside this item, to go after its own words. `item` is SQL for its id. */
export const wordsInside = (item: string) => `coalesce((SELECT char(10) || x.words FROM inside x WHERE x.item = ${item}), '')`;
/** Reads a file that has just come and keeps its words, if it's a kind that has any. */
export async function readInside(_env: Env, _row: Row): Promise<void> { /* 2.1's files */ }
