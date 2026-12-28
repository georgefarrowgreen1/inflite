// One chat, brought across: what was said, the marks on it, its files, and in a group who came and went. Everything has an id made
// from its old one, so it can be done again from the start at any time, by either of two people, and only what's missing is written.
import type { ChatNote, ChatWas } from '@inflite/contract';
import { b64u, hashText } from '@inflite/server';
import { DAY, KEEPS, MIN, keyOf } from '../env.ts';
import { markId, spread } from '../feed.ts';
import { filled, isOld, must, pairKey, parsed, type ChatRec, type MemberRow } from '../store.ts';
import { HELD_AT, photo, talk, type OldChat, type OldMark, type OldSaid } from './old.ts';
import { plus, type Apart, type Tally } from './place.ts';
import { Again, acquaint, afresh, gather, madeOf, same, write, type Work } from './who.ts';

type Statement = D1PreparedStatement;
/** Something here has the id of something there, and other words. Neither is lost: everything stops, and someone's told. */
export class Differs extends Error { constructor() { super('other words under the same id'); this.name = 'Differs'; } }
/** `held`: a device brought it, and the older Chat hasn't said it's so (held.ts). */
export type Was = ChatWas & { held?: 1 };
/** How something from there is opened. A group's own key to it is the wrap. */
export const wasOf = (type: 'msg' | 'react', id: string, from: string, at: number, to: { to: string } | { group: string }, landed = at): Was => ({ id, from, ...to, type, sentAt: at, ...(landed > at ? { landed } : {}) });
/** The older Chat lets go of everything thirty days after it arrived, or in a group after it was sent. What's past that by its clock may be there for some minutes yet, and isn't brought or counted. */
const past = (m: OldSaid, group: boolean, now: number) => !m.air && (group ? m.sent : m.landed) <= now - KEEPS;
export const idOf = { said: (id: string) => `msg_${id}`, mark: (id: string) => `mrk_${id}`, file: (id: string) => `cfl_${id}`, group: (id: string) => `cht_${id}` };

interface Had { id: string; chat: string; at: number; form: number; hash: string; back: number | null; edited: number | null; held: number | null; by: string; size: number; wfrom?: string | null; wto?: string | null }
interface HadMark { msg: string; by: string; id: string; form: number; at: number; body: string; wraps: string; held: number | null }
interface Put { id: string; by: string; at: number; body: string | null; hash: string; size: number; fade: number | null; was: string | null; note: string | null; to: { account: string; box: string; read: number | null }[]; news: string[] }
type FileRowOf = { id: string; by: string; msg: string; size: number; hash: string; once: number; at: number; gone: number | null };

/** The next free place in a chat from here on: no two things have the same. */
export const placer = (used: Set<number>) => (from: number) => { let at = Math.floor(from); while (used.has(at)) at++; used.add(at); return at; };
/** In turns that fit in one statement's value (D1 takes two megabytes). */
export function* turns<T>(all: T[], size: (x: T) => number, most = 500_000, many = 100) { let part: T[] = [], n = 0; for (const x of all) { const s = size(x) + 400; if (part.length && (n + s > most || part.length >= many)) { yield part; part = []; n = 0; } part.push(x); n += s; } if (part.length) yield part; }
/** Rows of `said` with their wraps, and what they take counted, only where they aren't here yet. */
export const insert = (db: D1Database, chat: string, all: Omit<Put, 'news'>[]): Statement[] => {
  const rows = JSON.stringify(all.map(({ to: _, ...r }) => r)), wraps = JSON.stringify(all.flatMap((r) => r.to.map((t) => ({ msg: r.id, ...t }))));
  return [
    db.prepare(`INSERT INTO room (account, words) SELECT j.value->>'by', sum(j.value->>'size') FROM json_each(?1) j WHERE NOT EXISTS (SELECT 1 FROM said s WHERE s.id = j.value->>'id') GROUP BY 1 HAVING sum(j.value->>'size') > 0 ON CONFLICT (account) DO UPDATE SET words = words + excluded.words`).bind(rows),
    db.prepare(`INSERT INTO said (id, chat, "by", "at", form, body, size, hash, fade, was, note) SELECT j.value->>'id', ?2, j.value->>'by', j.value->>'at', 1, j.value->>'body', j.value->>'size', j.value->>'hash', j.value->>'fade', j.value->>'was', j.value->>'note' FROM json_each(?1) j WHERE true ON CONFLICT (id) DO NOTHING`).bind(rows, chat),
    db.prepare(`INSERT INTO wraps (msg, account, box, read_on) SELECT j.value->>'msg', j.value->>'account', j.value->>'box', j.value->>'read' FROM json_each(?1) j WHERE true ON CONFLICT (msg, account) DO NOTHING`).bind(wraps),
    db.prepare('UPDATE chats SET last = max(last, ?2) WHERE id = ?1').bind(chat, Math.max(...all.map((r) => r.at))),
  ];
};
const insertFiles = (db: D1Database, chat: string, all: FileRowOf[]): Statement[] => { const rows = JSON.stringify(all); return [
  db.prepare(`INSERT INTO room (account, files) SELECT j.value->>'by', sum(j.value->>'size') FROM json_each(?1) j WHERE j.value->>'gone' IS NULL AND NOT EXISTS (SELECT 1 FROM files f WHERE f.id = j.value->>'id') GROUP BY 1 HAVING count(*) > 0 ON CONFLICT (account) DO UPDATE SET files = files + excluded.files`).bind(rows),
  db.prepare(`INSERT INTO files (id, chat, "by", msg, size, hash, once, form, "at", gone) SELECT j.value->>'id', ?2, j.value->>'by', j.value->>'msg', j.value->>'size', j.value->>'hash', j.value->>'once', 1, j.value->>'at', j.value->>'gone' FROM json_each(?1) j WHERE true ON CONFLICT (id) DO NOTHING`).bind(rows, chat),
]; };
const NOTES: Record<string, ChatNote['is']> = { create: 'joined', add: 'joined', leave: 'left', rename: 'named', vanish: 'fades' };
const least = (all: number[]) => all.reduce((a, b) => Math.min(a, b), Infinity), most = (all: number[]) => all.reduce((a, b) => Math.max(a, b), 0);

/** What was said here, and put back in the older Chat while everyone was there (app/src/chat/back.ts), has the same id, so it's here already, and its files are. There, one message takes one file: `part`
 *  is one of the others, which went by itself under the file's id. */
async function wentBack(db: D1Database, all: OldSaid[]): Promise<Map<string, 'whole' | 'part'>> {
  const ids = JSON.stringify(all.map((m) => m.id)), [s, f] = await db.batch([db.prepare("SELECT substr(id, 5) AS id FROM said WHERE form <> 1 AND id IN (SELECT 'msg_' || value FROM json_each(?1))").bind(ids), db.prepare("SELECT substr(id, 5) AS id FROM files WHERE form <> 1 AND msg IS NOT NULL AND id IN (SELECT 'cfl_' || value FROM json_each(?1))").bind(ids)]);
  return new Map([...(f!.results as { id: string }[]).map((r) => [r.id, 'part'] as const), ...(s!.results as { id: string }[]).map((r) => [r.id, 'whole'] as const)]);
}

/** Brings what's missing, and counts what there is on each side. Null: its time's up before it's all here, and the next run goes on. */
export async function bringTalk(w: Work, chat: OldChat, key: string): Promise<Tally | null> {
  const { env, me, gen1, facts: f } = w, db = env.DB, group = chat.kind === 'group', t = await talk(env, w.actor, gen1, chat), prev = !!w.place.chats[key], first = f.been ? f.first : null;
  const tally = (more: Partial<Tally> = {}): Tally => ({ mark: chat.mark, run: w.place.run, there: { messages: 0, marks: 0, files: 0, unread: 0 }, here: { messages: 0, marks: 0, files: 0, unread: 0 }, apart: {}, missing: 0, ...more });
  const nobody = (id: string) => ({ id, name: null, handle: null, key: null });
  const all2 = [...(group ? chat.people : [nobody(chat.id)]), ...t.events.flatMap((e) => [e.by, ...(e.who ? [e.who] : [])]), nobody(gen1), ...t.said.map((m) => nobody(m.from)), ...t.marks.map((k) => nobody(k.from))]; let who = new Map<string, string>(), other: string | null = null; const of = (x: string) => who.get(x)!;
  const from0 = w.now(), ours = await wentBack(db, t.said), said = t.said.filter((m) => !m.lost && !past(m, group, from0) && ours.get(m.id) !== 'part').map((m) => ours.has(m.id) ? { ...m, file: 'none' as const } : m), byId = new Map(said.map((m) => [m.id, m])), hashes = new Map(await Promise.all(said.map(async (m) => [m.id, m.body === null ? '' : await hashText(m.body)] as const)));
  const marks = t.marks.filter((k) => byId.has(k.msg)), ids = JSON.stringify(said.map((m) => idOf.said(m.id))), files = JSON.stringify(said.filter((m) => m.file !== 'none').map((m) => idOf.file(m.id)));
  const events = await Promise.all(t.events.filter((e) => Object.hasOwn(NOTES, e.kind) && e.at > from0 - KEEPS && !(first !== null && e.at > first)).map(async (e) => ({ e, id: await madeOf('msg', chat.id, e.at, e.kind, e.by.id, e.who?.id ?? e.name ?? '') })));
  const eventIds = JSON.stringify(events.map((e) => e.id)), from = least([...said.map((m) => m.sent), ...events.map((x) => x.e.at)]), to = most([...said.map((m) => m.landed), ...events.map((x) => x.e.at)]) + MIN;

  let id = '', outside: (m: { from: string; at: number }) => boolean = () => false, gone = new Set<string>(), letGo = new Set<string>();
  /** Tells whoever it's for of these, but not someone who's let go of one: hearing of it again would be having it again. */
  const tellOf = (ids2: string[], kind: 'said' | 'mark' = 'said', all: string[] = group ? [me] : [me, other!]): Statement[] => { const by = new Map<string, string[]>(); for (const x of ids2) { const whom = all.filter((a) => !letGo.has(`${x.split(' ')[0]} ${a}`)).join(' '); if (whom) by.set(whom, [...by.get(whom) ?? [], x]); } return [...by].flatMap(([whom, x]) => spread(db, kind, x, id, { accounts: whom.split(' ') })); };
  const wrote = await afresh(async () => {
    who = await acquaint(db, all2, f, w.now()); other = group ? null : of(chat.id);
    const [cr] = await db.batch([group ? db.prepare('SELECT * FROM chats WHERE was = ?1').bind(chat.id) : db.prepare('SELECT * FROM chats WHERE pair = ?1').bind(pairKey(me, other!))]), had = cr!.results[0] as unknown as ChatRec | undefined;
    // (a group begun in the older Chat after everyone moved has no list anybody here made, so it isn't one here)
    if (!had && (!group || first !== null && chat.made > first)) { if (!group) throw new Again(); return false; }
    id = had?.id ?? idOf.group(chat.id);
    const [mr, sr, wr, ar, kr, fr, br, or, ur] = await db.batch([
      db.prepare('SELECT * FROM members WHERE chat = ?1').bind(id), db.prepare(`SELECT id, chat, "at", form, hash, back, edited, size, "by", was->>'held' AS held, was->>'from' AS wfrom, was->>'to' AS wto FROM said WHERE id IN (SELECT value FROM json_each(?1) UNION SELECT value FROM json_each(?2))`).bind(ids, eventIds), db.prepare('SELECT msg, account, read_on FROM wraps WHERE msg IN (SELECT value FROM json_each(?1))').bind(ids),
      db.prepare('SELECT "at" FROM said WHERE chat = ?1 AND "at" BETWEEN ?2 AND ?3').bind(id, Number.isFinite(from) ? from : 0, to), db.prepare(`SELECT msg, "by", id, form, "at", body, wraps, was->>'held' AS held FROM marks WHERE msg IN (SELECT value FROM json_each(?1))`).bind(ids),
      db.prepare('SELECT id FROM files WHERE id IN (SELECT value FROM json_each(?1))').bind(files), db.prepare('SELECT 1 FROM blocks WHERE ("by" = ?1 AND who = ?2) OR ("by" = ?2 AND who = ?1)').bind(me, other ?? ''),
      db.prepare(`SELECT account, substr(id, 6) AS msg FROM feed WHERE kind = 'out' AND account IN (?2, ?3) AND id IN (SELECT 'said ' || value FROM json_each(?1))`).bind(ids, me, other ?? ''),
      db.prepare(`SELECT s."at", s.id FROM said s JOIN wraps w ON w.msg = s.id AND w.account = ?2 JOIN members m ON m.chat = s.chat AND m.account = ?2 WHERE s.chat = ?1 AND s."at" > m."read" AND s."by" <> ?2 AND s.back IS NULL AND s.note IS NULL AND w.read_on IS NULL ORDER BY s."at"`).bind(id, me),
    ]);
    const members = mr!.results as unknown as MemberRow[], rows = new Map((sr!.results as unknown as Had[]).map((r) => [r.id, r])), wraps = new Map((wr!.results as { msg: string; account: string; read_on: number | null }[]).map((r) => [`${r.msg} ${r.account}`, r])), hadMarks = new Map((kr!.results as unknown as HadMark[]).map((k) => [markId(k.msg, k.by), k])), hadFiles = new Set((fr!.results as { id: string }[]).map((x) => x.id));
    const now = w.now(), mine = members.find((m) => m.account === me), inIt = new Set(members.filter((m) => m.left === null).map((m) => m.account)), apart2 = !group && had !== undefined && (had.ended !== null || br!.results.length > 0), free = placer(new Set((ar!.results as { at: number }[]).map((x) => x.at)));
    // Since everyone moved, only InFlite 2 says who's in what: what's said there by someone who isn't in it here, or to someone who isn't, stays there.
    outside = (m) => first !== null && m.at > first && (had !== undefined && (!inIt.has(me) || !inIt.has(of(m.from))) || apart2);
    // (what's faded here, what someone's deleted for themselves, and what they've lost sight of any other way: each leaves a word that it's gone, and isn't given
    // back because the older Chat still has it. One that isn't here and left none was never here, however old it is: it's only now among the newest there)
    letGo = new Set((or!.results as { account: string; msg: string }[]).map((r) => `${r.msg} ${r.account}`)); const lost = (m: string, a: string) => letGo.has(`${m} ${a}`);
    gone = new Set(said.filter((m) => lost(idOf.said(m.id), me)).map((m) => m.id));
    const bring = said.filter((m) => !m.air && !gone.has(m.id) && !outside({ from: m.from, at: m.sent })), news = (m: OldSaid) => first !== null && m.landed > first;
    // (a device that said it was in another chat, before the older Chat was asked, was wrong: that one gives way, so that nobody can keep one from coming by claiming it)
    const claimed = [...rows.values()].filter((r) => r.held && r.chat !== id); if (claimed.length) {
      const theirs = JSON.stringify(claimed.map((r) => r.id)); await db.batch([...['wraps WHERE msg', 'marks WHERE msg', 'said WHERE id'].map((x) => db.prepare(`DELETE FROM ${x} IN (SELECT value FROM json_each(?1))`).bind(theirs)), ...claimed.filter((r) => r.size).map((r) => filled(db, r.by, { words: -r.size }))]); throw new Again();
    }
    if (marks.length) await db.prepare("DELETE FROM marks WHERE was->>'held' = 1 AND id IN (SELECT value FROM json_each(?1)) AND msg NOT IN (SELECT value FROM json_each(?2))").bind(JSON.stringify(marks.map((k) => idOf.mark(k.id))), ids).run();
    const box = (m: { box: string }) => group ? m.box : '', all = group ? [me] : [me, other!], readBy = (m: OldSaid, account: string) => of(m.from) === account ? null : account === me ? m.read : m.to.find((x) => of(x.id) === account)?.read ?? null;
    const put: Put[] = [], wrapped: { msg: string; account: string; box: string; read: number | null; by: string; size: number }[] = [], sure2: { id: string; was: string; by: string; size: number; more: number }[] = [], instead: (Omit<Put, 'news'> & { had: Had })[] = [], seen: { msg: string; account: string; at: number }[] = [], at = new Map<string, number>();
    const entry = (m: OldSaid, place: number): Put => ({ id: idOf.said(m.id), by: of(m.from), at: place, body: m.body, hash: hashes.get(m.id)!, size: m.body!.length + box(m).length, fade: m.fade, was: JSON.stringify(wasOf('msg', m.id, m.from, m.sent, group ? { group: chat.id } : { to: m.from === gen1 ? chat.id : gen1 }, group ? m.sent : m.landed)), note: null, to: all.filter((a) => !lost(idOf.said(m.id), a)).map((a) => ({ account: a, box: box(m), read: readBy(m, a) })), news: [] });

    // (what a device said of one, before the older Chat had been asked, may not be so: who wrote it, and to whom)
    const truly = (m: OldSaid, r: Had) => { const was = JSON.parse(entry(m, r.at).was!) as { from?: string; to?: string }; return r.by === of(m.from) && (r.wfrom ?? null) === (was.from ?? null) && (r.wto ?? null) === (was.to ?? null); };
    for (const m of bring) {
      const r = rows.get(idOf.said(m.id)); if (!r) continue; if (r.chat !== id) throw new Differs();
      // (changed or taken back here since, it's as it is here)
      if (r.form === 1 && r.back === null && r.edited === null) { if (r.hash !== hashes.get(m.id)) { if (!r.held) throw new Differs(); instead.push({ ...entry(m, r.at), had: r }); } else if (r.held && !truly(m, r)) instead.push({ ...entry(m, r.at), had: r }); else if (r.held) sure2.push({ id: r.id, was: entry(m, r.at).was!, by: r.by, size: m.body!.length, more: m.body!.length - r.size }); }
      at.set(m.id, r.at);
      if (!instead.some((x) => x.id === r.id)) for (const a of all) { if (lost(r.id, a)) continue; const x = wraps.get(`${r.id} ${a}`), read = readBy(m, a); if (!x) wrapped.push({ msg: r.id, account: a, box: box(m), read, by: r.by, size: box(m).length }); else if (x.read_on === null && read !== null) seen.push({ msg: r.id, account: a, at: read }); }
    }
    // Its place is when it was said. What came before everyone moved first, then what's come since, after everything that's here.
    const fresh = bring.filter((m) => !rows.has(idOf.said(m.id))), came = new Map<string, number>(), went = new Map<string, number>(), wroteAt = new Map<string, number>();
    const old = [...events.filter((x) => !rows.has(x.id)).map((x) => ({ at: x.e.at, x, m: null })), ...fresh.filter((m) => !news(m)).map((m) => ({ at: m.sent, m, x: null }))].sort((a, b) => a.at - b.at);
    const eventAt = new Map(events.flatMap((x) => { const r = rows.get(x.id); return r ? [[x.id, r.at] as const] : []; }));
    for (const o of old) {
      const place = free(o.at); if (o.m) { put.push(entry(o.m, place)); at.set(o.m.id, place); continue; }
      const { e } = o.x, is = NOTES[e.kind]!, days = Number(e.name) / DAY, note: ChatNote = { is, ...(e.who ? { who: [of(e.who.id)] } : {}), ...(is === 'named' && e.name ? { name: e.name } : {}), ...(is === 'fades' ? { days: days === 1 || days === 7 || days === 30 ? days : null } : {}) };
      eventAt.set(o.x.id, place); put.push({ id: o.x.id, by: of(e.by.id), at: place, body: null, hash: '', size: 0, fade: null, was: null, note: JSON.stringify(note), to: [], news: [] });
    }
    for (const { e, id: x } of events) { const place = eventAt.get(x)!; if (e.kind === 'create') came.set(e.by.id, place); else if (e.kind === 'add' && e.who) came.set(e.who.id, place); else if (e.kind === 'leave') went.set(e.by.id, place); }
    // (whatever's been read there comes first, so that what hasn't is new here, and together)
    let next = Math.max(now, (had?.last ?? 0) + 1); const late = fresh.filter(news).sort((a, b) => Number(b.read !== null || of(b.from) === me) - Number(a.read !== null || of(a.from) === me) || a.landed - b.landed);
    // Said there since chats came to live here, and not read there: whoever it's for is told of it here, once, as it's put in for them.
    const tellable = (sent: number, by: string, x: { account: string; read: number | null }) => f.home === 'here' && f.since !== null && sent > f.since && x.account !== by && x.read === null && !isOld(x.account);
    for (const m of late) {
      const p = entry(m, next = free(next)); next++; at.set(m.id, p.at); put.push(p);
      p.news = p.to.filter((x) => tellable(m.sent, p.by, x)).map((x) => x.account);
    }
    for (const m of bring) if (m.body !== null) wroteAt.set(m.from, Math.max(wroteAt.get(m.from) ?? 0, at.get(m.id)!));

    // Where they've read to. One place says it here, so before anyone's moved, a letter that landed late and hasn't been read goes after what has.
    const toMe = bring.filter((m) => of(m.from) !== me), move: { id: string; at: number }[] = []; let read: number | null = null, got = 0;
    if (!f.been) {
      const top = most(toMe.filter((m) => m.read !== null).map((m) => at.get(m.id)!));
      for (const m of toMe.filter((x) => x.read === null && at.get(x.id)! <= top).sort((a, b) => a.landed - b.landed)) { const place = free(Math.max(m.landed, top + 1)), p = put.find((x) => x.id === idOf.said(m.id)); at.set(m.id, place); if (p) p.at = place; else move.push({ id: idOf.said(m.id), at: place }); }
    }
    if (!f.been || !prev) { const past = toMe.filter((m) => !news(m)), un = past.filter((m) => m.read === null).map((m) => at.get(m.id)!); read = un.length ? least(un) - 1 : Math.max(mine?.read ?? 0, most(bring.filter((m) => !news(m)).map((m) => at.get(m.id)!))); got = most(past.map((m) => at.get(m.id)!)); }
    // (one that somebody else's run put in for them is as new to me as if mine had, though I may have read on here since)
    const mineNow = bring.flatMap((m) => { const x = wrapped.find((y) => y.msg === idOf.said(m.id) && y.account === me && y.by !== me && y.read === null); return x && news(m) ? [{ sent: m.sent, at: at.get(m.id)!, x }] : []; }), told = mineNow.filter((n) => tellable(n.sent, n.x.by, n.x)).length, unread = least(mineNow.map((n) => n.at));
    // Read there since everyone moved, it's been read here too, but for what comes after something that hasn't been: that's said by one place.
    const readThere = new Set(bring.filter((m) => m.read !== null).map((m) => idOf.said(m.id))), stop = f.been ? least([unread, ...(ur!.results as { at: number; id: string }[]).filter((u) => !readThere.has(u.id)).map((u) => u.at), ...put.filter((p) => p.to.some((x) => x.account === me && x.account !== p.by && x.read === null)).map((p) => p.at)]) : 0;
    const upTo = most(toMe.map((m) => ({ read: m.read, at: at.get(m.id)! })).filter((m) => m.read !== null && m.at < stop).map((m) => m.at)), lastRead = upTo > Math.max(mine?.read ?? 0, read ?? 0) ? upTo : 0;
    const others = members.length || group ? (group ? [...who.values()] : [other!]).filter((a) => a !== me && isOld(a)).flatMap((a) => { const to2 = bring.filter((m) => of(m.from) === me).flatMap((m) => { const x = m.to.find((y) => of(y.id) === a); return x ? [{ at: at.get(m.id)!, ...x }] : []; }), r = most(to2.filter((x) => x.read !== null).map((x) => x.at)), g = most(to2.filter((x) => x.got).map((x) => x.at)); return r || g ? [{ account: a, read: r, got: Math.max(r, g) }] : []; }) : [];

    // The marks: the newest of anyone's on a message is the one, and one that's been taken off goes.
    const up: { msg: string; by: string; id: string; body: string; wraps: string; was: string; at: number }[] = [], keys: { id: string; box: string }[] = [], off: HadMark[] = [], room = new Map<string, number>(), tell = new Map<string, Set<string>>();
    const names = (k: HadMark | undefined) => Object.keys(parsed<Record<string, string>>(k?.wraps, {})), weigh = (body: string, wr2: Record<string, string>) => body.length + Object.values(wr2).reduce((n, x) => n + x.length, 0), add = (by: string, n: number) => { if (n) room.set(by, (room.get(by) ?? 0) + n); };
    const here2 = new Set([...bring.map((m) => m.id)]), there = new Set(marks.map((k) => idOf.mark(k.id)));
    for (const k of marks) {
      if (k.body === null || !here2.has(k.msg) || outside(k)) continue; const by = of(k.from), msg = idOf.said(k.msg), m = markId(msg, by), r = hadMarks.get(m), mid = idOf.mark(k.id);
      if (r && r.id === mid && !r.held) { if (r.body && r.body !== k.body && r.form === 1) throw new Differs(); if (r.body && !names(r).includes(me)) { keys.push({ id: mid, box: box(k) }); add(by, box(k).length); tell.set(m, new Set([me])); } continue; }
      if (r && !(k.at > r.at || r.held)) continue;
      const wr2 = Object.fromEntries(all.map((a) => [a, box(k)])); up.push({ msg, by, id: mid, body: k.body, wraps: JSON.stringify(wr2), was: JSON.stringify(wasOf('react', k.id, k.from, k.at, group ? { group: chat.id } : { to: k.from === gen1 ? chat.id : gen1 })), at: k.at });
      add(by, weigh(k.body, wr2) - (r ? weigh(r.body, parsed<Record<string, string>>(r.wraps, {})) : 0)); tell.set(m, new Set([...all, ...names(r)]));
    }
    // (in a group the older Chat leaves out what's across a block, so only what's missing of their own is known to be gone. One made since it answered isn't missing)
    for (const [m, k] of hadMarks) if (k.form === 1 && !k.held && k.body && !there.has(k.id) && (group ? k.by === me : !apart2) && k.at < t.now && !up.some((u) => markId(u.msg, u.by) === m)) { off.push(k); add(k.by, -k.body.length); tell.set(m, new Set(names(k))); }

    // Files that can't be had have a row all the same: what was there, and why it isn't.
    const rowsOf = bring.filter((m) => (m.file === 'once' || m.file === 'gone') && !hadFiles.has(idOf.file(m.id))).map((m): FileRowOf => ({ id: idOf.file(m.id), by: of(m.from), msg: idOf.said(m.id), size: m.size, hash: '', once: m.file === 'once' ? 1 : 0, at: m.sent, gone: now }));
    const meta = group ? gather(db, id, chat, had ?? null, members, who, me, f, { came, went, wrote: wroteAt, late: new Set(t.events.flatMap((e) => first !== null && e.kind === 'add' && e.at > first && e.who ? [e.who.id] : [])) }, now) : [], watch = [...same(db, who, f), must(db, `SELECT 1 WHERE (SELECT count(*) FROM feed WHERE kind = 'out' AND account IN (?2, ?3) AND id IN (SELECT 'said ' || value FROM json_each(?1))) = ?4`, ids, me, other ?? '', letGo.size)], reads = read !== null && (f.been ? read > (mine?.read ?? 0) : read !== (mine?.read ?? 0)) || got > (mine?.got ?? 0);
    const moves = move.length ? [db.prepare(`UPDATE said SET "at" = j.value->>'at' FROM json_each(?1) j WHERE said.id = j.value->>'id' AND said.chat = ?2`).bind(JSON.stringify(move), id), db.prepare('UPDATE chats SET last = max(last, ?2) WHERE id = ?1').bind(id, most(move.map((x) => x.at)))] : [];
    if (meta.length || moves.length || instead.length || sure2.length) await write(db, [...watch, ...meta, ...moves,
      ...(sure2.length ? [db.prepare(`UPDATE said SET was = j.value->>'was', size = j.value->>'size' FROM json_each(?1) j WHERE said.id = j.value->>'id'`).bind(JSON.stringify(sure2)), ...sure2.filter((x) => x.more).map((x) => filled(db, x.by, { words: x.more }))] : []),
      ...instead.flatMap((x) => [filled(db, x.had.by, { words: -x.had.size }), filled(db, x.by, { words: x.size }), db.prepare('DELETE FROM wraps WHERE msg = ?1').bind(x.id), db.prepare('UPDATE said SET "by" = ?2, body = ?3, hash = ?4, size = ?5, fade = ?6, was = ?7 WHERE id = ?1').bind(x.id, x.by, x.body, x.hash, x.size, x.fade, x.was), ...x.to.map((o) => db.prepare('INSERT INTO wraps (msg, account, box, read_on) VALUES (?1, ?2, ?3, ?4)').bind(x.id, o.account, o.box, o.read))]),
      ...tellOf([...move, ...instead].map((x) => x.id)), ...spread(db, 'chat', id, id, { chat: id })]);
    for (const part of turns(put, (p) => (p.body?.length ?? 0) + 600)) {
      const news2 = new Map<string, string[]>(); for (const p of part) for (const a of p.news) news2.set(a, [...news2.get(a) ?? [], p.id]);
      await write(db, [...watch, ...[...news2].map(([a, x]) => db.prepare('UPDATE members SET owed = coalesce(owed, ?3), held = held + n.n FROM (SELECT count(*) AS n FROM json_each(?4) j WHERE NOT EXISTS (SELECT 1 FROM said s WHERE s.id = j.value)) n WHERE chat = ?1 AND account = ?2 AND n.n > 0').bind(id, a, now, JSON.stringify(x))),
        ...insert(db, id, part.map(({ news: _, ...p }) => p)), ...tellOf(part.filter((p) => p.to.length).map((p) => p.id)), ...spread(db, 'said', part.filter((p) => !p.to.length).map((p) => p.id), id, { chat: id }), ...spread(db, 'chat', id, id, { chat: id })]);
    }
    if (wrapped.length || seen.length || up.length || keys.length || off.length || rowsOf.length || reads || others.length || lastRead) {
      const grew = new Map<string, number>(); for (const x of wrapped) if (x.size) grew.set(x.by, (grew.get(x.by) ?? 0) + x.size);
      const tells = [...new Set([...wrapped.map((x) => x.msg), ...seen.map((x) => x.msg), ...rowsOf.map((x) => x.msg)])], marked = [...tell];
      const further = others.filter((o) => { const r = members.find((x) => x.account === o.account); return !r || o.read > r.read || o.got > r.got; });
      await write(db, [...watch,
        ...(wrapped.length ? [must(db, 'SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM json_each(?1) j JOIN wraps w ON w.msg = j.value->>\'msg\' AND w.account = j.value->>\'account\')', JSON.stringify(wrapped)), db.prepare(`INSERT INTO wraps (msg, account, box, read_on) SELECT value->>'msg', value->>'account', value->>'box', value->>'read' FROM json_each(?1) WHERE true`).bind(JSON.stringify(wrapped)), db.prepare(`UPDATE said SET size = size + (j.value->>'size') FROM json_each(?1) j WHERE said.id = j.value->>'msg' AND j.value->>'size' > 0`).bind(JSON.stringify(wrapped))] : []), ...[...grew].map(([a, n]) => filled(db, a, { words: n })),
        seen.length ? db.prepare(`UPDATE wraps SET read_on = j.value->>'at' FROM json_each(?1) j WHERE wraps.msg = j.value->>'msg' AND wraps.account = j.value->>'account' AND wraps.read_on IS NULL`).bind(JSON.stringify(seen)) : null,
        ...[...turns(up, (u) => u.body.length + u.wraps.length)].map((part) => db.prepare(`INSERT INTO marks (msg, "by", chat, id, form, body, wraps, was, "at") SELECT j.value->>'msg', j.value->>'by', ?2, j.value->>'id', 1, j.value->>'body', j.value->>'wraps', j.value->>'was', j.value->>'at' FROM json_each(?1) j WHERE true
          ON CONFLICT (msg, "by") DO UPDATE SET id = excluded.id, form = 1, "key" = NULL, body = excluded.body, wraps = excluded.wraps, was = excluded.was, "at" = excluded."at" WHERE excluded."at" > marks."at" OR marks.was->>'held' = 1`).bind(JSON.stringify(part), id)),
        keys.length ? db.prepare(`UPDATE marks SET wraps = json_set(wraps, '$."' || ?2 || '"', j.value->>'box') FROM json_each(?1) j WHERE marks.id = j.value->>'id'`).bind(JSON.stringify(keys), me) : null,
        off.length ? db.prepare("UPDATE marks SET body = '' WHERE form = 1 AND id IN (SELECT value FROM json_each(?1))").bind(JSON.stringify(off.map((k) => k.id))) : null, ...[...room].map(([a, n]) => filled(db, a, { words: n })),
        ...(rowsOf.length ? insertFiles(db, id, rowsOf) : []),
        reads ? db.prepare(`UPDATE members SET "read" = ${f.been ? 'max("read", ?3)' : '?3'}, got = max(got, ?4) WHERE chat = ?1 AND account = ?2`).bind(id, me, read ?? 0, got) : null,
        // (read there, it's been read here, as far as something that hasn't)
        lastRead ? db.prepare('UPDATE members SET "read" = max("read", ?3), got = max(got, ?3) WHERE chat = ?1 AND account = ?2').bind(id, me, lastRead) : null,
        mineNow.length ? db.prepare('UPDATE members SET "read" = min("read", ?3), owed = CASE WHEN ?4 > 0 THEN coalesce(owed, ?5) ELSE owed END, held = held + ?4 WHERE chat = ?1 AND account = ?2').bind(id, me, unread - 1, told, now) : null,
        ...further.map((o) => db.prepare('UPDATE members SET "read" = max("read", ?3), got = max(got, ?4) WHERE chat = ?1 AND account = ?2').bind(id, o.account, o.read, o.got)),
        ...tellOf(tells), ...[...new Set(marked.map(([, a]) => [...a].sort().join(' ')))].flatMap((g) => tellOf(marked.filter(([, a]) => [...a].sort().join(' ') === g).map(([m]) => m), 'mark', g.split(' '))),
        ...(reads || further.length || lastRead || mineNow.length ? spread(db, 'chat', id, id, { chat: id }) : [])]);
    }
    if (meta.length || put.length || wrapped.length || tell.size || instead.length) for (const a of group ? [...inIt, me] : all) w.heard.add(a);
    return true;
  });
  if (!wrote) return tally({ apart: { outside: 1 } });

  // The photos, files and recordings that are still there, a few at a time: each by itself, so that a run that stops keeps what it has.
  const { results: have } = await db.prepare('SELECT id FROM files WHERE id IN (SELECT value FROM json_each(?1))').bind(files).all<{ id: string }>(), had = new Set(have.map((x) => x.id)), want = said.filter((m) => m.file === 'there' && !m.air && !gone.has(m.id) && !outside({ from: m.from, at: m.sent }) && !had.has(idOf.file(m.id)));
  for (let i = 0; i < want.length; i += 4) {
    if (i && w.late()) return null;
    const got = await Promise.all(want.slice(i, i + 4).map(async (m): Promise<FileRowOf> => {
      const b = await photo(env, w.actor, chat, m), row = { id: idOf.file(m.id), by: of(m.from), msg: idOf.said(m.id), once: 0, at: m.sent }; if (!b) return { ...row, size: m.size, hash: '', gone: w.now() };
      await env.FILES.put(keyOf.file(id, row.id), b); return { ...row, size: b.length, hash: b64u(await crypto.subtle.digest('SHA-256', b)), gone: null };
    }));
    // (whoever wrote it may have come across while it was being fetched)
    await afresh(async () => { const now2 = await acquaint(db, got.map((g) => nobody(want.find((m) => idOf.file(m.id) === g.id)!.from)), f, w.now()); await write(db, [...same(db, now2, f), ...insertFiles(db, id, got.map((g) => ({ ...g, by: now2.get(want.find((m) => idOf.file(m.id) === g.id)!.from)! }))), ...tellOf(got.map((g) => g.msg))]); });
  }
  return count(w, chat, t.said.length, said, marks, id, { outside, gone }, tally());
}

/** What there is on each side, looked at afresh: everything there is here too, or there's a name for why not. */
async function count(w: Work, chat: OldChat, shown: number, said: OldSaid[], marks: OldMark[], id: string, o: { outside(m: { from: string; at: number }): boolean; gone: Set<string> }, out: Tally): Promise<Tally> {
  const db = w.env.DB, ids = JSON.stringify(said.map((m) => idOf.said(m.id))), oldest = least(said.map((m) => m.sent)), apart: Apart = out.apart, IN = '(SELECT value FROM json_each(?1))';
  const [s, x, k, f, u, c] = await db.batch([
    db.prepare(`SELECT s.id FROM said s JOIN wraps w ON w.msg = s.id AND w.account = ?2 WHERE s.id IN ${IN}`).bind(ids, w.me), db.prepare(`SELECT s.was->>'sentAt' AS sent FROM said s JOIN wraps w ON w.msg = s.id AND w.account = ?2 WHERE s.chat = ?3 AND s.form = 1 AND s.note IS NULL AND s.id NOT IN ${IN}`).bind(ids, w.me, id),
    db.prepare(`SELECT k.msg, k.id, k."at", p.gen1 FROM marks k JOIN people p ON p.account = k."by" WHERE k.msg IN ${IN}`).bind(ids), db.prepare(`SELECT id, gone FROM files WHERE msg IN ${IN}`).bind(ids),
    db.prepare(`SELECT count(*) AS n FROM said s JOIN wraps w ON w.msg = s.id AND w.account = ?2 JOIN members m ON m.chat = s.chat AND m.account = ?2 WHERE s.id IN ${IN} AND s."at" > m."read" AND s."by" <> ?2 AND s.back IS NULL AND s.note IS NULL`).bind(ids, w.me), db.prepare("SELECT p.gen1 FROM members m JOIN people p ON p.account = m.account WHERE m.chat = ?1 AND m.left IS NULL").bind(id),
  ]);
  const have = new Set((s!.results as { id: string }[]).map((r) => r.id)), hadMarks = new Map((k!.results as { msg: string; id: string; at: number; gen1: string }[]).map((r) => [`${r.msg} ${r.gen1}`, r])), files = new Map((f!.results as { id: string; gone: number | null }[]).map((r) => [r.id, r])), why = new Map<string, 'air' | 'outside' | 'faded' | null>(), there = out.there, here = out.here;
  for (const m of said) {
    const yes = have.has(idOf.said(m.id)), y = yes ? null : m.air ? 'air' as const : o.outside({ from: m.from, at: m.sent }) ? 'outside' as const : o.gone.has(m.id) ? 'faded' as const : null;
    there.messages++; why.set(m.id, y); if (yes) here.messages++; else if (y) plus(apart, y); else out.missing++;
    if (yes && m.from !== w.gen1 && m.read === null) there.unread++;
    if (m.file === 'none') continue; there.files++; const r = files.get(idOf.file(m.id));
    if (yes && r && r.gone === null) here.files++; else if (!yes) { if (y) plus(apart, y); } else if (r) plus(apart, m.file === 'once' ? 'once' : 'gone'); else out.missing++;
  }
  for (const m of marks) {
    const y = why.get(m.msg) ?? null, r = hadMarks.get(`${idOf.said(m.msg)} ${m.from}`); there.marks++;
    if (have.has(idOf.said(m.msg)) && r && (r.id === idOf.mark(m.id) || r.at >= m.at)) here.marks++; else if (y || m.body === null) plus(apart, y ?? 'air'); else if (o.outside(m)) plus(apart, 'outside'); else if (have.has(idOf.said(m.msg))) out.missing++;
  }
  // (it gives the newest three hundred, and nothing after thirty days: what's here and not there was brought before it went)
  for (const r of x!.results as { sent: number }[]) { here.messages++; plus(apart, shown >= HELD_AT && r.sent < oldest ? 'held' : 'faded'); }
  here.unread = (u!.results[0] as { n: number }).n; if (!w.facts.been && here.unread !== there.unread) out.missing++;
  if (chat.kind === 'group') { const now = new Set((c!.results as { gen1: string }[]).map((r) => r.gen1)), not = chat.people.filter((p) => !now.has(p.id)).length; if (w.facts.been) plus(apart, 'outside', not); else out.missing += not; }
  return out;
}
