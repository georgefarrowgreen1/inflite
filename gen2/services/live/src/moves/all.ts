// Everything somebody has there, brought by one press (`moves.begin`, in ../moving.ts). It's the same machine: this only says
// what one press would bring and whether it's put in front of them, keeps their "Not now", and has files wait for training.
import { MoveId, type Actor } from '@inflite/contract';
import { rowsIn, wasOf, type Hands, type Move, type MoveRow, type Offer, type Went } from '../moving.ts';

/** Their "Not now", as a row of `moves` that no list shows and nothing takes a step for: it's `back`, which is as good as none to anything that counts them, a version from before this too. */
const AREA = 'offer', PART = 'all';
const saidNot = (all: readonly MoveRow[]): ReadonlySet<string> => { const r = all.find((x) => x.area === AREA && x.part === PART); return new Set(r ? wasOf<{ areas?: string[] }>(r).areas : []); };
/** Adds these to what they've said "Not now" to. (All in one go, as two devices may say it of different ones at once) */
export async function later(h: Hands, areas: readonly MoveId[]): Promise<void> {
  await h.env.DB.prepare(`INSERT INTO moves (account, area, part, state, step, was, started) VALUES (?1, '${AREA}', '${PART}', 'back', 'done', json_object('areas', json(?2)), ?3)
    ON CONFLICT (account, area, part) DO UPDATE SET was = json_set(was, '$.areas', json((SELECT json_group_array(value) FROM (SELECT value FROM json_each(moves.was, '$.areas') UNION SELECT value FROM json_each(?2)))))`).bind(h.account, JSON.stringify([...new Set(areas)]), h.d.now()).run();
}

/** `stopped`: areas nothing would come of until something else is put right first. `may`: this version knows how, and it's allowed for them. None at all for somebody with nothing that may move. */
export function offerOf(actor: Pick<Actor, 'gen1' | 'role'>, rows: readonly MoveRow[], moves: readonly Move[], stopped: ReadonlySet<MoveId>, may: (area: MoveId) => boolean): Offer | undefined {
  if (!actor.gen1 || !MoveId.options.some(may)) return undefined; const not = saidNot(rows), fresh = (a: MoveId) => rows.every((r) => r.area !== a || r.state === 'back');
  const areas = MoveId.options.filter((a) => may(a) && !stopped.has(a) && moves.find((m) => m.id === a)?.state === 'offered');
  return {
    // (one they sent back themselves isn't put in front of them again. One that only stopped because it might no longer move is)
    areas, show: areas.some((a) => !not.has(a) && rows.every((r) => r.area !== a || r.state !== 'back' || !!wasOf(r).off)),
    // (a guest has only chats, and nobody but the owner has mail there)
    notYet: MoveId.options.filter((a) => !may(a) && fresh(a) && (a === 'chat' || actor.role !== 'guest') && (a !== 'mail' || actor.role === 'owner')),
  };
}

const HELD = 'This starts once your training has come.';
/** Files and training both read a great deal through the older one, so begun together, files wait. Only while training's really going: whatever it stopped for, or if it has gone back, they don't wait on it. Null: there's nothing to wait for. */
export async function held(h: Hands, actor: Pick<Actor, 'gen1'>, r: MoveRow): Promise<Went | null> {
  if (r.area !== 'files' || r.step !== 'send' || r.state !== 'moving' && r.state !== 'waiting' || !actor.gen1 || !wasOf(r).asked?.all) return null;
  if ((await rowsIn(h.env, h.account, 'fitness')).some((x) => x.state === 'moving')) return { state: 'waiting', note: HELD, needs: null, again: 60 };
  return r.note === HELD ? { state: 'moving', note: null, again: 0 } : null;
}
