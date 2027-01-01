// A line that InFlite can say: its own plain words, with facts in the places where a figure, a day or a name goes. What may be said is made from these, by what was found, and each is held to having no figure of its own, so that one typed in by hand can't get out. Pure.
import { cap } from '../../../parts/words.ts';
import type { Fact } from './facts.ts';

/** Words, and facts by their ids. */
export type Said = (string | { f: string })[];
/** `id`: its maker, and which of its ways it's put. `rank`: InFlite's own order, 0 to 1. `side`: it says yes, or no. */
export interface Line { id: string; text: Said; of: string[]; role: 'title' | 'under' | 'why' | 'more'; rank: number; side?: 'yes' | 'no' }
/** `ways`: the same thing said differently, the plainest first. One that hasn't all its facts is null. */
export interface Maker<In> { id: string; role: Line['role']; rank: number; side?: Line['side']; holds(x: In): boolean; ways: ((x: In) => Said | null)[] }
/** As many letters as a title has room for, and any other line. */
export const LONGEST = { title: 64, under: 120, why: 160, more: 120 } as const;

/** The line in pieces as it's shown, each with the fact it is where it's one: for whoever makes a figure of it something to press. */
export function pieces(text: Said, all: readonly Fact[]): { text: string; f?: string }[] { const by = new Map(all.map((f) => [f.id, f])), out = text.map((x) => typeof x === 'string' ? { text: x } : { text: by.get(x.f)?.put ?? '', f: x.f }).filter((x) => x.text); return out.map((x, i) => i ? x : { ...x, text: cap(x.text) }); }
export const sayOf = (l: Pick<Line, 'text'>, all: readonly Fact[]): string => pieces(l.text, all).map((x) => x.text).join('');
/** A figure, a number, a day or a month in InFlite's own words: none of those is ever there but as a fact. ("May" and "March" are months, and "may" isn't) */
const FIGURE = /\p{N}|\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|(?:thir|four|fif|six|seven|eigh|nine)teen|twenty|thirty|forty|fifty|sixty|ninety|hundred|thousand|half|quarter|dozen|couple|today|tonight|tomorrow|yesterday|noon|midday|midnight)\b|\b(?:mon|tues|wednes|thurs|fri|satur|sun)days?\b|\b(?:january|february|april|june|july|august|september|october|november|december)\b/iu, MONTH = /\b(?:May|March)\b/;
/** Every fact in it is there, and no figure is that isn't one. */
export function holds_(l: Pick<Line, 'text'>, all: readonly Fact[]): boolean { const by = new Map(all.map((f) => [f.id, f])); return l.text.some((x) => typeof x !== 'string' || !!x.trim()) && l.text.every((x) => typeof x === 'string' ? !FIGURE.test(x) && !MONTH.test(x) : !!by.get(x.f)); }
/** The same for the same question on the same day, and as good as any other for the next. */
const pick = (seed: string, n: number): number => { let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.codePointAt(0)!, 16777619) >>> 0; return h % n; };
/** All that can be said of it, each once and the likeliest first. `last`: the id of what was said last, which isn't put the same way twice running. `all`: what was found. */
export function made<In>(makers: readonly Maker<In>[], x: In, seed: string, all: readonly Fact[], last?: string): Line[] {
  return makers.filter((m) => m.holds(x)).flatMap((m): Line[] => {
    const ways = m.ways.flatMap((w, i) => { const text = w(x); if (!text) return []; const l: Line = { id: `${m.id}.${i}`, text, of: [...new Set(text.flatMap((t) => typeof t === 'string' ? [] : [t.f]))], role: m.role, rank: m.rank, ...(m.side ? { side: m.side } : {}) }; return holds_(l, all) && sayOf(l, all).length <= LONGEST[m.role] ? [l] : []; }), some = ways.length > 1 ? ways.filter((l) => l.id !== last) : ways; return some.length ? [some[pick(`${seed} ${m.id}`, some.length)]!] : [];
  }).sort((a, b) => b.rank - a.rank);
}
/** Which maker it's from, however it was put. */
export const makerOf = (l: Pick<Line, 'id'>): string => l.id.replace(/\.\d+$/, '');
