// The rest of InFlite and the outside world, small enough to see through: core, identity and mail answer from here, each
// call checked against the contract; the clock moves when told to; and alarms ring when it passes them.
import { DatabaseSync } from 'node:sqlite'; import { fileURLToPath } from 'node:url';
import { Refused, connector, fields, key, oauth, routes, type Actor, type Call, type Connector, type LiveNote, type Reply, type RouteName, type ServiceBinding } from '@inflite/contract';
import { b64u } from '@inflite/server'; import { testActor, testDb, tester } from '@inflite/server/testing.ts';
import { Account } from '../src/account.ts'; import { handlers } from '../src/handlers.ts'; import { work } from '../src/jobs.ts';
import type { Deps, Env, Job } from '../src/types.ts';

type Answer = (c: Call) => unknown;
export type Answers = Partial<Record<RouteName, Answer>>;
/** A service answering from a table of functions. */
export function stub(answers: Answers, calls: Call[] = []): ServiceBinding {
  return {
    async call(c) {
      const r = routes[c.route] as { body?: { parse(x: unknown): unknown }; output: { parse(x: unknown): unknown } }; if (c.body !== undefined) c.body = r.body!.parse(JSON.parse(JSON.stringify(c.body))) as never; calls.push(c);
      try { const f = answers[c.route]; if (!f) throw new Refused('not_found', `nobody answers ${c.route}`); const v = await f(c) as Reply | object; return v && 'ok' in v && 'body' in v ? v as Reply : { ok: true, body: r.output.parse(v) }; } catch (e) { return { ok: false, error: { code: e instanceof Refused ? e.code : 'broken', message: (e as Error).message, ...e instanceof Refused ? e.extra : {} } }; }
    },
    async fetch(r) {
      const c = JSON.parse(decodeURIComponent(r.headers.get('x-inflite-call')!)) as Call; c.raw = null; calls.push(c); (c as { bytes?: Uint8Array }).bytes = new Uint8Array(await r.arrayBuffer());
      try { const v = await answers[c.route]!(c); return v instanceof Response ? v : Response.json(v); } catch (e) { return Response.json({ error: { code: e instanceof Refused ? e.code : 'broken', message: 'no' } }, { status: 500 }); }
    },
  };
}
export class Socket { said: LiveNote[] = []; closed: number | null = null; seat: unknown; constructor(access: string, since: number) { this.seat = { access, since }; } send(s: string) { if (this.closed) throw new Error('closed'); this.said.push(JSON.parse(s)); } close(n: number) { this.closed = n; } deserializeAttachment() { return this.seat; } }

export const ME = { account: 'acc_ada', name: 'Ada', role: 'member', email: null, zone: 'Europe/London', home: null, theme: 'auto', morning: null as string | null, pinned: [], has: { password: false, passkeys: 1, recovery: true, trusted: 0, gen1: false }, fresh: false, created: '2026-01-01T00:00:00Z' };
export const signedIn = (...ids: string[]) => ({ access: ids.map((id) => ({ id, kind: 'device', name: 'Phone', created: '2026-01-01T00:00:00Z', here: false })), recent: [] });
/** One connector of each kind, whose behaviour a test sets. */
export function kinds() {
  const does: { pull: NonNullable<Connector['pull']>; push?: NonNullable<Connector['push']>; receive?: NonNullable<Connector['receive']>; send?: NonNullable<Connector['send']>; who?: NonNullable<Connector['who']> } = { pull: async () => ({ items: [], cursor: null }) };
  const part = { pull: (o) => does.pull(o), who: (o) => does.who ? does.who(o) : Promise.resolve('Ada') } satisfies Partial<Connector>;
  const all: Connector[] = [
    connector({ id: 'cloud', name: 'Cloud', kind: 'calendar', gives: 'Events', hosts: ['api.cloud.example', '*.data.cloud.example'], reads: ['event'], writes: ['event'], every: 30, signIn: oauth({ authorize: 'https://cloud.example/agree?x=1', token: 'https://token.cloud.example/token', revoke: 'https://token.cloud.example/revoke', scopes: ['a', 'b'], id: 'CLOUD_ID', secret: 'CLOUD_SECRET', extra: { access_type: 'offline' } }), ...part, push: (o) => does.push ? does.push(o) : Promise.resolve() }),
    connector({ id: 'cloud-files', name: 'Cloud files', kind: 'files', gives: 'Files', hosts: ['files.cloud.example'], reads: ['document'], signIn: oauth({ authorize: 'https://cloud.example/agree', token: 'https://token.cloud.example/token', revoke: 'https://token.cloud.example/revoke', scopes: ['c'], id: 'CLOUD_ID', secret: 'CLOUD_SECRET' }), who: part.who }),
    connector({ id: 'post', name: 'Cloud post', kind: 'mail', gives: 'Mail', hosts: ['api.post.example'], reads: ['message'], signIn: oauth({ authorize: 'https://cloud.example/agree', token: 'https://token.cloud.example/token', revoke: 'https://token.cloud.example/revoke', scopes: ['d'], id: 'CLOUD_ID', secret: 'CLOUD_SECRET' }), ...part }),
    connector({ id: 'link', name: 'Calendar link', kind: 'calendar', gives: 'Events', hosts: ['*'], reads: ['event'], signIn: fields({ id: 'url', label: 'Link', type: 'url' }, { id: 'nick', label: 'Name', type: 'text', optional: true }), pull: part.pull, who: part.who }),
    connector({ id: 'box', name: 'Mailbox', kind: 'mail', gives: 'Mail', hosts: ['*'], reads: ['message'], signIn: fields({ id: 'email', label: 'Address', type: 'email' }, { id: 'password', label: 'Password', type: 'password' }), pull: part.pull, who: async (o) => { await (await o.api.connect('IMAP.post.example', 993)).close(); return o.api.fields.email!; }, send: (o) => does.send!(o) }),
    connector({ id: 'watch', name: 'Watch', kind: 'health', gives: 'Readings', hosts: [], reads: ['activity'], signIn: key(), receive: (o) => does.receive!(o) }),
    connector({ id: 'gen1-notes', name: 'Notes', kind: 'inflite', gives: 'Notes', hosts: [], reads: ['document'], signIn: { how: 'none' }, pull: part.pull }),
    connector({ id: 'later', name: 'Later', kind: 'other', gives: 'Something', hosts: [], reads: [], soon: 'Waiting for Later to say yes.', signIn: { how: 'none' } }),
  ];
  return { all, does };
}
export const event = (ref: string, title = ref, more = {}) => ({ type: 'event' as const, ref, title, starts: '2026-12-21T19:00:00Z', data: {}, ...more });

export async function world(o: { at?: string; core?: Answers; identity?: Answers; mail?: Answers } = {}) {
  let now = Date.parse(o.at ?? '2026-12-21T09:00:00Z'); const k = kinds(), calls: Call[] = [], out: { url: string; init: RequestInit }[] = [];
  const web: { answer(url: string, init: RequestInit): Response | Promise<Response>; names: Record<string, string[]> } = { answer: () => new Response('{}'), names: {} };
  const deps: Deps = { connectors: k.all, now: () => now, random: () => 0.5, fetch: async (url, init) => { init.signal?.throwIfAborted(); out.push({ url, init }); return web.answer(url, init); }, lookup: async (h) => web.names[h] ?? ['93.184.216.34'], connect: async (h) => { if (h !== 'imap.post.example') throw new Error('no'); return { readable: new ReadableStream(), writable: new WritableStream(), close: async () => {} }; } };
  const actors: Record<string, Actor | null> = { acc_ada: testActor({ account: 'acc_ada' }), acc_tom: testActor({ account: 'acc_tom', name: 'Tom', access: 'ses_tom' }), acc_maya: testActor({ account: 'acc_maya', name: 'Maya', access: 'ses_maya' }) };
  /** what core holds, by ref */
  const kept = new Map<string, unknown>(), core: Answers = {
    'item.apply': (c) => { const b = c.body as unknown as { items: { ref: string }[]; gone: string[]; whole: boolean; last: boolean; batch?: string }; let added = 0, changed = 0, removed = 0; for (const i of b.items) { if (kept.has(i.ref)) changed++; else added++; kept.set(i.ref, { ...i, batch: b.batch }); } for (const g of b.gone) if (kept.delete(g)) removed++; if (b.whole && b.last) for (const [r, i] of kept) if ((i as { batch?: string }).batch !== b.batch) { kept.delete(r); removed++; } return { ok: true, body: { added, changed, removed }, touched: added + changed + removed ? [{ space: c.actor!.account, kind: 'items', seq: 1 }] : [] }; },
    'outbox.take': () => ({ changes: [] }), 'outbox.done': () => ({ ok: true }), 'source.end': () => { const removed = kept.size; kept.clear(); return { removed }; }, 'rules.run': () => ({ did: 0, suggested: 0 }), 'day.alerts': () => ({ alerts: [], next: null }), 'money.watch': () => ({ notes: [], next: null }), 'day.morning': () => ({ title: 'Good morning', body: 'Two things today.' }), 'weather.notices': () => ({ notices: [], over: [], next: null }),
    'spaces.accounts': () => ({ accounts: ['acc_ada', 'acc_tom'] }), 'sync.pull': () => ({ spaces: [], more: false }), 'plans.list': () => ({ plans: [] }), ...o.core,
  }, identity: Answers = { 'actor.of': (c) => ({ actor: actors[(c.params as unknown as { account: string }).account] ?? null }), 'me.get': () => ({ ...ME }), 'identity.reach': () => ({ name: ME.name, email: null, owner: null, zone: ME.zone, quiet: null, off: [], ride: null }), 'access.list': () => signedIn('ses_1', 'ses_2'), ...o.identity }, mail: Answers = { 'mail.access': () => ({ on: true }), 'mail.box': () => ({ ok: true }), 'mail.remove': () => ({ ok: true }), 'mail.sent': () => ({ ok: true }), 'mail.addresses': () => ({ addresses: [], domain: 'me.example' }), ...o.mail };
  interface Thing { me: Account; sockets: Socket[]; alarm: number | null; wake(): void }
  const objects = new Map<string, Thing>(), queue: { job: Job; at: number }[] = [], db = testDb(fileURLToPath(new URL('../migrations', import.meta.url)));
  const env = {
    DB: db, KEEP_KEY: 'k'.repeat(40), CLOUD_ID: 'inflite', CLOUD_SECRET: 'hush', CORE: stub(core, calls), IDENTITY: stub(identity, calls), MAIL: stub(mail, calls),
    ACCOUNT: { idFromName: (name: string) => name as unknown as DurableObjectId, get: (id: unknown) => { const a = object(id as string); return { run: (...x: Parameters<Account['run']>) => a.me.run(...x), fetch: (r: Request) => a.me.fetch(r) }; } },
    JOBS: { async send(job: Job, x?: { delaySeconds?: number }) { queue.push({ job: JSON.parse(JSON.stringify(job)), at: now + (x?.delaySeconds ?? 0) * 1000 }); }, async sendBatch(all: { body: Job; delaySeconds?: number }[]) { for (const m of all) await env.JOBS.send(m.body, m); } },
  } as unknown as Env;
  function object(name: string): Thing {
    const a = objects.get(name); if (a) return a;
    const sql = new DatabaseSync(':memory:'), sockets: Socket[] = [], mine = { sockets, alarm: null } as unknown as Thing;
    const ctx = { getWebSockets: () => sockets.filter((s) => s.closed === null) as unknown as WebSocket[], acceptWebSocket: () => {}, storage: { sql: { exec: (q: string, ...v: never[]) => { const s = sql.prepare(q); const rows = s.columns().length ? s.all(...v) : (s.run(...v), []); return { toArray: () => rows.map((r) => ({ ...r })) }; } }, setAlarm: async (t: number) => { mine.alarm = t; }, deleteAlarm: async () => { mine.alarm = null; }, deleteAll: async () => { for (const t of ['memo', 'timers', 'done']) sql.exec(`DROP TABLE ${t}`); } } };
    // (a new instance over the same storage: what an eviction leaves)
    mine.wake = () => { mine.me = new Account(ctx as unknown as ConstructorParameters<typeof Account>[0], env, deps); }; mine.wake(); objects.set(name, mine); return mine;
  }
  const t = tester('live', handlers(deps), env);
  const w = {
    env, deps, t, web, out, calls, kept, core, identity, mail, actors, queue, does: k.does, object, ada: actors.acc_ada!, tom: actors.acc_tom!,
    now: () => now, asked: (r: RouteName) => calls.filter((c) => c.route === r),
    socket(account: string, access: string) { const s = new Socket(access, now); object(account).sockets.push(s); return s; },
    /** Lets time pass, ringing each alarm and handing over each job as it comes due. */
    async pass(ms = 0) {
      const until = now + ms;
      for (let turns = 0; ; turns++) {
        if (turns > 5000) throw new Error('going round for ever');
        const alarm = [...objects.values()].filter((x) => x.alarm !== null && x.alarm <= until).sort((x, y) => x.alarm! - y.alarm!)[0], job = queue.filter((q) => q.at <= until).sort((x, y) => x.at - y.at)[0];
        if (!alarm && !job) break;
        if (job && (!alarm || job.at <= alarm.alarm!)) { now = Math.max(now, job.at); await w.hand(job); } else { now = Math.max(now, alarm!.alarm!); alarm!.alarm = null; await alarm!.me.alarm(); }
      }
      now = until;
    },
    async hand(q: { job: Job; at: number; tries?: number }) { queue.splice(queue.indexOf(q), 1); const n = (q.tries ?? 0) + 1; await work({ messages: [{ body: q.job, attempts: n, ack() {}, retry(x) { queue.push({ job: q.job, at: now + (x?.delaySeconds ?? 0) * 1000, tries: n } as typeof q); } }] }, env, deps); },
    async state(id: string, a: Actor = actors.acc_ada!) { return (await t.ok(a, 'connections.list')).connections.find((c) => c.id === id)!; },
    /** Signs in to Cloud all the way round. */
    async cloud(a: Actor = actors.acc_ada!, id = 'cloud') { const { url } = await t.ok(a, 'connections.start', { params: { id }, body: {} }), state = new URL(url!).searchParams.get('state')!; if (web.answer.toString() === '() => new Response(\'{}\')') web.answer = tokens(); return t.raw(a, 'connections.back', { params: { id }, query: { state, code: 'c0de' } }); },
  };
  return w;
}
/** A service that gives tokens a1, a2… and takes only the newest. */
export function tokens(then: (url: string, init: RequestInit) => Response | Promise<Response> = () => Response.json({}), o: { lasts?: number } = {}) {
  let n = 0; const f = async (url: string, init: RequestInit) => {
    if (url === 'https://token.cloud.example/token') { const b = new URLSearchParams(init.body as string); if (b.get('grant_type') === 'refresh_token' && b.get('refresh_token') !== `r${n}`) return Response.json({ error: 'invalid_grant' }, { status: 400 }); n++; return Response.json({ access_token: `a${n}`, refresh_token: `r${n}`, expires_in: o.lasts ?? 3600 }); }
    if (url === 'https://token.cloud.example/revoke') return new Response('');
    if (new Headers(init.headers).get('authorization') !== `Bearer a${n}`) return new Response('', { status: 401 });
    return then(url, init);
  };
  return Object.assign(f, { count: () => n });
}
/** A browser's push subscription, and the means to read what it's sent. */
export async function browser(endpoint = 'https://fcm.googleapis.com/fcm/send/abc') {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair, auth = crypto.getRandomValues(new Uint8Array(16)), pub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey) as ArrayBuffer), enc = new TextEncoder();
  const hkdf = async (salt: Uint8Array<ArrayBuffer>, from: ArrayBuffer | Uint8Array<ArrayBuffer>, info: Uint8Array<ArrayBuffer>, n: number) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', from, 'HKDF', false, ['deriveBits']), n * 8));
  return {
    sub: { endpoint, keys: { p256dh: b64u(pub), auth: b64u(auth) }, device: 'Phone' },
    async read(body: Uint8Array<ArrayBuffer>) {
      const salt = body.slice(0, 16), theirs = body.slice(21, 86), shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs, { name: 'ECDH', namedCurve: 'P-256' }, false, []) } as never, pair.privateKey, 256);
      const from = await hkdf(auth, shared, new Uint8Array([...enc.encode('WebPush: info\0'), ...pub, ...theirs]), 32), k = await crypto.subtle.importKey('raw', await hkdf(salt, from, enc.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['decrypt']);
      const text = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: await hkdf(salt, from, enc.encode('Content-Encoding: nonce\0'), 12) }, k, body.slice(86))); if (text.at(-1) !== 2) throw new Error('no end mark'); return JSON.parse(new TextDecoder().decode(text.slice(0, -1))) as { title: string; body: string; url: string; tag?: string };
    },
  };
}
