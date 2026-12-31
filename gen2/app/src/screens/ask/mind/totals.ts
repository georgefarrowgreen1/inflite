// "How far did I ride last month?" has one answer, and it's InFlite's own sum: not the longest ride, the month before's, or how often they went to yoga. Pure.
import { figuresIn } from './figures.ts';
import { withoutWhen } from './period.ts';

const SPORTS: [string, RegExp][] = [['ride', /\b(?:rides?|riding|rode|ridden|cycl\w+|bik(?:e|ed|ing))\b/i], ['run', /\b(?:runs?|running|ran|jog\w*)\b/i], ['swim', /\b(?:swims?|swimming|swam|swum)\b/i], ['walk', /\b(?:walks?|walking|walked|hik\w+)\b/i]];
/** The one sport it's about, when it's about just one. */
export function sportIn(asked: string): 'ride' | 'run' | 'swim' | 'walk' | undefined { const its = SPORTS.filter(([, r]) => r.test(asked)); return its.length === 1 ? its[0]![0] as 'ride' : undefined; }
/** It's of only some of them, or of each: "the longest", "on average", "with Ada". */
const SOME = /\b(?:longest|furthest|biggest|shortest|hardest|fastest|most|average|usual\w*|each|every|per|a (?:day|week|month)|with|to|from|than|before|after|or|commut\w+|indoors?|outdoors?|outside|inside|on|in|at|up|round|around|over|under|last|first|one|was|were)\b/i;
/** Whether they asked for all of one sport added up, and what about it. */
export function sumAsked(asked: string): { sport: string; of: 'far' | 'times' | 'any' } | null {
  const sport = sportIn(asked), s = withoutWhen(asked.replace(/[’‘]/g, "'")); if (!sport || SOME.test(s)) return null;
  if (/\bhow far\b|\bhow many (?:km|kilomet\w+|miles?)\b/i.test(s)) return { sport, of: 'far' }; if (/\bhow (?:many (?:times|rides|runs|swims|walks|bike rides)|often)\b/i.test(s)) return { sport, of: 'times' };
  return /^\W*(?:did|have) (?:i|we) (?:(?:been|go(?:ne)?|do|done|have|had|any|a|for|out|on|my) )*(?:rides?|riding|ridden|cycl\w+|runs?|running|swims?|swimming|swum|walks?|walking|walked)(?: at all)?\W*$/i.test(s) ? { sport, of: 'any' } : null;
}
/** InFlite's own sum for it, where the title or the figure says another: '3 rides, 117 km'. */
export function otherSum(d: { title: string; figure?: string }, asked: string, facts: readonly string[]): string | undefined {
  const want = sumAsked(asked); if (!want) return undefined; const own = facts.flatMap((f) => f.split('\n')).flatMap((l) => { const m = /^(\d[\d,]*) (ride|run|swim|walk)s?(?:, ([\d.,]+ (?:km|m|miles?|mi))(?! of))?, .* in all\.?$/i.exec(l.trim()); return m && m[2]!.toLowerCase() === want.sport ? [{ n: Number(m[1]!.replace(/,/g, '')), far: m[3], says: `${m[1]} ${want.sport}${m[1] === '1' ? '' : 's'}${m[3] ? `, ${m[3]}` : ''}` }] : []; }); if (!own.length) return undefined;
  const { figs } = figuresIn(`${d.title}. ${d.figure ?? ''}`), right = own[0]!.says; if (want.of === 'any') return /^\W*(?:no|not(?! (?:much|many|often|only|as|a lot))|none|never(?! more)|nothing|you didn[’']t)\b/i.test(d.title) ? right : undefined;
  if (want.of === 'far') { const said = figs.filter((f) => f.is === 'far'), its = own.flatMap((o) => o.far ? figuresIn(o.far).figs.filter((f) => f.is === 'far') : []); return said.length && its.length && !said.some((f) => its.some((x) => Math.abs(x.n - f.n) <= (f.near ? x.n * .06 : /^mi/.test(f.unit ?? '') ? 810 : 510))) ? right : undefined; }
  const said = figs.filter((f) => f.is === 'num').map((f) => f.n); return said.length && !said.some((n) => own.some((o) => o.n === n)) ? right : undefined;
}
