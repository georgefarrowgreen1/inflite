// What's kept about each connection, and how a person sees it.
import { Refused, type Actor, type Connector, type Takes } from '@inflite/contract';
import { iso, isoOr } from '@inflite/server';
import { mayMail } from './may-mail.ts';
import { setting, type Deps, type Env } from './types.ts';

export interface Row { account: string; id: string; state: 'on' | 'failing' | 'signed-out' | 'ending' | 'off'; paused: number; secret: string | null; key_hash: string | null; who: string | null; cursor: string | null; note: string | null; keep: number; fails: number; read: number; changed: number; last: number | null; next: number | null; made: number; since?: number | null; there: string | null; takes: string | null }
export const rowOf = (env: Env, account: string, id: string) => env.DB.prepare('SELECT * FROM connections WHERE account = ?1 AND id = ?2').bind(account, id).first<Row>();
export const rowsOf = async (env: Env, account: string) => (await env.DB.prepare('SELECT * FROM connections WHERE account = ?1').bind(account).all<Row>()).results;
export const live = (r: Row | null): r is Row => !!r && !r.paused && (r.state === 'on' || r.state === 'failing');
export const going = (r: Row | null | undefined): r is Row => !!r && r.state !== 'off' && r.state !== 'ending';

/** Which connector a connection is of. There may be several of some: each of those has the connector's id, a `~`, and eight characters made from what it reads. */
export function connectorFor(d: Deps, id: string): Connector | undefined { const [, base, one] = /^([^~]+)(~[0-9a-f]{8})?$/.exec(id) ?? [], c = d.connectors.find((x) => x.id === base); return !c || one && !c.many ? undefined : one ? { ...c, id } : c; }
export function connectorOf(d: Deps, id: string): Connector { const c = connectorFor(d, id); if (!c) throw new Refused('not_found', 'InFlite doesn’t have that connection.'); return c; }
export const baseOf = (id: string) => id.split('~')[0]!;
/** How many of one kind someone may have. */
export const MANY = 12;
/** Why it can't be connected yet, or undefined when it can. */
export const waiting = (env: Env, c: Connector): string | undefined => c.soon ?? (c.signIn.how === 'oauth' && (!setting(env, c.signIn.id) || c.needs && !setting(env, c.needs)) ? 'Coming once this service has approved InFlite.' : undefined);
export function view(env: Env, c: Connector, r: Row | null | undefined) {
  const soon = waiting(env, c), on = going(r);
  const state: 'off' | 'on' | 'paused' | 'signed-out' | 'failing' | 'soon' = !on ? soon ? 'soon' : 'off' : r.state === 'signed-out' ? 'signed-out' : r.paused ? 'paused' : r.state as 'on' | 'failing';
  return { id: c.id, name: on && c.many && r.who || c.name, kind: c.kind, gives: c.gives, reads: c.reads, writes: c.writes ?? [], signIn: c.signIn.how, ...c.signIn.how === 'fields' && { fields: c.signIn.fields },
    state, note: on ? r.note ?? undefined : soon, account: on ? r.who ?? undefined : undefined, connected: on ? iso(Math.max(r.made, r.since ?? 0)) : undefined, lastSync: on ? isoOr(r.last) : undefined, nextSync: state === 'on' || state === 'failing' ? isoOr(r!.next) : undefined, read: on ? r.read : 0, changed: on ? r.changed : 0, ...c.many && { many: true as const }, ...c.takes && { takes: on ? JSON.parse(r!.takes ?? '[]') as Takes[] : c.takes(undefined) } };
}
/** A first-generation app is there for someone who has a first-generation account, and nobody else; and not once what it held lives here (`here`: those parts). */
export const offered = (c: Connector, a: Actor, r: Row | undefined, here?: ReadonlySet<string>) => !here?.has(c.id) && (c.kind !== 'inflite' || !!a.gen1 || going(r));
/** Each connection there is or could be. Of those there can be several of, each one that's connected, then one to add. (One from before there could be several has the plain id, so then it's that one that says more can be added.) */
export async function list(env: Env, d: Deps, a: Actor) {
  // (mail not answering offers no mailbox, and says nothing of those there are)
  const all = await rowsOf(env, a.account), rows = new Map(all.map((r) => [r.id, r])), here = await movedHere(env, a.account), mail = await mayMail(env, a).catch(() => null);
  const seen = (v: ReturnType<typeof view>) => v.kind === 'mail' && mail === false ? { ...v, state: 'paused' as const, note: 'You don’t have Mail here now, so this isn’t looked at. The owner of this InFlite can turn it on. You can still disconnect it.', nextSync: undefined } : v;
  return d.connectors.filter((c) => offered(c, a, rows.get(c.id), here) && (c.kind !== 'mail' || mail || all.some((r) => baseOf(r.id) === c.id && going(r)))).flatMap((c) => [...c.many ? all.filter((r) => r.id !== c.id && baseOf(r.id) === c.id && going(r)).sort((x, y) => x.made - y.made).map((r) => view(env, { ...c, id: r.id }, r)) : [], view(env, c, rows.get(c.id))]).map(seen);
}
/** The connections whose things live here now (./moving.ts). */
export const movedHere = async (env: Env, account: string): Promise<ReadonlySet<string>> => new Set((await env.DB.prepare("SELECT part FROM moves WHERE account = ?1 AND state = 'moved'").bind(account).all<{ part: string }>()).results.map((r) => r.part));

export type Did = 'read' | 'changed' | 'connected' | 'paused' | 'failed' | 'removed';
export const logged = (env: Env, account: string, connection: string, now: number, did: Did, say: string, count = 0) => env.DB.batch([
  env.DB.prepare('INSERT INTO log (account, connection, at, did, say, count) VALUES (?1, ?2, ?3, ?4, ?5, ?6)').bind(account, connection, now, did, say.slice(0, 300), count),
  env.DB.prepare('DELETE FROM log WHERE account = ?1 AND connection = ?2 AND id <= (SELECT id FROM log WHERE account = ?1 AND connection = ?2 ORDER BY id DESC LIMIT 1 OFFSET 200)').bind(account, connection),
]);
export const readLog = async (env: Env, account: string, connection: string) => (await env.DB.prepare('SELECT at, did, say, count FROM log WHERE account = ?1 AND connection = ?2 ORDER BY id DESC LIMIT 200').bind(account, connection).all<{ at: number; did: Did; say: string; count: number }>()).results.map((l) => ({ ...l, at: iso(l.at) }));
/** '3 new, 1 changed' */
export const counted = (n: { added: number; changed: number; removed: number }) => [n.added && `${n.added} new`, n.changed && `${n.changed} changed`, n.removed && `${n.removed} gone`].filter(Boolean).join(', ');
