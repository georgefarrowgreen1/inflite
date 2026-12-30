// How anything asked of the status page is taken: from where, how often, how much of it, and how it's refused. The page's own addresses and the
// owner's (./routes.ts, ./owner.ts) both go by this.
import { Refused, statusOf } from '@inflite/contract';
import { newId, readJson } from '@inflite/server';
import { broke, type Env } from './env.ts';

/** One IPv6 home is a /64: whoever has one has all of it, however it's written. */
export const homeOf = (ip: string) => { if (!ip.includes(':')) return ip; const [a = '', b] = ip.toLowerCase().split('::'), split = (x = '') => x.split(':').filter(Boolean), head = split(a), tail = split(b); return [...head, ...Array<string>(b === undefined ? 0 : Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail].slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':'); };
/** Where a request is from, for limits. */
export const addressOf = (r: Request) => homeOf(r.headers.get('cf-connecting-ip') ?? 'local');
/** RATE counts to 60 a minute, so what may be asked `most` times counts for that many of them each time. It isn't there to be relied on: a passkey can't be guessed, and when it can't count, everyone may. */
export async function under({ RATE }: Pick<Env, 'RATE'>, key: string, most: number): Promise<void> {
  if (RATE && (await Promise.all(Array.from({ length: Math.ceil(60 / most) }, () => RATE.limit({ key }))).catch(() => [])).some((x) => !x.success)) throw new Refused('slow_down', undefined, { retry: 60 });
}
type Shape<T> = { safeParse(x: unknown): { success: true; data: T } | { success: false; error: { issues: { path: PropertyKey[] }[] } } };
/** What came with it, no longer than `most` bytes, once it's what the table says. */
export async function given<T>(r: Request, s: Shape<T>, most: number): Promise<T> {
  if (!/^application\/json\s*(;|$)/i.test(r.headers.get('content-type') ?? '')) throw new Refused('bad_request', 'Send that as JSON.'); if (Number(r.headers.get('content-length') ?? 0) > most) throw new Refused('too_big');
  let n = 0, text = '', is: unknown; const dec = new TextDecoder(); for await (const x of (r.body ?? []) as AsyncIterable<Uint8Array>) { n += x.length; if (n > most) throw new Refused('too_big'); text += dec.decode(x, { stream: true }); }
  try { is = readJson(text + dec.decode()); } catch { throw new Refused('bad_request', 'That isn’t JSON.'); }
  const got = s.safeParse(is); if (!got.success) throw new Refused('bad_request', undefined, { field: String(got.error.issues[0]?.path[0] ?? '') }); return got.data;
}
/** What was refused, as this page's script is told it. Anything else that broke is for the log, and they're told `or`. */
export function refused(where: string, e: unknown, or = new Refused('broken')): Response {
  if (!(e instanceof Refused)) broke(where, e); const { code, message, extra } = e instanceof Refused ? e : or;
  return Response.json({ error: { code, message, ...extra, request: newId('req') } }, { status: statusOf(code), headers: extra.retry === undefined ? {} : { 'retry-after': String(extra.retry) } });
}
