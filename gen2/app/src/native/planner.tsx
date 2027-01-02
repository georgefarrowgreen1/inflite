// Planning a route, for the app to draw. The planner itself is the web's own, which runs under it as always (../screens/fitness/routes/plan.tsx) and says what it's in the middle of
// (planning.ts): this shows that, and presses it. What's its own is only what a finger needs on a phone: finding a place in the field at the top, and asking what a press on the land was for.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { At, MapProps } from '@inflite/ui/map/map.tsx';
import { seen } from '@inflite/ui/map/seen.ts';
import type { Stop } from '@inflite/fit/route/route.ts';
import { online, useRoute } from '../data.ts';
import { spotIn } from '../parts/given.ts';
import { useSettled, whereIAm, type Found as Picked } from '../parts/pick.tsx';
import { longWay } from '../parts/words.ts';
import { landOf, metresFrom } from '../screens/fitness/route.ts';
import { BringRoute } from '../screens/fitness/routes/bring.tsx';
import { first, move, near, out, type Draft } from '../screens/fitness/routes/draft.ts';
import { mapIs, planning, type Planning } from '../screens/fitness/routes/planning.ts';
import { SendRoute } from '../screens/fitness/routes/send.tsx';
import { Stops, stopPoints } from '../screens/fitness/routes/stops.tsx';
import { RideWeather } from '../screens/fitness/routes/weather.tsx';
import { WayWeather } from './way-weather.tsx';
import { deep14 } from './here.ts';
import { Sheet, say as pass } from '@inflite/ui';
import { chartOf, done } from './chart.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import type { Row } from './paper.ts';
import { hillier, plannerPaper, type Extra } from './planner-paper.ts';
import { Not, sheet, usePaper } from './wires.tsx';
import { SheetIs } from '../parts/sheet-is.tsx';

const Page: Maker = (p) => { const it = planning.value; useEffect(() => () => mapIs(false), []); return it && it !== 'else' ? <Drawn {...p} it={it} /> : <Waits say={p.say} other={it === 'else'} />; };
export default Page;
/** (what's asked first is read off the web's page, whose map there is none of) */
function Waits({ say, other }: Pick<MakerProps, 'say'> & { other: boolean }) { useEffect(() => { if (other) mapIs(false); }, [other]); return <Not say={say} wait={!other} />; }

const MOST = 40, spotKey = (x: { lat: number; lon: number }) => `${x.lat.toFixed(5)},${x.lon.toFixed(5)}`, sameStop = (a: Stop, b: Stop) => a.kind === b.kind && Math.abs(a.lat - b.lat) < 1e-5 && Math.abs(a.lon - b.lon) < 1e-5;
/** The field at the top: theirs first, at once and with no connection, then anywhere by name, or by its numbers or a map's link. The same as the web's own finder (../parts/pick.tsx). */
function useFinder(it: Planning, starts: boolean, on: (p: Picked) => void): { rows: Row[]; does: Does; says?: string; q: string; set: (q: string) => void } {
  const [q, set] = useState(''), [says, tell] = useState(''), given = spotIn(q), asked = useSettled(given ? '' : q.trim()), r = useRoute('weather.find', asked.length > 1 && online.value ? { query: { q: asked } } : null, { keep: false, fresh: 600e3, hold: true }), words = given ? '' : q.trim().toLowerCase();
  const home = it.home ? it.known[0] : undefined, own = (words ? it.known.filter((p, i) => p.label.toLowerCase().includes(words) || !!home && !i && 'home'.startsWith(words)).slice(0, 4) : q ? [] : it.known.slice(0, 7)).map((p): Picked => ({ ...p, detail: p === home ? 'Home' : 'One of your places' }));
  const all: Picked[] = given && given !== 'nowhere' ? [{ ...given, label: given.label ?? '' }] : [...own, ...(asked.length > 1 && q ? r.data?.places ?? [] : []).filter((p) => !own.some((o) => spotKey(o) === spotKey(p)))].slice(0, 7), typed = useRef(''), put = (x: string) => { typed.current = x; set(x); tell(''); }, pick = (p: Picked) => { put(''); on(p); }, /* (what it is, and not where it is in the list, which the next letter changes; two can be at one spot) */ pressOf = (p: Picked) => `find:${spotKey(p)} ${p.label.replace(/[^\p{L}\p{N}]+/gu, ' ')}`;
  const here = () => { tell('Finding where you are'); whereIAm().then(pick, (e: Error) => tell(e.message)); }, none = asked.length > 1 && !!q && !!r.data && !r.waiting && !all.length && asked === q.trim();
  const rows = [...(!q ? [{ id: 'here', title: 'Where I am', glyph: 'locate', press: 'find:here' }] : []), ...all.map((p, i): Row => ({ id: `${i} ${spotKey(p)}`, title: p.label || `${p.lat}, ${p.lon}`, glyph: p.detail === 'Home' && !given ? 'home' : 'pin', ...(given ? { detail: p.label ? 'From that link' : 'This spot on the map' } : p.detail ? { detail: p.detail } : {}), press: pressOf(p) }))];
  const line = given === 'nowhere' ? 'That link doesn’t say where it is. Open it, and copy the longer one.' : says || (!q ? '' : !online.value ? 'Finding a place needs a connection.' : r.error ? r.error.message : none ? starts ? 'Nothing’s called that. Try the town it’s in.' : 'Nothing’s called that. Try the town it’s in, or press the map.' : '');
  return { q, set: put, rows, ...(line ? { says: line } : {}), does: { 'find:here': here, /* (Return can come before what was typed is drawn: then it's for them to press again, and not the first of what was there before) */ 'find:enter': () => { if (q.trim() && typed.current === q && all[0] && (given || own.length || asked === q.trim() && !r.stale)) pick(all[0]); }, ...Object.fromEntries(all.map((p) => [pressOf(p), () => pick(p)])) } };
}

function Drawn({ say, it }: MakerProps & { it: Planning }) {
  const d = it.draft, go = it.does, loop = d.sort === 'loop', [here, press] = useState<At | null>(null), [starts, setStarts] = useState(false), [wants, want] = useState(0), [spot, setSpot] = useState<Extra['spot']>(undefined), [long, setLong] = useState<string | undefined>(undefined), n = useRef(0), body = document.body;
  // (somewhere to go, unless there's nowhere to go from, or they've asked to start from somewhere else)
  const finder = useFinder(it, starts || !d.places.length, (p) => { const from = starts || !d.places.length || loop && p.here; setStarts(false); press(null); if (from) go.placed(p); else go.goTo(p); });
  // (what was beside the last way isn't beside this one)
  const line = it.way?.line; useEffect(() => { setSpot(undefined); go.found([]); }, [line]); useEffect(() => { mapIs(true); }, []); useEffect(() => { setLong(undefined); }, [d.metres, d.sort]); useEffect(() => { press(null); }, [d.places, d.sort]);
  /* (a loop that's there isn't begun somewhere else by a slip of the thumb: what the press was for is asked) */
  const chart: MapProps = { ...it.chart, points: [...(it.chart.points ?? []), ...(here ? [{ id: 'here', at: here, kind: 'place' as const, label: 'Here', picked: true }] : [])], onTap: (at) => { if (here) return press(null); if (!it.picked && loop && d.places.length) { go.hush(); press(at); } else it.chart.onTap?.(at); }, onPoint: (id) => { if (id === 'here') return press(null); press(null); it.chart.onPoint?.(id); } };
  const map = useMemo(() => { const { id: _i, k: _k, ...rest } = { id: '', ...chartOf(body, chart, { ink: () => undefined, foot: [], acts: [] }) }; return rest; }, [chart.lines, chart.points, chart.view, chart.me, chart.label, here]);
  const known = [...d.places.filter((p) => p.label && !p.here), ...it.known].map(({ lat, lon, label }) => ({ lat, lon, label: label! })), at = here && { lat: here[0], lon: here[1] }, by = at && near(at, known), stop = it.stops.find((s) => stopPoints([s])[0]!.id === it.picked), had = d.stops ?? [], isOn = !!stop && had.some((s) => sameStop(s, stop));
  const x: Extra = { map, online: online.value, find: { hint: starts || !d.places.length ? 'Where to start' : loop ? 'Where to, or just a loop' : 'Add a place', value: finder.q, items: finder.rows, ...(finder.says ? { says: finder.says } : {}), ...(wants ? { wants } : {}) }, ...(here ? { here: by ? { near: by } : {} } : {}), ...(stop ? { stop: { stop, on: isOn, full: had.length >= MOST } } : {}), ...(spot ? { spot } : {}), ...(long === undefined ? {} : { long }) };

  const to = (f: (d: Draft) => Draft) => () => { go.pick(null); go.draft(f); }, stops = (all: Stop[], text: string) => { go.stopped(all); go.pick(null); pass(text, () => go.stopped(had)); }, spotted = (p: At) => ({ label: '', lat: p[0], lon: p[1] }), called = (s: Stop) => s.label ? `“${s.label}”` : 'It';
  const typed = () => { if (long === undefined) return; const m = metresFrom(long); if (m && m !== d.metres) go.far(m); else setLong(undefined); };
  // (the keyboard goes as one that was found is pressed, and that's still where they start from)
  const each: Does = {
    plan: (v) => { seen.set(body, chart); done(body, v); }, ...finder.does, find: (v) => finder.set(v ?? ''), 'find:out': () => { if (!finder.q) setTimeout(() => setStarts(false), 500); }, 'find:open': () => { setStarts(loop && !!d.places.length); want(++n.current); },
    undo: go.undo, redo: go.redo, locate: go.locate, hush: go.hush, ask: go.ask, again: go.again, halt: go.halt, others: go.others, turn: go.turn, over: go.over, 'card:shut': () => { press(null); go.pick(null); },
    far: (v) => { const m = Math.round(Number(v) * longWay().metres); if (m >= 1000 && m <= 300_000) go.far(m); }, long: (v) => setLong(v ?? ''), 'long:enter': typed, 'long:out': typed,
    sort: (v) => { if (v === 'loop' || v === 'to') go.draft((d) => ({ ...d, sort: v })); }, roads: (v) => { if (v && v in it.roads) go.draft((d) => ({ ...d, by: v as Draft['by'] })); }, paved: (v) => go.draft((d) => ({ ...d, paved: v === 'on' })), back: (v) => go.draft((d) => ({ ...d, back: v === 'on' })), name: (v) => go.draft((d) => ({ ...d, title: v ?? '' }), 'title'),
    'here:start': () => { if (here) go.placed(spotted(here)); press(null); }, 'here:to': () => { if (here) go.goTo(spotted(here)); press(null); }, 'stop:through': () => { if (stop) { go.pick(null); go.stop(stop); } }, 'stop:add': () => { if (stop) stops([...had, stop].sort((a, b) => a.at - b.at), `${called(stop)} is a stop`); }, 'stop:out': () => { if (stop) stops(had.filter((s) => !sameStop(s, stop)), `${called(stop)} isn’t a stop now`); },
    hillier: () => { const h = hillier(it); if (h) go.choose(h.to); }, save: () => { go.keep(); }, another: () => { go.keep(true); }, send: () => { const way = it.kept, id = go.keep(); if (id && way) sheet((shut) => <SendRoute id={id} way={way} onClose={shut} />); }, bring: () => sheet((shut) => <BringRoute onClose={shut} />), weather: () => sheet((shut) => <Weather onClose={shut} />), stops: () => sheet((shut) => <Beside onClose={shut} />),
    ...Object.fromEntries(d.places.flatMap((p, i): [string, () => void][] => [[`place:${p.id}`, () => { press(null); go.pick(p.id); go.look({ is: 'at', at: [p.lat, p.lon], zoom: 13 }); }], [`out:${p.id}`, to((d) => out(d, p.id))], [`first:${p.id}`, to((d) => first(d, p.id))], [`up:${p.id}`, () => go.draft((d) => move(d, i, i - 1))], [`down:${p.id}`, () => go.draft((d) => move(d, i, i + 1))]])),
    ...Object.fromEntries((it.found?.ways ?? []).map((_, i) => [`way:${i}`, () => go.choose(i)])), ...Object.fromEntries((it.shown && it.way ? landOf(it.way)?.climbs ?? [] : []).map((c, i) => [`climb:${i}`, () => setSpot({ to: c.from / it.way!.distance, n: ++n.current })])),
  };
  usePaper(say, plannerPaper(it, x), each); return null;
}
/** The planner as it is now, for a sheet that's open over it while it changes. */
const now = (): Planning | null => { const it = planning.value; return it && it !== 'else' ? it : null; };
function Weather({ onClose }: { onClose: () => void }) { const it = now(), w = it?.found?.ways[it.found.pick]; return <Sheet of="" title="Weather along it" onClose={onClose}>{it?.kept && w && (deep14() ? <WayWeather way={it.kept} minutes={it.minutes(w)} ride={it.ride?.id} /> : <RideWeather way={it.kept} minutes={it.minutes(w)} ride={it.ride?.id} />)}</Sheet>; }
/** (gone through, or put on the route, it's the map that shows it, so the sheet's out of the way) */
function Beside({ onClose }: { onClose: () => void }) { const it = now(); return <Sheet of="" title="Places to stop" onClose={onClose}><SheetIs a="i" />{it?.kept && <Stops way={it.kept} onFound={it.does.found} onThrough={(s) => { onClose(); it.does.stop(s); }} onStops={(all, text) => { const had = it.draft.stops ?? []; it.does.stopped(all); pass(text, () => now()?.does.stopped(had)); }} />}</Sheet>; }
