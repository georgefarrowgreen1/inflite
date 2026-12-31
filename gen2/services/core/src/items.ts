import { Refused, type Actor, type Item, type ItemData } from '@inflite/contract';
import { cursorOf, ms, readCursor, type Handlers } from '@inflite/server';
import type { Ctx, Env } from './env.ts';
import { said, unsaid } from './fitness/alone.ts';
import { history } from './journal.ts';
import { brief, canEdit, change, dataOf, find, findAll, linksOf, make, mayRead, namedIn, remove, toItem, typesFor, visible, whenOf, write, type Done, type Row, type Why } from './store.ts';
import { dayAt, zoneOr } from './views/when.ts';
import { weatherFor } from './views/weather.ts';
type Core = Handlers<'core', Env>;
type Poll = NonNullable<ItemData['event']['poll']>;
type Hour = NonNullable<Awaited<ReturnType<Core['items.get']>>['weather']>;

/** Where it happens, if that's known: the place it's linked to, or home for anything outdoors that starts there. */
export function whereOf(r: Row, linked: Iterable<Row>, actor: Actor): { lat: number; lon: number; label: string } | null {
  for (const l of linked) if (l.type === 'place' && l.deleted === null) { const p = dataOf<'place'>(l); return { lat: p.lat, lon: p.lon, label: l.title }; }
  return r.type === 'activity' && !dataOf<'activity'>(r).indoor && actor.home ? { ...actor.home } : null;
}
async function weatherAt(c: Ctx, r: Row, linked: Iterable<Row>): Promise<Hour | null> {
  if (r.starts === null || (r.type !== 'event' && r.type !== 'activity') || r.starts < +c.now - 36e5 || r.starts > +c.now + 14 * 864e5) return null;
  const at = whereOf(r, linked, c.actor); if (!at) return null;
  // (the item is what was asked for: a forecast that can't be had isn't worth failing or waiting long over)
  try { return await Promise.race([weatherFor(c.env, c.actor, r.starts, at), new Promise<null>((ok) => { setTimeout(ok, 2500, null); })]); } catch { return null; }
}
const eventOf = (r: Row) => { if (r.type !== 'event') throw new Refused('cannot', 'There’s no vote on this.'); const poll = dataOf<'event'>(r).poll; if (!poll) throw new Refused('cannot', 'There’s no vote on this.'); return poll; };
const picked = (p: Poll, id: string) => { const o = p.options.find((x) => x.id === id); if (!o) throw new Refused('not_found', 'That time isn’t one of the choices any more.'); return o; };
/** One person's answer. Two people answering at once both count. */
export async function vote(c: Ctx, id: string, option: string, yes: boolean, plan?: string, /** when that time was, when they were asked */ asked?: string): Promise<{ item: Item; row: Row; journal: string }> {
  for (let turn = 0; ; turn++) {
    const row = await find(c.env.DB, c.actor, id), poll = eventOf(row); if (poll.settled) throw new Refused('already_done', 'This has been settled already.');
    const o = picked(poll, option); if (asked && ms(asked) !== ms(o.starts)) throw new Refused('changed_elsewhere', undefined, { current: row.version }); const had = o.yes.includes(c.actor.account);
    if (had === yes) return { item: toItem(row, c.actor), row, journal: '' };
    const d = dataOf<'event'>(row), next = { ...d, poll: { ...poll, options: poll.options.map((x) => x.id !== option ? x : { ...x, yes: yes ? [...x.yes, c.actor.account] : x.yes.filter((a) => a !== c.actor.account) }) } };
    const say = `Said ${whenOf({ starts: o.starts }, c.actor.zone)} ${yes ? 'suits' : 'doesn’t suit'} for “${row.title}”`;
    try { return await write(c, row, { ...row, data: JSON.stringify(next) }, { say, plan }); }
    catch (e) { if (turn < 4 && e instanceof Refused && e.code === 'changed_elsewhere') continue; throw e; }
  }
}
/** Settles a vote on one of its times, which puts it in everyone's day, and tells the others. `version`: only as it was when they looked. `starts`: whatever
 *  has been answered since, and only if that time is still when it was, and it's `still` what they were shown. */
export async function settle(c: Ctx, id: string, option: string, o: { version?: number; starts?: string; still?: (r: Row) => boolean }, why: Why = {}): Promise<Done> {
  const db = c.env.DB;
  for (let turn = 0; ; turn++) {
    const row = await find(db, c.actor, id), poll = eventOf(row), at = o.starts === undefined ? picked(poll, option) : poll.options.find((x) => x.id === option);
    if (!await canEdit(db, c.actor, row.space)) throw new Refused('not_allowed', 'Someone who can change this space has to settle it.');
    if (o.version !== undefined && row.version !== o.version) throw new Refused('changed_elsewhere', undefined, { current: row.version });
    if (poll.settled) throw new Refused('already_done', 'This has been settled already.');
    if (!at || (o.starts !== undefined && ms(o.starts) !== ms(at.starts)) || (o.still && !o.still(row))) throw new Refused('changed_elsewhere', undefined, { current: row.version });
    const when = whenOf({ starts: at.starts }, c.actor.zone), d = dataOf<'event'>(row); let done: Done;
    try { done = await write(c, row, { ...row, starts: ms(at.starts), ends: at.ends ? ms(at.ends) : null, all_day: null, all_day_until: null, data: JSON.stringify({ ...d, poll: { ...poll, settled: at.id } }) }, { ...why, say: `Settled “${row.title}” for ${when}` }); }
    // (somebody may answer at the same moment, and that's no reason not to)
    catch (e) { if (o.version === undefined && turn < 12 && e instanceof Refused && e.code === 'changed_elsewhere') continue; throw e; }
    if (row.space !== c.actor.account) {
      const { results } = await db.prepare('SELECT account FROM members WHERE space = ?1 AND account <> ?2').bind(row.space, c.actor.account).all<{ account: string }>();
      for (const m of results) c.tell({ account: m.account, title: row.title, body: `${c.actor.name} settled it: ${when}`, url: `/item/${row.id}`, tag: `item-${row.id}`, kind: 'space' });
    }
    return done;
  }
}
const LIKE_OURS = /^(itm|per|plc)_[0-9a-hjkmnp-tv-z]{20}$/;
export const items: Pick<Core, 'items.list' | 'items.get' | 'items.make' | 'items.change' | 'items.remove' | 'items.vote' | 'items.settle'> = {
  async 'items.list'(c) {
    const { type, space, link, from, to, cursor, limit } = c.query, db = c.env.DB, at = readCursor(cursor), types = typesFor(c.actor).filter((t) => !type || t === type), zone = zoneOr(c.actor.zone);
    const { results } = await db.prepare(`SELECT * FROM items i WHERE deleted IS NULL AND space IN (SELECT value FROM json_each(?1)) AND type IN (SELECT value FROM json_each(?2))
      AND (?3 IS NULL OR id IN (SELECT item FROM links WHERE other = ?3 UNION SELECT other FROM links WHERE item = ?3))${unsaid(c.actor, 'i.id')}
      AND (?4 IS NULL OR (starts IS NOT NULL AND coalesce(ends, starts) >= ?4) OR (all_day IS NOT NULL AND coalesce(all_day_until, all_day) >= ?5))
      AND (?6 IS NULL OR (starts IS NOT NULL AND starts < ?6) OR (all_day IS NOT NULL AND all_day < ?7))
      AND (?8 IS NULL OR updated < ?8 OR (updated = ?8 AND n < ?9)) ORDER BY updated DESC, n DESC LIMIT ?10`)
      .bind(JSON.stringify(await visible(db, c.actor, space)), JSON.stringify(types), link ?? null, from ? ms(from) : null, from ? dayAt(zone, ms(from)) : null, to ? ms(to) : null, to ? dayAt(zone, ms(to)) : null, at?.[0] ?? null, at?.[1] ?? null, limit + 1).all<Row & { n: number }>();
    const page = results.slice(0, limit), last = page.at(-1);
    return { items: page.map((r) => toItem(r, c.actor)), next: results.length > limit && last ? cursorOf(last.updated, last.n) : null };
  },
  async 'items.get'(c) {
    const db = c.env.DB, row = await find(db, c.actor, c.params.id), spaces = await visible(db, c.actor), types = typesFor(c.actor);
    const { results } = await db.prepare('SELECT item AS id FROM links WHERE other = ?1 LIMIT 100').bind(row.id).all<{ id: string }>();
    const near = [...(await findAll(db, await said(db, c.actor, [...linksOf(row), ...namedIn(row.type, dataOf(row)), ...results.map((r) => r.id)]))).values()].filter((r) => r.deleted === null && r.id !== row.id && spaces.includes(r.space) && types.includes(r.type));
    const [weather, past] = await Promise.all([weatherAt(c, row, near), history(db, c.actor, row.id, c.now)]);
    return { item: toItem(row, c.actor), linked: near.map((r) => brief(toItem(r, c.actor), c.actor.zone, c.actor.units)), weather, history: past };
  },
  // (an app may make up an id, to ask twice and have one thing, but only one like InFlite's own: there's no room in that for a word)
  async 'items.make'(c) {
    // (nor does anyone take a name that what's brought from the older InFlite will have)
    if (/^[a-z]+_[0-9a-f]{32}$/.test(c.body.id ?? '')) throw new Refused('bad_request', 'That id is kept for something else.', { field: 'id' });
    if ((c.actor.via === 'app' || c.actor.via === 'token') && c.body.id && !LIKE_OURS.test(c.body.id)) throw new Refused('bad_request', 'An id is itm_, per_ or plc_ and then twenty random characters. Leave it out and InFlite gives it one.', { field: 'id' }); const { item, journal } = await make(c, c.body); c.status(201); return { item, journal }; },
  async 'items.change'(c) {
    // (a key that may only tick it is told only that much of it back)
    const { item, journal } = await change(c, c.params.id, c.body); if (item.type !== 'task' || mayRead(c.actor, item.type)) return { item, journal, version: item.version };
    const { done, due, alert, repeat } = item.data; return { item: { ...item, links: [], data: { ...done && { done }, ...due && { due }, ...alert && { alert }, ...repeat && { repeat } } }, journal, version: item.version };
  },
  async 'items.remove'(c) { const { journal, count } = await remove(c, c.params.id, c.query.version, {}, c.query.all); return { journal, count: count ?? 1 }; },
  async 'items.vote'(c) { return { item: (await vote(c, c.params.id, c.body.option, c.body.yes)).item }; },
  async 'items.settle'(c) { const { item, journal } = await settle(c, c.params.id, c.body.option, { version: c.body.version }); return { item, journal }; },
};
