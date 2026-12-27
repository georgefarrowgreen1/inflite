// Handing core what was read. One record it can't take mustn't hold up the rest: each is checked here first, and a
// batch core refuses is halved until the bad one is alone, which is then left out.
import { Day, Instant, Night, Refused, TryLater, data, type Actor, type Found, type ItemType, type Touched } from '@inflite/contract';
import { chunks } from '@inflite/server';
import { asking, type Env } from './types.ts';

const MOST = 100, HEAVY = 1_000_000, optional = (v: unknown, s: { safeParse(x: unknown): { success: boolean } }) => v === undefined || v === null || s.safeParse(v).success;
/** Whether core could take it. (`data` goes on as it came: what's missing from it means "not held here", so nothing may fill it in.) */
export function sound(f: unknown, reads?: readonly ItemType[]): f is Found {
  if (!f || typeof f !== 'object') return false; const x = f as Record<string, unknown>, shape = Object.hasOwn(data, String(x.type)) ? data[x.type as ItemType] : null;
  return !!shape && (!reads || reads.includes(x.type as ItemType)) && typeof x.ref === 'string' && x.ref.length > 0 && x.ref.length <= 400 && typeof x.title === 'string'
    && optional(x.starts, Instant) && optional(x.ends, Instant) && optional(x.allDay, Day) && optional(x.allDayUntil, Day) && shape.safeParse(x.data).success;
}
export interface Applied { added: number; changed: number; removed: number; /** left out */ hurt: number; touched: Touched[];
  /** kept back, though it's said to have gone: by any one of these calls, or altogether by now for a part that lives here. Null if core wasn't asked. And for a part that lives here, each record that came late, with its item */ held: number | null; late: [ref: string, item: string][] }
interface Give { connector: string; actor: Actor; items: unknown[]; gone?: string[]; reads?: readonly ItemType[]; /** add links that can be named now to what's as it was; keep back what's too much to believe has gone */ links?: boolean; careful?: boolean; /** it's a part that lives here */ here?: boolean; /** one reading of a file: everything with this name is one line of history */ batch?: string; /** asked before each call; throws to stop */ alive?(): void;
  /** part of everything this connector has: core removes what isn't here when it's told the last has come */
  whole?: { batch: string; last: boolean; /** something in an earlier part was left out, so nothing may be removed */ hurt: boolean } }
const theirs = (e: unknown) => e instanceof Refused && ['bad_request', 'cannot', 'broken', 'too_big', 'changed_elsewhere', 'not_found', 'not_allowed'].includes(e.code);

export async function apply(env: Env, g: Give): Promise<Applied> {
  const sum: Applied = { added: 0, changed: 0, removed: 0, hurt: 0, touched: [], held: null, late: [] };
  const call = async (items: Found[], gone: string[], last: boolean) => {
    g.alive?.(); const r = await asking(env.CORE, g.actor, 'item.apply', { body: { connector: g.connector, items: items as unknown as Record<string, unknown>[], gone, whole: !!g.whole, batch: g.whole?.batch ?? g.batch, last: g.whole ? last : true, links: !!g.links, careful: !!g.careful } });
    sum.added += r.body.added; sum.changed += r.body.changed; sum.removed += r.body.removed; sum.touched.push(...r.touched); sum.late.push(...r.body.late ?? []); sum.held = g.here ? r.body.held ?? 0 : Math.max(sum.held ?? 0, r.body.held ?? 0);
  };
  let taken = 0, core = false;
  const give = async (items: Found[], gone: string[]): Promise<void> => {
    if (!items.length && !gone.length) return;
    try { await call(items, gone, false); taken += items.length + gone.length; return; } catch (e) {
      if (!theirs(e)) throw e;
      // (is it these, or is it core? Something it can't get wrong tells)
      if (!core) { try { await call([], [], false); core = true; } catch { throw new TryLater(120, 'core isn’t answering'); } }
      if (items.length + gone.length === 1) { sum.hurt++; return; }
    }
    const i = items.length >> 1, j = gone.length >> 1;
    if (items.length && gone.length) { await give(items, []); await give([], gone); } else { await give(items.slice(0, i), gone.slice(0, j)); await give(items.slice(i), gone.slice(j)); }
  };
  const good = g.items.filter((f): f is Found => sound(f, g.reads)).map((f) => ({ ...f, title: f.title.trim().slice(0, 500) || 'Untitled' })), gone = (g.gone ?? []).filter((r) => typeof r === 'string' && r.length <= 400);
  sum.hurt = g.items.length - good.length;
  for (let i = 0; i < gone.length; i += 400) await give([], gone.slice(i, i + 400));
  let part: Found[] = [], heavy = 0;
  for (const f of good) { const n = JSON.stringify(f).length; if (part.length && (part.length >= MOST || heavy + n > HEAVY)) { await give(part, []); part = []; heavy = 0; } part.push(f); heavy += n; }
  await give(part, []);
  // (nothing at all got through, and there was plenty: that's core, not the records)
  if (!taken && sum.hurt >= 20) throw new TryLater(600, 'none of it could be kept');
  // (something left out would look as though it had gone, so then nothing is removed until a reading that's whole)
  if (g.whole?.last && !g.whole.hurt && !sum.hurt) await call([], [], true);
  return sum;
}
/** Whether their Fitness is here: while it isn't core takes no nights, whatever they are. */
export async function fitnessHere(env: Env, actor: Actor, connector: string): Promise<boolean> { return !!await applyNights(env, { connector, actor, nights: [] }); }
/** Nights a connector read, for Fitness: what changed. Null when theirs isn't here and core won't take them, and then they're still whoever's asking to keep: nothing has. */
export async function applyNights(env: Env, g: { connector: string; actor: Actor; nights: unknown[]; alive?(): void }): Promise<Touched[] | null> {
  const good = g.nights.flatMap((n) => { const r = Night.safeParse(n); return r.success ? [r.data] : []; }), out: Touched[] = [];
  for (const nights of good.length ? chunks(good, 400) : [[]]) { g.alive?.(); try { out.push(...(await asking(env.CORE, g.actor, 'fitness.nights.apply', { body: { connector: g.connector, nights } })).touched); } catch (e) { if (e instanceof Refused && ['cannot', 'not_found'].includes(e.code)) return null; throw e; } }
  return out;
}
