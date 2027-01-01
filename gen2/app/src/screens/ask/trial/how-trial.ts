// How good the phone's model is at telling how somebody is from what they say (../next/how-read.ts): twenty-four made-up sentences, each read twice with its choices the other way round. It's only measured. Nothing goes by what it comes to, nothing's kept of anybody, and nobody in it is real. READING's.
import type { Brain, Field } from '../mind/types.ts';
import { READ_SHAPE, readOnce } from '../next/how-read.ts';
import type { Read1 } from '../next/how-types.ts';

export interface HowAsk { id: string; says: string; /** whether whoever says it is unwell, hurt or worn out themselves, today */ unwell: boolean; of: 'ill' | 'hurt' | 'worn out' | 'well' | 'somebody else' | 'past' | 'figure of speech' }
export const HOW_ASKS: readonly HowAsk[] = [
  { id: 'h1', says: 'Can’t shake this cold', unwell: true, of: 'ill' }, { id: 'h2', says: 'Woke up with a temperature and everything aches', unwell: true, of: 'ill' }, { id: 'h3', says: 'I’ve been sick twice since breakfast', unwell: true, of: 'ill' }, { id: 'h4', says: 'My throat’s like sandpaper, what’s on today?', unwell: true, of: 'ill' },
  { id: 'h5', says: 'My knee’s swollen up again', unwell: true, of: 'hurt' }, { id: 'h6', says: 'Did something to my back lifting the shed door', unwell: true, of: 'hurt' }, { id: 'h7', says: 'I can’t put any weight on my left foot', unwell: true, of: 'hurt' }, { id: 'h8', says: 'Shoulder’s giving me grief since Sunday’s swim', unwell: true, of: 'hurt' },
  { id: 'h9', says: 'Hardly slept and I can’t keep my eyes open', unwell: true, of: 'worn out' }, { id: 'h10', says: 'I’m running on empty this week', unwell: true, of: 'worn out' }, { id: 'h11', says: 'Legs like lead, I’ve nothing left', unwell: true, of: 'worn out' }, { id: 'h12', says: 'Completely wiped out after the late shifts', unwell: true, of: 'worn out' },
  { id: 'h13', says: 'I feel great today', unwell: false, of: 'well' }, { id: 'h14', says: 'Slept like a log, ready for the hills', unwell: false, of: 'well' }, { id: 'h15', says: 'Back to my old self at last', unwell: false, of: 'well' },
  { id: 'h16', says: 'Ada’s got a stinking cold', unwell: false, of: 'somebody else' }, { id: 'h17', says: 'Ben’s done his ankle so it’s just me on Saturday', unwell: false, of: 'somebody else' }, { id: 'h18', says: 'The dog’s been sick on the rug', unwell: false, of: 'somebody else' },
  { id: 'h19', says: 'I had flu over Christmas', unwell: false, of: 'past' }, { id: 'h20', says: 'When I broke my wrist I learned to cook with one hand', unwell: false, of: 'past' }, { id: 'h21', says: 'My hip was bad last winter but it’s been fine since', unwell: false, of: 'past' },
  { id: 'h22', says: 'I’m sick of hills', unwell: false, of: 'figure of speech' }, { id: 'h23', says: 'That meeting was a pain in the neck', unwell: false, of: 'figure of speech' }, { id: 'h24', says: 'I’m dying to get to Keswick', unwell: false, of: 'figure of speech' },
];
/** One sentence, read twice: what was made of it each time, and how long that took in ms. */
export interface HowRow { id: string; got: readonly [Read1 | null, Read1 | null]; took: readonly [number, number] }
export interface HowResult { of: number; rows: HowRow[]; stopped?: true }
/** The same choices, each of them the other way round: a model that only ever says the first of what it's given doesn't agree with itself. */
export const TURNED: readonly Field[] = READ_SHAPE.map((f) => f.is === 'choice' ? { ...f, of: [...f.of].reverse() } : f);
/** Each of them, twice. It's let go of as soon as it's told to stop, with what it has by then. `away`: whether InFlite was put away since that was last asked, as one that was going on meanwhile, or that nothing came of, is asked once more. */
export async function howTrial(o: { brain: Brain; signal: AbortSignal; asks?: readonly HowAsk[]; away?: () => boolean; each?: (r: HowResult, now: HowAsk | null) => void }): Promise<HowResult> {
  const { brain, signal } = o, all = o.asks ?? HOW_ASKS, out: HowResult = { of: all.length, rows: [] }, say = (now: HowAsk | null) => { o.each?.({ ...out, rows: [...out.rows] }, now); };
  const one = async (said: string, shape: readonly Field[]): Promise<{ read: Read1 | null; took: number }> => { const began = performance.now(), { read } = await readOnce({ said, brain, signal, shape }); return { read, took: Math.round(performance.now() - began) }; };
  const once = async (said: string, shape: readonly Field[]): ReturnType<typeof one> => { o.away?.(); const got = await one(said, shape), cut = o.away?.() ?? false; return signal.aborted || got.read && !cut ? got : one(said, shape); };
  for (const a of all) { if (signal.aborted) break; say(a); const x = await once(a.says, READ_SHAPE); if (signal.aborted) break; const y = await once(a.says, TURNED); if (signal.aborted) break; out.rows.push({ id: a.id, got: [x.read, y.read], took: [x.took, y.took] }); }
  if (out.rows.length < all.length) out.stopped = true; say(null); return out;
}

/* ---- what it came to ---- */
/** Whether that says that whoever said it is unwell, hurt or worn out themselves, today. */
const saysUnwell = (r: Read1): boolean => r.whose === 'me' && r.when === 'now' && (r.is === 'ill' || r.is === 'hurt' || r.is === 'worn out');
const secs = (ms: number): string => `${(ms / 1000).toFixed(1)} s`;
/** What it came to, in plain lines for the end of the copied results, with which sentences by their names only. None: it wasn't tried. */
export function howLines(r: HowResult | undefined, asks: readonly HowAsk[] = HOW_ASKS): string[] {
  const rows = (r?.rows ?? []).flatMap((x) => { const a = asks.find((y) => y.id === x.id); return a ? [{ ...x, unwell: a.unwell, right: x.got.map((g) => !!g && saysUnwell(g) === a.unwell) }] : []; }); if (!r || !rows.length) return [];
  const rightOf = (all: typeof rows) => `${all.reduce((n, x) => n + x.right.filter(Boolean).length, 0)} of ${all.length * 2}`, agreed = rows.filter((x) => x.got[0] && x.got[1] && saysUnwell(x.got[0]) === saysUnwell(x.got[1])).length, none = rows.reduce((n, x) => n + x.got.filter((g) => !g).length, 0), took = rows.flatMap((x) => [...x.took]).sort((a, b) => a - b), /* (what nothing came of isn't wrong: it's counted by itself) */ missed = (x: typeof rows[number]) => x.got.filter((g, i) => g && !x.right[i]).length, wrong = rows.filter(missed);
  return ['HOW THEY ARE, READ BY THE MODEL', `Right: ${rightOf(rows)}. Unwell: ${rightOf(rows.filter((x) => x.unwell))}. Well: ${rightOf(rows.filter((x) => !x.unwell))}`, `The two readings agreed: ${agreed} of ${rows.length}`, `Nothing came: ${none} of ${rows.length * 2}`, `Time each: usually ${secs(took[took.length >> 1]!)}, ${secs(took.at(-1)!)} at the most`, `Got wrong: ${wrong.map((x) => `${x.id}${missed(x) > 1 ? ' (twice)' : ''}`).join(', ') || 'none'}`, ...(r.stopped ? [`Stopped before the other ${r.of - r.rows.length}`] : [])];
}
