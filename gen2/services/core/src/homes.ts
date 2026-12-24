// Where each part of someone's life lives while two generations run: people, their calendar, notes and reminders. A part
// is named by the connector it came through ('gen1-notes'). It lives here while its row in `homes` has no `back`, and
// `came` remembers what each item was known as there. Nothing has moved until `source.move` says it has. What the older
// place still says of a part that lives here is late.ts's.
import { prefixOf, type ItemData, type ItemType } from '@inflite/contract';
import { newId, together, type Handlers } from '@inflite/server';
import { nameOf } from './apply.ts';
import type { Ctx, Env } from './env.ts';
import { said } from './journal.ts';
import { held } from './late.ts';
import { MARKETS, asideOf, asideSaid, fits, gather, keptSaid, putBack, rememberThere, setAside, tradesThere, writtenHere, type Asides } from './money-moves.ts';
import { Stale, commit, dataOf, emptied, explain, findAll, gen1For, journalled, linksOf, sweep, toItem, type Entry, type Row, type Write } from './store.ts';
import { count } from './views/say.ts';
import { timeAt, zoneOr } from './views/when.ts';
import { sayRemoved } from './words.ts';

/** What an item was known as somewhere it no longer lives. (The columns are explained in migrations/0002_homes.sql.) */
export interface Came { account: string; source: string; ref: string; item: string; version: number; mark: string | null; chip: string | null; readonly: number; settled: number; gone: number; missing: number | null; at: number; /** of investments: what the older one last had of what's put together line by line (./money-moves.ts) */ there?: string | null }
interface Home { at: number; back: number | null; was: string }
/** What `homes.was` holds of ours: what came across; that it was disconnected; and, going back, how far that's got and what it did. (What others keep there is left.) */
interface Was { here?: number; closed?: boolean; made?: number; sent?: number; kept?: number; told?: boolean; /** of investments: what was written here and couldn't go back, by item, for if they come again */ aside?: Asides }

/** The parts of this person's that live here now. */
export async function partsHere(db: D1Database, account: string): Promise<Set<string>> { return new Set((await db.prepare('SELECT part FROM homes WHERE account = ?1 AND back IS NULL').bind(account).all<{ part: string }>()).results.map((r) => r.part)); }
/** Whether they've disconnected this and kept what it gave: some of that's here, known by what it was there, and nothing's still joined to it. (After a part goes back there again, its things are.) */
export const keptHere = async (db: D1Database, account: string, source: string) => !!await db.prepare("SELECT 1 FROM came c JOIN items i ON i.id = c.item WHERE c.account = ?1 AND c.source = ?2 AND i.source = 'inflite' AND NOT EXISTS (SELECT 1 FROM items x WHERE x.owner = ?1 AND x.source = ?2 AND x.ref IS NOT NULL AND x.deleted IS NULL) LIMIT 1").bind(account, source).first();
/** For the guard in `commit`: true of a write (`w`) that would put something new at a source it has just moved from. `account` and `part` say where in it each is. */
export const crossed = (account: string, part: string) => `EXISTS (SELECT 1 FROM homes h WHERE h.account = json_extract(w.value, '${account}') AND h.part = json_extract(w.value, '${part}') AND h.back IS NULL)`;
/** Writes that moving made, and nobody did: `came` follows them, so that an item nobody has touched still counts as that. For `commit`'s `also`. */
export const unmade = (db: D1Database, writes: Pick<Write, 'was' | 'now'>[]): D1PreparedStatement[] => writes.length ? [db.prepare("UPDATE came SET version = json_extract(w.value, '$[2]') FROM json_each(?1) w WHERE came.item = json_extract(w.value, '$[0]') AND came.version = json_extract(w.value, '$[1]')").bind(JSON.stringify(writes.flatMap(({ was, now }) => was ? [[now.id, was.version, now.version]] : [])))] : [];
/** An empty, removed row at a ref, whose place in the outbox takes away the copy that's there (a feed's is only passed over). While the row stays, reading that copy makes nothing. */
const stub = (c: Ctx, k: Came, type: ItemType): Write => ({ was: null, push: true, now: { ...emptied(type), id: newId(prefixOf(type)), type, space: k.account, owner: k.account, source: k.source, ref: k.ref, mark: k.mark, chip: null, sealed: 0, readonly: k.readonly, starts: null, ends: null, all_day: null, all_day_until: null, repeats: 0, because: null, version: 1, seq: 0, created: +c.now, updated: +c.now, deleted: +c.now, gone: null } });
const forgotten = (db: D1Database, account: string, source: string, refs: string[]) => db.prepare('DELETE FROM came WHERE account = ?1 AND source = ?2 AND ref IN (SELECT value FROM json_each(?3))').bind(account, source, JSON.stringify(refs));
const STAYS = 'The older InFlite still has a copy that can be read.';
/** A note being sealed that came from somewhere which may still have it to read, or is a copy late.ts made of what's there: what takes that away, and what to do in the same batch. `say`: what they have to do about it, where nothing goes there any more. */
export async function sealedAway(c: Ctx, was: Row): Promise<{ writes: Write[]; also: D1PreparedStatement[]; say?: string }> {
  const db = c.env.DB, { results } = await db.prepare("SELECT * FROM came WHERE account = ?2 AND (item = ?1 OR json_extract(mark, '$.c[0]') = ?1)").bind(was.id, was.owner).all<Came>(), older = results.filter((k) => k.source.startsWith('gen1-'));
  // (disconnected: what's kept from it was written down as it ended, after any going back, and nothing is from there now. Once it has moved too, it can't be connected again)
  const cut = c.actor.gen1 && older.length ? await db.prepare(`SELECT h.back IS NULL AND json_extract(h.was, '$.closed') AS closed FROM json_each(?2) o JOIN came k ON k.account = ?1 AND k.source = json_extract(o.value, '$[0]') AND k.ref = json_extract(o.value, '$[1]') LEFT JOIN homes h ON h.account = ?1 AND h.part = k.source
    WHERE CASE WHEN h.part IS NOT NULL AND h.back IS NULL THEN json_extract(h.was, '$.closed') ELSE (coalesce(h.back, 0) < k.at OR json_extract(h.was, '$.closed')) AND NOT EXISTS (SELECT 1 FROM items i WHERE i.owner = ?1 AND i.source = k.source AND i.ref IS NOT NULL AND i.deleted IS NULL) END LIMIT 1`).bind(was.owner, JSON.stringify(older.map((k) => [k.source, k.ref]))).first<{ closed: number | null }>() : null;
  // (any other service keeps its own, and connecting it again never ties that to this one: nothing readable comes back into it)
  return { ...cut && { say: `${STAYS} ${cut.closed ? 'Delete it there.' : 'Delete it there, or connect Notes again and it goes.'}` }, writes: older.map((k) => stub(c, k, was.type)), also: [...older.map((k) => forgotten(db, was.owner, k.source, [k.ref])), ...results.length > older.length ? [db.prepare("UPDATE came SET settled = 1 WHERE item = ?1 AND account = ?2 AND source NOT LIKE 'gen1-%'").bind(was.id, was.owner)] : []] };
}
/** Fills `came` from the rows that match, for `sweep`'s `first`: `version` is what the sweep is about to leave. One whose change never reached its source counts as changed here. */
export const remember = (db: D1Database, o: { where: string; settled: string; binds: unknown[]; now: number }) => db.prepare(`INSERT INTO came (account, source, ref, item, version, mark, chip, readonly, settled, gone, missing, at)
  SELECT owner, source, ref, id, CASE WHEN deleted IS NOT NULL THEN version WHEN EXISTS (SELECT 1 FROM outbox o WHERE o.item = items.id AND o.connector = items.source) THEN 0 ELSE version + 1 END, mark, chip, readonly, ${o.settled}, deleted IS NOT NULL AND gone IS NULL, NULL, ?${o.binds.length + 1} FROM items WHERE ${o.where} AND ref IS NOT NULL
  ON CONFLICT (account, source, ref) DO UPDATE SET item = excluded.item, version = excluded.version, mark = excluded.mark, chip = excluded.chip, readonly = excluded.readonly, settled = excluded.settled, gone = excluded.gone, missing = NULL, at = excluded.at`).bind(...o.binds, o.now);

/* ---- coming here ---- */
/** "Your notes live", "Your calendar lives" */
const lives = (part: string) => { if (part === MARKETS) return 'Your investments live'; const n = nameOf(part); return /^Your .*s$/.test(n) ? `${n} live` : `${n} lives`; };
const NEW: Record<string, string> = { 'gen1-people': 'New contacts', 'gen1-calendar': 'New events', 'gen1-notes': 'New notes', 'gen1-reminders': 'New reminders', 'gen1-markets': 'New investments' };
const LOT = 800_000;
/** A list too long to bind at once, in the table that holds the parts of a read: put in, used and taken out in one batch. */
function laidOut(db: D1Database, account: string, part: string, batch: string, all: unknown[], now: number): D1PreparedStatement[] {
  const lots: string[] = []; let lot: string[] = [], size = 0; for (const x of all) { const s = JSON.stringify(x), n = s.length * 3; if (lot.length && size + n > LOT) { lots.push(`[${lot.join()}]`); lot = []; size = 0; } lot.push(s); size += n; } if (lot.length) lots.push(`[${lot.join()}]`);
  return lots.map((refs) => db.prepare('INSERT INTO wholes (account, connector, batch, part, refs, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)').bind(account, part, batch, newId('prt'), refs, now));
}
const LISTED = 'FROM wholes w, json_each(w.refs) j WHERE w.account = ?1 AND w.connector = ?2 AND w.batch = ';
/** Refs the two sides don't agree on: ?3 and ?4 name the lists of what's there and of what's theirs from now on, and ?5 is whether what's only here may stay. One that was removed here, or is settled already, is no difference. */
const DIFFER = `SELECT coalesce(i.ref, i.id) AS ref FROM items i WHERE i.owner = ?1 AND i.source = ?2 AND i.deleted IS NULL AND i.readonly = 0 AND ?5 = 0 AND (i.ref IS NULL OR i.ref NOT IN (SELECT json_extract(j.value, '$[0]') ${LISTED}?3))
  UNION SELECT t.ref FROM (SELECT json_extract(j.value, '$[0]') AS ref, json_extract(j.value, '$[1]') AS u, 0 AS own ${LISTED}?3 UNION ALL SELECT j.value, NULL, 1 ${LISTED}?4) t LEFT JOIN items i ON i.owner = ?1 AND i.source = ?2 AND i.ref = t.ref LEFT JOIN came k ON k.account = ?1 AND k.source = ?2 AND k.ref = t.ref LEFT JOIN items m ON m.id = k.item
  WHERE CASE WHEN i.id IS NOT NULL THEN CASE WHEN i.deleted IS NOT NULL THEN i.gone IS NOT NULL AND NOT t.own ELSE NOT t.own AND i.readonly = 0 AND t.u IS NOT NULL AND t.u IS NOT json_extract(i.mark, '$.u') END ELSE k.ref IS NULL OR NOT (k.settled OR k.gone OR m.id IS NULL OR m.deleted IS NOT NULL OR m.owner <> ?1) END`;
const homeOf = (db: D1Database, account: string, part: string) => db.prepare('SELECT at, back, was FROM homes WHERE account = ?1 AND part = ?2').bind(account, part).first<Home>();
/** Says it lives here, over whatever was kept of it before. */
const settle = (db: D1Database, account: string, part: string, now: number, was: object) => db.prepare("INSERT INTO homes (account, part, at, back, was) VALUES (?1, ?2, ?3, NULL, json_patch('{}', ?4)) ON CONFLICT (account, part) DO UPDATE SET at = excluded.at, back = NULL, was = json_patch(homes.was, ?4)").bind(account, part, now, JSON.stringify({ closed: null, made: null, sent: null, kept: null, told: null, ...was }));
/** Fails the batch if it lives here already, or anything else in `sql` is so. */
const unless = (db: D1Database, sql: string, ...binds: unknown[]) => db.prepare(`INSERT INTO guard (ok) SELECT NOT EXISTS (SELECT 1 FROM homes WHERE account = ?1 AND part = ?2 AND back IS NULL)${sql}`).bind(...binds);
const WAITING = 'SELECT count(*) AS n FROM outbox WHERE account = ?1 AND connector = ?2';
const stale = (e: unknown) => e instanceof Stale || /CHECK constraint failed: stale|UNIQUE constraint failed/.test(String((e as Error).message));

const move: Handlers<'core', Env>['source.move'] = async (c) => {
  const { connector: part, refs, own, hurt, keep, closed } = c.body, db = c.env.DB, me = c.actor.account, now = +c.now, there = newId('prt'), theirs = newId('prt');
  const lists = [...laidOut(db, me, part, there, refs, now), ...laidOut(db, me, part, theirs, own, now)], clear = db.prepare('DELETE FROM wholes WHERE account = ?1 AND connector = ?2 AND batch IN (?3, ?4)').bind(me, part, there, theirs);
  for (let turn = 0; ; turn++) {
    const had = await homeOf(db, me, part); if (had && had.back === null) {
      // (asked again once it's here, investments put back what going back set aside. `refs` is then what they've said of those they were asked about: the item, and 'here' or 'there')
      const put = part === MARKETS ? await putBack(c, new Map(refs)) : { waiting: 0, differ: [] }; return { moved: true, here: (JSON.parse(had.was) as Was).here ?? 0, ...put };
    }
    const live = db.prepare('SELECT count(*) AS n FROM items WHERE owner = ?1 AND source = ?2 AND readonly = 0 AND deleted IS NULL').bind(me, part), done = [db.prepare('DELETE FROM wholes WHERE account = ?1 AND connector = ?2').bind(me, part), db.prepare('DELETE FROM guard')];
    try {
      let here = 0, r: Awaited<ReturnType<typeof sweep>>;
      if (closed) {
        // (there's nothing to compare, and nowhere to send what was waiting. Whatever still says it's from there is theirs)
        r = await sweep(db, { where: 'owner = ?1 AND source = ?2 AND readonly = 0', binds: [me, part], keep: true, now, first: [unless(db, '', me, part), remember(db, { where: 'owner = ?1 AND source = ?2 AND readonly = 0', settled: '0', binds: [me, part], now }), ...part === MARKETS ? [rememberThere(db, me)] : []],
          also: [db.prepare('DELETE FROM outbox WHERE account = ?1 AND connector = ?2').bind(me, part), settle(db, me, part, now, { here, closed: true }), ...journalled(db, [said(c, me, `${NEW[part] ?? nameOf(part)} ${NEW[part] ? 'live' : 'lives'} in InFlite now.`, 'you', c.actor.name)]), ...done] });
      } else {
        const asked = await together(db, [...lists, live, db.prepare(WAITING).bind(me, part), db.prepare(`${DIFFER} LIMIT 20`).bind(me, part, there, theirs, keep ? 1 : 0), clear]), [n, w, d] = asked.slice(lists.length) as [D1Result<{ n: number }>, D1Result<{ n: number }>, D1Result<{ ref: string }>];
        const waiting = w.results[0]!.n, differ = waiting ? [] : d.results.map((x) => x.ref); here = n.results[0]!.n; if (waiting || differ.length || hurt) return { moved: false, here, waiting, differ };
        const trades = part === MARKETS ? await tradesThere(db, me) : 0;
        // (all of it again in the batch that moves it, so nothing can change in between)
        const mine = `items.ref IN (SELECT j.value ${LISTED}?3)`, where = `owner = ?1 AND source = ?2 AND (readonly = 0 OR ${mine})`;
        r = await sweep(db, { where, binds: [me, part, theirs], keep: true, now, first: [...lists, unless(db, ` AND NOT EXISTS (SELECT 1 FROM outbox WHERE account = ?1 AND connector = ?2) AND NOT EXISTS (${DIFFER})`, me, part, there, theirs, keep ? 1 : 0),
          remember(db, { where, settled: `readonly = 1 OR ${mine} OR (deleted IS NULL AND items.ref NOT IN (SELECT json_extract(j.value, '$[0]') ${LISTED}?4))`, binds: [me, part, theirs, there], now }), ...part === MARKETS ? [rememberThere(db, me)] : []],
          also: [settle(db, me, part, now, { here }), ...journalled(db, [said(c, me, `${lives(part)} in InFlite now.${here ? ` ${here.toLocaleString('en-GB')} came across${trades ? `, with ${count(trades, 'buy or sale', 'buys and sales')}` : ''}.` : ''}`, 'you', c.actor.name)]), ...done] });
      }
      for (const [space, seq] of r.seqs) c.touch(space, 'items', seq); c.touch(me); return { moved: true, here, waiting: 0, differ: [] };
    } catch (e) { if (!stale(e)) throw e; if (turn >= 4) { const w = (await db.prepare(WAITING).bind(me, part).first<number>('n'))!; return { moved: false, here: 0, waiting: w, differ: [] }; } }
  }
};

/* ---- going back ---- */
const TYPE: Record<string, ItemType> = { 'gen1-people': 'person', 'gen1-calendar': 'event', 'gen1-notes': 'document', 'gen1-reminders': 'task', 'gen1-markets': 'money' };
const MADE = "FROM items i WHERE i.owner = ?1 AND i.type = ?2 AND (i.type <> 'document' OR json_extract(i.data, '$.kind') IN ('note', 'list')) AND (i.type <> 'money' OR json_extract(i.data, '$.kind') IN ('holding', 'watch', 'account', 'isa')) AND i.source = 'inflite' AND i.ref IS NULL AND i.deleted IS NULL AND i.created >= ?3 AND i.created <= ?4 AND i.n > ?5 AND NOT EXISTS (SELECT 1 FROM came k WHERE k.item = i.id)";
const back: Handlers<'core', Env>['source.back'] = async (c) => {
  const { connector: part, limit } = c.body, db = c.env.DB, me = c.actor.account, now = +c.now;
  // (first, so that what's made from now on goes there again. What it said had gone, and they were never asked about, stays theirs)
  await together(db, [
    db.prepare('UPDATE came SET settled = 1, missing = NULL WHERE account = ?1 AND source = ?2 AND missing IS NOT NULL AND EXISTS (SELECT 1 FROM homes WHERE account = ?1 AND part = ?2)').bind(me, part),
    db.prepare("UPDATE homes SET back = ?3, was = json_remove(was, '$.made', '$.sent', '$.kept', '$.told') WHERE account = ?1 AND part = ?2 AND back IS NULL").bind(me, part, now),
  ]);
  for (let turn = 0; ; turn++) {
    const home = await homeOf(db, me, part), was = JSON.parse(home?.was ?? '{}') as Was; if (!home || was.closed || was.told) return { left: 0, sent: 0, kept: 0 };
    const type = TYPE[part], { results: came } = await db.prepare('SELECT * FROM came WHERE account = ?1 AND source = ?2 AND settled = 0 ORDER BY ref LIMIT ?3').bind(me, part, limit).all<Came>(), rows = await findAll(db, came.map((k) => k.item)), writes: Write[] = [], asides: Asides = {}, entries: Entry[] = []; let sent = 0, kept = 0, made = was.made ?? 0;
    const put = (r: Row, o: Partial<Row>, push: boolean) => { const now: Row = { ...r, ...o, source: part, version: r.version + 1 }; writes.push({ was: r, now, push }); if (push && !now.readonly) sent++; };
    // (what the older one can't be told of an investment is set aside in the batch that gives it back, and it keeps what's there)
    const given = (r: Row, k: Came | null): Row => { const { data, aside } = setAside(k, r, me), all = gather(was.aside?.[r.id], aside); if (all) asides[r.id] = all; if (aside && r.deleted === null) entries.push(...asideSaid(c, r, aside)); return { ...r, data }; };
    for (const k of came) {
      const r = rows.get(k.item), at = { ref: k.ref, mark: k.mark, chip: k.chip, readonly: k.readonly };
      // (one that's with someone else by now is theirs. One removed from a space they've left, or that has closed, goes there too)
      if (!r || r.owner !== me) { if (type && (!r || r.deleted !== null)) { writes.push(stub(c, k, type)); if (!k.readonly) sent++; } continue; }
      // (an empty row that kept the place of something they'd removed has it again, and what they've removed since is removed there)
      if (r.deleted !== null) put(r, part === MARKETS && r.gone === null ? { ...at, data: setAside(k, r, me).data } : at, !k.gone && r.gone === null);
      // (a feed's, kept when that was disconnected, is theirs: given back, it would go whenever the feed let go of it, and what they've done to it with it)
      else if (k.readonly) { writes.push(stub(c, k, r.type)); kept++; }
      else if (r.version === k.version) put(r, at, false);
      else if (part === MARKETS && fits(r)) put(r, { ...given(r, k), ...at }, true);
      else if (gen1For(r) === part) put(r, at, true);
      // (what it can't hold stays here, and its old copy goes, or it would come back as a second one)
      else { writes.push(stub(c, k, r.type)); sent++; kept++; }
    }
    // (then what's been made here since. How far that got is kept, so that one it has no place for isn't asked about for ever)
    if (!came.length) {
      const { results } = await db.prepare(`SELECT i.* ${MADE} ORDER BY i.n LIMIT ?6`).bind(me, type ?? '', home.at, home.back, made, limit).all<Row & { n: number }>();
      for (const { n, ...r } of results) { made = n; if (gen1For(r) === part) put(r, part === MARKETS ? given(r, null) : {}, true); else kept++; }
    }
    const also = [came.length ? forgotten(db, me, part, came.map((k) => k.ref)) : null, db.prepare("UPDATE homes SET was = json_set(was, '$.made', ?3, '$.sent', coalesce(json_extract(was, '$.sent'), 0) + ?4, '$.kept', coalesce(json_extract(was, '$.kept'), 0) + ?5) WHERE account = ?1 AND part = ?2").bind(me, part, made, sent, kept), Object.keys(asides).length ? db.prepare("UPDATE homes SET was = json_set(was, '$.aside', json(?3)) WHERE account = ?1 AND part = ?2").bind(me, part, JSON.stringify({ ...was.aside, ...asides })) : null, ...journalled(db, entries)].filter((x) => x !== null);
    try { await commit(db, writes, also); } catch (e) { if (!(e instanceof Stale) || turn >= 4) throw e; continue; }
    for (const w of writes) c.touch(w.now.space, 'items', w.now.seq);
    const [a, b] = await together(db, [db.prepare('SELECT count(*) AS n FROM came WHERE account = ?1 AND source = ?2 AND settled = 0').bind(me, part), db.prepare(`SELECT count(*) AS n ${MADE}`).bind(me, type ?? '', home.at, home.back, made)]) as D1Result<{ n: number }>[], left = a!.results[0]!.n + b!.results[0]!.n;
    if (!left) {
      const all = (was.sent ?? 0) + sent, stay = (was.kept ?? 0) + kept, aside = keptSaid({ ...was.aside, ...asides });
      await together(db, [db.prepare("UPDATE homes SET was = json_set(was, '$.told', json('true')) WHERE account = ?1 AND part = ?2").bind(me, part),
        // (one the older one has that was here already, and stood as it was: joined to nothing, it's to be read in there again like anything else)
        ...part === MARKETS ? [db.prepare('DELETE FROM came WHERE account = ?1 AND source = ?2 AND settled = 1 AND mark IS NULL').bind(me, part)] : [], ...journalled(db, [said(c, me, `${lives(part)} in the older InFlite again.${all ? ` ${count(all, 'change')} made here ${all === 1 ? 'is' : 'are'} on the way there.` : ''}${stay ? ` ${stay.toLocaleString('en-GB')} it has no place for stayed here.` : ''}${aside}`, 'you', c.actor.name)])]); c.touch(me);
    }
    return { left, sent, kept };
  }
};

/* ---- a calendar that comes by another way ---- */
/** What someone has put on an event of a calendar that only reads: when to be told, when to leave, who's coming, what it's tied to, and who else sees it. */
const carry: Handlers<'core', Env>['source.carry'] = async (c) => {
  const { from, chip, to } = c.body, db = c.env.DB, me = c.actor.account;
  for (let turn = 0; ; turn++) {
    const { results: olds } = await db.prepare(`SELECT * FROM items i WHERE owner = ?1 AND source = ?2 AND chip = ?3 AND type = 'event' AND deleted IS NULL AND (links <> '[]' OR space <> owner OR json_extract(data, '$.alerts[0]') IS NOT NULL OR json_extract(data, '$.leave') IS NOT NULL OR json_extract(data, '$.people[0]') IS NOT NULL
      OR EXISTS (SELECT 1 FROM links l JOIN items o ON o.id = l.item WHERE l.other = i.id AND o.deleted IS NULL)) ORDER BY starts, all_day, id`).bind(me, from, chip).all<Row>(); if (!olds.length) return { carried: 0, left: 0 };
    const { results: news } = await db.prepare("SELECT * FROM items WHERE owner = ?1 AND source = ?2 AND type = 'event' AND deleted IS NULL AND title IN (SELECT value FROM json_each(?3)) ORDER BY starts, all_day, id").bind(me, to, JSON.stringify([...new Set(olds.map((o) => o.title))])).all<Row>();
    const pairs = olds.flatMap((o) => { const n = likeness(o, news, c.actor.zone); return n ? [[o, n] as const] : []; }), moved = new Map(pairs.map(([o, n]) => [o.id, n.id]));
    const { results: tied } = await db.prepare('SELECT DISTINCT i.* FROM links l JOIN items i ON i.id = l.item WHERE l.other IN (SELECT value FROM json_each(?1)) AND i.deleted IS NULL AND (i.owner = ?2 OR i.space <> i.owner)').bind(JSON.stringify([...moved.keys()]), me).all<Row>();
    const base = new Map([...tied, ...news, ...olds].map((r) => [r.id, r])), now = new Map<string, Row>(), row = (id: string) => { let r = now.get(id); if (!r) now.set(id, r = { ...base.get(id)! }); return r; };
    for (const t of tied) { const r = row(t.id); for (const [o, n] of moved) r.data = r.data.replaceAll(`"${o}"`, `"${n}"`); r.links = JSON.stringify([...new Set(linksOf(r).map((l) => moved.get(l) ?? l))].filter((l) => l !== r.id)); }
    for (const [o, n] of pairs) {
      const a = row(o.id), b = row(n.id), { alerts = [], leave, people = [], ...rest } = dataOf<'event'>(a), d = dataOf<'event'>(b), all = <T>(x: T[] | undefined, y: T[]) => [...new Set([...x ?? [], ...y])];
      b.data = JSON.stringify({ ...d, ...(alerts.length ? { alerts: all(d.alerts, alerts) } : {}), ...(people.length ? { people: all(d.people, people) } : {}), ...(leave && !d.leave && o.starts !== null && n.starts !== null ? { leave: new Date(n.starts + Date.parse(leave) - o.starts).toISOString() } : {}) } satisfies ItemData['event']);
      b.links = JSON.stringify(all(linksOf(b), linksOf(a)).filter((l) => l !== b.id).slice(0, 200)); if (o.space !== me && b.space === me) b.space = o.space;
      Object.assign(a, { data: JSON.stringify(rest), links: '[]', space: me });
    }
    const writes = [...now].flatMap(([id, r]): Write[] => { const was = base.get(id)!; return JSON.stringify(r) === JSON.stringify(was) ? [] : [{ was, now: { ...r, version: was.version + 1 } }]; });
    try { const seqs = await commit(db, writes, unmade(db, writes)); for (const [space, seq] of seqs) c.touch(space, 'items', seq); return { carried: pairs.length, left: olds.length - pairs.length }; } catch (e) { if (!(e instanceof Stale) || turn >= 4) throw e; }
  }
};
/** The same event, as another reader gives it: at the same moment, or a repeating one at that time of day, the latest to have begun. */
function likeness(o: Row, news: Row[], own: string): Row | undefined {
  const all = news.filter((n) => n.title === o.title && (n.starts === null) === (o.starts === null)), clock = (r: Row, zone: string) => r.starts === null ? '' : timeAt(zone, r.starts), at = (r: Row) => r.starts ?? Date.parse(r.all_day ?? '');
  const repeats = all.filter((n) => { const zone = zoneOr(dataOf<'event'>(n).zone, own); return n.repeats && clock(n, zone) === clock(o, zone); });
  return all.find((n) => n.starts === o.starts && n.all_day === o.all_day) ?? repeats.findLast((n) => at(n) <= at(o)) ?? repeats[0];
}

export const homeViews: Pick<Handlers<'core', Env>, 'source.move' | 'source.back' | 'source.homes' | 'source.made' | 'source.mark' | 'source.missing' | 'source.carry' | 'moves.aside'> = {
  'source.move': move, 'source.back': back, 'source.carry': carry,
  'moves.aside': async (c) => ({ items: c.params.id === 'money' ? await asideOf(c) : [] }),
  async 'source.homes'(c) { const { results } = await c.env.DB.prepare('SELECT part, at, back, was FROM homes WHERE account = ?1 AND back IS NULL ORDER BY part').bind(c.actor.account).all<Home & { part: string }>(), was = new Map(results.map((h) => [h.part, JSON.parse(h.was) as Record<string, unknown>])), money = results.find((h) => h.part === MARKETS);
    // (and of investments, how much going back now would set aside, to be said before they press it)
    if (money) { const { aside, ...rest } = was.get(MARKETS)!, made = (await c.env.DB.prepare(`SELECT i.* ${MADE}`).bind(c.actor.account, 'money', money.at, +c.now, 0).all<Row>()).results.filter((r) => gen1For(r) === MARKETS); was.set(MARKETS, { ...rest, written: await writtenHere(c.env.DB, c.actor.account, aside as Asides | undefined, made) }); }
    return { homes: results.map((h) => ({ part: h.part, at: new Date(h.at).toISOString(), was: was.get(h.part)! })) }; },
  async 'source.made'(c) { const { results } = await c.env.DB.prepare("SELECT i.ref FROM items i WHERE i.owner = ?1 AND i.source = ?2 AND i.ref IS NOT NULL AND EXISTS (SELECT 1 FROM journal j WHERE j.item = i.id AND j.did = 'made' AND j.by <> 'connector')").bind(c.actor.account, c.query.connector).all<{ ref: string }>(); return { refs: results.map((r) => r.ref) }; },
  async 'source.mark'(c) {
    const { connector, marks } = c.body, db = c.env.DB, list = JSON.stringify(marks), set = (table: string, owner: string) => db.prepare(`UPDATE ${table} SET mark = json_set(${table}.mark, '$.u', json_extract(m.value, '$[2]')) FROM json_each(?3) m WHERE ${table}.${owner} = ?1 AND ${table}.source = ?2 AND ${table}.ref = json_extract(m.value, '$[0]') AND json_extract(${table}.mark, '$.u') = json_extract(m.value, '$[1]')`).bind(c.actor.account, connector, list);
    // (wherever it lives by now: an item that's gone back is known by its own mark again)
    await together(db, [set('came', 'account'), set('items', 'owner')]); return { ok: true };
  },
  async 'source.missing'(c) {
    const { connector: source, do: what } = c.body, db = c.env.DB, me = c.actor.account, now = +c.now;
    if (what === 'keep') { const count = await held(db, me, source); await db.prepare('UPDATE came SET settled = 1, missing = NULL WHERE account = ?1 AND source = ?2 AND missing IS NOT NULL').bind(me, source).run(); return { count }; }
    let count = 0;
    for (let turn = 0; ;) {
      const { results } = await db.prepare('SELECT * FROM came WHERE account = ?1 AND source = ?2 AND missing IS NOT NULL ORDER BY ref LIMIT 200').bind(me, source).all<Came>(); if (!results.length) return { count };
      // (one they've changed since it was held is theirs, and stays. The rest are removed because this person said so, so they're in the Bin; `came.gone` keeps going back from telling the older one)
      const rows = await findAll(db, results.map((k) => k.item)), writes = results.flatMap((k): Write[] => { const was = rows.get(k.item); if (!was || was.owner !== me || was.deleted !== null || was.version !== k.version) return []; const r: Row = { ...was, version: was.version + 1, updated: now, deleted: now, gone: null }, entry = explain(c, 'removed', was, r, sayRemoved(toItem(was, c.actor)), { by: 'connector', who: nameOf(source) }); r.because = null; return [{ was, now: r, entry }]; });
      try { await commit(db, writes, [...unmade(db, writes), db.prepare('UPDATE came SET missing = NULL, gone = max(gone, item IN (SELECT value FROM json_each(?4))) WHERE account = ?1 AND source = ?2 AND ref IN (SELECT value FROM json_each(?3))').bind(me, source, JSON.stringify(results.map((k) => k.ref)), JSON.stringify(writes.map((w) => w.now.id)))]); } catch (e) { if (!(e instanceof Stale) || turn++ >= 4) throw e; continue; }
      for (const w of writes) c.touch(w.now.space, 'items', w.now.seq); count += writes.length;
    }
  },
};
