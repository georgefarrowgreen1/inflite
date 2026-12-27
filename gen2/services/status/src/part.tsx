// One part: how it stands, its ninety days as squares to open, how quickly it's been answering, and what's gone wrong with it.
import { Banner, DaySquares, DaysKey, Label, Opens, ReadTable, Rows, Stack, StandColumns, StandTitle, StateMark, Text } from '@inflite/ui';
import { MIN } from './env.ts';
import { dayOf, lastDays, uptime, type Day } from './days.ts';
import type { Part } from './list.ts';
import { happening, type Story } from './now.ts';
import { firstOf, given, OnNow, Past, whole, type Seen } from './page.tsx';
import type { looksAt } from './save.ts';
import { said, Times, type Quarter } from './times.tsx';
import { count, dateName, timeAt, took } from './words.ts';

type Looks = Awaited<ReturnType<typeof looksAt>>;
export const QUARTER = 15 * MIN;
const middle = (all: number[]) => all.length ? all.sort((a, b) => a - b)[all.length >> 1]! : null;
/** A day's looks by the quarter of an hour, up to the one that's going on. */
export function quartersOf(looks: Looks, now: number): Quarter[] {
  const last = Math.floor(now / QUARTER) * QUARTER; return Array.from({ length: 96 }, (_, i) => { const at = last - (95 - i) * QUARTER, of = looks.filter((l) => l.at >= at && l.at < at + QUARTER); return { at, ms: middle(of.flatMap((l) => l.ms !== null && l.state !== 'down' ? [l.ms] : [])), ...(of.some((l) => l.state === 'down') && { bad: true as const }) }; });
}
/** Whole weeks from Monday, from the first of these days it was looked at. */
export function weeksOf(days: readonly Day[]): (Day | null)[][] {
  const from = Math.max(0, days.findIndex((d) => d.n > 0)), some = days.slice(from), lead = (new Date(some[0]!.day).getUTCDay() + 6) % 7, all: (Day | null)[] = [...Array<null>(lead).fill(null), ...some]; while (all.length % 7) all.push(null);
  return Array.from({ length: all.length / 7 }, (_, i) => all.slice(i * 7, i * 7 + 7));
}
export function part(s: Story, p: Part, looks: Looks, seen: Seen): string {
  const { now } = s, today = dayOf(now), days = s.days?.get(p.id), first = days && firstOf(days), up = days ? uptime(days) : null, stands = s.parts.find((x) => x.id === p.id)!, on = happening(s).filter((x) => x.parts.includes(p.id)), over = s.incidents.filter((x) => x.real && x.ended !== null && x.parts.includes(p.id));
  const quarters = quartersOf(looks, now), timed = quarters.filter((q) => q.ms !== null), all = looks.flatMap((l) => l.at >= quarters[0]!.at && l.ms !== null && l.state !== 'down' ? [l.ms] : []), summary = all.length ? `Over the last day it usually took ${took(middle([...all])!)} to answer, and ${took(Math.max(...all))} at its longest.` : '';
  const hours = Array.from({ length: 24 }, (_, i) => quarters.slice(i * 4, i * 4 + 4)), table = hours.map((h) => { const ms = middle(h.flatMap((q) => q.ms ?? [])); return [timeAt(h[0]!.at), said({ at: h[0]!.at, ms, ...(h.some((q) => q.bad) && { bad: true }) })]; }), any = (state: Day['state']) => days?.some((d) => d.state === state);
  return whole({ ...seen, title: `${p.name}: InFlite status`, now, given: given(s, seen.owner, on) }, <>
    <StandTitle title={p.name}><StateMark state={stands.state} />{p.group === 'relies' && <Text size={2} tone="mut">Not InFlite’s, but it needs it.</Text>}</StandTitle>
    <OnNow all={on} now={now} owner={seen.owner} />
    {!days && <Banner>The last ninety days can’t be shown just now.</Banner>}
    {days && <StandColumns><div><div><Label>Each day</Label>{first && up !== null ? <Stack gap={3}><Text size={4} strong num>{up}% {first > lastDays(now)[0]! ? `since ${dateName(first, today)}` : 'over ninety days'}</Text>
      <DaySquares weeks={weeksOf(days)} hrefOf={(d) => `/${p.id}/${d}`} label="Each day" />
      {(any('slow') || any('down')) && <DaysKey slow={any('slow')} down={any('down')} />}</Stack> : <Text tone="mut">It hasn’t been looked at yet.</Text>}</div></div>
      <div>{timed.length > 1 && <div><Label>How long it takes to answer</Label><Stack gap={2}><div data-times={JSON.stringify(quarters)} data-summary={summary}><Times quarters={quarters} summary={summary} /></div><Text size={2} tone="mut">{summary}</Text><Opens label="Hour by hour"><ReadTable caption="How long it took to answer, hour by hour" head={['From', 'Usually']} rows={table} /></Opens></Stack></div>}
        <div><Label>What’s gone wrong</Label>{over.length ? <Rows>{over.map((x) => <Past key={x.id} of={x} now={now} />)}</Rows> : <Text size={2} tone="mut">Nothing{on.length ? ' else' : ''} in the last {first && first > lastDays(now)[0]! ? count(days.filter((d) => d.day >= first).length, 'day') : 'ninety days'}.</Text>}</div></div></StandColumns>}</>);
}
