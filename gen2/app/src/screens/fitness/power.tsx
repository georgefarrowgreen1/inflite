// How much power you can hold and for how long, beside Progress, at /fitness/progress/power; or how fast, for runs and swims, where there's no power.
// With ?show=records it's the records: the best at each length, when, and on which.
import { useState } from 'preact/hooks';
import type { AnswerOf, FitBrief } from '@inflite/contract';
import { Button, Card, Choice, Detail, Empty, Figure, Figures, Fold, Label, Mix, ReadChart, Row, Rows, Select, Stack, Text, Waiting } from '@inflite/ui';
import { useRoute } from '../../data.ts'; import { go, useTitle, type ScreenProps } from '../../router.ts';
import { useNow } from '../../parts/now.ts'; import { Failed, Ready } from '../../parts/state.tsx'; import { cap, dateName, dayShort, distance, height } from '../../parts/words.ts';
import { HowFar, length, useGoing, useSports } from './going.tsx';
import { LENGTHS, atLength, bestSaid, curveOf, forOne, holdSaid, limitsOf, riderRows, wherePace, type Got, type Records, type Ridden } from './says.ts';

const SPORTS: { value: Ridden; label: string }[] = [{ value: 'ride', label: 'Rides' }, { value: 'run', label: 'Runs' }, { value: 'swim', label: 'Swims' }];
const where = (sport: Ridden, records: boolean) => `/fitness/progress/power${[records && 'show=records', `sport=${sport}`].filter(Boolean).map((q, i) => `${i ? '&' : '?'}${q}`).join('')}`, activity = (id: string) => `/fitness/activities/${encodeURIComponent(id)}`;

export default function Power({ query }: ScreenProps) {
  const all = useSports(), records = query.show === 'records', { sports } = all, asked = SPORTS.find((s) => s.value === query.sport)?.value, sport = asked && (sports.includes(asked) || all.waiting) ? asked : all.first ?? sports[0] ?? 'ride', name = records ? 'Records' : sport === 'ride' ? 'Power' : 'Pace'; useTitle(name);
  const which = sports.length > 1 && <Choice label="Which sport" value={sport} onChange={(s) => go(where(s, records), { replace: true })} options={SPORTS.filter((s) => sports.includes(s.value))} />;
  // (which sport they do has to be known first: a runner is never told that they've no power)
  if (!all.first && all.waiting && !asked) return <Detail title={name}><Waiting lines={5} label={records ? 'Opening your records' : 'Opening this'} /></Detail>;
  if (!all.first && !all.waiting && !sports.length && all.error) return <Detail title={name}><Failed error={all.error} what={records ? 'Your records' : 'This'} onRetry={all.refresh} /></Detail>;
  return <Detail title={name}><Stack>{which}{records ? <Best key={sport} sport={sport} /> : <Held key={sport} sport={sport} records={all.by[sport].data} />}</Stack></Detail>;
}

/* ---- what they can hold ---- */
function Held({ sport, records }: { sport: Ridden; records: Records | undefined }) {
  const over = length.value, of = useGoing(sport, over), { today } = useNow(), at = useState(sport === 'ride' ? 1200 : 5000), ever = !!records?.bests.length;
  return <><HowFar /><Ready of={of} what={sport === 'ride' ? 'Your power' : 'Your pace'} lines={5} empty={(g) => !g.curve.length} none={ever ? <Empty title="Nothing in this time">Look further back, or at your records.</Empty> : sport === 'ride' ? <Empty title="No power yet" action={<Button href="/fitness/sources">Where it comes from</Button>}>One ride with a power meter or a smart trainer, and how much you can hold is here.</Empty> : <Empty title="No times yet">{`One ${sport} that’s recorded with its distance, and how fast you go is here.`}</Empty>}>{(g) => <Curve got={g} sport={sport} today={today} at={at} />}</Ready>
    {sport === 'ride' && records?.rider && <Rider of={records.rider} />}
    {ever && <Rows><Row wrap title="Records" detail="Your best at each length, ever" href={where(sport, true)} /></Rows>}</>;
}
/** `at`: which length is being read. It's the same one when they look further back, whatever else has a best there. */
function Curve({ got, sport, today, at: [want, choose] }: { got: Got; sport: Ridden; today: string; at: [number, (at: number) => void] }) {
  const c = curveOf(got.curve, got.before, sport, today), i = Math.max(0, c.rows.findIndex((x) => x.at === want)), r = c.rows[i]!, over = LENGTHS.find((l) => l.value === length.value)!, both = got.before.length > 0 && c.points.some((p) => typeof p.second === 'number'), hold = sport === 'ride' && got.model ? holdSaid({ model: got.model, curve: got.curve }) : '', said = hold ? `${hold}.` : c.said || `${r.name} in ${r.value}.`;
  return <><Text size={5} strong>{said}</Text>
    <Card><ReadChart label={sport === 'ride' ? 'The most you’ve held, by how long' : 'The fastest you’ve been, by how far'} points={c.points} summary={[said, c.said].filter((x, k, a) => x && a.indexOf(x) === k).join(' ')} format={c.format} zero={sport === 'ride'} names={both ? [`The last ${over.label.toLowerCase().replace(/^a /, '')}`, over.before] : undefined} at={i} onAt={(k) => choose(c.rows[k]!.at)} table={{ head: [sport === 'ride' ? 'How long' : 'How far', sport === 'ride' ? 'Power' : 'Time'] }} /></Card>
    {c.said && said !== c.said && <Text>{c.said}</Text>}
    <Select label={sport === 'ride' ? 'How long' : 'How far'} value={String(r.at)} onChange={(v) => choose(Number(v))} options={c.rows.map((x) => ({ value: String(x.at), label: x.name }))} />
    <Rows><Row wrap title={sport === 'ride' ? `${r.value} for ${forOne(r.at)}` : `${r.name} in ${r.value}`} detail={[r.more, cap(dayShort(r.day, today))].filter(Boolean).join(', ')} href={activity(r.id)} /></Rows>{sport === 'ride' && <Limits got={got} />}</>;
}
/** The numbers behind the sentence, for those who train by them. */
function Limits({ got }: { got: Got }) {
  const [open, set] = useState(false), all = limitsOf(got, length.value); if (!all.length) return null;
  return <div><Label>Your limits</Label><Card><Stack gap={3}><Figures>{all.map((t) => <Figure key={t.label} value={t.value}>{t.label}</Figure>)}</Figures>
    <Fold label="What these are" open={open} onToggle={set}><Stack gap={2}><Text size={2}>Critical power is about the hardest you can go without slowly running out.{all.some((t) => t.label.startsWith('W′')) && ' W′ (say “W prime”) is what you have to spend above it, on a hill or a sprint: it empties while you’re over, and fills again while you’re under.'}</Text><Text size={2}>They’re worked out from your best rides of two to twenty minutes, so they’re only as good as the hardest of those.</Text></Stack></Fold></Stack></Card></div>;
}
function Rider({ of }: { of: NonNullable<Records['rider']> }) {
  const rows = riderRows(of.scores); return <div><Label>What kind of rider</Label><Card title={of.name}><Stack gap={3}><Text>{of.says}</Text>{rows.length > 0 && <Mix label="Against what’s usual for your FTP" rows={rows} />}<Text size={2} tone="mut">Each length is set against what’s usual for somebody with your FTP, over the last three months.</Text></Stack></Card></div>;
}

/* ---- records ---- */
type Since = NonNullable<Parameters<typeof useRecords>[1]>; const SINCE: { value: Since; label: string }[] = [{ value: 'all', label: 'All time' }, { value: 'year', label: 'This year' }, { value: '90', label: '90 days' }];
const useRecords = (sport: Ridden, since: 'all' | 'year' | '90') => useRoute('fitness.records', { query: { sport, since } });
function Best({ sport }: { sport: Ridden }) {
  const [since, set] = useState<Since>('all'), of = useRecords(sport, since), { today } = useNow();
  return <><Choice label="Since when" value={since} onChange={set} options={SINCE} /><Ready of={of} what="Your records" lines={6} empty={(r) => !r.bests.length && !r.longest} none={<Empty title="No records yet">{since !== 'all' ? 'Nothing’s been recorded in this time. All time has the rest.' : `They’re kept from your first ${sport} that’s recorded.`}</Empty>}>{(r) => <Kept of={r} sport={sport} today={today} />}</Ready>
    <Rows><Row wrap title={sport === 'ride' ? 'Power' : 'Pace'} detail={sport === 'ride' ? 'What you can hold now, and for how long' : 'How fast you’ve been lately, by how far'} href={where(sport, false)} /></Rows></>;
}
function Kept({ of, sport, today }: { of: AnswerOf<'fitness.records'>; sport: Ridden; today: string }) {
  const big: [string, FitBrief | null, (b: FitBrief) => string][] = [['Longest', of.longest, (b) => distance(b.distance ?? 0)], ['Most climbing', of.highest, (b) => height(b.climb ?? 0)], ['Hardest', of.hardest, (b) => `Load ${b.load}`]], most = big.filter((x): x is [string, FitBrief, (b: FitBrief) => string] => !!x[1]);
  const bests = of.bests.filter((b) => sport === 'ride' ? b.kind === 'power' : b.kind !== 'power');
  return <>{bests.length > 0 && <div><Label>{sport === 'ride' ? 'Most power' : 'Fastest'}</Label><Rows>{bests.map((b) => <Row key={`${b.kind} ${b.at}`} wrap title={atLength(b.at, sport)} href={activity(b.id)} detail={[sport !== 'ride' && wherePace(b.value, b.at, sport), dateName(b.day, today), b.before !== undefined && `${bestSaid({ ...b, value: b.before })} before that`].filter(Boolean).join(', ')} end={<Text as="span" num strong>{bestSaid(b)}</Text>} />)}</Rows></div>}
    {most.length > 0 && <div><Label>{sport === 'ride' ? 'Biggest rides' : sport === 'run' ? 'Biggest runs' : 'Biggest swims'}</Label><Rows>{most.map(([name, b, end]) => <Row key={name} wrap title={name} href={activity(b.id)} detail={`${b.title}, ${dateName(b.day, today)}`} end={<Text as="span" num strong>{end(b)}</Text>} />)}</Rows></div>}</>;
}
