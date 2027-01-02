// Good times to be outside, what's changed since yesterday, and how a day compares with other years. All of it comes after the
// forecast, which never waits for it, and any of it may be missing.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, Card, Glyph, Label, Range, Row, Rows, Sheet, Stack, Text, Waiting } from '@inflite/ui';
import { call, did, failed, items, me, online, refresh, useRoute, type Read } from '../../data.ts';
import { Trouble, useLatest } from '../../parts/doing.tsx';
import { TickRow } from '../../parts/pick.tsx';
import { lower, near, spotHref, toKm, warmth, type Fcast, type Spot } from '../../parts/sky.ts';
import { NeedsConnection, Ready } from '../../parts/state.tsx';
import { cap, dayAt, dayName, dayShort } from '../../parts/words.ts';
import { ALSO, HOW, OUTINGS, againstSays, alsos, aroundUsual, changedOf, covers, eventOf, goodOf, looksFor, normalOf, noneSays, outings, usualSays, whenOf, type Good, type More } from './outings.ts';
import { HERE, inUnits } from './places.tsx';
import type { Chosen } from './telling.ts';
import { units } from './units.tsx';

const FEW = 3;
/** Everything beside the forecast for where it's for. */
export const useMore = (f: Fcast | undefined) => useRoute('weather.more', f ? { query: { ...toKm({ lat: f.lat, lon: f.lon }), ...inUnits(units.value), ...(units.value.rain === 'mm' ? {} : { rain: units.value.rain }) } } : null, { fresh: 10 * 60e3, every: 30 * 60e3 });
/** What someone has chosen from Weather: null signed out, when nothing's kept. */
export const useChosen = () => useRoute('weather.choices', me.value ? {} : null, { fresh: 60e3 });
/** Whether there's nothing they want good times for. What they chose says so; failing that, an answer with nothing in it, not even what doesn't fit. */
export const wantsNone = (c: Chosen | undefined, m: More | undefined) => c ? !c.choices.outings.length && !c.choices.also.length : !!m && !m.best.length && !m.none.length && !m.also.length && !m.missing.includes('best');

/** `place`: what where it's for is called. `choose` opens the list of what to look for: only for someone signed in, as that's where it's kept. */
export function GoodTimes({ of, f, place, now, spot, none, choose }: { of: Read<More>; f: Fcast; place: string; now: number; spot: Spot | null; none: boolean; choose?: () => void }) {
  const [all, show] = useState(false), [open, set] = useState<Good | null>(null), u = units.value; if (none) return null;
  // (one that's from before, with nothing left in it, is no answer)
  const whole = covers(of.at, now), good = of.data ? goodOf(of.data, now, u) : [], m = whole || good.length ? of.data : undefined, shown = all ? good : good.slice(0, FEW), rest = m && whole ? noneSays(m.none) : '', today = dayAt(f.zone, now);
  return <div><Label end={choose && <Button kind="plain" popup="dialog" label="Choose what to look for" onClick={choose}>Choose</Button>}>Good times to be outside</Label>{!m ? of.error ? <Unknown of={of} /> : <Waiting lines={2} label="Looking for good times to be outside" /> : <Stack gap={2}>
    {good.length > 0 && <Rows>{shown.map((g) => <Row key={g.key} wrap lead={<Glyph name={g.glyph} />} title={g.name} detail={`${whenOf(g, f.zone, now)}. ${g.say}`} onOpen={() => set(g)} end={g.how && <Text as="span" size={2} strong>{HOW[g.how]}</Text>} />)}</Rows>}
    {good.length > FEW && <Button kind="plain" expanded={all} onClick={() => show(!all)}>{all ? 'Show fewer' : `${good.length - FEW} more`}</Button>}
    {rest ? <Text size={2} tone="mut">{rest}</Text> : !good.length && (m.missing.includes('best') ? <Unknown of={of} /> : <Text size={2} tone="mut">{m.best.length || m.also.length ? 'The good times there were have passed.' : 'Nothing good in the next two days.'}</Text>)}</Stack>}
    {open && <OneTime g={open} f={f} place={place} now={now} day={spotHref(spot ?? {}, dayAt(f.zone, open.from) >= today ? dayAt(f.zone, open.from) : today)} choose={choose && (() => { set(null); choose(); })} onClose={() => set(null)} />}</div>;
}
const Unknown = ({ of }: { of: Read<More> }) => <Stack gap={2}><Text size={2} tone="mut">{online.value ? 'Good times couldn’t be worked out just now.' : 'Working these out needs a connection.'}</Text>{online.value && <Button kind="plain" label="Try again to find good times" onClick={() => { void of.refresh(); }}>Try again</Button>}</Stack>;
/** One of them, put in their day. ("Where you are" isn't anywhere once they've moved, so it isn't written down) */
export function putIn(g: Good, f: Fcast, place: string, now: number): void { const home = me.peek()?.home, away = !home || !near(home, f); try { did(`“${g.title}” is in your day ${dayShortIn(g, f, now)}`, items.make(eventOf(g, away && place !== HERE ? place : undefined))); } catch (e) { did(failed(e).message); } }
/** One of them: when, why, what's looked for, and into their day. With no connection that waits its turn, like anything else that's made. */
function OneTime({ g, f, place, now, day, choose, onClose }: { g: Good; f: Fcast; place: string; now: number; day: string; choose?: () => void; onClose: () => void }) {
  const who = me.value, away = !who?.home || !near(who.home, f), here = place === HERE;
  const put = () => { putIn(g, f, place, now); onClose(); };
  return <Sheet title={g.name} onClose={onClose} footer={who && <Button kind="go" glyph="plus" onClick={put}>Put it in my day</Button>}><Stack><span hidden data-shape="f" /><Text strong>{`${whenOf(g, f.zone, now)}${!away ? '' : here ? ', where you are' : `, in ${place}`}`}</Text><Text>{`${g.how ? `${HOW[g.how]}. ` : ''}${g.say}`}</Text>
    <Text size={2} tone="mut">{`It looks for ${lower(g.looks)}.`}</Text><Rows><Row title="See the whole day" detail={dayName(dayAt(f.zone, g.from), dayAt(f.zone, now))} href={day} end={<Glyph name="next" />} />{choose && <Row title="Choose what to look for" onOpen={choose} end={<Glyph name="next" />} />}</Rows></Stack></Sheet>;
}
/** "today", "tomorrow", "on Wednesday" */
const dayShortIn = (g: Good, f: Fcast, now: number) => { const d = dayShort(dayAt(f.zone, g.from), dayAt(f.zone, now)); return /^(today|tomorrow)$/.test(d) ? d : `on ${d}`; };

/** Ten outings and three things more, each kept as it's ticked. */
export function LookFor({ of, onClose }: { of: Read<Chosen>; onClose: () => void }) {
  return <Sheet title="Good times to be outside" onClose={onClose}><Stack><NeedsConnection>Changing these needs a connection.</NeedsConnection><Ready of={of} what="What to look for" lines={6}>{(c) => <Ticks c={c} />}</Ready></Stack></Sheet>;
}
type Looks = Pick<Chosen['choices'], 'outings' | 'also'>;
function Ticks({ c }: { c: Chosen }) {
  // (good times are worked out again once they've finished choosing, not at every tick: what's under the sheet can wait, and it's a lot to ask thirteen times over)
  const u = units.value, look = useRef({ due: false, shut: false }).current, again = () => { if (look.due && look.shut) void refresh((n) => n === 'weather.more'); }; useEffect(() => () => { look.shut = true; again(); }, []);
  const put = useLatest(async (body: Looks) => { await call('weather.choose', { body }); look.due = true; again(); await refresh((n) => n === 'weather.choices'); }), { outings: out, also } = put.shown ?? c.choices, turn = <T,>(all: T[], had: T[], x: T, on: boolean) => all.filter((y) => y === x ? on : had.includes(y));
  return <Stack><Text>Weather looks through the next two days for whichever you tick.</Text><Trouble of={put.error} /><Rows>{outings.map((x) => <TickRow key={x} label={OUTINGS[x].name} detail={looksFor(x, u)} on={out.includes(x)} onChange={(on) => put.put({ outings: turn(outings, out, x, on), also })} />)}</Rows>
    <div><Label>And also</Label><Rows>{alsos.map((x) => <TickRow key={x} label={ALSO[x].name} detail={ALSO[x].looks} on={also.includes(x)} onChange={(on) => put.put({ outings: out, also: turn(alsos, also, x, on) })} />)}</Rows></div>
    {!out.length && !also.length && <Text size={2} tone="mut" live>With none ticked, good times aren’t shown. They come back from Weather’s menu.</Text>}</Stack>;
}

/** Under the sentence, when there's something to say: how the forecast has moved since yesterday. */
export function Changed({ of, f, now }: { of: Read<More>; f: Fcast; now: number }) {
  const [open, set] = useState(false), c = of.data && changedOf(of.data, of.at, f.zone, now), today = dayAt(f.zone, now); if (!c) return null;
  return <><Rows><Row wrap lead={<Glyph name="clock" />} title={c.say} onOpen={() => set(true)} end={<Glyph name="next" />} /></Rows>{open && <Sheet title="What’s changed" onClose={() => set(false)}><Stack><Text>{againstSays(c.since)}</Text><Rows>{c.days.map((d) => <Row key={d.date} wrap title={cap(dayShort(d.date, today))} detail={d.say} />)}</Rows></Stack></Sheet>}</>;
}
/** How the day compares with thirty years of it. Signed out it's never looked up, so nothing's said to be missing. */
export function TimeOfYear({ of, f, now }: { of: Read<More>; f: Fcast; now: number }) {
  const u = units.value, m = of.data, n = m && normalOf(m, of.at, f.zone, now); if (!m || !n) return m && me.value && m.missing.includes('normal') ? <Text size={2} tone="mut">What’s usual here couldn’t be checked today.</Text> : null;
  return <div><Label>This time of year</Label><Card title={n.say}><Stack gap={3}><Range low={n.usual.low} high={n.usual.high} {...aroundUsual(n)} mark={n.high} label={cap(dayShort(n.date, dayAt(f.zone, now)))} format={(x) => warmth(x, u)} /><Text size={2}>{usualSays(n, u)}</Text></Stack></Card></div>;
}
