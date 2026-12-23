// Webhooks: another service of the person's, told when something changes. A delivery says what changed and where, never
// what it says: the service asks for that with its own permission. Signed as Standard Webhooks does it.
import { Refused, type Item } from '@inflite/contract';
import { hmac, iso, keep, ms, newId, reveal, secret } from '@inflite/server';
import { checkHost, publicUrl, reach } from './safe.ts';
import { mayMail } from './may-mail.ts';
import { actorOf, asking, backoff, broke, type Deps, type Env } from './types.ts';
import { enqueue } from './tell.ts';

interface Row { id: string; account: string; box: string; events: string; state: 'on' | 'failing' | 'off'; since: string | null; plans: string; checked: number; bad: number | null; last: number | null }
export interface Event { event: 'item.made' | 'item.changed' | 'item.removed' | 'mail.received' | 'plan.done'; id: string; type?: string; space?: string; version?: number }
const MOST = 10, TRIES = 9, GIVE_UP = 3 * 864e5, boxOf = async (env: Env, r: Pick<Row, 'account' | 'box'>) => JSON.parse(await reveal(env.KEEP_KEY, 'hook', r.account, r.box)) as { url: string; secret: string };

export async function make(env: Env, d: Deps, account: string, url: string, events: string[]) {
  const u = publicUrl(url); await checkHost(d, u.hostname);
  if ((await env.DB.prepare('SELECT count(*) n FROM hooks WHERE account = ?1').bind(account).first<{ n: number }>())!.n >= MOST) throw new Refused('cannot', 'You have ten webhooks already. Remove one first.');
  const id = newId('hok'), key = `whsec_${secret(32)}`, now = d.now();
  await env.DB.prepare('INSERT INTO hooks (id, account, box, events, checked, made) VALUES (?1, ?2, ?3, ?4, ?5, ?5)').bind(id, account, await keep(env.KEEP_KEY, 'hook', account, JSON.stringify({ url: u.href, secret: key })), JSON.stringify([...new Set(events)]), now).run();
  // (marks where history stands now, so the first delivery isn't everything there's ever been)
  await env.JOBS.send({ do: 'hooks', account });
  return { id, secret: key };
}
export async function list(env: Env, account: string) {
  const { results } = await env.DB.prepare('SELECT * FROM hooks WHERE account = ?1 ORDER BY made').bind(account).all<Row>();
  return Promise.all(results.map(async (r) => ({ id: r.id, url: (await boxOf(env, r)).url, events: JSON.parse(r.events) as string[], state: r.state, last: r.last === null ? undefined : iso(r.last) })));
}

/* ---- what changed ---- */
type Actor = NonNullable<Awaited<ReturnType<typeof actorOf>>>;
const wants = (r: Row, e: string) => (JSON.parse(r.events) as string[]).includes(e);
export const kindOf = (i: Pick<Item, 'version' | 'created' | 'deleted'>, checked: number): Event['event'] => i.deleted ? 'item.removed' : i.version === 1 || ms(i.created) > checked ? 'item.made' : 'item.changed';
async function history(env: Env, actor: Actor, r: Row): Promise<{ since: string; events: Event[] }> {
  const at = new Map((r.since ?? '').split(',').filter(Boolean).map((p) => { const i = p.lastIndexOf(':'); return [p.slice(0, i), p.slice(i + 1)] as const; })), said = () => [...at].map(([s, n]) => `${s}:${n}`).join(','), events: Event[] = [];
  for (let page = 0; page < 200; page++) {
    const { spaces, more } = (await asking(env.CORE, actor, 'sync.pull', { query: { since: said() } })).body;
    for (const s of spaces) {
      // (a space that isn't theirs any more)
      if (s.reset && !s.seq) { at.delete(s.space); continue; }
      // (history that starts again, or a space just joined: that's not news)
      const news = r.since !== null && !s.reset && at.has(s.space); at.set(s.space, String(s.seq));
      if (!news) continue;
      for (const i of s.items) events.push({ event: kindOf(i, r.checked), id: i.id, type: i.type, space: i.space, version: i.version });
      for (const id of s.gone) events.push({ event: 'item.removed', id, space: s.space });
    }
    if (!more) break;
  }
  return { since: said(), events };
}
/** Works out what each of an account's webhooks hasn't been told, and queues it. */
export async function look(env: Env, d: Deps, account: string, received: string[] = []): Promise<void> {
  const { results } = await env.DB.prepare("SELECT * FROM hooks WHERE account = ?1 AND state != 'off'").bind(account).all<Row>(); if (!results.length) return;
  const actor = await actorOf(env, account, 'system'); if (!actor) return;
  for (const r of results) {
    const now = d.now(), first = r.since === null, h = await history(env, actor, r), events = h.events.filter((e) => wants(r, e.event)); let plans = JSON.parse(r.plans) as string[];
    if (wants(r, 'plan.done')) {
      const done = (await asking(env.CORE, actor, 'plans.list')).body.plans.filter((p) => p.state === 'done' || p.state === 'part-done').map((p) => p.id);
      if (!first) for (const id of done) if (!plans.includes(id)) events.push({ event: 'plan.done', id });
      plans = [...new Set([...done, ...plans])].slice(0, 100);
    }
    // (asked before the mark moves: mail not answering has all of this tried again)
    const came = received.length > 0 && wants(r, 'mail.received') && await mayMail(env, actor);
    // (only the one that moves the mark on sends: two jobs at once tell once)
    const moved = await env.DB.prepare('UPDATE hooks SET since = ?2, plans = ?3, checked = ?4 WHERE id = ?1 AND since IS ?5').bind(r.id, h.since, JSON.stringify(plans), now, r.since).run();
    const out = moved.meta.changes ? events : []; if (came) out.push(...received.map((id): Event => ({ event: 'mail.received', id })));
    const jobs = []; for (let i = 0; i < out.length; i += 100) { const id = newId('dlv'); jobs.push({ body: { do: 'deliver' as const, hook: r.id, id, body: JSON.stringify({ id, at: iso(now), events: out.slice(i, i + 100) }), tries: 0 } }); }
    await enqueue(env, jobs);
  }
}

/* ---- delivering ---- */
export const sign = async (key: string, id: string, at: number, body: string) => `v1,${(await hmac(key, `${id}.${at}.${body}`)).replaceAll('-', '+').replaceAll('_', '/').padEnd(44, '=')}`;
/** One try. Answers with the seconds until the next, or null when there isn't one. */
export async function deliver(env: Env, d: Deps, j: { hook: string; id: string; body: string; tries: number }): Promise<number | null> {
  const row = await env.DB.prepare("SELECT * FROM hooks WHERE id = ?1 AND state != 'off'").bind(j.hook).first<Row>(); if (!row) return null;
  const box = await boxOf(env, row), at = Math.floor(d.now() / 1000); let status = 0;
  try {
    const r = await reach(d, publicUrl(box.url).href, { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'InFlite', 'webhook-id': j.id, 'webhook-timestamp': String(at), 'webhook-signature': await sign(box.secret, j.id, at, j.body) }, body: j.body, redirect: 'manual' }, { check: (u) => checkHost(d, u.hostname), wait: 10000, most: 64 * 1024 });
    status = r.status; r.body?.cancel().catch(() => {});
  } catch (e) { if ((e as Error).name !== 'Refused' && (e as Error).name !== 'TryLater') broke('hook', e); }
  if (status >= 200 && status < 300) { await env.DB.prepare("UPDATE hooks SET state = 'on', bad = NULL, last = ?2 WHERE id = ?1").bind(j.hook, d.now()).run(); return null; }
  // (410 is the service saying it's done with these; three days of nothing but failures says the same)
  await env.DB.prepare("UPDATE hooks SET bad = coalesce(bad, ?2), state = CASE WHEN ?3 = 410 OR ?2 - coalesce(bad, ?2) > ?4 THEN 'off' ELSE 'failing' END WHERE id = ?1").bind(j.hook, d.now(), status, GIVE_UP).run();
  return status === 410 || j.tries + 1 >= TRIES ? null : Math.min(43200, backoff(j.tries + 1, d.random(), 30, 43200));
}
