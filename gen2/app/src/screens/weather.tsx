// The weather for one place: what matters now, the next hours to read exactly, the days, warnings, and how sure any of it is.
// Open to someone who isn't signed in. An address says where: /weather is home, ?place= a saved one, ?lat=&lon=&label= a spot,
// and ?item= the event or trip it's wanted for. /weather/day/2026-12-26 is one day of it, beside the rest.
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { Banner, Beside, Button, Card, Choice, Detail, Empty, Facts, Fold, Glyph, Label, Level, Line, Menu, Outlook, Range, ReadChart, ReadTable, RainMap, RoundButton, Row, Rows, Select, Sheet, Stack, Text, Title, Waiting, WeatherStrip, say, type GlyphName } from '@inflite/ui';
import { did, failed, items, me, online, refresh, state, useItem, useRoute, type Read } from '../data.ts';
import { closePane, go, useTitle, type ScreenProps } from '../router.ts';
import { glyphOf, hrefOf } from '../parts/kinds.ts';
import { Me } from '../parts/me.tsx';
import { useNow } from '../parts/now.ts';
import { PlacePick } from '../parts/pick.tsx';
import { LEVELS, RAINS, SPEEDS, TEMPS, airSays, airWord, asOf, chartOf, dampWord, far, glyphFor, lower, modelsSay, moonOn, near, radarSays, seenWord, soonChart, soonSays, spanOf, speed, spotFrom, spotHref, sureSays, sureWord, tableOf, trendWord, unitsFrom, uvSays, uvWord, warmth, wayOf, wet, whereIs, whileOn, windSays, type ChartOf, type Day, type Fcast, type Spot, type Units, type What } from '../parts/sky.ts';
import { Failed, Gone, Older } from '../parts/state.tsx';
import { mark, rainMap, seen } from '../parts/rain-map.ts';
import { useSpaces } from '../parts/where.tsx';
import { LOCALE, addDays, ago, cap, dayAt, dayName, dayShort, isDay, lengthName, listOf, timeAt } from '../parts/words.ts';
import { changeYou } from '../parts/you.tsx';

/* ---- units: this device's own ---- */
const KEPT = 'weather-units', units = signal<Units>(unitsFrom((() => { try { return localStorage.getItem(KEPT); } catch { return null; } })()));
function setUnits(u: Partial<Units>) { units.value = { ...units.peek(), ...u }; try { localStorage.setItem(KEPT, JSON.stringify(units.peek())); } catch { /* storage is off: they last until it's closed */ } }
const UnitsSheet = ({ onClose }: { onClose: () => void }) => { const u = units.value; return <Sheet title="Units" onClose={onClose}><Stack><Select label="Temperature" value={u.temp} onChange={(temp) => setUnits({ temp })} options={[...TEMPS]} /><Select label="Wind" value={u.speed} onChange={(v) => setUnits({ speed: v })} options={[...SPEEDS]} /><Select label="Rain" value={u.rain} onChange={(rain) => setUnits({ rain })} options={[...RAINS]} /><Text size={2} tone="mut">These are kept on this device, for Weather only.</Text></Stack></Sheet>; };

/* ---- places ---- */
interface Kept { id?: string; label: string; lat: number; lon: number; home?: boolean; mine?: boolean; now?: { temp: number; label: string; high: number; low: number } | null }
/** Home first, then what's saved: from this device, so that they're there with no connection, and how it is at each from InFlite. */
function useKept(): { all: Kept[]; known: boolean } {
  const who = me.value, own = useRoute('items.list', who ? { query: { type: 'place', limit: 100 } } : null, { fresh: 60e3 }), far = useRoute('weather.places', who ? {} : null, { fresh: 10 * 60e3 }), { may } = useSpaces(); if (!who) return { all: [], known: true };
  const first = who.home ?? far.data?.places.find((p) => p.home), saved = (own.data?.items ?? []).flatMap((i): Kept[] => i.type === 'place' && i.data.saved ? [{ id: i.id, label: i.title, lat: i.data.lat, lon: i.data.lon, mine: may(i.space), now: far.data?.places.find((p) => p.id === i.id)?.now }] : []);
  const home: Kept[] = first ? [{ label: first.label, lat: first.lat, lon: first.lon, home: true, now: far.data?.places.find((p) => p.home && near(p, first))?.now }] : [], other = (far.data?.places ?? []).filter((p) => !p.id && !p.home && !saved.some((s) => near(s, p)));
  return { all: [...home, ...saved.sort((a, b) => a.label.localeCompare(b.label, LOCALE)), ...other], known: !!far.data || !!who.home || !!far.error };
}
const toKept = (p: Kept) => p.home ? '/weather' : spotHref(p.id ? { place: p.id } : { lat: p.lat, lon: p.lon, label: p.label });
const forget = (p: Kept) => did(`${p.label} isn’t saved any more`, items.change(p.id!, { data: { saved: false } }));
function Places({ all, here, onOpen }: { all: Kept[]; here?: { lat: number; lon: number }; onOpen?: (to: string) => void }) {
  const u = units.value; return <Rows>{all.map((p) => <Row key={p.id ?? `${p.lat},${p.lon}`} wrap on={!!here && near(p, here)} lead={<Glyph name={p.home ? 'home' : 'pin'} />} title={p.label} detail={`${p.home ? 'Home. ' : ''}${p.now ? `${p.now.label}, ${warmth(p.now.low, u)} to ${warmth(p.now.high, u)}.` : ''}`.trim() || undefined}
    href={onOpen ? undefined : toKept(p)} onOpen={onOpen && (() => onOpen(toKept(p)))} end={<>{p.now && <Text as="span" size={4} strong num>{warmth(p.now.temp, u)}</Text>}{p.id && p.mine && <RoundButton glyph="close" label={`Take ${p.label} off your places`} onClick={() => forget(p)} />}</>} />)}</Rows>;
}
const LOST: Record<number, string> = { 1: 'This browser isn’t allowed to say where you are. Allow it in the browser’s settings, or find the place by name.', 3: 'Finding where you are took too long. Try again, or find the place by name.' };
/** Asks this device where it is, only when it's pressed, and keeps no more of it than a forecast needs. */
function WhereIAm({ onFound }: { onFound: (to: string) => void }) {
  const [busy, set] = useState(false), [wrong, fail] = useState('');
  const look = () => { if (!('geolocation' in navigator)) return fail('This browser can’t say where you are. Find the place by name.'); set(true); fail(''); navigator.geolocation.getCurrentPosition(({ coords: c }) => { set(false); onFound(spotHref({ lat: Math.round(c.latitude * 100) / 100, lon: Math.round(c.longitude * 100) / 100, label: 'Where you are' })); }, (e) => { set(false); fail(LOST[e.code] ?? 'Where you are couldn’t be found just now. Try again, or find the place by name.'); }, { maximumAge: 10 * 60e3, timeout: 15e3 }); };
  return <Stack gap={2}><Button glyph="pin" wide disabled={busy} onClick={look}>{busy ? 'Finding where you are' : 'Use where I am'}</Button>{wrong ? <Banner tone="bad">{wrong}</Banner> : <Text size={2} tone="mut">Only when you press this, and only to about a kilometre.</Text>}</Stack>;
}
const Find = ({ onFound }: { onFound: (to: string) => void }) => <><PlacePick label="Find a place" onPick={(p) => onFound(spotHref({ lat: p.lat, lon: p.lon, label: p.label }))} /><WhereIAm onFound={onFound} /></>;
function PlacesSheet({ all, here, onClose }: { all: Kept[]; here?: { lat: number; lon: number }; onClose: () => void }) {
  const open = (to: string) => { onClose(); go(to); };
  return <Sheet title="Places" onClose={onClose}><Stack gap={5}><Find onFound={open} />{all.length > 0 ? <div><Label>Your places</Label><Places all={all} here={here} onOpen={open} /></div> : state.value === 'out' && <Text size={2} tone="mut">Sign in to keep places here.</Text>}</Stack></Sheet>;
}

/* ---- where an address means ---- */
/** `item`: what the weather's wanted for. `note`: why it's for here, when that isn't plain. `spot` is null for home, undefined while it's being worked out. */
function useSpot(q: Record<string, string>, places: Kept[]) {
  const { item } = useItem(q.item ?? null), at = item ? whereIs(item, places.flatMap((p) => p.id ? [{ id: p.id, title: p.label }] : [])) : null, look = at && 'q' in at ? at.q : null, found = useRoute('weather.find', look && look.length > 1 ? { query: { q: look.slice(0, 100) } } : null, { keep: false, fresh: 600e3 }), first = found.data?.places[0];
  if (!q.item) return { spot: spotFrom(q), item: null, gone: false }; if (item === undefined) return { spot: undefined, item: null, gone: false }; if (!item) return { spot: null, item: null, gone: true };
  if (at && 'place' in at) return { spot: at, item, gone: false }; if (look && first) return { spot: { lat: first.lat, lon: first.lon, label: first.label }, item, gone: false };
  return { spot: look && !found.error && !found.data ? undefined : null, item, gone: false, note: 'InFlite can’t tell where this is, so this is the weather at home.' };
}
const asking = (spot: Spot | null | undefined, u: Units, day?: string) => spot === undefined ? null : { query: { ...spot, ...(day ? { day } : {}), ...(u.temp === 'c' ? {} : { temp: u.temp }), ...(u.speed === 'kmh' ? {} : { speed: u.speed }) } };

/* ---- the parts of it ---- */
const Reader = ({ of, short }: { of: ChartOf; short?: boolean }) => <ReadChart kind={of.kind} label={of.label} points={of.points} summary={of.summary} format={of.format} zero={of.zero} least={of.least} names={of.names} short={short} />;
/** The hours as a chart of one thing at a time, and all of them as a table. */
function Hours({ hours, today, zone, label }: { hours: Fcast['hours']; today: string; zone: string; label: string }) {
  const [what, set] = useState<What>('temp'), [open, show] = useState(false), u = units.value, c = chartOf(what, hours, u, today, zone), t = tableOf(hours, u, today, zone);
  return <div><Label>{label}</Label><Card><Stack><Choice label="What to show" value={what} onChange={set} options={[{ value: 'temp', label: 'Temp' }, { value: 'rain', label: 'Rain' }, { value: 'wind', label: 'Wind' }]} /><Reader of={c} /><Text size={2} tone="mut">{c.summary}</Text><Fold label="All of it as a table" open={open} onToggle={show}><ReadTable caption={label} head={t.head} rows={t.rows} /></Fold></Stack></Card></div>;
}
function Warnings({ f, now, retry }: { f: Fcast; now: number; retry: () => void }) {
  const [open, set] = useState<number | null>(null), w = open === null ? undefined : f.warnings[open];
  return <>{f.warnings.map((x, i) => <Card key={`${x.title}${x.from}`} title={x.title} actions={<Button onClick={() => set(i)} popup="dialog" label={`Read all of it: ${x.title}`}>Read all of it</Button>}><Stack gap={2}><Line gap={2}><Level of={x.level}>{LEVELS[x.level].name}</Level><Text as="span" size={2} strong>{spanOf(x, f.zone, now)}</Text></Line><Text size={2}>{LEVELS[x.level].means}</Text></Stack></Card>)}
    {!f.covered ? <Banner>InFlite doesn’t read official warnings for this place. Its own weather service will have them.</Banner> : !f.checked && <Banner action={<Button onClick={retry}>Try again</Button>}>{f.warnings.length ? 'Some official warnings couldn’t be checked just now, so there may be others.' : 'Official warnings couldn’t be checked just now, so there may be some in force.'}</Banner>}
    {w && <Sheet title={w.title} onClose={() => set(null)}><Stack><Line gap={2}><Level of={w.level}>{LEVELS[w.level].name}</Level><Text as="span" strong>{spanOf(w, f.zone, now)}</Text></Line><Text>{LEVELS[w.level].means}</Text>{w.text && <Text>{w.text}</Text>}{w.advice && <Text>{w.advice}</Text>}{(w.area ?? w.issuer) && <Facts items={[...(w.area ? [['Where', w.area] as [string, string]] : []), ...(w.issuer ? [['From', w.issuer] as [string, string]] : [])]} />}{w.url && <Button href={w.url}>{w.issuer ? `Open it at ${w.issuer}` : 'Open it where it came from'}</Button>}</Stack></Sheet>}</>;
}
const Days = ({ days, spot, today, on }: { days: Day[]; spot: Spot | null; today: string; on?: string }) => {
  const u = units.value, [all, show] = useState(false), some = all ? days : days.slice(0, 10), from = Math.min(...days.map((d) => d.low)), to = Math.max(...days.map((d) => d.high));
  return <div><Label>The days ahead</Label><Rows>{some.map((d) => <Row key={d.date} wrap on={d.date === on} href={spotHref(spot ?? {}, d.date)} lead={<Glyph name={glyphFor(d.sky)} />} title={cap(dayShort(d.date, today))} detail={`${d.say}${d.sure?.level === 'low' ? ' Not sure yet.' : ''}`} end={<Range low={d.low} high={d.high} from={from} to={to} format={(n) => warmth(n, u)} />} />)}</Rows>{days.length > 10 && <Button kind="plain" expanded={all} onClick={() => show(!all)}>{all ? 'Show fewer days' : `Show ${days.length - 10} more days`}</Button>}</div>;
};
const daylight = (d: Pick<Day, 'sunrise' | 'sunset'>, zone: string) => d.sunrise && d.sunset ? `Up at ${timeAt(zone, d.sunrise)}, down at ${timeAt(zone, d.sunset)}: ${lengthName((Date.parse(d.sunset) - Date.parse(d.sunrise)) / 60e3)} of daylight.` : null;
/** Everything else there is to know about now, each with what it means. */
function More({ f, today }: { f: Fcast; today: string }) {
  const u = units.value, n = f.now, d = f.days[0], uv = d?.uv ?? n.uv, sun = d && daylight(d, f.zone), moon = moonOn(today), sea = f.sea, all: [GlyphName, string, string | null | false | undefined][] = [
    ['wind', 'Wind', `${windSays(n, u)}.`], ['sunrise', 'Sun', sun], ['sun', 'UV', uv !== undefined && `Up to ${Math.round(uv)} today, ${uvWord(uv)}. ${uvSays(uv)}`],
    ['fog', 'Air', f.air && `${cap(airWord(f.air.index))}, ${f.air.index} on the European index. ${airSays(f.air.index)}${f.air.pollen && f.air.pollen.level !== 'low' ? ` ${f.air.pollen.kind} pollen is ${f.air.pollen.level}.` : ''}`],
    ['drop', 'Humidity', n.humidity !== undefined && `${n.humidity}%${n.dew === undefined ? '' : `, and a dew point of ${warmth(n.dew, u)}. It feels ${dampWord(n.dew)}`}.`], ['gauge', 'Pressure', n.pressure !== undefined && `${n.pressure.toLocaleString(LOCALE)} hPa${n.trend === undefined ? '' : `, ${trendWord(n.trend)}`}.`],
    ['eye', 'How far you can see', n.visibility !== undefined && `${far(n.visibility, u)}, ${seenWord(n.visibility)}.`], ['moon', 'Moon tonight', `${moon.name}, ${moon.lit}% lit.`],
    ['waves', 'Sea', sea && `${listOf([sea.temp !== undefined && `${warmth(sea.temp, u)} in the water`, sea.wave !== undefined && `waves of ${sea.wave} m`].filter((x) => x !== false))}, ${sea.km < 1 ? 'close by' : `${far(sea.km * 1000, u)} away`}.${sea.tides.length ? ` ${cap(listOf(sea.tides.slice(0, 2).map((t) => `${t.high ? 'high' : 'low'} water at about ${timeAt(f.zone, t.at)}`)))}. It’s worked out from an ocean model, so use a tide table before you go out.` : ''}`]];
  const names = { air: 'the air', sea: 'the sea', models: 'how sure this is' }, missing = f.missing.map((m) => names[m]);
  return <div><Label>Today in detail</Label><Rows>{all.flatMap(([glyph, title, detail]) => detail ? [<Row key={title} wrap lead={<Glyph name={glyph} />} title={title} detail={detail} />] : [])}</Rows>{missing.length > 0 && <Text size={2} tone="mut">{`${cap(listOf(missing))} couldn’t be checked just now.`}</Text>}</div>;
}

/* ---- the screen ---- */
function Whole({ query }: ScreenProps) {
  const u = units.value, { now } = useNow(), kept = useKept(), { spot, item, gone, note } = useSpot(query, kept.all), of = useRoute('weather.get', asking(spot, u), { every: 10 * 60e3, hold: true }), [open, set] = useState<'places' | 'units' | null>(null);
  const f = of.data && asOf(of.data, now), signedIn = !!me.value, saved = f && kept.all.find((p) => p.id && near(p, f)), home = f && kept.all.find((p) => p.home && near(p, f)), today = f ? dayAt(f.zone, now) : ''; useTitle(f && `Weather in ${f.place}`);
  const keep = () => { if (f) did(`${f.place} is one of your places`, items.make({ type: 'place', title: f.place, data: { lat: f.lat, lon: f.lon, saved: true } })); };
  const settle = async () => { if (!f) return; const was = me.peek()?.home ?? null; try { await changeYou({ home: { label: f.place, lat: f.lat, lon: f.lon } }); refresh((n) => n.startsWith('weather.')); say(`${f.place} is home now`, () => { void changeYou({ home: was }).then(() => refresh((n) => n.startsWith('weather.'))).catch((e: unknown) => say(failed(e).message)); }); } catch (e) { say(failed(e).message); } };
  const title = <Title title="Weather" detail={f && `${f.place}${timeAt(f.zone, now) !== timeAt(me.value?.zone ?? f.zone, now) ? `, where it’s ${timeAt(f.zone, now)}` : ''}`} end={<><RoundButton glyph="search" label="Places" popup="dialog" onClick={() => set('places')} /><Menu label="More" items={[...(signedIn && f && !saved && !home ? [{ label: 'Save this place', glyph: 'pin' as const, onPick: keep }] : []), ...(saved?.mine ? [{ label: 'Take it off your places', glyph: 'close' as const, onPick: () => forget(saved) }] : []), ...(signedIn && f && !home && online.value ? [{ label: 'Make this home', glyph: 'home' as const, onPick: () => { void settle(); } }] : []), { label: 'Units', glyph: 'gauge', onPick: () => set('units') }]} /><Me /></>} />;
  const sheets = <>{open === 'places' && <PlacesSheet all={kept.all} here={f ?? undefined} onClose={() => set(null)} />}{open === 'units' && <UnitsSheet onClose={() => set(null)} />}</>;
  if (gone) return <Stack>{title}<Gone what="What this was for" href="/weather" back="See the weather at home" />{sheets}</Stack>;
  if (!f) return <Stack>{title}{of.error && !of.waiting ? of.error.code === 'cannot' ? <Beside side={null}><Empty title="Where do you want the weather for?">Find somewhere, or use where you are.</Empty><Find onFound={(to) => go(to)} /></Beside> : <Failed error={of.error} what={of.error.code === 'not_found' ? 'That place' : 'The weather'} onRetry={() => { void of.refresh(); }} /> : <Waiting lines={6} label="Opening the weather" />}{sheets}</Stack>;
  return <>{title}<Body f={f} of={of} spot={spot ?? null} today={today} now={now}
    top={item ? <Rows><Row wrap lead={<Glyph name={glyphOf(item)} />} title={item.title} detail={[whileOn(item, f, u, today), note].filter(Boolean).join(' ')} href={hrefOf(item)} /></Rows> : !spot && kept.known && !kept.all.some((p) => p.home) && <Banner action={<Button onClick={() => set('places')}>Choose a place</Button>}>{signedIn ? 'You haven’t said where home is, so this is roughly where you’re connected from.' : 'This is roughly where you’re connected from.'}</Banner>}
    foot={signedIn ? <div><Label end={<Button kind="plain" onClick={() => set('places')}>Find a place</Button>}>Your places</Label>{kept.all.length ? <Places all={kept.all} here={f} /> : <Text size={2} tone="mut">None yet. Find somewhere, then save it from the menu at the top.</Text>}</div> : state.value === 'out' && <Card title="Keep your places" actions={<Button href="/signin">Sign in</Button>}>Sign in to save places and to see the weather beside your day.</Card>} />{sheets}</>;
}
function Body({ f, of, spot, today, now, top, foot }: { f: Fcast; of: Read<Fcast>; spot: Spot | null; today: string; now: number; top: ComponentChildren; foot: ComponentChildren }) {
  const u = units.value, soon = soonSays(f.soon, now), sure = sureSays(f.days, today, u), d = f.days[0], warm = f.hours.slice(0, 24), radar = radarSays(f, seen.value, now);
  if (!f.hours.length || !d) return <Stack><Empty title="This forecast has run out" action={<Button onClick={() => { void of.refresh(); }}>Try again</Button>}>{online.value ? 'Nothing newer came. Try again in a minute.' : 'It was kept a while ago, and all of it has passed. Connect to get a new one.'}</Empty>{foot}</Stack>;
  return <Beside side={<><More f={f} today={today} />{sure && <div><Label>How sure this is</Label><Card title={sure.say}>{sure.why}</Card></div>}{foot}<Text size={1} tone="mut">{`${f.credit}. Worked out ${inside(ago(f.updated, now, f.zone))}.${f.covered && f.checked && !f.warnings.length ? ' No official warnings are in force here.' : ''}`}</Text></>}>
    {of.error && of.error.code !== 'offline' && <Older of={of} />}{top}<Warnings f={f} now={now} retry={() => { void of.refresh(); }} />
    <Outlook glyph={glyphFor(radar?.sky ?? f.now.sky)} value={warmth(f.now.temp, u)} label={`${radar?.label ?? f.now.label}. Feels like ${warmth(f.now.feels, u)}. High ${warmth(d.high, u)}, low ${warmth(d.low, u)}.`} note={[radar && f.say && `The forecast: ${f.say}`, soon && !soon.falls && soon.say, f.why].filter(Boolean).join(' ')}>{radar?.say ?? f.say}</Outlook>
    {soon?.falls && <Card title={radar ? `The forecast: ${lower(soon.say)}` : soon.say}><Reader of={soonChart(f.soon, u)} short /></Card>}
    <Rows><Row lead={<Glyph name="rain" />} title="Rain map" detail="Where it’s raining, now and soon" href={spotHref(spot ?? {}, 'map')} end={<Glyph name="next" />} /></Rows>
    <WeatherStrip hours={warm.map((h) => ({ time: h.time.slice(0, 2), temp: Number(warmth(h.temp, u).replace('−', '-').replace('°', '')), rain: h.rain, label: h.label }))} />
    <Hours hours={f.hours} today={today} zone={f.zone} label="The next two days" /><Days days={f.days} spot={spot} today={today} /></Beside>;
}
const inside = (s: string) => s.replace(/^(Just|Yesterday)/, (c) => c.toLowerCase()).replace(/^(\d\d:\d\d)$/, 'at $1');

/* ---- one day ---- */
function OneDay({ params, query }: ScreenProps) {
  const u = units.value, { now } = useNow(), day = params.day!, good = isDay(day), kept = useKept(), { spot } = useSpot(query, kept.all), all = useRoute('weather.get', good ? asking(spot, u) : null), its = useRoute('weather.get', good ? asking(spot, u, day) : null), f = its.data ?? all.data, today = f ? dayAt(f.zone, now) : '', d = f?.days.find((x) => x.date === day); useTitle(f && good ? `${dayName(day, today)} in ${f.place}` : null);
  if (!good) return <Gone what="That day" href="/weather" back="See the weather" />; if (!f) return its.error && !its.waiting ? <Failed error={its.error} what="This day" onRetry={() => { void its.refresh(); }} /> : <Waiting lines={5} label="Opening the day" />;
  if (!d) return <Detail title={dayName(day, today)} actions={<Button onClick={closePane}>See the days there are</Button>}><Text>{day < today ? 'That day has passed.' : 'That’s further off than a forecast goes. It covers about two weeks.'}</Text></Detail>;
  const turn = (n: number) => { const to = addDays(day, n), there = f.days.some((x) => x.date === to); return there ? () => go(spotHref(spot ?? {}, to), { replace: true }) : null; }, before = turn(-1), after = turn(1), sun = daylight(d, f.zone), moon = moonOn(day);
  const facts: [string, string][] = [['Temperature', `${warmth(d.low, u)} to ${warmth(d.high, u)}`], ['Rain', `${d.mm > 0 ? wet(d.mm, u) : 'None'}${d.chance === undefined ? '' : `, ${d.chance}% chance`}`], ['Wind', `Up to ${speed(d.wind, u)}${d.dir === undefined ? '' : `, mostly from ${wayOf(d.dir)}`}${d.gust === undefined ? '' : `. Gusts of ${speed(d.gust, u)}`}`],
    ...(d.uv === undefined ? [] : [['UV', `Up to ${Math.round(d.uv)}, ${uvWord(d.uv)}`] as [string, string]]), ...(d.sun === undefined ? [] : [['Sunshine', d.sun < 10 ? 'Hardly any' : `About ${lengthName(Math.round(d.sun / 15) * 15 || 15)}`] as [string, string]]), ...(sun ? [['Sun', sun] as [string, string]] : []), ['Moon', `${moon.name}, ${moon.lit}% lit`]];
  const hours = its.data?.hours ?? f.hours.filter((h) => dayAt(f.zone, h.at) === day);
  return <Detail title={dayName(day, today)} lead={`${f.place}. ${d.say}`} actions={<>{before && <Button glyph="back" onClick={before}>{dayShort(addDays(day, -1), today) === 'today' ? 'Today' : cap(dayShort(addDays(day, -1), today))}</Button>}{after && <Button onClick={after}>{cap(dayShort(addDays(day, 1), today))}</Button>}</>} from={f.credit}>
    <Stack>{hours.length > 1 ? <Hours hours={hours} today={today} zone={f.zone} label="By the hour" /> : its.waiting ? <Waiting lines={2} /> : its.error && <Banner action={<Button onClick={() => { void its.refresh(); }}>Try again</Button>}>{online.value ? its.error.message : 'The hours of this day aren’t on this device yet.'}</Banner>}
      <Facts items={facts} />{d.sure && <Card title={sureWord(d.sure)}>{modelsSay(d.sure, u)}</Card>}</Stack></Detail>;
}

/* ---- the rain map ---- */
function TheMap({ query }: ScreenProps) {
  const kept = useKept(), { spot } = useSpot(query, kept.all), of = useRoute('weather.get', asking(spot, units.value)), { now } = useNow(), f = of.data && asOf(of.data, now), warm = f && warmth(f.now.temp, units.value); useTitle(f && `Rain map around ${f.place}`);
  // (as the page beside it has it: when a newer forecast comes, and when the hour turns)
  useEffect(() => { if (f) mark(f, units.value); }, [warm]);
  if (!online.value) return <Detail title="Rain map"><Empty title="You’re offline">The map needs a connection.</Empty></Detail>; if (!f) return of.error && !of.waiting ? <Failed error={of.error} what="The map" onRetry={() => { void of.refresh(); }} /> : <Waiting lines={3} label="Opening the map" />;
  // (what's falling now is the radar's to say, and the page this came from says so when the forecast thinks otherwise)
  return <Detail title="Rain map" lead={`Around ${f.place}.`} from="Radar from RainViewer, and Open-Meteo’s forecast after that."><RainMap key={`${f.lat},${f.lon}`} start={(card, light) => rainMap(card, f, units.value, light)} /></Detail>;
}
export default function Weather(p: ScreenProps) { return p.params.day ? <OneDay {...p} /> : p.params.map ? <TheMap {...p} /> : <Whole key={JSON.stringify(p.query)} {...p} />; }
