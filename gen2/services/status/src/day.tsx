// One day of one part: what it came to, the day by quarter hours for as long as looks are kept, what went wrong, and what went out.
import { Button, DaysEnds, DayStrip, Label, Line, Links, Row, Rows, Stack, StandAnswer, StandTitle, Text, Verdict, type DayStand } from '@inflite/ui';
import { MIN } from './env.ts';
import { dayFrom, dayOf, lastDays, spanOf, type Day } from './days.ts';
import type { Part } from './list.ts';
import type { Story } from './now.ts';
import { Past, whole, type Seen } from './page.tsx';
import { QUARTER } from './part.tsx';
import type { Incident, looksAt, versionsIn } from './save.ts';
import { lasted, listed, timeAt, wholeDay } from './words.ts';

type Looks = Awaited<ReturnType<typeof looksAt>>;
/** How much of this day these cover, in ms, with none of it counted twice. */
export function touching(all: readonly Pick<Incident, 'started' | 'ended'>[], from: number, to: number): number {
  let sum = 0, upTo = from; for (const x of [...all].sort((a, b) => a.started - b.started)) { const a = Math.max(x.started, upTo), b = Math.min(x.ended ?? to, to); if (b > a) { sum += b - a; upTo = b; } } return sum;
}
/** What it came to, in one line. `brief`: a look between those that are counted found it not working. What's known to the minute is said so, and what's only from looks every five minutes is "about". */
export function dayAnswer(d: Day, those: readonly Incident[], from: number, to: number, today: boolean, brief = false): string {
  if (!d.n && !those.length) return today ? 'It hasn’t been looked at yet today' : 'It wasn’t looked at that day';
  const ms = touching(those, from, to); if (ms) return those.some((x) => x.kind === 'auto') || d.down ? `Not working for ${lasted(ms)}` : `Something was wrong for ${lasted(ms)}`;
  return d.down ? `Not working for about ${lasted(d.down * 5 * MIN)}` : d.state === 'slow' || d.slow >= 6 ? `Slow for about ${lasted(d.slow * 5 * MIN)}` : brief ? 'It missed a look or two' : today ? 'Nothing’s gone wrong today' : 'Nothing went wrong';
}
/** A day by the quarter of an hour, each as bad as the worst of it. One with no look in it, or still to come, is null. */
export const byQuarter = (looks: Looks, from: number, to: number) => Array.from({ length: Math.round((to - from) / QUARTER) }, (_, i) => { const at = from + i * QUARTER, of = new Set(looks.filter((l) => l.at >= at && l.at < at + QUARTER).map((l) => l.state)); return { at, state: (of.has('down') ? 'down' : of.has('slow') ? 'slow' : of.has('fine') ? 'fine' : null) as DayStand['state'] }; });
/** "Not working from 14:00 to 14:30. Slow from 16:15 to 16:30." */
export function quartersSaid(all: ReturnType<typeof byQuarter>): string {
  const say = (state: 'down' | 'slow') => { const runs: [number, number][] = []; for (const q of all) if (q.state === state) { const last = runs.at(-1); if (last && last[1] === q.at) last[1] = q.at + QUARTER; else runs.push([q.at, q.at + QUARTER]); } return runs.map(([a, b]) => `from ${timeAt(a)} to ${timeAt(b)}`); };
  const down = say('down'), slow = say('slow'); return [down.length && `Not working ${listed(down)}.`, slow.length && `Slow ${listed(slow)}.`].filter(Boolean).join(' ') || 'Nothing wrong in any of them.';
}
export function day(s: Story, p: Part, date: string, looks: Looks, versions: Awaited<ReturnType<typeof versionsIn>>, seen: Seen): string {
  const { now } = s, today = dayOf(now), { from, to } = spanOf(date), d = s.days!.get(p.id)!.find((x) => x.day === date)!, those = s.incidents.filter((x) => x.real && x.parts.includes(p.id) && x.started < to && (x.ended ?? now) >= from), quarters = byQuarter(looks, from, to), said = quartersSaid(quarters), brief = !d.down && !those.length && quarters.some((q) => q.state === 'down') && !s.incidents.some((x) => !x.real && x.parts.includes(p.id) && x.started < to && (x.ended ?? now) >= from);
  const all = lastDays(now), before = dayFrom(date, -1), after = dayFrom(date, 1), title = wholeDay(date, today);
  return whole({ ...seen, title: `${p.name}, ${title}: InFlite status`, now }, <>
    <StandTitle title={title}><Links items={[{ label: p.name, href: `/${p.id}` }]} /></StandTitle>
    <StandAnswer><Verdict state={d.state === null ? 'unknown' : d.state === 'down' ? 'trouble' : d.state === 'slow' || brief ? 'some' : 'fine'} title={dayAnswer(d, those, from, Math.min(to, now), date === today, brief)} /></StandAnswer>
    {quarters.some((q) => q.state) && <div><Label>By the quarter of an hour</Label><Stack gap={2}><DayStrip all days={quarters} label={said} /><DaysEnds from="Midnight" to="Midnight" /><Text size={2} tone="mut">{said}</Text></Stack></div>}
    {those.length > 0 && <div><Label>What went wrong</Label><Rows>{those.map((x) => <Past key={x.id} of={x} now={now} />)}</Rows></div>}
    {versions.length > 0 && <div><Label>What went out</Label><Rows>{versions.map((v) => <Row wrap key={v.version} title={`InFlite ${v.version} went out at ${timeAt(v.at)}`} />)}</Rows></div>}
    <Line spread>{all.includes(before) ? <Button kind="plain" glyph="back" href={`/${p.id}/${before}`}>{wholeDay(before, today)}</Button> : <span />}{all.includes(after) && <Button kind="plain" href={`/${p.id}/${after}`}>{wholeDay(after, today)}</Button>}</Line></>);
}
