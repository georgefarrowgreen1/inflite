// A day picked from a month or a week, as the app draws it (from 14): the web's own grid (packages/ui more/day.tsx Month) and its week (../parts/days.tsx), as one part. Pure.
import type { Paper, Part, Row } from './paper.ts';
import type { NearMonth } from './parts-near.ts';

type Sheet = Omit<Paper, 'at'>; export type Cell = NearMonth['weeks'][number][number];
const HEADS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'], part = (weeks: Cell[][]): Part => ({ id: 'days', k: 'nearMonth', heads: HEADS, weeks });
/** In place of the grid as it was read, which is a picture of it. */
export function inMonth(s: Sheet, weeks: Cell[][]): Sheet { const at = s.parts.findIndex((p) => p.k === 'drawn'); return !weeks.length || weeks.some((w) => w.length !== 7) ? s : { ...s, parts: at < 0 ? [...s.parts, part(weeks)] : s.parts.map((p, i) => i === at ? part(weeks) : p) }; }
/** Over its rows. `counts`: each day of it, and how much is on it. */
export function inWeek(s: Sheet, counts: { day: string; n: number }[], today: string): Sheet {
  const at = s.parts.findIndex((p) => p.k === 'list' && p.rows.length === 7); if (at < 0 || counts.length !== 7) return s; const rows = (s.parts[at] as Extract<Part, { k: 'list' }>).rows;
  const week = counts.map((c, i): Cell => { const r: Row = rows[i]!; return { id: c.day, n: String(Number(c.day.slice(8))), said: [r.title, r.detail].filter(Boolean).join('. '), many: Math.min(3, c.n), ...(c.day === today ? { today: true as const } : {}), ...(r.chosen ? { on: true as const } : {}) }; });
  return { ...s, parts: [...s.parts.slice(0, at), part([week]), ...s.parts.slice(at)] };
}
