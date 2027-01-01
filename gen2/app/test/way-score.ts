// How a set of questions comes out: asked straight of the facts, with a model that knows, one that's silent, one that lies, and none. `node test/way-score.ts [first|later] [show]` says it all; way-in.test.ts holds it to what it was.
import { LIVES, knows, type Q } from './way-asked.ts';
import type { Run } from '../src/screens/ask/mind/types.ts';
const W = await import('./day-world.ts');
export type Way = 'right' | 'silent' | 'lying' | 'none'; export const WAYS: readonly Way[] = ['right', 'silent', 'lying', 'none'];
export interface Came { q: Q; way: Way; /** `away`: it goes the old way. `found`: one that's none of these got the page of what it named, which claims nothing */ is: 'right' | 'away' | 'wrong' | 'found'; said: string; runs: number }
/** Everything that's to be read on a page. */
export const textOf = (r: unknown): string => JSON.stringify(r, (k, v: unknown) => ['id', 'href', 'glyph', 'tone', 'b', 'next'].includes(k) ? undefined : v).replace(/\\"/g, '"');
const of = (o: Run, name: string): readonly string[] => (o.shape?.find((f) => f.name === name) as { of?: readonly string[] } | undefined)?.of ?? [];
let turn = 0;
export async function ask(q: Q, way: Way, size: 'large' | 'small' = 'large'): Promise<Came> {
  const asked: Run[] = [], any = (name: string) => (o: Run) => ({ [name]: of(o, name)[turn++ % of(o, name).length] }), model = way === 'none' ? undefined : { size, asked, says: way === 'silent' ? {} : way === 'right' ? { want: (o: Run) => ({ want: knows(q, of(o, 'want')) }), pick: () => null } : { want: any('want'), pick: any('pick'), after: any('after'), there: any('there') } }, t = await W.facts(q.say, { ...LIVES[q.life]! }, model ? { model } : {}), text = t ? textOf(t.reply) : '', none = q.is === 'old' || q.is === 'does';
  const ok = (): Came['is'] => none ? !t ? 'right' : t.change || q.is === 'does' ? 'wrong' : 'found' : !t ? q.has.length ? 'away' : 'right' : q.has.every((r) => r.test(text)) && !q.not.some((r) => r.test(text)) && !t.change ? 'right' : 'wrong'; return { q, way, is: ok(), said: W.said(t) ?? '(the old way)', runs: asked.length };
}
export async function score(all: readonly Q[], ways = WAYS): Promise<Came[]> { const out: Came[] = []; for (const way of ways) for (const q of all) out.push(await ask(q, way)); return out; }
export const told = (all: readonly Came[], mine = (c: Came) => c.q.is !== 'old' && c.q.is !== 'does'): string => WAYS.map((w) => { const some = all.filter((c) => c.way === w && mine(c)), n = (is: Came['is']) => some.filter((c) => c.is === is).length; return `${w}: ${n('right')} right, ${n('away')} turned away, ${n('wrong')} wrong${n('found') ? `, ${n('found')} given what was found` : ''} of ${some.length}`; }).join('\n');
if (import.meta.main) { const A = await import('./way-asked.ts') as unknown as Record<string, Q[]>, all = A[(process.argv[2] ?? 'first').toUpperCase()]!, got = await score(all); if (process.argv[3]) for (const c of got) if (c.is !== 'right' && (process.argv[3] === 'all' || process.argv[3] === c.way)) console.log(`${c.way} ${c.is} [${c.q.is}] ${c.q.say}  →  ${c.said}`); console.log(`theirs\n${told(got)}\nnone of these, or something to do\n${told(got, (c) => c.q.is === 'old' || c.q.is === 'does')}`); }
