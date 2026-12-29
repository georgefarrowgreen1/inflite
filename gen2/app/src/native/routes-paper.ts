// The routes they've kept, for the app to draw: found, put in order and said as the web's own list has them (../screens/fitness/routes/list.tsx, rows.tsx). Pure.
import { hrefOf } from '../parts/kinds.ts';
import { count, distance } from '../parts/words.ts';
import { routeSaid, sortSaid } from '../screens/fitness/route.ts';
import type { Kept, Sort } from '../screens/fitness/routes/keeping.ts';
import { list, more, quietly } from './bits.ts';
import { acts, type Page } from './page-bits.ts';
import type { Part } from './paper.ts';

export interface Asked { /** those that are found, in order */ all: Kept[]; /** how many there are in all */ has: number; q: string; by: Sort; most: number; home?: string; /** those whose map is on this device */ here: ReadonlySet<string>; nameOf: (space: string) => string; online: boolean; notes: Part[] }
const SORTS: { id: Sort; label: string }[] = [{ id: 'newest', label: 'Newest' }, { id: 'nearest', label: 'Nearest' }, { id: 'length', label: 'Length' }];
/** (with only a few there's nothing to look for) */
const FEW = 6;
export function routesPaper(a: Asked): Page {
  const head = { look: 'strip' as const, up: { href: '/fitness', label: 'Fitness' }, acts: [{ id: 'new', label: 'Plan a route', glyph: 'plus', href: '/fitness/routes/new' }] }, bring = { id: 'bring', label: 'Bring in a file', glyph: 'attach' };
  if (!a.has) return { title: a.online ? 'No routes yet' : 'No routes on this device yet', says: a.online ? 'Plan a loop from your door, or bring in a file from another app.' : 'Any you’ve kept will be here once there’s a connection. A file can be brought in now.', ...head, parts: [...a.notes, ...acts('begin', [{ id: 'plan', label: 'Plan a route', kind: 'go', glyph: 'route', href: '/fitness/routes/new' }, bring])] };
  const rows = a.all.slice(0, a.most).map(({ item, far }) => { const own = routeSaid(item.data), detail = [own, a.here.has(item.id) && (own ? 'on this device' : 'On this device')].filter(Boolean).join(', '), end = far !== undefined ? far < 200 ? 'Right there' : `${distance(far)} away` : item.space === 'me' ? undefined : a.nameOf(item.space); return { id: item.id, title: item.title || 'Route', ...(detail ? { detail } : {}), ...(end ? { end } : {}), glyph: item.sealed ? 'lock' : sortSaid(item.data.by) === '' ? 'route' : 'bike', href: hrefOf(item) }; });
  return { title: 'Routes', says: count(a.has, 'route'), ...head, parts: [...a.notes, ...(a.has > FEW || a.q ? [{ id: 'find', k: 'field', hint: 'Find a route', send: 'Find', text: a.q } satisfies Part] : []), ...(a.has > 1 ? [{ id: 'by', k: 'choose', label: 'Which first', items: SORTS, on: a.by } satisfies Part] : []),
    ...(a.by === 'nearest' ? quietly('from', a.home ? `From home, ${a.home}.` : 'Say where home is in Settings to see which are nearest.') : []), ...(rows.length ? list('routes', rows, more('more', a.all.length > a.most)) : list('none', [{ id: 'none', title: `Nothing matches “${a.q.trim()}”`, acts: [{ id: 'all', label: 'Show all of them' }] }])), ...acts('do', [bring, { id: 'bin', label: 'Bin', glyph: 'bin', href: '/bin?kind=route' }])] };
}
