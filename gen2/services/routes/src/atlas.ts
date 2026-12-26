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
/** A search that hasn't said it's ended after so long isn't going to. (one request can't wake another here, so each looks for itself) */
const ENDED = 25e3, LONGEST = 50e3, LOOK = 25; let turn: { since: number } | null = null;
/** One search at a time: two would each want the memory that one can have. `later` keeps it going when whoever asked has gone, so that it says it's ended. */
export async function inTurn<T>(task: () => Promise<T>, later: (p: Promise<unknown>) => void): Promise<T> {
  const from = Date.now(); while (turn && Date.now() - turn.since < ENDED) { if (Date.now() - from > LONGEST) throw new Refused('slow_down', 'A lot of people are planning routes just now. Try again in a minute.', { retry: 60 }); await new Promise((ok) => setTimeout(ok, LOOK)); }
  const mine = turn = { since: Date.now() }, run = (async () => { try { return await task(); } finally { if (turn === mine) turn = null; } })(); later(run.catch(() => {})); return run;
}
