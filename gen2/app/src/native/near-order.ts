// What Today shows and how Weather's page is arranged, as the app draws them (from 14): each is put in its place by its grip, and turned off by its switch. Read off the sheets themselves (../parts/shows.tsx, ../screens/weather/arrange.tsx). Pure.
import { KINDS, NAME } from '../parts/shows.ts';
import { MAIN, PARTS, SIDE } from '../parts/weather/page.ts';
import type { Act, Paper, Part, Row } from './paper.ts';
import type { NearOrder } from './parts-near.ts';
import { shapeOf } from './shape.ts';

type Sheet = Omit<Paper, 'at'>; type List = Extract<Part, { k: 'list' }>;
/** By a sheet's title: the things in it that are in an order, each column by itself. */
const ORDERS: Record<string, (readonly [id: string, title: string])[][]> = { 'What Today shows': [KINDS.filter((k) => k !== 'pigeons').map((k) => [k, NAME[k]] as const)], 'Arrange this page': [MAIN, SIDE].map((c) => c.map((k) => [k, PARTS[k]] as const)) };
const MOVES = /^(Move|Put) .*(up|down)$|^More\b|^Move\b/;
export function ordered(s: Sheet): Sheet {
  const groups = ORDERS[s.title]; if (!groups) return s; let parts = s.parts, put = 0;
  for (const [n, g] of groups.entries()) {
    const ids = new Map(g.map(([id, title]) => [title, id])), its = (p: Part): p is List => p.k === 'list' && p.rows.some((r) => ids.has(r.title)), at = parts.findIndex(its), rows = parts.filter(its).flatMap((p) => p.rows).filter((r) => ids.has(r.title)); if (at < 0 || rows.length < 2) continue;
    const press = `order:${n}`, item = (r: Row): NearOrder['items'][number] => { const act = r.acts?.find((a: Act) => !MOVES.test(a.label)); return { id: ids.get(r.title)!, title: r.title, ...(r.detail ? { detail: r.detail } : {}), ...(r.turn ? { turn: r.turn } : {}), ...(r.turn && !r.turn.on && s.title !== 'What Today shows' ? { still: true as const } : {}), ...(act ? { act } : {}) }; };
    const part: Part = { id: press, k: 'nearOrder', press, items: rows.map(item) }; put++;
    parts = parts.flatMap((p, i) => i === at ? [part, ...left(p as List, ids)] : its(p) ? left(p, ids) : [p]);
  }
  return put ? { ...s, parts } : s;
}
const left = (p: List, ids: Map<string, string>): Part[] => { const rows = p.rows.filter((r) => !ids.has(r.title)); return rows.length ? [{ ...p, rows }] : []; };
/** The sheets of Weather's and of a day's that can't be told by what's in them: switches, a month to pick from, and words. Each is a form, as the app lays those out. */
const FORMS = /^(Arrange this page|What Today shows|Rain and warnings|Units|Where the (map|weather) comes from|Your commute|(Add your |Add more |Change these )?(s|S)?olar panels|Add more panels|Change these panels|Warnings here|Official warning|Good times to be outside|What’s changed|Finish setting up|Where’s home\?|Connect a calendar|Morning summary|(This|Next|Last|A) week|Pick a day|Places|Make this home|Save this place|Change the plan|Put this right)$/;
export const formOf = (s: Sheet): Sheet => s.shape || s.menu || shapeOf(s) || !FORMS.test(s.title) ? s : { ...s, shape: 'f' };
