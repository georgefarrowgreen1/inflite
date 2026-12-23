// Opening what's come: one thing at a time, with the keys this device trusts and nobody's word for anything else. It never throws: what can't be opened, or shouldn't be, says why.
// Whoever wrote something has the key it was locked with, so it's theirs only if that key's one that's trusted for them; and in a group they had to be in it then. What came from the older
// InFlite opens with what it was locked with there.
import { LockError, openGen1Group, openGen1Said, openKept, openSaid, pairGen1, gen1, type About, type Mine } from '@inflite/crypto';
import type { ChatWas, LaterRow, MarkRow, Said } from '@inflite/contract';
import type { Body, Mark } from './index.ts';
import type { ChatDb, Out } from './store.ts';
import type { Opened, Opener } from './words.ts';
import type { Groups } from './groups.ts';
import { readBody, readMark, readOld } from './body.ts';
import { trust } from './trust.ts';

export interface OpenDeps { db: ChatDb; account: string; me(): Promise<Mine[]>; groups: Pick<Groups, 'row' | 'person' | 'keys' | 'was' | 'says' | 'start'> }
export interface Opening extends Opener {
  /** The key to one message alone, for a report of it. None for one from the older InFlite. */ key(s: Said): Promise<string | undefined>; /** What this person was called in the older InFlite, if anything here says. */ before(): Promise<string | undefined>;
}
/** What something's sealed as: what was locked to go later still is, until it's been edited. */
export const aboutOf = (s: Pick<Said, 'id' | 'chat' | 'form' | 'n'>): About => ({ kind: s.form === 3 && !s.n ? 'later' : 'said', chat: s.chat, id: s.id, n: s.n });
/** What's in something of ours that's waiting is sealed to oneself, as itself. */
export const waitingName = (o: Pick<Out, 'do' | 'id'> & { mark?: string }) => `out:${o.do === 'mark' ? o.mark : o.id}`;

export function opener(d: OpenDeps): Opening {
  const g = d.groups, theirs = (who: string, shown: string | null) => trust.opens(g.keys.peek(), who, shown);
  /** The keys that something said to be from them may have been locked with. */
  const from = async (who: string, key: string | undefined): Promise<string | null> => !key ? null : who === d.account ? (await d.me()).some((m) => m.key === key) ? key : null : theirs(who, null).includes(key) ? key : null;
  const isGroup = (chat: string) => g.row(chat)?.kind === 'group';

  /* ---- the older InFlite's ---- */
  const pairs = new Map<string, Promise<CryptoKey>>(), base = (m: Mine, key: string) => { const id = `${m.key} ${key}`; let p = pairs.get(id); if (!p) { p = pairGen1(m.pair.privateKey, gen1.toJwk(key)); pairs.set(id, p); } return p; };
  let before: string | undefined;
  /** What this person was called there: in a group, what's sealed to them says so. Anything of theirs, or said to them alone, tells it. */
  async function calledThere(): Promise<string | undefined> {
    if (before) return before; const of = (s: Said) => s.form !== 1 || !s.was || s.note ? undefined : s.by === d.account ? s.was.from : s.was.to;
    before = (await d.db.get('meta', 'me') as { v: { gen1?: string } } | undefined)?.v.gen1; for (const c of before ? [] : (await d.db.all('chats')).sort((a) => a.kind === 'pair' ? -1 : 1)) { const some = await d.db.page(c.id, c.kind === 'pair' ? { after: '', most: 20 } : { most: Infinity }); before = some.map(of).find((x) => !!x); if (before) break; } return before;
  }
  /** With whichever of their keys and mine it opens. */
  async function old<T>(r: { by: string; chat: string; body?: string; wrap?: string; was?: ChatWas }): Promise<T | null> {
    const { was, body } = r; if (!was || !body) return null; const type = was.type === 'react' ? 'react' : 'msg', mine = await d.me(), me = r.by === d.account, them = me && !was.group ? g.row(r.chat)?.people.find((p) => p.account !== d.account)?.account : r.by;
    const keys = me && was.group ? mine.map((m) => m.key) : them ? theirs(them, g.person(them)?.key ?? null) : [], to = was.group ? was.to ?? (me ? was.from : await calledThere()) : was.to; if (!to || was.group && !r.wrap) return null;
    for (const key of keys) for (const m of mine) try { const b = await base(m, key); return was.group ? await openGen1Group<T>(b, { type, id: was.id, from: was.from, group: was.group, to }, r.wrap!, body) : await openGen1Said<T>(b, { type, id: was.id, from: was.from, to }, body); } catch (e) { if (!(e instanceof LockError)) throw e; }
    return null;
  }
  const people = new Map<string, string>(), nowIs = (was: string) => people.get(was) ?? `old_${was}`;
  async function learn(chat: string) { for (const p of g.row(chat)?.people ?? []) { const was = g.person(p.account)?.gen1; if (was) people.set(was, p.account); } const me = await calledThere(); if (me) people.set(me, d.account); }

  /* ---- each ---- */
  async function said(s: Said): Promise<{ body: Body; k?: string } | { not: Extract<Opened, { not: unknown }>['not'] }> {
    await g.start(); if (s.form === 1) { const x = await old(s); if (!x) return { not: 'locked' }; await learn(s.chat); const body = readOld(x, s.was!, nowIs); if (!body) return { not: 'locked' }; const f = body.files?.[0], at = s.files[0]; if (f && at) body.files = [{ ...f, id: at.id, size: f.size || at.size, ...(at.once ? { once: true as const } : {}) }]; return { body }; }
    if (isGroup(s.chat) && !await g.was(s.chat, s.at, { account: s.by, key: s.key ?? '' })) return { not: 'stranger' };
    const key = await from(s.by, s.key); if (!key || !s.body || !s.wrap) return { not: 'locked' }; const { what, k } = await openSaid<{ list?: never }>(await d.me(), aboutOf(s), key, s.body, s.wrap), body = readBody(what);
    if (isGroup(s.chat)) await g.says(s, body && body !== 'newer' ? body.list : what.list); return body === 'newer' ? { not: 'newer' } : body ? { body, k } : { not: 'locked' };
  }
  const calm = <T>(go: Promise<T>, none: T): Promise<T> => go.catch(() => none);
  /** One that says it's from a newer InFlite inside does so too. */
  const why = (e: unknown): Opened => ({ not: e instanceof LockError && e.code === 'unsupported' ? 'newer' : 'locked' });
  return {
    before: () => g.start().then(calledThere), said: (s) => said(s).then((o): Opened => 'body' in o ? { body: o.body } : o, why),
    mark: (m) => calm((async () => {
      if (!m.body) return null; await g.start(); if (m.form === 1) return readMark(await old<object>(m)); if (isGroup(m.chat) && !await g.was(m.chat, m.at, { account: m.by, key: m.key ?? '' })) return null;
      const key = await from(m.by, m.key); return key && m.wrap ? readMark((await openSaid(await d.me(), { kind: 'mark', chat: m.chat, id: m.id, n: 0, on: m.msg }, key, m.body, m.wrap)).what) : null;
    })(), null),
    later: (l: LaterRow) => calm((async () => { const mine = await d.me(); if (!mine.some((m) => m.key === l.key)) return null; const b = readBody((await openSaid(mine, { kind: 'later', chat: l.chat, id: l.id, n: 0 }, l.key, l.body, l.wrap)).what); return b === 'newer' ? null : b; })(), null),
    waiting: (o) => calm((async (): Promise<Body | Mark | null> => { if (!('box' in o) || !o.box) return null; const what = await openKept(await d.me(), waitingName(o), 0, o.box); if (o.do === 'mark') return readMark(what); const b = readBody(what); return b === 'newer' ? null : b; })(), null),
    key: (s) => calm(said(s).then((o) => 'k' in o ? o.k : undefined), undefined),
  };
}
