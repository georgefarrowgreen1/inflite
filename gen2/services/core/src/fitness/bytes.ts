// Recordings: kept as they came, read back before anyone's told they're kept, and given out again. One is read at a time in each Worker; the rest wait in line here.
import { Refused, STREAMS, type Actor, type Recording } from '@inflite/contract';
import { fitFromActivity, fromStreams, gpxFromActivity, tcxFromActivity, toStreams, unpack, type Finished, type Lap, type Sport, type Streams, type Worked } from '@inflite/fit';
import type { Handlers } from '@inflite/server';
import { broke, type Ctx, type Env } from '../env.ts';
import { Stale } from '../store.ts';
import { headersFor } from '../views/files.ts';
import { mine } from './activities.ts';
import { uncounted } from './alone.ts';
import { inAlready, recorded } from './arrive.ts';
import { workedWith, type Fit, type Nums, type Src } from './work.ts';

const MB = 1024 ** 2, DAY = 864e5;
/** The most taken in at once, unpacked: of one file, of all of them, and how many. */
export const LIMITS = { each: 25 * MB, all: 128 * MB, files: 50 };

/* ---- one at a time ---- */
/** `beat` goes on for as long as the call it's for does */
interface Place { began?: number; beat: number }
const line: Place[] = [], PATIENCE = 10e3, STUCK = 120e3, /** looks in which the one in front hasn't stirred: some five seconds */ STILL = 250, wait = (t: number) => new Promise<void>((done) => setTimeout(done, t));
/** Has the only turn there is while `go` runs: a recording being read takes most of a Worker's memory. Whoever's behind looks for themselves, since in a Worker one call can't be relied on to wake another. */
export async function inTurn<T>(go: () => Promise<T>, patience = PATIENCE): Promise<T> {
  const me: Place = { beat: 0 }, from = Date.now(); let front: Place | undefined, beat = 0, still = 0, stir: ReturnType<typeof setInterval> | undefined; line.push(me);
  try {
    while (line[0] !== me) {
      // (a call that's cut off, waiting or reading, never says that it's finished: it only stops. What's counted is looks and not time, since nobody stirs while a big one's being read)
      const p = line[0]!; if (p !== front || p.beat !== beat) { front = p; beat = p.beat; still = 0; } else still++; if (still > STILL || p.began && Date.now() - p.began > STUCK) { line.shift(); continue; }
      if (Date.now() - from > patience) throw new Refused('busy', 'InFlite is reading other recordings just now. Try again in a moment.', { retry: 5 }); await wait(20); me.beat++; if (!line.includes(me)) line.push(me);
    }
    me.began = Date.now(); stir = setInterval(() => { me.beat++; }, 1000); return await go();
  } finally { clearInterval(stir); const i = line.indexOf(me); if (i >= 0) line.splice(i, 1); }
}

/* ---- the store ---- */
type Bytes = Uint8Array<ArrayBuffer>; type Body = ConstructorParameters<typeof Blob>[0];
const through = async (b: Uint8Array, by: CompressionStream | DecompressionStream): Promise<Bytes> => new Uint8Array(await new Response(new Blob([b] as Body).stream().pipeThrough(by as unknown as ReadableWritablePair<Uint8Array, Uint8Array>)).arrayBuffer());
export const packed = (b: Uint8Array) => through(b, new CompressionStream('gzip')), opened = (b: Uint8Array) => through(b, new DecompressionStream('gzip'));
export const shaOf = async (b: Uint8Array) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b as BufferSource))].map((x) => x.toString(16).padStart(2, '0')).join('');
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
/** Nothing about anyone is in one. */
const newKey = () => `fit/${[...crypto.getRandomValues(new Uint8Array(22))].map((x) => LETTERS[x % LETTERS.length]).join('')}`;
/** Puts packed bytes in the store, under a key that's down as nobody's until a row names it. `size` is what they take up there. */
export async function put(c: Pick<Ctx, 'env' | 'now'>, z: Uint8Array): Promise<{ key: string; size: number }> {
  const key = newKey(); await c.env.DB.prepare('INSERT INTO fit_loose (key, at) VALUES (?1, ?2)').bind(key, +c.now).run(); await c.env.FILES.put(key, z);
  if ((await c.env.FILES.head(key))?.size !== z.length) { await letGo(c.env, [key]); throw new Refused('busy', 'That couldn’t be kept just now. Try again in a moment.', { retry: 30 }); } return { key, size: z.length };
}
export const putStreams = async (c: Pick<Ctx, 'env' | 'now'>, s: Streams) => put(c, await packed(new TextEncoder().encode(JSON.stringify(s))));
const got = async (env: Env, key: string): Promise<Bytes | null> => { const o = await env.FILES.get(key); return o && 'body' in o ? new Uint8Array(await new Response(o.body as ReadableStream).arrayBuffer()) : null; };
/** What's under a key, as it was before it was packed. Null when it isn't there, or isn't whole. */
export async function open(env: Env, key: string): Promise<Bytes | null> { const b = await got(env, key); if (!b) return null; try { return await opened(b); } catch (e) { broke('recording', e); return null; } }
export async function openStreams(env: Env, key: string): Promise<Streams | null> { const b = await open(env, key); try { return b && JSON.parse(new TextDecoder().decode(b)) as Streams; } catch (e) { broke('streams', e); return null; } }
/** What the store says it's holding, and nothing we remember of it: a device lets go of its own copy on this word. */
export async function readBack(env: Env, key: string): Promise<{ size: number; sha256: string }> {
  const b = await got(env, key).catch((e) => { broke('readBack', e); throw new Refused('busy', 'It’s been added, but couldn’t be checked just now. Try again in a moment.', { retry: 30 }); }) ?? new Uint8Array(), w = await opened(b).catch(() => b); return { size: w.length, sha256: await shaOf(w) };
}
/** For the batch that names them, and for the one that stops. */
export const namedNow = (db: D1Database, keys: string[]) => keys.length ? [db.prepare('DELETE FROM fit_loose WHERE key IN (SELECT value FROM json_each(?1))').bind(JSON.stringify(keys))] : [];
export const looseNow = (db: D1Database, keys: string[], now: number) => keys.length ? [db.prepare('INSERT OR IGNORE INTO fit_loose (key, at) SELECT value, ?2 FROM json_each(?1)').bind(JSON.stringify(keys), now - DAY)] : [];
/** Deletes those of these that no row names, and asks first, whoever says they aren't: they may be the only copy there is. If it can't be asked or done now, the day's tidying does it. */
export async function letGo(env: Env, keys: string[]): Promise<void> {
  if (!keys.length) return; try {
    const { results } = await env.DB.prepare(`SELECT w.value AS key FROM json_each(?1) w WHERE NOT EXISTS (SELECT 1 FROM fit_activities WHERE file = w.value) AND NOT EXISTS (SELECT 1 FROM fit_activities WHERE streams = w.value) AND NOT EXISTS (SELECT 1 FROM fit_sources WHERE key = w.value)`).bind(JSON.stringify(keys)).all<{ key: string }>();
    if (results.length) await env.FILES.delete(results.map((r) => r.key)); await Promise.all(namedNow(env.DB, keys).map((s) => s.run()));
  } catch (e) { broke('loose', e); }
}
/** The same, when what would have named them didn't happen. Unless `e` says for certain that nothing was written, it may have been, or may be yet: they're left for the tidying. */
export async function unnamed(env: Env, keys: string[], e: unknown): Promise<void> { if (e instanceof Stale || e instanceof Refused) await letGo(env, keys); }
/** What was put in the store and never named, or was let go of and couldn't be deleted: for the tick, once a day. Says how many. */
export async function tidyLoose(env: Env, now: number): Promise<number> { const { results } = await env.DB.prepare('SELECT key FROM fit_loose WHERE at <= ?1 ORDER BY at LIMIT 1000').bind(now - DAY).all<{ key: string }>(); await letGo(env, results.map((r) => r.key)); return results.length; }
/** Bytes held for someone's recordings: what they were packed into. `told`: who's being told, if it isn't to see what there's room for. An app that was given only some of their spaces hears of what it can reach. */
export const roomUsed = async (db: D1Database, account: string, told?: Actor) => await db.prepare(`SELECT coalesce((SELECT sum(size + streams_size) FROM fit_activities WHERE account = ?1${told ? uncounted(told, 'fit_activities.item') : ''}), 0) + coalesce((SELECT sum(size) FROM fit_sources WHERE account = ?1 AND size > 0${told ? uncounted(told, 'fit_sources.item') : ''}), 0) AS n`).bind(account).first<number>('n') ?? 0;

/* ---- reading ---- */
export type Kind = 'fit' | 'gpx' | 'tcx' | 'streams';
/** What it is by what's in it, whatever it's called. */
export function kindOf(b: Uint8Array): Kind | null {
  if (b[8] === 46 && b[9] === 70 && b[10] === 73 && b[11] === 84) return 'fit'; const head = words(b.subarray(0, 4096)); return /<(?:\w+:)?gpx\b/i.test(head) ? 'gpx' : /<(?:\w+:)?TrainingCenterDatabase\b/i.test(head) ? 'tcx' : /^\s*\{\s*"/.test(head) && /"v"\s*:\s*1\b/.test(head) ? 'streams' : null;
}
/** Its text, all in one go: put together from pieces, it would be held twice over. (Some programs on Windows write two bytes for each letter) */
const words = (b: Uint8Array) => new TextDecoder(b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : 'utf-8').decode(b);
/** The same, with each letter that isn't western written as its number, as XML may have it: one of them in a name, and every letter of the text would take twice the room. */
function plainly(b: Uint8Array): Uint8Array {
  let wide = 0; for (const x of b) if (x >= 0xc4) wide++; if (!wide || wide > 1e5 || b[0] === 0xff || b[0] === 0xfe) return b;
  const out = new Uint8Array(b.length + wide * 8), d = new TextDecoder(), e = new TextEncoder(); let n = 0, from = 0;
  for (let i = 0; i < b.length; i++) if (b[i]! >= 0xc4) { out.set(b.subarray(from, i), n); n += i - from; const long = b[i]! < 0xe0 ? 2 : b[i]! < 0xf0 ? 3 : 4, w = e.encode(`&#${d.decode(b.subarray(i, i + long)).codePointAt(0) ?? 63};`); out.set(w, n); n += w.length; from = i + long; i = from - 1; }
  out.set(b.subarray(from), n); return out.subarray(0, n + b.length - from);
}
/** A few words of a file, with their letters back, by themselves: cut from its text, they'd keep all of it. */
const apart = (s: string | null) => s && JSON.parse(JSON.stringify(s.replace(/&#(x[\da-f]{1,6}|\d{1,7});/gi, (all, n: string) => { const at = Number(n[0] === 'x' || n[0] === 'X' ? `0${n}` : n); return at > 31 && at < 0x110000 ? String.fromCodePoint(at) : all; }))) as string;
/** A file being read. `bytes` is emptied once they've been turned into words, since both at once is more than there's room for. */
export interface Held { bytes: Uint8Array | null; name: string }
export const NOT_ONE = 'This isn’t a recording InFlite can read. It takes FIT, GPX and TCX files, or a zip of them.';
/** Everything in one file, worked out. Throws an Error in words for the person when it can't be. */
export async function read(c: Ctx, nums: Nums, f: Held, kind: Kind | null, sport: Sport | null): Promise<Worked[]> {
  if (!kind) { const head = words(f.bytes!.subarray(0, 4096)); throw new Error(/<workout_file\b|^\[COURSE HEADER\]/im.test(head) ? 'That’s a workout, and not something you’ve done. Add it under Workouts.' : NOT_ONE); }
  try {
    if (kind === 'streams' && f.bytes!.length > 16e6) throw new Error('That recording is too long to read.');
    if (kind === 'fit') return await workedWith(c, nums, { name: f.name, kind, bytes: f.bytes! }, sport); const text = words(kind === 'streams' ? f.bytes! : plainly(f.bytes!)); f.bytes = null;
    return (await workedWith(c, nums, kind === 'streams' ? { name: f.name, kind, streams: JSON.parse(text) as Streams } : { name: f.name, kind, text }, sport)).map((w) => ({ ...w, name: apart(w.name), device: apart(w.device) }));
  } catch (e) { if (e instanceof Error && e.constructor === Error) throw e; broke('read', e); throw new Error('This couldn’t be read. It may be damaged, or part of it is missing.'); }
}
/** What was kept, read again: of several in it, the one that began when this did. */
export async function reread(c: Ctx, nums: Nums, key: string, name: string, start: number | null, sport: Sport | null): Promise<Worked | null> {
  const b = await open(c.env, key), all: Worked[] = []; if (!b) return null;
  try { for await (const f of unpack(b, { ...LIMITS, name })) if ('bytes' in f) all.push(...await read(c, nums, { bytes: f.bytes, name: f.name }, kindOf(f.bytes), sport)); } catch (e) { broke('reread', e); }
  return all.find((w) => w.start === start) ?? (all.length === 1 ? all[0]! : null);
}
/** The recording by itself, as it was given. (One a device sent packed is kept packed, since that's what it's told was kept.) */
async function plain(env: Env, key: string, kind: string): Promise<Uint8Array | null> { const b = await open(env, key); if (!b || kindOf(b)) return b; for await (const f of unpack(b, LIMITS)) if ('bytes' in f && kindOf(f.bytes) === kind) return f.bytes; return b; }
/** The body of a call, in two goes. All of a small one is here when this answers, so that one coming slowly from a phone doesn't have the turn while it does. What it gives back is for when it has the turn: the rest of it, and then the whole, once. */
export async function bodyOf(raw: ReadableStream<Uint8Array> | null, most = LIMITS.each + 64 * 1024): Promise<() => Promise<Bytes>> {
  const parts: Uint8Array[] = [], r = raw?.getReader(); let n = 0, ended = !r;
  const upTo = async (stop: number) => { while (!ended && n < stop) { const { done, value } = await r!.read(); if (done) { ended = true; break; } n += value.length; if (n > most) { await r!.cancel().catch(() => {}); throw new Refused('too_big', `That’s too big: ${LIMITS.each / MB} MB is the most in one go.`); } parts.push(value); } if (!n) throw new Refused('bad_request', 'That file’s empty.'); };
  await upTo(MB); return async () => { await upTo(Infinity); if (parts.length === 1) return parts.pop() as Bytes; const out = new Uint8Array(n); let at = 0; for (const p of parts.splice(0)) { out.set(p, at); at += p.length; } return out; };
}

/* ---- given out ---- */
const TYPE: Record<string, string> = { fit: 'application/vnd.ant.fit', gpx: 'application/gpx+xml', tcx: 'application/vnd.garmin.tcx+xml', streams: 'application/json' }, NONE = 'There’s no recording of this one.';
const lapsOf = (f: Fit) => (f.laps ? JSON.parse(f.laps) as Lap[] : []).map((l) => ({ start: l.at, secs: l.secs, dist: l.metres ?? null }));
const written = (b: string | Uint8Array | null) => typeof b === 'string' ? new TextEncoder().encode(b) : b;
/** It in another form, made from its samples. Null when there's nothing to make that from. */
async function madeAs(env: Env, title: string, f: Fit, as: 'fit' | 'gpx' | 'tcx'): Promise<Uint8Array | null> {
  const s = f.streams && await openStreams(env, f.streams); if (!s) return null; const { start, s: samples } = fromStreams(s), a: Finished = { sport: f.sport, indoor: !!f.indoor, start, name: title, device: f.device, s: samples, laps: lapsOf(f) }, sums = JSON.parse(f.sums) as object;
  // (either is put together whole before it goes: a day and a half's readings is as much as there's room for)
  if (as !== 'fit' && a.s.t.length > 120_000) throw new Refused('too_big', 'That one’s too long to turn into another kind of file. Take it as FIT.');
  return written(as === 'fit' ? fitFromActivity(a, sums) : as === 'gpx' ? gpxFromActivity(a) : tcxFromActivity(a, sums));
}
/** What's sent to another service: the one made here, when there is one, and otherwise the one in use. */
export function toSend(f: Fit, sources: Src[]): { key: string; kind: 'fit' | 'gpx' | 'tcx'; made: boolean } | null { const own = sources.find((s) => s.source === 'inflite' && s.key), key = own?.key ?? f.file, kind = (own ? own.kind : f.kind) ?? ''; return key && (kind === 'fit' || kind === 'gpx' || kind === 'tcx') ? { key, kind, made: false } : f.streams ? { key: f.streams, kind: 'fit', made: true } : null; }
/** One column in `step`, evenly, so that a phone needn't unpack a day of seconds to draw a line across itself. */
function thinned(s: Streams, points: number): Streams {
  if (s.n <= points) return s; const a = fromStreams(s), at = Array.from({ length: points }, (_, i) => Math.round(i * (s.n - 1) / (points - 1))), pick = <T>(v: T[] | null | undefined) => v ? at.map((i) => v[i]!) : null;
  return toStreams({ start: a.start, s: { t: pick(a.s.t)!, lat: pick(a.s.lat), lon: pick(a.s.lon), ele: pick(a.s.ele), hr: pick(a.s.hr), cad: pick(a.s.cad), pwr: pick(a.s.pwr), spd: pick(a.s.spd), dist: pick(a.s.dist) }, temp: pick(a.temp) });
}
export const byteViews: Pick<Handlers<'core', Env>, 'fitness.streams' | 'fitness.file' | 'fitness.ingest' | 'fitness.out'> = {
  async 'fitness.streams'(c) {
    const { fit } = await mine(c, c.params.id), no = () => new Refused('not_found', NONE); if (!fit?.streams) throw no();
    const etag = `"${fit.streams.slice(4)}${c.query.points ? `-${c.query.points}` : ''}"`, headers = { 'content-type': STREAMS, 'cache-control': 'private, no-cache', etag, 'x-content-type-options': 'nosniff' }; if (c.headers['if-none-match'] === etag) return new Response(null, { status: 304, headers });
    if (!c.query.points) { const o = await c.env.FILES.get(fit.streams); if (!o || !('body' in o)) throw no(); return new Response(o.body as ReadableStream, { headers }); }
    const s = await openStreams(c.env, fit.streams); if (!s) throw no(); return new Response(await packed(new TextEncoder().encode(JSON.stringify(thinned(s, c.query.points)))), { headers });
  },
  async 'fitness.file'(c) {
    const { row, fit } = await mine(c, c.params.id), { as } = c.query; if (!fit || !fit.file && !fit.streams) throw new Refused('not_found', NONE);
    const whole = fit.file && fit.kind !== 'streams' && (as === 'original' || as === fit.kind), kind = as !== 'original' ? as : whole ? fit.kind! : 'fit', b = whole ? await plain(c.env, fit.file!, fit.kind!) : await madeAs(c.env, row.title, fit, kind as 'fit');
    if (!b) throw as === 'gpx' && !whole ? new Refused('cannot', 'This one has no map, so there’s nothing for a GPX to hold. Take it as FIT.') : new Refused('not_found', NONE); const h = headersFor(as === 'original' && whole && fit.name ? fit.name.replace(/\.gz$/i, '') : `${row.title.replace(/[/\\]/g, '-')}.${kind}`, TYPE[kind] ?? '', `"${(fit.file ?? fit.streams)!.slice(4)}-${as}"`);
    h.delete('accept-ranges'); h.set('content-type', TYPE[kind] ?? 'application/octet-stream'); h.set('content-disposition', h.get('content-disposition')!.replace(/^inline/, 'attachment')); h.set('content-length', String(b.length)); return new Response(b as BodyInit, { headers: h });
  },
  async 'fitness.ingest'(c) {
    const { connector, ref, kind, name } = c.query, had = await inAlready(c, connector, ref); if (had) { await c.raw?.cancel().catch(() => {}); return { id: had, fresh: false }; }
    const all = await bodyOf(c.raw), { came } = await inTurn(async () => recorded(c, { source: connector, ref, recording: { bytes: await all(), kind: kind as Recording, name } }, {})), one = came.find((x) => x.id) ?? came[0]; if (!one?.id) throw new Refused('cannot', one?.say ?? NOT_ONE); return { id: one.id, fresh: came.some((x) => x.id && x.how !== 'same' && x.how !== 'removed') };
  },
  async 'fitness.out'(c) {
    const { row, fit, sources } = await mine(c, c.params.id), what = fit && toSend(fit, sources), b = what && (what.made ? await madeAs(c.env, row.title, fit, 'fit') : await plain(c.env, what.key, what.kind)); if (!b) throw new Refused('not_found', NONE); return new Response(b as BodyInit, { headers: { 'content-type': TYPE[what.kind]!, 'content-length': String(b.length) } });
  },
};
