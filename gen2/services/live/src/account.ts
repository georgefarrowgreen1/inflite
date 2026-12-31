// One of these for each account: its open streams, its connections, and one clock for whatever is due next. All that
// happens to a connection happens here, in one place at a time, so a sync, a pause and a new sign-in can't cross.
// (src/index.ts wraps it as a Durable Object. Nothing here is Cloudflare's own, so tests can run it as it is.)
import { Refused, SignedOut, TryLater, callIt, type Actor, type Api, type BodyOf, type Connector, type Given, type LiveNote, type Mark, type Marked, type Marks, type MoveId, type Pull, type Takes, type Touched } from '@inflite/contract';
import { background, hashText, iso, keep, ms, newId, reveal, secret, tidyOnce } from '@inflite/server';
import { apply, applyNights, fitnessHere, type Applied } from './apply.ts';
import { endRiding, heedRiding } from './astra.ts';
import { carry } from './carry.ts';
import { dayThere, nextAt } from './clock.ts';
import { MANY, baseOf, connectorFor, connectorOf, counted, going, live, logged, movedHere, rowOf, rowsOf, waiting, type Did, type Row } from './connections.ts';
import { LONGEST, WAIT, anyHear, glanceTime } from './glance.ts';
import { goingOn } from './going-on.ts';
import { quietAgain, quietThere, rouse } from './hush.ts';
import { tellMailbox } from './mail-out.ts';
import { homeOf } from './left.ts';
import { NO_MAIL, mayMail } from './may-mail.ts';
import * as moving from './moving.ts';
import { arrived, feed, isPart, livesHere, movingNow, settled } from './moves/diary.ts';
import { stopped as heldByFitness } from './moves/fitness.ts';
import { MARKETS } from './moves/money.ts';
import { later } from './moves/all.ts';
import { ABOUT, bring, giveBack, over, stays, type Over } from './moves/morning.ts';
import { bringChoices, drop, release, reword, tell } from './notices.ts';
import { exchange, goTo, renew, revoke, type OAuth, type Tokens } from './oauth.ts';
import { fitnessTime, rides, type Lent } from './rides.ts';
import { Stopped, apiFor, bytes } from './runtime.ts';
import { publicUrl } from './safe.ts';
import { enqueue, tellAll } from './tell.ts';
import { STORE, holding, tend } from './store.ts';
import { AWAY, actorOf, asking, backoff, broke, isAway, setting, system, type Deps, type Env, type Op, type Said, type Tell } from './types.ts';
import { weatherTime } from './weather.ts';

const OPS: Op[] = ['tell', 'end', 'look', 'start', 'back', 'set', 'stop', 'receive', 'rang', 'give', 'devices', 'glances', 'mailOut', 'mailMark', 'quiet', 'wake', 'nudge', 'held', 'move', 'moveAll', 'startAll', 'goOn', 'notNow', 'peek', 'answer', 'goBack', 'stir', 'mornings', 'access', 'depart', 'remove'];
const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;
/** syncs at once; how long the clock waits on them before looking up; how long and how many pages one sync may take; how many streams one account may have, and for how long */
const AT_ONCE = 4, LOOK_UP = 20e3, LONG = 3 * MIN, PAGES = 60, STREAMS = 40, STREAM = 12 * HOUR;
type State = Pick<DurableObjectState, 'getWebSockets' | 'acceptWebSocket'> & { storage: Pick<DurableObjectStorage, 'sql' | 'setAlarm' | 'deleteAlarm' | 'deleteAll'> };
type Asked = BodyOf<'connections.give'>['what'];
interface Kept { fields?: Record<string, string>; tokens?: Tokens }
interface Run { id: string; full: boolean; stop: AbortController; done: Promise<void>; /** when it's read next if this never ends */ again?: number }
interface Seat { access: string; since: number }
/** Each kind that's counted, before anything has changed. One added later starts here for everybody. */
const NONE: Record<Marked, number> = { core: 0, mail: 0, connections: 0, account: 0, photos: 0, fitness: 0, astra: 0, gone: 0 };
/** The kind a note counts for. The one sync finds a thing by its number, so a note with one counts nothing; without, something of core's changed that no sync would find. */
const countsFor = (n: LiveNote): Marked | null => n.t !== 'changed' || n.kind === 'items' && n.seq !== undefined ? null : n.kind === 'items' ? 'core' : Object.hasOwn(NONE, n.kind) ? n.kind as Marked : null;
/** What a run has gathered that others should hear of. */
interface Haul { touched: Touched[]; tell: Tell[]; received: string[]; mail: number; hurt: number; /** changes it asked to have again later */ later: number; /** the server its mail was read from */ host?: string }

export class Account {
  private ctx: State; private env: Env; private d: Deps; private account = '';
  private runs = new Set<Run>(); private tokens = new Map<string, Tokens>(); private renewing = new Map<string, Promise<string>>(); /** it's being emptied: nothing new is begun */ private removing = false; private pressed: Promise<unknown> = Promise.resolve();
  constructor(ctx: State, env: Env, d: Deps) { this.ctx = ctx; this.env = env; this.d = d; this.tables(); this.account = this.recall('account') ?? ''; }
  /** Every call comes through here, saying whose object this is. */
  async run(account: string, op: Op, args: unknown[]): Promise<Said> {
    try {
      if (!OPS.includes(op)) throw new Refused('not_found');
      if (this.account !== account) { this.account = account; this.remember('account', account); }
      return { ok: true, v: await (this[op] as (...a: unknown[]) => unknown).apply(this, args) ?? null };
    } catch (e) {
      const r = e instanceof Refused ? e : e instanceof SignedOut ? new Refused('source_signed_out') : e instanceof TryLater ? new Refused('source_down', undefined, { retry: Math.ceil(e.seconds) }) : null;
      if (!r) broke(`account:${op}`, e);
      return r ? { ok: false, code: r.code, message: r.message, extra: r.extra } : { ok: false, code: 'broken', message: 'Something went wrong here.', extra: {} };
    } finally { await this.plan(); }
  }

  /* ---- what it remembers ---- */
  private tables() {
    this.sql('CREATE TABLE IF NOT EXISTS memo (k TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID');
    this.sql('CREATE TABLE IF NOT EXISTS timers (name TEXT PRIMARY KEY, at INTEGER NOT NULL) WITHOUT ROWID');
    // (reminders told, sign-ins ended and messages sent: so that none happens twice)
    this.sql('CREATE TABLE IF NOT EXISTS done (k TEXT PRIMARY KEY, at INTEGER NOT NULL) WITHOUT ROWID');
  }
  private sql<T extends Record<string, SqlStorageValue>>(q: string, ...v: unknown[]) { return this.ctx.storage.sql.exec<T>(q, ...v).toArray(); }
  private recall(k: string) { return this.sql<{ v: string }>('SELECT v FROM memo WHERE k = ?', k)[0]?.v; }
  private remember(k: string, v: string) { this.sql('INSERT INTO memo (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v', k, v); }
  private forget(k: string) { this.sql('DELETE FROM memo WHERE k = ?', k); }
  private wasDone(k: string) { return this.sql('SELECT 1 x FROM done WHERE k = ?', k).length > 0; }
  private markDone(k: string) { this.sql('INSERT INTO done (k, at) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET at = excluded.at', k, this.d.now()); }

  /* ---- the clock ---- */
  private due(name: string) { return this.sql<{ at: number }>('SELECT at FROM timers WHERE name = ?', name)[0]?.at; }
  private timer(name: string, at: number | null) { if (at === null) this.sql('DELETE FROM timers WHERE name = ?', name); else this.sql('INSERT INTO timers (name, at) VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET at = excluded.at', name, Math.ceil(at)); }
  private sooner(name: string, at: number) { const had = this.due(name); if (had === undefined || had > at || had === this.fallback(name)) this.timer(name, at); }
  /** When what's being read now is read again if it never gets to an end. Nobody asked for that, so it doesn't stand for a time that somebody does: a long reading may be past it already. */
  private fallback(name: string) { return [...this.runs].find((r) => r.full && `sync:${r.id}` === name)?.again; }
  private async plan() {
    const now = this.d.now(), busy = new Set([...this.runs].map((r) => r.id)); let at = this.runs.size ? now + LOOK_UP : Infinity;
    for (const t of this.sql<{ name: string; at: number }>('SELECT name, at FROM timers')) { if (t.name.startsWith('sync:') && (busy.has(t.name.slice(5)) || (t.at <= now && this.runs.size >= AT_ONCE)) || busy.has(t.name)) continue; at = Math.min(at, t.at); }
    if (at === Infinity) await this.ctx.storage.deleteAlarm(); else await this.ctx.storage.setAlarm(Math.max(at, now));
  }
  /** Never throws: an alarm that keeps failing is given up on, and then nothing here would ever happen again. */
  async alarm(): Promise<void> {
    try {
      if (!this.account || this.removing) return;
      const now = this.d.now(), due = this.sql<{ name: string }>('SELECT name FROM timers WHERE at <= ?', now).map((t) => t.name);
      const tasks: Record<string, () => Promise<number | null>> = { alerts: () => this.alerts(), morning: () => this.morning(), prices: () => this.prices(), held: () => release(this.env, this.d, this.account), weather: () => weatherTime(this.env, this.d, this.account, { recall: (k) => this.recall(k), remember: (k, v) => this.remember(k, v), wasDone: (k) => this.wasDone(k), markDone: (k) => this.markDone(k) }), out: () => this.sendOut(), rules: () => this.rules(), carry: () => carry(this.env, this.d, this.account), glance: () => { this.forget('stirred'); return glanceTime(this.env, this.d, this.account); }, tidy: () => this.tidy(), rouse: () => this.rouse(), fitness: () => this.fitness(), rides: () => rides({ env: this.env, d: this.d, account: this.account, lend: (id, work) => this.lend(id, work), spread: (t, s) => this.spread(t, s) }) };
      // (one that a later version left behind would be due for ever. When that one's back it starts its own again: ./going-on.ts)
      for (const n of due) if (!(n in tasks) && !/^(sync|end|move):/.test(n)) this.timer(n, null);
      // (reminders first; a slow service must never hold one up)
      for (const name of [...Object.keys(tasks).filter((n) => due.includes(n)), ...due.filter((n) => n.startsWith('end:'))]) {
        const again = now + 5 * MIN; this.timer(name, again); let next: number | null = again;
        try { next = name.startsWith('end:') ? (await this.finish(name.slice(4)), null) : await tasks[name]!(); } catch (e) { broke(`task:${name.split(':')[0]}`, e); }
        if (this.due(name) === again) this.timer(name, next); else if (next !== null) this.sooner(name, next);
      }
      for (const n of due) if (n.startsWith('move:') && ![...this.runs].some((r) => r.id === n)) this.beginMove(n);
      for (const { name } of this.sql<{ name: string }>("SELECT name FROM timers WHERE name LIKE 'sync:%' AND at <= ? ORDER BY at", now)) { if (this.runs.size >= AT_ONCE) break; const id = name.slice(5); if (![...this.runs].some((r) => r.id === id)) this.begin(id, true); }
      // (stays up while they work, but looks up in time for whatever is due next)
      if (this.runs.size) { const next = this.sql<{ at: number | null }>("SELECT min(at) at FROM timers WHERE name NOT LIKE 'sync:%'")[0]?.at ?? Infinity; await within(Promise.allSettled([...this.runs].map((r) => r.done)), Math.min(LOOK_UP, Math.max(0, next - this.d.now()))); }
    } catch (e) { broke('alarm', e); }
    try { await this.plan(); } catch (e) { broke('plan', e); await this.ctx.storage.setAlarm(this.d.now() + MIN); }
  }
  /** Soon. A connection that's being read now is read once more after, since what it's wanted for may have come too late for this time; and one that was cut off part way waits its turn, as it does in `look`. */
  nudge(name: 'rules' | 'out' | `sync:${string}`) {
    const soon = () => this.sooner(name, this.d.now() + (name === `sync:${STORE}` ? 500 : 5000)), now = [...this.runs].find((r) => r.full && name === `sync:${r.id}`);
    if (now) void now.done.then(() => { if (!now.stop.signal.aborted) soon(); return this.plan(); }).catch((e) => broke('nudge', e)); else if (!this.recall(`begun:${name.split(':')[1]}`)) soon();
  }
  /** Something is waiting for quiet hours or a ride to end, which is worth looking at then. */
  held(at: number) { this.sooner('held', at); }
  /** No one to do anything as: they've gone, or are going. What's moving waits for them, and the rest starts again when they're next here. */
  private rest() { this.sql("DELETE FROM timers WHERE name NOT LIKE 'move:%' AND name NOT IN ('carry', 'rouse')"); }

  /* ---- moving here from the first generation ---- */
  /** What the machine may use of this. Nothing it does outlives `signal`. */
  private hands(signal = new AbortController().signal): moving.Hands {
    const alive = () => { if (signal.aborted) throw new Stopped(); };
    return {
      env: this.env, d: this.d, account: this.account, signal, recall: (k) => this.recall(k), remember: (k, v) => { alive(); if (v === null) this.forget(k); else this.remember(k, v); }, rang: (a) => this.markDone(`alert:${a}`), late: (at) => { alive(); if (Number(this.recall('alerts') ?? 0) > at) this.remember('alerts', String(at)); this.sooner('alerts', this.d.now()); }, ring: (t, at) => { alive(); this.sooner(t, at); },
      put: (r, w) => moving.put(this.env, this.d.now(), r, w), halt: (id) => this.halt(id), finish: (id) => this.finish(id), leave: (id, keep) => this.leave(id, keep), spread: (touched) => this.spread(touched), news: () => this.noteConnections(), morning: async (actor) => { alive(); const r = await this.mornings(actor, 'itself'); if (typeof r !== 'string') return r; await this.spread([{ space: this.account, kind: 'account' }]); return null; },
      open: async (id, actor) => { const c = connectorOf(this.d, id), row = await rowOf(this.env, this.account, id); return { c, row, api: this.door(c, actor, row ? await this.open(row) : {}, signal, haul(), undefined, false, await this.older(id)) }; },
      push: async (c, actor, api) => { const h = haul(); try { const n = await this.pushOut(c, actor, api, h, alive); if (n) await this.log(c.id, 'changed', `Changed ${n === 1 ? 'one thing' : `${n} things`} there`, n); return h.later; } finally { await this.flush(h); } },
      follow: async (actor, url, name) => (await this.start(actor, 'calendar-link', { url }, '', name)).id!,
    };
  }
  /** One step after another, beside everything else: a slow service there mustn't hold up a reminder here. */
  private beginMove(name: string) {
    if (this.removing) return;
    const r: Run = { id: name, full: false, stop: new AbortController(), done: Promise.resolve() }, again = this.d.now() + 5 * MIN; this.runs.add(r); this.timer(name, again);
    r.done = moving.moveOn(this.hands(r.stop.signal), name.slice(5)).catch((e) => { if (!r.stop.signal.aborted) broke('task:move', e); return again; }).then((next) => { if (r.stop.signal.aborted) return; if (this.due(name) === again) this.timer(name, next); else if (next !== null) this.sooner(name, next); }).finally(async () => { this.runs.delete(r); if (!r.stop.signal.aborted) await this.plan().catch((e) => broke('plan', e)); });
  }
  move(actor: Actor, area: MoveId, asked: moving.Asked) { return moving.start(this.hands(), actor, area, asked); }
  moveAll() { return moving.moveAll(this.hands()); }
  startAll(actor: Actor, areas: MoveId[]) { return moving.startAll(this.hands(), actor, areas); }
  goOn(actor: Actor, areas: MoveId[]) { return moving.goOn(this.hands(), actor, areas); }
  notNow(areas: MoveId[]) { return later(this.hands(), areas); }
  peek(actor: Actor, area: MoveId) { return moving.peek(this.hands(), actor, area); }
  answer(actor: Actor, area: MoveId, part: string, gone: 'keep' | 'remove', about?: string) { return moving.answer(this.hands(), actor, area, part, gone, about); }
  goBack(actor: Actor, area: MoveId) { return moving.goBack(this.hands(), actor, area); }
  stir(area: MoveId) { return moving.anew(this.hands(), area, true); }
  /** The morning summary, brought here or given back: one press after another, and what comes by itself in its turn (when to try that again). */
  mornings(actor: Actor, how: 'bring' | 'leave' | 'itself'): Promise<string | number | null> {
    const go = async () => {
      if (this.removing) throw new Refused('cannot', 'This account is being deleted.');
      // (one that failed may have left ours on, and what's refused tells nobody: so its clock is set, and their screens told, from here)
      try {
        if (how !== 'leave' && stays(this.env)) {
          const o = await over(this.env, this.d, actor, how === 'itself').catch((e) => { if (how === 'bring') this.sooner('move:notices', this.d.now() + MIN); throw e; });
          if (o && typeof o === 'object') { await this.begins(o); return o.at; } if (how === 'itself') return o; if (o !== null) { this.sooner('move:notices', o); throw new Refused('busy', ABOUT); }
        }
        if (how === 'bring') return await bring(this.env, this.d, actor); await giveBack(this.env, this.d, actor); return null; } catch (e) { this.tell([{ t: 'changed', kind: 'account', space: 'me' }]); throw e; }
    };
    const mine = this.pressed.then(go); this.pressed = mine.catch(() => {}); return mine;
  }
  /** Theirs is off there, and ours is on: the day that theirs last came has had its one, whenever ours would be; and one that nobody sent, as it had stopped there and couldn't say so, is still worth sending for a while. */
  private async begins({ at, came }: Over) {
    const now = this.d.now(), { zone } = (await asking(this.env.IDENTITY, system(this.account), 'me.get')).body, last = nextAt(at, zone, now - DAY)!, day = dayThere(zone, now);
    if (came !== null && dayThere(zone, came) === day) this.markDone(`morning:${day}`); else if (dayThere(zone, last) === day) this.remember('morning', String(last)); this.sooner('morning', now);
  }
  /** They've asked for this account to go, and nothing here tells them anything from now on. What was made quiet in the first generation is told of there again: by a timer, since there may be a lot of it, and as the one who asked, since nobody can be asked for later. */
  async depart(actor: Actor) { this.remember('departs', JSON.stringify({ since: this.d.now(), as: await keep(this.env.KEEP_KEY, 'departs', this.account, JSON.stringify(actor)) })); this.timer('rouse', this.d.now()); }
  private async rouse(): Promise<number | null> {
    const v = this.recall('departs'); if (!v) return null; const { since, as } = JSON.parse(v) as { since: number; as: string }, now = this.d.now();
    if (now - since > DAY) { this.forget('departs'); broke('rouse', { name: 'given up' }); return null; }
    if (await this.wakeThere(JSON.parse(await reveal(this.env.KEEP_KEY, 'departs', this.account, as)) as Actor)) { this.forget('departs'); return null; } return now + 2 * MIN;
  }
  /** Whatever else is under way may be making something quiet there, so it's stopped first. False: ask again. */
  private async wakeThere(actor: Actor): Promise<boolean> { await Promise.all([...new Set([...this.runs].map((r) => r.id))].map((id) => this.halt(id))); return this.told((h) => rouse(h, actor)); }
  /** Changes what the first generation tells them of: one thing at a time, the later stopping the one before. False: ask again. */
  private async told(go: (h: moving.Hands) => Promise<boolean>): Promise<boolean> {
    while ([...this.runs].some((r) => r.id === 'rouse')) await this.halt('rouse');
    const stop = new AbortController(); let done!: () => void; const r: Run = { id: 'rouse', full: false, stop, done: new Promise((f) => { done = f; }) }; this.runs.add(r);
    try { return await go(this.hands(stop.signal)); } catch (e) { if (!stop.signal.aborted && !(e instanceof Refused) && !(e instanceof TryLater) && !(e instanceof SignedOut)) broke('rouse', e); return false; } finally { this.runs.delete(r); done(); }
  }
  /** How a part of their life that came through this connection is getting on, if it's one that moves. */
  private async part(id: string) { const area = isPart(id) ? 'diary' : id === MARKETS ? 'money' : null; return area && moving.rowIn(this.env, this.account, area, id); }
  /** What the first generation's connectors pass over, and what they know InFlite made quiet: not the connection's own, which connecting it again replaces. */
  private async older(id: string): Promise<Record<string, string>> { const r = await this.part(id), w = r ? moving.wasOf(r) : {}; return Object.fromEntries(['own', 'without', 'silenced'].flatMap((k) => w[k] ? [[k, JSON.stringify(w[k])]] : [])); }
  /** Refuses what a person asks of a connection whose things live here now, or are on their way. */
  private async still(id: string) { const r = await this.part(id); if (r?.state === 'moved') throw new Refused('cannot', livesHere(id)); if (moving.busy(r)) throw new Refused('busy', movingNow(id), { retry: 60 }); }
  /** How often, for someone who hasn't been here for a while: less. */
  private pace(minutes: number) { const away = this.d.now() - Number(this.recall('seen') ?? this.d.now()); return Math.max(minutes, away > 60 * DAY ? 1440 : away > 7 * DAY ? 360 : 0) * MIN; }

  /* ---- streams ---- */
  async fetch(r: Request): Promise<Response> {
    const account = r.headers.get('x-account') ?? '', access = r.headers.get('x-access') ?? '', now = this.d.now();
    if (!account || !access || r.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response('Not found', { status: 404 });
    if (this.account !== account) { this.account = account; this.remember('account', account); }
    if (this.wasDone(`ended:${access}`)) return new Response('Signed out', { status: 401 });
    const open = this.ctx.getWebSockets(); if (open.length >= STREAMS) shut(open.sort((a, b) => seat(a).since - seat(b).since)[0]!, 4000, 'too many');
    const [theirs, ours] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    this.ctx.acceptWebSocket(ours); ours.serializeAttachment({ access, since: now } satisfies Seat);
    const marks = this.marks(); ours.send(JSON.stringify({ t: 'hello', at: iso(now), ...this.saysMarks() && { marks } } satisfies LiveNote));
    return new Response(null, { status: 101, webSocket: theirs });
  }
  /** Whether the counts are said. They're kept either way, so that they're right from the moment they are. */
  private saysMarks() { return this.env.MARKS === 'on'; }
  private counted(): Marks | null { const had = this.recall('marks'); return had ? { ...NONE, ...JSON.parse(had) as Marks } : null; }
  /** How many times each kind has changed for them. It begins with the first stream they open, and only then: until one has, there's no device to tell. `born` is made with it, so that numbers begun again, as when all here has been emptied, are never taken for these. */
  private marks(): Marks { const had = this.counted(); if (had) return had; const m = { born: newId('brn'), ...NONE }; this.remember('marks', JSON.stringify(m)); return m; }
  /** Counts what these say has changed, written down once however many there are; and gives them back with their new numbers. One that comes with nothing begun, as after the account's been deleted, leaves nothing here: it's said without a number, and a device asks. */
  private count(notes: LiveNote[]): LiveNote[] {
    if (!notes.some(countsFor)) return notes;
    const m = this.counted(); if (!m) return notes; const out = notes.map((n) => { const k = countsFor(n); return k ? { ...n, mark: ++m[k] } : n; }); this.remember('marks', JSON.stringify(m)); return this.saysMarks() ? out : notes;
  }
  private send(notes: LiveNote[]) {
    // (counted before anything goes out, and whether or not a stream is open: one that opens later has to hear that it moved)
    const now = this.d.now(), lines = this.count(notes).map((n) => JSON.stringify(n));
    // (one open for half a day is closed, so that who's behind it is asked again when it comes back)
    for (const s of this.ctx.getWebSockets()) { if (now - seat(s).since > STREAM) { shut(s, 4000, 'again'); continue; } for (const l of lines) try { s.send(l); } catch { break; } }
    if (!notes.some((n) => n.t === 'changed' && n.kind === 'items')) return;
    if (this.recall('devices')) { this.sooner('alerts', now + 3000); this.sooner('prices', now + 3000); }
    // (a while after the last of a burst; but what goes on changing is looked at all the same)
    if (this.recall('glances')) { const first = Number(this.recall('stirred') ?? now); this.remember('stirred', String(first)); this.timer('glance', Math.min(now + WAIT, first + LONGEST)); }
  }
  private noteConnections() { this.send([{ t: 'changed', kind: 'connections', space: 'me' }]); }
  /** Something of this account's changed, somewhere else. */
  tell(notes: LiveNote[]) {
    this.send(notes); const now = this.d.now(), of = (k: string) => notes.some((n) => n.t === 'changed' && n.kind === k);
    if (of('items')) this.sooner('out', now + 1000);
    if (of('fitness')) this.sooner('fitness', now + 5000);
    if (of('astra')) void heedRiding(this.env, this.account).catch((e) => broke('heed:riding', e));
    if (of('account')) { void this.stillIn().catch((e) => broke('still:in', e)); this.sooner('morning', now + 2000); if (this.recall('devices')) this.sooner('weather', now + 2000); }
  }
  /** Sign-ins have ended: their streams close now, and their notifications stop. With no list it's all of them but `keep`,
   *  which has to be said: one that's marked as ended here never gets a stream again. */
  async end(access?: string[], keep?: string) {
    const over = (a: string) => access ? access.includes(a) : a !== keep; for (const a of access ?? this.ctx.getWebSockets().map((s) => seat(s).access)) if (a && over(a)) this.markDone(`ended:${a}`);
    for (const s of this.ctx.getWebSockets()) if (over(seat(s).access)) { try { s.send(JSON.stringify({ t: 'signed-out' } satisfies LiveNote)); } catch { /* already gone */ } shut(s, 4001, 'signed out'); }
    const cut = (t: string, a: string) => this.env.DB.prepare(`DELETE FROM ${t} WHERE account = ?1 AND access = ?2`).bind(this.account, a).run(), all = (t: string) => this.env.DB.prepare(`DELETE FROM ${t} WHERE account = ?1 AND access IS NOT ?2`).bind(this.account, keep ?? null).run();
    if (access) for (const a of access) { await cut('devices', a); await cut('glances', a); } else {
      await all('devices');
      // (the widgets' are each under a pass of their own, which goes with the sign-in that made it: only identity knows which of them went. If it can't say, none is left)
      const passes = keep ? await this.ended((await this.env.DB.prepare('SELECT access FROM glances WHERE account = ?1').bind(this.account).all<{ access: string }>()).results.map((r) => r.access)).catch((e) => { broke('end:glances', e); return null; }) : null;
      if (passes) for (const a of passes) { this.markDone(`ended:${a}`); await cut('glances', a); } else await all('glances');
    }
    // (last, so that whatever becomes of it their streams and their notifications have ended)
    await endRiding(this.env, this.account, access, keep).catch((e) => broke('end:riding', e)); await this.glances(); await this.devices();
  }

  /** Which of these identity no longer knows. */
  private async ended(some: (string | null)[]): Promise<string[]> {
    const left = new Set(some); left.delete(null); left.delete(''); if (left.size) for (const x of (await asking(this.env.IDENTITY, system(this.account), 'access.list')).body.access) left.delete(x.id); return [...left] as string[];
  }
  /** Ends here whatever sign-ins identity has ended without saying which: one that another took the place of, or whose passkey was taken away. */
  private async stillIn() {
    // (who's here first, then who may be: one that's made meanwhile isn't looked for among those there were)
    const { results } = await this.env.DB.prepare('SELECT access FROM devices WHERE account = ?1 UNION SELECT access FROM glances WHERE account = ?1').bind(this.account).all<{ access: string | null }>(), here = await this.ended([...results.map((r) => r.access), ...this.ctx.getWebSockets().map((s) => seat(s).access)]);
    if (here.length) await this.end(here);
  }

  /* ---- reminders, the morning, prices, rules ---- */
  /** A device started or stopped wanting notifications. */
  async devices(access?: string) {
    // (one given as its sign-in ended, and that got here after it)
    if (access && this.wasDone(`ended:${access}`)) await this.env.DB.prepare('DELETE FROM devices WHERE account = ?1 AND access = ?2').bind(this.account, access).run();
    // (one that stopped by itself counts for a while: they still want to be told, and what didn't reach them is kept to show them)
    const now = this.d.now(), n = (await this.env.DB.prepare('SELECT (SELECT count(*) FROM devices WHERE account = ?1) + (SELECT count(*) FROM lost WHERE account = ?1 AND at > ?2) n').bind(this.account, now - 30 * DAY).first<{ n: number }>())!.n;
    if (n) { this.remember('devices', String(n)); for (const t of ['alerts', 'morning', 'prices', 'weather']) this.sooner(t, now); await moving.perhaps(this.hands(), 'notify'); } else { this.forget('devices'); for (const t of ['alerts', 'morning', 'prices', 'weather']) this.timer(t, null); }
  }
  /** An iPhone's widgets started or stopped being told that the day has changed. */
  async glances(access?: string) {
    // (given as its pass ended, and got here after it)
    if (access && this.wasDone(`ended:${access}`)) await this.env.DB.prepare('DELETE FROM glances WHERE account = ?1 AND access = ?2').bind(this.account, access).run();
    if (await anyHear(this.env, this.account)) this.remember('glances', '1'); else { this.forget('glances'); this.forget('stirred'); this.timer('glance', null); }
  }
  // (asked as the person: core says times as their clocks do)
  private async alerts(): Promise<number | null> {
    if (!this.recall('devices')) return null;
    // (up to an hour late is still worth saying; later than that isn't)
    const actor = await actorOf(this.env, this.account, 'system'); if (!actor) return null;
    const now = this.d.now(), from = Math.max(Number(this.recall('alerts') ?? now) - MIN, now - HOUR);
    const { alerts, next } = (await asking(this.env.CORE, actor, 'day.alerts', { query: { from: iso(from), to: iso(now) } })).body;
    const fresh = alerts.filter((a) => !this.wasDone(`alert:${a.id}@${a.at}`));
    await enqueue(this.env, fresh.map((a) => ({ body: { do: 'push' as const, account: this.account, note: { title: a.title, body: a.body, url: a.url, tag: a.id.slice(0, 80), kind: 'reminder' as const, ...a.place && { place: a.place } }, at: now } })));
    for (const a of fresh) this.markDone(`alert:${a.id}@${a.at}`);
    this.remember('alerts', String(now));
    return Math.min(next ? Math.max(ms(next), now + 1000) : Infinity, now + 6 * HOUR);
  }
  private async morning(): Promise<number | null> {
    if (!this.recall('devices')) return null;
    const now = this.d.now(), at = Number(this.recall('morning') ?? 0), me = (await asking(this.env.IDENTITY, system(this.account), 'me.get')).body;
    if (me.morning && at && at <= now) {
      const day = dayThere(me.zone, now);
      if (now - at < 3 * HOUR && !this.wasDone(`morning:${day}`)) { const actor = await actorOf(this.env, this.account, 'system'), m = actor && (await asking(this.env.CORE, { ...actor, zone: me.zone }, 'day.morning')).body; if (m) await enqueue(this.env, [{ body: { do: 'push', account: this.account, note: { ...m, url: '/', tag: 'morning', kind: 'morning' }, at: now } }]); }
      this.markDone(`morning:${day}`);
    }
    const next = me.morning ? nextAt(me.morning, me.zone, now) : null;
    if (next) this.remember('morning', String(next)); else this.forget('morning');
    return next;
  }
  /** Price alerts and the evening summary: core says what's due and when to look again, and each is told once. Whether it comes now is for ./notices.ts. */
  private async prices(): Promise<number | null> {
    if (!this.recall('devices')) return null;
    const actor = await actorOf(this.env, this.account, 'system'); if (!actor) return null;
    const { notes, next, evening } = (await asking(this.env.CORE, actor, 'money.watch')).body;
    // (today's summary may still be waiting: it goes by what they've chosen since)
    if (evening !== undefined && this.wasDone(`money:evening:${dayThere('Europe/London', this.d.now())}`)) await (evening ? reword(this.env, this.account, 'evening', evening.title, evening.body) : drop(this.env, this.account, ['evening']));
    for (const { id, title, body, url, until } of notes) {
      const k = `money:${id}`; if (this.wasDone(k)) continue;
      // (its tag is what it's about without the day, so today's takes the place of one that's still there from yesterday)
      await tell(this.env, this.d, this.account, { title, body: body || undefined, url, tag: id.replace(/:[\d-]{10}$/, '').slice(0, 80) }, { kind: 'money', until }); this.markDone(k);
    }
    return next ? Math.max(ms(next), this.d.now() + MIN) : null;
  }
  private async rules(): Promise<number | null> {
    const actor = await actorOf(this.env, this.account, 'system'); if (!actor) { this.rest(); return null; }
    const r = await asking(this.env.CORE, actor, 'rules.run'); await this.spread(r.touched, r.tell, true);
    return this.d.now() + this.pace(60);
  }
  private async tidy(): Promise<number | null> {
    const now = this.d.now(); this.sql('DELETE FROM done WHERE at < ?', now - 3 * DAY);
    await this.env.DB.batch([this.env.DB.prepare('DELETE FROM oauth WHERE expires < ?1').bind(now), this.env.DB.prepare('DELETE FROM given_up WHERE at < ?1').bind(now - 30 * DAY),
      this.env.DB.prepare('DELETE FROM lost WHERE account = ?1 AND at < ?2').bind(this.account, now - 30 * DAY), this.env.DB.prepare('DELETE FROM missed WHERE account = ?1 AND at < ?2').bind(this.account, now - 7 * DAY)]); await tidyOnce(this.env.DB);
    // (a sign-in that ran out by itself ends here too: nobody is told when that happens. And a device that was lost counts for only so long)
    await this.stillIn(); if (this.recall('devices')) await this.devices();
    return now + DAY * (0.9 + this.d.random() / 5);
  }
  /** What's due in Fitness; and, while it's here, whatever recordings there are to fetch. Once it isn't, neither is asked for again until they next look. */
  private async fitness(): Promise<number | null> {
    const next = await fitnessTime(this.env, this.d, this.account, (t, s) => this.spread(t, s)); if (next !== null) this.sooner('rides', this.d.now() + 1000);
    return next;
  }
  /** Tells everyone in the spaces a job here changed. `out` when connectors may have something to take back to their source. */
  private async spread(touched: Touched[], tell: Tell[] = [], out = false, received: string[] = []) {
    if (!touched.length && !tell.length && !received.length) return;
    await tellAll(this.env, touched, tell, { now: this.d.now(), received: received.length ? { [this.account]: received } : undefined, here: { account: this.account, send: (n) => { if (out) this.tell(n); else this.send(n); } } });
  }

  /* ---- connections: what a person does ---- */
  /** Someone is looking. What's behind is brought up to date, and first-generation apps connect by themselves. */
  async look(actor: Actor) {
    // (deleted there: what it gave stays, and is theirs to change. Asked each time, until each has ended)
    if (actor.gen1gone) for (const r of await rowsOf(this.env, this.account)) if (going(r) && connectorFor(this.d, r.id)?.kind === 'inflite') await this.leave(r.id, true);
    // (said just before they asked to go, and only here now: they aren't back)
    if (this.removing) return; const roused = !!this.recall('departs') || !!this.recall('roused'); if (roused && !await actorOf(this.env, this.account, 'system')) return;
    if (roused) { this.forget('departs'); this.timer('rouse', null); await this.halt('rouse'); }
    const now = this.d.now(), rows = new Map((await rowsOf(this.env, this.account)).map((r) => [r.id, r])); this.remember('seen', String(now));
    const here = await movedHere(this.env, this.account);
    for (const c of [...this.d.connectors, ...[...rows.keys()].filter((id) => id.includes('~')).flatMap((id) => connectorFor(this.d, id) ?? [])]) {
      let r = rows.get(c.id);
      if (!r && !here.has(c.id) && c.kind === 'inflite' && c.signIn.how === 'none' && !c.soon && actor.gen1) { await this.env.DB.prepare("INSERT INTO connections (account, id, state, made) VALUES (?1, ?2, 'on', ?3) ON CONFLICT DO NOTHING").bind(this.account, c.id, now).run(); r = await rowOf(this.env, this.account, c.id) ?? undefined; }
      if (r?.state === 'ending') this.sooner(`end:${c.id}`, now);
      if (!live(r ?? null) || !c.pull && !c.push && !c.store) continue;
      const name = `sync:${c.id}`; if ([...this.runs].some((x) => x.id === c.id && x.full) || this.recall(`begun:${c.id}`)) continue; if (this.due(name) === undefined) this.timer(name, now); else if (this.recall(`off:${c.id}`)) this.sooner(name, now); else if (actor.gen1 && this.recall(`out:${c.id}`)) { this.forget(`out:${c.id}`); this.sooner(name, now); } else if (!r!.fails && now - (r!.last ?? 0) > (here.has(c.id) ? HOUR / 2 : Math.min(every(this.env, c) * MIN / 2, c.kind === 'inflite' ? MIN : 5 * MIN))) this.sooner(name, now);
    }
    this.sooner('rules', now + 30e3); if (this.due('tidy') === undefined) this.timer('tidy', now + DAY * this.d.random());
    if (this.recall('devices')) for (const t of ['alerts', 'morning', 'prices']) if (this.due(t) === undefined) this.timer(t, now);
    if (this.due('fitness') === undefined) this.timer('fitness', now);
    for (const n of await goingOn(this.env, this.account, actor)) if (this.due(n) === undefined) this.timer(n, now);
    try { await moving.visit(this.hands(), actor); if (actor.gen1 && this.recall('roused') && !this.removing) await this.told((h) => quietAgain(h, actor)); } catch (e) { broke('visit', e); }
    if (actor.gen1 && !this.recall('chosen')) try { if (await bringChoices(this.env, this.d, actor)) this.remember('chosen', '1'); } catch (e) { broke('choices', e); }
  }
  async start(actor: Actor, asked: string, given: Record<string, string>, origin: string, called?: string): Promise<{ state: 'on' | 'go'; id?: string; url?: string; key?: string }> {
    const base = connectorOf(this.d, asked), typedIn = base.signIn.how === 'fields' ? typed(base.signIn.fields, given) : null, id = base.many && typedIn ? await this.which(baseOf(asked), typedIn.url ?? '') : asked, c = connectorOf(this.d, id), soon = waiting(this.env, c), s = c.signIn; await this.mailed(c, actor); if (soon) throw new Refused('cannot', soon);
    await this.still(id); if (c.kind === 'inflite' && !actor.gen1) throw new Refused('cannot', 'That’s for people who already have an InFlite account.');
    if ((await rowOf(this.env, this.account, id))?.state === 'ending') { try { await this.finish(id); } catch (e) { broke('end', e); throw new Refused('busy', `InFlite is still clearing up after the last time. Try again in a minute.`, { retry: 60 }); } }
    if (s.how === 'oauth') return { state: 'go', url: await goTo(this.env, this.account, id, s, `${homeOf(this.env, origin)}/v2/connections/${encodeURIComponent(id)}/back`, this.d.now(), await this.whose(c, actor)) };
    if (s.how === 'key') { const key = `ifk_${secret(32)}`; await this.connect(c, actor, {}, await hashText(key)); return { state: 'on', key }; }
    await this.connect(c, actor, typedIn ? { fields: typedIn } : {}, null, called); return { state: 'on', ...c.many ? { id } : {} };
  }
  /** Files are in one account of theirs there, and only that one can open them: so that's the one its sign-in page begins with. */
  private async whose(c: Connector, actor: Actor): Promise<Record<string, string>> { const d = c.store ? await holding(this.env, actor).catch(() => null) : null; return d?.count ? { login_hint: d.who, prompt: 'consent' } : {}; }
  /** Which connection an address is, where there can be several: the same address is the same one, whoever wrote it how. */
  private async which(base: string, url: string): Promise<string> {
    const id = this.d.older ? await this.d.older.linkId(url) : base, all = (await rowsOf(this.env, this.account)).filter((r) => baseOf(r.id) === base && going(r)), had = all.some((r) => r.id === id);
    // (one from before there could be several has the plain id)
    const plain = all.find((r) => r.id === base), was = plain && (await this.open(plain).catch(() => ({} as Kept))).fields?.url; if (was && this.d.older && await this.d.older.linkId(was) === id) {
      // (both, after a while on the version before: one is enough, and everything in it was there twice)
      if (!had || id === base) return base; await this.still(base); await this.leave(base, false);
    }
    if (had) return id; if (all.length >= MANY) throw new Refused('cannot', 'That’s as many calendars as InFlite can follow. Stop one first.'); return id;
  }
  /** Back from the service, with the code it gave. */
  async back(actor: Actor, id: string, code: string, verifier: string, redirect: string) {
    const c = connectorOf(this.d, id), s = c.signIn as OAuth; let tokens: Tokens;
    try { tokens = await exchange(this.env, this.d, s, code, verifier, redirect); } catch (e) { throw e instanceof SignedOut ? new Refused('source_signed_out', `${callIt(c.name, true)} didn’t let InFlite in. Try again.`) : e; }
    try {
      if (c.store && tokens.scope !== undefined && !s.scopes.every((x) => tokens.scope!.split(' ').includes(x))) throw new Refused('cannot', `${callIt(c.name, true)} wasn’t given leave to keep your files. Try again, and leave its box ticked.`, { field: 'scopes' });
      await this.connect(c, actor, { tokens });
    } catch (e) {
      // (letting go of this sign-in would let go of the one there is, when they're both the same person's)
      if (!c.store || e instanceof Refused && e.extra.field === 'who' || !going(await rowOf(this.env, this.account, id))) await this.letGo(c, tokens); throw e;
    }
  }
  /** A mailbox is only for someone who has Mail. (Asked again on the way back from its own sign-in: that can take as long as they like) */
  private async mailed(c: Connector, actor: Actor) { if (c.kind === 'mail' && !await mayMail(this.env, actor)) throw new Refused('not_allowed', NO_MAIL); }
  private async connect(c: Connector, actor: Actor, kept: Kept, keyHash: string | null = null, called?: string) {
    await this.mailed(c, actor);
    const now = this.d.now(), stop = new AbortController(), h = haul(); let who: string | null = null, there: string | null = null;
    if (c.who) try { const w = await within(c.who({ api: this.door(c, { ...actor, via: 'connector' }, kept, stop.signal, h, async (bad) => { if (bad) throw new SignedOut(); return kept.tokens!.access; }) }), 45e3); if (w === undefined) throw new TryLater(); if (typeof w !== 'string') there = w.there.slice(0, 100) || null; who = (called?.trim() || (typeof w === 'string' ? w : w.name)).slice(0, 320) || null; } catch (e) {
      if (e instanceof Refused && e.code !== 'source_signed_out') throw e;
      if (e instanceof SignedOut || e instanceof Refused) throw new Refused('cannot', c.signIn.how === 'fields' ? `${callIt(c.name, true)} didn’t accept that. Check it and try again.` : `${callIt(c.name, true)} didn’t let InFlite in. Try again.`);
      if (!(e instanceof TryLater)) broke('who', e, { connector: c.id }); throw new Refused('source_down', `${callIt(c.name, true)} isn’t answering. Try again in a few minutes.`);
    } finally { stop.abort(); }
    // (whose Drive it may be is core's to say: it knows where their files are)
    if (c.store) { await this.halt(c.id); await this.spread((await asking(this.env.CORE, system(this.account), 'drive.on', { body: { who: who ?? c.name } })).touched); }
    await this.halt(c.id); const had = await rowOf(this.env, this.account, c.id);
    const same = !going(had) || c.many || (there && had.there ? had.there === there : who ? had.who === who : c.signIn.how !== 'fields' || JSON.stringify((await this.open(had).catch(() => ({} as Kept))).fields) === JSON.stringify(kept.fields));
    // (someone else's sign-in: what the last one gave isn't this one's)
    if (!same) await this.clearAway(c, false, true);
    if (c.kind === 'mail' && this.env.MAIL) await this.spread((await asking(this.env.MAIL, background(actor, 'system'), 'mail.box', { params: { id: c.id }, body: { address: who ?? '', state: 'on', host: h.host ?? (c.signIn.how === 'oauth' ? c.hosts[0] : undefined), marks: c.mark ? true : undefined } })).touched);
    if (c.kind === 'mail' && c.mark) this.remember(`marks:${c.id}`, '1');
    const takes = c.takes?.(kept.tokens?.scope);
    await this.env.DB.prepare(`INSERT INTO connections (account, id, state, secret, key_hash, who, cursor, made, there, takes, since) VALUES (?1, ?2, 'on', ?3, ?4, ?5, NULL, ?6, ?8, ?9, ?6)
      ON CONFLICT (account, id) DO UPDATE SET state = 'on', paused = 0, secret = ?3, key_hash = ?4, who = ?5, there = ?8, takes = ?9, since = ?6, note = NULL, fails = 0, next = NULL, last = CASE WHEN ?7 THEN last END, made = CASE WHEN ?7 THEN made ELSE ?6 END, cursor = CASE WHEN ?7 THEN cursor END, read = CASE WHEN ?7 THEN read ELSE 0 END, changed = CASE WHEN ?7 THEN changed ELSE 0 END`)
      .bind(this.account, c.id, kept.fields || kept.tokens ? await this.lockUp(c.id, kept) : null, keyHash, who, now, going(had) && same ? 1 : 0, there, takes?.length ? JSON.stringify(takes) : null).run();
    // (one that began with the last sign-in, while this was being done, ends here, and what it was part way through sending isn't gone on with in somebody else's)
    if (c.store) { await this.halt(c.id); if (!same) this.forget(`going:${c.id}`); }
    this.tokens.delete(c.id); this.forget(`begun:${c.id}`); this.forget(`quiet:${c.id}`); await this.log(c.id, 'connected', 'Connected');
    if (c.pull || c.push || c.store) this.timer(`sync:${c.id}`, now); this.noteConnections();
  }
  /** Stops one of the first generation's apps being read, now that something here gives the same things. What it gave stays exactly as it is: nothing is ended, and `look` won't start it again. */
  async quiet(id: string) {
    const c = connectorOf(this.d, id), r = await rowOf(this.env, this.account, id), memo = `quiet:${id}`, now = this.d.now(); if (c.kind !== 'inflite') throw new Refused('cannot', `${callIt(c.name, true)} isn’t one of InFlite’s own.`);
    if (r?.state === 'ending') throw new Refused('busy', undefined, { retry: 60 });
    if (going(r)) this.remember(memo, r.paused ? 'paused' : 'on'); else if (!r) this.remember(memo, 'none');
    await this.env.DB.prepare("INSERT INTO connections (account, id, state, made) VALUES (?1, ?2, 'off', ?3) ON CONFLICT (account, id) DO UPDATE SET state = 'off', paused = 0, cursor = NULL, note = NULL, fails = 0, next = NULL").bind(this.account, id, now).run();
    this.timer(`sync:${id}`, null); await this.halt(id); this.forget(`whole:${id}`); this.forget(`begun:${id}`);
    if (going(r)) { await this.log(id, 'removed', 'Not read any more. What it gave stays here'); this.noteConnections(); }
  }
  /** Reads it again, from the start. Only one that `quiet` stopped: one they'd disconnected themselves stays so. */
  async wake(id: string) {
    const c = connectorOf(this.d, id), was = this.recall(`quiet:${id}`), now = this.d.now(); if (!was) return;
    // (one that hadn't been read yet goes back to that, and `look` starts it when it would have)
    if (was === 'none') { await this.env.DB.prepare("DELETE FROM connections WHERE account = ?1 AND id = ?2 AND state = 'off'").bind(this.account, id).run(); return this.forget(`quiet:${id}`); }
    if (!going(await rowOf(this.env, this.account, id))) { await this.env.DB.prepare("UPDATE connections SET state = 'on', paused = ?3, cursor = NULL, made = ?4 WHERE account = ?1 AND id = ?2").bind(this.account, id, was === 'paused' ? 1 : 0, now).run(); await this.log(id, 'connected', 'Read again'); if (was === 'on' && c.pull) this.timer(`sync:${id}`, now); this.noteConnections(); }
    this.forget(`quiet:${id}`);
  }
  async set(id: string, o: { paused?: boolean; sync?: boolean }) {
    const c = connectorOf(this.d, id), r = await rowOf(this.env, this.account, id), now = this.d.now(); if (!going(r)) throw new Refused('cannot', `${callIt(c.name, true)} isn’t connected.`); await this.still(id);
    if (o.paused === true && !r.paused) { await this.env.DB.prepare('UPDATE connections SET paused = 1, next = NULL WHERE account = ?1 AND id = ?2').bind(this.account, id).run(); this.timer(`sync:${id}`, null); await this.halt(id); await this.log(id, 'paused', 'Paused'); }
    if (o.paused === false && r.paused) { await this.env.DB.prepare("UPDATE connections SET paused = 0, fails = 0, note = CASE WHEN state = 'signed-out' THEN note END, state = CASE WHEN state = 'failing' THEN 'on' ELSE state END WHERE account = ?1 AND id = ?2").bind(this.account, id).run(); await this.log(id, 'connected', 'Started again'); await moving.perhaps(this.hands(), 'resume'); }
    if ((o.sync || o.paused === false) && (c.pull || c.push || c.store)) {
      if (r.state === 'signed-out') { if (o.sync) throw new Refused('source_signed_out', `Sign in to ${callIt(c.name)} again first.`); } else if (r.paused && o.paused !== false || o.paused) { if (o.sync) throw new Refused('cannot', `${callIt(c.name, true)} is paused. Start it again first.`); } else this.timer(`sync:${id}`, now);
    }
    this.noteConnections();
  }
  /** Ends a connection. From here on nothing more arrives; what's left to clear up is done now, or as soon as it can be. */
  async stop(id: string, keepData: boolean) { connectorOf(this.d, id); await this.still(id); await this.leave(id, keepData); }
  private async leave(id: string, keepData: boolean) {
    const c = connectorOf(this.d, id), r = await rowOf(this.env, this.account, id), now = this.d.now();
    await this.env.DB.prepare('DELETE FROM oauth WHERE account = ?1 AND connection = ?2').bind(this.account, id).run();
    if (!going(r)) { if (!r && c.kind === 'inflite') await this.env.DB.prepare("INSERT INTO connections (account, id, state, made) VALUES (?1, ?2, 'off', ?3) ON CONFLICT DO NOTHING").bind(this.account, id, now).run(); return; }
    await this.env.DB.prepare("UPDATE connections SET state = 'ending', paused = 0, keep = ?3, key_hash = NULL, next = NULL WHERE account = ?1 AND id = ?2").bind(this.account, id, keepData ? 1 : 0).run();
    this.timer(`sync:${id}`, null); this.sooner(`end:${id}`, now + MIN); await this.halt(id);
    try { await this.finish(id); this.timer(`end:${id}`, null); } catch (e) { broke('end', e); }
    this.noteConnections();
  }
  private async finish(id: string) {
    const c = connectorFor(this.d, id), r = await rowOf(this.env, this.account, id); if (r?.state !== 'ending') return;
    // (first nothing more can be put there: one that arrived after this looked would be left with no way to it)
    if (c?.store) await this.spread((await asking(this.env.CORE, system(this.account), 'drive.off')).touched);
    if (c && r.secret) { const k = await this.open(r).catch(() => null); if (k?.tokens && !(c.store && (await holding(this.env, system(this.account)))?.count)) await this.letGo(c, k.tokens); await this.env.DB.prepare('UPDATE connections SET secret = NULL WHERE account = ?1 AND id = ?2').bind(this.account, id).run(); }
    await this.clearAway(c ?? { id, kind: 'other' }, !!r.keep);
    await this.env.DB.batch([
      this.env.DB.prepare("UPDATE connections SET state = 'off', who = NULL, there = NULL, takes = NULL, cursor = NULL, note = NULL, fails = 0, read = 0, changed = 0, last = NULL WHERE account = ?1 AND id = ?2").bind(this.account, id),
      this.env.DB.prepare('DELETE FROM log WHERE account = ?1 AND connection = ?2').bind(this.account, id),
    ]);
    // (files still there open again when it's connected again, so Google isn't told to forget InFlite)
    await this.log(id, 'removed', c?.store ? 'Disconnected' : r.keep ? 'Disconnected. What it gave stays here' : 'Disconnected, and what it gave removed');
  }
  private async clearAway(c: Pick<Connector, 'id' | 'kind'>, keepData: boolean, another = false) {
    this.forget(`whole:${c.id}`); this.forget(`begun:${c.id}`); this.forget(`marks:${c.id}`); this.forget(`off:${c.id}`); this.sql('DELETE FROM memo WHERE k LIKE ?', `hurt:${c.id}:%`);
    if (c.id === STORE) { if (!another) await this.spread((await asking(this.env.CORE, system(this.account), 'drive.off')).touched); this.forget(`going:${c.id}`); }
    const { touched } = await asking(this.env.CORE, system(this.account), 'source.end', { body: { connector: c.id, keep: keepData } });
    if (c.kind === 'mail' && this.env.MAIL) { const mail = keepData ? await asking(this.env.MAIL, system(this.account), 'mail.box', { params: { id: c.id }, body: { address: (await rowOf(this.env, this.account, c.id))?.who ?? '', state: 'signed-out' } }) : await asking(this.env.MAIL, system(this.account), 'mail.remove', { body: { mailbox: c.id } }); touched.push(...mail.touched); }
    await this.spread(touched);
  }
  async remove(actor?: Actor) { this.removing = true; try { await this.empty(actor); } finally { this.removing = false; } }
  private async empty(actor?: Actor) {
    // (first what's quiet there, while it's still known what that was. Not answering can put this off once, and no more than that)
    if (actor?.gen1 && await quietThere(this.env, this.account) && !await within(this.wakeThere(actor), 15e3)) {
      for (const r of this.runs) if (r.id === 'rouse') r.stop.abort(); const now = this.d.now(), was = Number(this.recall('parting') ?? 0);
      if (now - was > DAY) { this.remember('parting', String(now)); throw new Refused('source_down', 'The older InFlite didn’t answer, so its notifications to you would stay off. Nothing has been deleted. Try again in a minute. If it still doesn’t answer, your account is deleted anyway.'); }
      broke('rouse', { name: 'left quiet' });
    }
    this.sql('DELETE FROM timers'); const rows = await rowsOf(this.env, this.account);
    await Promise.all([...new Set([...this.runs].map((r) => r.id))].map((id) => this.halt(id)));
    await Promise.all(rows.map(async (r) => { const c = connectorFor(this.d, r.id); if (c?.signIn.how !== 'oauth' || !r.secret) return; const k = await this.open(r).catch(() => null); if (k?.tokens) await revoke(this.env, this.d, c.signIn, k.tokens); }));
    await this.env.DB.batch(['connections', 'oauth', 'log', 'hooks', 'devices', 'glances', 'once', 'moves', 'lost', 'missed', 'given_up', 'left_devices'].map((t) => this.env.DB.prepare(`DELETE FROM ${t} WHERE account = ?1`).bind(this.account)));
    // (their streams stay open: they're still signed in until identity has forgotten them, which comes last, and `end` after it. Told any sooner, a page asks who it is, hears that it's still them, and goes on as if nothing had happened)
    await endRiding(this.env, this.account).catch((e) => broke('end:riding', e)); this.tokens.clear(); this.account = ''; await this.ctx.storage.deleteAll(); this.tables();
  }

  /* ---- connections: how they work ---- */
  private log(id: string, did: Did, say: string, count = 0) { return logged(this.env, this.account, id, this.d.now(), did, say, count); }
  private lockUp(id: string, k: Kept) { return keep(this.env.KEEP_KEY, 'connection', `${this.account} ${id}`, JSON.stringify(k)); }
  private async open(r: Row): Promise<Kept> { return r.secret ? JSON.parse(await reveal(this.env.KEEP_KEY, 'connection', `${this.account} ${r.id}`, r.secret)) as Kept : {}; }
  /** Tells a service to forget InFlite, unless something else here still signs in to it the same way: one service's calendar, mail and files are one agreement, and ending that would end them all. */
  private async letGo(c: Connector, t: Tokens) {
    const s = c.signIn; if (s.how !== 'oauth') return;
    const shares = (r: Row) => { const o = connectorFor(this.d, r.id)?.signIn; return r.id !== c.id && going(r) && o?.how === 'oauth' && o.id === s.id; };
    if (!(await rowsOf(this.env, this.account)).some(shares)) await revoke(this.env, this.d, s, t);
  }
  /** Stops what a connection is doing, and waits for it to have stopped. */
  private async halt(id: string) { const mine = [...this.runs].filter((r) => r.id === id); for (const r of mine) r.stop.abort(); if (mine.length) await within(Promise.allSettled(mine.map((r) => r.done)), 10e3); this.tokens.delete(id); }
  /** An access token that works. However many ask at once, one goes to renew it: a service that changes its refresh token each time would take a second as theft. */
  private async token(c: Connector, bad?: string): Promise<string> {
    const good = (t: Tokens) => t.access !== bad && !(t.until && t.until - 2 * MIN < this.d.now() && t.refresh) && !(t.until && t.until < this.d.now()), had = this.tokens.get(c.id); if (had && good(had)) return had.access;
    let p = this.renewing.get(c.id); if (p) return p;
    p = (async () => {
      const r = await rowOf(this.env, this.account, c.id), k = going(r) ? await this.open(r) : {}, t = k.tokens; if (!t) throw new SignedOut();
      if (good(t)) { this.tokens.set(c.id, t); return t.access; }
      if (!t.refresh) throw new SignedOut();
      const n = await renew(this.env, this.d, c.signIn as OAuth, t.refresh), kept = await this.lockUp(c.id, { ...k, tokens: n });
      for (let i = 0; ; i++) try {
        const w = await this.env.DB.prepare("UPDATE connections SET secret = ?3 WHERE account = ?1 AND id = ?2 AND state NOT IN ('off', 'ending')").bind(this.account, c.id, kept).run();
        if (!w.meta.changes) { await this.letGo(c, n); throw new SignedOut(); } break;
      } catch (e) { if (e instanceof SignedOut || i === 3) throw e; await new Promise((f) => setTimeout(f, 200 * (i + 1))); }
      this.tokens.set(c.id, n); return n.access;
    })().finally(() => this.renewing.delete(c.id));
    this.renewing.set(c.id, p); return p;
  }
  /** The same, for the part of live that hands someone the bytes of a file (./store.ts). It never leaves live. */
  async access(id: string, bad?: string): Promise<string> {
    const c = connectorOf(this.d, id); if (!c.store) throw new Refused('not_found');
    try { return await this.token(c, bad); } catch (e) { const r = await rowOf(this.env, this.account, id); if (e instanceof SignedOut && live(r)) await this.failed(c, r, e, true); throw e; }
  }
  private door(c: Connector, actor: Actor, k: Kept, signal: AbortSignal, h: Haul, token?: (bad?: string) => Promise<string>, mirror = false, more: Record<string, string> = {}, fitness = false): Api {
    let said = 0;
    return apiFor({ env: this.env, deps: this.d, connector: c, actor, ...c.store && { wait: 2 * MIN }, fields: { ...k.fields, ...more }, signal, token: c.signIn.how === 'oauth' ? token ?? ((bad) => this.token(c, bad)) : undefined,
      say: (line) => { if (said++ < 5 && !signal.aborted) this.log(c.id, 'read', line).catch((e) => broke('log', e)); }, mail: (raw, at) => this.mailIn(c, actor, h, raw, at), reads: (host) => { h.host = host; }, mirror, fitness, seen: (changes) => this.seenThere(c, actor, h, changes) });
  }
  /** Whether what's read here is to be read there too. Mail knows, and one connected before there was such a thing is said to be able to, once. */
  private async mirrors(c: Connector, row: Row): Promise<boolean> {
    const mail = this.env.MAIL, k = `marks:${c.id}`; if (!mail || c.kind !== 'mail' || !c.mark) return false;
    try {
      if (!this.recall(k)) { const { touched } = await asking(mail, system(this.account), 'mail.box', { params: { id: c.id }, body: { address: row.who ?? '', state: 'on', marks: true } }); this.remember(k, '1'); await this.spread(touched); }
      return (await asking(mail, system(this.account), 'mail.marks', { params: { id: c.id }, query: { limit: 1 } })).body.mirror;
    } catch (e) { if (e instanceof Refused && e.code === 'cannot') return false; throw e instanceof Refused ? new TryLater(e.extra.retry ?? 120, 'mail isn’t answering') : e; }
  }
  private async seenThere(c: Connector, actor: Actor, h: Haul, changes: Mark[]) {
    for (let i = 0; i < changes.length; i += 500) try { h.touched.push(...(await asking(this.env.MAIL!, actor, 'mail.seen', { params: { id: c.id }, body: { changes: changes.slice(i, i + 500) } })).touched); } catch (e) { throw e instanceof Refused && e.code !== 'bad_request' ? new TryLater(e.extra.retry ?? 120, 'mail isn’t answering') : e; }
  }
  private async mailIn(c: Connector, actor: Actor, h: Haul, raw: Uint8Array, at: { uid: string; seen: boolean; sent?: boolean }) {
    const mail = this.env.MAIL; if (!mail || c.kind !== 'mail') throw new Refused('cannot', `${callIt(c.name, true)} isn’t a mailbox.`);
    const k = `hurt:${c.id}:${at.uid}`;
    try {
      const { r, touched, tell } = await bytes(mail, actor, 'mail.ingest', { query: { mailbox: c.id, uid: at.uid, seen: at.seen, sent: at.sent } }, raw), b = await r.json() as { id: string; fresh: boolean };
      this.forget(k); h.touched.push(...touched); h.tell.push(...tell); if (b.fresh) { h.mail++; if (!at.seen) h.received.push(b.id); }
    } catch (e) {
      const code = e instanceof Refused ? e.code : 'broken';
      if (['source_down', 'busy', 'slow_down'].includes(code)) throw new TryLater((e as Refused).extra.retry ?? 120, 'mail isn’t answering');
      if (code === 'broken') {
        // (one message mail can't read mustn't stop the rest; mail being down mustn't lose any. So: is it up?)
        try { await asking(mail, actor, 'mail.addresses'); } catch { throw new TryLater(300, 'mail isn’t answering'); }
        const tries = Number(this.recall(k) ?? 0) + 1; if (tries < 3) { this.remember(k, String(tries)); throw new TryLater(60, 'a message couldn’t be kept'); }
      }
      this.forget(k); h.hurt++;
    }
  }
  private begin(id: string, full: boolean) {
    if (this.removing) return;
    const r: Run = { id, full, stop: new AbortController(), done: Promise.resolve() }, k = `begun:${id}`, n = Number(this.recall(k) ?? 0); this.runs.add(r);
    // (if this is stopped part way, by what it's reading say, it's a while before it reads it again, and longer each time)
    if (full) { this.remember(k, String(n + 1)); this.timer(`sync:${id}`, this.d.now() + backoff(n + 1, this.d.random(), 600) * 1000); r.again = this.due(`sync:${id}`); }
    r.done = (full && n >= 3 ? this.unfinished(id, n) : Promise.resolve()).then(() => this.sync(id, full, r.stop.signal)).catch((e) => { broke('sync', e, { connector: id }); if (!r.stop.signal.aborted) { if (full) this.next(id, this.d.now() + 2 * MIN); else this.timer('out', this.d.now() + 2 * MIN); } }).finally(async () => { this.runs.delete(r); if (full) this.forget(k); await this.plan().catch((e) => broke('plan', e)); });
  }
  /** When a reading that's ending is followed by another. Asked for again while it was under way, it's then: what asked (a calendar let go of, say) may have come too late for this one. But never before `least`, which is when its source said it may be asked. */
  private next(id: string, at: number, least = 0) { const name = `sync:${id}`, had = this.due(name); this.timer(name, had !== undefined && had !== this.fallback(name) ? Math.max(least, Math.min(had, at)) : at); }
  /** It's been started this many times and never got to an end, not even a bad one: people are told, though it's tried again now and then. */
  private async unfinished(id: string, times: number) {
    const c = connectorFor(this.d, id), say = `${c?.name ?? 'It'} has more in it than InFlite can read. It will keep trying.`;
    await this.env.DB.prepare("UPDATE connections SET state = 'failing', fails = max(fails, ?3), note = ?4, next = ?5 WHERE account = ?1 AND id = ?2 AND paused = 0 AND state IN ('on', 'failing')").bind(this.account, id, times, say, this.due(`sync:${id}`) ?? null).run();
    if (times === 3) await this.log(id, 'failed', say); this.noteConnections();
  }
  /** Changes made here go to their sources first; then, if `full`, what's new there comes here. */
  private async sync(id: string, full: boolean, signal: AbortSignal) {
    const c = connectorFor(this.d, id), row = await rowOf(this.env, this.account, id), name = `sync:${id}`;
    if (!c || !live(row)) { this.timer(name, null); return; }
    const actor = await actorOf(this.env, this.account, 'connector');
    if (!actor) { this.rest(); return; }
    if (c.kind === 'inflite' && !actor.gen1) { this.next(id, this.d.now() + DAY); return; }
    // (it's on its way here, or on its way back: until that's done nothing is read and nothing sent, whoever asks)
    const part = await this.part(id), here = part?.state === 'moved';
    // (or it has just come and all of it is being gone through once more for its links, which takes every answer the older one gives in a minute. If that won't go, this doesn't wait for it)
    if (moving.busy(part) || await heldByFitness(this.env, this.account, id) || here && part.step === 'links' && !moving.failing((k) => this.recall(k), part)) { if (full) this.next(id, this.d.now() + 5 * MIN); return; }
    const h = haul(), stopped = () => { if (signal.aborted) throw new Stopped(); }, sum = { added: 0, changed: 0, removed: 0 }; let more = false, soon = 0, sent = 0;
    try {
      // (not looked at while Mail's off for them, which is nothing wrong with it. They look when they're next here, and it's read as soon as it's on)
      if (c.kind === 'mail') { if (!await mayMail(this.env, actor)) { this.remember(`off:${id}`, '1'); this.next(id, this.d.now() + 6 * HOUR); return; } this.forget(`off:${id}`); }
      const api = this.door(c, actor, await this.open(row), signal, h, undefined, full && await this.mirrors(c, row), await this.older(id), full && !!c.asks && await fitnessHere(this.env, actor, id));
      if (c.push) { sent = await this.pushOut(c, actor, api, h, stopped); if (sent) { await this.env.DB.prepare('UPDATE connections SET changed = changed + ?3 WHERE account = ?1 AND id = ?2').bind(this.account, id, sent).run(); await this.log(id, 'changed', `Changed ${sent === 1 ? 'one thing' : `${sent} things`} there`, sent); } }
      if (!full) { if (sent) this.noteConnections(); return; }
      if (c.store) {
        const k = `going:${id}`, r = await tend({ env: this.env, actor: system(this.account), store: c.store, api, now: () => this.d.now(), stopped, touched: (t) => { h.touched.push(...t); }, flush: () => this.flush(h), recall: () => this.recall(k), remember: (v) => this.remember(k, v), forget: () => this.forget(k), who: row.who ?? c.name, since: row.cursor, got: async (v) => { await this.env.DB.prepare('UPDATE connections SET cursor = ?3 WHERE account = ?1 AND id = ?2').bind(this.account, id, v).run(); } });
        if (r.sent) { await this.env.DB.prepare('UPDATE connections SET changed = changed + ?3 WHERE account = ?1 AND id = ?2').bind(this.account, id, r.sent).run(); await this.log(id, 'changed', `Moved ${r.sent === 1 ? 'one file' : `${r.sent} files`} there`, r.sent); }
        if (r.back) await this.log(id, 'read', `Brought ${r.back === 1 ? 'one file' : `${r.back} files`} back`, r.back); more = r.more; soon = r.in ?? 0; stopped();
        // (nothing of theirs is only there now, so it's let go of, as they asked)
        if (r.end) { await this.env.DB.prepare("UPDATE connections SET state = 'ending', paused = 0, keep = 0, next = NULL WHERE account = ?1 AND id = ?2").bind(this.account, id).run(); this.timer(name, null); this.sooner(`end:${id}`, this.d.now()); this.noteConnections(); return; }
      }
      // (they've been asked whether what's missing there is to go, and told it's kept until they say)
      if (c.pull) more = await this.pullIn(c, row, actor, api, h, sum, stopped, here ? (p) => arrived(this.hands(signal), actor, c, api, p) : undefined, moving.keeping(part));
      if (part && !more) { const r = await settled(this.hands(signal), actor, c, api); if (r) { sum.removed += r.removed; h.touched.push(...r.touched); } }
      stopped();
    } catch (e) { if (signal.aborted || e instanceof Stopped) return; await this.failed(c, row, e, full); return; } finally { await this.flush(h); }
    const now = this.d.now(), count = sum.added + sum.changed + sum.removed + h.mail, next = more ? now + 1000 : soon ? now + soon * 1000 : now + this.pace(here ? 60 : every(this.env, c)) * (0.9 + this.d.random() / 5), note = h.hurt ? `${h.hurt === 1 ? 'One thing' : `${h.hurt} things`} there couldn’t be read.` : null;
    await this.env.DB.prepare("UPDATE connections SET state = 'on', fails = 0, note = ?3, last = ?4, next = ?5, read = read + ?6 WHERE account = ?1 AND id = ?2 AND paused = 0 AND state IN ('on', 'failing')").bind(this.account, id, note, now, Math.round(next), count).run();
    if (signal.aborted) return;
    this.next(id, next); if (count) { await this.log(id, 'read', h.mail ? `${h.mail} new message${h.mail === 1 ? '' : 's'}` : counted(sum), count); this.sooner('rules', now + 10e3); if (c.record || c.upload) this.sooner('rides', now + 1000); }
    if (count || sent || row.state !== 'on' || row.note !== note) this.noteConnections();
    // (its first reading, or its first good one or first with anything in it: the older copies of it may have been waiting for that)
    if (c.many && (row.last === null || row.fails || !row.read && count)) await moving.perhaps(this.hands(signal), 'calendars');
  }
  private async flush(h: Haul) { const { touched, tell, received } = h; h.touched = []; h.tell = []; h.received = []; await this.spread(touched, tell, false, received).catch((e) => broke('spread', e)); }
  private async pushOut(c: Connector, actor: Actor, api: Api, h: Haul, stopped: () => void): Promise<number> {
    let sent = 0, later = Infinity, inARow = 0;
    for (let round = 0; round < 20 && inARow < 3; round++) {
      stopped(); const { changes } = (await asking(this.env.CORE, actor, 'outbox.take', { body: { connector: c.id, limit: 10 } })).body; if (!changes.length) break;
      for (const { id, did, item, before, tries } of changes) {
        stopped(); // (a change its source won't take is put back, which others should see)
        const say = async (body: { ok: boolean; ref?: string; updated?: string; again?: number; message?: string }) => { h.touched.push(...(await asking(this.env.CORE, actor, 'outbox.done', { body: { id, ...body } })).touched); };
        const again = async (seconds: number) => { const s = Math.max(5, Math.round(seconds)); h.later++; later = Math.min(later, s); await say({ ok: false, again: s }); };
        try { const r = await c.push!({ change: { did, item, before }, api }); inARow = 0; sent++; await say({ ok: true, ref: r?.ref, updated: r?.updated }); } catch (e) {
          if (e instanceof Stopped) throw e;
          if (e instanceof SignedOut) { await say({ ok: false, again: 30 }); throw e; }
          if (e instanceof TryLater) { inARow++; await again(Math.max(e.seconds, backoff(tries + 1, this.d.random(), 60, c.kind === 'inflite' ? AWAY : undefined))); if (inARow === 3) break; continue; }
          if (e instanceof Refused && !['broken', 'source_down', 'busy', 'slow_down'].includes(e.code)) { if (e.code === 'source_signed_out') { await say({ ok: false, again: 30 }); throw e; } await say({ ok: false, message: e.message.slice(0, 300) }); continue; }
          // (one that breaks each time is given up on, and says so; the ones behind it aren't kept waiting)
          if (!(e instanceof Refused)) broke('push:item', e, { connector: c.id });
          if (tries < 6) await again(backoff(tries + 1, this.d.random())); else await say({ ok: false, message: `${callIt(c.name, true)} wouldn’t take this change.` });
        }
      }
    }
    if (later < Infinity) this.sooner('out', this.d.now() + later * 1000);
    return sent;
  }
  private async pullIn(c: Connector, row: Row, actor: Actor, api: Api, h: Haul, sum: Pick<Applied, 'added' | 'changed' | 'removed'>, stopped: () => void, take?: (p: Pull) => Promise<Omit<Applied, 'late'>>, keeps = false): Promise<boolean> {
    const memo = `whole:${c.id}`, until = this.d.now() + LONG, kept = this.recall(memo); let cursor = row.cursor, whole = cursor && kept ? JSON.parse(kept) as { batch: string; hurt: boolean; last?: true } : null;
    // (stopped as its last part was given: given again, by itself, it would look as though all the rest had gone. So from the start)
    if (whole?.last) { cursor = null; whole = null; }
    for (let page = 1; ; page++) {
      stopped(); const p = await c.pull!({ since: cursor, api }); stopped();
      if (!p || !Array.isArray(p.items)) throw new Error('not a pull');
      if (p.whole) whole ??= { batch: newId('bat'), hurt: false };
      // (the end of a whole read removes whatever it didn't mention. From an account that's being deleted there, that would be all of it)
      if (whole && !p.more && c.kind === 'inflite' && !(await actorOf(this.env, this.account, 'connector'))?.gen1) throw new Stopped();
      if (whole && !p.more && page + (cursor ? 1 : 0) > 1) this.remember(memo, JSON.stringify({ ...whole, last: true }));
      const r = take ? await take(p) : await apply(this.env, { connector: c.id, actor, items: p.items, gone: keeps ? p.gone?.filter(feed) : p.gone, reads: c.reads, alive: stopped, whole: whole ? { ...whole, last: !p.more } : undefined });
      sum.added += r.added; sum.changed += r.changed; sum.removed += r.removed; h.hurt += r.hurt; h.touched.push(...r.touched); if (p.nights?.length) {
        // (Fitness went back as they were being read: where this had got to isn't written down, so they're asked for again once it's here)
        const slept = await applyNights(this.env, { connector: c.id, actor, nights: p.nights, alive: stopped }); if (!slept) throw new TryLater(60, 'Fitness isn’t here to take them'); h.touched.push(...slept);
      }
      if (whole && r.hurt) whole.hurt = true;
      // (more to come from the very same place would go round for ever)
      const next = p.cursor ?? null, more = !!p.more && next !== cursor; cursor = next; stopped();
      await this.env.DB.prepare('UPDATE connections SET cursor = ?3 WHERE account = ?1 AND id = ?2').bind(this.account, c.id, cursor).run();
      if (whole && more) this.remember(memo, JSON.stringify(whole)); else this.forget(memo);
      await this.flush(h); if (!more) return false; if (page >= PAGES || this.d.now() > until) return true;
    }
  }
  private async failed(c: Connector, row: Row, e: unknown, full: boolean) {
    const now = this.d.now(), out = e instanceof SignedOut || (e instanceof Refused && e.code === 'source_signed_out');
    // (a first-generation app has no sign-in of its own to ask for: the account's own session is renewed by itself)
    if (out && c.signIn.how !== 'none') {
      await this.env.DB.prepare("UPDATE connections SET state = 'signed-out', note = ?3, next = NULL WHERE account = ?1 AND id = ?2 AND state IN ('on', 'failing')").bind(this.account, c.id, `Sign in to ${callIt(c.name)} again to carry on.`).run();
      this.timer(`sync:${c.id}`, null); this.tokens.delete(c.id); await this.log(c.id, 'failed', `${callIt(c.name, true)} needs you to sign in again`);
      if (c.kind === 'mail' && this.env.MAIL) await asking(this.env.MAIL, system(this.account), 'mail.box', { params: { id: c.id }, body: { address: row.who ?? '', state: 'signed-out' } }).then((x) => this.spread(x.touched)).catch((x) => broke('mail.box', x));
      this.noteConnections(); return;
    }
    const wait = e instanceof TryLater ? e.seconds : e instanceof Refused ? e.extra.retry ?? 0 : 0, quiet = out || e instanceof TryLater || (e instanceof Refused && ['source_down', 'busy', 'slow_down'].includes(e.code)), fails = row.fails + 1, old = c.kind === 'inflite', most = old && isAway(e) ? AWAY : undefined;
    // (there's nothing of the connection's own for them to sign in to: it's asked again as soon as they're here and signed in there)
    if (old && out) this.remember(`out:${c.id}`, '1'); else if (old) this.forget(`out:${c.id}`);
    if (!quiet) broke('sync', e, { connector: c.id });
    if (!full) { this.sooner('out', now + Math.max(wait, backoff(fails, this.d.random(), 60, most)) * 1000); return; }
    const next = now + Math.max(wait * (1 + this.d.random() / 10), backoff(fails, this.d.random(), 60, most)) * 1000, said = e instanceof Refused && e.code === 'cannot' ? e.message : quiet ? `${callIt(c.name, true)} isn’t answering. InFlite will keep trying.` : `${callIt(c.name, true)} sent something InFlite couldn’t read. It will keep trying.`;
    // (failing again and again from the same place: perhaps the place is what's wrong, so once, begin again from the start)
    const afresh = !quiet && fails === 5; if (afresh) this.forget(`whole:${c.id}`);
    await this.env.DB.prepare(`UPDATE connections SET fails = ?3, state = CASE WHEN ?3 >= 3 THEN 'failing' ELSE state END, note = CASE WHEN ?3 >= 3 THEN ?4 ELSE note END, next = ?5${afresh ? ', cursor = NULL' : ''} WHERE account = ?1 AND id = ?2 AND paused = 0 AND state IN ('on', 'failing')`).bind(this.account, c.id, fails, said, Math.round(next)).run();
    this.next(c.id, next, now + wait * 1000); if (fails === 3) { await this.log(c.id, 'failed', said); this.noteConnections(); }
  }
  /** Takes changes made here to their sources, without waiting for the next sync. */
  private async sendOut(): Promise<number | null> {
    const now = this.d.now(); let busy = false;
    for (const r of await rowsOf(this.env, this.account)) { const c = connectorFor(this.d, r.id); if (!c?.push || !live(r)) continue; if ([...this.runs].some((x) => x.id === r.id)) busy = true; else this.begin(r.id, false); }
    return busy ? now + 3000 : null;
  }
  /** A connection, for something other than a sync to use (./rides.ts). It's stopped with it, and never at the same time as one: null then, or when it isn't on. */
  private async lend<T>(id: string, work: (o: Lent) => Promise<T>): Promise<T | null> {
    const c = this.d.connectors.find((x) => x.id === id), row = await rowOf(this.env, this.account, id), actor = await actorOf(this.env, this.account, 'connector'); if (!c || !actor || !live(row) || [...this.runs].some((r) => r.id === id)) return null;
    const h = haul(), stop = new AbortController(); let done!: () => void; const r: Run = { id, full: false, stop, done: new Promise((f) => { done = f; }) }; this.runs.add(r);
    try { return await work({ connector: c, actor, api: this.door(c, actor, await this.open(row), stop.signal, h), signal: stop.signal }); } catch (e) {
      if (stop.signal.aborted || e instanceof Stopped) return null; if (!(e instanceof SignedOut) && !(e instanceof Refused && e.code === 'source_signed_out')) throw e; await this.failed(c, row, e, true); return null;
    } finally { this.runs.delete(r); done(); await this.flush(h); }
  }
  /** A service says it has something new: read it now, or as soon as what's going on with it is done. (It may say so several times over of one ride, so there's a moment for them all to come) */
  rang(id: string) { if (this.removing || !this.account) return; this.sooner(`sync:${id}`, this.d.now() + 5000); }
  /** Puts a workout or a route there, while they wait. */
  async give(actor: Actor, id: string, what: Asked): Promise<void> {
    const c = connectorOf(this.d, id), row = await rowOf(this.env, this.account, id), name = callIt(c.name, true); if (!c.give || !going(row)) throw new Refused('cannot', `${name} isn’t connected.`);
    if (row.state === 'signed-out') throw new Refused('source_signed_out', `Sign in to ${callIt(c.name)} again first.`); if (row.paused) throw new Refused('cannot', `${name} is paused. Start it again first.`);
    if (!(JSON.parse(row.takes ?? '[]') as Takes[]).includes(what.kind)) throw new Refused('not_allowed', `${name} hasn’t said InFlite may send it ${what.kind}s. Connect it again to allow that.`);
    const given = await this.ready(actor, what), h = haul(), stop = new AbortController(); let done!: () => void; const r: Run = { id, full: false, stop, done: new Promise((f) => { done = f; }) }; this.runs.add(r);
    try {
      if (await within(c.give({ what: given, api: this.door(c, actor, await this.open(row), stop.signal, h) }).then(() => true), 50e3) === undefined) throw new TryLater();
      await this.log(id, 'changed', `Sent “${(given.kind === 'route' ? given.title : given.workout.name).slice(0, 100)}”`, 1); await this.env.DB.prepare('UPDATE connections SET changed = changed + 1 WHERE account = ?1 AND id = ?2').bind(this.account, id).run(); this.noteConnections();
    } catch (e) {
      if (stop.signal.aborted || e instanceof Stopped) throw new Refused('cannot', `${name} was disconnected or paused.`);
      if (e instanceof SignedOut) { await this.failed(c, row, e, true); throw new Refused('source_signed_out', `Sign in to ${callIt(c.name)} again first.`); } if (e instanceof Refused) throw e;
      if (!(e instanceof TryLater)) broke('give', e, { connector: id }); throw new Refused('source_down', `${name} can’t take it just now. Try again in a few minutes.`);
    } finally { stop.abort(); this.runs.delete(r); done(); }
  }
  /** What someone asked to send, with what a service needs to make sense of it. */
  private async ready(actor: Actor, what: Asked): Promise<Given> {
    if (what.kind === 'route') { let file: Uint8Array; try { file = Uint8Array.from(atob(what.file), (x) => x.charCodeAt(0)); } catch { throw new Refused('bad_request', 'That isn’t a route’s file.'); } if (new TextDecoder('latin1').decode(file.subarray(8, 12)) !== '.FIT') throw new Refused('bad_request', 'That isn’t a route’s file.'); return { ...what, file }; }
    const now = this.d.now(), today = dayThere(actor.zone, now), day = what.day && what.day > today ? what.day : today, starts = what.starts && Date.parse(what.starts) > now ? what.starts : day === today ? iso(now) : `${day}T12:00:00.000Z`;
    // (without them its own are used, so not being told is no reason not to send it)
    const n = await asking(this.env.CORE, actor, 'fitness.numbers').then((x) => x.body.entries, () => []), latest = (k: 'ftp' | 'run') => n.filter((x) => x.what === k && x.day <= today).sort((a, b) => a.day < b.day ? 1 : -1)[0]?.value;
    return { kind: 'workout', workout: what.workout, day, starts, ftp: latest('ftp'), run: latest('run') };
  }
  /** Something a service sent. */
  async receive(id: string, body: unknown) {
    const c = connectorOf(this.d, id), row = await rowOf(this.env, this.account, id); if (!c.receive || !going(row)) throw new Refused('not_found');
    if (!live(row)) throw new Refused('cannot', `${callIt(c.name, true)} is paused.`);
    if (await heldByFitness(this.env, this.account, id)) throw new Refused('busy', undefined, { retry: 60 });
    const actor = await actorOf(this.env, this.account, 'connector'); if (!actor) throw new Refused('not_found');
    const h = haul(), stop = new AbortController(), stopped = () => { if (stop.signal.aborted) throw new Stopped(); }; let done!: () => void; const r: Run = { id, full: false, stop, done: new Promise((f) => { done = f; }) }; this.runs.add(r);
    try {
      const p = await c.receive({ body, api: this.door(c, actor, await this.open(row), stop.signal, h) }); stopped();
      const a = await apply(this.env, { connector: id, actor, items: p.items, gone: p.gone, reads: c.reads, alive: stopped }); h.touched.push(...a.touched);
      if (p.nights?.length) {
        // (it's sent once and never asked for again. So until their Fitness is here it goes in the diary, where the switch finds it; and if it can't be kept there either, whoever sent it is told)
        const slept = await applyNights(this.env, { connector: id, actor, nights: p.nights, alive: stopped }); if (slept) h.touched.push(...slept); else {
          if (!p.diary?.length) throw new Refused('busy', undefined, { retry: 60 }); const n = await apply(this.env, { connector: id, actor, items: p.diary, reads: c.reads, alive: stopped }); h.touched.push(...n.touched); if (n.hurt) throw new Refused('busy', undefined, { retry: 60 });
          a.added += n.added; a.changed += n.changed;
        }
      }
      // (while their Fitness is in the older InFlite there's nowhere for this, and it's sent again anyway)
      if (p.heart?.length) { stopped(); try { h.touched.push(...(await asking(this.env.CORE, actor, 'fitness.heart.apply', { body: { connector: id, days: p.heart } })).touched); } catch (e) { if (!(e instanceof Refused && ['cannot', 'not_found'].includes(e.code))) throw e; } }
      const count = a.added + a.changed + a.removed; if (a.hurt && a.hurt === p.items.length) throw new Refused('bad_request', 'InFlite couldn’t read that.');
      await this.env.DB.prepare("UPDATE connections SET last = ?3, read = read + ?4, fails = 0, note = NULL, state = CASE WHEN state = 'failing' THEN 'on' ELSE state END WHERE account = ?1 AND id = ?2").bind(this.account, id, this.d.now(), count).run();
      if (count) { await this.log(id, 'read', counted(a), count); this.sooner('rules', this.d.now() + 10e3); this.noteConnections(); }
    } catch (e) {
      if (e instanceof Stopped) throw new Refused('cannot', `${callIt(c.name, true)} is paused.`); if (e instanceof Refused || e instanceof TryLater || e instanceof SignedOut) throw e;
      broke('receive', e, { connector: id }); throw new Refused('bad_request', 'InFlite couldn’t read that.');
    } finally { this.runs.delete(r); done(); await this.flush(h); }
  }
  /** Does in a connected mailbox what's been done here since. Paused, signed out or gone, it waits: mail asks again. */
  async mailMark(mailbox: string, last: boolean) {
    const c = this.d.connectors.find((x) => x.id === mailbox), row = await rowOf(this.env, this.account, mailbox); if (!this.env.MAIL || !c?.mark || !live(row)) return;
    const actor = await actorOf(this.env, this.account, 'connector'); if (!actor) return;
    const stop = new AbortController(); let done!: () => void; const r: Run = { id: mailbox, full: false, stop, done: new Promise((f) => { done = f; }) }; this.runs.add(r);
    try { await tellMailbox(this.env, this.account, c, this.door(c, actor, await this.open(row), stop.signal, haul(), undefined, true), last); } catch (e) {
      if (e instanceof Stopped || stop.signal.aborted) return; if (e instanceof SignedOut) return this.failed(c, row, e, true); throw e;
    } finally { this.runs.delete(r); done(); }
  }
  /** Sends one message through a connected mailbox. Throws TryLater, or tells mail how it went. */
  async mailOut(mailbox: string, message: string, last: boolean) {
    const mail = this.env.MAIL, c = connectorFor(this.d, mailbox), row = await rowOf(this.env, this.account, mailbox), key = `mail:${message}`; if (!mail) return;
    const how = async (ok: boolean, say?: string) => { const { touched, tell } = await asking(mail, system(this.account), 'mail.sent', { params: { id: message }, body: { ok, message: say } }); await this.spread(touched, tell); };
    if (this.wasDone(key)) return how(true);
    if (!c?.send || !going(row)) return how(false, 'That mailbox isn’t connected any more.');
    if (row.state === 'signed-out') return how(false, `Sign in to ${callIt(c.name)} again, then send it.`); if (row.paused) return how(false, `${callIt(c.name, true)} is paused. Start it again, then send it.`);
    const actor = await actorOf(this.env, this.account, 'connector'); if (!actor) return;
    // (one that asks people to something goes as a copy for each. Every copy that's gone is written down, so one tried again only sends the rest)
    let missed: string | undefined;
    for (let copy: string | undefined, more = true; more;) {
      let raw: Uint8Array, its: string | null; try { const { r } = await bytes(mail, actor, 'mail.out', { params: { id: message }, query: { copy, missed } }); raw = new Uint8Array(await r.arrayBuffer()); its = r.headers.get('x-copy'); more = r.headers.get('x-more') === '1'; } catch (e) { if (e instanceof Refused && e.code === 'not_found') return; throw e; }
      const one = its ? `${key}:${its}` : key; copy = its ?? undefined; missed = undefined; if (this.wasDone(one)) continue;
      const stop = new AbortController(); let done!: () => void; const r: Run = { id: mailbox, full: false, stop, done: new Promise((f) => { done = f; }) }; this.runs.add(r);
      try { await c.send({ raw, api: this.door(c, actor, await this.open(row), stop.signal, haul()) }); this.markDone(one); } catch (e) {
        if (e instanceof SignedOut) { await this.failed(c, row, e, true); return how(false, `Sign in to ${callIt(c.name)} again, then send it.`); }
        if (e instanceof TryLater && !last) throw e;
        if (!(e instanceof Refused) && !(e instanceof TryLater) && !(e instanceof Stopped)) broke('send', e, { connector: c.id });
        const say = e instanceof Refused ? e.message.slice(0, 300) : e instanceof TryLater ? `${callIt(c.name, true)} isn’t answering. Try sending it again later.` : 'It may not have been sent. Look in your Sent folder before trying again.'; if (!its || !(e instanceof Refused)) return how(false, say); missed = say;
      } finally { this.runs.delete(r); done(); }
    }
    await how(!missed, missed);
  }
}

const haul = (): Haul => ({ touched: [], tell: [], received: [], mail: 0, hurt: 0, later: 0 });
/** (one that says when it has something new is only looked at now and then, in case that was missed) */
const every = (env: Env, c: Connector) => c.rings && setting(env, c.rings.word) ? 360 : Math.max(1, c.every ?? (c.kind === 'inflite' ? 5 : 30));
const seat = (s: WebSocket): Seat => (s.deserializeAttachment() as Seat | null) ?? { access: '', since: 0 };
function shut(s: WebSocket, code: number, why: string) { try { s.close(code, why); } catch { /* already closed */ } }
/** Waits, but only so long. */
async function within<T>(p: Promise<T>, most: number): Promise<T | undefined> { let t: ReturnType<typeof setTimeout> | undefined; try { return await Promise.race([p, new Promise<undefined>((f) => { t = setTimeout(() => f(undefined), most); })]); } finally { clearTimeout(t); } }
/** What someone typed to sign in, tidied, with anything missing or impossible said by name. */
function typed(all: { id: string; label: string; type: string; optional?: boolean }[], given: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of all) {
    let v = given[f.id] ?? ''; if (f.type !== 'password') v = v.trim();
    if (!v) { if (f.optional) { out[f.id] = ''; continue; } throw new Refused('bad_request', `${f.label} is missing.`, { field: f.id }); }
    if (f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw new Refused('bad_request', 'That isn’t an email address.', { field: f.id });
    if (f.type === 'url') try { v = publicUrl(/^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`).href; } catch (e) { throw new Refused('cannot', (e as Error).message, { field: f.id }); }
    out[f.id] = v;
  }
  return out;
}
