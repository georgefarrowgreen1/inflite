// Days as one timeline: what has happened, what's on now and what's next, for a person's own day or for a space's
// calendar. Yesterday joins on above when someone scrolls back; the weeks to come arrive as they're reached.
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Button, DayNote, DayPart, Days, Field, Label, Line, Month, Now, RoundButton, Row, Rows, Sheet, Stack, Text, Waiting, WeatherStrip } from '@inflite/ui';
import { useRoute, type Read } from '../data.ts';
import type { AnswerOf } from '@inflite/contract';
import { ahead, behind, daySaid, firstOf, freeOf, mondayOf, monthBy, monthTitle, halves, over, runName, runsOf, strip, sumUp, weekName, weeksOf, type Free, type Span, type View } from './days.ts';
import { MomentLine } from './item.tsx';
import { useNow } from './now.ts';
import { Failed, MissingSources, Older, Ready } from './state.tsx';
import { addDays, dayName, daysFrom, isDay, timeAt, weekdayName } from './words.ts';

type Asked = Read<AnswerOf<'day.get'>>;
const MINUTES = 60e3;
/** One stretch of days. The one with today in it is asked for again now and then, for the weather and what's due. */
export const useDays = (s: Pick<Span, 'from' | 'to'>, space?: string): Asked => { const { today } = useNow(); return useRoute('day.get', { query: { from: s.from, to: s.to, ...(space ? { space } : {}) } }, { every: s.from <= today && today < s.to ? 10 * MINUTES : undefined }); };

/** How much of what's over today is shown, so that now is near the top however late it is. */
const RECENT = 2;
/** A day's lines, with the mark for now among today's, unless it's `plain`. `within`: a space's own calendar needn't say on every line that it's from there. */
export function Moments({ of: d, plain, within }: { of: View; plain?: boolean; within?: string }) {
  const { now, today } = useNow(), [all, show] = useState(false), line = (m: View['moments'][number]) => <MomentLine key={m.id} of={{ ...m, past: over(m, now), ...(within && (m.from === within || m.from === `${within} calendar`) ? { from: undefined } : {}) }} zone={d.zone} />; if (plain || d.date !== today || !d.moments.length) return <>{d.moments.map(line)}</>;
  const [was, next] = halves(d.moments, now), early = was.length > RECENT + 1 ? was.length - RECENT : 0;
  return <>{early > 0 && <Line><Button kind="plain" expanded={all} onClick={() => show(!all)}>{all ? 'Hide earlier today' : `${early} earlier today`}</Button></Line>}{(all ? was : was.slice(early)).map(line)}<Now key="now">{`Now, ${timeAt(d.zone, now)}`}</Now>{next.map(line)}</>;
}
/** `lead`: the stretch before ended with nothing on, and has spoken for the first of these. `tail`: how far the days with nothing on go past the end of this one. */
function Runs({ of: s, days, focus, within, lead, tail }: { of: Span; days: View[]; focus: string; within?: string; lead?: boolean; tail?: string }) {
  const { today } = useNow(), all = runsOf(days, s, focus).map((r) => 'day' in r || r.to !== s.last || !tail ? r : { ...r, to: tail }); if (lead && all[0] && !('day' in all[0])) all.shift();
  return <>{all.map((r) => 'day' in r
    ? r.day.date === focus ? null : <DayPart key={r.day.date} day={r.day.date} label={dayName(r.day.date, today)}><Label>{dayName(r.day.date, today)}</Label><Moments of={r.day} within={within} /></DayPart>
    : <DayPart key={r.from} day={r.from} label={runName(r.from, r.to, today)}><Label>{runName(r.from, r.to, today)}</Label><DayNote>{r.to < today ? 'Nothing was planned.' : 'Nothing planned.'}</DayNote></DayPart>)}</>;
}
function Stretch({ of: s, focus, space, within, lead, tail, onHeard }: { of: Span; focus: string; space?: string; within?: string; lead?: boolean; tail?: string; onHeard?: (from: string, free: Free) => void }) {
  const r = useDays(s, space), free = r.data && freeOf(r.data.days, s); useEffect(() => { if (free) onHeard?.(s.from, free); }, [free?.to, free?.end]);
  if (!r.data) return r.error && !r.waiting ? <Failed error={r.error} what={runName(s.first, s.last, focus)} onRetry={() => { void r.refresh(); }} /> : <Waiting lines={3} label={`Opening ${runName(s.first, s.last, focus)}`} />;
  return <Runs of={s} days={r.data.days} focus={focus} within={within} lead={lead} tail={tail} />;
}
/** The whole of it, from `focus`. `head` is the title over it, `none` what to say when that day has nothing on it; both hear what's been fetched.
 *  Give it a `key` that changes with the day, and it starts again there. */
export function Timeline({ focus, space, within, head, none, onReading }: { focus: string; space?: string; /** its name */ within?: string; head?: ComponentChildren; none: (week: View[]) => ComponentChildren; onReading?: (day: string | null) => void }) {
  const [more, setMore] = useState(0), [back, setBack] = useState(0), [free, setFree] = useState<Record<string, Free>>({}), { now, today } = useNow(), next = ahead(focus, more), was = behind(focus, back), r = useDays(next[0]!, space);
  const day = r.data?.days.find((d) => d.date === focus), hours = !space && day?.weather ? strip(day.weather.hours, now, focus === today) : [], first = { ...next[0]!, first: addDays(focus, 1) }, known = next.map((s, i) => i ? free[s.from] : r.data && freeOf(r.data.days, first)), ready = known.at(-1) !== undefined, idle = more > 0 && known.slice(-2).every((f, i) => f?.to === next.slice(-2)[i]!.last);
  // (days with nothing on them are said once, however many stretches they run across)
  const tail = (i: number) => { let to: string | undefined; for (let n = i + 1; known[n - 1]?.end && known[n]?.to; n++) { to = known[n]!.to; if (to !== next[n]!.last) break; } return to; };
  const heard = (from: string, is: Free) => setFree((x) => ({ ...x, [from]: is })), on = () => setMore(more + 1);
  return <Days beforeLabel="Show the days before" onBefore={() => setBack(back + 1)} onAfter={ready && !idle ? on : undefined} onReading={onReading} before={was.length ? was.map((s) => <Stretch key={`${s.from}-${s.last}`} of={s} focus={focus} space={space} within={within} />) : undefined}>
    {head}<Ready of={r} what={focus === today ? 'Your day' : 'That day'} lines={5}>{(d) => <><Stack gap={3}>{hours.length > 0 && <WeatherStrip hours={hours} label={`${day!.weather!.place}, hour by hour. ${day!.weather!.say}`} />}{focus === today && <MissingSources all={d.missing} />}</Stack>
      {day && (day.moments.length ? <DayPart day={focus} label={dayName(focus, today)}><Moments of={day} within={within} /></DayPart> : none(d.days))}<Runs of={first} days={d.days} focus={focus} within={within} tail={tail(0)} />
      {next.slice(1).map((s, i) => <Stretch key={s.from} of={s} focus={focus} space={space} within={within} lead={known[i]?.end} tail={tail(i + 1)} onHeard={heard} />)}{idle && ready && <Line><Button onClick={on}>Show more</Button></Line>}</>}</Ready></Days>;
}

/* ---- a week or a month at a glance, to plan from ---- */
export type Glancing = 'week' | 'month';
interface GlanceProps { by: Glancing; day: string; space?: string; hrefOf: (day: string) => string; onClose: () => void }
export function Glance({ by, ...p }: GlanceProps) { return by === 'week' ? <Week {...p} /> : <MonthOf {...p} />; }
const Turn = ({ title, was, next, onTurn }: { title: string; was: string; next: string; onTurn: (by: number) => void }) => <Line spread><RoundButton glyph="back" label={was} onClick={() => onTurn(-1)} /><Text strong live>{title}</Text><RoundButton glyph="next" label={next} onClick={() => onTurn(1)} /></Line>;
function Week({ day, space, hrefOf, onClose }: Omit<GlanceProps, 'by'>) {
  const { today } = useNow(), [from, set] = useState(mondayOf(day)), r = useDays({ from, to: addDays(from, 7) }, space), n = daysFrom(mondayOf(today), from) / 7;
  return <Sheet title={n === 0 ? 'This week' : n === 1 ? 'Next week' : n === -1 ? 'Last week' : 'A week'} onClose={onClose}><Turn title={weekName(from, today)} was="The week before" next="The week after" onTurn={(by) => set(addDays(from, by * 7))} />
    <Ready of={r} what="That week" lines={7}>{(d) => <Rows>{d.days.map((x) => <Row key={x.date} wrap title={dayName(x.date, today)} detail={sumUp(x)} href={hrefOf(x.date)} on={x.date === day} />)}</Rows>}</Ready></Sheet>;
}
const HEADS = Array.from({ length: 7 }, (_, i) => { const long = weekdayName(addDays('2026-12-21', i)); return { long, short: long.slice(0, 1) }; });
function MonthOf({ day, space, hrefOf, onClose }: Omit<GlanceProps, 'by'>) {
  const { today } = useNow(), [month, set] = useState(firstOf(day)), [typed, type] = useState(''), weeks = weeksOf(month), r = useRoute('day.get', { query: { from: weeks[0]![0]!, to: addDays(weeks.at(-1)![6]!, 1), ...(space ? { space } : {}) } }), on = new Map(r.data?.days.map((d) => [d.date, d.moments.length]));
  return <Sheet title="Pick a day" onClose={onClose}><Turn title={monthTitle(month, today)} was={monthTitle(monthBy(month, -1), today)} next={monthTitle(monthBy(month, 1), today)} onTurn={(by) => set(monthBy(month, by))} />
    {r.error && !r.waiting && (r.data ? <Older of={r} /> : <Text size={2} tone="mut">{`What’s on each day couldn’t be read. ${r.error.message}`}</Text>)}
    <Month label={monthTitle(month, today)} heads={HEADS} onPick={onClose} weeks={weeks.map((w) => w.map((d) => ({ day: d, n: on.get(d) ?? 0, label: daySaid(d, on.get(d), today), href: hrefOf(d), today: d === today, on: d === day, out: d.slice(0, 7) !== month.slice(0, 7) })))} />
    <Line><Field label="Or a date" type="date" value={typed} onInput={type} />{isDay(typed) && <Button href={hrefOf(typed)} onClick={onClose}>{`Go to ${dayName(typed, today)}`}</Button>}</Line></Sheet>;
}
