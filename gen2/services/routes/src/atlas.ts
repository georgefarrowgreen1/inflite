// Where the map is: files sent with the Worker (../map makes them, roads.json says which), read by it and by nobody else.
import { Refused } from '@inflite/contract';
import { Atlas, WrongMap } from './engine/cells.ts';
import type { Env } from './env.ts';

export const NOWHERE = 'Routes can’t be planned here yet.', GONE = 'The route planner isn’t answering. Try again in a minute.';
let mine: { from: unknown; atlas: Atlas } | undefined;
/** One for as long as the Worker lives, so that squares of the map stay to hand. */
export function atlasOf({ ROADS }: Env): Atlas {
  if (!ROADS) throw new Refused('source_down', NOWHERE); if (mine?.from === ROADS) return mine.atlas;
  const atlas = new Atlas(async (name) => { const r = await ROADS.fetch(new Request(`https://roads.internal/${name}`)); if (r.status === 404) { r.body?.cancel().catch(() => {}); return null; } if (!r.ok) throw new WrongMap(`the map said ${r.status}`); return r.arrayBuffer(); }); mine = { from: ROADS, atlas }; return atlas;
}
let before: Promise<unknown> = Promise.resolve();
/** One search at a time: two would each want the memory that one can have. */
export function inTurn<T>(task: () => Promise<T>): Promise<T> { const next = before.then(task, task); before = next.catch(() => {}); return next; }
