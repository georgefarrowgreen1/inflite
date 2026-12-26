// One day of one part: what it came to, the day by quarter hours for as long as looks are kept, what went wrong, and what went out.
import { DaysEnds, DayStrip, DaysTurn, Label, Row, Rows, Stack, StandAnswer, StandTitle, Text, Verdict, type DayStand } from '@inflite/ui';
import { MIN } from './env.ts';
import { dayFrom, dayOf, lastDays, spanOf, type Day } from './days.ts';
import type { Part } from './list.ts';
import type { Story } from './now.ts';
import { Past, whole, type Seen } from './page.tsx';
import { QUARTER } from './part.tsx';
import type { Incident, looksAt, versionsIn } from './save.ts';
import { lasted, listed, shortDay, timeAt, wholeDay } from './words.ts';

type Looks = Awaited<ReturnType<typeof looksAt>>;
/** How much of this day these cover, in ms, with none of it counted twice. */
export function touching(all: readonly Pick<Incident, 'started' | 'ended'>[], from: number, to: number): number {
  let sum = 0, upTo = from; for (const x of [...all].sort((a, b) => a.started - b.started)) { const a = Math.max(x.started, upTo), b = Math.min(x.ended ?? to, to); if (b > a) { sum += b - a; upTo = b; } } return sum;
}
/** What it came to, in one line, and the mark beside it, which is never a better one than the words. `brief`: a look between those that are counted found it not working. What's known to the minute is said so, and what's only from looks every five minutes is "about". */
export function dayAnswer(d: Day, those: readonly Incident[], from: number, to: number, today: boolean, brief = false): { say: string; mark: 'trouble' | 'some' | 'fine' | 'unknown' } {
  if (!d.n && !those.length) return { mark: 'unknown', say: today ? 'It hasn’t been looked at yet today' : 'It wasn’t looked at that day' };
  const ms = touching(those, from, to); if (ms) return { mark: 'trouble', say: those.some((x) => x.kind === 'auto') || d.down ? `Not working for ${lasted(ms)}` : `Something was wrong for ${lasted(ms)}` };
  // (those that failed one at a time, with it working between them: nothing real came of it)
  if (d.down && d.slow < 6) return { mark: d.state === 'fine' ? 'fine' : 'some', say: `It worked, but for ${d.down === 1 ? 'one missed look' : `${d.down} missed looks`}` }; if (d.state === 'slow' || d.slow >= 6) return { mark: 'some', say: `Slow for about ${lasted(d.slow * 5 * MIN)}` };
  return brief ? { mark: 'fine', say: 'It worked, but for a missed look or two' } : { mark: 'fine', say: today ? 'Nothing’s gone wrong today' : 'Nothing went wrong' };
}
/** A day by the quarter of an hour, each as bad as the worst of it. One with no look in it, or still to come, is null. */
export const byQuarter = (looks: Looks, from: number, to: number) => Array.from({ length: Math.round((to - from) / QUARTER) }, (_, i) => { const at = from + i * QUARTER, of = new Set(looks.filter((l) => l.at >= at && l.at < at + QUARTER).map((l) => l.state)); return { at, state: (of.has('down') ? 'down' : of.has('slow') ? 'slow' : of.has('fine') ? 'fine' : null) as DayStand['state'] }; });
/** "Not working from 14:00 to 14:30. Slow from 16:15 to 16:30." `lone`: nothing real came of what failed, so it's only "Missed a look". */
export function quartersSaid(all: ReturnType<typeof byQuarter>, lone = false): string {
  const say = (state: 'down' | 'slow') => { const runs: [number, number][] = []; for (const q of all) if (q.state === state) { const last = runs.at(-1); if (last && last[1] === q.at) last[1] = q.at + QUARTER; else runs.push([q.at, q.at + QUARTER]); } return runs.map(([a, b]) => `from ${timeAt(a)} to ${timeAt(b)}`); };
  const down = say('down'), slow = say('slow'); return [down.length && `${lone ? 'Missed a look' : 'Not working'} ${listed(down)}.`, slow.length && `Slow ${listed(slow)}.`].filter(Boolean).join(' ') || 'Nothing wrong in any of them.';
}
export function day(s: Story, p: Part, date: string, looks: Looks, versions: Awaited<ReturnType<typeof versionsIn>>, seen: Seen): string {
  const { now } = s, today = dayOf(now), { from, to } = spanOf(date), d = s.days!.get(p.id)!.find((x) => x.day === date)!, those = s.incidents.filter((x) => x.real && x.parts.includes(p.id) && x.started < to && (x.ended ?? now) >= from), quarters = byQuarter(looks, from, to), said = quartersSaid(quarters, !those.length), brief = !d.down && !those.length && quarters.some((q) => q.state === 'down') && !s.incidents.some((x) => !x.real && x.parts.includes(p.id) && x.started < to && (x.ended ?? now) >= from);
  const all = lastDays(now), before = dayFrom(date, -1), after = dayFrom(date, 1), title = wholeDay(date, today), is = dayAnswer(d, those, from, Math.min(to, now), date === today, brief), other = (day: string) => all.includes(day) ? { day: shortDay(day, today), href: `/${p.id}/${day}` } : undefined;
  return whole({ ...seen, title: `${p.name}, ${title}: InFlite status`, now }, <>
    <StandTitle quiet title={`${p.name}, ${title}`} back={{ label: p.name, href: `/${p.id}` }} />
    <StandAnswer><Verdict state={is.mark} title={is.say} /></StandAnswer>
    {quarters.some((q) => q.state) && <div><Label>By the quarter of an hour</Label><Stack gap={2}><DayStrip all days={quarters} label={said} /><DaysEnds from="Midnight" to="Midnight" /><Text size={2} tone="mut">{said}</Text></Stack></div>}
    {those.length > 0 && <div><Label>What went wrong</Label><Rows>{those.map((x) => <Past key={x.id} of={x} now={now} />)}</Rows></div>}
    {versions.length > 0 && <div><Label>What went out</Label><Rows>{versions.map((v) => <Row wrap key={v.version} title={`InFlite ${v.version} went out at ${timeAt(v.at)}`} />)}</Rows></div>}
    <DaysTurn before={other(before)} after={other(after)} /></>);
}
