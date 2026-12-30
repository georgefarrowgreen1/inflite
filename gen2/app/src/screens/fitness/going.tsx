// What Progress and the four pages beside it share: how far back someone's looking, which is the same on all of them and the next time they come;
// what's asked of InFlite; and how a part of a page says it has nothing yet.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks'; import { signal } from '@preact/signals';
import type { AnswerOf, RouteName } from '@inflite/contract'; import type { Ask } from '@inflite/client';
import { Button, Choice, Line, Text, Waiting } from '@inflite/ui';
import { kept, online, useRoute, type Read } from '../../data.ts'; import { useNow } from '../../parts/now.ts';
import { LENGTHS, firstSport, isLength, spanOf, sportsOf, type Length, type Ridden } from './says.ts';

const KEPT = 'ifl2:fit-length', had = () => { try { return localStorage.getItem(KEPT); } catch { return null; } };
export const length = signal<Length>(((v) => isLength(v) ? v : '3m')(had()));
export const choose = (l: Length) => { length.value = l; try { localStorage.setItem(KEPT, l); } catch { /* it's the usual next time, then */ } };
export const HowFar = () => <Choice label="How far back" value={length.value} onChange={choose} options={LENGTHS.map(({ value, label }) => ({ value, label: label.replace(' ', '\u00a0') }))} />;

export interface Dated<N extends RouteName> extends Read<AnswerOf<N>> { /** what `data` is the answer to: while the next one comes, that may be what was asked before */ of: Ask<N> | null }
/** Something that's asked for by the day, and so has another address each morning. What came last by the name of `as` is shown until today's has, and for as long as
 *  there's no connection. With `hold`, so is what was there before `as` changed, for as long as it takes. */
export function useDated<N extends RouteName>(name: N, as: string, ask: Ask<N> | null, hold = false): Dated<N> {
  const key = JSON.stringify(ask), now = useRoute(name, ask), [old, set] = useState<{ as: string; ask: Ask<N> } | null>(null), last = useRef<{ data: AnswerOf<N>; of: Ask<N> } | null>(null), mine = old?.as === as && JSON.stringify(old.ask) !== key ? old.ask : null;
  useEffect(() => { let on = true; if (ask) kept.get<Ask<N>>(`fit ${as}`).then((a) => { if (on && a) set({ as, ask: a }); }, () => {}); return () => { on = false; }; }, [as, !ask]);
  // (never asked again by itself: today's is on its way)
  const was = useRoute(name, ask && now.data === undefined ? mine : null, { fresh: Infinity }), own = now.data !== undefined;
  useEffect(() => { if (ask && own && !now.stale) kept.set(`fit ${as}`, ask).catch(() => {}); }, [key, own, now.stale]);
  const data = now.data ?? was.data; if (data !== undefined) last.current = { data, of: own ? ask! : mine! };
  const held = data === undefined && hold && !now.error ? last.current : null;
  return { data: data ?? held?.data, of: own ? ask : data !== undefined ? mine : held?.of ?? null, error: now.error, waiting: data === undefined && !held && (now.waiting || was.waiting), stale: own ? now.stale : true, at: own ? now.at : was.at, refresh: now.refresh };
}
/** How it's going, over one of the four lengths. A year of it is what Every day, Training and Engine are drawn from too. */
export function useGoing(sport: Ridden | 'all' | null, over: Length, hold = false) { const { today } = useNow(); return useDated('fitness.progress', `progress ${sport} ${over}`, sport && { query: { sport, ...spanOf(over, today) } }, hold); }
/** All-time bests in each of the three that have any, and so which of them there's anything to say of. */
export function useSports() {
  const ride = useRoute('fitness.records', { query: { sport: 'ride', since: 'all' } }), run = useRoute('fitness.records', { query: { sport: 'run', since: 'all' } }), swim = useRoute('fitness.records', { query: { sport: 'swim', since: 'all' } }), by = { ride, run, swim }, all = [ride, run, swim];
  const had = { ride: ride.data, run: run.data, swim: swim.data }, missing = all.filter((x) => x.data === undefined);
  return { by, sports: sportsOf(had), first: firstSport(had), waiting: missing.some((x) => x.waiting), error: missing.find((x) => x.error)?.error ?? null, refresh: () => { for (const x of missing) void x.refresh(); } };
}

/** One part of a page, by itself: it can be waiting, or not be there, without the rest of the page having to say so. */
export function Part<T>({ of, what, lines = 2, children }: { of: Read<T>; /** "Your nights" */ what: string; lines?: number; children: (data: T) => ComponentChildren }) {
  if (of.data !== undefined) return <>{children(of.data)}</>; if (!of.error || of.waiting) return <Waiting lines={lines} label={`Opening ${what.charAt(0).toLowerCase()}${what.slice(1)}`} />;
  return online.value ? <Line spread><Text size={2} tone="mut">{`${what} couldn’t be opened. ${of.error.message}`}</Text><Button kind="plain" onClick={() => { void of.refresh(); }}>Try again</Button></Line> : <Text size={2} tone="mut">{`${what} will be here once you’ve been online.`}</Text>;
}
