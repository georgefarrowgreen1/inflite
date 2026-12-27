// Following InFlite: what's changed since this device last asked, and, when nothing else is wanted, what was said before that, until all of it's here.
//
// The rows and the number they go up to are written together or not at all, so asking from the number that's kept is always enough. Everything that's
// asked and then written is done one at a time, across tabs: a page of older messages that was on its way while one of them was taken back would
// otherwise bring it back, and nobody would say again that it's gone.
import { signal, type ReadonlySignal } from '@preact/signals';
import { failed, type Call } from '@inflite/client';
import type { AnswerOf, ChatMe, ChatRow, LiveNote, MarkRow, Said } from '@inflite/contract';
import type { Home } from './home.ts';
import { isList, isPast, isWhole, sooner } from './days.ts';
import { KEEPING, isGuarded, isSent } from './kept.ts';
import type { ChatDb, Kept, Meta, Write } from './store.ts';

export interface WireDeps {
  db: ChatDb; account: string; call: Call; /** one at a time, across tabs */ lock<T>(name: string, go: () => Promise<T>): Promise<T>;
  homeIs(h: Home): void; /** the stream's notes */ live(f: (n: LiveNote) => void): () => void; /** hears whenever something may have been missed */ missed(f: () => void): () => void;
  online: ReadonlySignal<boolean>; /** the page is being looked at */ seen: ReadonlySignal<boolean>; /** this device is sparing with data */ sparing?(): boolean; /** the sign-in's over: whoever sees to that is told */ ended?(): void;
  now?(): number; pause?(ms: number): Promise<unknown>;
}
export interface Wire {
  /** `opening` until this device has something to show, or has been told there's nothing. */ state: ReadonlySignal<'opening' | 'ready' | 'offline' | 'away'>;
  /** Asks now. Settles once everything up to this moment is here, or throws why it can't be. */ look(): Promise<void>;
  /** Fetches more of what was said before what's here in a chat. True when that's all of it. */ older(chat: string): Promise<boolean>;
  /** From this day on, everything's here; null once all of it is. */ lookingBack: ReadonlySignal<string | null>;
  /** Who's typing, by chat: their accounts. */ typing: ReadonlySignal<ReadonlyMap<string, readonly string[]>>;
  /** Looking at a chat, or not any more. It's said again for as long as it's looked at, and typing no more often than it needs to be. */ here(chat: string, open: boolean, typing?: boolean): void;
  stop(): void;
}
/** How many older ones are fetched at once, how long there is between two such pages, and how long after something's gone wrong it's tried again: twice as long each time, up to the last. */
export const OLDER = 200, BREATH = 400, AGAIN = 2000, SELDOM = 60e3;
/** InFlite takes it that a chat's open for 75 seconds after it's told so. Someone's typing until they've said nothing for `TYPES`, and while they are it's said every `SAYS`. */
export const HERE = 45e3, TYPES = 9e3, SAYS = 4e3;
const DAY = 864e5, HOUR = 36e5;
/** Held from asking what's new, or what was said before, until that's written down here. (send.ts holds it too, for what an answer made ready earlier would undo.) */
export const FOLLOW = 'inflite:chat:follow';

/** When something that fades goes, by the same sum as InFlite's, where this device can do it: so long after it's been read, once all the others have. In a group only InFlite
 *  knows when that was for someone else's, and where somebody doesn't show when they've read things it goes by other rules: those go when InFlite says so. */
export function goesAt(s: Said, c: Pick<ChatRow, 'kind'> | null | undefined, me: { account: string; receipts: boolean }): number | undefined {
  const days = sooner(s.fade); return days && s.readOn && !s.back && !s.note && me.receipts && (s.by === me.account || c?.kind === 'pair') ? Date.parse(s.readOn) + days * DAY : undefined;
}
/** How far back this device has gone in a chat without a gap. */
export const backOf = async (db: ChatDb, chat: string): Promise<string | true | undefined> => (await db.get('meta', `back:${chat}`))?.v as string | true | undefined;
const back = (chat: string, v: string | true): Write => ({ in: 'meta', put: { k: `back:${chat}`, v } }), most = (all: string[]) => all.reduce((a, b) => a > b ? a : b), least = (all: string[]) => all.reduce((a, b) => a < b ? a : b);

type Sync = AnswerOf<'chat.sync'>;
export function wire(d: WireDeps): Wire {
  const { db, account } = d, now = d.now ?? Date.now, pause = d.pause ?? ((ms: number) => new Promise((ok) => { setTimeout(ok, ms); }));
  const state = signal<'opening' | 'ready' | 'offline' | 'away'>('opening'), lookingBack = signal<string | null>(null), typing = signal<ReadonlyMap<string, readonly string[]>>(new Map());
  let over = false, me: ChatMe | null = null; const who = () => ({ account, receipts: me?.receipts ?? true });

  /* ---- what it's told, written down ---- */
  const cleared = (): Write => ({ in: 'meta', put: { k: 'cleared', v: now() } });
  /** Some of what was said, with every mark there is on each of those. What's here and newer stays, as does what's faded, or past its 30 days, gone. */
  async function put(said: Said[], marks: MarkRow[], chats: Map<string, ChatRow>, fresh = false): Promise<Write[]> {
    const ids = said.map((s) => s.id), had = new Map(fresh ? [] : (await Promise.all(ids.map((id) => db.said(id)))).flatMap((s) => s ? [[s.id, s] as const] : [])), w: Write[] = [], not = new Set<string>();
    for (const c of new Set(said.filter((s) => s.fade).map((s) => s.chat))) if (!chats.has(c)) { const r = await db.get('chats', c); if (r) chats.set(c, r); }
    for (const s of said) {
      const was = had.get(s.id), goes = goesAt(s, chats.get(s.chat), who()), past = isPast(s, now()) && !isList(s); if (past) w.push(cleared()); if (past || goes !== undefined && goes <= now()) { not.add(s.id); if (was) w.push(...without(was)); continue; }
      // (an answer to something done here can come before a page that was made ready earlier)
      if (was && (was.n > s.n || was.back && !s.back)) continue;
      if (was && was.at !== s.at) w.push({ in: 'said', drop: [was.chat, was.at] });
      for (const f of s.back ? was?.files ?? [] : s.files.filter((f) => f.gone)) w.push({ in: 'files', drop: f.id });
      // (nor is one that's been seen once, here, there to be seen again, by an answer from before it was)
      const seen = new Set(was?.files.flatMap((f) => f.once && f.opened.includes(account) ? [f.id] : [])); w.push({ in: 'said', put: seen.size ? { ...s, files: s.files.map((f) => seen.has(f.id) && !f.opened.includes(account) ? { ...f, opened: [...f.opened, account] } : f) } : s });
    }
    const on = new Set(marks.filter((m) => m.body).map((m) => `${m.msg} ${m.by}`)); if (!fresh) for (const m of await db.marksOn(ids)) if (!on.has(`${m.msg} ${m.by}`) || not.has(m.msg)) w.push({ in: 'marks', drop: [m.msg, m.by] });
    // (one on something this device hasn't got comes again with it)
    for (const m of marks) if (!not.has(m.msg) && (fresh || ids.includes(m.msg) || await db.said(m.msg))) w.push(m.body ? { in: 'marks', put: m } : { in: 'marks', drop: [m.msg, m.by] }); return w;
  }
  /** One that isn't there any more. (Its marks are looked for by whoever has more than one to let go of.) */
  const without = (s: Said, marks: MarkRow[] = []): Write[] => [{ in: 'said', drop: [s.chat, s.at] }, ...marks.map((m): Write => ({ in: 'marks', drop: [m.msg, m.by] })), ...s.files.map((f): Write => ({ in: 'files', drop: f.id }))];
  const gone = async (all: Said[]): Promise<Write[]> => { const marks = await db.marksOn(all.map((s) => s.id)); return all.flatMap((s) => without(s, marks.filter((m) => m.msg === s.id))); };
  /** What's kept for oneself. One that's been changed here since isn't written over, nor keys or a list: kept.ts puts the two together. */
  async function keeps(r: Sync, whole: boolean): Promise<Write[]> {
    const w: Write[] = [], here = new Map((whole ? await db.all('kept') : (await Promise.all(r.kept.map((k) => db.get('kept', k.name)))).flatMap((k) => k ? [k] : [])).map((k) => [k.name, k]));
    const all = whole ? [...r.kept, ...[...here.values()].filter((k) => isSent(k.name) && !r.kept.some((x) => x.name === k.name)).map(({ name }) => ({ name, box: '', version: 0 }))] : r.kept;
    for (const k of all) {
      const had = here.get(k.name); // (the very same under another number wouldn't open again)
      if (!had || had.box === k.box && (!k.box || had.version === k.version) || !had.mine && !(had.box && isGuarded(k.name))) { w.push({ in: 'kept', put: { name: k.name, box: k.box, version: k.version } }); continue; }
      // (the one ours was made from is no news)
      if (!had.mine || k.version !== had.version - 1) w.push({ in: 'kept', put: { ...had, theirs: { box: k.box, version: k.version } } satisfies Kept });
    }
    return w;
  }
  /** One answer. `whole`: it's everything, so what's here and isn't in it has gone. What's still to go stays. */
  async function take(r: Sync, whole: boolean): Promise<void> {
    if (r.me) me = r.me; const chats = new Map(r.chats.map((c) => [c.id, c])), w: Write[] = [];
    if (whole) { for (const t of ['chats', 'people', 'said', 'marks', 'asks', 'later'] as const) w.push({ in: t, clear: true }); for (const m of await db.all('meta')) if (m.k.startsWith('back:')) w.push({ in: 'meta', drop: m.k }); }
    else {
      w.push(...await gone((await Promise.all(r.out.said.map((id) => db.said(id)))).flatMap((s) => s ? [s] : [])));
      for (const id of r.out.chats) w.push({ in: 'chats', drop: id }, { in: 'meta', drop: `back:${id}` }, ...await gone(await db.page(id, { most: Infinity })));
      for (const id of r.out.asks) w.push({ in: 'asks', drop: id }); for (const id of r.out.later) w.push({ in: 'later', drop: id });
    }
    if (r.me) w.push({ in: 'meta', put: { k: 'me', v: r.me } }); for (const p of r.people) w.push({ in: 'people', put: p }); for (const c of r.chats) w.push({ in: 'chats', put: c }); for (const a of r.asks) w.push({ in: 'asks', put: a }); for (const l of r.later) w.push({ in: 'later', put: l });
    if (whole) w.push({ in: 'meta', drop: 'cleared' }); w.push(...await put(r.said, r.marks, chats, whole));
    // (what's come by itself may be an old one that was changed, with others between it and the rest that this device has never had. So where nothing's been
    //  gone back through yet, that begins at the newest, and never at the oldest there happens to be)
    for (const c of r.chats) { const at = r.said.flatMap((s) => s.chat === c.id ? [s.at] : []); if (!c.last) w.push(back(c.id, true)); else if (at.length && (whole || (await backOf(db, c.id)) === undefined && most(at) >= c.last)) w.push(back(c.id, whole ? least(at) : most(at))); }
    w.push({ in: 'meta', put: { k: 'seq', v: r.seq } });
    if (over) return; if (r.kept.length || whole) await d.lock(KEEPING, async () => { const k = await keeps(r, whole); if (!over) await db.write([...w, ...k]); }); else await db.write(w);
    for (const s of r.said) types(s.chat, s.by, false);
  }
  /** Tells whoever wrote what's come that it has. */
  async function reached(said: Said[]): Promise<void> {
    if (!me?.receipts) return; const at = new Map<string, string>(); for (const s of said) if (s.by !== account && !s.note && s.at > (at.get(s.chat) ?? '')) at.set(s.chat, s.at);
    for (const [chat, got] of at) { const c = await db.get('chats', chat), mine = c?.people.find((p) => p.account === account); if (over) return; if (c && !c.left && !c.ended && got > (mine?.got ?? '') && got > c.mine.read) await d.call('chat.read', { params: { id: chat }, body: { got } }).catch(() => {}); }
  }

  /** This device's clock was well ahead when it last took away what's past its 30 days, so some of that wasn't: all of it's fetched again. */
  const tooSoon = async () => ((await db.get('meta', 'cleared'))?.v as number | undefined ?? 0) > now() + HOUR;

  /* ---- asking ---- */
  let going: Promise<void> | null = null, more = false, tries = 0, last = -Infinity, waiting = 0;
  async function follow(come: Said[]): Promise<void> {
    for (let r: Sync | undefined; !over && r?.more !== false;) {
      const since = (await db.get('meta', 'seq'))?.v as number | undefined; let whole = since === undefined || await tooSoon(); r = await d.call('chat.sync', { query: whole ? {} : { since } });
      // (what's here stays until there's all of it to put in its place)
      if (r.again && !over) { whole = true; r = await d.call('chat.sync', { query: {} }); } if (over) return; d.homeIs(r.home); await take(r, whole); come.push(...r.said);
    }
  }
  function look(): Promise<void> {
    if (over) return Promise.resolve(); if (going) { more = true; return going; } const come: Said[] = []; waiting++;
    return going = (async () => {
      try { do { more = false; await d.lock(FOLLOW, () => follow(come)); } while (more && !over); if (over) return; tries = 0; last = now(); state.value = 'ready'; }
      catch (e) {
        if (over) return; const f = failed(e); state.value = f.code === 'offline' ? 'offline' : 'away'; if (f.code === 'signed_out') d.ended?.();
        const mine = waiting; void pause(Math.max((f.retry ?? 0) * 1000, Math.min(SELDOM, AGAIN * 2 ** tries++))).then(() => { if (mine === waiting && d.seen.peek()) ask(); }); throw f;
      } finally { going = null; }
      void reached(come).catch(() => {}); void fill(); void fade();
    })();
  }
  const ask = () => { void look().catch(() => {}); };

  /* ---- what was said before ---- */
  const older = (chat: string): Promise<boolean> => d.lock(FOLLOW, async () => {
    const before = await backOf(db, chat); if (before === true || over) return true;
    const r = await d.call('chat.older', { params: { id: chat }, query: { ...(before ? { before } : {}), limit: OLDER } }); if (over) return true; const all = !r.more || !r.said.length;
    await db.write([...await put(r.said, r.marks, new Map()), back(chat, all || least(r.said.map((s) => s.at)))]); return all;
  });
  /** The chats that aren't whole yet, the one with the newest message first. */
  async function unfinished(): Promise<{ id: string; from: string }[]> {
    const [chats, meta] = await Promise.all([db.all('chats'), db.all('meta')]), at = new Map(meta.map((m) => [m.k, m.v] as const));
    return chats.sort((a, b) => (a.last ?? '') < (b.last ?? '') ? 1 : -1).flatMap((c) => { const v = at.get(`back:${c.id}`) as Extract<Meta, { k: `back:${string}` }>['v'] | undefined; return v === true ? [] : [{ id: c.id, from: v ?? c.last ?? '' }]; });
  }
  /** Those InFlite won't give any more of, for now. */ const shut = new Set<string>();
  let filling = false, resting = false; const quiet = () => d.online.peek() && d.seen.peek() && !d.sparing?.() && !over;
  async function fill(): Promise<void> {
    if (filling) return; filling = true;
    try { for (;;) { const left = (await unfinished()).filter((c) => !shut.has(c.id)); if (over) return; lookingBack.value = left.length ? most(left.map((c) => c.from)) || null : null; if (!left.length || !quiet()) return; const { id } = left[0]!; try { await older(id); } catch (e) { if (failed(e).code !== 'not_found') throw e; shut.add(id); } await pause(BREATH); } } catch { if (!resting) { resting = true; void pause(SELDOM).then(() => { resting = false; if (!over) void fill(); }); } } finally { filling = false; }
  }
  /** Lets go of what's faded, and of what's past its 30 days, and is here again when the next one fades. (What's past isn't shown, cleared or not, so that's only looked for as it opens, when it's looked at again and after asking.) */
  let fades = 0, /** when what's past was last looked for: that's all of it to go through */ looked = -Infinity;
  /** What there is to read in the chats these went from: as InFlite will say it, for a device that can't hear it now. */
  const fewer = async (went: Said[]): Promise<Write[]> => (await Promise.all([...new Set(went.map((s) => s.chat))].map(async (id): Promise<Write[]> => {
    const c = await db.get('chats', id); if (!c?.mine.unread || !isWhole(await backOf(db, id), now())) return [];
    const n = (await db.page(id, { after: c.mine.read, most: Infinity })).filter((s) => s.by !== account && !s.note && !s.back && !isPast(s, now())).length; return n < c.mine.unread ? [{ in: 'chats', put: { ...c, mine: { ...c.mine, unread: n } } }] : [];
  }))).flat();
  async function fade(): Promise<void> {
    const mine = ++fades, next = await d.lock(FOLLOW, async () => {
      const all = await db.fading(), chats = new Map((await Promise.all([...new Set(all.map((s) => s.chat))].map((c) => db.get('chats', c)))).map((c) => [c?.id, c])), at = all.flatMap((s) => { const goes = goesAt(s, chats.get(s.chat), who()); return goes === undefined ? [] : [{ s, goes }]; }), due = at.filter((x) => x.goes <= now()).map((x) => x.s), went = new Set(due.map((s) => s.id)), t = now(), past = Math.abs(t - looked) < HOUR ? [] : (await db.all('said')).filter((s) => isPast(s, t) && !isList(s) && !went.has(s.id)); looked = Math.abs(t - looked) < HOUR ? looked : t;
      if (due.length && !over) await db.write(await gone(due)); if (past.length) { const w = [...await gone(past), ...await fewer(past), cleared()]; if (!over) await db.write(w); }
      return Math.min(...at.filter((x) => x.goes > now()).map((x) => x.goes));
    }).catch(() => Infinity);
    if (next !== Infinity && !over && mine === fades) void pause(Math.min(HOUR, next - now())).then(() => { if (mine === fades && !over) void fade(); });
  }

  /* ---- who's typing, and looking ---- */
  const until = new Map<string, number>();
  function types(chat: string, by: string, on: boolean): void {
    const key = `${chat} ${by}`, had = typing.peek().get(chat) ?? []; if (by === account || !on && !had.includes(by)) return;
    const n = now() + TYPES; if (on) { until.set(key, n); void pause(TYPES).then(() => { if (until.get(key) === n) types(chat, by, false); }); } else until.delete(key); if (on === had.includes(by)) return;
    const to = new Map(typing.peek()), all = on ? [...had, by] : had.filter((x) => x !== by); if (all.length) to.set(chat, all); else to.delete(chat); typing.value = to;
  }
  /** The chat that's open, when InFlite was last told of it, and of typing in it. */
  let at: { chat: string; told: number; typed: number } | null = null, beat = 0;
  const say = (chat: string, body: { open: boolean; typing?: boolean }) => { if (d.online.peek() && !over) void d.call('chat.here', { params: { id: chat }, body }).catch(() => {}); };
  function tell(typed?: boolean): void {
    if (!at || !d.seen.peek()) return; at.told = now(); if (typed !== undefined) at.typed = typed ? now() : 0; say(at.chat, { open: true, ...(typed === undefined ? {} : { typing: typed }) });
    const mine = ++beat; void pause(HERE).then(() => { if (mine === beat && !over) tell(); });
  }
  function here(chat: string, open: boolean, typed?: boolean): void {
    if (over) return; if (!open) { if (at?.chat === chat) { at = null; beat++; say(chat, { open: false }); } return; }
    if (at?.chat !== chat) { if (at) say(at.chat, { open: false }); at = { chat, told: 0, typed: 0 }; tell(typed && me?.typing !== false ? true : undefined); return; }
    if (typed && me?.typing !== false && now() - at.typed >= SAYS) tell(true); else if (typed === false && at.typed) tell(false); else if (now() - at.told >= HERE) tell();
  }

  /* ---- when it's asked ---- */
  let begun = false;
  const off = [
    // (another tab may have been the one that was told what they've chosen)
    db.heard((all) => { for (const x of all) if (x.in === 'meta' && 'put' in x && x.put.k === 'me') me = x.put.v as ChatMe; }),
    d.live((n) => { if (n.t === 'changed' && n.kind === 'chat') ask(); else if (n.t === 'typing') types(n.chat, n.who, n.on); }), d.missed(ask),
    d.online.subscribe((on) => { if (!begun) return; if (on) { ask(); tell(); } else state.value = 'offline'; }),
    d.seen.subscribe((on) => { if (!begun) return; if (on) { void fade(); tell(); if (state.peek() !== 'ready' || now() - last > SAYS * 5) ask(); else void fill(); } else if (at) say(at.chat, { open: false }); }),
  ];
  void (async () => { const [who, seq] = await Promise.all([db.get('meta', 'me'), db.get('meta', 'seq')]).catch(() => []); if (over) return; me = who?.v as ChatMe | undefined ?? null; begun = true; if (seq && state.peek() === 'opening') state.value = d.online.peek() ? 'ready' : 'offline'; void fade(); ask(); })();
  return { state, look, older, lookingBack, typing, here, stop() { over = true; for (const f of off) f(); if (at) { const { chat } = at; at = null; if (d.online.peek()) void d.call('chat.here', { params: { id: chat }, body: { open: false } }).catch(() => {}); } } };
}
