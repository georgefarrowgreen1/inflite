// How your training's going, at /fitness/progress. One sentence says it; then the line it came from, with what's planned still to come; what stands
// out; every day; and beside them the ways on to power, records, training, the engine and a year, with nights and this year against the last.
import { useState } from 'preact/hooks';
import type { AnswerOf, YearReview } from '@inflite/contract';
import { Beside, Button, Card, Choice, Empty, Figure, Figures, HeatDays, Label, Line, ReadChart, Row, Rows, Stack, Text, Thing, useNarrow, type GlyphName } from '@inflite/ui';
import { me, useRoute } from '../../data.ts'; import { at } from '../../router.ts';
import { useNow } from '../../parts/now.ts'; import { Ready } from '../../parts/state.tsx'; import { addDays } from '../../parts/words.ts';
import { HowFar, Part, length, useDated, useGoing, useSports } from './going.tsx';
import { againstSaid, chartOf, doorsOf, heatOf, heatSaid, inForce, monthsAgainst, nightPoints, nightSaid, nightsKnown, raceSaid, spanOf, storyOf, tilesOf, type Got, type Length, type Measured } from './says.ts';
import { Top } from './top.tsx';

export default function Progress() {
  const { today } = useNow(), over = length.value, fit = useRoute('fitness.get', {}), got = useGoing('all', over, true), year = useGoing('all', '12m'), sports = useSports();
  // (what's shown may still be the length before this one, for as long as this one takes)
  const shown = got.of && 'query' in got.of ? (['6w', '3m', '6m', '12m'] as const).find((l) => spanOf(l, addDays(got.of!.query.to, -1)).from === got.of!.query.from) ?? over : over, doors = doorsOf({ got: got.data, records: sports.by[sports.sports[0] ?? 'ride'].data, today, sports: sports.sports });
  if (fit.data && !fit.data.count && !got.data?.days.length) return <Stack><Top on="progress" /><Empty title="Nothing to go on yet" action={<Line><Button kind="go" href="/fitness/sources">{me.value?.role === 'guest' ? 'Add files' : 'Connect a watch or an app'}</Button><Button href="/fitness/numbers">Your numbers</Button><Button href="/fitness/progress/heart">Heart</Button></Line>}>After a ride or a run or two, this says how your fitness is changing and what’s helping. Bring in what you’ve done already, and it can say so today.</Empty></Stack>;
  return <Stack><Top on="progress" /><Beside side={<>
    <div><Label>Look closer</Label><Rows>{doors.map((d) => <Row key={d.href} wrap title={d.title} detail={d.detail} href={d.href} on={isAt(d.href)} />)}</Rows></div>
    <Nights today={today} /><Against today={today} /></>}>
    <HowFar />
    <Ready of={got} what="Your progress" lines={6} empty={(g) => !g.days.length} none={<Empty title="Nothing in this time">{over === '12m' ? 'You haven’t recorded anything in the last year.' : 'Look further back to see what there is.'}</Empty>}>{(g) => <Going got={g} over={shown} today={today} race={fit.data?.race ?? null} />}</Ready>
    <EveryDay of={year} today={today} /></Beside></Stack>;
}
/** Which of the ways on is open beside this, whatever else its address says. */
function isAt(href: string): boolean { const w = at.value; if (!w.pane) return false; const [path] = w.path.split('?'), [to, asks] = href.split('?'); return to!.startsWith('/fitness/progress/year/') ? path!.startsWith('/fitness/progress/year/') : path === to && (w.pane.query.show === 'records') === !!asks; }

const TONES: Record<string, GlyphName> = { good: 'check', info: 'gauge', warn: 'alert', bad: 'alert' }, round = (n: number) => String(Math.round(n));
function Going({ got, over, today, race }: { got: Got; over: Length; today: string; race: { name: string; day: string } | null }) {
  const chart = chartOf({ ...got, today, race }), story = storyOf({ ...got, today, length: over }), there = raceSaid({ ...got, race, today }), tiles = tilesOf(got, today, over), heavy = inForce(got.numbers, 'weight', today), ftp = inForce(got.numbers, 'ftp', today);
  // (four are two and two on a phone, not three and one left over)
  const narrow = useNarrow(), rows = narrow && tiles.length === 4 ? [tiles.slice(0, 2), tiles.slice(2)] : [tiles];
  return <Stack gap={5}><Text size={5} strong live>{story}</Text>
    <div><Label>Fitness</Label><Card><Stack gap={3}><ReadChart key={`${over} ${chart.points.length}`} label="Your fitness, day by day" points={chart.points} summary={story} format={round} least={10} first={chart.first} ahead={chart.ahead} marks={chart.marks} table={{ head: ['Day', 'Fitness'] }} />
      <Text size={2} tone="mut">{there || 'Fitness counts everything you’ve done, with the last six weeks counting most.'}</Text></Stack></Card></div>
    <Stack gap={3}>{rows.map((row, i) => <Figures key={i}>{row.map((t) => <Figure key={t.label} value={t.value}>{t.label}</Figure>)}</Figures>)}
      {ftp && !heavy && <Line><Text size={2} tone="mut">Add your weight to see your power for it.</Text><Button kind="plain" href="/fitness/numbers">Your numbers</Button></Line>}</Stack>
    {got.says.length > 0 && <div><Label>What stands out</Label><Rows>{got.says.map((s) => <Thing key={s.title} wrap glyph={TONES[s.tone] ?? 'gauge'} title={s.title} detail={s.body} />)}</Rows></div>}</Stack>;
}
/** A year where there's room for one, and half of one where there isn't. */
function EveryDay({ of, today }: { of: ReturnType<typeof useGoing>; today: string }) {
  const narrow = useNarrow(), weeks = narrow ? 26 : 52;
  return <Part of={of} what="Every day" lines={3}>{(y) => { if (!y.days.length) return null; const h = heatOf(y.days, today, weeks); return <div><Label>Every day</Label><Card><Stack gap={3}><Text>{heatSaid(y.days, today, weeks)}</Text><HeatDays label={`Every day for ${weeks} weeks`} weeks={h.weeks} ticks={h.ticks} /></Stack></Card></div>; }}</Part>;
}

/* ---- nights ---- */
const NIGHTS = 42, hoursOf = (n: number) => `${+n.toFixed(1)} h`;
function Nights({ today }: { today: string }) {
  const from = addDays(today, 1 - NIGHTS), of = useDated('fitness.nights', 'nights', { query: { from, to: addDays(today, 1) } }), [chosen, choose] = useState<Measured>('minutes');
  return <div><Label>Nights</Label><Part of={of} what="Your nights">{({ nights, usual }) => {
    const all = nightsKnown(nights), what = all.some((x) => x.value === chosen) ? chosen : all[0]?.value; if (!what) return <Rows><Row wrap title="No nights yet" detail="Wear a Garmin or an Apple Watch to bed, and how you’ve slept is here" href="/fitness/sources" /></Rows>;
    const start = nights.reduce((a, n) => n.day < a ? n.day : a, today), said = nightSaid(nights, what, usual), points = nightPoints(nights, what, start > from ? start : from, today, of.of?.query ? addDays(of.of.query.to, -1) : today), { name } = all.find((x) => x.value === what)!;
    return <Stack gap={3}>{all.length > 1 && <Choice label="What to show" value={what} onChange={choose} options={all.map(({ value, label }) => ({ value, label }))} />}<Card><Stack gap={3}><Text>{said}</Text>
      {points.length > 1 && <ReadChart key={what} short kind={what === 'minutes' ? 'bar' : 'line'} label={name} points={points} summary={said} format={what === 'minutes' ? hoursOf : round} least={what === 'minutes' ? undefined : 10} first={points.findLastIndex((p) => p.value !== null)} table={{ head: ['Night', name] }} />}</Stack></Card></Stack>;
  }}</Part></div>;
}

/* ---- this year against last ---- */
function Against({ today }: { today: string }) {
  const n = Number(today.slice(0, 4)), of = useRoute('fitness.year', { params: { year: n } });
  return <div><Label>This year against last</Label><Part of={of} what="The year so far">{({ year, lastYear }: AnswerOf<'fitness.year'>) => !year ? <Text tone="mut">{`Nothing yet in ${n}.`}</Text> : <Card><Stack gap={3}><Text>{againstSaid(year, lastYear, true)}</Text><Months year={year} last={lastYear} today={today} said={againstSaid(year, lastYear, true)} short /></Stack></Card>}</Part></div>;
}
/** Hours in each month, with the year before's beside them. */
export function Months({ year, last, today, short, said }: { year: YearReview; last: YearReview | null; today: string; short?: boolean; said: string }) {
  const now = year.year === Number(today.slice(0, 4)) ? Number(today.slice(5, 7)) - 1 : year.months.indexOf(Math.max(...year.months)), both = !!last?.count;
  return <ReadChart key={year.year} kind="bar" short={short} label={`Hours in each month of ${year.year}`} points={monthsAgainst(year, last, today)} summary={said} format={hoursOf} names={both ? [String(year.year), String(year.year - 1)] : undefined} first={now} table={{ head: ['Month', 'Time'] }} />;
}
