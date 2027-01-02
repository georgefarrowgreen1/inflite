// One race: its course, its day and how to pace it, beside the list, at /fitness/races/:id. Once it's been, how it went.
import type { ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Button, Card, Detail, Empty, Figure, Figures, Fold, Label, Level, Line, Sheet, Stack, Text, Waiting, WindStrip, type MenuItem } from '@inflite/ui';
import type { Race } from '@inflite/contract'; import type { RouteWay } from '@inflite/fit/route/route.ts';
import { load, online } from '../../data.ts'; import { Trouble, useDoing } from '../../parts/doing.tsx'; import { useNow } from '../../parts/now.ts'; import { LEVELS } from '../../parts/sky.ts'; import { Failed, Gone, NeedsConnection, Older } from '../../parts/state.tsx'; import { addDays, cap, dateName, dayName, daysFrom, degrees, distance, height, speed } from '../../parts/words.ts';
import { go, useTitle, type ScreenProps } from '../../router.ts';
import { askedOf, bestBefore, eachSaid, forecastable, likeliest, quickerSaid, timeSaid, wentSaid, whenSaid, type Paced } from './race.ts'; import { mine, removeRace, useCourse, usePacing, useRace, useRaces, useThatDay, useTheDay } from './race-reads.ts'; import { RaceSheet, ResultSheet } from './race-sheets.tsx'; import { NotYet, kindName } from './races.tsx';
import type { PacingProps } from './pacing.tsx'; import { comesInto, lightSaid, lookAt, windSaid } from './routes/start.ts'; import { WayClimbs, WayLand, WayMap, useAlong, type Along } from './routes/shown.tsx';
import { SheetIs } from '../../parts/sheet-is.tsx';

const LIST = '/fitness/races', One: ComponentType<ScreenProps> | null = ({ params }) => {
  const id = params.id!, r = useRace(id); useTitle(r.data?.race.name); if (!mine()) return <NotYet />; if (r.error?.code === 'not_found') return <Gone what="That race" href={LIST} back="Your races" />;
  if (!r.data) return r.error && !r.waiting ? <Failed error={r.error} what="This race" onRetry={() => { void r.refresh(); }} /> : <Stack gap={4}><Waiting lines={2} label="Opening the race" /><Waiting lines={6} label="Loading its course" /></Stack>;
  return <><Older of={r} /><Whole key={id} race={r.data.race} /></>;
};
export default One;

type Open = '' | 'change' | 'course' | 'result' | 'remove';
function Whole({ race: r }: { race: Race }) {
  const { zone, today, now } = useNow(), [open, set] = useState<Open>(''), shut = () => set(''), pacing = usePacing(r), { way, route, gone, waiting } = useCourse(r, pacing.paced), past = r.day < today || !!r.result, doing = useDoing(), off = !online.value;
  // (the same evening, when they'd be home: how it went is asked, and its pacing's still there, but how it went has the one lime button)
  const over = past || r.day === today && !!r.starts && now > Date.parse(r.starts) + (pacing.paced?.secs ?? r.target ?? 4 * 3600) * 1000;
  const remove = async () => { const x = await doing.run(() => removeRace(r)); if (x.ok) go(LIST, { replace: true }); };
  // (what it leaves in the diary can be put back from there; with nothing there, it's gone for good, so it's asked)
  const menu: MenuItem[] = off ? [] : [{ label: 'Change it', glyph: 'edit', onPick: () => set('change') }, { label: way ? 'Change its course' : 'Choose its course', glyph: 'route', onPick: () => set('course') }, ...(past || r.day === today ? [{ label: r.result ? 'Change how it went' : 'Say how it went', glyph: 'clock' as const, onPick: () => set('result') }] : []), { label: 'Remove', glyph: 'bin', onPick: () => { if (r.item) void remove(); else set('remove'); } }];
  const figures = <Figures>{r.result ? <Figure main value={timeSaid(r.result.seconds)}>your time</Figure> : over ? null : <Figure main value={r.day === today ? 'Today' : daysFrom(today, r.day)}>{r.day === today ? 'go well' : daysFrom(today, r.day) === 1 ? 'day to go' : 'days to go'}</Figure>}{way && <Figure value={distance(way.distance)}>distance</Figure>}{way && way.climb !== null && <Figure value={height(way.climb)}>climbing</Figure>}{r.target ? <Figure value={timeSaid(r.target)}>{past ? 'you were after' : 'you’re after'}</Figure> : null}{r.kind === 'run' && way && (r.result || r.target) ? <Figure value={eachSaid(r.result?.seconds ?? r.target!, way.distance)}>on average</Figure> : null}</Figures>;
  return <><Detail title={r.name} lead={`${whenSaid(r, zone, today)}. ${kindName(r.kind)}.`} more={menu}><Stack gap={5}>{(r.result || !over || way) && figures}<Trouble of={doing.error} />{off && <NeedsConnection>Changing a race needs a connection.</NeedsConnection>}
    {!r.item && !past && <Text size={2} tone="mut">It’s been taken out of your diary. Change its day to put it back.</Text>}
    {over && <Went race={r} paced={pacing.paced} metres={way?.distance} onSay={() => set('result')} />}
    {waiting ? <Waiting lines={4} label="Loading its course" /> : way ? <Coursed race={r} way={way} past={past} over={over} title={route?.title} href={route ? `/fitness/routes/${encodeURIComponent(route.id)}` : undefined} gone={gone} onChange={() => set('change')} />
      : <>{!past ? <Empty title={gone ? 'Its route isn’t here any more' : 'No course yet'} action={<Button kind={over ? undefined : 'go'} disabled={off} onClick={() => set('course')}>Choose its course</Button>}>{r.kind === 'run' ? 'With one, you see its hills and the wind on the day. Without one it’s still a day your plan builds for.' : 'With one, InFlite works out how to pace it, and the wind on the day. Without one it’s still a day your plan builds for.'}</Empty> : pacing.paced && <Paced_ race={r} />}</>}</Stack></Detail>
    {(open === 'change' || open === 'course') && <RaceSheet race={r} pick={open === 'course'} onClose={shut} onDone={shut} />}{open === 'result' && <ResultSheet race={r} paced={pacing.paced} metres={way?.distance} onClose={shut} />}
    {open === 'remove' && <Sheet title="Remove this race?" onClose={shut} footer={<><Button onClick={shut}>Keep it</Button><Button kind="bad" disabled={!!doing.busy} onClick={() => { shut(); void remove(); }}>Remove it</Button></>}><SheetIs a="q" /><Text>{`“${r.name}”${pacing.paced ? ', its pacing' : ''}${r.result ? ' and your time' : ''} can’t be got back. What you recorded that day stays.`}</Text></Sheet>}</>;
}
/** Where it goes, what the day's like, and how to ride it. A finger along any of its charts moves the spot on the map. */
function Coursed({ race: r, way, past, over, title, href, gone, onChange }: { race: Race; way: RouteWay; past: boolean; over: boolean; title?: string; href?: string; gone: boolean; onChange: () => void }) {
  const of = useAlong(way), rides = r.kind !== 'run', [open, set] = useState(false), up = of.land?.climbs.length ?? 0, day = useLook(r, way), wind = !past && day.l?.known ? day.l.parts : [];
  return <>{past && rides && <Paced_ race={r} of={of} />}<section><Label end={href && <Button kind="plain" href={href}>Open it</Button>}>{title ?? 'Its course'}</Label><Stack gap={3}><WayMap of={of} />{gone && <Text size={2} tone="mut">The route it had has been removed. This is the course as it was when it was paced.</Text>}
    <WayLand of={of} />{wind.length > 0 && <WindStrip parts={wind} summary={windSaid(wind)} />}{up > 0 && <Fold label={up === 1 ? 'Its climb' : `Its ${up} climbs`} open={open} onToggle={set}><WayClimbs of={of} /></Fold>}</Stack></section>
    {!past && <TheDay race={r} of={day} onSay={onChange} />}{!past && rides && <Paced_ race={r} of={of} over={over} />}</>;
}
/** The pacing comes when it's wanted: most of it is only for somebody with a course. */
function Paced_(p: PacingProps) {
  const [Pacing, set] = useState<ComponentType<PacingProps> | null>(null), [failed, fail] = useState(false), [tries, again] = useState(0); useEffect(() => { let on = true; fail(false); void load.quietly(() => import('./pacing.tsx')).then((m) => { if (on && m.Pacing) set(() => m.Pacing); }, () => { if (on) fail(true); }); return () => { on = false; }; }, [tries]);
  return Pacing ? <Pacing {...p} /> : failed ? <section><Label>Pacing</Label><Stack gap={2}><Text tone="mut">Pacing couldn’t be opened. Check your connection.</Text><Line><Button onClick={() => again(tries + 1)}>Try again</Button></Line></Stack></section> : <Waiting lines={4} label="Opening its pacing" />;
}

/* ---- the day itself ---- */
/** The day as it'd be for them, from when they start until they'd be done. */
function useLook(r: Race, way: RouteWay) {
  const { today } = useNow(), { paced } = usePacing(r), seconds = paced?.secs ?? r.target, d = useTheDay(r, way, today), ride = d.riding(seconds ? seconds / 60 : undefined), at = r.starts ? Date.parse(r.starts) : null; return { ...d, today, ride, l: ride && at !== null && d.is === 'yes' ? lookAt(ride, at) : null };
}
function TheDay({ race: r, of: { read, is, ride, l, today }, onSay }: { race: Race; of: ReturnType<typeof useLook>; onSay: () => void }) {
  const a = read.data, from = addDays(r.day, -6), say = !r.starts && <Line><Button onClick={onSay} disabled={!online.value}>Say when you start</Button></Line>, [low, high] = l?.temps?.map((t) => degrees(t)) ?? [], light = l && ride && lightSaid(ride, l);
  return <section><Label>The day</Label><Stack gap={3}>{!forecastable(r.day, today) ? <><Text>{`The forecast comes in on ${dayName(from, today)}, with the wind along the course.`}</Text>{say}</>
    : is === 'waiting' ? <Waiting lines={3} label="Looking at the weather" /> : is === 'failed' ? <><Text>{online.value ? 'The weather couldn’t be looked at just now.' : 'The weather needs a connection.'}</Text>{online.value && <Line><Button onClick={() => { void read.refresh(); }}>Try again</Button></Line>}</>
    : !a || is === 'none' ? <Text>{a && r.day > a.until ? `There’s no forecast for it until ${dateName(comesInto(r.day, today, a.until), today)}.` : 'There’s no forecast for that day.'}</Text>
    : !r.starts ? <><Text>There’s a forecast. Say when you start, and the wind along the course is worked out for then.</Text>{say}</>
    : !l?.known || !low || !high ? <Text>There’s no forecast for all of it at that time.</Text>
    : <><Older of={read} /><Text strong>{[`${cap(l.rain)}, ${low === high ? low : `${low} to ${high}`}.`, windSaid(l.parts), l.gust >= 45 && `Gusts of ${speed(l.gust)}.`].filter(Boolean).join(' ')}</Text>{light && <Text>{light}</Text>}
        {l.warnings.map((w) => <Line key={w.id} gap={2}><Level of={w.level}>{LEVELS[w.level].name}</Level><Text as="span">{`${w.title}. ${LEVELS[w.level].means}`}</Text></Line>)}<Text size={1} tone="mut">{a.credit}</Text></>}</Stack></section>;
}

/* ---- how it went ---- */
function Went({ race: r, paced, metres, onSay }: { race: Race; paced: Paced | null; metres?: number; onSay: () => void }) {
  const { today } = useNow(), all = useRaces().data?.races, seen = useThatDay(r.result ? null : r.day).data?.activities, sure = seen && likeliest(r, seen, metres).sure, before = r.result && all && bestBefore(r, all), off = !online.value;
  if (!r.result) return <Card title={<Text as="span" size={5} strong>How did it go?</Text>} actions={<Button kind="go" disabled={off} onClick={onSay}>Say how it went</Button>}>{sure ? `“${sure.title}” looks like it. Your time can come from there.` : 'Put your time with it, and what you recorded if you did.'}</Card>;
  // (beside a recording it's said with what came of it, further down)
  const said = [r.kind !== 'run' && !(r.result.activity && paced && askedOf(paced)) ? wentSaid(r.result.seconds, paced) : '', before && `${quickerSaid(r.result.seconds, before.result!.seconds) === 'The same' ? 'The same as' : `${quickerSaid(r.result.seconds, before.result!.seconds)} than`} your best on this course before, on ${dateName(before.day, today)}.`].filter(Boolean);
  return said.length > 0 || r.result.activity ? <Stack gap={2}>{said.map((x) => <Text key={String(x)} strong>{x}</Text>)}{r.result.activity && <Line><Button href={`/fitness/activities/${encodeURIComponent(r.result.activity)}`}>Look at what you did</Button></Line>}</Stack> : null;
}
