// What's connected, what could be, and what can get in, for the app to draw. The words are the web's own (../parts/getting-in.ts). Pure.
import { DRIVE } from '../parts/drive.ts';
import { byLink, connected, connectionSaid, kindOfWay, saidOnce, type Connection, type Way } from '../parts/getting-in.ts';
import { said as reachSaid, standing } from '../parts/reach-said.ts';
import { count } from '../parts/words.ts';
import { quietly } from './bits.ts';
import type { Page } from './page-bits.ts';
import type { Part } from './paper.ts';
import type { TuneHue, TuneRow } from './parts-tune.ts';
import { UP, set } from './tune-bits.ts';

export interface ConnectionsIn { all: Connection[]; /** undefined while it isn't known */ ways?: Way[] | undefined; shared: Parameters<typeof reachSaid>[1]; host: string; now: number; zone: string; /** what came of signing in to one */ back?: { ok: boolean; say: string; id: string } | null; notes: Part[] }
const MARKS: Record<string, [string, TuneHue]> = { garmin: ['G', 'blue'], 'apple-health': ['A', 'red'], [DRIVE]: ['D', 'gold'], wahoo: ['W', 'slate'], strava: ['S', 'orange'], gmail: ['G', 'red'], google: ['G', 'green'], icloud: ['i', 'grey'], outlook: ['O', 'blue'], imap: ['@', 'teal'] };
const HUES: Record<Connection['kind'], TuneHue> = { inflite: 'slate', calendar: 'violet', contacts: 'green', mail: 'teal', rides: 'orange', health: 'red', files: 'gold', other: 'grey' };
/** A letter on its colour, always the same for the same one. */
export const markOf = (c: Pick<Connection, 'id' | 'name' | 'kind'>): NonNullable<TuneRow['tile']> => { const [text, hue] = MARKS[c.id] ?? [[...c.name.trim()][0]?.toUpperCase() ?? '', HUES[c.kind]]; return { hue, text }; };
export const hrefFor = (c: Pick<Connection, 'id'>): string => c.id === DRIVE ? '/settings/storage' : `/settings/connections/${c.id}`;

function rowOf(c: Connection, detail: string, o: ConnectionsIn): TuneRow {
  const base: TuneRow = { id: c.id, title: c.name, detail, tile: markOf(c) }, href = hrefFor(c);
  switch (c.state) {
    case 'soon': return base;
    case 'off': return { ...base, href, act: { id: `add:${c.id}`, label: 'Add', href } };
    case 'signed-out': return { ...base, detail: connectionSaid(c, o.now, o.zone), href, act: { id: `sign:${c.id}`, label: 'Sign in', href } };
    case 'failing': return { ...base, href, state: { text: 'Stuck', tone: 'late' } };
    // (it's said at its end, so not under it as well)
    case 'paused': return { ...base, detail: byLink(c) ?? c.gives, href, state: { text: 'Paused', tone: 'quiet' } };
    default: return { ...base, href, state: { text: 'On', tone: 'on' } };
  }
}
/** Whatever they've let in: how many, and what one by itself sees. All of it's a page of its own. */
export function getsIn(ways: Way[], o: Pick<ConnectionsIn, 'shared' | 'host' | 'now' | 'zone'>): TuneRow {
  const apps = ways.filter((w) => kindOfWay(w) === 'app'), one = apps.length === 1 ? apps[0]! : null, rest = ways.filter((w) => kindOfWay(w) === 'device').length, href = '/settings/access';
  if (!apps.length) return { id: 'access', title: 'Devices and keys', ...(rest ? { detail: `Signed in on ${count(rest, 'device')}` } : {}), tile: { hue: 'grey', glyph: 'key' }, href };
  // (never its name here: what one calls itself may be anybody's, and that's said on the page this opens)
  const is = one && standing(one, o.host, o.now), see = one?.reach && reachSaid(one.reach, o.shared, o).see, detail = is === 'Stopped' || is === 'Paused' ? is : see ? `Sees ${see.charAt(0).toLowerCase()}${see.slice(1)}` : 'What it can see, and ending it';
  return { id: 'access', title: one ? 'One assistant' : `${apps.length} assistants`, detail: one ? detail : 'What each can see, and ending it', tile: { hue: 'grey', text: 'Aa' }, href };
}
export function connectionsPaper(o: ConnectionsIn): Page {
  const on = o.all.filter(connected), off = o.all.filter((c) => c.state === 'off'), soon = o.all.filter((c) => c.state === 'soon'), of = (all: Connection[]) => { const { over, rows } = saidOnce(all, o.now, o.zone); return { says: over, rows: rows.map((r) => rowOf(r.of, r.detail, o)) }; }, a = of(on), b = of(off), c = of(soon);
  return { title: 'Connections', look: 'plain', up: UP, parts: [...o.notes, ...(o.back ? [{ id: 'back', k: 'note', text: o.back.say, ...(o.back.ok ? {} : { bad: true, ...(o.all.some((x) => x.id === o.back!.id) ? { acts: [{ id: 'again', label: 'Try again', href: `/settings/connections/${o.back.id}` }] } : {}) }) } satisfies Part] : []),
    ...set('on', a.rows, { ...(a.says ? { says: a.says } : {}) }), ...(on.length ? [] : quietly('none', 'Nothing’s connected yet. A calendar’s a good one to start with.')),
    ...set('off', b.rows, { title: on.length ? 'You can add' : 'Choose one', says: 'Each one reads only what it says, and you can stop it at any time.' }), ...set('soon', c.rows, { title: 'Waiting on someone else', ...(c.says ? { says: c.says } : {}) }),
    ...set('once', [{ id: 'file', title: 'Bring in a file', detail: 'A calendar (.ics) or contacts (.vcf)', tile: { hue: 'amber', glyph: 'file' }, press: 'file' }], { title: 'Just once' }), ...(o.ways ? set('in', [getsIn(o.ways, o)], { title: 'What can get in' }) : [])] };
}
