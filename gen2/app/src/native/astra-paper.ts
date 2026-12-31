// Astra's two pages, for the app to draw: its front page, and the controls of a ride that's on the TV. Pure, and in the words the web's own pages use
// (../screens/astra/home.tsx and phone.tsx). It has worlds of its own, so there's no scene: the app puts a picture of one behind (WORLD).
import type { Command, Frame } from '@inflite/astra/rules/pair.js';
import { zoneOf } from '@inflite/ui/more/written.ts';
import type { TrainerNow } from '../native.ts';
import { ZONE_NAMES } from '../parts/fit/workout.ts';
import type { Joined, Role } from '../parts/ride/trainer.ts';
import type { Near } from '../screens/astra/by-app.tsx';
import type { Phase } from '../screens/astra/going.ts';
import { READ, ahead, near, onto, step, wayDetail, type Junction, type PhoneSide } from '../screens/astra/phone-say.ts';
import { list, quietly } from './bits.ts';
import type { Act, Paper, Part, Row } from './paper.ts';

type Page = Omit<Paper, 'at'>;
/** What the picture behind them is known to the app by. */
export const WORLD = 'astra:world';

/* ---- the ride ---- */
export interface RideNow { phase: Phase; frame: Frame | null; roads: Pick<PhoneSide, 'roadName' | 'junction' | 'heights' | 'lapOf'> | null; /** the way that's just been asked for, until the ride says it's that */ asked?: string | null;
  /** it's the new app: how hard it is colours all of it, and it's finished from the ride, by holding */ whole?: boolean; /** what they could hold for an hour, where it's known */ ftp?: number; /** the last of their power, oldest first, a beat apart */ trace?: (number | null)[]; /** seconds until it begins */ count?: number }
/** How many beats of their power are drawn, and how many it takes to say how hard they're riding: one alone would have it change with every turn of the pedals. */
export const TRACE = 44, STEADY = 8;
function hard(trace: (number | null)[], ftp: number | undefined): Part[] { const last = trace.slice(-STEADY).filter((x) => x !== null), mean = last.reduce((n, x) => n + x, 0) / last.length; if (!ftp || !last.length) return []; const zone = zoneOf(mean / ftp); return [{ id: 'zone', k: 'blocks', says: 'How hard it is', items: [{ wide: 1, high: 1, zone, label: ZONE_NAMES[zone as keyof typeof ZONE_NAMES] ?? '' }] }]; }
export const wayId = (j: Junction, pick: number): string => `road:${j.key}:${pick}`;
/** What to ask of the ride for one that was pressed, or null: it was for a junction that's behind them now. */
export function wayAsked(id: string, f: Frame, j: Junction | null): { command: Command; said: string } | null {
  const w = j?.open ? j.ways.find((x) => wayId(j, x.pick) === id) : undefined; if (!j || !w) return null;
  return { said: `${onto(w)}. That’s set.`, command: j.kind === 'earth' ? { kind: 'earth', junction: f.earth!.id, dir: f.dir, pick: w.pick } : { kind: 'turn', edge: f.edge, dir: f.dir, pick: w.pick } };
}
const arrow = (hint: string) => /left/i.test(hint) ? 'left' : /right/i.test(hint) ? 'right' : 'up';
function roadsOf(j: Junction | null, asked: string | null | undefined): Part[] {
  if (!j) return []; const title = `${j.kind === 'earth' && !j.open ? 'Junction' : 'Next junction'} in ${near(j.distance)}`; if (!j.open) return [{ id: 'next', k: 'say', text: title }]; const now = j.ways.some((w) => wayId(j, w.pick) === asked) ? asked : wayId(j, j.pick);
  return [{ id: 'roads', k: 'list', title, rows: j.ways.map((w): Row => { const d = wayDetail(w), id = wayId(j, w.pick); return { id, title: w.name, detail: [d.detail, d.note && [d.note, d.after].filter(Boolean).join(', ')].filter(Boolean).join('. '), glyph: arrow(w.hint), ...(id === now && { chosen: true }) }; }) }];
}
/** Null: there's nothing to be the controls of. */
export function ridePaper({ phase, frame: f, roads, asked, whole, ftp, trace = [], count }: RideNow): Page | null {
  if (phase !== 'countdown' && phase !== 'recording' && phase !== 'paused') return null; const stopped = phase === 'paused', base = { title: 'Your ride', look: 'full' as const, acts: [{ id: 'here', label: 'Show the ride on this iPhone', glyph: 'computer' }] };
  const foot: Act[] = stopped ? [{ id: 'finish', label: 'Finish', glyph: 'flag' }, { id: 'resume', label: 'Carry on', glyph: 'play', kind: 'go' }] : [{ id: 'pause', label: 'Pause', glyph: 'pause' }, { id: 'lap', label: 'Lap', glyph: 'lap' }];
  if (whole && phase === 'countdown') return { ...base, says: 'Starting', parts: count !== undefined && count > 0 && count <= 3 ? [{ id: 'count', k: 'say', text: String(count) }] : [], waiting: count === undefined || count > 3 };
  const held: Act = { id: 'finish', label: 'Hold to finish', glyph: 'stop', sure: { title: 'Finish your ride?', label: 'Finish' } }; if (whole) foot.splice(0, foot.length, ...(stopped ? [held, { id: 'resume', label: 'Carry on', glyph: 'play', kind: 'go' as const }] : [{ id: 'lap', label: 'Lap', glyph: 'lap' }, held, { id: 'pause', label: 'Pause', glyph: 'pause' }]));
  if (!f) return { ...base, says: stopped ? 'Paused' : 'Starting', parts: stopped ? [{ id: 'does', k: 'acts', acts: foot }] : [], ...(!stopped && { waiting: true }) };
  const figure = (label: string, r: { value: string; unit: string }) => ({ label, value: r.value, detail: r.unit }), lap = roads?.lapOf(f), s = stopped ? undefined : step(f, 0), road = roads && f.ahead.length > 1 ? ahead(f, roads.heights(f)) : null;
  return {
    ...base, says: stopped ? 'Paused' : phase === 'countdown' ? 'Starting' : [roads?.roadName(f) ?? 'Your ride', lap && `lap ${lap.lap} of ${lap.laps}`].filter(Boolean).join(', '),
    parts: [
      { id: 'now', k: 'figures', items: [figure('Power', READ.power(f)), figure('Speed', READ.speed(f)), figure('Heart rate', READ.heart(f)), figure('Slope', READ.slope(f))] },
      ...(whole && !stopped ? [...hard(trace, ftp), ...(trace.filter((x) => x !== null).length > 1 ? [{ id: 'trace', k: 'line', title: 'Power', points: trace.slice(-TRACE), says: 'Your power, just now' } satisfies Part] : [])] : []),
      ...(s ? [{ id: 'step', k: 'say', text: `${s.said}, ${s.left}` }, ...quietly('step:next', s.next)] satisfies Part[] : []),
      ...(stopped ? [] : roadsOf(roads?.junction(f) ?? null, asked)),
      ...(road && !stopped ? [{ id: 'ahead', k: 'line', title: 'The road ahead', value: road.climb, detail: road.length, points: road.points.map((p) => Math.round(p.height * 10) / 10), says: road.said } satisfies Part] : []),
      { id: 'does', k: 'acts', acts: foot },
    ],
  };
}

/* ---- the front page ---- */
export interface Door { title: string; says?: string; acts: Act[] }
export interface Kit { /** the ones they've chosen */ theirs: Partial<Record<Role, Joined>>; now: TrainerNow | null; /** a list that's open, and what's in it so far */ looking?: { role: Role; found: Near[]; error?: string } | null; /** the one that's being joined */ busy?: string | null; tv: { here: boolean; wanted: boolean } }
const NAME = { trainer: 'Your trainer', heart: 'Heart rate' } as const, NONE = { trainer: 'Choose it here, and Astra joins it by itself after that.', heart: 'From a strap, if you have one.' } as const, HOW = { trainer: 'Turn it on, and shut any other app that’s using it.', heart: 'Put your strap on, so that it wakes.' } as const;
const NEARBY = { found: 'Near you', on: 'Connected', away: 'Not heard just now' } as const;
function kitRow(role: Role, k: Kit): Row {
  const it = k.theirs[role], f = role === 'trainer' ? k.now?.found.find((x) => x.id === it?.id) : undefined, open = k.looking?.role === role, bpm = role === 'heart' ? k.now?.heart : undefined;
  const how = role === 'heart' ? '' : f?.state === 'on' ? f.steers ? 'Connected. It feels the hills' : 'Connected' : f?.state === 'found' ? f.steers ? 'Ready. It feels the hills' : 'Ready' : 'Not heard just now';
  return { id: role, title: NAME[role], detail: it ? [it.name, how].filter(Boolean).join('. ') : NONE[role], glyph: role === 'trainer' ? 'gauge' : 'heart', ...(bpm !== undefined && { end: String(Math.round(bpm)) }), acts: [{ id: `look:${role}`, label: open ? 'Done' : it ? 'Change' : 'Choose' }], ...(it && { left: { id: `forget:${role}:${it.id}`, label: 'Forget', kind: 'danger', glyph: 'bin' } }) };
}
/** Their trainer, as it was last heard. The app stops looking a while after it's asked, and says `away` of one it isn't listening for: it's only gone if it was joined and dropped (`on`), or if somebody looked again and didn't hear it. */
export interface HeardOf { id: string; on: boolean }
export function hearing(was: HeardOf | null, now: TrainerNow | null, id: string | undefined): HeardOf | null { const had = id && was?.id === id ? was : null, state = id ? now?.found.find((f) => f.id === id)?.state : undefined; return !id || !state ? had : state === 'away' ? had?.on ? null : had : had && had.on === (state === 'on') ? had : { id, on: state === 'on' }; }
export const asHeard = (now: TrainerNow | null, heard: HeardOf | null): TrainerNow | null => now && heard ? { ...now, found: now.found.map((f) => f.id === heard.id && f.state === 'away' ? { ...f, state: 'found' } : f) } : now;
/** What they ride with: a trainer, a strap and the TV; and while they're choosing one, what's near. */
export function kitParts(k: Kit): Part[] {
  const l = k.looking, rows = [kitRow('trainer', k), kitRow('heart', k), k.tv.here ? { id: 'tv', title: 'Show the ride on your TV', detail: 'This iPhone has the controls.', glyph: 'video', turn: { id: 'tv', on: k.tv.wanted } } : { id: 'tv', title: 'Ride on your TV', detail: 'In Control Centre, press Screen Mirroring and choose your TV.', glyph: 'video' }] satisfies Row[];
  return [{ id: 'kit', k: 'list', title: 'Ride with', rows }, ...(l ? [{ id: 'near', k: 'list', title: l.role === 'trainer' ? 'Trainers near you' : 'Straps near you', rows: [
    ...l.found.map((s): Row => ({ id: `near:${s.id}`, title: s.name, detail: k.busy === s.id ? 'Connecting' : NEARBY[s.state], ...(k.theirs[l.role]?.id === s.id ? { chosen: true } : { acts: [{ id: `use:${s.id}`, label: 'Use this', ...(k.busy ? { off: true } : {}) }] }) })),
    ...(l.error ? [{ id: 'near:lost', title: l.error, tone: 'late', acts: [{ id: `look:again`, label: 'Try again' }] } satisfies Row] : [{ id: 'near:looking', title: l.found.length ? 'Looking for others' : 'Looking', detail: HOW[l.role] } satisfies Row]),
  ] } satisfies Part] : [])];
}
export interface Front { door: Door; /** what's said once, or because of how things are */ notes: (string | null | false)[]; shell: Part[]; kit: Kit | null; riding: Row[]; roads: { title: string; rows: Row[] }; coming: Row[]; year: { figures: { label: string; value: string }[]; tours: Row[] } | null; rides: Row[] }
export function frontPaper(f: Front): Page {
  return {
    title: f.door.title, look: 'full', ...(f.door.says && { says: f.door.says }), up: { href: '/', label: 'Today' },
    acts: [{ id: 'devices', label: 'Trainer and sensors', glyph: 'gauge', href: '/astra/ride?area=Devices' }, { id: 'display', label: 'Display and sound', glyph: 'gear', href: '/astra/ride?area=Display' }, { id: 'garage', label: 'Garage', glyph: 'bike', href: '/astra/garage' }],
    parts: [
      ...f.shell, { id: 'door', k: 'acts', acts: f.door.acts }, ...f.notes.flatMap((t, i) => quietly(`note:${i}`, t)), ...(f.kit ? kitParts(f.kit) : []), ...list('riding', f.riding, { title: 'Riding now' }),
      ...list('roads', f.roads.rows, { title: f.roads.title, end: { id: 'roads:all', label: 'Every route', href: '/astra/ride' } }),
      ...list('coming', f.coming, { title: 'Coming up', end: { id: 'coming:all', label: 'All events', href: '/astra/events' } }),
      ...(f.year?.figures.length ? [{ id: 'year', k: 'figures', items: f.year.figures } satisfies Part] : []), ...list('tours', f.year?.tours ?? [], { title: 'Tours' }),
      ...list('rides', f.rides, { title: 'Your last rides', end: { id: 'rides:all', label: 'All in Fitness', href: '/fitness/activities' } }),
      { id: 'more', k: 'list', title: 'More of Astra', rows: [{ id: 'garage', title: 'Garage', detail: 'Your bike, your kit and how you sit', glyph: 'bike', href: '/astra/garage' }, { id: 'times', title: 'Times', detail: 'Your best, and your friends’', glyph: 'clock', href: '/astra/times' }, { id: 'phone', title: 'Use this as your second screen', detail: 'Steer, and see your numbers, while you ride on another', glyph: 'computer', href: '/astra/phone' }] },
    ],
  };
}
