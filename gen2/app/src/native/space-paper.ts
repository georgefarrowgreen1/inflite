// A space, for the app to draw: who's in it, what the others have done since it was last looked at, what's kept in it and what's coming up (../screens/space.tsx). Pure.
import type { Brief } from '@inflite/contract';
import { over, tickOf, type View } from '../parts/days.ts'; import { glyphOf, hrefOf, kindName, type Entry, type Moment, type Space } from '../parts/kinds.ts'; import { whoIsIn } from '../parts/rights.ts'; import { entrySaid } from '../parts/said.ts'; import { saysOf } from '../parts/today.ts';
import { cap, count, dayAt, dayName, dayShort, timeAt } from '../parts/words.ts';
import { list, missing, quietly, type Away } from './bits.ts'; import { acts, type Page } from './page-bits.ts'; import type { Face, Part, Row } from './paper.ts'; import type { Share } from './parts-kit.ts';

/** When it was last looked at on this device: `at`, and `was` the time before that. */
export interface Looked { at: number; was?: number }
/** (back again within the half hour, it's the same look: what was new is still there when they come back from reading one of them) */
export const looksAgain = (had: Looked | undefined, now: number): Looked => had && now - had.at < 30 * 60e3 && now >= had.at ? had : { at: now, ...(had ? { was: had.at } : {}) };
export interface Asked {
  space: Space; me: string; /** each of them, with what they may do here, and their page where they've one */ who: { face: Face; says: string; href?: string }[]; faceIn: (who: string) => Face | undefined; clock: { now: number; zone: string }; today: string;
  /** undefined until it's known */ news: Entry[] | undefined; looked: Looked | undefined; days: View[] | undefined; away: Away[]; isOn: (m: Moment) => boolean; kept: Brief[] | undefined; /** which of them couldn't be read, and why */ wrong: { id: string; text: string }[]; shares: Share[]; /** nobody has shared one here, and they've some of their own to share */ own: boolean; notes: Part[];
}
const SOON = 5, TILES = 6, NEWS = 4, WEEK = 7 * 864e5;
/** What the others have done in it: since it was last looked at, or in the last week the first time. */
export function newsIn(all: Entry[], looked: Looked | undefined, now: number): Entry[] { const since = looked?.was ?? now - WEEK, had = new Set<string>(); return all.filter((e) => { const key = `${e.item} ${e.say}`; if (e.by === 'you' || e.undo === 'done' || Date.parse(e.at) <= since || had.has(key)) return false; had.add(key); return true; }).slice(0, NEWS); }
/** The next few things in its calendar. */
export function soonIn(days: View[], today: string, now: number): { m: Moment; day: string }[] { return days.filter((d) => d.date >= today).flatMap((d) => d.moments.filter((m) => !over(m, now)).map((m) => ({ m, day: d.date }))).slice(0, SOON); }
export const tickId = (m: Pick<Moment, 'id'>) => `tick:${m.id}`;
export function spacePaper(o: Asked): Page {
  const { space: s, clock: { now, zone }, today } = o, may = s.role !== 'view', to = (x: string) => `/space/${s.id}?show=${x}`, says = whoIsIn(s, o.me).replace(/^\w+\. /, ''), others = o.who.filter((w) => w.face.id !== o.me), news = o.looked && o.news ? newsIn(o.news, o.looked, now) : [], soon = o.days && soonIn(o.days, today, now), kept = o.kept;
  const at = (id: string) => { const x = kept?.find((b) => b.id === id); return x ? hrefOf(x) : `/item/${id}`; };
  const soonRow = ({ m, day }: { m: Moment; day: string }): Row => { const a = may ? tickOf(m) : undefined, { title, detail } = saysOf(m), when = `${dayName(day, today)}${m.slot === 'timed' && m.at ? `, ${timeAt(zone, m.at)}` : ''}`; return { id: `soon:${day}:${m.id}`, title: m.sealed ? 'Sealed' : title, detail: detail ? `${when}. ${detail}` : when, glyph: m.sealed ? 'lock' : glyphOf(m), href: hrefOf(m), ...(a ? { tick: { id: tickId(m), on: o.isOn(m), todo: true } } : {}) }; };
  return { title: s.name, says, look: 'plain', hero: { sort: s.kind === 'household' ? 'mail' : 'trip', glyph: s.kind === 'household' ? 'home' : 'people', ...(others.length ? { faces: others.slice(0, 4).map((w) => w.face) } : {}) }, up: { href: '/library', label: 'Library' }, parts: [...o.notes,
    ...(may ? [] : quietly('looks', `You can look at what’s in ${s.name}, but not change it.`)),
    ...list('news', news.map((e): Row => { const face = o.faceIn(e.who); return { id: `news:${e.id}`, title: e.say, detail: entrySaid(e, zone, now).replace(/^([^.]*)\.$/, '$1'), ...(face ? { face } : { glyph: 'clock' }), ...(e.item ? { href: at(e.item) } : {}) }; }), { title: o.looked?.was ? 'Since you last looked' : 'Lately' }),
    ...(kept?.length ? [{ id: 'kept', k: 'within', title: 'In here', items: kept.slice(0, TILES).map((x) => { const day = dayAt(zone, x.updated), said = x.sealed ? 'Sealed' : x.detail || `Changed ${dayShort(day, today)}`; return { id: x.id, name: x.sealed ? `A sealed ${kindName(x).toLowerCase()}` : x.title || 'Untitled', says: cap(said), glyph: x.sealed ? 'lock' : glyphOf(x), href: hrefOf(x) }; }), end: { id: 'library', label: 'See all of it', href: to('library') } } satisfies Part] : kept ? list('kept', [{ id: 'none', title: 'Nothing’s kept here yet', ...(may ? { detail: 'A note, a list, a trip or a file you put here is shared with everyone in it.' } : {}) }], { title: 'In here' }) : []),
    ...missing(o.away), ...(soon ? list('soon', soon.length ? soon.map(soonRow) : [{ id: 'soon:none', title: 'Nothing in the next two weeks', ...(may ? { detail: 'Add something, and everyone here will see it.' } : {}) }], { title: 'Coming up', end: { id: 'calendar', label: 'Open the calendar', href: to('calendar') } }) : []),
    ...o.wrong.flatMap((w) => list(`wrong:${w.id}`, [{ id: `wrong:${w.id}`, title: w.text, glyph: 'cloud', tone: 'late', acts: [{ id: 'again', label: 'Try again' }] }])),
    ...(o.shares.length ? [{ id: 'shares', k: 'shares', title: 'Outings', items: o.shares, end: { id: 'shared', label: 'See all of them', href: `/fitness/friends/${encodeURIComponent(s.id)}` } } satisfies Part] : o.own && s.kind === 'group' ? list('shares', [{ id: 'none', title: 'Nobody has shared an outing yet' }], { title: 'Outings' }) : []), ...(o.shares.length || !o.own || s.kind !== 'group' ? [] : acts('share', [{ id: 'share', label: 'Share one of yours', glyph: 'share' }])),
    ...list('who', o.who.map((w): Row => ({ id: `who:${w.face.id}`, title: w.face.id === o.me ? `${w.face.name} (you)` : w.face.name, detail: w.says, face: w.face, ...(w.href ? { href: w.href } : {}) })), { title: count(o.who.length, 'person', 'people'), end: { id: 'people', label: s.role === 'owner' ? 'Invite someone, or change who’s here' : 'Rename it, leave, or say something’s wrong', href: to('people') } }),
  ], acts: may ? [{ id: 'add', label: `Add to ${s.name}`, glyph: 'plus' }] : [] };
}
