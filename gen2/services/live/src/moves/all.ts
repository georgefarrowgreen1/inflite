// Everything somebody has there, brought by one press (`moves.begin`, in ../moving.ts). It's the same machine: this only says
// what one press would bring and whether it's put in front of them, keeps their "Not now", and has files wait for training.
import { MoveId, type Actor } from '@inflite/contract';
import { rowsIn, wasOf, type Hands, type Move, type MoveRow, type Offer, type Went } from '../moving.ts';

/** Their "Not now", as a row of `moves` that no list shows and nothing takes a step for: it's `back`, which is as good as none to anything that counts them, a version from before this too. (What's known of the older one is kept there too: ./nothing.ts) */
export const AREA = 'offer', PART = 'all';
export const saidNot = (all: readonly MoveRow[]): ReadonlySet<string> => { const r = all.find((x) => x.area === AREA && x.part === PART); return new Set(r ? wasOf<{ areas?: string[] }>(r).areas : []); };
/** Adds these to what they've said "Not now" to. (All in one go, as two devices may say it of different ones at once) */
export async function later(h: Hands, areas: readonly MoveId[]): Promise<void> {
  await h.env.DB.prepare(`INSERT INTO moves (account, area, part, state, step, was, started) VALUES (?1, '${AREA}', '${PART}', 'back', 'done', json_object('areas', json(?2)), ?3)
    ON CONFLICT (account, area, part) DO UPDATE SET was = json_set(was, '$.areas', json((SELECT json_group_array(value) FROM (SELECT value FROM json_each(moves.was, '$.areas') UNION SELECT value FROM json_each(?2)))))`).bind(h.account, JSON.stringify([...new Set(areas)]), h.d.now()).run();
}

/** `stopped`: areas nothing would come of until something else is put right first. `may`: this version knows how, and it's allowed for them. None at all for somebody with nothing that may move and nothing they've ever begun: anybody else is told what isn't here, whether or not it may come. */
export function offerOf(actor: Pick<Actor, 'gen1' | 'role'>, rows: readonly MoveRow[], moves: readonly Move[], stopped: ReadonlySet<MoveId>, may: (area: MoveId) => boolean, /** it comes by itself, and isn't theirs to begin */ must: (area: MoveId) => boolean = () => false): Offer | undefined {
  if (!actor.gen1 || !MoveId.options.some((a) => may(a) || rows.some((r) => r.area === a))) return undefined; const not = saidNot(rows);
  // (some of it's still there: all of it, or a part that went back by itself when it might no longer move. Not while any of it is on its way back)
  const there = (a: MoveId) => { const m = moves.find((x) => x.id === a); return m ? m.parts.some((p) => p.state === 'offered') && m.parts.every((p) => p.state !== 'returning') : rows.every((r) => r.area !== a || r.state === 'back'); };
  const areas = MoveId.options.filter((a) => may(a) && !must(a) && !stopped.has(a) && there(a));
  return {
    // (one they sent back themselves isn't put in front of them again. One that only stopped because it might no longer move is)
    areas, show: areas.some((a) => !not.has(a) && rows.every((r) => r.area !== a || r.state !== 'back' || !!wasOf(r).off)),
    // (a guest has only chats, and nobody but the owner has mail there)
    notYet: MoveId.options.filter((a) => !may(a) && there(a) && (a === 'chat' || actor.role !== 'guest') && (a !== 'mail' || actor.role === 'owner')),
  };
}

export const HELD = 'This starts once your training has come.'; const LONG = 3 * 3600e3;
/** Files and training both read a great deal through the older one, so begun together, files wait. Only while training's really going, and never for long: whatever it stopped for or is trying again, or if it has gone back, they don't wait on it. Null: there's nothing to wait for. */
export async function held(h: Hands, actor: Pick<Actor, 'gen1'>, r: MoveRow): Promise<Went | null> {
  if (r.area !== 'files' || r.step !== 'send' || r.state !== 'moving' && r.state !== 'waiting' || !actor.gen1 || !wasOf(r).asked?.all) return null;
  const on = (await rowsIn(h.env, h.account, 'fitness')).filter((x) => x.state === 'moving'); if (on.length && !on.some((x) => x.note) && h.d.now() - r.started < LONG) return { state: 'waiting', note: HELD, needs: null, again: 60 };
  return r.note === HELD ? { state: 'moving', note: null, again: 0 } : null;
}
