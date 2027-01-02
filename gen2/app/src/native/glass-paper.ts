// What's said over a ride in Astra, for the iPhone app to draw as its own (RideGlass): every figure and every button, with only the world behind them the engine's picture. Pure: what they're read from and what they do is ride-glass.tsx's.
import { zoneOf } from '@inflite/ui/more/written.ts';
import type { Frame } from '@inflite/astra/rules/pair.js';
import { READ, ahead, near, pack, step, wayDetail, type PhoneSide } from '../screens/astra/phone-say.ts';
import { wayId } from './astra-paper.ts';
import type { Act } from './paper.ts';
import type { Glass, GlassFig, GlassPick, GlassWho } from './parts-astra.ts';

/** One of the engine's own buttons, by the name it has: that's what it's found by again when it's pressed. */
export interface Knob { name: string; on?: boolean; off?: boolean; of: 'dial' | 'more' }
export interface RideOver { frame: Frame; roads: PhoneSide | null; /** a way that's been asked for and isn't taken yet */ asked?: string | undefined; ftp?: number | undefined; knobs: Knob[]; /** what the engine last said in passing */ told?: string; /** its map is what's seen; `all`: and nothing else can be, as there's no 3D here just now */ map?: boolean | 'all'; /** the watts that are made up, as they're set */ watts?: string | undefined; /** who's on the road, by the engine's name for it: there's a page of them */ riders?: string | undefined; who?: GlassWho | undefined; /** beside a friend in so many seconds */ joins?: { left: string; who: string } | undefined; /** how loud it is, where that can be told */ volume?: number | undefined }
/** As far along a road as is drawn of it. */
const MOST = 60, FEW = 24, turnOf = (hint: string): 'left' | 'right' | 'up' => /left/i.test(hint) ? 'left' : /right/i.test(hint) ? 'right' : 'up';
/** The engine's words for its buttons, where ours are plainer. */
const PLAIN: Record<string, string> = { 'U-turn': 'Turn round', 'Release trainer control': 'Let the trainer go', 'Release brake': 'Let the brake go', 'Toggle route map': 'Map', 'Go live': 'Back to now' };
const knobId = (k: Knob) => `do:${k.name}`, word = (k: Knob) => PLAIN[k.name] ?? k.name;
/** What's pressed, as the name it's found by; or null, where it's none of the engine's. */
export const knobOf = (id: string): string | null => id.startsWith('do:') ? id.slice(3) : null;
/** What who's on the road is called, whichever kind of ride it is. */
export const whoCalled = (name: string): string => /^Race/.test(name) ? 'The race' : 'Who’s on the road';
/** The engine's short words, as they're said everywhere else. */
export const plainly = (text: string): string => text.replaceAll(' · ', ', ').replace(/\s+/g, ' ').trim();

/** How loud it is, as one of five; or as it was left, where that's none of them. */
const loudness = (n: number): GlassPick => ({ id: 'volume', label: 'How loud it is', on: String(Math.max(0, n)), items: [...new Set([0, 25, 50, 75, 100, Math.max(0, n)])].sort((a, b) => a - b).map((v) => ({ id: String(v), label: v ? `${v}%` : 'Off' })) });
export function rideGlass({ frame: f, roads, asked, ftp, knobs, told, map, watts, riders, who, joins, volume }: RideOver): Glass {
  const fig = (id: string, r: { value: string; unit: string; said: string }, more: Partial<GlassFig> = {}): GlassFig => ({ id, ...r, ...more }), lap = roads?.lapOf(f), now = step(f, 0), beside = f.pack?.count ? pack(f)?.[0]?.said : undefined, says = [lap && `Lap ${lap.lap} of ${lap.laps}`, beside].filter(Boolean).join(', '), road = roads && f.ahead.length > 1 ? ahead(f, roads.heights(f)) : null, j = roads?.junction(f) ?? null;
  const dials = knobs.filter((k) => k.of === 'dial'), less = dials.find((k) => k.name.startsWith('Decrease ')), what = less?.name.slice(9), more = dials.find((k) => k.name === `Increase ${what}`), rest = knobs.filter((k) => k !== less && k !== more);
  const called = what === 'Sim watts' ? 'Your watts' : what === 'Intensity' ? 'How hard it is' : 'What it asks of you', act = (k: Knob): Act => ({ id: knobId(k), label: word(k), ...(k.on ? { on: true } : {}), ...(k.off ? { off: true } : {}) });
  return {
    is: 'ride', place: map ? 'The map' : roads?.roadName(f) ?? 'Your ride', ...(says ? { says } : {}),
    main: fig('power', READ.power(f), ftp && f.pwr !== undefined ? { zone: zoneOf(f.pwr / ftp) } : {}),
    figs: [fig('speed', READ.speed(f)), ...(f.hr === undefined ? [] : [fig('heart', READ.heart(f), { heart: true })]), ...(f.cad === undefined ? [] : [fig('cadence', READ.cadence(f))]), fig('time', READ.time(f)), fig('far', READ.far(f)), fig('slope', READ.slope(f))].slice(0, 6),
    ...(road && !map ? { ahead: { points: road.points.slice(0, MOST).map((p) => Math.round(p.height * 10) / 10), value: road.climb, detail: road.length, said: road.said } } : {}),
    ...(now ? { step: { title: now.said, left: now.left, ...(now.next ? { next: now.next } : {}) } } : {}),
    // (only while it can still be chosen)
    ...(j?.open && j.ways.length > 1 && !map && !joins ? { ways: { title: `In ${near(j.distance)}`, items: j.ways.map((w) => { const d = wayDetail(w), id = wayId(j, w.pick); return { id, label: w.name, says: [d.detail, d.note].filter(Boolean).join(', '), turn: turnOf(w.hint), ...(id === (asked ?? wayId(j, j.pick)) ? { on: true as const } : {}) }; }) } } : {}),
    ...(joins ? { told: joins.left ? `${joins.who} in ${joins.left}` : 'Finding where they are' } : told ? { told: told.slice(0, 200) } : {}),
    ...(less && more && what ? { dial: { label: called, value: what === 'Sim watts' && watts ? `${watts} W` : f.cue && what === 'Intensity' ? `${f.cue.scale}%` : '', less: { ...act(less), label: 'Less' }, more: { ...act(more), label: 'More' } } } : {}),
    acts: joins ? [{ id: 'stop', label: 'Don’t join' }, { id: 'pause', label: 'Pause', glyph: 'pause', kind: 'go' }] : map && map !== 'all' ? [{ id: 'map', label: 'Close the map', glyph: 'close' }, { id: 'pause', label: 'Pause', glyph: 'pause', kind: 'go' }] : [{ id: 'lap', label: 'Lap', glyph: 'lap' }, { id: 'pause', label: 'Pause', glyph: 'pause', kind: 'go' }],
    more: [...(map ? [] : [{ id: 'map', label: 'Map', glyph: 'route' } satisfies Act]), ...(riders ? [{ id: 'who', label: whoCalled(riders), glyph: 'people' } satisfies Act] : []), ...rest.slice(0, FEW).map(act), { id: 'plain', label: 'Show Astra’s own controls' }], ...(volume === undefined ? {} : { choose: [loudness(volume)] }), ...(who ? { who } : {}),
  };
}

/** A look along a road before it's ridden, or a ride that's been ridden seen again. */
export interface LookOver { is: 'look' | 'watch'; place: string; says?: string; slide?: { value: number; to: number; said: string }; plays?: { name: string; on: boolean }; knobs: Knob[]; /** `id`, where it isn't found by which of them it is */ choose: (Omit<GlassPick, 'id'> & { id?: string })[]; told?: string }
export function lookGlass(l: LookOver): Glass {
  return {
    is: l.is, place: l.place, ...(l.says ? { says: l.says } : {}), ...(l.told ? { told: l.told.slice(0, 200) } : {}), figs: [], ...(l.slide && l.slide.to > 0 ? { slide: { id: 'slide', label: l.is === 'look' ? 'Along the road' : 'Through the ride', ...l.slide } } : {}),
    acts: [...(l.plays ? [{ id: `do:${l.plays.name}`, label: l.plays.on ? 'Pause' : 'Play', glyph: l.plays.on ? 'pause' : 'play' } satisfies Act] : []), { id: 'done', label: 'Done', glyph: 'close', kind: 'go' }],
    more: l.knobs.slice(0, FEW).map((k) => ({ id: knobId(k), label: word(k), ...(k.on ? { on: true } : {}), ...(k.off ? { off: true } : {}) })), ...(l.choose.length ? { choose: l.choose.slice(0, 5).map((c, i) => ({ ...c, id: c.id ?? `pick:${i}` })) } : {}),
  };
}
