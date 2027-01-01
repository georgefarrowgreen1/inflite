// What the model's given of a talk: never the talk, only the page and what still holds, so that the fiftieth thing said costs what the third did. Counted by ./brain.ts. Pure.
import type { Block } from '../../../native/parts-mind.ts';
import { dayAt } from '../../../parts/words.ts';
import type { Clock } from '../when.ts';
import { cutTo, tokens } from './brain.ts';
import { orders, quoted, seen } from './others.ts';
import { HOURS } from './talk-now.ts';
import type { Limit } from './talk-types.ts';
import { FACTS } from '../next/facts-on.ts';
import type { Minded, Turned } from './types.ts';
import { waitingSaid } from './words.ts';

/** Tokens at the most, for each of the two sizes. */
export const GIVEN = { large: { page: 260, holds: 80, limits: 6, last: 120, turns: 3 }, small: { page: 170, holds: 50, limits: 4, last: 40, turns: 1 } } as const;
const ROWS = { large: 12, small: 7 }, ASKED = '(a picture)', bare = (s: string) => s.replace(/[.\s]+$/, ''), fit = (s: string, most: number) => cutTo(s, Math.floor(most * 3.4));
export interface Given { /** what's said so far, for `Question.before`: the page they're on is the last of it, wherever in the talk it is */ before: Turned[]; /** what still holds, in their words, for the model to be told: limits never go for want of room */ holds: string[] }
/** What somebody else may have called something: one that reads like an order isn't passed on. */
const name = (s: string) => orders(s) ? 'something' : seen(s).replace(/\s+/g, ' ').trim();
/** What's on a page as short lines, its rows among them. A letter's words are only ever as a quote of whoever wrote it. */
/** What InFlite says of a page, and what was kept out of a message: neither is for a model to have. */
export const unsaid = (b: Pick<Block, 'id'>): boolean => /^(?:general$|left~|put~)/.test(b.id);
const lines = (b: Block, rows: number): string[] => unsaid(b) ? [] : b.b === 'words' ? [b.text] : b.b === 'list' ? [b.items.join(', ')] : b.b === 'finds' ? b.items.map((f) => f.quote && f.detail ? quoted(f.detail, f.title, 200) || name(f.title) : [name(f.title), f.detail && name(f.detail)].filter(Boolean).join(': ')) : b.b === 'rows' ? b.items.slice(0, rows).map((r) => [`${r.time} ${name(r.title)}`.trim(), r.detail && name(r.detail)].filter(Boolean).join(', ')) : [];
export function givenOf(o: { all: readonly Minded[]; on?: Minded; limits: readonly Limit[]; clock: Clock; size: 'large' | 'small' }): Given {
  const g = GIVEN[o.size], c = o.clock, long = (m: Minded) => dayAt(c.zone, m.at) !== c.today || c.now - m.at > HOURS, all = o.all.filter((m) => m.reply && m.state !== 'wrong' && m.state !== 'look'), page = o.on && all.find((m) => m.id === o.on!.id) || (o.on ? undefined : all.at(-1)), others = all.filter((m) => m !== page).slice(-g.turns), each = Math.floor(g.last / g.turns);
  /** What was found for the last two is still what's known. */
  const facts = (m: Minded) => m.facts?.length ? { facts: m.facts } : {}, last = others.at(-1), before = others.map((m): Turned => long(m) ? { asked: fit(m.asked || ASKED, each), said: '', old: true } : { asked: fit(m.asked || ASKED, each * .55), said: fit(bare(m.reply!.title || m.reply!.figure || ''), each * .4), ...(m === last ? facts(m) : {}) });
  if (page) {
    const r = page.reply!, asked = page.asked || ASKED; if (long(page)) before.push({ asked, said: '', old: true }); else { let said = bare(fit([r.title, r.figure, r.says].filter((x): x is string => !!x).map(bare).join('. '), g.page)); for (const l of r.blocks.flatMap((b) => lines(b, ROWS[o.size])).filter(Boolean)) { const more = `${said}. ${bare(l)}`; if (tokens(more) > g.page) { if (tokens(said) < g.page * .8) said = fit(more, g.page); break; } said = more; } before.push({ asked, said, ...(page.change ? { change: waitingSaid(page.change).join('; ') } : {}), ...facts(page), ...(FACTS.on && page.built ? { built: { ask: page.built.ask, title: page.built.title.id } } : {}) }); }
  }
  /* (a week away is seven days and one thing said) */ const holds: string[] = []; for (const l of [...new Map(o.limits.map((x) => [x.said, x])).values()].slice(-g.limits).reverse()) if (tokens([l.said, ...holds].join('\n')) <= g.holds) holds.unshift(l.said); return { before, holds };
}
