// The first InFlite beside a whole InFlite 2, with a door between them that a test can shut. It's the stand-in (tools/older) with everyone
// who's there, or a real one that's running (GEN1_STATE).
//
//   const g = await beside();  s = await stack({ gen1: g.folder });     Tom, Ada and Kit are there, and nobody here has heard of them
//   await g.older.order({ area: 'accounts', do: 'late' });              what happens there next: tools/older/accounts-stand.mjs says
//   g.shut = true; g.asked.length = 0;                                  from now on nothing's answered, and `asked` has whatever's tried
//   await found(s, g);                                                  whoever's new there is found, as docs/live.md does it: with its command
//   await moved(s, account, ['files']);                                 all of someone's things have come across but these
//
// Only who's there is real in it: what they have there is each mover's own tests', so having moved is written down as each leaves it.
import { execFileSync } from 'node:child_process'; import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'; import { createServer } from 'node:http'; import type { AddressInfo } from 'node:net'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { buffer } from 'node:stream/consumers';
import type { Part } from '@inflite/contract';
import { siteOf, type Run } from '../../tools/cloud.mjs'; import { look } from '../../tools/older/accounts.mjs'; import { json, older, type Area, type Older } from '../../tools/older/index.mjs'; import type { Everyone } from '../../tools/older/accounts-stand.mjs';
import type { Gen1, ServiceName, Stack } from './stack.ts';

export interface Beside { folder: string; older: Older; who: Everyone; /** what was asked of it, as 'account POST /api/…' */ asked: string[]; shut: boolean; stop(): Promise<void> }
const AT = { ifl: 'inflite.ai', account: 'account.inflite.ai', chat: 'chat.inflite.ai', weather: 'weather.inflite.ai', fitness: 'fitness.inflite.ai', finance: 'finance.inflite.ai', email: 'email.inflite.ai', auth: 'auth.inflite.ai' };
/** What's read of someone there for good, whatever has moved: their mail on Today, when they'd rather have quiet, and Weather's places. Nobody here has any. */
const NOTHING: Record<string, unknown> = { '/api/account/today/cards': { v: 2, cards: {} }, '/api/account/today/notify': { quiet: { on: false, from: 22, to: 7 } }, '/api/account/today/rules': { rules: [] }, '/api/weather/me': { signedIn: true, data: {} } };
const today: Area = { answers: (r) => { const all = NOTHING[new URL(r.url).pathname]; return r.method === 'GET' && all ? json(all) : null; }, seed: () => {}, later: () => {} };

export async function beside(real?: Gen1): Promise<Beside> {
  const keys = real?.keys ?? { gen2: 'the-key-a-practice-has', hub: 'and-its-other-one' }, g = older({ today }, { key: keys.gen2 }), nobody = { id: '', name: '', handle: '', email: '', password: '', cookie: '', ip: '' }; await g.order({ area: 'accounts', do: 'fill' });
  const folder = mkdtempSync(join(tmpdir(), 'inflite2-beside-')), ports: Record<string, number> = {}, it: Beside = { folder, older: g, who: g.state('accounts') as Everyone, asked: [], shut: false, stop: async () => { for (const s of servers) { s.closeAllConnections(); s.close(); } rmSync(folder, { recursive: true, force: true }); } };
  const servers = Object.entries(AT).map(([name, host]) => createServer((q, a) => void (async () => {
    it.asked.push(`${name} ${q.method} ${q.url!.split('?')[0]}`); if (it.shut) return void a.writeHead(503, { 'content-type': 'text/html' }).end('<h1>Back soon</h1>');
    const h = new Headers(); for (const [k, v] of Object.entries(q.headers)) if (v !== undefined && !['host', 'connection', 'content-length', 'transfer-encoding'].includes(k)) h.set(k, String(v));
    const body = await buffer(q), init = { method: q.method!, headers: h, redirect: 'manual' as const, ...(body.length ? { body } : {}) }, r = real ? await fetch(`http://127.0.0.1:${real.ports[name]}${q.url}`, init) : await g.fetch(`https://${host}${q.url}`, init);
    const out = new Headers(r.headers); for (const k of ['content-length', 'content-encoding', 'transfer-encoding', 'connection']) out.delete(k); a.writeHead(r.status, Object.fromEntries(out)).end(Buffer.from(await r.arrayBuffer()));
  })().catch((e: Error) => { a.writeHead(502).end(e.message); })));
  // (one that shuts while it's about to be asked again would be a fault of ours, now and then)
  for (const [i, s] of servers.entries()) { s.keepAliveTimeout = 60e3; await new Promise<void>((done) => s.listen(0, '127.0.0.1', done)); ports[Object.keys(AT)[i]!] = (s.address() as AddressInfo).port; }
  writeFileSync(join(folder, 'accounts.json'), JSON.stringify({ at: Date.now(), hub: 'https://inflite.ai', src: { gf: '' }, admin: nobody, member: nobody, ...real, ports, keys } satisfies Gen1)); writeFileSync(join(folder, 'up'), ''); return it;
}

/** Everything of someone's lives here now, and has been counted, but for these. */
export async function moved(s: Stack, account: string, but: Part[] = [], owner = false): Promise<void> {
  const has = (p: Part) => !but.includes(p), now = Date.now(), LIVES = ['people', 'calendar', 'notes', 'reminders', 'rules', 'markets', 'fitness'] as const, COPIED = ['weather', 'files', 'photo', 'astra', 'fitness'] as const, core = await s.db('core'), live = await s.db('live'), chat = await s.db('chat'), mail = await s.db('mail');
  // (Fitness notes whose it was there)
  const gen1 = await (await s.db('identity')).prepare('SELECT gen1 FROM accounts WHERE id = ?').bind(account).first('gen1');
  await core.batch([...LIVES.filter(has).map((p) => core.prepare('INSERT OR REPLACE INTO homes (account, part, at) VALUES (?, ?, ?)').bind(account, `gen1-${p}`, now)), ...COPIED.filter(has).map((a) => core.prepare("INSERT OR REPLACE INTO crossings (account, area, state, started, switched, kept) VALUES (?1, ?2, 'on', ?3, ?3, ?4)").bind(account, a, now, a === 'fitness' ? JSON.stringify({ id: gen1 }) : '{}'))]);
  await live.batch([...LIVES.filter((p) => p !== 'rules' && has(p)).map((p) => live.prepare("INSERT OR REPLACE INTO moves (account, area, part, state, step, started, done) VALUES (?1, ?2, ?3, 'moved', 'done', ?4, ?4)").bind(account, p === 'markets' ? 'money' : p === 'fitness' ? 'fitness' : 'diary', `gen1-${p}`, now))]);
  if (has('chat')) await chat.batch([chat.prepare("INSERT OR REPLACE INTO moved (account, state, \"at\") VALUES (?, 'checked', ?)").bind(account, now), chat.prepare("UPDATE facts SET v = 'here' WHERE k IN ('home', 'told')")]);
  if (owner && has('mail')) await mail.prepare("INSERT OR REPLACE INTO crossings (account, area, state, started, switched, direct) VALUES (?1, 'mail', 'on', ?2, ?2, ?2)").bind(account, now).run();
}

/* ---- the tools whoever runs it has ---- */
export const next = siteOf('next');
/** wrangler, as the tools run it on staging, against this stack's own databases. */
export const wrangler = (s: Stack): Run => async (_, service, a) => { try { return { ok: true, out: JSON.stringify([{ results: (await (await s.db(service as ServiceName)).prepare(a.at(-1)!).all()).results }]), err: '' }; } catch (e) { return { ok: false, out: '', err: (e as Error).message }; } };
/** tools/older/accounts.mjs, and then the commands it prints, typed as they're written. What it said. */
export async function found(s: Stack, g: Beside): Promise<string> {
  const said: string[] = []; if (!await look(next, { run: wrangler(s), say: (l) => { said.push(l); }, ask: ((o: Parameters<Older['order']>[0]) => g.older.order(o)) as never })) throw new Error(said.join('\n'));
  const text = said.join('\n'), db = await s.db('identity'); for (const c of text.split('\n').filter((l) => l.startsWith('npx '))) await db.prepare(execFileSync('bash', ['-c', `npx() { printf '%s\\0' "$@"; }; ${c}`], { encoding: 'utf8' }).split('\0').slice(0, -1).at(-1)!).run(); return text;
}
