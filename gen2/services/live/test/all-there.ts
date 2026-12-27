// Everything somebody has in the older InFlite, all at once: their diary as ./older.ts plays it, and core copying the rest a few at a time.
import { Refused, type Actor, type AnswerOf, type BodyOf, type MoveId } from '@inflite/contract';
import { movers, rowsIn } from '../src/moving.ts'; import { fitnessWith } from '../src/moves/fitness.ts';
import { moving } from './older.ts';

export type Told = AnswerOf<'carry.run'>; type Asked = BodyOf<'carry.run'>; type Area = Asked['area']; type Id = MoveId;
export const EVERY = ['diary', 'files', 'photo', 'weather', 'fitness'] as const, ASK = EVERY.map((a) => `${a}:ask`).join();
export const PARTS: Record<string, [string, number][]> = { files: [['files', 5], ['folders', 2], ['versions', 1]], photo: [['photo', 1]], weather: [['places', 3]], fitness: [['activities', 6], ['files', 6], ['plan', 4]], astra: [['garage', 1], ['road', 1], ['times', 4]] };

/** Everything somebody has there. Core copies a few at a time, uses an area here once it's asked to, and says how often it did. */
export async function stage(o: Parameters<typeof moving>[0] = {}) {
  movers.fitness = fitnessWith({ quiet: async () => true, wake: async () => true }); const x = await moving({ moves: ASK, ...o }), { w } = x, state = new Map<string, { copied: number; on: boolean; used: number; back: number; fails: number }>(), asks: Asked[] = [];
  const of = (a: string) => { let s = state.get(a); if (!s) state.set(a, s = { copied: 0, on: false, used: 0, back: 0, fails: 0 }); return s; }, all = (a: string) => PARTS[a]!.reduce((n, [, m]) => n + m, 0);
  /** `down`: the older one, for all of it or for some (it's left alone for longer each time, as core has it). `says`: what core answers instead, once an area's been copied */
  const core = { down: new Set<string>(), says: {} as Partial<Record<Area, (b: Asked) => Partial<Told> | undefined>>, slow: {} as Partial<Record<Area, boolean>> };
  const parts = (a: string, here: number): Told['parts'] => { let left = here; return PARTS[a]!.map(([id, there]) => { const n = Math.min(there, left); left -= n; return { id, name: id, there, here: n }; }); };
  Object.assign(w.core, { 'carry.run': (c: { body: unknown }) => x.tick(() => {
    const b = c.body as Asked, s = of(b.area); asks.push(b); const say = (st: Told['state'], more: Partial<Told> = {}): Told => ({ state: st, parts: parts(b.area, s.copied), stuck: 0, left: [], next: st === 'back' ? null : st === 'on' ? 3600 : 1, ...st === 'checked' ? { differs: [], next: 3600 } : {}, ...more });
    if (core.down.has(b.area) || core.down.has('all')) throw new Refused('source_down', undefined, { retry: Math.min(6 * 3600, 60 * 2 ** s.fails++) }); s.fails = 0; if (b.to === 'back') { Object.assign(s, { copied: 0, on: false }); s.back++; return say('back'); } if (s.on) return say('on');
    if (core.slow[b.area]) return say('copying', { next: 60 }); s.copied = Math.min(all(b.area), s.copied + 6); if (s.copied < all(b.area)) return say('copying');
    const own = core.says[b.area]?.(b); if (own) { const t = say('checked', own); if (b.to === 'copy' || b.area !== 'fitness' || t.stuck || b.agreed && (t.differs?.length || t.parts.some((p) => p.there !== p.here))) return t; }
    if (b.to === 'copy') return say('checked'); s.on = true; s.used++; return say('on');
  }) });
  const list = async (a: Actor = x.ada()) => w.t.ok(a, 'moves.list'), begin = async (areas: readonly Id[] = EVERY, a: Actor = x.ada()) => (await w.t.ok(a, 'moves.begin', { body: { areas: [...areas] } })).moves, rows = async (area?: string, account = 'acc_ada') => rowsIn(w.env, account, area);
  const states = async () => Object.fromEntries((await list()).moves.map((m) => [m.id, m.state])), one = async (id: Id) => (await list()).moves.find((m) => m.id === id)!;
  return { ...x, core, asks, of, all, list, begin, rows, states, one, later: (areas: Id[], a: Actor = x.ada()) => w.t.ok(a, 'moves.later', { body: { areas } }), press: (id: Id, body: object = {}) => w.t.ok(x.ada(), 'moves.start', { params: { id }, body }), goBack: (id: Id) => w.t.ok(x.ada(), 'moves.back', { params: { id } }) };
}
export type Stage = Awaited<ReturnType<typeof stage>>;
