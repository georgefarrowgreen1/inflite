// The one place that says who may see what only Strava knows of: nobody but whose it is, on their own screens. And of what someone has done, all
// that an app may see if it was given only some of their spaces, as an activity can be kept in one of the others. It imports nothing that imports it, so anything may ask it.
import type { Actor } from '@inflite/contract';
import { inReach, written } from '../spaces.ts';
import type { Src } from './work.ts';

/** The service whose agreement lets nobody but whoever did it see what only it knows of. If that changes, it changes here. */
const SECRET = 'strava';
export const STRAVA = 'Strava lets only you see this one. Add its file to share it.';
/** Asked by a key, an app or Ask, and not by the person at a screen. They get no line, and nothing that's only for whoever did it. */
export const outside = (a: Actor) => a.via === 'token' || a.via === 'app' || a.via === 'ask';
/** True of an item (`item`: how the query names its id) that may be seen by nobody but whose it is. */
export const alone = (item: string) => `(EXISTS (SELECT 1 FROM fit_sources f WHERE f.item = ${item} AND f.source = '${SECRET}') AND NOT EXISTS (SELECT 1 FROM fit_sources f WHERE f.item = ${item} AND f.source <> '${SECRET}'))`;
export const aloneOf = (sources: Pick<Src, 'source'>[]) => sources.length > 0 && sources.every((s) => s.source === SECRET);
/** The end of a WHERE that goes by whose something is and not by where it's kept: nothing that's in a space whoever's asking wasn't given. */
export const reached = (a: Actor, item: string) => a.spaces === undefined ? '' : ` AND EXISTS (SELECT 1 FROM items y WHERE y.id = ${item}${inReach(a, 'y.space')})`;
/** The end of a question's WHERE: whoever isn't the person themselves gets none of those, nor of what's out of their reach, and an app no file. */
export const unsaid = (a: Actor, item: string) => `${outside(a) ? ` AND NOT ${alone(item)}` : ''}${reached(a, item)}${written(a, item)}`;
/** The same, of the rides one's set beside to say it was their best, or their third. An app that was given everything has always had all of them counted, so for it there's no end. */
export const uncounted = (a: Actor, item: string) => a.spaces === undefined ? '' : unsaid(a, item);
/** The same end, for what isn't in the Bin. It's asked of the few that are, by an index with nothing else in it, and not of each one's own row. */
export const unbinned = (item: string) => `NOT EXISTS (SELECT 1 FROM items x INDEXED BY items_binned WHERE x.id = ${item} AND x.deleted IS NOT NULL)`;
/** Of these, those that may be told to whoever's asking. */
export async function said(db: D1Database, a: Actor, ids: string[]): Promise<string[]> { const but = unsaid(a, 'w.value'); if (!but || !ids.length) return ids; return (await db.prepare(`SELECT w.value AS id FROM json_each(?1) w WHERE true${but}`).bind(JSON.stringify([...new Set(ids)])).all<{ id: string }>()).results.map((r) => r.id); }
