// The weather along a route, for a day and a time to leave: said in words first, then to be moved about. The sums are in ./start.ts.
import type { ComponentChildren } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { Banner, Button, Label, Level, Line, Row, Rows, Select, Stack, StartSlider, Text, Waiting, WindStrip, say } from '@inflite/ui';
import { simpler } from '@inflite/fit/route/line.ts';
import type { RouteWay } from '@inflite/fit/route/route.ts';
import { spots } from '@inflite/fit/route/sample.ts';
import { call, CallFailed, did, items, online, refresh, useItem, useRoute } from '../../../data.ts';
import { putBack } from '../../../parts/acts.tsx';
import { useDays } from '../../../parts/days.tsx';
import { mondayOf } from '../../../parts/days.ts';
import { Trouble, useDoing } from '../../../parts/doing.tsx';
import { useNow } from '../../../parts/now.ts';
import { LEVELS, spanOf } from '../../../parts/sky.ts';
import { Older } from '../../../parts/state.tsx';
import { useWhyNot } from '../../../parts/where.tsx';
import { addDays, ago, cap, dateName, dayAt, dayName, dayShort, instantOn, MIN, timeAt, units } from '../../../parts/words.ts';
import { backSaid, bestOf, bestSaid, busyIn, clashOf, comesInto, lightSaid, lookAt, quarters, saidOf, windSaid, type Along, type Riding } from './start.ts';

/** `ride`: the planned ride it's for, which can be moved from here. `onPlan`: without one, a ride can be planned for the time chosen. */
/** What's known of a day of it, for whoever draws it their own way (../../../native/way-weather.tsx): every start there is, and what can be done with one. */
export interface Starts { riding: Riding; range: { first: string; last: string }; at: string; now: number; own?: string; mine: boolean; busy: boolean; /** why it can't be moved */ fixed?: string; /** none: there's nothing to do with a time from here */ go?: (time: string) => void; /** they've moved to one: what's marked under it, and what a row of these does, go by it */ look: (time: string) => void }
export function RideWeather({ way, minutes, ride, onPlan, draw }: { way: RouteWay; minutes: number; ride?: string; onPlan?: (starts: string) => void; /** in place of the slider, the wind and the words for one start */ draw?: (x: Starts) => ComponentChildren }) {
  const { now, zone, today } = useNow(), { item } = useItem(ride ?? null), mine = item?.type === 'activity' && item.data.planned && !item.data.done && item.starts && Date.parse(item.starts) > now ? item : null, own = mine ? dayAt(zone, mine.starts!) : null, [picked, pick] = useState<string | null>(null), day = picked && picked >= today ? picked : own ?? today;
  const line = useMemo(() => simpler(way.line, 15), [way.line]), asked = useMemo(() => spots(line), [line]), r = useRoute('routes.along', ride && item === undefined ? null : { body: { day, spots: asked.map(({ lat, lon }) => ({ lat, lon })) } }, { fresh: 15 * MIN, every: 30 * MIN });
  // (their whole week, as Day and Week ask for it, so that it's on this device already)
  const week = mondayOf(day), diary = useDays({ from: week, to: addDays(week, 7) }).data, busy = useMemo(() => busyIn(diary?.days ?? [], ride), [diary, ride]);
  const days = [...new Set([...Array.from({ length: 7 }, (_, i) => addDays(today, i)), ...(own ? [own] : []), day])].sort();
  const choose = <Select label="Day" value={day} onChange={pick} options={days.map((d) => ({ value: d, label: d === own ? `${dayName(d, today)}, the ride’s day` : dayName(d, today) }))} />;
  if (!asked.length) return <Text>There’s no line to look along.</Text>; if (ride && item === undefined) return <Waiting lines={4} label="Looking at the weather" />;
  const a = r.data; if (!a) return <Stack>{choose}{!r.error || r.waiting ? <Waiting lines={4} label="Looking at the weather" /> : !online.value || r.error.code === 'offline' ? <Text live>The weather needs a connection.</Text> : <Banner action={<Button onClick={() => { void r.refresh(); }}>Try again</Button>}>{r.error.message}</Banner>}</Stack>;
  if (!a.spots.some((s) => s.hours.length)) return <Stack>{choose}<Older of={r} /><Text live>{day > a.until ? `There’s no forecast for that day until ${dateName(comesInto(day, today, a.until), today)}.` : 'There’s no forecast for that day.'}</Text></Stack>;
  const from = ago(r.at, now, zone);
  return <Stack>{choose}{online.value ? <Older of={r} /> : <Text size={2} tone="mut">{`This forecast is from ${/^\d/.test(from) ? from : from.charAt(0).toLowerCase() + from.slice(1)}.`}</Text>}<Then key={day} a={a} riding={{ line, distance: way.distance, minutes, asked, along: a, busy }} now={now} mine={mine} own={mine && own === day ? timeAt(a.zone, mine.starts!) : undefined} onPlan={onPlan} draw={draw} onDay={pick} onMoved={() => pick(null)} /></Stack>;
}

type Ride = NonNullable<ReturnType<typeof useItem>['item']>;
/** The ride, at another time. `minutes`: how long it's likely to take, for one that doesn't say. */
export async function moveRide(mine: Ride, starts: string, minutes: number, zone: string): Promise<void> {
  const on = dayShort(dayAt(zone, starts), dayAt(zone, Date.now())), said = `“${mine.title}” is ${/^t/.test(on) ? '' : 'on '}${on} at ${timeAt(zone, starts)}`;
  // (the connection can have gone without anything having noticed yet: then it's kept and goes later, as it does when that's known)
  const tried = online.value, there = tried && await call('fitness.move', { params: { id: mine.id }, body: { starts } }).catch((e: unknown) => { if (e instanceof CallFailed && e.code === 'offline') return null; throw e; });
  if (there) { void refresh((_, service) => service === 'core'); say(said, () => { void putBack(there.journal); }); }
  else { const long = mine.ends ? Date.parse(mine.ends) - Date.parse(mine.starts!) : minutes * MIN; did(said, items.change(mine.id, { starts, ends: new Date(Date.parse(starts) + long).toISOString() }, tried ? mine : undefined, tried)); }
}
/** One day of it. */
function Then({ a, riding: r, now, mine, own, onPlan, draw, onDay, onMoved }: { draw?: (x: Starts) => ComponentChildren; a: Along; riding: Riding; now: number; mine: Ride | null; /** the ride's own time, when it's on this day */ own?: string; onPlan?: (starts: string) => void; onDay: (day: string) => void; onMoved: () => void }) {
  const [time, set] = useState<string | null>(null), doing = useDoing(), fixed = useWhyNot(mine), { zone, day } = a, here = dayAt(zone, now), range = quarters(r, day, now, own), u = units.value;
  const best = useMemo(() => range ? bestOf(r, range, own) : [], [a, r.busy, r.minutes, r.line, range?.first, range?.last, own]);
  if (!range) return <><Text live>{day <= here ? 'There’s no daylight left today.' : 'There’s no daylight that day.'}</Text>{day <= here && <Line><Button onClick={() => onDay(addDays(here, 1))}>Look at tomorrow</Button></Line>}</>;
  // (a time that's gone by while this was open is no longer one to leave at)
  const usual = own ?? best[0]?.time ?? (range.first > '10:00' ? range.first : range.last < '10:00' ? range.last : '10:00'), at = time && time >= range.first ? time : usual, starts = instantOn(zone, day, at), l = lookAt(r, Date.parse(starts)), light = lightSaid(r, l), clash = clashOf(r, l), when = `${day === here ? '' : `${dayShort(day, here)} at `}${at}`;
  const move = (to = starts) => void doing.run(async () => { await moveRide(mine!, to, r.minutes, zone); set(null); onMoved(); });
  const go = (t: string) => { const to = instantOn(zone, day, t); if (mine) move(to); else onPlan?.(to); }, theirs = draw?.({ riding: r, range, at, now, look: set, ...(own ? { own } : {}), mine: !!mine, busy: !!doing.busy, ...(mine && fixed ? { fixed } : {}), ...(mine ? fixed ? {} : { go } : onPlan ? { go } : {}) });
  return <>{theirs ?? <><Text live strong>{saidOf(r, l, u)}</Text>
    <StartSlider label="Leave at" value={at} first={range.first} last={range.last} onChange={set} {...own ? { mark: { at: own, label: 'The ride’s time' } } : {}} />{l.parts.length > 0 && <WindStrip parts={l.parts} summary={windSaid(l.parts, u)} />}
    {light && <Text>{light}</Text>}{clash && <Text>{`You have ${clash.title} at ${timeAt(zone, clash.at)}.`}</Text>}</>}
    {l.warnings.map((w) => <Stack key={w.id} gap={2}><Line gap={2}><Level of={w.level}>{LEVELS[w.level].name}</Level><Text as="span" size={2} strong>{spanOf(w, zone, now)}</Text></Line><Text>{`${w.title}. ${LEVELS[w.level].means}`}</Text>{w.url && <Line><Button href={w.url} label={`Open it at ${w.issuer ?? 'where it came from'}: ${w.title}`}>{w.issuer ? `Open it at ${w.issuer}` : 'Open it where it came from'}</Button></Line>}</Stack>)}
    {draw ? mine && fixed && <Text size={2} tone="mut">{fixed}</Text> : mine ? starts !== mine.starts && Date.parse(starts) !== Date.parse(mine.starts!) && (fixed ? <Text size={2} tone="mut">{fixed}</Text> : <Line><Button disabled={!!doing.busy} onClick={() => move()}>{doing.busy ? 'Moving it' : `Move the ride to ${when}`}</Button></Line>) : onPlan && <Line><Button onClick={() => onPlan(starts)}>{`Plan a ride for ${when}`}</Button></Line>}<Trouble of={doing.error} />
    {best.length > 0 && <div><Label>{best.length > 1 ? 'Best times to leave' : 'The best time to leave'}</Label><Rows>{best.map((b) => { const c = clashOf(r, b); return <Row key={b.start} wrap title={bestSaid(r, b, u)} detail={c ? `You have ${c.title} at ${timeAt(zone, c.at)}` : cap(backSaid(r, b))} on={b.time === at} onOpen={() => set(b.time)} />; })}</Rows></div>}
    <Text size={2} tone="mut">{a.credit}</Text></>;
}
