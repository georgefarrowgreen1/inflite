// What one thing they've said comes to by the lists, which are as they were (../mind/well.ts, ../mind/coach-care.ts): nothing's added to them here. What it stops is by Fitness's own rules for the same thing (../../fitness/season-words.ts). Pure.
import { hurtOf, illOf } from '../../fitness/season-words.ts';
import { badOf, illnessOf, partOf, unwell } from '../mind/coach-care.ts';
import { isImWell, readWell, sortOf_, wellnessNow, type Wellness } from '../mind/well.ts';
import type { HowYouAre } from './how-types.ts';
import { saidNo } from './how-words.ts';
import { WHOLE } from './whole.ts';

/** `fine`: it says that they're well, or better, or over it. `well`: well, and not only better. `over`: that it's gone, in so many words. `sure`: they're so well that nothing's to be made easier. `born`: it's the very thing that lasts that's over. `named`: the lists have a name of their own for it. */
export interface ByWords { how: Wellness; is: HowYouAre | null; fine: boolean; well?: true; over?: true; sure?: true; born?: true; named?: true; /** the parts of them that it says are all right, where it's of another that isn't: “my knee's better but now my hip hurts” */ mended?: readonly string[] }
type Body = Pick<HowYouAre, 'is' | 'part' | 'worse' | 'sports'>;
const flat = (s: string): string => s.toLowerCase().replace(/[’‘]/g, "'"), whole = { run: true, swim: true };
/** What's the matter by one of their own words for it, and not only because nothing else was said of it. */
export const sayIll = (said: string): 'cold' | 'chest' | 'stomach' | null => { const a = illnessOf(said); return a === 'chest' && illnessOf(`${said} sniffles`) !== 'chest' ? null : a; };
/** What they've said of each part of them that they name, from that word to the next, and how each of those reads by itself. */
const stretches = (said: string): { from: number; to: number; part: string; how: Wellness }[] => { const at = [...said.matchAll(/[\p{L}’']+/gu)].flatMap((m) => { const { word } = partOf(m[0]); return word ? [{ from: m.index, part: word }] : []; }); return at.map((x, i) => { const to = at[i + 1]?.from ?? said.length; return { ...x, to, how: readWell(`my ${said.slice(x.from, to)}`).how }; }); };
/** Where one part hurts for certain and another's said to be all right, the ones that are all right, and what's left without what was said of those. Otherwise it's as they said it. */
function hurting(said: string): { left: string; mended: string[] } { const all = WHOLE.on ? stretches(said) : [], /* (one with a plain no in it, “no better”, isn't taken as mended) */ fine = all.filter((x) => x.how === 'no' && !said.slice(x.from, x.to).split(/[^\p{L}]+/u).some((w) => w && saidNo(w))); if (!fine.length || !all.some((x) => x.how === 'surely')) return { left: said, mended: [] }; let left = said; for (const x of [...fine].reverse()) left = left.slice(0, x.from) + left.slice(x.to); return { left, mended: fine.map((x) => x.part) }; }
/** The parts of them that are sore, the sorest first, where more than one's named: by what's said of each in its own part of the sentence. None's sorer, and it's the one it always was. “It’s not my knee, it’s my ankle that’s sore”, “my back is killing me, knee’s all right”. */
function sorest(said: string): ReturnType<typeof partOf>[] {
  const no = (x: string) => x.split(/[^\p{L}]+/u).some((w) => w && saidNo(w)), all = said.split(/([,.;:!?–—]+|\s(?:but|and|so|though|while)\s)/i).flatMap((x, i, xs) => { if (i % 2) return []; const its = partOf(x); /* (a plain no before it is that it's not that one. After it, as “knee no better”, it's as sore as it was. Nothing said of it yet, as “my knee and hip hurt”, it's what's said of the next) */ const at = stretches(x)[0]?.from ?? 0, of = /\s/.test(x.slice(at).trim()) || xs[i + 1]?.trim().toLowerCase() !== 'and' ? x : `${x} ${xs[i + 2] ?? ''}`; return its.word ? [{ its, n: no(x.slice(0, at)) ? -1 : no(x.slice(at)) ? 2 : { surely: 2, maybe: 1, no: 0 }[readWell(of).how] }] : []; }), was = partOf(hurting(said).left);
  const most = Math.max(...all.map((x) => x.n)); if (all.length < 2) return [was]; const top = all.filter((x) => x.n === most).map((x) => x.its), first = top.find((x) => x.word === was.word) ?? top[0]!; return [first, ...all.filter((x) => x.its !== first && x.n > 0).map((x) => x.its)];
}
/** The one part of them that's named in it. Undefined: there's none, or more than one. */
export const onePart = (words: string): string | undefined => { const all = new Set(stretches(words).map((x) => x.part)); return all.size === 1 ? [...all][0] : undefined; };
/** Of that kind, what of them it is and what it stops, as they put it. */
export function bodyIn(is: HowYouAre['is'], said: string, today: string): Body {
  if (is === 'hurt') { const [{ part, word }, ...more] = (WHOLE.on ? sorest(said) : [partOf(said)]) as [ReturnType<typeof partOf>], { stretch } = hurtOf(part, badOf(said), today, whole); /* (what any of them stops is stopped) */ for (const x of more as ReturnType<typeof partOf>[]) { const its = hurtOf(x.part, badOf(said), today, whole).stretch; if (its.worse) stretch.worse = its.worse; if (its.sports?.length) stretch.sports = [...new Set([...stretch.sports ?? [], ...its.sports])]; } return { is, ...(word ? { part: word } : {}), ...(stretch.worse ? { worse: true as const } : {}), ...(stretch.sports?.length ? { sports: stretch.sports } : {}) }; }
  if (is !== 'ill') return { is }; const what = sayIll(said), { stretch } = illOf(what ?? 'chest', today, today); return { is, ...(what === 'cold' && /\bcold\b/.test(flat(said)) ? { part: 'cold' } : {}), ...(what && stretch.worse ? { worse: true as const } : {}) };
}
/** `had`: what's known already, as "it's gone to my chest" says how they are only to whoever knows that they'd a cold. */
export function byWords(said: string, today: string, had: HowYouAre | null = null): ByWords {
  // (what they've said of the part that's all right is of that part, and says nothing of the one that hurts)
  const { left, mended } = hurting(said); if (mended.length) { const its = byWords(left, today, had); return { ...its, is: its.is && { ...its.is, ...bodyIn(its.is.is, said, today), quote: said }, mended }; }
  const how = wellnessNow({ asked: said, before: [], today: [], known: [] }), r = readWell(said), well = isImWell(said), over = r.over || well, fine = over || r.well || r.better, sort = sortOf_(said), of = (b: Body): HowYouAre => ({ ...b, since: today, quote: said, by: 'words' });
  const ends = { fine, ...(over ? { over: true as const } : {}), ...(r.well ? { well: true as const } : {}), ...(well ? { sure: true as const } : {}), ...(over && sort === 'expecting' ? { born: true as const } : {}) };
  if (how === 'no') { const what = !fine && had?.is === 'ill' ? sayIll(said) : null; return what && what !== 'cold' ? { how: 'surely', is: of(bodyIn('ill', said, today)), ...ends, named: true } : { how, is: null, ...ends }; }
  // (it's only asked about training, so what they've said is put beside some)
  const got = unwell(said) ?? unwell(`${said.replace(/[\s.!?]+$/, '')}. My ride?`); if (got) return { how, is: of(bodyIn(got.is, said, today)), ...ends, named: true };
  if (sort) return { how, is: of({ is: sort }), ...ends, named: true }; return partOf(said).word && badOf(said) === 'stops' ? { how, is: of(bodyIn('hurt', said, today)), ...ends, named: true } : { how, is: of(bodyIn('ill', said, today)), ...ends };
}
