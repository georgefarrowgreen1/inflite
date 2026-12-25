// What the screens of what's been done ask InFlite for, in one place, and what this device knows of it before InFlite has answered.
import { useMemo } from 'preact/hooks';
import type { FitBrief, Item, Sport } from '@inflite/contract';
import { changes, items, me, refresh, useRoute } from '../../data.ts';
import { offeredTo } from '../../parts/getting-in.ts'; import { trainers } from './week.ts';

/** The first of them, and each page after that. */
export const PAGE = 100;
export interface Filter { sport?: Sport; from?: string; to?: string; q?: string }
export const useDone = (f: Filter, cursor?: string, hold = false) => useRoute('fitness.activities', { query: { ...f, limit: PAGE, ...(cursor ? { cursor } : {}) } as never }, { keep: !f.q, hold });
export const useOne = (id: string) => useRoute('fitness.activity', { params: { id } });
export const useSettings = () => useRoute('fitness.get', {}, { fresh: 60e3 });
/** Those of theirs that a space can see. */
export function useShared(): Set<string> { const r = useRoute('share.list', { query: { limit: 100 } }, { fresh: 60e3 }); return useMemo(() => new Set(r.data?.outings.filter((o) => o.mine).map((o) => o.id)), [r.data]); }
/** The services that training comes from: what's on, and what could be. Null until it's known. */
export function useServices(want: boolean) { const r = useRoute('connections.list', want ? {} : null, { fresh: 60e3 }); return r.data ? trainers(offeredTo(r.data.connections, me.value?.role)) : null; }
/** What's changed with one is changed in every list, week and total. */
export const again = () => refresh((n, service) => service === 'core' && /^(fitness|plan|session|gear|share)\./.test(n));

/** The lines of those that have been in a list, so that one's own page has its name and figures at once. */
let whose = '', seen = new Map<string, FitBrief>();
const mine = () => { const who = me.peek()?.account ?? ''; if (who !== whose) { whose = who; seen = new Map(); } return seen; };
export const remember = (all: FitBrief[]): void => { const m = mine(); for (const b of all) m.set(b.id, b); };
export const lineOf = (id: string): FitBrief | undefined => mine().get(id);
/** Changed on this device since InFlite opened. Its own copy of one says what it is now: InFlite's lists and sums are a moment behind it. */
const touched = new Set<string>(); changes.subscribe((c) => { for (const id of c.keys()) touched.add(id); });
export interface Own { /** null: it's been removed */ item: ActivityItem | null; /** InFlite hasn't got it yet */ made: boolean }
type ActivityItem = Extract<Item, { type: 'activity' }>;
/** What this device knows of one that it's changed itself. */
export function ownOf(id: string): Own | undefined { const c = changes.value.get(id), i = c ? c.item : touched.has(id) ? items.now(id) : undefined; return i === undefined ? undefined : i === null ? { item: null, made: false } : i.type === 'activity' ? { item: i, made: !!c?.made } : undefined; }
/** Without what's been removed here, and by the names they've been given here. */
export const asNow = (all: FitBrief[]): FitBrief[] => !changes.value.size && !touched.size ? all : all.flatMap((b) => { const x = ownOf(b.id); return !x ? [b] : x.item ? [{ ...b, title: x.item.title, sport: x.item.data.sport, indoor: x.item.data.indoor ?? b.indoor }] : []; });
/** Written in by hand on this device, and not in InFlite yet. */
export const byHandHere = (): FitBrief[] => [...changes.value.values()].flatMap(({ item, made }) => made && item?.type === 'activity' && item.starts && !item.data.planned ? [{ id: item.id, title: item.title, sport: item.data.sport, starts: item.starts, day: '', minutes: Math.round(item.data.minutes ?? 0), distance: item.data.distance, load: 0, how: 'time' as const, indoor: !!item.data.indoor, from: [], records: [], recorded: false }] : []);
