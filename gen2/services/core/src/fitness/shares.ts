// An activity shown to a space, on purpose and one at a time: never when it began, where, a heart rate, power or a file.
// What others get is made when it's shared (packages/fit/src/shown.ts) and kept beside it, so nothing asked for here ever reads the activity
// itself for them. Every question goes through visible(), and one in the Bin, or known only from Strava, is as good as gone.
import { Refused, type Actor, type FitActivity } from '@inflite/contract';
import { shownOf, type Shown } from '@inflite/fit/shown.ts';
import { cursorOf, iso, newId, readCursor, together, type Handlers } from '@inflite/server';
import type { Ctx, Env } from '../env.ts';
import { visible } from '../spaces.ts';
import { clip } from '../views/say.ts';
import { dayAt } from '../views/when.ts';
import { STRAVA, alone, outside } from './alone.ts';
import { activityViews } from './activities.ts';

type Core = Handlers<'core', Env>; type Outing = Awaited<ReturnType<Core['share.list']>>['outings'][number]; type Kudos = Outing['kudos'];
type Mine = Pick<Core, 'share.set' | 'share.remove' | 'share.list' | 'share.kudos' | 'share.words' | 'share.say' | 'share.unsay' | 'share.board' | 'share.board.set'>;
const GONE = 'That isn’t here any more.', DAY = 864e5, MOST = 500, /** how long after it was done something can still be a new one */ NEW = 30 * DAY;
const IN = (n: number) => `IN (SELECT value FROM json_each(?${n}))`;
/** Every share that may be seen at all, with whose it is. ?1: the spaces. ?2: whoever is kept apart from the one asking. */
const SEEN = `fit_shares s JOIN items i ON i.id = s.item JOIN members m ON m.space = s.space AND m.account = s.account WHERE s.space ${IN(1)} AND s.account NOT ${IN(2)} AND i.deleted IS NULL AND NOT ${alone('s.item')}`;
interface Share { item: string; space: string; account: string; name: string; words: string; shown: string; at: number; comments: number }
interface Done { item: string; space: string; title: string; sport: Shown['sport']; day: string; seconds: number; metres: number | null; climb: number | null; indoor: number; line: string | null; version: number; updated: number }
const DONE = 'i.title, i.version, a.item, a.sport, a.day, a.seconds, a.metres, a.climb, a.indoor, a.line, a.updated';
/** Whether its outline was asked for: `shape` is in what's kept whenever it was, null if there was none then, so one drawn since is shown and one never asked for isn't. */
const wanted = (kept: string) => 'shape' in (JSON.parse(kept) as Shown);
const shown = (d: Done, shape: boolean) => shownOf({ title: d.title, sport: d.sport, day: d.day, minutes: d.seconds / 60, distance: d.metres, climb: d.climb, indoor: !!d.indoor, line: d.line }, shape);

/** Everyone this person has blocked in Chat or been blocked by: the two see nothing of each other here. */
const apart = async (db: D1Database, me: string): Promise<string> => JSON.stringify((await db.prepare('SELECT other AS a FROM ties WHERE account = ?1 AND blocked = 1 UNION SELECT account FROM ties WHERE other = ?1 AND blocked = 1').bind(me).all<{ a: string }>()).results.map((r) => r.a));
/** Which spaces, and who isn't seen in them. A space that isn't theirs is refused, as if it weren't there. */
const looking = async (c: { env: Env; actor: Actor }, space?: string) => { const [spaces, hid] = await Promise.all([visible(c.env.DB, c.actor, space), apart(c.env.DB, c.actor.account)]); return { spaces: JSON.stringify(spaces), hid }; };
async function outing(c: { env: Env; actor: Actor; params: { id: string; item: string } }): Promise<{ s: Share; hid: string }> {
  const { spaces, hid } = await looking(c, c.params.id), s = await c.env.DB.prepare(`SELECT s.*, m.name FROM ${SEEN} AND s.item = ?3`).bind(spaces, hid, c.params.item).first<Share>(); if (!s) throw new Refused('not_found', GONE); return { s, hid };
}
/** Who liked each of these, first to last, with you at the end. */
async function kudosOf(db: D1Database, me: string, hid: string, of: { item: string; space: string }[]): Promise<(s: { item: string; space: string }) => Kudos> {
  const { results } = of.length ? await db.prepare(`SELECT k.item, k.space, k.account, m.name FROM json_each(?1) j JOIN fit_kudos k ON k.item = json_extract(j.value, '$[0]') AND k.space = json_extract(j.value, '$[1]') JOIN members m ON m.space = k.space AND m.account = k.account WHERE k.account NOT ${IN(2)} ORDER BY k.at, k.account`).bind(JSON.stringify(of.map((s) => [s.item, s.space])), hid).all<{ item: string; space: string; account: string; name: string }>() : { results: [] };
  return (s) => { const all = results.filter((k) => k.item === s.item && k.space === s.space), mine = all.some((k) => k.account === me); return { count: all.length, mine, names: [...all.filter((k) => k.account !== me).map((k) => k.name), ...(mine ? ['you'] : [])] }; };
}
async function wordsOf(db: D1Database, me: string, hid: string, s: Share) {
  const { results } = await db.prepare(`SELECT w.id, w.account, m.name, w.text, w.at FROM fit_words w JOIN members m ON m.space = w.space AND m.account = w.account WHERE w.item = ?1 AND w.space = ?2 AND w.account NOT ${IN(3)} ORDER BY w.at, w.id`).bind(s.item, s.space, hid).all<{ id: string; account: string; name: string; text: string; at: number }>();
  return { words: results.map((w) => ({ id: w.id, account: w.account, who: w.name, mine: w.account === me, text: w.text, at: iso(w.at) })) };
}
/** What someone typed, less what can't be kept or shown. */
const plain = (s: string) => s.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]|\p{Cs}/gu, '').trim();
/** Tells whoever's it is, never of what was written: a lock screen is seen by anyone. */
function told(c: Ctx, s: Share, did: string) {
  if (s.account === c.actor.account) return; const { name } = JSON.parse(s.shown) as Shown;
  c.tell({ account: s.account, title: c.actor.name.slice(0, 200), body: `${did} “${clip(name, 80)}”`, url: `/fitness/friends/${s.space}`, tag: `kudos:${s.item}`, kind: 'fitness' });
}
/** The activity as its own page has it, after something about sharing it changed. */
const whole = async (c: object) => ({ activity: await activityViews['fitness.activity'](c as Parameters<Core['fitness.activity']>[0]) });
/** (its row is written only if they're still in the space and the activity is still what `d` says, or an old name would stand for good) */
const put = (db: D1Database, d: Done, me: string, words: string, s: Shown, now: number, also: string) => db.prepare(`INSERT INTO fit_shares (item, space, account, words, shown, day, at) SELECT ?1, m.space, m.account, ?4, ?5, ?6, ?7 FROM members m WHERE m.space = ?2 AND m.account = ?3
  AND EXISTS (SELECT 1 FROM items WHERE id = ?1 AND version = ?8 AND deleted IS NULL) AND EXISTS (SELECT 1 FROM fit_activities WHERE item = ?1 AND updated = ?9) ON CONFLICT (item, space) DO ${also} RETURNING item`).bind(d.item, d.space, me, words, JSON.stringify(s), d.day, now, d.version, d.updated);
const stopped = (me: string, item: string, space: string) => `unshared:${me}:${item}:${space}`;

/** Where an activity is shared, for the page of whoever's it is. */
export async function sharesOf(db: D1Database, me: string, item: string, given = ''): Promise<FitActivity['shares']> {
  const n = (t: string) => `(SELECT count(*) FROM ${t} x WHERE x.item = s.item AND x.space = s.space AND x.account NOT ${IN(3)})`;
  return (await db.prepare(`SELECT s.space, p.name, ${n('fit_kudos')} AS kudos, ${n('fit_words')} AS words, s.words AS said, s.shown FROM fit_shares s JOIN spaces p ON p.id = s.space WHERE s.item = ?1 AND s.account = ?2${given} ORDER BY s.at, s.space`).bind(item, me, await apart(db, me)).all<Omit<FitActivity['shares'][number], 'drawn'> & { shown: string }>()).results.map(({ shown, ...s }) => ({ ...s, drawn: wanted(shown) }));
}
/** Brings what spaces see of these into step with what each is now, and tells everyone there, who may have to drop one that's gone to the Bin or show one that's back. */
export async function reshown(c: Ctx, ids: string[]): Promise<void> {
  if (!ids.length) return; const db = c.env.DB, { results } = await db.prepare(`SELECT ${DONE}, s.space, s.shown FROM fit_shares s JOIN fit_activities a ON a.item = s.item JOIN items i ON i.id = s.item WHERE s.item ${IN(1)}`).bind(JSON.stringify(ids)).all<Done & { shown: string }>();
  const less = results.flatMap((d) => { const s = JSON.stringify(shown(d, wanted(d.shown))); return s === d.shown ? [] : [db.prepare('UPDATE fit_shares SET shown = ?3, day = ?4 WHERE item = ?1 AND space = ?2 AND EXISTS (SELECT 1 FROM items WHERE id = ?1 AND version = ?5) AND EXISTS (SELECT 1 FROM fit_activities WHERE item = ?1 AND updated = ?6)').bind(d.item, d.space, s, d.day, d.version, d.updated)]; });
  if (less.length) await together(db, less); for (const space of new Set(results.map((d) => d.space))) c.touch(space, 'fitness');
}
/** Two records turn out to be one ride: what was shared of `from`, and all that was said of it, is `to`'s now. For the batch that joins them, before `from` goes; reshown() then brings what's seen into step. */
export const sharesJoined = (db: D1Database, from: string, to: string): D1PreparedStatement[] => [`INSERT INTO fit_shares (item, space, account, words, shown, day, at) SELECT ?2, space, account, words, shown, day, at FROM fit_shares WHERE item = ?1 ON CONFLICT DO UPDATE SET words = excluded.words WHERE fit_shares.words = ''`,
  'INSERT INTO fit_kudos (item, space, account, at) SELECT ?2, space, account, at FROM fit_kudos WHERE item = ?1 ON CONFLICT DO NOTHING', 'UPDATE fit_words SET item = ?2 WHERE item = ?1', 'DELETE FROM fit_shares WHERE item = ?1 AND ?2 <> ?1'].map((sql) => db.prepare(sql).bind(from, to));
/** Shares what has just come in with each space its rider asked to have every new one: with no words and no outline, and never what's older than their asking, only Strava's, or was stopped by hand. */
export async function shareNew(c: Ctx, ids: string[]): Promise<void> {
  if (!ids.length) return; const db = c.env.DB, me = c.actor.account, now = c.now.getTime();
  // (one that changed between being read and being shared is read again, or it would never be shared at all)
  for (let turn = 0; turn < 4; turn++) {
    const { results } = await db.prepare(`SELECT ${DONE}, b.space FROM fit_boards b JOIN members m ON m.space = b.space AND m.account = b.account JOIN fit_activities a ON a.account = b.account AND a.start >= max(b.every, ?3) JOIN items i ON i.id = a.item
      WHERE b.account = ?1 AND b.every > 0 AND a.item ${IN(2)} AND i.deleted IS NULL AND NOT ${alone('a.item')} AND NOT EXISTS (SELECT 1 FROM fit_shares s WHERE s.item = a.item AND s.space = b.space) AND NOT EXISTS (SELECT 1 FROM cache WHERE key = 'unshared:' || ?1 || ':' || a.item || ':' || b.space)`).bind(me, JSON.stringify(ids), now - NEW).all<Done>();
    if (!results.length) return; const did = await together(db, results.map((d) => put(db, d, me, '', shown(d, false), now, 'NOTHING'))), here = results.filter((_, n) => did[n]!.results.length); for (const space of new Set(here.map((d) => d.space))) c.touch(space, 'fitness'); if (here.length === results.length) return;
  }
}

export const shareViews: Mine = {
  async 'share.set'(c) {
    const db = c.env.DB, me = c.mine, { id, space } = c.params; if (space === 'me' || space === me) throw new Refused('cannot', 'Your own space is only ever yours. Choose one you share.');
    for (let turn = 0; turn < 4; turn++) {
      await visible(db, c.actor, space); const d = await db.prepare(`SELECT ${DONE}, ?3 AS space, ${alone('i.id')} AS alone, s.words, s.shown FROM items i LEFT JOIN fit_activities a ON a.item = i.id LEFT JOIN fit_shares s ON s.item = i.id AND s.space = ?3 WHERE i.id = ?1 AND i.type = 'activity' AND i.deleted IS NULL AND coalesce(a.account, i.owner) = ?2`).bind(id, me, space).first<Done & { alone: number; words: string | null; shown: string | null }>();
      if (!d) throw new Refused('not_found', GONE); if (!d.item) throw new Refused('cannot', 'This can be shared once it’s done.'); if (d.alone) throw new Refused('cannot', STRAVA);
      // (shared again to bring it up to date, whatever isn't said this time stays as it was)
      if (await put(db, d, me, c.body.words === undefined ? d.words ?? '' : plain(c.body.words), shown(d, c.body.shape ?? (!!d.shown && wanted(d.shown))), c.now.getTime(), 'UPDATE SET words = excluded.words, shown = excluded.shown, day = excluded.day').first()) { c.touch(space, 'fitness'); return whole(c); }
    }
    throw new Refused('busy');
  },
  async 'share.remove'(c) {
    const db = c.env.DB, me = c.mine, { id, space } = c.params; if (!await db.prepare('SELECT 1 FROM fit_activities a JOIN items i ON i.id = a.item WHERE a.item = ?1 AND a.account = ?2 AND i.deleted IS NULL').bind(id, me).first()) throw new Refused('not_found', GONE);
    // (remembered for a while, or a record of it coming from somewhere else would share it there again by itself)
    const [had] = await together(db, [db.prepare('DELETE FROM fit_shares WHERE item = ?1 AND space = ?2 AND account = ?3 RETURNING item').bind(id, space, me),
      db.prepare("INSERT INTO cache (key, value, until) SELECT ?1, '1', ?2 WHERE EXISTS (SELECT 1 FROM members WHERE space = ?3 AND account = ?4) ON CONFLICT (key) DO UPDATE SET until = excluded.until").bind(stopped(me, id, space), c.now.getTime() + 2 * NEW, space, me)]);
    if (had!.results.length) c.touch(space, 'fitness'); return whole(c);
  },
  async 'share.list'(c) {
    const db = c.env.DB, { limit } = c.query, { spaces, hid } = await looking(c, c.query.space), cur = readCursor(c.query.cursor)?.map(String), day = cur?.[0] ?? '', from = /^\d{4}-\d\d-\d\d$/.test(day) ? Date.parse(day) + DAY : NaN;
    // (a cursor can be read by whoever holds it, so it never says when one came in, which with how long it took is when it began. It names the last few
    // given, and the last of those that's still shared is where this goes on from. With none, that day is given again rather than any of it missed. Nor does one made up say anything of a space that isn’t theirs)
    let past = { at: Number.isNaN(from) ? Number.MAX_SAFE_INTEGER : from, item: '', space: '' }; if (cur && !Number.isNaN(from)) past = await db.prepare(`SELECT s.at, s.item, s.space FROM json_each(?1) j JOIN fit_shares s ON s.item = json_extract(j.value, '$[0]') AND s.space = json_extract(j.value, '$[1]') WHERE s.at < ?2 AND s.space ${IN(3)} ORDER BY s.at, s.item DESC, s.space DESC LIMIT 1`).bind(JSON.stringify([1, 3, 5].flatMap((n) => cur[n] && cur[n + 1] ? [[cur[n], cur[n + 1]]] : [])), from, spaces).first<typeof past>() ?? past;
    const { results } = await db.prepare(`SELECT s.*, m.name, (SELECT count(*) FROM fit_words w JOIN members o ON o.space = w.space AND o.account = w.account WHERE w.item = s.item AND w.space = s.space AND w.account NOT ${IN(2)}) AS comments FROM ${SEEN} AND (s.at < ?3 OR s.at = ?3 AND (s.item, s.space) > (?4, ?5)) ORDER BY s.at DESC, s.item, s.space LIMIT ?6`).bind(spaces, hid, past.at, past.item, past.space, limit + 1).all<Share>();
    const page = results.slice(0, limit), kudos = await kudosOf(db, c.mine, hid, page), last = page.at(-1);
    return { outings: page.map((s): Outing => { const d = JSON.parse(s.shown) as Shown; return { id: s.item, space: s.space, by: { account: s.account, name: s.name }, name: d.name, sport: d.sport, day: d.day, minutes: d.minutes, ...(d.distance === undefined ? {} : { distance: d.distance }), ...(d.climb === undefined ? {} : { climb: d.climb }), indoor: d.indoor, ...(d.shape && !outside(c.actor) ? { shape: d.shape } : {}), words: s.words, kudos: kudos(s), comments: s.comments, mine: s.account === c.mine, at: `${iso(s.at).slice(0, 10)}T00:00:00.000Z` }; }),
      next: results.length > limit && last ? cursorOf(iso(last.at).slice(0, 10), ...page.slice(-3).flatMap((s) => [s.item, s.space])) : null };
  },
  async 'share.kudos'(c) {
    const db = c.env.DB, me = c.mine, now = c.now.getTime(), { s, hid } = await outing(c), did = await (c.body.on ? db.prepare('INSERT INTO fit_kudos (item, space, account, at) SELECT s.item, s.space, m.account, ?4 FROM fit_shares s JOIN members m ON m.space = s.space AND m.account = ?3 WHERE s.item = ?1 AND s.space = ?2 ON CONFLICT DO NOTHING RETURNING item').bind(s.item, s.space, me, now)
      : db.prepare('DELETE FROM fit_kudos WHERE item = ?1 AND space = ?2 AND account = ?3 RETURNING item').bind(s.item, s.space, me)).first();
    if (did) {
      c.touch(s.space, 'fitness');
      // (on, off and on again is one piece of news)
      if (c.body.on && s.account !== me && await db.prepare("INSERT INTO cache (key, value, until) VALUES (?1, '1', ?2) ON CONFLICT (key) DO UPDATE SET until = excluded.until WHERE until <= ?3 RETURNING key").bind(`liked:${me}:${s.item}:${s.space}`, now + DAY, now).first()) told(c, s, 'Liked');
    }
    return { kudos: (await kudosOf(db, me, hid, [s]))(s) };
  },
  async 'share.words'(c) { const { s, hid } = await outing(c); return wordsOf(c.env.DB, c.mine, hid, s); },
  async 'share.say'(c) {
    const db = c.env.DB, me = c.mine, text = plain(c.body.text), id = c.body.id ?? newId('wrd'); if (!text) throw new Refused('bad_request', 'There’s nothing in that to say.', { field: 'text' }); if (!id.startsWith('wrd_')) throw new Refused('bad_request', 'That id isn’t right.', { field: 'id' }); const { s, hid } = await outing(c);
    // (always after what's there, so that two said at once stand in one order for everyone)
    const did = await db.prepare(`INSERT INTO fit_words (id, item, space, account, text, at) SELECT ?1, s.item, s.space, m.account, ?5, max(?6, coalesce((SELECT max(w.at) + 1 FROM fit_words w WHERE w.item = s.item AND w.space = s.space), 0)) FROM fit_shares s JOIN members m ON m.space = s.space AND m.account = ?4 WHERE s.item = ?2 AND s.space = ?3
      AND (SELECT count(*) FROM fit_words w WHERE w.item = s.item AND w.space = s.space) < ${MOST} ON CONFLICT DO NOTHING RETURNING id`).bind(id, s.item, s.space, me, text, c.now.getTime()).first();
    if (did) { c.touch(s.space, 'fitness'); told(c, s, 'Commented on'); }
    else { const had = await db.prepare('SELECT item, space, account FROM fit_words WHERE id = ?1').bind(id).first<{ item: string; space: string; account: string }>(); if (!had) throw new Refused('cannot', 'There’s no room for more comments on this one.'); if (had.account !== me || had.item !== s.item || had.space !== s.space) throw new Refused('bad_request', 'That id is taken.', { field: 'id' }); }
    return wordsOf(db, me, hid, s);
  },
  async 'share.unsay'(c) {
    const db = c.env.DB, me = c.mine, { s, hid } = await outing(c), w = await db.prepare('SELECT account FROM fit_words WHERE id = ?1 AND item = ?2 AND space = ?3').bind(c.params.word, s.item, s.space).first<{ account: string }>();
    if (w) { if (w.account !== me && s.account !== me) throw new Refused('not_allowed', 'Only whoever wrote it, or whose ride it is, can take it away.'); await db.prepare('DELETE FROM fit_words WHERE id = ?1').bind(c.params.word).run(); c.touch(s.space, 'fitness'); }
    return wordsOf(db, me, hid, s);
  },
  async 'share.board'(c) {
    const db = c.env.DB, { spaces, hid } = await looking(c, c.params.id), { month } = c.query;
    const [own, all] = await db.batch([db.prepare(`SELECT every, at FROM fit_boards WHERE space ${IN(1)} AND account = ?2`).bind(spaces, c.mine),
      // (`at` is noon of the day they said yes, where they were: no month from before it is ever told)
      db.prepare(`SELECT b.account, m.name, round(coalesce(sum(a.metres), 0)) AS distance, round(coalesce(sum(a.seconds), 0) / 60.0) AS minutes, round(coalesce(sum(a.climb), 0)) AS climb, count(a.item) AS count FROM fit_boards b JOIN members m ON m.space = b.space AND m.account = b.account
        LEFT JOIN fit_activities a ON a.account = b.account AND a.day BETWEEN ?3 || '-01' AND ?3 || '-31' AND EXISTS (SELECT 1 FROM items i WHERE i.id = a.item AND i.deleted IS NULL) AND NOT ${alone('a.item')}
        WHERE b.space ${IN(1)} AND b.account NOT ${IN(2)} AND b.at > 0 AND strftime('%Y-%m', b.at / 1000, 'unixepoch') <= ?3 GROUP BY b.account ORDER BY distance DESC, minutes DESC, m.name, b.account`).bind(spaces, hid, month)]);
    const me = own!.results[0] as { every: number; at: number } | undefined; return { on: !!me?.at, every: !!me?.every, rows: all!.results as { account: string; name: string; distance: number; minutes: number; climb: number; count: number }[] };
  },
  async 'share.board.set'(c) {
    const db = c.env.DB, me = c.mine, { id } = c.params, { on, every } = c.body, now = c.now.getTime(); if (id === 'me' || id === me) throw new Refused('cannot', 'Your own space is only ever yours. Choose one you share.'); await visible(db, c.actor, id);
    // (each switch keeps when it was turned on, 0 for off: asking again for what's so already isn't starting again)
    const [, , r] = await db.batch([db.prepare(`INSERT INTO fit_boards (space, account, every, at) SELECT space, account, CASE WHEN ?4 = 1 THEN ?5 ELSE 0 END, CASE WHEN ?3 = 1 THEN ?6 ELSE 0 END FROM members WHERE space = ?1 AND account = ?2 ON CONFLICT (space, account) DO UPDATE SET at = CASE WHEN ?3 = 1 AND fit_boards.at > 0 THEN fit_boards.at ELSE excluded.at END, every = CASE WHEN ?4 IS NULL OR ?4 = 1 AND fit_boards.every > 0 THEN fit_boards.every ELSE excluded.every END`).bind(id, me, on ? 1 : 0, every === undefined ? null : every ? 1 : 0, now, Date.parse(`${dayAt(c.actor.zone, now)}T12:00:00Z`)),
      db.prepare('DELETE FROM fit_boards WHERE space = ?1 AND account = ?2 AND every = 0 AND at = 0').bind(id, me), db.prepare('SELECT every, at FROM fit_boards WHERE space = ?1 AND account = ?2').bind(id, me)]);
    const row = r!.results[0] as { every: number; at: number } | undefined; c.touch(id, 'fitness'); return { on: !!row?.at, every: !!row?.every };
  },
};
