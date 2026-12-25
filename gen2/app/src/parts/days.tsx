// Days as one timeline: what has happened, what's on now and what's next, for a person's own day or for a space's
// calendar. Yesterday joins on above when someone scrolls back; the weeks to come arrive as they're reached.
import { createContext, type ComponentChildren } from 'preact';
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Button, Checklist, DayFold, DayNote, DayPart, Days, Field, Label, Line, Month, Now, RoundButton, Row, Rows, Sheet, Stack, Text, Waiting, WeatherStrip } from '@inflite/ui';
import { items, me, useRoute, type Read } from '../data.ts';
import { at } from '../router.ts';
import type { AnswerOf } from '@inflite/contract';
import { act } from './acts.tsx';
import { ahead, aheadSaid, apart, behind, buttonsOf, daySaid, fewOf, firstOf, freeOf, gathered, isToDo, mondayOf, monthBy, monthTitle, halves, nextOf, opensItself, over, runName, runsOf, someOf, strip, sumUp, tickOf, tickedHere, weekName, weeksOf, type Free, type Span, type View } from './days.ts';
import { useFolds } from './folds.ts';
import { MomentLine, isOpen } from './item.tsx';
import { hrefOf, type Moment } from './kinds.ts';
import { useNow } from './now.ts';
import { useComing } from './on-its-way.tsx';
import { Failed, MissingSources, Older, Ready } from './state.tsx';
import { alsoSaid, comes, hidden, kindOfLine, NONE, orderOf, shown, type Shown } from './shows.ts';
import { useSteady } from './steady.ts';
import { addDays, dayName, daysFrom, isDay, timeAt, weekdayName } from './words.ts';

type Asked = Read<AnswerOf<'day.get'>>;
const MINUTES = 60e3;
/** One stretch of days. The one with today in it is asked for again now and then, for the weather and what's due. */
export const useDays = (s: Pick<Span, 'from' | 'to'>, space?: string): Asked => { const { today } = useNow(); return useRoute('day.get', { query: { from: s.from, to: s.to, ...(space ? { space } : {}) } }, { every: s.from <= today && today < s.to ? 10 * MINUTES : undefined }); };

/** How much of what's over today is shown, so that now is near the top however late it is. */
const RECENT = 2;
/** A day's lines, with the mark for now among today's, unless it's `plain`. `within`: a space's own calendar needn't say on every line that it's from
 *  there. `next`: the id of what's on now or next, whichever day that's on, which is the one that has its buttons. */
export function Moments({ of: d, plain, within, next }: { of: View; plain?: boolean; within?: string; next?: string }) {
  const { now, today } = useNow(), [all, show] = useState(false), here = d.date === today;
  const line = (m: Moment) => <MomentLine key={m.id} of={{ ...m, actions: buttonsOf(m, next), past: over(m, now), ...(within && (m.from === within || m.from === `${within} calendar`) ? { from: undefined } : {}) }} zone={d.zone} />, lines = (some: Moment[]) => gathered(some).map((x) => Array.isArray(x) ? <ToDos key="to-do" of={x} within={within} /> : line(x));
  if (plain || !here || !d.moments.length) return <>{lines(d.moments)}</>; const [was, on] = halves(d.moments, now), early = was.length > RECENT + 1 ? was.length - RECENT : 0;
  return <>{early > 0 && <Line><Button kind="plain" expanded={all} onClick={() => show(!all)}>{all ? 'Hide earlier today' : `${early} earlier today`}</Button></Line>}{(all ? was : was.slice(early)).map(line)}<Now key="now">{`Now, ${timeAt(d.zone, now)}`}</Now>{lines(on)}</>;
}
/** Whether what's open is one of these, by its own address. (What's only shown beside the list, until something's opened, is `beside`) */
const opened = (all: Moment[]) => !!at.value.pane && all.some((m) => isOpen(hrefOf(m))), beside = (m: Moment) => !at.value.pane && isOpen(hrefOf(m));
/** What's folded away on Day: as they left it, and otherwise shut, unless what's open is in it, however that was come to. */
function Folded({ id, of: all, usual = false, title, label, children }: { id: string; of: Moment[]; /** open until they've shut it */ usual?: boolean; title?: string; label: string; children?: ComponentChildren }) {
  const { today } = useNow(), folds = useFolds(today), holds = opened(all), path = at.value.path; useLayoutEffect(() => { if (holds && folds.ready) folds.set(id, true); }, [holds, path, folds.ready]);
  return <DayFold title={title} label={label} open={folds.is(id) ?? (usual || holds)} onToggle={(on) => folds.set(id, on)}>{children}</DayFold>;
}
/** The top of today: its weather and what's on it at no time, in a line. What's in it is in their order. */
function Also({ of: d, next, now, onChoose }: { of: Shown; next?: string; now: number; onChoose?: () => void }) {
  const { today } = useNow(), c = me.value?.day ?? NONE, { also } = apart(d.moments, now, today), hours = d.weather ? strip(d.weather.hours, now, true) : [], say = hours.length ? d.weather!.say : undefined, off = hidden(c);
  const choose = <Button kind="plain" onClick={onChoose}>Choose what shows</Button>; if (!also.length && !say) return off && onChoose ? <Line><Text size={2} tone="mut">{off}</Text>{choose}</Line> : null;
  return <Folded id="also" of={also} usual={also.some(beside)} label={alsoSaid(say, also, c)}><Stack gap={3}>{orderOf(c).map((k) => {
    if (k === 'weather') return say && <WeatherStrip key={k} hours={hours} label={`${d.weather!.place}, hour by hour. ${say}`} />;
    const all = also.filter((m) => (kindOfLine(m) ?? 'whole') === k), due = all.filter((m) => comes(m, today)); return all.length > 0 && <div key={k}>{all.filter((m) => !due.includes(m)).map((m) => <OneLine key={m.id} of={m} zone={d.zone} next={next} />)}{due.length > 0 && <ToDos title="Coming in" of={due} />}</div>;
  })}<Line>{off && <Text size={2} tone="mut">{off}</Text>}{onChoose && choose}</Line></Stack></Folded>;
}
/** The time that today's set out by, where that's held for whoever's using it. */
const Clock = createContext<number | undefined>(undefined), useClock = () => { const { now } = useNow(); return useContext(Clock) ?? now; };
const OneLine = ({ of: m, zone, next }: { of: Moment; zone: string; next?: string }) => { const now = useClock(); return <MomentLine of={{ ...m, actions: buttonsOf(m, next), past: over(m, now) }} zone={zone} />; };
/** Today, on Day: what's on now and what's about to be, then what's to be dealt with, then the rest of it by the clock. What's over is folded away before it. */
function Today({ of: d, next }: { of: View; next?: string }) {
  const { now, today } = useNow(), t = apart(d.moments, useClock(), today), line = (m: Moment) => <OneLine key={m.id} of={m} zone={d.zone} next={next} />, todo = [...t.needs, ...t.any], list = todo.length > 0 && <ToDos key="to-do" id="to-do" of={todo} most={someOf(t.needs.length, t.any.length)} />;
  // (what's beside the list stays marked in it when it's over, and one by itself is as short as the line that would fold it)
  const kept = t.early.filter(beside), early = t.early.filter((m) => !kept.includes(m)), one = early.length === 1, split = t.needs.length > 0;
  // (all in one list, each by its key: a line that goes from later to now is the same one, in another place)
  return <>{[!one && early.length > 0 && <Folded key="early" id="early" of={early} label={`${early.length} earlier today`}>{early.map(line)}</Folded>, ...(one ? early : []).map(line), ...kept.map(line), <Now key="now">{`Now, ${timeAt(d.zone, now)}`}</Now>, ...t.on.map(line), split && list, split && t.later.length > 0 && <Label key="later">Later today</Label>, ...t.later.map(line), !split && list].filter(Boolean)}</>;
}
/** What there is to do that day at no time in particular, each ticked where it is. A bill's ticked when it's paid, and anything else is opened. */
function ToDos({ of: all, within, title = 'To do', most = fewOf(all.length), id }: { of: Moment[]; within?: string; title?: string; /** how many show before the rest are asked for */ most?: number; /** what it's kept by as opened, on Day */ id?: string }) {
  const { today } = useNow(), folds = useFolds(today), [here, open] = useState(false), every = id ? !!folds.is(id) : here, show = (on: boolean) => { if (id) folds.set(id, on); else open(on); }, [ticked, tick] = useState<string[]>([]), few = every ? all.length : most, hides = !!id && !every && opened(all.slice(most)), path = at.value.path, from = useRef<{ box: Element; list: Element; at: number } | null>(null);
  // (the one that's open is never among those not shown)
  useLayoutEffect(() => { if (hides && folds.ready) show(true); }, [hides, path, folds.ready]);
  // (a line that's been ticked leaves the list, some time after, and would take the cursor with it: it goes to the one that comes up in its place, unless
  //  it's been taken somewhere else since. Where a finger doesn't move the cursor there's nothing to put back)
  const kept = () => requestAnimationFrame(() => { const at = document.activeElement, was = from.current; if (!was || at === was.box) return; from.current = null; if (was.box.isConnected || (at && at !== document.body)) return; const left = was.list.isConnected ? [...was.list.querySelectorAll('input')] : []; (left[Math.min(was.at, left.length - 1)] ?? document.querySelector<HTMLElement>('#main'))?.focus({ preventScroll: true }); });
  useEffect(() => { if (from.current) kept(); }); useEffect(() => () => { if (from.current) kept(); }, []);
  const isOn = (m: Moment, a = tickOf(m)) => ticked.includes(m.id) || (!!a && !!m.item && tickedHere(a, items.now(m.item)));
  const does = async (m: Moment, a: Moment['actions'][number]) => {
    // (taking it back is the receipt's Undo: pressed again, it's only drawn as it is)
    if (isOn(m, a)) return tick((x) => [...x]); const box = document.activeElement, list = box?.matches('input') && box.closest('.i-checks ul'); from.current = box && list ? { box, list, at: [...list.querySelectorAll('input')].indexOf(box as HTMLInputElement) } : null;
    tick((x) => [...x, m.id]); if (!await act(a, m.title)) from.current = null; tick((x) => x.filter((id) => id !== m.id));
  };
  return <Checklist title={title} left={all.filter((m) => !isOn(m)).length} items={all.slice(0, few).map((m) => { const a = tickOf(m), href = hrefOf(m); return { id: m.id, title: m.title, detail: m.detail, href, on: isOpen(href), tick: a && { on: isOn(m, a), onChange: () => { void does(m, a); } }, end: m.sealed ? 'Sealed' : within && m.from === within ? undefined : m.from }; })}
    action={few < all.length ? <Button kind="plain" expanded={false} onClick={() => show(true)}>{`${all.length - few} more`}</Button> : every && most < all.length ? <Button kind="plain" expanded onClick={() => show(false)}>Show fewer</Button> : undefined} />;
}
/** `lead`: the stretch before ended with nothing on, and has spoken for the first of these. `tail`: how far the days with nothing on go past the end of this one. */
function Runs({ of: s, days, focus, within, next, lead, tail, calm }: { of: Span; days: Shown[]; focus: string; within?: string; next?: string; lead?: boolean; tail?: string; calm?: boolean }) {
  const { today } = useNow(), coming = useComing('diary', 'gen1-calendar', !within), all = runsOf(days, s, focus).map((r) => 'day' in r || r.to !== s.last || !tail ? r : { ...r, to: tail }); if (lead && all[0] && !('day' in all[0])) all.shift();
  return <>{all.map((r) => 'day' in r
    ? r.day.date === focus ? null : calm && r.day.date > focus && r.day.date !== today ? <DayPart key={r.day.date} day={r.day.date} label={dayName(r.day.date, today)}><Folded id={r.day.date} of={r.day.moments} usual={opensItself(r.day, next) || r.day.moments.some(beside)} title={dayName(r.day.date, today)} label={aheadSaid(r.day)}><Moments of={r.day} next={next} /></Folded></DayPart>
    : <DayPart key={r.day.date} day={r.day.date} label={dayName(r.day.date, today)}><Label>{dayName(r.day.date, today)}</Label>{calm && r.day.date === today ? <Today of={r.day} next={next} /> : <Moments of={r.day} within={within} next={next} />}</DayPart>
    : <DayPart key={r.from} day={r.from} label={runName(r.from, r.to, today)}><Label>{runName(r.from, r.to, today)}</Label><DayNote>{coming ? 'Nothing here yet.' : days.some((d) => d.hid && d.date >= r.from && d.date <= r.to) ? 'Nothing else.' : r.to < today ? 'Nothing was planned.' : 'Nothing planned.'}</DayNote></DayPart>)}</>;
}
function Stretch({ of: s, focus, space, within, next, lead, tail, calm, onHeard }: { of: Span; focus: string; space?: string; within?: string; next?: string; lead?: boolean; tail?: string; calm?: boolean; onHeard?: (from: string, free: Free) => void }) {
  const r = useDays(s, space), show = useShown(!!calm), days = r.data && show(r.data.days), free = days && freeOf(days, s); useEffect(() => { if (free) onHeard?.(s.from, free); }, [free?.to, free?.end]);
  if (!days) return r.error && !r.waiting ? <Failed error={r.error} what={runName(s.first, s.last, focus)} onRetry={() => { void r.refresh(); }} /> : <Waiting lines={3} label={`Opening ${runName(s.first, s.last, focus)}`} />;
  return <Runs of={s} days={days} focus={focus} within={within} next={next} lead={lead} tail={tail} calm={calm} />;
}
/** Days as this person has chosen to see them. (What a space has is shown to everybody in it alike) */
export function useShown(on = true): (days: View[]) => Shown[] { const { today } = useNow(), c = me.value?.day ?? NONE; return (days) => on ? days.map((d) => shown(d, c, today)) : days; }
/** The whole of it, from `focus`. `head` is the title over it, `none` what to say when that day has nothing on it; both hear what's been fetched.
 *  Give it a `key` that changes with the day, and it starts again there. `calm` is Day's own way with it: what needs somebody first, the rest folded away, and only what they've
 *  chosen to see. `foot` goes after today, and `onChoose` is what changes that choice. */
export function Timeline({ focus, space, within, head, foot, none, calm, onReading, onChoose }: { calm?: boolean; foot?: ComponentChildren; onChoose?: () => void; focus: string; space?: string; /** its name */ within?: string; head?: ComponentChildren; none: (week: Shown[]) => ComponentChildren; onReading?: (day: string | null) => void }) {
  const [more, setMore] = useState(0), [back, setBack] = useState(0), [free, setFree] = useState<Record<string, Free>>({}), { now, today } = useNow(), next = ahead(focus, more), was = behind(focus, back), r = useDays(next[0]!, space), after = useDays(next[1]!, space), show = useShown(!!calm), days = r.data && show(r.data.days), folds = useFolds(today), clock = useSteady(now, !!calm);
  // (the one line with all its buttons, today's or not)
  const soon = nextOf([...days ?? [], ...after.data ? show(after.data.days) : []], focus, today, clock, (m) => !isToDo(m))?.id;
  const day = days?.find((d) => d.date === focus), hours = !space && day?.weather ? strip(day.weather.hours, now, focus === today) : [], first = { ...next[0]!, first: addDays(focus, 1) }, known = next.map((s, i) => i ? free[s.from] : days && freeOf(days, first)), ready = known.at(-1) !== undefined, idle = more > 0 && known.slice(-2).every((f, i) => f?.to === next.slice(-2)[i]!.last);
  // (days with nothing on them are said once, however many stretches they run across)
  const tail = (i: number) => { let to: string | undefined; for (let n = i + 1; known[n - 1]?.end && known[n]?.to; n++) { to = known[n]!.to; if (to !== next[n]!.last) break; } return to; };
  const heard = (from: string, is: Free) => setFree((x) => ({ ...x, [from]: is })), on = () => setMore(more + 1);
  return <Clock.Provider value={calm ? clock : undefined}><Days beforeLabel="Show the days before" onBefore={() => setBack(back + 1)} onAfter={ready && !idle ? on : undefined} onReading={onReading} before={was.length ? was.map((s) => <Stretch key={`${s.from}-${s.last}`} of={s} focus={focus} space={space} within={within} calm={calm} />) : undefined}>
    {head}<Ready of={r} what={focus === today ? 'Your day' : 'That day'} lines={5}>{(d) => calm && !folds.ready ? <Waiting lines={5} /> : <><Stack gap={3}>{calm && focus === today ? day && <Also of={day} next={soon} now={clock} onChoose={onChoose} /> : hours.length > 0 && <WeatherStrip hours={hours} label={`${day!.weather!.place}, hour by hour. ${day!.weather!.say}`} />}{focus === today && <MissingSources all={d.missing} />}</Stack>
      {day && (day.moments.length ? <DayPart day={focus} label={dayName(focus, today)}>{calm && focus === today ? <Today of={day} next={soon} /> : <Moments of={day} within={within} next={soon} />}</DayPart> : none(days!))}{foot}<Runs of={first} days={days!} focus={focus} within={within} next={soon} tail={tail(0)} calm={calm} />
      {next.slice(1).map((s, i) => <Stretch key={s.from} of={s} focus={focus} space={space} within={within} next={soon} lead={known[i]?.end} tail={tail(i + 1)} calm={calm} onHeard={heard} />)}{idle && ready && <Line><Button onClick={on}>Show more</Button></Line>}</>}</Ready></Days></Clock.Provider>;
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
