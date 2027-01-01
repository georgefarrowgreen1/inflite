// What a sheet, a message's points and a letter's pieces are, so that whoever writes them, reads them, keeps them and draws them agree. Only shapes are here.
import type { Args, Field } from '../mind/types.ts';

/** One small thing asked of the model by itself: no look-ups, set choices or words of theirs, and a short wait (./small.ts). Null: nothing to go by. */
export type Asks = (o: SmallAsk) => Promise<Args | null>;
export interface SmallAsk { instructions: string; text: string; shape: readonly Field[]; /** tokens it may write */ most: number; /** how long it's waited for, in ms, where that isn't the usual */ wait?: number }

/* ---- a sheet of what's general ---- */
/** What sort of thing it is, which settles its shape. `answer`: a plain question, with no shape of its own. `written`: something to be read as it is, as a toast or a poem. */
export type SheetKind = 'recipe' | 'table' | 'ideas' | 'plan' | 'explain' | 'answer' | 'written';
/** What a page has of the sheet on it (`Minded.sheet`), so that what's said next can change it where it is. `asks`: what they asked for, with nobody's name in it, and then each change they've made, the oldest first. Its own words are on the page. */
export interface SheetOn { is: SheetKind; asks: string[]; /** what code handed it: "for two", "8° and wet" */ given?: string[]; /** it's under something of theirs, on a page of two parts */ under?: true; /** what the sheet's called, where its page is now called by something they asked about it */ title?: string }

/* ---- a message from their own words ---- */
/** A stretch of what they typed, word for word. */
export interface Point { words: string; is: 'say' | 'keep back' | 'not sure' }
/** `say`: all that whoever writes it is given. `left`: what isn't in it, as they put it, for them to see and to put in. `ready`: it can go just as they said it, and nobody writes it. */
export interface Points { say: string[]; left: string[]; ready: boolean }

/* ---- a letter, a note or a picture's words, read alone ---- */
/** `day`, `amount`: code found one in those words. `asks`: something that's wanted of them, which is only ever news. */
export interface LetterPiece { is: 'day' | 'amount' | 'who' | 'asks' | 'says'; /** word for word from it, with what it can't be understood without */ words: string; /** only what was copied out, where that's less */ at?: string[] }
/** `code`: the model gave nothing to go by, and these are the lines that InFlite's own rules light. */
export interface LetterRead { pieces: LetterPiece[]; by: 'model' | 'code' }

/* ---- what's said next of a sheet or a message ---- */
/** `put`: how it's put, as "say it more kindly". `has`: what's in it, as "without the nuts". `asks`: they're asking about it. `else`: something else. */
export type Meant = 'put' | 'has' | 'asks' | 'else';
