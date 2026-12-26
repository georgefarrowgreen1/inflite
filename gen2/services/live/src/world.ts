// Where people ride together. One of these holds all the open road ('free'), and one each race ('event:<id>'): who's there, how far each has got, and
// who may see whom, which core says and says again. A pose is passed on and forgotten; only a session and a race's readings are written down, so that
// being put away in the middle loses nothing. (src/index.ts wraps it as a Durable Object. Nothing here is Cloudflare's own, so tests can run it as it is.)
import { Refused, type Actor, type AnswerOf } from '@inflite/contract';
import { iso, newId } from '@inflite/server';
import { NotSo, hasRoad, placeOf, readCourse, readPose, readRider, supportsVolcano, usesVolcano, type Draws, type Shown } from '@inflite/astra/rules/position.js';
import { courseCode, score, type Entry, type Race } from '@inflite/astra/rules/progress.js';
import { tellAll } from './tell.ts';
import { asking, broke, byScreen, system, type Deps, type Env } from './types.ts';

export const FREE = 'free', eventRoom = (id: string) => `event:${id}`;
const SEC = 1000, HOUR = 3600 * SEC;
/** how long someone's there after they were last heard; how long poses go to and from them; how long a signal shows; how long their microphone is on */
const HERE = 12 * SEC, LEASE = 3400, SIGN = 6500, MIC = 9600;
/** how old core's answer may be, on the open road and in a race, before it's asked again; how long an old one stands while core can't say; how long anyone waits for it; and
 *  how long it has when something's known to have changed: any longer, and nobody sees them until it's said */
const ASKED = 30 * SEC, ASKED_RACE = 10 * SEC, STANDS = 120 * SEC, WAIT = 2500, AT_ONCE = 250;
/** riders around you, in one room, and sockets: for one person, and in all; races one person may open in half a day; how long a socket lasts, and a race's room after its start; how often progress goes to core */
const AROUND = 32, MOST = 512, EACH = 8, SOCKETS = 2000, RACES = 50, LONG = 12 * HOUR, OVER = 12 * HOUR, SEND = 10 * SEC;
const POSE = 256, FRAME = 40_000, SDP = 18_000;

type State = Pick<DurableObjectState, 'getWebSockets' | 'acceptWebSocket'> & { storage: Pick<DurableObjectStorage, 'sql' | 'setAlarm' | 'deleteAlarm' | 'deleteAll'> };
/** Whose socket it is: as much of them as core has to be told. */
type Who = Pick<Actor, 'account' | 'name' | 'role' | 'access' | 'zone'>;
interface Seat { who: Who; since: number }
/** A socket while this is awake: what it may still send, and the last time it was told. */
interface Line extends Seat { poses: number; words: number; heard: number; said: number }
interface Rider { account: string; access: string; session: string; ws: WebSocket | null; /** last heard, and last written down */ at: number; kept: number; course: string; app: Draws; shown: Shown; sign?: { gesture: string; sent: number }; seq: number; near: Set<string>; mic: number }
interface Going extends Entry { account: string }
/** What core last said of someone. No `with`: it isn't known, and until it is they see nobody and nobody sees them. */
interface Company { name: string; with: Set<string> | null; race?: Omit<Race, 'entries'> & { id: string; team: number; entries: Going[] }; at: number; /** how often it's changed since, and up to which of those core has said */ turn: number; knows: number; asking: Promise<void> | null; refused?: Refused }
interface Went { account: string; joined: number; metres: number; stamp: number; sensor: boolean | null; finish: number | null; owed: boolean }
type Frame = Record<string, unknown>;
export interface Riding { riders: { account: string; name: string; place: string; watch: boolean }[]; mine: 'riding' | null }
/** What a room can be asked, besides being ridden in. */
interface Ops { enter: { ask: { account: string; access: string; room: string }; say: object }; heed: { ask: { account: string }; say: object }; end: { ask: { account: string; access?: string[]; keep?: string }; say: object }; riding: { ask: { who: Who }; say: Riding }; here: { ask: { account: string }; say: { here: boolean } } }

const LAPSED = 'Your ride lost touch with the others. Join again from the pause screen.';
const refuse = (e: Refused) => Response.json({ error: { code: e.code, message: e.message } }, { status: 409 });
const whoOf = ({ account, name, role, access, zone }: Actor): Who => ({ account, name, role, access, zone });
const within = (p: Promise<unknown>, ms: number) => { let t: ReturnType<typeof setTimeout>; return Promise.race([p, new Promise((f) => { t = setTimeout(f, ms); })]).finally(() => clearTimeout(t)); };
async function ask(env: Env, room: string, path: string, init: { method?: string; body?: string; headers?: Record<string, string> }): Promise<Response> {
  const r = await env.WORLD!.get(env.WORLD!.idFromName(room)).fetch(new Request(`https://world/${path}`, { ...init, headers: { ...init.headers, 'x-room': room } })); if (r.ok || r.status === 101) return r;
  const said = await r.json().catch(() => null) as { error?: { code: Refused['code']; message: string } } | null; throw said?.error ? new Refused(said.error.code, said.error.message) : new Error(`the world said ${r.status}`);
}
export const askRoom = async <K extends keyof Ops>(env: Env, room: string, op: K, body: Ops[K]['ask']): Promise<Ops[K]['say']> => await (await ask(env, room, op, { method: 'POST', body: JSON.stringify(body) })).json() as Ops[K]['say'];
/** Opens someone's socket there. Throws what it's refused for. */
export const openRoom = async (env: Env, room: string, actor: Actor) => { byScreen(actor); return ask(env, room, 'ride', { headers: { upgrade: 'websocket', 'x-who': encodeURIComponent(JSON.stringify(whoOf(actor))) } }); };
export const ridingFor = (env: Env, actor: Actor) => askRoom(env, FREE, 'riding', { who: whoOf(actor) });

export class World {
  private ctx: State; private env: Env; private d: Deps; private room = ''; private over: number | null = null; private bare = false; private opening = new Set<Who>(); private rang: number | null = null; private due: number | null = null; private swept = 0;
  private lines = new Map<WebSocket, Line>(); private riders = new Map<string, Rider>(); private companies = new Map<string, Company>(); private went = new Map<string, Went>();
  constructor(ctx: State, env: Env, d: Deps) {
    this.ctx = ctx; this.env = env; this.d = d; this.tables(); this.room = this.recall('room') ?? ''; this.over = Number(this.recall('over')) || null;
    for (const r of this.sql<{ account: string; joined: number; metres: number; stamp: number; sensor: number | null; finish: number | null; owed: number }>('SELECT account, joined, metres, stamp, sensor, finish, owed FROM went')) this.went.set(r.account, { ...r, sensor: r.sensor === null ? null : !!r.sensor, owed: !!r.owed });
    for (const ws of ctx.getWebSockets()) { const seat = ws.deserializeAttachment() as Seat | null; if (seat) this.lines.set(ws, line(seat, d.now())); }
  }

  /* ---- what's written down ---- */
  private sql<T extends Record<string, SqlStorageValue>>(q: string, ...v: unknown[]) { return this.ctx.storage.sql.exec<T>(q, ...v).toArray(); }
  private tables() {
    this.sql('CREATE TABLE IF NOT EXISTS memo (k TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID');
    // (the ride each is on, so that it goes on after this has been put away)
    this.sql('CREATE TABLE IF NOT EXISTS here (account TEXT PRIMARY KEY, session TEXT NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID');
    // (how far each has got, and whether core is still to be told. `joined`: someone who left and came back starts again)
    this.sql('CREATE TABLE IF NOT EXISTS went (account TEXT PRIMARY KEY, joined INTEGER NOT NULL, metres INTEGER NOT NULL, stamp INTEGER NOT NULL, sensor INTEGER, finish INTEGER, owed INTEGER NOT NULL) WITHOUT ROWID');
    // (sign-ins that have ended, so that one on its way in is turned back; and, in 'free', the races each person has opened, as news of them comes here first)
    this.sql('CREATE TABLE IF NOT EXISTS ended (access TEXT PRIMARY KEY, at INTEGER NOT NULL) WITHOUT ROWID');
    this.sql('CREATE TABLE IF NOT EXISTS rooms (account TEXT NOT NULL, room TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (account, room)) WITHOUT ROWID'); this.bare = false;
  }
  private recall(k: string) { return this.sql<{ v: string }>('SELECT v FROM memo WHERE k = ?', k)[0]?.v; }
  private remember(k: string, v: string) { this.sql('INSERT INTO memo (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v', k, v); }
  private hasEnded(access: string) { return this.sql('SELECT 1 x FROM ended WHERE access = ?', access).length > 0; }
  /** Nothing's left of it, as if nobody had ever been. */
  private async empty() { this.riders.clear(); this.companies.clear(); this.went.clear(); this.over = this.rang = this.due = null; await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); this.bare = true; }
  /** A race's room that nobody got into keeps nothing: anyone can ask for one that isn't there. */
  private async tidy() { if (this.room !== FREE && !this.opening.size && !this.lines.size && !this.went.size && !this.sql('SELECT 1 x FROM here WHERE at > ?', this.d.now() - 60 * SEC).length) await this.empty(); }

  /* ---- being asked ---- */
  async fetch(r: Request): Promise<Response> {
    const op = new URL(r.url).pathname.slice(1), room = r.headers.get('x-room'); if (!room) return new Response('Not found', { status: 404 }); this.room = room; if (this.bare) this.tables();
    try {
      if (op === 'ride') return await this.open(r); const b = await r.json() as Frame;
      switch (op) {
        case 'enter': return Response.json(this.enter(b as Ops['enter']['ask'])); case 'heed': return Response.json(await this.heed(b as Ops['heed']['ask'])); case 'end': return Response.json(await this.end(b as Ops['end']['ask']));
        case 'riding': return Response.json(await this.riding(b as Ops['riding']['ask'])); case 'here': return Response.json({ here: this.isHere(b.account as string) }); default: return new Response('Not found', { status: 404 });
      }
    } catch (e) { if (!(e instanceof Refused)) broke(`world:${op}`, e); return refuse(e instanceof Refused ? e : new Refused('broken')); } finally { await this.tidy(); }
  }
  private async open(r: Request): Promise<Response> {
    const { room } = this, who = JSON.parse(decodeURIComponent(r.headers.get('x-who') ?? 'null')) as Who | null; if (!who || r.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response('Not found', { status: 404 });
    this.opening.add(who);
    try {
      // (first of all, so that whatever happens to them from now on is heard here)
      if (room !== FREE) await askRoom(this.env, FREE, 'enter', { account: who.account, access: who.access, room });
      const c = await this.sure(who); if (this.hasEnded(who.access)) throw new Refused('signed_out'); if (this.lines.size >= SOCKETS) throw new Refused('busy');
      const now = this.d.now(), theirs = [...this.lines].filter(([, l]) => l.who.account === who.account); if (theirs.length >= EACH) this.shut(theirs.sort((a, b) => a[1].since - b[1].since)[0]![0], 4000, 'too many');
      if (this.recall('room') !== room) this.remember('room', room); const over = c.race ? c.race.starts + OVER : null; if (over !== this.over) { this.over = over; this.remember('over', String(over)); }
      const [far, ours] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket], seat: Seat = { who, since: now }; this.ctx.acceptWebSocket(ours); ours.serializeAttachment(seat); this.lines.set(ours, line(seat, now)); await this.plan();
      return new Response(null, { status: 101, webSocket: far });
    } finally { this.opening.delete(who); }
  }
  /** 'free' only: someone's opening a race, and this is to pass on what becomes of them. */
  private enter({ account, access, room }: Ops['enter']['ask']) {
    if (this.hasEnded(access)) throw new Refused('signed_out'); const now = this.d.now(); this.sql('DELETE FROM rooms WHERE at < ?', now - LONG - HOUR);
    const had = this.roomsOf(account); if (had.length >= RACES && !had.includes(room)) throw new Refused('slow_down');
    this.sql('INSERT INTO rooms (account, room, at) VALUES (?, ?, ?) ON CONFLICT (account, room) DO UPDATE SET at = excluded.at', account, room, now); return {};
  }
  private roomsOf(account: string) { return this.sql<{ room: string }>('SELECT room FROM rooms WHERE account = ?', account).map((r) => r.room); }
  /** Tells every race they've opened. One that can't be told is tried once more, and the rest are told whatever becomes of it. */
  private async passOn<K extends 'heed' | 'end'>(op: K, body: Ops[K]['ask']) {
    const all = await Promise.allSettled(this.roomsOf(body.account).map((room) => askRoom(this.env, room, op, body).catch(() => askRoom(this.env, room, op, body)))), bad = all.find((x) => x.status === 'rejected'); if (bad) throw bad.reason;
  }
  /** Who they ride with may have changed. (It's asked at each finish too, when a whole bunch comes in together: so what stood does until core says, if it's quick) */
  private async heed({ account }: Ops['heed']['ask']) {
    const c = this.companies.get(account), who = [...this.lines.values()].find((l) => l.who.account === account)?.who, passed = this.passOn('heed', { account }); passed.catch(() => {});
    if (c) { const turn = ++c.turn; if (who) { await within(this.ask(who, c), AT_ONCE); if (c.knows < turn) { c.with = null; if (c.asking) await within(c.asking, WAIT); } } else { c.with = null; this.companies.delete(account); } }
    const r = this.riders.get(account); if (r?.ws && r.mic > this.d.now()) this.say(r.ws, { t: 'mic', peers: this.peers(r) }); await passed; return {};
  }
  /** Sign-ins have ended: with no list, all of theirs but `keep`, those on their way in as well. With neither, they've gone. */
  private async end({ account, access, keep }: Ops['end']['ask']) {
    const over = (a: string) => access ? access.includes(a) : a !== keep, now = this.d.now(), r = this.riders.get(account); this.sql('DELETE FROM ended WHERE at < ?', now - 24 * HOUR);
    for (const a of new Set(access ?? [...[...this.lines.values()].map((l) => l.who), ...this.opening].filter((w) => w.account === account).map((w) => w.access))) if (over(a)) this.sql('INSERT INTO ended (access, at) VALUES (?, ?) ON CONFLICT (access) DO UPDATE SET at = excluded.at', a, now);
    for (const [ws, l] of this.lines) if (l.who.account === account && over(l.who.access)) this.bye(ws, 'signed-out', 4001); if (r && over(r.access)) this.gone(r); await this.passOn('end', { account, access, keep }); if (!access && !keep) this.sql('DELETE FROM rooms WHERE account = ?', account); return {};
  }
  private isHere(account: string) { const r = this.riders.get(account); return !!r && this.d.now() - r.at <= HERE; }
  private async riding({ who }: Ops['riding']['ask']): Promise<Riding> {
    const c = await this.sure(who), now = this.d.now(), of = [...c.with!].flatMap((a) => { const r = this.riders.get(a); return r && now - r.at <= HERE && this.near(who.account, a) ? [r] : []; }); this.sweep(now);
    const mine = this.isHere(who.account) || (await Promise.all(this.roomsOf(who.account).map((room) => askRoom(this.env, room, 'here', { account: who.account }).then((x) => x.here, () => false)))).some(Boolean);
    return { riders: of.sort((a, b) => b.at - a.at).map((r) => ({ account: r.account, name: this.companies.get(r.account)!.name, place: placeOf(r.shown.edge, r.course), watch: !!r.shown.broadcast && !r.course })), mine: mine ? 'riding' : null };
  }

  /* ---- who may see whom ---- */
  /** Each of them has the other in their company: one of them saying no is enough. */
  private near(a: string, b: string) { return !!this.companies.get(a)?.with?.has(b) && !!this.companies.get(b)?.with?.has(a); }
  /** What core says of someone, asked again when it's old. An old answer does while it's asked, unless this has to be `surely`, but not for ever, and not once something's known to have changed. */
  private async known(who: Who, surely = false): Promise<Company> {
    let c = this.companies.get(who.account); if (!c) this.companies.set(who.account, c = { name: who.name, with: null, at: -Infinity, turn: 0, knows: -1, asking: null });
    const age = this.d.now() - c.at; if (c.with && age < (this.room === FREE ? ASKED : ASKED_RACE)) return c; if (age > STANDS) c.with = null; const p = this.ask(who, c); if (!c.with || surely) await within(p, WAIT); return c;
  }
  /** Says so when they can't ride with anyone, and when that can't be told. */
  private async sure(who: Who): Promise<Company> { const c = await this.known(who, true); if (c.refused) throw c.refused; if (!c.with) throw new Refused('busy', 'InFlite couldn’t say who’s riding. Try again in a moment.'); return c; }
  private ask(who: Who, c: Company): Promise<void> { return c.asking ??= this.askCore(who, c).finally(() => { c.asking = null; }); }
  private async askCore(who: Who, c: Company): Promise<void> {
    for (let turn = -1; turn !== c.turn;) {
      turn = c.turn; const at = this.d.now(); let said: AnswerOf<'astra.company'>;
      try { said = (await asking(this.env.CORE, { ...who, via: 'system', scopes: '*', fresh: false }, 'astra.company', { query: this.room === FREE ? {} : { event: this.room.slice(eventRoom('').length) } })).body; }
      catch (e) {
        if (turn !== c.turn) continue; if (!(e instanceof Refused) || e.code !== 'not_found' && e.code !== 'cannot' && e.code !== 'not_allowed') { broke('company', e); return; }
        c.refused = e; c.with = null; this.companies.delete(who.account); this.dismiss(who.account, c.race && this.d.now() >= c.race.starts + OVER ? 'over' : 'gone'); return;
      }
      // (one from before the last change is better than the one before it, but it never lets anyone back in)
      if (turn !== c.turn && !c.with) continue; const r = said.race; c.name = said.name; c.with = new Set(said.with); c.with.delete(who.account); c.at = at; c.knows = turn;
      if (r) c.race = { id: r.id, kind: r.kind, course: r.course, starts: Date.parse(r.starts), series: r.series ?? null, team: r.team, entries: r.entries.map((e) => ({ account: e.account, team: e.team, joined: Date.parse(e.joined), metres: e.metres, stamp: e.stamp ? Date.parse(e.stamp) : null, finish: e.finish })) };
      // (someone who's left and joined again: what core never heard of the ride before isn't the new one's)
      for (const e of c.race?.entries ?? []) if ((this.went.get(e.account)?.joined ?? e.joined) < e.joined) { this.went.delete(e.account); this.sql('DELETE FROM went WHERE account = ?', e.account); }
    }
  }
  /** Everyone around someone, nearest in time first; those they're with already stay, however many come. */
  private around(account: string, course: string, app: Draws, watch: boolean, now: number, had?: Set<string>): Rider[] {
    const all: Rider[] = []; for (const id of this.companies.get(account)?.with ?? []) { const r = this.riders.get(id); if (r && now - r.at <= HERE && r.course === course && this.near(account, id) && hasRoad(app, r.shown) && (!watch || r.shown.broadcast)) all.push(r); }
    const old = (r: Rider) => Number(!had?.has(r.account)); return all.sort((a, b) => old(a) - old(b) || b.at - a.at).slice(0, AROUND);
  }
  private row(r: Rider, app: Draws, op: string, now: number) {
    const { edge, s, dir, speed, pick, meet, sampleMs, gesture: _, ...look } = r.shown, riding = op === 'join' || op === 'move';
    return { id: r.account, name: this.companies.get(r.account)!.name, updated: r.at, edge, s, dir, speed, pick, ...look, ...riding && meet !== undefined && (supportsVolcano(app) || !usesVolcano(meet, 1, 0)) ? { meet } : {}, ...op !== 'list' && sampleMs !== undefined ? { sampleMs } : {}, ...r.sign && now - r.sign.sent < SIGN ? r.sign : {} };
  }

  /* ---- being ridden in ---- */
  private say(ws: WebSocket, frame: Frame | string) { try { ws.send(typeof frame === 'string' ? frame : JSON.stringify(frame)); } catch { /* it's closing, and will say so */ } }
  private shut(ws: WebSocket, code: number, why: string) { const l = this.lines.get(ws); this.lines.delete(ws); const r = l && this.riders.get(l.who.account); if (r?.ws === ws) r.ws = null; try { ws.close(code, why); } catch { /* already closed */ } }
  private bye(ws: WebSocket, why: 'signed-out' | 'again' | 'over' | 'gone', code = 4004) { this.say(ws, { t: 'bye', why }); this.shut(ws, code, why); }
  private dismiss(account: string, why: 'over' | 'gone') { for (const [ws, l] of this.lines) if (l.who.account === account) this.bye(ws, why); const r = this.riders.get(account); if (r) this.gone(r); }
  /** They've stopped riding, and nothing late can put them back. */
  private gone(r: Rider) { this.riders.delete(r.account); this.sql('DELETE FROM here WHERE account = ?', r.account); }
  webSocketClose(ws: WebSocket) { this.shut(ws, 1000, 'closed'); }

  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer): Promise<void> {
    const l = this.lines.get(ws), now = this.d.now(); if (!l) return this.shut(ws, 1008, 'nobody'); if (data === 'ping') return this.say(ws, 'pong');
    if (now - l.since > LONG) return this.bye(ws, 'again', 4000); if (typeof data !== 'string' || data.length > FRAME) return this.shut(ws, 1009, 'too big');
    // (four at once at most, and then eleven poses a second and six of the rest, whatever came before)
    const past = Math.max(0, now - l.heard); l.heard = now; l.poses = Math.min(4, l.poses + past * .011); l.words = Math.min(30, l.words + past * .006);
    let m: Frame; try { m = JSON.parse(data) as Frame; } catch { return this.shut(ws, 1008, 'not JSON'); } if (!m || typeof m !== 'object') return this.shut(ws, 1008, 'not JSON');
    if (m.t === 'p') return this.pose(ws, l, m, data.length, now); if (m.t !== 'at' && m.t !== 'mic' && m.t !== 'sig') return;
    const n = Number.isSafeInteger(m.n) ? { n: m.n } : {}, no = (code: Refused['code'], message = new Refused(code).message) => this.say(ws, { t: 'no', ...n, code, message });
    if (l.words < 1) return no('slow_down'); l.words--;
    try { if (m.t === 'at') await this.at(ws, l, m, no); else this.voice(ws, l, m, n, no); }
    catch (e) { if (e instanceof NotSo) return no('bad_request', e.message); if (e instanceof Refused) return no(e.code, e.message); broke('world:frame', e); no('broken'); }
  }

  private async at(ws: WebSocket, l: Line, m: Frame, no: (code: Refused['code'], message?: string) => void): Promise<void> {
    const { account } = l.who, op = String(m.op), join = op === 'join', riding = join || op === 'move'; if (!Number.isSafeInteger(m.n)) return this.shut(ws, 1008, 'no number');
    const answer = (rows: object[], now: number, session?: string) => { l.said = Math.max(now, l.said + 1); this.say(ws, { t: 'at', n: m.n, ...session ? { session } : {}, now: l.said, riders: rows }); };
    if (op === 'leave') { const now = this.d.now(), r = this.holding(l, m.session, now, ws); if (r) this.gone(r); return answer([], now); } if (!riding && op !== 'watch' && op !== 'list') return no('bad_request');
    const c = await this.known(l.who), now = this.d.now(), course = readCourse(m), app: Draws = { paths: m.paths, volcano: m.volcano }; if (!this.lines.has(ws)) return; const race = c.race;
    if (this.room !== FREE) {
      if (!race) return no('busy'); if (courseCode(race) !== course || !race.team && op !== 'watch') return no('not_allowed', race.team ? 'This race is on another road.' : 'Join this race first.'); if (riding && now < race.starts) return no('cannot', 'This hasn’t started yet.');
    }
    let r = this.riders.get(account), done = false;
    if (riding) {
      const shown = readRider(m, course, !!race); if (!join && !(r = this.holding(l, m.session, now, ws))) return no('changed_elsewhere', LAPSED); const w = race ? this.reading(race, account, m, now) : null;
      if (join) {
        this.sweep(now); if (!this.riders.has(account) && this.riders.size >= MOST) return no('busy', 'The road’s full. Try again in a moment.');
        r = { account, access: l.who.access, session: newId('rid'), ws, at: now, kept: 0, course, app, shown, seq: 0, near: new Set(), mic: 0 };
      }
      this.riders.set(account, Object.assign(r!, { access: l.who.access, ws, at: now, course, app, shown })); if (shown.gesture) r!.sign = { gesture: shown.gesture, sent: now };
      if (now - r!.kept > 5 * SEC) { r!.kept = now; this.sql('INSERT INTO here (account, session, at) VALUES (?, ?, ?) ON CONFLICT (account) DO UPDATE SET session = excluded.session, at = excluded.at', account, r!.session, now); }
      if (w) { this.keep(w); done = w.finish !== null; this.due ??= now + SEND; await this.plan(); }
    }
    const rows = this.around(account, course, app, op === 'watch', now, riding ? r!.near : undefined); if (riding) r!.near = new Set(rows.map((x) => x.account));
    answer(rows.map((x) => this.row(x, app, op, now)), now, riding ? r!.session : undefined); if (done) await this.flush();
  }
  /** The ride this session is, if it's still going. After this has been put away it's in what was written down, which can be five seconds old, and
   *  they're nowhere until where they are has been read. */
  private holding(l: Line, session: unknown, now: number, ws: WebSocket): Rider | undefined {
    const { account, access } = l.who, r = this.riders.get(account); if (r) { if (r.session !== session) return; if (now - r.at <= HERE) return r; this.gone(r); return; }
    const had = this.sql<{ session: string; at: number }>('SELECT session, at FROM here WHERE account = ?', account)[0]; if (had?.session !== session) return; if (now - had!.at > HERE + 5 * SEC) { this.sql('DELETE FROM here WHERE account = ?', account); return; }
    return { account, access, session: had!.session, ws, at: now, kept: had!.at, course: '', app: {}, shown: { edge: 0, s: 0, dir: 1, speed: 0, pick: 0 }, seq: 0, near: new Set(), mic: 0 };
  }
  private sweep(now: number) {
    if (now - this.swept < 5 * SEC) return; this.swept = now; for (const r of this.riders.values()) if (now - r.at > HERE) this.gone(r); const seated = new Set([...this.lines.values()].map((l) => l.who.account));
    for (const [a, c] of this.companies) if (!seated.has(a) && !this.riders.has(a) && !c.asking && now - c.at > ASKED) this.companies.delete(a); this.sql('DELETE FROM here WHERE at < ?', now - 60 * SEC);
  }

  /** The faster way: only to those who each had the other around them a moment ago. */
  private pose(ws: WebSocket, l: Line, m: Frame, size: number, now: number) {
    if (size > POSE || l.poses < 1) return this.shut(ws, 1008, 'too much'); l.poses--; const r = this.riders.get(l.who.account);
    // (another of their screens rides now, or nothing's been heard of this ride for a while: it isn't wrong, and goes nowhere)
    if (r?.ws !== ws || now - r.at >= LEASE) return; const read = readPose(m, r.seq, r.course, supportsVolcano(r.app)); if (!read) return this.shut(ws, 1008, 'not a pose');
    r.seq = read.seq; this.say(ws, { t: 'ack', ack: r.seq, now }); const island = usesVolcano(read.pose.edge, read.pose.dir, read.pose.pick), text = JSON.stringify({ t: 'p', id: r.account, updated: now, ...read.pose });
    for (const id of r.near) { const o = this.riders.get(id); if (o?.ws && now - o.at < LEASE && o.near.has(r.account) && o.course === r.course && (!island || supportsVolcano(o.app)) && this.near(r.account, id)) this.say(o.ws, text); }
  }

  /* ---- talking ---- */
  private peers(r: Rider): string[] { const now = this.d.now(); return this.around(r.account, r.course, { paths: 4, volcano: true }, false, now, r.near).filter((o) => o.ws && o.mic > now).slice(0, 12).map((o) => o.account); }
  private voice(ws: WebSocket, l: Line, m: Frame, n: Frame, no: (code: Refused['code'], message?: string) => void) {
    const r = this.riders.get(l.who.account), now = this.d.now(); if (this.room !== FREE) return no('not_allowed', 'There’s no talking in a race.'); if (r?.ws !== ws || now - r.at > HERE) return no('not_allowed', 'You can talk while you’re riding with friends.');
    if (m.t === 'mic') { r.mic = m.on === true ? now + MIC : 0; return this.say(ws, { t: 'mic', ...n, peers: r.mic ? this.peers(r) : [] }); }
    if (r.mic <= now || typeof m.to !== 'string' || !this.peers(r).includes(m.to)) return no('not_found', 'They aren’t there to talk to.'); if (m.type !== 'offer' && m.type !== 'answer' || typeof m.sdp !== 'string' || m.sdp.length > SDP || !m.sdp.startsWith('v=0')) return no('bad_request');
    this.say(this.riders.get(m.to)!.ws!, { t: 'sig', from: r.account, type: m.type, sdp: m.sdp });
  }

  /* ---- a race ---- */
  /** Where someone in it is by now: what core has of them, or what's been heard here since. */
  private sofar(e: Going): Going { const w = this.went.get(e.account); return w?.joined === e.joined ? { ...e, metres: Math.max(e.metres, w.metres), stamp: Math.max(e.stamp ?? 0, w.stamp), sensor: w.sensor, finish: w.finish ?? e.finish } : e; }
  private reading(race: NonNullable<Company['race']>, account: string, m: Frame, now: number): Went | null {
    const entries = race.entries.map((e) => this.sofar(e)), e = entries.find((x) => x.account === account); if (!e) throw new Refused('not_allowed', 'Join this race first.');
    const x = score({ ...race, entries }, e, m, now); return x && { account, joined: e.joined, metres: x.metres, stamp: x.stamp, sensor: x.sensor, finish: x.finish ?? null, owed: true };
  }
  private keep(w: Went) {
    this.went.set(w.account, w); this.sql('INSERT INTO went (account, joined, metres, stamp, sensor, finish, owed) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (account) DO UPDATE SET joined = excluded.joined, metres = excluded.metres, stamp = excluded.stamp, sensor = excluded.sensor, finish = excluded.finish, owed = excluded.owed', w.account, w.joined, w.metres, w.stamp, w.sensor === null ? null : Number(w.sensor), w.finish, Number(w.owed));
  }
  private owed() { return [...this.went.values()].filter((w) => w.owed); }
  /** Tells core how far they've got. It only ever goes forward there, so saying it again is safe, and it's said again until core has answered. */
  private async flush(): Promise<void> {
    const rows = this.owed(); if (!rows.length) return;
    try {
      const { touched, tell } = await asking(this.env.CORE, system('acc_live'), 'astra.progress', { body: { event: this.room.slice(eventRoom('').length), rows: rows.slice(0, 200).map((w) => ({ account: w.account, metres: w.metres, stamp: iso(w.stamp), sensor: w.sensor, finish: w.finish })) } });
      for (const w of rows.slice(0, 200)) if (this.went.get(w.account) === w) this.keep({ ...w, owed: false }); await tellAll(this.env, touched, tell, { now: this.d.now() }).catch((e) => broke('tell:race', e));
    } catch (e) { broke('progress', e); }
  }

  /* ---- the clock ---- */
  private async plan() {
    const at = Math.min(this.owed().length ? this.due ?? this.d.now() + SEND : Infinity, this.over ?? Infinity, ...[...this.lines.values()].map((l) => l.since + LONG + SEC));
    if (at === (this.rang ?? Infinity)) return; this.rang = at === Infinity ? null : at; if (this.rang === null) await this.ctx.storage.deleteAlarm(); else await this.ctx.storage.setAlarm(at);
  }
  /** Never throws: an alarm that keeps failing is given up on, and then a finish might never be told. */
  async alarm(): Promise<void> {
    this.rang = null; this.due = null;
    try {
      const now = this.d.now(); await this.flush(); for (const [ws, l] of this.lines) if (now - l.since > LONG) this.bye(ws, 'again', 4000); if (this.over === null || now < this.over) return;
      // (twelve hours after it began, it's over for everyone. What core hasn't heard waits as long again)
      for (const ws of [...this.lines.keys()]) this.bye(ws, 'over'); if (!this.owed().length || now > this.over + OVER) await this.empty();
    } catch (e) { broke('world:alarm', e); } finally { if (!this.bare) { if (this.over !== null && this.d.now() >= this.over) { this.rang = this.d.now() + SEND * 6; await this.ctx.storage.setAlarm(this.rang); } else await this.plan().catch((e) => broke('plan', e)); } }
  }
}
const line = (seat: Seat, now: number): Line => ({ ...seat, poses: 4, words: 30, heard: now, said: 0 });
