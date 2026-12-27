// Someone who runs InFlite, people they look after, and what the front door would ask for them. For back, people and letters.
import type { Actor, BodyOf, Reply } from '@inflite/contract';
import { testActor } from '@inflite/server/testing.ts';
import { did, join, resolved, who, type Person, type World } from './people.ts';
export const DAY = 864e5, ago = (n: number) => Date.now() - n;
/** Ada runs it. `act`: as she is just after confirming it's her; `sys`: the front door asking for her. */
export async function owner(w: World) { const p = await join(w, 'Ada'); await w.db.prepare("UPDATE accounts SET role = 'owner', email = 'ada@home.example', email_own = 1 WHERE id = ?").bind(p.id).run(); const act: Actor = { ...await who(w, p), fresh: true }; return { ...p, act, sys: testActor({ account: p.id, role: 'owner', via: 'system', access: '', fresh: false }) }; }
/** Someone with nothing to get in with but, perhaps, an address. `last`: when they were last here. */
export async function lost(w: World, o: { name?: string; email?: string | null; proved?: boolean; last?: number; waiting?: boolean; signedIn?: boolean } = {}): Promise<Person> {
  const p = await join(w, o.name ?? 'Maya'), run = (sql: string, ...v: unknown[]) => w.db.prepare(sql).bind(...v).run(), last = o.last ?? ago(30 * DAY);
  await run('DELETE FROM passkeys WHERE account = ?', p.id); await run('DELETE FROM wraps WHERE account = ?', p.id); if (o.signedIn) await run('UPDATE sessions SET seen = ?, created = ? WHERE account = ?', last, last, p.id); else await run('DELETE FROM sessions WHERE account = ?', p.id);
  await run('UPDATE accounts SET email = ?, email_own = ?, used = ?, waiting = ? WHERE id = ?', o.email ?? null, Number(!!o.proved), o.waiting ? 0 : last, o.waiting ? Date.now() : null, p.id); return p;
}
export const says = async (w: World, account: string) => (await w.db.prepare('SELECT say FROM events WHERE account = ? ORDER BY at DESC, rowid DESC').bind(account).all<{ say: string }>()).results.map((x) => x.say);
export const logged = async (w: World) => (await w.db.prepare('SELECT say FROM owner_log ORDER BY id DESC').all<{ say: string }>()).results.map((x) => x.say);
export const told = (r: Reply, account: string) => r.ok ? (r.tell ?? []).filter((t) => t.account === account) : [];
export const letterOf = (r: Reply) => r.ok ? (r.body as { post?: BodyOf<'mail.notice'> }).post : undefined;
export const help = async (w: World, sys: Actor, account: string, bare = false) => { const r = await w.t.call(sys, 'identity.help', { body: { account, bare } }), b = await did<{ sent: string | null; url?: string; ready: string; expires: string; told: number }>(Promise.resolve(r)); return { r, ...b, post: letterOf(r) }; };
/** Uses a way in, as a browser with nobody signed in would. `key`: what that page calls its asking. `as`: a browser that has a sign-in. */
export const use = (w: World, id: string, code: string, key?: string, as: Actor | null = null) => w.t.call(as, 'signin.back', { params: { id }, body: { code, device: 'A new phone', zone: 'Europe/London' }, key });
export const parts = (s: string) => { const at = s.slice(s.indexOf('#') + 1), dot = at.indexOf('.'); return [at.slice(0, dot), at.slice(dot + 1)] as [string, string]; };
export const nowOn = (w: World, id: string) => w.db.prepare('UPDATE backs SET ready = ? WHERE id = ?').bind(Date.now() - 1, id).run();
export { resolved };
