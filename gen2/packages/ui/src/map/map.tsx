// A map: lines and points over the land, a picture until it's opened. It's a module of its own that ../index.ts never exports, because
// what draws it is large: import type { MapProps } from '@inflite/ui/map/map.tsx', and import() the rest. What goes round one is ../more/map.tsx.
import type { ComponentChildren } from 'preact';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Hidden, RoundButton } from '../base.tsx';
import { Glyph, type GlyphName } from '../glyphs.tsx';
import { MapLost, takeFocus } from '../more/map.tsx';
import { HOME, finder, fit, good, moved, nearest, path, perMetre, placer, type Box, type Camera, type Spot } from './camera.ts';
import type { Engine, Said } from './engine.d.ts';
import { BUSY, DASHES, EDGE, stretches, wideAt } from './layers.ts';
import { PATIENCE, able, live, overdue, picture, sit, type Live, type Seat } from './live.ts';
import { begins, elsewhere, seenAs } from './seen.ts';
import { isDark, useDark } from './theme.ts';

export type { Engine, Land } from './engine.d.ts';
export type At = [lat: number, lon: number];
/** What a line is of. Kinds of ground differ by their dashes as well; `effort1` to `effort7` are how hard, easy first. */
export type Tone = 'way' | 'other' | 'done' | 'ridden' | 'paved' | 'gravel' | 'rough' | 'unknown' | 'busy' | 'effort1' | 'effort2' | 'effort3' | 'effort4' | 'effort5' | 'effort6' | 'effort7';
export interface MapLine { id: string; line: At[]; tone?: Tone; /** pieces of it in other tones, by index in `line`. `busy` lies under the others: a main road, whatever it's made of */ pieces?: { from: number; to: number; tone: Tone }[]; dotted?: boolean; /** can be picked, or held to drag */ hold?: boolean }
export interface MapPoint { id: string; at: At; kind: 'start' | 'end' | 'number' | 'stop' | 'place' | 'photo' | 'person'; n?: number; glyph?: GlyphName; label: string; picked?: boolean; moves?: boolean; wrong?: boolean }
export interface MapProps {
  /** what it's a map of, for someone who can't see it */ label: string;
  lines?: MapLine[]; /** real buttons, in order, up to 60 */ points?: MapPoint[]; /** small dots, any number, with no words on them */ dots?: { id: string; at: At; tone: Tone }[];
  /** `fit` shows everything; a new `key` fits again */ view: { is: 'fit'; key?: string } | { is: 'at'; at: At; zoom: number } | { is: 'follow'; zoom?: number; turn?: boolean };
  /** where someone is: the map never asks */ me?: { at: At; near: number; course?: number }; /** a spot along something, moved by a chart */ cursor?: At;
  /** `still`: a picture until it's opened. `open`: moved and zoomed */ use: 'still' | 'open'; onOpen?: () => void;
  /** (`onMove`, and `onHold` with `done`, come once, when it's let go of. What they're given is where it is now, if nothing's changed) */
  onTap?: (at: At) => void; /** the land was pressed, where nothing's put by it: what was picked needn't be any more */ onAway?: () => void; onPoint?: (id: string) => void; onMove?: (id: string, to: At) => void; /** `index`: the point of the line nearest to where it was taken hold of. `done` never comes if they think better of it */ onHold?: (line: string, index: number, to: At, done: boolean) => void; onHover?: (line: string, index: number | null) => void;
  /** a line that can be picked was pressed, and not held */ onLine?: (id: string) => void;
  /** the part hidden by a panel, so that `fit` fits what's left. (A `MapPanel` given this map says so itself) */ under?: { bottom?: number; left?: number };
  size: 'row' | 'card' | 'fill'; /** round buttons, after its own */ actions?: ComponentChildren; /** one fact, at the top: '54 km, 620 m up' */ chip?: string; /** a card at its foot */ foot?: ComponentChildren; /** said after the map's own: 'Routes by …' */ credit?: string;
  /** there's a map of this kept on the device, with tiles down to this zoom, and nothing wider than 6 */ kept?: { to: 13 | 14 };
  /** what's shown when there can't be a map */ instead: ComponentChildren;
}
type Props = MapProps & { /** brings what draws it, once */ engine: () => Promise<Engine>; /** a button they pressed made way for it, so it has the keys */ pressed?: boolean };
export function LandMap(given: Props) { const was = useRef(given.use), p = { ...given, lines: useSame(given.lines), points: useSame(given.points), dots: useSame(given.dots) }; return p.use === 'still' ? <Still {...p} /> : <Open {...p} pressed={p.pressed || was.current === 'still'} />; }

/* ---- what both are made of ---- */
const MOST = 60;
const same = (a: unknown, b: unknown): boolean => a === b || !!a && !!b && typeof a === 'object' && typeof b === 'object' && (Array.isArray(a) ? Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i])) : Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([k, v]) => same(v, (b as Record<string, unknown>)[k])));
/** What was given last time, when this is only the same again: a screen makes its list anew each time it's drawn, and a map mustn't. */
function useSame<T>(x: T): T { const was = useRef(x); return was.current = same(was.current, x) ? was.current : x; }
const sameBox = (a: Box | null, b: Box) => !!a && Math.abs(a.w - b.w) < 1 && Math.abs(a.h - b.h) < 1;
/** A place's size, as it changes: null until it has one. */
function useBox(of: { current: HTMLElement | null }, there: boolean): Box | null { const [box, set] = useState<Box | null>(null); useLayoutEffect(() => { const el = of.current; if (!el) return; const look = () => { const b = { w: el.clientWidth, h: el.clientHeight }; if (b.w && b.h) set((was) => sameBox(was, b) ? was : b); }, o = new ResizeObserver(look); look(); o.observe(el); return () => o.disconnect(); }, [there]); return box; }
const everything = (p: MapProps): At[] => [...(p.lines ?? []).flatMap((l) => l.line), ...(p.points ?? []).map((x) => x.at), ...(p.dots ?? []).map((x) => x.at)].filter(good);
/** The first sixty are buttons. Any more are dots. */
const shared = (p: MapProps) => { const points = (p.points ?? []).filter((x) => good(x.at)), over = points.slice(MOST); return { points: points.slice(0, MOST), dots: over.length ? [...(p.dots ?? []), ...over.map((x) => ({ id: x.id, at: x.at, tone: 'way' as const }))] : p.dots }; };
/** The lines with no land under them, in the same place they'll be on it: there at once, and all there is while the rest comes. */
function Shape({ lines, camera, box }: { lines?: MapLine[]; camera: Camera; box: Box }) {
  const all = useMemo(() => { const where = placer(camera, box); return stretches(lines).map((s) => ({ ...s, d: path(s.line, where) })); }, [lines, camera, box]), w = wideAt(camera.zoom), line = (d: string, ink: string, wide: number, dash?: number[] | null) => <path d={d} stroke={`var(${ink})`} stroke-width={wide} stroke-dasharray={dash?.map((n) => n * wide).join(' ')} />;
  return <svg class="i-map-shape" viewBox={`0 0 ${box.w} ${box.h}`} aria-hidden="true">{all.map((s, i) => !s.look.edge && <g key={i}>{line(s.d, s.look.ink, w * s.look.wide, DASHES[s.look.dash])}</g>)}{all.map((s, i) => s.look.busy && <g key={i}>{line(s.d, '--mut', w + BUSY)}</g>)}{all.map((s, i) => s.look.edge && <g key={i}>{line(s.d, '--surface', w + EDGE)}</g>)}{all.map((s, i) => s.look.edge && !s.look.busy && <g key={i}>{line(s.d, s.look.ink, w * s.look.wide, DASHES[s.look.dash])}</g>)}</svg>;
}
const MARK: Partial<Record<MapPoint['kind'], GlyphName>> = { stop: 'pin', place: 'pin', photo: 'image', person: 'people' };
const Mark = ({ of }: { of: MapPoint }) => of.wrong ? <Glyph name="alert" /> : of.kind === 'number' ? <>{of.n ?? ''}</> : of.kind === 'start' ? <>S</> : of.kind === 'end' ? <i /> : <Glyph name={of.glyph ?? MARK[of.kind]!} />;
const said = (x: MapPoint) => x.wrong ? `${x.label}, needs changing` : x.label;
const put = (el: HTMLElement | null | undefined, s: Spot) => { if (el) el.style.transform = `translate(${s[0].toFixed(1)}px, ${s[1].toFixed(1)}px)`; };
/** A loop's finish, when it would be on top of its start: less than a pin's width off as it's drawn. (Not when either's picked, wrong, or can be taken hold of) */
const PIN = 24, onStart = (points: MapPoint[], where: (a: At) => Spot): string => { const one = (kind: MapPoint['kind']) => points.find((x) => x.kind === kind && !x.moves && !x.picked && !x.wrong), a = one('start'), z = one('end'); if (!a || !z) return ''; const s = where(a.at), e = where(z.at); return Math.hypot(s[0] - e[0], s[1] - e[1]) < PIN ? z.id : ''; };
/** Then one's drawn, and says it's both. */
const asOne = (points: MapPoint[], end: string) => end ? points.filter((x) => x.id !== end).map((x) => x.kind === 'start' ? { ...x, label: 'Start and finish' } : x) : points;
/** Whose map it is. OpenStreetMap's terms are that it's said, and that on a small map it may be a press away. On a larger one it's there for five seconds first, and then the same. `w`: how wide the map is. */
const ROOMY = 500, SHOWN = 5000;
function Credit({ more, w }: { more?: string; w?: number }) {
  const [open, set] = useState<'' | 'once' | 'on'>(''), seen = useRef(false), box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!w || seen.current) return; seen.current = true; if (w >= ROOMY) set('once'); }, [w]);
  useEffect(() => { if (open !== 'once') return; const t = setTimeout(() => { if (!box.current?.contains(document.activeElement)) set((was) => was === 'once' ? '' : was); }, SHOWN); return () => clearTimeout(t); }, [open]);
  return <div class="i-map-credit" ref={box}>{open && <p><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>, <a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a>{more && `. ${more}`}</p>}<button type="button" aria-label="Whose map this is" aria-expanded={!!open} onClick={() => set(open ? '' : 'on')}><span aria-hidden="true">i</span></button></div>;
}
/** Not while it's drawn elsewhere. It's found out as it comes, and only ever begins: one that's drawing goes on. */
const useDrawn = (): boolean => { const [on, set] = useState(() => !elsewhere()); useEffect(() => { if (on) return; if (!elsewhere()) { set(true); return; } return begins(() => set(true)); }, [on]); return on; };
/** Tries again when the connection's back. */
const useBack = (when: boolean, f: () => void) => { const now = useRef(f); now.current = f; useEffect(() => { if (!when) return; const go = () => now.current(); addEventListener('online', go); return () => removeEventListener('online', go); }, [when]); };

/* ---- a picture ---- */
function Still(p: Props) {
  const drawn = useDrawn();
  const [shot, set] = useState<{ src: string; dark: boolean } | null>(null), [was, now] = useState<'coming' | 'here' | 'none'>('coming'), [go, again] = useState(0), can = able(), host = useRef<HTMLDivElement>(null), box = useBox(host, can && was !== 'none'), dark = useDark(), take = useRef(!!p.pressed),
    /* (one taken in the other light would glare: its shape until there's one in this) */ src = shot?.dark === dark ? shot.src : '', is = was === 'here' && !src ? 'coming' : was, { points, dots } = useMemo(() => shared(p), [p.points, p.dots]), view = useSame(p.view);
  const camera = useMemo(() => { if (!box) return null; const m = p.size === 'row' ? 12 : 28, foot = host.current?.querySelector<HTMLElement>('.i-map-foot')?.offsetHeight ?? 0; return view.is === 'at' ? { at: view.at, zoom: view.zoom } : fit(everything(p), box, { top: p.chip ? 64 : m, right: m, bottom: foot ? 28 + foot : 26, left: m }) ?? fit(HOME, box, { top: 8, right: 8, bottom: 8, left: 8 }); }, [box, view, p.size, p.lines, p.points, p.dots, !p.chip, !p.foot]), retry = () => { now('coming'); again(go + 1); }; useBack(is === 'none', retry);
  useLayoutEffect(() => { if (take.current && is === 'coming') takeFocus(host.current?.querySelector('.i-map-open')); if (is === 'here') take.current = false; }, [is]);
  // (while the next one's taken the last one stays. One that's being made wider is taken when it's stopped, not at every width on the way)
  useEffect(() => { if (!box || !camera || !can || !drawn) return; let gone = false; const t = setTimeout(() => { picture(p.engine, { lines: p.lines, dots, box, camera, dark, ...(p.kept ? { deep: p.kept.to } : {}) }).then((u) => { if (!gone) { set({ src: u, dark }); now('here'); } }, () => { if (gone) return; if (host.current?.contains(document.activeElement)) take.current = true; now('none'); }); }, src ? 200 : 0); return () => { gone = true; clearTimeout(t); }; }, [camera, dark, go, p.lines, dots, can, drawn]);
  useLayoutEffect(() => seenAs(host.current, p));
  if (!can || is === 'none') return p.size === 'row' ? <>{p.instead}</> : <MapLost take={take.current} onAgain={can ? () => { take.current = true; retry(); } : undefined}>{p.instead}</MapLost>;
  const where = camera && box ? placer(camera, box) : null, pins = where && p.size !== 'row' ? asOne(points, onStart(points, where)) : [], spot = where && p.cursor && good(p.cursor) ? where(p.cursor) : null, over = <>{src && <img src={src} alt="" class="i-map-shot" onError={() => { set(null); now('none'); }} />}{camera && box && is !== 'here' && !src && <Shape lines={p.lines} camera={camera} box={box} />}</>;
  return <div class="i-map" data-size={p.size} data-is={is} data-still ref={host}>{p.onOpen ? <button type="button" class="i-map-open" onClick={p.onOpen} aria-label={`${p.label}. Open the map`}>{over}</button> : <div class="i-map-open" role="img" aria-label={p.label} tabIndex={-1}>{over}</div>}
    {/* (beside the button and not in it, or what it's called would have to say every letter on them) */}{where && <div class="i-map-spots" aria-hidden="true">{pins.map((x) => { const [a, b] = where(x.at); return <span key={x.id} class="i-map-spot" data-of={x.kind} data-wrong={x.wrong || undefined} style={{ transform: `translate(${a.toFixed(1)}px, ${b.toFixed(1)}px)` }}><span class="i-map-pin"><Mark of={x} /></span></span>; })}{spot && <span class="i-map-spot" data-of="cursor" style={{ transform: `translate(${spot[0].toFixed(1)}px, ${spot[1].toFixed(1)}px)` }}><i /></span>}</div>}{p.chip && <div class="i-map-top"><p class="i-map-chip">{p.chip}</p></div>}{is === 'coming' && p.size !== 'row' && <span role="status" aria-label="Opening the map" class="i-sr" />}{/* (one that's a row's is a small picture, and what the row opens has the map it's of) */}{(p.size !== 'row' || p.foot) && <div class="i-map-foot">{p.foot && <div class="i-map-card">{p.foot}</div>}<Credit more={p.credit} w={box?.w} /></div>}</div>;
}

/* ---- one that's moved ---- */
type Going = { what: 'point'; id: string; from: Spot; spot: Spot; far: boolean } | { what: 'line'; id: string; index: number; from: Spot; spot: Spot; far: boolean };
const STEP = 10, COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
function Open(p: Props & { /** a button they pressed made way for it */ pressed: boolean }) {
  const host = useRef<HTMLDivElement>(null), frame = useRef<HTMLElement>(null), dark = useDark(), { points, dots } = useMemo(() => shared(p), [p.points, p.dots]), keys = useId(), now = useRef(p); now.current = p;
  const it = useRef<Live | null>(null), cam = useRef<Camera | null>(null), [seen, shape] = useState<Camera | null>(null), at = useRef<Box | null>(null), els = useRef(new Map<string, HTMLElement>()), hand = useRef(false), seat = useRef<Seat>({ shown: true, seen: 0, rest: () => {} });
  const [is, set] = useState<'coming' | 'here' | 'resting' | 'none'>(() => able() ? 'coming' : 'none'), [go, again] = useState(0), [shot, keep] = useState(''), lost = useRef(-Infinity), takes = useRef(p.pressed), own = useRef(''), [aim, aiming] = useState(false), [told, tell] = useState(''), stage = useRef(is), box = useBox(frame, is !== 'none'), zoomed = useRef<number | undefined>(undefined); stage.current = is;
  const wake = () => { seat.current.seen = performance.now(); if (stage.current === 'resting') { set('coming'); again((n) => n + 1); } }; const retry = () => { lost.current = -Infinity; set('coming'); again((n) => n + 1); }; useBack(is === 'none' && able(), retry);

  useEffect(() => () => { if (shot && shot === own.current) URL.revokeObjectURL(shot); }, [shot]);

  /* -- where everything is -- */
  const going = useRef<Going | null>(null), nudged = useRef<{ id: string; from: At; at: At; by: [number, number]; /** it's been put there */ done?: boolean; t?: ReturnType<typeof setTimeout> } | null>(null);
  const panel = () => { const el = frame.current?.closest('.i-map-beside')?.querySelector<HTMLElement>(':scope > .i-map-panel'), u = now.current.under; let bottom = u?.bottom ?? 0; if (el && frame.current) { const a = el.getBoundingClientRect(), b = frame.current.getBoundingClientRect(); if (a.right > b.left + 1 && a.left < b.right - 1 && a.top < b.bottom) bottom = Math.max(bottom, Math.min(b.height, b.bottom - Math.max(a.top, b.top))); } return { bottom, left: u?.left ?? 0 }; };
  const loop = useRef(''), [ends, join] = useState('');
  /** Every button, the person, the dot and the cross on their spots. Done by hand: it's sixty times a second while the map moves. */
  const place = () => {
    const c = cam.current, b = at.current; if (!c || !b) return; const where = placer(c, b), g = going.current, { me, cursor, points: all = [] } = now.current, el = (id: string) => els.current.get(id);
    for (const x of all) { const e = el(x.id); if (!e || !good(x.at)) continue; const s = g?.what === 'point' && g.id === x.id ? g.spot : where(nudged.current?.id === x.id ? nudged.current.at : x.at), out = s[0] < -14 || s[1] < -14 || s[0] > b.w + 14 || s[1] > b.h + 14; e.toggleAttribute('data-out', out); put(e, out ? [Math.max(0, Math.min(b.w, s[0])), Math.max(0, Math.min(b.h, s[1]))] : s); }
    const end = onStart(all.filter((x) => good(x.at)), where); if (end !== loop.current) join(loop.current = end);
    if (cursor && good(cursor)) put(el(' cursor'), where(cursor)); if (me && good(me.at)) { const m = where(me.at), n = el(' near'); put(el(' me'), m); put(n, m); const w = Math.min(4000, 2 * me.near * perMetre({ at: me.at, zoom: c.zoom })); if (n) { n.style.width = n.style.height = `${w.toFixed(0)}px`; n.hidden = w < 26; } const a = el(' course'); if (a) a.style.rotate = `${(me.course ?? 0) - (c.turn ?? 0)}deg`; }
    const pull = el(' pull'); if (pull && g?.what === 'line') { put(pull, g.spot); const l = now.current.lines?.find((x) => x.id === g.id), from = l?.line[g.index], rope = el(' rope'); if (from && rope) { const [x, y] = where(from), dx = g.spot[0] - x, dy = g.spot[1] - y; rope.style.width = `${Math.hypot(dx, dy).toFixed(1)}px`; rope.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${Math.atan2(dy, dx)}rad)`; } }
    const under = panel(), cross = el(' cross'); frame.current?.style.setProperty('--under', `${Math.round(under.bottom)}px`); if (cross) put(cross, [(b.w + under.left) / 2, (b.h - under.bottom) / 2]);
  };
  const look = (c: Camera, how: 'jump' | 'ease' | 'follow') => { if (it.current && stage.current !== 'none') it.current.go(c, how); else { cam.current = c; shape(c); place(); } };
  /** Where it should be looked at from, by what it was asked for. */
  const want = (view = p.view): Camera | null => {
    const b = at.current; if (!b) return null; const foot = frame.current?.querySelector<HTMLElement>('.i-map-foot')?.offsetHeight ?? 22, u = panel(), room = { top: p.chip ? 66 : 32, right: b.w > 260 ? 32 + (frame.current?.querySelector<HTMLElement>('.i-map-tools')?.offsetWidth ?? 44) : 30, bottom: 28 + foot + u.bottom, left: 30 + u.left }, me = now.current.me; if (p.foot) u.bottom += foot;
    if (view.is === 'at') return { at: finder({ at: view.at, zoom: view.zoom }, b)([(b.w - u.left) / 2, (b.h + u.bottom) / 2]), zoom: view.zoom };
    // (following, there's more to see ahead than behind: turned with them, they're two thirds of the way down)
    if (view.is === 'follow' && me && good(me.at)) { const c = { at: me.at, zoom: zoomed.current ?? view.zoom ?? 15, ...(view.turn ? { turn: me.course ?? cam.current?.turn ?? 0 } : {}) }, down = view.turn ? .16 * (b.h - u.bottom) : 0; return { ...c, at: finder(c, b)([(b.w - u.left) / 2, (b.h + u.bottom) / 2 - down]) }; }
    return fit(everything(now.current), b, room) ?? fit(HOME, b, { top: 12, right: 12, bottom: 12, left: 12 });
  };
  const some = useMemo(() => everything(p).length > 0, [p.lines, p.points, p.dots]), asked = JSON.stringify(p.view), had = useRef({ asked, some, box: null as Box | null });
  // (it's put there again when what's asked for changes, when there's something at last, and when its room changes, unless they've moved it themselves)
  useLayoutEffect(() => {
    if (!box) return; const was = had.current, first = !was.box; at.current = box; had.current = { asked, some, box }; if (was.asked !== asked) { hand.current = false; zoomed.current = undefined; } it.current?.map.resize();
    if (first || was.asked !== asked || some && !was.some || !sameBox(was.box, box) && !hand.current) { const c = want(); if (c) look(c, first || was.asked === asked && some === was.some ? 'jump' : 'ease'); }
  }, [box, asked, some]);
  useEffect(() => { const m = p.me; if (!m || p.view.is !== 'follow' || hand.current || !had.current.box) return; const c = want(); if (c) look(c, 'follow'); }, [p.me?.at[0], p.me?.at[1], p.me?.course]);
  // (a panel over its foot that's been pulled up or down)
  useEffect(() => { const el = frame.current?.closest('.i-map-beside')?.querySelector(':scope > .i-map-panel'); if (!el) return; let was = panel().bottom, t: ReturnType<typeof setTimeout> | undefined; const o = new ResizeObserver(() => { place(); clearTimeout(t); t = setTimeout(() => { const b = panel().bottom; if (Math.abs(b - was) < 8) return; was = b; if (!hand.current) { const c = want(now.current.view); if (c) look(c, 'ease'); } }, 120); }); o.observe(el); return () => { clearTimeout(t); o.disconnect(); }; }, [is === 'none']);
  useLayoutEffect(place);

  /* -- the engine -- */
  const ready = !!box && is !== 'none', here = useDrawn();
  useEffect(() => {
    if (!ready || !here || stage.current === 'resting') return; let gone = false, mine: Live | null = null, up = () => {}; const from = performance.now(), off = overdue(PATIENCE, () => { if (!mine) fail(); }), fail = () => { if (gone) return; held(); stop(); set('none'); };
    /* (what comes in its place has the keys if it had) */ const held = () => { if (frame.current?.contains(document.activeElement)) takes.current = true; };
    const stop = () => { off(); up(); gone = true; if (mine) { if (it.current === mine) it.current = null; mine.remove(); } };
    void p.engine().then(async (engine) => {
      if (gone) return;
      // (one that hadn't anything to show yet has its picture taken by the one that takes pictures)
      seat.current.rest = () => { if (gone) return; const l = it.current, end = (u: string) => { if (gone) return; stop(); if (u) own.current = u; keep(u); shape(cam.current); set('resting'); }; if (l && stage.current === 'here') return l.picture().then(end, () => end('')); end(''); shoot(); };
      const got = sit(seat.current); up = got.up; await got.room; if (gone) return; const q = now.current, first = cam.current ?? want(); if (!first) return fail();
      const el = document.createElement('div'); el.className = 'i-map-gl'; host.current!.replaceChildren(el); mine = live(engine, el, { lines: q.lines, dots: shared(q).dots }, { dark, camera: first, shy: q.size !== 'fill', taps: !!q.onTap, patience: Math.max(3e3, PATIENCE - (performance.now() - from)), ...(q.kept ? { deep: q.kept.to, ...(navigator.onLine ? {} : { least: 6 }) } : {}) }); const m = mine.map, l = mine; it.current = l; cam.current = l.camera(); place(); /* (it may not go as far off as it was asked to) */
      m.on('move', () => { if (it.current !== l) return; cam.current = l.camera(); place(); }); m.on('movestart', (e) => { if (e.originalEvent) { hand.current = true; seat.current.seen = performance.now(); } }); m.on('click', (e) => press(e, l));
      m.on('webglcontextlost', () => { if (gone) return; held(); stop(); const was = lost.current; lost.current = performance.now(); shape(cam.current); /* (twice in a minute, and it won't be had) */ if (lost.current - was < 6e4) set('none'); else { set('coming'); again((n) => n + 1); } });
      const canvas = m.getCanvas(); canvas.setAttribute('role', 'application'); canvas.setAttribute('aria-label', q.label); canvas.setAttribute('aria-describedby', keys); canvas.addEventListener('focus', () => aiming(canvas.matches(':focus-visible'))); canvas.addEventListener('blur', () => aiming(false)); if (takes.current && document.activeElement === document.body) canvas.focus({ preventScroll: true }); takes.current = false;
      canvas.addEventListener('keydown', (e) => { const f = now.current.onTap, b = at.current; if (e.key !== 'Enter' || e.repeat || !f || !b || !cam.current) return; e.preventDefault(); const u = panel(); f(finder(cam.current, b)([(b.w + u.left) / 2, (b.h - u.bottom) / 2])); });
      l.ready.then(() => { if (gone) return; off(); set('here'); setTimeout(() => { if (!gone) { keep(''); shape(null); } }, 400); /* (once it has faded in over them) */ }, fail);
    }).catch(fail);
    return () => { if (!gone) stop(); };
  }, [ready, go, here]);
  useEffect(() => { it.current?.draw({ lines: p.lines, dots }); }, [p.lines, dots]); useEffect(() => { it.current?.light(dark); }, [dark]); useEffect(() => { it.current?.map.getCanvas().setAttribute('aria-label', p.label); }, [p.label]);
  /** Its picture, by the one that takes them. */
  const shoot = () => { const q = now.current, b = at.current, c = cam.current; if (b && c) picture(q.engine, { lines: q.lines, dots: shared(q).dots, box: b, camera: c, dark: isDark(), ...(q.kept ? { deep: q.kept.to } : {}) }).then((u) => { if (stage.current === 'resting' && at.current === b) keep(u); }, () => {}); };
  // (one that's resting when its room changes: its places are where they'd be in the new one, and its picture isn't)
  useEffect(() => { if (stage.current !== 'resting') return; keep(''); shape(cam.current); const t = setTimeout(shoot, 200); return () => clearTimeout(t); }, [box]);
  // (what's drawn has changed, or the light has, and the picture of it hasn't)
  const drawn = useRef([p.lines, dark, asked]); useEffect(() => { const was = drawn.current; drawn.current = [p.lines, dark, asked]; if (was.some((x, i) => x !== drawn.current[i]) && seat.current.shown) wake(); }, [p.lines, dark, asked]);
  useEffect(() => { const el = frame.current; if (!el) return; /* (several at once: how it is now is the last) */ const o = new IntersectionObserver((all) => { const on = all.at(-1)!.isIntersecting; if (on !== seat.current.shown) { seat.current.shown = on; seat.current.seen = performance.now(); if (on) wake(); } }); o.observe(el); return () => o.disconnect(); }, [is === 'none']);
  // (land that didn't come is asked for again when the connection's back. A phone often doesn't say, so following asks now and then as well)
  const follows = p.view.is === 'follow'; useEffect(() => { const f = () => it.current?.again(), back = () => { it.current?.map.setMinZoom(0); f(); }; addEventListener('online', back); const t = follows ? setInterval(() => { if (!document.hidden) f(); }, 60e3) : undefined; return () => { removeEventListener('online', back); clearInterval(t); }; }, [follows]);

  /* -- pressing it, and taking hold of things -- */
  const near = (s: Spot, most: number, holds = false) => { const c = cam.current, b = at.current; if (!c || !b) return null; const where = placer(c, b); let best: { id: string; index: number; off: number; hold: boolean } | null = null; for (const l of now.current.lines ?? []) { if (holds && !l.hold) continue; const n = nearest(l.line, s, where, best?.off ?? most); if (n) best = { id: l.id, hold: !!l.hold, ...n }; } return best; };
  const quiet = useRef(0), press = (e: Said, l: Live) => {
    const q = now.current; if (!e.point || !e.lngLat || performance.now() < quiet.current) return; const s: Spot = [e.point.x, e.point.y], thumb = (e.originalEvent as PointerEvent | undefined)?.pointerType === 'touch' || matchMedia('(pointer: coarse)').matches, r = thumb ? 22 : 10;
    const dot = q.onPoint && l.map.queryRenderedFeatures([[s[0] - r, s[1] - r], [s[0] + r, s[1] + r]], { layers: ['dots'] })[0]; if (dot) return q.onPoint!(String(dot.properties.id));
    const on = near(s, r); if (on?.hold && q.onLine) return q.onLine(on.id); if (q.onTap) return q.onTap([Math.round(e.lngLat.lat * 1e6) / 1e6, Math.round(e.lngLat.lng * 1e6) / 1e6]); q.onAway?.(); if (thumb && q.onHover) q.onHover(on?.id ?? q.lines?.[0]?.id ?? '', on?.index ?? null);
  };
  const [pulling, pull] = useState(false), spotOf = (e: PointerEvent): Spot => { const r = frame.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  /** One thing held by one finger, until it's let go of. Held near an edge, the map comes along, and goes back with it if they think better of it. */
  const hold = (g: Going, e: PointerEvent, end: (g: Going, to: At) => void) => {
    const id = e.pointerId, mover = it.current?.map, was = cam.current, moved = hand.current; let frameId = 0; going.current = g; mover?.dragPan.disable(); if (g.far) hand.current = true;
    const tick = () => { frameId = requestAnimationFrame(tick); const b = at.current, c = cam.current; if (!b || !c || !g.far) return; const u = panel(), by = (n: number, from: number, to: number) => n < from + 28 ? -6 : n > to - 28 ? 6 : 0, dx = by(g.spot[0], u.left, b.w), dy = by(g.spot[1], 0, b.h - u.bottom); if (dx || dy) { look({ ...c, at: finder(c, b)([b.w / 2 + dx, b.h / 2 + dy]) }, 'jump'); place(); } }; frameId = requestAnimationFrame(tick);
    const to = () => finder(cam.current!, at.current!)(g.spot), over = () => { cancelAnimationFrame(frameId); for (const [w, f] of on) removeEventListener(w, f as EventListener, true); mover?.dragPan.enable(); quiet.current = performance.now() + 80; }, away = () => { over(); going.current = null; pull(false); place(); }, back = () => { away(); hand.current = moved; if (was) look(was, 'jump'); };
    const on: [string, (e: never) => void][] = [
      ['pointermove', (m: PointerEvent) => { if (m.pointerId !== id) return; m.preventDefault(); g.spot = spotOf(m); if (!g.far && Math.hypot(g.spot[0] - g.from[0], g.spot[1] - g.from[1]) > 4) { g.far = hand.current = true; if (g.what === 'line') pull(true); } if (g.far) { place(); if (g.what === 'line') now.current.onHold?.(g.id, g.index, to(), false); } }],
      ['pointerup', (m: PointerEvent) => { if (m.pointerId !== id) return; const where = to(); over(); if (!g.far) { away(); quiet.current = 0; return; } end(g, where); /* (by the second frame whoever it was given to has put it somewhere, there or back) */ requestAnimationFrame(() => requestAnimationFrame(away)); }],
      ['pointercancel', (m: PointerEvent) => { if (m.pointerId === id) back(); }], ['keydown', (k: KeyboardEvent) => { if (k.key === 'Escape') { k.preventDefault(); k.stopPropagation(); back(); } }], ['touchmove', (m: TouchEvent) => { if (g.far || g.what === 'line') m.preventDefault(); }],
    ]; for (const [w, f] of on) addEventListener(w, f as EventListener, { capture: true, passive: false });
  };
  // (a line: at once by mouse. A finger has to rest on it first, or the map could never be moved from there)
  const take = (e: PointerEvent) => {
    if (e.button || !p.onHold || !it.current || is !== 'here' || !(e.target as Element).closest('.i-map-gl')) return; const s = spotOf(e), touch = e.pointerType !== 'mouse', l = near(s, touch ? 22 : 10, true); if (!l) return; const g: Going = { what: 'line', id: l.id, index: l.index, from: s, spot: s, far: false }, start = () => hold(g, e, (g, to) => { if (g.what === 'line') now.current.onHold?.(g.id, g.index, to, true); });
    if (!touch) return start(); if (p.size !== 'fill') return; const off = () => { clearTimeout(t); removeEventListener('pointermove', slid, true); removeEventListener('pointerup', off, true); removeEventListener('pointercancel', off, true); }, slid = (m: PointerEvent) => { const n = spotOf(m); if (m.pointerId !== e.pointerId || Math.hypot(n[0] - s[0], n[1] - s[1]) > 8) off(); }, t = setTimeout(() => { off(); pull(true); start(); }, 220); addEventListener('pointermove', slid, true); addEventListener('pointerup', off, true); addEventListener('pointercancel', off, true);
  };
  const hovered = useRef<string>(''), passing = useRef(0), over = useRef<Spot | null>(null), hover = (e: PointerEvent) => { if (!p.onHover || e.pointerType !== 'mouse' || going.current) return; over.current = spotOf(e); passing.current ||= requestAnimationFrame(() => { passing.current = 0; if (over.current) offer(near(over.current, 16)); }); }, offer = (n: { id: string; index: number } | null) => { const k = n ? `${n.index} ${n.id}` : '', was = hovered.current; if (k === was) return; hovered.current = k; if (n) now.current.onHover?.(n.id, n.index); else now.current.onHover?.(was.slice(was.indexOf(' ') + 1), null); };
  // (by key: ten metres, or a hundred with Shift. It's put there once they've stopped)
  const settle = (yes: boolean) => { const n = nudged.current; if (!n || n.done) return; n.done = true; clearTimeout(n.t); if (yes) now.current.onMove?.(n.id, n.at); requestAnimationFrame(() => requestAnimationFrame(() => { if (nudged.current === n) { nudged.current = null; place(); } })); if (!yes) { nudged.current = null; place(); tell('Put back where it was'); } };
  const step = (e: KeyboardEvent, x: MapPoint) => {
    if (e.key === 'Escape' && nudged.current && !nudged.current.done) { e.preventDefault(); e.stopPropagation(); return settle(false); } const way = ({ ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] } as Record<string, [number, number]>)[e.key]; if (!way || !x.moves || !x.picked || !p.onMove || e.altKey || e.ctrlKey || e.metaKey) return; e.preventDefault();
    const by = e.shiftKey ? STEP * 10 : STEP, last = nudged.current?.id === x.id ? nudged.current : null, was = last && !last.done ? last : { from: last?.at ?? x.at, by: [0, 0] as [number, number], t: undefined }; clearTimeout(was.t); const all: [number, number] = [was.by[0] + way[0] * by, was.by[1] + way[1] * by], to = moved(was.from, all[0], all[1]); hand.current = true;
    nudged.current = { id: x.id, from: was.from, at: [Math.round(to[0] * 1e6) / 1e6, Math.round(to[1] * 1e6) / 1e6], by: all, t: setTimeout(() => settle(true), 700) }; const off = Math.hypot(...all); tell(off < 1 ? 'Back where it was' : `${Math.round(off)} metres ${COMPASS[Math.round((Math.atan2(all[1], all[0]) / Math.PI * 180 + 360) % 360 / 45) % 8]!} of where it was`); show(nudged.current.at); place();
  };
  /** Brings a place in, when it's off the map or under a panel. */
  const show = (a: At) => { const c = cam.current, b = at.current; if (!c || !b) return; const u = panel(), [x, y] = placer(c, b)(a); if (x > u.left + 20 && x < b.w - 20 && y > 20 && y < b.h - u.bottom - 20) return; hand.current = true; look({ ...c, at: finder({ ...c, at: a }, b)([(b.w - u.left) / 2, (b.h + u.bottom) / 2]) }, 'ease'); };
  const closer = (by: number) => { const c = cam.current; if (!c) return; wake(); const zoom = Math.max(0, Math.min(18, Math.round((c.zoom + by) * 4) / 4)); if (follows && !hand.current) { zoomed.current = zoom; const w = want(); if (w) look(w, 'ease'); } else { hand.current = true; look({ ...c, zoom }, 'ease'); } };

  useLayoutEffect(() => seenAs(frame.current, p));
  if (is === 'none') return p.size === 'row' ? <>{p.instead}</> : <MapLost take={takes.current} onAgain={able() ? () => { takes.current = true; retry(); } : undefined}>{p.instead}</MapLost>;
  const holds = (id: string) => (e: HTMLElement | null) => { if (e) els.current.set(id, e); else els.current.delete(id); }, me = p.me && good(p.me.at) ? p.me : null, waiting = is === 'coming';
  return <section class="i-map" data-size={p.size} data-is={is} aria-label={p.label} ref={frame} onPointerDown={(e) => { seat.current.seen = performance.now(); take(e); }} onPointerMove={hover} onPointerLeave={() => { over.current = null; offer(null); }}>
    {shot && <img src={shot} alt="" class="i-map-shot" />}{seen && box && !shot && <Shape lines={p.lines} camera={seen} box={box} />}<div class="i-map-host" ref={host} />
    {is === 'resting' && <button type="button" class="i-map-open" onClick={() => { takes.current = true; wake(); }} aria-label="Move this map" />}
    <span class="i-sr" id={keys}>{`Arrows move the map, plus and minus zoom.${p.onTap ? ' Enter puts a place in the middle.' : ''}`}</span>
    <div class="i-map-spots">
      {me && <><span class="i-map-spot" data-of="near" ref={holds(' near')} hidden aria-hidden="true" /><span class="i-map-spot" data-of="me" ref={holds(' me')} role="img" aria-label="Where you are"><span class="i-map-me">{me.course !== undefined && <i ref={holds(' course')} />}</span></span></>}
      {asOne(points, ends).map((x) => { const pin = <span class="i-map-pin"><Mark of={x} /></span>, attrs = { class: 'i-map-spot', 'data-of': x.kind, 'data-picked': x.picked || undefined, 'data-wrong': x.wrong || undefined, ref: holds(x.id) };
        return p.onPoint || x.moves && p.onMove ? <button key={x.id} type="button" {...attrs} data-moves={x.moves || undefined} aria-label={said(x)} title={said(x)} aria-pressed={p.onPoint ? !!x.picked : undefined} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) show(x.at); }} onBlur={() => settle(true)} onKeyDown={(e) => step(e, x)}
          onPointerDown={(e) => { if (e.button || !x.moves || !p.onMove || !cam.current || !box) return; e.stopPropagation(); const s = spotOf(e); hold({ what: 'point', id: x.id, from: s, spot: placer(cam.current, box)(x.at), far: false }, e, (g, to) => now.current.onMove?.(g.id, to)); }} onClick={() => { if (performance.now() >= quiet.current) p.onPoint?.(x.id); }}>{pin}</button>
          : <span key={x.id} {...attrs} role="img" aria-label={said(x)}>{pin}</span>; })}
      {p.cursor && good(p.cursor) && <span class="i-map-spot" data-of="cursor" ref={holds(' cursor')} aria-hidden="true"><i /></span>}
      {pulling && <><span class="i-map-spot" data-of="rope" ref={holds(' rope')} aria-hidden="true" /><span class="i-map-spot" data-of="pull" ref={holds(' pull')} aria-hidden="true"><i /></span></>}
      {p.onTap && aim && <span class="i-map-spot" data-of="cross" ref={holds(' cross')} aria-hidden="true" />}
    </div>
    <div class="i-map-top">{p.chip && <p class="i-map-chip">{p.chip}</p>}<div class="i-map-tools" role="group" aria-label="Move the map"><RoundButton glyph="plus" label="Closer" onClick={() => closer(1)} /><RoundButton glyph="minus" label="Farther away" onClick={() => closer(-1)} />
      {me && <RoundButton glyph="locate" label="Where I am" onClick={() => { wake(); const f = p.view.is === 'follow'; hand.current = !f; zoomed.current = undefined; const c = f ? want() : cam.current && want({ is: 'at', at: me.at, zoom: Math.max(14, cam.current.zoom) }); if (c) look(c, 'ease'); }} />}{some && <RoundButton glyph="larger" label="Show it all" onClick={() => { wake(); hand.current = p.view.is === 'follow'; const c = want({ is: 'fit' }); if (c) look(c, 'ease'); }} />}{p.actions}</div></div>
    <div class="i-map-foot">{p.foot && <div class="i-map-card">{p.foot}</div>}<Credit more={p.credit} w={box?.w} /></div>
    {waiting && <span role="status" aria-label="Opening the map" class="i-sr" />}<Hidden live>{told}</Hidden></section>;
}
