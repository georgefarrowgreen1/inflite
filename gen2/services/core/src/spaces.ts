// Who may see and edit what. Every query goes through here: a space is named by its stored id, an account's own for its
// private one, and a person reads only the spaces this gives back.
import { Refused, may, type Actor, type ItemType, type Scope } from '@inflite/contract';
import { spaceOf } from '@inflite/server';

export type SpaceRole = 'owner' | 'edit' | 'view';

/* An app or a key may have been given only some of the spaces someone shares (`actor.spaces`): for it there are no others. Their own is always one of its. */
const SHARED = /^spc_[\w-]+$/;
/** Those it was given, as SQL. These go into a query as they are, so if there's anything among them that isn't the id of a shared space, it was given none. */
const given = ({ spaces }: Actor) => { const all = Array.isArray(spaces) && spaces.every((s) => typeof s === 'string' && SHARED.test(s)) ? spaces : []; return `(${all.map((s) => `'${s}'`).join(', ') || "''"})`; };
/** The end of a WHERE that joins or picks from `members`, where every space is a shared one. Nothing, for whoever was given them all. */
export const within = (a: Actor, column: string) => a.spaces === undefined ? '' : ` AND ${column} IN ${given(a)}`;
/** The same, for a space that may be somebody's own: an item's, say. */
export const inReach = (a: Actor, column: string) => a.spaces === undefined ? '' : ` AND (substr(${column}, 1, 4) <> 'spc_' OR ${column} IN ${given(a)})`;
/** Whether a space, by its stored id, is one it may know of. */
export const reaches = (a: Actor, space: string) => a.spaces === undefined || space === a.account || given(a).includes(`'${space}'`);
/** The same person, with every space of theirs: for what InFlite works out for them by itself, as their plan is, which mustn't come out different for who asked. What it says is never handed to whoever that was. */
export const anywhere = <T extends { actor: Actor }>(c: T): T => c.actor.spaces === undefined ? c : { ...c, actor: { ...c.actor, spaces: undefined } };
/** The stored ids of the spaces this person may read. Asking for one that isn't theirs is refused, as if it weren't there. */
export async function visible(db: D1Database, actor: Actor, space?: string): Promise<string[]> {
  if (space !== undefined) { const id = spaceOf(actor, space); if (!await roleIn(db, actor, id)) throw new Refused('not_found', 'That space isn’t here any more.'); return [id]; }
  const { results } = await db.prepare(`SELECT space FROM members WHERE account = ?1${within(actor, 'space')} ORDER BY joined`).bind(actor.account).all<{ space: string }>();
  return [actor.account, ...results.map((r) => r.space)];
}
export async function roleIn(db: D1Database, actor: Actor, space: string): Promise<SpaceRole | null> {
  const id = spaceOf(actor, space); if (id === actor.account) return 'owner'; if (!id.startsWith('spc_') || !reaches(actor, id)) return null;
  return await db.prepare('SELECT role FROM members WHERE space = ?1 AND account = ?2').bind(id, actor.account).first<SpaceRole>('role');
}
export async function canEdit(db: D1Database, actor: Actor, space: string): Promise<boolean> { const r = await roleIn(db, actor, space); return r === 'owner' || r === 'edit'; }

/* A key or an outside app sees only the kinds of thing it was allowed. */
const READ: Record<ItemType, Scope> = { person: 'people:read', event: 'items:read', task: 'items:read', place: 'items:read', document: 'notes:read', trip: 'items:read', message: 'mail:read', activity: 'rides:read', money: 'money:read' };
export const mayRead = (a: Actor, t: ItemType) => may(a, READ[t]);
export const mayWrite = (a: Actor, t: ItemType) => may(a, 'items:write') && (READ[t] === 'items:read' || READ[t] === 'notes:read' || mayRead(a, t));
/** The types this caller may read, for a query's `type IN (…)`. */
export const typesFor = (a: Actor) => (Object.keys(READ) as ItemType[]).filter((t) => mayRead(a, t));
/* Files and photos are no part of what an outside app gets: of someone's documents it has their notes and lists, and any other (a file, a folder, a route) is as if it weren't there. A person's own keys, and their screens, have them all. */
const WRITTEN = ['note', 'list'];
/** Whether they may have this one, by what it is. */
export const mayHave = (a: Actor, r: { type: ItemType; data: string }) => mayRead(a, r.type) && (a.via !== 'app' || r.type !== 'document' || WRITTEN.includes((JSON.parse(r.data) as { kind?: string }).kind ?? ''));
/** The same, as the end of a WHERE. `item`: how the query names its id. */
export const written = (a: Actor, item: string) => a.via === 'app' ? ` AND NOT EXISTS (SELECT 1 FROM items z WHERE z.id = ${item} AND z.type = 'document' AND coalesce(json_extract(z.data, '$.kind'), '') NOT IN (${WRITTEN.map((k) => `'${k}'`).join(', ')}))` : '';
