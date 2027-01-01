// The figures on a page of Ask's that can be held, or pressed, to see where they're from: which there are, and for each the rows that lift off the page (../screens/ask/next/where-from.ts), the door to what it comes down to, and what the line at the foot says while it's held. Only a page whose words are still just what its facts said has any: one that's been kept, put back or held to something else since has words of its own. Pure.
import { upTo } from './bits.ts'; import { LABEL, line } from './mind-gold.ts'; import type { HeldFigure, Saying } from './parts-mind.ts';
import type { Minded } from '../screens/ask/mind/types.ts'; import { clockPut, type Fact } from '../screens/ask/next/facts.ts'; import { pieces, type Line } from '../screens/ask/next/lines.ts'; import { whereFrom } from '../screens/ask/next/where-from.ts';

/** `rows`: the most a figure has (../screens/ask/next/where-from.ts, `ROWS`). `quote`: of somebody's own words, which are whole in their letter under it. */
export const HELD = { figures: 4, rows: 8, title: 80, detail: 160, label: 40 } as const;
/** What's pressed, or said, of it: by this id, and never by the fact's own, which could be another's. */
export const figOf = (id: string): string => `fig:${id}`;

const cut = (s: string, most: number): string => { const t = line(s, 400); return t.length > most ? /^“/.test(t) ? `${upTo(t, most - 2).trimEnd()}…”` : `${upTo(t, most - 1).trimEnd()}…` : t; };
/** “Say more about 7:40”. (“at 11:00” is what it's called in a line, and not after “about”) */
const saying = (said: string, put = said.replace(/^(?:at|from) /, '')): Saying => [...put].length <= LABEL ? { words: `Say more about ${put}`, less: [`More about ${put}`, 'Say more'], about: put } : { words: 'Say more about it', less: ['Say more'] };
/** The facts of a line in the order they're read, each as it's shown: the first letter of a title is a capital whatever it is. None where that isn't what's on the page. */
function figures(l: Line | undefined, facts: readonly Fact[], shown: string | undefined, end = ''): { id: string; put: string }[] {
  if (!l || !shown) return []; const all = pieces(l.text, facts); if (`${all.map((x) => x.text).join('').replace(end ? /[.\s]+$/ : /$^/, '')}${end}` !== shown) return [];
  // (whoever draws it looks for each from where the last one ended, so each has to be the first there is from there)
  const out: { id: string; put: string }[] = []; let at = 0, from = 0; for (const x of all) { if (x.f && shown.indexOf(x.text, from) === at) { out.push({ id: x.f, put: x.text }); from = at + x.text.length; } at += x.text.length; } return out;
}
/** Of what's on the page: `title` and `says` as they're shown there. `today`: on any other day “today” on it isn't, and nothing in it is held. */
export function heldOn(m: Pick<Minded, 'built'>, title: string, says: string | undefined, today: string): HeldFigure[] {
  const p = m.built; if (!p || p.day !== today) return []; const had = new Set<string>(), all = [...figures(p.title, p.facts, title).map((x) => ({ ...x, in: 'title' as const })), ...figures(p.under, p.facts, says, '.').map((x) => ({ ...x, in: 'says' as const }))];
  return all.filter((x) => !had.has(x.id) && !!had.add(x.id)).slice(0, HELD.figures).flatMap((x): HeldFigure[] => {
    const w = whereFrom(p, x.id); if (!w) return [];
    return [{ id: x.id, put: x.put, in: x.in, heard: `${x.put}. Where it’s from`, rows: w.rows.slice(0, HELD.rows).map((r) => ({ id: r.id, ...(r.at === undefined ? {} : { time: clockPut(r.at) }), title: cut(r.title, HELD.title), ...(r.detail ? { detail: cut(r.detail, HELD.detail) } : {}), ...(r.gap ? { gap: r.gap } : {}), ...(r.on ? { on: true as const } : {}) })), ...(w.spare ? { says: w.spare } : {}), ...(w.open ? { open: { label: cut(w.open.label, HELD.label), href: w.open.href } } : {}), line: saying(p.facts.find((f) => f.id === x.id)!.put) }];
  });
}
