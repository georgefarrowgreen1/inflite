// What Astra left in this browser when it was part of the older InFlite, brought into InFlite 2's own: once, the first time Astra's opened after it's come to live here,
// and again if they've been back there since. It's only ever copied. Nobody else's is read, and no database is made by looking for one. The ride that's paused there has
// one reader, parts/fit/older.ts, which gives it here whole, to be carried on with.
import { joinBooks, olderBook, type Flat } from '@inflite/astra/rules/book.js';
import { astraCourses } from '@inflite/astra/rules/courses.js';
import { validSetup } from '@inflite/astra/rules/identity.js';
import type { Paused } from '@inflite/astra';
import type { OldStore } from '../../parts/fit/older.ts';
import type { Mine, Name, Writes } from './db.ts';
import { CAREER, EARTH, GARAGE, KIT, RIDE, ROAD, TIMES, careerRow, same, type CareerRow, type TimeRow, type Times } from './kept.ts';

const ADOPTED = ['adopted'], CAME = ['came'], PLAIN = ['alpine-kit', 'astra-preferences', 'rider', 'sensors', 'astra-recent', 'earth'];
/** `since`: when Astra came here, as it was when this was last done. `brought`: the metres in the career this device had there. `moved`: one line they haven't been shown yet. */
export interface Adopted { since: string; brought?: number; moved?: string }
export interface AdoptDeps {
  mine: Mine; /** the older one's, or null where there's none */ store(): Promise<OldStore | null>; /** whose it was there. Null: they were never there */ whose(): Promise<string | null>; now(): number;
  paused(o: { astra: (record: unknown) => Promise<void> }): Promise<'none' | 'taken' | 'waiting'>;
  /** the lock a ride holds here for as long as it's open: told whether it was free, and never waits */ trying<T>(go: (free: boolean) => Promise<T>): Promise<T>;
}
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v), WAITS = new Error('there’s one here already');
export const lengthOf = (p: Paused | undefined): number => p?.ride?.s?.t?.length ?? 0;

/** Whether anything was here to bring. It throws when whose it was can't be found out, and is asked again next time. */
export async function adopt(d: AdoptDeps, since: string): Promise<boolean> {
  const { mine } = d; const before = await mine.get<Adopted>(ADOPTED); if (before?.since === since) return false; const s = await d.store(), all = s ? await s.keys() : [], done = (brought = before?.brought, moved?: string): Writes => [[ADOPTED, { since, ...(brought !== undefined && { brought }), ...(moved && { moved }) } satisfies Adopted]];
  const ours = (k: IDBValidKey) => Array.isArray(k) && typeof k[0] === 'string' && (PLAIN.includes(k[0]) || k[0] === 'astra'); if (!s || !all.some(ours)) { await mine.change([], () => done()); return false; }
  const id = await d.whose(), keys = id === null ? [] : all.filter((k): k is string[] => ours(k) && (k as string[]).at(-1) === id), names: Name[] = keys.map((k) => k.slice(0, -1)); if (!keys.length) { await mine.change([], () => done()); return false; }
  const was = await Promise.all(keys.map((k) => s.get(k))), flat = was[names.findIndex((n) => same(n, ['astra']))], plain = names.map((n, i) => [n, was[i]] as const).filter(([n, v]) => n[0] !== 'astra' && v !== undefined && v !== null);
  // (all of it and the note that it's done go in one write: stopped anywhere, it's done again and comes to the same)
  await mine.change([CAREER, TIMES, ...plain.map(([n]) => n)], ([c, t, ...here]: [CareerRow | undefined, Times | undefined, ...unknown[]]) => {
    const out: (readonly [Name, unknown])[] = []; let brought: number | undefined, moved: string | undefined;
    plain.forEach(([n, v], i) => { if (here[i] !== undefined) return; out.push([n, v]); if (same(n, KIT)) out.push([GARAGE, { version: 0, owed: validSetup(v), at: d.now() }]); if (same(n, EARTH)) out.push([ROAD, { version: 0, hash: null, owed: true }]); });
    if (record(flat)) {
      const row = careerRow(c), older = olderBook(flat as unknown as Flat), body = joinBooks(row.body, older.body), had = row.body.by.older, its = older.body.by.older; out.push([CAREER, { ...row, body, owed: row.owed || !same(body, row.body) }]);
      // (two devices that each had a career of their own there keep the larger totals, and not both. One that's only gone on since it was last brought is the same career)
      brought = its?.metres; if (had && its && had.metres !== its.metres && before?.brought !== had.metres && before?.brought !== its.metres) moved = `${its.metres > had.metres ? 'This' : 'Another'} device’s older career had more in it, so its distance is the one kept.`;
      const times: Times = { ...t }; for (const [k, r] of Object.entries(older.times)) if (!times[k] || r.seconds < times[k].seconds) times[k] = { ...times[k], ...r, ...(Object.hasOwn(astraCourses, k) ? { owed: true as const } : {}) } satisfies TimeRow; out.push([TIMES, times]);
    }
    return [...out, ...done(brought, moved)];
  }); return true;
}
/** The ride that's paused there, if it's Astra's: carried on with here. `waiting`: there's one, and one's paused here already, or it's still being ridden. */
export async function adoptRide({ mine, paused, trying }: AdoptDeps): Promise<'none' | 'taken' | 'waiting'> {
  try {
    return await paused({ astra: (r) => trying(async (free) => {
      if (!free) throw WAITS; const its = r as Paused, n = lengthOf(its), { start } = its.ride;
      await mine.change([RIDE, CAME], ([here, came]: [Paused | undefined, { start: number; n: number } | undefined]) => {
        // (nothing's happened there since it came, so whatever's been done with it here stands: only the note that it was taken is missing)
        if (came?.start === start && came.n === n) return [];
        // (ridden on there since it came: it's the same ride, and the longer of the two, unless it's been ridden on here as well)
        if (here && !(here.ride.start === start && (came?.start === start && lengthOf(here) === came.n || lengthOf(here) <= n && here.ride.s.t.every((t, i) => t === its.ride.s.t[i])))) throw WAITS;
        return [[RIDE, its], [CAME, { start, n }]];
      });
    }) });
  } catch (e) { if (e === WAITS) return 'waiting'; throw e; }
}
/** The line's been seen. */
export const seenMoved = (mine: Mine): Promise<void> => mine.change([ADOPTED], ([a]: [Adopted | undefined]) => a ? [[ADOPTED, { ...a, moved: undefined }]] : []);
export const movedOf = async (mine: Mine): Promise<string | null> => (await mine.get<Adopted>(ADOPTED))?.moved ?? null;
