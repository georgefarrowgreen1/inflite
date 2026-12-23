// A phone beside the ride: one object for each account, between the screen they ride on and up to four phones. It only passes things on. The last moment of the ride is held in memory,
// for a phone that opens late and to see that what's asked still fits, and is never kept. (Release A wraps it as a Durable Object in src/index.ts. Nothing here is Cloudflare's own, so tests
// can run it as it is.) What may be shown and asked is packages/astra/rules/pair.js, and what each side says is in its pair.d.ts.
import { publicRoute } from '@inflite/astra/rules/identity.js';
import { GONE, command, due, frame, life, refused, rideAlert, type Alert, type Bye, type Frame, type ToPhone, type ToRide, type Told } from '@inflite/astra/rules/pair.js';
import { Refused, may, type Actor, type AnswerOf } from '@inflite/contract';
import { iso, newId, notYet, type Handlers } from '@inflite/server';
import { enqueue } from './tell.ts';
import { asking, broke, type Deps, type Env } from './types.ts';

const MIN = 60e3;
/** how long a line may be open; how many phones; how long a route waits, a locked phone for a ride to come back, and a sign-in that's over to be forgotten; the longest thing either may say, in characters; how many things at once, and how many a second after that */
const STREAM = 12 * 60 * MIN, PHONES = 4, WAITS = 10 * MIN, MOST = 16384, BURST = 8;
type State = Pick<DurableObjectState, 'getWebSockets' | 'acceptWebSocket'> & { storage: Pick<DurableObjectStorage, 'kv' | 'setAlarm' | 'deleteAlarm' | 'deleteAll'> };
interface Who { as: 'ride' | 'phone'; account: string; access: string }
/** What's known of a line, on the line itself. `away`: its phone's locked. `out`: it's been told to go, and nothing more is heard from it. */
interface Seat extends Who { id: string; since: number; away?: true; out?: true }
/** Everything in storage goes by itself. `next`: the route that's waiting. `told`: when they were last alerted. `away:` a sign-in whose phone is locked, and `ended:` one that's over. */
interface Kept { until: number }
interface Route extends Kept { id: string; route: string; dir: number }
type Ask = { op: 'next' } | { op: 'send'; route: string; dir: number; replaces?: string } | { op: 'take'; id: string } | { op: 'end'; access?: string[]; keep?: string };

export class Pair {
  private ctx: State; private env: Env; private d: Deps; private after: (ms: number, f: () => void) => void;
  private last: { at: number; f: Frame } | null = null; /** what the ride hasn't answered yet, by our number for it: whose it is, and theirs */ private asked = new Map<number, { seat: string; n: number }>(); private n = 0;
  /** the alert that was said last; how much each ride has said lately; and whether one of its frames was wrong */ private said = ''; private pace = new Map<string, { n: number; at: number }>(); private wrong = new Set<string>();
  constructor(ctx: State, env: Env, d: Deps, after: (ms: number, f: () => void) => void = (ms, f) => { setTimeout(f, ms); }) { this.ctx = ctx; this.env = env; this.d = d; this.after = after; }

  /* ---- what's kept, and for how long ---- */
  private find<K extends Kept>(k: string): K | null { const r = this.ctx.storage.kv.get<K>(k); return r && r.until > this.d.now() ? r : null; }
  private all(prefix = '') { return [...this.ctx.storage.kv.list<Kept>({ prefix })].filter(([, r]) => r.until > this.d.now()).map(([k]) => k); }
  private async plan() { const ends = [...this.ctx.storage.kv.list<Kept>()].map(([, r]) => r.until); if (ends.length) await this.ctx.storage.setAlarm(Math.min(...ends)); else await this.ctx.storage.deleteAlarm(); }
  /** What has had its time goes. Once that's everything, there's nothing here at all. */
  async alarm(): Promise<void> { const { kv } = this.ctx.storage, now = this.d.now(); for (const [k, r] of [...kv.list<Kept>()]) if (r.until <= now) kv.delete(k); if (this.all().length) await this.plan(); else await this.ctx.storage.deleteAll(); }

  /* ---- lines ---- */
  /** A line as a WebSocket, or a question from the handlers below. */
  async fetch(r: Request): Promise<Response> {
    if (r.headers.get('upgrade')?.toLowerCase() !== 'websocket') { try { return Response.json({ v: await this.answer(await r.json() as Ask) ?? null }); } catch (e) { if (!(e instanceof Refused)) throw e; return Response.json({ no: [e.code, e.message] }); } }
    const [theirs, ours] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket], h = (k: string) => r.headers.get(k) ?? '';
    return await this.sit(ours, { as: h('x-as') === 'ride' ? 'ride' : 'phone', account: h('x-account'), access: h('x-access') }) ? new Response(null, { status: 101, webSocket: theirs }) : new Response('Signed out', { status: 401 });
  }
  /** Lets a screen in, and tells the others. False if its sign-in has ended. */
  async sit(s: WebSocket, who: Who): Promise<boolean> {
    if (!who.account || !who.access || this.find(`ended:${who.access}`)) return false;
    const now = this.d.now(), had = this.lines(who.as); this.ctx.acceptWebSocket(s); s.serializeAttachment({ ...who, id: newId('seat'), since: now } satisfies Seat);
    if (who.as === 'ride') { for (const o of had) this.bye(o, 'taken'); for (const p of this.lines('phone')) say(p, { t: 'ride', on: true }); this.count(); await this.hold(); } else {
      // (one that keeps losing its connection leaves lines behind it: those go before anyone else's)
      const rank = (s: WebSocket) => (seat(s).access === who.access ? 0 : now) + seat(s).since; if (had.length >= PHONES) this.bye(had.sort((a, b) => rank(a) - rank(b))[0]!, 'many');
      this.count(); this.look(s); if (this.ctx.storage.kv.delete(`away:${who.access}`)) await this.plan();
    }
    return true;
  }
  private lines(as: Who['as']) { return this.ctx.getWebSockets().filter((s) => { const x = seat(s); return x.as === as && !x.out; }); }
  private looking() { return this.lines('phone').filter((s) => !seat(s).away); }
  private ride(): WebSocket | undefined { return this.lines('ride')[0]; }
  /** Tells the ride how many are looking, which is how often it needs to say how it is. */
  private count() { const r = this.ride(); if (r) say(r, { t: 'phones', n: this.looking().length }); }
  /** Shows a phone how things are now. */
  private look(s: WebSocket) { const on = !!this.ride(), age = this.last ? this.d.now() - this.last.at : GONE; say(s, { t: 'ride', on }); if (on && age < GONE) say(s, { t: 'f', age, data: this.last!.f }); }
  /** Locked phones are told for as long as there's a ride, and a little after, as it may have lost its connection. */
  private async hold() { const until = this.d.now() + WAITS + (this.ride() ? STREAM : 0); for (const k of this.all('away:')) this.ctx.storage.kv.put(k, { until } satisfies Kept); await this.plan(); }
  private bye(s: WebSocket, why: Bye['why']) { const x = seat(s); s.serializeAttachment({ ...x, out: true } satisfies Seat); say(s, { t: 'bye', why }); shut(s, why === 'signed-out' ? 4001 : 4000, why); this.over(x, why !== 'again'); }
  /** A line has gone. One that closed has `ended`; one that was only lost, or is to open again, may be back in a moment, so its phones aren't told: they can see that nothing's come. */
  private over(x: Seat, ended: boolean) {
    this.pace.delete(x.id); this.wrong.delete(x.id); if (x.as === 'phone') { for (const [k, a] of this.asked) if (a.seat === x.id) this.asked.delete(k); return this.count(); }
    for (const k of [...this.asked.keys()]) this.settle(k, 'Your ride stopped before it could do that.'); this.last = null; if (!ended) return;
    // (the next ride may have a junction just as far along)
    this.said = ''; if (!this.ride()) for (const p of this.lines('phone')) say(p, { t: 'ride', on: false });
  }
  /** (1006 is a line that broke, and nobody closed) */
  async left(s: WebSocket, code: number): Promise<void> { const x = seat(s); if (x.out) return; s.serializeAttachment({ ...x, out: true } satisfies Seat); this.over(x, code !== 1006); if (x.as === 'ride') await this.hold(); }

  /* ---- what they say ---- */
  async hear(s: WebSocket, said: string | ArrayBuffer): Promise<void> {
    const x = seat(s); if (x.out) return;
    if (typeof said !== 'string' || said.length > MOST) { shut(s, 1009, 'too big'); return this.left(s, 1009); }
    if (this.stale(s)) return;
    let m: { t?: unknown; n?: unknown; on?: unknown; age?: unknown; data?: { alert?: unknown } } | null; try { m = JSON.parse(said); } catch { return; }
    // (a word it doesn't know is one from a newer app, or an older: it's passed over)
    if (x.as === 'ride') { if (m?.t === 'f') return this.show(x, m.data); if (m?.t === 'did' || m?.t === 'no') this.settle(Number(m.n), m.t === 'did' ? null : 'Your ride couldn’t do that just now.'); return; }
    if (m?.t === 'do') return this.do(s, x, m); if (m?.t === 'away') return this.away(s, x, m.on === true);
  }
  /** One that's been open for half a day is to open again, so that who's behind it is asked again. */
  private stale(s: WebSocket): boolean { const old = this.d.now() - seat(s).since > STREAM; if (old) this.bye(s, 'again'); return old; }
  /** Whether a ride has shown itself no more often lately than any screen of ours would. */
  private calm(x: Seat): boolean { const now = this.d.now(), p = this.pace.get(x.id) ?? { n: BURST, at: now }, n = Math.min(BURST, p.n + (now - p.at) * BURST / 1000); this.pace.set(x.id, { n: n < 1 ? n : n - 1, at: now }); return n >= 1; }
  private async show(x: Seat, data: { alert?: unknown } | undefined) {
    if (!this.calm(x)) return; const f = frame(data), now = this.d.now();
    // (the engine made one its own rules don't allow: that's ours to mend, and it's written down once)
    if (!f) { if (!this.wrong.has(x.id)) { this.wrong.add(x.id); broke('pair', { name: 'a frame that isn’t right' }); } return; }
    this.last = { at: now, f }; for (const p of this.looking()) if (!this.stale(p)) say(p, { t: 'f', age: 0, data: f });
    const a = rideAlert(data?.alert); if (a) await this.alert(x.account, a, now);
  }
  private do(s: WebSocket, x: Seat, m: { n?: unknown; age?: unknown }) {
    const { n } = m; if (!Number.isSafeInteger(n)) return; const no = (message: string) => say(s, { t: 'no', n: n as number, message });
    const c = command(m), r = this.ride(), age = Math.max(0, Number(m.age) || 0); if (!c) return no('Your ride can’t do that.'); if (age >= life(c.kind)) return no('That came too late. Try again.');
    const why = refused(c, r ? this.last?.f ?? null : null, this.last ? this.d.now() - this.last.at : 0); if (why) return no(why);
    // (stopping can't wait for anything)
    if (this.asked.size && c.kind !== 'pause') return no('One thing at a time. Try again in a moment.');
    const k = ++this.n; this.asked.set(k, { seat: x.id, n: n as number }); say(r!, { t: 'do', n: k, age, ...c }); this.after(life(c.kind) - age, () => this.settle(k, 'Your ride didn’t answer. Try again.'));
  }
  /** Something asked of the ride is over, and whoever asked is told: it's done, or why not. */
  private settle(k: number, not: string | null) {
    const a = this.asked.get(k); if (!a) return; this.asked.delete(k); const p = this.lines('phone').find((s) => seat(s).id === a.seat); if (p) say(p, not === null ? { t: 'did', n: a.n } : { t: 'no', n: a.n, message: not });
  }
  /** Its screen was locked, or somebody's looking at it again. It's kept by its sign-in, as a locked phone soon loses its line. */
  private async away(s: WebSocket, x: Seat, on: boolean) {
    const { away: was, ...rest } = x, { kv } = this.ctx.storage; s.serializeAttachment({ ...rest, ...on && { away: true as const } } satisfies Seat); if (on === !!was) return; this.count();
    if (on) { kv.put(`away:${x.access}`, { until: this.d.now() + WAITS } satisfies Kept); await this.hold(); } else { this.look(s); if (kv.delete(`away:${x.access}`)) await this.plan(); }
  }
  /** Tells the phones that are locked, and only those: whoever's riding has it in front of them. At any hour, as they're on the bike; and for a minute, as by then they've passed it. */
  private async alert(account: string, a: Alert, now: number) {
    const away = a.id === this.said ? [] : this.all('away:'); if (!away.length) return; const told = due(this.find<Told & Kept>('told'), now); if (!told) return;
    this.said = a.id; this.ctx.storage.kv.put('told', { ...told, until: told.from + 60 * MIN } satisfies Told & Kept);
    try {
      await this.plan(); const { results } = await this.env.DB.prepare('SELECT hash FROM devices WHERE account = ?1 AND access IN (SELECT value FROM json_each(?2))').bind(account, JSON.stringify(away.map((k) => k.slice(5)))).all<{ hash: string }>();
      if (results.length) await enqueue(this.env, results.map(({ hash }) => ({ body: { do: 'push', account, only: hash, at: now, note: { title: a.title, body: a.body, url: '/astra/phone', tag: 'astra-ride', kind: 'fitness', urgent: true, ttl: 60, until: iso(now + MIN) } } })));
    } catch (e) { broke('pair:alert', e); }
  }

  /* ---- the route that's waiting, and sign-ins that end ---- */
  private async answer(q: Ask): Promise<unknown> {
    const { kv } = this.ctx.storage, had = this.find<Route>('next'), given = ({ id, route, dir, until }: Route) => ({ id, route, dir, until: iso(until) });
    switch (q.op) {
      case 'next': return had && given(had);
      case 'send': {
        // (the same one sent again, as its answer was lost, is that one still)
        const same = had?.route === q.route && had.dir === q.dir; if (had && !same && had.id !== q.replaces) throw new Refused('changed_elsewhere', 'Another route has been sent since. Have a look at it before you send yours.');
        const next: Route = { id: same ? had.id : newId('nxt'), route: q.route, dir: q.dir, until: this.d.now() + WAITS }; kv.put('next', next); await this.plan(); return given(next);
      }
      case 'take': if (had?.id !== q.id) throw new Refused('not_found', 'That route isn’t waiting any more. Another screen has it, or its ten minutes are up.'); kv.delete('next'); await this.plan(); return { route: had.route, dir: had.dir };
      case 'end': return this.end(q.access, q.keep);
    }
  }
  private async end(access?: string[], keep?: string) {
    const open = [...this.lines('ride'), ...this.lines('phone')], over = (a: string) => access ? access.includes(a) : a !== keep, { kv } = this.ctx.storage;
    for (const s of open) if (over(seat(s).access)) this.bye(s, 'signed-out');
    for (const k of access || keep !== undefined ? this.all('away:').filter((k) => over(k.slice(5))) : this.all()) kv.delete(k);
    // (one that was let through at the front door a moment ago is stopped here)
    for (const a of access ?? open.map((s) => seat(s).access).filter(over)) kv.put(`ended:${a}`, { until: this.d.now() + WAITS } satisfies Kept); await this.hold();
  }
}
const seat = (s: WebSocket) => s.deserializeAttachment() as Seat;
function say(s: WebSocket, x: ToRide | ToPhone) { try { s.send(JSON.stringify(x)); } catch { /* already gone */ } }
function shut(s: WebSocket, code: number, why: string) { try { s.close(code, why); } catch { /* already closed */ } }

/* ---- from outside ---- */
const roomOf = (env: Env, account: string) => env.PAIR?.get(env.PAIR.idFromName(account)) ?? notYet();
async function ask<T>(env: Env, account: string, q: Ask): Promise<T> {
  const r = await (await (await roomOf(env, account)).fetch(new Request('https://pair/', { method: 'POST', body: JSON.stringify(q) }))).json() as { v: T } | { no: [Refused['code'], string] };
  if ('no' in r) throw new Refused(...r.no); return r.v;
}
/** Refused until Astra's here for them, which is core's to say. */
const here = (env: Env, a: Actor) => asking(env.CORE, { ...a, via: 'system' }, 'astra.company');
/** Sign-ins have ended: these, or with no list all of them but `keep`. With neither, everything here goes as well. Tried twice, as somebody signed out mustn't go on seeing a ride. Nothing to do while there's no room for it. */
export async function endPair(env: Env, account: string, access?: string[], keep?: string): Promise<void> { if (!env.PAIR) return; const q: Ask = { op: 'end', access, keep }; await ask(env, account, q).catch(() => ask(env, account, q)); }

export const pairHandlers = (_d: Deps): Pick<Handlers<'live', Env>, 'astra.pair' | 'astra.next' | 'astra.next.send' | 'astra.next.take'> => ({
  'astra.pair': async (c) => {
    const room = await roomOf(c.env, c.mine); if (c.headers.upgrade?.toLowerCase() !== 'websocket') throw new Refused('bad_request', 'This is a live stream: open it as a WebSocket.');
    // (either end does more than look: a phone steers, and a ride takes another's place)
    if (!may(c.actor, 'rides:write')) throw new Refused('not_allowed', 'That key isn’t allowed to do this.');
    await here(c.env, c.actor); const r = await room.fetch(new Request('https://pair/', { headers: { upgrade: 'websocket', 'x-account': c.mine, 'x-access': c.actor.access, 'x-as': c.query.as } }));
    if (r.status !== 101) throw new Refused('signed_out'); return r;
  },
  'astra.next': async (c) => { await here(c.env, c.actor); return { next: await ask<AnswerOf<'astra.next'>['next']>(c.env, c.mine, { op: 'next' }) }; },
  'astra.next.send': async (c) => {
    // (a road of their own is on this device, or in core: its name would mean nothing to another screen)
    if (!publicRoute(c.body.route)) throw new Refused('bad_request', 'Choose one of Astra’s own routes.', { field: 'route' }); await here(c.env, c.actor);
    const next = await ask<AnswerOf<'astra.next'>['next']>(c.env, c.mine, { op: 'send', ...c.body }); c.touch(c.mine, 'astra'); return { next };
  },
  'astra.next.take': async (c) => { await here(c.env, c.actor); const r = await ask<AnswerOf<'astra.next.take'>>(c.env, c.mine, { op: 'take', id: c.params.id }); c.touch(c.mine, 'astra'); return r; },
});
