// A vote an assistant wrote, and who it could be put to. Whoever it was for is matched here, on this device, and what it's told never goes by that. Pure.
import { tellApart } from '../../parts/apart.ts';
import type { Space } from '../../parts/kinds.ts';
import { count, listOf, sameName, whenName } from '../../parts/words.ts';
import type { Plan } from './records.ts';
import type { Clock } from './when.ts';

const HAS = new Set(['type', 'id', 'title', 'space', 'data']), bare = (v: unknown) => v === undefined || v === null || v === false || (Array.isArray(v) && !v.length);
/** A plan that puts a vote to people, and does nothing else. Its page shows a name and times, so one with any more than that isn't one of these, and is said in full on the ordinary page. */
export const isVote = (p: Pick<Plan, 'steps'>): boolean => { const s = p.steps[0], i = s?.do === 'create' ? s.item : undefined; return p.steps.length === 1 && i?.type === 'event' && !!i.data.poll && !i.data.poll.settled && Object.entries(i).every(([k, v]) => HAS.has(k) || bare(v)) && Object.entries(i.data).every(([k, v]) => k === 'poll' || bare(v)); };
/** What it would ask, each time as it's said everywhere else here. */
export function asked(p: Pick<Plan, 'steps'>, c: Pick<Clock, 'zone' | 'today'> & { now: number }): { title: string; times: string[]; /** how many of them have gone, so that it isn't asked */ gone: number; space: string; who: string[] } {
  const s = p.steps[0]!, i = s.item!, poll = i.type === 'event' ? i.data.poll : undefined, who = s.args?.who; return { title: i.title, times: (poll?.options ?? []).map((o) => whenName(o, c.zone, c.today)), gone: (poll?.options ?? []).filter((o) => Date.parse(o.starts) <= c.now).length, space: i.space ?? 'me', who: Array.isArray(who) ? who.filter((x): x is string => typeof x === 'string') : [] };
}

/** Somewhere it could be put: who'd be asked, in a line and on the button. */
export interface Asks { id: string; name: string; detail: string; others: string; /** how many would be asked */ n: number }
const NAMED = 3;
/** The spaces they may add to that have somebody else in them. */
export function whom(spaces: readonly Space[], me: string): Asks[] {
  return spaces.flatMap((s) => {
    const all = s.members.filter((m) => m.account !== me), n = all.length; if (s.kind === 'private' || (s.role !== 'owner' && s.role !== 'edit') || !n) return [];
    const names = tellApart(s.members), others = n > NAMED ? count(n, 'person', 'people') : listOf(all.map((m) => names.get(m.account) ?? 'Someone')); return [{ id: s.id, name: s.name, detail: n === 1 ? 'Just the two of you' : others, others, n }];
  });
}
/** The one with everybody it named in it, and the fewest besides. Nothing, when it named nobody, or not all of them are anywhere together. */
export function meant(who: readonly string[], spaces: readonly Space[], me: string): string {
  if (!who.length) return ''; const could = new Map(whom(spaces, me).map((a) => [a.id, a.n]));
  const fits = spaces.filter((s) => could.has(s.id)).filter((s) => { const names = tellApart(s.members); return who.every((w) => s.members.some((m) => m.account !== me && [m.name, m.name.split(' ')[0]!, names.get(m.account) ?? ''].some((x) => !!x && sameName(x) === sameName(w)))); }).sort((a, b) => could.get(a.id)! - could.get(b.id)!);
  return fits[0]?.id ?? '';
}
/** What it'll hear, once this is where it's asked. `sees`: whether it can see what's there, or null when that isn't known. */
export const hears = (app: string, to: Asks | undefined, sees: boolean | null): string => `${sees === false && to ? `${app} can’t see this space. It’s` : `${app} is`} told only how many can come to each time, and never who.${to?.n === 1 ? ' With only two of you, that shows who.' : ''}`;
