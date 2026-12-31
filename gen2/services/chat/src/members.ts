// Groups: made, named, added to, left, and what fades in a chat. Who's in one is the group's own list, sealed by whoever changes it
// (docs/keys.md): the service can't open it, but takes only the next one, locked for exactly who's in it afterwards, so that two
// changes at once can't both be made from the same list.
import { GROUP_MOST, Refused, type ChatJoin, type ChatNote } from '@inflite/contract';
import { newId } from '@inflite/server';
import type { C, Views } from './env.ts';
import { spread } from './feed.ts';
import { MOST, again, canChat, chatFor, counted, faces, fits, hadChat, hashSaid, heard, here, inChat, leave, membersOf, must, note, otherOf, owe, put, sizeOf, sure, tie, whyFull, type ChatRec } from './store.ts';
import { say } from './asks.ts';
import { tellOf } from './tell.ts';

const done = { ok: true as const }, FULL = `A group can have up to ${GROUP_MOST} people.`, ONLY = 'Only people you chat with can be in it.', OVER = 'You can’t chat with them now.', MANY = `Someone there is in ${MOST.groups} groups already, and that’s the most there can be.`;
const plain = (s: string) => s.normalize('NFC').replace(/[\p{Cc}\p{Cf}]+/gu, ' ').replace(/\s+/g, ' ').trim();
const named = (s: string) => { const name = plain(s); if (!name) throw new Refused('bad_request', 'Give it a name.', { field: 'name' }); return name; };
const isGroup = (c: ChatRec) => { if (c.kind !== 'group') throw new Refused('cannot', 'That’s only for a group.'); };
/** Everyone in ?1 can chat with ?2 now. */
const ALL = `SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM json_each(?1) t WHERE NOT ${canChat('?2', 't.value')})`;
/** Nobody in ?1 is in as many groups as anyone may be. */
const FEW = `SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM json_each(?1) t WHERE (SELECT count(*) FROM members m JOIN chats c ON c.id = m.chat WHERE m.account = t.value AND m.left IS NULL AND c.kind = 'group') >= ${MOST.groups})`;
const is = async (db: D1Database, sql: string, ...v: unknown[]) => !!await db.prepare(sql).bind(...v).first();
const inIt = (db: D1Database, chat: string, me: string) => must(db, 'SELECT 1 FROM members WHERE chat = ?1 AND account = ?2 AND left IS NULL', chat, me);

/** The next list, locked for these and nobody else. If it isn't, their device takes the one there is and makes its change again. */
function next(join: ChatJoin, list: number, who: string[]) {
  if (join.n !== list + 1 || Object.keys(join.wraps).length !== who.length || !who.every((a) => Object.hasOwn(join.wraps, a))) throw moved(list);
}
const moved = (list: number) => new Refused('changed_elsewhere', 'Someone’s joined or left since. Send it again.', { current: list });
/** Whether this very change has been made: it was sent twice, as anything may be. */
async function made(db: D1Database, me: string, chat: string, join: ChatJoin): Promise<boolean> {
  const s = await db.prepare('SELECT chat, "by", hash FROM said WHERE id = ?1').bind(join.id).first<{ chat: string; by: string; hash: string }>(); if (!s) return false;
  if (s.chat !== chat || s.by !== me || s.hash !== await hashSaid(join.body)) throw new Refused('already_done'); return true;
}
/** A sealed list goes in as the body of the note that says what happened. */
const sealed = async (db: D1Database, me: string, chat: string, join: ChatJoin, what: ChatNote, now: number) => put(db, { id: join.id, chat, by: me, now, key: join.key, body: join.body, hash: await hashSaid(join.body), wraps: join.wraps, note: { ...what, n: join.n } });
/** They're in from the last thing put in it, which is the note that says so, and have read as far. Someone who's come back starts afresh. */
const enters = (db: D1Database, chat: string, who: string[]) => db.prepare(`INSERT INTO members (chat, account, joined, "read", got) SELECT c.id, t.value, c.last, c.last, c.last FROM chats c JOIN json_each(?2) t WHERE c.id = ?1
  ON CONFLICT (chat, account) DO UPDATE SET joined = excluded.joined, left = NULL, "read" = excluded."read", read_on = NULL, got = excluded.got, pinned = NULL, quiet = NULL, only = NULL, again = 0, here = NULL, told = NULL, owed = NULL, held = 0, name = NULL`).bind(chat, JSON.stringify(who));
/** Out of it, straight after the note that says so: whoever's left hears, and so do they, for the last time. It's run by whoever's been in it longest,
 *  if it was theirs to run, and what they were writing there is put away. Their list stays: by its number their devices know an older one if they're
 *  added again (docs/keys.md). */
const goes = (db: D1Database, chat: string, who: string) => [
  leave(db, chat, who),
  db.prepare(`UPDATE chats SET runs = (SELECT account FROM members WHERE chat = ?1 AND left IS NULL ORDER BY substr(account, 1, 4) = 'old_', joined, account LIMIT 1) WHERE id = ?1 AND runs = ?2`).bind(chat, who),
  db.prepare("UPDATE kept SET box = '', version = version + 1 WHERE account = ?1 AND name = 'draft:' || ?2 AND box <> ''").bind(who, chat), ...spread(db, 'kept', `draft:${chat}`, null, { accounts: [who] }),
  ...spread(db, 'chat', chat, chat, { chat }), ...spread(db, 'chat', chat, chat, { accounts: [who] }),
];
/** Someone who's in a group goes from it with nothing sealed to say so, which only ever makes its list shorter: their device can't seal one, or they've
 *  deleted their account. */
export function leaving(db: D1Database, chat: string, account: string, now: number): D1PreparedStatement[] {
  const id = newId('msg'); return [
    db.prepare('UPDATE chats SET list = list + 1 WHERE id = ?1').bind(chat), ...put(db, { id, chat, by: account, now, note: { is: 'left' } }),
    db.prepare(`UPDATE said SET note = json_set(note, '$.n', (SELECT list FROM chats WHERE id = ?2)) WHERE id = ?1`).bind(id, chat), ...goes(db, chat, account),
  ];
}

export const memberViews: Views<'chat.group' | 'chat.change' | 'chat.add' | 'chat.out' | 'chat.end' | 'chat.fade'> = {
  async 'chat.group'(c: C<'chat.group'>) {
    const db = c.env.DB, me = c.actor.account, { id, join } = c.body, now = c.now.getTime(), name = named(c.body.name), others = [...new Set(c.body.people)].filter((a) => a !== me), all = [me, ...others], size = sizeOf(join.body, join.wraps);
    if (!others.length) throw new Refused('bad_request', 'Choose who’s in it.', { field: 'people' });
    return again(db, async () => {
      if (await is(db, 'SELECT 1 FROM chats WHERE id = ?1', id)) { if (await made(db, me, id, join)) return { chat: await chatFor(db, me, id) }; throw new Refused('already_done'); }
      if (await made(db, me, id, join)) throw new Refused('already_done');
      if (!await is(db, ALL, JSON.stringify(others), me)) throw new Refused('cannot', ONLY); if (!await is(db, FEW, JSON.stringify(all))) throw new Refused('cannot', MANY);
      next(join, 0, all);
      const ok = await sure(db, [
        here(db), must(db, 'SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM chats WHERE id = ?1) AND NOT EXISTS (SELECT 1 FROM said WHERE id = ?2)', id, join.id), must(db, ALL, JSON.stringify(others), me), must(db, FEW, JSON.stringify(all)), ...counted(db, me, 'words', size, now), fits(c.env, me, { words: size }),
        db.prepare("INSERT INTO chats (id, kind, name, runs, list, made, last) VALUES (?1, 'group', ?2, ?3, 1, ?4, ?4)").bind(id, name, me, now), ...await sealed(db, me, id, join, { is: 'joined', who: others }, now), enters(db, id, all), ...spread(db, 'chat', id, id, { chat: id }),
      ]);
      if (!ok) { await whyFull(c.env, me, { counts: { words: size }, room: { words: size } }, now); return null; }
      heard(c, all); faces(c, all); for (const n of await Promise.all(others.map((a) => tellOf(db, a, { is: 'added', by: me, chat: id })))) say(c, n); return { chat: await chatFor(db, me, id) };
    });
  },
  async 'chat.change'(c: C<'chat.change'>) {
    const db = c.env.DB, me = c.actor.account, id = c.params.id, name = named(c.body.name);
    return again(db, async () => {
      const { chat } = await inChat(db, me, id); isGroup(chat);
      if (chat.name !== name) {
        if (!await sure(db, [here(db), inIt(db, id, me), db.prepare('UPDATE chats SET name = ?2 WHERE id = ?1').bind(id, name), ...note(db, id, me, { is: 'named', name }, c.now.getTime()), ...spread(db, 'chat', id, id, { chat: id })])) return null;
        heard(c, await membersOf(db, id));
      }
      return { chat: await chatFor(db, me, id) };
    });
  },
  async 'chat.add'(c: C<'chat.add'>) {
    const db = c.env.DB, me = c.actor.account, { id, account: who } = c.params, { join } = c.body, now = c.now.getTime(), size = sizeOf(join.body, join.wraps), one = JSON.stringify([who]);
    return again(db, async () => {
      const { chat } = await inChat(db, me, id); isGroup(chat); if (await made(db, me, id, join)) return { chat: await chatFor(db, me, id) };
      const had = await membersOf(db, id); if (had.includes(who)) throw moved(chat.list); if (!await is(db, ALL, one, me)) throw new Refused('cannot', ONLY); if (had.length >= GROUP_MOST) throw new Refused('cannot', FULL); if (!await is(db, FEW, one)) throw new Refused('cannot', MANY);
      next(join, chat.list, [...had, who]);
      // (someone who's come back sees again when everyone's read what they said before they left, if it fades)
      const theirs = (await db.prepare('SELECT s.id FROM said s JOIN wraps w ON w.msg = s.id AND w.account = ?2 WHERE s.chat = ?1 AND s."by" = ?2 AND s.fade IS NOT NULL').bind(id, who).all<{ id: string }>()).results.map((s) => s.id);
      // (whoever left while they were in it was shown them there, and isn't any more: only the latest time someone joined is known)
      const without = (await db.prepare('SELECT m.account FROM members m JOIN members o ON o.chat = m.chat AND o.account = ?2 WHERE m.chat = ?1 AND m.account <> ?2 AND m.left IS NOT NULL AND o.joined <= m.left AND o.left >= m.left').bind(id, who).all<{ account: string }>()).results.map((m) => m.account);
      const ok = await sure(db, [
        // (whoever's in it has only changed if its list has)
        here(db), must(db, 'SELECT 1 FROM chats WHERE id = ?1 AND list = ?2 AND NOT EXISTS (SELECT 1 FROM said WHERE id = ?3)', id, chat.list, join.id), inIt(db, id, me), must(db, ALL, one, me), must(db, FEW, one), ...counted(db, me, 'words', size, now), fits(c.env, me, { words: size }),
        db.prepare('UPDATE chats SET list = ?2 WHERE id = ?1').bind(id, join.n), ...await sealed(db, me, id, join, { is: 'joined', who: [who] }, now), enters(db, id, [who]), ...spread(db, 'said', theirs, id, { accounts: [who] }), ...(without.length ? spread(db, 'chat', id, id, { accounts: without }) : []), ...spread(db, 'chat', id, id, { chat: id }),
      ]);
      if (!ok) { await whyFull(c.env, me, { counts: { words: size }, room: { words: size } }, now); return null; }
      heard(c, [...had, who]); faces(c, [...had, who]); say(c, await tellOf(db, who, { is: 'added', by: me, chat: id })); return { chat: await chatFor(db, me, id) };
    });
  },
  async 'chat.out'(c: C<'chat.out'>) {
    const db = c.env.DB, me = c.actor.account, { id, account: who } = c.params, { join } = c.body, now = c.now.getTime(), self = who === me;
    return again(db, async () => {
      const { chat, mine } = await hadChat(db, me, id); isGroup(chat); if (self && mine.left !== null) return done; if (self && join) throw new Refused('bad_request', 'Whoever leaves doesn’t make the group’s new list.', { field: 'join' }); if (mine.left !== null) throw new Refused('not_found');
      if (join && await made(db, me, id, join)) return done;
      if (!self && chat.runs !== me) throw new Refused('not_allowed', 'Only whoever runs the group can take someone out of it.');
      const had = await membersOf(db, id), left = had.filter((a) => a !== who); if (!had.includes(who)) throw new Refused('not_found', 'They aren’t in it any more.');
      if (!self && !join) throw new Refused('bad_request', 'Taking someone out needs the group’s new list.', { field: 'join' }); if (join) next(join, chat.list, left);
      const size = join ? sizeOf(join.body, join.wraps) : 0;
      const ok = await sure(db, [
        here(db), must(db, 'SELECT 1 FROM chats WHERE id = ?1 AND list = ?2 AND (?3 OR runs = ?4) AND NOT EXISTS (SELECT 1 FROM said WHERE id = ?5)', id, chat.list, self, me, join?.id ?? ''), inIt(db, id, who), ...(join ? counted(db, me, 'words', size, now) : []),
        ...(join ? [db.prepare('UPDATE chats SET list = ?2 WHERE id = ?1').bind(id, join.n), ...await sealed(db, me, id, join, self ? { is: 'left' } : { is: 'out', who: [who] }, now), ...goes(db, id, who)] : leaving(db, id, me, now)),
      ]);
      if (!ok) return null; heard(c, had); faces(c, had); return done;
    });
  },
  async 'chat.end'(c: C<'chat.end'>) {
    const db = c.env.DB, me = c.actor.account, id = c.params.id, now = c.now.getTime();
    return again(db, async () => {
      const { chat } = await inChat(db, me, id), other = otherOf(chat.pair, me); if (chat.kind !== 'pair') throw new Refused('cannot', 'Leave the group instead.'); if (chat.ended !== null) return done;
      const ok = await sure(db, [
        here(db), must(db, 'SELECT 1 FROM chats WHERE id = ?1 AND ended IS NULL', id), db.prepare('UPDATE chats SET ended = ?2 WHERE id = ?1').bind(id, now), db.prepare('UPDATE members SET owed = NULL, held = 0, here = NULL WHERE chat = ?1').bind(id),
        ...owe(db, me, other, 'end', now), ...tie(db, me, other, now), ...spread(db, 'chat', id, id, { chat: id }), ...spread(db, 'person', other, null, { accounts: [me] }), ...spread(db, 'person', me, null, { accounts: [other] }),
      ]);
      if (!ok) return null; heard(c, [me, other]); return done;
    });
  },
  async 'chat.fade'(c: C<'chat.fade'>) {
    const db = c.env.DB, me = c.actor.account, id = c.params.id, { days } = c.body;
    return again(db, async () => {
      const { chat } = await inChat(db, me, id), other = chat.kind === 'pair' ? otherOf(chat.pair, me) : null, OPEN = `SELECT 1 WHERE ${canChat('?1', '?2')}`; if (other && !await is(db, OPEN, me, other)) throw new Refused('not_found', OVER);
      if (chat.fade !== days) {
        if (!await sure(db, [here(db), inIt(db, id, me), other ? must(db, OPEN, me, other) : null, db.prepare('UPDATE chats SET fade = ?2, fade_by = ?3 WHERE id = ?1').bind(id, days, me), ...note(db, id, me, { is: 'fades', days }, c.now.getTime()), ...spread(db, 'chat', id, id, { chat: id })])) return null;
        heard(c, await membersOf(db, id));
      }
      return { chat: await chatFor(db, me, id) };
    });
  },
};
