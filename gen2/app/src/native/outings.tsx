// Everything they've done, for the app to draw. It asks for what the web's own page does (../screens/fitness/activities.tsx), keeps what's looked for in the address as that does, and opens its sheets.
import { useEffect, useState } from 'preact/hooks';
import { say as pass } from '@inflite/ui';
import type { AnswerOf } from '@inflite/contract';
import { load, me, online } from '../data.ts';
import { useNow } from '../parts/now.ts';
import { useSettled } from '../parts/pick.tsx';
import { again as tryAgain, copyOf, letGo, saving } from '../parts/rides.ts';
import { dayAt } from '../parts/words.ts';
import { go } from '../router.ts';
import { AddByHand, AddFiles } from '../screens/fitness/add.tsx';
import { asNow, byHandHere, remember, useDone, useServices, useSettings, useShared, type Filter } from '../screens/fitness/asked.ts';
import { isSport, rowSaid, yearOf, yearsFrom } from '../screens/fitness/done.ts';
import { useFitnessHome } from '../screens/fitness/reads.ts';
import { older } from './bits.ts';
import { whole } from './here.ts';
import type { Maker, MakerProps } from './made.ts';
import { useBlocks } from './outing-blocks.ts';
import { monthsOf, outingsPaper } from './outings-paper.ts';
import { AGAIN, lost } from './page-bits.ts';
import { Not, sheet, tried, usePages, usePaper, useShellSaid } from './wires.tsx';

const KNOWN = ['sport', 'year', 'q'], STEP = 3;
const Outings: Maker = (p) => { const { is, error } = useFitnessHome(), odd = !me.value || !whole() && Object.keys(p.query).some((k) => !KNOWN.includes(k)); return odd || is === 'older' || !is && error ? <Not say={p.say} wait={false} /> : !is ? <Not say={p.say} wait /> : <Whole {...p} />; };
export default Outings;
function Whole({ at, query, say }: MakerProps) {
  const clock = useNow(), { today, zone } = clock, sport = isSport(query.sport) ? query.sport : 'all', year = /^\d{4}$/.test(query.year ?? '') ? query.year! : 'all', [q, type] = useState(query.q ?? ''), asked = useSettled(q.trim(), 300), [finding, find] = useState(false), shell = useShellSaid(at);
  const to = (x: { sport?: string; year?: string; q?: string }) => { const all = { sport, year, q: asked, ...x }, s = new URLSearchParams(); for (const k of ['sport', 'year', 'q'] as const) if (all[k] && all[k] !== 'all') s.set(k, all[k]); go(`${at}${s.size ? `?${s}` : ''}`, { replace: true, still: true }); };
  useEffect(() => { if (asked !== (query.q ?? '')) to({}); }, [asked]); useEffect(() => { if (asked !== (query.q ?? '')) type(query.q ?? ''); }, [query.q]);
  const f: Filter = { ...(sport === 'all' ? {} : { sport }), ...(year === 'all' ? {} : yearOf(year)), ...(asked ? { q: asked } : {}) }, key = JSON.stringify(f), narrowed = key !== '{}', fit = useSettings(), first = useDone(f, undefined, online.value), base = useDone({}), shared = useShared(), services = useServices(true), pages = usePages<AnswerOf<'fitness.activities'>>(first.data?.next, (x) => x.next, (cursor) => useDone(f, cursor, true), key), [open, show] = useState({ key, most: STEP }), most = open.key === key ? open.most : STEP, [start, begin] = useState<{ key: string; month: string } | null>(null);
  const got = first.error && !first.at ? undefined : first.data, words = asked.toLowerCase().split(/\s+/), here = got === undefined && !first.waiting && narrowed && first.error?.code === 'offline' && base.data ? base.data.activities.filter((b) => (sport === 'all' || b.sport === sport) && (year === 'all' || b.day.startsWith(year)) && words.every((w) => b.title.toLowerCase().includes(w))) : null;
  const ids = new Set<string>(), all = asNow((here ?? [got, ...pages.pages].flatMap((p) => p?.activities ?? [])).filter((b) => !ids.has(b.id) && !!ids.add(b.id))), more = !here && pages.more, every = monthsOf(all, more), since = start?.key === key ? Math.max(0, every.findIndex((m) => m.key === start.month)) : 0, months = since ? every.slice(since) : every, last = all.at(-1)?.id; useEffect(() => remember(all), [last, all.length]);
  // (a month's only shown once there's all of it, unless it's the first)
  const short = more && !pages.busy && !pages.error && months.length <= most; useEffect(() => { if (short) pages.on(); }, [short, all.length]);
  const blocks = useBlocks(months.slice(0, most).flatMap((m) => m.all), today), years = yearsFrom(fit.data?.first, today); if (year !== 'all' && !years.includes(year)) years.push(year);
  const sending = narrowed ? [] : saving.value.filter((s) => !s.item || !ids.has(s.item)), hand = narrowed ? [] : byHandHere().filter((b) => !ids.has(b.id)).map((b) => ({ ...b, day: dayAt(zone, b.starts) })), waiting = fit.data?.waiting ?? 0, fromOne = services?.on.filter((c) => c.state === 'on') ?? [];
  const copy = (id: string, name: string) => async () => { const file = await copyOf(id), { giveAway } = await load(() => import('../parts/fit/picture.ts')); if (file) await giveAway(file, name); else pass('That isn’t on this device any more'); };
  const everything = () => { find(false); type(''); to({ q: '', sport: 'all', year: 'all' }); }, paper = got === undefined && !here ? first.error && !first.waiting && !sending.length && !hand.length ? lost('Your activities', first.error, online.value, { up: { href: '/fitness', label: 'Fitness' } }) : first.waiting ? undefined : null : outingsPaper({
    opens: whole(), ...(since ? { back: true } : {}),    months, most: Math.max(1, Math.min(most, more && months.length > 1 ? months.length - 1 : months.length)), more, busy: pages.busy, stuck: pages.error && (online.value ? pages.error : 'Older ones need a connection the first time.'), finding, sport, year, years, q: asked, typed: q, ...(got && narrowed && !first.stale ? { count: got.count } : {}), here: !!here, shared, blocks,
    sending: sending.map((s) => ({ id: s.id, name: s.name, item: s.item, say: s.say, detail: s.item ? rowSaid({ day: dayAt(zone, s.start), starts: new Date(s.start).toISOString(), minutes: s.minutes, load: 0 }, today, zone).detail : 'A file you added' })), hand, bringing: waiting ? `Bringing in ${waiting.toLocaleString('en-GB')} more${fromOne.length === 1 ? ` from ${fromOne[0]!.name}` : ''}` : '',
    from: services?.on.map((c) => c.name) ?? [], offers: services?.off.slice(0, 2).map((c) => c.name) ?? [], guest: me.value?.role === 'guest', online: online.value, today, zone, notes: [...shell, ...(got ? older(first, online.value, clock) : [])], at,
  });
  usePaper(say, paper, {
    [AGAIN]: () => first.refresh(), look: () => finding || narrowed ? everything() : find(true), all: everything, find: (v = '') => type(v), sport: (v) => to({ sport: v ?? 'all' }), year: (v) => to({ year: v ?? 'all' }),
    more: () => { if (pages.error) pages.on(); else if (!pages.busy) show({ key, most: Math.min(most, months.length) + STEP }); }, newest: () => { begin(null); show({ key, most: STEP }); }, ...Object.fromEntries(every.map((m) => [`rest:${m.key}`, () => { begin({ key, month: m.key }); show({ key, most: STEP }); }])), files: () => sheet((shut) => <AddFiles onClose={shut} />), hand: () => sheet((shut) => <AddByHand onClose={shut} />),
    ...Object.fromEntries(sending.flatMap((s) => [[`again:${s.id}`, () => tried(() => tryAgain(s.id))], [`copy:${s.id}`, () => tried(copy(s.id, s.name))], [`drop:${s.id}`, () => tried(async () => { await letGo(s.id); pass(`“${s.name}” is gone`); })]])),
  }); return pages.draws;
}
