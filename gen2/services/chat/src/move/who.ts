// Who's there: the people someone knows in the older Chat, and how they stand with each other. Written only where it differs from
// what's here, so that asking every ten minutes tells nobody's devices anything unless something happened.
import { hashText } from '@inflite/server';
import { drop, spread } from '../feed.ts';
import { ALWAYS_QUIET, isOld, leave, must, note, otherOf, pairKey, sure, tie, type ChatRec, type MemberRow } from '../store.ts';
import type { Env } from '../env.ts';
import { oldId } from './arrive.ts';
import type { OldChat, OldPerson, OldSync } from './old.ts';
import type { Facts, Place } from './place.ts';

type Statement = D1PreparedStatement;
/** What a run has with it. `late`: its time's up. `heard`: whose devices to tell. */
export interface Work { env: Env; actor: import('@inflite/contract').Actor; me: string; gen1: string; facts: Facts; place: Place; now(): number; late(): boolean; heard: Set<string> }
/** Something else was written meanwhile, by someone else's run or their coming across: look again and do it afresh. */
export class Again extends Error { constructor() { super('written meanwhile'); this.name = 'Again'; } }
export async function afresh<T>(f: () => Promise<T>): Promise<T> {
  for (let tries = 1; ; tries++) try { return await f(); } catch (e) { if (tries > 4 || !(e instanceof Again || /UNIQUE constraint failed/.test(String(e)))) throw e; }
}
export const write = async (db: D1Database, all: (Statement | null | false)[]) => { if (!await sure(db, all)) throw new Again(); };
/** An id made of what a thing is, so that everyone who brings it makes the same one. */
export const madeOf = async (prefix: string, ...what: (string | number)[]) => `${prefix}_${(await hashText(what.join(' '))).slice(0, 26)}`;
export const pairId = (a: string, b: string) => madeOf('cht', ...[a, b].sort());
export const askId = (by: string, to: string) => madeOf('ask', by, to);
/** In a batch: these are still who they were when it was put together, and chats still live where they did. */
export const same = (db: D1Database, who: Map<string, string>, f: Facts): Statement[] => [
  must(db, 'SELECT 1 WHERE (SELECT count(*) FROM json_each(?1) j JOIN people p ON p.gen1 = j.key AND p.account = j.value) = ?2', JSON.stringify(Object.fromEntries(who)), who.size),
  must(db, "SELECT 1 WHERE (SELECT v FROM facts WHERE k = 'home') = ?1 AND (SELECT v FROM facts WHERE k = 'been') = ?2", f.home, f.been ? '1' : '0'),
];

/** Each of these has a row here, under the account they have or their old id: which it is, by that. */
export async function acquaint(db: D1Database, list: OldPerson[], f: Facts, now: number): Promise<Map<string, string>> {
  const by = new Map<string, OldPerson>(); for (const p of list) { const had = by.get(p.id); by.set(p.id, had ? { id: p.id, name: had.name ?? p.name, handle: had.handle ?? p.handle, key: had.key ?? p.key } : p); }
  if (!by.size) return new Map();
  return afresh(async () => {
    const [a, b] = await db.batch([db.prepare('SELECT account, gen1, name, handle, "key" FROM people WHERE gen1 IN (SELECT value FROM json_each(?1))').bind(JSON.stringify([...by.keys()])),
      db.prepare('SELECT account, handle FROM people WHERE handle IN (SELECT value FROM json_each(?1))').bind(JSON.stringify([...by.values()].flatMap((p) => p.handle ?? [])))]);
    const rows = new Map((a!.results as { account: string; gen1: string; name: string; handle: string | null; key: string | null }[]).map((r) => [r.gen1, r])), taken = new Map((b!.results as { account: string; handle: string }[]).map((r) => [r.handle.toLowerCase(), r.account]));
    const who = new Map([...by.keys()].map((id) => [id, rows.get(id)?.account ?? oldId(id)])), freed: string[] = [], fresh: object[] = [], changed: { account: string; name: string; handle: string | null; key: string | null; locked: boolean }[] = [];
    for (const p of by.values()) {
      const account = who.get(p.id)!, r = rows.get(p.id), holder = p.handle ? taken.get(p.handle.toLowerCase()) : undefined;
      // (someone here has that name: it's theirs. Someone there who used to have it has another by now)
      const handle = holder && holder !== account ? isOld(holder) ? (freed.push(holder), p.handle) : null : p.handle;
      if (!r) fresh.push({ account, gen1: p.id, name: p.name ?? p.handle ?? 'Someone', handle, key: p.key });
      // (what someone who's come across is called, and their key, is for them to say here)
      else if (!isOld(account)) { if (r.key === null && p.key) changed.push({ account, name: r.name, handle: r.handle, key: p.key, locked: false }); }
      else if (p.name && p.name !== r.name || handle && handle !== r.handle || p.key && p.key !== r.key) changed.push({ account, name: p.name ?? r.name, handle: handle ?? r.handle, key: p.key ?? r.key, locked: !!r.key && !!p.key && p.key !== r.key });
    }
    if (!fresh.length && !changed.length) return who;
    const near = changed.length ? (await db.prepare('SELECT DISTINCT m.account AS about, o.account FROM members m JOIN members o ON o.chat = m.chat AND o.account <> m.account WHERE m.account IN (SELECT value FROM json_each(?1))').bind(JSON.stringify(changed.map((c) => c.account))).all<{ about: string; account: string }>()).results : [];
    // (another key, in groups that keep a list of their own: the list says so, as it does for anyone's)
    const lists = f.been && changed.some((c) => c.locked) ? (await db.prepare("SELECT m.account, c.id, c.list FROM members m JOIN chats c ON c.id = m.chat WHERE c.kind = 'group' AND c.list > 0 AND m.left IS NULL AND m.account IN (SELECT value FROM json_each(?1))").bind(JSON.stringify(changed.filter((c) => c.locked).map((c) => c.account))).all<{ account: string; id: string; list: number }>()).results : [];
    await write(db, [
      freed.length ? db.prepare('UPDATE people SET handle = NULL WHERE account IN (SELECT value FROM json_each(?1))').bind(JSON.stringify(freed)) : null,
      fresh.length ? db.prepare(`INSERT INTO people (account, gen1, name, handle, "key", made) SELECT value->>'account', value->>'gen1', value->>'name', value->>'handle', value->>'key', ?2 FROM json_each(?1)`).bind(JSON.stringify(fresh), now) : null,
      changed.length ? db.prepare(`UPDATE people SET name = j.value->>'name', handle = j.value->>'handle', "key" = j.value->>'key' FROM json_each(?1) j WHERE people.account = j.value->>'account'`).bind(JSON.stringify(changed)) : null,
      ...changed.flatMap((c) => spread(db, 'person', c.account, null, { accounts: near.filter((n) => n.about === c.account).map((n) => n.account) })),
      // (two in one group with another key each: the list goes on by one for each of them)
      ...lists.map((l, i) => ({ ...l, list: l.list + lists.slice(0, i).filter((x) => x.id === l.id).length })).flatMap((l) => [must(db, 'SELECT 1 FROM chats WHERE id = ?1 AND list = ?2', l.id, l.list), db.prepare('UPDATE chats SET list = list + 1 WHERE id = ?1').bind(l.id), ...note(db, l.id, l.account, { is: 'key', n: l.list + 1 }, now), ...spread(db, 'chat', l.id, l.id, { chat: l.id })]),
    ]);
    return who;
  });
}

type Pair = ChatRec & { mine: number | null };
/** Friends, who's asked whom, blocks, and groups they've left there. Until chats have lived here, the older Chat says. After that only something new
 *  there counts: a friend made, someone asking, a block. */
export async function meet(w: Work, s: OldSync): Promise<Map<string, string>> {
  const { DB: db } = w.env, { me, gen1, facts: f, place } = w, now = w.now();
  // (what's known of someone is most where they're a friend or in a group, so that comes first)
  const who = await acquaint(db, [...s.friends, ...s.chats.flatMap((c) => c.people), ...s.asking, ...s.blocked, ...s.asked, s.me], f, now), of = (id: string) => who.get(id)!;
  await afresh(async () => {
    const [a, b, c, d, g] = await db.batch([
      db.prepare("SELECT c.* FROM members m JOIN chats c ON c.id = m.chat WHERE m.account = ?1 AND c.kind = 'pair'").bind(me), db.prepare('SELECT who FROM blocks WHERE "by" = ?1').bind(me), db.prepare('SELECT id, "by", "to" FROM asks WHERE "by" = ?1 OR "to" = ?1').bind(me),
      db.prepare('SELECT "by", who, what FROM to_gen1 WHERE "by" = ?1 OR who = ?1').bind(me), db.prepare("SELECT c.id, c.was FROM members m JOIN chats c ON c.id = m.chat WHERE m.account = ?1 AND m.left IS NULL AND c.kind = 'group' AND c.was IS NOT NULL").bind(me),
    ]);
    const pairs = new Map((a!.results as unknown as Pair[]).map((x) => [otherOf(x.pair, me), x])), blocks = new Set((b!.results as { who: string }[]).map((x) => x.who)), asks = c!.results as { id: string; by: string; to: string }[], owed = d!.results as { by: string; who: string; what: string }[];
    const waits = (other: string, ...what: string[]) => owed.some((o) => (o.by === other || o.who === other) && what.includes(o.what)), units: Statement[][] = [], friends = new Set(s.friends.map((p) => p.id)), blocked = new Set(s.blocked.map((p) => p.id));
    const both = (other: string) => ({ accounts: [me, other] }), told = (...all: string[]) => { for (const x of all) w.heard.add(x); };

    for (const p of s.friends) {
      const other = of(p.id), had = pairs.get(other), fades = s.chats.find((x) => x.kind === 'pair' && x.id === p.id)?.fades ?? null, by = fades?.by ? who.get(fades.by) ?? null : null;
      if (!had) {
        const id = await pairId(gen1, p.id); told(me, other);
        units.push([
          db.prepare("INSERT INTO chats (id, kind, pair, fade, fade_by, made, last) VALUES (?1, 'pair', ?2, ?3, ?4, ?5, 0)").bind(id, pairKey(me, other), fades?.days ?? null, by, now),
          db.prepare('INSERT INTO members (chat, account, joined, "read") SELECT ?1, value, ?3, 0 FROM json_each(?2)').bind(id, JSON.stringify([me, other]), now), ...spread(db, 'chat', id, id, both(other)), ...spread(db, 'person', other, null, { accounts: [me] }), ...spread(db, 'person', me, null, { accounts: [other] }), ...tie(db, me, other, now),
        ]);
        continue;
      }
      // (ended here and not yet there, it stays ended. Friends again there since, and it's taken up again)
      const again = had.ended !== null && !waits(other, 'end', 'block') && (!f.been || !place.friends.includes(p.id)), fade = !f.been && (had.fade !== (fades?.days ?? null) || had.fade_by !== by);
      if (again || fade) { told(me, other); units.push([db.prepare('UPDATE chats SET ended = CASE WHEN ?2 THEN NULL ELSE ended END, fade = CASE WHEN ?3 THEN ?4 ELSE fade END, fade_by = CASE WHEN ?3 THEN ?5 ELSE fade_by END WHERE id = ?1').bind(had.id, again ? 1 : 0, fade ? 1 : 0, fades?.days ?? null, by), ...spread(db, 'chat', had.id, had.id, both(other)), ...tie(db, me, other, now)]); }
    }
    if (!f.been) for (const id of place.friends) {
      const other = who.get(id) ?? (await db.prepare('SELECT account FROM people WHERE gen1 = ?1').bind(id).first<string>('account')), had = other && !friends.has(id) ? pairs.get(other) : undefined;
      if (had && had.ended === null) { told(me, other!); units.push([db.prepare('UPDATE chats SET ended = ?2 WHERE id = ?1').bind(had.id, now), ...spread(db, 'chat', had.id, had.id, both(other!)), ...tie(db, me, other!, now)]); }
    }
    const seen = (other: string) => { const had = pairs.get(other); return had ? spread(db, 'chat', had.id, had.id, both(other)) : []; };
    for (const p of s.blocked) { const other = of(p.id); if (!blocks.has(other) && !waits(other, 'unblock')) { told(me, other); units.push([db.prepare('INSERT INTO blocks ("by", who, "at") VALUES (?1, ?2, ?3) ON CONFLICT DO NOTHING').bind(me, other, now), ...seen(other), ...tie(db, me, other, now)]); } }
    if (!f.been) for (const id of place.blocked) if (!blocked.has(id)) { const other = await db.prepare('SELECT account FROM people WHERE gen1 = ?1').bind(id).first<string>('account'); if (other && blocks.has(other) && !waits(other, 'block')) { told(me, other); units.push([db.prepare('DELETE FROM blocks WHERE "by" = ?1 AND who = ?2').bind(me, other), ...seen(other), ...tie(db, me, other, now)]); } }

    const wanted = [...s.asking.map((p) => ({ k: `in ${p.id}`, by: p.id, to: gen1 })), ...s.asked.map((p) => ({ k: `out ${p.id}`, by: gen1, to: p.id }))];
    for (const x of wanted) {
      const by = of(x.by), to = of(x.to), other = by === me ? to : by;
      // (answered here already, whichever way: it isn't asked again because the older Chat never heard)
      if (place.asks.includes(x.k) || asks.some((q) => q.by === by && q.to === to) || pairs.get(other)?.ended === null || friends.has(other === by ? x.by : x.to)) continue;
      const id = await askId(x.by, x.to); told(me, other); units.push([db.prepare('INSERT INTO asks (id, "by", "to", "at") VALUES (?1, ?2, ?3, ?4) ON CONFLICT DO NOTHING').bind(id, by, to, now), ...spread(db, 'ask', id, null, both(other))]);
    }
    for (const q of asks) {
      const other = q.by === me ? q.to : q.by, id = [...who].find(([, x]) => x === other)?.[0], k = place.asks.find((x) => id ? x.endsWith(` ${id}`) && x.startsWith(q.by === me ? 'out' : 'in') : false), gone = k && !wanted.some((x) => x.k === k);
      if (id && friends.has(id) || gone && q.id === await askId(...(q.by === me ? [gen1, id!] : [id!, gen1]) as [string, string])) { told(me, other); units.push([...drop(db, 'ask', q.id, null, both(other), now), db.prepare('DELETE FROM asks WHERE id = ?1').bind(q.id)]); }
    }
    if (!f.been) { const now2 = new Set(s.chats.filter((x) => x.kind === 'group').map((x) => x.id)); for (const x of g!.results as { id: string; was: string }[]) if (!now2.has(x.was)) { told(me); units.push([...spread(db, 'chat', x.id, x.id, { chat: x.id }), leave(db, x.id, me)]); } }
    for (let i = 0; i < units.length; i += 12) await write(db, [...same(db, who, f), ...units.slice(i, i + 12).flat()]);
  });
  place.friends = s.friends.map((p) => p.id); place.blocked = s.blocked.map((p) => p.id); place.asks = [...s.asking.map((p) => `in ${p.id}`), ...s.asked.map((p) => `out ${p.id}`)];
  return who;
}

/** What a group is called, who's in it and since when, as the older Chat has it: only until chats have lived here, and for one that's new here.
 *  `at`: where in the chat someone's coming or going has its place. `late`: put in it there since everyone moved, so not in it here. */
export function gather(db: D1Database, id: string, chat: OldChat, had: ChatRec | null, rows: MemberRow[], who: Map<string, string>, me: string, f: Facts, at: { came: Map<string, number>; went: Map<string, number>; wrote: Map<string, number>; late: Set<string> }, now: number): Statement[] {
  const of = (x: string) => who.get(x)!, there = chat.people.filter((p) => !at.late.has(p.id)), first = there.find((p) => p.by === p.id) ?? there[0], fade = chat.fades?.days ?? null, by = chat.fades?.by ? who.get(chat.fades.by) ?? null : null, out: Statement[] = [];
  const since = (x: string) => at.came.get(x) ?? chat.made;
  if (!had) out.push(db.prepare("INSERT INTO chats (id, kind, name, runs, fade, fade_by, was, made, last) VALUES (?1, 'group', ?2, ?3, ?4, ?5, ?6, ?7, 0)").bind(id, chat.name, first ? of(first.id) : null, fade, by, chat.id, chat.made));
  if (had && !f.been) {
    const runs = had.runs && there.some((p) => of(p.id) === had.runs) ? had.runs : first ? of(first.id) : null;
    if (had.name !== chat.name || had.fade !== fade || had.fade_by !== by || had.runs !== runs) out.push(db.prepare('UPDATE chats SET name = ?2, fade = ?3, fade_by = ?4, runs = ?5 WHERE id = ?1').bind(id, chat.name, fade, by, runs));
  }
  const mine = new Map(rows.map((r) => [r.account, r])), now2 = new Set(there.map((p) => of(p.id))), ours = !had || !f.been;
  const come = !ours ? [] : there.filter((p) => { const r = mine.get(of(p.id)); return !r || r.left !== null; }).map((p) => ({ account: of(p.id), joined: since(p.id), left: null, name: null }));
  // (whoever wrote there and has left since: what they said has a name to it, and they're out of it)
  const gone = [...at.wrote].filter(([x]) => !(ours && now2.has(of(x))) && !mine.has(of(x))).map(([x, last]) => ({ account: of(x), joined: Math.min(since(x), last), left: Math.max(last, at.went.get(x) ?? 0), name: chat.name }));
  const left = !ours ? [] : rows.filter((r) => r.left === null && !now2.has(r.account)).map((r) => { const x = [...who].find(([, a]) => a === r.account)?.[0]; return { account: r.account, joined: r.joined, left: Math.max(r.joined, (x ? at.went.get(x) : null) ?? now), name: chat.name }; });
  if (come.length || gone.length || left.length) out.push(db.prepare(`INSERT INTO members (chat, account, joined, left, name, "read") SELECT ?1, value->>'account', value->>'joined', value->>'left', value->>'name', 0 FROM json_each(?2) WHERE true ON CONFLICT (chat, account) DO UPDATE SET joined = excluded.joined, left = excluded.left, name = excluded.name`).bind(id, JSON.stringify([...come, ...gone, ...left])));
  const quiet = mine.get(me)?.quiet ?? null; if (ours && (chat.quiet ? quiet === null : quiet === ALWAYS_QUIET)) out.push(db.prepare('UPDATE members SET quiet = ?3 WHERE chat = ?1 AND account = ?2').bind(id, me, chat.quiet ? ALWAYS_QUIET : null));
  return out;
}
