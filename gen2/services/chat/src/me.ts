// Someone in Chat: the name they go by, their key, and what they let others see. Their name and key are identity's, and only the
// front door says them (chat.enter), so that a page can't put in a key that isn't the account's.
import { Refused, type Actor } from '@inflite/contract';
import { newId } from '@inflite/server';
import { heard, homeOf, must, peopleAround, personOf, showMe, again, here, sure, type PersonRow } from './store.ts';
import { spread } from './feed.ts';
import { arrive } from './move/arrive.ts';
import { didntGo } from './tell.ts';
import type { C, Views } from './env.ts';

/** Whoever runs InFlite, for telling them of a report. Kept when they begin, since it's identity that knows and Chat can't ask it. */
export const ownerOf = (db: D1Database) => db.prepare("SELECT v FROM facts WHERE k = 'owner'").first<string>('v');
/** Them, here from now on if they weren't. */
async function begun(db: D1Database, a: Actor, now: number): Promise<PersonRow> {
  const had = await personOf(db, a.account); if (had) return had;
  await db.prepare('INSERT INTO people (account, name, made) VALUES (?1, ?2, ?3) ON CONFLICT (account) DO NOTHING').bind(a.account, a.name, now).run(); return (await personOf(db, a.account))!;
}
/** Every chat they're in is different for everyone in it: whether they've read something shows, or doesn't. */
const SHARED = 'members a JOIN members b ON b.chat = a.chat AND b.left IS NULL WHERE a.account = ?1 AND a.left IS NULL';
const spreadChats = (db: D1Database, me: string) => [
  db.prepare(`UPDATE people SET seq = seq + (SELECT count(*) FROM ${SHARED} AND b.account = people.account) WHERE account IN (SELECT b.account FROM ${SHARED})`).bind(me),
  db.prepare(`INSERT INTO feed (account, kind, id, chat, seq) SELECT t.account, 'chat', t.chat, t.chat, p.seq - t.all_of + t.nth FROM (SELECT b.account, b.chat, count(*) OVER (PARTITION BY b.account) AS all_of, row_number() OVER (PARTITION BY b.account ORDER BY b.chat) AS nth FROM ${SHARED}) t JOIN people p ON p.account = t.account WHERE true
    ON CONFLICT (account, kind, id) DO UPDATE SET seq = excluded.seq, chat = excluded.chat`).bind(me),
];
/** And with what fades, so does whether everyone's read it: on what they wrote themselves, and what anyone wrote to them. */
const FADING = 'said s JOIN wraps w ON w.msg = s.id AND w.account = ?1 JOIN wraps y ON y.msg = s.id AND y.account = s."by" WHERE s.fade IS NOT NULL';
const spreadFading = (db: D1Database, me: string) => [
  db.prepare(`UPDATE people SET seq = seq + (SELECT count(*) FROM ${FADING} AND s."by" = people.account) WHERE account IN (SELECT s."by" FROM ${FADING})`).bind(me),
  db.prepare(`INSERT INTO feed (account, kind, id, chat, seq) SELECT t."by", 'said', t.id, t.chat, p.seq - t.all_of + t.nth FROM (SELECT s."by", s.id, s.chat, count(*) OVER (PARTITION BY s."by") AS all_of, row_number() OVER (PARTITION BY s."by" ORDER BY s."at", s.id) AS nth FROM ${FADING}) t JOIN people p ON p.account = t."by" WHERE true
    ON CONFLICT (account, kind, id) DO UPDATE SET seq = excluded.seq, chat = excluded.chat`).bind(me),
];
/** A note in each of these groups that their key's another, which is a change to its list. All at once however many there are: one by one, a hundred
 *  groups would be more than the database does for one call. Told to everyone in each: the note, then the group. */
const rekeyed = (db: D1Database, me: string, groups: { id: string; list: number }[], now: number) => {
  const all = JSON.stringify(groups.map((g) => ({ chat: g.id, msg: newId('msg'), n: g.list + 1 }))), EACH = "json_each(?1) g JOIN chats c ON c.id = g.value ->> 'chat'", WHO = "json_each(?1) g JOIN members m ON m.chat = g.value ->> 'chat' AND m.left IS NULL";
  return groups.length ? [
    must(db, `SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM ${EACH} WHERE c.list + 1 <> g.value ->> 'n')`, all), db.prepare("UPDATE chats SET list = list + 1, last = max(?2, last + 1) WHERE id IN (SELECT value ->> 'chat' FROM json_each(?1))").bind(all, now),
    db.prepare(`INSERT INTO said (id, chat, "by", "at", form, size, hash, note) SELECT g.value ->> 'msg', c.id, ?2, c.last, 2, 0, '', json_object('is', 'key', 'n', c.list) FROM ${EACH}`).bind(all, me),
    db.prepare(`UPDATE people SET seq = seq + 2 * (SELECT count(*) FROM ${WHO} AND m.account = people.account) WHERE account IN (SELECT m.account FROM ${WHO})`).bind(all),
    db.prepare(`INSERT INTO feed (account, kind, id, chat, seq) SELECT t.account, t.kind, t.id, t.chat, p.seq - t.all_of + t.nth FROM (SELECT m.account, k.value AS kind, CASE k.value WHEN 'said' THEN g.value ->> 'msg' ELSE m.chat END AS id, m.chat, count(*) OVER (PARTITION BY m.account) AS all_of, row_number() OVER (PARTITION BY m.account ORDER BY g.key, k.key) AS nth
      FROM ${WHO} JOIN json_each('["said","chat"]') k) t JOIN people p ON p.account = t.account WHERE true ON CONFLICT (account, kind, id) DO UPDATE SET seq = excluded.seq, chat = excluded.chat`).bind(all),
  ] : [];
};
/** Nobody but them goes by it. ?1 is whose it would be, ?2 the name. */
const FREE = 'NOT EXISTS (SELECT 1 FROM people WHERE handle = ?2 AND account <> ?1)';

export const meViews: Views<'chat.start' | 'chat.set' | 'chat.enter'> = {
  async 'chat.start'(c: C<'chat.start'>) {
    const db = c.env.DB, a = c.actor, [{ home }, p] = await Promise.all([homeOf(db), begun(db, a, c.now.getTime())]);
    if (a.role === 'owner' && await ownerOf(db) !== a.account) await db.prepare("INSERT INTO facts (k, v) VALUES ('owner', ?1) ON CONFLICT (k) DO UPDATE SET v = excluded.v").bind(a.account).run();
    // (it's what InFlite 2 does as it's opened, so they've come: until now they may only have been brought. After everyone's moved, those they talk with hear so)
    const now = c.now.getTime(), around = p.seen === null && p.gen1 && home === 'here' ? await peopleAround(db, a.account) : []; if (p.seen === null && await sure(db, [must(db, 'SELECT 1 FROM people WHERE account = ?1 AND seen IS NULL', a.account), db.prepare('UPDATE people SET seen = ?2 WHERE account = ?1').bind(a.account, now), ...(around.length ? spread(db, 'person', a.account, null, { accounts: around }) : [])])) heard(c, around);
    return { home, me: showMe(p) };
  },
  async 'chat.set'(c: C<'chat.set'>) {
    const db = c.env.DB, me = c.actor.account, b = c.body, bit = (v: boolean | undefined) => v === undefined ? null : Number(v);
    return again(db, async () => {
      const was = await begun(db, c.actor, c.now.getTime()), is = { handle: b.handle ?? was.handle, receipts: bit(b.receipts) ?? was.receipts, about: bit(b.about) ?? was.about }, seen = is.handle !== was.handle || is.about !== was.about, reads = is.receipts !== was.receipts;
      const around = seen || reads ? await peopleAround(db, me) : [];
      const ok = await sure(db, [
        here(db), must(db, 'SELECT 1 FROM people WHERE account = ?1 AND handle IS ?2 AND receipts = ?3 AND about = ?4', me, was.handle, was.receipts, was.about), is.handle ? must(db, `SELECT 1 WHERE ${FREE}`, me, is.handle) : null,
        db.prepare('UPDATE people SET handle = ?2, receipts = ?3, hid = CASE WHEN ?3 THEN NULL WHEN receipts THEN ?7 ELSE hid END, about = ?4, typing = coalesce(?5, typing), notices = json_patch(notices, ?6) WHERE account = ?1').bind(me, is.handle, is.receipts, is.about, bit(b.typing), JSON.stringify(b.notices ?? {}), c.now.getTime()),
        ...spread(db, 'me', '', null, { accounts: [me] }), ...(seen && around.length ? [...spread(db, 'person', me, null, { accounts: around }), ...(is.about !== was.about ? spread(db, 'person', around, null, { accounts: [me] }) : [])] : []), ...(reads ? [...spreadChats(db, me), ...spreadFading(db, me)] : []),
      ]);
      if (!ok) { if (b.handle && !await db.prepare(`SELECT 1 AS x WHERE ${FREE}`).bind(me, b.handle).first()) throw new Refused('cannot', 'Someone else goes by that name. Try another.', { field: 'handle' }); return null; }
      heard(c, [me, ...around]); return showMe((await personOf(db, me))!);
    });
  },
  async 'chat.enter'(c: C<'chat.enter'>) {
    const db = c.env.DB, me = c.actor.account, b = c.body, now = c.now.getTime(), { home, been } = await homeOf(db);
    // (what their friends have had of them so far, copied from the older InFlite, is theirs now. An id that's still somebody else's after that isn't)
    const told = b.gen1 ? await arrive(db, b.gen1, me, now) : null, came = told !== null, gen1 = b.gen1 && !await db.prepare('SELECT 1 AS x FROM people WHERE gen1 = ?1 AND account <> ?2').bind(b.gen1, me).first() ? b.gen1 : null; heard(c, told ?? []);
    for (let i = 0; i < 4; i++) {
      const was = await personOf(db, me), given = b.handle?.trim() || null, free = given && !was?.handle ? !!await db.prepare(`SELECT 1 AS x WHERE ${FREE}`).bind(me, given).first() : false;
      const is = { name: b.name, key: b.key ?? was?.key ?? null, kem: b.key ? b.kem ?? null : was?.kem ?? null, handle: was?.handle ?? (free ? given : null), gen1: was?.gen1 ?? gen1 };
      if (!was) { const r = await db.prepare('INSERT INTO people (account, name, handle, "key", gen1, made, kem) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) ON CONFLICT DO NOTHING').bind(me, is.name, is.handle, is.key, is.gen1, now, is.kem).run(); if (r.meta.changes) { heard(c, [me]); return { changed: true }; } continue; }
      if ((['name', 'key', 'kem', 'handle', 'gen1'] as const).every((k) => is[k] === was[k])) return { changed: came };
      // Another key in place of one that people have: it's a change to the list of each group they're in, which is taken once somebody's agreed to it.
      // And what's waiting to go to them was locked for the one before, so whoever wrote it is asked.
      const other = !!was.key && is.key !== was.key, around = await peopleAround(db, me);
      const groups = other && been ? (await db.prepare("SELECT c.id, c.list FROM members m JOIN chats c ON c.id = m.chat WHERE m.account = ?1 AND m.left IS NULL AND c.kind = 'group' ORDER BY c.id").bind(me).all<{ id: string; list: number }>()).results : [];
      const waiting = other ? (await db.prepare(`SELECT l.id, l.chat, l."by", c.kind FROM later l JOIN chats c ON c.id = l.chat WHERE l."by" <> ?1 AND l.stuck IS NULL AND EXISTS (SELECT 1 FROM json_each(l.wraps) w WHERE w.key = ?1) ORDER BY l.id`).bind(me).all<{ id: string; chat: string; by: string; kind: 'pair' | 'group' }>()).results : [], writers = [...new Set(waiting.map((l) => l.by))];
      const ok = await sure(db, [
        must(db, 'SELECT 1 FROM people WHERE account = ?1 AND name = ?2 AND "key" IS ?3 AND handle IS ?4 AND gen1 IS ?5 AND kem IS ?6', me, was.name, was.key, was.handle, was.gen1, was.kem), is.handle ? must(db, `SELECT 1 WHERE ${FREE}`, me, is.handle) : null,
        db.prepare('UPDATE people SET name = ?2, "key" = ?3, handle = ?4, gen1 = ?5, kem = ?6 WHERE account = ?1').bind(me, is.name, is.key, is.handle, is.gen1, is.kem), ...spread(db, 'me', '', null, { accounts: [me] }), ...(around.length ? spread(db, 'person', me, null, { accounts: around }) : []),
        ...rekeyed(db, me, groups, now),
        waiting.length ? db.prepare("UPDATE later SET stuck = 'keys' WHERE id IN (SELECT value FROM json_each(?1))").bind(JSON.stringify(waiting.map((l) => l.id))) : null, ...writers.flatMap((w) => spread(db, 'later', waiting.filter((l) => l.by === w).map((l) => l.id), null, { accounts: [w] })),
      ]);
      if (!ok) continue; heard(c, [me, ...around, ...writers]);
      if (home === 'here') for (const l of waiting.filter((x, n) => waiting.findIndex((y) => y.by === x.by && y.chat === x.chat) === n)) c.tell(didntGo(l.by, { id: l.chat, kind: l.kind })); return { changed: true };
    }
    throw new Refused('busy');
  },
};
