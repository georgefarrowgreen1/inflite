// Everyone, once. The same person is often in two address books, in Chats and in a shared space: they're brought together
// here as they're read, and nothing is joined at its source, so nothing is lost and joining two can be undone.
// What someone else wrote in a shared space is theirs to say, not yours: it never says which account a person of yours has,
// unless the account itself goes by that name in a space you share; and a way to reach them it gives is shown with where it's from.
import { Refused, type Actor, type AnswerOf, type Brief, type ItemData, type ItemOf, type NewItem } from '@inflite/contract';
import { gen1Json, hashText, iso, type Handlers } from '@inflite/server';
import type { Ctx, Env } from '../env.ts';
import { unsaid } from '../fitness/alone.ts';
import { within, written } from '../spaces.ts';
import { brief, change, make, mayRead, toItem, typesFor, visible, type Row } from '../store.ts';
import { cap, dayName, distanceOf } from './say.ts';
import { around, sharedRow, shelved, tripDays } from './library.ts';
import { MIN, addDays, dayAt, daysFrom, happens, nextBirthday, shortOf, timeAt, windowOf, zoneOr } from './when.ts';

type Person = ItemData['person']; type Listed = AnswerOf<'people.list'>['people'][number];
interface Friend { id: string; name: string; handle?: string }
/** One person, and everywhere they're known from. `id` is the record that stands for them. */
export interface Someone { id: string; name: string; kind: 'person' | 'business'; rows: Row[]; data: Person; account?: string; /** the name on that account, and the spaces shared with it: neither, when only your own record says whose it is */ goesBy?: string; shares: string[]; /** how others in a shared space say to reach them */ elsewhere: Elsewhere[]; friend?: Friend; /** who else here has the same name, when nothing says they're one person */ like?: Someone; ids: string[] }
export interface Elsewhere { space: string; emails: string[]; phones: string[]; address?: string }

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** A number's last nine digits, which is all that +44 7700 900123 and 07700 900123 have in common. */
const dial = (s: string) => { const d = s.replace(/\D/g, ''); return d.length >= 9 ? d.slice(-9) : ''; };
const once = (all: string[], key: (s: string) => string) => { const had = new Set<string>(), out: string[] = []; for (const x of all) { const k = key(x); if (had.has(k)) continue; had.add(k); out.push(x); if (out.length === 20) break; } return out; };
/** "Maya" and "Maya Okafor" could be one person; "Maya Okafor" and "Ada Okafor", who share an address, couldn't. */
const couldBe = (a: string, b: string) => { const [x, y] = [plain(a), plain(b)]; return x === y || (x !== '' && y !== '' && (y.startsWith(`${x} `) || x.startsWith(`${y} `))); };

/** Friends in the first generation's Chats. Not being able to ask is no reason not to show everyone else. */
export async function friendsOf(env: Env, actor: Actor, now: number): Promise<Friend[]> {
  if (!actor.gen1?.bearer) return []; const key = `flock:${actor.account}`;
  try {
    const had = await env.DB.prepare('SELECT value FROM cache WHERE key = ?1 AND until > ?2').bind(key, now).first<string>('value'); if (had) return JSON.parse(had) as Friend[];
    // (quiet: asking for the list isn't being seen in Chats)
    const { friends } = await gen1Json<{ friends?: { id?: unknown; name?: unknown; handle?: unknown }[] }>(env, actor, 'chat', '/api/pigeon/sync?quiet=1');
    const all = (Array.isArray(friends) ? friends : []).flatMap((f): Friend[] => typeof f.id === 'string' && /^[\w-]{1,70}$/.test(f.id) ? [{ id: f.id, name: String(f.name || f.handle || 'Someone').slice(0, 200), ...(typeof f.handle === 'string' ? { handle: f.handle.slice(0, 80) } : {}) }] : []);
    await env.DB.prepare('INSERT INTO cache (key, value, until) VALUES (?1, ?2, ?3) ON CONFLICT (key) DO UPDATE SET value = ?2, until = ?3').bind(key, JSON.stringify(all), now + 10 * MIN).run(); return all;
  } catch { return []; }
}
/** They're only asked for every ten minutes, which is long after someone has said yes. */
const forgetFriends = (env: Env, actor: Actor) => env.DB.prepare('DELETE FROM cache WHERE key = ?').bind(`flock:${actor.account}`).run();
const friendId = (f: Friend) => `per_gen1-${f.id}`;
/** Which record stands for someone: one that can be changed, then the one that's been here longest. */
const worth = (r: Row) => (r.space.startsWith('spc_') ? 0 : 4) + (r.readonly ? 0 : 2) + (r.source === 'inflite' || r.source === 'gen1-people' ? 1 : 0);
export async function everyone(env: Env, actor: Actor, now: number): Promise<Someone[]> {
  const db = env.DB, spaces = JSON.stringify(await visible(db, actor));
  const [people, joined, friends, met] = await Promise.all([
    db.prepare("SELECT * FROM items WHERE deleted IS NULL AND type = 'person' AND space IN (SELECT value FROM json_each(?1)) ORDER BY created, id").bind(spaces).all<Row>(),
    db.prepare('SELECT account, name, space FROM members WHERE space IN (SELECT value FROM json_each(?1)) AND account <> ?2 ORDER BY joined, account').bind(spaces, actor.account).all<{ account: string; name: string; space: string }>(), friendsOf(env, actor, now),
    db.prepare('SELECT other FROM ties WHERE account = ?1 AND friends = 1').bind(actor.account).all<{ other: string }>()]);
  const members = new Map<string, { account: string; name: string; spaces: string[] }>(); for (const m of joined.results) { const had = members.get(m.account); if (had) had.spaces.push(m.space); else members.set(m.account, { account: m.account, name: m.name, spaces: [m.space] }); }
  const own = (r: Row) => r.space === actor.account, all = people.results.map((r) => ({ r, d: JSON.parse(r.data) as Person })), at = new Map(all.map(({ r }) => [r.id, r.space]));
  /** Whether a record may say this account, or this other record, is the same person. (Of someone who's only in a space an app wasn't given, not even their own can) */
  const goes = (r: Row, id: string) => { if (own(r)) return actor.spaces === undefined || members.has(id) || at.has(id); const m = members.get(id); return m ? couldBe(m.name, r.title) : at.get(id) === r.space; };
  // (that there were others is as much to say as who)
  const left = (r: Row, same?: string[]) => { const those = same?.filter((x) => goes(r, x)); return those && (those.length || actor.spaces === undefined) ? { same: those } : {}; };
  const rows = all.filter(({ d }) => d.account !== actor.account).map(({ r, d: { account, same, ...d } }) => ({ r, d: { ...d, ...(account && goes(r, account) ? { account } : {}), ...left(r, same) } as Person })), up = new Map<string, string>(), said = new Map(rows.map(({ r, d }) => [r.id, d]));
  const top = (x: string): string => { let t = x; for (let p = up.get(t); p !== undefined && p !== t; p = up.get(t)) t = p; for (let p = up.get(x); p !== undefined && p !== t; p = up.get(x)) { up.set(x, t); x = p; } return t; }, tie = (a: string, b: string) => { const [x, y] = [top(a), top(b)]; if (x !== y) up.set(y, x); };
  // first what's been said outright, and whose account that makes each of them
  interface Whose { account: string; /** you said so, not someone else in a space */ yours: boolean }
  const whose = new Map<string, Whose>(), says = rows.flatMap(({ r, d }) => { const to = [...(d.account ? [d.account] : []), ...d.same ?? []]; for (const x of to) tie(x, r.id); return to.filter((x) => x === d.account || members.has(x)).map((account) => ({ id: r.id, account, yours: own(r) })); });
  for (const { id, ...w } of says) { const t = top(id), had = whose.get(t); if (!had || (w.yours && !had.yours)) whose.set(t, w); }
  // then what they share. (that never brings one of your people an account that only someone else says is theirs)
  interface One { id: string; name: string; source: string }
  const fits = (a?: Whose, b?: Whose) => a?.account === b?.account || (!a && b!.yours) || (!b && a!.yours);
  const seen = new Map<string, One[]>(), near = (key: string, me: One, ok: (o: One) => boolean) => { const had = seen.get(key) ?? []; for (const o of had) { const a = whose.get(top(o.id)), b = whose.get(top(me.id)); if (!ok(o) || !fits(a, b)) continue; tie(o.id, me.id); const w = a ?? b; if (w) whose.set(top(me.id), w); break; } if (had.length < 200) had.push(me); seen.set(key, had); };
  for (const { r, d } of rows) {
    const me = { id: r.id, name: r.title, source: `${r.source}|${r.space}` }, k = d.kind;
    for (const e of d.emails) near(`${k}:${e.toLowerCase()}`, me, (o) => couldBe(o.name, r.title)); for (const p of d.phones) if (dial(p)) near(`${k}:${dial(p)}`, me, (o) => couldBe(o.name, r.title));
    // the same full name in two different books is one person; twice in one book, someone meant it
    const name = plain(r.title); if (name.includes(' ')) near(`${k}=${name}`, me, (o) => o.source !== me.source);
  }
  const groups = new Map<string, Someone>(), into = (id: string, name: string, kind: Person['kind']) => { const t = top(id); let g = groups.get(t); if (!g) groups.set(t, g = { id, name, kind, rows: [], data: { kind, emails: [], phones: [] }, shares: [], elsewhere: [], ids: [] }); g.ids.push(id); return g; };
  for (const { r, d } of rows) into(r.id, r.title, d.kind).rows.push(r);
  for (const g of groups.values()) {
    g.rows.sort((a, b) => worth(b) - worth(a)); const main = g.rows[0]!, all = g.rows.map((r) => said.get(r.id)!), here = g.rows.filter((r) => r.space === main.space).map((r) => said.get(r.id)!); g.id = main.id; g.name = main.title;
    // what the main record says stands; the others beside it fill in what it doesn't
    const { account: _, ...data } = Object.assign({}, ...here.toReversed()) as Person, birthday = data.birthday ?? all.find((d) => d.birthday)?.birthday, account = here.find((d) => d.account)?.account ?? all.find((d) => d.account)?.account;
    g.data = { ...data, ...(birthday ? { birthday } : {}), emails: once(here.flatMap((d) => d.emails), (e) => e.toLowerCase()), phones: once(here.flatMap((d) => d.phones), (p) => dial(p) || p) }; g.kind = g.data.kind; if (account) g.account = account;
    for (const space of new Set(g.rows.map((r) => r.space))) {
      if (space === main.space) continue; const theirs = g.rows.filter((r) => r.space === space).map((r) => said.get(r.id)!), emails = once(theirs.flatMap((d) => d.emails), (e) => e.toLowerCase()).filter((e) => !g.data.emails.some((x) => x.toLowerCase() === e.toLowerCase())), phones = once(theirs.flatMap((d) => d.phones), (p) => dial(p) || p).filter((p) => !g.data.phones.some((x) => (dial(x) || x) === (dial(p) || p))), address = theirs.find((d) => d.address)?.address;
      if (emails.length || phones.length || (address && address !== g.data.address)) g.elsewhere.push({ space, emails, phones, ...(address && address !== g.data.address ? { address } : {}) });
    }
  }
  /** whoever here has this name, if there's only one */
  const named = (name: string, free: (s: Someone) => boolean) => { const n = plain(name), all = [...groups.values()].filter((s) => s.kind === 'person' && free(s)), same = all.filter((s) => plain(s.name) === n || s.rows.some((r) => plain(r.title) === n)); return same.length === 1 ? same[0] : undefined; };
  for (const m of members.values()) { let g = groups.get(top(m.account)); if (!g || (g.account && g.account !== m.account)) { g = { id: m.account, name: m.name, kind: 'person', rows: [], data: { kind: 'person', emails: [], phones: [] }, shares: [], elsewhere: [], ids: [] }; groups.set(groups.has(top(m.account)) ? `${m.account} ` : top(m.account), g); } Object.assign(g, { account: m.account, goesBy: m.name, shares: m.spaces }); if (!g.ids.includes(m.account)) g.ids.push(m.account); }
  // (anyone can give their account any name, so whether it's one of your people is only asked)
  for (const g of groups.values()) if (g.goesBy && !g.rows.length) { const o = named(g.goesBy, (s) => !s.account && s.rows.length > 0); if (o && !o.like) { o.like = g; g.like = o; } }
  // (someone who's a friend in both Chats is one: of two with that name, whoever has met them here)
  const pals = new Set(met.results.map((t) => t.other)); for (const f of friends) { const g = groups.get(top(friendId(f))) ?? named(f.name, (s) => !s.friend && !!s.account && pals.has(s.account)) ?? named(f.name, (s) => !s.friend) ?? into(friendId(f), f.name, 'person'); g.friend ??= f; if (!g.ids.includes(friendId(f))) g.ids.push(friendId(f)); }
  return [...groups.values()];
}
/** Two are friends in Chat now, so there's one person here with that account: whoever has it already, or the only one here with that
 *  name, as for a friend in the first generation. Otherwise a new one, of your own. `again`: they're only let back in, so if you've removed them they stay removed. */
export async function befriended(c: Ctx, other: string, called: string, at: number, again: boolean): Promise<void> {
  const db = c.env.DB, me = c.actor.account, name = called.trim().slice(0, 200) || 'Someone', all = await everyone(c.env, c.actor, +c.now), say = `You and ${name} are friends in Chat`, own = (s: Someone) => s.rows.filter((r) => r.space === me), says = (r: Row) => JSON.parse(r.data) as Person;
  if (all.some((s) => own(s).some((r) => says(r).account === other))) return; if (again && await db.prepare("SELECT 1 FROM items WHERE space = ?1 AND type = 'person' AND deleted IS NOT NULL AND json_extract(data, '$.account') = ?2").bind(me, other).first()) return;
  // (what the first generation calls them, if it's only one: called something else here, they're still found by that)
  const old = await db.prepare('SELECT value FROM cache WHERE key = ?1').bind(`flock:${me}`).first<string>('value'), pals = old ? (JSON.parse(old) as Friend[]).filter((f) => plain(f.name) === plain(name)) : [], was = pals.length === 1 ? [friendId(pals[0]!)] : [];
  const free = all.filter((s) => s.kind === 'person' && !s.account && s.rows.length && [s.name, ...s.rows.map((r) => r.title)].some((n) => plain(n) === plain(name))), is = all.find((s) => own(s).some((r) => says(r).same?.includes(other))) ?? (free.length === 1 ? free[0] : undefined), same = (r?: Row) => [...new Set([...(r ? says(r).same ?? [] : []), ...was])].slice(0, 20);
  for (const r of is ? own(is) : []) try { await change(c, r.id, { version: r.version, data: { account: other, ...(was.length ? { same: same(r) } : {}) } }, { say }); return; } catch (e) { if (!(e instanceof Refused) || (e.code !== 'cannot' && e.code !== 'not_allowed')) throw e; }
  // (one that only others wrote, or that can't be changed, is named in a record of your own. The same news twice is the same record)
  const more = [...(is?.rows.map((r) => r.id) ?? []), ...was].slice(0, 20); await make(c, { id: `per_${(await hashText(`met ${me} ${other} ${at}`)).slice(0, 20)}`, type: 'person', title: name, data: { account: other, ...(more.length ? { same: more } : {}) } } as NewItem, { source: 'inflite', say });
}
/** Someone as an item: their own record with what the others add, or one made up for someone who only has an account here. */
function itemOf(s: Someone, actor: Actor, now: number): ItemOf<'person'> {
  const data = { ...s.data, ...(s.account ? { account: s.account } : {}) }, main = s.rows[0]; if (main) return { ...toItem(main, actor) as ItemOf<'person'>, data };
  return { id: s.id, type: 'person', title: s.name, space: 'me', owner: actor.account, source: s.account ? 'inflite' : 'gen1-chat', sealed: false, readonly: true, links: [], data, version: 1, created: iso(now), updated: iso(now) };
}
/** What's coming up that each person is part of, soonest first. */
async function plansWith(db: D1Database, actor: Actor, now: number, ids: string[] | null): Promise<{ r: Row; at: string; day: string; time?: string; people: string[] }[]> {
  const zone = zoneOr(actor.zone), today = dayAt(zone, now), types = typesFor(actor).filter((t) => t === 'event' || t === 'trip' || t === 'activity'); if (!types.length) return [];
  const { results } = await db.prepare(`SELECT i.*, (SELECT json_group_array(l.other) FROM links l WHERE l.item = i.id) AS tied FROM items i WHERE i.deleted IS NULL AND i.space IN (SELECT value FROM json_each(?1)) AND i.type IN (SELECT value FROM json_each(?2))${unsaid(actor, 'i.id')} AND (i.repeats = 1 OR coalesce(i.ends, i.starts) >= ?3 OR coalesce(i.all_day_until, i.all_day) >= ?4 OR (i.starts IS NULL AND i.all_day IS NULL)) AND ${`EXISTS (SELECT 1 FROM links l WHERE l.item = i.id AND l.other ${ids ? 'IN (SELECT value FROM json_each(?5))' : "GLOB 'per_*'"})`} ORDER BY coalesce(i.starts, unixepoch(i.all_day) * 1000) LIMIT 300`)
    .bind(JSON.stringify(await visible(db, actor)), JSON.stringify(types), now, today, ...(ids ? [JSON.stringify(ids)] : [])).all<Row & { tied: string }>();
  const w = windowOf(zone, today, addDays(today, 90));
  return results.flatMap(({ tied, ...r }) => {
    const i = toItem(r, actor), people = JSON.parse(tied) as string[]; if (i.type === 'trip') { const d = tripDays(i, zone); return d && d[1] >= today ? [{ r, at: `${d[0]}T`, day: d[0], people }] : []; }
    const e = i.data as ItemData['event'], next = happens({ starts: r.starts ?? undefined, ends: r.ends ?? undefined, allDay: r.all_day ?? undefined, allDayUntil: r.all_day_until ?? undefined }, zoneOr(e.zone, zone), w, { repeat: e.repeat, except: e.except, short: shortOf(r) }).find((o) => o.starts === undefined || (o.ends ?? o.starts) > now);
    if (!next) return []; const day = next.starts === undefined ? next.allDay! : dayAt(zone, next.starts), time = next.starts === undefined ? undefined : timeAt(zone, next.starts); return [{ r, at: `${day}T${time ?? ''}`, day, ...(time ? { time } : {}), people }];
  }).sort((a, b) => a.at < b.at ? -1 : a.at > b.at ? 1 : 0);
}
/** "today", "tomorrow", "on Friday", "on 28 December" */
const onDay = (day: string, today: string) => `${daysFrom(today, day) > 1 ? 'on ' : ''}${dayName(day, today)}`;
const birthdaySoon = (s: Someone, today: string) => { const b = nextBirthday(s.data.birthday, today), n = b ? daysFrom(today, b.date) : 99; return b && n <= 14 ? `Birthday ${onDay(b.date, today)}` : ''; };

export const peopleViews: Pick<Handlers<'core', Env>, 'people.list' | 'people.get' | 'people.join'> = {
  async 'people.list'(c) {
    if (c.query.friends) await forgetFriends(c.env, c.actor); const now = +c.now, db = c.env.DB, zone = zoneOr(c.actor.zone), today = dayAt(zone, now), q = plain(c.query.q ?? '').split(' ').filter(Boolean), digits = (c.query.q ?? '').replace(/\D/g, '');
    const [all, coming] = await Promise.all([everyone(c.env, c.actor, now), plansWith(db, c.actor, now, null)]), soon = new Map<string, string>();
    for (const p of coming) if (daysFrom(today, p.day) <= 14) for (const id of p.people) if (!soon.has(id)) soon.set(id, `${p.r.title} ${onDay(p.day < today ? today : p.day, today)}`);
    const matches = (s: Someone) => { if (!q.length) return true; const words = plain([s.name, ...s.data.emails, ...s.elsewhere.flatMap((e) => e.emails), s.friend?.handle].join(' ')).split(' '); return q.every((x) => words.some((w) => w.startsWith(x))) || (digits.length >= 3 && [...s.data.phones, ...s.elsewhere.flatMap((e) => e.phones)].some((p) => p.replace(/\D/g, '').includes(digits.replace(/^0/, '')))); };
    const people = all.filter(matches).map((s): Listed => { const detail = birthdaySoon(s, today) || s.ids.map((i) => soon.get(i)).find(Boolean) || s.data.emails[0] || s.data.phones[0] || (s.friend?.handle ? `@${s.friend.handle}` : ''); return { id: s.id, name: s.name, kind: s.kind, ...(s.account ? { account: s.account } : {}), ...(s.goesBy ? { goesBy: s.goesBy, shares: s.shares } : {}), ...(detail ? { detail } : {}), ...(s.friend ? { gen1: s.friend.id } : {}) }; });
    const order = new Intl.Collator('en-GB', { sensitivity: 'base', numeric: true }); people.sort((a, b) => order.compare(a.name, b.name) || (a.id < b.id ? -1 : 1));
    return { people, shared: q.length || !mayRead(c.actor, 'document') ? [] : await sharedWithYou(db, c.actor, now) };
  },
  async 'people.get'(c) {
    const now = +c.now, db = c.env.DB, today = dayAt(zoneOr(c.actor.zone), now), find = async () => (await everyone(c.env, c.actor, now)).find((x) => x.id === c.params.id || x.ids.includes(c.params.id)); let s = await find();
    if (!s && c.params.id.startsWith('per_gen1-')) { await forgetFriends(c.env, c.actor); s = await find(); } if (!s) throw new Refused('not_found', 'That person isn’t here any more.');
    const spaces = await visible(db, c.actor), ids = [...new Set([...s.ids, ...s.rows.flatMap((r) => JSON.parse(r.links) as string[])])], person = itemOf(s, c.actor, now);
    const [plans, common, tied] = await Promise.all([plansWith(db, c.actor, now, s.ids), s.account ? db.prepare(`SELECT space FROM members WHERE account = ?1${within(c.actor, 'space')}`).bind(s.account).all<{ space: string }>() : null,
      db.prepare(`SELECT DISTINCT i.* FROM items i LEFT JOIN links l ON l.item = i.id WHERE i.deleted IS NULL AND i.space IN (SELECT value FROM json_each(?1)) AND i.type IN (SELECT value FROM json_each(?2)) AND (l.other IN (SELECT value FROM json_each(?3)) OR i.id IN (SELECT value FROM json_each(?3)))${unsaid(c.actor, 'i.id')} ORDER BY i.updated DESC LIMIT 100`).bind(JSON.stringify(spaces), JSON.stringify(typesFor(c.actor).filter((t) => t !== 'person')), JSON.stringify(ids)).all<Row>()]);
    const both = (common?.results ?? []).map((x) => x.space).filter((x) => spaces.includes(x)), theirs = both.length ? (await db.prepare(`SELECT * FROM items WHERE deleted IS NULL AND space IN (SELECT value FROM json_each(?1)) AND type IN ('document', 'trip') AND type IN (SELECT value FROM json_each(?2))${written(c.actor, 'items.id')} ORDER BY updated DESC LIMIT 20`).bind(JSON.stringify(both), JSON.stringify(typesFor(c.actor))).all<Row>()).results : [];
    const planned = new Set(plans.map((p) => p.r.id)), kept = [...new Map([...theirs, ...tied.results.filter((r) => r.type === 'document' || r.type === 'trip' || r.type === 'task')].filter((r) => !planned.has(r.id)).map((r) => [r.id, r])).values()].slice(0, 30), a = await around(db, c.actor, kept, now);
    const row = (r: Row) => brief(toItem(r, c.actor), zoneOr(c.actor.zone), c.actor.units);
    return {
      person, plans: plans.slice(0, 20).map((p): Brief => { const b = row(p.r); return { ...b, end: cap(`${dayName(p.day, today)}${p.time ? `, ${p.time}` : ''}`) }; }), shared: kept.map((r) => r.type === 'task' ? row(r) : shelved(r, c.actor, a)),
      activity: tied.results.filter((r) => !planned.has(r.id) && (r.type === 'activity' || r.type === 'message' || r.type === 'event') && (r.starts ?? r.updated) <= now).sort((x, y) => (y.starts ?? y.updated) - (x.starts ?? x.updated)).slice(0, 20).map((r) => { const b = row(r), d = r.type === 'activity' ? (JSON.parse(r.data) as ItemData['activity']).distance : undefined; return d ? { ...b, detail: distanceOf(d, c.actor.units) } : b; }),
      birthday: nextBirthday(s.data.birthday, today), elsewhere: s.elsewhere, ...(s.like ? { like: { id: s.like.id, name: s.like.name, goesBy: (s.goesBy ?? s.like.goesBy)!, shares: s.goesBy ? s.shares : s.like.shares } } : {}), ...(s.friend ? { gen1: s.friend.id } : {}),
    };
  },
  async 'people.join'(c) {
    const all = await everyone(c.env, c.actor, +c.now), of = (id: string) => all.find((x) => x.id === id || x.ids.includes(id)), a = of(c.params.id), b = of(c.body.with); if (!a || !b) throw new Refused('not_found', 'One of those isn’t here any more.');
    if (a === b) throw new Refused('already_done', 'They’re one person here already.'); if (a.kind !== b.kind) throw new Refused('cannot', 'One of those is a business, so they can’t be the same person.');
    if (a.account && b.account && a.account !== b.account) throw new Refused('cannot', 'They each have their own InFlite account, so they stay two people.');
    // The record that stands for the first one keeps the note of it, if it's yours or both are in its space. If neither has one
    // that can, one is made: who's who among your people isn't written where others would read it.
    const [host, other] = a.rows.length || !b.rows.length ? [a, b] : [b, a], say = `Joined ${host.name} and ${other.name}`, keeps = (r: Row, from: Someone) => r.space === c.mine || from.rows.some((x) => x.space === r.space);
    const pairs = [...host.rows.map((r) => [r, other] as const), ...other.rows.map((r) => [r, host] as const)].filter(([r, from]) => keeps(r, from)).sort(([x], [y]) => Number(y.space === c.mine) - Number(x.space === c.mine));
    if (!pairs.length) { const d = await make(c, { type: 'person', title: host.name, data: { same: [...host.ids, ...other.ids].slice(0, 20), ...(host.account ?? other.account ? { account: host.account ?? other.account } : {}) } }, { say }); return { item: d.item, journal: d.journal }; }
    let failed: unknown;
    for (const [to, from] of pairs) {
      // (in a shared space, only what's in that space is named)
      const had = (JSON.parse(to.data) as Person).same ?? [], same = [...new Set([...had, ...to.space === c.mine ? from.ids : from.rows.filter((r) => r.space === to.space).map((r) => r.id)])]; if (same.length > 20) throw new Refused('cannot', 'That’s as many records as one person can have.');
      try { const d = await change(c, to.id, { version: to.version, data: { same } }, { say }); return { item: d.item, journal: d.journal }; } catch (e) { if (!(e instanceof Refused) || (e.code !== 'cannot' && e.code !== 'not_allowed')) throw e; failed ??= e; }
    }
    throw failed;
  },
};
/** "Shared with you": the trips, notes and lists in the spaces you share, the ones touched last first. */
async function sharedWithYou(db: D1Database, actor: Actor, now: number): Promise<Brief[]> {
  const spaces = (await visible(db, actor)).slice(1); const kinds = (['trip', 'document'] as const).filter((t) => mayRead(actor, t)); if (!spaces.length || !kinds.length) return [];
  const { results } = await db.prepare(`SELECT * FROM items i WHERE deleted IS NULL AND space IN (SELECT value FROM json_each(?1)) AND type IN (SELECT value FROM json_each(?2))${written(actor, 'i.id') || " AND NOT EXISTS (SELECT 1 FROM items f WHERE f.id = json_extract(i.data, '$.folder') AND f.deleted IS NULL AND f.space = i.space)"} ORDER BY updated DESC LIMIT 30`).bind(JSON.stringify(spaces), JSON.stringify(kinds)).all<Row>();
  const a = await around(db, actor, results, now); return results.map((r) => sharedRow(r, actor, a, now));
}
