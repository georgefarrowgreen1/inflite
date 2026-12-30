// The iPhone as the second screen of a ride that's on another, for the app to draw: the ride's own page (./astra-paper.ts) with what a phone beside one can ask of it, and what it says
// until there's a ride to show (../screens/astra/phone.tsx). Pure.
import type { Frame, Signal } from '@inflite/astra/rules/pair.js';
import { cells, step, type PhoneSide } from '../screens/astra/phone-say.ts'; import type { How } from '../screens/astra/pair-phone.ts';
import { ridePaper } from './astra-paper.ts'; import type { Page } from './page-bits.ts'; import type { Act, Part, Row } from './paper.ts';

/** What the map's known to the app by: it's drawn again under the same name as they go. And its shape. */
export const ROAD = 'astra:road', MAP = { w: 360, h: 230 };
export type View = 'climb' | 'map' | 'all';
/** Theirs is only a line from where they are, so there's no more of it to show. */
const OWN = 24;

export interface Away { title: string; words: string; act?: { label: string; href?: string }; /** where Astra's opened on the other screen */ host: string; /** nothing can be sent by someone who's signed out */ out: boolean; send: { title: string; detail: string }; tell: { title: string; detail: string; on: boolean; off: boolean; cannot: boolean; error?: string }; notes: Part[] }
export function awayPaper(a: Away): Page {
  const rows: Row[] = [...(a.out ? [] : [{ id: 'send', title: a.send.title, detail: a.send.detail, glyph: 'route', press: 'send' }]), { id: 'tell', title: a.tell.title, detail: a.tell.detail, glyph: 'bell', ...(a.tell.cannot ? {} : { turn: { id: 'tell', on: a.tell.on, ...(a.tell.off ? { off: true } : {}) } }) }];
  return { title: 'Second screen', look: 'plain', up: { href: '/astra', label: 'Astra' }, parts: [...a.notes, { id: 'tv', k: 'tv', over: 'On your computer, open', big: `${a.host}/astra`, title: a.title, text: a.words, ...(a.act ? { act: { id: 'look', label: a.act.label, kind: 'go', ...(a.act.href ? { href: a.act.href } : {}) } } : {}) }, { id: 'does', k: 'list', rows }, ...(a.tell.error ? [{ id: 'wrong', k: 'note', text: a.tell.error, bad: true } satisfies Part] : [])] };
}

export interface Beside { how: Exclude<How, 'waiting' | 'gone'>; frame: Frame; /** how old it is, in ms */ age: number; roads: Pick<PhoneSide, 'roadName' | 'junction' | 'heights' | 'lapOf' | 'reactions'> | null; /** the roads never came */ lost: boolean; view: View; /** there's a map to show */ drawn: boolean; asked?: string | null; ftp?: number; trace: (number | null)[] }
export function besidePaper(b: Beside): Page {
  const { frame: f, how, roads } = b, live = how === 'live', off = !live ? { off: true } : {}, p = ridePaper({ phase: how === 'paused' ? 'paused' : 'recording', frame: f, roads, asked: b.asked, whole: true, trace: b.trace, ...(b.ftp ? { ftp: b.ftp } : {}) })!, s = live ? step(f, b.age) : undefined;
  const says: Act[] = f.social && roads ? [{ id: 'say', label: 'Say something', glyph: 'chat', acts: (Object.entries(roads.reactions) as [Signal, string][]).map(([k, label]) => ({ id: `say:${k}`, label, ...off })) }] : [], ways = roads && how !== 'paused' && f.ahead.length > 1, map = ways && b.view !== 'climb', own = f.edge === OWN;
  const parts = p.parts.flatMap((x): Part[] => x.k === 'acts' || map && x.id === 'ahead' ? [] : x.id === 'step' && x.k === 'say' && s ? [{ ...x, text: `${s.said}, ${s.left}` }] : [x]), foot = parts.findIndex((x) => x.id === 'ahead');
  const more = cells(f).slice(1).map((all, i): Part => ({ id: `more:${i}`, k: 'figures', items: all.map((r) => ({ label: r.unit, value: r.value })) })), at = foot < 0 ? parts.length : foot;
  const choice: Part[] = ways ? [{ id: 'view', k: 'choose', label: 'The road', items: [{ id: 'climb', label: 'Climb' }, { id: 'map', label: 'Map' }, ...(own ? [] : [{ id: 'all', label: 'All roads' }])], on: own && b.view === 'all' ? 'map' : b.view }, ...(map && b.drawn ? [{ id: 'map', k: 'image', pic: ROAD, says: b.view === 'all' ? 'A map of every road, with you on it' : 'A map of the road round you', shape: Math.round(MAP.w / MAP.h * 100) / 100 } satisfies Part] : [])] : [];
  // (it's carried on from where it's ridden: a phone can stop a ride, and never set one off)
  return { ...p, title: 'Second screen', says: how === 'behind' ? 'Catching up…' : how === 'paused' ? 'Paused. Carry on from the screen you’re riding on.' : p.says!, up: { href: '/astra', label: 'Astra' }, acts: [...says, { id: 'settings', label: 'This phone', glyph: 'gear' }], parts: [
    ...parts.slice(0, at), ...(f.shifting && f.gear !== undefined ? [{ id: 'gears', k: 'gears', value: String(f.gear), label: 'gear', easier: { id: 'gear:down', label: 'Easier gear', glyph: 'minus', ...(f.gear <= 1 ? { off: true } : off) }, harder: { id: 'gear:up', label: 'Harder gear', glyph: 'plus', ...(f.gear >= 12 ? { off: true } : off) } } satisfies Part] : []), ...choice, ...parts.slice(at), ...more,
    ...(b.lost ? [{ id: 'lost', k: 'list', rows: [{ id: 'lost', title: 'The road ahead didn’t arrive. Everything else here still works.', glyph: 'cloud', tone: 'late', acts: [{ id: 'roads:again', label: 'Try again' }] }] } satisfies Part] : []),
    { id: 'does', k: 'acts', acts: [{ id: 'lap', label: 'Lap', glyph: 'lap', ...off }, { id: 'pause', label: 'Pause', glyph: 'pause', ...(live ? {} : { off: true }) }] },
  ] };
}
