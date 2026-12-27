// What the tests of who may do what share: each person as somebody who can be asked for things, a group's list as a device would seal
// it, and a device of theirs that only ever asks what's changed.
import assert from 'node:assert/strict';
import type { Actor, ChatAsk, ChatJoin, ChatPerson, ChatRow, Reply, RouteName } from '@inflite/contract';
import { newId } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import { handlers } from '../src/handlers.ts'; import { changes, goneOf } from '../src/feed.ts'; import { asksFor, befriend, chatsFor, peopleAround, peopleFor, saidFor } from '../src/store.ts';
import { as, NOW, world } from './fakes.ts';

export const KEY = 'E'.repeat(87);
/** A group's next list, sealed for these. */
export const listOf = (n: number, who: string[], body = `list${n}`, id = newId('msg')): ChatJoin => ({ id, n, key: KEY, body, wraps: Object.fromEntries(who.map((a) => [a, `w${n}`])) });
/** Chat, asked things by whoever. `told` is what's reached somebody's devices since it was last looked at, and `touched` who heard that something changed. */
export async function chat(o: Parameters<typeof world>[0] = {}) {
  const w = await world(o), t = tester('chat', handlers, w.env), system = (a: string): Actor => ({ ...as(a), via: 'system' });
  let last: Extract<Reply, { ok: true }> | null = null;
  const call = async <N extends RouteName>(who: string | Actor, n: N, a: Parameters<typeof t.call<N>>[2] = {}) => { const r = await t.call(typeof who === 'string' ? as(who) : who, n, a); last = r.ok ? r : null; return r; };
  return {
    ...w, t, call, system,
    ok: async <N extends RouteName>(who: string | Actor, n: N, a: Parameters<typeof t.call<N>>[2] = {}) => { const r = await call(who, n, a); assert.ok(r.ok, r.ok ? '' : `${n}: ${r.error.code}: ${r.error.message}`); return r.body as Awaited<ReturnType<typeof t.ok<N>>>; },
    /** the refusal's code and words, or 'yes' */
    no: async <N extends RouteName>(who: string | Actor, n: N, a: Parameters<typeof t.call<N>>[2] = {}) => { const r = await call(who, n, a); return r.ok ? 'yes' : `${r.error.code}: ${r.error.message}`; },
    get touched() { return [...new Set(last?.touched?.map((x) => x.space) ?? [])].sort(); }, get told() { return (last?.tell ?? []).map((n) => `${n.account}: ${n.title}: ${n.body}`); },
    /** something else happens just before the next change is made, once what it relies on has been looked at */
    meanwhile: (f: () => Promise<unknown>) => { const real = w.DB.batch; w.DB.batch = (async (all: D1PreparedStatement[]) => { if (all.some((s) => /INTO guard/.test((s as unknown as { sql: string }).sql))) { w.DB.batch = real; await f(); } return real.call(w.DB, all); }) as typeof real; },
    friends: async (...all: string[]) => { for (const a of all) for (const b of all) if (a < b) await befriend(w.DB, a, b, NOW); },
  };
}
/** A device that starts empty and from then on only asks what's changed for them. */
export function device(db: D1Database, me: string) {
  const has = { chats: new Map<string, ChatRow>(), asks: new Map<string, ChatAsk>(), people: new Map<string, ChatPerson>() }; let at = 0;
  // (whoever's in an ask is the same person as in the list of them)
  const names = async (who: string[]) => { for (const p of await peopleFor(db, me, who)) { has.people.set(p.account, p); for (const a of has.asks.values()) if (a.who.account === p.account) a.who = p; } };
  return {
    has,
    async sync() {
      for (;;) {
        const x = await changes(db, me, at, 7); assert.ok(!x.again); at = x.seq;
        for (const r of x.rows) {
          if (r.kind === 'chat') { const [c] = await chatsFor(db, me, [r.id]); if (c) has.chats.set(c.id, c); } else if (r.kind === 'ask') { const [a] = await asksFor(db, me, [r.id]); if (a) has.asks.set(a.id, a); } else if (r.kind === 'person') await names([r.id]);
          // (a note brings the chat, and the names of everyone in it: sync.ts)
          else if (r.kind === 'said') { const [s] = await saidFor(db, me, 's.id = ?2', [r.id]), [c] = s ? await chatsFor(db, me, [s.chat]) : []; if (c) { has.chats.set(c.id, c); if (s?.note) await names(c.people.map((p) => p.account)); } }
          else if (r.kind === 'out') { const o = goneOf(r.id); if (o.kind === 'ask') has.asks.delete(o.id); }
        }
        if (!x.more) return;
      }
    },
    /** What it has is what there is. */
    async right(why: string) {
      const by = <T>(m: Iterable<T>, id: (x: T) => string) => Object.fromEntries([...m].map((x) => [id(x), x])), people = (await peopleAround(db, me)).filter((a) => has.people.has(a));
      assert.deepEqual(by(has.chats.values(), (c) => c.id), by(await chatsFor(db, me), (c) => c.id), `${why}: ${me}'s chats`); assert.deepEqual(by(has.asks.values(), (a) => a.id), by(await asksFor(db, me), (a) => a.id), `${why}: ${me}'s asks`);
      const know = new Set([...(await chatsFor(db, me)).flatMap((c) => c.people.map((p) => p.account)), ...(await asksFor(db, me)).map((a) => a.who.account)].filter((a) => a !== me)); for (const a of know) assert.ok(has.people.has(a) || [...has.asks.values()].some((x) => x.who.account === a), `${why}: ${me} has no name for ${a}`);
      assert.deepEqual(people.map((a) => has.people.get(a)), await peopleFor(db, me, people), `${why}: the people ${me} knows`);
    },
  };
}
