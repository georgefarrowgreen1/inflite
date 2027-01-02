// The rain map, for the app to draw over Apple's own. It asks for what the web's page does (../screens/weather/map.tsx), makes the rain into pictures here (./rain-frames.ts), and opens its sheets. The map's other layers are `whole`, which an app that's built from the ground up has nothing to draw till 14, so it isn't offered there; to one from before that it's the web's page.
// Weather can be opened by anyone, and with nobody signed in it's the web's.
import { useEffect, useRef, useState } from 'preact/hooks'; import { Glyph, Label, Row, Rows, Sheet, Stack } from '@inflite/ui';
import { me, online, useRoute } from '../data.ts'; import { useNow } from '../parts/now.ts'; import { allFound, heard, hereSoFar, LATELY, seen, stillOn, whole, type Found } from '../parts/rain-map.ts'; import { asOf, found as foundAt, soonSays, spanOf, spotHref, type Fcast } from '../parts/sky.ts';
import { WhoMadeIt } from '../screens/weather/credits.tsx'; import { WarningsHere } from '../screens/weather/on-map.tsx'; import { Find, ONMAP, Places, asking, useKept, useSpot, type Kept } from '../screens/weather/places.tsx'; import { uncheckedSaid } from '../screens/weather/telling.ts'; import { units } from '../screens/weather/units.tsx';
import { deep14, whole as every } from './here.ts'; import { drawLayer } from './layer-frames.ts'; import { layerPaper, type Layer, type LayerDrawn } from './layer-paper.ts'; import type { Maker, MakerProps } from './made.ts'; import { warnedHref } from './near-sky.ts'; import { AGAIN, lost } from './page-bits.ts'; import { drawRain } from './rain-frames.ts'; import { quartersOf, rainPaper, type Drawn } from './rain-paper.ts'; import { go } from '../router.ts'; import { Not, sheet, usePaper, useShellSaid } from './wires.tsx';

const Page: Maker = (p) => !me.value || p.query.whole && !every() ? <Not say={p.say} wait={false} /> : p.query.whole && deep14() ? <Layers {...p} /> : <TheRain {...p} />;
export default Page;
type Spot = { lat: number; lon: number };
const TEN = 10 * 60e3, to2 = (n: number) => Math.round(n * 100) / 100, /** a tenth of a degree or so: what's round a place is made again only once it's another place */ about = (s: Spot) => `${s.lat.toFixed(1)},${s.lon.toFixed(1)}`, /** more than this from where the pictures are of, and there'd be an edge to them */ away = (a: Spot, b: Spot) => Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180)) > .55;
/** The weather where the map's been moved to, with everything that can be done with a place from there. */
const thereAt = (s: Spot): string => spotHref({ ...foundAt(s), label: ONMAP });
/** Another place, on the map and not in the forecast it came from. */
function Elsewhere({ all, here, onClose }: { all: Kept[]; here?: Spot; onClose: () => void }) {
  const open = (to: string) => { onClose(); go(to.replace(/^\/weather(?=$|\?)/, '/weather/map')); }; return <Sheet of="" title="Places" onClose={onClose}><Stack gap={5}><Find onFound={open} />{all.length > 0 && <div><Label>Your places</Label><Places all={all} here={here} onOpen={open} /></div>}</Stack></Sheet>;
}
/** The app has two sets of these: the one that shows, and the one that's being made. This is the one that shows, so one that's given up part way is never made over it. */
let bank = 0;
function TheRain({ at, query, shows, say }: MakerProps) {
  const u = units.value, kept = useKept(), { spot } = useSpot(query, kept.all), r = useRoute('weather.get', asking(spot, u)), { now } = useNow(), shell = useShellSaid(at), last = useRef<Fcast | undefined>(undefined); if (r.data) last.current = r.data; else if (r.error && !r.waiting) last.current = undefined; const f = last.current && asOf(last.current, now);
  // (warnings are for the middle of the map, wherever it's been moved to, as the web's are; and so is the rain, once that's far enough from here)
  const [middle, moved] = useState<Spot | null>(null), here = f && `${f.lat},${f.lon}`, was = useRef(here); if (was.current !== here) { was.current = here; if (middle) moved(null); } const spotIs = middle ?? f, ask = spotIs && { lat: to2(spotIs.lat), lon: to2(spotIs.lon) }, w = useRoute('weather.warnings', ask ? { query: ask } : null, { every: 5 * 60e3, keep: false, hold: true });
  const own = w.at ? w.data : undefined, missed = !!w.error && (!own || now - w.at > LATELY), found = useRef<Found>(new Map()).current, any = own ?? (w.error ? undefined : w.data); if (ask && own && !w.stale) heard(found, ask, w.at, own);
  const inForce = own && whole(own) ? stillOn(own.warnings, now) : ask ? hereSoFar(found, ask, now) : [], note = any && !any.covered ? 'InFlite doesn’t read official warnings for this part of the map.' : missed || own?.checked === false ? uncheckedSaid(missed ? undefined : own?.unread, inForce.length > 0) : '';
  const [drawn, set] = useState<(Drawn & { of: string }) | null>(null), [failed, fail] = useState(false), [turn, again] = useState(0), centre = f && (middle && away(f, middle) ? middle : { lat: f.lat, lon: f.lon }), of = centre && about(centre), ten = Math.floor(now / TEN);
  useEffect(() => {
    if (!f || !centre || !of || !shows || !online.value) return; let mine = true; const to = 1 - bank, place = { lat: f.lat, lon: f.lon }, home = of === about(place); fail(false);
    void drawRain(centre, quartersOf(f, Date.now()).map((q) => q.at), { bank: to, soon: soonSays(f.soon, now)?.falls !== false, miles: u.distance === 'mi', going: () => mine }).then((x) => { if (!mine || !x) return; const { said, ...rest } = x; bank = to; set({ ...rest, of }); if (said && home) seen.value = { ...place, at: Date.now(), says: said }; }, () => { if (mine) fail(true); }); return () => { mine = false; };
  }, [here, of, ten, turn, shows, online.value, !!f]);
  const q = new URLSearchParams(query).toString(), up = { href: '/weather', label: 'Weather' }, paper = f && online.value ? rainPaper({ opens: every() && !deep14(), f, now, u, seen: seen.value, drawn, lost: failed, warnings: allFound(found, now), here: inForce, note, others: kept.all.map((p) => ({ ...p, href: spotHref(p.home ? {} : p.id ? { place: p.id } : { ...foundAt({ lat: p.lat, lon: p.lon }), label: p.label }, 'map') })), query: q, off: !online.value, notes: shell, ...(deep14() && middle ? { there: thereAt(middle) } : {}) }) : undefined;
  const off = { title: 'You’re offline', says: 'The map needs a connection.', look: 'plain' as const, up, parts: [] };
  usePaper(say, !online.value ? off : paper ?? (r.error && !r.waiting ? lost('The map', r.error, online.value, { up }) : undefined), {
    [AGAIN]: () => { void r.refresh(); again((n) => n + 1); }, places: () => sheet((shut) => <Elsewhere all={kept.all} here={f} onClose={shut} />), made: () => sheet((shut) => <WhoMadeIt onClose={shut} />), warnings: () => { if (!f || !inForce.length) return;
      // (from 14 each is a page of the app's own, in its issuer's words: one goes there, and several are chosen between)
      const to = (w: (typeof inForce)[number]) => warnedHref(middle ? { ...foundAt(middle), label: ONMAP } : spot ?? null, w); if (deep14() && inForce.length === 1) { go(to(inForce[0]!)); return; }
      sheet((shut) => deep14() ? <Sheet of="" title="Warnings here" onClose={shut}><Rows>{inForce.map((w) => <Row key={w.id} wrap title={w.title} detail={spanOf(w, f.zone, now)} href={to(w)} end={<Glyph name="next" />} />)}</Rows></Sheet> : <WarningsHere all={inForce} f={f} now={now} onClose={shut} />); },
    moved: (v) => { const [lat, lon] = (v ?? '').split(',').map(Number); if (!f || lat === undefined || lon === undefined || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 85) return; const to = { lat, lon }; moved(Math.hypot(lat - f.lat, lon - f.lon) < .05 ? null : to); } }); return null;
}

/** Temperature, wind and the rest, over the same map (from 14): what's in the middle of the map is what's said. */
function Layers({ at, query, shows, say }: MakerProps) {
  const u = units.value, kept = useKept(), { spot } = useSpot(query, kept.all), r = useRoute('weather.get', asking(spot, u)), { now } = useNow(), shell = useShellSaid(at), f = r.data && asOf(r.data, now), [kind, pick] = useState<Layer>('temp'), [middle, moved] = useState<Spot | null>(null), [drawn, set] = useState<(LayerDrawn & { of: string }) | null>(null), [failed, fail] = useState(''), [turn, again] = useState(0);
  const home = f && { lat: f.lat, lon: f.lon }, here = home && `${home.lat},${home.lon}`, was = useRef(here); if (was.current !== here) { was.current = here; if (middle) moved(null); } const centre = home && (middle && Math.hypot(middle.lat - home.lat, middle.lon - home.lon) > 2 ? middle : home), of = centre && `${kind} ${about(centre)}`, hour = Math.floor(now / 36e5);
  useEffect(() => {
    if (!centre || !of || !shows || !online.value) return; let mine = true; const to = 1 - bank; fail('');
    void drawLayer(kind, centre, hour * 36e5, { bank: to, going: () => mine }).then((x) => { if (!mine || !x) return; bank = to; set({ ...x, of }); }, () => { if (mine) fail(of); }); return () => { mine = false; };
  }, [of, hour, turn, shows, online.value]);
  const q = new URLSearchParams(Object.entries(query).filter(([k]) => k !== 'whole')).toString(), up = { href: `/weather/map${q ? `?${q}` : ''}`, label: 'Rain map' };
  usePaper(say, !online.value ? { title: 'You’re offline', says: 'The map needs a connection.', look: 'plain', up, parts: [] } : f ? layerPaper({ f, u, kind, at: middle ?? home!, away: !!middle, drawn: drawn?.of === of ? drawn : null, lost: failed === of, up, notes: shell, ...(middle ? { there: thereAt(middle) } : {}), others: kept.all.map((p) => ({ ...p, href: `${spotHref(p.home ? {} : p.id ? { place: p.id } : { ...foundAt({ lat: p.lat, lon: p.lon }), label: p.label }, 'map')}` })) }) : r.error && !r.waiting ? lost('The map', r.error, online.value, { up }) : undefined, {
    [AGAIN]: () => { void r.refresh(); again((n) => n + 1); }, made: () => sheet((shut) => <WhoMadeIt onClose={shut} />), layer: (v) => { if (v === 'rain') go(up.href, { replace: true }); else if (v) pick(v as Layer); },
    moved: (v) => { const [lat, lon] = (v ?? '').split(',').map(Number); if (!f || lat === undefined || lon === undefined || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 85) return; moved(Math.hypot(lat - f.lat, lon - f.lon) < .05 ? null : { lat, lon }); } }); return null;
}
