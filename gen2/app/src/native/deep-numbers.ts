// The three numbers somebody's asked for once, when there are none of theirs yet, a question at a time (../screens/fitness/numbers.tsx, First). What each can be is ../screens/fitness/numbers-said.ts's. Pure.
import { KINDS, wrongIn } from '../screens/fitness/numbers-said.ts';
import type { Page } from './page-bits.ts';
import type { AskOne, AskOneIs } from './parts-deep.ts';

type Num = 'ftp' | 'weight' | 'max'; type Q = 'knows' | Num;
export interface First { q: Q; knows: boolean | null; v: Record<Num, string> }
export const BEGIN: First = { q: 'knows', knows: null, v: { ftp: '', weight: '', max: '' } };
export type Press = 'next' | 'skip' | 'back' | { told: Q };
const ASKS: Record<Num, { title: string; text: string; on: number; by: number; unit: string; said: (n: number) => string; skip: string }> = {
  ftp: { title: 'What’s your FTP?', text: 'Most people are between 100 and 350 watts.', on: 200, by: 1, unit: 'watts', said: (n) => `${n} W`, skip: 'I’m not sure of it' },
  weight: { title: 'What do you weigh?', text: 'For watts a kilo, and how fast you’d go up a hill.', on: 70, by: .5, unit: 'kilos', said: (n) => `${n} kg`, skip: 'Not now' },
  max: { title: 'What’s your highest heart rate?', text: 'Leave it if you don’t know.', on: 185, by: 1, unit: 'beats a minute', said: String, skip: 'I don’t know' },
};
const all = (s: First): Q[] => ['knows', ...(s.knows ? ['ftp' as const] : []), 'weight', 'max'], onOf = (s: First, q: Num) => s.v[q] || String(ASKS[q].on);
/** What something pressed makes of it, and whether that was the last of them. Null: it wasn't offered. */
export function toldFirst(s: First, p: Press, value = ''): { s: First; keep?: true } | null {
  if (typeof p === 'object') { if (p.told === 'knows') return value === 'yes' || value === 'no' ? { s: { ...s, knows: value === 'yes', v: value === 'no' ? { ...s.v, ftp: '' } : s.v } } : null; return wrongIn(p.told, value) ? null : { s: { ...s, v: { ...s.v, [p.told]: value } } }; }
  const list = all(s), i = list.indexOf(s.q); if (p === 'back') return i > 0 ? { s: { ...s, q: list[i - 1]! } } : null; if (s.q === 'knows' && s.knows === null) return null;
  const now = s.q === 'knows' ? s : { ...s, v: { ...s.v, [s.q]: p === 'skip' ? '' : onOf(s, s.q) } }, to = list[i + 1]; return to ? { s: { ...now, q: to } } : { s: now, keep: true };
}
export function firstPaper({ s, busy, error }: { s: First; busy: boolean; error: string | null }): { paper: Page; does: Record<string, Press> } {
  const list = all(s), i = list.indexOf(s.q), last = i === list.length - 1, is = s.q === 'knows' ? null : ASKS[s.q], k = s.q === 'knows' ? null : KINDS[s.q], sum = error ?? (s.q === 'knows' && s.knows === false ? 'InFlite finds it in your rides with power, and asks before it uses it.' : undefined);
  const answer: AskOneIs = !is || !k || s.q === 'knows' ? { is: 'choice', on: s.knows === null ? [] : [s.knows ? 'yes' : 'no'], items: [{ id: 'yes', title: 'I do' }, { id: 'no', title: 'No, work it out as I ride' }] } : { is: 'wheel', on: onOf(s, s.q), unit: is.unit, items: Array.from({ length: Math.floor((k.to - k.from) / is.by) + 1 }, (_, n) => { const v = k.from + n * is.by; return { id: String(v), label: is.said(v) }; }) };
  const ask: AskOne = { step: i + 1, of: list.length, title: is?.title ?? 'Do you know your FTP?', text: is?.text ?? 'It’s about the most power you could hold for an hour, in watts.', answer, ...(sum ? { sum } : {}), ...(i ? { back: { id: 'back', label: 'Back' } } : {}), ...(is ? { skip: { id: 'skip', label: is.skip, ...(busy ? { off: true } : {}) } } : {}), next: { id: 'next', label: busy ? 'Saving' : last ? 'Save' : 'Next', kind: 'go', ...(busy || s.q === 'knows' && s.knows === null ? { off: true } : {}) } };
  return { does: { [s.q]: { told: s.q }, next: 'next', ...(is ? { skip: 'skip' as const } : {}), ...(i ? { back: 'back' as const } : {}) }, paper: { title: 'Your numbers', look: 'plain', up: { href: '/fitness', label: 'Fitness' }, parts: [{ id: s.q, k: 'ask1', ...ask }] } };
}
