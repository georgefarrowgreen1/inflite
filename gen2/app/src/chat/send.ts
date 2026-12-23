// Sending: everything done here that InFlite hasn't got, in `out`, until it has. Each is on this device before anything's asked, so it's never lost, and in the order it was done within a
// chat. What's in it is sealed to oneself while it waits, and for the others only as it goes: whoever's joined by then, or has a new key, is right.
//
// An answer can be lost after InFlite has done what was asked. So nothing's thought not to have happened because nobody said that it did: the same bytes are sent again under the same id,
// which InFlite knows; and when they can't be the same (the page was shut), what's there is looked at before anything's said to have gone wrong.
//
// Two locks. `SEND` is held for a chat while something of its goes, so that two tabs send one; that can be minutes, for a film. `OUT` is held for a moment, while a row's read and changed:
// what hasn't set off yet may still be changed or thrown away, and `tries` says whether it has. Something about oneself alone (read, pinned, deleted) doesn't wait for what's being sent.
import { signal, type ReadonlySignal } from '@preact/signals';
import { CallFailed, failed, messages, type Call } from '@inflite/client';
import type { ChatRow, LaterRow, MarkRow, Said } from '@inflite/contract';
import { LockError, sealKept, sealSaid, type About, type Mine as Key } from '@inflite/crypto';
import type { Body, Card, Draft, Mark, MarkTo, Sent } from './index.ts';
import type { Media } from './media.ts';
import type { Groups, Toward } from './groups.ts';
import { waitingName, type Opening } from './open.ts';
import { MOST, cut, inShort } from './body.ts';
import { isStale } from './days.ts';
import { FOLLOW } from './wire.ts';
import { newChatId, newTurn, type ChatDb, type Doing, type Mine, type Out, type OutFile, type Trouble, type Write } from './store.ts';

export interface SendDeps {
  db: ChatDb; account: string; call: Call; /** one at a time, across tabs */ lock<T>(name: string, go: () => Promise<T>): Promise<T>; /** this person's Chat keys, the one in use first */ me(): Promise<Key[]>;
  groups: Pick<Groups, 'toward' | 'row' | 'person' | 'settled'>; open: Pick<Opening, 'said' | 'waiting' | 'later' | 'mark'>; /** everything that's new (wire.ts) */ look(): Promise<void>; /** more of what was said before in a chat; true when that's all of it */ older(chat: string): Promise<boolean>; media: Pick<Media, 'ready' | 'up' | 'drop'>;
  online: ReadonlySignal<boolean>; now?(): number; pause?(ms: number): Promise<unknown>;
}
export interface Sender {
  /** Those going at this moment, by `turn`, and how much of their files is up, 0 to 1. */ going: ReadonlySignal<ReadonlyMap<string, number>>;
  start(): Promise<void>; stop(): void; /** Something's changed that may let what's stopped go: a key agreed to, a list put right. */ told(): void;
  /** Each settles once it's on this device. */ say(chat: string, what: Draft): Promise<string | null>; /** What's made already, in one go: all of it's to be sent, or none. */ putAll(all: { chat: string; body: Body; files: OutFile[] }[]): Promise<void>;
  edit(id: string, what: Draft): Promise<void>; takeBack(id: string): Promise<void>; hide(ids: string[]): Promise<void>; mark(id: string, to: MarkTo | null): Promise<void>;
  later(chat: string, what: Draft, due: number): Promise<void>; changeLater(id: string, to: { what?: Draft; due?: number | 'now' }): Promise<void>; dropLater(id: string): Promise<void>;
  /** One that's stopped: another go, or none. */ retry(id: string): Promise<void>; drop(id: string): Promise<void>; /** Up to a place in it. */ read(chat: string, upto: string): Promise<void>; mine(chat: string, set: Mine): Promise<void>;
}
type Row<D extends Doing['do'] = Doing['do']> = Extract<Out, { do: D }>;
/** What came of one: it's done with, or to be begun again now, or it's stopped, or waits so long with all after it, or only it does. */
type Came = 'done' | 'again' | { trouble: Trouble } | { wait: number; words?: string } | { rest: number };
const OUT = 'inflite:chat:out', SEND = 'inflite:chat:send:', AT_ONCE = 2, SELDOM = 60e3, /** how long something that was sent, and never answered, may still arrive */ AIR = 60e3, BROKEN = 6;
/** What says nothing of whether it was done: it's asked again, as it was. */
export const WAITS: ReadonlySet<string> = new Set(['offline', 'busy', 'slow_down', 'source_down', 'signed_out', 'broken']);
const TOO_LONG = 'That’s too long to send in one.', GONE = 'That’s not there any more.';
const no = (said: string): { trouble: Trouble } => ({ trouble: { why: 'no', said } }), bad = (words: string) => new CallFailed('bad_request', words), bare = ({ list: _, ...b }: Body) => JSON.stringify(b);
/** Words that are too long are told of before any of it goes. */
export function wordsFit(t: string): void { if (t.length > MOST.words) throw bad(`${TOO_LONG} Up to ${MOST.words.toLocaleString('en-GB')} letters will go.`); }
/** A card's told of too, where reading it would cut it. */
function fits(c: Card): void {
  if (((c.is === 'note' ? c.text : c.is === 'event' ? c.notes : '') ?? '').length > MOST.note) throw bad(`${TOO_LONG} Up to ${MOST.note.toLocaleString('en-GB')} letters will go in a ${c.is === 'note' ? 'note' : 'plan’s notes'}.`); if (c.is === 'times' && c.options.length > MOST.options) throw bad(`Up to ${MOST.options} times can be asked about at once.`);
  if (c.is === 'note' && c.list) { if (c.list.length > MOST.lines) throw bad(`${TOO_LONG} Up to ${MOST.lines} lines will go in a list.`); if (c.list.some((l) => l.t.trim().length > MOST.line)) throw bad(`${TOO_LONG} Up to ${MOST.line} letters will go in each line of a list.`); }
}
/** Things of one's own that needn't wait for what's being said. */
const OWN = new Set<Doing['do']>(['read', 'mine', 'back', 'hide', 'drop']), first = (all: Out[], o: Out) => !all.some((x) => x.id === o.id && x.turn < o.turn && !OWN.has(x.do));

export function sender(d: SendDeps): Sender {
  const { db, call, account } = d, now = d.now ?? Date.now, pause = d.pause ?? ((ms: number) => new Promise((ok) => { setTimeout(ok, ms); })), going = signal<ReadonlyMap<string, number>>(new Map());
  let over = false, begun = false; const is = (turn: string, n: number | null) => { const m = new Map(going.peek()); if (n === null) m.delete(turn); else m.set(turn, n); going.value = m; };
  /** What's being written from here, which isn't news when it's heard. (Whatever else is written meanwhile is: they may have pressed Enter.) */ const ours = new Set<string>(), same = (w: Write[]) => JSON.stringify(w);
  const write = async (w: Write[]) => { const is = same(w); ours.add(is); try { await db.write(w); } finally { ours.delete(is); } }, quick = <T>(go: () => Promise<T>) => d.lock(OUT, go), of = async (id: string) => (await db.all('out')).filter((o) => o.id === id), drops = (rows: Out[]): Write[] => rows.map((o) => ({ in: 'out', drop: o.turn }));
  const seal = async (name: Pick<Out, 'do' | 'id'> & { mark?: string }, what: object) => { const [k] = await d.me(); if (!k) throw new LockError('missing'); return sealKept(k, waitingName(name), 0, what); };
  /** From asking for something until it's written here, with no answer to what's new on its way: one made ready before this was done would put back what there was. (A message's own number says which is newer. These have none.) */
  const alone = <T>(go: () => Promise<T>) => d.lock(FOLLOW, go);
  /** What's sealed is still for the keys people have, after waiting. (InFlite knows by its number that a group's list has changed, but nothing like that says so in a chat of two.) */
  const rightFor = (to: Toward) => Object.entries(to.to).every(([a, key]) => a === account || d.groups.person(a)?.key === key);
  /** Changes one that's there, if it is still. */
  const change = <T extends Out>(turn: string, to: (o: T) => T | null) => quick(async () => { const o = await db.get('out', turn) as T | undefined, next = o && to(o); if (next) await write([{ in: 'out', put: next }]); return next ?? null; });

  /* ---- doing something ---- */
  const row = (chat: string, id: string, what: Doing): Out => ({ turn: newTurn(), chat, id, at: now(), tries: 0, ...what });
  /** What somebody wrote, as it's kept in the message. `was`: what there was before, when it's changed. */
  async function made(chat: string, what: Draft, was?: Body | null): Promise<{ body: Body; files: OutFile[]; named?: string[]; answers?: string }> {
    const t = what.t.replaceAll('\u0000', ''); wordsFit(t); if ((what.files?.length ?? 0) > MOST.files) throw bad(`Up to ${MOST.files} files can go in one message.`); if (what.card) fits(what.card);
    const sent: Sent[] = [], files: OutFile[] = []; for (const p of what.files ?? []) { const r = await d.media.ready(chat, p); sent.push(r.sent); files.push(r.out); }
    const re = what.re === undefined ? was?.re : await quoted(what.re), all = what.files ? sent : was?.files ?? [], card = what.card ?? was?.card, at = what.at?.filter((a) => a.to <= t.length);
    return { body: { v: 1, ...(t.trim() ? { t } : {}), ...(re ? { re } : {}), ...(all.length ? { files: all } : {}), ...(card ? { card } : {}), ...(was?.fwd ? { fwd: true as const } : {}), ...(at?.length ? { at } : {}) }, files, ...(at?.length ? { named: [...new Set(at.map((a) => a.who))] } : {}), ...(re ? { answers: re.id } : {}) };
  }
  async function quoted(id: string): Promise<Body['re']> {
    const s = await db.said(id), o = s ? null : (await of(id)).find((x) => x.do === 'say'); if (!s && !o) return undefined;
    const b = s ? await d.open.said(s).then((x) => 'body' in x ? x.body : null) : await d.open.waiting(o!) as Body | null; return { id, by: s?.by ?? account, t: cut(b ? inShort(b) : 'A message', MOST.quote) };
  }
  /** What's done to one thing is done in the order it was asked for, however long each takes to be made ready: a photo first, then the words after it. */
  const doing = new Map<string, Promise<unknown>>(), inTurn = <T>(what: string, go: () => Promise<T>): Promise<T> => { const mine = (doing.get(what) ?? Promise.resolve()).then(go, go), end = mine.catch(() => {}).then(() => { if (doing.get(what) === end) doing.delete(what); }); doing.set(what, end); return mine; };
  const nothing = (b: Body) => !b.t && !b.files && !b.card, box = (b: Body, id: string) => seal({ do: 'say', id }, b).catch((e) => { throw e instanceof LockError && e.code === 'too_big' ? bad(`${TOO_LONG} Send it in two.`) : e; });
  async function put(chat: string, body: Body, files: OutFile[], { named, answers }: { named?: string[]; answers?: string } = {}): Promise<string> { const id = newChatId('msg'); await db.write([{ in: 'out', put: row(chat, id, { do: 'say', box: await box(body, id), files, ...(named ? { named } : {}), ...(answers ? { answers } : {}) }) }]); return id; }
  /** One of ours that isn't there yet, and hasn't set off either: it may be changed as if it had never been. */
  const still = (o: Out | undefined): boolean => !!o && (o.tries === 0 || o.trouble?.why === 'no');
  async function takeAway(id: string, how: 'back' | 'hide'): Promise<void> {
    const s = await db.said(id), left = await quick(async () => {
      const rows = await of(id), say = rows.find((o): o is Row<'say'> => o.do === 'say'); if (!say && !s) return null;
      if (say && still(say) && !await db.said(id)) { await db.write(drops(rows)); return say.files; } if (rows.some((o) => o.do === how)) return null;
      // (what was still to be done to it needn't be. One that may have got there is looked for first, and not sent again)
      await db.write([...drops(rows.filter((o) => o !== say)), { in: 'out', put: row(s?.chat ?? say!.chat, id, { do: how }) }]); return null;
    }); if (left?.length) await d.media.drop(left.map((f) => f.id));
  }
  const waitingLater = async (id: string) => (await of(id)).find((o): o is Row<'later'> => o.do === 'later');
  const dueRight = (due: number) => { if (!(due > now() + 55e3 && due < now() + 366 * 864e5)) throw bad('Choose a time from a minute to a year from now.'); return new Date(due).toISOString(); };

  /* ---- sending one ---- */
  /** What was sent last for each, so that trying again sends the very same. */
  const last = new Map<string, { for: string; req: { key: string; body: string; wraps: Record<string, string> } }>();
  async function sealed(o: Out & { box: string }, a: About, what: Body | Mark, to: Toward) {
    const key = JSON.stringify([a, o.box, to.to, to.list]), had = last.get(o.turn); if (had?.for === key) return { ...had.req, ...(to.n === undefined ? {} : { list: to.n }) };
    const req = await sealSaid((await d.me())[0]!, a, a.kind === 'mark' || !to.list ? what : { ...what, list: to.list }, to.to); last.set(o.turn, { for: key, req }); return { ...req, ...(to.n === undefined ? {} : { list: to.n }) };
  }
  /** It's setting off: from here on it may have got there, whatever's heard. Null: it was changed or thrown away meanwhile. */
  const off = async (o: Out): Promise<Out | null> => quick(async () => { const at = await db.get('out', o.turn); if (!at || JSON.stringify(at) !== JSON.stringify(o)) return null; const { trouble: _, next: __, ...rest } = at, to = { ...rest, tries: at.tries + 1 } as Out; await write([{ in: 'out', put: to }]); return to; });
  const calm = async (o: Out) => { if (o.trouble) await change(o.turn, (x) => { const { trouble: _, ...rest } = x; return rest as Out; }); };
  let slots = AT_ONCE; const queue: (() => void)[] = [];
  const slot = async <T>(go: () => Promise<T>): Promise<T> => { if (slots) slots--; else await new Promise<void>((ok) => { queue.push(ok); }); try { return await go(); } finally { const next = queue.shift(); if (next) next(); else slots++; } };
  async function upload(o: Row<'say' | 'later'>): Promise<void> {
    const all = o.files.reduce((n, f) => n + f.size, 0) || 1; let up = o.files.reduce((n, f) => n + (f.up ? f.size : 0), 0); is(o.turn, up / all);
    const each = await Promise.allSettled(o.files.filter((f) => !f.up).map((f) => slot(async () => {
      if (over || !await db.get('out', o.turn)) return; const here = await db.get('files', f.id); if (!here) throw new CallFailed('cannot', 'That file isn’t on this device any more. Add it again.');
      await call('chat.file.put', { params: { id: o.chat, file: f.id }, query: f.once ? { once: '1' } : {}, body: new Uint8Array(here.data) }); up += f.size; is(o.turn, up / all); await change<Row<'say' | 'later'>>(o.turn, (x) => ({ ...x, files: x.files.map((y) => y.id === f.id ? { ...y, up: true as const } : y) }));
    }))); for (const r of each) if (r.status === 'rejected') throw r.reason;
  }
  /** Everything that has to be right before it's sealed. The row as it is by then, and whom to seal it to. */
  async function ready(o: Out & { box: string }): Promise<{ o: Out & { box: string }; to: Toward } | { trouble: Trouble } | 'again'> {
    // (signed in again, what's to go is here before the chats are)
    if (!d.groups.row(o.chat)) await d.look(); let to = await d.groups.toward(o.chat); if ('why' in to) return { trouble: to }; await calm(o);
    if ('files' in o && o.files.some((f) => !f.up)) { await upload(o as Row<'say'>); /* (that may have been minutes) */ to = await d.groups.toward(o.chat); if ('why' in to) return { trouble: to }; }
    const now_ = await db.get('out', o.turn) as typeof o | undefined; if (!now_ || 'files' in now_ && now_.files.some((f) => !f.up)) return 'again'; const at = await off(now_); return at ? { o: at as typeof o, to } : 'again';
  }
  const named = (all: string[] | undefined, to: Toward) => { const those = all?.filter((a) => a !== account && Object.hasOwn(to.to, a)); return those?.length ? { named: those } : {}; };
  /** (what's come since is never put back to what an answer said) */
  const come = async (s: Said): Promise<Write[]> => { const was = await db.said(s.id); return was && (was.n > s.n || was.back) ? [] : [...(was && was.at !== s.at ? [{ in: 'said', drop: [was.chat, was.at] } satisfies Write] : []), { in: 'said', put: s }]; };
  const marksOff = async (id: string): Promise<Write[]> => (await db.marksOn([id])).map((m) => ({ in: 'marks', drop: [m.msg, m.by] })), again = new Set<string>();
  /** One that got there though it seemed not to have, and that they've written differently since: what they wrote is a change to it now. */
  async function reworded(o: Row<'say' | 'later'>, s: Said): Promise<Write[]> {
    if (s.n || s.back) return []; const [there, what, rows] = [await d.open.said(s), await d.open.waiting(o) as Body | null, await of(o.id)]; if (!('body' in there) || !what || rows.some((x) => x.turn !== o.turn && x.do !== 'mark')) return [];
    const { files: _, ...now_ } = what, { files, ...was } = there.body; return bare(now_) === bare(was) || nothing({ ...now_, files }) ? [] : [{ in: 'out', put: row(o.chat, o.id, { do: 'edit', box: await box({ ...now_, ...(files ? { files } : {}) }, o.id) }) }];
  }
  const lost = 'This can’t be opened on this device any more, so it can’t be sent.';

  const does: { [D in Doing['do']]: (o: Row<D>, rows: Out[]) => Promise<Came> } = {
    async say(o, rows) {
      if (isStale(o, now())) { await quick(async () => lapse(await of(o.id))); return 'done'; }
      const away = rows.find((x) => x.id === o.id && (x.do === 'back' || x.do === 'hide'));
      if (away) {
        await d.look(); if (await db.said(o.id)) { await write([{ in: 'out', drop: o.turn }, ...await d.media.up(o.files)]); return 'done'; }
        const wait = away.at + AIR - now(); if (wait > 0) return { rest: wait }; await write([{ in: 'out', drop: o.turn }, { in: 'out', drop: away.turn }]); await d.media.drop(o.files.map((f) => f.id)); return 'done';
      }
      // (its answer was lost, and it's come by itself since)
      const mine = async () => { const s = await db.said(o.id); if (s?.by !== account) return false; await write([{ in: 'out', drop: o.turn }, ...await reworded(o, s), { in: 'later', drop: o.id }, ...await d.media.up(o.files)]); return true; }; if (await mine()) return 'done';
      const r = await ready(o); if (r === 'again' || 'trouble' in r) return r; const at = r.o as Row<'say'>, what = await d.open.waiting(at) as Body | null; if (!what) return no(lost);
      const done = async (w: Write[]): Promise<Came> => { await write([{ in: 'out', drop: o.turn }, ...w, { in: 'later', drop: o.id }, ...await d.media.up(at.files)]); return 'done'; };
      const go = async (): Promise<Came> => { const { said } = await call('chat.say', { params: { id: o.chat, msg: o.id }, body: { ...await sealed(at, { kind: 'said', chat: o.chat, id: o.id, n: 0 }, what, r.to), files: at.files.map((f) => f.id), ...named(at.named, r.to), ...(at.answers && r.to.n !== undefined ? { answers: at.answers } : {}) } }); return done(await come(said)); };
      // (one that was to go later isn't any more. Nothing else that's said waits for what's new)
      try { return await (await db.get('later', o.id) ? alone(go) : go()); }
      catch (e) {
        const f = failed(e); if (f.code === 'already_done') { await d.look(); if (await mine()) return 'done'; await write([{ in: 'out', drop: o.turn }]); await d.media.drop(at.files.map((x) => x.id)); return 'done'; }
        // (a file that's waited a day by itself is let go of there)
        if (f.code === 'cannot' && f.field === 'files' && !again.has(o.turn)) { again.add(o.turn); await change<Row<'say'>>(o.turn, (x) => ({ ...x, files: x.files.map(({ up: _, ...y }) => y) })); return 'again'; } throw e;
      }
    },
    async edit(o) {
      // (it may be from further back than there is here: signed out by itself, a device keeps only what's still to go)
      let s = await db.said(o.id); if (!s) { await d.look(); for (let whole = false; !(s = await db.said(o.id)) && !whole && !over;) whole = await d.older(o.chat).catch((e) => { if (failed(e).code !== 'not_found') throw e; return true; }); if (over) return 'again'; } if (!s || s.back) { await write([{ in: 'out', drop: o.turn }]); return 'done'; }
      const isDone = async (at: Said | undefined, what: Body) => { const there = at && at.n ? await d.open.said(at) : null; if (!there || !('body' in there) || bare(there.body) !== bare(what)) return false; await write([{ in: 'out', drop: o.turn }]); return true; };
      const as = await d.open.waiting(o) as Body | null; if (!as) return no(lost); if (await isDone(s, as)) return 'done'; const r = await ready(o); if (r === 'again' || 'trouble' in r) return r; const what = await d.open.waiting(r.o) as Body | null; if (!what) return no(lost); const n = s.n + 1;
      try { const { said } = await call('chat.edit', { params: { id: o.chat, msg: o.id }, body: { n, ...await sealed(r.o, { kind: 'said', chat: o.chat, id: o.id, n }, what, r.to), ...(o.settle ? { settle: true as const } : {}) } }); await write([{ in: 'out', drop: o.turn }, ...await come(said)]); return 'done'; }
      catch (e) {
        const f = failed(e); if (f.code !== 'changed_elsewhere' && f.code !== 'cannot' && f.code !== 'not_found') throw e; await d.look(); const at = await db.said(o.id); if (await isDone(at, what)) return 'done';
        // (it's been taken back, on another device, or it's gone)
        if (f.code !== 'changed_elsewhere' && (!at || at.back)) { await write([{ in: 'out', drop: o.turn }]); return 'done'; } throw e;
      }
    },
    async back(o) {
      try { await call('chat.back', { params: { id: o.chat, msg: o.id } }); } catch (e) { if (failed(e).code !== 'not_found') throw e; } const s = await db.said(o.id);
      await write([{ in: 'out', drop: o.turn }, ...(s ? [{ in: 'said', put: { id: s.id, chat: s.chat, by: s.by, at: s.at, form: s.form, n: s.n, back: true, ...(s.fade ? { fade: s.fade } : {}), files: [] } } satisfies Write, ...await marksOff(o.id), ...s.files.map((f): Write => ({ in: 'files', drop: f.id }))] : [])]); return 'done';
    },
    hide: (o) => alone(async (): Promise<Came> => {
      try { await call('chat.hide', { params: { id: o.chat, msg: o.id } }); } catch (e) { if (failed(e).code !== 'not_found') throw e; } const s = await db.said(o.id);
      await write([{ in: 'out', drop: o.turn }, ...(s ? [{ in: 'said', drop: [s.chat, s.at] } satisfies Write, ...await marksOff(o.id), ...s.files.map((f): Write => ({ in: 'files', drop: f.id }))] : [])]); return 'done';
    }),
    async mark(o) {
      const s = await db.said(o.id), done = async (w: Write[]): Promise<Came> => { await write([{ in: 'out', drop: o.turn }, ...w]); return 'done'; }; if (s?.back) return done([]); if (o.tries && o.box && (await db.marksOn([o.id])).some((m) => m.id === o.mark)) return done([]);
      try {
        if (!o.box) return await alone(async () => { await call('chat.mark', { params: { id: o.chat, msg: o.id }, body: { none: true } }); return done([{ in: 'marks', drop: [o.id, account] }]); });
        const r = await ready(o as typeof o & { box: string }); if (r === 'again' || 'trouble' in r) return r; const what = await d.open.waiting(r.o) as Mark | null; if (!what) return done([]);
        const { wraps, list, ...x } = await sealed(r.o, { kind: 'mark', chat: o.chat, id: o.mark, n: 0, on: o.id }, what, r.to); return await alone(async () => {
          await call('chat.mark', { params: { id: o.chat, msg: o.id }, body: { id: o.mark, ...x, wraps, ...(list === undefined ? {} : { list }), ...(o.answer ? { answer: true as const } : {}) } });
          // (of something that isn't here, it comes with it. It may have come since this began, with the mark there was then)
          return done(!await db.said(o.id) ? [] : [{ in: 'marks', put: { msg: o.id, chat: o.chat, by: account, id: o.mark, form: 2, ...x, wrap: wraps[account]!, at: new Date(now()).toISOString() } satisfies MarkRow }]);
        });
      } catch (e) {
        // (what it was on has gone, or it's there from last time)
        const f = failed(e); if (f.code !== 'already_done' && f.code !== 'not_found' && f.code !== 'cannot') throw e; await d.look(); const is_ = await db.said(o.id); if (f.code !== 'cannot' || !is_ || is_.back) return done([]); throw e;
      }
    },
    read: (o) => alone(async (): Promise<Came> => {
      try { await call('chat.read', { params: { id: o.chat }, body: { upto: o.upto } }); } catch (e) { if (failed(e).code !== 'not_found') throw e; } const c = await db.get('chats', o.chat);
      const read = c && o.upto > c.mine.read ? o.upto : c?.mine.read; const after = c ? (await db.page(o.chat, { after: read!, most: Infinity })).filter((s) => s.by !== account && !s.note && !s.back).length : 0;
      await write([{ in: 'out', drop: o.turn }, ...(c ? [{ in: 'chats', put: { ...c, mine: { ...c.mine, read: read!, unread: Math.min(c.mine.unread, after), again: false } } } satisfies Write] : [])]); return 'done';
    }),
    mine: (o) => alone(async (): Promise<Came> => {
      try { await call('chat.mine', { params: { id: o.chat }, body: o.set }); } catch (e) { if (failed(e).code !== 'not_found') throw e; } const c = await db.get('chats', o.chat);
      await write([{ in: 'out', drop: o.turn }, ...(c ? [{ in: 'chats', put: { ...c, mine: withMine(c.mine, o.set) } } satisfies Write] : [])]); return 'done';
    }),
    async later(o, rows) {
      const done = async (w: Write[], files = o.files): Promise<Came> => { await write([{ in: 'out', drop: o.turn }, ...w, ...await d.media.up(files)]); return 'done'; }, away = rows.find((x) => x.id === o.id && x.do === 'drop');
      /** It's there as it's wanted, or it's been said. */ const got = async (): Promise<Write[] | null> => { const s = await db.said(o.id), w = s && await reworded(o, s); if (w) return !o.version || !w.length ? w : null; const [l, what] = [await db.get('later', o.id), await d.open.waiting(o) as Body | null]; return l && what && await sameLater(l, o.due, what) ? [] : null; };
      // (deleted since it set off: it isn't sent again, and it's deleted there once it can't still be on its way)
      if (away) { await d.look(); if (await db.said(o.id)) return done([]); const wait = await db.get('later', o.id) ? 0 : away.at + AIR - now(); if (wait > 0) return { rest: wait }; await write([{ in: 'out', drop: o.turn }]); await d.media.drop(o.files.map((f) => f.id)); return 'done'; }
      if (o.tries) { await d.look(); const w = await got(); if (w) return done(w); }
      if (Date.parse(o.due) < now() + 50e3) return no('The time you chose has gone by. Choose another, or send it now.'); const r = await ready(o); if (r === 'again' || 'trouble' in r) return r; const at = r.o as Row<'later'>, what = await d.open.waiting(at) as Body | null; if (!what) return no(lost);
      // (the number's asked for again: it may have been locked again while this waited)
      let version = at.version; try { return await alone(async (): Promise<Came> => { if (!rightFor(r.to)) return 'again'; version = (await db.get('out', o.turn) as typeof o | undefined)?.version ?? version; const { later } = await call('chat.later.put', { params: { id: o.chat, msg: o.id }, body: { due: o.due, ...await sealed(at, { kind: 'later', chat: o.chat, id: o.id, n: 0 }, what, r.to), files: at.files.map((f) => f.id), ...named(at.named, r.to), ...(version ? { version } : {}) } }); return done([{ in: 'later', put: later }], at.files); }); }
      catch (e) {
        const f = failed(e); if (f.code === 'already_done' && !at.version) {
          // (it's there from last time, as it was then or as it is; or its time has come since; or it's been put away)
          await d.look(); const w = await got(), l = await db.get('later', o.id); if (w || !l) return done(w ?? []); await change<Row<'later'>>(o.turn, (x) => ({ ...x, version: l.version })); return 'again';
        }
        if (f.code === 'changed_elsewhere') { await d.look(); const l = await db.get('later', o.id); if (version && l && l.version !== version) return await sameLater(l, at.due, what) ? done([]) : no(f.message); }
        if (f.code === 'cannot' && f.field === 'files' && !again.has(o.turn)) { again.add(o.turn); await change<Row<'later'>>(o.turn, (x) => ({ ...x, files: x.files.map(({ up: _, ...y }) => y) })); return 'again'; } throw e;
      }
    },
    async drop(o) {
      const away = async (): Promise<Came> => { const l = await db.get('later', o.id); await write([{ in: 'out', drop: o.turn }, { in: 'later', drop: o.id }, ...(l?.files ?? []).map((f): Write => ({ in: 'files', drop: f }))]); return 'done'; };
      try { return await alone(async () => { await call('chat.later.drop', { params: { id: o.chat, msg: o.id } }); return away(); }); } catch (e) { const f = failed(e); if (f.code !== 'not_found' && f.code !== 'cannot') throw e; await d.look(); return away(); }
    },
  };
  const sameLater = async (l: LaterRow, due: string, what: Body) => { const b = await d.open.later(l); return !!b && !l.stuck && Date.parse(l.due) === Date.parse(due) && bare(b) === bare(what); };

  /* ---- all of them, in turn ---- */
  async function one(o: Out, rows: Out[]): Promise<Came> {
    if (OWN.has(o.do) || 'files' in o && !o.files.length || o.do === 'edit' || o.do === 'mark') is(o.turn, 1); else is(o.turn, 0);
    try { return await (does[o.do] as (o: Out, rows: Out[]) => Promise<Came>)(o, rows); }
    catch (e) {
      if (e instanceof LockError) return e.code === 'too_big' ? no(e.message) : { wait: SELDOM }; const f = failed(e), at = await db.get('out', o.turn), tries = at?.tries ?? 1;
      if (f.code === 'changed_elsewhere') { await d.look().then(d.groups.settled, () => {}); return tries > 2 ? { wait: Math.min(SELDOM, 1000 * 2 ** (tries - 3)) } : 'again'; }
      // (a mistake of ours, and not of the connection's: it isn't tried for ever, with everything after it waiting)
      if (WAITS.has(f.code) && !(f.code === 'broken' && tries >= BROKEN)) return { wait: Math.max((f.retry ?? 0) * 1000, Math.min(SELDOM, 1000 * 2 ** Math.max(0, tries - 1))) };
      if (f.code === 'not_found') { await d.look(); const to = await d.groups.toward(o.chat); return 'why' in to ? { trouble: to } : no(f.message === messages.not_found ? 'You can’t chat with them now.' : f.message); } return no(f.message);
    } finally { is(o.turn, null); }
  }
  const waits = new Map<string, number>();
  /** Has another go at that moment, if nothing's got it going before. */
  function wake(chat: string, ms: number) { const at = now() + ms, had = waits.get(chat); if (had !== undefined && had <= at && had > now()) return; waits.set(chat, at); void pause(ms).then(() => { if (waits.get(chat) === at) { waits.delete(chat); go(chat); } }); }
  async function pass(chat: string, own: boolean, hurry: boolean): Promise<void> {
    const seen = new Map<string, number>(), stuck = new Set<string>(); let shut: Trouble | null = null;
    for (;;) {
      if (over || !d.online.peek()) return; const rows = (await db.all('out')).filter((o) => o.chat === chat), o = rows.find((x) => OWN.has(x.do) === own && !seen.has(x.turn)); if (!o) return;
      seen.set(o.turn, 1); if (own && !first(rows, o)) continue; if (stuck.has(o.id) || o.trouble?.why === 'no' && !(o.do === 'say' && (await db.said(o.id))?.by === account)) { stuck.add(o.id); continue; } if (o.next && o.next > now() && !hurry) return wake(chat, o.next - now());
      const needs = 'box' in o && !!o.box; let came: Came = 'again'; if (needs && shut) came = { trouble: shut }; else for (let i = 0; came === 'again' && i < 5 && !over; i++) { const at = await db.get('out', o.turn); came = at ? await one(at, rows) : 'done'; }
      if (over) return; if (came === 'done') { last.delete(o.turn); again.delete(o.turn); if (!own) go(chat, false, true); continue; } if (came === 'again') came = { wait: 1000 };
      if ('rest' in came) { stuck.add(o.id); wake(chat, came.rest); continue; }
      if ('trouble' in came) { const trouble: Trouble = came.trouble; stuck.add(o.id); if (needs && trouble.why !== 'no') shut = trouble; await change(o.turn, (x) => { if (JSON.stringify(x.trouble) === JSON.stringify(trouble)) return null; const { next: _, ...rest } = x; return { ...rest, trouble } as Out; }); continue; }
      const next = now() + came.wait; await change(o.turn, (x) => ({ ...x, next })); return wake(chat, came.wait);
    }
  }
  const busy = new Map<string, { more: boolean; hurry: boolean }>();
  /** In a chat, whatever can go does. */
  function go(chat: string, hurry = false, only = false): void {
    if (over || !begun) return; for (const own of only ? [true] : [false, true]) {
      const name = `${chat}${own ? ':own' : ''}`, had = busy.get(name); if (had) { had.more = true; had.hurry ||= hurry; continue; } const at = { more: true, hurry }; busy.set(name, at);
      void (async () => { try { while (at.more && !over) { const h = at.hurry; at.more = at.hurry = false; await d.lock(SEND + name, () => pass(chat, own, h)); } } catch { if (!over) wake(chat, SELDOM); } finally { busy.delete(name); } })();
    }
  }
  /** What was written so long ago that it would have gone by now, and never went, isn't said now: it goes, with all that was to be done to it. */
  const lapse = async (rows: Out[]) => { const ids = new Set(rows.flatMap((o) => isStale(o, now()) ? [o.id] : [])), those = rows.filter((o) => ids.has(o.id)); if (!those.length) return false; await write(drops(those)); await d.media.drop(those.flatMap((o) => 'files' in o ? o.files.map((f) => f.id) : [])); return true; };
  const all = async (hurry: boolean) => { await quick(async () => lapse(await db.all('out'))); for (const chat of new Set((await db.all('out')).map((o) => o.chat))) go(chat, hurry); };

  /* ---- what's to be said later, while it waits there ---- */
  let tending: Promise<void> | null = null, more = false;
  /** Something locked to go later is locked for whoever was there then. When that's changed it's locked again, by whichever of this person's devices is first. */
  function tend(): void {
    if (tending) { more = true; return; } if (over || !begun || !d.online.peek()) return;
    tending = (async () => { do { more = false; for (const l of await db.all('later')) if (!over) await lockAgain(l).catch(() => {}); } while (more && !over); })().catch(() => {}).finally(() => { tending = null; });
  }
  async function lockAgain(l: LaterRow): Promise<void> {
    const c = d.groups.row(l.chat), soon = () => Date.parse(l.due) < now() + 9e4; if (!c || c.left || c.ended || soon() || l.stuck && l.stuck !== 'keys' || !l.stuck && c.kind === 'pair' || (await of(l.id)).length) return;
    const what = await d.open.later(l); if (!what || !l.stuck && what.list?.n === c.list) return; const to = await d.groups.toward(l.chat); if ('why' in to) return;
    const x = await sealSaid((await d.me())[0]!, { kind: 'later', chat: l.chat, id: l.id, n: 0 }, { ...what, ...(to.list ? { list: to.list } : {}) }, to.to);
    await alone(async () => {
      // (that may have waited. If it's been changed since, it's looked at again as it is now; and if who's there has, InFlite doesn't take this, and it's locked again once that's known here)
      const at = await db.get('later', l.id); if (!at || at.version !== l.version || at.stuck !== l.stuck || !rightFor(to) || soon() || (await of(l.id)).length) return;
      const { later } = await call('chat.later.put', { params: { id: l.chat, msg: l.id }, body: { due: l.due, ...x, ...(to.n === undefined ? {} : { list: to.n }), files: l.files, ...named(what.at?.map((a) => a.who), to), version: l.version } });
      // (what they've changed in it meanwhile is a change to this one, and not to one from another device)
      await quick(async () => write([{ in: 'later', put: later }, ...(await of(l.id)).flatMap((o): Write[] => o.do === 'later' && o.version === l.version ? [{ in: 'out', put: { ...o, version: later.version } }] : [])]));
    });
  }
  /** Something to go later, thrown away. */
  async function dropLater(id: string): Promise<void> {
    // (it's been sent now instead, and may have got there: it's taken back, and what waits there is put away)
    const now_ = (await of(id)).find((o) => o.do === 'say'); if (now_ && !still(now_)) { await takeAway(id, 'back'); await quick(() => db.write([{ in: 'out', put: row(now_.chat, id, { do: 'drop' }) }])); return; }
    const l = await db.get('later', id), left = await quick(async () => { const rows = await of(id), o = rows.find((x): x is Row<'later'> => x.do === 'later'), chat = l?.chat ?? o?.chat; if (!chat) return []; const never = !l && !!o && o.tries === 0;
      // (one that's set off may still be on its way, and would come after what deletes it: it stays until it can't be)
      const sent = o && !still(o) ? o : null; await db.write([...drops(rows.filter((x) => x !== sent)), ...(never ? [] : [{ in: 'out', put: row(chat, id, { do: 'drop' }) } satisfies Write])]); return sent ? [] : o?.files.filter((f) => !l?.files.includes(f.id)) ?? []; });
    if (left.length) await d.media.drop(left.map((f) => f.id));
  }
  let stops: (() => void)[] = [], was = false;
  return {
    going, stop() { over = true; for (const f of stops) f(); }, told() { void all(false).catch(() => {}); tend(); },
    async start() {
      begun = true; was = d.online.peek(); stops = [db.heard((w) => { if (ours.has(same(w))) return; const chats = new Set<string>(); let later = false; for (const x of w) if (x.in === 'out' && 'put' in x) chats.add(x.put.chat); else if (x.in === 'out') { if ('drop' in x) later = true; } else if (x.in === 'later' && 'put' in x) later = true; else if (x.in === 'said' && 'put' in x && x.put.by === account) chats.add(x.put.chat); for (const c of chats) go(c); if (later) tend(); }),
        d.online.subscribe((on) => { if (on && !was) { void all(true).catch(() => {}); tend(); } was = on; })]; await all(false); tend();
    },
    say: (chat, what) => inTurn(chat, async () => { const m = await made(chat, what); return nothing(m.body) ? null : put(chat, m.body, m.files, m); }),
    // (each chat's own turn is waited for, always in the same order, so that two of these can't wait for each other)
    putAll: (all) => [...new Set(all.map((x) => x.chat))].sort().reduceRight((go, chat) => () => inTurn(chat, go), async () => { const w: Write[] = []; for (const { chat, body, files } of all) { const id = newChatId('msg'); w.push({ in: 'out', put: row(chat, id, { do: 'say', box: await box(body, id), files }) }); } await db.write(w); })(),
    edit: (id, what) => inTurn(id, async () => {
      const s = await db.said(id), had = (await of(id)).findLast((o) => o.do === 'say' || o.do === 'edit'), was_ = had ? await d.open.waiting(had) as Body | null : s ? await d.open.said(s).then((x) => 'body' in x ? x.body : null) : null, chat = s?.chat ?? had?.chat; if (!chat || !was_) throw new CallFailed('not_found', GONE);
      const m = await made(chat, s ? { ...what, files: undefined, re: undefined } : what, was_); if (nothing(m.body)) throw bad('There’s nothing in it. Delete it instead.'); const { t, at } = m.body, body: Body = { ...m.body, ...(t ? {} : { t: undefined }), ...(at ? {} : { at: undefined }) }, set = body.card?.is === 'times' && body.card.settled && !(was_.card?.is === 'times' && was_.card.settled), sealed_ = await box(body, id);
      await quick(async () => {
        const rows = await of(id), say = rows.find((o): o is Row<'say'> => o.do === 'say'); if (say && still(say) && !await db.said(id)) { const { trouble: _, next: __, named: ___, ...x } = say; return db.write([{ in: 'out', put: { ...x, tries: 0, box: sealed_, ...(what.files ? { files: m.files } : {}), ...(m.named ? { named: m.named } : {}) } }]); }
        await db.write([...drops(rows.filter((o) => o.do === 'edit')), { in: 'out', put: row(chat, id, { do: 'edit', box: sealed_, ...(set || rows.some((o) => o.do === 'edit' && o.settle) ? { settle: true as const } : {}) }) }]);
      });
    }),
    takeBack: (id) => inTurn(id, () => takeAway(id, 'back')), async hide(ids) { for (const id of ids) await inTurn(id, () => takeAway(id, 'hide')); },
    mark: (id, to) => inTurn(id, async () => {
      const s = await db.said(id), chat = s?.chat ?? (await of(id))[0]?.chat; if (!chat) return; const mark = newChatId('mrk');
      /** Theirs as they last made it, gone or not, whatever's drawn. */ const theirs = async () => { const o = (await of(id)).findLast((x): x is Row<'mark'> => x.do === 'mark' && x.trouble?.why !== 'no'), m = o ? undefined : (await db.marksOn([id])).find((x) => x.by === account); return { is: o?.mark ?? m?.id, open: async () => (o ? await d.open.waiting(o) as Mark | null : m ? await d.open.mark(m) : null) ?? {} }; };
      for (let done = false; !done;) {
        const at = await theirs(), was = to ? await at.open() : {}, { r, say, picks }: Mark = to ? { ...was, ...(typeof to === 'function' ? to(was) : to) } : {}, m: Mark | null = r || say || picks?.length ? { ...(r ? { r } : {}), ...(say ? { say } : {}), ...(picks?.length ? { picks } : {}) } : null, boxed = m && await seal({ do: 'mark', id, mark }, { v: 1, ...m });
        // (made in another tab since, or on another device: it's made again, of that)
        done = await quick(async () => { if (to && (await theirs()).is !== at.is) return false; await db.write([...drops((await of(id)).filter((o) => o.do === 'mark')), { in: 'out', put: row(chat, id, { do: 'mark', mark, ...(boxed ? { box: boxed } : {}), ...(m?.say || m?.picks ? { answer: true as const } : {}) }) }]); return true; });
      }
    }),
    later: (chat, what, due) => inTurn(chat, async () => { const at = dueRight(due), m = await made(chat, what); if (nothing(m.body)) return; const id = newChatId('msg'); await db.write([{ in: 'out', put: row(chat, id, { do: 'later', box: await box(m.body, id), files: m.files, due: at, ...(m.named ? { named: m.named } : {}) }) }]); }),
    changeLater: (id, { what, due }) => inTurn(id, async () => {
      const l = await db.get('later', id), o = await waitingLater(id), chat = l?.chat ?? o?.chat, was_ = o ? await d.open.waiting(o) as Body | null : l ? await d.open.later(l) : null; if (!chat || !was_) throw new CallFailed('not_found', GONE); const at = due === 'now' ? null : due === undefined ? o?.due ?? l!.due : dueRight(due);
      const m = what ? await made(chat, what, was_) : { body: was_, files: [], ...(was_.at ? { named: [...new Set(was_.at.map((a) => a.who))] } : {}), ...(was_.re ? { answers: was_.re.id } : {}) }; if (nothing(m.body)) throw bad('There’s nothing in it. Delete it instead.');
      const { list: _, ...body } = m.body, sizes = new Map(body.files?.map((f) => [f.id, f.size])), files: OutFile[] = what?.files ? m.files : o?.files ?? l!.files.map((f) => ({ id: f, size: sizes.get(f) ?? 0, up: true as const })), box_ = await box(body, id), n = m.named ? { named: m.named } : {}, had = l && await d.open.later(l);
      // (locked again as this was made ready, and otherwise the same, it's that one that's changed. Changed by another device it isn't, and that's said)
      await quick(async () => { const is = l && await db.get('later', id), version = l && is && had && is.version !== l.version && await sameLater(is, l.due, had) ? is.version : l?.version ?? o?.version; await db.write([...drops((await of(id)).filter((x) => x.do === 'later' || x.do === 'say')), { in: 'out', put: { ...row(chat, id, at === null ? { do: 'say', box: box_, files, ...n, ...(m.answers ? { answers: m.answers } : {}) } : { do: 'later', box: box_, files, due: at, ...n, ...(version ? { version } : {}) }), ...(at === null ? {} : { tries: o?.tries ?? 0 }) } }]); });
    }),
    dropLater: (id) => inTurn(id, () => dropLater(id)),
    retry: (id) => inTurn(id, async () => { await quick(async () => { const l = await db.get('later', id); for (const o of await of(id)) if (o.trouble || o.next) { again.delete(o.turn); const { trouble: _, next: __, ...x } = o; await db.write([{ in: 'out', put: { ...x, ...(o.trouble?.why === 'no' ? { tries: 0 } : {}), ...(o.do === 'later' && o.version && l ? { version: l.version } : {}) } as Out }]); } }); }),
    drop: (id) => inTurn(id, async () => {
      const rows = await of(id); if (rows.some((o) => o.do === 'say')) return await db.get('later', id) ? dropLater(id) : takeAway(id, 'back'); const left = await quick(async () => { const those = (await of(id)).filter((o) => o.do !== 'back' && o.do !== 'hide' && o.do !== 'drop'); await db.write(drops(those)); return those.flatMap((o) => 'files' in o ? o.files.filter((f) => !f.up) : []); }); if (left.length) await d.media.drop(left.map((f) => f.id));
    }),
    async read(chat, upto) { await quick(async () => { const rows = (await of(chat)).filter((o): o is Row<'read'> => o.do === 'read'), c = await db.get('chats', chat); if (rows.some((o) => o.upto >= upto) || !rows.length && c && c.mine.read >= upto && !c.mine.again) return; await db.write([...drops(rows), { in: 'out', put: row(chat, chat, { do: 'read', upto }) }]); }); },
    async mine(chat, set) { await quick(async () => { const rows = (await of(chat)).filter((o): o is Row<'mine'> => o.do === 'mine'); await db.write([...drops(rows), { in: 'out', put: row(chat, chat, { do: 'mine', set: Object.assign({}, ...rows.map((o) => o.set), set) }) }]); }); },
  };
}
/** Somebody's own way of having a chat, with this changed. */
export function withMine(was: ChatRow['mine'], set: Mine): ChatRow['mine'] {
  const to = { ...was, ...(set.pinned === undefined ? {} : { pinned: set.pinned }), ...(set.again === undefined ? {} : { again: set.again }), ...(set.quiet ? { quiet: set.quiet } : {}), ...(set.only ? { only: set.only } : {}) }; if (set.quiet === null) delete to.quiet; if (set.only === null) delete to.only; return to;
}
