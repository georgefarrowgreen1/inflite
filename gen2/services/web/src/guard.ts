// What a request must be before anything is asked of anyone: from this site, from someone, not too often, not too big.
import { DIRECT, Refused, allowed, listed, routes, type Actor, type RouteName, type RouteSpec } from '@inflite/contract';
import type { Env, Limiter, World } from './env.ts';

export const SESSION = '__Host-inflite';
export const specOf = (n: RouteName) => routes[n] as unknown as RouteSpec;
/** Routes other services post to, with a key of their own: they come from anywhere, and never from someone's session. */
export const fromOutside = (n: RouteName) => { const r = specOf(n); return r.access === 'public' && r.raw === 'in'; };

/** A cookie's value; two of one name could be another site's doing, so they count as none. */
export function cookieOf(r: Request, name: string): string | undefined {
  const all = (r.headers.get('cookie') ?? '').split(';').map((x) => x.trim()).filter((x) => x.startsWith(`${name}=`));
  return all.length === 1 ? all[0]!.slice(name.length + 1) : undefined;
}
export const bearerOf = (r: Request) => /^Bearer ([\w.:~+/=-]{8,400})$/i.exec(r.headers.get('authorization') ?? '')?.[1];

const STRANGE = 'That request didn’t come from InFlite.';
/** Only this site's own pages may use its cookies. A sibling on inflite.ai is another site here. */
export function ownPage(r: Request, own: string, back = false) {
  const read = r.method === 'GET' || r.method === 'HEAD', site = r.headers.get('sec-fetch-site'), from = r.headers.get('origin');
  // (coming back from signing in to a service is a page another site opens; its `state` says it's the same person)
  if (back && read && r.headers.get('sec-fetch-mode') === 'navigate' && from === null) return;
  const ok = from !== null ? from === own && (site === null || site === 'same-origin') : read ? site === null || site === 'same-origin' || site === 'none' : site === 'same-origin';
  if (!ok) throw new Refused('not_allowed', STRANGE);
}
/** The addresses that open a stream both ways, and not a page or a file. Only a page of ours may, for someone signed in. */
export const SOCKETS: ReadonlySet<RouteName> = new Set<RouteName>(['live', 'astra.world', 'astra.pair']);
/** A browser always says where a WebSocket is from, and lets any page open one: so it has to be said, and be here. */
export function ownSocket(r: Request, own: string) {
  if (r.headers.get('upgrade')?.toLowerCase() !== 'websocket') throw new Refused('bad_request', 'This is a stream: open it as a WebSocket.');
  if (r.headers.get('origin') !== own) throw new Refused('not_allowed', STRANGE);
}

/** A page says whose it is with each thing it asks (`x-account`). One that was opened as somebody, or has things of theirs still to be sent, may find that the browser's
 *  sign-in is somebody else's by now: nothing's done or read for it then, or what one person wrote would be kept as the other's. All it's left is to ask who's here, and to sign out. */
const ANYONE = new Set<RouteName>(['me.get', 'signout']);
export function itsOwn(r: Request, n: RouteName, a: Actor | null): void { const who = r.headers.get('x-account'); if (who !== null && a && a.account !== who && specOf(n).access !== 'public' && !ANYONE.has(n)) throw new Refused('signed_out'); }

/** What's left to someone whose account is going, beside what anyone may do: to see when, change their mind, take a copy, or have it gone now. */
const LEAVING = new Set<RouteName>(['me.get', 'me.keep', 'me.delete', 'me.export', 'keys.get', 'email.cancel', 'signout']);
export function staying(a: Actor | null): void { if (a?.leaving) throw new Refused('not_allowed', 'Your account is going to be deleted. Keep it to go on using InFlite.', { field: 'leaving' }); }
/** What an app hears while it's stopped, whatever it asks for: by whom, so that it can say so to whoever's asking it. */
export const stopped = (a: Pick<Actor, 'held' | 'name'>) => a.held === 'owner' ? 'Whoever runs this InFlite has turned assistants off.' : a.held === 'unchecked' ? 'Whoever runs this InFlite only allows assistants it can check.' : `${a.name} has paused this in InFlite.`;
/** What an app hears that would change something itself. */
export const FORWARD = 'This app can put changes forward, and you approve them.';
/** What's only about files, which are no part of what an app gets: whatever it was given, for it there's no such thing. */
export const FILES: ReadonlySet<RouteName> = new Set<RouteName>(['file.get', 'file.versions', 'file.version', 'files.room', 'mail.file', 'mail.original', 'astra.road']);
/** Whether this person, session or key may call this at all. The service checks again. */
export function gate(n: RouteName, a: Actor | null): void {
  const r = specOf(n);
  if (r.access === 'internal' || !r.path.startsWith('/v2/')) throw new Refused('not_found');
  if (a?.via === 'app') {
    // (stopped, it gets nothing at all, by a tool or by any other way, not even what anyone may see)
    if (a.held) throw new Refused('not_allowed', stopped(a));
    if (FILES.has(n)) throw new Refused('not_found');
    // (nor has it any business with what's for signing in and the like, which needs no key and so asks for none)
    if (r.method !== 'GET' && !r.scope) throw new Refused('not_allowed', 'That key isn’t allowed to do this.');
    if (r.scope && listed(r.scope).every((s) => DIRECT.includes(s))) throw new Refused('not_allowed', FORWARD);
  }
  // (a stream goes both ways, whatever its method says, and it outlasts the look at who's asking)
  if (a && a.via !== 'session' && SOCKETS.has(n)) throw new Refused('not_allowed', 'Only InFlite’s own screens can open this.');
  if (a && (a.via === 'token' || a.via === 'app') && (r.access !== 'public' || r.scope) && (!r.scope || !allowed(a, r.scope))) throw new Refused('not_allowed', 'That key isn’t allowed to do this.');
  if (r.access === 'public') return;
  if (!a) throw new Refused('signed_out');
  if (!LEAVING.has(n)) staying(a);
  if (r.access === 'owner' && a.role !== 'owner') throw new Refused('not_allowed');
  if (r.guests === false && a.role === 'guest') throw new Refused('not_allowed', 'Guests can’t do this.');
  if (r.access === 'fresh' && !a.fresh) throw new Refused('confirm');
}

/* ---- limits ---- */
// Each isolate counts exactly; the rate-limit bindings count across them, in steps. Without the bindings the first still holds.
const MINUTE = 60e3, seen = new Map<string, { n: number; until: number }>();
export const forgetLimits = () => seen.clear();
function count(key: string, most: number, now = Date.now()): number {
  const had = seen.get(key);
  if (had && had.until > now) return ++had.n > most ? Math.ceil((had.until - now) / 1000) : 0;
  if (seen.size > 5000) { for (const [k, v] of seen) if (v.until <= now) seen.delete(k); if (seen.size > 5000) seen.clear(); }
  seen.set(key, { n: 1, until: now + MINUTE }); return 0;
}
const STEPS = [5, 10, 30, 120] as const;
const binding = (env: Env, most: number): Limiter | undefined => { const s = STEPS.find((x) => x >= most); return s && env[`RATE_${s}`]; };
async function under(l: Limiter | undefined, key: string, most: number) {
  const wait = count(key, most); if (wait) throw new Refused('slow_down', undefined, { retry: wait });
  // (a limiter that's down lets people in: the count above still holds)
  if (l && !(await l.limit({ key }).catch(() => ({ success: true }))).success) throw new Refused('slow_down', undefined, { retry: 60 });
}
export const limitAll = (env: Env, ip: string) => under(env.RATE, `all:${ip}`, 1200);
export const limitTo = (env: Env, what: string, who: string, most: number) => under(binding(env, most), `${what}:${who}`, most);
/** Whose count a request goes in: an app's and a token's are each their own, so that a busy one uses up neither another's nor its person's. */
export const counted = (a: Actor) => a.via === 'app' || a.via === 'token' ? `${a.account}/${a.access}` : a.account;
export function limitRoute(w: World, n: RouteName, a: Actor | null, params: unknown) {
  const most = specOf(n).limit; if (!most) return Promise.resolve();
  // (a service sends for many people from one address, so its limit is each connection's)
  return limitTo(w.env, n, a ? counted(a) : (fromOutside(n) ? `${w.ip}/${(params as { id?: string }).id ?? ''}` : w.ip), most);
}
/** Where a request is from, for limits. One IPv6 home is a /64. */
export function addressOf(r: Request): string {
  const ip = r.headers.get('cf-connecting-ip') ?? 'local'; if (!ip.includes(':')) return ip;
  const [a = '', b] = ip.split('::'), head = a.split(':').filter(Boolean), tail = b?.split(':').filter(Boolean) ?? [];
  return [...head, ...Array<string>(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail].slice(0, 4).join(':');
}

/* ---- sizes ---- */
const MB = 1 << 20;
const big: Partial<Record<RouteName, number>> = { 'items.make': 3 * MB, 'items.change': 3 * MB, 'plans.make': 4 * MB, 'mail.send': 5 * MB, 'mail.draft': 5 * MB, 'mail.attach': 18 * MB, 'money.import': 10 * MB, 'file.part': 100 * MB, 'connections.send': 10 * MB, 'connections.give': 5 * MB, 'import.file': 5 * MB, 'photo.put': MB / 2, 'chat.file.put': 26 * MB, 'chat.picture': MB / 2,
  'fitness.add': 25 * MB + 64 * 1024, 'workouts.read': 5 * MB, 'astra.road.keep': 2 * MB, 'astra.keep': MB / 2 };
export const mostOf = (n: RouteName) => big[n] ?? MB;
/** The whole body, or a refusal once it's past the most allowed, whatever its length was said to be. */
export async function readUpTo(r: Request, most: number): Promise<Uint8Array<ArrayBuffer>> {
  if (Number(r.headers.get('content-length') ?? 0) > most) throw new Refused('too_big');
  if (!r.body) return new Uint8Array();
  const parts: Uint8Array[] = []; let n = 0; const from = r.body.getReader();
  for (;;) {
    let got; try { got = await from.read(); } catch { throw new Refused('bad_request', 'That didn’t all arrive. Try again.'); }
    if (got.done) break;
    n += got.value.length; if (n > most) { from.cancel().catch(() => {}); throw new Refused('too_big'); }
    parts.push(got.value);
  }
  const all = new Uint8Array(n); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; } return all;
}
/** Bytes going straight on to a service: counted on the way when their length wasn't given. */
export function streamUpTo(r: Request, most: number): ReadableStream<Uint8Array> | null {
  const said = r.headers.get('content-length'); if (Number(said ?? 0) > most) throw new Refused('too_big');
  if (!r.body || said !== null) return r.body;
  let n = 0; return r.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({ transform(x, c) { n += x.length; if (n > most) c.error(new Refused('too_big')); else c.enqueue(x); } }));
}
