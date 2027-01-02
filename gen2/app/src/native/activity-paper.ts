// One thing they've done, for the app to draw: where it went, its figures, what was measured from start to end to slide along, how long at each effort, and what can be done with it (../screens/fitness/activity.tsx). The words and the sums are the web's own. Pure.
import type { AnswerOf, FitActivity } from '@inflite/contract';
import { alongs, decode, encode, keepable, type Line } from '@inflite/fit/route/line.ts';
import { cap, count, dayName, daysFrom, distance, height, lengthName } from '../parts/words.ts';
import { bestsOf, cameSaid, effortsOf, figuresOf, hrefTo, lapsOf, sendable, zonesOf } from '../screens/fitness/done.ts';
import { FELT, feltAs, gainSaid } from '../screens/fitness/season-words.ts';
import { wayName, type Lanes, type Way } from '../screens/fitness/stretch.ts';
import { list, onward, quietly } from './bits.ts';
import type { Page } from './page-bits.ts';
import type { Act, Part, Row } from './paper.ts';

export type Press = 'rename' | 'picture' | 'share' | 'send' | 'download' | 'apart' | 'same' | 'remove' | 'felt' | 'through' | 'zones' | 'whole' | { undo: string };
export interface Asked {
  /** it draws every page (`whole()`): what was the web's own page is a sheet over this one */ opens?: boolean;
  a: FitActivity; lanes: Lanes | null; way: Way | null; /** its recording couldn't be read */ lost?: string; /** which of the lanes, by its name */ lane: string; zones: 'power' | 'heart'; after: AnswerOf<'fitness.after'> | null; /** what changed was put back */ kept: boolean;
  /** it's here to be changed */ has: boolean; /** why they can't change it */ fixed: string | null; /** there's another that may be this one */ twin: boolean; /** it could be sent on to Strava */ strava: boolean; online: boolean; busy: boolean; today: string; zone: string; notes: Part[]; /** its address here */ at: string;
}
/** How many places it's slid along by. */
const PLACES = 120, two = (n: number) => Math.round(n * 1000) / 1000, glyphOf = (sport: string) => sport === 'ride' ? 'bike' : sport === 'run' || sport === 'walk' ? 'shoes' : 'fitness';
/** The seconds it's read at: as far apart on its way as each other where it went somewhere, so that a place on the line is the same place on the map, and in time where it didn't. */
export function placesOf(l: Pick<Lanes, 'secs' | 'step' | 'clock'>, way: Way | null): { sec: number; far?: number }[] {
  const n = Math.min(PLACES, l.clock.length), along = way && alongs(way.line), all = along?.at(-1) ?? 0; if (!way || !along || !(all > 0)) return Array.from({ length: n }, (_, i) => ({ sec: Math.min(l.secs - 1, i / Math.max(1, n - 1) * l.secs) }));
  let k = 0; return Array.from({ length: n }, (_, i) => { const far = i / Math.max(1, n - 1) * all; while (k < along.length - 2 && along[k + 1]! < far) k++; const a = along[k]!, b = along[k + 1] ?? a, f = b > a ? Math.min(1, (far - a) / (b - a)) : 0, s = way.secs[k]!; return { sec: Math.min(l.secs - 1, s + ((way.secs[k + 1] ?? s) - s) * f), far }; });
}
/** What was measured, one of them at a time, with what the others were there. */
function through(a: Asked): Part[] {
  const l = a.lanes, on = l?.lanes.find((x) => x.name === a.lane) ?? l?.lanes[0]; if (!l || !on) return []; const places = placesOf(l, a.way), at = (sec: number) => Math.min(l.clock.length - 1, Math.max(0, Math.floor(sec / l.step))), read = (lane: Lanes['lanes'][number], i: number) => { const v = lane.values[i]; return v === null || v === undefined ? '' : `${(lane.format ?? String)(v)}${lane.unit ? ` ${lane.unit}` : ''}`; };
  const known = on.values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v)); if (known.length < 2) return []; const low = on.ground || on.name === 'Heart rate' ? Math.min(...known) : 0, high = Math.max(...known), span = Math.max(on.ground ? 60 : 1e-6, high - low); let was = 0;
  return [{ id: 'through', k: 'track', title: 'Start to end', says: `${on.name} from start to end, between ${(on.format ?? String)(Math.min(...known))} and ${(on.format ?? String)(high)}${on.unit ? ` ${on.unit}` : ''}`, items: places.map(({ sec, far }) => { const i = at(sec), v = on.values[i]; if (typeof v === 'number') was = Math.min(1, Math.max(0, (v - low) / span)); return { label: [far === undefined ? '' : wayName(far), l.clock[i]].filter(Boolean).join(', '), value: read(on, i) || 'Nothing', ...((d) => d ? { detail: d } : {})(l.lanes.filter((x) => x !== on).map((x) => read(x, i)).filter(Boolean).join(', ')), part: two(was) }; }), ...(l.lanes.length > 1 ? { choose: { items: l.lanes.map((x) => ({ id: x.name, label: x.name })), on: on.name } } : {}) }];
}
function zones(a: Asked): Part[] {
  const all = { power: zonesOf(a.a, 'power'), heart: zonesOf(a.a, 'heart') }, by = all[a.zones] ? a.zones : a.zones === 'power' ? 'heart' : 'power', rows = all[by]; if (!rows) return [];
  return [{ id: 'zones', k: 'blocks', says: by === 'power' ? 'Time at each power' : 'Time at each heart rate', items: rows.map((r) => ({ wide: two(r.share), high: two(.25 + .75 * (r.level - 1) / 6), zone: r.level, label: `${r.name}, ${r.said}` })) }, ...(all.power && all.heart ? [{ id: 'zones:by', k: 'choose', label: 'By power or heart rate', items: [{ id: 'power', label: 'Power' }, { id: 'heart', label: 'Heart rate' }], on: by } satisfies Part] : [])];
}
export function activityPaper(o: Asked): { paper: Page; does: Record<string, Press> } {
  const { a, today, zone } = o, does: Record<string, Press> = {}, press = (id: string, label: string, p: Press, more: Partial<Act> = {}): Act => { does[id] = p; return { id, label, ...more }; }, need = o.online && !o.busy ? {} : { off: true }, page = a.sources.find((s) => s.source === 'strava')?.page;
  const line: Line = a.indoor ? [] : o.way?.line ?? (a.line ? decode(a.line) : []), far = a.distance ?? a.sums.dist, up = a.climb ?? a.sums.ascent, f = figuresOf(a), items = f.first.map(([value, label]) => ({ label: cap(label), value })), went = a.session && effortsOf(a.session.review, a.sport), laps = lapsOf(a), after = o.after, gain = after && gainSaid(after); does.felt = 'felt'; if (o.opens) does.whole = 'whole'; does.through = 'through'; does['zones:by'] = 'zones';
  const menu = ([!o.fixed && press('rename', 'Change its name or sport', 'rename', { glyph: 'edit' }), press('picture', 'Share a picture', 'picture', { glyph: 'image' }), !a.alone && o.has && press('share', 'Share with a space', 'share', { glyph: 'people' }), page ? { id: 'page', label: 'View on Strava', glyph: 'link', href: page } : o.strava && sendable(a) && press('send', a.notes ? 'Send to Strava with its notes' : 'Send to Strava', 'send', { glyph: 'send', ...need }), a.recorded && press('download', 'Download', 'download', { glyph: 'down' }), a.sources.length > 1 && press('apart', 'These aren’t the same one', 'apart', { glyph: 'link' }), o.twin && press('same', 'There are two of this', 'same', { glyph: 'link' }), !o.fixed && press('remove', 'Delete', 'remove', { glyph: 'bin', kind: 'danger' })] satisfies (Act | false | '' | 0 | undefined)[]).filter((x) => !!x);
  const who: Row[] = [...a.shares.map((s) => ({ id: `in:${s.space}`, title: s.name, detail: [s.kudos && `${s.kudos} said well done`, s.words && count(s.words, 'comment')].filter(Boolean).join(', ') || 'Shared', glyph: 'people', href: `/fitness/friends/${encodeURIComponent(s.space)}` })), ...(a.sent ? [{ id: 'sent', title: 'Strava', detail: a.sent.say, glyph: 'send', ...(a.sent.state === 'failed' ? { acts: [press('send', 'Try again', 'send', need)] } : {}) }] : [])];
  return { does, paper: {
    title: a.title, says: cameSaid(a, today, zone), look: 'plain', up: { href: '/fitness/activities', label: 'Activities' }, acts: [{ id: 'more', label: 'More', glyph: 'more', acts: menu }],
    ...(line.length > 1 ? {} : { hero: { sort: 'train' as const, glyph: glyphOf(a.sport), ...(items[0] ? { big: items[0].value, says: items[0].label } : {}) } }),
    parts: [
      ...(line.length > 1 ? [{ id: 'map', k: 'map', line: o.way ? keepable(line, 120_000) : a.line ?? encode(line), says: ['Where it went', far && distance(far), up && `${height(up)} up`].filter(Boolean).join(', ') } satisfies Part] : []), ...o.notes, { id: 'figures', k: 'figures', items },
      ...through(o), ...(o.lanes ? [] : quietly('through:not', o.lost)), ...zones(o),
      ...(daysFrom(a.day, today) > 7 || !after ? [] : [...(gain ? list('gain', [{ id: 'gain', title: gain.say, end: gain.by, glyph: 'gauge' }], { title: 'What it did' }) : []), ...(after.changed && !o.kept ? list('changed', [{ id: 'changed', title: after.changed.say, glyph: 'repeat', ...(after.changed.session ? { href: `/fitness/session/${after.changed.session}` } : {}), ...(after.changed.journal ? { acts: [press('undo', 'Keep it as it was', { undo: after.changed.journal }, need)] } : {}) }], { title: 'What changes' }) : [])]),
      ...(o.online ? [{ id: 'felt', k: 'choose', label: 'How did it feel?', title: 'How did it feel?', items: FELT.map((x) => ({ id: x.value, label: x.label })), on: feltAs(a.effort || a.session?.went?.effort) } satisfies Part] : quietly('felt', 'Saying how it felt needs a connection.')),
      ...(went && a.session ? list('efforts', [{ id: 'efforts', title: went.said || went.none, detail: `Planned as ${a.session.name}.`, glyph: 'gauge', ...(went.rows.length ? { href: `${hrefTo(a.id)}/review` } : {}) }], { title: 'Efforts' }) : []),
      ...list('bests', bestsOf(a).map((b) => ({ id: b.key, title: b.title, detail: b.detail, end: b.end, glyph: 'flag' })), { title: 'Best efforts' }),
      ...list('laps', laps.slice(0, 60).map((l) => ({ id: `lap:${l.n}`, title: `Lap ${l.n}`, detail: [l.time, l.far, l.heart && `${l.heart} bpm`].filter(Boolean).join(', '), ...(l.main ? { end: l.main } : {}) })), { fold: count(laps.length, 'lap') }),
      ...list('same', [...a.same].sort((x, y) => Number(y.route) - Number(x.route)).slice(0, 5).map((x) => ({ id: `same:${x.id}`, title: x.title, detail: [dayName(x.day, today), lengthName(x.minutes), x.power && `${x.power} W`, x.heart && `${x.heart} bpm`, x.route && 'the same way'].filter(Boolean).join(', '), glyph: glyphOf(a.sport), href: hrefTo(x.id) })), { title: 'Compared with' }),
      ...list('who', who, { title: 'Who else has it' }), ...(a.notes ? [{ id: 'notes', k: 'say', text: a.notes } satisfies Part] : []),
      ...list('whole', [{ id: 'whole', title: 'All of it', detail: 'Every figure, your notes and what you used', glyph: 'list', ...onward(o.at, 'whole', o.opens) }]), ...quietly('alone', a.alone && 'Strava lets only you see this one.'), ...quietly('fixed', o.fixed),
    ],
  } };
}
