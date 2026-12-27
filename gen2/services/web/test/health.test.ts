// How InFlite says it is, to anyone who asks: a state for each part and nothing more. And how the status page hears who the owner is.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readdirSync, readFileSync } from 'node:fs'; import { join } from 'node:path';
import type { AnswerOf, RouteName } from '@inflite/contract'; import { health, STOPS } from '../src/health.ts'; import { RELEASE } from '../src/openapi.ts'; import { handOver } from '../src/owners.ts'; import { world } from '../src/router.ts';
import { OWN, answerOf, requestFor, stage, type Stage } from './fake.ts';
type Health = AnswerOf<'health'>;
const SIX = ['identity.health', 'core.health', 'mail.health', 'chat.health', 'live.health', 'routes.health'] as const, IDS = ['signin', 'day', 'mail', 'chat', 'live', 'routes', 'jobs'];
const well = (jobs?: { name: string; ok: boolean; late?: number; say?: string }[]) => ({ ok: jobs?.every((j) => j.ok) ?? true, numbers: [{ label: 'Accounts', n: 6 }], ...(jobs && { jobs: jobs.map(({ late, ...j }) => ({ ...j, at: new Date(Date.now() - (late ?? 0) * 60e3).toISOString() })) }) });
function up(o: Parameters<typeof stage>[0] = {}): Stage { const s = stage(o); for (const n of SIX) s.answers[n] = () => well(); return s; }
const ask = async (s: Stage) => { const r = await s.go('/v2/health'); assert.equal(r.status, 200); return await r.json() as Health; }, not = (h: Health) => Object.fromEntries(h.parts.filter((p) => p.state !== 'ok').map((p) => [p.id, p.state]));
async function quiet<T>(f: () => Promise<T>): Promise<{ was: T; said: string }> { const was = console.error; let said = ''; console.error = (x: string) => { said += `${x}\n`; }; try { return { was: await f(), said }; } finally { console.error = was; } }

test('states and a version, and nothing else', async () => {
  const s = up(); s.answers['core.health'] = () => well([{ name: 'Clearing deleted files', ok: false, say: '3 files of Maya’s couldn’t be cleared.' }, { name: 'Room for items', ok: false, say: 'It’s 91% full.' }]);
  const r = await s.go('/v2/health'), h = await r.json() as Health, text = JSON.stringify(h); assert.deepEqual(Object.keys(h), ['at', 'version', 'parts', 'lives']); assert.equal(h.lives, null, 'nobody’s sent on yet'); assert.equal(h.version, RELEASE); assert.ok(Math.abs(Date.parse(h.at) - Date.now()) < 5000); assert.deepEqual(h.parts, IDS.map((id) => ({ id, state: 'ok' })), 'and a job that’s only just failed is for the owner’s page'); assert.doesNotMatch(text.replace(h.at, ''), /Maya|91|Accounts|Clearing/, 'but for its time, which may have any digits'); assert.match(r.headers.get('cache-control') ?? '', /no-store/); assert.equal(r.headers.get('set-cookie'), null);
});
test('once an address only sends people on, it says where they should be, for as long as that’s this InFlite', async (t) => {
  const on = { env: { HOME: 'https://inflite.ai', ALSO: 'https://inflite.ai', SEND_ON: '7' } }, home = stage(on), up = (o: Parameters<typeof stage>[0]) => { const s = stage(o); for (const n of SIX) s.answers[n] = () => ({ ...well(), ...(n === 'identity.health' ? { moved: new Date(Date.now() - moved * 864e5).toISOString() } : {}) }); return s; }; let moved = 8; let there: () => Promise<Response> = () => home.go(new Request('https://inflite.ai/version')); const asked: string[] = []; t.mock.method(globalThis, 'fetch', async (u: string) => { asked.push(u); return there(); });
  assert.equal((await ask(up(on))).lives, 'https://inflite.ai'); assert.deepEqual(asked, ['https://inflite.ai/version']);
  moved = 6; assert.equal((await ask(up(on))).lives, null, 'not in its first week'); moved = 8;
  // (given back, the first InFlite answers there, as today/src/index.js has it; or its stand-in on staging; or nobody does)
  for (const is of [async () => Response.json({ build: 'f00d', min: null }), async () => Response.json({ app: 'today', v: 1, build: 'f00d' }), async () => new Response('<title>InFlite</title>'), async () => new Response('', { status: 502 }), async () => { throw new Error('reset'); }]) { there = is; assert.equal((await ask(up(on))).lives, null, is.toString()); }
  // and it's seen within half a minute, with no release
  const s = up(on); there = () => home.go(new Request('https://inflite.ai/version')); assert.equal((await ask(s)).lives, 'https://inflite.ai'); there = async () => Response.json({ build: 'f00d', min: null }); t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 21e3 }); assert.equal((await ask(s)).lives, null);
});
test('a service that throws is down and the answer still comes', async () => {
  const s = up(); s.answers['mail.health'] = () => { throw new Error('gone'); }; s.answers['chat.health'] = () => ({ ok: false, error: { code: 'busy', message: 'No.' } }); s.answers['live.health'] = () => ({ nonsense: 1 }); assert.deepEqual(not(await ask(s)), { mail: 'down', chat: 'down', live: 'down' });
  const none = stage({ env: { ROUTES: undefined } as never }); for (const n of SIX) none.answers[n] = () => { throw new Error('gone'); }; assert.deepEqual((await ask(none)).parts, IDS.map((id) => ({ id, state: 'down' })), 'and with nobody to say so, its jobs aren’t known to be well');
});
test('one that never answers is down, and one that takes its time is slow', { timeout: 20_000 }, async () => {
  const s = up(); s.answers['routes.health'] = () => new Promise(() => {}); s.answers['core.health'] = () => new Promise((r) => setTimeout(() => r(well()), 1700)); const from = Date.now(); assert.deepEqual(not(await ask(s)), { day: 'slow', routes: 'down' }); assert.ok(Date.now() - from < 5500, 'and nobody waits longer than that for it');
});
test('a hundred at once ask the services once, and again only once that’s old', async (t) => {
  const s = up(); await Promise.all(Array.from({ length: 100 }, (_, i) => s.go('/v2/health', { headers: { 'cf-connecting-ip': `192.0.2.${i}` } }).then((r) => assert.equal(r.status, 200)))); assert.deepEqual(s.names().sort(), [...SIX].sort());
  // (whoever asked first may have gone by the time it's known, and everyone else is waiting for it)
  const one = up(), waits: Promise<unknown>[] = [], w = world(one.env, { waitUntil: (p) => { waits.push(p); } }, OWN, null), [is] = await Promise.all([health.health!(w, null as never, {} as never), health.health!(w, null as never, {} as never)]); assert.equal(waits.length, 1); assert.deepEqual(await waits[0], is);
  s.answers['mail.health'] = () => { throw new Error('gone'); }; assert.deepEqual(not(await ask(s)), {}); t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 21e3 }); assert.deepEqual(not(await ask(s)), { mail: 'down' }); assert.equal(s.asked.length, 12);
});
test('what a service stands on not answering is that part down; what’s only for the owner’s page isn’t', async () => {
  const s = up(); s.answers['core.health'] = () => well([{ name: 'Keeping files', ok: false }]); s.answers['mail.health'] = () => well([{ name: 'Keeping mail', ok: false }]); s.answers['routes.health'] = () => well([{ name: 'Planning routes', ok: false }]); s.answers['identity.health'] = () => well([{ name: 'Room for accounts', ok: false }]); assert.deepEqual(not(await ask(s)), { day: 'down', mail: 'down', routes: 'down' });
  // (each is what a service really calls it, or its being down would pass for well)
  const src = readdirSync(join(import.meta.dirname, '../..')).filter((d) => !['web', 'status'].includes(d)).flatMap((d) => { const at = join(import.meta.dirname, '../..', d, 'src'); return readdirSync(at).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(join(at, f), 'utf8')); }).join('\n'); for (const n of STOPS) assert.ok(src.includes(`'${n}'`), n);
});
test('a job that’s missed its time is overnight work late, whoever’s it is', async () => {
  const s = up(); s.answers['mail.health'] = () => well([{ name: 'Daily look through mail', ok: false, late: 30 * 60 }, { name: 'Sending mail', ok: true, late: 900 }]); assert.deepEqual(not(await ask(s)), { jobs: 'down' }); const t = up(); t.answers['mail.health'] = () => well([{ name: 'Daily look through mail', ok: true, late: 30 * 60 }]); assert.deepEqual(not(await ask(t)), {});
});
test('the page may ask the status page, and only once there is one', async () => {
  const p = async (env: object) => /connect-src [^;]*/.exec((await stage({ env }).go('/')).headers.get('content-security-policy')!)![0]; assert.match(await p({ STATUS_ORIGIN: 'https://status2.inflite.ai' }), /connect-src 'self' wss:\/\/2\.inflite\.ai https:\/\/status2\.inflite\.ai( |$)/); assert.doesNotMatch(await p({}), /status|undefined/);
});

/* ---- who the owner is ---- */
const KEYS = { keys: [{ id: 'pk_maya', key: 'AAAA', alg: -7, count: 3 }] };
/** A front door with a status page beside it. */
function beside(o: { role?: 'owner' | 'member'; fails?: number } = {}) {
  const told: unknown[] = [], out: string[] = []; let fails = o.fails ?? 0; const s = stage({ actor: { role: o.role ?? 'owner' }, env: { STATUS: { async call(c: { route: string; body: unknown }) { if (c.route === 'status.out') { if (fails-- > 0) throw new Error('gone'); out.push(c.route); return { ok: true, body: { ok: true } }; } assert.equal(c.route, 'status.owners'); if (fails-- > 0) throw new Error('gone'); told.push(c.body); return { ok: true, body: { ok: true } }; } } } as never }); s.answers['identity.owners'] = () => KEYS;
  return { s, told, out, async does(n: RouteName) { const r = await s.go(requestFor(n, { headers: s.as('good') })); await s.settle(); assert.ok(r.status < 300, `${n} ${r.status}`); } };
}
test('the status page is given the owner’s passkeys when they may have changed, and nobody waits for it', async () => {
  for (const n of ['passkey.finish', 'passkey.remove', 'access.end', 'access.notme'] as const) { const b = beside(); await b.does(n); assert.deepEqual(b.told, [KEYS], n); }
  const tom = beside({ role: 'member' }); await tom.does('passkey.finish'); assert.deepEqual(tom.told, []); assert.equal(tom.s.names().includes('identity.owners'), false);
  // (nor has whoever follows the link that puts an address back, which takes off the passkeys made since. Whose it was isn't said here, so it's told whoever they are)
  for (const signedOut of ['acc_maya', undefined]) { const b = beside(); b.s.answers['email.undo'] = () => ({ email: signedOut ? 'maya@home.example' : null, signedOut }); assert.equal((await b.s.go(requestFor('email.undo'))).status, 200); await b.s.settle(); assert.deepEqual(b.told, signedOut ? [KEYS] : []); }
  // (someone signing in has no name yet when they ask: whose it is, is in the answer)
  // (nor does it matter who was signed in here before)
  for (const n of ['signin.finish', 'recover.finish'] as const) for (const role of ['owner', 'member'] as const) for (const before of [true, false]) {
    const b = beside({ role: 'member' }); b.s.answers[n] = () => { const a = answerOf(n) as { me: object }; return { ...a, me: { ...a.me, role } }; }; assert.equal((await b.s.go(requestFor(n, { headers: before ? b.s.as('good') : {} }))).status, 200); await b.s.settle(); assert.deepEqual(b.told, role === 'owner' ? [KEYS] : [], `${n} as ${role}`);
  }
});
test('signed out of InFlite, the owner’s signed out of the status page too, and nobody else’s signing out is anything to it', async () => {
  for (const n of ['signout', 'signout.others', 'access.end', 'access.notme'] as const) { const b = beside(); await b.does(n); assert.deepEqual(b.out, ['status.out'], n); const tom = beside({ role: 'member' }); await tom.does(n); assert.deepEqual([tom.out, tom.told], [[], []], n); }
  for (const n of ['me.get', 'passkey.finish'] as const) { const b = beside(); await b.does(n); assert.deepEqual(b.out, [], n); }
  // (disconnecting something isn't signing out)
  const c = beside(); assert.equal((await c.s.go('/v2/access/hook:hk1', { method: 'DELETE', headers: { ...c.s.as('good'), origin: OWN } })).status, 200); await c.s.settle(); assert.deepEqual(c.out, []);
  const late = beside({ fails: 1 }); await quiet(() => late.does('signout')); assert.deepEqual(late.out, ['status.out'], 'tried again'); const gone = beside({ fails: 9 }), { said } = await quiet(() => gone.does('signout')); assert.deepEqual(gone.out, []); assert.match(said, /status page’s sign-ins weren’t ended/);
});
test('opening InFlite is enough for the status page to know them, and isn’t told every time', async () => {
  const b = beside(); await b.does('me.get'); await b.does('me.get'); assert.deepEqual(b.told, [KEYS]); const tom = beside({ role: 'member' }); await tom.does('me.get'); assert.deepEqual(tom.told, []);
  // (an assistant's asking isn't the owner opening it)
  const app = beside(); app.s.people.good!.via = 'token'; await app.does('me.get'); assert.deepEqual(app.told, []);
});
test('a passkey taken off while the page is being told isn’t given back to it', async () => {
  const b = beside(), old = { keys: [...KEYS.keys, { id: 'pk_old', key: 'BBBB', alg: -7, count: 1 }] }; let n = 0; b.s.answers['identity.owners'] = () => n++ ? KEYS : old; await handOver(world(b.s.env, { waitUntil() {} }, OWN, null)); assert.deepEqual(b.told.at(-1), KEYS);
});
test('it’s told again if it didn’t hear, and what was being done is done either way', async () => {
  const b = beside({ fails: 1 }); await quiet(() => b.does('passkey.remove')); assert.deepEqual(b.told, [KEYS]); const gone = beside({ fails: 9 }), { said } = await quiet(() => gone.does('passkey.remove')); assert.deepEqual(gone.told, []); assert.match(said, /status page wasn’t told/); assert.doesNotMatch(said, /pk_maya|AAAA/);
  const no = beside(); no.s.answers['passkey.remove'] = () => ({ ok: false, error: { code: 'cannot', message: 'No.' } }); await no.s.go(requestFor('passkey.remove', { headers: no.s.as('good') })); await no.s.settle(); assert.deepEqual(no.told, [], 'nothing was changed');
});
test('without a status page there’s nobody to tell', async () => { const s = stage({ actor: { role: 'owner' } }); assert.ok((await s.go(requestFor('passkey.remove', { headers: s.as('good') }))).ok); await s.settle(); await handOver(world(s.env, { waitUntil() {} }, OWN, null)); assert.equal(s.names().includes('identity.owners'), false); });
