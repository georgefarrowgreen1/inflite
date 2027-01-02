// Astra's own pages for the app before and after a ride: the first one, setting one up, one that's paused or done, and why there can't be one. Pure, and in the words the web's pages use
// (../screens/astra/home.tsx, ride.tsx, mac.tsx). During it there's only the world, with ./glass-paper.ts over it.
import { distance, height } from '../parts/words.ts'; import { courseOf } from '../screens/astra/courses.ts'; import { clock } from '../screens/astra/phone-say.ts';
import { shareOf, tell } from './deep-bits.ts'; import { list, quietly } from './bits.ts'; import { acts, type Page } from './page-bits.ts';
import { HILLS } from './studio-hills.ts'; import type { Act, Part, Row } from './paper.ts'; import type { DeepParts } from './parts-deep.ts'; import type { AstraParts, JoinedRow, World } from './parts-astra.ts';

export const UP = { href: '/astra', label: 'Astra' } as const, TODAY = { href: '/', label: 'Today' } as const;
export const world = (w: World): AstraParts => ({ id: 'world', k: 'world', ...w });

/* ---- the first time, and when it can't be ---- */
export interface FirstAsked { weight: string; height: string; bad: { weight?: string; height?: string }; busy: boolean; /** they couldn't be kept, and it can be ridden without */ tried: boolean; error?: string; pairs: boolean; shell: Part[] }
export const firstPaper = (o: FirstAsked): Page => ({ title: 'Astra', look: 'plain', up: TODAY, parts: [
  world({ title: 'Ride somewhere else today', text: 'A world to ride through on your indoor trainer. It feels the hills, runs your workouts, and saves each ride to Fitness.' }), ...o.shell,
  { id: 'weight', k: 'input', label: 'Your weight, kg', kind: 'text', keys: 'decimal', value: o.weight, ...(o.bad.weight ? { error: o.bad.weight } : {}) }, { id: 'height', k: 'input', label: 'Your height, cm', kind: 'text', keys: 'decimal', value: o.height, ...(o.bad.height ? { error: o.bad.height } : {}) },
  ...quietly('why', 'They set how fast you climb. Only you see them.'), ...(o.error ? [{ id: 'wrong', k: 'note', text: o.error, bad: true } satisfies Part] : []),
  tell('how', o.pairs ? 'Have your trainer on, and near' : 'Look round first', { small: true, text: o.pairs ? 'No trainer? Look round first. It rides by itself, and saves nothing.' : 'It rides by itself, and saves nothing.' }),
  ...acts('foot', [{ id: 'look', label: 'Look round first', ...(o.pairs ? {} : { kind: 'go' as const }), ...(o.busy ? { off: true } : {}) }, o.pairs && { id: 'ride', label: o.busy ? 'Keeping them' : o.tried ? 'Ride without them' : 'Ride', kind: 'go', ...(o.busy ? { off: true } : {}) }]),
] });
/** Its graphics are too old for it. Everything else of Astra's is still here. */
export const cannotPaper = (more: Part[]): Page => ({ title: 'Astra', look: 'plain', up: TODAY, parts: [world({ title: 'This device can’t draw Astra', text: 'Its graphics are too old. Everything else here still works.' }), ...more, ...acts('foot', [{ id: 'phone', label: 'Use it as your second screen', kind: 'go', href: '/astra/phone' }])] });
/** No connection, and it's never been opened here. */
export const notHerePaper = (up: Page['up'] = TODAY, again?: true): Page => ({ title: 'Astra', look: 'plain', up, parts: [world({ title: 'Astra isn’t on this device yet', text: 'Open it once with a connection, and it’ll work without one after that.' }), ...acts('foot', [again && { id: 'again', label: 'Try again', kind: 'go' }])] });

/** A garage that's been changed on two devices: one thing to settle before anything else, so it's the whole of the page. */
export interface GarageOf { id: 'here' | 'theirs'; title: string; when?: string; facts: [string, string][] }
export const whichPaper = (two: GarageOf[], on: string, busy: boolean, error?: string): Page => ({ title: 'Your garage', look: 'plain', up: TODAY, parts: [{ id: 'which', k: 'ask1', step: 0, of: 0, title: 'Which garage do you want to keep?', text: error ?? 'It was changed on two devices. The one you choose is kept everywhere.',
  answer: { is: 'choice', on: on ? [on] : [], items: two.map((g) => ({ id: g.id, title: g.title, text: [g.when, ...g.facts.map(([k, v]) => `${k}: ${v.charAt(0).toLowerCase()}${v.slice(1)}`)].filter(Boolean).join('. ') })) }, next: { id: 'keep', label: busy ? 'Keeping it' : 'Keep this one', kind: 'go', ...(on && !busy ? {} : { off: true }) }, skip: { id: 'later', label: 'Later' } }] });

/* ---- getting it ready ---- */
export interface Opens { garage?: boolean; /** 0 to 1 */ part?: number; said?: string; building?: boolean; late?: boolean }
export const opensPaper = (o: Opens): Page => ({ title: o.garage ? 'Your garage' : 'Astra', look: 'plain', up: UP, parts: [
  world({ title: o.late ? 'This is taking a while' : o.garage ? 'Opening your garage' : o.building ? 'Building the road' : 'Getting Astra ready', text: o.late ? `${o.building ? '' : 'Your connection may be slow. '}Nothing’s lost if you try again.` : o.said ?? 'Ready in a moment.', going: o.part ?? true }),
  ...acts('foot', o.late ? [{ id: 'leave', label: 'Go back' }, { id: 'again', label: 'Try again', kind: 'go' }] : [{ id: 'leave', label: 'Cancel' }]),
] });
/** The web's words for a ride that's open in another tab, which an app has none of. */
export const somewhere = (t: string): string => t.replace('open in another tab', 'open somewhere else');
/** What's said first is the page's name, and so with no full stop; any more of it goes under that. */
const firstOf = (t: string): [title: string, rest: string] => { const i = t.search(/\.(\s|$)/); return i < 0 ? [t, ''] : [t.slice(0, i), t.slice(i + 1).trim()]; };
export type WhyNot = 'updated' | 'away' | 'elsewhere' | 'other' | null;
export function wrongPaper(why: WhyNot, message: string, garage = false): Page {
  if (why === 'away') return notHerePaper(UP, true); const [title, rest] = firstOf(somewhere(message)), under = { updated: 'Open InFlite again to ride.', elsewhere: 'Finish it or close it there first, so that nothing’s lost.', other: 'Everything else here still works.' };
  return { title: garage ? 'Your garage' : 'Astra', look: 'plain', up: UP, parts: [why ? world({ title, text: rest || under[why] }) : world({ title: garage ? 'Couldn’t open your garage' : 'Couldn’t open Astra', text: message }),
  ...acts('foot', [{ id: 'leave', label: 'Go back' }, why === 'updated' ? { id: 'afresh', label: 'Open it again', kind: 'go' } : !why && { id: 'again', label: 'Try again', kind: 'go' }]),
  ] };
}

/* ---- setting one up ---- */
/** How hard a slope is, on the one scale of colour: down and level are easy, and 6% is as hard as it gets. */
export const slopeInk = (grade: number): number => Math.round(Math.min(1, Math.max(0, (grade + 4) / 10)) * 1000) / 1000;
/** What's a climb: this far or more, at this much or more, allowing for a dip of this many steps in it. */
const LONG = 400, STEEP = 2, DIP = 1;
interface Climb { from: number; to: number; metres: number; grade: number }
export function climbsOf(heights: readonly number[], metres: number): Climb[] {
  const step = metres / (heights.length - 1), all: Climb[] = []; let from = -1, top = -1;
  const end = () => { if (from >= 0 && top > from) { const long = (top - from) * step, grade = (heights[top]! - heights[from]!) / long * 100; if (long >= LONG && grade >= STEEP) all.push({ from, to: top, metres: long, grade }); } from = top = -1; };
  for (let i = 0; i < heights.length - 1; i++) { const up = heights[i + 1]! - heights[i]! > step * STEEP / 100 / 2; if (up) { if (from < 0) from = i; if (top < 0 || heights[i + 1]! > heights[top]!) top = i + 1; } else if (from >= 0 && (i - top >= DIP || heights[i + 1]! < heights[top]! - 20)) end(); } end(); return all;
}
const percent = (g: number): string => { const n = Math.abs(g) < .5 ? 0 : g; return n ? `${Math.abs(n) < 10 ? Math.abs(n).toFixed(1).replace(/\.0$/, '') : Math.round(Math.abs(n))}%` : 'flat'; };
/** The whole road's hills, edge to edge, in the colour of how steep each bit is. None for a road whose heights InFlite hasn't got. */
export function roadHills(id: string, dir: 1 | -1, name: string): DeepParts | null {
  const c = courseOf(id), own = c && !c.laps && Object.hasOwn(HILLS, id) ? HILLS[id]! : null; if (!c || !own || Math.max(...own) < 5) return null;
  const up = dir === -1 ? own.toReversed() : own, high = Math.max(...up), low = Math.min(...up), step = c.metres / (up.length - 1), climbs = climbsOf(up, c.metres), hardest = climbs.toSorted((a, b) => (b.to - b.from) * b.grade - (a.to - a.from) * a.grade)[0];
  const stops = up.map((h, i) => {
    const at = i / (up.length - 1), a = Math.max(0, i - 1), b = Math.min(up.length - 1, i + 1), grade = (up[b]! - up[a]!) / ((b - a) * step) * 100, climb = climbs.find((x) => i >= x.from && i <= x.to), far = distance(at * c.metres), slope = percent(grade), way = grade <= -.5 ? 'down' : 'up';
    return { id: `at:${i}`, at, values: [Math.round((.06 + .88 * shareOf(h - low, high - low)) * 1000) / 1000], ink: slopeInk(grade), top: climb ? `${distance(climb.metres)} at ${percent(climb.grade)}` : slope === 'flat' ? 'Flat' : `${slope} ${way}`, foot: far, figs: [], said: `${i ? `${far} in` : 'The start'}. ${climb ? `On a climb of ${distance(climb.metres)}, ${percent(climb.grade)} on average. ` : ''}${slope === 'flat' ? 'Flat here' : `${slope} ${way} here`}` };
  });
  const rest = hardest ? Math.round((hardest.from + hardest.to) / 2) : up.indexOf(high); return { id: 'road', k: 'deep', mark: 'curve', name: `The hills of ${name}`, inks: [slopeInk(0)], stops, rest: `at:${rest}`, axis: [], figs: [], /* (how far and how steep the hardest is stands over the lens, which is on it) */ title: hardest ? climbs.length > 1 ? `${climbs.length} climbs` : 'One climb' : 'No long climbs', runs: 'both', tall: 160, scale: { low, high: Math.max(high, low + 1), unit: 'metres up' } };
}
export const FEELS = { terrain: { '100': 'Real hills', '75': 'Three quarters of the hills', '50': 'Half of the hills', '25': 'A quarter of the hills', '0': 'No hills' }, free: 'I change gear myself', erg: 'One power, held for me', level: 'One resistance' } as const;
export const feelSaid = (mode: string, strength: string): string => mode === 'terrain' ? FEELS.terrain[strength as '100'] ?? 'The hills' : FEELS[mode as 'free'] ?? '';
export interface SetUp {
  road: { /** null for a road of their own */ id: string | null; name: string; dir: 1 | -1; /** what the engine says of it, where InFlite can't */ says?: string }; /** seconds, where they've a time on it */ best?: number; liked?: boolean;
  /** what can be joined, and is */ kit: { role: string; name: string; /** what it's called itself */ its?: string; on: boolean; pairing?: boolean; /** what it's reading now */ now?: string }[] | null;
  bike?: { name: string; ink?: string }; feel?: string; session?: { name: string; any: boolean }; /** who with, where it isn't alone */ with?: string; tv: { here: boolean; wanted: boolean }; /** it can't be set off just yet */ holds?: boolean; note?: string; /** nobody knows what they weigh */ unweighed?: boolean; look?: boolean; shell: Part[]; /** which of the engine's other pages there are */ has: string[];
}
const ROLE: Record<string, string> = { trainer: 'Trainer', heart: 'Heart strap', power: 'Power meter', cadence: 'Cadence sensor' };
export const MORE: Record<string, [label: string, glyph: string]> = { route: ['How the route’s ridden', 'route'], with: ['Who you ride with', 'people'], tours: ['Challenges and tours', 'flag'], own: ['Your own roads', 'trip'], preview: ['Look along the road', 'video'], watch: ['Watch who’s riding', 'eye'], devices: ['Trainer and sensors', 'gauge'], display: ['Weather, sound and display', 'weather'], garage: ['Garage', 'bike'] };
export function setUpPaper(s: SetUp): Page {
  const c = s.road.id ? courseOf(s.road.id) : null, hills = s.road.id ? roadHills(s.road.id, s.road.dir, s.road.name) : null, free = s.road.id === 'free';
  const text = [...(free ? ['You choose at each junction'] : c ? [distance(c.metres), c.climb < 5 ? 'flat' : height(c.climb)] : s.road.says ? [s.road.says.replaceAll(' · ', ', ')] : []), s.road.dir === -1 && c && !free && 'the other way round', s.best && `your best ${clock(s.best)}`].filter(Boolean).join(', ');
  const kit = (s.kit ?? []).filter((k) => k.on || k.pairing || k.role === 'trainer' || k.role === 'heart').map((k): JoinedRow => { const end = k.pairing ? 'Joining' : k.on ? ['Joined', k.now].filter(Boolean).join(', ') : 'Not joined', title = ROLE[k.role] ?? k.name; return { id: `kit:${k.role}`, title, end, on: k.on, press: `kit:${k.role}`, ...(k.pairing ? { off: true } : {}), said: [title, k.its, end].filter(Boolean).join(', ') }; });
  const rows: JoinedRow[] = [...kit, ...(s.bike ? [{ id: 'bike', title: 'Your bike', end: s.bike.name, press: 'open:garage', said: `Your bike, ${s.bike.name}`, ...(s.bike.ink ? { bike: s.bike.ink } : {}) }] : []), ...(s.feel ? [{ id: 'feel', title: 'How it should feel', end: s.feel, press: 'feel', said: `How it should feel, ${s.feel.charAt(0).toLowerCase()}${s.feel.slice(1)}` }] : []),
    ...(s.session?.any ? [{ id: 'session', title: 'Session', end: s.session.name, press: 'session', said: `Session, ${s.session.name}` }] : []), ...(s.with ? [{ id: 'with', title: 'Ride with', end: s.with, press: 'open:with', said: `Ride with, ${s.with}` }] : [])];
  return { title: s.road.name, look: 'plain', up: UP, acts: [{ id: 'more', label: 'More for this ride', glyph: 'more', acts: [...(s.liked === undefined ? [] : [{ id: 'like', label: s.liked ? 'Take it out of your favourites' : 'Put it in your favourites', glyph: 'heart' }]), ...s.has.flatMap((h): Act[] => MORE[h] ? [{ id: `open:${h}`, label: MORE[h]![0], glyph: MORE[h]![1] }] : [])] }], parts: [
    world({ title: s.road.name, ...(text ? { text } : {}) }), ...(hills ? [hills] : []), ...s.shell, ...(s.note ? [{ id: 'note', k: 'note', text: s.note } satisfies Part] : []),
    ...acts('road:acts', [{ id: 'route', label: 'Choose another road', glyph: 'route' }]), { id: 'with', k: 'joined', items: rows },
    ...(s.kit ? [] : quietly('kit:none', 'This InFlite can’t join a trainer. Update it to ride with yours.')), ...quietly('look', s.look ? 'You’re only looking round: it rides by itself, and nothing’s saved.' : s.kit && !s.kit.some((k) => k.on && (k.role === 'trainer' || k.role === 'power')) && 'With no trainer your watts are made up, and the ride isn’t saved.'),
    ...(s.unweighed ? [{ id: 'weigh', k: 'list', rows: [{ id: 'weigh', title: 'Say what you weigh', detail: 'Until then, how fast you climb is a guess.', glyph: 'people', href: '/fitness/numbers' }] } satisfies Part] : []),
    { id: 'foot', k: 'acts', acts: [{ id: 'ride', label: 'Ride', kind: 'go', ...(s.holds ? { off: true } : {}) }, ...(s.tv.here ? [{ id: 'tv', label: s.tv.wanted ? 'It’ll show on your TV. Show it here instead' : 'Show it on your TV', glyph: 'video', small: true, ...(s.tv.wanted ? { on: true } : {}) }] : [])] },
  ] };
}

/* ---- paused, and done ---- */
export interface Sum { id: string; label: string; value: string }
export interface Paused { place: string; facts: Sum[]; note?: string; kit: JoinedRow[]; /** it can't go on just now */ holds: boolean; ends: boolean; shell: Part[]; /** which of the engine's other pages there are, and whether there are sessions to choose from */ has?: string[]; sessions?: boolean }
export const pausedPaper = (p: Paused): Page => ({ title: 'Paused', look: 'plain', acts: [{ id: 'more', label: 'More for this ride', glyph: 'more', acts: [{ id: 'keep', label: 'Keep it for later', glyph: 'clock' }, ...(p.sessions ? [{ id: 'session', label: 'Change the session', glyph: 'repeat' }] : []), ...(p.has ?? ['devices', 'display', 'garage']).flatMap((h): Act[] => MORE[h] ? [{ id: `open:${h}`, label: MORE[h]![0], glyph: MORE[h]![1] }] : [])] }], parts: [
  world({ title: 'Paused', text: p.place }), ...p.shell, ...(p.note ? [{ id: 'note', k: 'note', text: p.note, bad: true } satisfies Part] : []), ...(p.facts.length ? [{ id: 'facts', k: 'deepFacts', across: 2, items: p.facts } satisfies Part] : []), ...(p.kit.length ? [{ id: 'with', k: 'joined', items: p.kit } satisfies Part] : []),
  ...quietly('safe', 'It’s kept on this device until you carry on or finish.'), { id: 'foot', k: 'acts', acts: [{ id: 'finish', label: 'Finish', ...(p.ends ? {} : { off: true }) }, { id: 'resume', label: 'Carry on', kind: 'go', ...(p.holds ? { off: true } : {}) }] },
] });
export interface Finished { name: string; place: string; facts: Sum[]; /** how a race or a climb came out, in the engine's words */ came: string[]; /** the road as it was ridden, as a picture the app has */ map?: { pic: string; says: string; shape: number }; replays: { id: string; label: string }[]; note?: string; /** it's being kept, or a file's being made of it */ busy: boolean | 'file'; /** a file of it */ file: boolean; /** a picture of it */ card?: boolean; /** more than is said here */ more?: boolean; look?: boolean }
/** The engine's words for one that couldn't be kept end with its own two buttons. Here they're the app's, which are at the foot of the page. */
const TRY = / You can retry or download the ride\.$/;
export function finishedPaper(f: Finished): Page { const stuck = !!f.note && TRY.test(f.note), file: Act = { id: 'file', label: 'Keep a file of it' }, note = f.note?.replace(TRY, f.file ? ' Save it again, or keep a file of it.' : ' Save it again.'); return { title: f.look ? 'A look round' : 'Your ride', look: 'plain', acts: [{ id: 'more', label: 'More for this ride', glyph: 'more', acts: [...(f.more ? [{ id: 'all', label: 'Everything about it', glyph: 'list' }] : []), ...(f.card ? [{ id: 'card', label: 'Keep a picture of it', glyph: 'image' }] : []), ...(f.file && !stuck ? [{ ...file, glyph: 'file' }] : []), { id: 'back', label: 'Go back to the ride', glyph: 'back' }, { id: 'throw', label: 'Throw it away', glyph: 'bin', kind: 'danger', sure: { title: 'Throw this ride away?', detail: 'It’s only on this device, so it can’t be got back.', label: 'Throw it away' } }] }], parts: [
  world({ title: f.facts[0]?.value ?? 'Done', text: f.place, low: true }), ...(note ? [/^FIT file created/.test(note) ? { id: 'note', k: 'note', text: 'The file’s made. The ride’s still on this device.' } satisfies Part : { id: 'note', k: 'note', text: note, bad: true } satisfies Part] : []), ...(f.facts.length > 1 ? [{ id: 'facts', k: 'deepFacts', across: 3, items: f.facts.slice(1) } satisfies Part] : []), ...(f.map ? [{ id: 'map', k: 'image', ...f.map } satisfies Part] : []),
  ...list('came', f.came.map((t, i): Row => ({ id: `came:${i}`, title: t, glyph: 'flag' }))), { id: 'name', k: 'input', label: 'What it’s called', kind: 'text', value: f.name }, ...list('again', f.replays.map((r): Row => ({ id: r.id, title: r.label, glyph: 'play', press: r.id })), { title: 'See it again' }),
  { id: 'foot', k: 'acts', acts: [...(stuck && f.file ? [file] : []), { id: 'save', label: f.busy === 'file' ? 'Making the file' : f.busy ? 'Saving it' : stuck ? 'Save it again' : 'Save it', kind: 'go', ...(f.busy ? { off: true } : {}) }] },
] }; }
export const throwPaper = (): Page => ({ title: 'Throw this ride away?', look: 'plain', parts: [world({ title: 'Throw this ride away?', text: 'It’s only on this device, so it can’t be got back.' }), ...acts('foot', [{ id: 'throw', label: 'Throw it away', kind: 'danger' }, { id: 'hold', label: 'Keep it', kind: 'go' }])] });
/** Five seconds, beside a friend. */
export const joiningPaper = (o: { left: string; who: string }): Page => ({ title: 'Starting', look: 'plain', parts: [world({ title: o.left || 'Now', text: o.who }), ...acts('foot', [{ id: 'stop', label: 'Don’t join' }])] });

/** Waiting to watch somebody ride. `looks`: nobody knows yet whether anyone is. */
export const waitsPaper = (o: { title: string; text: string; again: boolean }): Page => { const looks = !o.again && /^(Looking|Connecting|Reconnecting)/.test(o.title); return { title: 'Watching', look: 'plain', parts: [world({ title: looks ? 'Seeing who’s riding' : o.title, ...(looks || !o.text ? {} : { text: o.text.replace(' or return to your ride', '') }), ...(looks ? { going: true } : {}) }), ...acts('foot', [{ id: 'unwatch', label: 'Go back' }, ...(o.again ? [{ id: 'look', label: 'Try again', kind: 'go' } satisfies Act] : [])])] }; };

/* ---- the one for a Mac ---- */
export const macPaper = (m: { version: string }): Page => ({ title: 'Astra for Mac', look: 'plain', up: UP, parts: [world({ title: 'Astra for Mac', text: 'Astra in an app of its own, for a Mac you ride beside.' }),
  ...list('adds', [{ id: 'adds:trainer', title: 'Your trainer, with no Chrome', detail: 'It talks to trainers, power meters and heart straps itself.', glyph: 'bike' }, { id: 'adds:fan', title: 'A fan that follows you', detail: 'It blows harder as you ride faster.', glyph: 'weather' }, { id: 'adds:displays', title: 'Several displays', detail: 'The road on one, and your numbers on another.', glyph: 'gauge' }]),
  tell('how', 'Open this page on your Mac', { small: true, text: `It’s a download for a Mac, not for an iPhone. Send yourself the link, open it there, and it says what to do next. Version ${m.version}, for macOS 14 or later.` }), ...quietly('older', 'It still uses the older InFlite. Rides come here by themselves; friends riding here don’t show there.'), ...acts('foot', [{ id: 'send', label: 'Send the link to your Mac', kind: 'go' }])] });

/** One of the engine's other pages as it's read, as a page of its own: its own name, and none of the ways between them, or to set off, that were the engine's. `title`: it was opened from setting up, and back is the way; or it's the garage by itself, which goes on to setting one up and not straight off. */
export function asInner(p: Page, title: string | undefined, garage: boolean): Page {
  if (!title && !garage) return p; const go = (a: Act) => a.kind === 'go';
  const parts = p.parts.flatMap((x): Part[] => x.k === 'choose' && x.label === 'Ride settings' ? [] : x.k === 'acts' && x.id === 'foot' ? title ? [] : [{ ...x, acts: x.acts.map((a) => go(a) ? { ...a, href: '/astra/ride' } : a) }] : [x]);
  return { ...p, title: title ?? 'Garage', parts, up: { href: '/astra', label: 'Astra' }, acts: (p.acts ?? []).filter((a) => !go(a)) };
}
