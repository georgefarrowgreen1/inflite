// Chat for one account on this device, put together of its parts, and what's done with InFlite's answer in hand: asking somebody to chat, who's in a group, a report. index.ts gives it to
// the screens, with the browser's own things round it. It holds nothing of the page's, so the tests work it as it is.
import { effect, signal, type ReadonlySignal } from '@preact/signals';
import { CallFailed, failed, type Call } from '@inflite/client';
import type { ChatJoin, ChatMe, ChatRow, LiveNote, Said, SendBody } from '@inflite/contract';
import { gen1, safety, safetyGen1, sealSaid, secondOf, type InIt, type Mine } from '@inflite/crypto';
import type { Body, Draft, Found, MarkTo, Put, ReadBy, Report, Sent, Ticked } from './index.ts';
import type { Home } from './home.ts';
import { groups, type Groups } from './groups.ts';
import { cut, inShort, linksIn } from './body.ts';
import { listOf } from '../parts/words.ts';
import { keeping } from './kept.ts';
import { media, type Draw, type Media } from './media.ts';
import { drawnOnce, seeOnce } from './once.ts';
import { opener } from './open.ts';
import { searcher } from './search.ts';
import { WAITS, sender, wordsFit } from './send.ts';
import { newChatId, type ChatDb, type OutFile, type Write } from './store.ts';
import { trust, type Keys } from './trust.ts';
import { FOLLOW, wire } from './wire.ts';
import { shown } from './words.ts';
import { sooner, within } from './days.ts';

export interface HereDeps {
  db: ChatDb; account: string; call: Call; /** one at a time, across tabs */ lock<T>(name: string, go: () => Promise<T>): Promise<T>; /** this person's Chat keys, the one in use first */ me(): Promise<Mine[]>; /** looks at them again, in case another device has brought an older one across */ renew?(): Promise<unknown>;
  homeIs(h: Home): void; live(f: (n: LiveNote) => void): () => void; missed(f: () => void): () => void; online: ReadonlySignal<boolean>; seen: ReadonlySignal<boolean>; sparing?(): boolean; ended?(): void; /** everyone's gone back to the older Chat: what's here is read, and nothing's sent */ reads?: true; face(account: string): string | null | undefined;
  now?(): number; pause?(ms: number): Promise<unknown>; draw?: Draw;
}
export type Here = ReturnType<typeof chatHere>;
const rest = (ms: number) => new Promise((ok) => { setTimeout(ok, ms); });
const cannot = (words: string) => new CallFailed('cannot', words), first = (name: string | undefined) => name?.trim().split(/\s+/)[0] || 'They';

export function chatHere(d: HereDeps) {
  // (`whole`: what this device keeps. `db`: that, with nothing past its 30 days, for everything but following InFlite and who's in a group: days.ts)
  const { db: whole, account, call, lock, me, online, seen, now, pause } = d, db = within(whole, now), own = { db, account, call, lock, online, seen, ...(now ? { now } : {}), ...(pause ? { pause } : {}) };
  const follow = wire({ ...own, db: whole, homeIs: d.homeIs, live: d.live, missed: d.missed, ...(d.sparing ? { sparing: () => d.sparing!() } : {}), ...(d.ended ? { ended: () => d.ended!() } : {}) }), files: Media = media({ ...own, ...(d.draw ? { draw: d.draw } : {}) });
  const kept = keeping({ ...own, me, ...(d.renew ? { renew: () => d.renew!() } : {}), together: (a, b) => trust.merged(a as Keys, b as Keys), look: follow.look, files });
  // (what couldn't be opened, or sent, may be now)
  let told = () => {}; const g: Groups = groups({ ...own, db: whole, me, kept, look: follow.look, older: follow.older, told: () => told() }), open = opener({ db: whole, account, me, groups: g }), send = sender({ ...own, me, groups: g, open, look: follow.look, older: follow.older, media: files });
  const show = shown({ ...own, open, wire: follow, kept, trust: { changed: g.changed, checked: g.checked, who: g.who }, going: send.going, face: d.face, short: inShort, links: linksIn }); told = () => { send.told(); show.again(); };
  /** There are keys here that there weren't: what wouldn't open may, and which list a group has. */
  const took = async () => { await g.afresh(); told(); };
  /** Whether the key InFlite gives others for this person is one of theirs. (Another device may have brought one across that this one hasn't got yet: it looks, once for each, before it says.) */
  const right = signal(true); let sure = '', second = ''; const mineIs = async () => {
    const m = await db.get('meta', 'me') as { v: ChatMe } | undefined; if (!m) return; const is = async () => (await me()).some((k) => trust.mineIsRight(k.key, m.v.key)); let ok = await is();
    if (!ok && d.renew && sure !== m.v.key) { sure = m.v.key ?? ''; await d.renew().catch(() => { sure = ''; }); ok = await is(); if (ok) await took(); } right.value = ok;
    // (what's locked to them takes the second key InFlite gives others. One that isn't this device's was made on another, and it looks, once for each)
    const kem = m.v.kem, had = (await me())[0]?.kems?.[0]; if (ok && kem && kem !== second && d.renew && (!had || await secondOf(had) !== kem)) { second = kem; await d.renew().then(took, () => { second = ''; }); }
  };
  const offs = [db.heard((w) => { if (w.some((x) => x.in === 'meta' && 'put' in x && x.put.k === 'me')) void mineIs().catch(() => {}); })];
  const start = (async () => { await g.start(); await mineIs(); if (!d.reads) await send.start(); })(); start.catch(() => {});
  const look = () => follow.look().catch(() => {});
  /** Asks for something, writes down what came of it, and then looks. No answer to what's new is on its way from the one to the other (as in send.ts): one made ready before would put back what there was, and what this says could be put over something newer. */
  const does = async <T>(ask: () => Promise<T>, made: (r: T) => Write[] | Promise<Write[]>): Promise<T> => { const r = await lock(FOLLOW, async () => { const r = await ask(), w = await made(r); if (w.length) await db.write(w); return r; }); await look(); await g.settled(); return r; };
  const row = (c: ChatRow | undefined): Write[] => c ? [{ in: 'chats', put: c }] : [];

  /* ---- who's in a group ---- */
  /** Somebody, with the key that's trusted for them: nobody's put in a group by one that isn't. */
  function them(a: string): InIt {
    const p = g.person(a), name = first(p?.name); if (!p?.key) throw cannot(p ? `${name} hasn’t set up a key for messages yet, so they can’t be in a group with you until they have.` : 'Only people you chat with can be in it.');
    if (g.changed(a)) throw cannot(`${name}’s key has changed. Check that it’s them first.`); return { account: a, key: trust.opens(g.keys.peek(), a, null)[0]! };
  }
  const join = async (chat: string, id: string, n: number, all: InIt[], what: { add?: string[]; out?: string[] }): Promise<ChatJoin> => ({ id, n, ...await sealSaid((await me())[0]!, { kind: 'join', chat, id, n }, { v: 1, n, ...what, all }, Object.fromEntries(all.map((p) => [p.account, p.key])), g.seconds(Object.fromEntries(all.map((p) => [p.account, p.key])))) });
  /** The next list, made of the one there is. If somebody else's change came first, it's made again of theirs. */
  async function change(chat: string, to: (all: InIt[]) => { all: InIt[]; add?: string[]; out?: string[] } | null, ask: (j: ChatJoin) => Promise<unknown>, /** somebody nobody added, who's to go */ odd?: string): Promise<void> {
    for (let i = 0; ; i++) {
      const own = odd ? await g.without(chat, odd) : null, t = own ? null : await g.toward(chat); if (t && 'why' in t) throw cannot(t.why !== 'no' ? t.why === 'who' ? 'InFlite’s list of who’s here isn’t the group’s own, so it can’t be changed. Look at who’s here first.' : t.said ? 'Someone here hasn’t set up a key for messages yet, so who’s in it can’t be changed until they have.' : 'Someone’s key here has changed. Check that it’s them first.' : t.said!);
      const l = own ?? await g.list(chat), next = l && (own ? { all: l.all, out: [odd!] } : to(l.all)); if (!l || !next) { if (l) return; throw new CallFailed('busy'); } const { all, ...what } = next;
      try { await ask(await join(chat, newChatId('msg'), l.n + 1, all, what)); break; } catch (e) { if (failed(e).code !== 'changed_elsewhere' || i > 3) throw e; await follow.look(); await g.settled(); }
    } await look(); await g.settled();
  }
  /** One that was asked for and never answered is asked for again as it was, so that there aren't two. */
  let making: { for: string; body: SendBody<'chat.group'> } | null = null;

  const pairWith = async (a: string) => (await db.all('chats')).find((c) => c.kind === 'pair' && !c.ended && !c.left && c.people.some((p) => p.account === a))?.id;
  /** The key whose numbers were last shown, by account. */ const compared = new Map<string, string>();
  async function asShown(a: string): Promise<string | undefined> { await g.settled(); const key = compared.get(a), p = g.person(a); if (key && p && p.key !== key) throw cannot(`${first(p.name)}’s key has changed since you looked, so compare the numbers again.`); return key; }
  /** Something that was said, or is still to go, with what's in it. */
  async function said(id: string, from = db): Promise<{ s: Pick<Said, 'id' | 'chat' | 'form' | 'was'> & Partial<Said>; body: Body } | null> {
    const s = await from.said(id); if (s) { const x = (await show.words([s])).get(id); return x && 'body' in x ? { s, body: x.body } : null; }
    const o = (await db.all('out')).find((x) => x.id === id && (x.do === 'say' || x.do === 'later')), l = o ? undefined : await db.get('later', id), b = o ? await open.waiting(o) as Body | null : l ? await open.later(l) : null, chat = o?.chat ?? l?.chat; return b && chat ? { s: { id, chat, form: 2 }, body: b } : null;
  }
  async function fileIn(line: string, file: string): Promise<{ s: Pick<Said, 'id' | 'chat' | 'form' | 'was'> & Partial<Said>; f: Sent }> { const x = await said(line), f = x?.body.files?.find((y) => y.id === file); if (!x || !f) throw new CallFailed('not_found', 'That isn’t here any more.'); return { s: x.s, f }; }
  /** A file in a message as an address, for as long as anybody's using it. */
  function photo(line: string, file: string) {
    const url = signal<string | null | undefined>(undefined); return { url: url as ReadonlySignal<string | null | undefined>, use() {
      let over = false, off = () => {}; void fileIn(line, file).then(({ s, f }) => { if (over) return; const l = files.look(s, f), leave = l.use(), stop = effect(() => { url.value = l.url.value; }); off = () => { stop(); leave(); }; }, () => { if (!over) url.value = null; }); return () => { over = true; off(); };
    } };
  }
  /** Who's read something, as it is now, for whatever's drawing it: worked out again as the chat's people read on. */
  const NOBODY: ReadBy = { read: [], got: [], not: [], silent: [] }, reads = new Map<string, { v: ReturnType<typeof signal<ReadBy>>; of: unknown }>();
  function readBy(id: string): ReadBy {
    const of = show.chats.value; let r = reads.get(id); if (!r) { r = { v: signal<ReadBy>(NOBODY), of: undefined }; reads.set(id, r); if (reads.size > 20) reads.delete(reads.keys().next().value!); }
    if (r.of !== of) { const at = r; at.of = of; void show.readBy(id).then((v) => { if (at.of === of && JSON.stringify(v) !== JSON.stringify(at.v.peek())) at.v.value = v; }, () => {}); } return r.v.value ?? NOBODY;
  }
  const search = searcher({ db, account, shown: show, ...(now ? { now } : {}), ...(pause ? { pause } : {}) });
  /** What was being written has been said, so it's put away. Not if it's something else: a card sent meanwhile, or what they've begun to write, or gone on to, while a photo was being made ready. (The last
   *  few letters of what was said may not have been kept before it went.) */
  async function wrote(chat: string, { t, card }: Draft): Promise<void> {
    await kept.written(chat); const had = await kept.draft(chat), [is, was] = [t.trim(), had?.t.trim() ?? '']; if (!had || was && (!is || !is.startsWith(was)) || !is && card && had.files) return; await kept.write(chat, { t: '' });
  }

  return {
    db, wire: follow, media: files, kept, groups: g, open, send, shown: show, start, look, search: (q: string, chat?: string): Promise<Found[]> => search(q, chat),
    /** This person's keys are others now, or more. */ async rekeyed() { await start; await took(); await mineIs(); },
    right: right as ReadonlySignal<boolean>, warned: g.warned, readBy, photo,
    /** Whatever can go goes, for a while: before signing out, when what's left would be lost. */
    async flush(ms = 8000) { await start; await kept.flush().catch(() => {}); send.told(); for (let i = 0; online.peek() && i < ms / 100 && (await db.all('out')).some((o) => !o.trouble && !(o.next && o.next > (now ?? Date.now)())); i++) await rest(100); },
    // (it's said by now, whether or not what was being written can be put away: told that it wasn't, they'd say it again)
    async say(chat: string, what: Draft) { if (await send.say(chat, what) !== null) await wrote(chat, what).catch(() => {}); },
    /** Done once it's shown. */ async mark(id: string, m: MarkTo | null) { await send.mark(id, m); await show.line(id); },
    /** What's being written in answer to one of them isn't any more: there'd be nothing of it to quote, and the box would go on saying that it is. */
    async hide(ids: string[]) {
      const chat = (await Promise.all(ids.map((id) => db.said(id)))).find((s) => s)?.chat; await send.hide(ids); if (!chat) return;
      await kept.written(chat).catch(() => {}); const had = await kept.draft(chat).catch(() => null); if (!had?.re || !ids.includes(had.re)) return; const { re: _, ...rest } = had; await kept.write(chat, rest).catch(() => {}); show.redraft(chat);
    },
    async later(chat: string, what: Draft, due: number) { await send.later(chat, what, due); await wrote(chat, what).catch(() => {}); },
    async forward(ids: string[], chats: string[], words?: string) {
      // (everything's had and opened before any of it goes)
      const all: { body: Body; files: Omit<Put, 'id'>[]; ids: string[] }[] = []; for (const id of ids) {
        const x = await said(id); if (!x) throw cannot('That can’t be opened on this device, so it can’t be forwarded.'); if (sooner(x.s.fade) || sooner(g.row(x.s.chat)?.fade)) throw cannot('Messages here go after they’re read, so they can’t be forwarded.'); const f = x.body.files ?? []; if (f.some((y) => y.once)) throw cannot('Something to be seen once can’t be forwarded.'); const files: Omit<Put, 'id'>[] = [];
        for (const y of f) files.push({ file: await files_(x.s, y), kind: y.kind, ...(y.name ? { name: y.name } : {}), ...(y.alt ? { alt: y.alt } : {}), ...(y.secs ? { secs: y.secs } : {}), ...(y.peaks ? { peaks: y.peaks } : {}) }); all.push({ body: x.body, files, ids: f.map((y) => y.id) });
      }
      // (and made ready for every chat, so that it goes to all of them or none)
      if (words) wordsFit(words); const going: { chat: string; body: Body; out: OutFile[] }[] = [], ready: string[] = [];
      try {
        for (const chat of chats) for (const { body: { t, card }, files: f, ids: of } of all) {
          const sent: Sent[] = [], out: OutFile[] = []; for (const [i, p] of f.entries()) { const r = await files.ready(chat, { ...p, id: `${of[i]} ${newChatId('cfl')}` }); sent.push(r.sent); out.push(r.out); ready.push(r.out.id); }
          going.push({ chat, body: { v: 1, ...(t ? { t } : {}), ...(sent.length ? { files: sent } : {}), ...(card ? { card } : {}), fwd: true }, out });
        }
        await send.putAll(chats.flatMap((chat) => [...going.filter((x) => x.chat === chat).map((x) => ({ chat, body: x.body, files: x.out })), ...(words?.trim() ? [{ chat, body: { v: 1 as const, t: words.replaceAll('\u0000', '') }, files: [] }] : [])]));
      } catch (e) { await files.drop(ready).catch(() => {}); throw e; }
    },
    fileOf: async (line: string, file: string) => { const { s, f } = await fileIn(line, file); return files.file(s, f); }, 
    drawnOnce: (file: string) => drawnOnce(db, file), /** This is the once (once.ts). */ async openOnce(line: string, file: string) { const { f } = await fileIn(line, file), s = await db.said(line); if (!s) throw cannot('That hasn’t been sent yet.'); return seeOnce({ db, call, account, ...(now ? { now } : {}), ...(pause ? { pause } : {}) }, s, f); },

    /* ---- whether it's them ---- */
    // (what's agreed to is the key whose numbers they were shown: InFlite may give another before they press)
    async safety(a: string): Promise<{ digits: string[]; checked?: number; changed: boolean }> {
      await g.settled(); const p = g.person(a), had = Object.hasOwn(g.keys.peek().who, a) ? g.keys.peek().who[a] : undefined, key = p?.key ?? had?.key, [mine] = await me(); if (!key || !mine) throw cannot(`${first(p?.name)} hasn’t set up a key for messages yet.`); compared.set(a, key);
      const before = p && !p.came && p.gen1 ? await open.before() : undefined, changed = g.changed(a), checked = g.checked(a); return { digits: before ? await safetyGen1(before, gen1.toJwk(mine.key), p!.gen1!, gen1.toJwk(key)) : await safety(mine.key, key), ...(checked && !changed ? { checked: had?.when ?? 0 } : {}), changed };
    },
    trust: async (a: string) => g.agree(a, await asShown(a)), async check(a: string, on: boolean) { if (on) { const key = await asShown(a); if (g.changed(a)) await g.agree(a, key); } await g.check(a, on); },
    async isTheirs(a: string, key: string) { await g.settled(); return !g.changed(a) && trust.opens(g.keys.peek(), a, null)[0] === key; },

    /* ---- starting, and stopping ---- */
    async ask(who: { account: string } | { handle: string }) { const r = await does(() => call('chat.ask', { body: who }), (r) => row(r.chat)); return { state: r.state, ...(r.chat ? { chat: r.chat.id } : {}) }; },
    async answer(id: string, yes: boolean) { const { chat } = await does(() => call('chat.answer', { params: { id }, body: { yes } }), (r) => [{ in: 'asks', drop: id }, ...row(r.chat)]); return chat?.id; },
    async unask(id: string) { await does(() => call('chat.unask', { params: { id } }).catch((e) => { if (failed(e).code !== 'not_found') throw e; }), () => [{ in: 'asks', drop: id }]); },
    async link() { const { url, until } = await call('chat.link'); return { url, until: Date.parse(until) }; },
    async linkFrom(code: string) { const { account: a, name } = await call('chat.link.read', { body: { code } }), chat = await pairWith(a); return { account: a, name, own: a === account, ...(chat ? { chat } : {}) }; },
    async takeLink(code: string) { const { chat } = await does(() => call('chat.ask', { body: { code } }), (r) => row(r.chat)); if (!chat) throw new CallFailed('cannot', 'That link can’t be used any more. Ask them for another.'); return chat.id; },
    async group(name: string, who: string[]) {
      await g.settled(); const others = [...new Set(who)].filter((a) => a !== account), all = [{ account, key: (await me())[0]!.key }, ...others.map(them)], what = JSON.stringify([name.trim(), all]);
      if (making?.for !== what) { const id = newChatId('cht'); making = { for: what, body: { id, name: name.trim(), people: others, join: await join(id, newChatId('msg'), 1, all, { add: others }) } }; } const { body } = making, { chat } = await does(() => call('chat.group', { body }).catch((e) => { if (!WAITS.has(failed(e).code)) making = null; throw e; }), (r) => { making = null; return row(r.chat); }); return chat.id;
    },
    async add(chat: string, who: string[]) { await g.settled(); for (const p of who.map(them)) await change(chat, (all) => all.some((x) => x.account === p.account) ? null : { all: [...all, p], add: [p.account] }, (j) => call('chat.add', { params: { id: chat, account: p.account }, body: { join: j } })); },
    takeOut: (chat: string, a: string) => change(chat, (all) => all.some((x) => x.account === a) ? { all: all.filter((x) => x.account !== a), out: [a] } : null, (j) => call('chat.out', { params: { id: chat, account: a }, body: { join: j } }).catch((e) => { /* (they're out already) */ if (failed(e).code !== 'not_found') throw e; }), a),
    // (with nothing sealed, so that somebody can always leave, whatever's the matter with who's there)
    async leave(chat: string) { await call('chat.out', { params: { id: chat, account }, body: {} }); await look(); await g.settled(); },
    async rename(chat: string, name: string) { await does(() => call('chat.change', { params: { id: chat }, body: { name } }), (r) => row(r.chat)); },
    async picture(chat: string, jpeg: Blob) { await does(() => call('chat.picture', { params: { id: chat }, body: jpeg }), async ({ picture }) => { const c = await db.get('chats', chat); return row(c && { ...c, picture }); }); },
    async fade(chat: string, days: 1 | 7 | 30 | null) { await does(() => call('chat.fade', { params: { id: chat }, body: { days } }), (r) => row(r.chat)); },
    async end(chat: string) { await does(() => call('chat.end', { params: { id: chat } }), async () => { const c = await db.get('chats', chat); return row(c && { ...c, ended: true }); }); },
    async block(a: string, on: boolean) { await call(on ? 'chat.block' : 'chat.unblock', { params: { account: a } }); await look(); }, blocked: async () => (await call('chat.blocks')).blocked,
    // (all that was ticked or nothing: whoever's told of it, and whoever tells, would each think there was no more)
    async report(a: string, what: Report, lines: Ticked[]) {
      // (from all that's kept: one that's come to its 30 days since it was ticked can still be opened, until InFlite has let go of it too)
      const all: NonNullable<SendBody<'chat.report'>['said']> = []; for (const l of lines) {
        const x = await said(l.id, whole); if (x?.s.at && x.s.by) { const k = await open.key(x.s as Said); all.push({ msg: l.id, ...(k ? { k } : {}), at: x.s.at, by: x.s.by, t: (x.body.t?.trim() ? x.body.t : inShort(x.body)).slice(0, 2000) }); continue; }
        // (taken back since they ticked it: there's no key to it any more, so it goes as they had it, and whoever reads it is told that)
        const s = await whole.said(l.id); if (s && !s.back) throw cannot('One of those messages can’t be opened on this device, so it can’t be sent. Untick it, then send again.'); all.push({ msg: l.id, at: new Date(l.at).toISOString(), by: l.by, t: l.t.slice(0, 2000) });
      }
      try { await call('chat.report', { body: { ...what, about: a, said: all } }); }
      catch (e) {
        // (InFlite hasn't got one of them at all by now: which, so that the rest can go)
        if (failed(e).code !== 'not_found' || !lines.length) throw e; await look(); const gone: Ticked[] = []; for (const l of lines) if (!await db.said(l.id)) gone.push(l); if (!gone.length) throw e;
        throw cannot(`${listOf(gone.map((l) => `“${cut(l.t.replace(/\s+/g, ' ').trim(), 40)}”`))} ${gone.length > 1 ? 'have' : 'has'} gone from InFlite, so ${gone.length > 1 ? 'they' : 'it'} can’t be sent. Untick ${gone.length > 1 ? 'them' : 'it'}, then send again.`);
      }
    },
    async setMe(to: SendBody<'chat.set'>) { await does(() => call('chat.set', { body: to }), (v: ChatMe) => [{ in: 'meta', put: { k: 'me', v } }]); },
    async onDevice() { const [all, n] = await Promise.all([db.all('said'), files.size()]); return { messages: all.filter((s) => !s.note && !s.back).length, files: n }; },
    stop() { for (const f of offs) f(); send.stop(); show.stop(); g.stop(); kept.stop(); files.stop(); follow.stop(); },
  };
  function files_(s: Parameters<Media['file']>[0], f: Sent) { return files.file(s, f); }
}
