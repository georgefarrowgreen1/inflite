// What the ones that went nowhere were made of: the session each was, or its laps. Asked for a few at a time, only for those the page has got to, and kept on this device, since what's been ridden stays as it was.
import { useEffect, useState } from 'preact/hooks';
import type { FitBrief } from '@inflite/contract';
import { call, kept, me, online } from '../data.ts';
import { addDays } from '../parts/words.ts';
import { askedOf, lapsAs, type Block } from './outings-paper.ts';

const NAME = 'outing-blocks', KEPT = 400, ABREAST = 3, /** as many as one look at the page asks for by themselves */ MOST = 24;
/** An empty one has been asked about, and had nothing to draw. */
type Known = Record<string, Block[]>;
/** The three months a day's in, as they're asked for. */
const quarterOf = (day: string): { from: string; to: string } => { const y = Number(day.slice(0, 4)), q = Math.floor((Number(day.slice(5, 7)) - 1) / 3), first = (n: number) => `${y + Math.floor(n / 4)}-${String(n % 4 * 3 + 1).padStart(2, '0')}-01`; return { from: first(q), to: first(q + 1) }; };
const wants = (b: FitBrief) => (b.indoor || !b.shape) && b.recorded && (b.sport === 'ride' || b.sport === 'run' || b.sport === 'row');
export function useBlocks(all: FitBrief[], today: string): ReadonlyMap<string, Block[]> {
  const [known, set] = useState<Known | null>(null), who = me.value?.account ?? '', want = all.filter(wants), key = want.map((b) => b.id).join(' '), on = online.value;
  useEffect(() => { let live = true; set(null); void kept.get<Known>(NAME).catch(() => undefined).then((x) => { if (live) set(x ?? {}); }); return () => { live = false; }; }, [who]);
  const ready = known !== null; useEffect(() => {
    if (!known || !on || !key) return; const left = want.filter((b) => !known[b.id]); if (!left.length) return; let live = true, now = known;
    const add = (more: Known) => { if (!live || !Object.keys(more).length) return; now = Object.fromEntries(Object.entries({ ...now, ...more }).slice(-KEPT)); set(now); void kept.set(NAME, now).catch(() => {}); };
    void (async () => {
      // (one answer has every session of three months, so most are known by these)
      const ids = new Set(left.map((b) => b.id)); for (const from of new Set(left.map((b) => quarterOf(b.day).from))) { if (!live) return; const q = quarterOf(from), { sessions } = await call('plan.get', { query: { from: q.from, to: q.to > addDays(today, 1) ? addDays(today, 1) : q.to } }); add(Object.fromEntries(sessions.flatMap((s) => { const b = s.activity && ids.has(s.activity) ? askedOf(s.workout) : null; return b ? [[s.activity!, b]] : []; }))); }
      const rest = left.filter((b) => !now[b.id]).slice(0, MOST); for (let i = 0; i < rest.length && live; i += ABREAST) add(Object.fromEntries(await Promise.all(rest.slice(i, i + ABREAST).map(async (b): Promise<[string, Block[]]> => [b.id, lapsAs(await call('fitness.activity', { params: { id: b.id } })) ?? []]))));
    })().catch(() => { /* they're their glyph till next time */ }); return () => { live = false; };
  }, [ready, key, on]);
  return new Map(Object.entries(known ?? {}).filter(([, b]) => b.length));
}
