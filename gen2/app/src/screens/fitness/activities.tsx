// Everything they've done, a week at a time, newest first: found by sport, by year or by name, and joined by what's still on this device.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { Arrows, Button, Empty, Field, Figure, Figures, Grid, Hidden, Label, Menu, Row, Rows, Select, Sheet, Stack, Text, Tile, Waiting, say } from '@inflite/ui';
import { ListBeside } from '@inflite/ui/more/effort.tsx'; import type { AnswerOf, FitBrief } from '@inflite/contract';
import { failed, load, me, online } from '../../data.ts'; import { go, useTitle, type ScreenProps } from '../../router.ts';
import { isOpen } from '../../parts/item.tsx'; import { useNow } from '../../parts/now.ts'; import { useSettled } from '../../parts/pick.tsx';
import { again as tryAgain, copyOf, letGo, saving, type Saving } from '../../parts/rides.ts'; import { Failed, More, NoMatch, Older } from '../../parts/state.tsx'; import { dayAt } from '../../parts/words.ts';
import { AddByHand, AddFiles } from './add.tsx'; import { asNow, byHandHere, remember, useDone, useServices, useSettings, useShared, type Filter } from './asked.ts';
import { foundSaid, hrefTo, isSport, latelyOf, rowSaid, sportOptions, weeksOf, yearOf, yearsFrom } from './done.ts'; import { Mark } from '../../parts/fit/mark.tsx'; import { Top } from './top.tsx';
import { SheetIs } from '../../parts/sheet-is.tsx';

type Got = AnswerOf<'fitness.activities'>;
export default function Activities({ query }: ScreenProps) {
  useTitle('Activities'); const { today, zone } = useNow(), sport = isSport(query.sport) ? query.sport : 'all', year = /^\d{4}$/.test(query.year ?? '') ? query.year! : 'all', [q, type] = useState(query.q ?? ''), asked = useSettled(q.trim(), 300), [adding, add] = useState<'files' | 'hand' | null>(null);
  const to = (x: { sport?: string; year?: string; q?: string }) => { const all = { sport, year, q: asked, ...x }, s = new URLSearchParams(); for (const k of ['sport', 'year', 'q'] as const) if (all[k] && all[k] !== 'all') s.set(k, all[k]); go(`/fitness/activities${s.size ? `?${s}` : ''}`, { replace: true, still: true }); };
  // (kept in the address, so that Back from one of them finds the same list)
  useEffect(() => { if (asked !== (query.q ?? '')) to({}); }, [asked]); useEffect(() => { if (asked !== (query.q ?? '')) type(query.q ?? ''); }, [query.q]);
  const f: Filter = { ...(sport === 'all' ? {} : { sport }), ...(year === 'all' ? {} : yearOf(year)), ...(asked ? { q: asked } : {}) }, key = JSON.stringify(f), narrowed = key !== '{}';
  const fit = useSettings(), first = useDone(f, undefined, online.value), base = useDone({}), shared = useShared(), [more, set] = useState<{ key: string; pages: number; got: Record<number, Got> }>({ key, pages: 0, got: {} }), at = more.key === key ? more : { key, pages: 0, got: {} };
  // (what they asked for before stays till this comes, but not once it couldn't)
  const got = first.error && !first.at ? undefined : first.data;
  // (with no connection, what's on this device is looked through here)
  const here = got === undefined && !first.waiting && narrowed && first.error?.code === 'offline' && base.data ? asNow(base.data.activities).filter((b) => (sport === 'all' || b.sport === sport) && (year === 'all' || b.day.startsWith(year)) && asked.toLowerCase().split(/\s+/).every((w) => b.title.toLowerCase().includes(w))) : null;
  const pages = Array.from({ length: at.pages }, (_, i) => at.got[i + 1]), last = pages.length ? pages.at(-1) : got, next = here ? null : last ? last.next : pages.length ? 'more' : null, onPage = (n: number, got: Got | null) => set((m) => { const was = m.key === key ? m : { key, pages: 0, got: {} }, { [n]: _, ...rest } = was.got; return { ...was, got: got ? { ...rest, [n]: got } : rest }; });
  const all = useMemo(() => { const ids = new Set<string>(); return (here ?? [got, ...pages].flatMap((p) => p?.activities ?? [])).filter((b) => !ids.has(b.id) && !!ids.add(b.id)); }, [got, more, key, here?.length]); useEffect(() => remember(all), [all]);
  const now = asNow(all), weeks = useMemo(() => weeksOf(now, today, !!next), [now, today, next]), ids = new Set(now.map((b) => b.id)), sending = narrowed ? [] : saving.value.filter((s) => !s.item || !ids.has(s.item)), hand = narrowed ? [] : byHandHere().filter((b) => !ids.has(b.id)), late = !asked && year === 'all' && !at.pages && got ? latelyOf(now, today, !!next) : null, none = !now.length && !sending.length && !hand.length;
  const years = yearsFrom(fit.data?.first, today); if (year !== 'all' && !years.includes(year)) years.push(year); const busy = (at.pages > Object.keys(at.got).length && online.value);
  const row = (b: FitBrief) => { const s = rowSaid(b, today, zone), rec = b.records[0]; return <Row key={b.id} wrap={!!rec || shared.has(b.id)} lead={<Mark of={b} />} title={b.title} detail={[s.detail, shared.has(b.id) && 'shared', rec && `${rec.charAt(0).toLowerCase()}${rec.slice(1)}`].filter(Boolean).join(', ')} end={s.end} href={hrefTo(b.id)} on={isOpen(hrefTo(b.id))} />; };
  // (the arrows go from the box to the first of them)
  return <Stack gap={5}>
    <Top detail="Everything you’ve done" end={<Menu glyph="plus" label="Add" items={[{ label: 'A file', glyph: 'file', onPick: () => add('files') }, { label: 'Something you didn’t record', glyph: 'edit', onPick: () => add('hand') }]} />} />
    <Arrows><ListBeside top={<Stack gap={5}>{(!none || narrowed || first.waiting) && <Stack gap={2}><Field label="Find one by its name" hideLabel type="search" placeholder="Find one by its name" value={q} onInput={type} /><Grid min="small"><Select label="Sport" hideLabel value={sport} options={sportOptions} onChange={(v) => to({ sport: v })} /><Select label="Year" hideLabel value={year} options={[{ value: 'all', label: 'Every year' }, ...years.map((y) => ({ value: y, label: y }))]} onChange={(v) => to({ year: v })} /></Grid></Stack>}
    <Hidden live>{got && narrowed && !first.stale ? foundSaid(got.count, sport) : ''}</Hidden>
    {!!fit.data?.waiting && <Bringing n={fit.data.waiting} />}
    {sending.length > 0 && <div><Label>Waiting to send</Label><Rows>{sending.map((s) => <Sending key={s.id} of={s} zone={zone} today={today} />)}</Rows></div>}
    {hand.length > 0 && <div><Label>Not in InFlite yet</Label><Rows>{hand.map((b) => row({ ...b, day: dayAt(zone, b.starts) }))}</Rows></div>}</Stack>}
      side={late && <div><Label>The last four weeks</Label><Stack gap={2}>{late.figures.length > 0 && <Figures>{late.figures.map(([v, n], i) => <Figure key={n} value={v} main={!i}>{n}</Figure>)}</Figures>}<Text size={2} tone="mut">{late.said}</Text></Stack></div>}><Stack gap={4}>
    {first.error && got && first.error.code !== 'offline' && <Older of={first} />}{here && <Text size={2} tone="mut">There’s no connection, so this is only what’s on this device.</Text>}
    {first.waiting && !here ? <Waiting lines={8} label="Opening your activities" /> : got === undefined && !here ? first.error && <Failed error={first.error} what="Your activities" onRetry={() => { void first.refresh(); }} />
      : none ? narrowed ? asked ? <NoMatch words={asked} action={<Button onClick={() => { type(''); to({ q: '', sport: 'all', year: 'all' }); }}>Show everything</Button>} /> : <Empty title={`${foundSaid(0, sport)}${year === 'all' ? '' : ` in ${year}`}`} action={<Button onClick={() => to({ sport: 'all', year: 'all' })}>Show everything</Button>} /> : null
      : <Stack gap={4}>{weeks.map((w) => <div key={w.from}><Label end={w.total && <Text as="span" size={2} tone="mut" num>{w.total}</Text>}>{w.name}</Label><Rows>{w.all.map(row)}</Rows></div>)}</Stack>}
    {at.pages > 0 && got?.next && <Page key={key} f={f} cursor={got.next} left={at.pages} n={1} onPage={onPage} />}
    {!here && now.length > 0 && <More next={next} busy={busy} onMore={() => set({ ...at, pages: at.pages + 1 })} />}{at.pages > 0 && busy === false && at.pages > Object.keys(at.got).length && <Text size={2} tone="mut" live>Older ones need a connection the first time.</Text>}
    </Stack></ListBeside></Arrows>{none && !narrowed && got !== undefined && <Nothing onFile={() => add('files')} />}{adding === 'files' && <AddFiles onClose={() => add(null)} />}{adding === 'hand' && <AddByHand onClose={() => add(null)} />}
  </Stack>;
}
/** Each page asks for its own, and is kept for when there's no connection. */
function Page({ f, cursor, left, n, onPage }: { f: Filter; cursor: string; left: number; n: number; onPage: (n: number, got: Got | null) => void }) {
  const { data } = useDone(f, cursor, true); useEffect(() => { onPage(n, data ?? null); }, [data]); useEffect(() => () => onPage(n, null), []);
  return left > 1 && data?.next ? <Page f={f} cursor={data.next} left={left - 1} n={n + 1} onPage={onPage} /> : null;
}
function Bringing({ n }: { n: number }) { const on = useServices(true)?.on.filter((c) => c.state === 'on') ?? []; return <Text size={2} tone="mut" live>{`Bringing in ${n.toLocaleString('en-GB')} more${on.length === 1 ? ` from ${on[0]!.name}` : ''}`}</Text>; }
/** The first thing anyone sees here. */
function Nothing({ onFile }: { onFile: () => void }) {
  const s = useServices(true), on = s?.on ?? [], off = s?.off.slice(0, 2) ?? [];
  return <Empty title="Nothing here yet" action={<Stack gap={2}>{off.map((c, i) => <Button key={c.id} wide kind={!i && !on.length ? 'go' : undefined} href="/fitness/sources">{`Connect ${c.name}`}</Button>)}<Button wide glyph="file" onClick={onFile}>Add a file</Button><Button wide glyph="record" href="/fitness/record">Record one</Button></Stack>}>{on.length ? `What you do comes here from ${on.map((c) => c.name).join(' and ')}, soon after you’ve finished.` : me.value?.role === 'guest' ? 'What you ride, run and swim is kept here.' : 'What you ride, run and swim comes here by itself from a watch or a bike computer.'}</Empty>;
}
/** Finished here, and not in InFlite. It opens as any other does; a file isn't known for what it is until InFlite has read it. */
function Sending({ of: s, zone, today }: { of: Saving; zone: string; today: string }) {
  const [asking, ask] = useState(false), b = { day: dayAt(zone, s.start), starts: new Date(s.start).toISOString(), minutes: s.minutes, load: 0 }, copy = async () => { try { const f = await copyOf(s.id), { giveAway } = await load(() => import('../../parts/fit/picture.ts')); if (f) await giveAway(f, s.name); else say('That isn’t on this device any more'); } catch (e) { say(failed(e).message); } }, over = async () => { ask(false); try { await letGo(s.id); say(`“${s.name}” is gone`); } catch (e) { say(failed(e).message); } };
  return <><Row wrap={!!s.say} lead={<Tile glyph={s.item ? 'fitness' : 'file'} />} title={s.name} detail={s.say ?? (s.item ? rowSaid(b, today, zone).detail : 'A file you added')} href={s.item ? hrefTo(s.item) : undefined} on={!!s.item && isOpen(hrefTo(s.item))} end={s.say ? <><Button label={`Try again: ${s.name}`} onClick={() => { void tryAgain(s.id); }}>Try again</Button><Menu label={`More for ${s.name}`} items={[{ label: 'Download it', glyph: 'down', onPick: () => { void copy(); } }, { label: 'Throw it away', glyph: 'bin', onPick: () => ask(true) }]} /></> : online.value && 'Sending'} />
    {asking && <Sheet title="Throw it away?" onClose={() => ask(false)} footer={<><Button onClick={() => { void copy(); }}>Download it first</Button><Button kind="bad" onClick={() => { void over(); }}>Throw it away</Button></>}><SheetIs a="q" /><Text>{`“${s.name}” isn’t in InFlite, so this may be the only copy of it. Once it’s gone it can’t be put back.`}</Text></Sheet>}</>;
}
