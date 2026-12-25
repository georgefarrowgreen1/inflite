// The hours and the days, and one day by itself beside the rest.
import { useState } from 'preact/hooks';
import { Banner, Button, Card, Choice, Detail, Empty, Facts, Fold, Glyph, Label, Range, ReadChart, ReadTable, Row, Rows, Stack, Text, Waiting } from '@inflite/ui';
import { online, useRoute } from '../../data.ts';
import { closePane, go, useTitle, type ScreenProps } from '../../router.ts';
import { useNow } from '../../parts/now.ts';
import { chartOf, glyphFor, hoursOn, modelsSay, moonOn, reaches, speed, spotHref, sureWord, tableOf, uvWord, warmth, wayOf, wet, type ChartOf, type Day, type Fcast, type Spot, type What } from '../../parts/sky.ts';
import { Failed, Gone } from '../../parts/state.tsx';
import { HOUR, addDays, cap, dayAt, dayName, dayShort, isDay, lengthName, timeAt } from '../../parts/words.ts';
import { asking, useKept, useSpot } from './places.tsx';
import { units } from './units.tsx';

export const Reader = ({ of, short }: { of: ChartOf; short?: boolean }) => <ReadChart kind={of.kind} label={of.label} points={of.points} summary={of.summary} format={of.format} zero={of.zero} least={of.least} names={of.names} short={short} />;
/** The hours as a chart of one thing at a time, and all of them as a table. */
export function Hours({ hours, today, zone, label }: { hours: Fcast['hours']; today: string; zone: string; label: string }) {
  const [what, set] = useState<What>('temp'), [open, show] = useState(false), u = units.value, c = chartOf(what, hours, u, today, zone), t = tableOf(hours, u, today, zone);
  return <div><Label>{label}</Label><Card><Stack><Choice label="What to show" value={what} onChange={set} options={[{ value: 'temp', label: 'Temp' }, { value: 'rain', label: 'Rain' }, { value: 'wind', label: 'Wind' }]} /><Reader of={c} /><Text size={2} tone="mut">{c.summary}</Text><Fold label="All of it as a table" open={open} onToggle={show}><ReadTable caption={label} head={t.head} rows={t.rows} /></Fold></Stack></Card></div>;
}
export const Days = ({ days, spot, today, on }: { days: Day[]; spot: Spot | null; today: string; on?: string }) => {
  const u = units.value, [all, show] = useState(false), some = all ? days : days.slice(0, 10), from = Math.min(...days.map((d) => d.low)), to = Math.max(...days.map((d) => d.high));
  return <div><Label>The days ahead</Label><Rows>{some.map((d) => <Row key={d.date} wrap on={d.date === on} href={spotHref(spot ?? {}, d.date)} lead={<Glyph name={glyphFor(d.sky)} />} title={cap(dayShort(d.date, today))} detail={`${d.say}${d.sure?.level === 'low' ? ' Not sure yet.' : ''}`} end={<Range low={d.low} high={d.high} from={from} to={to} format={(n) => warmth(n, u)} />} />)}</Rows>{days.length > 10 && <Button kind="plain" expanded={all} onClick={() => show(!all)}>{all ? 'Show fewer days' : `Show ${days.length - 10} more days`}</Button>}</div>;
};
export const daylight = (d: Pick<Day, 'sunrise' | 'sunset'>, zone: string) => d.sunrise && d.sunset ? `Up at ${timeAt(zone, d.sunrise)}, down at ${timeAt(zone, d.sunset)}: ${lengthName((Date.parse(d.sunset) - Date.parse(d.sunrise)) / 60e3)} of daylight.` : null;

/* ---- one day ---- */
export function OneDay({ params, query }: ScreenProps) {
  const u = units.value, { now } = useNow(), day = params.day!, good = isDay(day), kept = useKept(), { spot } = useSpot(query, kept.all), all = useRoute('weather.get', good ? asking(spot, u) : null), its = useRoute('weather.get', good ? asking(spot, u, day) : null), f = its.data ?? all.data, today = f ? dayAt(f.zone, now) : '', d = f?.days.find((x) => x.date === day); useTitle(f && good ? `${dayName(day, today)} in ${f.place}` : null);
  if (!good) return <Gone what="That day" href="/weather" back="See the weather" why="Choose one of the days ahead." />; if (!f) return its.error?.code === 'cannot' && !its.waiting ? <Empty title="Where do you want the weather for?" action={<Button href="/weather">Choose a place</Button>}>Once there’s a place, the days ahead are here.</Empty> : its.error && !its.waiting ? <Failed error={its.error} what="This day" onRetry={() => { void its.refresh(); }} /> : <Waiting lines={5} label="Opening the day" />;
  if (!d) return <Detail title={dayName(day, today)} actions={<Button onClick={closePane}>See the days there are</Button>}><Text>{day < today ? 'That day has passed.' : 'That’s further off than a forecast goes. It covers about two weeks.'}</Text></Detail>;
  const turn = (n: number) => { const to = addDays(day, n), there = f.days.some((x) => x.date === to); return there ? () => go(spotHref(spot ?? {}, to), { replace: true }) : null; }, before = turn(-1), after = turn(1), sun = daylight(d, f.zone), moon = moonOn(day);
  const facts: [string, string][] = [['Temperature', `${warmth(d.low, u)} to ${warmth(d.high, u)}`], ['Rain', `${d.mm > 0 ? wet(d.mm, u) : 'None'}${d.chance === undefined ? '' : `, ${d.chance}% chance`}`], ['Wind', `Up to ${speed(d.wind, u)}${d.dir === undefined ? '' : `, mostly from ${wayOf(d.dir)}`}${d.gust === undefined ? '' : `. Gusts of ${speed(d.gust, u)}`}`],
    ...(d.uv === undefined ? [] : [['UV', `Up to ${Math.round(d.uv)}, ${uvWord(d.uv)}`] as [string, string]]), ...(d.sun === undefined ? [] : [['Sunshine', d.sun < 10 ? 'Hardly any' : `About ${lengthName(Math.round(d.sun / 15) * 15 || 15)}`] as [string, string]]), ...(sun ? [['Sun', sun] as [string, string]] : []), ['Moon', `${moon.name}, ${moon.lit}% lit`]];
  // (until its own come, or when they can't, the day's hours are what the next two days' have of it)
  const hours = its.data?.hours ?? hoursOn(f, day), some = hours.length > 1, part = !its.data && !reaches(f, day);
  return <Detail title={dayName(day, today)} lead={`${f.place}. ${d.say}`} actions={<>{before && <Button glyph="back" onClick={before}>{dayShort(addDays(day, -1), today) === 'today' ? 'Today' : cap(dayShort(addDays(day, -1), today))}</Button>}{after && <Button onClick={after}>{cap(dayShort(addDays(day, 1), today))}</Button>}</>} from={f.credit}>
    <Stack>{some && <Hours hours={hours} today={today} zone={f.zone} label="By the hour" />}{some && !part ? null : its.waiting ? !some && <Waiting lines={2} /> : its.error && <Banner action={<Button onClick={() => { void its.refresh(); }}>Try again</Button>}>{online.value ? its.error.message : some ? `The hours after ${timeAt(f.zone, Date.parse(hours[hours.length - 1]!.at) + HOUR)} aren’t on this device yet.` : 'The hours of this day aren’t on this device yet.'}</Banner>}
      <Facts items={facts} />{d.sure && <Card title={sureWord(d.sure)}>{modelsSay(d.sure, u)}</Card>}</Stack></Detail>;
}
