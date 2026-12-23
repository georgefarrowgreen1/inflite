// Someone's solar panels: when the sun's on them, on the page for where they are, and the sheet where they're put in. Nothing of it
// shows to anyone who hasn't any, but for its line in Weather's menu.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Button, Card, Choice, Facts, Field, Glyph, Label, Row, Rows, Select, Sheet, Stack, Text, Waiting, say } from '@inflite/ui';
import { call, failed, online, refresh, type Read } from '../../data.ts';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { near, toKm, type Fcast } from '../../parts/sky.ts';
import { NeedsConnection, Ready } from '../../parts/state.tsx';
import { cap, dayAt, dayShort } from '../../parts/words.ts';
import { Reader } from './day.tsx';
import { TellSun } from './notices.tsx';
import type { More } from './outings.ts';
import { MOST_ROOFS, bestSays, daysLeft, eachSays, faces, firstDay, nameFor, roofSays, roofsOf, sizeFrom, slopes, sunChart, sunSays, withRoof, type Roof } from './panels.ts';
import type { Chosen } from './telling.ts';

/** On the page of the place they're at: today and tomorrow in a line, and the shape of the day. */
export function Panels({ of, chosen, f, now, change }: { of: Read<More>; chosen: Chosen | undefined; f: Fcast; now: number; change: () => void }) {
  const [picked, pick] = useState<string | null>(null), m = of.data, days = daysLeft(m?.solar?.days, f.zone, now), today = dayAt(f.zone, now), old = !m || !m.solar && !m.missing.includes('solar') && of.stale;
  // (an answer that has none, of a place that's nearly theirs, is that it hasn't)
  if (!m?.solar && !m?.missing.includes('solar') && !(old && roofsOf(chosen).some((r) => near(r, f)))) return null;
  const d = days.find((x) => x.date === picked) ?? days[firstDay(days, now)], c = d && sunChart(d, f.zone, today), each = d ? eachSays(d, f.zone) : [], best = bestSays(days, f.zone, now);
  return <div><Label end={<Button kind="plain" popup="dialog" label="Change your solar panels" onClick={change}>Change</Button>}>Solar panels</Label>{!d || !c ? old && online.value && !of.error ? <Waiting lines={2} label="Working out the sun on your panels" /> : <Unknown of={of} />
    : <Card title={sunSays(days, f.zone, now)}><Stack>{best && <Text size={2}>{best}</Text>}{days.length > 1 && <Choice label="Which day" value={d.date} onChange={pick} options={days.map((x) => ({ value: x.date, label: cap(dayShort(x.date, today)) }))} />}
      {c.points.length ? <><Reader key={d.date} of={c} short /><Text size={2} tone="mut">{c.summary}</Text></> : <Text size={2} tone="mut">No light on them to speak of.</Text>}{each.length > 0 && <Facts items={each} />}</Stack></Card>}</div>;
}
const Unknown = ({ of }: { of: Read<More> }) => <Stack gap={2}><Text size={2} tone="mut">{online.value ? 'The sun on your panels couldn’t be worked out just now.' : 'The sun on your panels hasn’t been worked out on this device yet. It will be once you’re connected.'}</Text>{online.value && <Button kind="plain" label="Try again to work out the sun on your panels" onClick={() => { void of.refresh(); }}>Try again</Button>}</Stack>;

/* ---- putting them in ---- */
interface Place { label: string; lat: number; lon: number; home?: boolean }
type Draft = Omit<Roof, 'kw'> & { kw: string; /** it isn't one of theirs yet */ fresh: boolean };
const drafted = (r: Roof): Draft => ({ ...r, kw: r.kw === null ? '' : String(r.kw), fresh: false }), CLOUD = 'It goes by the forecast of sunlight, so a tree or a chimney in the way isn’t allowed for.';
/** `here`: where the page is for. `places`: home, then those they've saved. */
export function PanelsSheet({ of, here, places, onClose }: { of: Read<Chosen>; here?: Place; places: Place[]; onClose: () => void }) {
  const roofs = roofsOf(of.data), [draft, set] = useState<Draft | null>(null), [wrong, warn] = useState<{ name?: string; kw?: string }>({}), [leaving, setLeaving] = useState(false), doing = useDoing(), first = !!of.data && !roofs.length, spots = [...places, ...here && !places.some((p) => near(p, here)) ? [here] : []].map(toKm);
  const blank = (): Draft | null => { const at = roofs[0] ?? spots.find((p) => here && near(p, here)) ?? spots[0]; return at ? { id: crypto.randomUUID().slice(0, 8), name: nameFor(roofs), lat: at.lat, lon: at.lon, place: 'place' in at ? at.place : named(at), faces: at.lat < 0 ? 'n' : 's', pitch: 35, kw: '', fresh: true } : null; };
  // (the first is the whole of the sheet: there's nothing else to see until it's in)
  const [begun] = useState(() => ({ at: null as Draft | null })), d = draft ?? (first ? begun.at ??= blank() : null), box = useRef<HTMLDivElement>(null), view = !of.data ? null : d ? 'form' : 'list', was = useRef(view);
  // (what was pressed has gone from under the cursor)
  useLayoutEffect(() => { if (was.current && view && was.current !== view) box.current?.querySelector<HTMLElement>(view === 'form' ? 'select' : 'button')?.focus(); was.current = view ?? was.current; }, [view]);
  const begin = (x: Draft | null) => { begun.at = x; set(x); }, close = () => { if (!leaving && !doing.busy && draft && JSON.stringify(draft) !== JSON.stringify(begun.at)) setLeaving(true); else onClose(); };
  const shut = !!doing.busy || !online.value, edit = (o: Partial<Draft>) => { warn({}); set({ ...d!, ...o }); }, keep = async (to: (now: Roof[]) => Roof[], sun?: true) => { await call('weather.choose', { body: { roofs: to(roofsOf(await call('weather.choices'))), ...sun && { sun } } }); await refresh((n) => n === 'weather.choices' || n === 'weather.more'); };
  const save = () => {
    const { fresh, ...r } = d!, name = r.name.trim(), kw = sizeFrom(r.kw); if (!name || kw === undefined) return warn({ ...name ? {} : { name: 'Give them a name.' }, ...kw === undefined ? { kw: 'Give a size from 0.1 to 50 kW, or leave it empty.' } : {} });
    const next = { ...r, name, kw }; void doing.run(() => keep((now) => withRoof(now, next))).then((ok) => { if (ok.ok) { begin(null); say(`“${name}” is ${fresh ? 'added' : 'changed'}`); } });
  };
  const drop = () => { const at = roofs.findIndex((x) => x.id === d!.id), had = roofs[at]!, told = of.data!.choices.sun && roofs.length === 1; void doing.run(() => keep((now) => now.filter((x) => x.id !== had.id)), 'drop').then((ok) => { if (!ok.ok) return; begin(null); say(`“${had.name}” is taken off`, () => { void keep((now) => withRoof(now, had, at), told || undefined).catch((e: unknown) => say(failed(e).message)); }); }); };
  return <Sheet title={leaving ? 'Leave without saving?' : !d ? 'Solar panels' : first ? 'Add your solar panels' : d.fresh ? 'Add more panels' : 'Change these panels'} onClose={close} footer={leaving ? <><Button onClick={() => setLeaving(false)}>Keep going</Button><Button kind="bad" onClick={onClose}>Leave</Button></> : d && <><Button kind="go" disabled={shut} onClick={save}>{doing.busy === 'yes' ? 'Saving' : d.fresh ? 'Add them' : 'Save'}</Button>{!first && <Button kind="plain" disabled={!!doing.busy} onClick={() => { doing.clear(); warn({}); begin(null); }}>Cancel</Button>}</>}>
    <div ref={box}><Stack gap={5}><NeedsConnection>Changing these needs a connection.</NeedsConnection><Ready of={of} what="Your solar panels" lines={4}>{(c) => d ? <Stack>
      {first && <Text>Say which way your panels face, and Weather shows when the sun will be on them, today and tomorrow. It’s only for you.</Text>}
      <Where d={d} spots={spots} edit={edit} />
      <Select label="Which way do they face?" value={d.faces} onChange={(v) => edit({ faces: v })} options={faces} hint={`The way they look out, away from the roof. In the middle of the day the sun is in the ${d.lat < 0 ? 'north' : 'south'}.`} />
      <Select label="How steep are they?" value={String(d.pitch)} onChange={(v) => edit({ pitch: Number(v) })} options={slopes(d.pitch)} hint="If you’re not sure, leave it like most houses." />
      <Field label="Their size in kW, if you know it" value={d.kw} onInput={(kw) => edit({ kw })} inputMode="decimal" maxLength={8} error={wrong.kw} hint="It’s in the papers from whoever fitted them. One panel is about 0.4 kW." onEnter={save} />
      <Field label="What do you call them?" value={d.name} onInput={(name) => edit({ name })} maxLength={24} error={wrong.name} onEnter={save} />
      <Trouble of={doing.error} />{!d.fresh && <Button kind="bad" disabled={shut} onClick={drop}>{doing.busy === 'drop' ? 'Taking them off' : 'Take these off'}</Button>}</Stack>
      : first ? <Text>Save a place, or set your home, and then you can add the panels there.</Text>
      : <><Stack gap={2}><Rows>{roofs.map((r) => <Row key={r.id} wrap title={r.name} detail={roofSays(r, roofs)} onOpen={() => begin(drafted(r))} end={<Glyph name="next" />} />)}</Rows>
        {roofs.length < MOST_ROOFS ? <Button glyph="plus" onClick={() => begin(blank())}>Add more that face another way</Button> : <Text size={2} tone="mut">{`That’s ${MOST_ROOFS}, which is the most there can be.`}</Text>}<Trouble of={doing.error} /></Stack><TellSun c={c} /><Text size={2} tone="mut">{CLOUD}</Text></>}</Ready></Stack></div></Sheet>;
}
/** Where they are, of the places they have. Panels stay where they were put, so somewhere that isn't theirs any more is still there to be chosen. */
function Where({ d, spots, edit }: { d: Draft; spots: Place[]; edit: (o: Partial<Draft>) => void }) {
  const all = spots.some((p) => near(p, d)) ? spots : [{ label: d.place, lat: d.lat, lon: d.lon }, ...spots], of = all.findIndex((p) => near(p, d) && named(p) === d.place), at = of < 0 ? all.findIndex((p) => near(p, d)) : of; if (all.length < 2) return <Text size={2} tone="mut">{`At ${called(all[0]!)}.`}</Text>;
  return <Select label="Where are they?" value={String(at)} onChange={(i) => { const p = all[Number(i)]!; edit({ lat: p.lat, lon: p.lon, place: named(p) }); }} options={all.map((p, i) => ({ value: String(i), label: called(p) }))} />;
}
/** What's kept of a place's name, which may be longer. */
const named = (p: Place) => p.label.trim().slice(0, 100).trim() || 'Home';
const called = (p: Place) => p.home && p.label !== 'Home' ? `Home, in ${p.label}` : p.label;
