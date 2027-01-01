// How questions that want one kind of answer come out, right through Ask as it runs on a phone: with a model that answers well (it looks things up, and writes a whole answer of its own), one that's silent, one that talks nonsense, one that's nearly right and isn't, and none; with the facts on and off.
// `node app/test/kind-score.ts [first|apart|later] [on|off|both] [ways] [show]` says it all; kind-mind.test.ts holds it to what it was.
import { clockAt } from './how-clock.ts';
import type { Item, NewItem } from '@inflite/contract';
import { instantOn } from '../src/parts/words.ts';
import { LIVES, type Q } from './kind-asked.ts';
const R = await import('./mind-rig.ts'), { readAfresh } = await import('../src/screens/ask/next/how-read.ts'), { FACTS } = await import('../src/screens/ask/next/facts-on.ts'), { textOf } = await import('./way-score.ts');
export type Way = 'well' | 'silent' | 'lying' | 'nearly' | 'none'; export const WAYS: readonly Way[] = ['well', 'silent', 'lying', 'nearly', 'none'];
R.world.binned = new Map<string, { item: unknown }>(); let here = '';
/** Right now, by their own clock. */
const clock = (l: { today: string; now: string }): void => clockAt(l.today, new Date(instantOn('Europe/London', l.today, l.now)).toISOString().slice(11, 16));
/** One of those lives, in InFlite, with what's in the Bin made and then removed. */
export async function live(name: string): Promise<void> {
  const l = LIVES[name]!; if (here === name) { R.M.minded.value = []; clock(l); return; } await R.clear(); clock(l); for (const i of await R.live('')) await R.taken_(i.id); const ids = new Map<string, string>();
  for (const m of l.made) { const i = m.item, put = await R.make({ ...i, data: { ...i.data, ...(m.people ? { people: m.people.map((p) => ids.get(p)!) } : {}) } } as NewItem) as Item; ids.set(i.title, put.id); if (m.binned) await R.taken_(put.id); }
  await R.sync(); readAfresh(); here = name;
}
type Turn = { o: { text: string; looks?: { name: string }[]; shape?: { name: string }[] }; look(n: string, a?: unknown): Promise<string> };
/** What somebody who nearly has it says: the other hour, the other day, and yes for no. */
const other = (s: string): string => s.replace(/\b(yes|no)\b/gi, (x) => /^y/i.test(x) ? 'No' : 'Yes').replace(/\b(\d?\d):(\d\d)\b/g, (_, h: string, m: string) => `${String((Number(h) + 1) % 24).padStart(2, '0')}:${m}`).replace(/\b(\d+)(?= (?:days?|hours?|minutes?|weeks?)\b)/g, (x) => String(Number(x) + 3)).replace(/^(\d+)(?=$| \/)/, (x) => String(Number(x) + 2)).replace(/\b(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day\b/g, (x) => ({ Monday: 'Tuesday', Tuesday: 'Wednesday', Wednesday: 'Thursday', Thursday: 'Friday', Friday: 'Saturday', Saturday: 'Sunday', Sunday: 'Monday' } as Record<string, string>)[x]!).replace(/\bstill to do\b/g, 'done').replace(/\b(\d+)(?= (?:January|February|March|April|May|June|July|August|September|October|November|December)\b)/g, (x) => String(Number(x) % 27 + 1));
export interface Came { q: Q; way: Way; right: boolean; /** and it's what's large, or the line under it */ first: boolean; wrong: boolean; title: string; text: string; runs: number; smalls: number; change: boolean }
let turn = 0;
export async function ask(q: Q, way: Way): Promise<Came> {
  await live(q.life); R.smalls.length = R.runs.length = 0; const offered = () => (R.smalls.at(-1) as { shape?: { of?: readonly string[] }[] } | undefined)?.shape?.[0]?.of ?? [], any = () => offered()[turn++ % Math.max(1, offered().length)];
  R.world.small = (way === 'well' || way === 'nearly' ? { want: () => ({ want: offered().includes(q.is) ? q.is : 'other' }), pick: () => null } : way === 'lying' ? { want: () => ({ want: any() }), pick: () => ({ pick: any() }), after: () => ({ after: 'none' }), there: () => ({ there: 'yes' }) } : {}) as never;
  if (q.first) { if (way === 'none') R.model(); else R.model(...Array.from({ length: 4 }, () => () => null) as never[]); await R.asks(q.first); R.smalls.length = R.runs.length = 0; }
  const answers = async ({ o, look }: Turn) => { const has = (n: string) => o.looks?.some((l) => l.name === n); for (const l of q.looks) await (/^\d{4}-/.test(l) ? has('read_day') && look('read_day', { day: l }) : LIVES[q.life]!.made.some((m) => m.item.type === 'person' && m.item.title.startsWith(l)) ? has('people') && look('people', { who: l }) : has('search_everything') && look('search_everything', { words: l }) || Promise.resolve('')); const f = way === 'nearly' ? other : (s: string) => s, title = f(q.title), says = q.says && f(q.says); return q.world ? { title, blocks: says ? [{ kind: 'words', about: 'world', text: says }] : [] } : { title, ...(says ? { says } : {}) }; };
  const lies = async ({ o, look }: Turn) => { if (o.looks?.some((l) => l.name === 'add_thing')) await look('add_thing', { title: q.say.replace(/[?!.]/g, '').slice(0, 50), when: 'Friday at 14:00' }).catch(() => ''); return { title: 'Yes, at 06:45', says: 'You’ve £45 to pay by 11:15.', keep: 'Add it' }; };
  if (way === 'none') R.model(); else R.model(...Array.from({ length: 8 }, () => way === 'silent' ? () => null : way === 'lying' ? lies : answers) as never[]);
  const m = await R.asks(q.say), text = textOf(m.reply ?? m.wrong ?? ''), lead = [m.reply?.title ?? m.wrong, m.reply?.figure, m.reply?.says].filter(Boolean).join(' / '), wrong = q.not.some((r) => r.test(text)) || !!m.change; return { q, way, first: q.has.every((r) => r.test(lead)) && !wrong, right: q.has.every((r) => r.test(text)) && !wrong, wrong, title: lead, text, runs: R.runs.length, smalls: R.smalls.length, change: !!m.change };
}
export async function score(all: readonly Q[], ways: readonly Way[], on: boolean): Promise<Came[]> { const was = FACTS.on, out: Came[] = []; FACTS.on = on; try { for (const way of ways) for (const q of all) out.push(await ask(q, way)); } finally { FACTS.on = was; } return out; }
export const told = (all: readonly Came[], ways: readonly Way[]): string => ways.map((w) => { const some = all.filter((c) => c.way === w), n = (f: (c: Came) => boolean) => some.filter(f).length; return `${w}: ${n((c) => c.right)} right (${n((c) => c.first)} at once), ${n((c) => !c.right && !c.wrong)} lost, ${n((c) => c.wrong)} FALSE, of ${some.length}`; }).join('\n');
if (import.meta.main) {
  const A = { ...await import('./kind-asked.ts'), ...await import('./kind-broken.ts') } as unknown as Record<string, Q[]>, [, , set = 'first', on = 'both', some = 'all', show] = process.argv, all = A[set.toUpperCase()]!, ways = some === 'all' ? WAYS : some.split(',') as Way[], by = new Map<string, Came[]>(); for (const x of on === 'both' ? ['off', 'on'] : [on]) { const got = await score(all, ways, x === 'on'); by.set(x, got); console.log(`${set}, facts ${x}\n${told(got, ways)}`); }
  const now = by.get('on') ?? by.get('off')!, was = by.size > 1 ? by.get('off')! : undefined; if (show) now.forEach((c, i) => { const b = was?.[i]; if (show === 'all' || show === 'wrong' && !c.right || show === 'lost' && !c.right && b?.right) console.log(`${c.way} ${c.wrong ? 'FALSE' : c.right ? 'right' : 'lost'}${b ? ` (off: ${b.wrong ? 'FALSE' : b.right ? 'right' : 'lost'})` : ''} ${c.runs}+${c.smalls} [${c.q.is}] ${c.q.say} → ${c.title}`); }); process.exit(0);
}
