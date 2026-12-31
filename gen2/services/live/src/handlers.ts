// What live answers. Anything about one account's streams or connections is done inside that account's own object.
import { Refused, may, type Actor, type LiveNote } from '@inflite/contract';
import { hashText, iso, readJson, reveal, spaceOf, type Context, type Handlers } from '@inflite/server';
import { appleReady } from './apns.ts';
import { astraHandlers } from './astra.ts';
import { bringViews } from './bring.ts';
import { connectorOf, list, offered, readLog, rowOf, view } from './connections.ts';
import { hear, hush } from './glance.ts';
import * as hooks from './hooks.ts';
import { leftViews } from './left.ts';
// (moving.ts and what moves lean on each other, and it has to be the first of them)
import { quietThere } from './hush.ts';
import { moveViews } from './moving.ts';
import { withChats } from './moves/chat.ts';
import { morningViews } from './moves/morning.ts';
import { NO_MAIL, mayMail } from './may-mail.ts';
import { noticeViews, openNote } from './notices.ts';
import { comeBack } from './oauth.ts';
import { olderViews } from './older-left.ts';
import { remember, vapid, type Sub } from './push.ts';
import { runningViews } from './running.ts';
import { TooBig } from './safe.ts';
import { STORE, lookAt, readFrom } from './store.ts';
import { tellAll } from './tell.ts';
import { actorOf, broke, byScreen, inside, setting, type Deps, type Env } from './types.ts';

const ok = { ok: true } as const, SENT = 10 * 1024 * 1024;
/** Back on the page they left from, Connections or Storage, which says how it went: `on` or `not`, and which. */
const home = (o: { on?: string; not?: string; why?: string }) => new Response(null, { status: 303, headers: { location: `/settings/${(o.on ?? o.not) === STORE ? 'storage' : 'connections'}?${new URLSearchParams(o)}`, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
async function whole(raw: ReadableStream<Uint8Array> | null, most: number): Promise<string> {
  if (!raw) return ''; const read = raw.getReader(), text = new TextDecoder(); let out = '', n = 0;
  for (;;) { const { done, value } = await read.read(); if (done) return out + text.decode(); n += value.byteLength; if (n > most) { read.cancel().catch(() => {}); throw new TooBig(); } out += text.decode(value, { stream: true }); }
}
/** What a phone does for its own widgets, with the pass they have: it may see the day and change things, and no app is ever given the second (`DIRECT`). The page has no widgets. */
function byPass(a: Actor): void { if (a.via !== 'token' || !may(a, 'day:read')) throw new Refused('not_allowed', 'Only the InFlite app’s own widgets can ask for this.'); }
/** JSON or a form, as services send. */
async function sent(c: Context<'connections.send', Env>, most = SENT): Promise<unknown> {
  let text: string; try { text = await whole(c.raw, most); } catch { throw new Refused('too_big'); }
  if (/^application\/x-www-form-urlencoded/i.test(c.headers['content-type'] ?? '')) return Object.fromEntries(new URLSearchParams(text));
  try { return readJson(text); } catch { throw new Refused('bad_request', 'That isn’t JSON.'); }
}

export const handlers = (d: Deps): Handlers<'live', Env> => ({
  ...withChats(d, moveViews(d)), ...morningViews(), ...noticeViews(d), ...runningViews(d), ...bringViews(d), ...leftViews(d), ...olderViews(d), ...astraHandlers(d),
  'live': async (c) => {
    if (c.headers.upgrade?.toLowerCase() !== 'websocket') throw new Refused('bad_request', 'This is a live stream: open it as a WebSocket.');
    byScreen(c.actor); const { account, access } = c.actor, r = await c.env.ACCOUNT.get(c.env.ACCOUNT.idFromName(account)).fetch(new Request('https://account/', { headers: { upgrade: 'websocket', 'x-account': account, 'x-access': access } }));
    if (r.status !== 101) throw new Refused('signed_out'); return r;
  },
  'connections.list': async (c) => ({ connections: await list(c.env, d, c.actor) }),
  'connections.start': async (c) => { const r = await inside(c.env, c.mine, 'start', c.actor, c.params.id, c.body.fields ?? {}, c.origin); if (r.state === 'on') c.touch(c.mine, 'connections'); return r; },
  'connections.back': async (c) => {
    const id = c.params.id;
    try {
      const s = await comeBack(c.env, c.mine, id, c.query.state, d.now()); if (!s) return home({ not: id, why: 'late' });
      if (c.query.error || !c.query.code) return home({ not: id, why: c.query.error === 'access_denied' ? 'no' : 'failed' });
      await inside(c.env, c.mine, 'back', c.actor, id, c.query.code, s.verifier, s.back); return home({ on: id });
    } catch (e) { if (!(e instanceof Refused)) broke('back', e, { connector: id.slice(0, 40) }); return home({ not: id, why: !(e instanceof Refused) ? 'failed' : e.code === 'source_down' ? 'down' : e.extra.field === 'who' ? 'other' : e.extra.field === 'scopes' ? 'ticked' : 'failed' }); }
  },
  'connections.set': async (c) => {
    if ((c.body.sync || c.body.paused === false) && connectorOf(d, c.params.id).kind === 'mail' && !await mayMail(c.env, c.actor)) throw new Refused('not_allowed', NO_MAIL);
    await inside(c.env, c.mine, 'set', c.params.id, c.body); return { connection: view(c.env, connectorOf(d, c.params.id), await rowOf(c.env, c.mine, c.params.id)) };
  },
  'connections.end': async (c) => { await inside(c.env, c.mine, 'stop', c.params.id, !!c.query.keep); return ok; },
  'connections.log': async (c) => { const x = connectorOf(d, c.params.id); if (!offered(x, c.actor, await rowOf(c.env, c.mine, x.id) ?? undefined)) throw new Refused('not_found'); return { log: await readLog(c.env, c.mine, x.id) }; },
  'connections.give': async (c) => { await inside(c.env, c.mine, 'give', c.actor, c.params.id, c.body.what); return ok; },
  'connections.send': async (c) => {
    // (a service that rings for everyone at one address, with one word. What it says is only that there's something: it's asked what)
    const rings = d.connectors.find((x) => x.id === c.params.id)?.rings; if (rings) {
      const word = setting(c.env, rings.word), said = word ? rings.read(await sent(c, 64 * 1024)) : null; if (!word || !said || await hashText(said.word) !== await hashText(word)) throw new Refused('signed_out', 'InFlite doesn’t know who that’s from.');
      const { results } = await c.env.DB.prepare("SELECT account FROM connections WHERE id = ?1 AND there = ?2 AND paused = 0 AND state IN ('on', 'failing') LIMIT 20").bind(c.params.id, said.there).all<{ account: string }>();
      await Promise.all(results.map((r) => inside(c.env, r.account, 'rang', c.params.id))); return ok;
    }
    // (the key says whose it is. A wrong one and a connection that isn't there answer alike)
    const key = /^Bearer\s+(ifk_[\w-]{20,100})$/i.exec(c.headers.authorization ?? '')?.[1], row = key ? await c.env.DB.prepare('SELECT account, last FROM connections WHERE key_hash = ?1 AND id = ?2').bind(await hashText(key), c.params.id).first<{ account: string; last: number | null }>() : null;
    if (!row) throw new Refused('signed_out', 'That key isn’t right. Make a new one in InFlite’s settings, under Connections.');
    await inside(c.env, row.account, 'receive', c.params.id, await sent(c));
    // (the first of all: they may be looking at Settings for it to say that it works)
    if (row.last === null) c.touch(row.account, 'connections'); return ok;
  },

  'hooks.list': async (c) => ({ hooks: await hooks.list(c.env, c.mine) }),
  'hooks.make': (c) => hooks.make(c.env, d, c.mine, c.body.url, c.body.events),
  'hooks.remove': async (c) => { if (!(await c.env.DB.prepare('DELETE FROM hooks WHERE id = ?1 AND account = ?2').bind(c.params.id, c.mine).run()).meta.changes) throw new Refused('not_found'); return ok; },

  'push.key': async (c) => ({ key: (await vapid(c.env)).pub, ...(appleReady(c.env) ? { apple: true } : {}) }),
  'push.on': async (c) => { await remember(c.env, c.mine, c.actor.access, { endpoint: c.body.endpoint, ...c.body.keys }, c.body.device, d.now(), c.body.only); await inside(c.env, c.mine, 'devices', c.actor.access); return { ...ok, id: await hashText(c.body.endpoint) }; },
  // (or another of their devices, by its id in push.list. Whoever turns off the last one has chosen none: those that stopped by themselves aren't said to be missing any more)
  'push.off': async (c) => {
    const db = c.env.DB, ids = JSON.stringify([await hashText(c.body.endpoint), c.body.endpoint]), one = (sql: string) => db.prepare(sql).bind(c.mine, ids);
    const [off] = await db.batch([one('DELETE FROM devices WHERE account = ?1 AND hash IN (SELECT value FROM json_each(?2))'), one('DELETE FROM lost WHERE account = ?1 AND hash IN (SELECT value FROM json_each(?2))')]);
    if (off!.meta.changes) await db.prepare('DELETE FROM lost WHERE account = ?1 AND NOT EXISTS (SELECT 1 FROM devices WHERE account = ?1)').bind(c.mine).run();
    await inside(c.env, c.mine, 'devices'); return ok;
  },

  'push.also': async (c) => { const r = await c.env.DB.prepare('UPDATE devices SET also = ?3 WHERE account = ?1 AND hash = ?2 AND only IS NULL').bind(c.mine, c.body.id, c.body.also ? 1 : null).run(); if (!r.meta.changes) throw new Refused('not_found', 'That device isn’t here any more.'); return ok; },

  'push.glance': async (c) => { byPass(c.actor); await hear(c.env, c.mine, c.actor.access, c.body, d.now()); await inside(c.env, c.mine, 'glances', c.actor.access); return ok; },
  'push.glance.off': async (c) => { byPass(c.actor); await hush(c.env, c.mine, c.body); await inside(c.env, c.mine, 'glances'); return ok; },

  'live.tell': async (c) => { await tellAll(c.env, c.body.touched.map((t) => ({ ...t, space: spaceOf(c.actor, t.space), kind: t.kind as Extract<LiveNote, { t: 'changed' }>['kind'] | undefined })), c.body.tell.map((t) => ({ ...t, kind: t.kind ?? 'account' })), { now: d.now() }); return ok; },
  'drive.now': (c) => lookAt(c.env, d, c.actor, c.query.file),
  'drive.read': (c) => readFrom(c.env, d, c.actor, c.query),
  'drive.tend': async (c) => { await inside(c.env, c.mine, 'nudge', `sync:${STORE}`); return ok; },
  'live.sync': async (c) => { await inside(c.env, c.mine, 'look', c.actor); return ok; },
  'live.end': async (c) => {
    await inside(c.env, c.mine, 'end', c.body.access, c.body.keep);
    // (all but this one, and nobody to do anything as: they've asked for their account to go)
    if (c.body.keep && c.actor.gen1 && await quietThere(c.env, c.mine) && !await actorOf(c.env, c.mine, 'system')) await inside(c.env, c.mine, 'depart', c.actor); return ok;
  },
  'live.remove': async (c) => { await inside(c.env, c.mine, 'remove', c.actor); return ok; },
  'live.export': async (c) => {
    const { results: devices } = await c.env.DB.prepare('SELECT name, sub, made FROM devices WHERE account = ?1').bind(c.mine).all<{ name: string; sub: string; made: number }>(), { results: widgets } = await c.env.DB.prepare('SELECT sub, made FROM glances WHERE account = ?1 ORDER BY made').bind(c.mine).all<{ sub: string; made: number }>(), connections = (await list(c.env, d, c.actor)).filter((x) => x.state !== 'off' && x.state !== 'soon');
    const all = async <T>(sql: string) => (await c.env.DB.prepare(sql).bind(c.mine).all<T>()).results;
    return {
      moves: await all('SELECT area, part, state, there, here, note, started, done FROM moves WHERE account = ?1'), lost: (await all<{ name: string; at: number }>('SELECT name, at FROM lost WHERE account = ?1 ORDER BY at')).map((x) => ({ device: x.name, stopped: iso(x.at) })),
      missed: await Promise.all((await all<{ at: number; note: string }>('SELECT at, note FROM missed WHERE account = ?1 ORDER BY at')).map(async (x) => { const { title, body, url } = await openNote(c.env, c.mine, x.note); return { at: iso(x.at), title, body, url }; })),
      // (counts only: what each device found of the first generation’s, and how that went)
      left: (await all<{ found: number; sent: number; kept: number; waiting: number; at: number }>('SELECT found, sent, kept, waiting, at FROM left_devices WHERE account = ?1 ORDER BY at')).map((x) => ({ ...x, at: iso(x.at) })),
      failed: (await all<{ what: string; why: string; at: number }>('SELECT what, why, at FROM given_up WHERE account = ?1 ORDER BY at')).map((x) => ({ ...x, at: iso(x.at) })),
      connections: await Promise.all(connections.map(async (x) => ({ ...x, log: await readLog(c.env, c.mine, x.id) }))), webhooks: await hooks.list(c.env, c.mine),
      notifications: [...await Promise.all(devices.map(async (v) => ({ device: v.name, service: new URL((JSON.parse(await reveal(c.env.KEEP_KEY, 'push', c.mine, v.sub)) as Sub).endpoint).hostname, since: iso(v.made) }))), ...await Promise.all(widgets.map(async (v) => ({ device: 'Widgets', service: new URL(await reveal(c.env.KEEP_KEY, 'glance', c.mine, v.sub)).hostname, since: iso(v.made) })))],
    };
  },
});
