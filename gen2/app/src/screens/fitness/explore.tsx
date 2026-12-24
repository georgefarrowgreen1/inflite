// Explore, beside Progress, at /fitness/progress/explore: any figure of what's been done, by week or month, and how two of them go together. What's
// chosen is in the address: sport, show, by, across and up. What it says, and its sums, are ./explore-said.ts.
import { useMemo, useState } from 'preact/hooks';
import { Button, Card, Choice, Detail, Dots, Empty, Label, ReadChart, Row, Rows, Select, Stack, Text, Waiting } from '@inflite/ui';
import { go, useTitle, type ScreenProps } from '../../router.ts';
import { useNow } from '../../parts/now.ts'; import { addDays } from '../../parts/words.ts'; import { Failed, Ready } from '../../parts/state.tsx';
import { useDated, useSports } from './going.tsx'; import { figuresKnown, overTime, spanFor, together, type By, type FigureOf, type Line } from './explore-said.ts'; import type { Ridden } from './says.ts';

const SPORTS: { value: Ridden; label: string }[] = [{ value: 'ride', label: 'Rides' }, { value: 'run', label: 'Runs' }, { value: 'swim', label: 'Swims' }], ONE = { ride: 'ride', run: 'run', swim: 'swim' };
type Asked = ScreenProps['query'];
const to = (query: Asked, next: Record<string, string>) => go(`/fitness/progress/explore?${new URLSearchParams(Object.entries({ ...query, ...next }).filter((x): x is [string, string] => typeof x[1] === 'string'))}`, { replace: true, still: true });

export default function Explore({ query }: ScreenProps) {
  useTitle('Explore'); const all = useSports(), { sports } = all, { today } = useNow(), asked = SPORTS.find((s) => s.value === query.sport)?.value, sport = asked && (sports.includes(asked) || all.waiting) ? asked : all.first ?? (all.waiting ? null : sports[0] ?? 'ride');
  const of = useDated('fitness.figures', `figures ${sport}`, sport && { query: { sport, ...spanFor(today) } });
  if (!sport) return <Detail title="Explore"><Waiting lines={6} label="Opening Explore" /></Detail>;
  if (!sports.length && all.error && !of.data) return <Detail title="Explore"><Failed error={all.error} what="Explore" onRetry={all.refresh} /></Detail>;
  return <Detail title="Explore"><Stack>{sports.length > 1 && <Choice label="Which sport" value={sport} onChange={(s) => to(query, { sport: s })} options={SPORTS.filter((s) => sports.includes(s.value))} />}
    <Ready of={of} what="What you’ve done" lines={6} empty={(g) => !figuresKnown(g.activities, sport).length} none={<Empty title="Nothing to look at yet" action={<Button href="/fitness/sources">Where it comes from</Button>}>{`One ${ONE[sport]} in the last 12 months, and its figures are here.`}</Empty>}>{(g) => <Looked key={sport} all={g.activities} sport={sport} query={query} today={today} known={of.of?.query ? addDays(of.of.query.to, -1) : today} />}</Ready></Stack></Detail>;
}
function Looked({ all, sport, query, today, known: until }: { all: Line[]; sport: Ridden; query: Asked; today: string; /** the last day `all` covers */ known: string }) {
  // (what's asked for may be something this sport hasn't, once they've turned from another)
  const known = useMemo(() => figuresKnown(all, sport), [all, sport]), named = (key: string | undefined, ...or: string[]) => [key, ...or].map((k) => known.find((f) => f.key === k)).find((f) => f) ?? known[0]!, show = named(query.show, 'load'), by: By = query.by === 'month' ? 'month' : 'week', across = named(query.across, 'time'), rest = known.filter((f) => f !== across), up = rest.find((f) => f.key === query.up) ?? rest.find((f) => f.key === 'load') ?? rest[0];
  const o = useMemo(() => overTime(all, show, by, today, until), [all, show, by, today, until]), any = o.points.some((p) => p.value), options = (of: FigureOf[]) => of.map((f) => ({ value: f.key, label: f.name }));
  return <Stack gap={5}>
    <section><Label>Over time</Label><Stack gap={3}><Select label="Figure" value={show.key} onChange={(v) => to(query, { show: v })} options={options(known)} /><Choice label="By week or month" value={by} onChange={(v) => to(query, { by: v })} options={[{ value: 'week', label: 'By week' }, { value: 'month', label: 'By month' }]} />
      {any ? <><Text strong live>{o.said}</Text><Card><ReadChart key={`${show.key} ${by}`} kind={o.kind} label={`${show.name}, by ${by}`} points={o.points} summary={o.said} format={show.side} least={show.least} first={o.first} table={{ head: [by === 'week' ? 'Week' : 'Month', show.name] }} /></Card></> : <Text tone="mut" live>Nothing in the last 26 weeks. By month goes back further.</Text>}</Stack></section>
    {up && <section><Label>Two together</Label><Stack gap={3}><Select label="Across" value={across.key} onChange={(v) => to(query, v === up.key ? { across: v, up: across.key } : { across: v })} options={options(known)} /><Select label="Up" value={up.key} onChange={(v) => to(query, { up: v })} options={options(rest)} />
      <Both key={`${across.key} ${up.key}`} all={all} across={across} up={up} today={today} /></Stack></section>}</Stack>;
}
function Both({ all, across, up, today }: { all: Line[]; across: FigureOf; up: FigureOf; today: string }) {
  const t = useMemo(() => together(all, across, up, today), [all, across, up, today]), sides = useMemo(() => ({ across: { name: across.name, format: across.side, least: across.least }, up: { name: up.name, format: up.side, least: up.least } }), [across, up]), [chosen, choose] = useState<string | null>(null);
  // (the newest, until one's chosen)
  if (!t.dots.length) return <Text tone="mut" live>Nothing in the last 12 months has both.</Text>; const had = t.dots.findIndex((d) => d.id === chosen), i = had >= 0 ? had : t.dots.reduce((a, d, k) => d.day >= t.dots[a]!.day ? k : a, 0), d = t.dots[i]!;
  return <><Text strong live>{t.said}</Text><Card><Dots label={`${up.name} against ${across.name.toLowerCase()}`} dots={t.dots} summary={t.said} {...sides} line={t.line} at={i} onAt={(k) => choose(t.dots[k]!.id)} table={{ head: ['Which', 'Both'] }} /></Card>
    <Rows><Row wrap title={d.at} detail={d.said} href={`/fitness/activities/${encodeURIComponent(d.id)}`} /></Rows></>;
}
