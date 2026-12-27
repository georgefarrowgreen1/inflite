// The stand-in for the first generation (tools/older), running beside a whole InFlite 2 as the real one does: what staging has,
// on this machine, to practise moving with. There's a door between them that a test can shut.
//
//   const g = await standIn({ diary });                        everything in it, filled; and a folder for the stack to find it by
//   s = await stack({ gen1: g.folder, vars: { live: { MOVES: 'diary:all' } } });
//   await join(d, await s.invite(), 'Maya');                   whoever joins as Maya, Tom or Ada has their things there
//   await g.order({ area: 'diary', do: 'late' });              as tools/practice.mjs says it;  g.state('diary')  one area's part
//   g.shut = true; g.asked.length = 0;                         from now on nothing's answered, and `asked` has whatever's tried
//   g.amiss.set(`id=${id}`, () => ({ status: 500 }));          only what's asked for by an address with that in it goes wrong, however it says, until it's deleted
//   await g.stop();
//
//   const g = await everyone();                                 only who's there: Tom, Ada and Kit, and nobody here has heard of them. (Or a real one: GEN1_STATE)
//   await found(s, g);                                         whoever's new there is found, as docs/live.md does it: with its command
//   await moved(s, account, ['files']);                        all of someone's things have come across but these
//
// Only who's there is real in that one: what they have there is each mover's own tests', so having moved is written down as each leaves it.
import { execFileSync } from 'node:child_process'; import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'; import { createServer, type Server } from 'node:http'; import type { AddressInfo } from 'node:net'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { buffer } from 'node:stream/consumers';
import type { Part } from '@inflite/contract';
import { siteOf, type Run } from '../../tools/cloud.mjs'; import { look } from '../../tools/older/accounts.mjs'; import { json, older, type Area, type Older, type State } from '../../tools/older/index.mjs'; import type { Everyone } from '../../tools/older/accounts-stand.mjs';
import type { Gen1, ServiceName, Stack } from './stack.ts';


/** What becomes of one answer, given what it would have been and how many of them there have been: another status, other bytes, or cut off half way through them. */
export type Amiss = (has: Buffer, nth: number) => { status?: number; has?: Buffer; cut?: true };
/** `asked`: what it was asked for so far, as 'account POST /api/…'. `shut`: it answers nothing. `older`: the stand-in itself. */
export interface StandIn { folder: string; older: Older; order: Older['order']; as: Older['as']; state(area: string): State; noted: Older['noted']; asked: string[]; shut: boolean; amiss: Map<string, Amiss>; stop(): Promise<void> }
/** Its addresses there, each a port of its own here, so that an area can tell them apart. */
const AT = { ifl: 'inflite.ai', account: 'account.inflite.ai', chat: 'chat.inflite.ai', weather: 'weather.inflite.ai', fitness: 'fitness.inflite.ai', finance: 'finance.inflite.ai', email: 'email.inflite.ai', auth: 'auth.inflite.ai' };
/** `real`: one that's running (GEN1_STATE), which answers in its place. `wire`: the Workers ask it themselves, so an answer can break off half way (./stack.ts). */
export async function standIn(areas: Record<string, Area>, { real, wire, ...o }: { now?: () => number; real?: Gen1; wire?: true } = {}): Promise<StandIn> {
  const keys = real?.keys ?? { gen2: 'the-key-a-practice-has', hub: 'and-its-other-one' }, g = older(areas, { key: keys.gen2, ...o }), ports: Record<string, number> = {}, servers: Server[] = [], folder = mkdtempSync(join(tmpdir(), 'inflite2-older-')), times = new Map<Amiss, number>(); for (const area of Object.keys(areas)) await g.order({ area, do: 'fill' });
  const it: StandIn = { folder, older: g, order: g.order, as: g.as, state: g.state, noted: g.noted, asked: [], shut: false, amiss: new Map(), async stop() { for (const x of servers) { x.closeAllConnections(); await new Promise((done) => x.close(done)); } rmSync(folder, { recursive: true, force: true }); } };
  for (const [name, at] of Object.entries({ ...AT, ...wire ? { wire: '' } : {} })) {
    const server = createServer((q, a) => void (async () => {
      const host = at || q.headers.host!;
      it.asked.push(`${name} ${q.method} ${q.url!.split('?')[0]}`); if (it.shut) return void a.writeHead(503, { 'content-type': 'text/html' }).end('<h1>Back soon</h1>');
      const h = new Headers(); for (const [k, v] of Object.entries(q.headers)) if (v !== undefined && !['host', 'connection', 'content-length', 'transfer-encoding'].includes(k)) h.set(k, String(v));
      const body = await buffer(q), init = { method: q.method!, headers: h, redirect: 'manual' as const, ...body.length && !['GET', 'HEAD'].includes(q.method!) ? { body } : {} }, r = real ? await fetch(`http://127.0.0.1:${real.ports[name]}${q.url}`, init) : await g.fetch(`https://${host}${q.url}`, init);
      const out = new Headers(r.headers); for (const k of ['content-length', 'content-encoding', 'transfer-encoding', 'connection']) out.delete(k); const has = Buffer.from(await r.arrayBuffer()), wrong = q.method === 'GET' && [...it.amiss].find(([k]) => q.url!.includes(k))?.[1]; if (!wrong) return void a.writeHead(r.status, Object.fromEntries(out)).end(has);
      const nth = (times.get(wrong) ?? 0) + 1, w = wrong(has, nth); times.set(wrong, nth); if (!w.cut) return void a.writeHead(w.status ?? r.status, Object.fromEntries(out)).end(w.has ?? has);
      // (it says how much is coming, sends half of it, and the line goes dead)
      a.writeHead(r.status, { ...Object.fromEntries(out), 'content-length': String(has.length) }); a.write(has.subarray(0, has.length >> 1), () => setTimeout(() => a.destroy(), 50));
    })().catch((e: Error) => { a.writeHead(502).end(e.message); })); servers.push(server);
    // (one that's shut while the stack is about to ask again is a connection reset, now and then)
    server.keepAliveTimeout = 60_000; await new Promise<void>((done) => server.listen(0, '127.0.0.1', done)); ports[name] = (server.address() as AddressInfo).port;
  }
  const nobody = { id: '', name: '', handle: '', email: '', password: '', cookie: '', ip: '' }; writeFileSync(join(folder, 'accounts.json'), JSON.stringify({ at: Date.now(), hub: 'https://inflite.ai', src: { gf: '' }, admin: nobody, member: nobody, ...real, ports, keys } satisfies Gen1)); writeFileSync(join(folder, 'up'), ''); return it;
}

/* ---- only who's there, and bringing them ---- */
export interface Everybody extends StandIn { who: Everyone }
/** What's read of someone there for good, whatever has moved: their mail on Today, when they'd rather have quiet, and Weather's places. Nobody here has any. */
const NOTHING: Record<string, unknown> = { '/api/account/today/cards': { v: 2, cards: {} }, '/api/account/today/notify': { quiet: { on: false, from: 22, to: 7 } }, '/api/account/today/rules': { rules: [] }, '/api/weather/me': { signedIn: true, data: {} } };
const today: Area = { answers: (r) => { const all = NOTHING[new URL(r.url).pathname]; return r.method === 'GET' && all ? json(all) : null; }, seed: () => {}, later: () => {} };

export async function everyone(real?: Gen1): Promise<Everybody> { const g = await standIn({ today }, { real }); await g.order({ area: 'accounts', do: 'fill' }); return Object.assign(g, { who: g.state('accounts') as Everyone }); }

/** Everything of someone's lives here now, and has been counted, but for these. */
export async function moved(s: Stack, account: string, but: Part[] = [], owner = false): Promise<void> {
  const has = (p: Part) => !but.includes(p), now = Date.now(), LIVES = ['people', 'calendar', 'notes', 'reminders', 'rules', 'markets', 'fitness'] as const, COPIED = ['weather', 'files', 'photo', 'astra', 'fitness'] as const, core = await s.db('core'), live = await s.db('live'), chat = await s.db('chat'), mail = await s.db('mail');
  // (Fitness and Astra note whose they were there, and without it neither's said to have come: it began here, and nobody has looked)
  const gen1 = await (await s.db('identity')).prepare('SELECT gen1 FROM accounts WHERE id = ?').bind(account).first('gen1');
  await core.batch([...LIVES.filter(has).map((p) => core.prepare('INSERT OR REPLACE INTO homes (account, part, at) VALUES (?, ?, ?)').bind(account, `gen1-${p}`, now)), ...COPIED.filter(has).map((a) => core.prepare("INSERT OR REPLACE INTO crossings (account, area, state, started, switched, kept) VALUES (?1, ?2, 'on', ?3, ?3, ?4)").bind(account, a, now, a === 'fitness' || a === 'astra' ? JSON.stringify({ id: gen1 }) : '{}'))]);
  await live.batch([...LIVES.filter((p) => p !== 'rules' && has(p)).map((p) => live.prepare("INSERT OR REPLACE INTO moves (account, area, part, state, step, started, done) VALUES (?1, ?2, ?3, 'moved', 'done', ?4, ?4)").bind(account, p === 'markets' ? 'money' : p === 'fitness' ? 'fitness' : 'diary', `gen1-${p}`, now))]);
  if (has('chat')) await chat.batch([chat.prepare("INSERT OR REPLACE INTO moved (account, state, \"at\") VALUES (?, 'checked', ?)").bind(account, now), chat.prepare("UPDATE facts SET v = 'here' WHERE k IN ('home', 'told')")]);
  if (owner && has('mail')) await mail.prepare("INSERT OR REPLACE INTO crossings (account, area, state, started, switched, direct) VALUES (?1, 'mail', 'on', ?2, ?2, ?2)").bind(account, now).run();
}

/* ---- the tools whoever runs it has ---- */
export const next = siteOf('next');
/** wrangler, as the tools run it on staging, against this stack's own databases. */
export const wrangler = (s: Stack): Run => async (_, service, a) => { try { return { ok: true, out: JSON.stringify([{ results: (await (await s.db(service as ServiceName)).prepare(a.at(-1)!).all()).results }]), err: '' }; } catch (e) { return { ok: false, out: '', err: (e as Error).message }; } };
/** tools/older/accounts.mjs, and then the commands it prints, typed as they're written. What it said. */
export async function found(s: Stack, g: Everybody): Promise<string> {
  const said: string[] = []; if (!await look(next, { run: wrangler(s), say: (l) => { said.push(l); }, ask: ((o: Parameters<Older['order']>[0]) => g.order(o)) as never })) throw new Error(said.join('\n'));
  const text = said.join('\n'), db = await s.db('identity'); for (const c of text.split('\n').filter((l) => l.startsWith('npx '))) await db.prepare(execFileSync('bash', ['-c', `npx() { printf '%s\\0' "$@"; }; ${c}`], { encoding: 'utf8' }).split('\0').slice(0, -1).at(-1)!).run(); return text;
}
