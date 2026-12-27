// How long one part has been taking to answer, by the quarter of an hour: drawn by the page, and again by its script so that it can be moved along.
import { ReadChart } from '@inflite/ui';
import { timeAt, took } from './words.ts';

/** ms: the middle one of that quarter's answers, or null with none. bad: it wasn't working for some of it. */
export interface Quarter { at: number; ms: number | null; bad?: true }
export const said = (q: Quarter) => [q.ms !== null && took(q.ms), q.bad && 'Not working for some of it'].filter(Boolean).join('. ') || 'No answer looked for';
export function Times({ quarters, summary }: { quarters: Quarter[]; summary: string }) {
  return <ReadChart zero least={1000} label="When it was looked at" summary={summary} format={(n) => n === 0 ? '0' : took(n)} first={quarters.length - 1} points={quarters.map((q) => { const at = timeAt(q.at); return { at, value: q.ms, said: said(q), ...(/^(00|04|08|12|16|20):00$/.test(at) && { tick: at }) }; })} />;
}
