// The page: what matters now, then the hours, the days, and what's beside them.
import { Fragment, type ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Banner, Beside, Button, Card, Empty, Glyph, Label, Menu, Outlook, RoundButton, Row, Rows, Stack, Text, Title, Waiting, WeatherStrip, say } from '@inflite/ui';
import { call, did, failed, items, me, online, refresh, state, useRoute, type Read } from '../../data.ts';
import { go, useTitle, type ScreenProps } from '../../router.ts';
import { glyphOf, hrefOf } from '../../parts/kinds.ts';
import { Me } from '../../parts/me.tsx';
import { useNow } from '../../parts/now.ts';
import { asOf, glyphFor, lower, near, radarSays, really, soonChart, soonSays, spotHref, sureSays, warmth, whileOn, type Fcast, type Spot } from '../../parts/sky.ts';
import { Failed, Gone, Older } from '../../parts/state.tsx';
import { OnItsWay } from '../../parts/on-its-way.tsx';
import { Brought, KeepPlaces, OlderAlerts, useBrought } from '../../parts/weather/brought.tsx';
import { dropPlace, here, keepPlace, letGo, makeHome } from '../../parts/weather/device.ts';
import { arranged, type Page, type PartId } from '../../parts/weather/page.ts';
import type { Commute } from '../../parts/weather/tips.ts';
import { seen } from '../../parts/rain-map.ts';
import { dayAt, timeAt } from '../../parts/words.ts';
import { changeYou } from '../../parts/you.tsx';
import { ArrangeSheet } from './arrange.tsx';
import { WhoseWeather } from './credits.tsx';
import { Days, Hours, Reader } from './day.tsx';
import { More } from './more.tsx';
import type { More as Extra } from './outings.ts';
import { NoticesSheet, Offer } from './notices.tsx';
import { Find, HERE, NameIt, Places, PlacesSheet, asking, forget, useKept, useSpot } from './places.tsx';
import { Panels, PanelsSheet } from './solar.tsx';
import { CommuteSheet, Tips } from './tips.tsx';
import { HowClose } from './record.tsx';
import { Changed, GoodTimes, LookFor, TimeOfYear, useChosen, useMore, wantsNone } from './times.tsx';
import type { Chosen } from './telling.ts';
import { UnitsSheet, units } from './units.tsx';
import { Warnings } from './warnings.tsx';

export function Whole({ query }: ScreenProps) {
  const u = units.value, { now } = useNow(), kept = useKept(), { spot, item, gone, note } = useSpot(query, kept.all), of = useRoute('weather.get', asking(spot, u), { every: 10 * 60e3, hold: true }), more = useMore(of.data), chosen = useChosen(), [open, set] = useState<'places' | 'units' | 'notices' | 'look' | 'panels' | 'name' | 'home' | 'page' | 'commute' | null>(null), had = useBrought(), brought = had && <Brought from={had} />;
  const f = of.data && asOf(of.data, now), signedIn = !!me.value, out = state.value === 'out', may = signedIn || out, saved = f && kept.all.find((p) => (p.id || p.here && !p.home) && near(p, f)), home = f && kept.all.find((p) => p.home && near(p, f)), today = f ? dayAt(f.zone, now) : '', unnamed = query.label === HERE, called = f && (unnamed && (home ?? saved)?.label || f.place), none = wantsNone(chosen.data, more.data); useTitle(called && `Weather in ${called}`);
  // (what's kept is where it really is, not where its address rounds it to)
  const place = (label: string) => ({ name: label, ...really(f!) }), keep = (label: string) => { if (!f) return; if (out) { const s = place(label); if (keepPlace(s)) say(`${label} is kept on this device`, () => dropPlace(s)); else say('There’s no room for another here. Take one off, or sign in to keep more.'); return; } did(`${label} is one of your places`, items.make({ type: 'place', title: label, data: { ...really(f), saved: true } })); };
  const settle = async (label: string) => { if (!f) return; if (out) { const had = here.peek().home; makeHome(place(label)); say(`${label === 'Home' ? 'This' : label} is home now`, () => makeHome(had)); return; } const was = me.peek()?.home ?? null; try { await changeYou({ home: { label, ...really(f) } }); refresh((n) => n.startsWith('weather.')); say(`${label === 'Home' ? 'This' : label} is home now`, () => { void changeYou({ home: was }).then(() => refresh((n) => n.startsWith('weather.'))).catch((e: unknown) => say(failed(e).message)); }); } catch (e) { say(failed(e).message); } };
  // (how it's arranged and when they travel are the account's, or this device's with nobody signed in. What was chosen here first is given to the account once, unless it has its own)
  const mine = chosen.data?.choices, page = signedIn ? mine?.page ?? here.value.page : here.value.page, commute = signedIn ? mine?.commute ?? here.value.commute : here.value.commute;
  useEffect(() => { const { page, commute } = here.peek(); if (mine && (page || commute)) void call('weather.choose', { body: { ...page && !mine.page && { page }, ...commute && !mine.commute && { commute } } }).then(() => { letGo('page', 'commute'); return refresh((n) => n === 'weather.choices'); }).catch(() => { /* tried again at the next visit */ }); }, [!mine]);
  // (what's given at once may be older than the half hour it's kept for, and is being renewed behind it: it's read again, once, when that will have come)
  const from = of.data?.updated, again = useRef(''); useEffect(() => { if (!from || !online.value || Date.now() - Date.parse(from) < 31 * 60e3 || again.current === from) return; const t = setTimeout(() => { again.current = from; void of.refresh(); }, 5e3); return () => clearTimeout(t); }, [from]);
  const shut = () => { const q = new URLSearchParams(query); q.delete('warning'); go(`/weather${q.size ? `?${q}` : ''}`, { replace: true }); };
  const title = <Title title="Weather" detail={f && `${called}${timeAt(f.zone, now) !== timeAt(me.value?.zone ?? f.zone, now) ? `, where it’s ${timeAt(f.zone, now)}` : ''}`} end={<><RoundButton glyph="search" label="Places" popup="dialog" onClick={() => set('places')} /><Menu label="More" items={[...(may && f && !saved && !home ? [{ label: 'Save this place', glyph: 'pin' as const, onPick: () => { if (unnamed) set('name'); else keep(f.place); } }] : []), ...(saved?.mine ? [{ label: 'Take it off your places', glyph: 'close' as const, onPick: () => forget(saved) }] : []), ...(may && f && !home && (out || online.value) ? [{ label: 'Make this home', glyph: 'home' as const, onPick: () => { if (unnamed) set('home'); else void settle(f.place); } }] : []), ...(signedIn ? [{ label: 'Tell me about rain and warnings', glyph: 'bell' as const, onPick: () => set('notices') }] : []), ...(signedIn && none ? [{ label: 'Good times to be outside', glyph: 'fitness' as const, onPick: () => set('look') }] : []), ...(signedIn ? [{ label: 'Solar panels', glyph: 'sun' as const, onPick: () => set('panels') }] : []), { label: 'Your commute', glyph: 'clock', onPick: () => set('commute') }, { label: 'Arrange this page', glyph: 'edit', onPick: () => set('page') }, { label: 'Units', glyph: 'gauge', onPick: () => set('units') }, ...(signedIn ? [{ label: 'Bin', glyph: 'bin' as const, href: '/bin?kind=place' }] : [])]} /><Me /></>} />;
  const sheets = <>{open === 'places' && <PlacesSheet all={kept.all} here={f ?? undefined} onClose={() => set(null)} />}{open === 'page' && <ArrangeSheet page={page} read={out ? undefined : chosen} onClose={() => set(null)} />}{open === 'commute' && <CommuteSheet of={commute} read={out ? undefined : chosen} onClose={() => set(null)} />}{open === 'units' && <UnitsSheet onClose={() => set(null)} />}{open === 'notices' && <NoticesSheet onClose={() => set(null)} />}{open === 'look' && <LookFor of={chosen} onClose={() => set(null)} />}{open === 'panels' && <PanelsSheet of={chosen} here={f ? { ...really(f), label: called || f.place } : undefined} places={kept.all} onClose={() => set(null)} />}
    {(open === 'name' || open === 'home') && <NameIt home={open === 'home'} first={online.value && kept.known && !kept.all.some((p) => p.home)} onClose={() => set(null)} onSave={(name, home) => { set(null); if (home) void settle(name); else keep(name); }} />}</>;
  if (gone) return <Stack>{title}<Gone what="What this was for" href="/weather" back="See the weather at home" />{sheets}</Stack>;
  // (the title and the sheets have the same places either way, so that a menu or a sheet opened while it's fetched stays open as it comes)
  if (!f) return <>{title}<Stack>{of.error && !of.waiting ? of.error.code === 'cannot' ? <Beside side={null}><OnItsWay of="weather"><Empty title="Where do you want the weather for?">Find somewhere, or use where you are.</Empty></OnItsWay>{brought}<Find onFound={(to) => go(to)} />{may && <OlderAlerts />}</Beside> : <><Failed error={of.error} what={of.error.code === 'not_found' ? 'That place' : 'The weather'} onRetry={() => { void of.refresh(); }} />{brought}{may && <OlderAlerts />}</> : <Waiting lines={6} label="Opening the weather" />}</Stack>{sheets}</>;
  return <>{title}<Body f={f} place={called ?? f.place} of={of} more={more} chosen={chosen.data} none={none} choose={signedIn ? () => set('look') : undefined} panels={() => set('panels')} about={query.warning} shut={shut} spot={spot ?? null} today={today} now={now} page={page} commute={commute} offer={signedIn && !spot && brought}
    top={<>{signedIn && <Offer />}{item ? <Rows><Row wrap lead={<Glyph name={glyphOf(item)} />} title={item.title} detail={[whileOn(item, f, u, today), note].filter(Boolean).join(' ')} href={hrefOf(item)} /></Rows> : !spot && kept.known && !kept.all.some((p) => p.home) && <Banner action={<Button onClick={() => set('places')}>Choose a place</Button>}>{signedIn ? 'You haven’t said where home is, so this is roughly where you’re connected from.' : 'This is roughly where you’re connected from.'}</Banner>}</>}
    foot={signedIn ? <><div><Label end={<Button kind="plain" onClick={() => set('places')}>Find a place</Button>}>Your places</Label>{kept.all.length ? <Places all={kept.all} here={f} /> : <Text size={2} tone="mut">None yet. Find somewhere, then save it from the menu at the top.</Text>}</div><OlderAlerts /></> : out && <>{brought ?? <KeepPlaces />}<OlderAlerts /></>} />{sheets}</>;
}
function Body({ f, place, of, more, chosen, none, choose, panels, about, shut, spot, today, now, page, commute, offer, top, foot }: { page: Page | null; commute: Commute | null; f: Fcast; place: string; of: Read<Fcast>; more: Read<Extra>; chosen: Chosen | undefined; none: boolean; choose?: () => void; panels: () => void; about?: string; shut: () => void; spot: Spot | null; today: string; now: number; offer: ComponentChildren; top: ComponentChildren; foot: ComponentChildren }) {
  const u = units.value, soon = soonSays(f.soon, now), sure = sureSays(f.days, today, u), d = f.days[0], warm = f.hours.slice(0, 24), radar = radarSays(f, seen.value, now);
  if (!f.hours.length || !d) return <Stack><Empty title="This forecast has run out" action={<Button onClick={() => { void of.refresh(); }}>Try again</Button>}>{online.value ? 'Nothing newer came. Try again in a minute.' : 'It was kept a while ago, and all of it has passed. Connect to get a new one.'}</Empty>{offer}{foot}</Stack>;
  const parts: Record<PartId, () => ComponentChildren> = {
    tips: () => <Tips f={f} now={now} commute={commute} />, changed: () => <Changed of={more} f={f} now={now} />, map: () => <Rows><Row lead={<Glyph name="rain" />} title="Rain map" detail="Where it’s raining, now and soon" href={spotHref(spot ?? {}, 'map')} end={<Glyph name="next" />} /></Rows>,
    strip: () => <WeatherStrip hours={warm.map((h) => ({ time: h.time.slice(0, 2), temp: Number(warmth(h.temp, u).replace('−', '-').replace('°', '')), rain: h.rain, label: h.label }))} />, panels: () => <Panels of={more} chosen={chosen} f={f} now={now} change={panels} />, good: () => <GoodTimes of={more} f={f} place={place} now={now} spot={spot} none={none} choose={choose} />,
    hours: () => <Hours hours={f.hours} today={today} zone={f.zone} label="The next two days" />, days: () => <Days days={f.days} spot={spot} today={today} />, usual: () => <TimeOfYear of={more} f={f} now={now} />, detail: () => <More f={f} today={today} />, sure: () => sure && <div><Label>How sure this is</Label><Card title={sure.say}>{sure.why}</Card></div>, record: () => <HowClose f={f} />,
  }, { main, side } = arranged(page), all = (ids: PartId[]) => ids.map((x) => <Fragment key={x}>{parts[x]()}</Fragment>);
  return <Beside side={<>{all(side)}{foot}<WhoseWeather f={f} now={now} /></>}>
    {of.error && of.error.code !== 'offline' ? <Older of={of} /> : online.value && !of.stale && now - Date.parse(f.updated) > 3 * 36e5 && <Banner action={<Button onClick={() => { void of.refresh(); }}>Try again</Button>}>{`This forecast is from ${dayAt(f.zone, f.updated) === today ? '' : 'yesterday at '}${timeAt(f.zone, f.updated)}. A newer one isn’t coming through just now.`}</Banner>}{top}<Warnings f={f} of={of} spot={spot} now={now} about={about} shut={shut} />
    <Outlook glyph={glyphFor(radar?.sky ?? f.now.sky)} value={warmth(f.now.temp, u)} label={`${radar?.label ?? f.now.label}. Feels like ${warmth(f.now.feels, u)}. High ${warmth(d.high, u)}, low ${warmth(d.low, u)}.`} note={[radar && f.say && `The forecast: ${f.say}`, soon && !soon.falls && soon.say, f.why].filter(Boolean).join(' ')}>{radar?.say ?? f.say}</Outlook>{offer}
    {soon?.falls && <Card title={radar ? `The forecast: ${lower(soon.say)}` : soon.say}><Reader of={soonChart(f.soon, u)} short /></Card>}
    {all(main)}</Beside>;
}
