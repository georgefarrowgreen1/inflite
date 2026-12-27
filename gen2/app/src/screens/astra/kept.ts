// Someone's garage, career, best times and own road in Astra: written to this device first, always, and kept the same as InFlite's whenever it can be reached. An
// answer can always be lost, so nothing sent again adds to anything: a career is joined (packages/astra/rules/book.js), a time is kept only if it's faster, and a
// garage that comes back as the one last sent was ours all along. ./here.ts joins this to the page.
import { astraCourses } from '@inflite/astra/rules/courses.js';
import { bookFrom, bookOf, emptyBody, joinBooks, validBook, type Best, type Body, type Flat } from '@inflite/astra/rules/book.js';
import { publicRoute, validSetup, type Setup } from '@inflite/astra/rules/identity.js';
import { maxRoadBytes, valid, type Road } from '@inflite/astra/rules/road.js';
import type { Host, Key, Paused } from '@inflite/astra';
import type { AnswerOf } from '@inflite/contract';
import { CallFailed, failed, type Call, type FailCode } from '@inflite/client';
import type { Mine, Name, Writes } from './db.ts';

/** `version`: InFlite's, when last looked at. `owed`: something here that it hasn't got. */
interface Row { version: number; owed: boolean }
/** `starts`: the rides that are counted in it, by when they began. They're never sent. */
export interface CareerRow extends Row { body: Body; starts: number[] }
export interface GarageRow extends Row { /** what was last sent, or taken */ sent?: Setup | null; /** ms: when it was last changed here */ at?: number; /** InFlite's, when both have changed: which of them to have is theirs to say */ asks?: { version: number; body: Setup; at?: number } }
export interface RoadRow extends Row { hash: string | null }
/** `there`: what InFlite has for it, in seconds. */
export type TimeRow = Best & { owed?: true; there?: number };
export type Times = Record<string, TimeRow>;
/** The road that's first, and up to seven more. */
type Roads = Road & { name: string; code: string; kind: string; more?: Roads[] };

export const KIT = ['alpine-kit'], GARAGE = ['garage'], CAREER = ['career'], TIMES = ['times'], EARTH = ['earth'], ROAD = ['road'], RIDE = ['ride-in-progress'];
const SAVED = 200, MORE = 7, none: Row = { version: 0, owed: false }, record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** Text that's the same for the same thing, whichever way round it was written. */
const spelt = (v: unknown): string => JSON.stringify(v, (_, x: unknown) => record(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a < b ? -1 : 1)) : x) ?? 'null';
export const same = (a: unknown, b: unknown): boolean => spelt(a) === spelt(b);
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(''), sha = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
/** Only its shape, as InFlite keeps it. */
const shapeOf = (r: Roads): Road => ({ line: r.line, flat: r.flat, ...(r.surface ? { surface: r.surface } : {}) }), top = (r: Roads | undefined) => r && Array.isArray(r.line) ? shapeOf(r) : null;
const packed = async (s: string) => new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer(), unpacked = (r: Response) => new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).text();
/** Nobody can be reached, or not by them, or not so fast: the rest waits too. */
const AWAY = new Set<FailCode>(['offline', 'signed_out', 'slow_down', 'busy']), REFUSED = new Set<FailCode>(['bad_request', 'cannot', 'too_big', 'not_found']);

export const careerRow = (r: CareerRow | undefined): CareerRow => r ?? { ...none, body: emptyBody(), starts: [] };
/** Which of everyone's routes a paused ride is on: one of their own has no name here. */
export function routeOf(p: Paused): string | null { const { track, world } = p.ride as { track?: { key?: string; catalogue?: string; continent?: { id?: string } }; world?: { name?: string } }, id = track ? track.key ?? track.catalogue ?? track.continent?.id : world?.name; return publicRoute(id) ? id : null; }

export interface KeptDeps { mine: Mine; call: Call; now(): number; /** a ride's open somewhere on this device: what it has open isn't changed under it */ riding(): Promise<boolean>; /** something here has changed */ changed?(): void }
export function keeper({ mine, call, now, riding, changed }: KeptDeps) {
  const write = async <T extends unknown[]>(names: readonly Name[], to: (had: T) => Writes) => { await mine.change(names, to); changed?.(); };
  const flat = async (): Promise<Flat> => { const [c, t] = await Promise.all([mine.get<CareerRow>(CAREER), mine.get<Times>(TIMES)]); return bookOf(careerRow(c).body, t ?? {}); };
  /** What the engine's done to the book it was given, in one write. A ride that's counted already adds nothing. */
  const book = (given: Flat, next: Flat, start: number | null) => write([CAREER, TIMES], ([c, t]: [CareerRow | undefined, Times | undefined]) => {
    const was = careerRow(c), times = t ?? {}; if (start !== null && was.starts.includes(start)) return []; const { body, times: fast } = bookFrom(was.body, given, next, { device: mine.device, at: now() });
    const better = Object.entries(fast).filter(([k, r]) => !times[k] || r.seconds < times[k].seconds).map(([k, r]): [string, TimeRow] => [k, { ...r, ...(Object.hasOwn(astraCourses, k) ? { owed: true as const } : {}), ...(times[k]?.there ? { there: times[k].there } : {}) }]);
    return [[CAREER, { ...was, body, starts: start === null ? was.starts : [...was.starts, start].slice(-SAVED), owed: was.owed || !same(body, was.body) }], ...(better.length ? [[TIMES, { ...times, ...Object.fromEntries(better) }] as const] : [])];
  });

  /** The engine's own store, for one time it's opened. Its book is the one it was given: what's come in since from another device is joined to what it does, and never lost by it. */
  function store(): Host['store'] & { /** the ride that's just been saved, which is what's next written to the book */ counts(start: number): void } {
    let given: Flat | null = null, start: number | null = null;
    const nameOf = (k: Key): Name => { if (k.at(-1) !== mine.account) throw new Error('that isn’t theirs'); return k.slice(0, -1); }, is = (n: Name, what: string) => n.length === 1 && n[0] === what;
    const put = (n: Name, v: unknown): Promise<void> => {
      if (is(n, 'astra')) { return (async () => { const next = v as Flat; await book(given ?? await flat(), next, start); given = structuredClone(next); })(); }
      if (is(n, KIT[0]!)) return write([KIT, GARAGE], ([had, row]: [unknown, GarageRow | undefined]) => same(had, v) ? [] : [[KIT, v], [GARAGE, { ...none, ...row, owed: validSetup(v), at: now() }]]);
      if (is(n, EARTH[0]!)) return write([EARTH, ROAD], ([had, row]: [Roads | undefined, RoadRow | undefined]) => [[EARTH, v], ...(same(top(had), top(v as Roads | undefined)) ? [] : [[ROAD, { ...none, hash: null, ...row, owed: true }] as const])]);
      return is(n, RIDE[0]!) ? write([], () => [[n, v]]) : mine.change([], () => [[n, v]]);
    };
    return {
      counts: (s) => { start = s; },
      get: async (k) => { const n = nameOf(k); if (!is(n, 'astra')) return mine.get(n); given ??= await flat(); return structuredClone(given); },
      // (a window that forgets says it can't keep a ride, so that they're told before they've ridden one)
      put: async (k, v, how) => { const n = nameOf(k); await put(n, v); if (how?.commit && !mine.lasting) throw new Error('This window forgets everything when it’s closed.'); },
      del: (k) => put(nameOf(k), undefined),
    };
  }

  /* ---- with InFlite ---- */
  async function career(version: number): Promise<void> {
    for (let i = 0; i < 6; i++) {
      if (version !== (await mine.get<CareerRow>(CAREER))?.version && version) {
        const theirs = await call('astra.kept', { params: { what: 'career' } }), its = theirs.body; if (its !== null && !validBook(its)) throw new CallFailed('cannot'); version = theirs.version;
        await write([CAREER], ([c]: [CareerRow | undefined]) => { const was = careerRow(c), body = joinBooks(was.body, its ?? emptyBody()); return [[CAREER, { ...was, version, body, owed: !same(body, its) }]]; });
      }
      const row = await mine.get<CareerRow>(CAREER); if (!row?.owed) return;
      try { ({ version } = await call('astra.keep', { params: { what: 'career' }, body: { version: row.version, body: row.body } })); } catch (e) { const f = failed(e); if (f.code !== 'changed_elsewhere') throw e; version = f.current ?? -1; if (version === row.version) version = -1; continue; }
      await write([CAREER], ([c]: [CareerRow]) => [[CAREER, { ...c, version, owed: !same(c.body, row.body) }]]);
    }
  }
  /** Once a time's been sent, InFlite's is the one that's right: it may be faster, from another device, or have been removed there. */
  async function times(there: AnswerOf<'astra.home'>['times']): Promise<void> {
    const had = await mine.get<Times>(TIMES) ?? {}, set = (course: string, to: (was: TimeRow | undefined) => TimeRow | undefined) => write([TIMES], ([t]: [Times | undefined]) => { const { [course]: was, ...rest } = t ?? {}, is = to(was); return [[TIMES, is ? { ...rest, [course]: is } : rest]]; });
    const take = async (course: string, seconds: number, when: number) => { const g = await call('astra.ghost', { params: { course, account: mine.account } }); await set(course, (was) => was?.owed && was.seconds <= g.seconds ? { ...was, there: seconds } : { seconds: g.seconds, trace: g.trace, when, there: seconds }); };
    for (const t of there) { const here = had[t.course]; if (!here || (here.there !== undefined || here.seconds > t.seconds) && here.there !== t.seconds) await take(t.course, t.seconds, Date.parse(t.made)); }
    for (const [course, t] of Object.entries(await mine.get<Times>(TIMES) ?? {})) {
      if (!t.owed) { if (t.there !== undefined && !there.some((x) => x.course === course)) await set(course, (was) => was?.owed ? was : undefined); continue; }
      try { const r = await call('astra.time', { params: { course }, body: { seconds: t.seconds, trace: t.trace } }); await set(course, (was) => was && (was.seconds === t.seconds ? { ...was, owed: undefined, there: r.seconds } : was)); if (!r.best && r.seconds < t.seconds) await take(course, r.seconds, now()); }
      catch (e) { if (!REFUSED.has(failed(e).code)) throw e; await set(course, (was) => was && { ...was, owed: undefined }); }
    }
  }
  async function garage(version: number): Promise<void> {
    for (let i = 0; i < 4; i++) {
      const row = await mine.get<GarageRow>(GARAGE), asked = row?.asks?.version;
      if (version && version !== (asked ?? row?.version)) {
        const theirs = await call('astra.kept', { params: { what: 'garage' } }), its = theirs.body, at = Date.parse((theirs as { at?: string }).at ?? '') || undefined, busy = await riding(); if (!validSetup(its)) throw new CallFailed('cannot'); version = theirs.version;
        await write([KIT, GARAGE], ([kit, r]: [Setup | undefined, GarageRow | undefined]) => {
          const was: GarageRow = { ...none, ...r }, agreed: GarageRow = { version, owed: false, sent: its, at: was.at };
          if (same(kit ?? null, its)) return [[GARAGE, agreed]]; if (was.sent !== undefined && same(was.sent, its) || was.owed && its === null) return [[GARAGE, { ...agreed, owed: was.owed }]];
          // (one that's open has it as it was, so it's left until it's closed)
          if (!was.owed) return busy ? [] : [[KIT, its ?? undefined], [GARAGE, agreed]]; return [[GARAGE, { ...was, asks: { version, body: its!, at } }]];
        });
      }
      const [kit, now_] = await Promise.all([mine.get<Setup>(KIT), mine.get<GarageRow>(GARAGE)]); if (!now_?.owed || now_.asks || !validSetup(kit ?? null)) return;
      // (what's sent is written down before it goes, so that it's known if only the answer's lost)
      await mine.change([GARAGE], ([r]: [GarageRow]) => [[GARAGE, { ...r, sent: kit ?? null }]]);
      try { ({ version } = await call('astra.keep', { params: { what: 'garage' }, body: { version: now_.version, body: kit ?? null } })); } catch (e) { const f = failed(e); if (f.code !== 'changed_elsewhere') throw e; version = f.current && f.current !== now_.version ? f.current : -1; continue; }
      await write([KIT, GARAGE], ([k, r]: [Setup | undefined, GarageRow]) => [[GARAGE, { ...r, version, sent: kit ?? null, owed: !same(k, kit) }]]);
    }
  }
  /** "Use this one": theirs is the garage from now on, or this device's is. */
  async function choose(which: 'here' | 'theirs'): Promise<void> {
    await write([KIT, GARAGE], ([, r]: [unknown, GarageRow | undefined]) => { if (!r?.asks) return []; const { asks: { version, body }, ...was } = r; return which === 'here' ? [[GARAGE, { ...was, version, owed: true, sent: undefined }]] : [[KIT, body], [GARAGE, { version, owed: false, sent: body, at: was.at }]]; }); await sync();
  }
  /** Two roads can both be kept, so nobody's asked: one that was changed in both places is first here, with the other after it. */
  async function road(theirs: AnswerOf<'astra.home'>['road']): Promise<void> {
    const mineIs = async () => { const all = await mine.get<Roads>(EARTH), is = top(all), text = is && JSON.stringify(is); return { text, hash: text && await sha(text), ok: !is || valid(is) && text!.length <= maxRoadBytes }; };
    let here = await mineIs(), row: RoadRow = { ...none, hash: null, ...await mine.get<RoadRow>(ROAD) }, version = theirs?.version ?? row.version; const its = theirs?.hash ?? null, busy = await riding();
    const agreed = (hash: string | null, v: number) => write([ROAD], ([r]: [RoadRow | undefined]) => [[ROAD, { ...none, ...r, version: v, hash, owed: false }]]);
    if (here.hash === its) { if (row.owed || row.version !== version || row.hash !== its) await agreed(its, version); return; }
    if (its !== row.hash) {
      if (busy) return; let got: Roads | null = null;
      if (its) { const text = await unpacked(await call('astra.road')), is = JSON.parse(text) as unknown; if (!valid(is)) throw new CallFailed('cannot'); got = { ...is, surface: is.surface ?? 'Asphalt', name: 'Your own road', code: (await sha(JSON.stringify(is.line))).slice(0, 32), kind: 'Saved on this device' }; }
      await write([EARTH, ROAD], ([e, r]: [Roads | undefined, RoadRow | undefined]) => {
        const { more = [], ...first } = e ?? {} as Roads, rest = (l: Roads[]) => l.filter((x, i) => l.findIndex((y) => y.code === x.code) === i).slice(0, MORE + 1), all = rest([...(r?.owed || !got ? e ? [first as Roads] : [] : []), ...(got ? [got] : []), ...more]);
        // (one that's been taken away somewhere else is only let go of there: on this device it's a road like any other)
        return [[EARTH, all.length ? { ...all[0]!, more: all.slice(1) } : undefined], [ROAD, { ...none, ...r, version, hash: its }]];
      });
      here = await mineIs(); row = (await mine.get<RoadRow>(ROAD))!; if (here.hash === its) return agreed(its, version);
    }
    if (!row.owed) return; if (!here.ok) return write([ROAD], ([r]: [RoadRow]) => [[ROAD, { ...r, owed: false }]]);
    for (let i = 0; i < 2; i++) try { const v = here.text ? await call('astra.road.keep', { query: { version }, body: await packed(here.text) }) : await call('astra.road.drop', { query: { version } }); return await agreed(here.hash, v.version); }
    // (InFlite doesn't say what the last one was numbered when there's none there)
    catch (e) { const f = failed(e); if (f.code === 'changed_elsewhere' && !its && f.current !== undefined && f.current !== version) { version = f.current; continue; } if (f.code === 'changed_elsewhere' || !REFUSED.has(f.code)) throw e; return agreed(f.code === 'not_found' ? null : here.hash, version); }
  }

  let going: Promise<void> | null = null, again = false;
  /** Everything that's different, both ways. What fails is still owed, and is tried again whenever this is asked. */
  function sync(): Promise<void> {
    if (going) { again = true; return going; } let worst: unknown;
    const one = async (go: () => Promise<void>) => { try { await go(); } catch (e) { if (AWAY.has(failed(e).code) || !(e instanceof CallFailed)) throw e; worst ??= e; } };
    going = (async () => { do {
      again = false; worst = undefined; const home = await call('astra.home'); if (home.home !== 'here') return; const at = (what: string) => home.kept.find((k) => k.what === what)?.version ?? 0;
      await one(() => career(at('career'))); await one(() => times(home.times)); await one(() => garage(at('garage'))); await one(() => road(home.road)); if (worst) throw worst;
    } while (again); })().finally(() => { going = null; }); return going;
  }
  return { store, sync, choose, flat, book };
}
export type Keeper = ReturnType<typeof keeper>;
/** How many of these InFlite hasn't got. */
export async function owed(get: Mine['get']): Promise<number> { const [c, t, g, r] = await Promise.all([get<Row>(CAREER), get<Times>(TIMES), get<Row>(GARAGE), get<Row>(ROAD)]); return Number(!!c?.owed || Object.values(t ?? {}).some((x) => x.owed)) + Number(!!g?.owed) + Number(!!r?.owed); }
