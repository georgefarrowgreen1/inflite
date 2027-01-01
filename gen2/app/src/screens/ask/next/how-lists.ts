// What one thing they've said comes to by the lists, which are as they were (../mind/well.ts, ../mind/coach-care.ts): nothing's added to them here. What it stops is by Fitness's own rules for the same thing (../../fitness/season-words.ts). Pure.
import { hurtOf, illOf } from '../../fitness/season-words.ts';
import { badOf, illnessOf, partOf, unwell } from '../mind/coach-care.ts';
import { isImWell, readWell, sortOf_, wellnessNow, type Wellness } from '../mind/well.ts';
import type { HowYouAre } from './how-types.ts';

/** `fine`: it says that they're well, or better, or over it. `well`: well, and not only better. `over`: that it's gone, in so many words. `sure`: they're so well that nothing's to be made easier. `born`: it's the very thing that lasts that's over. `named`: the lists have a name of their own for it. */
export interface ByWords { how: Wellness; is: HowYouAre | null; fine: boolean; well?: true; over?: true; sure?: true; born?: true; named?: true }
type Body = Pick<HowYouAre, 'is' | 'part' | 'worse' | 'sports'>;
const flat = (s: string): string => s.toLowerCase().replace(/[’‘]/g, "'"), whole = { run: true, swim: true };
/** What's the matter by one of their own words for it, and not only because nothing else was said of it. */
export const sayIll = (said: string): 'cold' | 'chest' | 'stomach' | null => { const a = illnessOf(said); return a === 'chest' && illnessOf(`${said} sniffles`) !== 'chest' ? null : a; };
/** Of that kind, what of them it is and what it stops, as they put it. */
export function bodyIn(is: HowYouAre['is'], said: string, today: string): Body {
  if (is === 'hurt') { const { part, word } = partOf(said), { stretch } = hurtOf(part, badOf(said), today, whole); return { is, ...(word ? { part: word } : {}), ...(stretch.worse ? { worse: true as const } : {}), ...(stretch.sports?.length ? { sports: stretch.sports } : {}) }; }
  if (is !== 'ill') return { is }; const what = sayIll(said), { stretch } = illOf(what ?? 'chest', today, today); return { is, ...(what === 'cold' && /\bcold\b/.test(flat(said)) ? { part: 'cold' } : {}), ...(what && stretch.worse ? { worse: true as const } : {}) };
}
/** `had`: what's known already, as "it's gone to my chest" says how they are only to whoever knows that they'd a cold. */
export function byWords(said: string, today: string, had: HowYouAre | null = null): ByWords {
  const how = wellnessNow({ asked: said, before: [], today: [], known: [] }), r = readWell(said), well = isImWell(said), over = r.over || well, fine = over || r.well || r.better, sort = sortOf_(said), of = (b: Body): HowYouAre => ({ ...b, since: today, quote: said, by: 'words' });
  const ends = { fine, ...(over ? { over: true as const } : {}), ...(r.well ? { well: true as const } : {}), ...(well ? { sure: true as const } : {}), ...(over && sort === 'expecting' ? { born: true as const } : {}) };
  if (how === 'no') { const what = !fine && had?.is === 'ill' ? sayIll(said) : null; return what && what !== 'cold' ? { how: 'surely', is: of(bodyIn('ill', said, today)), ...ends, named: true } : { how, is: null, ...ends }; }
  // (it's only asked about training, so what they've said is put beside some)
  const got = unwell(said) ?? unwell(`${said.replace(/[\s.!?]+$/, '')}. My ride?`); if (got) return { how, is: of(bodyIn(got.is, said, today)), ...ends, named: true };
  if (sort) return { how, is: of({ is: sort }), ...ends, named: true }; return partOf(said).word && badOf(said) === 'stops' ? { how, is: of(bodyIn('hurt', said, today)), ...ends, named: true } : { how, is: of(bodyIn('ill', said, today)), ...ends };
}
