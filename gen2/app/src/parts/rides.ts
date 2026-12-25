// The one way a ride or a training file gets to InFlite: the recorder, Astra, and files that were chosen all hand it over here. It's
// on this device's disk (./ride/db.ts) before anyone's told it's kept, and is only let go of once InFlite has answered that it
// has the same bytes. The shell fetches this whenever it's opened with something waiting. ./ride/send.ts joins it to the page.
import { signal, type ReadonlySignal, type Signal } from '@preact/signals';
import { CallFailed, failed, messages, type Ask, type Call, type FailCode } from '@inflite/client';
import { load } from '../load.ts';
import { GONE, type RideDb, type RideWrite, type Sending, type Waiting } from './ride/db.ts';

/** What became of something handed over: the activities it is in InFlite now, and what in a zip couldn't be read. `say`: why none of it went. It's then still here, and this comes again if it's tried again. */
export interface Came { added: string[]; already: string[]; unread: { name: string; say: string }[]; say: string | null }
/** Heard by whoever handed it over, for as long as the page is open. Whoever hears says what there is to say, so nothing else does. */
type Told = (came: Came) => void;
/** A finished ride. `start`: ms. `course`, `ridden`: a public course of Astra's, and how many metres of it. `effort`: 1 to 10. `account`: whose, for one that may outlast their sign-in; otherwise whoever's here. */
export interface SaveRide { by: 'recorder' | 'astra'; start: number; name: string; sport: string; indoor: boolean; minutes: number; distance?: number; climb?: number; /** the FIT */ file: ArrayBuffer; session?: string; gear?: string; route?: string; course?: string; ridden?: number; effort?: number; notes?: string; account?: string; told?: Told }
/** One that was chosen or dropped. */
export interface SendFile { name: string; file: ArrayBuffer; title?: string; sport?: string; gear?: string; told?: Told }
/** What isn't up yet: for lists to show. `id` is for `again`, `letGo` and `copyOf`; `item` is the ride's own, and null for a file, whose `start` is when it was chosen. `say`: why it stopped, when it has. */
export interface Saving { id: string; item: string | null; name: string; start: number; minutes: number; say: string | null; /** it was ridden in Astra */ astra?: true }
export const saving: Signal<Saving[]> = signal([]);

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(''), sha = async (of: ArrayBuffer | string) => hex(await crypto.subtle.digest('SHA-256', typeof of === 'string' ? new TextEncoder().encode(of) : of));
/** A ride's id from the moment it starts, so that saving it twice, from anywhere, makes one. (Ids are one list for everyone, so the start alone won't do.) */
export async function rideId(account: string, start: number): Promise<string> { return `itm_ride-${Math.round(start)}-${(await sha(account)).slice(0, 12)}`; }
/** Whether it's that person's. An open one's id is all that's kept where every tab can see it, and it may be waiting for somebody else. */
export const isRideOf = async (id: string, account: string): Promise<boolean> => id === await rideId(account, Number(id.split('-')[1]));

/* ---- the queue, for one page ---- */
/** What tabs tell each other: one that's waiting as it is now, one that isn't any more and what came of it, or when the next try is, for one or for all. */
export type Note = { who: string } & ({ t: 'put'; one: Waiting } | { t: 'gone'; id: string } | { t: 'came'; id: string; came: Came } | { t: 'wait'; id?: string; put: Put });
interface Put { /** how many times it hasn't gone */ tries: number; /** ms */ last: number; next: number }
interface Went { name: string; file: boolean; item: string | null; /** it didn't go the first time it could */ waited: boolean; /** how many in a zip couldn't be read */ unread?: number }
/** What a round of sending came to, leaving out what somebody here was told. */
export interface Done { landed: Went[]; stopped: (Went & { why: string })[] }
export interface QueueDeps {
  open(): Promise<RideDb>; /** whether there's a store at all, without making one by looking */ any?(): Promise<boolean>; call: Call; me: ReadonlySignal<{ account: string; leaves?: string } | null>; /** whoever the browser is signed in as now, which another tab may have changed */ whose?(): Promise<string | undefined>; online: ReadonlySignal<boolean>; /** whether the device itself says there's a connection */ reachable(): boolean;
  /** one at a time over every tab */ lock<T>(name: string, go: () => Promise<T>): Promise<T>; tabs: { post(n: Note): void; hear(f: (n: Note) => void): void };
  now(): number; /** gives what calls it off */ later(go: () => void, ms: number): () => void; done?(d: Done): void; saving?: Signal<Saving[]>;
}
const MIN = 60e3, DAY = 864e5, STEPS = [MIN, 5 * MIN, 30 * MIN], AT_ONCE = 5, ROOM = 25 * 1024 * 1024, NOTES = 5000, NEVER: Put = { tries: 0, last: 0, next: 0 };
/** Nothing's wrong with the ride: nobody can be reached, or not by this person, or not so fast. The rest wait too. */
const AWAY = new Set<FailCode>(['offline', 'signed_out', 'slow_down']);
/** Sending the same again won't help. */
const STOPS = new Set<FailCode>(['too_big', 'cannot', 'bad_request', 'not_found', 'not_allowed', 'confirm']);
const cut = (s: string, n: number) => s.trim().slice(0, n), fileOf = (j: Waiting) => j.by === 'file' ? j.name.slice(-255) || 'File' : `${cut(j.name, 200) || 'Ride'}.fit`;

export function rideQueue(d: QueueDeps) {
  const shown = d.saving ?? signal<Saving[]>([]), list = new Map<string, Waiting>(), puts = new Map<string, Put>(), hearers = new Map<string, Set<Told>>(), fresh = new Set<string>();
  // `life` goes up with each person, so that nothing begun for one is finished for another
  let who: string | undefined, known: string | undefined, life = 0, stop = new AbortController(), begun = Promise.resolve(), all: Put = NEVER, slow = false, older = false, leaves = false, timer = () => {};
  const show = () => { shown.value = [...list.values()].sort((a, b) => a.at - b.at).map((j) => ({ id: j.id, item: j.item ?? null, name: j.title ?? j.name, start: j.start ?? j.at, minutes: j.minutes ?? 0, say: j.state === 'stopped' ? j.said ?? messages.broken : null, ...j.by === 'astra' ? { astra: true as const } : {} })); };
  const put = (j: Waiting) => { list.set(j.id, j); show(); }, off = (id: string) => { puts.delete(id); if (list.delete(id)) show(); };
  const lightly = ({ file: _, ...j }: Sending): Waiting => j;

  /** Changes one that's waiting, or drops it when `to` gives null, with nobody between its reading and its writing. Null: it's not here, or not any more. */
  const edit = (id: string, to: (j: Sending) => Sending | null) => d.lock('inflite:rides', async () => {
    const db = await d.open(), had = await db.one(id); if (had && had.account !== who) return null; const now = had && to(had);
    try { if (had) await db.write([now ? { in: 'sending', put: now } : { in: 'sending', drop: id }]); } catch (e) { if ((e as Error).message !== GONE) throw e; }
    if (!had || !who) { off(id); return null; } if (now) { put(lightly(now)); d.tabs.post({ t: 'put', who, one: lightly(now) }); } else { off(id); d.tabs.post({ t: 'gone', who, id }); } return now ?? null;
  });
  /** Puts a new one in, or what's been said of it since on one that's here. */
  async function keep(j: Sending, ride?: string): Promise<Sending> {
    try {
      await d.lock('inflite:rides', async () => {
        const db = await d.open(), same = await db.one(j.id);
        // (a second recording from the same start is a second one here, and both go: InFlite uses the longer)
        if (same && same.sha256 !== j.sha256) j.id = `${j.id}-${j.sha256.slice(0, 8)}`;
        const had = same?.sha256 === j.sha256 ? same : await db.one(j.id), its: RideWrite[] = ride && (await db.rides(j.account)).some((r) => r.id === ride) ? [{ in: 'rides', drop: ride }] : [];
        if (had) { j = { ...had, ...j, at: had.at, there: had.there }; await db.write([{ in: 'sending', put: j }, ...its]); } else await db.write([{ in: 'sending', start: j, ...(its.length ? { ride } : {}) }, ...its]);
      });
    } catch (e) { if ((e as Error).message === GONE) throw e; throw (e as Error).name === 'QuotaExceededError' ? new CallFailed('cannot', 'There’s no room left on this device.') : new CallFailed('broken', 'This device couldn’t keep it.'); }
    return j;
  }
  /** It's on the disk: now it can go, if whose it is is here. */
  function begins(j: Sending, told?: Told) {
    const { id } = j; if (j.account !== who) return; if (told) hearers.set(id, (hearers.get(id) ?? new Set()).add(told)); if (!list.has(id)) fresh.add(id); puts.delete(id); const one = lightly(j); put(one); d.tabs.post({ t: 'put', who, one });
    // (what couldn't be reached a while ago may be by now, but InFlite asking for time is given it)
    if (!slow) all = { ...all, next: 0 }; void run(); spread();
  }

  /* ---- one going up ---- */
  const isHere = async () => { try { return (await d.call('fitness.get', { signal: stop.signal })).home === 'here'; } catch (e) { if (AWAY.has(failed(e).code)) throw e; return false; } };
  /** How it felt and what they wrote, which the file can't say. What's been said there since is newer, and stays; only what this said itself (`was`) is written over. */
  async function details(j: Sending, there: string, was?: Sending): Promise<void> {
    if (j.effort === undefined && !j.notes) return; const { signal } = stop;
    for (let i = 0; ; i++) try {
      let a; try { a = await d.call('fitness.activity', { params: { id: j.item ?? there }, signal }); } catch (e) { if (failed(e).code !== 'not_found' || j.item === there) throw e; a = await d.call('fitness.activity', { params: { id: there }, signal }); }
      const effort = a.effort === undefined || a.effort === was?.effort && a.effort !== j.effort ? j.effort : undefined, theirs = (was?.notes && was.notes !== j.notes ? a.notes?.replace(was.notes, '').trim() : a.notes) ?? '';
      // (where there isn't room for both, ours is the one cut short)
      const room = NOTES - (theirs ? theirs.length + 2 : 0), notes = j.notes && room > 0 && !theirs.includes(j.notes) ? [cut(j.notes, room), theirs].filter(Boolean).join('\n\n') : undefined; if (effort === undefined && notes === undefined) return;
      await d.call('fitness.change', { params: { id: a.id }, body: { version: a.version, effort, notes }, signal }); return;
      // (they've removed it: there's nothing to say it of)
    } catch (e) { const { code } = failed(e); if (code === 'not_found') return; if (code !== 'changed_elsewhere' || i > 3) throw e; }
  }
  /** Sends the file. Gives what InFlite said, or null when it hasn't shown that it has these very bytes. */
  async function add(j: Sending): Promise<Came | null> {
    // (it would only be told so once it had all gone up. And whoever's here now is who it's sent for, however often it's asked)
    if (j.size > ROOM) throw new CallFailed('too_big'); const { signal } = stop;
    const own = j.by !== 'file', about = { name: fileOf(j), ...(own ? { id: j.item, indoor: j.indoor ? '1' : '0' } : {}), title: cut((own ? j.name : j.title) ?? '', 200) || undefined, by: j.by }, more: Record<string, unknown> = { sport: j.sport, gear: j.gear, session: j.session, route: j.route, course: j.course, ridden: j.ridden };
    const go = async (query: object) => { if (d.whose && await d.whose() !== j.account) throw new CallFailed('signed_out'); return d.call('fitness.add', { query: Object.fromEntries(Object.entries(query).filter(([, v]) => v !== undefined)) as Ask<'fitness.add'>['query'], body: j.file, signal }); }; let r;
    // (a bike or a session that's gone since doesn't keep a ride out: it goes without that, and with the rest where InFlite says which it was)
    for (;;) try { r = await go({ ...about, ...more }); break; } catch (e) { const { code, field } = failed(e), had = Object.keys(more).filter((k) => more[k] !== undefined); if (!['not_found', 'bad_request'].includes(code) || !had.length || field && !had.includes(field)) throw e; for (const k of field ? [field] : had) delete more[k]; }
    const { added = [], already = [], unread = [], kept } = r, some = added.length + already.length > 0;
    if (!some && (unread.length || !own)) return { added, already, unread, say: unread.length === 1 ? unread[0]!.say : unread.length ? `None of the ${unread.length} files in it could be read.` : 'There’s no training in it.' };
    return own && !(kept?.size === j.size && kept.sha256 === j.sha256) ? null : { added, already, unread, say: null };
  }
  /** Tells whoever asked, here or in the tab they asked from, and otherwise leaves it for the end of the round. */
  function tell(j: Sending, came: Came, round: Done, waited: boolean) {
    if (who) d.tabs.post({ t: 'came', who, id: j.id, came }); const all = [...hearers.get(j.id) ?? []]; if (came.say === null) { hearers.delete(j.id); fresh.delete(j.id); } for (const hear of all) queueMicrotask(() => hear(came)); if (all.length) return;
    const ids = [...came.added, ...came.already], went: Went = { name: j.title ?? j.name, file: j.by === 'file', item: ids.length > 1 ? null : ids[0] ?? j.item ?? null, waited: waited || !!j.tried, unread: came.unread.length }; if (came.say === null) round.landed.push(went); else round.stopped.push({ ...went, why: came.say });
  }
  /** Longer each time. Where InFlite says how long, it's that, then twice that, and never sooner. */
  const wait = (was: Put, retry = 0): Put => ({ tries: was.tries + 1, last: d.now(), next: d.now() + (retry ? Math.max(retry * 1000, Math.min(retry * 1000 * 2 ** was.tries, STEPS[2]!)) : STEPS[Math.min(was.tries, 2)]!) });
  /** False: there's nobody to send to, so the rest wait as well. */
  async function send(id: string, round: Done): Promise<boolean> {
    const mine = life, waited = !fresh.has(id) || !!puts.get(id)?.tries, back = (retry?: number) => { const p = wait(puts.get(id) ?? NEVER, retry); puts.set(id, p); if (who) d.tabs.post({ t: 'wait', who, id, put: p }); };
    const away = (retry?: number) => { back(retry); if (all.next <= d.now()) { all = wait(all, retry); if (who) d.tabs.post({ t: 'wait', who, put: all }); } return false; };
    let j: Sending | undefined, there: string | undefined; try {
      j = await (await d.open()).one(id); if (mine !== life) return false; if (!j || j.account !== who) { off(id); return true; }
      if (older && !j.there) { older = !await isHere(); if (mine !== life) return false; if (older) return away(); }
      let came: Came | null = j.there ? { added: [j.there], already: [], unread: [], say: null } : await add(j); if (mine !== life) return false; all = NEVER; slow = false;
      if (!came) { back(); return true; }
      if (came.say !== null) { const why = came.say; if (await edit(id, (x) => ({ ...x, state: 'stopped', said: why, tried: d.now() }))) tell(j, came, round, waited); return true; }
      const is = there = j.there ?? came.added[0] ?? came.already[0] ?? j.item!;
      // (it's only so that the file isn't sent again for them: no room to write it down doesn't matter)
      if (!j.there && (j.effort !== undefined || j.notes)) await edit(id, (x) => ({ ...x, there: is })).catch(() => {}); if (mine !== life) return false;
      // (said again differently while it was going: that goes too)
      for (let was: Sending | undefined, now: Sending | null = j; now;) { const { effort, notes } = now; await details(now, is, was); if (mine !== life) return false; was = now; now = await edit(id, (x) => x.effort === effort && x.notes === notes ? null : { ...x, there: is }); }
      if (mine !== life) return false;
      tell(j, came, round, waited); return true;
    } catch (e) {
      if (mine !== life) return false; const f = failed(e); if (AWAY.has(f.code) || f.field === 'leaving') { slow = f.code === 'slow_down'; return away(f.retry); } all = NEVER; slow = false;
      // (a refusal of everything, while their training's still in the older one, isn't about this ride)
      if (f.code === 'cannot' && !older) { older = !await isHere().catch(() => false); if (mine !== life) return false; } if (older) return away();
      // (it's come in the moment since that was refused, so the refusal's out of date: once more, in a second)
      if (f.field === 'older') { back(1); return true; }
      // (nor does it say it's only here once it's there, and just its notes can't be put with it yet)
      if (!STOPS.has(f.code) || !j || there) { back(f.retry); return true; }
      const why = f.code === 'too_big' && f.message === messages.too_big ? 'It’s too big: 25 MB is the most InFlite takes.' : f.message; if (await edit(id, (x) => ({ ...x, state: 'stopped', said: why, tried: d.now() })).catch(() => { back(); return null; })) tell(j, { added: [], already: [], unread: [], say: why }, round, waited); return true;
    }
  }

  /* ---- when they go ---- */
  let more = false, every = false, going: Promise<void> | null = null, spread = () => {};
  // (a ride that was refused is tried once a day: there may be room by now, or InFlite may have learned to read it)
  const due = (j: Waiting, t: number) => j.state === 'stopped' ? j.by !== 'file' && t - (j.tried ?? 0) >= DAY : Math.max(puts.get(j.id)?.next ?? 0, all.next) <= t;
  /** Everything that may go now, rides before files, a few at once but never more than one large one beside others, for as long as there's an answer. */
  async function pass(now: boolean): Promise<void> {
    const mine = life, tried = new Set<string>(), round: Done = { landed: [], stopped: [] }; let on = true, up = 0;
    const next = () => { let best: Waiting | null = null; const t = d.now(); for (const j of list.values()) { if (tried.has(j.id) || !(now && j.state !== 'stopped') && !due(j, t)) continue; const a = [puts.get(j.id)?.tries ?? 0, Number(j.by === 'file'), j.at] as const, b = best && [puts.get(best.id)?.tries ?? 0, Number(best.by === 'file'), best.at] as const; if (!b || (a[0] - b[0] || a[1] - b[1] || a[2] - b[2]) < 0) best = j; } return best; };
    // (one that's handed over while others are going up goes beside them)
    await new Promise<void>((done) => {
      let n = 0; spread = () => {
        while (on && n < AT_ONCE && mine === life && d.reachable()) { const j = next(); if (!j || n && up + j.size > ROOM) break; tried.add(j.id); n++; up += j.size; void send(j.id, round).then((yes) => { on &&= yes; }, () => { on = false; }).then(() => { n--; up -= j.size; spread(); }); }
        if (!n) { spread = () => {}; done(); }
      }; spread();
    }); if (mine === life && round.landed.length + round.stopped.length) d.done?.(round);
  }
  /** Settles once each that may go has been tried. `now`: whatever it was waiting for. */
  function run(now = false): Promise<void> {
    more = true; every ||= now; timer();
    return going ??= (async () => { while (more) { await begun; more = false; const each = every; every = false; if (list.size) await d.lock('inflite:rides-going', () => pass(each)); } })().catch(() => {}).then(() => { going = null; return more ? run() : plan(); });
  }
  function plan(): void {
    timer(); const t = d.now(), when = [...list.values()].filter((j) => j.state !== 'stopped').map((j) => Math.max(puts.get(j.id)?.next ?? 0, all.next)); if (!when.length) return;
    timer = d.later(() => { void run(); }, Math.max(d.reachable() ? 1000 : MIN, when.reduce((a, b) => Math.min(a, b)) - t));
  }
  d.tabs.hear((n) => { const mine = life; void begun.then(() => {
    if (mine !== life || n.who !== who) return;
    if (n.t === 'put') { put(n.one); if (n.one.state !== 'stopped') { plan(); spread(); } } else if (n.t === 'gone') off(n.id); else if (n.t === 'wait') { if (n.id) puts.set(n.id, n.put); else all = n.put; plan(); } else { for (const hear of hearers.get(n.id) ?? []) hear(n.came); if (n.came.say === null) hearers.delete(n.id); }
  }); });
  d.me.subscribe((m) => {
    // (an account that was to be deleted has been kept: what that held up goes)
    const stays = leaves && !m?.leaves; leaves = !!m?.leaves; if (m?.account === who) { if (who && stays) { all = NEVER; puts.clear(); void run(); } return; } stop.abort(); stop = new AbortController(); who = m?.account; known = who ?? known; const mine = ++life; list.clear(); puts.clear(); hearers.clear(); fresh.clear(); all = NEVER; slow = older = false; timer(); show(); if (!who) return; const its = who;
    begun = (async () => await (d.any?.() ?? true) ? (await d.open()).waiting(its) : [])().then((had) => { if (mine !== life) return; for (const j of had) if (!list.has(j.id)) list.set(j.id, j); show(); }, () => {}); void run();
  });
  // (back again: at once, but one that's failed a few times isn't sent whole each time a poor line comes and goes)
  let was = d.online.peek(); d.online.subscribe((yes) => { const back = yes && !was; was = yes; if (!back || !who) return; if (!slow) all = NEVER; for (const [id, p] of puts) puts.set(id, { ...p, next: p.tries < 3 ? 0 : Math.min(p.next, p.last + MIN) }); void run(); });

  return {
    saving: shown as ReadonlySignal<Saving[]>, flush: () => run(true),
    async saveRide({ told, account = who ?? known, ...r }: SaveRide): Promise<{ item: string }> {
      if (!account) throw new CallFailed('signed_out'); const [item, sha256] = await Promise.all([rideId(account, r.start), sha(r.file)]);
      const { notes: _, ...what } = r, j: Sending = { ...what, ...(r.effort === undefined ? {} : { effort: Math.min(10, Math.max(0, Math.round(r.effort))) }), ...(r.notes?.trim() ? { notes: cut(r.notes, NOTES) } : {}), id: item, item, account, size: r.file.byteLength, sha256, state: 'waiting', said: undefined, tries: 0, at: d.now() };
      begins(await keep(j, item), told); return { item };
    },
    async sendFile({ told, ...f }: SendFile): Promise<void> {
      const account = who ?? known; if (!account) throw new CallFailed('signed_out'); const [mine, sha256] = await Promise.all([sha(account), sha(f.file)]), j: Sending = { ...f, by: 'file', id: `file-${mine.slice(0, 12)}-${sha256.slice(0, 32)}`, account, size: f.file.byteLength, sha256, state: 'waiting', said: undefined, tries: 0, at: d.now() };
      begins(await keep(j), told);
    },
    async again(id: string): Promise<void> { puts.delete(id); if (await edit(id, (j) => ({ ...j, state: 'waiting', said: undefined }))) { all = { ...all, next: 0 }; await run(); } },
    async letGo(id: string): Promise<void> { hearers.delete(id); await edit(id, () => null); },
    async copyOf(id: string): Promise<File | null> { const j = await (await d.open()).one(id); return j && j.account === who ? new File([j.file], fileOf(j)) : null; },
  };
}
/** What's worth saying of a round, and where it leads: something that had waited got there, or something can't. */
export function saidAfter({ landed, stopped }: Done): { say: string; to: string; label: string } | null {
  const named = (all: Went[]) => all.length === 1 ? `“${all[0]!.name}”` : `${all.length} ${all.every((x) => x.file) ? 'files' : all.some((x) => x.file) ? 'activities' : 'rides'}`, to = '/fitness/activities', is = (n: number) => n === 1 ? 'is' : 'are';
  if (stopped.length) return { say: `${named(stopped)} ${is(stopped.length)} still only on this device.${stopped.length === 1 ? ` ${stopped[0]!.why}` : ''}`, to, label: 'Look' };
  const news = landed.filter((x) => x.waited || x.file), lost = news.reduce((n, x) => n + (x.unread ?? 0), 0); return !news.length ? null : { say: `${named(news)} ${is(news.length)} in Fitness${lost ? `, but ${lost} ${lost === 1 ? 'file' : 'files'} in ${news.length === 1 ? 'it' : 'them'} couldn’t be read` : ''}`, ...(news.length === 1 && news[0]!.item ? { to: `${to}/${news[0]!.item}`, label: 'Open it' } : { to, label: 'Look' }) };
}

/* ---- this page's ---- */
type Queue = ReturnType<typeof rideQueue>; let made: Promise<Queue> | null = null;
const queue = (): Promise<Queue> => made ??= (async () => { if (!('document' in globalThis)) throw new Error('there’s no page to send from'); return (await load.quietly(() => import('./ride/send.ts'))).queue; })().catch((e: unknown) => { made = null; throw e; });
/** Keeps a finished ride on this device, then answers. It goes up by itself, as often as it takes. One that's in `rides` leaves there in the same moment, readings and all; if this throws, it's all still there, and the message can be shown. */
export const saveRide = async (ride: SaveRide): Promise<{ item: string }> => (await queue()).saveRide(ride);
/** One FIT, GPX or TCX that was chosen or dropped, or a zip of them. Settles once it's on this device; `told` hears the rest. */
export const sendFile = async (file: SendFile): Promise<void> => (await queue()).sendFile(file);
/** Tries everything that's waiting, now. Settles once each has been tried: for signing out, which then counts what's left. */
export const flush = async (): Promise<void> => (await queue()).flush();
/** For one that stopped: another go. */
export const again = async (id: string): Promise<void> => (await queue()).again(id);
/** Throws it away, for good: this may be the only copy, so ask first. */
export const letGo = async (id: string): Promise<void> => (await queue()).letGo(id);
/** Its file, to download. Null when it isn't here any more. */
export const copyOf = async (id: string): Promise<File | null> => (await queue()).copyOf(id);
// (what was waiting when InFlite was last open goes as soon as this is here)
if ('document' in globalThis) void queue().catch(() => {});
