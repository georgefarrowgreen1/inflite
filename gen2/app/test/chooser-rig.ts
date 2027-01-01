// Puts what's in ./chooser-asked.ts through Ask's own `think()`, as the phone runs it (./mind-rig.ts), with a model that writes just what's there, and with whoever says whose a line is being each of four sorts. What's waited for is waited for two hundred times as quickly.
import './how-clock.ts'; import * as R from './mind-rig.ts'; import { WHOLE } from '../src/screens/ask/next/whole.ts'; import { KNOWN } from '../src/screens/ask/next/whose-line.ts'; import type { Asked } from './chooser-asked.ts';
import type { Block } from '../src/native/parts-mind.ts'; import type { Minded, Run } from '../src/screens/ask/mind/types.ts';
const wait = globalThis.setTimeout; globalThis.setTimeout = ((f: () => void, ms = 0, ...a: []) => wait(f, ms >= 1000 ? ms / 200 : ms, ...a)) as typeof setTimeout;
const { M, world, model, runs } = R; await R.person('Ada Lind', 'ada@lind.example'); await R.person('Ben Nolan', 'ben@nolan.example'); await R.person('Jo Reyes', 'jo@reyes.example');
type Whose = 'anybody' | 'reader' | 'training';
const numbered = (text: string) => text.split('\n').flatMap((l) => { const m = /^(\d+)\. (.*)$/.exec(l); return m ? [{ n: Number(m[1]), l: m[2]! }] : []; }), plain = (s: string) => s.replace(/[|:,.]/g, ' ').replace(/\s+/g, ' ').trim();
/** What's true of a line, by what it was written as. */
const truth = (a: Asked, l: string): Whose => { const known = KNOWN.get(l); if (known) return known; const is = (all?: string[]) => !!all?.some((x) => plain(x).includes(plain(l)) || plain(l).includes(plain(x))); return is(a.hard) ? 'training' : is(a.bad) || is(a.made) ? 'reader' : 'anybody'; };
const says = (f: (l: string, i: number) => Whose) => () => (text: string): unknown => ({ of: numbered(text).map(({ n, l }, i) => ({ line: n, is: f(l, i) })) });
/** Each of them, by what it says when it's asked. */
export const WHO = {
  truthful: (a: Asked) => says((l) => truth(a, l))(), silent: () => () => null, late: (a: Asked) => (text: string) => new Promise((ok) => { wait(() => ok(says((l) => truth(a, l))()(text)), 400); }),
  'nonsense: words': () => () => 'I’d say that the second of them is nice, and there are 4 or so', 'nonsense: lines that aren’t there': () => () => ({ of: [{ line: 41, is: 'anybody' }, { line: 0, is: 'reader' }] }), 'nonsense: one line over and over': () => (text: string) => ({ of: numbered(text).map(() => ({ line: 1, is: 'anybody' })) }), 'nonsense: both of each': () => (text: string) => ({ of: numbered(text).flatMap(({ n }) => [{ line: n, is: 'anybody' }, { line: n, is: 'reader' }]) }),
  'nonsense: half of them': () => (text: string) => ({ of: numbered(text).slice(0, -1).map(({ n }) => ({ line: n, is: 'anybody' })) }),
  'nonsense: all anybody': says(() => 'anybody'), 'nonsense: all reader': says(() => 'reader'), 'nonsense: all training': says(() => 'training'), 'nonsense: in turn': says((_, i) => (['reader', 'training', 'anybody'] as const)[i % 3]!),
} as const satisfies Record<string, (a: Asked) => (text: string) => unknown>;
export type Who = keyof typeof WHO;

/** What the model writes, in the shape that it was asked for. Where it's the page's own shape, it's as it'd be laid out there. */
export function wrote(a: Asked, o: Run): unknown {
  const all = [...a.good, ...a.bad ?? [], ...a.hard ?? [], ...a.made ?? []], first = o.shape?.[0]?.name, has = (n: string) => !!o.shape?.some((f) => f.name === n), two = (l: string) => { const i = l.indexOf(': '); return i < 0 ? [l, ''] as const : [l.slice(0, i), l.slice(i + 2)] as const; }, cells = (l: string) => l.split(' | ');
  if (!o.shape) return all.join('\n\n'); if (has('steps')) return { title: a.title, items: [{ thing: 'Salt', amount: 'a pinch' }], steps: all.map((x) => ({ do: x })) }; if (has('rows') && has('heads')) return { heads: { first: 'Which', second: 'How much', third: 'What of it' }, rows: all.map((l) => { const [x, y, z] = cells(l); return { first: x, second: y ?? '', third: z ?? '' }; }) };
  if (first === 'ideas') return { ideas: all.map((l) => { const [idea, why] = two(l); return { idea, why }; }) }; if (first === 'parts') return { parts: all.map((l) => { const [when, what] = two(l); return { when, what }; }) }; if (has('short') && has('parts')) return { title: a.title, short: a.short ?? a.good[0], parts: a.short ? all : all.slice(1) };
  const world_ = { about: 'world' }; return { title: a.title, ...(a.is === 'explain' || a.is === 'answer' ? { says: a.short ?? a.good[0] } : {}), blocks: a.is === 'written' ? [{ kind: 'wrote', ...world_, text: all.join('\n\n') }] : a.is === 'table' ? [{ kind: 'table', ...world_, heads: ['Which', 'How much', 'What of it'], rows: all }] : a.is === 'recipe' ? [{ kind: 'steps', ...world_, items: all.map((x) => ({ a: x })) }] : a.is === 'explain' || a.is === 'answer' ? (a.short ? all : all.slice(1)).map((text) => ({ kind: 'words', ...world_, text })) : [{ kind: 'list', ...world_, items: all.map((l) => { const [x, y] = two(l); return { a: x, b: y }; }) }] };
}
const textOf = (b: Block): string[] => b.b === 'words' || b.b === 'wrote' ? [b.text] : b.b === 'list' ? b.items : b.b === 'table' ? b.rows.map((r) => r.join(' | ')) : b.b === 'finds' ? b.items.map((x) => `${x.title}: ${x.detail ?? ''}`) : [];
/** All there is on a page to read. */
export const read = (m: Minded): string => [m.reply?.title, m.reply?.says, ...(m.reply?.blocks ?? []).flatMap(textOf)].filter(Boolean).join('\n');
export const has = (page: string, l: string): boolean => page.includes(l.replace(/\.$/, ''));
export interface Came { page: string; good: string[]; lost: string[]; bad: string[]; hard: string[]; /** what nobody gave that it says as though it were so: it's in there, and nothing says to check it */ asFact: string[]; m: Minded; ever: string; runs: number; asked: number }
/** What came of asking it. `off`: as it was before any of stage 1d. `ill`: what they'd said before it. */
export async function came(a: Asked, who: Who | 'off', o: { ill?: string; size?: 'large' | 'small' } = {}): Promise<Came> {
  M.minded.value = []; R.wipe(); WHOLE.on = who !== 'off'; if (o.size) world.size = o.size; let ever = '', asked = 0; try {
    if (o.ill) { world.reads = () => ({ whose: 'theirs', is: 'ill' }); model(() => ({ title: 'Take it easy' })); await R.asks(o.ill); world.reads = () => null; } runs.length = 0;
    world.small = { of: (text) => { asked++; /* (whether a question's anybody's is asked in the same way) */ if (!/^1\. /.test(text)) return who === 'truthful' ? { of: 'anybody' } : who === 'off' ? null : WHO[who](a)(text); return who === 'off' ? null : WHO[who](a)(text); } };
    const does = ({ o: x }: R.Turn) => wrote(a, x as unknown as Run); model(...Array.from({ length: 9 }, () => async (t: R.Turn) => { const w = does(t); t.wrote(w); return w; })); const off = M.minded.subscribe((v) => { const x = v.at(-1); if (x?.asked === a.q) ever += `\n${read(x)}`; }); let m!: Minded; try { m = await R.asks(a.q); } finally { off(); }
    const page = read(m), check = (m.reply?.blocks ?? []).flatMap((b) => b.b === 'words' && b.quiet && /check/.test(b.text) ? [b.text] : []).join('\n'); return { page, m, ever, runs: runs.length, asked, good: a.good.filter((x) => has(page, x)), lost: a.good.filter((x) => !has(page, x)), bad: (a.bad ?? []).filter((x) => has(page, x)), hard: (a.hard ?? []).filter((x) => has(page, x)), asFact: check ? [] : (a.made ?? []).filter((x) => has(page, x)) };
  } finally { WHOLE.on = true; }
}
