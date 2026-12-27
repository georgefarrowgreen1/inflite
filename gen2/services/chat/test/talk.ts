// For the tests of talking: Chat asked as the front door asks it, and a device that follows it.
import assert from 'node:assert/strict'; import { mock } from 'node:test'; import { as, group, NOW, world } from './fakes.ts';
import { tester } from '@inflite/server/testing.ts'; import { b64u, iso, newId } from '@inflite/server'; import type { AnswerOf, Reply, SendBody } from '@inflite/contract';
import { handlers } from '../src/handlers.ts'; import { befriend } from '../src/store.ts';

export const KEY = 'E'.repeat(87), sealed = (t = 'words') => b64u(new TextEncoder().encode(t));
/** Chat, with a clock that goes only when it's told to. */
export async function talking(o: Parameters<typeof world>[0] = {}, t?: { mock: typeof mock }) {
  const w = await world(o), chat = tester('chat', handlers, w.env); let now = NOW; const clock = (t?.mock ?? mock).timers; clock.reset(); clock.enable({ apis: ['Date'], now });
  const at = (ms: number) => { now = NOW + ms; clock.setTime(now); }, pass = (ms: number) => at(now - NOW + ms);
  /** as someone: the answer whole, with what it touched and told */
  const ask = <N extends Parameters<typeof chat.call>[1]>(a: string, n: N, x: Parameters<typeof chat.call<N>>[2] = {}) => chat.call<N>(as(a), n, x), ok = async <N extends Parameters<typeof chat.call>[1]>(a: string, n: N, x: Parameters<typeof chat.call<N>>[2] = {}) => { const r = await ask(a, n, x); if (!r.ok) throw Object.assign(new Error(`${n}: ${r.error.code}: ${r.error.message}`), r.error); return r as Extract<Reply<AnswerOf<N>>, { ok: true }>; };
  const no = async <N extends Parameters<typeof chat.call>[1]>(a: string, n: N, x: Parameters<typeof chat.call<N>>[2] = {}) => { const r = await ask(a, n, x); assert.equal(r.ok, false, `${n} was let through`); return r.ok ? '' : `${r.error.code}: ${r.error.message}`; };
  const inIt = async (c: string) => (await w.DB.prepare('SELECT account FROM members WHERE chat = ?1 AND left IS NULL').bind(c).all<{ account: string }>()).results.map((r) => r.account), listOf = async (c: string) => await w.DB.prepare('SELECT list FROM chats WHERE id = ?1').bind(c).first<number>('list') ?? 0;
  const box = async (c: string, text = 'words') => ({ key: KEY, list: await listOf(c), body: sealed(text), wraps: Object.fromEntries((await inIt(c)).map((a) => [a, sealed(`for ${a}`)])) });
  const say = async (a: string, c: string, text = 'words', more: Partial<SendBody<'chat.say'>> = {}, id = newId('msg')) => { pass(1); const r = await ok(a, 'chat.say', { params: { id: c, msg: id }, body: { ...await box(c, text), files: [], ...more } }); return { id, ...r }; };
  const mark = async (a: string, c: string, msg: string, text: string | null = 'heart', more: { answer?: true } = {}) => { pass(1); return ok(a, 'chat.mark', { params: { id: c, msg }, body: text === null ? { none: true } : { id: newId('mrk'), ...await box(c, text), ...more } }); };
  const read = (a: string, c: string, upto: number | null, got?: number) => ok(a, 'chat.read', { params: { id: c }, body: { ...(upto === null ? {} : { upto: iso(upto) }), ...(got ? { got: iso(got) } : {}) } });
  /** something else happens just before the next change is made, when what it relied on has been looked at */
  const meanwhile = (f: () => Promise<unknown>) => { const real = w.DB.batch; w.DB.batch = (async (all_: D1PreparedStatement[]) => { if (all_.some((s) => /INTO guard/.test((s as unknown as { sql: string }).sql))) { w.DB.batch = real; await f(); } return real.call(w.DB, all_); }) as typeof real; };
  return { ...w, meanwhile, chat, ask, ok, no, box, say, mark, read, at, pass, now: () => now, pair: async (a: string, b: string) => (await befriend(w.DB, a, b, now))!, group: (p: string[]) => group(w.DB, p, now) };
}
export type Talking = Awaited<ReturnType<typeof talking>>;

type Sync = AnswerOf<'chat.sync'>;
/** What a device has, kept right by following the numbers, by the rules the service says there are. */
export class Device {
  w: Talking; me: string; seq: number | undefined; home = ''; whole = 0;
  you: unknown; chats = new Map<string, Sync['chats'][number]>(); people = new Map<string, Sync['people'][number]>(); said = new Map<string, Sync['said'][number]>(); marks = new Map<string, Sync['marks'][number]>(); asks = new Map<string, Sync['asks'][number]>(); later = new Map<string, Sync['later'][number]>(); kept = new Map<string, Sync['kept'][number]>();
  constructor(w: Talking, me: string) { this.w = w; this.me = me; }
  async follow(limit = 200): Promise<number> {
    for (let pages = 1; ; pages++) {
      const s = (await this.w.ok(this.me, 'chat.sync', { query: { limit, ...(this.seq === undefined ? {} : { since: this.seq }) } })).body as Sync; this.home = s.home;
      if (s.again) { assert.equal(s.said.length + s.chats.length, 0); this.seq = undefined; for (const m of [this.chats, this.people, this.said, this.marks, this.asks, this.later, this.kept]) m.clear(); continue; }
      if (this.seq === undefined) this.whole++; else assert.ok(s.seq >= this.seq && (!s.more || s.seq > this.seq), 'a page gets somewhere');
      this.seq = s.seq; if (s.me) this.you = s.me; for (const c of s.chats) this.chats.set(c.id, c); for (const p of s.people) this.people.set(p.account, p); for (const a of s.asks) this.asks.set(a.id, a); for (const l of s.later) this.later.set(l.id, l); for (const k of s.kept) if (k.box) this.kept.set(k.name, k); else this.kept.delete(k.name);
      // (a message comes with every mark there is on it)
      for (const m of s.said) { this.said.set(m.id, m); this.unmark(m.id); } for (const k of s.marks) if (this.said.has(k.msg)) this.mark(k);
      for (const id of s.out.said) { this.said.delete(id); this.unmark(id); } for (const id of s.out.chats) this.chats.delete(id); for (const id of s.out.asks) this.asks.delete(id); for (const id of s.out.later) this.later.delete(id);
      if (!s.more) return pages;
    }
  }
  /** one with nothing in it has been taken off */
  mark(k: Sync['marks'][number]) { const id = `${k.msg} ${k.by}`; if (k.body) this.marks.set(id, k); else this.marks.delete(id); }
  unmark(id: string) { for (const k of this.marks.keys()) if (k.startsWith(`${id} `)) this.marks.delete(k); }
  /** all of it, in one order, to lay beside another's */
  all() { const some = <T>(m: Map<string, T>) => Object.fromEntries([...m].sort(([a], [b]) => a < b ? -1 : 1)); return { home: this.home, you: this.you, chats: some(this.chats), said: some(this.said), marks: some(this.marks), asks: some(this.asks), later: some(this.later), kept: some(this.kept) }; }
}
