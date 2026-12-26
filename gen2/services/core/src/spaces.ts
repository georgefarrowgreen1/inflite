// Who may see and edit what. Every query goes through here: a space is named by its stored id, an account's own for its
// private one, and a person reads only the spaces this gives back.
import { Refused, may, type Actor, type ItemType, type Scope } from '@inflite/contract';
import { spaceOf } from '@inflite/server';

export type SpaceRole = 'owner' | 'edit' | 'view';
/** The stored ids of the spaces this person may read. Asking for one that isn't theirs is refused, as if it weren't there. */
export async function visible(db: D1Database, actor: Actor, space?: string): Promise<string[]> {
  if (space !== undefined) { const id = spaceOf(actor, space); if (!await roleIn(db, actor, id)) throw new Refused('not_found', 'That space isn’t here any more.'); return [id]; }
  const { results } = await db.prepare('SELECT space FROM members WHERE account = ?1 ORDER BY joined').bind(actor.account).all<{ space: string }>();
  return [actor.account, ...results.map((r) => r.space)];
}
export async function roleIn(db: D1Database, actor: Actor, space: string): Promise<SpaceRole | null> {
  const id = spaceOf(actor, space); if (id === actor.account) return 'owner'; if (!id.startsWith('spc_')) return null;
  return await db.prepare('SELECT role FROM members WHERE space = ?1 AND account = ?2').bind(id, actor.account).first<SpaceRole>('role');
}
export async function canEdit(db: D1Database, actor: Actor, space: string): Promise<boolean> { const r = await roleIn(db, actor, space); return r === 'owner' || r === 'edit'; }

/* A key or an outside app sees only the kinds of thing it was allowed. */
const READ: Record<ItemType, Scope> = { person: 'people:read', event: 'items:read', task: 'items:read', place: 'items:read', document: 'notes:read', trip: 'items:read', message: 'mail:read', activity: 'rides:read', money: 'money:read' };
export const mayRead = (a: Actor, t: ItemType) => may(a, READ[t]);
export const mayWrite = (a: Actor, t: ItemType) => may(a, 'items:write') && (READ[t] === 'items:read' || READ[t] === 'notes:read' || mayRead(a, t));
/** The types this caller may read, for a query's `type IN (…)`. */
export const typesFor = (a: Actor) => (Object.keys(READ) as ItemType[]).filter((t) => mayRead(a, t));
