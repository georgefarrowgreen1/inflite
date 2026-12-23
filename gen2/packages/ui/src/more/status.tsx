// How something stands: a shape and a word for it, a verdict, and the days before. All of it is drawn with no script, so that a page with none can have it.
import type { ComponentChildren } from 'preact';
import { Glyph, type GlyphName } from '../glyphs.tsx';

const STANDS = { fine: ['check', 'Working'], slow: ['clock', 'Slow'], down: ['alert', 'Not working'], unknown: ['minus', 'Couldn’t tell'] } as const satisfies Record<string, readonly [GlyphName, string]>;
/** How one part stands, at the end of its row: a shape and a word, never only a colour. `detail` goes after the word: “Slow, 2.1 s”. */
export const StateMark = ({ state, detail }: { state: keyof typeof STANDS; detail?: string }) => <span class="i-state" data-state={state}><Glyph name={STANDS[state][0]} />{STANDS[state][1]}{detail && `, ${detail}`}</span>;

const VERDICTS = { fine: 'check', trouble: 'alert', down: 'alert', some: 'clock', works: 'gear', unknown: 'minus' } as const satisfies Record<string, GlyphName>;
/** The answer a page about how things are opens with. `state` is what `owner.look` or the status page says: `some` is that part of it isn't right, and
 *  `works` that something's being worked on, as was said it would be. The title says it in words. */
export const Verdict = ({ state, title, detail }: { state: keyof typeof VERDICTS; title: string; detail?: ComponentChildren }) => <div class="i-verdict" data-state={state}><span><Glyph name={VERDICTS[state]} /></span><div><h2>{title}</h2>{detail && <p>{detail}</p>}</div></div>;
