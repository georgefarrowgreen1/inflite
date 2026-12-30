// Something to do together, in a letter: offered as it's written, put in their day and in the letter with one press, or made by hand. What's read is
// read on this device (parts/spot.ts); only the day it's about is ever looked up.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Button, Field, Grid, Label, Line, PenNote, PlanAsk, PlanCard, Sheet, Slip, Stack, say } from '@inflite/ui';
import { answer, did, items, newId, online, useItem } from '../../data.ts';
import type { BodyOf, NewItem } from '@inflite/contract';
import { hello } from '../../native.ts';
import { plain, shortName, type Draft, type Who } from '../../parts/mail.ts';
import { clash, dryFor, spotPlan, spotPromise, threeTimes, type Doing, type Spot } from '../../parts/spot.ts';
import { addDays, dateName, dayAt, dayShort, daysName, instantOn, isDay, timeAt, weekdayName } from '../../parts/words.ts';

export type Plan = NonNullable<BodyOf<'mail.send'>['plan']>;
type Shown = Pick<Plan, 'title' | 'starts' | 'ends' | 'allDay' | 'allDayUntil' | 'zone' | 'place'> & { times?: { starts: string }[] };
const onDay = (day: string, today: string) => `${weekdayName(day)} ${dateName(day, today)}`;
/** A plan as its card says it. */
export function planSaid(p: Shown, today: string): { day?: string; title: string; place?: string; times?: string[] } {
  const at = (t: string) => `${onDay(dayAt(p.zone, t), today)} at ${timeAt(p.zone, t)}`, place = p.place ? { place: plain(p.place) } : {}, title = plain(p.title);
  if (p.times?.length) return { title, ...place, times: p.times.map((t) => at(t.starts)) }; if (p.allDay) return { day: p.allDayUntil && p.allDayUntil > p.allDay ? daysName(p.allDay, p.allDayUntil, today) : onDay(p.allDay, today), title, ...place };
  return p.starts ? { day: onDay(dayAt(p.zone, p.starts), today), title: `${title} at ${timeAt(p.zone, p.starts)}`, ...place } : { title, ...place };
}
const saidOf = (s: Extract<Spot, { kind: 'plan' }>, today: string) => { const day = dayShort(s.day, today); return `${s.doing.title}, ${s.until ? daysName(s.day, s.until, today) : day}${s.time ? ` at ${s.time}` : ''}`; };
const eventOf = (p: Plan): NewItem => ({ type: 'event', title: p.title, ...(p.allDay ? { allDay: p.allDay, ...(p.allDayUntil ? { allDayUntil: p.allDayUntil } : {}) } : { starts: p.starts, ...(p.ends ? { ends: p.ends } : {}) }), data: { zone: p.zone, ...(p.place ? { location: p.place } : {}), ...(p.ask ? { asked: true } : {}) } } as NewItem);
const changeOf = (p: Plan) => ({ title: p.title, starts: p.starts ?? null, ends: p.ends ?? null, allDay: p.allDay ?? null, allDayUntil: p.allDayUntil ?? null, data: { zone: p.zone, location: p.place ?? null, asked: p.ask ? true : null } }) as Parameters<typeof items.change>[1];

/** What's known about that day, said under what's offered. */
function useDay(s: Spot | null, zone: string): string | undefined {
  const [is, set] = useState<{ key: string; say: string }>(), key = s?.kind === 'plan' ? `${s.day} ${s.time ?? ''} ${s.doing.title}` : '';
  useEffect(() => {
    if (s?.kind !== 'plan' || is?.key === key) return; let on = true;
    void answer('day.get', { query: { from: s.day, to: addDays(s.day, 1) } }).then(({ data }) => {
      if (!on) return; const day = data.days[0], things = day?.moments.filter((m) => m.slot === 'timed' && m.at).map((m) => ({ title: plain(m.title) || 'something', starts: m.at, ends: m.until })) ?? []; if (!day) return;
      const minutes = s.starts && s.ends ? (Date.parse(s.ends) - Date.parse(s.starts)) / 6e4 : s.doing.minutes; if (!s.starts) return set({ key, say: things.length ? `You have ${things.length === 1 ? things[0]!.title : `${things.length} things`} that day` : 'You’ve nothing on that day' });
      const hit = clash(s.starts, minutes, things), dry = s.doing.outdoors ? dryFor(day.weather?.hours ?? [], s.starts, minutes, (at) => timeAt(zone, at)) : null, when = hit && things.find((t) => t.title === hit)?.starts;
      set({ key, say: hit ? `You have ${hit}${when ? ` at ${timeAt(zone, when)}` : ''}` : dry ? /^rain/.test(dry) ? `You’re free, but there’s ${dry}` : `You’re free, and it’s ${dry}` : 'You’re free' });
    }, () => {}); return () => { on = false; };
  }, [key]); return is?.key === key ? is.say : undefined;
}
/** Times they're free, to offer someone. */
export async function freeTimes(doing: Doing, from: string, to: string, zone: string, now: number): Promise<{ starts: string; ends?: string }[]> {
  const late = doing.at >= '17:00', { data } = await answer('day.gaps', { query: { from, to, minutes: Math.min(720, doing.minutes), after: late ? '17:00' : '08:00', before: late ? '23:00' : '20:00' } }); return threeTimes(data.gaps, doing, zone, now, dayAt);
}

/** A letter that's thrown away takes what it put in their day with it, with a way back. */
export const unplanned = (p: Plan | undefined): void => { if (p?.item) did(`Draft deleted, and “${plain(p.title)}” is out of your day`, items.remove(p.item)); };

/** Everything a plan needs on the page a letter's written on. */
export function usePlan({ d, set, clock, zone }: { d: Draft; set: (p: Partial<Draft>) => void; clock: number; zone: string }) {
  const to: Who[] = [...d.to, ...d.cc, ...d.bcc], one = to.length === 1 ? to[0]! : null, name = one && plain(one.name) ? shortName(one) : undefined, plan = d.plan, today = dayAt(zone, clock), [read, setRead] = useState(''), [no, refuse] = useState<string[]>([]), [sheet, open] = useState<Partial<Plan> | null>(null), [busy, setBusy] = useState(false), latest = useRef(d); latest.current = d;
  useEffect(() => { const t = setTimeout(() => setRead(d.text), 600); return () => clearTimeout(t); }, [d.text]);
  const spot = useMemo((): Spot | null => {
    if (!read.trim()) return null; const c = { now: clock, zone, today }, p = plan || no.includes('plan') ? null : spotPlan(read, c, plain(d.subject)); if (p && (p.kind === 'plan' || one && !no.includes('times') && online.value)) return p;
    const todo = spotPromise(read, c, name); return todo && !no.includes(todo.title) ? todo : null;
  }, [read, d.subject, !plan, no, today, name, !one, online.value]), known = useDay(spot, zone);
  const made = useRef<string | undefined>(undefined);
  // (it's an event of theirs as well, and can be moved or taken out there before this goes: the letter says what's so)
  const { item: its } = useItem(plan?.item ?? null);
  useEffect(() => {
    const p = latest.current.plan; if (!p?.item || its === undefined || its && (its.id !== p.item || its.type !== 'event')) return; if (its === null) { set({ plan: undefined }); return say(`“${p.title}” isn’t in your day any more, so it’s out of this email too.`); }
    const place = its.type === 'event' && its.data.location || undefined, when = (s?: string | null) => s ? Date.parse(s) : 0; if (its.title === p.title && when(its.starts) === when(p.starts) && when(its.ends) === when(p.ends) && (its.allDay ?? '') === (p.allDay ?? '') && (its.allDayUntil || its.allDay || '') === (p.allDayUntil || p.allDay || '') && (place ?? '') === (p.place ?? '')) return;
    made.current = its.starts ?? undefined; set({ plan: { title: its.title, zone: p.zone, ask: p.ask, item: p.item, ...(its.allDay ? { allDay: its.allDay, ...(its.allDayUntil ? { allDayUntil: its.allDayUntil } : {}) } : { starts: its.starts ?? undefined, ...(its.ends ? { ends: its.ends } : {}) }), ...(place ? { place } : {}) } });
  }, [its]);
  // (a plan written about first and changed after: the card would say what isn't so any more)
  const moved = useMemo(() => { if (!plan?.starts || no.includes('moved') || !read.trim()) return null; const p = spotPlan(read, { now: clock, zone, today }, plain(d.subject)); return p?.kind === 'plan' && p.starts && p.starts !== plan.starts && made.current && made.current !== p.starts ? p : null; }, [read, plan?.starts, no]);

  /** Puts it in the letter, and in their day when it's settled when it is. One that was there already is changed. */
  const put = (next: Plan) => {
    const was = latest.current.plan, { item: _, ...bare } = next, p: Plan = { ...bare, ask: next.times ? true : next.ask };
    if (p.times) { if (was?.item) void items.remove(was.item); } else if (was?.item) { items.change(was.item, changeOf(p)); p.item = was.item; } else p.item = items.make(eventOf(p)).id;
    made.current = p.starts; set({ plan: p }); open(null);
  };
  const out = () => { const was = latest.current.plan; set({ plan: undefined }); refuse((x) => [...x, 'plan', 'times']); if (was?.item) items.remove(was.item); };
  const add = async () => {
    if (!spot || busy) return; if (spot.kind === 'todo') { refuse((x) => [...x, spot.title]); return did('On your list', items.make({ type: 'task', title: spot.title, data: { due: spot.due } } as NewItem)); }
    const base = { title: spot.doing.title, zone, ask: true, ...(spot.place ? { place: spot.place } : {}) };
    if (spot.kind === 'plan') { if (!spot.starts) return open({ ...base, allDay: spot.day, ...(spot.until ? { allDayUntil: spot.until } : {}) }); return put({ ...base, starts: spot.starts, ...(spot.ends ? { ends: spot.ends } : {}) }); }
    setBusy(true); try { const times = await freeTimes(spot.doing, spot.from, spot.to, zone, clock); if (times.length > 1) put({ ...base, times }); else open({ ...base, times }); } catch { open(base); } finally { setBusy(false); }
  };
  const dismiss = (what: string) => refuse((x) => [...x, what]), who = one ? name ?? 'them' : 'them all';
  // (the app has a whole button for it, from 8 on, so what it does is on it)
  const asks = hello.value?.native === 'on' && (hello.value.can.native ?? 0) >= 8 ? `Let ${name ?? 'them'} say yes or no` : undefined;
  const slip = moved ? <Slip key="moved" glyph={moved.doing.glyph} title={saidOf(moved, today)} detail={`The card says ${dayShort(dayAt(zone, plan!.starts!), today)} at ${timeAt(zone, plan!.starts!)}`} action="Change it" onDo={() => { put({ ...plan!, starts: moved.starts!, ends: moved.ends }); }} onNo={() => dismiss('moved')} />
    : !spot ? null : spot.kind === 'todo' ? <Slip key={spot.title} glyph="check" title={spot.title} detail={`${/^[a-z]/.test(dayShort(spot.day, today)) ? dayShort(spot.day, today).replace(/^./, (x) => x.toUpperCase()) : dayShort(spot.day, today)}, as a to-do for you`} action="Add" onDo={() => { void add(); }} onNo={() => dismiss(spot.title)} />
      : spot.kind === 'times' ? <Slip key="times" glyph={spot.doing.glyph} title={`${spot.doing.title}, ${spot.name}`} detail={`Offer ${name ?? 'them'} times you’re free`} action={busy ? 'Looking' : 'Offer'} busy={busy} onDo={() => { void add(); }} onNo={() => dismiss('times')} />
        : <Slip key="plan" glyph={spot.doing.glyph} title={saidOf(spot, today)} detail={known} action={spot.starts ? asks ?? 'Add' : 'Set a time'} onDo={() => { void add(); }} onNo={() => dismiss('plan')} />;
  const said = plan && planSaid(plan, today), ask = (on: boolean) => { const was = latest.current.plan!; set({ plan: { ...was, ask: on } }); if (was.item) items.change(was.item, { data: { asked: on ? true : null } } as Parameters<typeof items.change>[1]); };
  const card = said && <div><PlanCard {...said} onOut={out}><Button kind="plain" onClick={() => open(plan)}>Change it</Button></PlanCard>{plan.times ? <PenNote>{`${name ?? 'They'} ${name ? 'picks' : 'pick'} one, and it goes in your day.`}</PenNote> : <PlanAsk label={to.length ? `Ask ${who} if they’re coming` : 'Ask if they’re coming'} on={plan.ask} onChange={ask} />}</div>;
  return { slip, card, sheet: sheet && <PlanSheet from={sheet} one={!!one} zone={zone} today={today} now={clock} onClose={() => open(null)} onSave={put} fresh={!plan} />, open: () => open(plan ?? (spot && spot.kind !== 'todo' ? { title: spot.doing.title, ...(spot.kind === 'plan' ? spot.starts ? { starts: spot.starts, ends: spot.ends } : { allDay: spot.day } : {}), ...(spot.place ? { place: spot.place } : {}) } : {})), state: plan?.item ? 'In your day' : undefined };
}


interface Time { key: string; day: string; from: string; to: string }
/** One made by hand, or changed. With more than one time, they pick. */
function PlanSheet({ from, one, zone, today, now, onClose, onSave, fresh }: { from: Partial<Plan>; one: boolean; zone: string; today: string; now: number; fresh: boolean; onClose: () => void; onSave: (p: Plan) => void }) {
  const z = from.zone ?? zone, time = (starts?: string, ends?: string): Time => ({ key: newId('key'), day: starts ? dayAt(z, starts) : from.allDay ?? addDays(today, 1), from: starts ? timeAt(z, starts) : '', to: ends ? timeAt(z, ends) : '' });
  const [title, setTitle] = useState(from.title ?? ''), [place, setPlace] = useState(from.place ?? ''), [times, setTimes] = useState<Time[]>(() => from.times?.length ? from.times.map((t) => time(t.starts, t.ends)) : [time(from.starts, from.ends)]), [tried, setTried] = useState(false);
  const patch = (key: string, p: Partial<Time>) => setTimes((x) => x.map((t) => t.key === key ? { ...t, ...p } : t)), many = times.length > 1, starts = (t: Time) => instantOn(z, t.day, t.from), ends = (t: Time) => t.to ? { ends: instantOn(z, t.to <= t.from ? addDays(t.day, 1) : t.day, t.to) } : {};
  const wrong = (t: Time) => !isDay(t.day) ? 'Choose a day.' : many && !t.from ? 'Each one needs a time.' : (t.from ? Date.parse(starts(t)) <= now : t.day < today) ? 'That’s been.' : !t.from && t.to ? 'Say when it starts.' : '';
  const save = () => { setTried(true); if (!title.trim() || times.some(wrong)) return; const base = { title: title.trim(), zone: z, ask: from.ask ?? true, ...(place.trim() ? { place: place.trim() } : {}) }, t = times[0]!; onSave(many ? { ...base, times: times.map((x) => ({ starts: starts(x), ...ends(x) })).sort((a, b) => a.starts < b.starts ? -1 : 1) } : t.from ? { ...base, starts: starts(t), ...ends(t) } : { ...base, allDay: t.day, ...(from.allDayUntil && from.allDay === t.day ? { allDayUntil: from.allDayUntil } : {}) }); };
  return <Sheet title={fresh ? 'Add a time' : 'Change the time'} onClose={onClose} footer={<Button kind="go" onClick={save}>{fresh ? 'Add' : 'Save'}</Button>}><Stack>
    <Field label="What is it?" value={title} onInput={setTitle} maxLength={120} autoComplete="off" error={tried && !title.trim() ? 'Say what it is.' : undefined} placeholder="Ride, lunch, a call" />
    {times.map((t, i) => <Stack key={t.key} gap={2}>{many && <Line spread><Label>{`Time ${i + 1}`}</Label><Button kind="plain" label={`Take out time ${i + 1}`} onClick={() => setTimes((x) => x.filter((y) => y.key !== t.key))}>Take out</Button></Line>}<Field label="Day" type="date" min={today} value={t.day} onInput={(day) => patch(t.key, { day })} error={tried && wrong(t) ? wrong(t) : undefined} /><Grid min="small"><Field label="Starts" type="time" value={t.from} onInput={(v) => patch(t.key, { from: v })} /><Field label="Ends, if you know" type="time" value={t.to} onInput={(v) => patch(t.key, { to: v })} /></Grid></Stack>)}
    {one && times.length < 5 && <Line><Button kind="plain" glyph="plus" onClick={() => setTimes((x) => [...x, { ...x.at(-1)!, key: newId('key'), day: isDay(x.at(-1)!.day) ? addDays(x.at(-1)!.day, 1) : '' }])}>{many ? 'Another time' : 'Offer another time to pick from'}</Button></Line>}
    <Field label="Where, if you like" value={place} onInput={setPlace} maxLength={300} autoComplete="off" /></Stack></Sheet>;
}
