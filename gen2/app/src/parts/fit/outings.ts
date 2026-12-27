// What's been shared with a space, and what this device has done about it that InFlite may not have yet: a "Well done", a comment, or one taken
// away. Each shows at once, over what InFlite said last. Pure: what sends them is ./said.ts.
import type { AnswerOf, Shared } from '@inflite/contract';
import { count, distance, height, lengthName, listOf } from '../words.ts';

type Kudos = Shared['kudos']; type Word = AnswerOf<'share.words'>['words'][number];
/** What InFlite said once it had it. Kept over the page until the page has been told, so that nothing flickers back. */
export interface Done { kudos?: Kudos; /** of comments there now */ count?: number }
export type Job = { key: string; at: number; space: string; item: string; /** what the outing's called */ name: string; /** it's been asked for, and may have been done though no answer came */ sent?: true; /** ms: when it first went wrong at InFlite's end */ bad?: number; done?: Done }
  & ({ do: 'kudos'; on: boolean } | { do: 'say'; id: string; text: string } | { do: 'unsay'; word: string; /** ms: it can be taken back until then */ from: number });
export const isOf = (o: Pick<Shared, 'id' | 'space'>) => (j: Job) => j.item === o.id && j.space === o.space;

/* ---- as it is now, given what's been done to this one here ---- */
export const likedNow = (k: Kudos, jobs: Job[]): Kudos => jobs.reduce((now, j) => {
  if (j.do !== 'kudos') return now; if (j.done?.kudos) return j.done.kudos; if (j.on === now.mine) return now;
  return j.on ? { count: now.count + 1, mine: true, names: [...now.names, 'you'] } : { count: Math.max(0, now.count - 1), mine: false, names: now.names.filter((n) => n !== 'you') };
}, k);
export function wordsNow(words: Word[], jobs: Job[], me: string): (Omit<Word, 'account'> & { /** none while it's still to go: it's theirs */ account?: string; waiting?: boolean })[] {
  const gone = new Set(jobs.flatMap((j) => j.do === 'unsay' ? [j.word] : [])), have = new Set(words.map((w) => w.id));
  return [...words, ...jobs.flatMap((j) => j.do !== 'say' || have.has(j.id) ? [] : [{ id: j.id, who: me, mine: true, text: j.text, at: new Date(j.at).toISOString(), ...(j.done ? {} : { waiting: true }) }])].filter((w) => !gone.has(w.id));
}
export const countNow = (n: number, jobs: Job[]): number => Math.max(0, jobs.reduce((now, j) => j.done?.count ?? now + (j.do === 'say' ? 1 : j.do === 'unsay' ? -1 : 0), n));

/* ---- what's waiting ---- */
/** With one more. The last "Well done" for an outing stands for any before it, and a comment taken back before it was ever sent just goes. */
export function withJob(all: Job[], j: Job): Job[] {
  if (j.do === 'kudos') return [...all.filter((x) => x.do !== 'kudos' || x.done || x.item !== j.item || x.space !== j.space), j];
  if (j.do === 'unsay' && all.some((x) => x.do === 'say' && x.id === j.word && !x.sent && !x.done)) return all.filter((x) => x.do !== 'say' || x.id !== j.word); return [...all.filter((x) => x.key !== j.key), j];
}
/** Those to send now. `all`: they're leaving, so nothing waits to be taken back. */
export const sending = (jobs: Job[], now: number, all = false): Job[] => jobs.filter((j) => !j.done && (all || j.do !== 'unsay' || j.from <= now));
export const doneWith = (r: { kudos: Kudos } | { words: unknown[] }): Done => 'kudos' in r ? { kudos: r.kudos } : { count: r.words.length };
/** What to say of one that was refused. Null when it's as good as done: what they'd like taken away isn't there, or there's nothing left to like. */
export function refusedSaid(j: Job, e: { code: string; message: string }): string | null {
  const gone = e.code === 'not_found'; return j.do === 'say' ? `Your comment on “${j.name}” wasn’t sent. ${gone ? 'It isn’t shared any more.' : e.message}` : gone ? null : e.message;
}

/* ---- in words ---- */
export const MOST = 500;
export const tooLong = (text: string): string | null => { const over = text.trim().length - MOST; return over > 0 ? `That’s ${count(over, 'letter')} too many. ${MOST} is the most.` : null; };
/** "You, Ada and 3 others said well done" */
export function likedSaid(k: Kudos): string {
  const all = [...(k.mine ? ['You'] : []), ...k.names.filter((n) => n !== 'you')], more = k.count - 2; return !k.count ? '' : `${listOf(k.count > 3 ? [...all.slice(0, 2), count(more, 'other')] : all)} said well done`;
}
/** How far, how long and how high: those of them it has. */
export const figuresOf = (o: Pick<Shared, 'minutes' | 'distance' | 'climb'>): [value: string, name: string][] => [...(o.distance ? [[distance(o.distance), 'distance'] as [string, string]] : []), [lengthName(o.minutes), 'time'], ...(o.climb ? [[height(o.climb), 'climbing'] as [string, string]] : [])];
export const HEADS = ['Who', 'Distance', 'Time', 'Climbing'];
/** The month, a line for each of those who said yes to it. */
export const boardRows = (rows: AnswerOf<'share.board'>['rows'], me: string): string[][] => rows.map((r) => [r.account === me ? 'You' : r.name, ...(r.count ? [distance(r.distance), lengthName(r.minutes), height(r.climb)] : ['Nothing yet', '', ''])]);
/** What the table says, for whoever has it read to them: "Tom has gone furthest this month, 312 km." */
export function boardSaid(rows: AnswerOf<'share.board'>['rows'], me: string): string {
  const first = rows.find((r) => r.distance > 0), sum = rows.reduce((n, r) => n + r.distance, 0); if (!first) return 'Nobody’s been anywhere yet this month.'; const who = first.account === me ? 'You’ve' : `${first.name} has`;
  return rows.length < 2 ? `${who} been ${distance(first.distance)}.` : `${who} been furthest, ${distance(first.distance)}. Together it’s ${distance(sum)}, in ${count(rows.reduce((n, r) => n + r.count, 0), 'outing')}.`;
}
